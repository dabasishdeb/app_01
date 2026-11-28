import type {
  AssignmentSource,
  DifficultyLevel,
  EvaluationClassification,
  IndividualVivaConfig,
  InputModality,
  Locale,
  PeasActionType,
  QuestionOrigin,
  SessionStatus,
  VivaIntent,
  VivaMode,
} from '../domain/types';
import { apiFetch, readJsonSafe } from '../lib/apiClient';
import { getSupabaseClient } from '../lib/supabase';
import type { RepoResult } from './vaultRepository';

export interface OnlineCitationRef {
  url: string;
  title: string;
  domain: string;
  retrievedAtIso: string;
}

export interface EvaluationSnapshot {
  classification: EvaluationClassification | string;
  score: number;
  maxScore: number;
  feedbackText: string;
  rubricEvidence: {
    matchedConcepts?: string[];
    missingConcepts?: string[];
    evidenceSummary?: string;
  };
  uncertaintyFlag: boolean;
}

export interface ActiveAttemptSnapshot {
  id: string;
  attemptIndex: number;
  presentedAt: string;
  deadlineAt: string;
  ttsCompletedAt: string | null;
  durationSeconds: number;
  isTimedOut: boolean;
  isFollowup: boolean;
  targetDifficulty: DifficultyLevel;
  questionVersionId: string;
  versionNumber: number;
  studentVisiblePrompt: string;
  neverAutoTranslate: boolean;
  maxMarks: number;
  origin: QuestionOrigin;
  difficulty: DifficultyLevel;
  language: Locale;
  assignmentSource: AssignmentSource;
  citations: OnlineCitationRef[];
}

export interface CompletedAttemptSnapshot {
  attemptId: string;
  attemptIndex: number;
  isFollowup: boolean;
  studentVisiblePrompt: string;
  neverAutoTranslate: boolean;
  assignmentSource: AssignmentSource;
  answerText: string;
  voiceTranscript: string | null;
  studentConfidence: number | null;
  submittedAt: string;
  isTimeoutSubmission: boolean;
  citations: OnlineCitationRef[];
  evaluation: EvaluationSnapshot | null;
}

export interface IntegritySnapshot {
  strikes: number;
  maxStrikes: number;
  terminatedReason: string | null;
  retakeCount: number;
  requireIntegrityGuard: boolean;
}

export interface CampaignSessionSnapshot {
  serverNowIso: string;
  session: {
    id: string;
    campaignId: string | null;
    courseId: string;
    mode: VivaMode;
    modality: InputModality;
    status: SessionStatus;
    currentDifficulty: DifficultyLevel;
    startedAt: string;
    endedAt: string | null;
  };
  integrity?: IntegritySnapshot;
  totalQuestions: number;
  completedCount: number;
  activeAttempt: ActiveAttemptSnapshot | null;
  completedAttempts: CompletedAttemptSnapshot[];
  duplicate?: boolean;
  timedOutRecorded?: boolean;
}

export type VivaTurnResponse =
  | {
      kind: 'coach_reply';
      intent: VivaIntent;
      action: PeasActionType;
      examinerReply: string;
      policyChecks: string[];
      serverNowIso: string;
    }
  | {
      kind: 'evaluated';
      duplicate: boolean;
      timedOutRecorded?: boolean;
      evaluation?: EvaluationSnapshot & {
        shouldFollowUp?: boolean;
        nextDifficulty?: DifficultyLevel;
      };
      snapshot: CampaignSessionSnapshot;
    };

function mapCitations(raw: unknown): OnlineCitationRef[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      url: String(item.url ?? ''),
      title: String(item.title ?? ''),
      domain: String(item.domain ?? ''),
      retrievedAtIso: String(item.retrievedAtIso ?? ''),
    }))
    .filter((c) => c.url.length > 0);
}

