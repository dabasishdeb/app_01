-- ============================================================================
-- Viva Examiner: Consolidated Migration for Phases 9, 10, & 13
-- - Phase 9: Realtime publication, Teacher Live Roster & Structured Student POV,
--            Consented Screen Recording metadata & soft delete RPCs
-- - Phase 10: Persistent Notifications with dedupe_key & sanitization triggers,
--             Student Session History, Authorized PDF Report data, Teacher Analytics
-- - Phase 13: DIF-05 Optional Confidence Calibration column,
--             DIF-06 Blueprint Audit RPC, DIF-07 Evaluation Appeals & Audited Overrides
-- ============================================================================

-- 1. Enable Supabase Realtime safely for live supervision & notifications
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.viva_sessions;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.question_attempts;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.session_events;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.anti_cheating_events;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 2. DIF-05: Optional Confidence Calibration (strictly isolated metadata, never affects grades)
ALTER TABLE public.answer_submissions
  ADD COLUMN IF NOT EXISTS student_confidence int CHECK (student_confidence BETWEEN 1 AND 5);

-- 3. DIF-07: Evaluation Appeals & Audited Teacher Score Overrides
CREATE TABLE IF NOT EXISTS public.evaluation_appeals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id uuid NOT NULL UNIQUE REFERENCES public.answer_submissions(id) ON DELETE CASCADE,
  evaluation_id uuid NOT NULL REFERENCES public.answer_evaluations(id) ON DELETE CASCADE,
  session_id uuid NOT NULL REFERENCES public.viva_sessions(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  campaign_id uuid REFERENCES public.campaigns(id) ON DELETE SET NULL,
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  reason_text text NOT NULL CHECK (char_length(trim(reason_text)) >= 10),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'upheld', 'adjusted', 'dismissed')),
  original_score numeric(6,2) NOT NULL CHECK (original_score >= 0),
  adjusted_score numeric(6,2) CHECK (adjusted_score IS NULL OR adjusted_score >= 0),
  max_score numeric(6,2) NOT NULL CHECK (max_score > 0),
  reviewer_id uuid REFERENCES auth.users(id),
  reviewer_notes text,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_evaluation_appeals_course_status
  ON public.evaluation_appeals(course_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_evaluation_appeals_student
  ON public.evaluation_appeals(student_id, created_at DESC);

ALTER TABLE public.evaluation_appeals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "appeals_student_or_owner_select" ON public.evaluation_appeals;
CREATE POLICY "appeals_student_or_owner_select" ON public.evaluation_appeals
  FOR SELECT TO authenticated
  USING (
    public.evaluation_appeals.student_id = auth.uid()
    OR public.is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM public.courses c
      WHERE c.id = public.evaluation_appeals.course_id
        AND c.owner_teacher_id = auth.uid()
    )
    OR (
      public.evaluation_appeals.campaign_id IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM public.campaigns camp
        WHERE camp.id = public.evaluation_appeals.campaign_id
          AND camp.owner_teacher_id = auth.uid()
      )
    )
  );

-- Allow campaign owner teachers to view consented recordings in storage as well
DROP POLICY IF EXISTS "storage_recordings_authorized_read" ON storage.objects;
CREATE POLICY "storage_recordings_authorized_read" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'session-recordings'
    AND (
      (auth.uid())::text = (storage.foldername(name))[1]
      OR public.is_platform_admin()
      OR EXISTS (
        SELECT 1
        FROM public.recording_metadata rm
        JOIN public.viva_sessions vs ON vs.id = rm.session_id
        JOIN public.campaigns camp ON camp.id = vs.campaign_id
        WHERE rm.storage_object_path = storage.objects.name
          AND rm.deleted_at IS NULL
          AND camp.owner_teacher_id = auth.uid()
      )
    )
  );

