import type { Locale } from '../../domain/types';

interface ConfidenceSelectorProps {
  value: number | null;
  onChange: (next: number | null) => void;
  disabled?: boolean;
  locale: Locale;
}

/**
 * DIF-05: Optional 1-5 Confidence Calibration control.
 * Clearly discloses that rating self-confidence strictly never alters grades or ranks.
 */
export function ConfidenceSelector({
  value,
  onChange,
  disabled,
  locale,
}: ConfidenceSelectorProps) {
  return (
    <div className="p-3.5 rounded-xl bg-parchment-card/50 border border-line flex flex-wrap items-center justify-between gap-3 text-xs">
      <div className="space-y-0.5">
        <div className="font-medium text-ink">
          {locale === 'bn'
            ? 'ঐচ্ছিক আত্মবিশ্বাস রেটিং (DIF-05 · নম্বরে কোনো প্রভাব ফেলে না)'
            : 'Optional Self-Confidence Check (DIF-05 · Never Affects Score)'}
        </div>
        <div className="text-[11px] text-muted">
          {locale === 'bn'
            ? 'আপনার উত্তর সম্পর্কে কতটা নিশ্চিত তা নির্বাচন করতে পারেন (১ = কম, ৫ = খুব নিশ্চিত)।'
            : 'Rate 1 (Unsure) to 5 (Certain) for self-calibration analytics only.'}
        </div>
      </div>

      <div className="flex items-center gap-1.5" role="group" aria-label="Confidence rating 1 to 5">
        {[1, 2, 3, 4, 5].map((n) => {
          const active = value === n;
          return (
            <button
              key={n}
              type="button"
              disabled={disabled}
              aria-pressed={active}
              onClick={() => onChange(active ? null : n)}
              className={`w-9 h-9 rounded-lg border font-mono text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                active
                  ? 'bg-burgundy text-surface border-burgundy'
                  : 'bg-surface border-line text-ink hover:border-burgundy'
              }`}
            >
              {n}
            </button>
          );
        })}
      </div>
    </div>
  );
}
