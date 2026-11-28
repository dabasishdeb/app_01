-- ============================================================================
-- AI Viva Examiner Agent — Phase 4 Migration
-- Campaign Creation, Pinned Questions, Lifecycle RPCs & Atomic Student Enrollment
-- ============================================================================

-- 1. Campaign Pinned Questions Table (Strict Owner/Admin RLS; Student-Denied)
CREATE TABLE IF NOT EXISTS public.campaign_pinned_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES public.questions(id) ON DELETE RESTRICT,
  order_priority int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (campaign_id, question_id)
);

ALTER TABLE public.campaign_pinned_questions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "campaign_pins_owner_or_admin_only" ON public.campaign_pinned_questions;
CREATE POLICY "campaign_pins_owner_or_admin_only" ON public.campaign_pinned_questions
  FOR ALL TO authenticated
  USING (
    public.is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM public.campaigns c
      WHERE c.id = public.campaign_pinned_questions.campaign_id
        AND c.owner_teacher_id = auth.uid()
        AND public.is_approved_teacher()
    )
  )
  WITH CHECK (
    public.is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM public.campaigns c
      WHERE c.id = public.campaign_pinned_questions.campaign_id
        AND c.owner_teacher_id = auth.uid()
        AND public.is_approved_teacher()
    )
  );

-- 2. Allow Platform Admin alongside Approved Teachers to manage campaigns
--    and allow campaign owners to view full_name of students enrolled in their campaigns.
DROP POLICY IF EXISTS "campaigns_owner_write" ON public.campaigns;
CREATE POLICY "campaigns_owner_write" ON public.campaigns
  FOR ALL TO authenticated
  USING (
    (owner_teacher_id = auth.uid() AND public.is_approved_teacher())
    OR public.is_platform_admin()
  )
  WITH CHECK (
    (owner_teacher_id = auth.uid() AND public.is_approved_teacher())
    OR public.is_platform_admin()
  );

CREATE OR REPLACE FUNCTION public.is_campaign_owner_of_student(p_student_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.enrollments e
    JOIN public.campaigns c ON c.id = e.campaign_id
    WHERE e.student_id = p_student_id
      AND c.owner_teacher_id = auth.uid()
  );
$$;

