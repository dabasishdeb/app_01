-- ============================================================================
-- Phase 2: Core Schema, RBAC, RLS, Private Storage & Trusted RPCs
-- System of Record: Supabase PostgreSQL (Online-Only)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Domain Enums
DO $$ BEGIN
  CREATE TYPE public.app_role AS ENUM ('student', 'teacher', 'platform_admin');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.teacher_approval_status AS ENUM ('pending', 'approved', 'suspended');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.question_origin AS ENUM ('course_material_ai', 'online_resource_ai', 'teacher_authored');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.approval_status AS ENUM ('draft', 'pending_review', 'approved', 'archived');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.assignment_source AS ENUM ('teacher_pinned', 'random');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.campaign_status AS ENUM ('draft', 'published', 'active', 'paused', 'closed', 'expired', 'revoked');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.session_status AS ENUM (
    'LOBBY', 'QUESTION_PRESENTED', 'TTS_SPEAKING', 'ANSWERING',
    'EVALUATING', 'FOLLOW_UP_OR_NEXT', 'COMPLETED', 'TIMED_OUT',
    'TERMINATED', 'INTERRUPTED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.material_status AS ENUM ('uploading', 'uploaded', 'processing', 'ready', 'needs_review', 'failed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2. Identity, Profiles & Strict Role Isolation
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  preferred_locale text NOT NULL DEFAULT 'en' CHECK (preferred_locale IN ('en', 'bn')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_roles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL DEFAULT 'student',
  assigned_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.student_profiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  student_id_number text NOT NULL CHECK (char_length(trim(student_id_number)) >= 3),
  department text NOT NULL CHECK (char_length(trim(department)) >= 2),
  level_name text NOT NULL CHECK (char_length(trim(level_name)) >= 1),
  term_name text NOT NULL CHECK (char_length(trim(term_name)) >= 1),
  course_name text NOT NULL CHECK (char_length(trim(course_name)) >= 2),
  course_code text NOT NULL CHECK (char_length(trim(course_code)) >= 2),
  verification_method text NOT NULL DEFAULT 'email_otp',
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.teacher_profiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  department text NOT NULL CHECK (char_length(trim(department)) >= 2),
  institution text NOT NULL DEFAULT 'University CSE',
  approval_status public.teacher_approval_status NOT NULL DEFAULT 'pending',
  approved_by uuid REFERENCES auth.users(id),
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.teacher_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invited_email text,
  invite_code_hash text NOT NULL UNIQUE,
  department text NOT NULL,
  invited_by uuid NOT NULL REFERENCES auth.users(id),
  expires_at timestamptz NOT NULL,
  redeemed_by uuid REFERENCES auth.users(id),
  redeemed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Courses, Topics & Course Materials (Private Storage Metadata + Chunks)
CREATE TABLE IF NOT EXISTS public.courses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  title_en text NOT NULL,
  title_bn text NOT NULL,
  department text NOT NULL,
  level_name text NOT NULL DEFAULT '4',
  term_name text NOT NULL DEFAULT '1',
  owner_teacher_id uuid NOT NULL REFERENCES auth.users(id),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.topics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  slug text NOT NULL,
  title_en text NOT NULL,
  title_bn text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (course_id, slug)
);

CREATE TABLE IF NOT EXISTS public.course_materials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  topic_id uuid REFERENCES public.topics(id) ON DELETE SET NULL,
  owner_teacher_id uuid NOT NULL REFERENCES auth.users(id),
  title text NOT NULL,
  original_filename text NOT NULL,
  mime_type text NOT NULL CHECK (mime_type IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  byte_size bigint NOT NULL CHECK (byte_size > 0 AND byte_size <= 15728640),
  sha256_checksum text NOT NULL,
  storage_bucket text NOT NULL DEFAULT 'course-materials',
  storage_object_path text NOT NULL UNIQUE,
  current_version int NOT NULL DEFAULT 1,
  processing_status public.material_status NOT NULL DEFAULT 'uploaded',
  page_count int,
  error_message text,
  retention_until timestamptz,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (course_id, sha256_checksum)
);

CREATE TABLE IF NOT EXISTS public.course_material_chunks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  material_id uuid NOT NULL REFERENCES public.course_materials(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  topic_id uuid REFERENCES public.topics(id) ON DELETE SET NULL,
  version_number int NOT NULL DEFAULT 1,
  page_number int NOT NULL DEFAULT 1,
  chunk_index int NOT NULL,
  content_text text NOT NULL,
  ocr_confidence numeric(4,3),
  fts_vector tsvector GENERATED ALWAYS AS (to_tsvector('english', coalesce(content_text, ''))) STORED,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (material_id, version_number, chunk_index)
);

CREATE INDEX IF NOT EXISTS idx_material_chunks_fts ON public.course_material_chunks USING GIN (fts_vector);
CREATE INDEX IF NOT EXISTS idx_material_chunks_course_topic ON public.course_material_chunks (course_id, topic_id);

-- 4. Online Source Provenance (QSRC-B)
CREATE TABLE IF NOT EXISTS public.online_search_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid NOT NULL REFERENCES auth.users(id),
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  provider text NOT NULL,
  query_text text NOT NULL,
  filters_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL CHECK (status IN ('success', 'empty', 'blocked', 'failed', 'quota_exhausted')),
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.online_source_refs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  search_run_id uuid NOT NULL REFERENCES public.online_search_runs(id) ON DELETE CASCADE,
  url text NOT NULL,
  title text NOT NULL,
  domain text NOT NULL,
  publisher text,
  published_at timestamptz,
  retrieved_at timestamptz NOT NULL DEFAULT now(),
  supporting_excerpt text NOT NULL,
  excerpt_hash text NOT NULL
);

