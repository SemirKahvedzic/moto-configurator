"use client";

import Image from "next/image";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Box, ImageIcon, Info, Loader2, Maximize2, Minimize2 } from "lucide-react";
import type { Vehicle } from "@/types/vehicle";
import type { VehicleConfiguration } from "@/types/configuration";
import { BACKDROPS, getBackdrop, vehicleForBackdrop } from "@/lib/configurator/backdrops";
import { getAvailableCameras, resolveCameraImage } from "@/lib/configurator/images";
import { likelyNextImages, prefetchImages } from "@/lib/configurator/prefetch";
import { cn } from "@/lib/utils";
import { RepresentativePreviewNotice } from "./RepresentativePreviewNotice";
import { ViewSlider } from "./ViewSlider";

/** WebGL renderer is loaded only when the user switches to 3D (keeps three.js out of the initial bundle). */
const VehicleModelViewer = dynamic(
  () => import("./VehicleModelViewer").then((m) => m.VehicleModelViewer),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center text-xs text-studio-foreground/80">
        <Loader2 className="mr-2 size-3.5 animate-spin" aria-hidden="true" />
        Loading 3D viewer…
      </div>
    ),
  },
);

export type ViewerMode = "photo" | "3d";

/**
 * Public viewer contract. The viewer is photo-based: it shows one photograph
 * per camera and swaps in option-specific variants when they exist. When the
 * vehicle defines a glTF `model`, a real-time WebGL mode can be toggled; it
 * renders the exterior selections (paint, trim colours) on the 3D model; interior
 * choices are kept in the configuration but not drawn on the live model.
 */
export interface VehicleViewerProps {
  vehicle: Vehicle;
  configuration: VehicleConfiguration;
  selectedCameraId: string;
  onCameraChange: (cameraId: string) => void;
  /** Controlled view mode; defaults to photos when omitted. */
  mode?: ViewerMode;
  onModeChange?: (mode: ViewerMode) => void;
  /** Controlled backdrop (see backdrops.ts); defaults to the studio when omitted. */
  backdropId?: string;
  onBackdropChange?: (backdropId: string) => void;
  className?: string;
  /** Lets the parent react to fullscreen (e.g. hide chrome). */
  onFullscreenChange?: (isFullscreen: boolean) => void;
  /** Laid over the stage (title, "Your build"…); hidden in fullscreen. */
  overlay?: ReactNode;
}


/** Safari on iPadOS < 16.4 only exposes the prefixed Fullscreen API. */
type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitFullscreenEnabled?: boolean;
  webkitExitFullscreen?: () => Promise<void> | void;
};
type FullscreenElement = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };

function nativeFullscreenElement(): Element | null {
  if (typeof document === "undefined") return null;
  const doc = document as FullscreenDocument;
  return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
}

const controlClass =
  "glass pointer-events-auto flex shrink-0 items-center justify-center rounded-full text-studio-foreground transition hover:bg-white/12 focus-visible:ring-2 focus-visible:ring-ring";

/**
 * Where the motorcycle stands in a render: the renders are 16:9 with the wheels on the floor at about 84 % of
 * the height and the bike about 70 % of the width. The stage box is a size container, so the turntable and the
 * floor light are placed on the rendered image (contained, centred) whatever the shape of the box.
 */
const IMAGE_W = "min(100cqw, 177.78cqh)";
const IMAGE_H = "min(100cqh, 56.25cqw)";
const FLOOR_Y = `calc(50cqh + 0.335 * ${IMAGE_H})`;

