"use client";

import { useEffect, useState, useSyncExternalStore, useRef, useLayoutEffect } from "react";
import { toast } from "sonner";
import type { Vehicle } from "@/types/vehicle";
import type { SavedConfiguration, VehicleConfiguration } from "@/types/configuration";
import type { InquiryResult } from "@/types/inquiry";
import { getVehicle } from "@/lib/catalog";
import { formatCurrency } from "@/lib/configurator/pricing";
import { decodeShareParam, SHARE_PARAM } from "@/lib/configurator/serialization";
import { clearDraft } from "@/lib/persistence";
import { cn } from "@/lib/utils";
import {
  ConfiguratorStoreContext,
  createConfiguratorStore,
  useConfiguratorStore,
  type ConfiguratorStoreApi,
} from "@/store/configuratorStore";
import { ConfigurationSummary } from "./ConfigurationSummary";
import { ConfiguratorHeader } from "./ConfiguratorHeader";
import { LoadConfigurationModal } from "./LoadConfigurationModal";
import { BuildCard, OptionsDock } from "./OptionsDock";
import { RequestConfigurationForm } from "./RequestConfigurationForm";
import { SaveConfigurationModal } from "./SaveConfigurationModal";
import { VehicleViewer } from "./VehicleViewer";
import { notifyAdjustments } from "./hooks";

/**
 * Public props of the configurator module. A host application renders
 * `<CarConfigurator vehicleId="…" />` (catalog lookup) or passes its own
 * `vehicle` object, and receives results through the callbacks.
 */
export interface CarConfiguratorProps {
  /** Vehicle definition supplied by the host. Takes precedence over `vehicleId`. */
  vehicle?: Vehicle;
  /** Vehicle to load from the built-in catalog. */
  vehicleId?: string;
  /** Selections to start from (validated against the vehicle). */
  initialConfiguration?: Partial<VehicleConfiguration>;
  /**
   * Load a configuration from a share link on mount. Default `true`. Set to
   * `false` when the host manages state. Every visit otherwise starts from the
   * defaults and the first view: unsaved changes are not kept between visits
   * (Save / Load keep configurations on purpose).
   */
  persistDraft?: boolean;
  onConfigurationChange?: (configuration: VehicleConfiguration) => void;
  onSave?: (saved: SavedConfiguration) => void;
  onInquiry?: (result: InquiryResult) => void;
  className?: string;
}

const DESKTOP_QUERY = "(min-width: 1024px)";

