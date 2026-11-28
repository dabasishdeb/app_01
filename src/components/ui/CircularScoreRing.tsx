interface CircularScoreRingProps {
  percent: number;
  label: string;
  sublabel?: string;
  size?: number;
  strokeWidth?: number;
  tone?: 'burgundy' | 'emerald' | 'amber';
}

export function CircularScoreRing({
  percent,
  label,
  sublabel,
  size = 132,
  strokeWidth = 10,
  tone = 'burgundy',
}: CircularScoreRingProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  const strokeClass =
    tone === 'emerald'
      ? 'stroke-emerald-700'
      : tone === 'amber'
        ? 'stroke-amber-600'
        : 'stroke-burgundy';

  return (
    <div className="inline-flex flex-col items-center gap-2 shrink-0">
      <div
        className="relative inline-flex items-center justify-center"
        style={{ width: size, height: size }}
      >
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90"
          role="img"
          aria-label={`${label}: ${clamped}%`}
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            strokeWidth={strokeWidth}
            className="stroke-line/70"
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            className={`${strokeClass} transition-all duration-500`}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
          <span className="font-display-serif text-2xl sm:text-3xl font-semibold text-ink tabular-nums-data leading-none">
            {clamped}%
          </span>
          {sublabel && (
            <span className="text-[11px] font-medium text-muted mt-1 leading-tight">
              {sublabel}
            </span>
          )}
        </div>
      </div>
      <span className="text-xs font-medium text-ink text-center">{label}</span>
    </div>
  );
}