-- 5. Question Bank, Immutable Versions & Private Rubrics (TQ-01 / QSRC-01)
CREATE TABLE IF NOT EXISTS public.questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  topic_id uuid NOT NULL REFERENCES public.topics(id) ON DELETE RESTRICT,
  created_by uuid NOT NULL REFERENCES auth.users(id),
  origin public.question_origin NOT NULL,
  difficulty text NOT NULL CHECK (difficulty IN ('easy', 'normal', 'hard')),
  language text NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'bn')),
  current_version int NOT NULL DEFAULT 1,
  approval_status public.approval_status NOT NULL DEFAULT 'draft',
  approved_by uuid REFERENCES auth.users(id),
  approved_at timestamptz,
  is_archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.question_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id uuid NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  version_number int NOT NULL,
  student_visible_prompt text NOT NULL CHECK (char_length(trim(student_visible_prompt)) >= 5),
  never_auto_translate boolean NOT NULL DEFAULT true,
  max_marks numeric(6,2) NOT NULL CHECK (max_marks > 0),
  recommended_seconds int NOT NULL DEFAULT 120 CHECK (recommended_seconds BETWEEN 20 AND 600),
  generation_model text,
  created_by uuid NOT NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (question_id, version_number)
);

-- Strictly separated from student roles via RLS!
CREATE TABLE IF NOT EXISTS public.question_private_rubrics (
  question_version_id uuid PRIMARY KEY REFERENCES public.question_versions(id) ON DELETE CASCADE,
  reference_answer text NOT NULL,
  expected_concepts jsonb NOT NULL DEFAULT '[]'::jsonb,
  marking_rubric text NOT NULL,
  follow_up_guidance text,
  examiner_notes text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.question_source_refs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_version_id uuid NOT NULL REFERENCES public.question_versions(id) ON DELETE CASCADE,
  source_kind public.question_origin NOT NULL,
  material_chunk_id uuid REFERENCES public.course_material_chunks(id) ON DELETE SET NULL,
  online_source_ref_id uuid REFERENCES public.online_source_refs(id) ON DELETE SET NULL,
  page_number int,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 6. Campaigns, Enrollments & Unique Question Assignments (ALLOC-01)
CREATE TABLE IF NOT EXISTS public.campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_teacher_id uuid NOT NULL REFERENCES auth.users(id),
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE RESTRICT,
  title text NOT NULL,
  share_token text NOT NULL UNIQUE,
  status public.campaign_status NOT NULL DEFAULT 'draft',
  main_question_count int NOT NULL CHECK (main_question_count BETWEEN 1 AND 30),
  max_followups_per_question int NOT NULL DEFAULT 2 CHECK (max_followups_per_question BETWEEN 0 AND 5),
  seconds_per_question int NOT NULL DEFAULT 120 CHECK (seconds_per_question BETWEEN 20 AND 600),
  max_participants int NOT NULL CHECK (max_participants >= 1),
  allowed_sources jsonb NOT NULL DEFAULT '["teacher_authored"]'::jsonb,
  policy_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  starts_at timestamptz,
  registration_deadline timestamptz,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.enrollments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'enrolled' CHECK (status IN ('enrolled', 'ready', 'in_progress', 'completed', 'terminated', 'interrupted')),
  enrolled_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (campaign_id, student_id)
);

