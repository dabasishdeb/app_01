import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { InputModality, Locale } from '../../domain/types';
import {
  detectVoiceCapabilities,
  extractTranscriptFromRecognitionEvent,
  formatSpeechErrorMessage,
  getSpeechRecognitionConstructor,
  resolveDefaultSttLocale,
  resolveTtsLocale,
  selectBestSpeechVoice,
  shouldAutoSpeakModality,
  shouldTriggerSingleUseTtsOffset,
  type BrowserSpeechRecognition,
  type SpeechBcp47Tag,
  type VoiceCapabilities,
} from './speechController';

interface UseVivaVoiceOptions {
  attemptId: string | null;
  promptText: string;
  attemptLanguage: Locale;
  neverAutoTranslate: boolean;
  ttsCompletedAt: string | null;
  modality: InputModality;
  uiLocale: Locale;
  isOnline: boolean;
  coachReplyText: string | null;
  onTtsCompletedForAttempt: (attemptId: string) => Promise<void> | void;
  onFinalTranscript: (segment: string) => void;
  onBeforeStartMic?: () => void;
}

export interface VivaVoiceState {
  capabilities: VoiceCapabilities;
  ttsLocale: SpeechBcp47Tag;
  sttLocale: SpeechBcp47Tag;
  setSttLocale: (next: SpeechBcp47Tag) => void;
  autoSpeakEnabled: boolean;
  setAutoSpeakEnabled: (next: boolean) => void;
  isSpeaking: boolean;
  isListening: boolean;
  interimTranscript: string;
  voiceNotice: string | null;
  speakPrompt: () => void;
  stopSpeaking: () => void;
  startListening: () => void;
  stopListening: () => void;
  toggleListening: () => void;
  stopAllVoiceActivity: () => void;
}

