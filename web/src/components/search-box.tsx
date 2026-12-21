"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { chain, SITE_NAME } from "@/lib/config";
import { money } from "@/lib/format";
import { useEthUsd } from "@/lib/use-usd";
import { CoinAvatar } from "./coin-avatar";
import { SearchIcon } from "./icons";

/** Search by name, ticker or address. "/" focuses it from anywhere. */
export function SearchBox({ onDone }: { onDone?: () => void }) {
  const router = useRouter();
  const usd = useEthUsd();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const term = q.trim();

  const { data } = useQuery({ queryKey: ["search", term], enabled: term.length > 0, queryFn: () => api.coins("mcap", { q: term, limit: 6 }) });

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(t.tagName) && !t.isContentEditable) {
        e.preventDefault();
        input.current?.focus();
      }
      if (e.key === "Escape") input.current?.blur();
    };
    const click = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("keydown", key);
    document.addEventListener("mousedown", click);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("mousedown", click);
    };
  }, []);

  const done = () => {
    setOpen(false);
    setQ("");
    input.current?.blur();
    onDone?.();
  };

  return (
    <div ref={box} className="relative">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (/^0x[0-9a-fA-F]{40}$/.test(term)) router.push(`/coin/${term.toLowerCase()}`);
          else if (data?.[0]) router.push(`/coin/${data[0].token}`);
          else router.push(`/terminal?q=${encodeURIComponent(term)}`);
          done();
        }}
        className="flex h-9 items-center gap-2 rounded-xl border border-line bg-panel-2 px-3 text-muted focus-within:border-brand/60"
      >
        <SearchIcon size={14} />
        <input
          ref={input}
          value={q}
          onChange={(e) => (setQ(e.target.value), setOpen(true))}
          onFocus={() => setOpen(true)}
          placeholder="Search"
          className="min-w-0 flex-1 bg-transparent text-[13px] text-text placeholder:text-muted"
        />
        <kbd className="hidden rounded-md border border-line-2 px-1.5 text-[10px] text-faint lg:inline">/</kbd>
      </form>
      {open && term && (
        <div className="menu top-full left-0 mt-2 w-full min-w-64 py-1.5">
          {data?.map((c) => (
            <Link key={c.token} href={`/coin/${c.token}`} onClick={done} className="menu-item">
              <CoinAvatar token={c.token} image={c.image} hash={c.imageHash} size={26} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{c.name}</span>
                <span className="block text-[11px] text-muted">{c.symbol}</span>
              </span>
              <span className="num text-[12px] text-muted">{money(c.mcapEth, usd)}</span>
            </Link>
          ))}
          {data?.length === 0 && <p className="px-3 py-2 text-muted">No {SITE_NAME} coins match “{term}”.</p>}
          <Link href={`/terminal?q=${encodeURIComponent(term)}`} onClick={done} className="menu-item text-[12px] text-muted">
            <SearchIcon size={14} />
            Search all {chain.name} coins in the Terminal →
          </Link>
        </div>
      )}
    </div>
  );
}