-- Campaign-wide uniqueness enforced at database level: UNIQUE (campaign_id, question_id)
CREATE TABLE IF NOT EXISTS public.question_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES public.questions(id) ON DELETE RESTRICT,
  question_version_id uuid NOT NULL REFERENCES public.question_versions(id) ON DELETE RESTRICT,
  assignment_source public.assignment_source NOT NULL,
  order_index int NOT NULL CHECK (order_index >= 0),
  assigned_by uuid REFERENCES auth.users(id),
  reserved_at timestamptz NOT NULL DEFAULT now(),
  presented_at timestamptz,
  UNIQUE (campaign_id, question_id),
  UNIQUE (campaign_id, student_id, order_index)
);

-- 7. Viva Sessions, Attempts, Submissions, Evaluations & PEAS
CREATE TABLE IF NOT EXISTS public.viva_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  campaign_id uuid REFERENCES public.campaigns(id) ON DELETE SET NULL,
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE RESTRICT,
  mode text NOT NULL CHECK (mode IN ('practice', 'exam')),
  modality text NOT NULL CHECK (modality IN ('text', 'voice', 'text_and_voice')),
  status public.session_status NOT NULL DEFAULT 'LOBBY',
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz
);

CREATE TABLE IF NOT EXISTS public.question_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.viva_sessions(id) ON DELETE CASCADE,
  question_version_id uuid NOT NULL REFERENCES public.question_versions(id) ON DELETE RESTRICT,
  attempt_index int NOT NULL,
  presented_at timestamptz NOT NULL DEFAULT now(),
  deadline_at timestamptz NOT NULL,
  UNIQUE (session_id, attempt_index)
);

