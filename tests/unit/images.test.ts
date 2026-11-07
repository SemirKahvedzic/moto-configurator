import { describe, expect, it } from "vitest";
import type { Vehicle } from "@/types/vehicle";
import { demoVehicle } from "../fixtures/demo-vehicle";
import { buildDefaultConfiguration } from "@/lib/configurator/defaults";
import { selectOption } from "@/lib/configurator/engine";
import { ensureAvailableCamera, getAvailableCameras, getRecapImages, resolveCameraImage } from "@/lib/configurator/images";
import { sportsBike } from "@/data/vehicles/sports-bike";

const vehicle = demoVehicle;

/** The demo vehicle with one paint-specific photo added to the front camera. */
const vehicleWithVariant: Vehicle = {
  ...vehicle,
  cameras: vehicle.cameras.map((camera) =>
    camera.id === "front-three-quarter"
      ? {
          ...camera,
          variants: [{ id: "front-red", when: { paint: "paint-red" }, imageUrl: "/cars/demo/front-red.jpg" }],
        }
      : camera,
  ),
};

describe("render-set templates", () => {
  const templated: Vehicle = {
    ...vehicle,
    cameras: [
      {
        id: "side",
        name: "Side",
        type: "exterior",
        imageUrl: "/renders/x/paint-white/wheels-classic/side.webp",
        imageTemplate: "/renders/x/{paint}/{wheels}/side.webp",
      },
    ],
  };

  it("builds the image URL from the selected options and marks those groups as reflected", () => {
    let config = buildDefaultConfiguration(templated);
    config = selectOption(templated, config, "paint", "paint-blue").configuration;
    config = selectOption(templated, config, "wheels", "wheels-forged").configuration;
    const resolved = resolveCameraImage(templated, "side", config.selectedOptions);
    expect(resolved.src).toBe("/renders/x/paint-blue/wheels-forged/side.webp");
    expect(resolved.isRepresentative).toBe(false);
    expect(getAvailableCameras(templated, config.selectedOptions).map((c) => c.id)).toEqual(["side"]);
  });

  it("falls back to the base image when a referenced group has no selection", () => {
    const resolved = resolveCameraImage(templated, "side", { paint: "paint-blue" });
    expect(resolved.src).toBe("/renders/x/paint-white/wheels-classic/side.webp");
  });
});

