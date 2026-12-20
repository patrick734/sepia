"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "./api";

/** ETH/USD from the indexer, refreshed every minute; null when unknown (then amounts show in ETH). */
export function useEthUsd(): number | null {
  const { data } = useQuery({ queryKey: ["eth-usd"], queryFn: api.price, refetchInterval: 60_000, staleTime: 50_000 });
  return data?.usd ?? null;
}
