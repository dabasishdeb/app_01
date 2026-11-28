import { AlertCircle, Mic, MicOff, Square, Volume2, VolumeX } from 'lucide-react';
import { VoiceWaveformVisualizer } from '../../components/ui/VoiceWaveformVisualizer';
import type { InputModality, Locale } from '../../domain/types';
import { useI18n } from '../../i18n/I18nContext';
import type { VivaVoiceState } from './useVivaVoice';

interface VivaVoiceBarProps {
  voice: VivaVoiceState;
  modality: InputModality;
  neverAutoTranslate: boolean;
  isOnline: boolean;
  disabled?: boolean;
  locale: Locale;
}

export function VivaVoiceBar({
  voice,
  modality,
  neverAutoTranslate,
  isOnline,
  disabled = false,
  locale,
}: VivaVoiceBarProps) {
  const { t } = useI18n();
  const modalityLabel =
    modality === 'voice'
      ? t('configModalityVoice')
      : modality === 'text_and_voice'
        ? t('configModalityBoth')
        : t('configModalityText');

  const examinerTitle = locale === 'bn' ? 'এআই ভাইভা পরীক্ষক' : 'AI Viva Examiner';
  const examinerStatus = voice.isListening
    ? locale === 'bn'
      ? `শুনছি (${voice.sttLocale}) — স্বাভাবিকভাবে উত্তর বলুন`
      : `Listening (${voice.sttLocale}) — speak clearly`
    : voice.isSpeaking
      ? locale === 'bn'
        ? 'প্রশ্ন পড়ে শোনানো হচ্ছে...'
        : 'Reading prompt aloud...'
      : locale === 'bn'
        ? `${modalityLabel} · কথা বলতে মাইকে ট্যাপ করুন`
        : `${modalityLabel} · Tap mic to speak or write below`;

  return (
    <div
      aria-label={t('voiceConsoleLabel')}
      className="pt-4 border-t border-line/70 space-y-3.5"
    >
      {/* Scholarly AI Examiner Crest + Live Acoustic Waveform */}
      <VoiceWaveformVisualizer
        isSpeaking={voice.isSpeaking}
        isListening={voice.isListening}
        title={examinerTitle}
        statusLabel={examinerStatus}
      />

      {/* Clean unboxed typographic metadata line */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-ink">{t('voiceConsoleLabel')}</span>
          <span aria-hidden="true">·</span>
          <span>{modalityLabel}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono">
            {neverAutoTranslate
              ? `${t('voiceVerbatimLocked')} (${voice.ttsLocale})`
              : `TTS ${voice.ttsLocale}`}
          </span>
        </div>

        <button
          type="button"
          onClick={() => voice.setAutoSpeakEnabled(!voice.autoSpeakEnabled)}
          disabled={disabled}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-burgundy hover:underline cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          {voice.autoSpeakEnabled ? (
            <Volume2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <VolumeX className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          )}
          <span>
            {voice.autoSpeakEnabled ? t('voiceAutoReadOn') : t('voiceAutoReadOff')}
          </span>
        </button>
      </div>

      {/* Primary Interactive Controls Row */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={voice.toggleListening}
          disabled={disabled || !isOnline || !voice.capabilities.sttSupported}
          aria-pressed={voice.isListening}
          className={`inline-flex items-center gap-2 px-5 py-2.5 min-h-[46px] text-xs font-medium rounded-xl border transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 ${
            voice.isListening
              ? 'bg-rose-card border-burgundy text-burgundy hover:bg-surface'
              : 'bg-burgundy border-burgundy text-surface hover:bg-burgundy-deep'
          }`}
        >
          {voice.isListening ? (
            <MicOff className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <Mic className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          <span>{voice.isListening ? t('voiceStopMicBtn') : t('voiceStartMicBtn')}</span>
        </button>

        {voice.isSpeaking ? (
          <button
            type="button"
            onClick={voice.stopSpeaking}
            disabled={disabled}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[46px] text-xs font-medium bg-rose-card border border-burgundy text-burgundy rounded-xl hover:bg-surface transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Square className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{t('voiceStopAudioBtn')}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={voice.speakPrompt}
            disabled={disabled || !isOnline || !voice.capabilities.ttsSupported}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[46px] text-xs font-medium bg-surface border border-line rounded-xl hover:border-burgundy text-ink transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Volume2 className="w-4 h-4 text-burgundy shrink-0" aria-hidden="true" />
            <span>{t('voiceSpeakPromptBtn')}</span>
          </button>
        )}

        {/* Interactive Dictation Language Segmented Control */}
        <div
          role="group"
          aria-label={t('voiceDictationLangLabel')}
          className="inline-flex items-center gap-1 p-1 bg-canvas border border-line rounded-xl shrink-0"
        >
          <button
            type="button"
            disabled={disabled || voice.isListening}
            onClick={() => voice.setSttLocale('en-US')}
            className={`px-3 py-1.5 min-h-[34px] text-xs font-medium rounded-lg transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0 ${
              voice.sttLocale === 'en-US'
                ? 'bg-surface text-burgundy border border-line'
                : 'text-muted hover:text-ink'
            }`}
          >
            EN Mic
          </button>
          <button
            type="button"
            disabled={disabled || voice.isListening}
            onClick={() => voice.setSttLocale('bn-BD')}
            className={`px-3 py-1.5 min-h-[34px] text-xs font-medium rounded-lg transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0 ${
              voice.sttLocale === 'bn-BD'
                ? 'bg-surface text-burgundy border border-line'
                : 'text-muted hover:text-ink'
            }`}
          >
            বাংলা Mic
          </button>
        </div>
      </div>

      {/* Live Interim STT Transcript Caption */}
      {voice.isListening && (
        <div
          aria-live="polite"
          className="p-3 rounded-xl bg-canvas border border-burgundy/40 text-xs text-ink space-y-1"
        >
          <div className="font-medium text-burgundy flex items-center gap-1.5">
            <Mic className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              {locale === 'bn'
                ? `শোনা হচ্ছে (${voice.sttLocale}) — নিচের বক্সে সরাসরি সম্পাদনা করা যাবে`
                : `Listening (${voice.sttLocale}) — finalized speech appends to your editable box below`}
            </span>
          </div>
          {voice.interimTranscript && (
            <p className="text-muted italic">{voice.interimTranscript}</p>
          )}
        </div>
      )}

      {/* Honest Browser Support / Permission Fallback Notice */}
      {(voice.voiceNotice || !voice.capabilities.sttSupported) && (
        <div
          role="status"
          className="p-3 rounded-xl bg-canvas border border-line text-xs text-muted flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 text-burgundy shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            {voice.voiceNotice ??
              (locale === 'bn'
                ? 'এই ব্রাউজারে স্পিচ-টু-টেক্সট (STT) উপলব্ধ নয় — নিচে টেক্সট মোডে নির্বিঘ্নে উত্তর লিখুন।'
                : 'Browser SpeechRecognition is unavailable here — type directly in the text box below without interruption.')}
          </span>
        </div>
      )}
    </div>
  );
}
