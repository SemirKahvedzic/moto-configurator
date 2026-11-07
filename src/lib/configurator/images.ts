import type { CameraType, ImageVariant, Vehicle, VehicleCamera } from "@/types/vehicle";
import type { SelectionValue } from "@/types/configuration";
import { getDefaultSelection } from "./defaults";
import { findGroup, getSelectedIds } from "./lookup";

export interface ResolvedCameraImage {
  camera: VehicleCamera;
  /** Image to display for the current selections. */
  src: string;
  /** Small companion of `src` (camera strip, instant preview while `src` loads). */
  thumbnailSrc: string;
  /** Shown when `src` fails to load. */
  fallbackSrc?: string;
  alt: string;
  /** The image variant that matched the selections, if any. */
  variant?: ImageVariant;
  /**
   * `true` when a selection that would visibly change the car (paint, wheels,
   * interior…) is not reflected by the image. The UI shows a subtle notice.
   */
  isRepresentative: boolean;
  /** Names of the groups whose selection the image does not reflect. */
  unreflectedGroupIds: string[];
}

function variantMatches(variant: ImageVariant, selections: Record<string, SelectionValue>): boolean {
  return Object.entries(variant.when).every(([groupId, optionId]) =>
    getSelectedIds(selections, groupId).includes(optionId),
  );
}

const TEMPLATE_PLACEHOLDER = /\{([a-z0-9-]+)\}/gi;

/**
 * Render-set images ship with a 320 px companion next to them
 * (`scripts/make-thumbs.mjs`): `/renders/.../side.webp` -> `/renders/.../side.thumb.webp`.
 * Other images (photos, placeholders) have no companion and return themselves.
 */
export function thumbnailFor(src: string): string {
  return /\/renders\/.*\.webp$/i.test(src) && !/\.thumb\.webp$/i.test(src) ? src.replace(/\.webp$/i, ".thumb.webp") : src;
}

/** Group IDs referenced by a render-set template. */
export function getTemplateGroupIds(template: string): string[] {
  return Array.from(template.matchAll(TEMPLATE_PLACEHOLDER), (m) => m[1]);
}

/**
 * Fills a render-set template from the selections. Returns `undefined` when a
 * referenced group has no selection (the camera then falls back to `imageUrl`).
 */
export function resolveImageTemplate(
  template: string,
  selections: Record<string, SelectionValue>,
): string | undefined {
  let complete = true;
  const url = template.replace(TEMPLATE_PLACEHOLDER, (_match, groupId: string) => {
    const [selected] = getSelectedIds(selections, groupId);
    if (!selected) complete = false;
    return selected ?? "";
  });
  return complete ? url : undefined;
}

export function getCamera(vehicle: Vehicle, cameraId: string): VehicleCamera {
  return vehicle.cameras.find((c) => c.id === cameraId) ?? vehicle.cameras[0];
}

/**
 * Groups that have dedicated photographs somewhere in the vehicle (they appear
 * in at least one image variant). For these groups a camera must actually show
 * the selected option; for other groups (e.g. wheels without photos) the
 * "representative preview" notice is enough.
 */
export function getPhotographedGroupIds(vehicle: Vehicle): Set<string> {
  const ids = new Set<string>();
  for (const camera of vehicle.cameras) {
    for (const variant of camera.variants ?? []) {
      for (const groupId of Object.keys(variant.when)) ids.add(groupId);
    }
    if (camera.imageTemplate) for (const groupId of getTemplateGroupIds(camera.imageTemplate)) ids.add(groupId);
  }
  return ids;
}

/** `false` when the camera is limited to options (`availableFor`) that are not selected. */
export function isCameraOffered(camera: VehicleCamera, selections: Record<string, SelectionValue>): boolean {
  return Object.entries(camera.availableFor ?? {}).every(([groupId, optionIds]) =>
    getSelectedIds(selections, groupId).some((id) => optionIds.includes(id)),
  );
}

/**
 * A camera is available when its image reflects every photographed group of
 * the current selections (e.g. the chosen paint). Cameras without a photo of
 * the selected colour are hidden instead of showing the wrong colour.
 */
