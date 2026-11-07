"use client";

import { createContext, useContext } from "react";
import { createStore, useStore, type StoreApi } from "zustand";
import type { CameraType, Vehicle } from "@/types/vehicle";
import type { ConfigurationAdjustment, VehicleConfiguration } from "@/types/configuration";
import { findGroup } from "@/lib/configurator/lookup";
import { ensureAvailableCamera, getAvailableCameras } from "@/lib/configurator/images";
import {
  deselectOption as engineDeselect,
  resetConfiguration as engineReset,
  sanitizeConfiguration,
  selectOption as engineSelect,
  setCamera as engineSetCamera,
  toggleOption as engineToggle,
} from "@/lib/configurator/engine";
import { buildDefaultConfiguration } from "@/lib/configurator/defaults";
import { DEFAULT_BACKDROP, getBackdrop } from "@/lib/configurator/backdrops";

export type ConfiguratorDialog = "summary" | "save" | "load" | "request" | null;
export type ViewMode = "photo" | "3d";

export interface ConfiguratorState {
  vehicle: Vehicle;
  configuration: VehicleConfiguration;
  /** Adjustments produced by the most recent user action (for toasts). */
  lastAdjustments: ConfigurationAdjustment[];
  /** Becomes true once the client restored a draft / share link. */
  hydrated: boolean;
  activeCategoryId: string;
  activeDialog: ConfiguratorDialog;
  isFullscreen: boolean;
  /** Category the user asked to edit from the summary (sidebar scrolls to it). */
  pendingScrollCategoryId: string | null;
  /** Last camera the user viewed per camera type, used when auto-switching views. */
  lastCameraByType: Partial<Record<CameraType, string>>;
  /** Photo cameras or the real-time 3D model (when the vehicle has one). */
  viewMode: ViewMode;
  /** Backdrop of the exterior (studio / photographed showroom, see backdrops.ts); the summary shows the same one. */
  backdropId: string;
  /** Increases on every `restart`; the configurator remounts its preview and options when it changes. */
  visit: number;
}

export interface ConfiguratorActions {
  selectOption(groupId: string, optionId: string): ConfigurationAdjustment[];
  deselectOption(groupId: string, optionId: string): ConfigurationAdjustment[];
  toggleOption(groupId: string, optionId: string): ConfigurationAdjustment[];
  setCamera(cameraId: string): void;
  reset(): void;
  /**
   * Back to how a visit starts: the initial configuration, its first view, the first category, photo mode,
   * no dialog. Used when the configurator page is shown again (e.g. after going to the home page and back).
   */
  restart(): void;
  /** Replaces the whole configuration (after validation against the vehicle). */
  loadConfiguration(configuration: Partial<VehicleConfiguration>): ConfigurationAdjustment[];
  markHydrated(): void;
  setActiveCategory(categoryId: string): void;
  openDialog(dialog: ConfiguratorDialog): void;
  closeDialog(): void;
  setFullscreen(value: boolean): void;
  requestScrollToCategory(categoryId: string | null): void;
  setViewMode(mode: ViewMode): void;
  setBackdrop(backdropId: string): void;
}

export type ConfiguratorStore = ConfiguratorState & ConfiguratorActions;
export type ConfiguratorStoreApi = StoreApi<ConfiguratorStore>;

export interface CreateConfiguratorStoreOptions {
  vehicle: Vehicle;
  initialConfiguration?: Partial<VehicleConfiguration>;
}

/**
 * One store instance per mounted configurator (created in `CarConfigurator`
 * and provided through context). This keeps the module self-contained so a
 * host application can mount several configurators or wrap it in its own
 * state management.
 */
