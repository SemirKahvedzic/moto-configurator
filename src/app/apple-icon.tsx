import { ImageResponse } from "next/og";
import { readFileSync } from "node:fs";
import path from "node:path";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** The brand mark as a data URI (ImageResponse cannot fetch /public at build time). */
const LOGO = `data:image/svg+xml;base64,${readFileSync(path.join(process.cwd(), "public/brand/logo.svg")).toString("base64")}`;

/** Apple touch icon rendered from the brand mark. */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(160deg, #141820 0%, #090b10 100%)",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse renders plain img only */}
        <img src={LOGO} width={128} height={128} alt="" />
      </div>
    ),
    size,
  );
}
