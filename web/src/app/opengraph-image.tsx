import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { chain, SITE_NAME } from "@/lib/config";
import { GlassMark } from "@/lib/brand-mark";
import { BG, BRAND_BLUE, NameArt } from "./brand-art";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = `${SITE_NAME}: launch coins on ${chain.name}`;

const font = (file: string) => readFile(join(process.cwd(), "node_modules/geist/dist/fonts/geist-sans", file));

export default async function OpenGraphImage() {
  const [regular, bold] = await Promise.all([font("Geist-Regular.ttf"), font("Geist-Bold.ttf")]);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 80, background: BG, fontFamily: "Geist" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
          <GlassMark id="og" size={84} />
          <NameArt fontSize={64} />
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
          <div style={{ display: "flex", fontSize: 76, fontWeight: 700, color: "#f4f4f5", letterSpacing: "-0.03em", lineHeight: 1.05 }}>
            Launch a coin on {chain.name}.
          </div>
          <div style={{ display: "flex", fontSize: 34, color: "#a1a1aa" }}>
            Straight into a Uniswap v4 pool. Liquidity locked for good. Creator fees in ETH.
          </div>
        </div>
        <div style={{ display: "flex", height: 8, width: 160, borderRadius: 4, background: BRAND_BLUE }} />
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Geist", data: regular, weight: 400, style: "normal" },
        { name: "Geist", data: bold, weight: 700, style: "normal" },
      ],
    },
  );
}
