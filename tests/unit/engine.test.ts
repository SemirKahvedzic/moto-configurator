import { describe, expect, it } from "vitest";
import { demoVehicle } from "../fixtures/demo-vehicle";
import { buildDefaultConfiguration } from "@/lib/configurator/defaults";
import {
  deselectOption,
  sanitizeConfiguration,
  selectOption,
  setCamera,
  toggleOption,
} from "@/lib/configurator/engine";
import { getOptionConstraints } from "@/lib/configurator/compatibility";

const vehicle = demoVehicle;
const base = () => buildDefaultConfiguration(vehicle);

describe("selectOption", () => {
  it("replaces the selection of a single-select group", () => {
    const { configuration, adjustments, error } = selectOption(vehicle, base(), "paint", "paint-red");
    expect(error).toBeUndefined();
    expect(configuration.selectedOptions.paint).toBe("paint-red");
    expect(adjustments).toEqual([]);
  });

  it("adds to the selection of a multiple-select group and keeps order", () => {
    let config = base();
    config = selectOption(vehicle, config, "safety", "safety-night").configuration;
    config = selectOption(vehicle, config, "safety", "safety-lane").configuration;
    expect(config.selectedOptions.safety).toEqual(["safety-night", "safety-lane"]);
  });

  it("does not mutate the input configuration", () => {
    const original = base();
    const snapshot = JSON.stringify(original);
    selectOption(vehicle, original, "wheels", "wheels-forged");
    expect(JSON.stringify(original)).toBe(snapshot);
  });

  it("rejects unknown groups and options without changing the configuration", () => {
    const original = base();
    const unknownGroup = selectOption(vehicle, original, "spoilers", "big");
    expect(unknownGroup.error).toMatch(/Unknown option group/);
    expect(unknownGroup.configuration).toBe(original);

    const unknownOption = selectOption(vehicle, original, "paint", "paint-gold");
    expect(unknownOption.error).toMatch(/does not exist/);
    expect(unknownOption.configuration).toBe(original);
  });

  it("is a no-op when re-selecting the already selected single option", () => {
    const original = base();
    const result = selectOption(vehicle, original, "paint", "paint-white");
    expect(result.configuration).toBe(original);
  });
});

describe("compatibility rules", () => {
  it("auto-selects a required option (performance package -> sport exhaust)", () => {
    const { configuration, adjustments } = selectOption(vehicle, base(), "performance-package", "perf-package");
    expect(configuration.selectedOptions["performance-package"]).toBe("perf-package");
    expect(configuration.selectedOptions.exhaust).toBe("exhaust-sport");
    expect(adjustments.some((a) => a.type === "auto-selected" && a.optionId === "exhaust-sport")).toBe(true);
  });

  it("removes the dependent option when its requirement is replaced by the user", () => {
    let config = selectOption(vehicle, base(), "performance-package", "perf-package").configuration;
    const result = selectOption(vehicle, config, "exhaust", "exhaust-standard");
    config = result.configuration;
    expect(config.selectedOptions.exhaust).toBe("exhaust-standard");
    expect(config.selectedOptions["performance-package"]).toBeUndefined();
    expect(result.adjustments.some((a) => a.type === "auto-deselected" && a.optionId === "perf-package")).toBe(true);
  });

  it("resolves an exclusion by replacing the conflicting required option (ceramic brakes vs classic wheels)", () => {
    const { configuration, adjustments } = selectOption(vehicle, base(), "brakes", "brakes-ceramic");
    expect(configuration.selectedOptions.brakes).toBe("brakes-ceramic");
    expect(configuration.selectedOptions.wheels).not.toBe("wheels-classic");
    expect(configuration.selectedOptions.wheels).toBe("wheels-sport");
    expect(adjustments.map((a) => a.optionId)).toContain("wheels-classic");
  });

  it("keeps the user's latest choice when it conflicts with an earlier one", () => {
    const withCeramic = selectOption(vehicle, base(), "brakes", "brakes-ceramic").configuration;
    const { configuration } = selectOption(vehicle, withCeramic, "wheels", "wheels-classic");
    expect(configuration.selectedOptions.wheels).toBe("wheels-classic");
    expect(configuration.selectedOptions.brakes).toBe("brakes-steel");
  });

  it("falls back to the group default for the excluded required option (alcantara vs classic stitching)", () => {
    const withStitch = selectOption(vehicle, base(), "stitching", "stitch-classic").configuration;
    const { configuration } = selectOption(vehicle, withStitch, "interior-material", "mat-alcantara");
    expect(configuration.selectedOptions["interior-material"]).toBe("mat-alcantara");
    expect(configuration.selectedOptions.stitching).toBe("stitch-tone");
  });

  it("describes constraints for tooltips", () => {
    expect(getOptionConstraints(vehicle, "perf-package")).toEqual(["Requires Sport Exhaust"]);
    expect(getOptionConstraints(vehicle, "wheels-classic")).toEqual(["Not available with Ceramic Composite Brakes"]);
    expect(getOptionConstraints(vehicle, "paint-red")).toEqual([]);
  });
});

