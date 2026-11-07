import type { Vehicle } from "@/types/vehicle";
import type { SelectionValue } from "@/types/configuration";
import { resolveCameraImage, thumbnailFor } from "./images";

/**
 * Warms the browser cache with renders the user is likely to need next, so
 * switching a colour or a camera is a crossfade instead of a download.
 * Render images are served unoptimised (they are already sized WebP files),
 * which means a plain <img> prefetch hits exactly the URL the viewer uses.
 */

const prefetched = new Set<string>();
let queue: string[] = [];
let running = false;

function loadNext() {
  const url = queue.shift();
  if (!url) {
    running = false;
    return;
  }
  running = true;
  if (prefetched.has(url)) {
    loadNext();
    return;
  }
  prefetched.add(url);
  const image = new Image();
  image.decoding = "async";
  image.onload = image.onerror = () => loadNext();
  image.src = url;
}

/** Prefetches an image (thumbnail first, then the full render) immediately, e.g. on hover, ahead of the idle queue. */
export function prefetchImage(url: string | undefined) {
  if (!url || typeof window === "undefined") return;
  const urgent = [thumbnailFor(url), url].filter((u, i, all) => !prefetched.has(u) && all.indexOf(u) === i);
  if (urgent.length === 0) return;
  queue = [...urgent, ...queue.filter((u) => !urgent.includes(u))];
  if (!running) loadNext();
}

/** Queues URLs for sequential background loading once the browser is idle. */
export function prefetchImages(urls: string[]) {
  if (typeof window === "undefined") return;
  const fresh = urls.filter((u, i) => !prefetched.has(u) && urls.indexOf(u) === i && !queue.includes(u));
  if (fresh.length === 0) return;
  queue.push(...fresh);
  const start = () => {
    if (!running) loadNext();
  };
  if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(start, { timeout: 800 });
  else window.setTimeout(start, 120);
}

/** The render URL a camera would show if `groupId` were switched to `optionId`. */
export function imageForOption(
  vehicle: Vehicle,
  selections: Record<string, SelectionValue>,
  cameraId: string,
  groupId: string,
  optionId: string,
): string | undefined {
  const group = vehicle.categories.flatMap((c) => c.groups).find((g) => g.id === groupId);
  if (!group || group.selection !== "single") return undefined;
  return resolveCameraImage(vehicle, cameraId, { ...selections, [groupId]: optionId }).src;
}

/**
 * Renders worth having in cache for the current view, most likely first: the
 * thumbnails of every option of the groups the current camera visualises
 * (paints, caps…) — a few KB each, they make a colour change visible at once —
 * then their full-size renders, then the other cameras for the current
 * configuration.
 */
export function likelyNextImages(
  vehicle: Vehicle,
  selections: Record<string, SelectionValue>,
  cameraId: string,
): string[] {
  const camera = vehicle.cameras.find((c) => c.id === cameraId) ?? vehicle.cameras[0];
  if (!camera) return [];
  const urls: string[] = [];
  for (const groupId of vehicle.visualGroups[camera.type] ?? []) {
    const group = vehicle.categories.flatMap((c) => c.groups).find((g) => g.id === groupId);
    if (!group || group.selection !== "single") continue;
    for (const option of group.options) {
      const url = imageForOption(vehicle, selections, camera.id, groupId, option.id);
      if (url) urls.push(url);
    }
  }
  const others = vehicle.cameras.filter((c) => c.id !== camera.id).map((c) => resolveCameraImage(vehicle, c.id, selections).src);
  return [...urls.map(thumbnailFor), ...urls, ...others].filter((u) => !u.endsWith(".svg"));
}
