import type { Metadata } from "next";
import { Suspense } from "react";
import { RenderTool } from "./RenderTool";

export const metadata: Metadata = {
  title: "Render tool",
  robots: { index: false, follow: false },
};

/**
 * Internal tool used by scripts/render-model-set.py: renders a vehicle's 3D
 * model for one configuration and camera preset so it can be captured as an
 * image. Query: ?vehicle=<id>&camera=<cameraId>&<groupId>=<optionId>…
 */
export default function RenderToolPage() {
  return (
    <Suspense fallback={null}>
      <RenderTool />
    </Suspense>
  );
}
