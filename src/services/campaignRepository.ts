import {
  extractCampaignToken,
  type CampaignStatus,
} from '../domain/campaigns/campaignPolicy';
import type { DifficultyLevel, InputModality, Locale, QuestionOrigin } from '../domain/types';
import { getSupabaseClient } from '../lib/supabase';
import type { RepoResult } from './vaultRepository';

export interface TeacherCampaignRecord {
  id: string;
  ownerTeacherId: string;
  courseId: string;
  courseCode: string;
  courseTitleEn: string;
  title: string;
  shareToken: string;
  status: CampaignStatus;
  mainQuestionCount: number;
  maxFollowupsPerQuestion: number;
  secondsPerQuestion: number;
  maxParticipants: number;
  enrolledCount: number;
  pinnedCount: number;
  allowedSources: QuestionOrigin[];
  policy: {
    difficulty?: DifficultyLevel;
    language?: Locale;
    modality?: InputModality;
    requireIntegrityGuard?: boolean;
  };
  startsAt: string | null;
  registrationDeadline: string | null;
  expiresAt: string | null;
  createdAt: string;
}

export interface CampaignLookupPreview {
  id: string;
  title: string;
  shareToken: string;
  status: CampaignStatus;
  mainQuestionCount: number;
  maxFollowupsPerQuestion: number;
  secondsPerQuestion: number;
  maxParticipants: number;
  enrolledCount: number;
  startsAt: string | null;
  registrationDeadline: string | null;
  expiresAt: string | null;
  courseCode: string;
  courseTitleEn: string;
  courseTitleBn: string;
  department: string;
  alreadyEnrolled: boolean;
  myEnrollmentStatus: string | null;
  studentProfileComplete: boolean;
  policy: {
    difficulty?: DifficultyLevel;
    language?: Locale;
    modality?: InputModality;
  };
}

export interface StudentEnrollmentRecord {
  enrollmentId: string;
  campaignId: string;
  status: string;
  enrolledAt: string;
  campaignTitle: string;
  shareToken: string;
  campaignStatus: CampaignStatus;
  mainQuestionCount: number;
  secondsPerQuestion: number;
  courseCode: string;
  courseTitleEn: string;
  courseTitleBn: string;
  registrationDeadline: string | null;
  expiresAt: string | null;
  policy?: {
    difficulty?: DifficultyLevel;
    language?: Locale;
    modality?: InputModality;
  };
}

export interface CoursePoolStats {
  approvedByOrigin: Record<QuestionOrigin, number>;
  approvedQuestions: Array<{
    id: string;
    origin: QuestionOrigin;
    difficulty: DifficultyLevel;
    language: Locale;
    promptPreview: string;
  }>;
}

export interface EnrolledParticipantSummary {
  enrollmentId: string;
  studentId: string;
  fullName: string;
  studentIdNumber: string;
  department: string;
  levelName: string;
  termName: string;
  status: string;
  enrolledAt: string;
}

export async function getCourseApprovedPoolStats(
  courseId: string,
): Promise<RepoResult<CoursePoolStats>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };

  const { data: qRows, error } = await client
    .from('questions')
    .select('id, origin, difficulty, language, current_version')
    .eq('course_id', courseId)
    .eq('approval_status', 'approved')
    .eq('is_archived', false);

  if (error) return { ok: false, error: error.message };

  const counts: Record<QuestionOrigin, number> = {
    course_material_ai: 0,
    online_resource_ai: 0,
    teacher_authored: 0,
  };

  const rows = qRows ?? [];
  for (const r of rows) {
    const origin = r.origin as QuestionOrigin;
    if (origin in counts) counts[origin] += 1;
  }

  const qIds = rows.map((r) => r.id);
  const { data: vRows } =
    qIds.length > 0
      ? await client
          .from('question_versions')
          .select('question_id, version_number, student_visible_prompt')
          .in('question_id', qIds)
      : { data: [] };

  const approvedQuestions = rows.map((q) => {
    const ver = (vRows ?? []).find(
      (v) => v.question_id === q.id && v.version_number === q.current_version,
    );
    return {
      id: q.id,
      origin: q.origin as QuestionOrigin,
      difficulty: q.difficulty as DifficultyLevel,
      language: q.language as Locale,
      promptPreview: ver?.student_visible_prompt ?? 'Approved question',
    };
  });

  return {
    ok: true,
    data: { approvedByOrigin: counts, approvedQuestions },
  };
}