describe("resolveCameraImage", () => {
  it("returns the camera's base image for the default configuration", () => {
    const config = buildDefaultConfiguration(vehicle);
    const resolved = resolveCameraImage(vehicle, "front-three-quarter", config.selectedOptions);
    expect(resolved.src).toBe(vehicle.cameras[0].imageUrl);
    expect(resolved.fallbackSrc).toContain("placeholders");
    expect(resolved.isRepresentative).toBe(false);
    expect(resolved.variant).toBeUndefined();
  });

  it("falls back to the first camera for an unknown camera id", () => {
    const config = buildDefaultConfiguration(vehicle);
    expect(resolveCameraImage(vehicle, "drone", config.selectedOptions).camera.id).toBe(vehicle.cameras[0].id);
  });

  it("flags the preview as representative when a visual option has no photo", () => {
    const config = selectOption(vehicle, buildDefaultConfiguration(vehicle), "paint", "paint-red").configuration;
    const exterior = resolveCameraImage(vehicle, "side", config.selectedOptions);
    expect(exterior.isRepresentative).toBe(true);
    expect(exterior.unreflectedGroupIds).toEqual(["paint"]);
    // Paint does not affect interior cameras.
    const interior = resolveCameraImage(vehicle, "interior-seats", config.selectedOptions);
    expect(interior.isRepresentative).toBe(false);
  });

  it("does not flag non-visual options", () => {
    const config = selectOption(vehicle, buildDefaultConfiguration(vehicle), "audio", "audio-high-end").configuration;
    expect(resolveCameraImage(vehicle, "front-three-quarter", config.selectedOptions).isRepresentative).toBe(false);
  });

  it("offers every camera for the default colours", () => {
    for (const v of [vehicle, sportsBike]) {
      const config = buildDefaultConfiguration(v);
      expect(getAvailableCameras(v, config.selectedOptions).map((c) => c.id)).toEqual(v.cameras.map((c) => c.id));
    }
  });

  it("hides cameras that have no photo of the selected paint and keeps interior cameras", () => {
    // Blue exists for the front and rear-3/4 cameras only.
    const config = selectOption(vehicle, buildDefaultConfiguration(vehicle), "paint", "paint-blue").configuration;
    const ids = getAvailableCameras(vehicle, config.selectedOptions).map((c) => c.id);
    expect(ids).toEqual(["front-three-quarter", "rear-three-quarter", "interior-dashboard", "interior-seats"]);
    // Grey is photographed from every exterior angle.
    const grey = selectOption(vehicle, buildDefaultConfiguration(vehicle), "paint", "paint-grey").configuration;
    expect(getAvailableCameras(vehicle, grey.selectedOptions)).toHaveLength(vehicle.cameras.length);
    // Render-set vehicles never hide cameras.
    const rendered = selectOption(sportsBike, buildDefaultConfiguration(sportsBike), "paint", "paint-ocean-blue").configuration;
    expect(getAvailableCameras(sportsBike, rendered.selectedOptions)).toHaveLength(sportsBike.cameras.length);
  });

  it("does not hide cameras for options without any photos (e.g. wheels)", () => {
    const config = selectOption(vehicle, buildDefaultConfiguration(vehicle), "wheels", "wheels-forged").configuration;
    expect(getAvailableCameras(vehicle, config.selectedOptions)).toHaveLength(vehicle.cameras.length);
  });

  it("moves an unavailable camera to the first available one of the same type", () => {
    // Red exists for the front-3/4 and rear cameras only.
    const config = selectOption(vehicle, buildDefaultConfiguration(vehicle), "paint", "paint-red").configuration;
    expect(ensureAvailableCamera(vehicle, "side", config.selectedOptions)).toBe("front-three-quarter");
    expect(ensureAvailableCamera(vehicle, "rear", config.selectedOptions)).toBe("rear");
    expect(ensureAvailableCamera(vehicle, "interior-dashboard", config.selectedOptions)).toBe("interior-dashboard");
  });

  it("uses a matching variant and clears the representative flag", () => {
    const config = selectOption(vehicleWithVariant, buildDefaultConfiguration(vehicleWithVariant), "paint", "paint-red").configuration;
    const front = resolveCameraImage(vehicleWithVariant, "front-three-quarter", config.selectedOptions);
    expect(front.src).toBe("/cars/demo/front-red.jpg");
    expect(front.variant?.id).toBe("front-red");
    expect(front.isRepresentative).toBe(false);
    // Other cameras have no red variant.
    expect(resolveCameraImage(vehicleWithVariant, "side", config.selectedOptions).isRepresentative).toBe(true);
  });
});

describe("getRecapImages", () => {
  it("returns the render of the exact configuration for the sports bike (exterior only)", () => {
    let config = buildDefaultConfiguration(sportsBike);
    config = selectOption(sportsBike, config, "paint", "paint-ocean-blue").configuration;
    config = selectOption(sportsBike, config, "exhaust-color", "exhaust-black").configuration;
    config = selectOption(sportsBike, config, "seat-material", "seat-alcantara").configuration;
    config = selectOption(sportsBike, config, "seat-color", "seat-tan").configuration;
    const images = getRecapImages(sportsBike, config.selectedOptions);
    expect(images.map((i) => i.camera.type)).toEqual(["exterior"]);
    expect(images[0].src).toBe(
      "/renders/sports-bike/paint-ocean-blue/exhaust-black/exhaust-titanium/seat-alcantara/seat-tan/left.webp",
    );
    expect(images[0].isRepresentative).toBe(false);
  });

  it("yields one image for a vehicle without interior cameras", () => {
    const exteriorOnly: Vehicle = { ...vehicle, cameras: vehicle.cameras.filter((c) => c.type === "exterior") };
    const config = buildDefaultConfiguration(exteriorOnly);
    expect(getRecapImages(exteriorOnly, config.selectedOptions).map((i) => i.camera.type)).toEqual(["exterior"]);
  });
});
