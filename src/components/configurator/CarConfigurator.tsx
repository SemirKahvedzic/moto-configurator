"use client";

import { useEffect, useState, useSyncExternalStore, useRef, useLayoutEffect } from "react";
import { toast } from "sonner";
import type { Vehicle } from "@/types/vehicle";
import type { SavedConfiguration, VehicleConfiguration } from "@/types/configuration";
import type { InquiryResult } from "@/types/inquiry";
import { getVehicle } from "@/lib/catalog";
import { decodeShareParam, SHARE_PARAM } from "@/lib/configurator/serialization";
import { clearDraft } from "@/lib/persistence";
import { cn } from "@/lib/utils";
import {
  ConfiguratorStoreContext,
  createConfiguratorStore,
  useConfiguratorStore,
  type ConfiguratorStoreApi,
} from "@/store/configuratorStore";
import { ConfigurationSidebar } from "./ConfigurationSidebar";
import { ConfigurationSummary } from "./ConfigurationSummary";
import { ConfiguratorHeader } from "./ConfiguratorHeader";
import { LoadConfigurationModal } from "./LoadConfigurationModal";
import { PriceSummary } from "./PriceSummary";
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

  return (
    <div
      data-testid="car-configurator"
      // --viewer-h: height of the preview on phones/tablets, where it stays pinned to the top while
      // the options scroll underneath (the category tabs stick right below it). svh, not dvh, so the
      // preview does not resize when the mobile browser toolbar collapses during scrolling.
      className={cn(
        "flex min-h-dvh flex-col bg-background [--viewer-h:max(300px,min(108vw,660px,58svh))] lg:h-dvh lg:overflow-hidden",
        className,
      )}
    >
      <ConfiguratorHeader />

      <div key={visit} className="flex flex-1 flex-col lg:min-h-0 lg:flex-row">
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
          className="sticky top-0 z-30 h-(--viewer-h) w-full shrink-0 lg:static lg:z-auto lg:h-auto lg:w-auto lg:min-w-0 lg:flex-1"
        />

        <aside
          aria-label="Configuration options"
          className="flex flex-1 flex-col bg-background lg:w-[31%] lg:max-w-[470px] lg:min-w-[370px] lg:flex-none lg:border-l"
        >
          {/* Below lg the pinned preview + tabs cover the top and the price bar the bottom: keep
              focused / scrolled-to options clear of both. */}
          <div className="flex-1 max-lg:[&_*]:scroll-mt-[calc(var(--viewer-h)+3.5rem)] max-lg:[&_*]:scroll-mb-40 lg:min-h-0 lg:overflow-y-auto">
            <ConfigurationSidebar variant={isDesktop ? "accordion" : "tabs"} />
            {vehicle.disclaimer && (
              <footer className="px-5 pt-2 pb-6 text-[11px] leading-relaxed text-muted-foreground">
                <p>{vehicle.disclaimer}</p>
              </footer>
            )}
          </div>
          {/* Phones: the Summary / Request bar sits at the end of the page instead of being pinned to the bottom. */}
          <PriceSummary className="sticky bottom-0 z-20 max-sm:static lg:static" />
        </aside>
      </div>

      <ConfigurationSummary />
      <SaveConfigurationModal onSaved={onSave} />
      <LoadConfigurationModal />
      <RequestConfigurationForm onSubmitted={onInquiry} />
    </div>
  );
}