export async function listTeacherCampaigns(): Promise<RepoResult<TeacherCampaignRecord[]>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };

  const { data: campaigns, error } = await client
    .from('campaigns')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) return { ok: false, error: error.message };
  if (!campaigns || campaigns.length === 0) return { ok: true, data: [] };

  const courseIds = [...new Set(campaigns.map((c) => c.course_id))];
  const campaignIds = campaigns.map((c) => c.id);

  const [{ data: courses }, { data: enrollments }, { data: pins }] = await Promise.all([
    client.from('courses').select('id, code, title_en').in('id', courseIds),
    client.from('enrollments').select('id, campaign_id').in('campaign_id', campaignIds),
    client.from('campaign_pinned_questions').select('id, campaign_id').in('campaign_id', campaignIds),
  ]);

  const courseMap = new Map((courses ?? []).map((c) => [c.id, c]));
  const enrollCounts = new Map<string, number>();
  for (const e of enrollments ?? []) {
    enrollCounts.set(e.campaign_id, (enrollCounts.get(e.campaign_id) ?? 0) + 1);
  }
  const pinCounts = new Map<string, number>();
  for (const p of pins ?? []) {
    pinCounts.set(p.campaign_id, (pinCounts.get(p.campaign_id) ?? 0) + 1);
  }

  return {
    ok: true,
    data: campaigns.map((c) => {
      const course = courseMap.get(c.course_id);
      return {
        id: c.id,
        ownerTeacherId: c.owner_teacher_id,
        courseId: c.course_id,
        courseCode: course?.code ?? 'Course',
        courseTitleEn: course?.title_en ?? '',
        title: c.title,
        shareToken: c.share_token,
        status: c.status as CampaignStatus,
        mainQuestionCount: c.main_question_count,
        maxFollowupsPerQuestion: c.max_followups_per_question,
        secondsPerQuestion: c.seconds_per_question,
        maxParticipants: c.max_participants,
        enrolledCount: enrollCounts.get(c.id) ?? 0,
        pinnedCount: pinCounts.get(c.id) ?? 0,
        allowedSources: Array.isArray(c.allowed_sources)
          ? (c.allowed_sources as QuestionOrigin[])
          : ['teacher_authored'],
        policy: (c.policy_json ?? {}) as TeacherCampaignRecord['policy'],
        startsAt: c.starts_at,
        registrationDeadline: c.registration_deadline,
        expiresAt: c.expires_at,
        createdAt: c.created_at,
      };
    }),
  };
}

function mapCampaignRpcError(message: string): string {
  if (message.includes('you do not own this course')) {
    return 'You can only create campaigns for a course you own. Select or create your own course in Courses & Vault.';
  }
  if (message.includes('Approved teacher or admin role required')) {
    return 'Your account must be an approved teacher or platform admin to manage campaigns.';
  }
  if (message.includes('Publication blocked')) {
    return `${message} Enable Online Search (Source B), add approved questions, or Save as Draft.`;
  }
  return message;
}

