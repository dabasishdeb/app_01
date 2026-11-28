import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  Lightbulb,
  MessageSquareText,
  RefreshCw,
  Send,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { CircularScoreRing } from '../../components/ui/CircularScoreRing';
import type { IndividualVivaConfig } from '../../domain/types';
import {
  computeRemainingSeconds,
  computeServerClockOffsetMs,
  formatCountdownMmSs,
} from '../../domain/viva/allocationAndTimer';
import { useI18n } from '../../i18n/I18nContext';
import type { OnlineStatusState } from '../../services/connectivityGuard';
import {
  markAttemptTtsCompleted,
  reportSessionInterrupted,
  resumePracticeViva,
  startPracticeViva,
  submitPracticeAiTurn,
  type CampaignSessionSnapshot,
  type EvaluationSnapshot,
  type OnlineCitationRef,
} from '../../services/vivaSessionRepository';
import { mergeTranscriptDraft } from '../voice/speechController';
import { useVivaVoice } from '../voice/useVivaVoice';
import { VivaVoiceBar } from '../voice/VivaVoiceBar';
import { IntegrityGuardBanner } from '../integrity/IntegrityGuardBanner';
import { useIntegrityMonitor } from '../integrity/useIntegrityMonitor';
import { ConfidenceSelector } from '../confidence/ConfidenceSelector';

interface IndividualVivaRoomProps {
  config: IndividualVivaConfig;
  courseLabel: string;
  online: OnlineStatusState;
  onExit: () => void;
}

interface CoachExchange {
  intent: string;
  action: string;
  reply: string;
  policyChecks: string[];
}

const ORIGIN_LABELS: Record<string, string> = {
  course_material_ai: 'Source A · Course Materials',
  online_resource_ai: 'Source B · Online Citations',
  teacher_authored: 'Source C · Teacher Bank',
};