CREATE TABLE IF NOT EXISTS public.answer_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id uuid NOT NULL REFERENCES public.question_attempts(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  idempotency_key uuid NOT NULL UNIQUE,
  answer_text text,
  voice_transcript text,
  submitted_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.answer_evaluations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id uuid NOT NULL UNIQUE REFERENCES public.answer_submissions(id) ON DELETE CASCADE,
  classification text NOT NULL,
  score numeric(6,2) NOT NULL CHECK (score >= 0),
  max_score numeric(6,2) NOT NULL CHECK (max_score > 0 AND score <= max_score),
  rubric_evidence_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  feedback_text text NOT NULL,
  uncertainty_flag boolean NOT NULL DEFAULT false,
  evaluated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.session_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.viva_sessions(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES auth.users(id),
  event_type text NOT NULL,
  payload_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.peas_metrics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.viva_sessions(id) ON DELETE CASCADE,
  perceived_intent text NOT NULL,
  selected_action text NOT NULL,
  decision_latency_ms int NOT NULL CHECK (decision_latency_ms >= 0),
  policy_checks_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.anti_cheating_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.viva_sessions(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  signal_type text NOT NULL,
  confidence text NOT NULL CHECK (confidence IN ('ambiguous', 'probable', 'confirmed')),
  metadata_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.recording_metadata (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.viva_sessions(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  consent_granted_at timestamptz NOT NULL,
  storage_bucket text NOT NULL DEFAULT 'session-recordings',
  storage_object_path text NOT NULL UNIQUE,
  mime_type text NOT NULL,
  byte_size bigint NOT NULL CHECK (byte_size > 0),
  retention_until timestamptz NOT NULL,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 8. Persistent Notifications (NOTIFY-01) & Audit Logs
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  title_key text NOT NULL,
  payload_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  resource_type text,
  resource_id uuid,
  dedupe_key text NOT NULL UNIQUE,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.notification_preferences (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  in_app_enabled boolean NOT NULL DEFAULT true,
  push_opt_in boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES auth.users(id),
  action text NOT NULL,
  target_type text NOT NULL,
  target_id text,
  details_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- 9. Helper Functions (SECURITY DEFINER with strict search_path)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.current_app_role()
RETURNS public.app_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    (SELECT role FROM public.user_roles WHERE user_id = auth.uid()),
    'student'::public.app_role
  );
$$;

CREATE OR REPLACE FUNCTION public.is_platform_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid() AND role = 'platform_admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_approved_teacher()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.teacher_profiles tp ON tp.user_id = ur.user_id
    WHERE ur.user_id = auth.uid()
      AND ur.role = 'teacher'
      AND tp.approval_status = 'approved'
  );
$$;

REVOKE ALL ON FUNCTION public.current_app_role() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_app_role() TO authenticated;

REVOKE ALL ON FUNCTION public.is_platform_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_platform_admin() TO authenticated;

REVOKE ALL ON FUNCTION public.is_approved_teacher() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_approved_teacher() TO authenticated;

-- ============================================================================
-- 10. Atomic Onboarding & Invite Redemption RPCs (Prevents Role Escalation)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.register_student_profile(
  p_full_name text,
  p_preferred_locale text,
  p_student_id_number text,
  p_department text,
  p_level_name text,
  p_term_name text,
  p_course_name text,
  p_course_code text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_locale text := CASE WHEN p_preferred_locale = 'bn' THEN 'bn' ELSE 'en' END;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  INSERT INTO public.profiles (id, full_name, preferred_locale)
  VALUES (v_uid, trim(p_full_name), v_locale)
  ON CONFLICT (id) DO UPDATE
    SET full_name = EXCLUDED.full_name,
        preferred_locale = EXCLUDED.preferred_locale,
        updated_at = now();

  -- Strictly force student role unless user already holds a higher verified role
  INSERT INTO public.user_roles (user_id, role, assigned_by)
  VALUES (v_uid, 'student', v_uid)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.student_profiles (
    user_id, student_id_number, department, level_name, term_name, course_name, course_code, verified_at
  )
  VALUES (
    v_uid,
    trim(p_student_id_number),
    trim(p_department),
    trim(p_level_name),
    trim(p_term_name),
    trim(p_course_name),
    trim(p_course_code),
    now()
  )
  ON CONFLICT (user_id) DO UPDATE
    SET student_id_number = EXCLUDED.student_id_number,
        department = EXCLUDED.department,
        level_name = EXCLUDED.level_name,
        term_name = EXCLUDED.term_name,
        course_name = EXCLUDED.course_name,
        course_code = EXCLUDED.course_code,
        updated_at = now();

  RETURN jsonb_build_object('ok', true, 'user_id', v_uid, 'role', 'student');
END;
$$;

REVOKE ALL ON FUNCTION public.register_student_profile(text, text, text, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.register_student_profile(text, text, text, text, text, text, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.redeem_teacher_invite(
  p_invite_code text,
  p_full_name text,
  p_department text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_hash text;
  v_invite public.teacher_invitations%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  v_hash := encode(digest(trim(p_invite_code), 'sha256'), 'hex');

  SELECT * INTO v_invite
  FROM public.teacher_invitations
  WHERE invite_code_hash = v_hash
    AND redeemed_at IS NULL
    AND expires_at > now()
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid or expired teacher invitation code';
  END IF;

  UPDATE public.teacher_invitations
  SET redeemed_by = v_uid, redeemed_at = now()
  WHERE id = v_invite.id;

  INSERT INTO public.profiles (id, full_name, preferred_locale)
  VALUES (v_uid, trim(p_full_name), 'en')
  ON CONFLICT (id) DO UPDATE
    SET full_name = EXCLUDED.full_name, updated_at = now();

  INSERT INTO public.teacher_profiles (user_id, department, approval_status, approved_by, approved_at)
  VALUES (v_uid, COALESCE(NULLIF(trim(p_department), ''), v_invite.department), 'approved', v_invite.invited_by, now())
  ON CONFLICT (user_id) DO UPDATE
    SET department = EXCLUDED.department,
        approval_status = 'approved',
        approved_by = v_invite.invited_by,
        approved_at = now(),
        updated_at = now();

  INSERT INTO public.user_roles (user_id, role, assigned_by)
  VALUES (v_uid, 'teacher', v_invite.invited_by)
  ON CONFLICT (user_id) DO UPDATE
    SET role = CASE WHEN public.user_roles.role = 'platform_admin' THEN 'platform_admin' ELSE 'teacher' END,
        assigned_by = v_invite.invited_by,
        updated_at = now();

  INSERT INTO public.admin_audit_logs (actor_id, action, target_type, target_id, details_json)
  VALUES (v_uid, 'TEACHER_INVITE_REDEEMED', 'teacher_invitations', v_invite.id::text, jsonb_build_object('department', v_invite.department));

  RETURN jsonb_build_object('ok', true, 'user_id', v_uid, 'role', 'teacher');
END;
$$;

REVOKE ALL ON FUNCTION public.redeem_teacher_invite(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.redeem_teacher_invite(text, text, text) TO authenticated;

-- ============================================================================
-- 11. Enable Row Level Security (RLS) on EVERY Exposed Table
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_material_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.online_search_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.online_source_refs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_private_rubrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_source_refs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.viva_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.answer_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.answer_evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.session_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.peas_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.anti_cheating_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recording_metadata ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

-- Profiles & Roles Policies
DROP POLICY IF EXISTS "profiles_select_self_or_admin" ON public.profiles;
CREATE POLICY "profiles_select_self_or_admin" ON public.profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_platform_admin());

DROP POLICY IF EXISTS "profiles_update_self" ON public.profiles;
CREATE POLICY "profiles_update_self" ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS "user_roles_select_self_or_admin" ON public.user_roles;
CREATE POLICY "user_roles_select_self_or_admin" ON public.user_roles
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_platform_admin());

DROP POLICY IF EXISTS "user_roles_admin_manage" ON public.user_roles;
CREATE POLICY "user_roles_admin_manage" ON public.user_roles
  FOR ALL TO authenticated
  USING (public.is_platform_admin())
  WITH CHECK (public.is_platform_admin());

DROP POLICY IF EXISTS "student_profiles_select_self_or_staff" ON public.student_profiles;
CREATE POLICY "student_profiles_select_self_or_staff" ON public.student_profiles
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_approved_teacher() OR public.is_platform_admin());

DROP POLICY IF EXISTS "teacher_profiles_select_self_or_admin" ON public.teacher_profiles;
CREATE POLICY "teacher_profiles_select_self_or_admin" ON public.teacher_profiles
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_platform_admin());

DROP POLICY IF EXISTS "teacher_invitations_admin_only" ON public.teacher_invitations;
CREATE POLICY "teacher_invitations_admin_only" ON public.teacher_invitations
  FOR ALL TO authenticated
  USING (public.is_platform_admin())
  WITH CHECK (public.is_platform_admin());

-- Courses & Materials Policies
DROP POLICY IF EXISTS "courses_read_authenticated" ON public.courses;
CREATE POLICY "courses_read_authenticated" ON public.courses
  FOR SELECT TO authenticated
  USING (is_active = true OR owner_teacher_id = auth.uid() OR public.is_platform_admin());

DROP POLICY IF EXISTS "courses_teacher_write" ON public.courses;
CREATE POLICY "courses_teacher_write" ON public.courses
  FOR ALL TO authenticated
  USING (owner_teacher_id = auth.uid() AND public.is_approved_teacher())
  WITH CHECK (owner_teacher_id = auth.uid() AND public.is_approved_teacher());

DROP POLICY IF EXISTS "topics_read_authenticated" ON public.topics;
CREATE POLICY "topics_read_authenticated" ON public.topics
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "topics_teacher_write" ON public.topics;
CREATE POLICY "topics_teacher_write" ON public.topics
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.courses c WHERE c.id = course_id AND c.owner_teacher_id = auth.uid() AND public.is_approved_teacher()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.courses c WHERE c.id = course_id AND c.owner_teacher_id = auth.uid() AND public.is_approved_teacher()));

DROP POLICY IF EXISTS "materials_teacher_owner_manage" ON public.course_materials;
CREATE POLICY "materials_teacher_owner_manage" ON public.course_materials
  FOR ALL TO authenticated
  USING ((owner_teacher_id = auth.uid() AND public.is_approved_teacher()) OR public.is_platform_admin())
  WITH CHECK (owner_teacher_id = auth.uid() AND public.is_approved_teacher());

DROP POLICY IF EXISTS "material_chunks_teacher_owner_or_enrolled" ON public.course_material_chunks;
CREATE POLICY "material_chunks_teacher_owner_or_enrolled" ON public.course_material_chunks
  FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.course_materials m WHERE m.id = material_id AND m.owner_teacher_id = auth.uid())
    OR public.is_platform_admin()
  );

-- Online Source Provenance Policies
DROP POLICY IF EXISTS "online_runs_teacher_or_admin" ON public.online_search_runs;
CREATE POLICY "online_runs_teacher_or_admin" ON public.online_search_runs
  FOR ALL TO authenticated
  USING (actor_id = auth.uid() OR public.is_platform_admin())
  WITH CHECK (actor_id = auth.uid());

DROP POLICY IF EXISTS "online_refs_teacher_or_admin" ON public.online_source_refs;
CREATE POLICY "online_refs_teacher_or_admin" ON public.online_source_refs
  FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.online_search_runs r WHERE r.id = search_run_id AND (r.actor_id = auth.uid() OR public.is_platform_admin()))
  );

