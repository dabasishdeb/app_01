-- ============================================================================
-- AI Viva Examiner Agent — Phase 8 Migration
-- INTEGRITY-01: Focus/Visibility Signals, False-Positive Differentiation,
--               Termination Lock, Audit Trail & Teacher Retake Unlock
-- ============================================================================

-- 1. Extend viva_sessions with integrity strike counters & retake unlock audit fields
ALTER TABLE public.viva_sessions
  ADD COLUMN IF NOT EXISTS integrity_strikes int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS integrity_max_strikes int NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS terminated_reason text,
  ADD COLUMN IF NOT EXISTS retake_count int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS unlocked_by uuid REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS unlocked_at timestamptz;

DO $$ BEGIN
  ALTER TABLE public.viva_sessions
    ADD CONSTRAINT viva_sessions_integrity_strikes_chk CHECK (integrity_strikes >= 0 AND integrity_max_strikes BETWEEN 1 AND 10);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2. Extend _build_campaign_session_snapshot to include integrity summary & recent signal audit (no private rubrics!)
CREATE OR REPLACE FUNCTION public._build_campaign_session_snapshot(
  p_session_id uuid,
  p_total_questions int
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_sess public.viva_sessions%ROWTYPE;
  v_camp public.campaigns%ROWTYPE;
  v_require_guard boolean := true;
  v_active_attempt jsonb := NULL;
  v_completed_attempts jsonb := '[]'::jsonb;
  v_recent_events jsonb := '[]'::jsonb;
  v_completed_count int := 0;
BEGIN
  SELECT * INTO v_sess
  FROM public.viva_sessions
  WHERE id = p_session_id;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  IF v_sess.campaign_id IS NOT NULL THEN
    SELECT * INTO v_camp
    FROM public.campaigns
    WHERE id = v_sess.campaign_id;
    IF FOUND THEN
      v_require_guard := COALESCE((v_camp.policy_json->>'requireIntegrityGuard')::boolean, true);
    END IF;
  ELSE
    v_require_guard := (v_sess.mode = 'exam');
  END IF;

  SELECT jsonb_build_object(
    'id', qa.id,
    'attempt_index', qa.attempt_index,
    'presented_at', qa.presented_at,
    'deadline_at', qa.deadline_at,
    'tts_completed_at', qa.tts_completed_at,
    'duration_seconds', qa.duration_seconds,
    'is_timed_out', qa.is_timed_out,
    'is_followup', qa.is_followup,
    'target_difficulty', qa.target_difficulty,
    'question_version_id', qv.id,
    'version_number', qv.version_number,
    'student_visible_prompt', COALESCE(NULLIF(trim(qa.followup_prompt), ''), qv.student_visible_prompt),
    'never_auto_translate', CASE WHEN qa.is_followup THEN false ELSE qv.never_auto_translate END,
    'max_marks', qv.max_marks,
    'origin', q.origin,
    'difficulty', qa.target_difficulty,
    'language', q.language,
    'assignment_source', COALESCE(qas.assignment_source::text, 'random')
  )
  INTO v_active_attempt
  FROM public.question_attempts qa
  JOIN public.question_versions qv ON qv.id = qa.question_version_id
  JOIN public.questions q ON q.id = qv.question_id
  LEFT JOIN public.question_assignments qas ON qas.id = qa.assignment_id
  WHERE qa.session_id = p_session_id
    AND NOT EXISTS (
      SELECT 1 FROM public.answer_submissions sub WHERE sub.attempt_id = qa.id
    )
  ORDER BY qa.attempt_index ASC
  LIMIT 1;

  SELECT
    count(*)::int,
    COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'attempt_id', qa.id,
          'attempt_index', qa.attempt_index,
          'is_followup', qa.is_followup,
          'student_visible_prompt', COALESCE(NULLIF(trim(qa.followup_prompt), ''), qv.student_visible_prompt),
          'never_auto_translate', CASE WHEN qa.is_followup THEN false ELSE qv.never_auto_translate END,
          'assignment_source', COALESCE(qas.assignment_source::text, 'random'),
          'answer_text', sub.answer_text,
          'voice_transcript', sub.voice_transcript,
          'submitted_at', sub.submitted_at,
          'is_timeout_submission', sub.is_timeout_submission,
          'evaluation', CASE
            WHEN ev.id IS NOT NULL THEN jsonb_build_object(
              'classification', ev.classification,
              'score', ev.score,
              'max_score', ev.max_score,
              'feedback_text', ev.feedback_text,
              'rubric_evidence', ev.rubric_evidence_json,
              'uncertainty_flag', ev.uncertainty_flag
            )
            ELSE NULL
          END
        )
        ORDER BY qa.attempt_index ASC
      ),
      '[]'::jsonb
    )
  INTO v_completed_count, v_completed_attempts
  FROM public.question_attempts qa
  JOIN public.answer_submissions sub ON sub.attempt_id = qa.id
  JOIN public.question_versions qv ON qv.id = qa.question_version_id
  LEFT JOIN public.question_assignments qas ON qas.id = qa.assignment_id
  LEFT JOIN public.answer_evaluations ev ON ev.submission_id = sub.id
  WHERE qa.session_id = p_session_id;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', ace.id,
        'signal_type', ace.signal_type,
        'confidence', ace.confidence,
        'metadata', ace.metadata_json,
        'created_at', ace.created_at
      )
      ORDER BY ace.created_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_recent_events
  FROM (
    SELECT id, signal_type, confidence, metadata_json, created_at
    FROM public.anti_cheating_events
    WHERE session_id = p_session_id
    ORDER BY created_at DESC
    LIMIT 10
  ) ace;

  RETURN jsonb_build_object(
    'ok', true,
    'server_now_iso', now(),
    'session', jsonb_build_object(
      'id', v_sess.id,
      'campaign_id', v_sess.campaign_id,
      'course_id', v_sess.course_id,
      'mode', v_sess.mode,
      'modality', v_sess.modality,
      'status', v_sess.status,
      'current_difficulty', v_sess.current_difficulty,
      'started_at', v_sess.started_at,
      'ended_at', v_sess.ended_at
    ),
    'integrity', jsonb_build_object(
      'strikes', v_sess.integrity_strikes,
      'max_strikes', v_sess.integrity_max_strikes,
      'terminated_reason', v_sess.terminated_reason,
      'retake_count', v_sess.retake_count,
      'require_integrity_guard', v_require_guard,
      'recent_events', v_recent_events
    ),
    'total_questions', p_total_questions,
    'completed_count', v_completed_count,
    'active_attempt', v_active_attempt,
    'completed_attempts', v_completed_attempts
  );
