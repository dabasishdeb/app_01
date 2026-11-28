import { BrandMark } from './BrandMark';

interface VoiceWaveformVisualizerProps {
  isSpeaking: boolean;
  isListening: boolean;
  title: string;
  statusLabel: string;
}

const BAR_HEIGHTS = [16, 26, 36, 22, 42, 28, 38, 20, 32, 18, 28, 16];

export function VoiceWaveformVisualizer({
  isSpeaking,
  isListening,
  title,
  statusLabel,
}: VoiceWaveformVisualizerProps) {
  const active = isSpeaking || isListening;

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-surface border border-line">
      <div className="flex items-center gap-3.5 min-w-0">
        <div
          className={`w-12 h-12 rounded-xl flex items-center justify-center border shrink-0 transition-colors ${
            isListening
              ? 'bg-burgundy text-surface border-burgundy'
              : isSpeaking
                ? 'bg-parchment-card text-burgundy border-burgundy/50'
                : 'bg-canvas text-burgundy border-line'
          }`}
        >
          <BrandMark className="w-6 h-6" />
        </div>
        <div className="min-w-0">
          <div className="text-sm font-semibold text-ink truncate">{title}</div>
          <div className="text-xs text-muted truncate">{statusLabel}</div>
        </div>
      </div>

      {/* Live Acoustic Bars: animate only when actively speaking or listening */}
      <div
        aria-hidden="true"
        className="flex items-center justify-center gap-1.5 h-10 px-3 py-1 rounded-lg bg-canvas border border-line/70 shrink-0"
      >
        {BAR_HEIGHTS.map((height, index) => (
          <span
            key={index}
            style={{
              height: `${active ? height : 10}px`,
              animationDelay: `${(index % 5) * 110}ms`,
            }}
            className={`w-1 rounded-full transition-all duration-200 ${
              isListening
                ? 'bg-burgundy viva-wave-bar'
                : isSpeaking
                  ? 'bg-burgundy/75 viva-wave-bar'
                  : 'bg-line'
            }`}
          />
        ))}
      </div>
    </div>
  );
}
