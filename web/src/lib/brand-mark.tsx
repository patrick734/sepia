/** The inkLaunch mark: a glassy drop of ink lifting off on three launch trails. Original artwork, plain SVG.
 *  No hooks here, so it renders anywhere (client components, server components, next/og images).
 *  `id` must be unique on the page: gradients are looked up by id. */

const DROP = "M12 1.2c3 3.7 5.8 7 5.8 10.1a5.8 5.8 0 0 1-11.6 0c0-3.1 2.8-6.4 5.8-10.1Z";
const SHINE = "M10.6 4.6C9 6.7 7.7 8.7 7.7 10.6c0 .9.3 1.7.8 2.3.3-2.7 1.2-5.3 2.1-8.3Z";
const TRAIL = "M12 19.6v3.2";
const SIDE_TRAILS = "M8.8 19.2v1.6M15.2 19.2v1.6";

export function GlassMark({ id, size }: { id: string; size: number }) {
  const g = (n: string) => `${id}-${n}`;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden style={{ flexShrink: 0 }}>
      <defs>
        <linearGradient id={g("fill")} x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor="#a9c8ff" />
          <stop offset="0.45" stopColor="#4d8bff" />
          <stop offset="1" stopColor="#1f4fd1" />
        </linearGradient>
        <linearGradient id={g("shine")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.85" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={g("rim")} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.7" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0.1" />
          <stop offset="1" stopColor="#fff" stopOpacity="0.35" />
        </linearGradient>
        <linearGradient id={g("trail")} gradientUnits="userSpaceOnUse" x1="0" y1="19" x2="0" y2="23">
          <stop offset="0" stopColor="#7aa8ff" />
          <stop offset="1" stopColor="#4d8bff" stopOpacity="0.3" />
        </linearGradient>
      </defs>
      <path d={DROP} fill={`url(#${g("fill")})`} />
      <path d={DROP} fill="none" stroke={`url(#${g("rim")})`} strokeWidth={size < 40 ? 0.6 : 0.45} />
      <path d={SHINE} fill={`url(#${g("shine")})`} />
      {size >= 40 && <ellipse cx="14.2" cy="14.4" rx="1.5" ry="0.8" transform="rotate(-35 14.2 14.4)" fill="#fff" opacity="0.22" />}
      <path d={TRAIL} stroke={`url(#${g("trail")})`} strokeWidth="2.2" strokeLinecap="round" />
      <path d={SIDE_TRAILS} stroke={`url(#${g("trail")})`} strokeWidth="2.2" strokeLinecap="round" opacity="0.6" />
    </svg>
  );
}

/** The app-icon version: glass tile in the accent blue with a frosted white drop. */
export function GlassTile({ id, size }: { id: string; size: number }) {
  const g = (n: string) => `${id}-${n}`;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <defs>
        <radialGradient id={g("tile")} cx="0.3" cy="0.15" r="1.1">
          <stop offset="0" stopColor="#7fa9ff" />
          <stop offset="0.55" stopColor="#3b73f0" />
          <stop offset="1" stopColor="#1a3fae" />
        </radialGradient>
        <linearGradient id={g("rim")} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.7" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0.1" />
          <stop offset="1" stopColor="#fff" stopOpacity="0.35" />
        </linearGradient>
        <linearGradient id={g("drop")} x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.98" />
          <stop offset="1" stopColor="#fff" stopOpacity="0.6" />
        </linearGradient>
      </defs>
      <rect width="24" height="24" rx="6" fill={`url(#${g("tile")})`} />
      <rect x="0.25" y="0.25" width="23.5" height="23.5" rx="5.8" fill="none" stroke={`url(#${g("rim")})`} strokeWidth="0.4" />
      <path d="M0 6a6 6 0 0 1 6-6h12a6 6 0 0 1 6 6v3.2C17 11 7 11 0 8.5Z" fill="#fff" opacity="0.1" />
      <g transform="translate(2.9 2.6) scale(.76)">
        <path d={DROP} fill={`url(#${g("drop")})`} />
        <path d={TRAIL} stroke="#fff" strokeWidth="2.4" strokeLinecap="round" opacity="0.85" />
        <path d={SIDE_TRAILS} stroke="#fff" strokeWidth="2.4" strokeLinecap="round" opacity="0.5" />
      </g>
    </svg>
  );
}

/** Splits a camel-cased name ("inkLaunch") so the second half takes the accent colour; other names show as they are. */
export function splitName(name: string): [string, string] {
  const i = name.slice(1).search(/[A-Z]/);
  return i < 0 ? [name, ""] : [name.slice(0, i + 1), name.slice(i + 1)];
}
