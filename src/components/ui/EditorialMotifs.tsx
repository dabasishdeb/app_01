export function BookMotif({ className = 'w-11 h-11' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true" className={className}>
      <path
        d="M8 12C13.5 12 19.5 13.4 24 16.5C28.5 13.4 34.5 12 40 12V35C34.5 35 28.5 36.4 24 39.5C19.5 36.4 13.5 35 8 35V12Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M24 16.5V39.5" stroke="currentColor" strokeWidth="1.4" />
      <path d="M12.5 19H19.5M12.5 24H19.5M12.5 29H18" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M28.5 19H35.5M28.5 24H35.5M28.5 29H34" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

export function QuillMotif({ className = 'w-11 h-11' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true" className={className}>
      <path
        d="M38 9C29.5 9.5 21 15.5 17 26.5L13 36L22.5 32C33.5 28 39.5 19.5 38 9Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M10 39L32 17" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M23 39H38" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function HourglassMotif({ className = 'w-11 h-11' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true" className={className}>
      <path d="M13 9H35M13 39H35" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path
        d="M16 9V15.5C16 19.5 24 23.5 24 24C24 24.5 16 28.5 16 32.5V39M32 9V15.5C32 19.5 24 23.5 24 24C24 24.5 32 28.5 32 32.5V39"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M19 35.5H29" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

export function HeroEngravingFallback() {
  return (
    <div className="w-full h-full min-h-[260px] flex flex-col items-center justify-center p-8 bg-parchment-card/60 border border-line rounded-xl text-muted">
      <BookMotif className="w-16 h-16 text-burgundy/70 mb-3" />
      <p className="font-display-serif text-lg text-ink text-center">
        Scholarly Oral Assessment
      </p>
    </div>
  );
}