END;
$$;

REVOKE ALL ON FUNCTION public._build_campaign_session_snapshot(uuid, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public._build_campaign_session_snapshot(uuid, int) TO service_role;

-- 3. Authoritative Server Integrity Signal Recorder & False-Positive Filter
CREATE OR REPLACE FUNCTION public.record_integrity_signal(
  p_session_id uuid,
  p_signal_type text,
  p_duration_ms int DEFAULT 0,
  p_visibility_hidden boolean DEFAULT false,
  p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_sess public.viva_sessions%ROWTYPE;
  v_camp public.campaigns%ROWTYPE;
  v_signal text := lower(trim(COALESCE(p_signal_type, '')));
  v_duration int := GREATEST(0, LEAST(600000, COALESCE(p_duration_ms, 0)));
  v_meta jsonb := COALESCE(p_metadata, '{}'::jsonb);
  v_mic_grace boolean := COALESCE((v_meta->>'micGraceActive')::boolean, false);
  v_enforce boolean := false;
  v_confidence text := 'ambiguous';
  v_strike_delta int := 0;
  v_fp_protected boolean := false;
  v_new_strikes int;
  v_terminated boolean := false;
  v_reason text := NULL;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF v_signal NOT IN ('tab_hidden', 'window_blur', 'page_hide', 'copy_paste_attempt', 'mic_permission_grace') THEN
    RAISE EXCEPTION 'Unsupported integrity signal type';
  END IF;

  SELECT * INTO v_sess
  FROM public.viva_sessions
  WHERE id = p_session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Viva session not found';
  END IF;

  IF v_sess.student_id <> v_uid THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  IF v_sess.status IN ('COMPLETED', 'TERMINATED', 'TIMED_OUT') THEN
    RETURN jsonb_build_object(
      'ok', true,
      'skipped', true,
      'status', v_sess.status,
      'strikes', v_sess.integrity_strikes,
      'max_strikes', v_sess.integrity_max_strikes,
      'terminated', (v_sess.status = 'TERMINATED'),
      'terminated_reason', v_sess.terminated_reason
    );
  END IF;

  IF v_sess.campaign_id IS NOT NULL THEN
    SELECT * INTO v_camp
    FROM public.campaigns
    WHERE id = v_sess.campaign_id;
    v_enforce := COALESCE((v_camp.policy_json->>'requireIntegrityGuard')::boolean, true);
  ELSE
    v_enforce := (v_sess.mode = 'exam');
  END IF;

  -- Server-authoritative false-positive differentiation (never trusts client severity)
  IF v_signal = 'mic_permission_grace' OR v_mic_grace THEN
    v_confidence := 'ambiguous';
    v_strike_delta := 0;
    v_fp_protected := true;
  ELSIF v_signal = 'window_blur' AND NOT COALESCE(p_visibility_hidden, false) AND v_duration < 4000 THEN
    v_confidence := 'ambiguous';
    v_strike_delta := 0;
    v_fp_protected := true;
  ELSIF v_signal = 'tab_hidden' AND v_duration < 4000 THEN
    v_confidence := 'ambiguous';
    v_strike_delta := 0;
    v_fp_protected := true;
  ELSIF v_signal = 'page_hide' OR v_duration >= 12000 THEN
    v_confidence := 'confirmed';
    v_strike_delta := CASE WHEN v_enforce THEN 1 ELSE 0 END;
    v_fp_protected := false;
  ELSE
    v_confidence := 'probable';
    v_strike_delta := CASE WHEN v_enforce THEN 1 ELSE 0 END;
    v_fp_protected := false;
  END IF;

  INSERT INTO public.anti_cheating_events (
    session_id,
    student_id,
    signal_type,
    confidence,
    metadata_json
  )
  VALUES (
    v_sess.id,
    v_uid,
    v_signal,
    v_confidence,
    v_meta || jsonb_build_object(
      'duration_ms', v_duration,
      'visibility_hidden', COALESCE(p_visibility_hidden, false),
      'false_positive_protected', v_fp_protected,
      'strike_delta', v_strike_delta,
      'enforced', v_enforce
    )
  );

  v_new_strikes := v_sess.integrity_strikes + v_strike_delta;

  IF v_strike_delta > 0 THEN
    IF v_new_strikes >= v_sess.integrity_max_strikes AND v_enforce THEN
      v_terminated := true;
      v_reason := format(
        'Integrity threshold reached (%s/%s strikes; latest: %s, %sms)',
        v_new_strikes, v_sess.integrity_max_strikes, v_signal, v_duration
      );

      UPDATE public.viva_sessions
      SET integrity_strikes = v_new_strikes,
          status = 'TERMINATED',
          ended_at = now(),
          terminated_reason = v_reason
      WHERE id = v_sess.id;

      IF v_sess.campaign_id IS NOT NULL THEN
        UPDATE public.enrollments
        SET status = 'terminated'
        WHERE campaign_id = v_sess.campaign_id
          AND student_id = v_uid;
      END IF;

      INSERT INTO public.session_events (session_id, actor_id, event_type, payload_json)
      VALUES (
        v_sess.id,
        v_uid,
        'SESSION_TERMINATED_INTEGRITY',
        jsonb_build_object(
          'strikes', v_new_strikes,
          'max_strikes', v_sess.integrity_max_strikes,
          'signal_type', v_signal,
          'confidence', v_confidence,
          'duration_ms', v_duration
        )
      );
    ELSE
      UPDATE public.viva_sessions
      SET integrity_strikes = v_new_strikes
      WHERE id = v_sess.id;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'skipped', false,
    'signal_type', v_signal,
    'confidence', v_confidence,
    'false_positive_protected', v_fp_protected,
    'strike_delta', v_strike_delta,
    'strikes', v_new_strikes,
    'max_strikes', v_sess.integrity_max_strikes,
    'enforced', v_enforce,
    'terminated', v_terminated,
    'terminated_reason', v_reason,
    'status', CASE WHEN v_terminated THEN 'TERMINATED' ELSE v_sess.status::text END
  );
END;
$$;

REVOKE ALL ON FUNCTION public.record_integrity_signal(uuid, text, int, boolean, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_integrity_signal(uuid, text, int, boolean, jsonb) TO authenticated;

-- 4. Teacher / Platform Admin Integrity Alerts & Evidence View
CREATE OR REPLACE FUNCTION public.list_campaign_integrity_alerts(
  p_campaign_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_is_admin boolean := public.is_platform_admin();
  v_rows jsonb := '[]'::jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT v_is_admin AND NOT public.is_approved_teacher() THEN
    RAISE EXCEPTION 'Forbidden: instructor or admin authorization required';
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'session_id', s.id,
        'campaign_id', c.id,
        'campaign_title', c.title,
        'course_code', crs.code,
        'student_id', s.student_id,
        'student_name', p.full_name,
        'student_id_number', COALESCE(sp.student_id_number, ''),
        'department', COALESCE(sp.department, ''),
        'session_status', s.status,
        'strikes', s.integrity_strikes,
        'max_strikes', s.integrity_max_strikes,
        'terminated_reason', s.terminated_reason,
        'retake_count', s.retake_count,
        'unlocked_at', s.unlocked_at,
        'started_at', s.started_at,
        'ended_at', s.ended_at,
        'total_signals', COALESCE(ev_stats.total_signals, 0),
        'ambiguous_signals', COALESCE(ev_stats.ambiguous_signals, 0),
        'confirmed_signals', COALESCE(ev_stats.confirmed_signals, 0),
        'recent_events', COALESCE(ev_stats.recent_events, '[]'::jsonb)
      )
      ORDER BY
        CASE WHEN s.status = 'TERMINATED' THEN 0 ELSE 1 END,
        s.integrity_strikes DESC,
        s.started_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_rows
  FROM public.viva_sessions s
  JOIN public.campaigns c ON c.id = s.campaign_id
  JOIN public.courses crs ON crs.id = c.course_id
  JOIN public.profiles p ON p.id = s.student_id
  LEFT JOIN public.student_profiles sp ON sp.user_id = s.student_id
  LEFT JOIN LATERAL (
    SELECT
      count(*)::int AS total_signals,
      count(*) FILTER (WHERE ace.confidence = 'ambiguous')::int AS ambiguous_signals,
      count(*) FILTER (WHERE ace.confidence IN ('probable', 'confirmed'))::int AS confirmed_signals,
      (
        SELECT COALESCE(
          jsonb_agg(
            jsonb_build_object(
              'id', sub_e.id,
              'signal_type', sub_e.signal_type,
              'confidence', sub_e.confidence,
              'metadata', sub_e.metadata_json,
              'created_at', sub_e.created_at
            )
            ORDER BY sub_e.created_at DESC
          ),
          '[]'::jsonb
        )
        FROM (
          SELECT id, signal_type, confidence, metadata_json, created_at
          FROM public.anti_cheating_events
          WHERE session_id = s.id
          ORDER BY created_at DESC
          LIMIT 8
        ) sub_e
      ) AS recent_events
    FROM public.anti_cheating_events ace
    WHERE ace.session_id = s.id
  ) ev_stats ON true
  WHERE (p_campaign_id IS NULL OR c.id = p_campaign_id)
    AND (v_is_admin OR c.owner_teacher_id = v_uid)
    AND (s.status = 'TERMINATED' OR COALESCE(ev_stats.total_signals, 0) > 0);

  RETURN jsonb_build_object('ok', true, 'sessions', v_rows);
END;
$$;

REVOKE ALL ON FUNCTION public.list_campaign_integrity_alerts(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_campaign_integrity_alerts(uuid) TO authenticated;

-- 5. Teacher / Platform Admin Audited Retake / Session Unlock RPC
CREATE OR REPLACE FUNCTION public.unlock_terminated_campaign_session(
  p_session_id uuid,
  p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_is_admin boolean := public.is_platform_admin();
  v_sess public.viva_sessions%ROWTYPE;
  v_camp public.campaigns%ROWTYPE;
  v_clean_reason text := COALESCE(NULLIF(trim(p_reason), ''), 'Instructor approved retake after integrity review');
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_sess
  FROM public.viva_sessions
  WHERE id = p_session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Session not found';
  END IF;

  IF v_sess.campaign_id IS NULL THEN
    RAISE EXCEPTION 'Only campaign Viva sessions require instructor retake approval';
  END IF;

  SELECT * INTO v_camp
  FROM public.campaigns
  WHERE id = v_sess.campaign_id;

  IF NOT v_is_admin AND (v_camp.owner_teacher_id <> v_uid OR NOT public.is_approved_teacher()) THEN
    RAISE EXCEPTION 'Forbidden: only campaign owner teacher or platform admin may unlock retake';
  END IF;

  IF v_sess.status <> 'TERMINATED' THEN
    RAISE EXCEPTION 'Session is currently % and not terminated', v_sess.status;
  END IF;

  UPDATE public.viva_sessions
  SET status = 'ANSWERING',
      ended_at = NULL,
      integrity_strikes = 0,
      terminated_reason = NULL,
      retake_count = v_sess.retake_count + 1,
      unlocked_by = v_uid,
      unlocked_at = now()
  WHERE id = v_sess.id
  RETURNING * INTO v_sess;

  -- Refresh active un-submitted attempt deadline fairly from unlock time
  UPDATE public.question_attempts qa
  SET deadline_at = now() + make_interval(secs => qa.duration_seconds)
  WHERE qa.session_id = v_sess.id
    AND NOT EXISTS (
      SELECT 1 FROM public.answer_submissions sub WHERE sub.attempt_id = qa.id
    );

  UPDATE public.enrollments
  SET status = 'in_progress'
  WHERE campaign_id = v_sess.campaign_id
    AND student_id = v_sess.student_id
    AND status = 'terminated';

  INSERT INTO public.session_events (session_id, actor_id, event_type, payload_json)
  VALUES (
    v_sess.id,
    v_uid,
    'TEACHER_RETAKE_UNLOCKED',
    jsonb_build_object(
      'reason', v_clean_reason,
      'retake_count', v_sess.retake_count,
      'unlocked_at', v_sess.unlocked_at
    )
  );

  INSERT INTO public.admin_audit_logs (actor_id, action, target_type, target_id, details_json)
  VALUES (
    v_uid,
    'SESSION_RETAKE_UNLOCKED',
    'viva_sessions',
    v_sess.id::text,
    jsonb_build_object(
      'campaign_id', v_sess.campaign_id,
      'student_id', v_sess.student_id,
      'reason', v_clean_reason,
      'retake_count', v_sess.retake_count
    )
  );

  RETURN jsonb_build_object(
    'ok', true,
    'session_id', v_sess.id,
    'status', v_sess.status,
    'retake_count', v_sess.retake_count,
    'unlocked_at', v_sess.unlocked_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.unlock_terminated_campaign_session(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.unlock_terminated_campaign_session(uuid, text) TO authenticated;