export function isCameraAvailable(
  vehicle: Vehicle,
  cameraId: string,
  selections: Record<string, SelectionValue>,
): boolean {
  const camera = vehicle.cameras.find((c) => c.id === cameraId);
  if (!camera || !isCameraOffered(camera, selections)) return false;
  const photographed = getPhotographedGroupIds(vehicle);
  const resolved = resolveCameraImage(vehicle, cameraId, selections);
  return !resolved.unreflectedGroupIds.some((groupId) => photographed.has(groupId));
}

export function getAvailableCameras(vehicle: Vehicle, selections: Record<string, SelectionValue>): VehicleCamera[] {
  const available = vehicle.cameras.filter((camera) => isCameraAvailable(vehicle, camera.id, selections));
  // Never leave the viewer without a camera.
  return available.length > 0 ? available : vehicle.cameras.slice(0, 1);
}

/**
 * Returns `cameraId` when it is available, otherwise the first available
 * camera of the same type (or any available camera).
 */
export function ensureAvailableCamera(
  vehicle: Vehicle,
  cameraId: string,
  selections: Record<string, SelectionValue>,
): string {
  const available = getAvailableCameras(vehicle, selections);
  if (available.some((c) => c.id === cameraId)) return cameraId;
  const type = getCamera(vehicle, cameraId).type;
  return (available.find((c) => c.type === type) ?? available[0]).id;
}

/**
 * Picks the best image for a camera given the current selections. Variants
 * are matched most-specific first (more `when` conditions win).
 */
export function resolveCameraImage(
  vehicle: Vehicle,
  cameraId: string,
  selections: Record<string, SelectionValue>,
): ResolvedCameraImage {
  const camera = getCamera(vehicle, cameraId);
  const templateSrc = camera.imageTemplate ? resolveImageTemplate(camera.imageTemplate, selections) : undefined;
  const templateGroups = camera.imageTemplate && templateSrc ? getTemplateGroupIds(camera.imageTemplate) : [];
  const variant = templateSrc
    ? undefined
    : [...(camera.variants ?? [])]
        .sort((a, b) => Object.keys(b.when).length - Object.keys(a.when).length)
        .find((v) => variantMatches(v, selections));

  const relevantGroups = vehicle.visualGroups[camera.type] ?? [];
  const unreflectedGroupIds = relevantGroups.filter((groupId) => {
    const location = findGroup(vehicle, groupId);
    if (!location) return false;
    if (templateGroups.includes(groupId)) return false;
    const selected = getSelectedIds(selections, groupId);
    const def = getDefaultSelection(vehicle, location.group);
    const defaults = def === undefined ? [] : Array.isArray(def) ? def : [def];
    const isDefault = selected.length === defaults.length && selected.every((id) => defaults.includes(id));
    if (isDefault) return false;
    return !(variant && selected.some((id) => variant.when[groupId] === id));
  });

  const src = templateSrc ?? variant?.imageUrl ?? camera.imageUrl;
  return {
    camera,
    src,
    thumbnailSrc: variant?.thumbnailUrl ?? (templateSrc ? thumbnailFor(src) : (camera.thumbnailUrl ?? thumbnailFor(src))),
    fallbackSrc: camera.fallbackImageUrl,
    alt: `${vehicle.manufacturer} ${vehicle.model} — ${camera.name}`,
    variant,
    isRepresentative: unreflectedGroupIds.length > 0,
    unreflectedGroupIds,
  };
}

/**
 * Images for the final recap: the first available exterior camera and the
 * first available interior camera, each resolved for the current selections
 * (with render sets both show the exact configuration). A vehicle without
 * interior cameras yields one image.
 */
export function getRecapImages(vehicle: Vehicle, selections: Record<string, SelectionValue>): ResolvedCameraImage[] {
  const available = getAvailableCameras(vehicle, selections);
  const types: CameraType[] = ["exterior", "interior"];
  return types
    .map((type) => available.find((camera) => camera.type === type))
    .filter((camera): camera is VehicleCamera => camera !== undefined)
    .map((camera) => resolveCameraImage(vehicle, camera.id, selections));
}