-- Questions, Versions & Private Rubrics (TQ-01 Privacy Guarantee)
DROP POLICY IF EXISTS "questions_teacher_manage_or_assigned_student" ON public.questions;
CREATE POLICY "questions_teacher_manage_or_assigned_student" ON public.questions
  FOR SELECT TO authenticated
  USING (
    created_by = auth.uid()
    OR public.is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM public.question_assignments qa
      WHERE qa.question_id = id AND qa.student_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "questions_teacher_insert_update" ON public.questions;
CREATE POLICY "questions_teacher_insert_update" ON public.questions
  FOR ALL TO authenticated
  USING (created_by = auth.uid() AND public.is_approved_teacher())
  WITH CHECK (created_by = auth.uid() AND public.is_approved_teacher());

DROP POLICY IF EXISTS "question_versions_select_authorized" ON public.question_versions;
CREATE POLICY "question_versions_select_authorized" ON public.question_versions
  FOR SELECT TO authenticated
  USING (
    created_by = auth.uid()
    OR public.is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM public.question_assignments qa
      WHERE qa.question_version_id = id AND qa.student_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "question_versions_teacher_insert" ON public.question_versions;
CREATE POLICY "question_versions_teacher_insert" ON public.question_versions
  FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid() AND public.is_approved_teacher());

-- CRITICAL: Students are NEVER allowed to read question_private_rubrics!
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
    EXISTS (
      SELECT 1 FROM public.question_versions qv
      WHERE qv.id = question_version_id AND qv.created_by = auth.uid() AND public.is_approved_teacher()
    )
  );

