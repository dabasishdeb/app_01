import type { InputModality, Locale } from '../../domain/types';

export type SpeechBcp47Tag = 'en-US' | 'bn-BD';

export interface SpeechVoiceLike {
  name: string;
  lang: string;
  default?: boolean;
  localService?: boolean;
  voiceURI?: string;
}

export interface VoiceCapabilities {
  ttsSupported: boolean;
  sttSupported: boolean;
  needsTextFallback: boolean;
}

export interface BrowserSpeechRecognitionAlternative {
  transcript: string;
  confidence?: number;
}

export interface BrowserSpeechRecognitionResult {
  isFinal: boolean;
  length: number;
  [index: number]: BrowserSpeechRecognitionAlternative;
}

export interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: BrowserSpeechRecognitionResult;
  };
}

export interface BrowserSpeechRecognitionErrorEvent {
  error: string;
  message?: string;
}

export interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: BrowserSpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export type SpeechRecognitionConstructor = new () => BrowserSpeechRecognition;

export function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function detectVoiceCapabilities(): VoiceCapabilities {
  if (typeof window === 'undefined') {
    return {
      ttsSupported: false,
      sttSupported: false,
      needsTextFallback: true,
    };
  }
  const ttsSupported =
    'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance !== 'undefined';
  const sttSupported = getSpeechRecognitionConstructor() !== null;
  return {
    ttsSupported,
    sttSupported,
    needsTextFallback: !ttsSupported || !sttSupported,
  };
}

export function toBcp47SpeechTag(locale: Locale): SpeechBcp47Tag {
  return locale === 'bn' ? 'bn-BD' : 'en-US';
}

/**
 * TQ-01 Verbatim TTS Language Resolution:
 * When `neverAutoTranslate` is true (teacher-authored / pinned questions), the
 * question prompt MUST be spoken strictly in `attemptLanguage` and never translated
 * or shifted to the UI locale.
 */
export function resolveTtsLocale(
  attemptLanguage: Locale,
  uiLocale: Locale,
  neverAutoTranslate: boolean,
): SpeechBcp47Tag {
  if (neverAutoTranslate) {
    return toBcp47SpeechTag(attemptLanguage);
  }
  return toBcp47SpeechTag(attemptLanguage || uiLocale);
}

/**
 * Default SpeechRecognition language prefers the verbatim question's language
 * when TQ-01 verbatim lock is active, or UI locale otherwise.
 */
export function resolveDefaultSttLocale(
  attemptLanguage: Locale,
  uiLocale: Locale,
  neverAutoTranslate: boolean,
): SpeechBcp47Tag {
  if (neverAutoTranslate) {
    return toBcp47SpeechTag(attemptLanguage);
  }
  return toBcp47SpeechTag(uiLocale || attemptLanguage);
}

export function selectBestSpeechVoice<T extends SpeechVoiceLike>(
  voices: readonly T[],
  targetTag: SpeechBcp47Tag,
): T | null {
  if (!voices || voices.length === 0) return null;
  const normalizedTarget = targetTag.toLowerCase();
  const langPrefix = normalizedTarget.split('-')[0];

  const exactMatch = voices.find((v) => v.lang.toLowerCase() === normalizedTarget);
  if (exactMatch) return exactMatch;

  const regionalMatch = voices.find((v) => {
    const lang = v.lang.toLowerCase();
    return lang === langPrefix || lang.startsWith(`${langPrefix}-`) || lang.startsWith(`${langPrefix}_`);
  });
  if (regionalMatch) return regionalMatch;

  const defaultVoice = voices.find((v) => Boolean(v.default));
  return defaultVoice ?? voices[0] ?? null;
}

/**
 * Appends finalized STT speech cleanly to existing answer text without erasing manual edits.
 */
export function mergeTranscriptDraft(currentAnswer: string, finalizedSegment: string): string {
  const cleanSegment = finalizedSegment.trim();
  if (!cleanSegment) return currentAnswer;
  const trimmedRight = currentAnswer.replace(/\s+$/g, '');
  if (!trimmedRight) return cleanSegment;
  return `${trimmedRight} ${cleanSegment}`;
}

/**
 * TIMER-01 Single-Use TTS Completion Guard:
 * Ensures repeated Replays or offline drops never attempt to re-trigger the
 * server's single-use TTS completion timer offset.
 */
