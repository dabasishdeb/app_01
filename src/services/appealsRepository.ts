import { getSupabaseClient } from '../lib/supabase';
import type { RepoResult } from './vaultRepository';

export type AppealDecision = 'upheld' | 'adjusted' | 'dismissed';

export interface EvaluationAppealRecord {
  id: string;
  submissionId: string;
  evaluationId: string;
  sessionId: string;
  studentId: string;
  studentName: string;
  campaignId: string | null;
  campaignTitle: string;
  courseId: string;
  courseCode: string;
  reasonText: string;
  status: 'pending' | AppealDecision;
  originalScore: number;
  adjustedScore: number | null;
  maxScore: number;
  reviewerNotes: string | null;
  reviewedAt: string | null;
  createdAt: string;
  promptExcerpt: string;
  answerExcerpt: string;
  classification: string;
  feedbackText: string;
}

export function validateAppealScoreBounds(adjustedScore: number, maxScore: number): boolean {
  return (
    Number.isFinite(adjustedScore) &&
    Number.isFinite(maxScore) &&
    maxScore > 0 &&
    adjustedScore >= 0 &&
    adjustedScore <= maxScore
  );
}

export async function submitEvaluationAppeal(
  submissionId: string,
  reasonText: string,
): Promise<RepoResult<{ appealId: string }>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };
  if (reasonText.trim().length < 10) {
    return { ok: false, error: 'Please provide at least 10 characters explaining your appeal.' };
  }

  const { data, error } = await client.rpc('submit_evaluation_appeal', {
    p_submission_id: submissionId,
    p_reason_text: reasonText.trim(),
  });

  if (error) return { ok: false, error: error.message };
  const raw = (data ?? {}) as Record<string, unknown>;
  return { ok: true, data: { appealId: String(raw.appeal_id ?? '') } };
}

export async function listEvaluationAppeals(
  courseId?: string,
): Promise<RepoResult<EvaluationAppealRecord[]>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };

  const { data, error } = await client.rpc('list_evaluation_appeals', {
    p_course_id: courseId || null,
  });

  if (error) return { ok: false, error: error.message };
  const raw = (data ?? {}) as Record<string, unknown>;
  const rows = Array.isArray(raw.appeals) ? (raw.appeals as Array<Record<string, unknown>>) : [];

  return {
    ok: true,
    data: rows.map((r) => ({
      id: String(r.id ?? ''),
      submissionId: String(r.submission_id ?? ''),
      evaluationId: String(r.evaluation_id ?? ''),
      sessionId: String(r.session_id ?? ''),
      studentId: String(r.student_id ?? ''),
      studentName: String(r.student_name ?? 'Student'),
      campaignId: r.campaign_id ? String(r.campaign_id) : null,
      campaignTitle: String(r.campaign_title ?? ''),
      courseId: String(r.course_id ?? ''),
      courseCode: String(r.course_code ?? ''),
      reasonText: String(r.reason_text ?? ''),
      status: (r.status as 'pending' | AppealDecision) ?? 'pending',
      originalScore: Number(r.original_score ?? 0),
      adjustedScore:
        r.adjusted_score !== null && r.adjusted_score !== undefined
          ? Number(r.adjusted_score)
          : null,
      maxScore: Number(r.max_score ?? 5),
      reviewerNotes: r.reviewer_notes ? String(r.reviewer_notes) : null,
      reviewedAt: r.reviewed_at ? String(r.reviewed_at) : null,
      createdAt: String(r.created_at ?? ''),
      promptExcerpt: String(r.prompt_excerpt ?? ''),
      answerExcerpt: String(r.answer_excerpt ?? ''),
      classification: String(r.classification ?? ''),
      feedbackText: String(r.feedback_text ?? ''),
    })),
  };
}

export async function resolveEvaluationAppeal(params: {
  appealId: string;
  decision: AppealDecision;
  adjustedScore?: number | null;
  reviewerNotes: string;
}): Promise<RepoResult<{ appealId: string; status: AppealDecision; adjustedScore: number | null }>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };

  if (params.reviewerNotes.trim().length < 5) {
    return {
      ok: false,
      error: 'Reviewer explanation (at least 5 characters) is required for audit trail.',
    };
  }

  const { data, error } = await client.rpc('resolve_evaluation_appeal', {
    p_appeal_id: params.appealId,
    p_decision: params.decision,
    p_adjusted_score:
      params.decision === 'adjusted' && typeof params.adjustedScore === 'number'
        ? params.adjustedScore
        : null,
    p_reviewer_notes: params.reviewerNotes.trim(),
  });

  if (error) return { ok: false, error: error.message };
  const raw = (data ?? {}) as Record<string, unknown>;
  return {
    ok: true,
    data: {
      appealId: String(raw.appeal_id ?? params.appealId),
      status: (raw.status as AppealDecision) ?? params.decision,
      adjustedScore:
        raw.adjusted_score !== null && raw.adjusted_score !== undefined
          ? Number(raw.adjusted_score)
          : null,
    },
  };
}
