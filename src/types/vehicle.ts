/**
 * Vehicle catalog types.
 *
 * Everything the configurator renders is derived from a `Vehicle` definition:
 * cameras (images), configuration categories, option groups, options, default
 * selections and compatibility rules. Adding a new vehicle means adding a new
 * definition that satisfies these types — no UI changes are required.
 */

export type CameraType = "exterior" | "interior";

export type SelectionMode = "single" | "multiple";

/** How an option group is rendered in the sidebar. */
export type OptionDisplay = "card" | "swatch" | "material" | "toggle";

/**
 * An alternative image for a camera that is shown when the given selections
 * are active (e.g. a photo of the car in a different paint colour).
 */
export interface ImageVariant {
  id: string;
  /** Map of groupId -> optionId that must all be selected for this variant. */
  when: Record<string, string>;
  imageUrl: string;
  thumbnailUrl?: string;
}

export interface VehicleCamera {
  id: string;
  name: string;
  type: CameraType;
  imageUrl: string;
  /**
   * Render-set template: a URL whose `{groupId}` placeholders are replaced
   * with the selected option IDs, e.g.
   * `/renders/<vehicle>/{paint}/{mirror-caps}/side.webp`. Every combination of the
   * referenced groups must exist (generate them with
   * scripts/render-model-set.py or a render service). When set, the image
   * always reflects those groups, so every thumbnail shows the chosen colour.
   */
  imageTemplate?: string;
  thumbnailUrl?: string;
  /** Shown when the main image fails to load. */
  fallbackImageUrl?: string;
  variants?: ImageVariant[];
  /**
   * groupId -> option IDs: the camera is offered only while each listed group
   * has one of these options selected (a view photographed for some options
   * only). Its `imageTemplate` then needs images for these options only.
   */
  availableFor?: Record<string, string[]>;
}

/**
 * Tiling PBR texture set that gives a surface its structure (leather grain,
 * suede nap). The colour still comes from the selected option; the albedo is
 * a grey map that only adds mottling.
 */
export interface SurfaceTexture {
  /** Tangent-space (OpenGL convention) normal map URL. */
  normal?: string;
  /** Roughness map URL, multiplied with `roughness`. */
  roughness?: string;
  /** Grey albedo URL, multiplied with the option colour. */
  albedo?: string;
  /** Tiles per UV unit of the model (depends on the model's UV scale). */
  repeat: number;
  /** Normal map strength (default 1). */
  normalScale?: number;
}

/** PBR surface parameters applied to 3D materials. A `clearcoat` > 0 renders the surface as car paint. */
export interface SurfaceFinish {
  roughness: number;
  metalness?: number;
  clearcoat?: number;
  clearcoatRoughness?: number;
  /** Fabric sheen 0–1: the velvety rim light of suede / microfibre (upholstery only). */
  sheen?: number;
  sheenRoughness?: number;
  /** Texture set for the surface structure (upholstery only). */
  texture?: SurfaceTexture;
}

export interface ConfigurationOption {
  id: string;
  name: string;
  description?: string;
  /** Additional price in the vehicle currency (0 = included). */
  price: number;
  /** Swatch colour for paint / interior colour options. */
  colorHex?: string;
  /** Optional material / wheel thumbnail. */
  imageUrl?: string;
  /** Short marketing badge, e.g. "Popular" or "New". */
  badge?: string;
  /** Surface finish applied to the 3D materials of this option's group (matte Alcantara vs. glossy leather, metallic vs. frozen paint). */
  finish?: SurfaceFinish;
  /**
   * Take the colour (and finish) of the option selected in another group,
   * e.g. "body colour" mirror caps inherit from the `paint` group.
   */
  inheritsColorFrom?: string;
}

export interface OptionGroup {
  id: string;
  name: string;
  description?: string;
  selection: SelectionMode;
  /** A required single-select group always has exactly one option selected. */
  required: boolean;
  display: OptionDisplay;
  /**
   * Show only the options compatible with the current selections (their
   * `requires` targets selected, nothing selected that `excludes` them), e.g.
   * upholstery colour codes that belong to the chosen material.
   */
  hideIncompatible?: boolean;
  /**
   * Camera shown when an option of this group is chosen in the photo view (e.g. the rear for the rear
   * fascia), so the change is in sight. The live 3D view keeps its framing.
   */
  focusCamera?: string;
  options: ConfigurationOption[];
}

export interface ConfigurationCategory {
  id: string;
  /** Display index such as "01". */
  index: string;
  name: string;
  description?: string;
  /**
   * Camera type that best shows this category. The viewer switches to a
   * camera of this type when the category is opened or one of its options
   * is selected. Defaults to "exterior".
   */
  cameraType?: CameraType;
  groups: OptionGroup[];
}

