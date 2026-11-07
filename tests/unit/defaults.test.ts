import { describe, expect, it } from "vitest";
import { demoVehicle } from "../fixtures/demo-vehicle";
import { buildDefaultConfiguration } from "@/lib/configurator/defaults";
import { applyRules } from "@/lib/configurator/compatibility";
import { findOption } from "@/lib/configurator/lookup";

describe("default configuration", () => {
  const config = buildDefaultConfiguration(demoVehicle);

  it("targets the vehicle and its first camera", () => {
    expect(config.version).toBe(1);
    expect(config.vehicleId).toBe("demo-coupe");
    expect(config.selectedCameraId).toBe(demoVehicle.cameras[0].id);
  });

  it("selects exactly one option in every required single-select group", () => {
    for (const category of demoVehicle.categories) {
      for (const group of category.groups) {
        const value = config.selectedOptions[group.id];
        if (group.selection === "single" && group.required) {
          expect(typeof value, `group ${group.id}`).toBe("string");
          expect(group.options.some((o) => o.id === value), `group ${group.id}`).toBe(true);
        } else if (group.selection === "multiple") {
          expect(Array.isArray(value), `group ${group.id}`).toBe(true);
        }
      }
    }
  });

  it("leaves optional single-select groups empty", () => {
    expect(config.selectedOptions["carbon-package"]).toBeUndefined();
    expect(config.selectedOptions["performance-package"]).toBeUndefined();
    expect(config.selectedOptions["paint-protection"]).toBeUndefined();
  });

  it("is already rule-compliant (no automatic adjustments needed)", () => {
    const { adjustments } = applyRules(demoVehicle, config.selectedOptions);
    expect(adjustments).toEqual([]);
  });

  it("catalog uses globally unique option ids and valid rule references", () => {
    const ids = demoVehicle.categories.flatMap((c) => c.groups.flatMap((g) => g.options.map((o) => o.id)));
    expect(new Set(ids).size).toBe(ids.length);
    for (const rule of demoVehicle.rules) {
      expect(findOption(demoVehicle, rule.optionId), rule.optionId).toBeDefined();
      const target = rule.type === "requires" ? rule.requires : rule.excludes;
      expect(findOption(demoVehicle, target), target).toBeDefined();
    }
  });
});
