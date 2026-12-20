import { ImageResponse } from "next/og";
import { GlassTile } from "@/lib/brand-mark";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#1a3fae" }}>
        <GlassTile id="apple" size={180} />
      </div>
    ),
    size,
  );
}
