/** Two linked checkmarks: one for me, one for my friend. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      <g fill="none" strokeWidth="13" strokeLinecap="round" strokeLinejoin="round">
        <path d="M15 51 30 66 62 30" stroke="#5B67FF" />
        {/* A gap in the background colour, so the second mark lies over the first. */}
        <path d="M40 54 52 66 84 30" stroke="var(--page)" strokeWidth="20" />
        <path d="M40 54 52 66 84 30" stroke="#E54D6B" />
      </g>
    </svg>
  );
}
