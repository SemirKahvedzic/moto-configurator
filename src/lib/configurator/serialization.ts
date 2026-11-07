import type { VehicleConfiguration } from "@/types/configuration";
import { CONFIGURATION_VERSION } from "@/types/configuration";
import { shareParamSchema } from "./validation";

/**
 * Share-URL serialization.
 *
 * The configuration is encoded as base64url JSON in a single query parameter.
 * This is a link-based share: nothing is stored on a server. The decoded value
 * is validated with Zod and must still be sanitized against the vehicle
 * definition (see `sanitizeConfiguration`) before use.
 */

export const SHARE_PARAM = "c";

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  bytes.forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): string {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (value.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function encodeShareParam(configuration: VehicleConfiguration): string {
  const payload = {
    v: CONFIGURATION_VERSION,
    id: configuration.vehicleId,
    c: configuration.selectedCameraId,
    s: configuration.selectedOptions,
  };
  return toBase64Url(JSON.stringify(payload));
}

/** Returns `null` for malformed or tampered input. */
export function decodeShareParam(param: string | null | undefined): VehicleConfiguration | null {
  if (!param) return null;
  try {
    const parsed = shareParamSchema.safeParse(JSON.parse(fromBase64Url(param)));
    if (!parsed.success) return null;
    return {
      version: CONFIGURATION_VERSION,
      vehicleId: parsed.data.id,
      selectedCameraId: parsed.data.c,
      selectedOptions: parsed.data.s,
    };
  } catch {
    return null;
  }
}

export function buildShareUrl(baseUrl: string, configuration: VehicleConfiguration): string {
  const url = new URL(baseUrl);
  url.searchParams.set(SHARE_PARAM, encodeShareParam(configuration));
  return url.toString();
}

export function serializeConfiguration(configuration: VehicleConfiguration): string {
  return JSON.stringify(configuration);
}
