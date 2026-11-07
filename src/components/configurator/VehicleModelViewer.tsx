"use client";

import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, Environment, OrbitControls, useGLTF, useProgress, useTexture } from "@react-three/drei";
import * as THREE from "three";
import type { SurfaceFinish, Vehicle, VehicleModel } from "@/types/vehicle";
import type { SelectionValue } from "@/types/configuration";
import { findGroup, getSelectedIds } from "@/lib/configurator/lookup";
import { cn } from "@/lib/utils";
import type { Backdrop } from "@/lib/configurator/backdrops";
import { ShowroomStage } from "./ShowroomScene";
import { STUDIO_ENVIRONMENT_INTENSITY, STUDIO_HDRI, STUDIO_KEY_LIGHT } from "./studio-lighting";


/**
 * Real-time WebGL rendering of a glTF vehicle model: HDR studio environment,
 * clear-coated paint, orbit controls and camera presets. Paint, wheel and
 * interior colours from the configuration are applied to the materials named
 * in the vehicle's `model3d` definition. The same component powers the
 * offline render tool (`/tools/render`) that produces the image sets.
 */
export interface VehicleModelViewerProps {
  vehicle: Vehicle;
  selections: Record<string, SelectionValue>;
  /** Camera preset to frame (from `model3d.cameraPresets`); the orbit animates to it. */
  cameraId?: string;
  /** Orbit controls + auto-rotate (default true). `false` for deterministic renders. */
  interactive?: boolean;
  /**
   * Recolour the cabin (upholstery / stitching) from the interior selections
   * (default true). The live 360 view turns this off: the body model has open
   * door and window seams, so a light interior colour bleeds through as lines
   * on the exterior. The render tool keeps it for the interior image sets.
   */
  applyInterior?: boolean;
  /** Change this value to re-centre the camera on the current preset. */
  resetKey?: number;
  /** Called once the model is loaded and a few frames have been drawn. */
  onReady?: () => void;
  /** Scene around the car (a photographed showroom); default: the dark studio (transparent, the page shows through). */
  backdrop?: Backdrop;
  /**
   * Showroom photograph car layer: the car, its shadow and floor reflection on a transparent background, to be
   * laid over the showroom photograph (the render tool's `layer=car`).
   */
  carLayer?: boolean;
  className?: string;
}

type Preset = { azimuth: number; elevation: number; distance?: number; target?: [number, number, number]; fov?: number };

function selectedOption(vehicle: Vehicle, selections: Record<string, SelectionValue>, groupId: string) {
  const location = findGroup(vehicle, groupId);
  if (!location) return undefined;
  const selected = getSelectedIds(selections, groupId);
  return location.group.options.find((o) => selected.includes(o.id));
}

function selectedColor(vehicle: Vehicle, selections: Record<string, SelectionValue>, groupId: string): string | undefined {
  return selectedOption(vehicle, selections, groupId)?.colorHex;
}

function matches(materialName: string, patterns: string[] | undefined): boolean {
  if (!patterns || patterns.length === 0) return false;
  const name = materialName.toLowerCase();
  return patterns.some((pattern) => {
    if (pattern.startsWith("/") && pattern.lastIndexOf("/") > 0) {
      const body = pattern.slice(1, pattern.lastIndexOf("/"));
      const flags = pattern.slice(pattern.lastIndexOf("/") + 1);
      return new RegExp(body, flags).test(materialName);
    }
    return name.includes(pattern.toLowerCase());
  });
}

function presetPosition(preset: Preset, radius: number, fallbackDistance: number): THREE.Vector3 {
  const distance = radius * (preset.distance ?? fallbackDistance);
  const azimuth = THREE.MathUtils.degToRad(preset.azimuth);
  const elevation = THREE.MathUtils.degToRad(preset.elevation);
  return new THREE.Vector3(
    distance * Math.cos(elevation) * Math.sin(azimuth),
    distance * Math.sin(elevation),
    distance * Math.cos(elevation) * Math.cos(azimuth),
  );
}

const DEFAULT_PAINT_FINISH: Required<Pick<SurfaceFinish, "metalness" | "roughness" | "clearcoat" | "clearcoatRoughness">> = { metalness: 0.55, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.06 };

/** Car paint: metallic base with a glossy clear coat, like a real two-stage finish (frozen paints lower the clear coat). */
function toPaintMaterial(source: THREE.MeshStandardMaterial, hex: string): THREE.MeshPhysicalMaterial {
  const paint = new THREE.MeshPhysicalMaterial({
    name: source.name,
    color: new THREE.Color(`#${hex.replace(/^#/, "")}`),
    envMapIntensity: 1.2,
  });
  applyPaintFinish(paint, undefined);
  paint.userData.paint = true;
  return paint;
}

