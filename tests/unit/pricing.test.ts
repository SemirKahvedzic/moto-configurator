import { describe, expect, it } from "vitest";
import { demoVehicle } from "../fixtures/demo-vehicle";
import { buildDefaultConfiguration } from "@/lib/configurator/defaults";
import { selectOption } from "@/lib/configurator/engine";
import { calculatePrice, formatCurrency, formatOptionPrice } from "@/lib/configurator/pricing";
import { buildSummary } from "@/lib/configurator/summary";

const vehicle = demoVehicle;

describe("calculatePrice", () => {
  it("equals the base price for the default configuration", () => {
    const breakdown = calculatePrice(vehicle, buildDefaultConfiguration(vehicle).selectedOptions);
    expect(breakdown.basePrice).toBe(128_000);
    expect(breakdown.optionsTotal).toBe(0);
    expect(breakdown.total).toBe(128_000);
    expect(breakdown.currency).toBe("EUR");
  });

  it("adds the price of each selected option, including automatic adjustments", () => {
    let config = buildDefaultConfiguration(vehicle);
    config = selectOption(vehicle, config, "paint", "paint-red").configuration; // 2 800
    config = selectOption(vehicle, config, "wheels", "wheels-sport").configuration; // 3 200
    config = selectOption(vehicle, config, "accessories", "acc-cover").configuration; // 450
    config = selectOption(vehicle, config, "accessories", "acc-charger").configuration; // 220
    config = selectOption(vehicle, config, "performance-package", "perf-package").configuration; // 7 800 + 3 100 exhaust

    const breakdown = calculatePrice(vehicle, config.selectedOptions);
    expect(breakdown.optionsTotal).toBe(2_800 + 3_200 + 450 + 220 + 7_800 + 3_100);
    expect(breakdown.total).toBe(128_000 + breakdown.optionsTotal);
  });

  it("recalculates correctly after switching an option back", () => {
    let config = buildDefaultConfiguration(vehicle);
    config = selectOption(vehicle, config, "paint", "paint-blue").configuration;
    expect(calculatePrice(vehicle, config.selectedOptions).total).toBe(131_400);
    config = selectOption(vehicle, config, "paint", "paint-white").configuration;
    expect(calculatePrice(vehicle, config.selectedOptions).total).toBe(128_000);
  });

  it("lists lines in catalog order with category and group metadata", () => {
    const config = buildDefaultConfiguration(vehicle);
    const { lines } = calculatePrice(vehicle, config.selectedOptions);
    expect(lines[0]).toMatchObject({ categoryId: "exterior", groupId: "paint", option: { id: "paint-white" } });
    expect(lines.every((l) => l.categoryName && l.groupName)).toBe(true);
  });

  it("ignores selections for unknown groups/options", () => {
    const { total } = calculatePrice(vehicle, { paint: "paint-gold", spoilers: "big" });
    expect(total).toBe(128_000);
  });
});

describe("formatting", () => {
  it("formats whole EUR amounts in German locale", () => {
    expect(formatCurrency(128_000).replace(/ /g, " ")).toBe("128.000 €");
    expect(formatCurrency(1_234.6).replace(/ /g, " ")).toBe("1.235 €");
  });

  it("formats option deltas", () => {
    expect(formatOptionPrice(0)).toBe("Included");
    expect(formatOptionPrice(2_800).replace(/ /g, " ")).toBe("+ 2.800 €");
  });
});

describe("buildSummary", () => {
  it("groups priced items by category with subtotals", () => {
    let config = buildDefaultConfiguration(vehicle);
    config = selectOption(vehicle, config, "audio", "audio-high-end").configuration;
    const summary = buildSummary(vehicle, config);
    expect(summary.categories.map((c) => c.index)).toEqual(["01", "02", "03", "04", "05", "06"]);
    const media = summary.categories.find((c) => c.categoryId === "media");
    expect(media?.subtotal).toBe(4_900);
    expect(media?.items.map((i) => i.option.id)).toEqual(["info-standard", "audio-high-end"]);
    expect(summary.total).toBe(132_900);
    expect(summary.vehicleName).toContain("Demo Coupe");
  });
});
