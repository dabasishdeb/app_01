import type { DifficultyLevel, Locale, QuestionOrigin } from '../domain/types';
import { apiFetch, readJsonSafe } from '../lib/apiClient';
import { getSupabaseClient } from '../lib/supabase';
import type { RepoResult } from './vaultRepository';

export interface QuestionBankItem {
  id: string;
  courseId: string;
  topicId: string;
  origin: QuestionOrigin;
  difficulty: DifficultyLevel;
  language: Locale;
  currentVersion: number;
  approvalStatus: 'draft' | 'pending_review' | 'approved' | 'archived';
  isArchived: boolean;
  createdAt: string;
  activeVersionId: string;
  studentVisiblePrompt: string;
  neverAutoTranslate: boolean;
  maxMarks: number;
  recommendedSeconds: number;
  generationModel: string | null;
  referenceAnswer: string;
  expectedConcepts: string[];
  markingRubric: string;
  followUpGuidance: string | null;
  examinerNotes: string | null;
  sourceCitations: Array<{
    sourceKind: QuestionOrigin;
    pageNumber: number | null;
    materialChunkId: string | null;
  }>;
}

export interface QuestionVersionHistoryEntry {
  id: string;
  versionNumber: number;
  studentVisiblePrompt: string;
  neverAutoTranslate: boolean;
  maxMarks: number;
  recommendedSeconds: number;
  createdAt: string;
  referenceAnswer: string;
  markingRubric: string;
  expectedConcepts: string[];
}

export async function listCourseQuestions(courseId: string): Promise<RepoResult<QuestionBankItem[]>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };

  const { data: qRows, error: qErr } = await client
    .from('questions')
    .select('*')
    .eq('course_id', courseId)
    .order('updated_at', { ascending: false });

  if (qErr) return { ok: false, error: qErr.message };
  if (!qRows || qRows.length === 0) return { ok: true, data: [] };

  const questionIds = qRows.map((q) => q.id);
  const { data: verRows, error: verErr } = await client
    .from('question_versions')
    .select('*')
    .in('question_id', questionIds);

  if (verErr) return { ok: false, error: verErr.message };

  const activeVersions = (verRows ?? []).filter((v) => {
    const parent = qRows.find((q) => q.id === v.question_id);
    return parent && v.version_number === parent.current_version;
  });

  const versionIds = activeVersions.map((v) => v.id);
  const [{ data: rubricRows }, { data: refRows }] = await Promise.all([
    versionIds.length > 0
      ? client.from('question_private_rubrics').select('*').in('question_version_id', versionIds)
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    versionIds.length > 0
      ? client.from('question_source_refs').select('*').in('question_version_id', versionIds)
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
  ]);

  const rubricMap = new Map((rubricRows ?? []).map((r) => [r.question_version_id as string, r]));
  const refMap = new Map<string, Array<Record<string, unknown>>>();
  for (const r of refRows ?? []) {
    const vid = r.question_version_id as string;
    const list = refMap.get(vid) ?? [];
    list.push(r);
    refMap.set(vid, list);
  }

  const items: QuestionBankItem[] = [];
  for (const q of qRows) {
    const ver = activeVersions.find((v) => v.question_id === q.id);
    if (!ver) continue;
    const rubric = rubricMap.get(ver.id);
    const refs = refMap.get(ver.id) ?? [];

    items.push({
      id: q.id,
      courseId: q.course_id,
      topicId: q.topic_id,
      origin: q.origin,
      difficulty: q.difficulty,
      language: q.language,
      currentVersion: q.current_version,
      approvalStatus: q.approval_status,
      isArchived: q.is_archived,
      createdAt: q.created_at,
      activeVersionId: ver.id,
      studentVisiblePrompt: ver.student_visible_prompt,
      neverAutoTranslate: ver.never_auto_translate,
      maxMarks: Number(ver.max_marks),
      recommendedSeconds: ver.recommended_seconds,
      generationModel: ver.generation_model,
      referenceAnswer: String(rubric?.reference_answer ?? ''),
      expectedConcepts: Array.isArray(rubric?.expected_concepts)
        ? (rubric.expected_concepts as string[])
        : [],
      markingRubric: String(rubric?.marking_rubric ?? ''),
      followUpGuidance: rubric?.follow_up_guidance ? String(rubric.follow_up_guidance) : null,
      examinerNotes: rubric?.examiner_notes ? String(rubric.examiner_notes) : null,
      sourceCitations: refs.map((r) => ({
        sourceKind: r.source_kind as QuestionOrigin,
        pageNumber: typeof r.page_number === 'number' ? r.page_number : null,
        materialChunkId: r.material_chunk_id ? String(r.material_chunk_id) : null,
      })),
    });
  }

  return { ok: true, data: items };
}

