/**
 * Backdrops for the exterior: the scene the car stands in.
 *
 * "Studio" is the configurator's own dark studio. Others can be showroom photographs
 * (public/scenes, see ShowroomScene): the car is filmed by a camera matched to the photograph and turned on
 * the spot for each view, lit exactly as in the studio so its colours never change. For the photographs, a car layer per view (car, contact shadow and floor reflection on a transparent background,
 * stored next to the studio render as `<camera>.<backdrop id>.webp`) sits on the showroom photograph.
 */

/** Aspect ratio of the showroom photographs and the renders made for them. */
export const SCENE_ASPECT = 16 / 9;

export interface ShowroomScene {
  /** The photograph (16:9, level camera: the horizon is its horizontal centre line). */
  image: string;
  /** Vertical field of view of the photograph (deg). */
  fov: number;
  /** Camera height above the floor (m). */
  eyeHeight: number;
  /** Camera distance to the car's centre (m). */
  distance: number;
  /** Strength of the car's floor reflection (0..1). */
  reflection?: number;
  /** Opacity / colour of the contact shadow. */
  shadow?: number;
  shadowColor?: string;
}

export interface Backdrop {
  id: string;
  name: string;
  /** A photographed showroom (none: the dark studio). */
  scene?: ShowroomScene;
  /** Exterior cameras offered against this backdrop (default: all); a level showroom camera has no top view. */
  cameras?: string[];
}

/**
 * One backdrop for now: the studio. A photographed showroom is added like this (photo in public/scenes,
 * car layers rendered with the manifest's `query: { "backdrop": "<id>", "layer": "car" }`):
 *
 *   { id: "garage", name: "Garage", cameras: ["left", "front", "right", "rear"],
 *     scene: { image: "/scenes/garage.webp", fov: 42, eyeHeight: 1.1, distance: 6, reflection: 0.3, shadow: 0.8 } }
 *
 * The backdrop switch in the viewer appears as soon as there is more than one.
 */
export const BACKDROPS: Backdrop[] = [{ id: "studio", name: "Studio" }];

export const DEFAULT_BACKDROP = BACKDROPS[0];

export function getBackdrop(id: string | null | undefined): Backdrop {
  return BACKDROPS.find((backdrop) => backdrop.id === id) ?? DEFAULT_BACKDROP;
}

/** Exterior render path for a backdrop: `…/left.webp` → `…/left.garage.webp` (the studio keeps its own). */
export function backdropRender(src: string, backdrop: Backdrop): string {
  return backdrop.scene ? src.replace(/\.webp$/i, `.${backdrop.id}.webp`) : src;
}

/**
 * The vehicle as seen against a backdrop: its exterior cameras point at that backdrop's car layers and only
 * the views the backdrop offers remain.
 */
export function vehicleForBackdrop<T extends { cameras: { id: string; type: string; imageUrl: string; imageTemplate?: string }[] }>(
  vehicle: T,
  backdrop: Backdrop,
): T {
  if (!backdrop.scene) return vehicle;
  return {
    ...vehicle,
    cameras: vehicle.cameras
      .filter((camera) => camera.type !== "exterior" || !backdrop.cameras || backdrop.cameras.includes(camera.id))
      .map((camera) =>
        camera.type === "exterior"
          ? {
              ...camera,
              imageUrl: backdropRender(camera.imageUrl, backdrop),
              imageTemplate: camera.imageTemplate && backdropRender(camera.imageTemplate, backdrop),
            }
          : camera,
      ),
  };
}
