import { useCallback, useEffect, useRef, useState } from 'react';
import type { Locale, VivaMode } from '../../domain/types';
import { recordIntegritySignal } from '../../services/integrityRepository';
import {
  classifyBrowserIntegritySignal,
  CONFIRMED_TAB_HIDDEN_MS,
  DEFAULT_INTEGRITY_MAX_STRIKES,
  type IntegritySignalType,
} from './integrityMonitor';

interface UseIntegrityMonitorOptions {
  sessionId: string | null;
  sessionStatus: string | null;
  mode: VivaMode;
  requireIntegrityGuard: boolean;
  initialStrikes?: number;
  initialMaxStrikes?: number;
  isOnline: boolean;
  locale: Locale;
  onTerminated: (reason: string) => void;
}

export interface IntegrityMonitorState {
  strikes: number;
  maxStrikes: number;
  enforced: boolean;
  lastWarning: string | null;
  lastProtectedNotice: string | null;
  isTerminated: boolean;
  markMicGraceWindow: (ms?: number) => void;
  reportClipboardAttempt: (kind: 'copy' | 'paste') => void;
}

export function useIntegrityMonitor(options: UseIntegrityMonitorOptions): IntegrityMonitorState {
  const {
    sessionId,
    sessionStatus,
    mode,
    requireIntegrityGuard,
    initialStrikes = 0,
    initialMaxStrikes = DEFAULT_INTEGRITY_MAX_STRIKES,
    isOnline,
    locale,
    onTerminated,
  } = options;

  const [strikes, setStrikes] = useState(initialStrikes);
  const [maxStrikes, setMaxStrikes] = useState(initialMaxStrikes);
  const [lastWarning, setLastWarning] = useState<string | null>(null);
  const [lastProtectedNotice, setLastProtectedNotice] = useState<string | null>(null);

  const micGraceUntilRef = useRef<number>(0);
  const absenceStartRef = useRef<number | null>(null);
  const absenceTypeRef = useRef<'tab_hidden' | 'window_blur' | null>(null);
  const sustainedTimerRef = useRef<number | null>(null);
  const lastClipboardAtRef = useRef<number>(0);

  const enforced = mode === 'exam' && requireIntegrityGuard;
  const isTerminated = sessionStatus === 'TERMINATED';
  const monitoringActive =
    Boolean(sessionId) &&
    isOnline &&
    sessionStatus !== 'COMPLETED' &&
    sessionStatus !== 'TERMINATED' &&
    sessionStatus !== 'TIMED_OUT';

  useEffect(() => {
    setStrikes(initialStrikes);
    setMaxStrikes(initialMaxStrikes);
  }, [initialStrikes, initialMaxStrikes, sessionId]);

  const clearSustainedTimer = useCallback(() => {
    if (sustainedTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(sustainedTimerRef.current);
      sustainedTimerRef.current = null;
    }
  }, []);

  const markMicGraceWindow = useCallback((ms = 8000) => {
    micGraceUntilRef.current = Date.now() + Math.max(2000, ms);
  }, []);

  const dispatchSignal = useCallback(
    async (
      signalType: IntegritySignalType,
      durationMs: number,
      visibilityHidden: boolean,
      extraMeta?: Record<string, unknown>,
    ) => {
      if (!sessionId || !monitoringActive) return;

      const micGraceActive = Date.now() <= micGraceUntilRef.current;
      const preview = classifyBrowserIntegritySignal({
        signalType,
        absenceDurationMs: durationMs,
        visibilityHidden,
        isMicPromptActive: micGraceActive,
        mode,
        requireIntegrityGuard,
      });

      const res = await recordIntegritySignal({
        sessionId,
        signalType,
        durationMs,
        visibilityHidden,
        metadata: {
          micGraceActive,
          clientReasonCode: preview.reasonCode,
          ...(extraMeta ?? {}),
        },
      });

      if (!res.ok || !res.data || res.data.skipped) return;

      setStrikes(res.data.strikes);
      setMaxStrikes(res.data.maxStrikes);

      if (res.data.terminated) {
        const reason =
          res.data.terminatedReason ??
          (locale === 'bn'
            ? 'একাধিকবার পরীক্ষার উইন্ডো ত্যাগের কারণে সেশন লক করা হয়েছে।'
            : 'Session terminated due to repeated focus/visibility integrity violations.');
        setLastWarning(reason);
        onTerminated(reason);
        return;
      }

      if (res.data.falsePositiveProtected) {
        setLastProtectedNotice(
          locale === 'bn'
            ? 'সংক্ষিপ্ত উইন্ডো/মাইক্রোফোন অনুমতি পরিবর্তন (false-positive) হিসেবে সুরক্ষিত হয়েছে — কোনো স্ট্রাইক যোগ হয়নি।'
            : 'Brief focus change or mic permission dialog recognized safely (false-positive protected, 0 strikes added).',
        );
        return;
      }

      if ((res.data.strikeDelta ?? 0) > 0) {
        setLastProtectedNotice(null);
        setLastWarning(
          locale === 'bn'
            ? `সতর্কতা (${res.data.strikes}/${res.data.maxStrikes}): পরীক্ষার ট্যাব বা উইন্ডো থেকে সরে যাওয়া (${Math.round(
                durationMs / 1000,
              )}s) শনাক্ত হয়েছে। ${res.data.maxStrikes} স্ট্রাইকে সেশন স্বয়ংক্রিয়ভাবে লক হবে।`
            : `Integrity warning (${res.data.strikes}/${res.data.maxStrikes}): Departure detected (${Math.round(
                durationMs / 1000,
              )}s). Session locks automatically at ${res.data.maxStrikes} strikes.`,
        );
      }
    },
    [locale, mode, monitoringActive, onTerminated, requireIntegrityGuard, sessionId],
  );

  const reportClipboardAttempt = useCallback(
    (kind: 'copy' | 'paste') => {
      if (!monitoringActive || !enforced) return;
      const now = Date.now();
      if (now - lastClipboardAtRef.current < 5000) return;
      lastClipboardAtRef.current = now;
      void dispatchSignal('copy_paste_attempt', 5000, false, { clipboardAction: kind });
    },
    [dispatchSignal, enforced, monitoringActive],
  );

  useEffect(() => {
    if (!monitoringActive || typeof window === 'undefined' || typeof document === 'undefined') {
      clearSustainedTimer();
      absenceStartRef.current = null;
      absenceTypeRef.current = null;
      return;
    }

    const beginAbsence = (kind: 'tab_hidden' | 'window_blur') => {
      if (absenceStartRef.current === null) {
        absenceStartRef.current = Date.now();
        absenceTypeRef.current = kind;
      } else if (kind === 'tab_hidden') {
        // Upgrade blur -> tab_hidden if document becomes hidden milliseconds later
        absenceTypeRef.current = 'tab_hidden';
      }

      if (sustainedTimerRef.current === null) {
        sustainedTimerRef.current = window.setTimeout(() => {
          sustainedTimerRef.current = null;
          if (absenceStartRef.current === null) return;
          const elapsed = Date.now() - absenceStartRef.current;
          const sig = absenceTypeRef.current ?? kind;
          absenceStartRef.current = null;
          absenceTypeRef.current = null;
          void dispatchSignal(sig, Math.max(CONFIRMED_TAB_HIDDEN_MS, elapsed), document.visibilityState === 'hidden');
        }, CONFIRMED_TAB_HIDDEN_MS + 300);
      }
    };

    const endAbsence = () => {
      clearSustainedTimer();
      if (absenceStartRef.current === null) return;
      const elapsed = Date.now() - absenceStartRef.current;
      const sig = absenceTypeRef.current ?? 'window_blur';
      const wasHidden = sig === 'tab_hidden' || document.visibilityState === 'hidden';
      absenceStartRef.current = null;
      absenceTypeRef.current = null;

      // Ignore tiny <350ms focus handoffs from internal DOM controls
      if (elapsed < 350) return;
      void dispatchSignal(sig, elapsed, wasHidden);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        beginAbsence('tab_hidden');
      } else {
        endAbsence();
      }
    };

    const onWindowBlur = () => {
      beginAbsence(document.visibilityState === 'hidden' ? 'tab_hidden' : 'window_blur');
    };

    const onWindowFocus = () => {
      if (document.visibilityState === 'visible') {
        endAbsence();
      }
    };

    const onPageHide = () => {
      clearSustainedTimer();
      void dispatchSignal('page_hide', CONFIRMED_TAB_HIDDEN_MS, true);
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('focus', onWindowFocus);
    window.addEventListener('pagehide', onPageHide);

    return () => {
      clearSustainedTimer();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('focus', onWindowFocus);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [clearSustainedTimer, dispatchSignal, monitoringActive]);

  return {
    strikes,
    maxStrikes,
    enforced,
    lastWarning,
    lastProtectedNotice,
    isTerminated,
    markMicGraceWindow,
    reportClipboardAttempt,
  };
}