export async function createTeacherCampaign(input: {
  courseId: string;
  title: string;
  mainQuestionCount: number;
  maxFollowupsPerQuestion: number;
  secondsPerQuestion: number;
  maxParticipants: number;
  allowedSources: QuestionOrigin[];
  difficulty: DifficultyLevel;
  language: Locale;
  modality: InputModality;
  requireIntegrityGuard: boolean;
  initialStatus: 'draft' | 'published' | 'active';
  startsAt?: string | null;
  registrationDeadline?: string | null;
  expiresAt?: string | null;
  pinnedQuestionIds: string[];
}): Promise<RepoResult<{ campaignId: string; shareToken: string; status: CampaignStatus }>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };

  const { data, error } = await client.rpc('create_campaign_with_pins', {
    p_course_id: input.courseId,
    p_title: input.title,
    p_main_question_count: input.mainQuestionCount,
    p_max_followups_per_question: input.maxFollowupsPerQuestion,
    p_seconds_per_question: input.secondsPerQuestion,
    p_max_participants: input.maxParticipants,
    p_allowed_sources: input.allowedSources,
    p_policy_json: {
      difficulty: input.difficulty,
      language: input.language,
      modality: input.modality,
      requireIntegrityGuard: input.requireIntegrityGuard,
    },
    p_initial_status: input.initialStatus,
    p_starts_at: input.startsAt || null,
    p_registration_deadline: input.registrationDeadline || null,
    p_expires_at: input.expiresAt || null,
    p_pinned_question_ids: input.pinnedQuestionIds,
  });

  if (error) return { ok: false, error: mapCampaignRpcError(error.message) };
  const payload = data as { campaign_id?: string; share_token?: string; status?: CampaignStatus };
  return {
    ok: true,
    data: {
      campaignId: payload.campaign_id ?? '',
      shareToken: payload.share_token ?? '',
      status: payload.status ?? input.initialStatus,
    },
  };
}

export async function setCampaignLifecycleStatus(
  campaignId: string,
  nextStatus: CampaignStatus,
): Promise<RepoResult> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };

  const { error } = await client.rpc('set_campaign_lifecycle_status', {
    p_campaign_id: campaignId,
    p_next_status: nextStatus,
  });

  if (error) return { ok: false, error: mapCampaignRpcError(error.message) };
  return { ok: true };
}

export async function listCampaignParticipants(
  campaignId: string,
): Promise<RepoResult<EnrolledParticipantSummary[]>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };

  const { data: enrollments, error } = await client
    .from('enrollments')
    .select('id, student_id, status, enrolled_at')
    .eq('campaign_id', campaignId)
    .order('enrolled_at', { ascending: true });

  if (error) return { ok: false, error: error.message };
  if (!enrollments || enrollments.length === 0) return { ok: true, data: [] };

  const studentIds = enrollments.map((e) => e.student_id);
  const [{ data: profiles }, { data: studentProfiles }] = await Promise.all([
    client.from('profiles').select('id, full_name').in('id', studentIds),
    client
      .from('student_profiles')
      .select('user_id, student_id_number, department, level_name, term_name')
      .in('user_id', studentIds),
  ]);

  const nameMap = new Map((profiles ?? []).map((p) => [p.id, p.full_name]));
  const spMap = new Map((studentProfiles ?? []).map((sp) => [sp.user_id, sp]));

  return {
    ok: true,
    data: enrollments.map((e) => {
      const sp = spMap.get(e.student_id);
      return {
        enrollmentId: e.id,
        studentId: e.student_id,
        fullName: nameMap.get(e.student_id) ?? 'Student',
        studentIdNumber: sp?.student_id_number ?? '—',
        department: sp?.department ?? '—',
        levelName: sp?.level_name ?? '—',
        termName: sp?.term_name ?? '—',
        status: e.status,
        enrolledAt: e.enrolled_at,
      };
    }),
  };
}

export async function lookupCampaignByTokenOrUrl(
  tokenOrUrl: string,
): Promise<RepoResult<CampaignLookupPreview>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };

  const token = extractCampaignToken(tokenOrUrl);
  if (!token) {
    return { ok: false, error: 'Enter a valid campaign code or HTTPS /join/ link.' };
  }

  const { data, error } = await client.rpc('lookup_campaign_by_token', {
    p_token: token,
  });

  if (error) return { ok: false, error: error.message };
  const payload = data as { ok?: boolean; error?: string; campaign?: Record<string, unknown> };
  if (!payload?.ok || !payload.campaign) {
    return { ok: false, error: payload?.error ?? 'Campaign not found.' };
  }

  const c = payload.campaign;
  return {
    ok: true,
    data: {
      id: String(c.id),
      title: String(c.title),
      shareToken: String(c.share_token),
      status: c.status as CampaignStatus,
      mainQuestionCount: Number(c.main_question_count),
      maxFollowupsPerQuestion: Number(c.max_followups_per_question),
      secondsPerQuestion: Number(c.seconds_per_question),
      maxParticipants: Number(c.max_participants),
      enrolledCount: Number(c.enrolled_count ?? 0),
      startsAt: c.starts_at ? String(c.starts_at) : null,
      registrationDeadline: c.registration_deadline ? String(c.registration_deadline) : null,
      expiresAt: c.expires_at ? String(c.expires_at) : null,
      courseCode: String(c.course_code ?? ''),
      courseTitleEn: String(c.course_title_en ?? ''),
      courseTitleBn: String(c.course_title_bn ?? ''),
      department: String(c.department ?? ''),
      alreadyEnrolled: Boolean(c.already_enrolled),
      myEnrollmentStatus: c.my_enrollment_status ? String(c.my_enrollment_status) : null,
      studentProfileComplete: Boolean(c.student_profile_complete),
      policy: (c.policy_json ?? {}) as CampaignLookupPreview['policy'],
    },
  };
}

