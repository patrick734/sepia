/** Small line icons, 16px on a 24 grid, drawn in currentColor. */
type P = { size?: number; className?: string };

function I({ size = 16, className, children }: P & { children: React.ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      {children}
    </svg>
  );
}

export const SearchIcon = (p: P) => (
  <I {...p}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m20 20-4.2-4.2" />
  </I>
);
export const PlusIcon = (p: P) => (
  <I {...p}>
    <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
    <path d="M12 8.5v7M8.5 12h7" />
  </I>
);
export const RocketIcon = (p: P) => (
  <I {...p}>
    <path d="M13.5 4.5c3-1.5 5.5-1.5 6-1 .5.5.5 3-1 6l-6 6-4-4 5-7Z" />
    <path d="M9 11 6 10.5l-2.5 2.5 4 1M13 15l.5 3-2.5 2.5-1-4" />
    <circle cx="15.5" cy="8.5" r="1.3" />
  </I>
);
export const ChartIcon = (p: P) => (
  <I {...p}>
    <path d="M4 20h16" />
    <path d="M7 16v-5M12 16V7M17 16v-8" />
  </I>
);
export const CandlesIcon = (p: P) => (
  <I {...p}>
    <path d="M7 4v3M7 15v4M17 6v3M17 17v3M12 3v4M12 13v3" />
    <rect x="5" y="7" width="4" height="8" rx="1" />
    <rect x="10" y="7" width="4" height="6" rx="1" />
    <rect x="15" y="9" width="4" height="8" rx="1" />
  </I>
);
export const FlameIcon = (p: P) => (
  <I {...p}>
    <path d="M12 21c-3.6 0-6.5-2.6-6.5-6.2 0-2.9 1.8-4.8 3.4-6.7.6 1.6 1.5 2.6 2.6 3.1C11.3 7.6 12.6 5 15 3c.2 3 1.4 4.5 2.4 6 .8 1.3 1.1 2.6 1.1 4 0 4.2-2.9 8-6.5 8Z" />
    <path d="M12 21c-1.6 0-2.8-1.2-2.8-2.9 0-1.6 1.2-2.7 2.3-3.9.4 1 1 1.6 1.7 1.9.9.4 1.6 1.2 1.6 2.3 0 1.5-1.2 2.6-2.8 2.6Z" />
  </I>
);
export const WalletIcon = (p: P) => (
  <I {...p}>
    <rect x="3.5" y="6" width="17" height="13" rx="3" />
    <path d="M3.5 9.5h17M15.5 14h2" />
    <path d="M6 6l9-2.5c1-.3 2 .4 2 1.5V6" />
  </I>
);
export const SunIcon = (p: P) => (
  <I {...p}>
    <circle cx="12" cy="12" r="3.8" />
    <path d="M12 3v1.8M12 19.2V21M3 12h1.8M19.2 12H21M5.6 5.6l1.3 1.3M17.1 17.1l1.3 1.3M5.6 18.4l1.3-1.3M17.1 6.9l1.3-1.3" />
  </I>
);
export const MoonIcon = (p: P) => (
  <I {...p}>
    <path d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10Z" />
  </I>
);
export const GridIcon = (p: P) => (
  <I {...p}>
    <rect x="4" y="4" width="6.5" height="6.5" rx="1.5" />
    <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" />
    <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" />
    <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" />
  </I>
);
export const ListIcon = (p: P) => (
  <I {...p}>
    <path d="M9 6.5h11M9 12h11M9 17.5h11" />
    <circle cx="4.75" cy="6.5" r=".9" />
    <circle cx="4.75" cy="12" r=".9" />
    <circle cx="4.75" cy="17.5" r=".9" />
  </I>
);
export const ChevronLeft = (p: P) => (
  <I {...p}>
    <path d="m14.5 6-6 6 6 6" />
  </I>
);
export const ChevronRight = (p: P) => (
  <I {...p}>
    <path d="m9.5 6 6 6-6 6" />
  </I>
);
export const CopyIcon = (p: P) => (
  <I {...p}>
    <rect x="8.5" y="8.5" width="11" height="11" rx="2.5" />
    <path d="M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5" />
  </I>
);
/** The X (Twitter) mark, filled. */
export const XLogo = ({ size = 16, className }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
    <path d="M17.75 3h3.07l-6.71 7.67L22 21h-6.18l-4.84-6.33L5.44 21H2.37l7.18-8.2L2 3h6.33l4.38 5.79L17.75 3Zm-1.08 16.18h1.7L7.4 4.73H5.58l11.09 14.45Z" />
  </svg>
);
export const SendIcon = (p: P) => (
  <I {...p}>
    <path d="M20.5 4 3.5 11l6 2 2 6.5L20.5 4Z" />
    <path d="m9.5 13 5-4" />
  </I>
);
export const GlobeIcon = (p: P) => (
  <I {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M3.5 12h17M12 3.5c2.5 2.5 3.5 5.5 3.5 8.5s-1 6-3.5 8.5c-2.5-2.5-3.5-5.5-3.5-8.5s1-6 3.5-8.5Z" />
  </I>
);
export const ImageIcon = (p: P) => (
  <I {...p}>
    <rect x="3.5" y="4.5" width="17" height="15" rx="3" />
    <circle cx="9" cy="10" r="1.7" />
    <path d="m4 17.5 5-4.5 4 3.5 2.5-2 4.5 3.5" />
  </I>
);
export const ArrowOut = (p: P) => (
  <I {...p}>
    <path d="M8 16 16 8M9.5 8H16v6.5" />
  </I>
);
export const CloseIcon = (p: P) => (
  <I {...p}>
    <path d="M6.5 6.5 17.5 17.5M17.5 6.5l-11 11" />
  </I>
);
export const CheckIcon = (p: P) => (
  <I {...p}>
    <path d="m5.5 12.5 4 4 9-9" />
  </I>
);
export const LockIcon = (p: P) => (
  <I {...p}>
    <rect x="5" y="10.5" width="14" height="10" rx="3" />
    <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
  </I>
);
export const ShieldIcon = (p: P) => (
  <I {...p}>
    <path d="M12 3.5 19 6v5.5c0 4.3-3 7.6-7 9-4-1.4-7-4.7-7-9V6l7-2.5Z" />
    <path d="m9 12 2.2 2.2L15.5 10" />
  </I>
);
export const CoinsIcon = (p: P) => (
  <I {...p}>
    <ellipse cx="9.5" cy="8" rx="5.5" ry="3" />
    <path d="M4 8v4c0 1.7 2.5 3 5.5 3M4 12v4c0 1.7 2.5 3 5.5 3" />
    <ellipse cx="15" cy="14" rx="5" ry="2.7" />
    <path d="M10 14v3.3c0 1.5 2.2 2.7 5 2.7s5-1.2 5-2.7V14" />
  </I>
);
