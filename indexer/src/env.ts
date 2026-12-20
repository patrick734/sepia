import { z } from "zod";

const addr = z.string().regex(/^0x[0-9a-fA-F]{40}$/, "must be a 0x address");

const schema = z.object({
  RPC_URL: z.string().min(1).transform((s) => s.split(",").map((u) => u.trim()).filter(Boolean)),
  CHAIN_ID: z.coerce.number().int().positive().default(57073),
  LAUNCHPAD: addr.transform((a) => a as `0x${string}`),
  START_BLOCK: z.coerce.bigint(),
  CONFIRMATIONS: z.coerce.bigint().default(2n),
  BATCH_BLOCKS: z.coerce.bigint().default(2000n),
  POLL_MS: z.coerce.number().int().min(200).default(1500),
  DB_PATH: z.string().default("./data/sepia.db"),
  HOST: z.string().default("127.0.0.1"),
  PORT: z.coerce.number().int().default(8787),
  CORS_ORIGINS: z.string().default("http://localhost:3000").transform((s) => s.split(",").map((o) => o.trim())),
  // Where the ETH/USD price shown next to ETH amounts comes from ("off" shows ETH only)
  ETH_USD: z.enum(["coinbase", "kraken", "off"]).default("coinbase"),
  // Coin images and links people can upload, per visitor per hour
  UPLOADS_PER_HOUR: z.coerce.number().int().min(0).default(30),
  // Coins to leave out of every list and page (comma-separated token addresses), e.g. after a takedown request
  HIDE_TOKENS: z
    .string()
    .default("")
    .transform((s) => s.split(",").map((a) => a.trim().toLowerCase()).filter(Boolean))
    .refine((l) => l.every((a) => /^0x[0-9a-f]{40}$/.test(a)), "must be comma-separated 0x addresses"),
});

export type Env = z.infer<typeof schema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`);
    throw new Error(`Bad indexer settings (see .env.example):\n${lines.join("\n")}`);
  }
  return parsed.data;
}
