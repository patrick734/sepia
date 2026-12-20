"use client";

import Link from "next/link";
import { useRef } from "react";
import type { Coin } from "@/lib/api";
import { money } from "@/lib/format";
import { Change } from "./change";
import { CoinAvatar } from "./coin-avatar";
import { ChevronLeft, ChevronRight } from "./icons";

export function TrendingRow({ coins, usd }: { coins: Coin[]; usd: number | null }) {
  const row = useRef<HTMLDivElement>(null);
  const scroll = (dir: number) => row.current?.scrollBy({ left: dir * row.current.clientWidth * 0.8, behavior: "smooth" });
  return (
    <section>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[17px] font-bold">Trending</h2>
        <div className="flex gap-1.5">
          <button className="btn btn-ghost size-8 rounded-full p-0" onClick={() => scroll(-1)} aria-label="Scroll left">
            <ChevronLeft size={14} />
          </button>
          <button className="btn btn-ghost size-8 rounded-full p-0" onClick={() => scroll(1)} aria-label="Scroll right">
            <ChevronRight size={14} />
          </button>
        </div>
      </div>
      <div ref={row} className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:scroll-px-0 sm:px-0">
        {coins.map((c, i) => (
          <Link key={c.token} href={`/coin/${c.token}`} className="group w-[150px] shrink-0 snap-start">
            <div className="aspect-square overflow-hidden rounded-2xl border border-line transition group-hover:border-line-2">
              <CoinAvatar token={c.token} image={c.image} hash={c.imageHash} size="fill" rounded="rounded-none" className="transition duration-300 group-hover:scale-105" />
            </div>
            <div className="mt-2 flex items-baseline gap-1.5 text-[12px]">
              <span className="num text-faint">{i + 1}</span>
              <span className="truncate font-medium">{c.name}</span>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="num text-[15px] font-semibold">{money(c.mcapEth, usd)}</span>
              <Change value={c.change24h} className="text-[11px]" />
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
