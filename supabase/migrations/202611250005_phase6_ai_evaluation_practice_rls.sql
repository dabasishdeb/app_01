-- ============================================================================
-- AI Viva Examiner Agent — Phase 6 Migration
-- AI-01 Evaluation, Follow-Ups, Adaptive Difficulty, QSRC-B Citations & RLS Fix
-- ============================================================================

-- 1. Fix unqualified column ambiguity in Phase 2 SELECT RLS policies
DROP POLICY IF EXISTS "campaigns_owner_or_enrolled" ON public.campaigns;
CREATE POLICY "campaigns_owner_or_enrolled" ON public.campaigns
  FOR SELECT TO authenticated
  USING (
    public.campaigns.owner_teacher_id = auth.uid()
    OR public.is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM public.enrollments e
      WHERE e.campaign_id = public.campaigns.id
        AND e.student_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "questions_teacher_manage_or_assigned_student" ON public.questions;
CREATE POLICY "questions_teacher_manage_or_assigned_student" ON public.questions
  FOR SELECT TO authenticated
  USING (
    public.questions.created_by = auth.uid()
    OR public.is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM public.question_assignments qa
      WHERE qa.question_id = public.questions.id
        AND qa.student_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "question_versions_select_authorized" ON public.question_versions;
CREATE POLICY "question_versions_select_authorized" ON public.question_versions
  FOR SELECT TO authenticated
  USING (
    public.question_versions.created_by = auth.uid()
    OR public.is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM public.question_assignments qa
      WHERE qa.question_version_id = public.question_versions.id
        AND qa.student_id = auth.uid()
    )
  );

-- 2. Extend viva_sessions & question_attempts for AI-01 Follow-Ups, Adaptive Difficulty & Practice
ALTER TABLE public.viva_sessions
  ADD COLUMN IF NOT EXISTS config_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS current_difficulty text NOT NULL DEFAULT 'normal';

DO $$ BEGIN
  ALTER TABLE public.viva_sessions
    ADD CONSTRAINT viva_sessions_current_difficulty_chk CHECK (current_difficulty IN ('easy', 'normal', 'hard'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.question_attempts
  ADD COLUMN IF NOT EXISTS is_followup boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS parent_attempt_id uuid REFERENCES public.question_attempts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS followup_prompt text,
  ADD COLUMN IF NOT EXISTS target_difficulty text NOT NULL DEFAULT 'normal';

DO $$ BEGIN
  ALTER TABLE public.question_attempts
    ADD CONSTRAINT question_attempts_target_difficulty_chk CHECK (target_difficulty IN ('easy', 'normal', 'hard'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Allow safe reading of QSRC-B online source citations linked to assigned/session questions
DROP POLICY IF EXISTS "online_refs_authenticated_citation_read" ON public.online_source_refs;
CREATE POLICY "online_refs_authenticated_citation_read" ON public.online_source_refs
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.online_search_runs r
      WHERE r.id = public.online_source_refs.search_run_id
        AND (r.actor_id = auth.uid() OR public.is_platform_admin() OR public.is_approved_teacher())
    )
  );

-- 3. Update _build_campaign_session_snapshot to include follow-up prompt & evaluation feedback (ZERO private rubrics!)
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
    'total_questions', p_total_questions,
    'completed_count', v_completed_count,
    'active_attempt', v_active_attempt,
    'completed_attempts', v_completed_attempts
  );
END;
$$;

REVOKE ALL ON FUNCTION public._build_campaign_session_snapshot(uuid, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public._build_campaign_session_snapshot(uuid, int) TO service_role;