function applyPaintFinish(paint: THREE.MeshPhysicalMaterial, finish: SurfaceFinish | undefined) {
  paint.metalness = finish?.metalness ?? DEFAULT_PAINT_FINISH.metalness;
  paint.roughness = finish?.roughness ?? DEFAULT_PAINT_FINISH.roughness;
  paint.clearcoat = finish?.clearcoat ?? DEFAULT_PAINT_FINISH.clearcoat;
  paint.clearcoatRoughness = finish?.clearcoatRoughness ?? DEFAULT_PAINT_FINISH.clearcoatRoughness;
  paint.needsUpdate = true;
}

/** Plain (non-paint) finish: leather, Alcantara, aluminium, matt black… */
function applyPlainFinish(material: THREE.MeshStandardMaterial, finish: SurfaceFinish | undefined) {
  if (!finish) return;
  material.roughness = finish.roughness;
  material.metalness = finish.metalness ?? 0;
  if ("clearcoat" in material) (material as THREE.MeshPhysicalMaterial).clearcoat = finish.clearcoat ?? 0;
  material.needsUpdate = true;
}

/** Loaded upholstery textures keyed by URL, plus configured (tiled) clones keyed by `url@repeat`. */
type TextureBank = Map<string, THREE.Texture>;
const EMPTY_BANK: TextureBank = new Map();
const EMPTY_URLS: string[] = [];

function tiledTexture(bank: TextureBank, url: string | undefined, repeat: number): THREE.Texture | null {
  if (!url) return null;
  const source = bank.get(url);
  if (!source) return null;
  const key = `${url}@${repeat}`;
  let texture = bank.get(key);
  if (!texture) {
    texture = source.clone();
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeat, repeat);
    texture.colorSpace = THREE.NoColorSpace; // data maps; the grey albedo multiplies the colour linearly
    texture.needsUpdate = true;
    bank.set(key, texture);
  }
  return texture;
}

/**
 * Upholstery: structure from a tiling texture set (grain, nap) and a velvety
 * sheen for suede. Sheen needs the physical material, so the GLB's standard
 * material is swapped once; the returned material replaces it on the mesh.
 */
