"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api, type Coin, type Trade } from "./api";

/**
 * Listens to the indexer's live stream and folds new trades and launches into the cached queries,
 * so lists update without polling. Returns whether the stream is connected.
 */
export function useLiveFeed() {
  const qc = useQueryClient();
  const [live, setLive] = useState(false);

  useEffect(() => {
    const es = new EventSource(api.eventsUrl());
    es.onopen = () => setLive(true);
    es.onerror = () => setLive(false);

    es.addEventListener("trade", (e) => {
      const t = JSON.parse((e as MessageEvent).data) as Trade;
      qc.setQueryData<Trade[]>(["trades"], (old) => (old ? [t, ...old.filter((x) => x.id !== t.id)].slice(0, 80) : old));
      qc.setQueryData<Trade[]>(["coin-trades", t.token], (old) =>
        old ? [t, ...old.filter((x) => x.id !== t.id)].slice(0, 120) : old,
      );
      qc.invalidateQueries({ queryKey: ["coin", t.token] });
      qc.invalidateQueries({ queryKey: ["candles", t.token] });
      qc.invalidateQueries({ queryKey: ["coins"] });
    });
    es.addEventListener("launch", (e) => {
      const c = JSON.parse((e as MessageEvent).data) as Coin;
      qc.setQueryData<Coin[]>(["coins", "new", ""], (old) => (old ? [c, ...old.filter((x) => x.token !== c.token)] : old));
      qc.invalidateQueries({ queryKey: ["coins"] });
    });
    return () => es.close();
  }, [qc]);

  return live;
}

/** Re-renders every `ms` so "12s ago" labels stay current. */
export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now() / 1000);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() / 1000), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}
