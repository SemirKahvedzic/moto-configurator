"use client";

import { useCallback, useMemo } from "react";
import { toast } from "sonner";
import type { ConfigurationOption, OptionGroup } from "@/types/vehicle";
import type { ConfigurationAdjustment } from "@/types/configuration";
import { calculatePrice } from "@/lib/configurator/pricing";
import { buildSummary } from "@/lib/configurator/summary";
import { getRecapImages, resolveCameraImage } from "@/lib/configurator/images";
import { findGroup, isOptionSelected } from "@/lib/configurator/lookup";
import { getBackdrop, vehicleForBackdrop } from "@/lib/configurator/backdrops";
import { useConfiguratorStore } from "@/store/configuratorStore";

export function useVehicle() {
  return useConfiguratorStore((s) => s.vehicle);
}

export function useConfiguration() {
  return useConfiguratorStore((s) => s.configuration);
}

export function usePrice() {
  const vehicle = useVehicle();
  const selections = useConfiguratorStore((s) => s.configuration.selectedOptions);
  return useMemo(() => calculatePrice(vehicle, selections), [vehicle, selections]);
}

export function useSummary() {
  const vehicle = useVehicle();
  const configuration = useConfiguration();
  return useMemo(() => buildSummary(vehicle, configuration), [vehicle, configuration]);
}

export function useResolvedImage() {
  const vehicle = useVehicle();
  const cameraId = useConfiguratorStore((s) => s.configuration.selectedCameraId);
  const selections = useConfiguratorStore((s) => s.configuration.selectedOptions);
  return useMemo(() => resolveCameraImage(vehicle, cameraId, selections), [vehicle, cameraId, selections]);
}

/** The backdrop chosen in the viewer (studio / photographed showroom). */
export function useBackdrop() {
  const backdropId = useConfiguratorStore((s) => s.backdropId);
  return getBackdrop(backdropId);
}

/**
 * Exterior and interior images of the configured car for the summary, against the chosen backdrop: in a
 * showroom the exterior image is the car layer for that showroom (to be laid over its photograph).
 */
export function useRecapImages() {
  const vehicle = useVehicle();
  const backdrop = useBackdrop();
  const selections = useConfiguratorStore((s) => s.configuration.selectedOptions);
  return useMemo(
    () => getRecapImages(vehicleForBackdrop(vehicle, backdrop), selections),
    [vehicle, backdrop, selections],
  );
}

/** Shows one toast per rule that changed other selections automatically. */
export function notifyAdjustments(adjustments: ConfigurationAdjustment[]) {
  if (adjustments.length === 0) return;
  const byReason = new Map<string, ConfigurationAdjustment[]>();
  for (const adjustment of adjustments) {
    const list = byReason.get(adjustment.reason) ?? [];
    list.push(adjustment);
    byReason.set(adjustment.reason, list);
  }
  for (const [reason, list] of byReason) {
    const added = list.filter((a) => a.type === "auto-selected").map((a) => a.optionName);
    const removed = list.filter((a) => a.type === "auto-deselected").map((a) => a.optionName);
    const parts: string[] = [];
    if (added.length) parts.push(`Added: ${added.join(", ")}`);
    if (removed.length) parts.push(`Removed: ${removed.join(", ")}`);
    toast.info(reason, { description: parts.join(" · ") });
  }
}

/** Selection handlers shared by every option control. */
export function useOptionActions() {
  const vehicle = useVehicle();
  const selectOption = useConfiguratorStore((s) => s.selectOption);
  const toggleOption = useConfiguratorStore((s) => s.toggleOption);
  const selections = useConfiguratorStore((s) => s.configuration.selectedOptions);

  const isSelected = useCallback(
    (groupId: string, optionId: string) => isOptionSelected(selections, groupId, optionId),
    [selections],
  );

  const choose = useCallback(
    (group: OptionGroup, option: ConfigurationOption) => {
      const adjustments =
        group.selection === "multiple" || !group.required
          ? toggleOption(group.id, option.id)
          : selectOption(group.id, option.id);
      // Groups that only list the options matching other choices (e.g. colour codes of the chosen
      // upholstery) follow those choices visibly, so their automatic changes need no notice.
      notifyAdjustments(adjustments.filter((a) => !findGroup(vehicle, a.groupId)?.group.hideIncompatible));
    },
    [vehicle, selectOption, toggleOption],
  );

  return { choose, isSelected };
}