function applyUpholstery(source: THREE.MeshStandardMaterial, finish: SurfaceFinish | undefined, bank: TextureBank): THREE.MeshStandardMaterial {
  let material = source;
  if ((finish?.sheen || finish?.texture) && !(source as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial) {
    material = new THREE.MeshPhysicalMaterial({ name: source.name, color: source.color.clone() });
  }
  applyPlainFinish(material, finish);
  const texture = finish?.texture;
  const repeat = texture?.repeat ?? 1;
  material.map = tiledTexture(bank, texture?.albedo, repeat);
  material.normalMap = tiledTexture(bank, texture?.normal, repeat);
  material.normalScale.setScalar(texture?.normalScale ?? 1);
  material.roughnessMap = tiledTexture(bank, texture?.roughness, repeat);
  if ((material as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial) {
    const physical = material as THREE.MeshPhysicalMaterial;
    physical.sheen = finish?.sheen ?? 0;
    physical.sheenRoughness = finish?.sheenRoughness ?? 0.8;
  }
  material.needsUpdate = true;
  return material;
}

/** Suspends until the upholstery texture files are loaded, so renders never capture an untextured cabin. */
function UpholsteryTextures({ urls, children }: { urls: string[]; children: (bank: TextureBank) => ReactNode }) {
  const textures = useTexture(urls);
  const bank = useMemo(() => new Map(urls.map((url, index) => [url, textures[index]])), [urls, textures]);
  return <>{children(bank)}</>;
}

/** A configurable surface (mirror caps, rear fascia…) with the colour and finish of the selected option. */
interface Surface {
  materials: string[];
  color: string;
  finish?: SurfaceFinish;
  /** Render as car paint (clear-coated); true when the option inherits the body colour. */
  paintLike: boolean;
}

interface SceneProps {
  model: VehicleModel;
  colors: { paint?: string; wheels?: string; interior?: string; accent?: string };
  paintFinish?: SurfaceFinish;
  surfaces: Surface[];
  interiorFinish?: SurfaceFinish;
  /** Loaded upholstery textures (see `UpholsteryTextures`). */
  textures: TextureBank;
  preset?: Preset;
  animate: boolean;
  resetKey: number;
  onReady?: () => void;
  /** Framed by a showroom: the stage owns the camera and turns the car, so no framing here. */
  staged?: boolean;
  /** Also draw the car mirrored under the floor (its floor reflection, faded by the showroom's veils). */
  reflection?: boolean;
}

function VehicleScene({ model, colors, paintFinish, surfaces, interiorFinish, textures, preset, animate, resetKey, onReady, staged, reflection }: SceneProps) {
  const { scene } = useGLTF(model.url);
  const getThree = useThree((state) => state.get);
  const invalidate = useThree((state) => state.invalidate);
  // OrbitControls register themselves (makeDefault) after the first render: the framing below runs again once they
  // exist, otherwise they would start orbiting their default target (the floor) and the model would sit too high.
  const controlsReady = useThree((state) => Boolean(state.controls));
  // Canvas aspect ratio, rounded so URL-bar resizes on phones do not re-frame the camera on every pixel.
  const aspect = useThree((state) => Math.round((state.size.width / Math.max(1, state.size.height)) * 10) / 10);
  // Presets are tuned for a wide (~16:10) stage; narrower canvases need more distance for the same horizontal extent.
  const fit = Math.max(1, 1.6 / Math.max(0.5, aspect));
  const appliedFit = useRef(fit);
  const targetPosition = useRef<THREE.Vector3 | null>(null);
  const flyDeadline = useRef(0);
  const framesDrawn = useRef(0);
  const readyFired = useRef(false);

  // Clone once so recolouring never mutates drei's cached scene; centre on the floor.
  const { prepared, radius, height, size } = useMemo(() => {
    const clone = scene.clone(true);
    clone.traverse((object) => {
      if ((object as THREE.Mesh).isMesh) {
        const mesh = object as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.material = Array.isArray(mesh.material) ? mesh.material.map((m) => m.clone()) : mesh.material.clone();
      }
    });
    // Rims that share a material with other parts get their own copy so only they are recoloured.
    if (model.wheelMeshes?.length) {
      clone.traverse((object) => {
        if (!(object as THREE.Mesh).isMesh) return;
        let node: THREE.Object3D | null = object;
        let isWheel = false;
        while (node && !isWheel) {
          isWheel = matches(node.name, model.wheelMeshes);
          node = node.parent;
        }
        if (!isWheel) return;
        const mesh = object as THREE.Mesh;
        const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const copies = list.map((m) => {
          const copy = m.clone();
          copy.userData.wheel = true;
          return copy;
        });
        mesh.material = Array.isArray(mesh.material) ? copies : copies[0];
      });
    }
    const box = new THREE.Box3().setFromObject(clone);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    clone.position.set(-center.x, -box.min.y, -center.z);
    return { prepared: clone, radius: Math.max(size.x, size.y, size.z) / 2, height: size.y, size };
  }, [scene, model.wheelMeshes]);

  // Mirror image for the floor reflection: same geometry, materials synced after every recolour (below).
  const mirror = useMemo(() => (reflection ? prepared.clone(true) : null), [prepared, reflection]);

  // Frame the model on load, when the preset changes, or when a re-centre is requested.
  useEffect(() => {
    if (staged) return;
    const { camera, controls } = getThree();
    const fit = appliedFit.current;
    const fallbackDistance = (model.cameraDistance ?? 2.8) * fit;
    const target = preset?.target
      ? new THREE.Vector3(preset.target[0] * size.x, preset.target[1] * size.y, preset.target[2] * size.z)
      : new THREE.Vector3(0, height * 0.35, 0);
    const position = preset
      ? presetPosition(preset, radius, fallbackDistance).multiplyScalar(preset.distance ? fit : 1).add(target)
      : new THREE.Vector3(radius * fallbackDistance * 0.8, radius * 0.75, radius * fallbackDistance * 0.6);
    const perspective = camera as THREE.PerspectiveCamera;
    Object.assign(perspective, { near: radius / 200, far: radius * 50, fov: preset?.fov ?? 32 });
    perspective.updateProjectionMatrix();
    const orbit = controls as unknown as
      | { target?: THREE.Vector3; update?: () => void; minDistance?: number; maxDistance?: number }
      | null;
    if (orbit?.target) {
      orbit.target.copy(target);
      // Zoom limits relative to the model: never closer than 1.9x the bounding radius, never further than ~2.25x the framing distance.
      orbit.minDistance = radius * (model.minZoom ?? 1.9);
      orbit.maxDistance = radius * (model.maxZoom ?? fallbackDistance * 2.25);
      orbit.update?.();
    } else {
      camera.lookAt(target);
    }
    if (animate && framesDrawn.current > 0) {
      targetPosition.current = position;
      flyDeadline.current = performance.now() + 1200;
    } else {
      camera.position.copy(position);
      camera.lookAt(target);
      targetPosition.current = null;
    }
    // A new preset is a new frame for the render tool: report readiness again after a few draws.
    framesDrawn.current = Math.min(framesDrawn.current, 1);
    readyFired.current = false;
    invalidate();
  }, [staged, preset, resetKey, radius, height, size, animate, controlsReady, model.cameraDistance, model.minZoom, model.maxZoom, getThree, invalidate]);

  // Canvas aspect changed (fullscreen, rotation, resize): keep the user's orbit angle and only scale the
  // distance so the car still fits, instead of re-running the framing above (which would reset the view).
  useEffect(() => {
    const previous = appliedFit.current;
    if (staged || previous === fit) return;
    appliedFit.current = fit;
    const ratio = fit / previous;
    const { camera, controls } = getThree();
    const orbit = controls as unknown as { target?: THREE.Vector3; update?: () => void; maxDistance?: number } | null;
    const target = orbit?.target ?? new THREE.Vector3(0, height * 0.35, 0);
    camera.position.sub(target).multiplyScalar(ratio).add(target);
    targetPosition.current?.sub(target).multiplyScalar(ratio).add(target);
    if (orbit) {
      orbit.maxDistance = radius * (model.maxZoom ?? (model.cameraDistance ?? 2.8) * fit * 2.25);
      orbit.update?.();
    }
    invalidate();
  }, [staged, fit, radius, height, model.cameraDistance, model.maxZoom, getThree, invalidate]);

  // Apply configuration colours: materials are (re)assigned once, then their
  // colours ease towards the target over a few frames so a change is barely noticeable.
  const colorTargets = useRef(new Map<THREE.Material, THREE.Color>());
  // Layout effect: runs before the renderer draws the freshly loaded model, so the GLB's own paint never shows.
  useLayoutEffect(() => {
    const targets = colorTargets.current;
    prepared.traverse((object) => {
      if (!(object as THREE.Mesh).isMesh) return;
      const mesh = object as THREE.Mesh;
      const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const next = list.map((material) => {
        const standard = material as THREE.MeshStandardMaterial;
        if (!("color" in standard)) return material;
        // Specific configurable surfaces (mirror caps, rear fascia…) win over the generic paint match.
        const surface = surfaces.find((s) => matches(material.name, s.materials));
        if (surface) {
          if (surface.paintLike) {
            const paint = (standard.userData.paint ? standard : toPaintMaterial(standard, standard.color.getHexString())) as THREE.MeshPhysicalMaterial;
            applyPaintFinish(paint, surface.finish);
            targets.set(paint, new THREE.Color(surface.color));
            return paint;
          }
          applyPlainFinish(standard, surface.finish ?? (standard.userData.paint ? { roughness: 0.5 } : undefined));
          targets.set(standard, new THREE.Color(surface.color));
          return standard;
        }
        if (colors.paint && matches(material.name, model.paintMaterials)) {
          const paint = (standard.userData.paint ? standard : toPaintMaterial(standard, standard.color.getHexString())) as THREE.MeshPhysicalMaterial;
          applyPaintFinish(paint, paintFinish);
          targets.set(paint, new THREE.Color(colors.paint));
          return paint;
        }
        if (colors.wheels && (standard.userData.wheel || matches(material.name, model.wheelMaterials))) {
          standard.metalness = 0.8;
          standard.roughness = 0.28;
          targets.set(standard, new THREE.Color(colors.wheels));
        } else if (colors.accent && matches(material.name, model.accentMaterials)) {
          targets.set(standard, new THREE.Color(colors.accent));
        } else if (colors.interior && matches(material.name, model.interiorMaterials)) {
          const upholstery = applyUpholstery(standard, interiorFinish, textures);
          const colour = new THREE.Color(colors.interior);
          targets.set(upholstery, colour);
          // Suede sheen is a lighter tone of the upholstery colour.
          if ((upholstery as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial) {
            (upholstery as THREE.MeshPhysicalMaterial).sheenColor.copy(colour).lerp(new THREE.Color("#ffffff"), 0.35);
          }
          return upholstery;
        }
        return standard;
      });
      mesh.material = Array.isArray(mesh.material) ? next : next[0];
    });
    if (mirror) {
      const sources: THREE.Mesh[] = [];
      prepared.traverse((object) => {
        if ((object as THREE.Mesh).isMesh) sources.push(object as THREE.Mesh);
      });
      let index = 0;
      mirror.traverse((object) => {
        if ((object as THREE.Mesh).isMesh) (object as THREE.Mesh).material = sources[index++].material;
      });
    }
    if (!animate || framesDrawn.current === 0) {
      // Deterministic renders and the very first frame: snap immediately (no fade from the model's original colours).
      for (const [material, target] of targets) (material as THREE.MeshStandardMaterial).color.copy(target);
      targets.clear();
    }
    framesDrawn.current = Math.min(framesDrawn.current, 1);
    readyFired.current = false;
    invalidate();
  }, [prepared, mirror, colors.paint, colors.wheels, colors.interior, colors.accent, paintFinish, surfaces, interiorFinish, textures, model.paintMaterials, model.wheelMaterials, model.interiorMaterials, model.accentMaterials, animate, invalidate]);

  useFrame(({ camera }, delta) => {
    // Ease material colours towards their targets (~250 ms).
    const targets = colorTargets.current;
    if (targets.size > 0) {
      const t = Math.min(1, delta * 10);
      for (const [material, target] of targets) {
        const color = (material as THREE.MeshStandardMaterial).color;
        color.lerp(target, t);
        if (Math.abs(color.r - target.r) + Math.abs(color.g - target.g) + Math.abs(color.b - target.b) < 0.004) {
          color.copy(target);
          targets.delete(material);
        }
      }
      invalidate();
    }
    if (targetPosition.current) {
      camera.position.lerp(targetPosition.current, Math.min(1, delta * 4));
      // Auto-rotate keeps nudging the camera, so the fly-to may never converge exactly: also stop on a deadline,
      // otherwise the camera stays pinned and ignores drags.
      if (camera.position.distanceTo(targetPosition.current) < radius * 0.002 || performance.now() > flyDeadline.current) {
        targetPosition.current = null;
      }
      invalidate();
    }
    framesDrawn.current += 1;
    if (framesDrawn.current >= 4 && !readyFired.current) {
      readyFired.current = true;
      onReady?.();
    }
    if (framesDrawn.current < 4) invalidate();
  });

  return (
    <group rotation={[0, ((model.rotationY ?? 0) * Math.PI) / 180, 0]} scale={model.scale ?? 1}>
      <primitive object={prepared} />
      {mirror && (
        <group scale={[1, -1, 1]}>
          <primitive object={mirror} />
        </group>
      )}
    </group>
  );
}

/** DOM overlay (outside the Canvas) so it never needs a React root inside the WebGL tree. */
function LoadingOverlay() {
  const { active, progress } = useProgress();
  if (!active) return null;
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-live="polite">
      <div className="rounded-full bg-black/50 px-3 py-1.5 text-xs text-white/85 backdrop-blur">
        Loading 3D model… {Math.round(progress)}%
      </div>
    </div>
  );
}

export function VehicleModelViewer({
  vehicle,
  selections,
  cameraId,
  interactive = true,
  applyInterior = true,
  resetKey = 0,
  onReady,
  backdrop,
  carLayer = false,
  className,
}: VehicleModelViewerProps) {
  const model = vehicle.model3d;
  const colors = useMemo(() => {
    const interior = applyInterior ? selectedColor(vehicle, selections, "interior-color") : undefined;
    return {
      paint: selectedColor(vehicle, selections, "paint"),
      wheels: selectedColor(vehicle, selections, "wheels"),
      interior,
      // Tone-on-tone stitching has no colour of its own: accents follow the interior colour.
      accent: applyInterior ? (selectedColor(vehicle, selections, "stitching") ?? interior) : undefined,
    };
  }, [vehicle, selections, applyInterior]);
  const interiorFinish = useMemo(
    () => (applyInterior ? selectedOption(vehicle, selections, "interior-material")?.finish : undefined),
    [vehicle, selections, applyInterior],
  );
  const paintFinish = useMemo(() => selectedOption(vehicle, selections, "paint")?.finish, [vehicle, selections]);
  const surfaces = useMemo<Surface[]>(() => {
    const list: Surface[] = [];
    const finishOnly: { materials: string[]; finish: SurfaceFinish }[] = [];
    for (const [groupId, materials] of Object.entries(model?.colorGroups ?? {})) {
      let option = selectedOption(vehicle, selections, groupId);
      let paintLike = Boolean(option?.finish?.clearcoat);
      if (option?.inheritsColorFrom) {
        const sourceGroup = option.inheritsColorFrom;
        option = selectedOption(vehicle, selections, sourceGroup);
        paintLike = sourceGroup === "paint" || Boolean(option?.finish?.clearcoat);
      }
      if (option?.colorHex) list.push({ materials, color: option.colorHex, finish: option.finish, paintLike });
      else if (option?.finish) finishOnly.push({ materials, finish: option.finish });
    }
    // Finish-only options (an exhaust *material* next to an exhaust *colour* group on the same materials)
    // refine the surface the colour group created.
    for (const { materials, finish } of finishOnly) {
      const key = materials.join("|");
      const surface = list.find((s) => s.materials.join("|") === key);
      if (surface) surface.finish = { ...surface.finish, ...finish };
    }
    return list;
  }, [vehicle, selections, model]);
  // Every upholstery texture of the vehicle, loaded once with the model (only when the cabin is recoloured at all).
  const textureUrls = useMemo(() => {
    if (!applyInterior) return EMPTY_URLS;
    const urls = new Set<string>();
    for (const option of findGroup(vehicle, "interior-material")?.group.options ?? []) {
      const texture = option.finish?.texture;
      for (const url of [texture?.albedo, texture?.normal, texture?.roughness]) if (url) urls.add(url);
    }
    return [...urls].sort();
  }, [vehicle, applyInterior]);
  const preset = cameraId && model?.cameraPresets ? model.cameraPresets[cameraId] : undefined;
  // Interactive mode: the user orbits freely; presets are only used for the initial framing / "Center camera".
  // Without a camera the model opens on the vehicle's first preset (its first view).
  const entryPreset = preset ?? (model?.cameraPresets ? Object.values(model.cameraPresets)[0] : undefined);
  if (!model) return null;
  const scene = { model, colors, paintFinish, surfaces, interiorFinish, preset: entryPreset, animate: interactive, resetKey, onReady };
  const showroom = backdrop?.scene;
  const car =
    textureUrls.length > 0 ? (
      <UpholsteryTextures urls={textureUrls}>
        {(bank) => <VehicleScene {...scene} staged={Boolean(showroom)} reflection={Boolean(showroom?.reflection)} textures={bank} />}
      </UpholsteryTextures>
    ) : (
      <VehicleScene {...scene} staged={Boolean(showroom)} reflection={Boolean(showroom?.reflection)} textures={EMPTY_BANK} />
    );

  return (
    <div className={cn("relative", className)} data-testid="vehicle-model-viewer">
      <LoadingOverlay />
      <Canvas
        shadows
        frameloop={interactive ? "always" : "demand"}
        dpr={interactive ? [1, 1.75] : 1}
        gl={{
          antialias: true,
          alpha: true,
          preserveDrawingBuffer: !interactive,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 0.8,
        }}
        camera={{ fov: 32, position: [6, 2, 6] }}
      >
        <Suspense fallback={null}>
          {showroom ? (
            <ShowroomStage
              spec={showroom}
              azimuth={entryPreset?.azimuth ?? 0}
              interactive={interactive}
              carLayer={carLayer}
              resetKey={resetKey}
            >
              {car}
            </ShowroomStage>
          ) : (
            <>
              {/* HDR studio lighting + reflections (Poly Haven, CC0); the backdrop stays the page's own studio gradient. */}
              <Environment files={STUDIO_HDRI} background={false} environmentIntensity={STUDIO_ENVIRONMENT_INTENSITY} />
              {car}
              <ContactShadows opacity={0.7} scale={14} blur={2.2} far={4} resolution={1024} />
            </>
          )}
        </Suspense>
        {!showroom && (
          <directionalLight position={STUDIO_KEY_LIGHT.position} intensity={STUDIO_KEY_LIGHT.intensity} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0002} />
        )}
        {interactive && !showroom && (
          <OrbitControls
            makeDefault
            enablePan={false}
            minPolarAngle={0.35}
            maxPolarAngle={Math.PI / 2 - 0.03}
            autoRotate
            autoRotateSpeed={0.5}
            enableDamping
            dampingFactor={0.08}
          />
        )}
      </Canvas>
    </div>
  );
}

export function preloadVehicleModel(model: VehicleModel | undefined) {
  if (model) useGLTF.preload(model.url);
}
