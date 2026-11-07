import type { VehicleConfiguration } from "@/types/configuration";
import { vehicleConfigurationSchema } from "@/lib/configurator/validation";

/**
 * Draft persistence: the in-progress configuration for each vehicle is kept
 * in localStorage so a page reload restores where the user left off.
 * Browser-only; every function is a no-op during server rendering.
 */

const PREFIX = "apex:draft:v1:";

function getStorage(): Storage | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

export function readDraft(vehicleId: string): VehicleConfiguration | undefined {
  const storage = getStorage();
  if (!storage) return undefined;
  try {
    const raw = storage.getItem(PREFIX + vehicleId);
    if (!raw) return undefined;
    const parsed = vehicleConfigurationSchema.safeParse(JSON.parse(raw));
    return parsed.success && parsed.data.vehicleId === vehicleId ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

export function writeDraft(configuration: VehicleConfiguration): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(PREFIX + configuration.vehicleId, JSON.stringify(configuration));
  } catch {
    // Quota exceeded or storage disabled — the draft simply is not persisted.
  }
}

export function clearDraft(vehicleId: string): void {
  getStorage()?.removeItem(PREFIX + vehicleId);
}
