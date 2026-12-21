import type { MetadataRoute } from "next";
import { BUYBURN, SITE_URL } from "@/lib/config";

export default function sitemap(): MetadataRoute.Sitemap {
  if (!SITE_URL) return [];
  const pages = ["", "/create", "/terminal", "/analytics", ...(BUYBURN ? ["/buyback"] : []), "/docs", "/terms", "/privacy"];
  return pages.map((p) => ({ url: `${SITE_URL}${p}` }));
}