function mapEvaluation(raw: unknown): EvaluationSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const ev = raw as Record<string, unknown>;
  const evidence = (ev.rubric_evidence ?? ev.rubricEvidence ?? {}) as Record<string, unknown>;
  return {
    classification: String(ev.classification ?? 'Partially Correct'),
    score: Number(ev.score ?? 0),
    maxScore: Number(ev.max_score ?? ev.maxScore ?? 5),
    feedbackText: String(ev.feedback_text ?? ev.feedbackText ?? ''),
    rubricEvidence: {
      matchedConcepts: Array.isArray(evidence.matchedConcepts)
        ? evidence.matchedConcepts.filter((x): x is string => typeof x === 'string')
        : [],
      missingConcepts: Array.isArray(evidence.missingConcepts)
        ? evidence.missingConcepts.filter((x): x is string => typeof x === 'string')
        : [],
      evidenceSummary:
        typeof evidence.evidenceSummary === 'string' ? evidence.evidenceSummary : undefined,
    },
    uncertaintyFlag: Boolean(ev.uncertainty_flag ?? ev.uncertaintyFlag),
  };
}

export function mapSnapshotPayload(raw: Record<string, unknown>): CampaignSessionSnapshot {
  const s = (raw.session ?? {}) as Record<string, unknown>;
  const active = raw.active_attempt as Record<string, unknown> | null;
  const completed = Array.isArray(raw.completed_attempts)
    ? (raw.completed_attempts as Array<Record<string, unknown>>)
    : [];

  return {
    serverNowIso: String(raw.server_now_iso ?? new Date().toISOString()),
    session: {
      id: String(s.id ?? ''),
      campaignId: s.campaign_id ? String(s.campaign_id) : null,
      courseId: String(s.course_id ?? ''),
      mode: (s.mode as VivaMode) ?? 'exam',
      modality: (s.modality as InputModality) ?? 'text',
      status: (s.status as SessionStatus) ?? 'LOBBY',
      currentDifficulty: (s.current_difficulty as DifficultyLevel) ?? 'normal',
      startedAt: String(s.started_at ?? ''),
      endedAt: s.ended_at ? String(s.ended_at) : null,
    },
    integrity: raw.integrity
      ? {
          strikes: Number((raw.integrity as Record<string, unknown>).strikes ?? 0),
          maxStrikes: Number((raw.integrity as Record<string, unknown>).max_strikes ?? 3),
          terminatedReason: (raw.integrity as Record<string, unknown>).terminated_reason
            ? String((raw.integrity as Record<string, unknown>).terminated_reason)
            : null,
          retakeCount: Number((raw.integrity as Record<string, unknown>).retake_count ?? 0),
          requireIntegrityGuard: Boolean(
            (raw.integrity as Record<string, unknown>).require_integrity_guard ?? true,
          ),
        }
      : undefined,
    totalQuestions: Number(raw.total_questions ?? 0),
    completedCount: Number(raw.completed_count ?? 0),
    activeAttempt: active
      ? {
          id: String(active.id),
          attemptIndex: Number(active.attempt_index ?? 0),
          presentedAt: String(active.presented_at ?? ''),
          deadlineAt: String(active.deadline_at ?? ''),
          ttsCompletedAt: active.tts_completed_at ? String(active.tts_completed_at) : null,
          durationSeconds: Number(active.duration_seconds ?? 120),
          isTimedOut: Boolean(active.is_timed_out),
          isFollowup: Boolean(active.is_followup),
          targetDifficulty: (active.target_difficulty as DifficultyLevel) ?? 'normal',
          questionVersionId: String(active.question_version_id ?? ''),
          versionNumber: Number(active.version_number ?? 1),
          studentVisiblePrompt: String(active.student_visible_prompt ?? ''),
          neverAutoTranslate: Boolean(active.never_auto_translate ?? true),
          maxMarks: Number(active.max_marks ?? 10),
          origin: (active.origin as QuestionOrigin) ?? 'teacher_authored',
          difficulty: (active.difficulty as DifficultyLevel) ?? 'normal',
          language: (active.language as Locale) ?? 'en',
          assignmentSource: (active.assignment_source as AssignmentSource) ?? 'random',
          citations: mapCitations(active.citations),
        }
      : null,
    completedAttempts: completed.map((c) => ({
      attemptId: String(c.attempt_id ?? ''),
      attemptIndex: Number(c.attempt_index ?? 0),
      isFollowup: Boolean(c.is_followup),
      studentVisiblePrompt: String(c.student_visible_prompt ?? ''),
      neverAutoTranslate: Boolean(c.never_auto_translate ?? true),
      assignmentSource: (c.assignment_source as AssignmentSource) ?? 'random',
      answerText: String(c.answer_text ?? ''),
      voiceTranscript: c.voice_transcript ? String(c.voice_transcript) : null,
      studentConfidence:
        typeof c.student_confidence === 'number' ? Number(c.student_confidence) : null,
      submittedAt: String(c.submitted_at ?? ''),
      isTimeoutSubmission: Boolean(c.is_timeout_submission),
      citations: mapCitations(c.citations),
      evaluation: mapEvaluation(c.evaluation),
    })),
    duplicate: typeof raw.duplicate === 'boolean' ? raw.duplicate : undefined,
    timedOutRecorded:
      typeof raw.timed_out_recorded === 'boolean' ? raw.timed_out_recorded : undefined,
  };
}