export function VehicleViewer({
  vehicle,
  configuration,
  selectedCameraId,
  onCameraChange,
  mode = "photo",
  onModeChange,
  backdropId: controlledBackdropId,
  onBackdropChange,
  className,
  onFullscreenChange,
  overlay,
}: VehicleViewerProps) {
  const has3d = Boolean(vehicle.model3d);
  const is3d = has3d && mode === "3d";
  // Local comparison aid: `?model=/models/<id>/test-x.glb` shows an alternative GLB in the 3D mode without
  // touching the vehicle definition or the shipped vehicle.glb (same override as /tools/render).
  // Read once on the client; the override only reaches the client-only WebGL viewer, so server markup is unaffected.
  const [modelOverride] = useState<string | null>(() =>
    typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("model"),
  );
  const viewerVehicle =
    vehicle.model3d && modelOverride ? { ...vehicle, model3d: { ...vehicle.model3d, url: modelOverride } } : vehicle;
  // Backdrop of the exterior (studio / photographed showroom). A showroom has its own car layers (the car
  // turned for each view, with its shadow and floor reflection), laid over the showroom photograph.
  const [ownBackdropId, setOwnBackdropId] = useState(BACKDROPS[0].id);
  const backdropId = controlledBackdropId ?? ownBackdropId;
  const setBackdropId = onBackdropChange ?? setOwnBackdropId;
  const backdrop = getBackdrop(backdropId);
  const stageVehicle = useMemo(() => vehicleForBackdrop(vehicle, backdrop), [vehicle, backdrop]);
  const resolved = resolveCameraImage(stageVehicle, selectedCameraId, configuration.selectedOptions);
  // The showroom photograph behind the exterior image being requested (none: studio, interior views).
  const sceneImage = resolved.camera.type === "exterior" && backdrop.scene ? backdrop.scene.image : null;
  const isInterior = resolved.camera.type === "interior";
  const containerRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [failedSources, setFailedSources] = useState<Set<string>>(() => new Set());

  const targetSrc = failedSources.has(resolved.src) && resolved.fallbackSrc ? resolved.fallbackSrc : resolved.src;

  // Swap: on a change the current render fades out at once (200 ms) while the next one downloads, a light
  // sweep runs over the stage, and the new render fades in once it is fully decoded. The two images are never
  // shown on top of each other.
  // `interior` and `scene` belong to the image being shown, not to the camera being switched to: the outgoing
  // photo keeps its own framing (full-bleed interior or showroom / contained studio exterior) while it fades out.
  const [stage, setStage] = useState<{ shown: string; key: number; interior: boolean; scene: string | null }>(() => ({
    shown: targetSrc,
    key: 0,
    interior: isInterior,
    scene: sceneImage,
  }));
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const loading = stage.shown !== targetSrc;
  const loaded = !loading && loadedSrc === targetSrc;
  const handleLoaded = () => setLoadedSrc(stage.shown);

  useEffect(() => {
    if (stage.shown === targetSrc) return;
    let cancelled = false;
    const image = new window.Image();
    image.decoding = "async";
    const swap = () => {
      if (!cancelled) {
        setStage((state) =>
          state.shown === targetSrc
            ? state
            : { shown: targetSrc, key: state.key + 1, interior: isInterior, scene: sceneImage },
        );
      }
    };
    image.onload = () => {
      image.decode().catch(() => undefined).then(swap);
    };
    image.onerror = swap; // the <Image> below reports the failure and switches to the fallback
    image.src = targetSrc;
    return () => {
      cancelled = true;
    };
  }, [targetSrc, stage.shown, isInterior, sceneImage]);


  // Warm the cache with the renders most likely needed next (other colours of this camera, other cameras).
  const selections = configuration.selectedOptions;
  useEffect(() => {
    if (!loaded) return;
    prefetchImages(likelyNextImages(stageVehicle, selections, resolved.camera.id));
  }, [loaded, stageVehicle, selections, resolved.camera.id]);

  const handleError = (src: string) => {
    setFailedSources((prev) => {
      if (prev.has(src)) return prev;
      const next = new Set(prev);
      next.add(src);
      return next;
    });
  };

  // Only cameras that really show the selected colours are offered.
  const cameras = getAvailableCameras(stageVehicle, configuration.selectedOptions);
  const cameraIndex = Math.max(
    0,
    cameras.findIndex((c) => c.id === resolved.camera.id),
  );
  const goTo = (offset: number) => {
    const count = cameras.length;
    if (count === 0) return;
    const next = (cameraIndex + offset + count) % count;
    onCameraChange(cameras[next].id);
  };

  const toggleFullscreen = async () => {
    const element = containerRef.current as FullscreenElement | null;
    if (!element || typeof document === "undefined") return;
    const doc = document as FullscreenDocument;
    const request = element.requestFullscreen ?? element.webkitRequestFullscreen;
    const exit = doc.exitFullscreen ?? doc.webkitExitFullscreen;
    const enabled = doc.fullscreenEnabled ?? doc.webkitFullscreenEnabled ?? false;
    if (request && enabled) {
      try {
        if (nativeFullscreenElement()) await exit?.call(doc);
        else await request.call(element);
        return;
      } catch {
        // Fall through to CSS fullscreen (iPhone, embedded iframes without `allowfullscreen`).
      }
    }
    setIsFullscreen((value) => !value);
  };

  useEffect(() => {
    onFullscreenChange?.(isFullscreen);
  }, [isFullscreen, onFullscreenChange]);

  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(nativeFullscreenElement()));
    document.addEventListener("fullscreenchange", onChange);
    document.addEventListener("webkitfullscreenchange", onChange);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      document.removeEventListener("webkitfullscreenchange", onChange);
    };
  }, []);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !nativeFullscreenElement()) setIsFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isFullscreen]);

  // CSS fullscreen (no native API): keep the page behind the overlay from scrolling.
  useEffect(() => {
    if (!isFullscreen || nativeFullscreenElement()) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [isFullscreen]);

  // Left / right arrow keys change the photo from anywhere on the page, except while typing, while a
  // control that uses the arrows itself has focus (option swatches, tabs…), in a dialog or in 3D mode.
  const goToRef = useRef(goTo);
  useEffect(() => {
    goToRef.current = goTo;
  });
  useEffect(() => {
    if (is3d) return;
    const onWindowKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (
        target?.closest(
          'input, textarea, select, [contenteditable="true"], [role="radiogroup"], [role="radio"], [role="tablist"], [role="slider"], [role="listbox"], [role="menu"], [role="dialog"]',
        ) ||
        document.querySelector('[role="dialog"][data-open], [role="alertdialog"][data-open]')
      ) {
        return;
      }
      event.preventDefault();
      goToRef.current(event.key === "ArrowRight" ? 1 : -1);
    };
    window.addEventListener("keydown", onWindowKey);
    return () => window.removeEventListener("keydown", onWindowKey);
  }, [is3d]);

  // Touch: swipe the photo left / right to change the view; the photo follows the finger a little.
  const swipeRef = useRef<{ x: number; y: number; horizontal: boolean | null } | null>(null);
  const [dragX, setDragX] = useState(0);

  // The showroom photograph is fetched as soon as the backdrop is chosen.
  useEffect(() => {
    if (!backdrop.scene) return;
    const image = new window.Image();
    image.decoding = "async";
    image.src = backdrop.scene.image;
  }, [backdrop.scene]);
  const showBackdropPicker = BACKDROPS.length > 1 && (is3d || !isInterior);
  const onTouchStart = (event: React.TouchEvent<HTMLDivElement>) => {
    if (is3d || event.touches.length !== 1) return;
    const touch = event.touches[0];
    swipeRef.current = { x: touch.clientX, y: touch.clientY, horizontal: null };
  };
  const onTouchMove = (event: React.TouchEvent<HTMLDivElement>) => {
    const swipe = swipeRef.current;
    if (!swipe) return;
    const touch = event.touches[0];
    const dx = touch.clientX - swipe.x;
    const dy = touch.clientY - swipe.y;
    // Decide once per gesture: mostly horizontal is a swipe, mostly vertical scrolls the page.
    if (swipe.horizontal === null && Math.hypot(dx, dy) > 8) swipe.horizontal = Math.abs(dx) > Math.abs(dy);
    if (swipe.horizontal) setDragX(Math.max(-90, Math.min(90, dx * 0.4)));
  };
  const onTouchEnd = (event: React.TouchEvent<HTMLDivElement>) => {
    const swipe = swipeRef.current;
    swipeRef.current = null;
    setDragX(0);
    if (!swipe?.horizontal) return;
    const dx = event.changedTouches[0].clientX - swipe.x;
    if (Math.abs(dx) > 45) goTo(dx < 0 ? 1 : -1);
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (is3d) return;
    if (event.key === "ArrowRight") {
      event.preventDefault();
      goTo(1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      goTo(-1);
    }
  };

  // The stage box: between the header and the controls (CSS variables set by the configurator layout).
  const stageBox = "absolute inset-x-0 top-[var(--stage-top,3.5rem)] bottom-[var(--stage-bottom,5.5rem)]";

  return (
    <div
      ref={containerRef}
      data-testid="vehicle-viewer"
      data-camera={resolved.camera.id}
      data-mode={is3d ? "3d" : "photo"}
      className={cn(
        "studio-gradient relative flex flex-col overflow-hidden text-studio-foreground",
        className,
        // Last so the overlay wins over the host's height/max-height classes (CSS fallback on iPad/iPhone).
        isFullscreen && "fixed inset-0 z-50 h-dvh max-h-none min-h-0 w-screen [--stage-bottom:7rem] [--stage-top:1.5rem]",
      )}
    >
      <div
        role="region"
        aria-roledescription="vehicle preview"
        aria-label={`${resolved.alt}. Use left and right arrow keys to change camera.`}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={() => {
          swipeRef.current = null;
          setDragX(0);
        }}
        className={cn(
          "group relative min-h-0 flex-1 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
          // Horizontal gestures belong to the photo swipe; vertical ones still scroll the page.
          !is3d && "touch-pan-y",
        )}
      >
        {is3d && vehicle.model3d && (
          <div className={cn("absolute z-[1]", backdrop.scene ? "inset-0" : stageBox)}>
            {/* Interior choices stay in the configuration (summary / request) but are not drawn on the live model: they bleed through the body seams. */}
            <VehicleModelViewer
              vehicle={viewerVehicle}
              selections={configuration.selectedOptions}
              // Opens on the side that was on screen in the photo view.
              cameraId={resolved.camera.id}
              applyInterior={false}
              backdrop={backdrop}
              className="h-full w-full"
            />
          </div>
        )}
        <div className={cn("absolute inset-0", is3d && "hidden")} aria-hidden={is3d}>
          {/* Showroom photograph behind exterior views. It stays put while the car layer on top changes (colours,
              views), and both are cropped the same way (cover, full stage), so the car stays on its floor spot. */}
          {stage.scene && (
            <Image
              src={stage.scene}
              alt=""
              aria-hidden="true"
              fill
              sizes="100vw"
              className="object-cover"
              data-testid="backdrop-plate"
              unoptimized
            />
          )}
          <div className={stage.interior || stage.scene ? "absolute inset-0" : cn(stageBox, "[container-type:size]")}>
            {/* Phones show the motorcycle larger than the render's 16:9 frame (its empty sides are cropped). */}
            <div className={cn("absolute inset-0", !stage.interior && !stage.scene && "scale-[var(--stage-zoom,1)]")}>
              {!stage.interior && !stage.scene && (
                <>
                  {/* Floor light and turntable under the motorcycle. */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-[50%] bg-[radial-gradient(closest-side,rgb(150_180_220/0.22),rgb(150_180_220/0.07)_60%,transparent)]"
                    style={{ left: "50%", top: FLOOR_Y, width: `calc(1.15 * ${IMAGE_W})`, height: `calc(0.42 * ${IMAGE_H})` }}
                  />
                  <div
                    aria-hidden="true"
                    data-testid="turntable"
                    className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-[50%] border-[1.5px] border-white/16"
                    style={{ left: "50%", top: FLOOR_Y, width: `calc(0.72 * ${IMAGE_W})`, height: `calc(0.16 * ${IMAGE_H})` }}
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-[50%] border border-dashed border-white/10"
                    style={{ left: "50%", top: FLOOR_Y, width: `calc(0.62 * ${IMAGE_W})`, height: `calc(0.115 * ${IMAGE_H})` }}
                  />
                </>
              )}
              <div
                // Follows the finger while swiping, then glides back.
                style={{ transform: dragX ? `translateX(${dragX}px)` : undefined, transition: dragX ? "none" : "transform 200ms ease-out" }}
                className="absolute inset-0"
              >
                <Image
                  key={stage.key}
                  data-testid="vehicle-image"
                  data-loaded={loaded ? "true" : "false"}
                  src={stage.shown}
                  alt={resolved.alt}
                  fill
                  loading="eager"
                  fetchPriority="high"
                  sizes="100vw"
                  className={cn(stage.interior || stage.scene ? "object-cover" : "object-contain", loading ? "animate-view-out" : stage.key > 0 && "animate-view-fade")}
                  // Renders are pre-sized WebP files: serving them as-is keeps one cacheable URL per image (prefetchable).
                  unoptimized
                  onLoad={handleLoaded}
                  onError={() => handleError(stage.shown)}
                />
              </div>
            </div>
          </div>
          {/* Light sweep while the next render downloads (fades out once it has been swapped in). */}
          <div
            aria-hidden="true"
            data-testid="view-loading-sweep"
            className={cn(
              "animate-shimmer-sweep pointer-events-none absolute inset-0 z-[1] transition-opacity duration-500",
              loading ? "opacity-100" : "opacity-0",
            )}
          />
        </div>

        {!loaded && !is3d && (
          <div className="absolute inset-0 flex items-center justify-center" aria-live="polite">
            {/* Appears only on really slow loads; the light sweep covers the usual wait. */}
            <div
              style={{ animationDelay: "1500ms" }}
              className="glass animate-in fade-in fill-mode-both flex items-center gap-2 rounded-full px-3 py-1.5 text-xs text-studio-foreground/80 duration-200"
            >
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              Loading view…
            </div>
          </div>
        )}

        {!isFullscreen && overlay}

        {showBackdropPicker && (
          <div
            role="group"
            aria-label="Backdrop"
            className="glass absolute top-[var(--stage-top,3.5rem)] left-1/2 z-[2] flex -translate-x-1/2 items-center rounded-full p-0.5 text-[11px] font-medium"
          >
            {BACKDROPS.map((option) => (
              <button
                key={option.id}
                type="button"
                data-testid={`backdrop-${option.id}`}
                aria-pressed={option.id === backdrop.id}
                onClick={() => setBackdropId(option.id)}
                className={cn(
                  "flex h-7 items-center rounded-full px-2.5 transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                  option.id === backdrop.id ? "bg-white/15 text-studio-foreground" : "text-studio-foreground/70 hover:text-studio-foreground",
                )}
              >
                {option.name}
              </button>
            ))}
          </div>
        )}

        {/* Controls under the motorcycle: photo / 3D, the rotation slider (photos) or the drag hint (3D), fullscreen. */}
        <div className="absolute inset-x-4 bottom-[var(--controls-bottom,1rem)] z-[2] flex flex-col items-center gap-3">
          {is3d && vehicle.model3d?.notice && (
            <span
              data-testid="model-notice"
              role="status"
              className="glass inline-flex max-w-[min(90vw,30rem)] items-start gap-1.5 rounded-xl px-3 py-1.5 text-[11px] leading-snug text-studio-foreground/85"
            >
              <Info className="mt-px size-3.5 shrink-0 text-brand" aria-hidden="true" />
              <span>{vehicle.model3d.notice}</span>
            </span>
          )}
          {!is3d && resolved.isRepresentative && (
            <RepresentativePreviewNotice vehicle={vehicle} groupIds={resolved.unreflectedGroupIds} />
          )}
          <div className="flex w-full max-w-[640px] items-center gap-3 sm:gap-5">
            {/* Photo / 3D and fullscreen side by side; the slider (or the 3D hint) takes the rest of the row. */}
            <div className="flex shrink-0 items-center gap-2">
              {has3d && (
                <div role="group" aria-label="View mode" className="glass flex shrink-0 items-center rounded-full p-[3px] text-xs font-semibold">
                  <button
                    type="button"
                    data-testid="view-mode-photo"
                    aria-pressed={!is3d}
                    onClick={() => onModeChange?.("photo")}
                    className={cn(
                      "flex h-8 items-center gap-1.5 rounded-full px-3 transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                      !is3d ? "bg-studio-foreground text-studio" : "text-studio-foreground/80 hover:text-studio-foreground",
                    )}
                  >
                    <ImageIcon className="hidden size-3.5 sm:block" aria-hidden="true" />
                    Photo
                  </button>
                  <button
                    type="button"
                    data-testid="view-mode-3d"
                    aria-pressed={is3d}
                    onClick={() => onModeChange?.("3d")}
                    className={cn(
                      "flex h-8 items-center gap-1.5 rounded-full px-3 transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                      is3d ? "bg-studio-foreground text-studio" : "text-studio-foreground/80 hover:text-studio-foreground",
                    )}
                  >
                    <Box className="hidden size-3.5 sm:block" aria-hidden="true" />
                    3D
                  </button>
                </div>
              )}
              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
                aria-pressed={isFullscreen}
                data-testid="fullscreen-toggle"
                className={cn(controlClass, "size-9")}
              >
                {isFullscreen ? <Minimize2 className="size-4" aria-hidden="true" /> : <Maximize2 className="size-4" aria-hidden="true" />}
              </button>
            </div>
            {is3d ? (
              <p className="flex-1 text-center font-mono text-[10px] tracking-[0.18em] text-studio-muted uppercase sm:text-[11px]">
                <span className="lg:hidden">Drag to turn · pinch to zoom</span>
                <span className="hidden lg:inline">Drag to turn · scroll to zoom</span>
              </p>
            ) : (
              <ViewSlider cameras={cameras} selectedCameraId={resolved.camera.id} onSelect={onCameraChange} className="min-w-0 flex-1" />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
