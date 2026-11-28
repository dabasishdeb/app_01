import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Lock,
  MessageSquareText,
  RefreshCw,
  Send,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { CircularScoreRing } from '../../components/ui/CircularScoreRing';
import {
  computeRemainingSeconds,
  computeServerClockOffsetMs,
  formatCountdownMmSs,
} from '../../domain/viva/allocationAndTimer';
import type { InputModality } from '../../domain/types';
import { useI18n } from '../../i18n/I18nContext';
import type { OnlineStatusState } from '../../services/connectivityGuard';
import {
  markAttemptTtsCompleted,
  reportSessionInterrupted,
  startOrResumeCampaignViva,
  submitCampaignAiTurn,
  type CampaignSessionSnapshot,
  type EvaluationSnapshot,
} from '../../services/vivaSessionRepository';
import { mergeTranscriptDraft } from '../voice/speechController';
import { useVivaVoice } from '../voice/useVivaVoice';
import { VivaVoiceBar } from '../voice/VivaVoiceBar';
import { IntegrityGuardBanner } from '../integrity/IntegrityGuardBanner';
import { useIntegrityMonitor } from '../integrity/useIntegrityMonitor';
import { ConfidenceSelector } from '../confidence/ConfidenceSelector';
import { ScreenRecordingControls } from '../recording/ScreenRecordingControls';

interface CampaignVivaRoomProps {
  campaignId: string;
  campaignTitle: string;
  courseCode: string;
  modality?: InputModality;
  online: OnlineStatusState;
  onExit: () => void;
}

interface CoachExchange {
  intent: string;
  action: string;
  reply: string;
  policyChecks: string[];
}

