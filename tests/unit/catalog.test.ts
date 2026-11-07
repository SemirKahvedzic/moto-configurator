import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { listVehicles, getVehicle } from "@/lib/catalog";
import { buildDefaultConfiguration } from "@/lib/configurator/defaults";
import { applyRules, isOptionCompatible } from "@/lib/configurator/compatibility";
import { findGroup, findOption } from "@/lib/configurator/lookup";
import { calculatePrice } from "@/lib/configurator/pricing";
import { thumbnailFor } from "@/lib/configurator/images";

const publicDir = path.resolve(import.meta.dirname, "../../public");

/**
 * `true` when the options can be selected together: the defaults plus the combination plus every
 * option it `requires` (e.g. a colour code's article) leave no option of the combination incompatible.
 */
function isComboAllowed(vehicle: NonNullable<ReturnType<typeof getVehicle>>, combo: string[]): boolean {
  const selections: Record<string, string | string[]> = { ...buildDefaultConfiguration(vehicle).selectedOptions };
  for (const id of combo) {
    const location = findOption(vehicle, id);
    if (location) selections[location.group.id] = id;
  }
  for (const rule of vehicle.rules) {
    if (rule.type !== "requires" || !combo.includes(rule.optionId)) continue;
    const location = findOption(vehicle, rule.requires);
    if (location) selections[location.group.id] = rule.requires;
  }
  return combo.every((id) => isOptionCompatible(vehicle, selections, id));
}

/** Integrity checks that every catalog vehicle must satisfy. */
describe.each(listVehicles().map((vehicle) => [vehicle.id, vehicle] as const))("vehicle %s", (_id, vehicle) => {
  it("is retrievable from the catalog", () => {
    expect(getVehicle(vehicle.id)).toBe(vehicle);
    expect(vehicle.categories.length).toBeGreaterThanOrEqual(1);
    expect(vehicle.cameras.length).toBeGreaterThanOrEqual(4);
    // Categories that switch to an interior view need at least one interior camera.
    if (vehicle.categories.some((c) => c.cameraType === "interior")) {
      expect(vehicle.cameras.some((c) => c.type === "interior")).toBe(true);
    }
  });

  it("uses unique option ids and valid references in defaults, rules and variants", () => {
    const optionIds = vehicle.categories.flatMap((c) => c.groups.flatMap((g) => g.options.map((o) => o.id)));
    expect(new Set(optionIds).size).toBe(optionIds.length);

    for (const [groupId, value] of Object.entries(vehicle.defaults)) {
      const ids = Array.isArray(value) ? value : [value];
      for (const id of ids) expect(findOption(vehicle, id)?.group.id, `${groupId}=${id}`).toBe(groupId);
    }
    for (const rule of vehicle.rules) {
      expect(findOption(vehicle, rule.optionId), rule.optionId).toBeDefined();
      expect(findOption(vehicle, rule.type === "requires" ? rule.requires : rule.excludes)).toBeDefined();
    }
    for (const camera of vehicle.cameras) {
      for (const variant of camera.variants ?? []) {
        for (const [groupId, optionId] of Object.entries(variant.when)) {
          expect(findOption(vehicle, optionId)?.group.id, `${camera.id}/${variant.id}`).toBe(groupId);
        }
      }
    }
    for (const type of ["exterior", "interior"] as const) {
      for (const groupId of vehicle.visualGroups[type]) {
        expect(vehicle.categories.some((c) => c.groups.some((g) => g.id === groupId)), groupId).toBe(true);
      }
    }
    for (const groupId of Object.keys(vehicle.model3d?.colorGroups ?? {})) {
      expect(findGroup(vehicle, groupId), `colorGroups/${groupId}`).toBeDefined();
    }
    for (const option of vehicle.categories.flatMap((c) => c.groups.flatMap((g) => g.options))) {
      if (option.inheritsColorFrom) expect(findGroup(vehicle, option.inheritsColorFrom), option.id).toBeDefined();
    }
  });

  it("offers colour swatches only when a photo exists for that colour", () => {
    const variantOptionIds = new Set(
      vehicle.cameras.flatMap((camera) => (camera.variants ?? []).flatMap((variant) => Object.values(variant.when))),
    );
    const templateGroupIds = new Set(
      vehicle.cameras.flatMap((camera) =>
        camera.imageTemplate ? Array.from(camera.imageTemplate.matchAll(/\{([a-z0-9-]+)\}/g), (m) => m[1]) : [],
      ),
    );
    const variantGroupIds = new Set(
      vehicle.cameras.flatMap((camera) => (camera.variants ?? []).flatMap((variant) => Object.keys(variant.when))),
    );
    for (const category of vehicle.categories) {
      for (const group of category.groups) {
        if (group.display !== "swatch") continue;
        // Render-set groups cover every option by construction; groups with no photos at all are shown as representative.
        if (templateGroupIds.has(group.id) || !variantGroupIds.has(group.id)) continue;
        const defaultId = vehicle.defaults[group.id];
        for (const option of group.options) {
          const hasPhoto = option.id === defaultId || variantOptionIds.has(option.id);
          expect(hasPhoto, `${vehicle.id}: ${group.id}/${option.id} has no photo`).toBe(true);
        }
      }
    }
  });

  it("has a rule-compliant default configuration priced at the base price", () => {
    const config = buildDefaultConfiguration(vehicle);
    expect(applyRules(vehicle, config.selectedOptions).adjustments).toEqual([]);
    expect(calculatePrice(vehicle, config.selectedOptions).total).toBe(vehicle.basePrice);
  });

  it("ships every referenced image and placeholder in /public", () => {
    const urls = new Set<string>([vehicle.heroImage]);
    for (const camera of vehicle.cameras) {
      urls.add(camera.imageUrl);
      if (camera.fallbackImageUrl) urls.add(camera.fallbackImageUrl);
      for (const variant of camera.variants ?? []) urls.add(variant.imageUrl);
      if (camera.imageTemplate) {
        // Every combination of the referenced groups that the rules allow must have a rendered image.
        const groupIds = Array.from(camera.imageTemplate.matchAll(/\{([a-z0-9-]+)\}/g), (m) => m[1]);
        const optionLists = groupIds.map((groupId) => {
          const group = vehicle.categories.flatMap((c) => c.groups).find((g) => g.id === groupId);
          expect(group, `${camera.id}: template group ${groupId}`).toBeDefined();
          return group!.options.map((o) => o.id);
        });
        const combos = optionLists.reduce<string[][]>((acc, list) => acc.flatMap((prefix) => list.map((id) => [...prefix, id])), [[]]);
        for (const combo of combos) {
          if (!isComboAllowed(vehicle, combo)) continue;
          // Views limited to some options (`availableFor`) only need images for those options.
          const offered = Object.entries(camera.availableFor ?? {}).every(([groupId, optionIds]) =>
            groupIds.includes(groupId) ? optionIds.includes(combo[groupIds.indexOf(groupId)]) : true,
          );
          if (!offered) continue;
          let url = camera.imageTemplate;
          groupIds.forEach((groupId, index) => (url = url.replace(`{${groupId}}`, combo[index])));
          urls.add(url);
          urls.add(thumbnailFor(url));
        }
      }
    }
    for (const url of urls) {
      expect(existsSync(path.join(publicDir, url)), url).toBe(true);
    }
    if (vehicle.model3d) {
      expect(existsSync(path.join(publicDir, vehicle.model3d.url)), vehicle.model3d.url).toBe(true);
      expect(vehicle.model3d.paintMaterials.length).toBeGreaterThan(0);
      expect(vehicle.model3d.attribution.license.length).toBeGreaterThan(0);
    }
  });
});
