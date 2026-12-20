"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { CoinCard } from "@/components/coin-card";
import { CoinTable } from "@/components/coin-table";
import { Footer } from "@/components/footer";
import { CloseIcon, GridIcon, ListIcon } from "@/components/icons";
import { TrendingRow } from "@/components/trending-row";
import { api, type Sort } from "@/lib/api";
import { SITE_NAME } from "@/lib/config";
import { useNow } from "@/lib/use-feed";
import { useEthUsd } from "@/lib/use-usd";

const TABS: { key: Sort; label: string }[] = [
  { key: "mcap", label: "Market cap" },
  { key: "volume", label: "Volume" },
  { key: "new", label: "New" },
  { key: "active", label: "Active" },
];
const VIEW_KEY = "launches-view";

export function Launches() {
  const q = useSearchParams().get("q") ?? "";
  const router = useRouter();
  const usd = useEthUsd();
  const now = useNow(1000);
  const [sort, setSort] = useState<Sort>("mcap");
  const [view, setView] = useState<"grid" | "list">("grid");

  useEffect(() => {
    try {
      if (localStorage.getItem(VIEW_KEY) === "list") setView("list");
    } catch {}
  }, []);
  const pickView = (v: "grid" | "list") => {
    setView(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {}
  };

  const trending = useQuery({ queryKey: ["coins", "trending", ""], queryFn: () => api.coins("trending", { limit: 16 }), refetchInterval: 20_000 });
  const list = useQuery({ queryKey: ["coins", sort, q], queryFn: () => api.coins(sort, { q, limit: 60 }), refetchInterval: 15_000 });
  const hot = trending.data?.filter((c) => c.trades > 0) ?? [];

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-[28px] font-bold leading-none sm:text-[32px]">Launches</h1>
        <Link href="/create" className="btn btn-brand">
          Launch a coin
        </Link>
      </div>

      {!q && hot.length >= 3 && <TrendingRow coins={hot} usd={usd} />}

      <section>
        <div className="mb-4 flex items-end justify-between gap-3 border-b border-line">
          <div className="no-scrollbar flex gap-5 overflow-x-auto">
            {TABS.map((t) => (
              <button key={t.key} className={`tab shrink-0 ${sort === t.key ? "tab-on" : ""}`} onClick={() => setSort(t.key)}>
                {t.label}
              </button>
            ))}
          </div>
          <div className="seg mb-2 shrink-0">
            <button className={`seg-btn grid w-8 place-items-center px-0 ${view === "grid" ? "seg-on" : ""}`} onClick={() => pickView("grid")} aria-label="Grid view">
              <GridIcon size={14} />
            </button>
            <button className={`seg-btn grid w-8 place-items-center px-0 ${view === "list" ? "seg-on" : ""}`} onClick={() => pickView("list")} aria-label="List view">
              <ListIcon size={14} />
            </button>
          </div>
        </div>

        {q && (
          <div className="mb-4 flex items-center gap-2 text-muted">
            Results for “{q}”
            <button className="btn btn-soft h-7 rounded-full px-2.5 text-[12px]" onClick={() => router.push("/")}>
              <CloseIcon size={12} /> Clear
            </button>
          </div>
        )}

        {list.error && <p className="card p-5 text-down">Can’t reach the indexer: {(list.error as Error).message}</p>}
        {list.isLoading && <SkeletonGrid />}
        {list.data && list.data.length === 0 && (
          <div className="card flex flex-col items-center gap-3 px-6 py-16 text-center">
            <p className="text-[15px] font-semibold">{q ? "No coins match that search." : `Nothing launched on ${SITE_NAME} yet.`}</p>
            {!q && <p className="max-w-sm text-muted">The first coin gets the whole board to itself. It takes one transaction.</p>}
            {!q && (
              <Link href="/create" className="btn btn-brand mt-1">
                Launch the first coin
              </Link>
            )}
          </div>
        )}
        {list.data && list.data.length > 0 &&
          (view === "grid" ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {list.data.map((c) => (
                <CoinCard key={c.token} c={c} usd={usd} now={now} />
              ))}
            </div>
          ) : (
            <CoinTable coins={list.data} usd={usd} now={now} />
          ))}
      </section>
      <Footer />
    </div>
  );
}

function SkeletonGrid() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="card h-[214px] animate-pulse" />
      ))}
    </div>
  );
}