-- ============================================================================
-- 4. Internal Safe Notification Helper (Never leaks rubrics, answers, or URLs)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.create_system_notification(
  p_recipient_id uuid,
  p_event_type text,
  p_title_key text,
  p_payload jsonb,
  p_resource_type text,
  p_resource_id uuid,
  p_dedupe_key text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_in_app boolean := true;
  v_clean_payload jsonb;
  v_notif_id uuid;
BEGIN
  IF p_recipient_id IS NULL OR trim(coalesce(p_dedupe_key, '')) = '' THEN
    RETURN NULL;
  END IF;

  SELECT COALESCE(np.in_app_enabled, true)
  INTO v_in_app
  FROM public.notification_preferences np
  WHERE np.user_id = p_recipient_id;

  IF v_in_app IS FALSE THEN
    RETURN NULL;
  END IF;

  -- Strip any private keys defensively
  v_clean_payload := COALESCE(p_payload, '{}'::jsonb)
    - 'reference_answer'
    - 'marking_rubric'
    - 'expected_concepts'
    - 'follow_up_guidance'
    - 'signed_url'
    - 'answer_text';

  INSERT INTO public.notifications (
    recipient_id,
    event_type,
    title_key,
    payload_json,
    resource_type,
    resource_id,
    dedupe_key
  )
  VALUES (
    p_recipient_id,
    trim(p_event_type),
    trim(p_title_key),
    v_clean_payload,
    p_resource_type,
    p_resource_id,
    trim(p_dedupe_key)
  )
  ON CONFLICT (dedupe_key) DO NOTHING
  RETURNING id INTO v_notif_id;

  RETURN v_notif_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_system_notification(uuid, text, text, jsonb, text, uuid, text) FROM PUBLIC;

-- Trigger: Notify Teacher & Student when a Viva Session enters TERMINATED
CREATE OR REPLACE FUNCTION public.trg_notify_on_session_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_camp_owner uuid;
  v_camp_title text;
  v_student_name text;
BEGIN
  IF NEW.status = 'TERMINATED' AND (OLD.status IS DISTINCT FROM 'TERMINATED') THEN
    SELECT p.full_name INTO v_student_name
    FROM public.profiles p
    WHERE p.id = NEW.student_id;

    IF NEW.campaign_id IS NOT NULL THEN
      SELECT camp.owner_teacher_id, camp.title
      INTO v_camp_owner, v_camp_title
      FROM public.campaigns camp
      WHERE camp.id = NEW.campaign_id;

      IF v_camp_owner IS NOT NULL THEN
        PERFORM public.create_system_notification(
          v_camp_owner,
          'INTEGRITY_TERMINATED',
          'notifIntegrityTerminatedTeacher',
          jsonb_build_object(
            'sessionId', NEW.id,
            'campaignId', NEW.campaign_id,
            'campaignTitle', coalesce(v_camp_title, 'Campaign'),
            'studentName', coalesce(v_student_name, 'Student'),
            'strikes', coalesce(NEW.integrity_strikes, 0)
          ),
          'viva_sessions',
          NEW.id,
          'term_teacher:' || NEW.id::text || ':' || coalesce(NEW.integrity_strikes, 0)::text
        );
      END IF;
    END IF;

    PERFORM public.create_system_notification(
      NEW.student_id,
      'SESSION_LOCKED_TERMINATED',
      'notifSessionLockedStudent',
      jsonb_build_object(
        'sessionId', NEW.id,
        'campaignId', NEW.campaign_id,
        'campaignTitle', coalesce(v_camp_title, 'Viva Session'),
        'strikes', coalesce(NEW.integrity_strikes, 0)
      ),
      'viva_sessions',
      NEW.id,
      'term_student:' || NEW.id::text || ':' || coalesce(NEW.integrity_strikes, 0)::text
    );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_viva_session_status_notify ON public.viva_sessions;
CREATE TRIGGER trg_viva_session_status_notify
  AFTER UPDATE OF status ON public.viva_sessions
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_notify_on_session_status();

-- Notification management RPCs
CREATE OR REPLACE FUNCTION public.mark_notification_read(p_notification_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  UPDATE public.notifications
  SET read_at = COALESCE(read_at, now())
  WHERE id = p_notification_id
    AND recipient_id = v_uid;

  RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE ALL ON FUNCTION public.mark_notification_read(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mark_notification_read(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.mark_all_notifications_read()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  UPDATE public.notifications
  SET read_at = now()
  WHERE recipient_id = v_uid
    AND read_at IS NULL;

  RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE ALL ON FUNCTION public.mark_all_notifications_read() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mark_all_notifications_read() TO authenticated;

CREATE OR REPLACE FUNCTION public.update_notification_preferences(
  p_in_app_enabled boolean,
  p_push_opt_in boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  INSERT INTO public.notification_preferences (user_id, in_app_enabled, push_opt_in, updated_at)
  VALUES (v_uid, coalesce(p_in_app_enabled, true), coalesce(p_push_opt_in, false), now())
  ON CONFLICT (user_id) DO UPDATE
    SET in_app_enabled = EXCLUDED.in_app_enabled,
        push_opt_in = EXCLUDED.push_opt_in,
        updated_at = now();

  RETURN jsonb_build_object(
    'ok', true,
    'in_app_enabled', coalesce(p_in_app_enabled, true),
    'push_opt_in', coalesce(p_push_opt_in, false)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.update_notification_preferences(boolean, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_notification_preferences(boolean, boolean) TO authenticated;

-- Extend unlock_terminated_campaign_session so student receives persistent notification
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
  v_session public.viva_sessions%ROWTYPE;
  v_campaign public.campaigns%ROWTYPE;
  v_clean_reason text := NULLIF(trim(coalesce(p_reason, '')), '');
  v_new_retake_count int;
  v_active_attempt_id uuid;
  v_new_deadline timestamptz;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_session
  FROM public.viva_sessions
  WHERE id = p_session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Viva session not found';
  END IF;

  IF v_session.campaign_id IS NOT NULL THEN
    SELECT * INTO v_campaign
    FROM public.campaigns
    WHERE id = v_session.campaign_id;

    IF NOT FOUND OR (v_campaign.owner_teacher_id <> v_uid AND NOT public.is_platform_admin()) THEN
      RAISE EXCEPTION 'Forbidden: only campaign owner teacher or platform admin can unlock terminated sessions';
    END IF;
  ELSIF NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Forbidden: only platform admin can unlock non-campaign sessions';
  END IF;

  IF v_session.status <> 'TERMINATED' THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Session is not currently in TERMINATED state.'
    );
  END IF;

  IF v_clean_reason IS NULL THEN
    v_clean_reason := 'Supervisor verified integrity log and approved supervised retake.';
  END IF;

  v_new_retake_count := coalesce(v_session.retake_count, 0) + 1;

  UPDATE public.viva_sessions
  SET status = 'ANSWERING',
      integrity_strikes = 0,
      terminated_reason = NULL,
      retake_count = v_new_retake_count,
      ended_at = NULL
  WHERE id = v_session.id;

  IF v_session.campaign_id IS NOT NULL THEN
    UPDATE public.enrollments
    SET status = 'in_progress'
    WHERE campaign_id = v_session.campaign_id
      AND student_id = v_session.student_id
      AND status = 'terminated';
  END IF;

  SELECT qa.id INTO v_active_attempt_id
  FROM public.question_attempts qa
  WHERE qa.session_id = v_session.id
    AND NOT EXISTS (
      SELECT 1 FROM public.answer_submissions sub WHERE sub.attempt_id = qa.id
    )
  ORDER BY qa.attempt_index ASC
  LIMIT 1;

  IF v_active_attempt_id IS NOT NULL THEN
    v_new_deadline := now() + make_interval(secs => GREATEST(30, coalesce(v_campaign.seconds_per_question, 120)));
    UPDATE public.question_attempts
    SET deadline_at = GREATEST(deadline_at, v_new_deadline),
        is_timed_out = false
    WHERE id = v_active_attempt_id;
  END IF;

  INSERT INTO public.session_events (session_id, actor_id, event_type, payload_json)
  VALUES (
    v_session.id,
    v_uid,
    'RETAKE_APPROVED_UNLOCKED',
    jsonb_build_object(
      'reason', v_clean_reason,
      'retake_count', v_new_retake_count
    )
  );

  INSERT INTO public.admin_audit_logs (actor_id, action, target_type, target_id, details_json)
  VALUES (
    v_uid,
    'RETAKE_APPROVED_UNLOCKED',
    'viva_sessions',
    v_session.id::text,
    jsonb_build_object(
      'campaign_id', v_session.campaign_id,
      'student_id', v_session.student_id,
      'retake_count', v_new_retake_count,
      'reason', v_clean_reason
    )
  );

  PERFORM public.create_system_notification(
    v_session.student_id,
    'RETAKE_UNLOCKED',
    'notifRetakeUnlockedStudent',
    jsonb_build_object(
      'sessionId', v_session.id,
      'campaignId', v_session.campaign_id,
      'campaignTitle', coalesce(v_campaign.title, 'Campaign Viva'),
      'retakeCount', v_new_retake_count
    ),
    'viva_sessions',
    v_session.id,
    'unlock:' || v_session.id::text || ':' || v_new_retake_count::text
  );

  RETURN jsonb_build_object(
    'ok', true,
    'session_id', v_session.id,
    'status', 'ANSWERING',
    'retake_count', v_new_retake_count
  );
END;
$$;

REVOKE ALL ON FUNCTION public.unlock_terminated_campaign_session(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.unlock_terminated_campaign_session(uuid, text) TO authenticated;

-- ============================================================================
-- 5. Phase 9: Teacher Live Campaign Monitoring Roster & Structured Student POV
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_live_campaign_monitoring_roster(p_campaign_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_campaign public.campaigns%ROWTYPE;
  v_roster jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_campaign
  FROM public.campaigns camp
  WHERE camp.id = p_campaign_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Campaign not found';
  END IF;

  IF v_campaign.owner_teacher_id <> v_uid AND NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Forbidden: only campaign owner teacher or platform admin can monitor this campaign';
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'enrollment_id', e.id,
        'student_id', e.student_id,
        'student_name', coalesce(p.full_name, 'Student'),
        'student_id_number', coalesce(sp.student_id_number, ''),
        'department', coalesce(sp.department, ''),
        'enrollment_status', e.status,
        'enrolled_at', e.enrolled_at,
        'session_id', vs.id,
        'session_status', vs.status,
        'mode', vs.mode,
        'modality', vs.modality,
        'current_difficulty', vs.current_difficulty,
        'integrity_strikes', coalesce(vs.integrity_strikes, 0),
        'integrity_max_strikes', coalesce(vs.integrity_max_strikes, 3),
        'retake_count', coalesce(vs.retake_count, 0),
        'terminated_reason', vs.terminated_reason,
        'started_at', vs.started_at,
        'ended_at', vs.ended_at,
        'total_main_questions', v_campaign.main_question_count,
        'completed_attempts', (
          SELECT COUNT(*)::int
          FROM public.question_attempts qa
          JOIN public.answer_submissions sub ON sub.attempt_id = qa.id
          WHERE qa.session_id = vs.id
        ),
        'active_attempt_index', (
          SELECT qa.attempt_index
          FROM public.question_attempts qa
          WHERE qa.session_id = vs.id
            AND NOT EXISTS (SELECT 1 FROM public.answer_submissions sub WHERE sub.attempt_id = qa.id)
          ORDER BY qa.attempt_index ASC
          LIMIT 1
        ),
        'active_deadline_at', (
          SELECT qa.deadline_at
          FROM public.question_attempts qa
          WHERE qa.session_id = vs.id
            AND NOT EXISTS (SELECT 1 FROM public.answer_submissions sub WHERE sub.attempt_id = qa.id)
          ORDER BY qa.attempt_index ASC
          LIMIT 1
        ),
        'active_tts_completed_at', (
          SELECT qa.tts_completed_at
          FROM public.question_attempts qa
          WHERE qa.session_id = vs.id
            AND NOT EXISTS (SELECT 1 FROM public.answer_submissions sub WHERE sub.attempt_id = qa.id)
          ORDER BY qa.attempt_index ASC
          LIMIT 1
        ),
        'recording_count', (
          SELECT COUNT(*)::int
          FROM public.recording_metadata rm
          WHERE rm.session_id = vs.id
            AND rm.deleted_at IS NULL
        )
      )
      ORDER BY
        CASE WHEN vs.status = 'TERMINATED' THEN 0
             WHEN vs.status IN ('QUESTION_PRESENTED', 'TTS_SPEAKING', 'ANSWERING', 'EVALUATING', 'FOLLOW_UP_OR_NEXT') THEN 1
             WHEN vs.status = 'INTERRUPTED' THEN 2
             WHEN vs.status = 'COMPLETED' THEN 4
             ELSE 3 END,
        e.enrolled_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_roster
  FROM public.enrollments e
  LEFT JOIN public.profiles p ON p.id = e.student_id
  LEFT JOIN public.student_profiles sp ON sp.user_id = e.student_id
  LEFT JOIN LATERAL (
    SELECT s.*
    FROM public.viva_sessions s
    WHERE s.campaign_id = e.campaign_id
      AND s.student_id = e.student_id
    ORDER BY s.started_at DESC
    LIMIT 1
  ) vs ON true
  WHERE e.campaign_id = p_campaign_id;

  RETURN jsonb_build_object(
    'ok', true,
    'server_now_iso', now(),
    'campaign', jsonb_build_object(
      'id', v_campaign.id,
      'title', v_campaign.title,
      'status', v_campaign.status,
      'main_question_count', v_campaign.main_question_count,
      'seconds_per_question', v_campaign.seconds_per_question
    ),
    'roster', v_roster
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_live_campaign_monitoring_roster(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_live_campaign_monitoring_roster(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_student_session_pov(p_session_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_session public.viva_sessions%ROWTYPE;
  v_campaign public.campaigns%ROWTYPE;
  v_course public.courses%ROWTYPE;
  v_student_name text;
  v_student_id_number text;
  v_active_attempt jsonb;
  v_recent_peas jsonb;
  v_recent_integrity jsonb;
  v_recent_events jsonb;
  v_completed jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_session
  FROM public.viva_sessions vs
  WHERE vs.id = p_session_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Session not found';
  END IF;

  IF v_session.campaign_id IS NOT NULL THEN
    SELECT * INTO v_campaign
    FROM public.campaigns camp
    WHERE camp.id = v_session.campaign_id;
  END IF;

  IF NOT (
    public.is_platform_admin()
    OR (v_campaign.id IS NOT NULL AND v_campaign.owner_teacher_id = v_uid)
  ) THEN
    RAISE EXCEPTION 'Forbidden: Student POV supervision is restricted to the campaign owner teacher or platform admin';
  END IF;

  SELECT * INTO v_course FROM public.courses crs WHERE crs.id = v_session.course_id;
  SELECT p.full_name, sp.student_id_number
  INTO v_student_name, v_student_id_number
  FROM public.profiles p
  LEFT JOIN public.student_profiles sp ON sp.user_id = p.id
  WHERE p.id = v_session.student_id;

  SELECT jsonb_build_object(
    'attempt_id', qa.id,
    'attempt_index', qa.attempt_index,
    'is_followup', qa.is_followup,
    'target_difficulty', qa.target_difficulty,
    'duration_seconds', qa.duration_seconds,
    'presented_at', qa.presented_at,
    'deadline_at', qa.deadline_at,
    'tts_completed_at', qa.tts_completed_at,
    'is_timed_out', qa.is_timed_out,
    'origin', q.origin,
    'never_auto_translate', qv.never_auto_translate,
    'max_marks', qv.max_marks,
    'student_visible_prompt', COALESCE(NULLIF(trim(qa.followup_prompt), ''), qv.student_visible_prompt)
  )
  INTO v_active_attempt
  FROM public.question_attempts qa
  JOIN public.question_versions qv ON qv.id = qa.question_version_id
  JOIN public.questions q ON q.id = qv.question_id
  WHERE qa.session_id = v_session.id
    AND NOT EXISTS (SELECT 1 FROM public.answer_submissions sub WHERE sub.attempt_id = qa.id)
  ORDER BY qa.attempt_index ASC
  LIMIT 1;

  SELECT COALESCE(jsonb_agg(sub_row ORDER BY sub_row.attempt_index ASC), '[]'::jsonb)
  INTO v_completed
  FROM (
    SELECT
      qa.attempt_index,
      qa.is_followup,
      COALESCE(NULLIF(trim(qa.followup_prompt), ''), qv.student_visible_prompt) AS student_visible_prompt,
      sub.submitted_at,
      sub.is_timeout_submission,
      ev.classification,
      ev.score,
      ev.max_score,
      ev.uncertainty_flag
    FROM public.question_attempts qa
    JOIN public.question_versions qv ON qv.id = qa.question_version_id
    JOIN public.answer_submissions sub ON sub.attempt_id = qa.id
    LEFT JOIN public.answer_evaluations ev ON ev.submission_id = sub.id
    WHERE qa.session_id = v_session.id
    ORDER BY qa.attempt_index ASC
  ) sub_row;

  SELECT COALESCE(jsonb_agg(row_to_json(pm_row)::jsonb), '[]'::jsonb)
  INTO v_recent_peas
  FROM (
    SELECT pm.id, pm.perceived_intent, pm.selected_action, pm.decision_latency_ms, pm.created_at
    FROM public.peas_metrics pm
    WHERE pm.session_id = v_session.id
    ORDER BY pm.created_at DESC
    LIMIT 6
  ) pm_row;

  SELECT COALESCE(jsonb_agg(row_to_json(ac_row)::jsonb), '[]'::jsonb)
  INTO v_recent_integrity
  FROM (
    SELECT ac.id, ac.signal_type, ac.confidence, ac.metadata_json, ac.created_at
    FROM public.anti_cheating_events ac
    WHERE ac.session_id = v_session.id
    ORDER BY ac.created_at DESC
    LIMIT 8
  ) ac_row;

  SELECT COALESCE(jsonb_agg(row_to_json(se_row)::jsonb), '[]'::jsonb)
  INTO v_recent_events
  FROM (
    SELECT se.id, se.event_type, se.payload_json, se.created_at
    FROM public.session_events se
    WHERE se.session_id = v_session.id
    ORDER BY se.created_at DESC
    LIMIT 8
  ) se_row;

  RETURN jsonb_build_object(
    'ok', true,
    'server_now_iso', now(),
    'pov_kind', 'structured_session_state',
    'pov_disclaimer', 'Synchronized structured Viva UI telemetry (not a live camera/screen stream unless a consented screen recording is separately uploaded).',
    'session', jsonb_build_object(
      'id', v_session.id,
      'campaign_id', v_session.campaign_id,
      'course_code', coalesce(v_course.code, ''),
      'campaign_title', coalesce(v_campaign.title, ''),
      'student_id', v_session.student_id,
      'student_name', coalesce(v_student_name, 'Student'),
      'student_id_number', coalesce(v_student_id_number, ''),
      'status', v_session.status,
      'mode', v_session.mode,
      'modality', v_session.modality,
      'current_difficulty', v_session.current_difficulty,
      'integrity_strikes', coalesce(v_session.integrity_strikes, 0),
      'integrity_max_strikes', coalesce(v_session.integrity_max_strikes, 3),
      'retake_count', coalesce(v_session.retake_count, 0),
      'terminated_reason', v_session.terminated_reason,
      'started_at', v_session.started_at,
      'ended_at', v_session.ended_at
    ),
    'active_attempt', v_active_attempt,
    'completed_attempts', v_completed,
    'recent_peas', v_recent_peas,
    'recent_integrity_events', v_recent_integrity,
    'recent_session_events', v_recent_events
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_student_session_pov(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_student_session_pov(uuid) TO authenticated;

-- ============================================================================
-- 6. Phase 9: Consented Screen Recording Metadata & Retention RPCs (RECORD-01)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.register_session_recording(
  p_session_id uuid,
  p_storage_object_path text,
  p_mime_type text,
  p_byte_size bigint,
  p_consent_granted_at timestamptz,
  p_retention_days int DEFAULT 30
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_session public.viva_sessions%ROWTYPE;
  v_clean_path text := trim(coalesce(p_storage_object_path, ''));
  v_days int := LEAST(90, GREATEST(1, coalesce(p_retention_days, 30)));
  v_rec_id uuid;
  v_retention timestamptz;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_session
  FROM public.viva_sessions vs
  WHERE vs.id = p_session_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Viva session not found';
  END IF;

  IF v_session.student_id <> v_uid THEN
    RAISE EXCEPTION 'Forbidden: only the student owning the session may register a consented recording';
  END IF;

  IF position(v_uid::text || '/' || p_session_id::text || '/' IN v_clean_path) <> 1 THEN
    RAISE EXCEPTION 'Invalid recording object path: must be scoped under userId/sessionId/';
  END IF;

  IF p_consent_granted_at IS NULL THEN
    RAISE EXCEPTION 'Explicit student consent timestamp is required before registering a recording';
  END IF;

  IF p_byte_size IS NULL OR p_byte_size <= 0 OR p_byte_size > 52428800 THEN
    RAISE EXCEPTION 'Recording size must be between 1 byte and 50 MB';
  END IF;

  v_retention := now() + make_interval(days => v_days);

  INSERT INTO public.recording_metadata (
    session_id,
    student_id,
    consent_granted_at,
    storage_bucket,
    storage_object_path,
    mime_type,
    byte_size,
    retention_until
  )
  VALUES (
    p_session_id,
    v_uid,
    p_consent_granted_at,
    'session-recordings',
    v_clean_path,
    coalesce(NULLIF(trim(p_mime_type), ''), 'video/webm'),
    p_byte_size,
    v_retention
  )
  RETURNING id INTO v_rec_id;

  INSERT INTO public.session_events (session_id, actor_id, event_type, payload_json)
  VALUES (
    p_session_id,
    v_uid,
    'SCREEN_RECORDING_SAVED',
    jsonb_build_object(
      'recording_id', v_rec_id,
      'byte_size', p_byte_size,
      'consent_granted_at', p_consent_granted_at,
      'retention_until', v_retention
    )
  );

  RETURN jsonb_build_object(
    'ok', true,
    'recording_id', v_rec_id,
    'retention_until', v_retention
  );
END;
$$;

REVOKE ALL ON FUNCTION public.register_session_recording(uuid, text, text, bigint, timestamptz, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.register_session_recording(uuid, text, text, bigint, timestamptz, int) TO authenticated;

CREATE OR REPLACE FUNCTION public.list_session_recordings(
  p_session_id uuid DEFAULT NULL,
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
  v_rows jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', rm.id,
        'session_id', rm.session_id,
        'student_id', rm.student_id,
        'student_name', coalesce(p.full_name, 'Student'),
        'campaign_id', vs.campaign_id,
        'campaign_title', coalesce(camp.title, ''),
        'course_code', coalesce(crs.code, ''),
        'consent_granted_at', rm.consent_granted_at,
        'storage_bucket', rm.storage_bucket,
        'storage_object_path', rm.storage_object_path,
        'mime_type', rm.mime_type,
        'byte_size', rm.byte_size,
        'retention_until', rm.retention_until,
        'created_at', rm.created_at
      )
      ORDER BY rm.created_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_rows
  FROM public.recording_metadata rm
  JOIN public.viva_sessions vs ON vs.id = rm.session_id
  LEFT JOIN public.courses crs ON crs.id = vs.course_id
  LEFT JOIN public.campaigns camp ON camp.id = vs.campaign_id
  LEFT JOIN public.profiles p ON p.id = rm.student_id
  WHERE rm.deleted_at IS NULL
    AND (p_session_id IS NULL OR rm.session_id = p_session_id)
    AND (p_campaign_id IS NULL OR vs.campaign_id = p_campaign_id)
    AND (
      rm.student_id = v_uid
      OR public.is_platform_admin()
      OR (camp.id IS NOT NULL AND camp.owner_teacher_id = v_uid)
    );

  RETURN jsonb_build_object('ok', true, 'recordings', v_rows);
END;
$$;

REVOKE ALL ON FUNCTION public.list_session_recordings(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_session_recordings(uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.soft_delete_session_recording(
  p_recording_id uuid,
  p_reason text DEFAULT 'Deleted by authorized owner or supervisor'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_rec public.recording_metadata%ROWTYPE;
  v_camp_owner uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_rec
  FROM public.recording_metadata rm
  WHERE rm.id = p_recording_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Recording metadata not found';
  END IF;

  SELECT camp.owner_teacher_id INTO v_camp_owner
  FROM public.viva_sessions vs
  LEFT JOIN public.campaigns camp ON camp.id = vs.campaign_id
  WHERE vs.id = v_rec.session_id;

  IF NOT (
    v_rec.student_id = v_uid
    OR public.is_platform_admin()
    OR (v_camp_owner IS NOT NULL AND v_camp_owner = v_uid)
  ) THEN
    RAISE EXCEPTION 'Forbidden: you are not authorized to delete this recording';
  END IF;

  UPDATE public.recording_metadata
  SET deleted_at = now()
  WHERE id = v_rec.id;

  INSERT INTO public.admin_audit_logs (actor_id, action, target_type, target_id, details_json)
  VALUES (
    v_uid,
    'RECORDING_DELETED',
    'recording_metadata',
    v_rec.id::text,
    jsonb_build_object(
      'session_id', v_rec.session_id,
      'storage_object_path', v_rec.storage_object_path,
      'reason', coalesce(NULLIF(trim(p_reason), ''), 'Deleted')
    )
  );

  RETURN jsonb_build_object(
    'ok', true,
    'recording_id', v_rec.id,
    'storage_bucket', v_rec.storage_bucket,
    'storage_object_path', v_rec.storage_object_path
  );
END;
$$;

REVOKE ALL ON FUNCTION public.soft_delete_session_recording(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.soft_delete_session_recording(uuid, text) TO authenticated;

-- ============================================================================
-- 7. Phase 10: Student Session History, Authorized Reports & Teacher Analytics
-- ============================================================================

CREATE OR REPLACE FUNCTION public.list_student_session_history()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_rows jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'session_id', vs.id,
        'campaign_id', vs.campaign_id,
        'campaign_title', coalesce(camp.title, ''),
        'course_id', vs.course_id,
        'course_code', coalesce(crs.code, ''),
        'course_title_en', coalesce(crs.title_en, ''),
        'course_title_bn', coalesce(crs.title_bn, ''),
        'mode', vs.mode,
        'modality', vs.modality,
        'status', vs.status,
        'preset', coalesce(vs.config_json->>'preset', 'campaign'),
        'current_difficulty', vs.current_difficulty,
        'started_at', vs.started_at,
        'ended_at', vs.ended_at,
        'attempt_count', (
          SELECT COUNT(*)::int
          FROM public.question_attempts qa
          JOIN public.answer_submissions sub ON sub.attempt_id = qa.id
          WHERE qa.session_id = vs.id
        ),
        'total_score', COALESCE((
          SELECT SUM(ev.score)::numeric(8,2)
          FROM public.question_attempts qa
          JOIN public.answer_submissions sub ON sub.attempt_id = qa.id
          JOIN public.answer_evaluations ev ON ev.submission_id = sub.id
          WHERE qa.session_id = vs.id
        ), 0),
        'total_max_score', COALESCE((
          SELECT SUM(ev.max_score)::numeric(8,2)
          FROM public.question_attempts qa
          JOIN public.answer_submissions sub ON sub.attempt_id = qa.id
          JOIN public.answer_evaluations ev ON ev.submission_id = sub.id
          WHERE qa.session_id = vs.id
        ), 0),
        'integrity_strikes', coalesce(vs.integrity_strikes, 0),
        'retake_count', coalesce(vs.retake_count, 0)
      )
      ORDER BY vs.started_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_rows
  FROM public.viva_sessions vs
  LEFT JOIN public.courses crs ON crs.id = vs.course_id
  LEFT JOIN public.campaigns camp ON camp.id = vs.campaign_id
  WHERE vs.student_id = v_uid;

  RETURN jsonb_build_object('ok', true, 'sessions', v_rows);
END;
$$;

REVOKE ALL ON FUNCTION public.list_student_session_history() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_student_session_history() TO authenticated;

CREATE OR REPLACE FUNCTION public.get_session_report_data(p_session_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_session public.viva_sessions%ROWTYPE;
  v_campaign public.campaigns%ROWTYPE;
  v_course public.courses%ROWTYPE;
  v_student_name text;
  v_student_id_number text;
  v_department text;
  v_attempts jsonb;
  v_fp_count int := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_session
  FROM public.viva_sessions vs
  WHERE vs.id = p_session_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Viva session not found';
  END IF;

  IF v_session.campaign_id IS NOT NULL THEN
    SELECT * INTO v_campaign
    FROM public.campaigns camp
    WHERE camp.id = v_session.campaign_id;
  END IF;

  IF NOT (
    v_session.student_id = v_uid
    OR public.is_platform_admin()
    OR (v_campaign.id IS NOT NULL AND v_campaign.owner_teacher_id = v_uid)
  ) THEN
    RAISE EXCEPTION 'Forbidden: you are not authorized to access this Viva session report';
  END IF;

  SELECT * INTO v_course FROM public.courses crs WHERE crs.id = v_session.course_id;
  SELECT p.full_name, sp.student_id_number, sp.department
  INTO v_student_name, v_student_id_number, v_department
  FROM public.profiles p
  LEFT JOIN public.student_profiles sp ON sp.user_id = p.id
  WHERE p.id = v_session.student_id;

  SELECT COUNT(*)::int INTO v_fp_count
  FROM public.anti_cheating_events ac
  WHERE ac.session_id = v_session.id
    AND ac.confidence = 'ambiguous';

  SELECT COALESCE(jsonb_agg(att_row ORDER BY att_row.attempt_index ASC), '[]'::jsonb)
  INTO v_attempts
  FROM (
    SELECT
      qa.id AS attempt_id,
      qa.attempt_index,
      qa.is_followup,
      qa.target_difficulty,
      q.origin,
      qv.version_number,
      qv.never_auto_translate,
      COALESCE(NULLIF(trim(qa.followup_prompt), ''), qv.student_visible_prompt) AS student_visible_prompt,
      COALESCE(tp.title_en, 'General') AS topic_title_en,
      COALESCE(tp.title_bn, 'সাধারণ') AS topic_title_bn,
      sub.id AS submission_id,
      sub.answer_text,
      sub.voice_transcript,
      sub.student_confidence,
      sub.submitted_at,
      sub.is_timeout_submission,
      ev.id AS evaluation_id,
      ev.classification,
      ev.score,
      ev.max_score,
      ev.feedback_text,
      ev.rubric_evidence_json,
      ev.uncertainty_flag,
      ap.id AS appeal_id,
      ap.status AS appeal_status,
      ap.adjusted_score AS appeal_adjusted_score,
      ap.reviewer_notes AS appeal_reviewer_notes
    FROM public.question_attempts qa
    JOIN public.question_versions qv ON qv.id = qa.question_version_id
    JOIN public.questions q ON q.id = qv.question_id
    LEFT JOIN public.topics tp ON tp.id = q.topic_id
    JOIN public.answer_submissions sub ON sub.attempt_id = qa.id
    LEFT JOIN public.answer_evaluations ev ON ev.submission_id = sub.id
    LEFT JOIN public.evaluation_appeals ap ON ap.submission_id = sub.id
    WHERE qa.session_id = v_session.id
    ORDER BY qa.attempt_index ASC
  ) att_row;

  RETURN jsonb_build_object(
    'ok', true,
    'generated_at_iso', now(),
    'session', jsonb_build_object(
      'id', v_session.id,
      'campaign_id', v_session.campaign_id,
      'campaign_title', coalesce(v_campaign.title, ''),
      'course_id', v_session.course_id,
      'course_code', coalesce(v_course.code, ''),
      'course_title_en', coalesce(v_course.title_en, ''),
      'course_title_bn', coalesce(v_course.title_bn, ''),
      'mode', v_session.mode,
      'modality', v_session.modality,
      'preset', coalesce(v_session.config_json->>'preset', 'campaign'),
      'status', v_session.status,
      'current_difficulty', v_session.current_difficulty,
      'started_at', v_session.started_at,
      'ended_at', v_session.ended_at,
      'integrity_strikes', coalesce(v_session.integrity_strikes, 0),
      'integrity_max_strikes', coalesce(v_session.integrity_max_strikes, 3),
      'retake_count', coalesce(v_session.retake_count, 0),
      'false_positive_protected_events', v_fp_count
    ),
    'student', jsonb_build_object(
      'id', v_session.student_id,
      'full_name', coalesce(v_student_name, 'Student'),
      'student_id_number', coalesce(v_student_id_number, ''),
      'department', coalesce(v_department, '')
    ),
    'attempts', v_attempts
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_session_report_data(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_session_report_data(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_teacher_campaign_analytics(p_campaign_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_campaign public.campaigns%ROWTYPE;
  v_total_enrolled int := 0;
  v_completed_sessions int := 0;
  v_terminated_sessions int := 0;
  v_active_sessions int := 0;
  v_avg_pct numeric(6,2) := 0;
  v_uncertainty_count int := 0;
  v_pending_appeals int := 0;
  v_concept_gaps jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_campaign FROM public.campaigns camp WHERE camp.id = p_campaign_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Campaign not found';
  END IF;

  IF v_campaign.owner_teacher_id <> v_uid AND NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Forbidden: analytics restricted to campaign owner or platform admin';
  END IF;

  SELECT COUNT(*)::int INTO v_total_enrolled FROM public.enrollments e WHERE e.campaign_id = p_campaign_id;

  SELECT
    COUNT(*) FILTER (WHERE vs.status = 'COMPLETED')::int,
    COUNT(*) FILTER (WHERE vs.status = 'TERMINATED')::int,
    COUNT(*) FILTER (WHERE vs.status IN ('QUESTION_PRESENTED', 'TTS_SPEAKING', 'ANSWERING', 'EVALUATING', 'FOLLOW_UP_OR_NEXT', 'INTERRUPTED'))::int
  INTO v_completed_sessions, v_terminated_sessions, v_active_sessions
  FROM public.viva_sessions vs
  WHERE vs.campaign_id = p_campaign_id;

  SELECT COALESCE(
    AVG(
      CASE WHEN sess_totals.max_s > 0 THEN (sess_totals.tot_s / sess_totals.max_s) * 100 ELSE 0 END
    )::numeric(6,2),
    0
  )
  INTO v_avg_pct
  FROM (
    SELECT
      vs.id,
      COALESCE(SUM(ev.score), 0) AS tot_s,
      COALESCE(SUM(ev.max_score), 0) AS max_s
    FROM public.viva_sessions vs
    JOIN public.question_attempts qa ON qa.session_id = vs.id
    JOIN public.answer_submissions sub ON sub.attempt_id = qa.id
    JOIN public.answer_evaluations ev ON ev.submission_id = sub.id
    WHERE vs.campaign_id = p_campaign_id
    GROUP BY vs.id
  ) sess_totals;

  SELECT COUNT(*)::int INTO v_uncertainty_count
  FROM public.viva_sessions vs
  JOIN public.question_attempts qa ON qa.session_id = vs.id
  JOIN public.answer_submissions sub ON sub.attempt_id = qa.id
  JOIN public.answer_evaluations ev ON ev.submission_id = sub.id
  WHERE vs.campaign_id = p_campaign_id
    AND ev.uncertainty_flag = true;

  SELECT COUNT(*)::int INTO v_pending_appeals
  FROM public.evaluation_appeals ap
  WHERE ap.campaign_id = p_campaign_id
    AND ap.status = 'pending';

  SELECT COALESCE(jsonb_agg(row_to_json(g)::jsonb), '[]'::jsonb)
  INTO v_concept_gaps
  FROM (
    SELECT
      gap_concept AS concept,
      COUNT(*)::int AS miss_count
    FROM public.viva_sessions vs
    JOIN public.question_attempts qa ON qa.session_id = vs.id
    JOIN public.answer_submissions sub ON sub.attempt_id = qa.id
    JOIN public.answer_evaluations ev ON ev.submission_id = sub.id
    CROSS JOIN LATERAL jsonb_array_elements_text(
      COALESCE(ev.rubric_evidence_json->'missingConcepts', '[]'::jsonb)
    ) AS gap_concept
    WHERE vs.campaign_id = p_campaign_id
    GROUP BY gap_concept
    ORDER BY COUNT(*) DESC
    LIMIT 8
  ) g;

  RETURN jsonb_build_object(
    'ok', true,
    'campaign_id', p_campaign_id,
    'total_enrolled', v_total_enrolled,
    'completed_sessions', v_completed_sessions,
    'terminated_sessions', v_terminated_sessions,
    'active_sessions', v_active_sessions,
    'average_score_percent', v_avg_pct,
    'uncertainty_flagged_attempts', v_uncertainty_count,
    'pending_appeals', v_pending_appeals,
    'top_missing_concepts', v_concept_gaps
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_teacher_campaign_analytics(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_teacher_campaign_analytics(uuid) TO authenticated;

-- ============================================================================
-- 8. Phase 13: DIF-07 Appeals RPCs & DIF-06 Blueprint Audit RPC
-- ============================================================================

CREATE OR REPLACE FUNCTION public.submit_evaluation_appeal(
  p_submission_id uuid,
  p_reason_text text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_clean_reason text := trim(coalesce(p_reason_text, ''));
  v_sub public.answer_submissions%ROWTYPE;
  v_ev public.answer_evaluations%ROWTYPE;
  v_session public.viva_sessions%ROWTYPE;
  v_camp_owner uuid;
  v_camp_title text;
  v_appeal_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF char_length(v_clean_reason) < 10 THEN
    RAISE EXCEPTION 'Appeal justification must be at least 10 characters.';
  END IF;

  SELECT * INTO v_sub FROM public.answer_submissions sub WHERE sub.id = p_submission_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Submission not found';
  END IF;

  IF v_sub.student_id <> v_uid THEN
    RAISE EXCEPTION 'Forbidden: you can only appeal your own answer evaluations';
  END IF;

  SELECT * INTO v_ev FROM public.answer_evaluations ev WHERE ev.submission_id = v_sub.id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Evaluation record not found for submission';
  END IF;

  SELECT vs.* INTO v_session
  FROM public.question_attempts qa
  JOIN public.viva_sessions vs ON vs.id = qa.session_id
  WHERE qa.id = v_sub.attempt_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Session not found';
  END IF;

  INSERT INTO public.evaluation_appeals (
    submission_id,
    evaluation_id,
    session_id,
    student_id,
    campaign_id,
    course_id,
    reason_text,
    status,
    original_score,
    max_score
  )
  VALUES (
    v_sub.id,
    v_ev.id,
    v_session.id,
    v_uid,
    v_session.campaign_id,
    v_session.course_id,
    v_clean_reason,
    'pending',
    v_ev.score,
    v_ev.max_score
  )
  ON CONFLICT (submission_id) DO NOTHING
  RETURNING id INTO v_appeal_id;

  IF v_appeal_id IS NULL THEN
    RAISE EXCEPTION 'An evaluation appeal already exists for this answer submission';
  END IF;

  IF v_session.campaign_id IS NOT NULL THEN
    SELECT camp.owner_teacher_id, camp.title
    INTO v_camp_owner, v_camp_title
    FROM public.campaigns camp
    WHERE camp.id = v_session.campaign_id;

    IF v_camp_owner IS NOT NULL THEN
      PERFORM public.create_system_notification(
        v_camp_owner,
        'APPEAL_SUBMITTED',
        'notifAppealSubmittedTeacher',
        jsonb_build_object(
          'appealId', v_appeal_id,
          'sessionId', v_session.id,
          'campaignTitle', coalesce(v_camp_title, 'Campaign')
        ),
        'evaluation_appeals',
        v_appeal_id,
        'appeal_sub:' || v_appeal_id::text
      );
    END IF;
  END IF;

  RETURN jsonb_build_object('ok', true, 'appeal_id', v_appeal_id, 'status', 'pending');
END;
$$;

REVOKE ALL ON FUNCTION public.submit_evaluation_appeal(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_evaluation_appeal(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.list_evaluation_appeals(p_course_id uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_rows jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', ap.id,
        'submission_id', ap.submission_id,
        'evaluation_id', ap.evaluation_id,
        'session_id', ap.session_id,
        'student_id', ap.student_id,
        'student_name', coalesce(p.full_name, 'Student'),
        'campaign_id', ap.campaign_id,
        'campaign_title', coalesce(camp.title, ''),
        'course_id', ap.course_id,
        'course_code', coalesce(crs.code, ''),
        'reason_text', ap.reason_text,
        'status', ap.status,
        'original_score', ap.original_score,
        'adjusted_score', ap.adjusted_score,
        'max_score', ap.max_score,
        'reviewer_notes', ap.reviewer_notes,
        'reviewed_at', ap.reviewed_at,
        'created_at', ap.created_at,
        'prompt_excerpt', left(COALESCE(NULLIF(trim(qa.followup_prompt), ''), qv.student_visible_prompt), 180),
        'answer_excerpt', left(COALESCE(sub.answer_text, ''), 220),
        'classification', ev.classification,
        'feedback_text', ev.feedback_text
      )
      ORDER BY
        CASE WHEN ap.status = 'pending' THEN 0 ELSE 1 END,
        ap.created_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_rows
  FROM public.evaluation_appeals ap
  JOIN public.answer_submissions sub ON sub.id = ap.submission_id
  JOIN public.question_attempts qa ON qa.id = sub.attempt_id
  JOIN public.question_versions qv ON qv.id = qa.question_version_id
  JOIN public.answer_evaluations ev ON ev.id = ap.evaluation_id
  LEFT JOIN public.courses crs ON crs.id = ap.course_id
  LEFT JOIN public.campaigns camp ON camp.id = ap.campaign_id
  LEFT JOIN public.profiles p ON p.id = ap.student_id
  WHERE (p_course_id IS NULL OR ap.course_id = p_course_id)
    AND (
      ap.student_id = v_uid
      OR public.is_platform_admin()
      OR crs.owner_teacher_id = v_uid
      OR (camp.id IS NOT NULL AND camp.owner_teacher_id = v_uid)
    );

  RETURN jsonb_build_object('ok', true, 'appeals', v_rows);
END;
$$;

REVOKE ALL ON FUNCTION public.list_evaluation_appeals(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_evaluation_appeals(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.resolve_evaluation_appeal(
  p_appeal_id uuid,
  p_decision text,
  p_adjusted_score numeric DEFAULT NULL,
  p_reviewer_notes text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_ap public.evaluation_appeals%ROWTYPE;
  v_course_owner uuid;
  v_camp_owner uuid;
  v_notes text := trim(coalesce(p_reviewer_notes, ''));
  v_final_score numeric(6,2);
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_decision NOT IN ('upheld', 'adjusted', 'dismissed') THEN
    RAISE EXCEPTION 'Invalid appeal decision: must be upheld, adjusted, or dismissed';
  END IF;

  IF char_length(v_notes) < 5 THEN
    RAISE EXCEPTION 'Reviewer explanation (at least 5 characters) is required for audit trail';
  END IF;

  SELECT * INTO v_ap FROM public.evaluation_appeals ap WHERE ap.id = p_appeal_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Appeal not found';
  END IF;

  SELECT crs.owner_teacher_id INTO v_course_owner FROM public.courses crs WHERE crs.id = v_ap.course_id;
  IF v_ap.campaign_id IS NOT NULL THEN
    SELECT camp.owner_teacher_id INTO v_camp_owner FROM public.campaigns camp WHERE camp.id = v_ap.campaign_id;
  END IF;

  IF NOT (
    public.is_platform_admin()
    OR (v_course_owner IS NOT NULL AND v_course_owner = v_uid)
    OR (v_camp_owner IS NOT NULL AND v_camp_owner = v_uid)
  ) THEN
    RAISE EXCEPTION 'Forbidden: only the course/campaign teacher or platform admin can resolve appeals';
  END IF;

  IF p_decision = 'adjusted' THEN
    IF p_adjusted_score IS NULL OR p_adjusted_score < 0 OR p_adjusted_score > v_ap.max_score THEN
      RAISE EXCEPTION 'Adjusted score must be between 0 and max_score (%)', v_ap.max_score;
    END IF;
    v_final_score := round(p_adjusted_score, 2);

    UPDATE public.answer_evaluations
    SET score = v_final_score,
        uncertainty_flag = false,
        feedback_text = feedback_text || E'\n[Instructor Review Override: ' || v_notes || ']'
    WHERE id = v_ap.evaluation_id;
  ELSE
    v_final_score := NULL;
  END IF;

  UPDATE public.evaluation_appeals
  SET status = p_decision,
      adjusted_score = v_final_score,
      reviewer_id = v_uid,
      reviewer_notes = v_notes,
      reviewed_at = now()
  WHERE id = v_ap.id;

  INSERT INTO public.admin_audit_logs (actor_id, action, target_type, target_id, details_json)
  VALUES (
    v_uid,
    'APPEAL_RESOLVED',
    'evaluation_appeals',
    v_ap.id::text,
    jsonb_build_object(
      'decision', p_decision,
      'original_score', v_ap.original_score,
      'adjusted_score', v_final_score,
      'max_score', v_ap.max_score,
      'reviewer_notes', v_notes
    )
  );

  PERFORM public.create_system_notification(
    v_ap.student_id,
    'APPEAL_RESOLVED',
    'notifAppealResolvedStudent',
    jsonb_build_object(
      'appealId', v_ap.id,
      'sessionId', v_ap.session_id,
      'decision', p_decision,
      'originalScore', v_ap.original_score,
      'adjustedScore', v_final_score,
      'maxScore', v_ap.max_score
    ),
    'evaluation_appeals',
    v_ap.id,
    'appeal_res:' || v_ap.id::text || ':' || p_decision
  );

  RETURN jsonb_build_object(
    'ok', true,
    'appeal_id', v_ap.id,
    'status', p_decision,
    'adjusted_score', v_final_score
  );
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_evaluation_appeal(uuid, text, numeric, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_evaluation_appeal(uuid, text, numeric, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_course_blueprint_audit(p_course_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_course public.courses%ROWTYPE;
  v_cells jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_course FROM public.courses crs WHERE crs.id = p_course_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Course not found';
  END IF;

  IF NOT (v_course.owner_teacher_id = v_uid OR public.is_approved_teacher() OR public.is_platform_admin()) THEN
    RAISE EXCEPTION 'Forbidden: blueprint audit is restricted to verified teachers and admins';
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'topic_id', tp.id,
        'topic_title_en', tp.title_en,
        'topic_title_bn', tp.title_bn,
        'total_questions', COUNT(q.id)::int,
        'approved_count', COUNT(q.id) FILTER (WHERE q.approval_status = 'approved' AND q.is_archived = false)::int,
        'draft_count', COUNT(q.id) FILTER (WHERE q.approval_status = 'draft' AND q.is_archived = false)::int,
        'easy_approved', COUNT(q.id) FILTER (WHERE q.approval_status = 'approved' AND q.is_archived = false AND q.difficulty = 'easy')::int,
        'normal_approved', COUNT(q.id) FILTER (WHERE q.approval_status = 'approved' AND q.is_archived = false AND q.difficulty = 'normal')::int,
        'hard_approved', COUNT(q.id) FILTER (WHERE q.approval_status = 'approved' AND q.is_archived = false AND q.difficulty = 'hard')::int,
        'source_a_approved', COUNT(q.id) FILTER (WHERE q.approval_status = 'approved' AND q.is_archived = false AND q.origin = 'course_material_ai')::int,
        'source_b_approved', COUNT(q.id) FILTER (WHERE q.approval_status = 'approved' AND q.is_archived = false AND q.origin = 'online_resource_ai')::int,
        'source_c_approved', COUNT(q.id) FILTER (WHERE q.approval_status = 'approved' AND q.is_archived = false AND q.origin = 'teacher_authored')::int
      )
      ORDER BY tp.created_at ASC
    ),
    '[]'::jsonb
  )
  INTO v_cells
  FROM public.topics tp
  LEFT JOIN public.questions q ON q.topic_id = tp.id AND q.course_id = p_course_id
  WHERE tp.course_id = p_course_id
  GROUP BY tp.id, tp.title_en, tp.title_bn, tp.created_at;

  RETURN jsonb_build_object(
    'ok', true,
    'course_id', p_course_id,
    'course_code', v_course.code,
    'topics', v_cells
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_course_blueprint_audit(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_course_blueprint_audit(uuid) TO authenticated;
