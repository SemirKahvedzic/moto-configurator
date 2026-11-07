"use client";

import Image from "next/image";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { Box, ChevronLeft, ChevronRight, ImageIcon, Info, Loader2, Maximize2, Minimize2 } from "lucide-react";
import type { Vehicle } from "@/types/vehicle";
import type { VehicleConfiguration } from "@/types/configuration";
import { BACKDROPS, getBackdrop, vehicleForBackdrop } from "@/lib/configurator/backdrops";
import { getAvailableCameras, resolveCameraImage } from "@/lib/configurator/images";
import { likelyNextImages, prefetchImages } from "@/lib/configurator/prefetch";
import { cn } from "@/lib/utils";
import { CameraSelector } from "./CameraSelector";
import { RepresentativePreviewNotice } from "./RepresentativePreviewNotice";
import { SelectionStrip } from "./SelectionStrip";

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
  "pointer-events-auto flex items-center justify-center rounded-full border border-studio-border bg-black/35 text-studio-foreground backdrop-blur transition hover:bg-black/55 focus-visible:ring-2 focus-visible:ring-ring";
/** Phones and tablets: the previous / next arrows are bare chevrons, without the round frame. */
const mobileArrowClass = "max-lg:border-transparent max-lg:bg-transparent max-lg:backdrop-blur-none max-lg:hover:bg-transparent";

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

  return (
    <div
      ref={containerRef}
      data-testid="vehicle-viewer"
      data-camera={resolved.camera.id}
      data-mode={is3d ? "3d" : "photo"}
      className={cn(
        "studio-gradient relative flex flex-col text-studio-foreground",
        className,
        // Last so the overlay wins over the host's height/max-height classes (CSS fallback on iPad/iPhone).
        isFullscreen && "fixed inset-0 z-50 h-dvh max-h-none min-h-0 w-screen",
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
          "group relative min-h-0 flex-1 overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
          // Horizontal gestures belong to the photo swipe; vertical ones still scroll the page.
          !is3d && "touch-pan-y",
        )}
      >
        {is3d && vehicle.model3d && (
          <div className={cn("absolute z-[1]", backdrop.scene ? "inset-0" : "inset-x-0 top-14 bottom-5 lg:inset-0")}>
            {/* Interior choices stay in the configuration (summary / request) but are not drawn on the live model: they bleed through the body seams. */}
            <VehicleModelViewer
              vehicle={viewerVehicle}
              selections={configuration.selectedOptions}
              applyInterior={false}
              backdrop={backdrop}
              className="h-full w-full"
            />
            {vehicle.model3d.notice && (
              <span
                data-testid="model-notice"
                role="status"
                className="pointer-events-none absolute top-3 left-3 inline-flex max-w-[min(85vw,26rem)] items-start gap-1.5 rounded-md border border-studio-border bg-black/45 px-2.5 py-1.5 text-[11px] leading-snug text-studio-foreground/85 backdrop-blur sm:left-4"
              >
                <Info className="mt-px size-3.5 shrink-0 text-brand" aria-hidden="true" />
                <span>{vehicle.model3d.notice}</span>
              </span>
            )}
          </div>
        )}
        <div className={cn("relative h-full w-full", is3d && "hidden")} aria-hidden={is3d}>
          {/* Ambient backdrop: the thumbnail, blurred and enlarged, fills the studio behind the car. */}
          <div className="absolute inset-0 overflow-hidden">
            <Image
              src={resolved.thumbnailSrc}
              alt=""
              aria-hidden="true"
              fill
              sizes="320px"
              className="scale-125 object-cover opacity-20 blur-3xl saturate-125"
              unoptimized
            />
            <div className="absolute inset-0 bg-gradient-to-b from-studio/85 via-studio/40 to-studio/90" />
          </div>
          {/* Showroom photograph behind exterior views. It stays put while the car layer on top changes (colours,
              views), and both are cropped the same way (cover, full stage), so the car stays on its floor spot. */}
          {stage.scene && (
            <Image
              src={stage.scene}
              alt=""
              aria-hidden="true"
              fill
              sizes="(min-width: 1024px) 66vw, 100vw"
              className="object-cover"
              data-testid="backdrop-plate"
              unoptimized
            />
          )}
          {/* On phones the car is framed with clear space below the view-mode controls and above the thumbnail strip.
              Interior views fill the whole stage edge to edge (cropped, never stretched out of proportion). */}
          <div
            // Follows the finger while swiping, then glides back.
            style={{ transform: dragX ? `translateX(${dragX}px)` : undefined, transition: dragX ? "none" : "transform 200ms ease-out" }}
            className={stage.interior || stage.scene ? "absolute inset-0" : "absolute inset-x-0 top-14 bottom-5 lg:inset-0"}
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
              sizes="(min-width: 1024px) 66vw, 100vw"
              className={cn(stage.interior || stage.scene ? "object-cover" : "object-contain", loading ? "animate-view-out" : stage.key > 0 && "animate-view-fade")}
              // Renders are pre-sized WebP files: serving them as-is keeps one cacheable URL per image (prefetchable).
              unoptimized
              onLoad={handleLoaded}
              onError={() => handleError(stage.shown)}
            />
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
          {/* Soft vignette so the photo edges melt into the backdrop. */}
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(95%_85%_at_50%_50%,transparent_65%,oklch(0.13_0.004_270/0.7)_100%)]" />
          {/* Every view fades into the thumbnail strip below, so stage and strip read as one surface. */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-b from-transparent to-studio lg:h-24" />
        </div>

        {!loaded && !is3d && (
          <div className="absolute inset-0 flex items-center justify-center" aria-live="polite">
            {/* Appears only on really slow loads; the light sweep covers the usual wait. */}
            <div
              style={{ animationDelay: "1500ms" }}
              className="animate-in fade-in fill-mode-both flex items-center gap-2 rounded-full bg-black/40 px-3 py-1.5 text-xs text-studio-foreground/80 backdrop-blur duration-200"
            >
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              Loading view…
            </div>
          </div>
        )}

        <div className={cn("pointer-events-none absolute inset-x-0 top-1/2 flex -translate-y-1/2 items-center justify-between px-2 sm:px-3", is3d && "hidden")}>
          <button
            type="button"
            aria-label="Previous camera"
            onClick={() => goTo(-1)}
            className={cn(controlClass, mobileArrowClass, "size-8 lg:size-9 lg:opacity-0 lg:group-hover:opacity-100 lg:focus-visible:opacity-100")}
          >
            <ChevronLeft className="size-4 max-lg:size-5 max-lg:drop-shadow-[0_1px_2px_rgb(0_0_0/0.8)] max-lg:[stroke-width:1.5]" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Next camera"
            onClick={() => goTo(1)}
            className={cn(controlClass, mobileArrowClass, "size-8 lg:size-9 lg:opacity-0 lg:group-hover:opacity-100 lg:focus-visible:opacity-100")}
          >
            <ChevronRight className="size-4 max-lg:size-5 max-lg:drop-shadow-[0_1px_2px_rgb(0_0_0/0.8)] max-lg:[stroke-width:1.5]" aria-hidden="true" />
          </button>
        </div>

        {showBackdropPicker && (
          <div
            role="group"
            aria-label="Backdrop"
            className="absolute top-3 left-3 z-[2] flex items-center rounded-full border border-studio-border bg-black/35 p-0.5 text-[10px] font-medium backdrop-blur lg:text-[11px]"
          >
            {BACKDROPS.map((option) => (
              <button
                key={option.id}
                type="button"
                data-testid={`backdrop-${option.id}`}
                aria-pressed={option.id === backdrop.id}
                onClick={() => setBackdropId(option.id)}
                className={cn(
                  "flex h-6 items-center rounded-full px-2 transition-colors focus-visible:ring-2 focus-visible:ring-ring lg:h-7 lg:px-2.5",
                  option.id === backdrop.id
                    ? "bg-white/15 text-studio-foreground"
                    : "text-studio-foreground/70 hover:text-studio-foreground",
                )}
              >
                {option.name}
              </button>
            ))}
          </div>
        )}

        <div className="absolute top-3 right-3 z-[2] flex items-center gap-2">
          {/* Phones / tablets: text-only pills and a fullscreen button of the same height as the backdrop switch. */}
          {has3d && (
            <div
              role="group"
              aria-label="View mode"
              className="flex items-center rounded-full border border-studio-border bg-black/35 p-0.5 text-[10px] font-medium backdrop-blur lg:text-[11px]"
            >
              <button
                type="button"
                data-testid="view-mode-photo"
                aria-pressed={!is3d}
                onClick={() => onModeChange?.("photo")}
                className={cn(
                  "flex h-6 items-center rounded-full px-2 transition-colors focus-visible:ring-2 focus-visible:ring-ring lg:h-7 lg:gap-1.5 lg:px-2.5",
                  !is3d ? "bg-brand text-brand-foreground" : "text-studio-foreground/80 hover:text-studio-foreground",
                )}
              >
                <ImageIcon className="hidden size-3.5 lg:block" aria-hidden="true" />
                Photos
              </button>
              <button
                type="button"
                data-testid="view-mode-3d"
                aria-pressed={is3d}
                onClick={() => onModeChange?.("3d")}
                className={cn(
                  "flex h-6 items-center rounded-full px-2 transition-colors focus-visible:ring-2 focus-visible:ring-ring lg:h-7 lg:gap-1.5 lg:px-2.5",
                  is3d ? "bg-brand text-brand-foreground" : "text-studio-foreground/80 hover:text-studio-foreground",
                )}
              >
                <Box className="hidden size-3.5 lg:block" aria-hidden="true" />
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
            className={cn(controlClass, "size-7.5 lg:size-9")}
          >
            {isFullscreen ? <Minimize2 className="size-3 lg:size-4" aria-hidden="true" /> : <Maximize2 className="size-3 lg:size-4" aria-hidden="true" />}
          </button>
        </div>

        <div className="pointer-events-none absolute inset-x-3 bottom-3 z-[2] flex items-end justify-between gap-3 sm:inset-x-4">
          <div className="flex min-w-0 flex-col items-start gap-2">
            {/* Photos carry no caption (the camera strip names every view); the 3D mode keeps its compact hint. */}
            {is3d && (
              <span
                className={cn(
                  "inline-block rounded-full border border-studio-border bg-black/35 font-medium text-studio-foreground/80 uppercase backdrop-blur",
                  "px-2 py-0.5 text-[9px] tracking-[0.1em] lg:px-2.5 lg:py-1 lg:text-[11px] lg:tracking-[0.14em]",
                )}
              >
                {backdrop.scene ? (
                  // Showroom: the car turns on the spot, the room (a photograph) stays where it is.
                  <span>360° · drag to turn the car</span>
                ) : (
                  <>
                    <span className="lg:hidden">360° · drag to rotate · pinch to zoom</span>
                    <span className="hidden lg:inline">360° view · drag to rotate, scroll to zoom</span>
                  </>
                )}
              </span>
            )}
            {!is3d && resolved.isRepresentative && (
              <RepresentativePreviewNotice vehicle={vehicle} groupIds={resolved.unreflectedGroupIds} />
            )}
          </div>
          <SelectionStrip
            vehicle={vehicle}
            selections={configuration.selectedOptions}
            groupIds={is3d ? vehicle.visualGroups.exterior : (vehicle.visualGroups[resolved.camera.type] ?? [])}
            className="hidden max-w-[50%] lg:flex"
          />
        </div>
      </div>

      {!is3d && (
        <CameraSelector
          cameras={cameras}
          selectedCameraId={resolved.camera.id}
          onSelect={onCameraChange}
          selections={configuration.selectedOptions}
          vehicle={stageVehicle}
          className={cn("shrink-0", isFullscreen && "pb-safe")}
        />
      )}
    </div>
  );
}
