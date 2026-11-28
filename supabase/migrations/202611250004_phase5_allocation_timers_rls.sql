-- ============================================================================
-- AI Viva Examiner Agent — Phase 5 Migration
-- ALLOC-01 (Atomic Pinned-First Unique Allocation) & TIMER-01 (Server Deadlines)
-- ============================================================================

-- 1. Extend question_attempts & answer_submissions for server-authoritative timing & idempotency
ALTER TABLE public.question_attempts
  ADD COLUMN IF NOT EXISTS assignment_id uuid REFERENCES public.question_assignments(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS duration_seconds int NOT NULL DEFAULT 120,
  ADD COLUMN IF NOT EXISTS tts_completed_at timestamptz,
  ADD COLUMN IF NOT EXISTS is_timed_out boolean NOT NULL DEFAULT false;

DO $$ BEGIN
  ALTER TABLE public.question_attempts
    ADD CONSTRAINT question_attempts_duration_range CHECK (duration_seconds BETWEEN 20 AND 600);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.answer_submissions
  ADD COLUMN IF NOT EXISTS is_timeout_submission boolean NOT NULL DEFAULT false;

DO $$ BEGIN
  ALTER TABLE public.answer_submissions
    ADD CONSTRAINT answer_submissions_one_per_attempt UNIQUE (attempt_id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS idx_question_assignments_campaign_student
  ON public.question_assignments (campaign_id, student_id, order_index);

CREATE INDEX IF NOT EXISTS idx_viva_sessions_campaign_student
  ON public.viva_sessions (campaign_id, student_id, started_at DESC);

-- 2. Internal helper: build safe student-facing session snapshot (ZERO private rubrics!)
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
  v_active_attempt jsonb := NULL;
  v_completed_attempts jsonb := '[]'::jsonb;
  v_completed_count int := 0;
BEGIN
  SELECT * INTO v_sess
  FROM public.viva_sessions
  WHERE id = p_session_id;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  -- Active attempt: latest attempt for this session without a submission
  SELECT jsonb_build_object(
    'id', qa.id,
    'attempt_index', qa.attempt_index,
    'presented_at', qa.presented_at,
    'deadline_at', qa.deadline_at,
    'tts_completed_at', qa.tts_completed_at,
    'duration_seconds', qa.duration_seconds,
    'is_timed_out', qa.is_timed_out,
    'question_version_id', qv.id,
    'version_number', qv.version_number,
    'student_visible_prompt', qv.student_visible_prompt,
    'never_auto_translate', qv.never_auto_translate,
    'max_marks', qv.max_marks,
    'origin', q.origin,
    'difficulty', q.difficulty,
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
          'student_visible_prompt', qv.student_visible_prompt,
          'never_auto_translate', qv.never_auto_translate,
          'assignment_source', COALESCE(qas.assignment_source::text, 'random'),
          'answer_text', sub.answer_text,
          'voice_transcript', sub.voice_transcript,
          'submitted_at', sub.submitted_at,
          'is_timeout_submission', sub.is_timeout_submission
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
  WHERE qa.session_id = p_session_id;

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
      'started_at', v_sess.started_at,
      'ended_at', v_sess.ended_at
    ),
    'total_questions', p_total_questions,
    'completed_count', v_completed_count,
    'active_attempt', v_active_attempt,
    'completed_attempts', v_completed_attempts
  );
END;
$$;

REVOKE ALL ON FUNCTION public._build_campaign_session_snapshot(uuid, int) FROM PUBLIC;

-- 3. Atomic RPC: Start or Resume Campaign Viva (ALLOC-01 Pinned-First + Unique + TIMER-01)
CREATE OR REPLACE FUNCTION public.start_or_resume_campaign_session(
  p_campaign_id uuid,
  p_modality text DEFAULT 'text'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_camp public.campaigns%ROWTYPE;
  v_enrollment public.enrollments%ROWTYPE;
  v_sess public.viva_sessions%ROWTYPE;
  v_modality text;
  v_assigned_count int := 0;
  v_pinned_rec record;
  v_rand_rec record;
  v_remaining int := 0;
  v_open_attempt public.question_attempts%ROWTYPE;
  v_first_assignment public.question_assignments%ROWTYPE;
  v_next_assignment public.question_assignments%ROWTYPE;
  v_duration int;
  v_next_index int;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  v_modality := CASE
    WHEN p_modality IN ('text', 'voice', 'text_and_voice') THEN p_modality
    ELSE 'text'
  END;

  SELECT * INTO v_camp
  FROM public.campaigns
  WHERE id = p_campaign_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Campaign not found';
  END IF;

  IF v_camp.status IN ('revoked', 'expired', 'closed') THEN
    RAISE EXCEPTION 'Campaign is % and is not accepting Viva sessions', v_camp.status;
  END IF;

  SELECT * INTO v_enrollment
  FROM public.enrollments
  WHERE campaign_id = p_campaign_id AND student_id = v_uid
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'You are not enrolled in this campaign';
  END IF;

  IF v_enrollment.status IN ('completed', 'terminated') THEN
    SELECT * INTO v_sess
    FROM public.viva_sessions
    WHERE campaign_id = p_campaign_id AND student_id = v_uid
    ORDER BY started_at DESC
    LIMIT 1;

    IF FOUND THEN
      RETURN public._build_campaign_session_snapshot(v_sess.id, v_camp.main_question_count);
    END IF;
    RAISE EXCEPTION 'Enrollment is already %', v_enrollment.status;
  END IF;

  -- Check if a resumable session already exists for this student + campaign
  SELECT * INTO v_sess
  FROM public.viva_sessions
  WHERE campaign_id = p_campaign_id
    AND student_id = v_uid
  ORDER BY started_at DESC
  LIMIT 1
  FOR UPDATE;

  IF FOUND THEN
    IF v_sess.status IN ('COMPLETED', 'TERMINATED') THEN
      RETURN public._build_campaign_session_snapshot(v_sess.id, v_camp.main_question_count);
    END IF;

    -- Reconnect recovery: check whether current open attempt expired while disconnected
    SELECT * INTO v_open_attempt
    FROM public.question_attempts qa
    WHERE qa.session_id = v_sess.id
      AND NOT EXISTS (SELECT 1 FROM public.answer_submissions sub WHERE sub.attempt_id = qa.id)
    ORDER BY qa.attempt_index ASC
    LIMIT 1
    FOR UPDATE;

    IF FOUND AND now() > (v_open_attempt.deadline_at + interval '2 seconds') THEN
      UPDATE public.question_attempts
      SET is_timed_out = true
      WHERE id = v_open_attempt.id;

      INSERT INTO public.answer_submissions (
        attempt_id, student_id, idempotency_key, answer_text, is_timeout_submission, submitted_at
      )
      VALUES (
        v_open_attempt.id,
        v_uid,
        gen_random_uuid(),
        '[TIMED OUT WHILE DISCONNECTED]',
        true,
        now()
      )
      ON CONFLICT (attempt_id) DO NOTHING;

      INSERT INTO public.session_events (session_id, actor_id, event_type, payload_json)
      VALUES (
        v_sess.id,
        v_uid,
        'ATTEMPT_TIMED_OUT_ON_RECONNECT',
        jsonb_build_object('attempt_id', v_open_attempt.id, 'attempt_index', v_open_attempt.attempt_index)
      );

      v_next_index := v_open_attempt.attempt_index + 1;
      SELECT * INTO v_next_assignment
      FROM public.question_assignments
      WHERE campaign_id = p_campaign_id
        AND student_id = v_uid
        AND order_index = v_next_index;

      IF FOUND THEN
        v_duration := GREATEST(20, LEAST(600, v_camp.seconds_per_question));
        INSERT INTO public.question_attempts (
          session_id, question_version_id, assignment_id, attempt_index,
          presented_at, deadline_at, duration_seconds
        )
        VALUES (
          v_sess.id, v_next_assignment.question_version_id, v_next_assignment.id, v_next_index,
          now(), now() + make_interval(secs => v_duration), v_duration
        );
        UPDATE public.question_assignments SET presented_at = now() WHERE id = v_next_assignment.id;
        UPDATE public.viva_sessions SET status = 'QUESTION_PRESENTED' WHERE id = v_sess.id;
      ELSE
        UPDATE public.viva_sessions SET status = 'COMPLETED', ended_at = now() WHERE id = v_sess.id;
        UPDATE public.enrollments SET status = 'completed' WHERE id = v_enrollment.id;
      END IF;
    ELSE
      IF v_sess.status = 'INTERRUPTED' THEN
        UPDATE public.viva_sessions SET status = 'ANSWERING' WHERE id = v_sess.id;
        INSERT INTO public.session_events (session_id, actor_id, event_type, payload_json)
        VALUES (v_sess.id, v_uid, 'SESSION_RECOVERED', '{}'::jsonb);
      END IF;
    END IF;

    UPDATE public.enrollments SET status = 'in_progress'
    WHERE id = v_enrollment.id AND status IN ('enrolled', 'ready', 'interrupted');

    RETURN public._build_campaign_session_snapshot(v_sess.id, v_camp.main_question_count);
  END IF;

  -- Brand new session start: campaign must be published or active
  IF v_camp.status NOT IN ('published', 'active') THEN
    RAISE EXCEPTION 'Campaign is currently % and cannot start new Viva sessions', v_camp.status;
  END IF;

  IF v_camp.expires_at IS NOT NULL AND now() > v_camp.expires_at THEN
    RAISE EXCEPTION 'This campaign has expired';
  END IF;

  -- Serialize allocations per campaign so concurrent students never contend or duplicate
  PERFORM pg_advisory_xact_lock(hashtext('alloc:' || p_campaign_id::text));

  SELECT count(*)::int INTO v_assigned_count
  FROM public.question_assignments
  WHERE campaign_id = p_campaign_id AND student_id = v_uid;

  IF v_assigned_count = 0 THEN
    -- Step 1: Allocate Teacher-Pinned TQ-01 questions first (campaign-wide unique)
    FOR v_pinned_rec IN
      SELECT q.id AS question_id, qv.id AS question_version_id
      FROM public.campaign_pinned_questions cpq
      JOIN public.questions q ON q.id = cpq.question_id
      JOIN public.question_versions qv
        ON qv.question_id = q.id AND qv.version_number = q.current_version
      WHERE cpq.campaign_id = p_campaign_id
        AND q.approval_status = 'approved'
        AND q.is_archived = false
        AND NOT EXISTS (
          SELECT 1 FROM public.question_assignments qa
          WHERE qa.campaign_id = p_campaign_id AND qa.question_id = q.id
        )
      ORDER BY cpq.order_priority ASC, cpq.created_at ASC
      LIMIT v_camp.main_question_count
      FOR UPDATE OF q SKIP LOCKED
    LOOP
      INSERT INTO public.question_assignments (
        campaign_id, student_id, question_id, question_version_id,
        assignment_source, order_index, assigned_by
      )
      VALUES (
        p_campaign_id, v_uid, v_pinned_rec.question_id, v_pinned_rec.question_version_id,
        'teacher_pinned', v_assigned_count, v_camp.owner_teacher_id
      );
      v_assigned_count := v_assigned_count + 1;
    END LOOP;

    -- Step 2: Fill remaining slots randomly from eligible approved pool (campaign-wide unique)
    v_remaining := v_camp.main_question_count - v_assigned_count;
    IF v_remaining > 0 THEN
      FOR v_rand_rec IN
        SELECT q.id AS question_id, qv.id AS question_version_id
        FROM public.questions q
        JOIN public.question_versions qv
          ON qv.question_id = q.id AND qv.version_number = q.current_version
        WHERE q.course_id = v_camp.course_id
          AND q.approval_status = 'approved'
          AND q.is_archived = false
          AND q.origin::text IN (
            SELECT jsonb_array_elements_text(v_camp.allowed_sources)
          )
          AND NOT EXISTS (
            SELECT 1 FROM public.question_assignments qa
            WHERE qa.campaign_id = p_campaign_id AND qa.question_id = q.id
          )
        ORDER BY random()
        LIMIT v_remaining
        FOR UPDATE OF q SKIP LOCKED
      LOOP
        INSERT INTO public.question_assignments (
          campaign_id, student_id, question_id, question_version_id,
          assignment_source, order_index, assigned_by
        )
        VALUES (
          p_campaign_id, v_uid, v_rand_rec.question_id, v_rand_rec.question_version_id,
          'random', v_assigned_count, v_camp.owner_teacher_id
        );
        v_assigned_count := v_assigned_count + 1;
      END LOOP;
    END IF;

    IF v_assigned_count < v_camp.main_question_count THEN
      RAISE EXCEPTION 'Insufficient unique approved questions remaining in pool (% allocated of % required)',
        v_assigned_count, v_camp.main_question_count;
    END IF;
  END IF;

  INSERT INTO public.viva_sessions (
    student_id, campaign_id, course_id, mode, modality, status, started_at
  )
  VALUES (
    v_uid, p_campaign_id, v_camp.course_id, 'exam', v_modality, 'QUESTION_PRESENTED', now()
  )
  RETURNING * INTO v_sess;

  SELECT * INTO v_first_assignment
  FROM public.question_assignments
  WHERE campaign_id = p_campaign_id
    AND student_id = v_uid
    AND order_index = 0;

  v_duration := GREATEST(20, LEAST(600, v_camp.seconds_per_question));

  INSERT INTO public.question_attempts (
    session_id, question_version_id, assignment_id, attempt_index,
    presented_at, deadline_at, duration_seconds
  )
  VALUES (
    v_sess.id, v_first_assignment.question_version_id, v_first_assignment.id, 0,
    now(), now() + make_interval(secs => v_duration), v_duration
  );

  UPDATE public.question_assignments
  SET presented_at = now()
  WHERE id = v_first_assignment.id;

  UPDATE public.enrollments
  SET status = 'in_progress'
  WHERE id = v_enrollment.id;

  INSERT INTO public.session_events (session_id, actor_id, event_type, payload_json)
  VALUES (
    v_sess.id,
    v_uid,
    'SESSION_ALLOCATED_AND_STARTED',
    jsonb_build_object(
      'campaign_id', p_campaign_id,
      'allocated_count', v_assigned_count,
      'seconds_per_question', v_duration
    )
  );

  RETURN public._build_campaign_session_snapshot(v_sess.id, v_camp.main_question_count);
END;
$$;

REVOKE ALL ON FUNCTION public.start_or_resume_campaign_session(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.start_or_resume_campaign_session(uuid, text) TO authenticated;

-- 4. Server-Authoritative TTS Completion Timer Offset (Idempotent Single-Use per Attempt)
CREATE OR REPLACE FUNCTION public.mark_attempt_tts_completed(p_attempt_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_attempt public.question_attempts%ROWTYPE;
  v_sess public.viva_sessions%ROWTYPE;
  v_already boolean := false;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT qa.* INTO v_attempt
  FROM public.question_attempts qa
  WHERE qa.id = p_attempt_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Attempt not found';
  END IF;

  SELECT * INTO v_sess
  FROM public.viva_sessions
  WHERE id = v_attempt.session_id
  FOR UPDATE;

  IF v_sess.student_id <> v_uid THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  IF v_sess.status IN ('COMPLETED', 'TERMINATED', 'TIMED_OUT') THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Session is no longer active',
      'server_now_iso', now()
    );
  END IF;

  IF v_attempt.tts_completed_at IS NOT NULL THEN
    v_already := true;
  ELSE
    UPDATE public.question_attempts
    SET tts_completed_at = now(),
        deadline_at = now() + make_interval(secs => v_attempt.duration_seconds)
    WHERE id = p_attempt_id
    RETURNING * INTO v_attempt;

    UPDATE public.viva_sessions
    SET status = 'ANSWERING'
    WHERE id = v_sess.id AND status IN ('QUESTION_PRESENTED', 'TTS_SPEAKING');

    INSERT INTO public.session_events (session_id, actor_id, event_type, payload_json)
    VALUES (
      v_sess.id,
      v_uid,
      'TTS_COMPLETED_TIMER_STARTED',
      jsonb_build_object(
        'attempt_id', p_attempt_id,
        'deadline_at', v_attempt.deadline_at,
        'duration_seconds', v_attempt.duration_seconds
      )
    );
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'attempt_id', v_attempt.id,
    'server_now_iso', now(),
    'tts_completed_at', v_attempt.tts_completed_at,
    'deadline_at', v_attempt.deadline_at,
    'already_started', v_already
  );
END;
$$;

REVOKE ALL ON FUNCTION public.mark_attempt_tts_completed(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mark_attempt_tts_completed(uuid) TO authenticated;

-- 5. Idempotent Server-Authoritative Answer Submission & Next-Attempt Advance
CREATE OR REPLACE FUNCTION public.submit_attempt_answer(
  p_attempt_id uuid,
  p_idempotency_key uuid,
  p_answer_text text,
  p_voice_transcript text DEFAULT NULL,
  p_is_timeout boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_attempt public.question_attempts%ROWTYPE;
  v_sess public.viva_sessions%ROWTYPE;
  v_camp public.campaigns%ROWTYPE;
  v_existing_key public.answer_submissions%ROWTYPE;
  v_existing_attempt_sub public.answer_submissions%ROWTYPE;
  v_next_assignment public.question_assignments%ROWTYPE;
  v_is_late boolean := false;
  v_final_timeout boolean := false;
  v_clean_answer text;
  v_duration int;
  v_next_index int;
  v_snapshot jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_idempotency_key IS NULL THEN
    RAISE EXCEPTION 'Idempotency key is required';
  END IF;

  SELECT qa.* INTO v_attempt
  FROM public.question_attempts qa
  WHERE qa.id = p_attempt_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Attempt not found';
  END IF;

  SELECT * INTO v_sess
  FROM public.viva_sessions
  WHERE id = v_attempt.session_id
  FOR UPDATE;

  IF v_sess.student_id <> v_uid THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  SELECT * INTO v_camp
  FROM public.campaigns
  WHERE id = v_sess.campaign_id;

  -- Idempotency check 1: exact same key already accepted -> return snapshot cleanly
  SELECT * INTO v_existing_key
  FROM public.answer_submissions
  WHERE idempotency_key = p_idempotency_key;

  IF FOUND THEN
    v_snapshot := public._build_campaign_session_snapshot(v_sess.id, v_camp.main_question_count);
    RETURN v_snapshot || jsonb_build_object('duplicate', true);
  END IF;

  -- Idempotency check 2: another key already submitted this attempt -> block double submit
  SELECT * INTO v_existing_attempt_sub
  FROM public.answer_submissions
  WHERE attempt_id = p_attempt_id;

  IF FOUND THEN
    RAISE EXCEPTION 'An answer has already been submitted for this question attempt';
  END IF;

  IF v_sess.status IN ('COMPLETED', 'TERMINATED') THEN
    RAISE EXCEPTION 'Session is already %', v_sess.status;
  END IF;

  v_is_late := (now() > (v_attempt.deadline_at + interval '2 seconds'));
  v_final_timeout := (COALESCE(p_is_timeout, false) OR v_is_late);

  v_clean_answer := trim(COALESCE(p_answer_text, ''));
  IF char_length(v_clean_answer) = 0 AND v_final_timeout THEN
    v_clean_answer := '[TIMED OUT — NO ANSWER SUBMITTED]';
  ELSIF char_length(v_clean_answer) = 0 THEN
    RAISE EXCEPTION 'Answer text cannot be empty before timer expiration';
  END IF;

  IF v_final_timeout THEN
    UPDATE public.question_attempts
    SET is_timed_out = true
    WHERE id = p_attempt_id;
  END IF;

  INSERT INTO public.answer_submissions (
    attempt_id, student_id, idempotency_key, answer_text, voice_transcript, is_timeout_submission, submitted_at
  )
  VALUES (
    p_attempt_id, v_uid, p_idempotency_key, v_clean_answer, NULLIF(trim(COALESCE(p_voice_transcript, '')), ''), v_final_timeout, now()
  );

  INSERT INTO public.session_events (session_id, actor_id, event_type, payload_json)
  VALUES (
    v_sess.id,
    v_uid,
    CASE WHEN v_final_timeout THEN 'ATTEMPT_TIMED_OUT_SUBMITTED' ELSE 'ATTEMPT_ANSWER_SUBMITTED' END,
    jsonb_build_object(
      'attempt_id', p_attempt_id,
      'attempt_index', v_attempt.attempt_index,
      'is_late_server', v_is_late,
      'idempotency_key', p_idempotency_key
    )
  );

  v_next_index := v_attempt.attempt_index + 1;
  SELECT * INTO v_next_assignment
  FROM public.question_assignments
  WHERE campaign_id = v_sess.campaign_id
    AND student_id = v_uid
    AND order_index = v_next_index;

  IF FOUND THEN
    v_duration := GREATEST(20, LEAST(600, v_camp.seconds_per_question));
    INSERT INTO public.question_attempts (
      session_id, question_version_id, assignment_id, attempt_index,
      presented_at, deadline_at, duration_seconds
    )
    VALUES (
      v_sess.id, v_next_assignment.question_version_id, v_next_assignment.id, v_next_index,
      now(), now() + make_interval(secs => v_duration), v_duration
    );

    UPDATE public.question_assignments
    SET presented_at = now()
    WHERE id = v_next_assignment.id;

    UPDATE public.viva_sessions
    SET status = 'QUESTION_PRESENTED'
    WHERE id = v_sess.id;
  ELSE
    UPDATE public.viva_sessions
    SET status = 'COMPLETED',
        ended_at = now()
    WHERE id = v_sess.id;

    UPDATE public.enrollments
    SET status = 'completed'
    WHERE campaign_id = v_sess.campaign_id AND student_id = v_uid;

    INSERT INTO public.session_events (session_id, actor_id, event_type, payload_json)
    VALUES (v_sess.id, v_uid, 'SESSION_COMPLETED', '{}'::jsonb);
  END IF;

  v_snapshot := public._build_campaign_session_snapshot(v_sess.id, v_camp.main_question_count);
  RETURN v_snapshot || jsonb_build_object('duplicate', false, 'timed_out_recorded', v_final_timeout);
END;
$$;

REVOKE ALL ON FUNCTION public.submit_attempt_answer(uuid, uuid, text, text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_attempt_answer(uuid, uuid, text, text, boolean) TO authenticated;

-- 6. Reconnect / Interruption Audit Marker
CREATE OR REPLACE FUNCTION public.report_session_interrupted(
  p_session_id uuid,
  p_reason text DEFAULT 'network_drop'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_sess public.viva_sessions%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_sess
  FROM public.viva_sessions
  WHERE id = p_session_id
  FOR UPDATE;

  IF NOT FOUND OR v_sess.student_id <> v_uid THEN
    RAISE EXCEPTION 'Session not found or forbidden';
  END IF;

  IF v_sess.status IN ('QUESTION_PRESENTED', 'TTS_SPEAKING', 'ANSWERING') THEN
    UPDATE public.viva_sessions
    SET status = 'INTERRUPTED'
    WHERE id = p_session_id;

    INSERT INTO public.session_events (session_id, actor_id, event_type, payload_json)
    VALUES (
      p_session_id,
      v_uid,
      'SESSION_INTERRUPTED',
      jsonb_build_object('reason', left(COALESCE(p_reason, 'network_drop'), 120))
    );
  END IF;

  RETURN jsonb_build_object('ok', true, 'status', 'INTERRUPTED', 'server_now_iso', now());
END;
$$;

REVOKE ALL ON FUNCTION public.report_session_interrupted(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.report_session_interrupted(uuid, text) TO authenticated;