async function getAccessToken(): Promise<string | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data } = await client.auth.getSession();
  return data.session?.access_token ?? null;
}

export async function startOrResumeCampaignViva(
  campaignId: string,
  modality: InputModality = 'text',
): Promise<RepoResult<CampaignSessionSnapshot>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };

  const { data, error } = await client.rpc('start_or_resume_campaign_session', {
    p_campaign_id: campaignId,
    p_modality: modality,
  });

  if (error) return { ok: false, error: error.message };
  if (!data) return { ok: false, error: 'Empty response from start_or_resume_campaign_session' };
  return { ok: true, data: mapSnapshotPayload(data as Record<string, unknown>) };
}

export async function markAttemptTtsCompleted(attemptId: string): Promise<
  RepoResult<{
    serverNowIso: string;
    deadlineAt: string;
    ttsCompletedAt: string;
    alreadyStarted: boolean;
  }>
> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };

  const { data, error } = await client.rpc('mark_attempt_tts_completed', {
    p_attempt_id: attemptId,
  });

  if (error) return { ok: false, error: error.message };
  const raw = (data ?? {}) as Record<string, unknown>;
  if (!raw.ok) {
    return { ok: false, error: String(raw.error ?? 'Failed to start TTS timer') };
  }
  return {
    ok: true,
    data: {
      serverNowIso: String(raw.server_now_iso),
      deadlineAt: String(raw.deadline_at),
      ttsCompletedAt: String(raw.tts_completed_at),
      alreadyStarted: Boolean(raw.already_started),
    },
  };
}

export async function submitAttemptAnswer(input: {
  attemptId: string;
  idempotencyKey: string;
  answerText: string;
  voiceTranscript?: string | null;
  isTimeout?: boolean;
}): Promise<RepoResult<CampaignSessionSnapshot>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };

  const { data, error } = await client.rpc('submit_attempt_answer', {
    p_attempt_id: input.attemptId,
    p_idempotency_key: input.idempotencyKey,
    p_answer_text: input.answerText,
    p_voice_transcript: input.voiceTranscript ?? null,
    p_is_timeout: Boolean(input.isTimeout),
  });

  if (error) return { ok: false, error: error.message };
  if (!data) return { ok: false, error: 'Empty response from submit_attempt_answer' };
  return { ok: true, data: mapSnapshotPayload(data as Record<string, unknown>) };
}

