import { describe, expect, it } from "vitest";
import { createConfiguratorStore } from "@/store/configuratorStore";
import { sportsBike } from "@/data/vehicles/sports-bike";

describe("configurator store", () => {
  it("turns to the exhaust side for exhaust options and to the seat side for seat options in the photo view, not in 3D", () => {
    const store = createConfiguratorStore({ vehicle: sportsBike });
    store.getState().setCamera("front");
    store.getState().selectOption("exhaust-color", "exhaust-black");
    expect(store.getState().configuration.selectedCameraId).toBe("right");
    store.getState().selectOption("seat-color", "seat-tan");
    expect(store.getState().configuration.selectedCameraId).toBe("left");
    // The paint keeps the current view.
    store.getState().selectOption("paint", "paint-ocean-blue");
    expect(store.getState().configuration.selectedCameraId).toBe("left");

    store.getState().setCamera("front");
    store.getState().setViewMode("3d");
    store.getState().selectOption("exhaust-material", "exhaust-steel");
    expect(store.getState().viewMode).toBe("3d");
    expect(store.getState().configuration.selectedCameraId).toBe("front");
  });

  it("restarts from the defaults, the first view and the first category", () => {
    const store = createConfiguratorStore({ vehicle: sportsBike });
    store.getState().selectOption("paint", "paint-ocean-blue");
    store.getState().setCamera("rear");
    store.getState().openDialog("summary");

    store.getState().restart();
    const state = store.getState();
    expect(state.configuration.selectedOptions.paint).toBe(sportsBike.defaults.paint);
    expect(state.configuration.selectedCameraId).toBe(sportsBike.cameras[0].id);
    expect(state.activeCategoryId).toBe("exterior");
    expect(state.activeDialog).toBeNull();
    expect(state.viewMode).toBe("photo");
  });
});