export function useVivaVoice(options: UseVivaVoiceOptions): VivaVoiceState {
  const {
    attemptId,
    promptText,
    attemptLanguage,
    neverAutoTranslate,
    ttsCompletedAt,
    modality,
    uiLocale,
    isOnline,
    coachReplyText,
    onTtsCompletedForAttempt,
    onFinalTranscript,
    onBeforeStartMic,
  } = options;

  const capabilities = useMemo(() => detectVoiceCapabilities(), []);
  const ttsLocale = useMemo(
    () => resolveTtsLocale(attemptLanguage, uiLocale, neverAutoTranslate),
    [attemptLanguage, neverAutoTranslate, uiLocale],
  );

  const [sttLocale, setSttLocale] = useState<SpeechBcp47Tag>(() =>
    resolveDefaultSttLocale(attemptLanguage, uiLocale, neverAutoTranslate),
  );
  const [autoSpeakEnabled, setAutoSpeakEnabled] = useState<boolean>(
    () => modality === 'voice' || modality === 'text_and_voice',
  );
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [voicesVersion, setVoicesVersion] = useState(0);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const dispatchedTimerAttemptsRef = useRef<Set<string>>(new Set());
  const autoSpokenAttemptIdsRef = useRef<Set<string>>(new Set());
  const lastSpokenCoachRef = useRef<string | null>(null);
  const unmountedRef = useRef(false);

  // Sync default STT language when moving to a new verbatim question
  useEffect(() => {
    setSttLocale(resolveDefaultSttLocale(attemptLanguage, uiLocale, neverAutoTranslate));
  }, [attemptId, attemptLanguage, neverAutoTranslate, uiLocale]);

  // Listen for browser voice list updates (Chrome loads voices asynchronously)
  useEffect(() => {
    if (!capabilities.ttsSupported || typeof window === 'undefined') return;
    const synth = window.speechSynthesis;
    const handleVoicesChanged = () => setVoicesVersion((v) => v + 1);
    synth.addEventListener?.('voiceschanged', handleVoicesChanged);
    return () => {
      synth.removeEventListener?.('voiceschanged', handleVoicesChanged);
    };
  }, [capabilities.ttsSupported]);

  const dispatchSingleUseTimerStart = useCallback(
    (targetAttemptId: string) => {
      if (
        !shouldTriggerSingleUseTtsOffset({
          ttsCompletedAt,
          alreadyDispatched: dispatchedTimerAttemptsRef.current.has(targetAttemptId),
          isOnline,
        })
      ) {
        return;
      }
      dispatchedTimerAttemptsRef.current.add(targetAttemptId);
      void onTtsCompletedForAttempt(targetAttemptId);
    },
    [isOnline, onTtsCompletedForAttempt, ttsCompletedAt],
  );

  const stopSpeaking = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  const stopListening = useCallback(() => {
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.stop();
      } catch {
        // Ignore already-stopped recognition instance
      }
    }
    setIsListening(false);
    setInterimTranscript('');
  }, []);

  const stopAllVoiceActivity = useCallback(() => {
    stopSpeaking();
    stopListening();
  }, [stopListening, stopSpeaking]);

  const speakTextInternal = useCallback(
    (text: string, targetLocale: SpeechBcp47Tag, triggerTimerAttemptId: string | null) => {
      const cleanText = text.trim();
      if (!cleanText || !isOnline) return;

      if (!capabilities.ttsSupported || typeof window === 'undefined') {
        setVoiceNotice(formatSpeechErrorMessage('tts-unsupported', uiLocale));
        if (triggerTimerAttemptId) {
          dispatchSingleUseTimerStart(triggerTimerAttemptId);
        }
        return;
      }

      const synth = window.speechSynthesis;
      synth.cancel();

      const utterance = new window.SpeechSynthesisUtterance(cleanText);
      utterance.lang = targetLocale;
      utterance.rate = 0.98;
      utterance.pitch = 1.0;

      const availableVoices = synth.getVoices();
      const matchedVoice = selectBestSpeechVoice(availableVoices, targetLocale);
      if (matchedVoice) {
        utterance.voice = matchedVoice;
      }

      utterance.onstart = () => {
        if (unmountedRef.current) return;
        setIsSpeaking(true);
        setVoiceNotice(null);
      };

      utterance.onend = () => {
        if (unmountedRef.current) return;
        setIsSpeaking(false);
        if (triggerTimerAttemptId) {
          dispatchSingleUseTimerStart(triggerTimerAttemptId);
        }
      };

      utterance.onerror = (event) => {
        if (unmountedRef.current) return;
        setIsSpeaking(false);
        const errName = (event as unknown as { error?: string })?.error ?? 'tts-failed';
        if (errName === 'canceled' || errName === 'interrupted') {
          return;
        }
        if (errName === 'not-allowed') {
          setVoiceNotice(formatSpeechErrorMessage('tts-autoplay-blocked', uiLocale));
        } else {
          setVoiceNotice(formatSpeechErrorMessage('tts-failed', uiLocale));
        }
        if (triggerTimerAttemptId) {
          dispatchSingleUseTimerStart(triggerTimerAttemptId);
        }
      };

      try {
        synth.speak(utterance);
      } catch {
        setIsSpeaking(false);
        setVoiceNotice(formatSpeechErrorMessage('tts-failed', uiLocale));
        if (triggerTimerAttemptId) {
          dispatchSingleUseTimerStart(triggerTimerAttemptId);
        }
      }
    },
    // voicesVersion triggers fresh voice lookup when browser finishes populating voices
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [capabilities.ttsSupported, dispatchSingleUseTimerStart, isOnline, uiLocale, voicesVersion],
  );

  const speakPrompt = useCallback(() => {
    if (!attemptId || !promptText) return;
    speakTextInternal(promptText, ttsLocale, attemptId);
  }, [attemptId, promptText, speakTextInternal, ttsLocale]);

  // Auto-speak active attempt once when entering a voice/hybrid attempt (or start timer if TTS unavailable)
  useEffect(() => {
    if (!attemptId || !promptText || !isOnline) return;
    if (autoSpokenAttemptIdsRef.current.has(attemptId)) return;
    if (!shouldAutoSpeakModality(modality, autoSpeakEnabled)) return;

    const timer = window.setTimeout(() => {
      if (unmountedRef.current || autoSpokenAttemptIdsRef.current.has(attemptId)) return;
      autoSpokenAttemptIdsRef.current.add(attemptId);
      speakTextInternal(promptText, ttsLocale, attemptId);
    }, 60);

    return () => {
      window.clearTimeout(timer);
    };
  }, [attemptId, autoSpeakEnabled, isOnline, modality, promptText, speakTextInternal, ttsLocale]);

  // Speak PEAS coach replies (REPEAT / CLARIFY / HINT) without altering question timer
  useEffect(() => {
    if (!coachReplyText || !isOnline) return;
    if (!shouldAutoSpeakModality(modality, autoSpeakEnabled)) return;
    if (lastSpokenCoachRef.current === coachReplyText) return;
    lastSpokenCoachRef.current = coachReplyText;
    const replyLang = attemptLanguage === 'bn' || uiLocale === 'bn' ? 'bn-BD' : 'en-US';
    speakTextInternal(coachReplyText, replyLang, null);
  }, [attemptLanguage, autoSpeakEnabled, coachReplyText, isOnline, modality, speakTextInternal, uiLocale]);

  const startListening = useCallback(() => {
    if (!isOnline || isListening) return;
    const RecognitionCtor = getSpeechRecognitionConstructor();
    if (!RecognitionCtor) {
      setVoiceNotice(formatSpeechErrorMessage('stt-unsupported', uiLocale));
      return;
    }

    // Prevent TTS feedback loop into microphone
    stopSpeaking();
    setVoiceNotice(null);

    const rec = new RecognitionCtor();
    rec.lang = sttLocale;
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    rec.onstart = () => {
      if (unmountedRef.current) return;
      setIsListening(true);
      setInterimTranscript('');
    };

    rec.onresult = (event) => {
      if (unmountedRef.current) return;
      const { finalText, interimText } = extractTranscriptFromRecognitionEvent(event);
      setInterimTranscript(interimText);
      if (finalText) {
        onFinalTranscript(finalText);
      }
    };

    rec.onerror = (event) => {
      if (unmountedRef.current) return;
      const errCode = event?.error ?? 'unknown';
      if (errCode !== 'aborted') {
        setVoiceNotice(formatSpeechErrorMessage(errCode, uiLocale));
      }
      setIsListening(false);
      setInterimTranscript('');
      recognitionRef.current = null;
    };

    rec.onend = () => {
      if (unmountedRef.current) return;
      setIsListening(false);
      setInterimTranscript('');
      recognitionRef.current = null;
    };

    try {
      onBeforeStartMic?.();
      recognitionRef.current = rec;
      rec.start();
    } catch {
      recognitionRef.current = null;
      setIsListening(false);
      setVoiceNotice(formatSpeechErrorMessage('audio-capture', uiLocale));
    }
  }, [isListening, isOnline, onBeforeStartMic, onFinalTranscript, stopSpeaking, sttLocale, uiLocale]);

  const toggleListening = useCallback(() => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  }, [isListening, startListening, stopListening]);

  // Cancel speech and mic immediately when question changes or connectivity drops (ONLINE-01)
  useEffect(() => {
    stopListening();
    return () => {
      stopSpeaking();
    };
  }, [attemptId, stopListening, stopSpeaking]);

  useEffect(() => {
    if (!isOnline) {
      stopAllVoiceActivity();
    }
  }, [isOnline, stopAllVoiceActivity]);

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      stopAllVoiceActivity();
    };
  }, [stopAllVoiceActivity]);

  return {
    capabilities,
    ttsLocale,
    sttLocale,
    setSttLocale,
    autoSpeakEnabled,
    setAutoSpeakEnabled,
    isSpeaking,
    isListening,
    interimTranscript,
    voiceNotice,
    speakPrompt,
    stopSpeaking,
    startListening,
    stopListening,
    toggleListening,
    stopAllVoiceActivity,
  };
}
