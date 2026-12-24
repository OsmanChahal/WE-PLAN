/** The curved lines and dots behind cards. Purely decorative. */
export function Pattern({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 300 300"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 size-full ${className ?? ''}`}
    >
      <circle cx="235" cy="285" r="105" fill="currentColor" opacity=".55" />
      <g fill="none" stroke="currentColor" strokeWidth="5">
        <path d="M-10 250C40 190 60 210 90 150S60 40 110-10" />
        <path d="M170-10c10 60-30 80-10 130s90 50 80 110-50 60-60 90" />
        <path d="M260-10c-10 50 30 70 20 120" />
        <circle cx="48" cy="22" r="9" />
        <circle cx="148" cy="42" r="9" />
        <circle cx="282" cy="160" r="9" />
        <circle cx="52" cy="284" r="9" />
      </g>
      <g fill="currentColor">
        <circle cx="90" cy="150" r="9" />
        <circle cx="160" cy="120" r="9" />
        <circle cx="16" cy="222" r="9" />
      </g>
    </svg>
  );
}