DROP POLICY IF EXISTS "question_source_refs_teacher_or_admin" ON public.question_source_refs;
CREATE POLICY "question_source_refs_teacher_or_admin" ON public.question_source_refs
  FOR SELECT TO authenticated
  USING (
    public.is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM public.question_versions qv WHERE qv.id = question_version_id AND qv.created_by = auth.uid()
    )
  );

-- Campaigns, Enrollments & Assignments
DROP POLICY IF EXISTS "campaigns_owner_or_enrolled" ON public.campaigns;
CREATE POLICY "campaigns_owner_or_enrolled" ON public.campaigns
  FOR SELECT TO authenticated
  USING (
    owner_teacher_id = auth.uid()
    OR public.is_platform_admin()
    OR EXISTS (SELECT 1 FROM public.enrollments e WHERE e.campaign_id = id AND e.student_id = auth.uid())
  );

DROP POLICY IF EXISTS "campaigns_owner_write" ON public.campaigns;
CREATE POLICY "campaigns_owner_write" ON public.campaigns
  FOR ALL TO authenticated
  USING (owner_teacher_id = auth.uid() AND public.is_approved_teacher())
  WITH CHECK (owner_teacher_id = auth.uid() AND public.is_approved_teacher());

DROP POLICY IF EXISTS "enrollments_student_self_or_campaign_owner" ON public.enrollments;
CREATE POLICY "enrollments_student_self_or_campaign_owner" ON public.enrollments
  FOR SELECT TO authenticated
  USING (
    student_id = auth.uid()
    OR public.is_platform_admin()
    OR EXISTS (SELECT 1 FROM public.campaigns c WHERE c.id = campaign_id AND c.owner_teacher_id = auth.uid())
  );

