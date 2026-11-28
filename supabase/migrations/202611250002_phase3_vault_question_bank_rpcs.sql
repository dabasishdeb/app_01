-- ============================================================================
-- AI Viva Examiner Agent — Phase 3 Migration
-- Vault & Question Bank Hardening, Immutability Trigger & Atomic Version RPCs
-- ============================================================================

-- 0. Ensure course academic metadata columns exist on existing databases
ALTER TABLE public.courses
  ADD COLUMN IF NOT EXISTS level_name text NOT NULL DEFAULT '4',
  ADD COLUMN IF NOT EXISTS term_name text NOT NULL DEFAULT '1';

-- 1. Allow Platform Admin alongside Approved Teachers to author/manage courses,
--    topics, questions, rubrics, source refs, and course-materials storage.

DROP POLICY IF EXISTS "courses_teacher_write" ON public.courses;
CREATE POLICY "courses_teacher_write" ON public.courses
  FOR ALL TO authenticated
  USING (
    (owner_teacher_id = auth.uid() AND public.is_approved_teacher())
    OR public.is_platform_admin()
  )
  WITH CHECK (
    (owner_teacher_id = auth.uid() AND public.is_approved_teacher())
    OR public.is_platform_admin()
  );

DROP POLICY IF EXISTS "topics_teacher_write" ON public.topics;
CREATE POLICY "topics_teacher_write" ON public.topics
  FOR ALL TO authenticated
  USING (
    public.is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM public.courses c
      WHERE c.id = course_id AND c.owner_teacher_id = auth.uid() AND public.is_approved_teacher()
    )
  )
  WITH CHECK (
    public.is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM public.courses c
      WHERE c.id = course_id AND c.owner_teacher_id = auth.uid() AND public.is_approved_teacher()
    )
  );

DROP POLICY IF EXISTS "materials_teacher_owner_manage" ON public.course_materials;
CREATE POLICY "materials_teacher_owner_manage" ON public.course_materials
  FOR ALL TO authenticated
  USING (
    (owner_teacher_id = auth.uid() AND public.is_approved_teacher())
    OR public.is_platform_admin()
  )
  WITH CHECK (
    (owner_teacher_id = auth.uid() AND public.is_approved_teacher())
    OR public.is_platform_admin()
  );

DROP POLICY IF EXISTS "questions_teacher_insert_update" ON public.questions;
CREATE POLICY "questions_teacher_insert_update" ON public.questions
  FOR ALL TO authenticated
  USING (
    (created_by = auth.uid() AND public.is_approved_teacher())
    OR public.is_platform_admin()
  )
  WITH CHECK (
    (created_by = auth.uid() AND public.is_approved_teacher())
    OR public.is_platform_admin()
  );

DROP POLICY IF EXISTS "question_versions_teacher_insert" ON public.question_versions;
CREATE POLICY "question_versions_teacher_insert" ON public.question_versions
  FOR INSERT TO authenticated
  WITH CHECK (
    (created_by = auth.uid() AND public.is_approved_teacher())
    OR public.is_platform_admin()
  );

DROP POLICY IF EXISTS "private_rubrics_teacher_owner_or_admin_only" ON public.question_private_rubrics;
CREATE POLICY "private_rubrics_teacher_owner_or_admin_only" ON public.question_private_rubrics
  FOR ALL TO authenticated
  USING (
    public.is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM public.question_versions qv
      WHERE qv.id = question_version_id AND qv.created_by = auth.uid() AND public.is_approved_teacher()
    )
  )
  WITH CHECK (
    public.is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM public.question_versions qv
      WHERE qv.id = question_version_id AND qv.created_by = auth.uid() AND public.is_approved_teacher()
    )
  );

DROP POLICY IF EXISTS "question_source_refs_teacher_insert" ON public.question_source_refs;
CREATE POLICY "question_source_refs_teacher_insert" ON public.question_source_refs
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM public.question_versions qv
      WHERE qv.id = question_version_id AND qv.created_by = auth.uid() AND public.is_approved_teacher()
    )
  );

DROP POLICY IF EXISTS "storage_course_materials_teacher_owner" ON storage.objects;
CREATE POLICY "storage_course_materials_teacher_owner" ON storage.objects
  FOR ALL TO authenticated
  USING (
    bucket_id = 'course-materials'
    AND (
      ((auth.uid())::text = (storage.foldername(name))[1] AND public.is_approved_teacher())
      OR public.is_platform_admin()
    )
  )
  WITH CHECK (
    bucket_id = 'course-materials'
    AND (
      ((auth.uid())::text = (storage.foldername(name))[1] AND public.is_approved_teacher())
      OR public.is_platform_admin()
    )
  );

-- 2. Enforce Immutability on question_versions (TQ-01 Requirement)
--    Once created, a question_version row can NEVER be updated or deleted directly.
CREATE OR REPLACE FUNCTION public.prevent_question_version_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'question_versions rows are immutable; create a new version instead.';
END;
$$;