export function shouldTriggerSingleUseTtsOffset(params: {
  ttsCompletedAt: string | null;
  alreadyDispatched: boolean;
  isOnline: boolean;
}): boolean {
  if (!params.isOnline) return false;
  if (params.ttsCompletedAt !== null) return false;
  if (params.alreadyDispatched) return false;
  return true;
}

export function shouldAutoSpeakModality(modality: InputModality, autoSpeakEnabled: boolean): boolean {
  if (!autoSpeakEnabled) return false;
  return modality === 'voice' || modality === 'text_and_voice';
}

export function formatSpeechErrorMessage(errorCode: string, locale: Locale): string {
  const code = errorCode.toLowerCase().trim();
  if (locale === 'bn') {
    switch (code) {
      case 'not-allowed':
      case 'service-not-allowed':
        return 'মাইক্রোফোন অনুমতি দেওয়া হয়নি। ব্রাউজার সেটিংস থেকে মাইক অনুমতি দিন অথবা নিচে টেক্সট বক্সে উত্তর লিখুন।';
      case 'audio-capture':
        return 'কোনো মাইক্রোফোন ডিভাইস পাওয়া যায়নি। টেক্সট বক্সে সরাসরি উত্তর লিখে জমা দিতে পারেন।';
      case 'no-speech':
        return 'কোনো কথা শনাক্ত হয়নি। অনুগ্রহ করে আবার মাইক চালু করে স্পষ্টভাবে বলুন অথবা টেক্সটে লিখুন।';
      case 'network':
        return 'স্পিচ রিকগনিশন সেবায় নেটওয়ার্ক সমস্যা হয়েছে। টেক্সট বক্সে উত্তর লিখে জমা দিন।';
      case 'stt-unsupported':
        return 'এই ব্রাউজারে স্পিচ-টু-টেক্সট (STT) সমর্থিত নয়। অনুগ্রহ করে টেক্সট মোডে উত্তর লিখুন।';
      case 'tts-unsupported':
        return 'এই ব্রাউজারে অটো-ভয়েস পাঠ (TTS) সমর্থিত নয় — প্রশ্ন টেক্সটে পড়ে উত্তর দিন।';
      case 'tts-autoplay-blocked':
        return 'ব্রাউজার অটো-অডিও আটকে দিয়েছে। প্রশ্ন শুনতে "প্রশ্ন শুনুন" বোতামে ট্যাপ করুন বা টেক্সট পড়ে উত্তর দিন।';
      case 'tts-failed':
        return 'অডিও পাঠ ব্যর্থ হয়েছে — প্রশ্ন টেক্সটে প্রদর্শিত রয়েছে।';
      default:
        return 'ভয়েস ইনপুটে সাময়িক সমস্যা হয়েছে। আপনি নিরাপদে টেক্সট বক্সে উত্তর লিখতে পারবেন।';
    }
  }

  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone access was denied. Allow mic permission in browser settings or type directly in the text box below.';
    case 'audio-capture':
      return 'No working microphone detected. You can continue seamlessly using the text input below.';
    case 'no-speech':
      return 'No speech detected. Tap the microphone to try again or write your response below.';
    case 'network':
      return 'Speech recognition network service is temporarily unavailable. Switch cleanly to text input below.';
    case 'stt-unsupported':
      return 'Speech recognition (STT) is not supported in this browser. Seamless text input remains active below.';
    case 'tts-unsupported':
      return 'Browser voice synthesis (TTS) is unavailable — read the verbatim prompt and respond via text.';
    case 'tts-autoplay-blocked':
      return 'Browser blocked automatic audio playback. Tap "Speak Question" to listen or read the prompt below.';
    case 'tts-failed':
      return 'Audio playback could not complete — continue reading the prompt on screen.';
    default:
      return 'Voice input encountered an interruption. You can safely continue typing your answer below.';
  }
}

export function extractTranscriptFromRecognitionEvent(event: BrowserSpeechRecognitionEvent): {
  finalText: string;
  interimText: string;
} {
  let finalText = '';
  let interimText = '';
  for (let i = event.resultIndex; i < event.results.length; i += 1) {
    const result = event.results[i];
    if (!result || result.length === 0) continue;
    const transcript = result[0]?.transcript ?? '';
    if (!transcript) continue;
    if (result.isFinal) {
      finalText += (finalText ? ' ' : '') + transcript.trim();
    } else {
      interimText += (interimText ? ' ' : '') + transcript.trim();
    }
  }
  return {
    finalText: finalText.trim(),
    interimText: interimText.trim(),
  };
}
