import type { Env } from "./env.ts";
import { image } from "./market.ts";

const HIT_MS = 12 * 3_600_000;
const MISS_MS = 3 * 3_600_000;
const MAX_KNOWN = 20_000;
const MAX_QUEUE = 300;
const AT_ONCE = 2;

/**
 * Coin pictures from the chain's Blockscout explorer, for coins GeckoTerminal has none for. Lookups run in
 * the background a couple at a time and are remembered, so a coin missing its picture gets it on a later refresh.
 */
export function startIcons(env: Env, fetcher: typeof fetch = fetch) {
  const known = new Map<string, { icon: string | null; at: number }>();
  const queue: string[] = [];
  const queued = new Set<string>();
  let running = 0;

  async function lookup(token: string) {
    let icon: string | null = null;
    try {
      const res = await fetcher(`${env.EXPLORER_API_URL}/api/v2/tokens/${token}`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8_000) });
      if (res.ok) icon = image(((await res.json()) as { icon_url?: unknown })?.icon_url);
      else if (res.status !== 404) throw new Error(`HTTP ${res.status}`);
    } catch {
      // Try again sooner than a real "no picture"
      known.set(token, { icon: null, at: Date.now() - MISS_MS + 600_000 });
      return;
    }
    known.set(token, { icon, at: Date.now() });
    if (known.size > MAX_KNOWN) known.delete(known.keys().next().value!);
  }

  function pump() {
    while (running < AT_ONCE && queue.length) {
      const token = queue.shift()!;
      running++;
      void lookup(token).finally(() => {
        running--;
        queued.delete(token);
        pump();
      });
    }
  }

  return {
    /** The explorer's picture for a coin if known; otherwise null now, and it is looked up for next time. */
    get(token: string): string | null {
      if (!env.EXPLORER_API_URL) return null;
      const k = known.get(token);
      if (k && Date.now() - k.at < (k.icon ? HIT_MS : MISS_MS)) return k.icon;
      if (!queued.has(token) && queue.length < MAX_QUEUE) {
        queued.add(token);
        queue.push(token);
        pump();
      }
      return k?.icon ?? null;
    },
  };
}

export type Icons = ReturnType<typeof startIcons>;