export function CampaignVivaRoom({
  campaignId,
  campaignTitle,
  courseCode,
  modality = 'text',
  online,
  onExit,
}: CampaignVivaRoomProps) {
  const { locale } = useI18n();
  const [snapshot, setSnapshot] = useState<CampaignSessionSnapshot | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);
  const [answerText, setAnswerText] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [ttsSyncing, setTtsSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [coachReply, setCoachReply] = useState<CoachExchange | null>(null);
  const [latestEvaluation, setLatestEvaluation] = useState<EvaluationSnapshot | null>(null);
  const [studentConfidence, setStudentConfidence] = useState<number | null>(null);

  // Per-attempt stable UUID idempotency key so retries never double-submit
  const idempotencyKeysRef = useRef<Map<string, string>>(new Map());
  const timeoutSubmittedRef = useRef<Set<string>>(new Set());
  const rawVoiceTranscriptRef = useRef<string>('');
  const wasOfflineRef = useRef(false);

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
    if (next.activeAttempt) {
      setRemainingSeconds(computeRemainingSeconds(next.activeAttempt.deadlineAt, offset));
    } else {
      setRemainingSeconds(0);
    }
  }, []);

  const loadOrResume = useCallback(async () => {
    if (!online.isOnline) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const res = await startOrResumeCampaignViva(campaignId, modality);
    setLoading(false);
    if (!res.ok || !res.data) {
      setError(res.error ?? 'Failed to start or resume Viva session.');
      return;
    }
    applyServerSnapshot(res.data);
  }, [applyServerSnapshot, campaignId, modality, online.isOnline]);

  useEffect(() => {
    void loadOrResume();
  }, [loadOrResume]);

  // Reconnect recovery (ONLINE-01): track drops & reload server-authoritative deadline when online returns
  useEffect(() => {
    if (!online.isOnline) {
      wasOfflineRef.current = true;
      if (snapshot?.session.id && snapshot.session.status !== 'COMPLETED') {
        void reportSessionInterrupted(snapshot.session.id, 'browser_offline').catch(() => undefined);
      }
      return;
    }
    if (wasOfflineRef.current) {
      wasOfflineRef.current = false;
      setStatusNote(
        locale === 'bn'
          ? 'সংযোগ ফিরে এসেছে — সার্ভার থেকে সময়সীমা ও প্রশ্ন পুনরুদ্ধার করা হয়েছে।'
          : 'Connection restored — synchronized server deadline and session state.',
      );
      void loadOrResume();
    }
  }, [online.isOnline, snapshot?.session.id, snapshot?.session.status, loadOrResume, locale]);

  // Live server-synchronized countdown tick
  useEffect(() => {
    const activeAttempt = snapshot?.activeAttempt;
    if (
      !activeAttempt ||
      snapshot.session.status === 'COMPLETED' ||
      snapshot.session.status === 'TERMINATED'
    ) {
      return;
    }
    const tick = () => {
      const rem = computeRemainingSeconds(activeAttempt.deadlineAt, clockOffsetMs);
      setRemainingSeconds(rem);
    };
    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [snapshot?.activeAttempt, snapshot?.session.status, clockOffsetMs]);

  const handleSubmit = useCallback(
    async (isTimeoutAuto = false, quickUtterance?: string) => {
      const active = snapshot?.activeAttempt;
      if (!active || !snapshot || submitting || !online.isOnline) return;
      const textToSend = (quickUtterance ?? answerText).trim();

      if (!isTimeoutAuto && !textToSend) {
        setError(
          locale === 'bn'
            ? 'অনুগ্রহ করে উত্তর বা প্রশ্ন লিখুন।'
            : 'Please enter your response before submitting.',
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
      const res = await submitCampaignAiTurn({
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
        setError(res.error ?? 'Failed to process Viva turn. Retry safely.');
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
      if (res.data.duplicate) {
        setStatusNote(
          locale === 'bn'
            ? 'ডুপ্লিকেট সাবমিশন প্রতিরোধ করা হয়েছে — আগের গৃহীত উত্তর বজায় রয়েছে।'
            : 'Idempotent replay confirmed — duplicate submission prevented.',
        );
      } else if (res.data.timedOutRecorded) {
        setStatusNote(
          locale === 'bn'
            ? 'সার্ভার সময়সীমা শেষ হওয়ায় প্রশ্নটি টাইম-আউট হিসেবে মূল্যায়িত হয়েছে।'
            : 'Server deadline elapsed — attempt locked and evaluated.',
        );
      }
      applyServerSnapshot(res.data.snapshot);
    },
    [answerText, applyServerSnapshot, locale, online.isOnline, snapshot, studentConfidence, submitting],
  );

  // Trigger automatic server-verified timeout submission when countdown reaches 0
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
      void handleSubmit(true);
    }
  }, [
    remainingSeconds,
    snapshot?.activeAttempt,
    snapshot?.session.status,
    online.isOnline,
    submitting,
    handleSubmit,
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
    mode: snapshot?.session.mode ?? 'exam',
    requireIntegrityGuard: snapshot?.integrity?.requireIntegrityGuard ?? true,
    initialStrikes: snapshot?.integrity?.strikes ?? 0,
    initialMaxStrikes: snapshot?.integrity?.maxStrikes ?? 3,
    isOnline: online.isOnline,
    locale,
    onTerminated: () => {
      void loadOrResume();
    },
  });

  const handleBeforeStartMic = useCallback(() => {
    integrity.markMicGraceWindow(8000);
  }, [integrity]);

  const voice = useVivaVoice({
    attemptId:
      snapshot?.session.status === 'TERMINATED' ? null : (active?.id ?? null),
    promptText: active?.studentVisiblePrompt ?? '',
    attemptLanguage: active?.language ?? 'en',
    neverAutoTranslate: active?.neverAutoTranslate ?? true,
    ttsCompletedAt: active?.ttsCompletedAt ?? null,
    modality: snapshot?.session.modality ?? modality,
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
      aria-label={campaignTitle}
      className="bg-surface border border-line rounded-2xl p-5 sm:p-8 space-y-6"
    >
      {/* Exam Stage Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-burgundy text-surface rounded-2xl p-4 sm:p-5">
        <div className="space-y-1 min-w-0">
          <div className="text-xs text-surface/80 tabular-nums-data flex flex-wrap items-center gap-1.5">
            <span className="font-mono font-semibold text-surface">{courseCode}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{campaignTitle}</span>
            {snapshot && (
              <>
                <span aria-hidden="true">·</span>
                <span>{snapshot.session.status}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{snapshot.session.currentDifficulty}</span>
              </>
            )}
          </div>
          <h2 className="font-display-serif text-xl sm:text-2xl font-semibold text-surface">
            {locale === 'bn' ? 'লাইভ ক্যাম্পেইন ভাইভা কক্ষ' : 'Live Campaign Viva Assessment'}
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
            <span>{locale === 'bn' ? 'ফিরে যান' : 'Exit Room'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-lg bg-rose-card border border-burgundy/40 text-xs text-burgundy font-medium flex items-center justify-between gap-3"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </span>
          <button
            type="button"
            onClick={() => void loadOrResume()}
            className="inline-flex items-center gap-1 underline cursor-pointer shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{locale === 'bn' ? 'পুনরায় সিঙ্ক' : 'Re-sync'}</span>
          </button>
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
                {locale === 'bn' ? 'পূর্ববর্তী উত্তরের AI মূল্যায়ন:' : 'Previous Turn Evaluation:'}{' '}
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
        <div className="p-8 text-center text-sm text-muted">
          {locale === 'bn'
            ? 'ক্যাম্পেইন-ওয়াইড স্বতন্ত্র প্রশ্ন বরাদ্দ ও সার্ভার টাইমার যাচাই হচ্ছে...'
            : 'Allocating campaign-wide unique questions & synchronizing server deadline...'}
        </div>
      )}

      {!loading && snapshot && snapshot.session.status !== 'COMPLETED' && (
        <div className="space-y-3">
          <IntegrityGuardBanner
            integrity={integrity}
            terminatedReason={snapshot.integrity?.terminatedReason}
            retakeCount={snapshot.integrity?.retakeCount}
            locale={locale}
            onRecheckStatus={() => void loadOrResume()}
          />
          {snapshot.session.status !== 'TERMINATED' && (
            <ScreenRecordingControls
              sessionId={snapshot.session.id}
              isOnline={online.isOnline}
              locale={locale}
            />
          )}
        </div>
      )}

      {!loading && active && snapshot && snapshot.session.status !== 'TERMINATED' && (
        <div className="space-y-6">
          {/* Question Stage */}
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
                ·{' '}
                {active.assignmentSource === 'teacher_pinned' && !active.isFollowup
                  ? 'Teacher-Pinned TQ-01 · Verbatim'
                  : active.isFollowup
                    ? 'Adaptive Concept Probe'
                    : 'Campaign-Unique Random Pool'}{' '}
                · v{active.versionNumber} · {active.targetDifficulty.toUpperCase()} · Max{' '}
                {active.maxMarks} marks
              </span>

              <span className="inline-flex items-center gap-1.5 text-muted">
                <Lock className="w-3.5 h-3.5 text-burgundy" aria-hidden="true" />
                <span>Private Rubric Server-Locked</span>
              </span>
            </div>

            <blockquote
              translate={active.neverAutoTranslate ? 'no' : 'yes'}
              lang={active.language}
              onCopy={(e) => {
                if (integrity.enforced) {
                  e.preventDefault();
                  integrity.reportClipboardAttempt('copy');
                }
              }}
              className="font-display-serif text-xl sm:text-2xl font-semibold text-ink leading-snug select-none"
            >
              {active.studentVisiblePrompt}
            </blockquote>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-line/70 text-xs text-muted">
              <span>
                {active.ttsCompletedAt
                  ? `Answer timer synchronized at ${new Date(active.ttsCompletedAt).toLocaleTimeString()}`
                  : `Allocated window: ${active.durationSeconds}s (server-authoritative)`}
              </span>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={submitting || !online.isOnline}
                  onClick={() => void handleSubmit(false, 'Please repeat the question verbatim.')}
                  className="px-3 py-1.5 min-h-[34px] text-xs font-medium bg-surface border border-line rounded-lg hover:border-burgundy text-ink cursor-pointer disabled:opacity-50"
                >
                  {locale === 'bn' ? 'পুনরায় শুনুন (REPEAT)' : 'Repeat Question'}
                </button>
                <button
                  type="button"
                  disabled={submitting || !online.isOnline}
                  onClick={() => void handleSubmit(false, 'Could you clarify the question scope?')}
                  className="px-3 py-1.5 min-h-[34px] text-xs font-medium bg-surface border border-line rounded-lg hover:border-burgundy text-ink cursor-pointer disabled:opacity-50"
                >
                  {locale === 'bn' ? 'পরিষ্কার করুন (CLARIFY)' : 'Clarify Scope'}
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
                    Examiner Response · Intent: <code className="font-mono">{coachReply.intent}</code> →{' '}
                    <code className="font-mono">{coachReply.action}</code>
                  </span>
                </span>
                <span className="font-mono">{coachReply.policyChecks.join(' · ')}</span>
              </div>
              <p className="text-sm text-ink leading-relaxed">{coachReply.reply}</p>
            </div>
          )}

          {/* Answer Input & Idempotent AI Submit */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              voice.stopAllVoiceActivity();
              void handleSubmit(false);
            }}
            className="space-y-4"
          >
            <label htmlFor="viva-answer-textarea" className="block text-sm font-medium text-ink">
              {locale === 'bn' ? 'আপনার উত্তর লিখুন' : 'Your Response'}
            </label>
            <textarea
              id="viva-answer-textarea"
              rows={5}
              value={answerText}
              disabled={!online.isOnline || submitting}
              onChange={(e) => setAnswerText(e.target.value)}
              onPaste={(e) => {
                if (integrity.enforced) {
                  e.preventDefault();
                  integrity.reportClipboardAttempt('paste');
                }
              }}
              placeholder={
                locale === 'bn'
                  ? 'এখানে বিস্তারিত উত্তর লিখুন — AI পরীক্ষক রুব্রিক অনুযায়ী মূল্যায়ন ও প্রয়োজনীয় ফলো-আপ করবেন...'
                  : 'Write your defense here. The AI Examiner evaluates semantics against the private rubric and may ask a follow-up...'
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
                Online-Only · Exam Guardrail Active (No Hint Leaks)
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

      {/* Completed Summary */}
      {!loading && snapshot && !active && (
        <div className="space-y-5">
          <div className="p-6 rounded-2xl bg-sage-card border border-line flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="space-y-2">
              <h3 className="font-display-serif text-xl sm:text-2xl font-semibold text-ink flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-burgundy shrink-0" aria-hidden="true" />
                <span>
                  {locale === 'bn'
                    ? 'ক্যাম্পেইন ভাইভা সেশন সম্পন্ন হয়েছে'
                    : 'Campaign Viva Session Completed'}
                </span>
              </h3>
              {totalMaxScore > 0 && (
                <div className="font-mono text-base font-semibold text-burgundy tabular-nums-data">
                  Total Score: {totalScore.toFixed(2)} / {totalMaxScore.toFixed(2)}
                </div>
              )}
              <p className="text-xs text-muted leading-relaxed max-w-xl">
                {locale === 'bn'
                  ? `মোট ${snapshot.completedCount}টি মূল ও ফলো-আপ ধাপের উত্তর সার্ভার টাইমস্ট্যাম্প ও AI রুব্রিক মূল্যায়নসহ সংরক্ষিত হয়েছে।`
                  : `${snapshot.completedCount} evaluated attempts recorded with server-authoritative timestamps and semantic rubric evidence.`}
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
                    {item.isFollowup
                      ? 'Probing Follow-Up'
                      : item.assignmentSource === 'teacher_pinned'
                        ? 'Pinned TQ-01'
                        : 'Unique Pool'}
                    {item.isTimeoutSubmission ? ' · Timed Out' : ''}
                  </span>
                  <span>{new Date(item.submittedAt).toLocaleString()}</span>
                </div>
                <div
                  translate={item.neverAutoTranslate ? 'no' : 'yes'}
                  className="font-medium text-sm text-ink"
                >
                  {item.studentVisiblePrompt}
                </div>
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
                        {item.evaluation.uncertaintyFlag ? ' · Flagged for Review' : ''}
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
