/** Sepia's mark: a single drop of ink, drawn as three stacked arcs. */
export function Logo({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path d="M12 2.5c3.6 4.6 7 8.6 7 12.3A7 7 0 0 1 5 14.8c0-3.7 3.4-7.7 7-12.3Z" fill="#d6a46a" />
      <path d="M8.6 15.4a3.6 3.6 0 0 0 3.4 3.3" stroke="#1a1108" strokeWidth="1.6" strokeLinecap="round" fill="none" />
    </svg>
  );
}