export async function enrollStudentInCampaign(
  tokenOrUrl: string,
): Promise<RepoResult<{ campaignId: string; alreadyEnrolled: boolean; status: string }>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };

  const token = extractCampaignToken(tokenOrUrl);
  if (!token) {
    return { ok: false, error: 'Enter a valid campaign code or HTTPS /join/ link.' };
  }

  const { data, error } = await client.rpc('enroll_in_campaign_by_token', {
    p_token: token,
  });

  if (error) return { ok: false, error: error.message };
  const payload = data as {
    ok?: boolean;
    campaign_id?: string;
    already_enrolled?: boolean;
    status?: string;
  };
  return {
    ok: true,
    data: {
      campaignId: payload.campaign_id ?? '',
      alreadyEnrolled: Boolean(payload.already_enrolled),
      status: payload.status ?? 'enrolled',
    },
  };
}

export async function listMyStudentEnrollments(): Promise<RepoResult<StudentEnrollmentRecord[]>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };

  const { data: sessionData } = await client.auth.getSession();
  const uid = sessionData.session?.user.id;
  if (!uid) return { ok: false, error: 'Authentication required.' };

  const { data: enrollments, error } = await client
    .from('enrollments')
    .select('id, campaign_id, status, enrolled_at')
    .eq('student_id', uid)
    .order('enrolled_at', { ascending: false });

  if (error) return { ok: false, error: error.message };
  if (!enrollments || enrollments.length === 0) return { ok: true, data: [] };

  const campaignIds = enrollments.map((e) => e.campaign_id);
  const { data: campaigns, error: campErr } = await client
    .from('campaigns')
    .select('id, course_id, title, share_token, status, main_question_count, seconds_per_question, registration_deadline, expires_at, policy_json')
    .in('id', campaignIds);

  if (campErr) return { ok: false, error: campErr.message };

  const courseIds = [...new Set((campaigns ?? []).map((c) => c.course_id))];
  const { data: courses } =
    courseIds.length > 0
      ? await client.from('courses').select('id, code, title_en, title_bn').in('id', courseIds)
      : { data: [] };

  const campMap = new Map((campaigns ?? []).map((c) => [c.id, c]));
  const courseMap = new Map((courses ?? []).map((c) => [c.id, c]));

  const records: StudentEnrollmentRecord[] = [];
  for (const e of enrollments) {
    const camp = campMap.get(e.campaign_id);
    if (!camp) continue;
    const course = courseMap.get(camp.course_id);
    records.push({
      enrollmentId: e.id,
      campaignId: camp.id,
      status: e.status,
      enrolledAt: e.enrolled_at,
      campaignTitle: camp.title,
      shareToken: camp.share_token,
      campaignStatus: camp.status as CampaignStatus,
      mainQuestionCount: camp.main_question_count,
      secondsPerQuestion: camp.seconds_per_question,
      courseCode: course?.code ?? 'Course',
      courseTitleEn: course?.title_en ?? '',
      courseTitleBn: course?.title_bn ?? '',
      registrationDeadline: camp.registration_deadline,
      expiresAt: camp.expires_at,
      policy: (camp.policy_json ?? {}) as StudentEnrollmentRecord['policy'],
    });
  }

  return { ok: true, data: records };
}