REVOKE ALL ON FUNCTION public.is_campaign_owner_of_student(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_campaign_owner_of_student(uuid) TO authenticated;

DROP POLICY IF EXISTS "profiles_select_enrolled_by_campaign_owner" ON public.profiles;
CREATE POLICY "profiles_select_enrolled_by_campaign_owner" ON public.profiles
  FOR SELECT TO authenticated
  USING (
    public.profiles.id = auth.uid()
    OR public.is_platform_admin()
    OR public.is_campaign_owner_of_student(public.profiles.id)
  );

-- 3. Atomic RPC: Create Campaign with Optional Pinned Questions & Capacity Check
CREATE OR REPLACE FUNCTION public.create_campaign_with_pins(
  p_course_id uuid,
  p_title text,
  p_main_question_count int,
  p_max_followups_per_question int,
  p_seconds_per_question int,
  p_max_participants int,
  p_allowed_sources jsonb,
  p_policy_json jsonb DEFAULT '{}'::jsonb,
  p_initial_status public.campaign_status DEFAULT 'draft',
  p_starts_at timestamptz DEFAULT NULL,
  p_registration_deadline timestamptz DEFAULT NULL,
  p_expires_at timestamptz DEFAULT NULL,
  p_pinned_question_ids uuid[] DEFAULT ARRAY[]::uuid[]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_is_admin boolean := public.is_platform_admin();
  v_course_owner uuid;
  v_share_token text;
  v_campaign_id uuid;
  v_status public.campaign_status;
  v_has_online boolean;
  v_bank_pool int := 0;
  v_demand int;
  v_pinned_ids uuid[];
  v_pinned_count int := 0;
  v_qid uuid;
  v_idx int := 0;
BEGIN
  IF v_uid IS NULL OR (NOT public.is_approved_teacher() AND NOT v_is_admin) THEN
    RAISE EXCEPTION 'Approved teacher or platform admin role required';
  END IF;

  IF p_title IS NULL OR char_length(trim(p_title)) < 3 THEN
    RAISE EXCEPTION 'Campaign title must be at least 3 characters';
  END IF;

  IF p_main_question_count < 1 OR p_main_question_count > 30 THEN
    RAISE EXCEPTION 'main_question_count must be between 1 and 30';
  END IF;

  IF p_max_followups_per_question < 0 OR p_max_followups_per_question > 5 THEN
    RAISE EXCEPTION 'max_followups_per_question must be between 0 and 5';
  END IF;

  IF p_seconds_per_question < 20 OR p_seconds_per_question > 600 THEN
    RAISE EXCEPTION 'seconds_per_question must be between 20 and 600';
  END IF;

  IF p_max_participants < 1 THEN
    RAISE EXCEPTION 'max_participants must be at least 1';
  END IF;

  IF p_allowed_sources IS NULL OR jsonb_typeof(p_allowed_sources) <> 'array' OR jsonb_array_length(p_allowed_sources) = 0 THEN
    RAISE EXCEPTION 'At least one question source must be enabled';
  END IF;

  IF p_registration_deadline IS NOT NULL AND p_expires_at IS NOT NULL AND p_registration_deadline > p_expires_at THEN
    RAISE EXCEPTION 'Registration deadline cannot be after campaign expiry';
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

  v_status := CASE
    WHEN p_initial_status IN ('draft', 'published', 'active') THEN p_initial_status
    ELSE 'draft'::public.campaign_status
  END;

  -- Deduplicate and validate pinned questions belong to course and are approved
  SELECT COALESCE(array_agg(DISTINCT q.id), ARRAY[]::uuid[])
  INTO v_pinned_ids
  FROM public.questions q
  WHERE q.id = ANY(COALESCE(p_pinned_question_ids, ARRAY[]::uuid[]))
    AND q.course_id = p_course_id
    AND q.approval_status = 'approved'
    AND q.is_archived = false;

  v_pinned_count := COALESCE(array_length(v_pinned_ids, 1), 0);
  IF v_pinned_count > (p_max_participants * p_main_question_count) THEN
    RAISE EXCEPTION 'Pinned question count (%) exceeds total campaign main slots (%)',
      v_pinned_count, (p_max_participants * p_main_question_count);
  END IF;

  v_has_online := EXISTS (
    SELECT 1 FROM jsonb_array_elements_text(p_allowed_sources) src
    WHERE src = 'online_resource_ai'
  );

  SELECT count(*)::int INTO v_bank_pool
  FROM public.questions q
  WHERE q.course_id = p_course_id
    AND q.approval_status = 'approved'
    AND q.is_archived = false
    AND q.origin::text IN (
      SELECT jsonb_array_elements_text(p_allowed_sources)
    );

  v_demand := p_max_participants * (p_main_question_count + p_max_followups_per_question);

  IF v_status IN ('published', 'active') AND NOT v_has_online AND v_bank_pool < v_demand THEN
    RAISE EXCEPTION 'Publication blocked: approved unique pool (%) is smaller than unique demand (%)',
      v_bank_pool, v_demand;
  END IF;

  v_share_token := 'CMP-' || upper(encode(gen_random_bytes(6), 'hex'));

  INSERT INTO public.campaigns (
    owner_teacher_id, course_id, title, share_token, status,
    main_question_count, max_followups_per_question, seconds_per_question,
    max_participants, allowed_sources, policy_json,
    starts_at, registration_deadline, expires_at
  )
  VALUES (
    v_uid, p_course_id, trim(p_title), v_share_token, v_status,
    p_main_question_count, p_max_followups_per_question, p_seconds_per_question,
    p_max_participants, p_allowed_sources, COALESCE(p_policy_json, '{}'::jsonb),
    p_starts_at, p_registration_deadline, p_expires_at
  )
  RETURNING id INTO v_campaign_id;

  FOREACH v_qid IN ARRAY v_pinned_ids LOOP
    INSERT INTO public.campaign_pinned_questions (campaign_id, question_id, order_priority)
    VALUES (v_campaign_id, v_qid, v_idx);
    v_idx := v_idx + 1;
  END LOOP;

  INSERT INTO public.admin_audit_logs (actor_id, action, target_type, target_id, details_json)
  VALUES (
    v_uid,
    'CAMPAIGN_CREATED',
    'campaigns',
    v_campaign_id::text,
    jsonb_build_object(
      'status', v_status,
      'max_participants', p_max_participants,
      'pinned_count', v_pinned_count,
      'share_token', v_share_token
    )
  );

  RETURN jsonb_build_object(
    'ok', true,
    'campaign_id', v_campaign_id,
    'share_token', v_share_token,
    'status', v_status,
    'pinned_count', v_pinned_count
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_campaign_with_pins(uuid, text, int, int, int, int, jsonb, jsonb, public.campaign_status, timestamptz, timestamptz, timestamptz, uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_campaign_with_pins(uuid, text, int, int, int, int, jsonb, jsonb, public.campaign_status, timestamptz, timestamptz, timestamptz, uuid[]) TO authenticated;

-- 4. Atomic RPC: Campaign Lifecycle Transitions
CREATE OR REPLACE FUNCTION public.set_campaign_lifecycle_status(
  p_campaign_id uuid,
  p_next_status public.campaign_status
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_is_admin boolean := public.is_platform_admin();
  v_camp public.campaigns%ROWTYPE;
  v_valid boolean := false;
  v_has_online boolean := false;
  v_bank_pool int := 0;
  v_demand int := 0;
BEGIN
  IF v_uid IS NULL OR (NOT public.is_approved_teacher() AND NOT v_is_admin) THEN
    RAISE EXCEPTION 'Approved teacher or platform admin role required';
  END IF;

  SELECT * INTO v_camp
  FROM public.campaigns
  WHERE id = p_campaign_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Campaign not found';
  END IF;

  IF v_camp.owner_teacher_id <> v_uid AND NOT v_is_admin THEN
    RAISE EXCEPTION 'Forbidden: you do not own this campaign';
  END IF;

  IF v_camp.status = p_next_status THEN
    RETURN jsonb_build_object('ok', true, 'campaign_id', p_campaign_id, 'status', p_next_status);
  END IF;

  v_valid := CASE v_camp.status
    WHEN 'draft' THEN p_next_status IN ('published', 'active', 'revoked')
    WHEN 'published' THEN p_next_status IN ('active', 'paused', 'closed', 'revoked')
    WHEN 'active' THEN p_next_status IN ('paused', 'closed', 'expired', 'revoked')
    WHEN 'paused' THEN p_next_status IN ('active', 'closed', 'revoked')
    ELSE false
  END;

  IF NOT v_valid THEN
    RAISE EXCEPTION 'Invalid campaign lifecycle transition: % -> %', v_camp.status, p_next_status;
  END IF;

  IF v_camp.status = 'draft' AND p_next_status IN ('published', 'active') THEN
    v_has_online := EXISTS (
      SELECT 1 FROM jsonb_array_elements_text(v_camp.allowed_sources) src
      WHERE src = 'online_resource_ai'
    );
    SELECT count(*)::int INTO v_bank_pool
    FROM public.questions q
    WHERE q.course_id = v_camp.course_id
      AND q.approval_status = 'approved'
      AND q.is_archived = false
      AND q.origin::text IN (
        SELECT jsonb_array_elements_text(v_camp.allowed_sources)
      );
    v_demand := v_camp.max_participants * (v_camp.main_question_count + v_camp.max_followups_per_question);
    IF NOT v_has_online AND v_bank_pool < v_demand THEN
      RAISE EXCEPTION 'Publication blocked: approved unique pool (%) is smaller than unique demand (%)',
        v_bank_pool, v_demand;
    END IF;
  END IF;

  UPDATE public.campaigns
  SET status = p_next_status,
      updated_at = now()
  WHERE id = p_campaign_id;

  INSERT INTO public.admin_audit_logs (actor_id, action, target_type, target_id, details_json)
  VALUES (
    v_uid,
    'CAMPAIGN_LIFECYCLE_CHANGED',
    'campaigns',
    p_campaign_id::text,
    jsonb_build_object('from', v_camp.status, 'to', p_next_status)
  );

  RETURN jsonb_build_object('ok', true, 'campaign_id', p_campaign_id, 'status', p_next_status);
END;
$$;

REVOKE ALL ON FUNCTION public.set_campaign_lifecycle_status(uuid, public.campaign_status) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_campaign_lifecycle_status(uuid, public.campaign_status) TO authenticated;

-- 5. Safe Campaign Token Preview RPC (Never leaks rubrics or other students)
CREATE OR REPLACE FUNCTION public.lookup_campaign_by_token(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_clean_token text := upper(trim(COALESCE(p_token, '')));
  v_camp public.campaigns%ROWTYPE;
  v_course public.courses%ROWTYPE;
  v_enrolled_count int := 0;
  v_my_status text;
  v_has_student_profile boolean := false;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF char_length(v_clean_token) < 4 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Invalid campaign code format');
  END IF;

  SELECT * INTO v_camp
  FROM public.campaigns
  WHERE upper(share_token) = v_clean_token;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'No campaign found for this invitation code');
  END IF;

  SELECT * INTO v_course FROM public.courses WHERE id = v_camp.course_id;
  SELECT count(*)::int INTO v_enrolled_count FROM public.enrollments WHERE campaign_id = v_camp.id;
  SELECT status INTO v_my_status FROM public.enrollments WHERE campaign_id = v_camp.id AND student_id = v_uid;

  SELECT EXISTS (
    SELECT 1 FROM public.student_profiles sp
    WHERE sp.user_id = v_uid
      AND char_length(trim(sp.student_id_number)) >= 3
      AND char_length(trim(sp.department)) >= 2
      AND char_length(trim(sp.level_name)) >= 1
      AND char_length(trim(sp.term_name)) >= 1
      AND char_length(trim(sp.course_name)) >= 2
      AND char_length(trim(sp.course_code)) >= 2
  ) INTO v_has_student_profile;

  RETURN jsonb_build_object(
    'ok', true,
    'campaign', jsonb_build_object(
      'id', v_camp.id,
      'title', v_camp.title,
      'share_token', v_camp.share_token,
      'status', v_camp.status,
      'main_question_count', v_camp.main_question_count,
      'max_followups_per_question', v_camp.max_followups_per_question,
      'seconds_per_question', v_camp.seconds_per_question,
      'max_participants', v_camp.max_participants,
      'enrolled_count', v_enrolled_count,
      'starts_at', v_camp.starts_at,
      'registration_deadline', v_camp.registration_deadline,
      'expires_at', v_camp.expires_at,
      'policy_json', v_camp.policy_json,
      'course_code', v_course.code,
      'course_title_en', v_course.title_en,
      'course_title_bn', v_course.title_bn,
      'department', v_course.department,
      'already_enrolled', (v_my_status IS NOT NULL),
      'my_enrollment_status', v_my_status,
      'student_profile_complete', v_has_student_profile
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.lookup_campaign_by_token(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.lookup_campaign_by_token(text) TO authenticated;

-- 6. Atomic Student Campaign Enrollment RPC (Concurrency-safe max_participants & deadline lock)
CREATE OR REPLACE FUNCTION public.enroll_in_campaign_by_token(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_clean_token text := upper(trim(COALESCE(p_token, '')));
  v_camp public.campaigns%ROWTYPE;
  v_existing public.enrollments%ROWTYPE;
  v_enrolled_count int := 0;
  v_enrollment_id uuid;
  v_profile_ok boolean := false;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.student_profiles sp
    WHERE sp.user_id = v_uid
      AND char_length(trim(sp.student_id_number)) >= 3
      AND char_length(trim(sp.department)) >= 2
      AND char_length(trim(sp.level_name)) >= 1
      AND char_length(trim(sp.term_name)) >= 1
      AND char_length(trim(sp.course_name)) >= 2
      AND char_length(trim(sp.course_code)) >= 2
  ) INTO v_profile_ok;

  IF NOT v_profile_ok THEN
    RAISE EXCEPTION 'Complete your verified Student Academic Profile (ID, Dept, Level, Term, Course) before enrolling.';
  END IF;

  SELECT * INTO v_camp
  FROM public.campaigns
  WHERE upper(share_token) = v_clean_token
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid campaign invitation code';
  END IF;

  SELECT * INTO v_existing
  FROM public.enrollments
  WHERE campaign_id = v_camp.id AND student_id = v_uid;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'ok', true,
      'already_enrolled', true,
      'campaign_id', v_camp.id,
      'enrollment_id', v_existing.id,
      'status', v_existing.status
    );
  END IF;

  IF v_camp.status NOT IN ('published', 'active') THEN
    RAISE EXCEPTION 'Campaign is currently % and is not accepting enrollments', v_camp.status;
  END IF;

  IF v_camp.registration_deadline IS NOT NULL AND now() > v_camp.registration_deadline THEN
    RAISE EXCEPTION 'Registration deadline has passed for this campaign';
  END IF;

  IF v_camp.expires_at IS NOT NULL AND now() > v_camp.expires_at THEN
    RAISE EXCEPTION 'This campaign has expired';
  END IF;

  SELECT count(*)::int INTO v_enrolled_count
  FROM public.enrollments
  WHERE campaign_id = v_camp.id;

  IF v_enrolled_count >= v_camp.max_participants THEN
    RAISE EXCEPTION 'Campaign participant capacity (% / %) has been reached',
      v_enrolled_count, v_camp.max_participants;
  END IF;

  INSERT INTO public.enrollments (campaign_id, student_id, status)
  VALUES (v_camp.id, v_uid, 'enrolled')
  RETURNING id INTO v_enrollment_id;

  INSERT INTO public.admin_audit_logs (actor_id, action, target_type, target_id, details_json)
  VALUES (
    v_uid,
    'CAMPAIGN_STUDENT_ENROLLED',
    'enrollments',
    v_enrollment_id::text,
    jsonb_build_object('campaign_id', v_camp.id, 'share_token', v_camp.share_token)
  );

  RETURN jsonb_build_object(
    'ok', true,
    'already_enrolled', false,
    'campaign_id', v_camp.id,
    'enrollment_id', v_enrollment_id,
    'status', 'enrolled'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.enroll_in_campaign_by_token(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.enroll_in_campaign_by_token(text) TO authenticated;
