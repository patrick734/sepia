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
export const XLogo = (p: P) => (
  <I {...p}>
    <path d="M4.5 4.5 19.5 19.5M19.5 4.5l-6.2 6.6M10.7 12.9 4.5 19.5" />
  </I>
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
