import type { VivaMode } from '../../domain/types';

export type IntegritySignalType =
  | 'tab_hidden'
  | 'window_blur'
  | 'page_hide'
  | 'copy_paste_attempt'
  | 'mic_permission_grace';

export type IntegrityConfidence = 'ambiguous' | 'probable' | 'confirmed';

export interface IntegrityClassificationInput {
  signalType: IntegritySignalType;
  absenceDurationMs: number;
  visibilityHidden: boolean;
  isMicPromptActive: boolean;
  mode: VivaMode;
  requireIntegrityGuard: boolean;
}

export interface IntegrityClassificationResult {
  confidence: IntegrityConfidence;
  strikeDelta: number;
  falsePositiveProtected: boolean;
  enforced: boolean;
  reasonCode: string;
}

export const BRIEF_ACCIDENTAL_BLUR_MS = 4000;
export const CONFIRMED_TAB_HIDDEN_MS = 12000;
export const DEFAULT_INTEGRITY_MAX_STRIKES = 3;

/**
 * Pure deterministic false-positive differentiation matching the server SQL rules.
 * Protects students from false strikes caused by brief OS popups, accidental <4s focus flickers,
 * or browser microphone permission dialogs during Voice Viva turns.
 */
export function classifyBrowserIntegritySignal(
  input: IntegrityClassificationInput,
): IntegrityClassificationResult {
  const duration = Math.max(0, Math.round(input.absenceDurationMs));
  const enforced = input.mode === 'exam' && input.requireIntegrityGuard;

  if (input.signalType === 'mic_permission_grace' || input.isMicPromptActive) {
    return {
      confidence: 'ambiguous',
      strikeDelta: 0,
      falsePositiveProtected: true,
      enforced,
      reasonCode: 'MIC_PERMISSION_DIALOG_GRACE',
    };
  }

  if (
    input.signalType === 'window_blur' &&
    !input.visibilityHidden &&
    duration < BRIEF_ACCIDENTAL_BLUR_MS
  ) {
    return {
      confidence: 'ambiguous',
      strikeDelta: 0,
      falsePositiveProtected: true,
      enforced,
      reasonCode: 'BRIEF_NON_HIDDEN_FOCUS_FLICKER',
    };
  }

  if (input.signalType === 'tab_hidden' && duration < BRIEF_ACCIDENTAL_BLUR_MS) {
    return {
      confidence: 'ambiguous',
      strikeDelta: 0,
      falsePositiveProtected: true,
      enforced,
      reasonCode: 'BRIEF_TAB_SWITCH_RECOVERY',
    };
  }

  if (input.signalType === 'page_hide' || duration >= CONFIRMED_TAB_HIDDEN_MS) {
    return {
      confidence: 'confirmed',
      strikeDelta: enforced ? 1 : 0,
      falsePositiveProtected: false,
      enforced,
      reasonCode:
        input.signalType === 'page_hide'
          ? 'CONFIRMED_PAGE_EXIT_OR_BACKGROUND'
          : 'CONFIRMED_EXTENDED_ABSENCE',
    };
  }

  return {
    confidence: 'probable',
    strikeDelta: enforced ? 1 : 0,
    falsePositiveProtected: false,
    enforced,
    reasonCode:
      input.signalType === 'copy_paste_attempt'
        ? 'EXAM_CLIPBOARD_SHORTCUT_BLOCKED'
        : 'PROBABLE_FOCUS_DEPARTURE',
  };
}

export function shouldTerminateSessionFromStrikes(
  currentStrikes: number,
  maxStrikes: number,
  enforced: boolean,
): boolean {
  if (!enforced) return false;
  return currentStrikes >= Math.max(1, maxStrikes);
}
