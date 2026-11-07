"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { getBackdrop } from "@/lib/configurator/backdrops";
import { useSearchParams } from "next/navigation";
import { getVehicle } from "@/lib/catalog";
import { buildDefaultConfiguration } from "@/lib/configurator/defaults";
import { sanitizeConfiguration } from "@/lib/configurator/engine";

const VehicleModelViewer = dynamic(() => import("@/components/configurator/VehicleModelViewer").then((m) => m.VehicleModelViewer), {
  ssr: false,
});

export function RenderTool() {
  const params = useSearchParams();
  const vehicleId = params.get("vehicle") ?? "";
  const cameraId = params.get("camera") ?? "";
  const width = Number(params.get("w") ?? 1600);
  const height = Number(params.get("h") ?? 900);
  const catalogVehicle = getVehicle(vehicleId);
  // Debug aid: render an alternative GLB (e.g. a highlight build from scripts/fbx-to-glb.py) with the same vehicle definition.
  const modelOverride = params.get("model");
  const backdrop = params.get("backdrop") ? getBackdrop(params.get("backdrop")) : undefined;
  const vehicle = useMemo(
    () =>
      catalogVehicle?.model3d && modelOverride
        ? { ...catalogVehicle, model3d: { ...catalogVehicle.model3d, url: modelOverride } }
        : catalogVehicle,
    [catalogVehicle, modelOverride],
  );
  // Readiness is tracked per request (search params): the render script navigates client-side between
  // frames so the GLB stays cached, and must not read a stale "ready" from the previous frame.
  const requestKey = params.toString();
  const [readyFor, setReadyFor] = useState<string | null>(null);
  const ready = readyFor === requestKey;

  // Transparent page so element screenshots keep the alpha channel.
  useEffect(() => {
    const previous = [document.documentElement.style.background, document.body.style.background];
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";
    return () => {
      document.documentElement.style.background = previous[0];
      document.body.style.background = previous[1];
    };
  }, []);

  const selections = useMemo(() => {
    if (!vehicle) return {};
    const overrides: Record<string, string> = {};
    params.forEach((value, key) => {
      if (!["vehicle", "camera", "w", "h", "model", "backdrop", "layer"].includes(key)) overrides[key] = value;
    });
    const base = buildDefaultConfiguration(vehicle);
    return sanitizeConfiguration(vehicle, { ...base, selectedOptions: { ...base.selectedOptions, ...overrides } }).configuration
      .selectedOptions;
  }, [vehicle, params]);

  if (!vehicle || !vehicle.model3d) {
    return <p className="p-6 text-sm">Unknown vehicle or no 3D model: {vehicleId}</p>;
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-transparent">
      <div
        data-testid="render-stage"
        data-ready={ready ? "true" : "false"}
        data-request={requestKey}
        style={{ width, height }}
        className="relative overflow-hidden bg-transparent"
      >
        <VehicleModelViewer
          vehicle={vehicle}
          selections={selections}
          cameraId={cameraId}
          interactive={false}
          onReady={() => setReadyFor(requestKey)}
          // `backdrop=<id>` renders the car in that showroom; with `layer=car` only the car with its shadow and
          // floor reflection on a transparent background (the photographs' car layer over the showroom photo).
          backdrop={backdrop}
          carLayer={params.get("layer") === "car"}
          className="h-full w-full"
        />
      </div>
    </main>
  );
}
