import type { AssignmentSource, DifficultyLevel, Locale, QuestionOrigin } from '../types';

export function computeServerClockOffsetMs(
  serverNowIso: string,
  clientNowMs: number = Date.now(),
): number {
  const serverMs = Date.parse(serverNowIso);
  if (!Number.isFinite(serverMs)) return 0;
  return serverMs - clientNowMs;
}

export function computeRemainingSeconds(
  deadlineIso: string,
  clockOffsetMs: number,
  clientNowMs: number = Date.now(),
): number {
  const deadlineMs = Date.parse(deadlineIso);
  if (!Number.isFinite(deadlineMs)) return 0;
  const estimatedServerNowMs = clientNowMs + clockOffsetMs;
  return Math.max(0, Math.ceil((deadlineMs - estimatedServerNowMs) / 1000));
}

export function formatCountdownMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export interface SubmissionGuardInput {
  attemptAlreadySubmitted: boolean;
  existingIdempotencyKey: string | null;
  incomingIdempotencyKey: string;
  serverNowMs: number;
  deadlineMs: number;
  graceWindowMs?: number;
}

export type SubmissionGuardResult =
  | { action: 'duplicate_replay' }
  | { action: 'reject_already_submitted' }
  | { action: 'accept_on_time' }
  | { action: 'accept_as_timeout' };

export function evaluateSubmissionGuard(input: SubmissionGuardInput): SubmissionGuardResult {
  if (input.attemptAlreadySubmitted) {
    if (
      input.existingIdempotencyKey &&
      input.existingIdempotencyKey === input.incomingIdempotencyKey
    ) {
      return { action: 'duplicate_replay' };
    }
    return { action: 'reject_already_submitted' };
  }
  const grace = input.graceWindowMs ?? 2000;
  if (input.serverNowMs > input.deadlineMs + grace) {
    return { action: 'accept_as_timeout' };
  }
  return { action: 'accept_on_time' };
}

export function applySingleUseTtsOffset(input: {
  ttsCompletedAtMs: number | null;
  currentDeadlineMs: number;
  durationSeconds: number;
  serverNowMs: number;
}): {
  alreadyStarted: boolean;
  ttsCompletedAtMs: number;
  deadlineMs: number;
} {
  if (input.ttsCompletedAtMs !== null) {
    return {
      alreadyStarted: true,
      ttsCompletedAtMs: input.ttsCompletedAtMs,
      deadlineMs: input.currentDeadlineMs,
    };
  }
  const safeDuration = Math.min(600, Math.max(20, Math.floor(input.durationSeconds)));
  return {
    alreadyStarted: false,
    ttsCompletedAtMs: input.serverNowMs,
    deadlineMs: input.serverNowMs + safeDuration * 1000,
  };
}

export interface BankQuestionCandidate {
  questionId: string;
  versionId: string;
  versionNumber: number;
  courseId: string;
  origin: QuestionOrigin;
  difficulty: DifficultyLevel;
  language: Locale;
  approvalStatus: 'draft' | 'pending_review' | 'approved' | 'archived';
  isArchived: boolean;
  studentVisiblePrompt: string;
  neverAutoTranslate: boolean;
  privateRubricSecret?: string;
}

export interface CampaignPinCandidate {
  campaignId: string;
  questionId: string;
  orderPriority: number;
}

export interface AllocatedQuestionSlot {
  campaignId: string;
  studentId: string;
  questionId: string;
  versionId: string;
  versionNumber: number;
  assignmentSource: AssignmentSource;
  orderIndex: number;
  studentVisiblePrompt: string;
  neverAutoTranslate: boolean;
}

/**
 * Deterministic in-memory mirror of Phase 5 PostgreSQL `start_or_resume_campaign_session`
 * concurrency & pinning guarantees (used for 10+ Promise.all concurrency verification scenarios).
 */
export class ConcurrentAllocationEngine {
  private campaignLocks = new Map<string, Promise<void>>();
  private assignments: AllocatedQuestionSlot[] = [];
  private attempts = new Map<
    string,
    {
      attemptId: string;
      studentId: string;
      deadlineMs: number;
      durationSeconds: number;
      ttsCompletedAtMs: number | null;
      submittedKey: string | null;
      answerText: string | null;
      isTimeout: boolean;
    }
  >();

  constructor(
    private readonly questions: BankQuestionCandidate[],
    private readonly pins: CampaignPinCandidate[],
  ) {}

  private async withCampaignLock<T>(campaignId: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.campaignLocks.get(campaignId) ?? Promise.resolve();
    let release!: () => void;
    const next = new Promise<void>((res) => {
      release = res;
    });
    const chained = prev.then(() => next);
    this.campaignLocks.set(campaignId, chained);
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  }

