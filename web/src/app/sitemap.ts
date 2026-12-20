import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/config";

export default function sitemap(): MetadataRoute.Sitemap {
  if (!SITE_URL) return [];
  return ["", "/create", "/analytics", "/docs", "/terms", "/privacy"].map((p) => ({ url: `${SITE_URL}${p}` }));
}
