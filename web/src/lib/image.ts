import { IPFS_GATEWAY } from "./config";

/** A coin image URL the browser can load: https as is, ipfs:// through the gateway, anything else refused. */
export function imageSrc(url: string): string | null {
  const u = url.trim();
  if (u.startsWith("ipfs://")) return IPFS_GATEWAY + u.slice("ipfs://".length).replace(/^ipfs\//, "");
  if (/^https:\/\/[^\s"'<>]+$/.test(u)) return u;
  return null;
}