export async function listQuestionVersionHistory(
  questionId: string,
): Promise<RepoResult<QuestionVersionHistoryEntry[]>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };

  const { data: vers, error } = await client
    .from('question_versions')
    .select('*')
    .eq('question_id', questionId)
    .order('version_number', { ascending: false });

  if (error) return { ok: false, error: error.message };

  const verIds = (vers ?? []).map((v) => v.id);
  const { data: rubrics } =
    verIds.length > 0
      ? await client.from('question_private_rubrics').select('*').in('question_version_id', verIds)
      : { data: [] };

  const rubricMap = new Map((rubrics ?? []).map((r) => [r.question_version_id, r]));

  return {
    ok: true,
    data: (vers ?? []).map((v) => {
      const r = rubricMap.get(v.id);
      return {
        id: v.id,
        versionNumber: v.version_number,
        studentVisiblePrompt: v.student_visible_prompt,
        neverAutoTranslate: v.never_auto_translate,
        maxMarks: Number(v.max_marks),
        recommendedSeconds: v.recommended_seconds,
        createdAt: v.created_at,
        referenceAnswer: String(r?.reference_answer ?? ''),
        markingRubric: String(r?.marking_rubric ?? ''),
        expectedConcepts: Array.isArray(r?.expected_concepts) ? (r.expected_concepts as string[]) : [],
      };
    }),
  };
}

export async function createManualQuestion(input: {
  courseId: string;
  topicId: string;
  difficulty: DifficultyLevel;
  language: Locale;
  studentVisiblePrompt: string;
  neverAutoTranslate: boolean;
  maxMarks: number;
  recommendedSeconds: number;
  referenceAnswer: string;
  expectedConcepts: string[];
  markingRubric: string;
  followUpGuidance?: string;
  examinerNotes?: string;
  approveImmediately: boolean;
}): Promise<RepoResult<{ questionId: string; versionNumber: number }>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };

  const { data, error } = await client.rpc('create_question_with_version', {
    p_course_id: input.courseId,
    p_topic_id: input.topicId,
    p_origin: 'teacher_authored',
    p_difficulty: input.difficulty,
    p_language: input.language,
    p_student_visible_prompt: input.studentVisiblePrompt,
    p_never_auto_translate: input.neverAutoTranslate,
    p_max_marks: input.maxMarks,
    p_recommended_seconds: input.recommendedSeconds,
    p_reference_answer: input.referenceAnswer,
    p_expected_concepts: input.expectedConcepts,
    p_marking_rubric: input.markingRubric,
    p_follow_up_guidance: input.followUpGuidance ?? null,
    p_examiner_notes: input.examinerNotes ?? null,
    p_generation_model: null,
    p_initial_status: input.approveImmediately ? 'approved' : 'draft',
    p_material_chunk_id: null,
    p_page_number: null,
  });

  if (error) return { ok: false, error: error.message };
  const payload = data as { question_id?: string; version_number?: number };
  return {
    ok: true,
    data: {
      questionId: payload.question_id ?? '',
      versionNumber: payload.version_number ?? 1,
    },
  };
}

export async function createNewQuestionVersion(input: {
  questionId: string;
  studentVisiblePrompt: string;
  neverAutoTranslate: boolean;
  maxMarks: number;
  recommendedSeconds: number;
  referenceAnswer: string;
  expectedConcepts: string[];
  markingRubric: string;
  followUpGuidance?: string;
  examinerNotes?: string;
  difficulty?: DifficultyLevel;
}): Promise<RepoResult<{ versionNumber: number }>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };

  const { data, error } = await client.rpc('create_question_new_version', {
    p_question_id: input.questionId,
    p_student_visible_prompt: input.studentVisiblePrompt,
    p_never_auto_translate: input.neverAutoTranslate,
    p_max_marks: input.maxMarks,
    p_recommended_seconds: input.recommendedSeconds,
    p_reference_answer: input.referenceAnswer,
    p_expected_concepts: input.expectedConcepts,
    p_marking_rubric: input.markingRubric,
    p_follow_up_guidance: input.followUpGuidance ?? null,
    p_examiner_notes: input.examinerNotes ?? null,
    p_difficulty: input.difficulty ?? null,
  });

  if (error) return { ok: false, error: error.message };
  const payload = data as { version_number?: number };
  return { ok: true, data: { versionNumber: payload.version_number ?? 2 } };
}

export async function setQuestionApprovalStatus(
  questionId: string,
  status: 'draft' | 'pending_review' | 'approved' | 'archived',
  archive?: boolean,
): Promise<RepoResult> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };

  const resolvedArchive =
    archive !== undefined ? archive : status === 'archived' ? true : status === 'approved' ? false : null;

  const { error } = await client.rpc('set_question_approval_status', {
    p_question_id: questionId,
    p_status: status,
    p_archive: resolvedArchive,
  });

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function generateSourceADraftQuestions(input: {
  courseId: string;
  topicId: string;
  materialId: string;
  difficulty: DifficultyLevel;
  language: Locale;
  count: number;
}): Promise<RepoResult<{ createdCount: number; questionIds: string[] }>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };
  const { data: sessionData } = await client.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) return { ok: false, error: 'Authentication required.' };

  try {
    const res = await apiFetch('/api/questions/generate-source-a', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(input),
    });

    const payload = await readJsonSafe<{
      createdCount?: number;
      questionIds?: string[];
    }>(res);

    if (!res.ok || !payload.ok) {
      return { ok: false, error: payload.error ?? `Source A generation failed (HTTP ${res.status}).` };
    }

    return {
      ok: true,
      data: {
        createdCount: payload.createdCount ?? 0,
        questionIds: payload.questionIds ?? [],
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error during Source A generation.',
    };
  }
}