DROP POLICY IF EXISTS "assignments_student_own_or_campaign_owner" ON public.question_assignments;
CREATE POLICY "assignments_student_own_or_campaign_owner" ON public.question_assignments
  FOR SELECT TO authenticated
  USING (
    student_id = auth.uid()
    OR public.is_platform_admin()
    OR EXISTS (SELECT 1 FROM public.campaigns c WHERE c.id = campaign_id AND c.owner_teacher_id = auth.uid())
  );

-- Viva Sessions, Attempts, Submissions, Evaluations & Telemetry
DROP POLICY IF EXISTS "viva_sessions_self_or_campaign_owner" ON public.viva_sessions;
CREATE POLICY "viva_sessions_self_or_campaign_owner" ON public.viva_sessions
  FOR SELECT TO authenticated
  USING (
    student_id = auth.uid()
    OR public.is_platform_admin()
    OR (campaign_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.campaigns c WHERE c.id = campaign_id AND c.owner_teacher_id = auth.uid()))
  );

DROP POLICY IF EXISTS "question_attempts_self_or_owner" ON public.question_attempts;
CREATE POLICY "question_attempts_self_or_owner" ON public.question_attempts
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.viva_sessions s
      WHERE s.id = session_id AND (
        s.student_id = auth.uid()
        OR public.is_platform_admin()
        OR (s.campaign_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.campaigns c WHERE c.id = s.campaign_id AND c.owner_teacher_id = auth.uid()))
      )
    )
  );

