import type { Vehicle } from "@/types/vehicle";

/**
 * TEST FIXTURE — photo-based demo vehicle.
 *
 * All options, prices and compatibility rules below are ILLUSTRATIVE demo data
 * created to exercise the configuration engine. They are not official manufacturer
 * options or prices, and not every listed combination is available from the
 * manufacturer. Replace this file (and the images under /public/cars) with real
 * catalogue data for production vehicles.
 */

const IMG = "/cars/demo-coupe";
const PLACEHOLDER = `${IMG}/placeholders`;

/** Test fixture: a photo-based vehicle with per-colour image variants. Images are not shipped. */
export const demoVehicle: Vehicle = {
  id: "demo-coupe",
  manufacturer: "Demo",
  model: "Coupe",
  variant: "GT — demo",
  year: 2023,
  description:
    "Sports coupe. This demo configuration uses illustrative options and pricing to showcase the Car Configurator engine.",
  basePrice: 128_000,
  currency: "EUR",
  heroImage: `${IMG}/exterior/front-three-quarter.jpg`,
  isDemoData: true,
  disclaimer:
    "Demo data. Options, prices and availability are illustrative and not official manufacturer information.",
  visualGroups: {
    exterior: ["paint", "wheels"],
    interior: ["interior-material", "interior-color"],
  },

  /**
   * DEMO 3D model: a generic CC0 low-poly sports car (Quaternius) that proves
   * the WebGL pipeline (orbit, lighting, live paint recolouring). —
   * swap in a licensed model via scripts/fetch-sketchfab-model.py.
   */
  model3d: {
    url: "/models/demo-coupe/vehicle.glb",
    paintMaterials: ["White"],
    cameraDistance: 2.9,
    rotationY: 35,
    notice: "Generic demo model — not the actual vehicle. Paint colour is applied live.",
    attribution: {
      title: "Sports Car (low-poly)",
      author: "Quaternius",
      license: "CC0 1.0",
      sourceUrl: "https://poly.pizza/m/1mkmFkAz5v",
    },
  },

  /**
   * Cameras point at photographs (not shipped; tests only resolve the paths).
   * Variants show a different photograph when a matching option is selected.
   */
  cameras: [
    {
      id: "front-three-quarter",
      name: "Front 3/4",
      type: "exterior",
      imageUrl: `${IMG}/exterior/front-three-quarter.jpg`,
      fallbackImageUrl: `${PLACEHOLDER}/front-three-quarter.svg`,
      variants: [
        { id: "front-red", when: { paint: "paint-red" }, imageUrl: `${IMG}/exterior/front-three-quarter--paint-red.jpg` },
        { id: "front-grey", when: { paint: "paint-grey" }, imageUrl: `${IMG}/exterior/front-three-quarter--paint-grey.jpg` },
        { id: "front-blue", when: { paint: "paint-blue" }, imageUrl: `${IMG}/exterior/front-three-quarter--paint-blue.jpg` },
        { id: "front-green", when: { paint: "paint-green" }, imageUrl: `${IMG}/exterior/front-three-quarter--paint-green.jpg` },
      ],
    },
    {
      id: "side",
      name: "Side profile",
      type: "exterior",
      imageUrl: `${IMG}/exterior/side.jpg`,
      fallbackImageUrl: `${PLACEHOLDER}/side.svg`,
      variants: [{ id: "side-grey", when: { paint: "paint-grey" }, imageUrl: `${IMG}/exterior/side--paint-grey.jpg` }],
    },
    {
      id: "rear-three-quarter",
      name: "Rear 3/4",
      type: "exterior",
      imageUrl: `${IMG}/exterior/rear-three-quarter.jpg`,
      fallbackImageUrl: `${PLACEHOLDER}/rear-three-quarter.svg`,
      variants: [
        { id: "rear34-grey", when: { paint: "paint-grey" }, imageUrl: `${IMG}/exterior/rear-three-quarter--paint-grey.jpg` },
        { id: "rear34-blue", when: { paint: "paint-blue" }, imageUrl: `${IMG}/exterior/rear-three-quarter--paint-blue.jpg` },
        { id: "rear34-green", when: { paint: "paint-green" }, imageUrl: `${IMG}/exterior/rear-three-quarter--paint-green.jpg` },
      ],
    },
    {
      id: "rear",
      name: "Rear",
      type: "exterior",
      imageUrl: `${IMG}/exterior/rear.jpg`,
      fallbackImageUrl: `${PLACEHOLDER}/rear.svg`,
      variants: [
        { id: "rear-red", when: { paint: "paint-red" }, imageUrl: `${IMG}/exterior/rear--paint-red.jpg` },
        { id: "rear-grey", when: { paint: "paint-grey" }, imageUrl: `${IMG}/exterior/rear--paint-grey.jpg` },
      ],
    },
    {
      id: "interior-dashboard",
      name: "Dashboard",
      type: "interior",
      imageUrl: `${IMG}/interior/dashboard.jpg`,
      fallbackImageUrl: `${PLACEHOLDER}/interior-dashboard.svg`,
      variants: [
        {
          id: "dashboard-alcantara",
          when: { "interior-material": "mat-alcantara" },
          imageUrl: `${IMG}/interior/dashboard--mat-alcantara.jpg`,
        },
        {
          id: "dashboard-bordeaux",
          when: { "interior-color": "int-bordeaux" },
          imageUrl: `${IMG}/interior/dashboard--int-bordeaux.jpg`,
        },
        {
          id: "dashboard-cognac",
          when: { "interior-color": "int-cognac" },
          imageUrl: `${IMG}/interior/dashboard--int-cognac.jpg`,
        },
      ],
    },
    {
      id: "interior-seats",
      name: "Seats",
      type: "interior",
      imageUrl: `${IMG}/interior/seats.jpg`,
      fallbackImageUrl: `${PLACEHOLDER}/interior-seats.svg`,
      variants: [
        {
          id: "seats-alcantara",
          when: { "interior-material": "mat-alcantara" },
          imageUrl: `${IMG}/interior/seats--mat-alcantara.jpg`,
        },
      ],
    },
  ],

  categories: [
    {
      id: "exterior",
      index: "01",
      name: "Exterior",
      description: "Paint, trim, wheels and exterior packages.",
      groups: [
        {
          id: "paint",
          name: "Body paint",
          selection: "single",
          required: true,
          display: "swatch",
          options: [
            { id: "paint-white", name: "Alpine White", price: 0, colorHex: "#f1f0ea" },
            { id: "paint-red", name: "Signal Red", price: 2_800, colorHex: "#b1121c", badge: "Popular" },
            { id: "paint-grey", name: "Arctic Grey Metallic", price: 1_900, colorHex: "#9ea3a8" },
            { id: "paint-blue", name: "Atlantic Blue Metallic", price: 3_400, colorHex: "#1f4fb0" },
            { id: "paint-green", name: "Python Green", price: 4_200, colorHex: "#c3d64a" },
          ],
        },
        {
          id: "exterior-trim",
          name: "Exterior trim",
          selection: "single",
          required: true,
          display: "card",
          options: [
            { id: "trim-satin-black", name: "Satin Black", price: 0, description: "Window surrounds, mirror bases and badges in satin black." },
            { id: "trim-chrome", name: "Bright Chrome", price: 850, description: "Polished chrome window surrounds and detailing." },
            { id: "trim-carbon", name: "Carbon Fibre", price: 2_400, description: "Exposed carbon mirror caps and side skirt inlays." },
          ],
        },
        {
          id: "wheels",
          name: "Wheels",
          selection: "single",
          required: true,
          display: "card",
          options: [
            { id: "wheels-classic", name: "19″ / 20″ Classic V-Spoke", price: 0, description: "Five twin-spoke design, silver finish." },
            { id: "wheels-sport", name: "20″ / 21″ Sport Design", price: 3_200, description: "Ten-spoke design, satin platinum finish.", badge: "Popular" },
            { id: "wheels-forged", name: "20″ / 21″ Forged Lightweight", price: 5_600, description: "Forged centre-lock style wheels, dark finish." },
          ],
        },
        {
          id: "carbon-package",
          name: "Carbon-fibre package",
          selection: "single",
          required: false,
          display: "toggle",
          options: [
            { id: "carbon-exterior-package", name: "Carbon Exterior Package", price: 6_900, description: "Front spoiler lip, rear diffuser and air intake grilles in visible carbon. Requires carbon fibre exterior trim." },
          ],
        },
        {
          id: "window-tint",
          name: "Window tint",
          selection: "single",
          required: true,
          display: "card",
          options: [
            { id: "tint-standard", name: "Standard glass", price: 0 },
            { id: "tint-privacy", name: "Privacy glass", price: 650, description: "Darkened rear side and rear windows." },
          ],
        },
        {
          id: "paint-protection",
          name: "Paint protection",
          selection: "single",
          required: false,
          display: "card",
          options: [
            { id: "ppf-front", name: "Front Protection Film", price: 1_900, description: "Transparent film on bonnet, bumper and mirrors." },
            { id: "ppf-full", name: "Full Body Protection Film", price: 4_800, description: "Transparent film on all painted panels." },
          ],
        },
      ],
    },
    {
      id: "interior",
      index: "02",
      name: "Interior",
      cameraType: "interior",
      description: "Materials, colours, seats and interior details.",
      groups: [
        {
          id: "interior-material",
          name: "Interior material",
          selection: "single",
          required: true,
          display: "material",
          options: [
            { id: "mat-leather", name: "Leather", price: 0, description: "Smooth leather on seats, dashboard and door panels.", colorHex: "#2a2420" },
            { id: "mat-alcantara", name: "Alcantara", price: 1_500, description: "Suede-like microfibre seat centres and headliner.", colorHex: "#1f1f22" },
            { id: "mat-fabric", name: "Sport Fabric", price: 0, description: "Breathable woven sport cloth seat centres.", colorHex: "#3a3d42" },
          ],
        },
        {
          id: "interior-color",
          name: "Interior colour",
          selection: "single",
          required: true,
          display: "swatch",
          options: [
            { id: "int-black", name: "Black", price: 0, colorHex: "#141414" },
            { id: "int-bordeaux", name: "Bordeaux Red", price: 900, colorHex: "#5c1b24" },
            { id: "int-cognac", name: "Cognac", price: 900, colorHex: "#8a5a2c" },
          ],
        },
        {
          id: "seats",
          name: "Seats",
          selection: "single",
          required: true,
          display: "card",
          options: [
            { id: "seats-sport", name: "Sport Seats (4-way)", price: 0, description: "Electric height and backrest adjustment." },
            { id: "seats-sport-plus", name: "Sport Seats Plus (18-way)", price: 2_100, description: "Full electric adjustment with memory and heating." },
            { id: "seats-bucket", name: "Full Bucket Seats", price: 5_200, description: "Fixed-back carbon shell seats. Not available with sport fabric." },
          ],
        },
        {
          id: "stitching",
          name: "Stitching",
          selection: "single",
          required: true,
          display: "card",
          options: [
            { id: "stitch-tone", name: "Tone-on-tone", price: 0 },
            { id: "stitch-contrast", name: "Contrast Stitching", price: 750, description: "Contrasting thread on seats, dashboard and doors." },
            { id: "stitch-classic", name: "Classic Deviated Stitching", price: 1_200, description: "Heritage-style deviated stitching. Leather and sport fabric only." },
          ],
        },
        {
          id: "interior-trim",
          name: "Interior trim",
          selection: "single",
          required: true,
          display: "card",
          options: [
            { id: "itrim-aluminium", name: "Brushed Aluminium", price: 0 },
            { id: "itrim-carbon", name: "Carbon Fibre", price: 1_800 },
            { id: "itrim-walnut", name: "Dark Walnut", price: 1_400 },
          ],
        },
      ],
    },
    {
      id: "technology",
      index: "03",
      name: "Technology",
      description: "Brakes, tyres, driver assistance and steering.",
      groups: [
        {
          id: "brakes",
          name: "Brake system",
          selection: "single",
          required: true,
          display: "card",
          options: [
            { id: "brakes-steel", name: "High-Performance Steel Brakes", price: 0 },
            { id: "brakes-ceramic", name: "Ceramic Composite Brakes", price: 8_900, description: "Lighter, fade-resistant ceramic discs. Requires 20″/21″ wheels." },
          ],
        },
        {
          id: "tires",
          name: "Tyres",
          selection: "single",
          required: true,
          display: "card",
          options: [
            { id: "tires-summer", name: "Summer Performance", price: 0 },
            { id: "tires-all-season", name: "All-Season", price: 0 },
            { id: "tires-track", name: "Track-Focused", price: 1_600, description: "Semi-slick compound for circuit use." },
          ],
        },
        {
          id: "safety",
          name: "Safety & assistance",
          selection: "multiple",
          required: false,
          display: "card",
          options: [
            { id: "safety-lane", name: "Lane Keep Assist", price: 700 },
            { id: "safety-surround", name: "Surround View Camera", price: 1_100 },
            { id: "safety-night", name: "Night Vision Assist", price: 2_300 },
          ],
        },
        {
          id: "steering",
          name: "Steering assistance",
          selection: "single",
          required: true,
          display: "card",
          options: [
            { id: "steer-standard", name: "Power Steering Plus", price: 0 },
            { id: "steer-rear-axle", name: "Rear-Axle Steering", price: 2_400, description: "Improved agility at low speed and stability at high speed." },
          ],
        },
      ],
    },
    {
      id: "media",
      index: "04",
      name: "Media",
      cameraType: "interior",
      description: "Infotainment and audio.",
      groups: [
        {
          id: "infotainment",
          name: "Infotainment system",
          selection: "single",
          required: true,
          display: "card",
          options: [
            { id: "info-standard", name: "10.9″ Touch Infotainment", price: 0, description: "Navigation, smartphone integration and voice control." },
            { id: "info-premium", name: "Premium Navigation + Head-Up Display", price: 2_900, description: "Adds head-up display and online traffic services." },
          ],
        },
        {
          id: "audio",
          name: "Audio package",
          selection: "single",
          required: true,
          display: "card",
          options: [
            { id: "audio-standard", name: "Standard Audio (8 speakers)", price: 0 },
            { id: "audio-premium", name: "Premium Surround (14 speakers)", price: 1_500 },
            { id: "audio-high-end", name: "High-End 3D Surround", price: 4_900, badge: "Premium" },
          ],
        },
      ],
    },
    {
      id: "engine",
      index: "05",
      name: "Engine",
      description: "Performance and exhaust.",
      groups: [
        {
          id: "performance-package",
          name: "Performance package",
          selection: "single",
          required: false,
          display: "toggle",
          options: [
            { id: "perf-package", name: "Performance Package", price: 7_800, description: "Sport chassis, dynamic engine mounts and additional cooling. Requires the sport exhaust." },
          ],
        },
        {
          id: "exhaust",
          name: "Exhaust system",
          selection: "single",
          required: true,
          display: "card",
          options: [
            { id: "exhaust-standard", name: "Standard Exhaust", price: 0 },
            { id: "exhaust-sport", name: "Sport Exhaust", price: 3_100, description: "Switchable valves with a more emotional sound." },
          ],
        },
      ],
    },
    {
      id: "extras",
      index: "06",
      name: "Extras",
      description: "Accessories and protection.",
      groups: [
        {
          id: "accessories",
          name: "Accessories",
          selection: "multiple",
          required: false,
          display: "card",
          options: [
            { id: "acc-cover", name: "Indoor Car Cover", price: 450 },
            { id: "acc-travel", name: "Travel Luggage Set", price: 1_200, description: "Four-piece fitted luggage for the front compartment." },
            { id: "acc-charger", name: "Battery Maintainer", price: 220 },
            { id: "acc-protection", name: "Extended Protection Package", price: 2_600, description: "Additional protection for wheels, paint and interior." },
          ],
        },
      ],
    },
  ],

  defaults: {
    paint: "paint-white",
    "exterior-trim": "trim-satin-black",
    wheels: "wheels-classic",
    "window-tint": "tint-standard",
    "interior-material": "mat-leather",
    "interior-color": "int-black",
    seats: "seats-sport",
    stitching: "stitch-tone",
    "interior-trim": "itrim-aluminium",
    brakes: "brakes-steel",
    tires: "tires-summer",
    safety: [],
    steering: "steer-standard",
    infotainment: "info-standard",
    audio: "audio-standard",
    exhaust: "exhaust-standard",
    accessories: [],
  },

  rules: [
    { type: "requires", optionId: "carbon-exterior-package", requires: "trim-carbon", message: "The Carbon Exterior Package requires carbon fibre exterior trim." },
    { type: "requires", optionId: "perf-package", requires: "exhaust-sport", message: "The Performance Package requires the sport exhaust." },
    { type: "excludes", optionId: "brakes-ceramic", excludes: "wheels-classic", message: "Ceramic brakes require 20″/21″ wheels." },
    { type: "excludes", optionId: "mat-alcantara", excludes: "stitch-classic", message: "Classic deviated stitching is not available with Alcantara." },
    { type: "excludes", optionId: "seats-bucket", excludes: "mat-fabric", message: "Full bucket seats are not available with sport fabric." },
  ],
};