  async allocateForStudent(params: {
    campaignId: string;
    courseId: string;
    studentId: string;
    mainQuestionCount: number;
    allowedSources: QuestionOrigin[];
  }): Promise<AllocatedQuestionSlot[]> {
    return this.withCampaignLock(params.campaignId, async () => {
      // Simulate real async database yield to expose race conditions if lock were absent
      await new Promise((r) => setTimeout(r, 2));

      const existing = this.assignments
        .filter((a) => a.campaignId === params.campaignId && a.studentId === params.studentId)
        .sort((a, b) => a.orderIndex - b.orderIndex);
      if (existing.length > 0) {
        return existing;
      }

      const usedInCampaign = new Set(
        this.assignments.filter((a) => a.campaignId === params.campaignId).map((a) => a.questionId),
      );

      const staged: AllocatedQuestionSlot[] = [];

      const pinnedSorted = this.pins
        .filter((p) => p.campaignId === params.campaignId)
        .sort((a, b) => a.orderPriority - b.orderPriority);

      for (const pin of pinnedSorted) {
        if (staged.length >= params.mainQuestionCount) break;
        if (usedInCampaign.has(pin.questionId)) continue;
        const q = this.questions.find(
          (cand) =>
            cand.questionId === pin.questionId &&
            cand.courseId === params.courseId &&
            cand.approvalStatus === 'approved' &&
            !cand.isArchived,
        );
        if (!q) continue;
        usedInCampaign.add(q.questionId);
        staged.push({
          campaignId: params.campaignId,
          studentId: params.studentId,
          questionId: q.questionId,
          versionId: q.versionId,
          versionNumber: q.versionNumber,
          assignmentSource: 'teacher_pinned',
          orderIndex: staged.length,
          studentVisiblePrompt: q.studentVisiblePrompt,
          neverAutoTranslate: q.neverAutoTranslate,
        });
      }

      const poolCandidates = this.questions.filter(
        (q) =>
          q.courseId === params.courseId &&
          q.approvalStatus === 'approved' &&
          !q.isArchived &&
          params.allowedSources.includes(q.origin) &&
          !usedInCampaign.has(q.questionId),
      );

      for (const q of poolCandidates) {
        if (staged.length >= params.mainQuestionCount) break;
        usedInCampaign.add(q.questionId);
        staged.push({
          campaignId: params.campaignId,
          studentId: params.studentId,
          questionId: q.questionId,
          versionId: q.versionId,
          versionNumber: q.versionNumber,
          assignmentSource: 'random',
          orderIndex: staged.length,
          studentVisiblePrompt: q.studentVisiblePrompt,
          neverAutoTranslate: q.neverAutoTranslate,
        });
      }

      if (staged.length < params.mainQuestionCount) {
        // Atomic rollback: push nothing to this.assignments
        throw new Error(
          `Insufficient unique approved questions remaining in pool (${staged.length} of ${params.mainQuestionCount})`,
        );
      }

      // Enforce UNIQUE (campaignId, questionId)
      for (const slot of staged) {
        if (
          this.assignments.some(
            (a) => a.campaignId === slot.campaignId && a.questionId === slot.questionId,
          )
        ) {
          throw new Error('UNIQUE_VIOLATION_CAMPAIGN_QUESTION');
        }
      }

      this.assignments.push(...staged);
      return staged;
    });
  }

  getAllAssignments(campaignId: string): AllocatedQuestionSlot[] {
    return this.assignments.filter((a) => a.campaignId === campaignId);
  }

  createAttempt(attemptId: string, studentId: string, serverNowMs: number, durationSeconds: number) {
    this.attempts.set(attemptId, {
      attemptId,
      studentId,
      deadlineMs: serverNowMs + durationSeconds * 1000,
      durationSeconds,
      ttsCompletedAtMs: null,
      submittedKey: null,
      answerText: null,
      isTimeout: false,
    });
  }

  markTtsDone(attemptId: string, serverNowMs: number) {
    const attempt = this.attempts.get(attemptId);
    if (!attempt) throw new Error('Attempt not found');
    const next = applySingleUseTtsOffset({
      ttsCompletedAtMs: attempt.ttsCompletedAtMs,
      currentDeadlineMs: attempt.deadlineMs,
      durationSeconds: attempt.durationSeconds,
      serverNowMs,
    });
    attempt.ttsCompletedAtMs = next.ttsCompletedAtMs;
    attempt.deadlineMs = next.deadlineMs;
    return next;
  }

  submitAttempt(params: {
    attemptId: string;
    studentId: string;
    idempotencyKey: string;
    answerText: string;
    serverNowMs: number;
  }): { duplicate: boolean; isTimeout: boolean } {
    const attempt = this.attempts.get(params.attemptId);
    if (!attempt || attempt.studentId !== params.studentId) {
      throw new Error('Forbidden');
    }
    const guard = evaluateSubmissionGuard({
      attemptAlreadySubmitted: attempt.submittedKey !== null,
      existingIdempotencyKey: attempt.submittedKey,
      incomingIdempotencyKey: params.idempotencyKey,
      serverNowMs: params.serverNowMs,
      deadlineMs: attempt.deadlineMs,
    });
    if (guard.action === 'duplicate_replay') {
      return { duplicate: true, isTimeout: attempt.isTimeout };
    }
    if (guard.action === 'reject_already_submitted') {
      throw new Error('Attempt already submitted with another key');
    }
    const isTimeout = guard.action === 'accept_as_timeout';
    attempt.submittedKey = params.idempotencyKey;
    attempt.answerText = params.answerText;
    attempt.isTimeout = isTimeout;
    return { duplicate: false, isTimeout };
  }
}
