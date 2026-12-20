import { API_URL, IPFS_GATEWAY } from "./config";

/** A coin image URL the browser can load: an uploaded picture, https as is, ipfs:// through the gateway; anything else refused. */
export function imageSrc(url: string, hash?: string | null): string | null {
  if (hash && /^[0-9a-f]{64}$/.test(hash)) return `${API_URL}/img/${hash}`;
  const u = url.trim();
  if (u.startsWith("ipfs://")) return IPFS_GATEWAY + u.slice("ipfs://".length).replace(/^ipfs\//, "");
  if (/^https:\/\/[^\s"'<>]+$/.test(u)) return u;
  return null;
}

/** Shrinks a picked file to a square WebP (centre crop) so uploads stay small. */
export async function squareImage(file: File, size = 512): Promise<string> {
  if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) throw new Error("Pick a PNG, JPEG, WebP or GIF");
  if (file.size > 15_000_000) throw new Error("That file is over 15 MB");
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = Math.min(size, side);
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const q of [0.9, 0.8, 0.65, 0.5]) {
    const url = canvas.toDataURL("image/webp", q);
    if (url.length < 900_000) return url;
  }
  throw new Error("Couldn’t make that picture small enough");
}
