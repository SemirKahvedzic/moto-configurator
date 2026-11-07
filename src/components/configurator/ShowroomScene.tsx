"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, Environment, PerspectiveCamera, useTexture } from "@react-three/drei";
import * as THREE from "three";
import { SCENE_ASPECT, type ShowroomScene } from "@/lib/configurator/backdrops";
import { STUDIO_ENVIRONMENT_INTENSITY, STUDIO_HDRI, STUDIO_KEY_LIGHT } from "./studio-lighting";

/**
 * A photographed showroom behind the car. The photograph is a fixed, level architectural shot, so the car is
 * filmed by a camera matched to it (field of view, eye height, distance; level, so the horizon sits on the
 * photograph's centre line) and stands on the photographed floor at the origin. The views are not a camera
 * moving round the car but the car turned on the spot, like on a turntable: the room stays where it is.
 *
 * The car is lit like in the studio, whatever the room, so a colour looks the same on every backdrop.
 *
 * - Live 3D view: the photograph fills the canvas (cropped like CSS `object-fit: cover`, the camera crops
 *   exactly the same way), drag turns the car.
 * - Photographs (`carLayer`): the car, its contact shadow and its floor reflection on a transparent background,
 *   shown over the same photograph in the configurator.
 *
 * The floor reflection is the car mirrored under the floor, faded into the photograph by veil layers: the
 * floor itself (strong near the car, opaque a few metres away) and haze planes below it (the deeper a part of
 * the mirrored car, the more of them cover it). In the live view the veils are painted with the photograph's
 * own pixels; in the car layer they erase the mirrored car by the same amount, which composites to the same
 * picture over the photograph.
 */

/** Depths (m) of the haze planes under the floor. */
const HAZE_DEPTHS = [0.06, 0.15, 0.27, 0.42, 0.6, 0.85];
const HAZE_OPACITY = 0.4;
const FLOOR_RADIUS = 30;
/**
 * The floor sits a little above y = 0: the tyres are modelled with flat contact patches a few millimetres deep,
 * which would otherwise show as dark flecks under the wheels. The contact shadows lie just above the floor
 * (their cameras look up from there, so the floor is out of their view).
 */
const FLOOR_Y = 0.012;
const SHADOW_Y = FLOOR_Y + 0.004;

/** Cover crop of the 16:9 scene frame in a canvas of `width` × `height` CSS pixels. */
function coverCrop(width: number, height: number) {
  const scale = Math.max(width / SCENE_ASPECT, height);
  const fullWidth = SCENE_ASPECT * scale;
  const fullHeight = scale;
  return { fullWidth, fullHeight, x: (fullWidth - width) / 2, y: (fullHeight - height) / 2 };
}

const VERTEX = /* glsl */ `
  attribute float veil;
  varying float vVeil;
  uniform bool screen;
  void main() {
    vVeil = veil;
    gl_Position = screen ? vec4(position.xy, 1.0, 1.0) : projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/** Samples the photograph at this pixel's place in the cropped scene frame. */
const FRAGMENT = /* glsl */ `
  uniform sampler2D map;
  uniform vec4 crop;     // full frame width, height, crop x, y (device pixels)
  uniform float canvasHeight;
  uniform float opacity;
  uniform bool erase;
  varying float vVeil;
  void main() {
    float alpha = vVeil * opacity;
    if (erase) {
      gl_FragColor = vec4(0.0, 0.0, 0.0, alpha);
      return;
    }
    vec2 p = gl_FragCoord.xy;
    vec2 uv = vec2((p.x + crop.z) / crop.x, 1.0 - ((canvasHeight - p.y) + crop.w) / crop.y);
    gl_FragColor = vec4(texture2D(map, uv).rgb, alpha);
  }
