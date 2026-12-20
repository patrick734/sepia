"use client";

import { useSearchParams } from "next/navigation";
import { CoinTable } from "@/components/coin-table";
import { NewLaunches } from "@/components/new-launches";
import { TradeTape } from "@/components/trade-tape";

export function Terminal() {
  const q = useSearchParams().get("q") ?? "";
  return (
    <div className="grid gap-2 p-2 xl:h-[calc(100dvh-48px)] xl:grid-cols-[300px_minmax(0,1fr)_340px]">
      <div className="order-2 h-[420px] xl:order-1 xl:h-auto xl:min-h-0 [&>section]:h-full">
        <NewLaunches />
      </div>
      <div className="order-1 h-[560px] xl:order-2 xl:h-auto xl:min-h-0 [&>section]:h-full">
        <CoinTable q={q} />
      </div>
      <div className="order-3 h-[420px] xl:h-auto xl:min-h-0 [&>section]:h-full">
        <TradeTape />
      </div>
    </div>
  );
}