describe("deselectOption / toggleOption", () => {
  it("removes an option from a multiple-select group", () => {
    let config = selectOption(vehicle, base(), "accessories", "acc-cover").configuration;
    config = selectOption(vehicle, config, "accessories", "acc-travel").configuration;
    const { configuration } = deselectOption(vehicle, config, "accessories", "acc-cover");
    expect(configuration.selectedOptions.accessories).toEqual(["acc-travel"]);
  });

  it("clears an optional single-select group", () => {
    const config = selectOption(vehicle, base(), "paint-protection", "ppf-full").configuration;
    const { configuration } = deselectOption(vehicle, config, "paint-protection", "ppf-full");
    expect(configuration.selectedOptions["paint-protection"]).toBeUndefined();
  });

  it("refuses to empty a required single-select group", () => {
    const original = base();
    const result = deselectOption(vehicle, original, "paint", "paint-white");
    expect(result.error).toBeDefined();
    expect(result.configuration).toBe(original);
  });

  it("toggles a package on and off", () => {
    const on = toggleOption(vehicle, base(), "carbon-package", "carbon-exterior-package");
    expect(on.configuration.selectedOptions["carbon-package"]).toBe("carbon-exterior-package");
    expect(on.configuration.selectedOptions["exterior-trim"]).toBe("trim-carbon");
    const off = toggleOption(vehicle, on.configuration, "carbon-package", "carbon-exterior-package");
    expect(off.configuration.selectedOptions["carbon-package"]).toBeUndefined();
    // Trim stays as carbon: the user may still want it.
    expect(off.configuration.selectedOptions["exterior-trim"]).toBe("trim-carbon");
  });
});

describe("setCamera", () => {
  it("switches to a known camera and ignores unknown ones", () => {
    const config = base();
    expect(setCamera(vehicle, config, "interior-seats").selectedCameraId).toBe("interior-seats");
    expect(setCamera(vehicle, config, "drone").selectedCameraId).toBe(config.selectedCameraId);
  });
});

describe("sanitizeConfiguration", () => {
  it("drops unknown groups and options and restores required defaults", () => {
    const { configuration, dropped } = sanitizeConfiguration(vehicle, {
      version: 1,
      vehicleId: "demo-coupe",
      selectedCameraId: "nope",
      selectedOptions: {
        paint: "paint-gold",
        wheels: "wheels-forged",
        safety: ["safety-lane", "safety-laser"],
        spoilers: "big",
      },
    });
    expect(configuration.selectedOptions.paint).toBe("paint-white");
    expect(configuration.selectedOptions.wheels).toBe("wheels-forged");
    expect(configuration.selectedOptions.safety).toEqual(["safety-lane"]);
    expect(configuration.selectedOptions.spoilers).toBeUndefined();
    expect(configuration.selectedCameraId).toBe(vehicle.cameras[0].id);
    expect(dropped).toEqual(expect.arrayContaining(["paint-gold", "safety-laser", "spoilers"]));
  });

  it("applies rules to loaded data", () => {
    const { configuration } = sanitizeConfiguration(vehicle, {
      selectedOptions: { brakes: "brakes-ceramic", wheels: "wheels-classic" },
    });
    expect(configuration.selectedOptions.brakes).toBe("brakes-ceramic");
    expect(configuration.selectedOptions.wheels).toBe("wheels-sport");
  });

  it("produces the default configuration from empty input", () => {
    const { configuration } = sanitizeConfiguration(vehicle, null);
    expect(configuration).toEqual(base());
  });
});
