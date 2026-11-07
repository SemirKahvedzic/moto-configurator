import type { ConfigurationOption, SurfaceFinish, Vehicle } from "@/types/vehicle";

/**
 * SPORTS BIKE — sample motorcycle for the client presentation.
 *
 * The 3D model is a stand-in until the client supplies their own: "Sports Bike"
 * by Futurealiti on Sketchfab (CC BY 4.0, attribution required, see
 * `model3d.attribution`). Exterior options only: paint, exhaust colour and
 * material, seat material and colour. Every combination is pre-rendered for
 * four cameras (scripts/render-sets/sports-bike.json) and the live 3D mode
 * recolours the same model. Prices are not published (quotes on request).
 *
 * Model materials (Sketchfab names): `carpaint_red` = fairings and tank,
 * `paintRed` = trellis frame and wheels (kept red), `metal_rough` = exhaust
 * silencers, `leather_black` = seat.
 */

const RENDERS = "/renders/sports-bike";
const TEMPLATE = `${RENDERS}/{paint}/{exhaust-color}/{exhaust-material}/{seat-material}/{seat-color}`;
const DEFAULT_RENDER = `${RENDERS}/paint-racing-red/exhaust-natural/exhaust-titanium/seat-leather/seat-black`;

const CAMERAS = [
  { id: "left", name: "Left" },
  { id: "front", name: "Front" },
  { id: "right", name: "Right" },
  { id: "rear", name: "Rear" },
] as const;

// Paint finishes (clear-coated paint shader in the 3D view and the renders).
const SOLID: SurfaceFinish = { metalness: 0.15, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05 };
const METALLIC: SurfaceFinish = { metalness: 0.6, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.05 };
const MATT: SurfaceFinish = { metalness: 0.35, roughness: 0.65, clearcoat: 0.2, clearcoatRoughness: 0.6 };

const PAINTS: ConfigurationOption[] = [
  { id: "paint-racing-red", name: "Racing Red", price: 0, colorHex: "#b0141c", description: "Solid", finish: SOLID },
  { id: "paint-pearl-white", name: "Pearl White", price: 0, colorHex: "#e8e8e4", description: "Solid", finish: SOLID },
  { id: "paint-titanium-grey", name: "Titanium Grey", price: 0, colorHex: "#6c7076", description: "Metallic", finish: METALLIC },
  { id: "paint-ocean-blue", name: "Ocean Blue", price: 0, colorHex: "#1d3c78", description: "Metallic", finish: METALLIC },
  { id: "paint-stealth-black", name: "Stealth Black", price: 0, colorHex: "#1b1c1f", description: "Matt", badge: "Matt", finish: MATT },
];

export const sportsBike: Vehicle = {
  id: "sports-bike",
  manufacturer: "Sports",
  model: "Bike",
  variant: "Sample model",
  year: 2026,
  description:
    "A sample sports motorcycle for the configurator demo. Choose the paint, the exhaust colour and material, and the seat material and colour.",
  basePrice: 0,
  currency: "EUR",
  showPrices: false,
  heroImage: `${DEFAULT_RENDER}/left.webp`,
  isDemoData: true,
  visualGroups: {
    exterior: ["paint", "exhaust-color", "exhaust-material", "seat-material", "seat-color"],
    interior: [],
  },

  model3d: {
    url: "/models/sports-bike/vehicle.glb",
    paintMaterials: ["/^carpaint_red$/"],
    colorGroups: {
      "exhaust-color": ["/^metal_rough$/"],
      "exhaust-material": ["/^metal_rough$/"],
      "seat-color": ["/^leather_black$/"],
      "seat-material": ["/^leather_black$/"],
    },
    cameraDistance: 2.6,
    cameraPresets: {
      left: { azimuth: 58, elevation: 9, distance: 3.05, target: [0, 0.45, 0] },
      front: { azimuth: 0, elevation: 6, distance: 3.1, target: [0, 0.45, 0] },
      right: { azimuth: 302, elevation: 9, distance: 3.05, target: [0, 0.45, 0] },
      rear: { azimuth: 180, elevation: 8, distance: 3.1, target: [0, 0.45, 0] },
    },
    notice: "Sample model: the client's motorcycle will replace it.",
    attribution: {
      title: "Sports Bike",
      author: "Futurealiti",
      license: "CC BY 4.0",
      sourceUrl: "https://sketchfab.com/3d-models/sports-bike-a80259b859c842d5824c25c61e0fc421",
    },
  },

  cameras: CAMERAS.map(({ id, name }) => ({
    id,
    name,
    type: "exterior" as const,
    imageUrl: `${DEFAULT_RENDER}/${id}.webp`,
    imageTemplate: `${TEMPLATE}/${id}.webp`,
  })),

  // Three short categories (one tab each in the options panel): paint, exhaust, seat.
  categories: [
    {
      id: "paint",
      index: "01",
      name: "Paint",
      description: "Solid, metallic and matt finishes.",
      groups: [
        {
          id: "paint",
          name: "Paint",
          selection: "single",
          required: true,
          display: "swatch",
          options: PAINTS,
        },
      ],
    },
    {
      id: "exhaust",
      index: "02",
      name: "Exhaust",
      description: "Colour and material of the silencers.",
      groups: [
        {
          id: "exhaust-color",
          name: "Exhaust colour",
          selection: "single",
          required: true,
          display: "card",
          focusCamera: "right",
          options: [
            { id: "exhaust-natural", name: "Natural metal", price: 0, colorHex: "#c2c5ca" },
            { id: "exhaust-black", name: "Black ceramic", price: 0, colorHex: "#1c1d20" },
          ],
        },
        {
          id: "exhaust-material",
          name: "Exhaust material",
          selection: "single",
          required: true,
          display: "card",
          focusCamera: "right",
          options: [
            { id: "exhaust-titanium", name: "Titanium", description: "Satin, lightweight", price: 0, finish: { metalness: 1, roughness: 0.42 } },
            { id: "exhaust-steel", name: "Stainless steel", description: "Polished", price: 0, finish: { metalness: 1, roughness: 0.14 } },
          ],
        },
      ],
    },
    {
      id: "seat",
      index: "03",
      name: "Seat",
      description: "Material and colour of the seat.",
      groups: [
        {
          id: "seat-material",
          name: "Seat material",
          selection: "single",
          required: true,
          display: "card",
          focusCamera: "left",
          options: [
            { id: "seat-leather", name: "Leather", description: "Smooth, low sheen", price: 0, finish: { metalness: 0, roughness: 0.5 } },
            { id: "seat-alcantara", name: "Alcantara", description: "Matt suede, extra grip", price: 0, finish: { metalness: 0, roughness: 0.97 } },
          ],
        },
        {
          id: "seat-color",
          name: "Seat colour",
          selection: "single",
          required: true,
          display: "swatch",
          focusCamera: "left",
          options: [
            { id: "seat-black", name: "Black", price: 0, colorHex: "#151517" },
            { id: "seat-tan", name: "Tan", price: 0, colorHex: "#8a5a34" },
          ],
        },
      ],
    },
  ],

  defaults: {
    paint: "paint-racing-red",
    "exhaust-color": "exhaust-natural",
    "exhaust-material": "exhaust-titanium",
    "seat-material": "seat-leather",
    "seat-color": "seat-black",
  },

  rules: [],
};