DROP TRIGGER IF EXISTS trg_immutable_question_versions ON public.question_versions;
CREATE TRIGGER trg_immutable_question_versions
  BEFORE UPDATE OR DELETE ON public.question_versions
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_question_version_mutation();

-- 3. Atomic RPC: Create Question + Version 1 + Private Rubric + Optional Source Provenance
CREATE OR REPLACE FUNCTION public.create_question_with_version(
  p_course_id uuid,
  p_topic_id uuid,
  p_origin public.question_origin,
  p_difficulty text,
  p_language text,
  p_student_visible_prompt text,
  p_never_auto_translate boolean,
  p_max_marks numeric,
  p_recommended_seconds int,
  p_reference_answer text,
  p_expected_concepts jsonb,
  p_marking_rubric text,
  p_follow_up_guidance text DEFAULT NULL,
  p_examiner_notes text DEFAULT NULL,
  p_generation_model text DEFAULT NULL,
  p_initial_status public.approval_status DEFAULT 'draft',
  p_material_chunk_id uuid DEFAULT NULL,
  p_page_number int DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_is_admin boolean := public.is_platform_admin();
  v_course_owner uuid;
  v_question_id uuid;
  v_version_id uuid;
  v_status public.approval_status;
BEGIN
  IF v_uid IS NULL OR (NOT public.is_approved_teacher() AND NOT v_is_admin) THEN
    RAISE EXCEPTION 'Approved teacher or platform admin role required';
  END IF;

  SELECT owner_teacher_id INTO v_course_owner
  FROM public.courses
  WHERE id = p_course_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Course not found';
  END IF;

  IF v_course_owner <> v_uid AND NOT v_is_admin THEN
    RAISE EXCEPTION 'Forbidden: you do not own this course';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.topics WHERE id = p_topic_id AND course_id = p_course_id
  ) THEN
    RAISE EXCEPTION 'Topic does not belong to the specified course';
  END IF;

  -- AI-generated questions MUST start as draft for explicit teacher review (QSRC-01 safety)
  IF p_origin <> 'teacher_authored' THEN
    v_status := 'draft';
  ELSE
    v_status := CASE WHEN p_initial_status IN ('draft', 'approved') THEN p_initial_status ELSE 'draft' END;
  END IF;

  INSERT INTO public.questions (
    course_id, topic_id, created_by, origin, difficulty, language,
    current_version, approval_status, approved_by, approved_at
  )
  VALUES (
    p_course_id,
    p_topic_id,
    v_uid,
    p_origin,
    p_difficulty,
    CASE WHEN p_language = 'bn' THEN 'bn' ELSE 'en' END,
    1,
    v_status,
    CASE WHEN v_status = 'approved' THEN v_uid ELSE NULL END,
    CASE WHEN v_status = 'approved' THEN now() ELSE NULL END
  )
  RETURNING id INTO v_question_id;

  INSERT INTO public.question_versions (
    question_id, version_number, student_visible_prompt, never_auto_translate,
    max_marks, recommended_seconds, generation_model, created_by
  )
  VALUES (
    v_question_id,
    1,
    trim(p_student_visible_prompt),
    COALESCE(p_never_auto_translate, true),
    p_max_marks,
    p_recommended_seconds,
    p_generation_model,
    v_uid
  )
  RETURNING id INTO v_version_id;

  INSERT INTO public.question_private_rubrics (
    question_version_id, reference_answer, expected_concepts,
    marking_rubric, follow_up_guidance, examiner_notes
  )
  VALUES (
    v_version_id,
    trim(p_reference_answer),
    COALESCE(p_expected_concepts, '[]'::jsonb),
    trim(p_marking_rubric),
    NULLIF(trim(COALESCE(p_follow_up_guidance, '')), ''),
    NULLIF(trim(COALESCE(p_examiner_notes, '')), '')
  );

  IF p_material_chunk_id IS NOT NULL THEN
    INSERT INTO public.question_source_refs (
      question_version_id, source_kind, material_chunk_id, page_number
    )
    VALUES (
      v_version_id, p_origin, p_material_chunk_id, p_page_number
    );
  END IF;

  INSERT INTO public.admin_audit_logs (actor_id, action, target_type, target_id, details_json)
  VALUES (
    v_uid,
    'QUESTION_CREATED',
    'questions',
    v_question_id::text,
    jsonb_build_object('origin', p_origin, 'version', 1, 'status', v_status)
  );

  RETURN jsonb_build_object(
    'ok', true,
    'question_id', v_question_id,
    'question_version_id', v_version_id,
    'version_number', 1,
    'approval_status', v_status
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_question_with_version(uuid, uuid, public.question_origin, text, text, text, boolean, numeric, int, text, jsonb, text, text, text, text, public.approval_status, uuid, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_question_with_version(uuid, uuid, public.question_origin, text, text, text, boolean, numeric, int, text, jsonb, text, text, text, text, public.approval_status, uuid, int) TO authenticated;

-- 4. Atomic RPC: Append Immutable New Version to Existing Question
CREATE OR REPLACE FUNCTION public.create_question_new_version(
  p_question_id uuid,
  p_student_visible_prompt text,
  p_never_auto_translate boolean,
  p_max_marks numeric,
  p_recommended_seconds int,
  p_reference_answer text,
  p_expected_concepts jsonb,
  p_marking_rubric text,
  p_follow_up_guidance text DEFAULT NULL,
  p_examiner_notes text DEFAULT NULL,
  p_difficulty text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_is_admin boolean := public.is_platform_admin();
  v_q public.questions%ROWTYPE;
  v_next_version int;
  v_version_id uuid;
BEGIN
  IF v_uid IS NULL OR (NOT public.is_approved_teacher() AND NOT v_is_admin) THEN
    RAISE EXCEPTION 'Approved teacher or platform admin role required';
  END IF;

  SELECT * INTO v_q
  FROM public.questions
  WHERE id = p_question_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Question not found';
  END IF;

  IF v_q.created_by <> v_uid AND NOT v_is_admin THEN
    RAISE EXCEPTION 'Forbidden: only question creator or platform admin may create a new version';
  END IF;

  v_next_version := v_q.current_version + 1;

  INSERT INTO public.question_versions (
    question_id, version_number, student_visible_prompt, never_auto_translate,
    max_marks, recommended_seconds, generation_model, created_by
  )
  VALUES (
    p_question_id,
    v_next_version,
    trim(p_student_visible_prompt),
    COALESCE(p_never_auto_translate, true),
    p_max_marks,
    p_recommended_seconds,
    NULL,
    v_uid
  )
  RETURNING id INTO v_version_id;

  INSERT INTO public.question_private_rubrics (
    question_version_id, reference_answer, expected_concepts,
    marking_rubric, follow_up_guidance, examiner_notes
  )
  VALUES (
    v_version_id,
    trim(p_reference_answer),
    COALESCE(p_expected_concepts, '[]'::jsonb),
    trim(p_marking_rubric),
    NULLIF(trim(COALESCE(p_follow_up_guidance, '')), ''),
    NULLIF(trim(COALESCE(p_examiner_notes, '')), '')
  );

  UPDATE public.questions
  SET current_version = v_next_version,
      difficulty = COALESCE(NULLIF(trim(COALESCE(p_difficulty, '')), ''), difficulty),
      updated_at = now()
  WHERE id = p_question_id;

  INSERT INTO public.admin_audit_logs (actor_id, action, target_type, target_id, details_json)
  VALUES (
    v_uid,
    'QUESTION_VERSION_CREATED',
    'questions',
    p_question_id::text,
    jsonb_build_object('version_number', v_next_version, 'version_id', v_version_id)
  );

  RETURN jsonb_build_object(
    'ok', true,
    'question_id', p_question_id,
    'question_version_id', v_version_id,
    'version_number', v_next_version
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_question_new_version(uuid, text, boolean, numeric, int, text, jsonb, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_question_new_version(uuid, text, boolean, numeric, int, text, jsonb, text, text, text, text) TO authenticated;

-- 5. Atomic RPC: Approve / Reject / Archive Question
CREATE OR REPLACE FUNCTION public.set_question_approval_status(
  p_question_id uuid,
  p_status public.approval_status,
  p_archive boolean DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_is_admin boolean := public.is_platform_admin();
  v_q public.questions%ROWTYPE;
BEGIN
  IF v_uid IS NULL OR (NOT public.is_approved_teacher() AND NOT v_is_admin) THEN
    RAISE EXCEPTION 'Approved teacher or platform admin role required';
  END IF;

  SELECT * INTO v_q FROM public.questions WHERE id = p_question_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Question not found';
  END IF;

  IF v_q.created_by <> v_uid AND NOT v_is_admin THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  UPDATE public.questions
  SET approval_status = p_status,
      approved_by = CASE WHEN p_status = 'approved' THEN v_uid ELSE approved_by END,
      approved_at = CASE WHEN p_status = 'approved' THEN now() ELSE approved_at END,
      is_archived = COALESCE(p_archive, is_archived),
      updated_at = now()
  WHERE id = p_question_id;

  INSERT INTO public.admin_audit_logs (actor_id, action, target_type, target_id, details_json)
  VALUES (
    v_uid,
    'QUESTION_APPROVAL_UPDATED',
    'questions',
    p_question_id::text,
    jsonb_build_object('approval_status', p_status, 'is_archived', COALESCE(p_archive, v_q.is_archived))
  );

  RETURN jsonb_build_object('ok', true, 'question_id', p_question_id, 'approval_status', p_status);
END;
$$;

REVOKE ALL ON FUNCTION public.set_question_approval_status(uuid, public.approval_status, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_question_approval_status(uuid, public.approval_status, boolean) TO authenticated;