function subscribeToViewport(callback: () => void) {
  const media = window.matchMedia(DESKTOP_QUERY);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

/** `true` on desktop widths; `true` during SSR so the first paint matches large screens. */
function useIsDesktop(): boolean {
  return useSyncExternalStore(
    subscribeToViewport,
    () => window.matchMedia(DESKTOP_QUERY).matches,
    () => true,
  );
}

export function CarConfigurator({
  vehicle: vehicleProp,
  vehicleId,
  initialConfiguration,
  persistDraft = true,
  onConfigurationChange,
  onSave,
  onInquiry,
  className,
}: CarConfiguratorProps) {
  const vehicle = vehicleProp ?? (vehicleId ? getVehicle(vehicleId) : undefined);
  const [store] = useState<ConfiguratorStoreApi | null>(() =>
    vehicle ? createConfiguratorStore({ vehicle, initialConfiguration }) : null,
  );

  if (!vehicle || !store) {
    return (
      <div role="alert" className="flex min-h-64 items-center justify-center p-8 text-center text-sm text-muted-foreground">
        Vehicle {vehicleId ? `“${vehicleId}”` : ""} is not available in the catalog.
      </div>
    );
  }

  return (
    <ConfiguratorStoreContext.Provider value={store}>
      <ConfiguratorShell
        store={store}
        persistDraft={persistDraft}
        onConfigurationChange={onConfigurationChange}
        onSave={onSave}
        onInquiry={onInquiry}
        className={className}
      />
    </ConfiguratorStoreContext.Provider>
  );
}

interface ShellProps {
  store: ConfiguratorStoreApi;
  persistDraft: boolean;
  onConfigurationChange?: (configuration: VehicleConfiguration) => void;
  onSave?: (saved: SavedConfiguration) => void;
  onInquiry?: (result: InquiryResult) => void;
  className?: string;
}

function ConfiguratorShell({ store, persistDraft, onConfigurationChange, onSave, onInquiry, className }: ShellProps) {
  const vehicle = useConfiguratorStore((s) => s.vehicle);
  const configuration = useConfiguratorStore((s) => s.configuration);
  const setCamera = useConfiguratorStore((s) => s.setCamera);
  const setFullscreen = useConfiguratorStore((s) => s.setFullscreen);
  const viewMode = useConfiguratorStore((s) => s.viewMode);
  const setViewMode = useConfiguratorStore((s) => s.setViewMode);
  const backdropId = useConfiguratorStore((s) => s.backdropId);
  const setBackdrop = useConfiguratorStore((s) => s.setBackdrop);
  const isDesktop = useIsDesktop();

  // Every visit starts from the defaults and the first view; only a share link is restored. Unsaved changes are
  // not carried over (configurations are kept on purpose with Save / Load). Older builds kept a draft per vehicle
  // in localStorage; it is removed so it can never come back.
  // Kept in a ref so a host passing a new callback on every render never re-runs (and restarts) the effect below.
  const onConfigurationChangeRef = useRef(onConfigurationChange);
  useEffect(() => {
    onConfigurationChangeRef.current = onConfigurationChange;
  });

  // Next keeps a visited page alive in the background (React Activity) and re-runs its effects when the page is
  // shown again, so this also restarts a configurator the user comes back to from another page. A layout effect
  // runs before the page is painted, so the previous visit's choices never flash on screen; the restart also
  // remounts the preview and the options (see `visit` below) so they start clean instead of animating back.
  const shownBefore = useRef(false);
  const visit = useConfiguratorStore((s) => s.visit);
  useLayoutEffect(() => {
    const state = store.getState();
    if (shownBefore.current) state.restart();
    shownBefore.current = true;
    if (persistDraft) {
      const params = new URLSearchParams(window.location.search);
      const shareParam = params.get(SHARE_PARAM);
      const shared = decodeShareParam(shareParam);
      if (shared && shared.vehicleId === vehicle.id) {
        notifyAdjustments(state.loadConfiguration(shared));
        toast.success("Shared configuration loaded", {
          id: "share-loaded",
          description: "Loaded from the link. Save it to keep your changes.",
        });
      } else if (shareParam) {
        toast.error("This share link is invalid or for a different vehicle.", { id: "share-invalid" });
      }
    }
    clearDraft(vehicle.id);
    state.markHydrated();

    const unsubscribe = store.subscribe((next, previous) => {
      if (next.configuration === previous.configuration) return;
      onConfigurationChangeRef.current?.(next.configuration);
    });
    return unsubscribe;
  }, [store, vehicle.id, persistDraft]);

  const priceNote = vehicle.showPrices === false ? "Price on request" : `From ${formatCurrency(vehicle.basePrice, vehicle.currency)}`;
  const title = (
    <div className="pointer-events-none absolute top-3 left-4 z-[2] flex flex-col gap-1.5 sm:left-6 lg:top-[7.5rem] lg:left-10 lg:gap-2.5">
      <p className="font-mono text-[10px] tracking-[0.2em] text-brand uppercase lg:text-xs">
        {[vehicle.variant, priceNote].filter(Boolean).join(" · ")}
      </p>
      <h1 className="text-[32px] leading-none font-bold tracking-[-0.02em] text-studio-foreground sm:text-[40px] lg:max-w-[16rem] lg:text-[48px] xl:text-[64px] lg:leading-[0.95] lg:tracking-[-0.03em]">
        {vehicle.manufacturer} {vehicle.model}
      </h1>
    </div>
  );

  return (
    <div
      data-testid="car-configurator"
      className={cn(
        "relative flex min-h-dvh flex-col bg-studio text-studio-foreground",
        // Desktop: one screen, the showroom full-bleed under a transparent header and the floating options.
        "lg:h-dvh lg:overflow-hidden",
        // Stage geometry (see VehicleViewer): phones / tablets leave room for the title and the controls;
        // desktop for the header above and the controls + options panel below.
        "[--controls-bottom:1rem] [--stage-bottom:6rem] [--stage-zoom:1.3] sm:[--stage-zoom:1] sm:portrait:[--stage-zoom:1.15] lg:portrait:[--stage-zoom:1.25] [--stage-top:5.5rem] [--viewer-h:max(360px,min(62svh,120vw))] sm:[--stage-top:6rem]",
        "lg:[--controls-bottom:9.75rem] lg:[--stage-bottom:15rem] lg:[--stage-top:5.5rem]",
        className,
      )}
    >
      <ConfiguratorHeader showRequest={isDesktop} className="relative z-20 lg:absolute lg:inset-x-0 lg:top-0" />

      <div key={visit} className="contents">
        <VehicleViewer
          vehicle={vehicle}
          configuration={configuration}
          selectedCameraId={configuration.selectedCameraId}
          onCameraChange={setCamera}
          mode={viewMode}
          onModeChange={setViewMode}
          backdropId={backdropId}
          onBackdropChange={setBackdrop}
          onFullscreenChange={setFullscreen}
          overlay={
            <>
              {title}
              {isDesktop && <BuildCard className="absolute top-[7.5rem] right-10 z-[2] hidden xl:flex" />}
            </>
          }
          className="h-(--viewer-h) w-full shrink-0 lg:absolute lg:inset-0 lg:h-auto"
        />

        {isDesktop ? (
          <OptionsDock
            variant="floating"
            className="absolute bottom-6 left-1/2 z-20 w-[min(1120px,calc(100%-2rem))] -translate-x-1/2"
          />
        ) : (
          <section aria-label="Configuration options" className="flex flex-1 flex-col">
            <OptionsDock variant="sheet" className="flex-1" />
            {vehicle.disclaimer && (
              <p className="bg-card px-4 pb-6 text-[11px] leading-relaxed text-muted-foreground">{vehicle.disclaimer}</p>
            )}
          </section>
        )}
      </div>

      <ConfigurationSummary />
      <SaveConfigurationModal onSaved={onSave} />
      <LoadConfigurationModal />
      <RequestConfigurationForm onSubmitted={onInquiry} />
    </div>
  );
}