export function IndividualVivaRoom({
  config,
  courseLabel,
  online,
  onExit,
}: IndividualVivaRoomProps) {
  const { locale } = useI18n();
  const [snapshot, setSnapshot] = useState<CampaignSessionSnapshot | null>(null);
  const [citations, setCitations] = useState<OnlineCitationRef[]>([]);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [answerText, setAnswerText] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [ttsSyncing, setTtsSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [coachReply, setCoachReply] = useState<CoachExchange | null>(null);
  const [latestEvaluation, setLatestEvaluation] = useState<EvaluationSnapshot | null>(null);
  const [studentConfidence, setStudentConfidence] = useState<number | null>(null);

  const idempotencyKeysRef = useRef<Map<string, string>>(new Map());
  const timeoutSubmittedRef = useRef<Set<string>>(new Set());
  const rawVoiceTranscriptRef = useRef<string>('');
  const wasOfflineRef = useRef(false);
  const startedSessionIdRef = useRef<string | null>(null);

  const getIdempotencyKey = (attemptId: string): string => {
    const existing = idempotencyKeysRef.current.get(attemptId);
    if (existing) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    idempotencyKeysRef.current.set(attemptId, generated);
    return generated;
  };

  const applyServerSnapshot = useCallback((next: CampaignSessionSnapshot) => {
    const offset = computeServerClockOffsetMs(next.serverNowIso);
    setClockOffsetMs(offset);
    setSnapshot(next);
    startedSessionIdRef.current = next.session.id;
    if (next.activeAttempt) {
      setRemainingSeconds(computeRemainingSeconds(next.activeAttempt.deadlineAt, offset));
    } else {
      setRemainingSeconds(0);
    }
  }, []);

  const initializeSession = useCallback(async () => {
    if (!online.isOnline) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await startPracticeViva(config);
      if (!res.ok || !res.data) {
        setError(res.error ?? 'Failed to initialize Practice Viva session.');
        return;
      }
      setCitations(res.data.citations);
      applyServerSnapshot(res.data.snapshot);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to initialize Practice Viva session.');
    } finally {
      setLoading(false);
    }
  }, [applyServerSnapshot, config, online.isOnline]);

  const handleRetryOrResync = useCallback(async () => {
    const activeId = startedSessionIdRef.current;
    if (!activeId) {
      await initializeSession();
      return;
    }
    if (!online.isOnline) return;
    setError(null);
    setStatusNote(null);
    setSubmitting(true);
    try {
      const res = await resumePracticeViva(activeId);
      if (!res.ok || !res.data) {
        setError(res.error ?? 'Could not re-synchronize active session.');
        return;
      }
      applyServerSnapshot(res.data);
      setStatusNote(
        locale === 'bn'
          ? 'সক্রিয় সেশন সার্ভারের সাথে পুনরায় সিঙ্ক হয়েছে।'
          : 'Active session re-synchronized with server.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not re-synchronize active session.');
    } finally {
      setSubmitting(false);
    }
  }, [applyServerSnapshot, initializeSession, locale, online.isOnline]);

  useEffect(() => {
    void initializeSession();
  }, [initializeSession]);

  // Reconnect recovery (ONLINE-01)
  useEffect(() => {
    if (!online.isOnline) {
      wasOfflineRef.current = true;
      if (snapshot?.session.id && snapshot.session.status !== 'COMPLETED') {
        void reportSessionInterrupted(snapshot.session.id, 'browser_offline').catch(() => undefined);
      }
      return;
    }
    if (wasOfflineRef.current && startedSessionIdRef.current) {
      wasOfflineRef.current = false;
      void resumePracticeViva(startedSessionIdRef.current).then((res) => {
        if (res.ok && res.data) {
          applyServerSnapshot(res.data);
          setStatusNote(
            locale === 'bn'
              ? 'সংযোগ ফিরে এসেছে — সার্ভার টাইমার পুনরুদ্ধার হয়েছে।'
              : 'Connection restored — server deadline re-synchronized.',
          );
        }
      });
    }
  }, [online.isOnline, snapshot?.session.id, snapshot?.session.status, applyServerSnapshot, locale]);

  useEffect(() => {
    const active = snapshot?.activeAttempt;
    if (
      !active ||
      snapshot.session.status === 'COMPLETED' ||
      snapshot.session.status === 'TERMINATED'
    ) {
      return;
    }
    const tick = () => {
      setRemainingSeconds(computeRemainingSeconds(active.deadlineAt, clockOffsetMs));
    };
    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [snapshot?.activeAttempt, snapshot?.session.status, clockOffsetMs]);

  const handleTurn = useCallback(
    async (isTimeoutAuto = false, quickUtterance?: string) => {
      const active = snapshot?.activeAttempt;
      if (!active || !snapshot || submitting || !online.isOnline) return;
      const textToSend = (quickUtterance ?? answerText).trim();

      if (!isTimeoutAuto && !textToSend) {
        setError(
          locale === 'bn'
            ? 'অনুগ্রহ করে উত্তর বা অনুরোধ লিখুন।'
            : 'Please write an answer or examiner request.',
        );
        return;
      }

      if (isTimeoutAuto) {
        if (timeoutSubmittedRef.current.has(active.id)) return;
        timeoutSubmittedRef.current.add(active.id);
      }

      setSubmitting(true);
      setError(null);
      setStatusNote(null);

      const capturedVoiceTranscript = rawVoiceTranscriptRef.current.trim();
      const res = await submitPracticeAiTurn({
        sessionId: snapshot.session.id,
        attemptId: active.id,
        idempotencyKey: getIdempotencyKey(active.id),
        inputText: textToSend,
        voiceTranscript: capturedVoiceTranscript ? capturedVoiceTranscript : null,
        studentConfidence: quickUtterance ? null : studentConfidence,
        isTimeout: isTimeoutAuto,
      });

      setSubmitting(false);
      if (!res.ok || !res.data) {
        if (isTimeoutAuto) timeoutSubmittedRef.current.delete(active.id);
        setError(res.error ?? 'Viva turn failed.');
        return;
      }

      if (res.data.kind === 'coach_reply') {
        setCoachReply({
          intent: res.data.intent,
          action: res.data.action,
          reply: res.data.examinerReply,
          policyChecks: res.data.policyChecks,
        });
        if (!quickUtterance) {
          setAnswerText('');
          rawVoiceTranscriptRef.current = '';
        }
        return;
      }

      setCoachReply(null);
      setAnswerText('');
      setStudentConfidence(null);
      rawVoiceTranscriptRef.current = '';
      if (res.data.evaluation) {
        setLatestEvaluation(res.data.evaluation);
      }
      applyServerSnapshot(res.data.snapshot);
    },
    [answerText, applyServerSnapshot, locale, online.isOnline, snapshot, studentConfidence, submitting],
  );

  useEffect(() => {
    const active = snapshot?.activeAttempt;
    if (
      !active ||
      snapshot?.session.status === 'COMPLETED' ||
      snapshot?.session.status === 'TERMINATED'
    ) {
      return;
    }
    if (remainingSeconds <= 0 && online.isOnline && !submitting) {
      void handleTurn(true);
    }
  }, [
    remainingSeconds,
    snapshot?.activeAttempt,
    snapshot?.session.status,
    online.isOnline,
    submitting,
    handleTurn,
  ]);

  const handleConfirmTtsTimerOffset = useCallback(
    async (targetAttemptId?: string) => {
      const attemptId = targetAttemptId ?? snapshot?.activeAttempt?.id;
      if (!attemptId || ttsSyncing || !online.isOnline) return;
      setTtsSyncing(true);
      setError(null);
      const res = await markAttemptTtsCompleted(attemptId);
      setTtsSyncing(false);
      if (!res.ok || !res.data) {
        setError(res.error ?? 'Failed to synchronize TTS timer offset.');
        return;
      }
      const offset = computeServerClockOffsetMs(res.data.serverNowIso);
      setClockOffsetMs(offset);
      setSnapshot((prev) =>
        prev && prev.activeAttempt && prev.activeAttempt.id === attemptId
          ? {
              ...prev,
              serverNowIso: res.data!.serverNowIso,
              activeAttempt: {
                ...prev.activeAttempt,
                deadlineAt: res.data!.deadlineAt,
                ttsCompletedAt: res.data!.ttsCompletedAt,
              },
            }
          : prev,
      );
      setStatusNote(
        res.data.alreadyStarted
          ? locale === 'bn'
            ? 'এই প্রশ্নের টাইমার ইতোমধ্যেই শুরু হয়েছে (দ্বিতীয়বার রিসেট ব্লক করা আছে)।'
            : 'Timer already started for this attempt (repeat TTS reset blocked).'
          : locale === 'bn'
            ? 'প্রশ্ন পাঠ সম্পন্ন ধরে সার্ভার টাইমার শুরু হয়েছে।'
            : 'Server countdown synchronized from prompt read completion.',
      );
    },
    [locale, online.isOnline, snapshot?.activeAttempt?.id, ttsSyncing],
  );

  const active = snapshot?.activeAttempt ?? null;

  useEffect(() => {
    rawVoiceTranscriptRef.current = '';
    setStudentConfidence(null);
  }, [active?.id]);

  const handleFinalVoiceSegment = useCallback((segment: string) => {
    rawVoiceTranscriptRef.current = mergeTranscriptDraft(rawVoiceTranscriptRef.current, segment);
    setAnswerText((prev) => mergeTranscriptDraft(prev, segment));
  }, []);

  const integrity = useIntegrityMonitor({
    sessionId: snapshot?.session.id ?? null,
    sessionStatus: snapshot?.session.status ?? null,
    mode: snapshot?.session.mode ?? config.mode,
    requireIntegrityGuard: config.mode === 'exam',
    initialStrikes: snapshot?.integrity?.strikes ?? 0,
    initialMaxStrikes: snapshot?.integrity?.maxStrikes ?? 3,
    isOnline: online.isOnline,
    locale,
    onTerminated: () => {
      if (startedSessionIdRef.current) {
        void resumePracticeViva(startedSessionIdRef.current).then((res) => {
          if (res.ok && res.data) applyServerSnapshot(res.data);
        });
      }
    },
  });

  const handleBeforeStartMic = useCallback(() => {
    integrity.markMicGraceWindow(8000);
  }, [integrity]);

  const voice = useVivaVoice({
    attemptId:
      snapshot?.session.status === 'TERMINATED' ? null : (active?.id ?? null),
    promptText: active?.studentVisiblePrompt ?? '',
    attemptLanguage: active?.language ?? config.language ?? 'en',
    neverAutoTranslate: active?.neverAutoTranslate ?? false,
    ttsCompletedAt: active?.ttsCompletedAt ?? null,
    modality: snapshot?.session.modality ?? config.modality,
    uiLocale: locale,
    isOnline: online.isOnline,
    coachReplyText: coachReply?.reply ?? null,
    onTtsCompletedForAttempt: handleConfirmTtsTimerOffset,
    onFinalTranscript: handleFinalVoiceSegment,
    onBeforeStartMic: handleBeforeStartMic,
  });

  useEffect(() => {
    if (snapshot?.session.status === 'TERMINATED') {
      voice.stopAllVoiceActivity();
    }
  }, [snapshot?.session.status, voice]);

  const activeCitations = active?.citations && active.citations.length > 0 ? active.citations : citations;

  const totalScore = (snapshot?.completedAttempts ?? []).reduce(
    (sum, item) => sum + (item.evaluation?.score ?? 0),
    0,
  );
  const totalMaxScore = (snapshot?.completedAttempts ?? []).reduce(
    (sum, item) => sum + (item.evaluation?.maxScore ?? 0),
    0,
  );

  return (
    <section
      aria-label={courseLabel}
      className="bg-surface border border-line rounded-2xl p-5 sm:p-8 space-y-6"
    >
      {/* Exam Stage Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-burgundy text-surface rounded-2xl p-4 sm:p-5">
        <div className="space-y-1 min-w-0">
          <div className="text-xs text-surface/80 tabular-nums-data flex flex-wrap items-center gap-1.5">
            <span className="font-mono font-semibold text-surface">{courseLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="uppercase">{config.mode}</span>
            <span aria-hidden="true">·</span>
            <span>
              {config.enabledSources.length > 1 ? 'Mixed' : 'Single'} (
              {config.enabledSources
                .map((s) =>
                  s === 'course_material_ai' ? 'A' : s === 'online_resource_ai' ? 'B' : 'C',
                )
                .join('+')}
              )
            </span>
            {snapshot && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{snapshot.session.currentDifficulty}</span>
              </>
            )}
          </div>
          <h2 className="font-display-serif text-xl sm:text-2xl font-semibold text-surface">
            {config.preset === 'mock_viva'
              ? locale === 'bn'
                ? 'লাইভ মক ভাইভা কক্ষ'
                : 'Live Mock Viva Session'
              : config.preset === 'rapid_fire'
                ? locale === 'bn'
                  ? 'লাইভ র‍্যাপিড ফায়ার ড্রিল'
                  : 'Live Rapid Fire Drill'
                : config.preset === 'teach_back'
                  ? locale === 'bn'
                    ? 'লাইভ টিচ-ব্যাক ভাইভা (DIF-04)'
                    : 'Live Teach-Back Viva (DIF-04)'
                  : config.preset === 'real_world_transfer'
                    ? locale === 'bn'
                      ? 'রিয়েল-ওয়ার্ল্ড ট্রান্সফার ভাইভা (DIF-04)'
                      : 'Real-World Transfer Viva (DIF-04)'
                    : locale === 'bn'
                      ? 'লাইভ টপিক প্র্যাকটিস ভাইভা'
                      : 'Live Topic Practice Viva'}
          </h2>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {active && snapshot?.session.status !== 'TERMINATED' && (
            <div
              aria-live="polite"
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl border font-mono tabular-nums-data text-base font-semibold ${
                remainingSeconds <= 15
                  ? 'bg-rose-card border-surface text-burgundy'
                  : 'bg-surface/15 border-surface/30 text-surface'
              }`}
            >
              <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{formatCountdownMmSs(remainingSeconds)}</span>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              voice.stopAllVoiceActivity();
              onExit();
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] text-xs font-medium bg-surface text-ink rounded-xl hover:bg-parchment-card cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{locale === 'bn' ? 'ওয়ার্কস্পেসে ফিরুন' : 'Exit Session'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-rose-card border border-burgundy/40 text-xs text-burgundy font-medium flex flex-wrap items-center justify-between gap-3"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </span>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              disabled={loading || submitting}
              onClick={() => void handleRetryOrResync()}
              className="inline-flex items-center gap-1 underline cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {startedSessionIdRef.current
                  ? locale === 'bn'
                    ? 'সেশন সিঙ্ক করুন'
                    : 'Re-sync Session'
                  : locale === 'bn'
                    ? 'আবার চেষ্টা করুন'
                    : 'Retry'}
              </span>
            </button>
            {snapshot && (
              <button
                type="button"
                onClick={() => setError(null)}
                className="underline text-ink cursor-pointer"
              >
                {locale === 'bn' ? 'বাদ দিন' : 'Dismiss'}
              </button>
            )}
          </div>
        </div>
      )}

      {statusNote && (
        <div
          role="status"
          className="p-3.5 rounded-lg bg-sage-card border border-line text-xs text-ink font-medium flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-burgundy shrink-0" aria-hidden="true" />
          <span>{statusNote}</span>
        </div>
      )}

      {latestEvaluation && active && (
        <div className="p-4 rounded-xl bg-sage-card/70 border border-line space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-ink inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-burgundy" aria-hidden="true" />
              <span>
                {locale === 'bn' ? 'পূর্ববর্তী উত্তরের মূল্যায়ন:' : 'Previous Turn Evaluation:'}{' '}
                <strong className="text-burgundy">{latestEvaluation.classification}</strong>
              </span>
            </span>
            <span className="font-mono font-semibold text-ink tabular-nums-data">
              {latestEvaluation.score} / {latestEvaluation.maxScore}
            </span>
          </div>
          <p className="text-muted leading-relaxed">{latestEvaluation.feedbackText}</p>
        </div>
      )}

      {loading && (
        <div className="p-8 text-center text-sm text-muted space-y-2">
          <div>
            {locale === 'bn'
              ? 'নির্বাচিত উৎস (A / B / C) থেকে প্রশ্ন যাচাই ও প্রস্তুত করা হচ্ছে...'
              : 'Preparing verified questions from your selected sources (no silent fallback)...'}
          </div>
        </div>
      )}

      {!loading && snapshot && snapshot.session.status !== 'COMPLETED' && (
        <IntegrityGuardBanner
          integrity={integrity}
          terminatedReason={snapshot.integrity?.terminatedReason}
          retakeCount={snapshot.integrity?.retakeCount}
          locale={locale}
        />
      )}

      {!loading && active && snapshot && snapshot.session.status !== 'TERMINATED' && (
        <div className="space-y-6">
          <div className="p-6 rounded-xl bg-parchment-card border border-line space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted tabular-nums-data">
              <span>
                {active.isFollowup ? (
                  <strong className="text-burgundy">Probing Follow-Up</strong>
                ) : (
                  <>
                    Attempt{' '}
                    <strong className="text-ink">
                      {active.attemptIndex + 1} ({snapshot.totalQuestions} Main Qs)
                    </strong>
                  </>
                )}{' '}
                · {ORIGIN_LABELS[active.origin] ?? active.origin} ·{' '}
                {active.targetDifficulty.toUpperCase()} · Max {active.maxMarks} marks
              </span>
            </div>

            <blockquote
              translate={active.neverAutoTranslate ? 'no' : 'yes'}
              lang={active.language}
              className="font-display-serif text-xl sm:text-2xl font-semibold text-ink leading-snug"
            >
              {active.studentVisiblePrompt}
            </blockquote>

            {/* Source B Verified Citations */}
            {active.origin === 'online_resource_ai' && activeCitations.length > 0 && (
              <div className="pt-3 border-t border-line/70 space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Verified Online Citations (QSRC-B)
                </div>
                <div className="flex flex-wrap gap-3 text-xs">
                  {activeCitations.slice(0, 3).map((cite) => (
                    <a
                      key={cite.url}
                      href={cite.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-burgundy underline hover:text-burgundy-deep"
                    >
                      <span>{cite.domain}</span>
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                  ))}
                </div>
              </div>
            )}

            {/* Examiner Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line/70">
              <span className="text-xs text-muted">
                {active.ttsCompletedAt
                  ? `Answer timer synchronized at ${new Date(active.ttsCompletedAt).toLocaleTimeString()}`
                  : `Allocated window: ${active.durationSeconds}s (server-authoritative)`}
              </span>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={submitting || !online.isOnline}
                  onClick={() => void handleTurn(false, 'Please repeat the question.')}
                  className="px-3 py-1.5 min-h-[34px] text-xs font-medium bg-surface border border-line rounded-lg hover:border-burgundy text-ink cursor-pointer disabled:opacity-50"
                >
                  {locale === 'bn' ? 'পুনরায় বলুন' : 'Repeat'}
                </button>
                <button
                  type="button"
                  disabled={submitting || !online.isOnline}
                  onClick={() => void handleTurn(false, 'Can you simplify or clarify what this asks?')}
                  className="px-3 py-1.5 min-h-[34px] text-xs font-medium bg-surface border border-line rounded-lg hover:border-burgundy text-ink cursor-pointer disabled:opacity-50"
                >
                  {locale === 'bn' ? 'সহজ করে বুঝান' : 'Clarify / Simplify'}
                </button>
                <button
                  type="button"
                  disabled={submitting || !online.isOnline}
                  onClick={() => void handleTurn(false, 'Give me a small hint please.')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[34px] text-xs font-medium bg-surface border border-line rounded-lg hover:border-burgundy text-ink cursor-pointer disabled:opacity-50"
                >
                  <Lightbulb className="w-3.5 h-3.5 text-burgundy" aria-hidden="true" />
                  <span>
                    {config.mode === 'exam'
                      ? locale === 'bn'
                        ? 'হিন্ট (Exam-এ ব্লক)'
                        : 'Request Hint (Exam Blocked)'
                      : locale === 'bn'
                        ? 'হিন্ট নিন'
                        : 'Request Hint'}
                  </span>
                </button>
                {!active.ttsCompletedAt && (
                  <button
                    type="button"
                    disabled={ttsSyncing || !online.isOnline}
                    onClick={() => void handleConfirmTtsTimerOffset()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] text-xs font-medium bg-surface border border-line rounded-lg hover:border-burgundy text-ink cursor-pointer disabled:opacity-50"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-burgundy" aria-hidden="true" />
                    <span>
                      {ttsSyncing
                        ? 'Syncing...'
                        : locale === 'bn'
                          ? 'প্রশ্ন পড়া সম্পন্ন / টাইমার'
                          : 'Start Timer'}
                    </span>
                  </button>
                )}
              </div>
            </div>

            <VivaVoiceBar
              voice={voice}
              modality={snapshot.session.modality}
              neverAutoTranslate={active.neverAutoTranslate}
              isOnline={online.isOnline}
              disabled={submitting}
              locale={locale}
            />
          </div>

          {coachReply && (
            <div
              role="status"
              className="p-4 rounded-xl bg-surface border border-burgundy/40 space-y-2 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-muted">
                <span className="font-semibold text-burgundy inline-flex items-center gap-1.5">
                  <MessageSquareText className="w-4 h-4" aria-hidden="true" />
                  <span>
                    Examiner Response · <code className="font-mono">{coachReply.intent}</code> →{' '}
                    <code className="font-mono">{coachReply.action}</code>
                  </span>
                </span>
                <span className="font-mono">{coachReply.policyChecks.join(' · ')}</span>
              </div>
              <p className="text-sm text-ink leading-relaxed">{coachReply.reply}</p>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              voice.stopAllVoiceActivity();
              void handleTurn(false);
            }}
            className="space-y-4"
          >
            <label htmlFor="practice-answer-textarea" className="block text-sm font-medium text-ink">
              {locale === 'bn' ? 'আপনার উত্তর লিখুন' : 'Your Response'}
            </label>
            <textarea
              id="practice-answer-textarea"
              rows={5}
              value={answerText}
              disabled={!online.isOnline || submitting}
              onChange={(e) => setAnswerText(e.target.value)}
              placeholder={
                locale === 'bn'
                  ? 'এখানে বিস্তারিত উত্তর লিখুন — AI পরীক্ষক তাৎক্ষণিক রুব্রিক-ভিত্তিক ফিডব্যাক ও ফলো-আপ প্রশ্ন করবেন...'
                  : 'Write your explanation here. The AI Examiner grades semantically against the private rubric...'
              }
              className="w-full p-4 bg-canvas border border-line rounded-xl text-sm text-ink placeholder:text-muted/70 focus:outline-none focus:border-burgundy disabled:opacity-50"
            />
            <ConfidenceSelector
              value={studentConfidence}
              onChange={setStudentConfidence}
              disabled={submitting || !online.isOnline}
              locale={locale}
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-muted font-mono tabular-nums-data">
                Online-Only · {config.mode === 'exam' ? 'Strict Exam Guardrail' : 'Practice Coaching Enabled'}
              </span>
              <button
                type="submit"
                disabled={submitting || !online.isOnline || !answerText.trim()}
                className="inline-flex items-center gap-2 px-6 py-3 min-h-[46px] text-sm font-medium bg-burgundy text-surface rounded-lg hover:bg-burgundy-deep transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <Send className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {submitting
                    ? locale === 'bn'
                      ? 'AI মূল্যায়ন চলছে...'
                      : 'Evaluating with AI...'
                    : locale === 'bn'
                      ? 'উত্তর জমা দিন'
                      : 'Submit for AI Evaluation'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {!loading && snapshot && !active && (
        <div className="space-y-5">
          <div className="p-6 rounded-2xl bg-sage-card border border-line flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="space-y-2">
              <h3 className="font-display-serif text-xl sm:text-2xl font-semibold text-ink flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-burgundy shrink-0" aria-hidden="true" />
                <span>
                  {locale === 'bn' ? 'ভাইভা সেশন সম্পন্ন হয়েছে' : 'Practice Viva Completed'}
                </span>
              </h3>
              {totalMaxScore > 0 && (
                <div className="font-mono text-base font-semibold text-burgundy tabular-nums-data">
                  Total Score: {totalScore.toFixed(2)} / {totalMaxScore.toFixed(2)}
                </div>
              )}
              <p className="text-xs text-muted leading-relaxed max-w-xl">
                {locale === 'bn'
                  ? `${snapshot.completedCount}টি মূল ও ফলো-আপ ধাপ সম্পন্ন হয়েছে। নিচে প্রতিটি উত্তরের রুব্রিক বিশ্লেষণ দেখুন।`
                  : `${snapshot.completedCount} evaluated attempts recorded. Review detailed rubric evidence below.`}
              </p>
            </div>
            {totalMaxScore > 0 && (
              <CircularScoreRing
                percent={(totalScore / totalMaxScore) * 100}
                label={locale === 'bn' ? 'মোট ফলাফল' : 'Overall Score'}
                sublabel={`${totalScore.toFixed(1)}/${totalMaxScore.toFixed(1)}`}
                tone={(totalScore / totalMaxScore) * 100 >= 70 ? 'emerald' : 'burgundy'}
                size={116}
              />
            )}
          </div>

          <div className="divide-y divide-line border border-line rounded-xl bg-canvas">
            {snapshot.completedAttempts.map((item) => (
              <div key={item.attemptId} className="p-4 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 text-muted tabular-nums-data">
                  <span>
                    Attempt #{item.attemptIndex + 1} ·{' '}
                    {item.isFollowup ? 'Probing Follow-Up' : 'Main Question'}
                    {item.isTimeoutSubmission ? ' · Timed Out' : ''}
                  </span>
                  <span>{new Date(item.submittedAt).toLocaleString()}</span>
                </div>
                <div className="font-medium text-sm text-ink">{item.studentVisiblePrompt}</div>
                <div className="text-muted">Answer: {item.answerText}</div>
                {item.voiceTranscript && (
                  <div className="text-[11px] text-muted">
                    Voice Transcript: {item.voiceTranscript}
                  </div>
                )}
                {item.evaluation && (
                  <div className="p-3 rounded-lg bg-surface border border-line space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-ink">
                      <span className="text-burgundy">{item.evaluation.classification}</span>
                      <span className="font-mono tabular-nums-data">
                        {item.evaluation.score} / {item.evaluation.maxScore}
                      </span>
                    </div>
                    <p className="text-muted leading-relaxed">{item.evaluation.feedbackText}</p>
                    {item.evaluation.rubricEvidence.matchedConcepts &&
                      item.evaluation.rubricEvidence.matchedConcepts.length > 0 && (
                        <div className="text-[11px] text-ink">
                          Matched: {item.evaluation.rubricEvidence.matchedConcepts.join(', ')}
                        </div>
                      )}
                    {item.evaluation.rubricEvidence.missingConcepts &&
                      item.evaluation.rubricEvidence.missingConcepts.length > 0 && (
                        <div className="text-[11px] text-burgundy">
                          Gaps: {item.evaluation.rubricEvidence.missingConcepts.join(', ')}
                        </div>
                      )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
