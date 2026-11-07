import type { Vehicle } from "@/types/vehicle";
import type { VehicleConfiguration } from "@/types/configuration";
import { getVehicleDisplayName } from "@/lib/catalog";
import { buildDefaultConfiguration } from "@/lib/configurator/defaults";
import { sanitizeConfiguration } from "@/lib/configurator/engine";
import { resolveCameraImage } from "@/lib/configurator/images";
import { findOption, getSelectedIds } from "@/lib/configurator/lookup";
import { decodeShareParam, SHARE_PARAM } from "@/lib/configurator/serialization";

export { isPreviewBot } from "@/lib/preview-bots";

/** Width x height of the preview image (the 1.91:1 size every platform accepts). */
export const SHARE_IMAGE_SIZE = { width: 1200, height: 630 } as const;

/** The shared configuration from the `c` parameter, validated against the vehicle (defaults when absent or invalid). */
export function configurationFromShareParam(vehicle: Vehicle, param: string | null | undefined): VehicleConfiguration {
  const decoded = decodeShareParam(param);
  if (!decoded || decoded.vehicleId !== vehicle.id) return buildDefaultConfiguration(vehicle);
  return sanitizeConfiguration(vehicle, decoded).configuration;
}

/** "Racing Red · Exhaust colour: Black ceramic · …" for every selection, in the order of the configurator. */
export function describeSelections(vehicle: Vehicle, configuration: VehicleConfiguration): string {
  const parts: string[] = [];
  for (const category of vehicle.categories) {
    for (const group of category.groups) {
      for (const optionId of getSelectedIds(configuration.selectedOptions, group.id)) {
        const option = findOption(vehicle, optionId)?.option;
        if (!option) continue;
        // The paint reads on its own ("Racing Red"); other groups need their name ("Seat colour: Tan").
        parts.push(group.id === "paint" ? option.name : `${group.name}: ${option.name}`);
      }
    }
  }
  return parts.join(" · ");
}

export interface SharePreview {
  title: string;
  description: string;
  /** Path of the generated JPEG (relative to the site). */
  imagePath: string;
  /** The exterior render the image is made from (relative to the site). */
  sourceImage: string;
  /** The page being shared, including the configuration parameter. */
  pagePath: string;
}

export function buildSharePreview(vehicle: Vehicle, param: string | null | undefined): SharePreview {
  const configuration = configurationFromShareParam(vehicle, param);
  const name = getVehicleDisplayName(vehicle);
  const shared = Boolean(decodeShareParam(param));
  const query = shared && param ? `?${SHARE_PARAM}=${encodeURIComponent(param)}` : "";
  const exterior = vehicle.cameras.find((camera) => camera.type === "exterior") ?? vehicle.cameras[0];
  return {
    title: shared ? `My ${name} configuration` : `${name} Configurator`,
    description: describeSelections(vehicle, configuration),
    imagePath: `/configurator/${vehicle.id}/share-image${query}`,
    sourceImage: resolveCameraImage(vehicle, exterior.id, configuration.selectedOptions).src,
    pagePath: `/configurator/${vehicle.id}${query}`,
  };
}
