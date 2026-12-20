"use client";

import { useTheme } from "@/lib/theme";
import { MoonIcon, SunIcon } from "./icons";

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  return (
    <div className="seg" role="group" aria-label="Theme">
      {(["light", "dark"] as const).map((t) => (
        <button key={t} className={`seg-btn grid w-8 place-items-center px-0 ${theme === t ? "seg-on" : ""}`} onClick={() => setTheme(t)} aria-label={`${t} theme`} aria-pressed={theme === t}>
          {t === "light" ? <SunIcon size={14} /> : <MoonIcon size={14} />}
        </button>
      ))}
    </div>
  );
}