/**
 * Compatibility rules reference option IDs (which are unique per vehicle).
 *
 * - `requires`: selecting `optionId` automatically selects `requires`.
 *   Deselecting `requires` later deselects `optionId` as well.
 * - `excludes`: `optionId` and `excludes` can never be selected together.
 *   Selecting one removes the other (a required single group falls back to
 *   its default or first compatible option).
 */
export type CompatibilityRule =
  | { type: "requires"; optionId: string; requires: string; message?: string }
  | { type: "excludes"; optionId: string; excludes: string; message?: string };

export interface ImageAttribution {
  title: string;
  author: string;
  license: string;
  sourceUrl: string;
}

/**
 * Optional real-time 3D model (glTF/GLB) rendered with WebGL as an
 * alternative to the photo cameras. Paint selections recolour the materials
 * matched by `paintMaterials`.
 */
export interface VehicleModel {
  url: string;
  /** Material names (case-insensitive substrings or regex) that receive the body paint colour. */
  paintMaterials: string[];
  /** Material names that receive the interior colour (optional). */
  interiorMaterials?: string[];
  /**
   * Material names for interior accents (piping / stitching / trim strips).
   * They take the selected stitching option's `colorHex`, falling back to the
   * interior colour when the option has none (tone-on-tone).
   */
  accentMaterials?: string[];
  /** Material names that receive the selected wheel option's `colorHex` (optional). */
  wheelMaterials?: string[];
  /**
   * Mesh/node names (substrings or `/regex/`) whose materials receive the wheel
   * colour. Use this when rims share a material with other parts (e.g. brakes):
   * the material is cloned per matched mesh so only the rims change.
   */
  wheelMeshes?: string[];
  /**
   * Additional configurable surfaces: option group ID -> material names that
   * take the selected option's `colorHex` and `finish` (e.g. mirror caps, rear
   * fascia). Options may inherit the body paint via `inheritsColorFrom`.
   */
  colorGroups?: Record<string, string[]>;
  /**
   * The model file is a confidential client asset that only exists locally.
   * The catalog removes `model3d` unless `NEXT_PUBLIC_LOCAL_MODELS=1`, so
   * deployments offer the rendered image set only.
   */
  private?: boolean;
  /** Uniform scale applied to the loaded scene (default 1). */
  scale?: number;
  /** Rotation around Y in degrees so the car faces the camera nicely (default 0). */
  rotationY?: number;
  /** Camera distance multiplier relative to the model's bounding sphere (default 2.8). */
  cameraDistance?: number;
  /** Closest orbit distance as a multiple of the bounding radius (default 1.9 — the car fills the view without clipping into the bodywork). */
  minZoom?: number;
  /** Farthest orbit distance as a multiple of the bounding radius (default 2.5 × `cameraDistance`). */
  maxZoom?: number;
  /**
   * Orbit presets keyed by camera ID: the 3D view animates to the preset when
   * a camera thumbnail is clicked, and the render script uses them to produce
   * the image set. Angles in degrees; `distance` multiplies the bounding radius.
   */
  cameraPresets?: Record<
    string,
    {
      azimuth: number;
      elevation: number;
      distance?: number;
      /** Look-at point relative to the model's bounding box: fractions of its size, origin at floor centre (default [0, 0.35, 0]). */
      target?: [number, number, number];
      /** Field of view in degrees (default 32; interiors use wider angles). */
      fov?: number;
    }
  >;
  /** Shown as a notice when the model is not the actual vehicle. */
  notice?: string;
  attribution: ImageAttribution;
}

export interface Vehicle {
  id: string;
  /** Optional WebGL model; when present the viewer offers a "3D" mode. */
  model3d?: VehicleModel;
  manufacturer: string;
  model: string;
  variant: string;
  year?: number;
  description: string;
  basePrice: number;
  /** ISO 4217 currency code. */
  currency: string;
  heroImage: string;
  cameras: VehicleCamera[];
  categories: ConfigurationCategory[];
  /** groupId -> optionId (single) or optionId[] (multiple). */
  defaults: Record<string, string | string[]>;
  rules: CompatibilityRule[];
  /**
   * Groups whose selection would visibly change the car in exterior or
   * interior cameras. Used to decide when the preview image is only
   * "representative" of the current configuration.
   */
  visualGroups: Record<CameraType, string[]>;
  /** Demo vehicles use illustrative data that is not official manufacturer data. */
  isDemoData: boolean;
  /** Show prices (base price, option prices, totals). Default `true`; `false` for vehicles priced on request. */
  showPrices?: boolean;
  disclaimer?: string;
  attributions?: ImageAttribution[];
}

export type VehicleSummary = Pick<
  Vehicle,
  | "id"
  | "manufacturer"
  | "model"
  | "variant"
  | "year"
  | "description"
  | "basePrice"
  | "currency"
  | "heroImage"
  | "isDemoData"
  | "showPrices"
>;