DROP POLICY IF EXISTS "submissions_self_or_owner" ON public.answer_submissions;
CREATE POLICY "submissions_self_or_owner" ON public.answer_submissions
  FOR SELECT TO authenticated
  USING (
    student_id = auth.uid()
    OR public.is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM public.question_attempts qa
      JOIN public.viva_sessions s ON s.id = qa.session_id
      JOIN public.campaigns c ON c.id = s.campaign_id
      WHERE qa.id = attempt_id AND c.owner_teacher_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "evaluations_self_or_owner" ON public.answer_evaluations;
CREATE POLICY "evaluations_self_or_owner" ON public.answer_evaluations
  FOR SELECT TO authenticated
  USING (
    public.is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM public.answer_submissions sub
      JOIN public.question_attempts qa ON qa.id = sub.attempt_id
      JOIN public.viva_sessions s ON s.id = qa.session_id
      LEFT JOIN public.campaigns c ON c.id = s.campaign_id
      WHERE sub.id = submission_id AND (sub.student_id = auth.uid() OR c.owner_teacher_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "session_events_self_or_owner" ON public.session_events;
CREATE POLICY "session_events_self_or_owner" ON public.session_events
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.viva_sessions s
      LEFT JOIN public.campaigns c ON c.id = s.campaign_id
      WHERE s.id = session_id AND (s.student_id = auth.uid() OR c.owner_teacher_id = auth.uid() OR public.is_platform_admin())
    )
  );

DROP POLICY IF EXISTS "peas_metrics_owner_or_admin" ON public.peas_metrics;
CREATE POLICY "peas_metrics_owner_or_admin" ON public.peas_metrics
  FOR SELECT TO authenticated
  USING (
    public.is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM public.viva_sessions s
      LEFT JOIN public.campaigns c ON c.id = s.campaign_id
      WHERE s.id = session_id AND (s.student_id = auth.uid() OR c.owner_teacher_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "integrity_events_owner_or_admin" ON public.anti_cheating_events;
CREATE POLICY "integrity_events_owner_or_admin" ON public.anti_cheating_events
  FOR SELECT TO authenticated
  USING (
    student_id = auth.uid()
    OR public.is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM public.viva_sessions s
      JOIN public.campaigns c ON c.id = s.campaign_id
      WHERE s.id = session_id AND c.owner_teacher_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "recordings_self_or_campaign_owner" ON public.recording_metadata;
CREATE POLICY "recordings_self_or_campaign_owner" ON public.recording_metadata
  FOR SELECT TO authenticated
  USING (
    student_id = auth.uid()
    OR public.is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM public.viva_sessions s
      JOIN public.campaigns c ON c.id = s.campaign_id
      WHERE s.id = session_id AND c.owner_teacher_id = auth.uid()
    )
  );

-- Notifications (Recipient Isolated) & Audit Logs (Admin Only)
DROP POLICY IF EXISTS "notifications_recipient_only" ON public.notifications;
CREATE POLICY "notifications_recipient_only" ON public.notifications
  FOR SELECT TO authenticated
  USING (recipient_id = auth.uid());

DROP POLICY IF EXISTS "notifications_recipient_mark_read" ON public.notifications;
CREATE POLICY "notifications_recipient_mark_read" ON public.notifications
  FOR UPDATE TO authenticated
  USING (recipient_id = auth.uid())
  WITH CHECK (recipient_id = auth.uid());

DROP POLICY IF EXISTS "notification_prefs_self" ON public.notification_preferences;
CREATE POLICY "notification_prefs_self" ON public.notification_preferences
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "audit_logs_admin_read" ON public.admin_audit_logs;
CREATE POLICY "audit_logs_admin_read" ON public.admin_audit_logs
  FOR SELECT TO authenticated
  USING (public.is_platform_admin());

-- ============================================================================
-- 12. Private Supabase Storage Buckets & Object Policies (Never Public!)
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('course-materials', 'course-materials', false, 15728640, ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']),
  ('session-recordings', 'session-recordings', false, 52428800, ARRAY['video/webm', 'audio/webm', 'audio/ogg']),
  ('generated-reports', 'generated-reports', false, 10485760, ARRAY['application/pdf'])
ON CONFLICT (id) DO UPDATE
  SET public = false;

DROP POLICY IF EXISTS "storage_course_materials_teacher_owner" ON storage.objects;
CREATE POLICY "storage_course_materials_teacher_owner" ON storage.objects
  FOR ALL TO authenticated
  USING (
    bucket_id = 'course-materials'
    AND (auth.uid())::text = (storage.foldername(name))[1]
    AND public.is_approved_teacher()
  )
  WITH CHECK (
    bucket_id = 'course-materials'
    AND (auth.uid())::text = (storage.foldername(name))[1]
    AND public.is_approved_teacher()
  );

DROP POLICY IF EXISTS "storage_recordings_student_owner_insert" ON storage.objects;
CREATE POLICY "storage_recordings_student_owner_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'session-recordings'
    AND (auth.uid())::text = (storage.foldername(name))[1]
  );

DROP POLICY IF EXISTS "storage_recordings_authorized_read" ON storage.objects;
CREATE POLICY "storage_recordings_authorized_read" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'session-recordings'
    AND (
      (auth.uid())::text = (storage.foldername(name))[1]
      OR public.is_platform_admin()
    )
  );
