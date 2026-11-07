/**
 * The light on the car, identical in the studio and in every showroom, so a paint looks the same whichever
 * backdrop it is seen against: a CC0 studio HDRI from Poly Haven (see public/hdr/ATTRIBUTION.md) for
 * reflections and fill, plus one shadow-casting key light. Both are fixed relative to the car.
 */
export const STUDIO_HDRI = "/hdr/studio_small_08_1k.hdr";
export const STUDIO_ENVIRONMENT_INTENSITY = 0.6;
export const STUDIO_KEY_LIGHT = { position: [6, 9, 5] as [number, number, number], intensity: 0.85 };