`;

function useCropUniforms() {
  const size = useThree((state) => state.size);
  const dpr = useThree((state) => state.viewport.dpr);
  const crop = useMemo(() => coverCrop(size.width, size.height), [size.width, size.height]);
  const uniforms = useMemo(
    () => ({
      crop: { value: new THREE.Vector4(crop.fullWidth * dpr, crop.fullHeight * dpr, crop.x * dpr, crop.y * dpr) },
      canvasHeight: { value: size.height * dpr },
    }),
    [crop, dpr, size.height],
  );
  return { crop, uniforms };
}

function photoMaterial(map: THREE.Texture, cropUniforms: object, options: { erase?: boolean; screen?: boolean; opacity?: number }) {
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      map: { value: map },
      opacity: { value: options.opacity ?? 1 },
      erase: { value: Boolean(options.erase) },
      screen: { value: Boolean(options.screen) },
      ...cropUniforms,
    },
    depthWrite: false,
    depthTest: !options.screen,
    transparent: !options.screen,
  });
  if (options.erase) {
    // destination × (1 − alpha), colour and alpha alike (the canvas is premultiplied).
    Object.assign(material, {
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.ZeroFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
  }
  return material;
}

function withVeil(geometry: THREE.BufferGeometry, veil: (x: number, y: number) => number) {
  const position = geometry.getAttribute("position");
  const values = new Float32Array(position.count);
  for (let i = 0; i < position.count; i++) values[i] = veil(position.getX(i), position.getY(i));
  geometry.setAttribute("veil", new THREE.BufferAttribute(values, 1));
  return geometry;
}

function ReflectionVeils({ spec, map, erase, cropUniforms }: { spec: ShowroomScene; map: THREE.Texture; erase: boolean; cropUniforms: object }) {
  const reflection = spec.reflection ?? 0;
  const floor = useMemo(
    () =>
      withVeil(new THREE.RingGeometry(0.001, FLOOR_RADIUS, 128, 40), (x, y) => {
        const r = Math.hypot(x, y);
        return 1 - reflection * (1 - THREE.MathUtils.smoothstep(r, 2.5, 7));
      }),
    [reflection],
  );
  const haze = useMemo(() => withVeil(new THREE.CircleGeometry(FLOOR_RADIUS, 96), () => 1), []);
  const floorMaterial = useMemo(() => photoMaterial(map, cropUniforms, { erase }), [map, cropUniforms, erase]);
  const hazeMaterial = useMemo(() => photoMaterial(map, cropUniforms, { erase, opacity: HAZE_OPACITY }), [map, cropUniforms, erase]);
  if (reflection <= 0) return null;
  return (
    // Each veil after everything else of the car (its transparent lamps and glass included, so they are veiled
    // too) but before the contact shadows. (On the meshes: a group's renderOrder outranks every mesh's.)
    <group>
      <mesh geometry={floor} material={floorMaterial} renderOrder={10} position={[0, FLOOR_Y, 0]} rotation={[-Math.PI / 2, 0, 0]} />
      {HAZE_DEPTHS.map((depth) => (
        <mesh key={depth} geometry={haze} material={hazeMaterial} renderOrder={10} position={[0, FLOOR_Y - depth, 0]} rotation={[-Math.PI / 2, 0, 0]} />
      ))}
    </group>
  );
}

/** The photograph as the canvas background, cropped like `object-fit: cover`. */
function Backplate({ map, cropUniforms }: { map: THREE.Texture; cropUniforms: object }) {
  const geometry = useMemo(() => withVeil(new THREE.PlaneGeometry(2, 2), () => 1), []);
  const material = useMemo(() => photoMaterial(map, cropUniforms, { screen: true }), [map, cropUniforms]);
  return <mesh geometry={geometry} material={material} renderOrder={-1000} frustumCulled={false} />;
}

export interface ShowroomStageProps {
  spec: ShowroomScene;
  /** Car turn for the current view (deg, the vehicle's camera preset azimuth). */
  azimuth: number;
  /** Live view: drag to turn the car, slow turn while idle. */
  interactive: boolean;
  /** Photograph car layer: no background, the veils erase instead of painting the photograph. */
  carLayer: boolean;
  /** Change to turn the car back to `azimuth`. */
  resetKey: number;
  children: ReactNode;
}

export function ShowroomStage({ spec, azimuth, interactive, carLayer, resetKey, children }: ShowroomStageProps) {
  const photo = useTexture(spec.image);
  // Raw sRGB values in, raw values out: the photograph is drawn exactly as it is.
  const raw = useMemo(() => {
    const texture = photo.clone();
    texture.colorSpace = THREE.NoColorSpace;
    texture.needsUpdate = true;
    return texture;
  }, [photo]);

  const camera = useRef<THREE.PerspectiveCamera>(null);
  const { crop, uniforms } = useCropUniforms();
  const size = useThree((state) => state.size);
  const invalidate = useThree((state) => state.invalidate);
  const getThree = useThree((state) => state.get);
  useLayoutEffect(() => {
    const cam = camera.current;
    if (!cam) return;
    cam.aspect = SCENE_ASPECT;
    cam.fov = spec.fov;
    cam.position.set(0, spec.eyeHeight, spec.distance);
    cam.rotation.set(0, 0, 0);
    cam.setViewOffset(crop.fullWidth, crop.fullHeight, crop.x, crop.y, size.width, size.height);
    cam.updateProjectionMatrix();
    invalidate();
  }, [crop, size.width, size.height, spec.fov, spec.eyeHeight, spec.distance, invalidate]);

  // Turntable.
  const turntable = useRef<THREE.Group>(null);
  const yaw = useRef(THREE.MathUtils.degToRad(-azimuth));
  const drag = useRef<{ x: number; at: number } | null>(null);
  const idleSince = useRef(0);
  useEffect(() => {
    yaw.current = THREE.MathUtils.degToRad(-azimuth);
    invalidate();
  }, [azimuth, resetKey, invalidate]);
  useEffect(() => {
    if (!interactive) return;
    const element = getThree().gl.domElement;
    element.style.touchAction = "pan-y";
    const down = (event: PointerEvent) => {
      drag.current = { x: event.clientX, at: performance.now() };
      element.setPointerCapture(event.pointerId);
    };
    const move = (event: PointerEvent) => {
      if (!drag.current) return;
      yaw.current += (event.clientX - drag.current.x) * 0.008;
      drag.current.x = event.clientX;
      invalidate();
    };
    const up = () => {
      drag.current = null;
      idleSince.current = performance.now();
    };
    element.addEventListener("pointerdown", down);
    element.addEventListener("pointermove", move);
    element.addEventListener("pointerup", up);
    element.addEventListener("pointercancel", up);
    return () => {
      element.removeEventListener("pointerdown", down);
      element.removeEventListener("pointermove", move);
      element.removeEventListener("pointerup", up);
      element.removeEventListener("pointercancel", up);
    };
  }, [interactive, getThree, invalidate]);
  useFrame((state, delta) => {
    // Slow turn while nobody drags (after a short pause following a drag).
    if (interactive && !drag.current && performance.now() - idleSince.current > 2500) yaw.current += delta * 0.12;
    if (turntable.current) turntable.current.rotation.y = yaw.current;
    state.scene.environmentRotation.y = yaw.current;
  });

  return (
    <>
      <PerspectiveCamera ref={camera} makeDefault manual near={0.05} far={200} />
      {!carLayer && <Backplate map={raw} cropUniforms={uniforms} />}
      {/* The car is lit exactly as in the studio (same HDRI, same key light), so its colours look the same in
          every showroom. The light turns with the car, as if the camera moved round it like in the studio. */}
      <Environment files={STUDIO_HDRI} background={false} environmentIntensity={STUDIO_ENVIRONMENT_INTENSITY} />
      <group ref={turntable}>
        <directionalLight
          position={STUDIO_KEY_LIGHT.position}
          intensity={STUDIO_KEY_LIGHT.intensity}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-bias={-0.0002}
        />
        {children}
      </group>
      <ReflectionVeils spec={spec} map={raw} erase={carLayer} cropUniforms={uniforms} />
      {/* A soft close shadow where the tyres and sills meet the floor and a wide soft one round the car (drawn
          after the veils, which would otherwise paint the floor over them). */}
      <ContactShadows position={[0, SHADOW_Y, 0]} renderOrder={20} opacity={(spec.shadow ?? 0.85) * 0.55} scale={8} blur={2.4} far={0.5} resolution={1024} color={spec.shadowColor ?? "#000000"} />
      <ContactShadows position={[0, SHADOW_Y, 0]} renderOrder={20} opacity={(spec.shadow ?? 0.85) * 0.7} scale={12} blur={3.2} far={2.2} resolution={512} color={spec.shadowColor ?? "#000000"} />
    </>
  );
}
