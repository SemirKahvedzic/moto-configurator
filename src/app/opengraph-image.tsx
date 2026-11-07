import { ImageResponse } from "next/og";
import { readFileSync } from "node:fs";
import path from "node:path";
import { listVehicles } from "@/lib/catalog";
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/site";

export const alt = `${SITE_NAME}: configure your motorcycle`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** The brand mark as a data URI (ImageResponse cannot fetch /public at build time). */
const LOGO = `data:image/svg+xml;base64,${readFileSync(path.join(process.cwd(), "public/brand/logo.svg")).toString("base64")}`;

/** Branded Open Graph / Twitter card for the landing page. */
export default function OpenGraphImage() {
  const vehicles = listVehicles();
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          color: "#F3F1EA",
          background: "radial-gradient(90% 70% at 80% 100%, #1c2533 0%, #0b0e14 60%, #090b10 100%)",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse renders plain img only */}
          <img src={LOGO} width={80} height={80} alt="" />
          <div style={{ display: "flex", fontSize: 30, letterSpacing: 8, textTransform: "uppercase", color: "#9a9ca3" }}>
            Configurator
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <div style={{ fontSize: 72, fontWeight: 700, lineHeight: 1.05, letterSpacing: -2 }}>
            Build your motorcycle.
          </div>
          <div style={{ fontSize: 28, color: "#b9bbc2", maxWidth: 980, lineHeight: 1.35 }}>{SITE_DESCRIPTION}</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 24, color: "#5CC8FF" }}>
          <span>{vehicles.length === 1 ? "1 vehicle" : `${vehicles.length} vehicles`}</span>
          <span style={{ color: "#5c5e66" }}>·</span>
          <span style={{ color: "#b9bbc2" }}>{vehicles.map((v) => `${v.manufacturer} ${v.model}`).join("  ·  ")}</span>
        </div>
      </div>
    ),
    size,
  );
}