async function postVivaTurn(
  endpoint: '/api/viva/campaign/turn' | '/api/viva/practice/turn',
  input: {
    sessionId: string;
    attemptId: string;
    idempotencyKey: string;
    inputText: string;
    voiceTranscript?: string | null;
    studentConfidence?: number | null;
    isTimeout?: boolean;
  },
): Promise<RepoResult<VivaTurnResponse>> {
  const token = await getAccessToken();
  if (!token) return { ok: false, error: 'Authentication required.' };

  try {
    const res = await apiFetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(input),
    });

    const payload = await readJsonSafe(res);
    if (!res.ok || !payload.ok) {
      return { ok: false, error: String(payload.error ?? `Viva turn failed (${res.status})`) };
    }

    if (payload.kind === 'coach_reply') {
      return {
        ok: true,
        data: {
          kind: 'coach_reply',
          intent: payload.intent as VivaIntent,
          action: payload.action as PeasActionType,
          examinerReply: String(payload.examinerReply ?? ''),
          policyChecks: Array.isArray(payload.policyChecks)
            ? payload.policyChecks.filter((x): x is string => typeof x === 'string')
            : [],
          serverNowIso: String(payload.serverNowIso ?? new Date().toISOString()),
        },
      };
    }

    const mappedSnap = mapSnapshotPayload((payload.snapshot ?? {}) as Record<string, unknown>);
    return {
      ok: true,
      data: {
        kind: 'evaluated',
        duplicate: Boolean(payload.duplicate),
        timedOutRecorded: Boolean(payload.timedOutRecorded),
        evaluation: mapEvaluation(payload.evaluation) ?? undefined,
        snapshot: mappedSnap,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error during Viva turn.',
    };
  }
}

export async function submitCampaignAiTurn(input: {
  sessionId: string;
  attemptId: string;
  idempotencyKey: string;
  inputText: string;
  voiceTranscript?: string | null;
  studentConfidence?: number | null;
  isTimeout?: boolean;
}): Promise<RepoResult<VivaTurnResponse>> {
  return postVivaTurn('/api/viva/campaign/turn', input);
}

export async function submitPracticeAiTurn(input: {
  sessionId: string;
  attemptId: string;
  idempotencyKey: string;
  inputText: string;
  voiceTranscript?: string | null;
  studentConfidence?: number | null;
  isTimeout?: boolean;
}): Promise<RepoResult<VivaTurnResponse>> {
  return postVivaTurn('/api/viva/practice/turn', input);
}

export async function startPracticeViva(
  config: IndividualVivaConfig,
  allowedDomains?: string[],
): Promise<RepoResult<{ snapshot: CampaignSessionSnapshot; citations: OnlineCitationRef[] }>> {
  const token = await getAccessToken();
  if (!token) return { ok: false, error: 'Authentication required.' };

  try {
    const res = await apiFetch('/api/viva/practice/start', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        ...config,
        allowedDomains: allowedDomains && allowedDomains.length > 0 ? allowedDomains : undefined,
      }),
    });

    const payload = await readJsonSafe(res);
    if (!res.ok || !payload.ok || !payload.snapshot) {
      return {
        ok: false,
        error: String(payload.error ?? `Failed to start practice Viva (${res.status})`),
      };
    }

    return {
      ok: true,
      data: {
        snapshot: mapSnapshotPayload(payload.snapshot as Record<string, unknown>),
        citations: mapCitations(payload.citations),
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error starting practice Viva.',
    };
  }
}

export async function resumePracticeViva(
  sessionId: string,
): Promise<RepoResult<CampaignSessionSnapshot>> {
  const token = await getAccessToken();
  if (!token) return { ok: false, error: 'Authentication required.' };

  try {
    const res = await apiFetch('/api/viva/practice/resume', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ sessionId }),
    });
    const payload = await readJsonSafe(res);
    if (!res.ok || !payload.ok || !payload.snapshot) {
      return { ok: false, error: String(payload.error ?? 'Could not resume practice session.') };
    }
    return {
      ok: true,
      data: mapSnapshotPayload(payload.snapshot as Record<string, unknown>),
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error resuming practice session.',
    };
  }
}

export async function reportSessionInterrupted(
  sessionId: string,
  reason = 'network_drop',
): Promise<RepoResult> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };

  const { error } = await client.rpc('report_session_interrupted', {
    p_session_id: sessionId,
    p_reason: reason,
  });

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
