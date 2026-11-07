import type { OptionGroup, Vehicle } from "@/types/vehicle";
import {
  CONFIGURATION_VERSION,
  type SelectionValue,
  type VehicleConfiguration,
} from "@/types/configuration";

/**
 * Returns the default selection of a group:
 * - the vehicle's explicit default when defined,
 * - an empty list for multiple-select groups,
 * - the first option for required single-select groups,
 * - `undefined` (nothing selected) for optional single-select groups.
 */
export function getDefaultSelection(vehicle: Vehicle, group: OptionGroup): SelectionValue | undefined {
  const explicit = vehicle.defaults[group.id];
  if (explicit !== undefined) {
    if (group.selection === "multiple") {
      return Array.isArray(explicit) ? [...explicit] : [explicit];
    }
    return Array.isArray(explicit) ? explicit[0] : explicit;
  }
  if (group.selection === "multiple") return [];
  if (group.required) return group.options[0]?.id;
  return undefined;
}

export function buildDefaultSelections(vehicle: Vehicle): Record<string, SelectionValue> {
  const selections: Record<string, SelectionValue> = {};
  for (const category of vehicle.categories) {
    for (const group of category.groups) {
      const value = getDefaultSelection(vehicle, group);
      if (value !== undefined) selections[group.id] = value;
    }
  }
  return selections;
}

export function getDefaultCameraId(vehicle: Vehicle): string {
  return vehicle.cameras[0]?.id ?? "";
}

export function buildDefaultConfiguration(vehicle: Vehicle): VehicleConfiguration {
  return {
    version: CONFIGURATION_VERSION,
    vehicleId: vehicle.id,
    selectedOptions: buildDefaultSelections(vehicle),
    selectedCameraId: getDefaultCameraId(vehicle),
  };
}
