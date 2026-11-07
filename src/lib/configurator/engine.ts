import type { Vehicle } from "@/types/vehicle";
import {
  CONFIGURATION_VERSION,
  type ConfigurationAdjustment,
  type SelectionResult,
  type SelectionValue,
  type VehicleConfiguration,
} from "@/types/configuration";
import { applyRules } from "./compatibility";
import { buildDefaultConfiguration, getDefaultCameraId, getDefaultSelection } from "./defaults";
import { findGroup, getSelectedIds, isOptionSelected } from "./lookup";

/**
 * Pure configuration engine. Every function returns a new configuration and
 * never mutates its input, so it can be used from any state container
 * (Zustand in this app, or a parent application's own store).
 */

function withSelections(
  configuration: VehicleConfiguration,
  selections: Record<string, SelectionValue>,
): VehicleConfiguration {
  return { ...configuration, selectedOptions: selections };
}

function reject(configuration: VehicleConfiguration, error: string): SelectionResult {
  return { configuration, adjustments: [], error };
}

/** Selects an option. In multiple-select groups the option is added to the selection. */
export function selectOption(
  vehicle: Vehicle,
  configuration: VehicleConfiguration,
  groupId: string,
  optionId: string,
): SelectionResult {
  const location = findGroup(vehicle, groupId);
  if (!location) return reject(configuration, `Unknown option group "${groupId}".`);
  const { group } = location;
  if (!group.options.some((o) => o.id === optionId)) {
    return reject(configuration, `Option "${optionId}" does not exist in group "${groupId}".`);
  }

  const current = getSelectedIds(configuration.selectedOptions, groupId);
  if (current.includes(optionId) && group.selection === "single") {
    return { configuration, adjustments: [] };
  }

  const next: Record<string, SelectionValue> = { ...configuration.selectedOptions };
  next[groupId] = group.selection === "multiple" ? [...current, optionId] : optionId;

  const { selections, adjustments } = applyRules(vehicle, next, optionId);
  return { configuration: withSelections(configuration, selections), adjustments };
}

/**
 * Deselects an option. Required single-select groups cannot be emptied, so
 * the request is rejected for them.
 */
export function deselectOption(
  vehicle: Vehicle,
  configuration: VehicleConfiguration,
  groupId: string,
  optionId: string,
): SelectionResult {
  const location = findGroup(vehicle, groupId);
  if (!location) return reject(configuration, `Unknown option group "${groupId}".`);
  const { group } = location;
  if (!isOptionSelected(configuration.selectedOptions, groupId, optionId)) {
    return { configuration, adjustments: [] };
  }
  if (group.selection === "single" && group.required) {
    return reject(configuration, `"${group.name}" always needs a selection.`);
  }

  const next: Record<string, SelectionValue> = { ...configuration.selectedOptions };
  if (group.selection === "multiple") {
    next[groupId] = getSelectedIds(next, groupId).filter((id) => id !== optionId);
  } else {
    delete next[groupId];
  }

  const { selections, adjustments } = applyRules(vehicle, next);
  return { configuration: withSelections(configuration, selections), adjustments };
}

/** Toggles an option: deselects it when selected, selects it otherwise. */
export function toggleOption(
  vehicle: Vehicle,
  configuration: VehicleConfiguration,
  groupId: string,
  optionId: string,
): SelectionResult {
  return isOptionSelected(configuration.selectedOptions, groupId, optionId)
    ? deselectOption(vehicle, configuration, groupId, optionId)
    : selectOption(vehicle, configuration, groupId, optionId);
}

/** Returns the adjustments that selecting an option would cause, without applying them. */
export function previewSelection(
  vehicle: Vehicle,
  configuration: VehicleConfiguration,
  groupId: string,
  optionId: string,
): ConfigurationAdjustment[] {
  return selectOption(vehicle, configuration, groupId, optionId).adjustments;
}

export function setCamera(
  vehicle: Vehicle,
  configuration: VehicleConfiguration,
  cameraId: string,
): VehicleConfiguration {
  if (!vehicle.cameras.some((c) => c.id === cameraId)) return configuration;
  if (configuration.selectedCameraId === cameraId) return configuration;
  return { ...configuration, selectedCameraId: cameraId };
}

export function resetConfiguration(vehicle: Vehicle, keepCameraId?: string): VehicleConfiguration {
  const config = buildDefaultConfiguration(vehicle);
  return keepCameraId ? setCamera(vehicle, config, keepCameraId) : config;
}

export interface SanitizeResult {
  configuration: VehicleConfiguration;
  adjustments: ConfigurationAdjustment[];
  /** Group or option IDs from the input that do not exist on the vehicle. */
  dropped: string[];
}

/**
 * Builds a valid configuration from untrusted input (local storage, share
 * URL, API). Unknown groups/options are dropped, missing required groups fall
 * back to their defaults, and compatibility rules are applied.
 */
export function sanitizeConfiguration(
  vehicle: Vehicle,
  input: Partial<VehicleConfiguration> | null | undefined,
): SanitizeResult {
  const dropped: string[] = [];
  const selections: Record<string, SelectionValue> = {};
  const rawSelections = input?.selectedOptions ?? {};

  for (const category of vehicle.categories) {
    for (const group of category.groups) {
      const raw = rawSelections[group.id];
      const validIds = new Set(group.options.map((o) => o.id));
      const candidates = raw === undefined ? [] : Array.isArray(raw) ? raw : [raw];
      const accepted = candidates.filter((id) => {
        const ok = typeof id === "string" && validIds.has(id);
        if (!ok) dropped.push(String(id));
        return ok;
      });

      if (group.selection === "multiple") {
        selections[group.id] = Array.from(new Set(accepted));
      } else if (accepted.length > 0) {
        selections[group.id] = accepted[0];
      } else {
        const fallback = getDefaultSelection(vehicle, group);
        if (fallback !== undefined) selections[group.id] = fallback;
      }
    }
  }

  const knownGroupIds = new Set(vehicle.categories.flatMap((c) => c.groups.map((g) => g.id)));
  for (const groupId of Object.keys(rawSelections)) {
    if (!knownGroupIds.has(groupId)) dropped.push(groupId);
  }

  const applied = applyRules(vehicle, selections);
  const cameraId = input?.selectedCameraId;
  const validCamera = cameraId && vehicle.cameras.some((c) => c.id === cameraId) ? cameraId : getDefaultCameraId(vehicle);

  return {
    configuration: {
      version: CONFIGURATION_VERSION,
      vehicleId: vehicle.id,
      selectedOptions: applied.selections,
      selectedCameraId: validCamera,
    },
    adjustments: applied.adjustments,
    dropped,
  };
}

export { isOptionSelected } from "./lookup";
