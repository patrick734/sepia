import { createHash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

/**
 * Coin pictures and links, uploaded from the launch form before the launch transaction.
 *
 * The coin's on-chain `image` field then holds `sepia:<id>`, where id is the SHA-256 of the stored
 * record, so anyone can check that what the site shows is what the creator committed to on chain.
 */

export const URI_PREFIX = "sepia:";
export const MAX_IMAGE_BYTES = 1_000_000;
const KEEP_UNUSED_SECONDS = 2 * 86_400;

export type Links = { x: string | null; telegram: string | null; website: string | null };
export type UploadIn = { image?: unknown; x?: unknown; telegram?: unknown; website?: unknown };

export class UploadError extends Error {}

const MAGIC: [string, (b: Buffer) => boolean][] = [
  ["image/png", (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))],
  ["image/jpeg", (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  ["image/gif", (b) => b.subarray(0, 6).toString("latin1") === "GIF87a" || b.subarray(0, 6).toString("latin1") === "GIF89a"],
  ["image/webp", (b) => b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP"],
];

/** Decodes a data: URL and checks the bytes really are a PNG, JPEG, GIF or WebP (never SVG or HTML). */
function readImage(v: unknown): { mime: string; bytes: Buffer } | null {
  if (v === undefined || v === null || v === "") return null;
  if (typeof v !== "string") throw new UploadError("image must be a data URL");
  const m = v.match(/^data:image\/[a-z+.-]+;base64,([A-Za-z0-9+/=]+)$/);
  if (!m) throw new UploadError("image must be a base64 data URL");
  const bytes = Buffer.from(m[1]!, "base64");
  if (bytes.length === 0) throw new UploadError("image is empty");
  if (bytes.length > MAX_IMAGE_BYTES) throw new UploadError(`image is over ${MAX_IMAGE_BYTES / 1_000_000} MB`);
  const kind = MAGIC.find(([, test]) => test(bytes));
  if (!kind) throw new UploadError("image must be PNG, JPEG, GIF or WebP");
  return { mime: kind[0], bytes };
}

function text(v: unknown, field: string): string | null {
  if (v === undefined || v === null) return null;
  if (typeof v !== "string") throw new UploadError(`${field} must be text`);
  const s = v.trim();
  if (s.length > 200) throw new UploadError(`${field} is too long`);
  return s || null;
}

/** "@name", "name", "x.com/name", "twitter.com/name/status/1" → https://x.com/name[/status/1] */
export function normalizeX(v: unknown): string | null {
  const s = text(v, "X");
  if (!s) return null;
  const rest = s.replace(/^@/, "").replace(/^(https?:\/\/)?(www\.|mobile\.)?(x|twitter)\.com\//i, "");
  const m = rest.match(/^([A-Za-z0-9_]{1,15})(\/status\/\d{1,25})?(?:[/?#].*)?$/);
  if (!m) throw new UploadError("X: use a handle like @name or a link to x.com");
  return `https://x.com/${m[1]}${m[2] ?? ""}`;
}

/** "name", "@name", "t.me/name", "https://t.me/+invite" → https://t.me/... */
export function normalizeTelegram(v: unknown): string | null {
  const s = text(v, "Telegram");
  if (!s) return null;
  const path = s.replace(/^@/, "").replace(/^(https?:\/\/)?(www\.)?(t\.me|telegram\.me)\//i, "").replace(/[?#].*$/, "").replace(/\/$/, "");
  if (!/^(\+[A-Za-z0-9_-]{6,64}|joinchat\/[A-Za-z0-9_-]{6,64}|[A-Za-z][A-Za-z0-9_]{3,31})$/.test(path))
    throw new UploadError("Telegram: use a username or a t.me link");
  return `https://t.me/${path}`;
}

/** Any https:// address (http:// is upgraded). */
export function normalizeWebsite(v: unknown): string | null {
  const s = text(v, "Website");
  if (!s) return null;
  let u: URL;
  try {
    u = new URL(/^[a-z]+:\/\//i.test(s) ? s : `https://${s}`);
  } catch {
    throw new UploadError("Website: not a web address");
  }
  if (u.protocol === "http:") u.protocol = "https:";
  if (u.protocol !== "https:" || !u.hostname.includes(".") || u.username || u.password) throw new UploadError("Website: use an https:// address");
  return u.toString();
}

const sha256 = (b: Buffer | string) => createHash("sha256").update(b).digest("hex");

/** Stores an upload and returns its id and the `sepia:<id>` value to put in the launch. */
export function saveUpload(db: DatabaseSync, body: UploadIn, now: number) {
  const img = readImage(body.image);
  const record = {
    image: img ? sha256(img.bytes) : null,
    x: normalizeX(body.x),
    telegram: normalizeTelegram(body.telegram),
    website: normalizeWebsite(body.website),
  };
  if (!record.image && !record.x && !record.telegram && !record.website) throw new UploadError("nothing to upload");
  const id = sha256(JSON.stringify(record));
  if (img) db.prepare("INSERT OR IGNORE INTO images VALUES (?, ?, ?, ?)").run(record.image, img.mime, img.bytes, now);
  db.prepare("INSERT OR IGNORE INTO uploads VALUES (?, ?, ?, ?, ?, ?)").run(id, record.image, record.x, record.telegram, record.website, now);
  return { id, uri: `${URI_PREFIX}${id}`, ...record };
}

export function getImage(db: DatabaseSync, hash: string) {
  return db.prepare("SELECT mime, bytes FROM images WHERE hash = ?").get(hash) as { mime: string; bytes: Uint8Array } | undefined;
}

/** Forgets uploads no launch ever used, and images nothing points to, after two days. */
export function pruneUploads(db: DatabaseSync, now: number) {
  const before = now - KEEP_UNUSED_SECONDS;
  db.prepare(`DELETE FROM uploads WHERE created_at < ? AND NOT EXISTS (SELECT 1 FROM coins c WHERE c.image = '${URI_PREFIX}' || uploads.id)`).run(before);
  db.prepare("DELETE FROM images WHERE created_at < ? AND NOT EXISTS (SELECT 1 FROM uploads u WHERE u.image = images.hash)").run(before);
}

/** Counts uploads per visitor in a sliding hour. */
export function rateLimiter(perHour: number) {
  const hits = new Map<string, number[]>();
  setInterval(() => {
    const cutoff = Date.now() - 3_600_000;
    for (const [k, v] of hits) {
      const kept = v.filter((t) => t > cutoff);
      if (kept.length) hits.set(k, kept);
      else hits.delete(k);
    }
  }, 600_000).unref();
  return (who: string) => {
    const cutoff = Date.now() - 3_600_000;
    const list = (hits.get(who) ?? []).filter((t) => t > cutoff);
    if (list.length >= perHour) return false;
    list.push(Date.now());
    hits.set(who, list);
    return true;
  };
}