export function createConfiguratorStore({ vehicle, initialConfiguration }: CreateConfiguratorStoreOptions): ConfiguratorStoreApi {
  const sanitized = initialConfiguration
    ? sanitizeConfiguration(vehicle, initialConfiguration).configuration
    : buildDefaultConfiguration(vehicle);
  const initial = engineSetCamera(
    vehicle,
    sanitized,
    ensureAvailableCamera(vehicle, sanitized.selectedCameraId, sanitized.selectedOptions),
  );

  /**
   * Returns the camera to show for a category: keeps the current camera when
   * it already has the right type, otherwise the camera of that type the user
   * looked at last (or the first one).
   */
  const cameraForCategory = (
    state: ConfiguratorState,
    categoryId: string,
    configuration: VehicleConfiguration,
  ): string => {
    const category = state.vehicle.categories.find((c) => c.id === categoryId);
    const type = category?.cameraType ?? "exterior";
    const available = getAvailableCameras(state.vehicle, configuration.selectedOptions);
    const current = available.find((c) => c.id === configuration.selectedCameraId);
    if (current && (!category || current.type === type)) return current.id;
    const remembered = state.lastCameraByType[type];
    const candidate =
      (remembered && available.find((c) => c.id === remembered && c.type === type)) ||
      available.find((c) => c.type === type);
    return (candidate ?? available[0]).id;
  };

  /**
   * The live 3D model only draws the exterior, so interior categories leave
   * 3D mode and show the interior photographs instead.
   */
  const viewModeForCategory = (state: ConfiguratorState, categoryId: string): ViewMode => {
    const category = state.vehicle.categories.find((c) => c.id === categoryId);
    return category?.cameraType === "interior" ? "photo" : state.viewMode;
  };

  const applySelection = (
    set: (partial: Partial<ConfiguratorState>) => void,
    state: ConfiguratorState,
    groupId: string,
    result: { configuration: VehicleConfiguration; adjustments: ConfigurationAdjustment[]; error?: string },
  ): ConfigurationAdjustment[] => {
    if (result.error) return [];
    const location = findGroup(state.vehicle, groupId);
    const categoryId = location?.category.id ?? state.activeCategoryId;
    const viewMode = viewModeForCategory(state, categoryId);
    // A group can bring its own view into sight in the photo view (rear fascia -> rear); 3D keeps its framing.
    const focus = location?.group.focusCamera;
    const focusAvailable =
      viewMode === "photo" &&
      focus !== undefined &&
      getAvailableCameras(state.vehicle, result.configuration.selectedOptions).some((c) => c.id === focus);
    const cameraId = focusAvailable ? focus : cameraForCategory(state, categoryId, result.configuration);
    set({
      configuration: engineSetCamera(state.vehicle, result.configuration, cameraId),
      lastAdjustments: result.adjustments,
      viewMode,
    });
    return result.adjustments;
  };

  return createStore<ConfiguratorStore>()((set, get) => ({
    vehicle,
    configuration: initial,
    lastAdjustments: [],
    hydrated: false,
    activeCategoryId: vehicle.categories[0]?.id ?? "",
    activeDialog: null,
    isFullscreen: false,
    pendingScrollCategoryId: null,
    lastCameraByType: {},
    viewMode: "photo",
    backdropId: DEFAULT_BACKDROP.id,
    visit: 0,

    selectOption: (groupId, optionId) =>
      applySelection(set, get(), groupId, engineSelect(get().vehicle, get().configuration, groupId, optionId)),
    deselectOption: (groupId, optionId) =>
      applySelection(set, get(), groupId, engineDeselect(get().vehicle, get().configuration, groupId, optionId)),
    toggleOption: (groupId, optionId) =>
      applySelection(set, get(), groupId, engineToggle(get().vehicle, get().configuration, groupId, optionId)),
    setCamera: (cameraId) => {
      const state = get();
      const configuration = engineSetCamera(
        state.vehicle,
        state.configuration,
        ensureAvailableCamera(state.vehicle, cameraId, state.configuration.selectedOptions),
      );
      const camera = state.vehicle.cameras.find((c) => c.id === configuration.selectedCameraId);
      // Viewing an exterior / interior image opens the options for that part of the car.
      const activeCategory = state.vehicle.categories.find((c) => c.id === state.activeCategoryId);
      const activeType = activeCategory?.cameraType ?? "exterior";
      const matchingCategory =
        camera && camera.type !== activeType
          ? state.vehicle.categories.find((c) => (c.cameraType ?? "exterior") === camera.type)
          : undefined;
      set({
        configuration,
        lastCameraByType: camera ? { ...state.lastCameraByType, [camera.type]: camera.id } : state.lastCameraByType,
        ...(matchingCategory ? { activeCategoryId: matchingCategory.id } : {}),
      });
    },
    restart: () =>
      set({
        configuration: initial,
        lastAdjustments: [],
        activeCategoryId: vehicle.categories[0]?.id ?? "",
        activeDialog: null,
        pendingScrollCategoryId: null,
        lastCameraByType: {},
        viewMode: "photo",
        backdropId: DEFAULT_BACKDROP.id,
        visit: get().visit + 1,
      }),
    reset: () => {
      const state = get();
      const configuration = engineReset(state.vehicle, state.configuration.selectedCameraId);
      set({
        configuration: engineSetCamera(
          state.vehicle,
          configuration,
          ensureAvailableCamera(state.vehicle, configuration.selectedCameraId, configuration.selectedOptions),
        ),
        lastAdjustments: [],
      });
    },
    loadConfiguration: (configuration) => {
      const vehicle = get().vehicle;
      const result = sanitizeConfiguration(vehicle, configuration);
      const cameraId = ensureAvailableCamera(
        vehicle,
        result.configuration.selectedCameraId,
        result.configuration.selectedOptions,
      );
      set({
        configuration: engineSetCamera(vehicle, result.configuration, cameraId),
        lastAdjustments: result.adjustments,
      });
      return result.adjustments;
    },
    markHydrated: () => set({ hydrated: true }),
    setActiveCategory: (categoryId) => {
      const state = get();
      const cameraId = cameraForCategory(state, categoryId, state.configuration);
      set({
        activeCategoryId: categoryId,
        configuration: engineSetCamera(state.vehicle, state.configuration, cameraId),
        viewMode: viewModeForCategory(state, categoryId),
      });
    },
    openDialog: (dialog) => set({ activeDialog: dialog }),
    closeDialog: () => set({ activeDialog: null }),
    setFullscreen: (value) => set({ isFullscreen: value }),
    requestScrollToCategory: (categoryId) => set({ pendingScrollCategoryId: categoryId }),
    setBackdrop: (backdropId) => set({ backdropId: getBackdrop(backdropId).id }),
    setViewMode: (mode) => {
      const state = get();
      if (!state.vehicle.model3d) {
        set({ viewMode: "photo" });
        return;
      }
      const activeCategory = state.vehicle.categories.find((c) => c.id === state.activeCategoryId);
      const exteriorCategory = state.vehicle.categories.find((c) => (c.cameraType ?? "exterior") === "exterior");
      // The 3D model shows the exterior: leaving an interior category for it opens the exterior options
      // (and an exterior camera) as the starting point.
      if (mode === "3d" && activeCategory?.cameraType === "interior" && exteriorCategory) {
        const cameraId = cameraForCategory(state, exteriorCategory.id, state.configuration);
        set({
          viewMode: "3d",
          activeCategoryId: exteriorCategory.id,
          configuration: engineSetCamera(state.vehicle, state.configuration, cameraId),
        });
        return;
      }
      set({ viewMode: mode });
    },
  }));
}

export const ConfiguratorStoreContext = createContext<ConfiguratorStoreApi | null>(null);

export function useConfiguratorStore<T>(selector: (state: ConfiguratorStore) => T): T {
  const store = useContext(ConfiguratorStoreContext);
  if (!store) throw new Error("useConfiguratorStore must be used inside <CarConfigurator>.");
  return useStore(store, selector);
}

export function useConfiguratorStoreApi(): ConfiguratorStoreApi {
  const store = useContext(ConfiguratorStoreContext);
  if (!store) throw new Error("useConfiguratorStoreApi must be used inside <CarConfigurator>.");
  return store;
}
