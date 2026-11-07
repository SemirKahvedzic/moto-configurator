"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import type { Vehicle, VehicleCamera } from "@/types/vehicle";
import type { SelectionValue } from "@/types/configuration";
import { resolveCameraImage } from "@/lib/configurator/images";
import { cn } from "@/lib/utils";

interface CameraSelectorProps {
  vehicle: Vehicle;
  cameras: VehicleCamera[];
  selectedCameraId: string;
  selections: Record<string, SelectionValue>;
  onSelect: (cameraId: string) => void;
  className?: string;
}

/** Horizontal, swipeable gallery of camera thumbnails. */
export function CameraSelector({
  vehicle,
  cameras,
  selectedCameraId,
  selections,
  onSelect,
  className,
}: CameraSelectorProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const shownTypeRef = useRef<string | null>(null);
  const selectedType = cameras.find((c) => c.id === selectedCameraId)?.type ?? null;

  // Switching between exterior and interior brings that whole group into view: the exterior views from the
  // first one, the interior views (the last group) all together at the end of the strip. Within a group the
  // active thumbnail is only nudged into view. The strip is scrolled directly (not scrollIntoView) so the page
  // itself never moves on phones.
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const maxScroll = list.scrollWidth - list.clientWidth;
    if (selectedType !== shownTypeRef.current) {
      const firstLoad = shownTypeRef.current === null;
      shownTypeRef.current = selectedType;
      list.scrollTo({ left: selectedType === "interior" ? maxScroll : 0, behavior: firstLoad ? "instant" : "smooth" });
      return;
    }
    const active = list.querySelector<HTMLElement>(`[data-camera-id="${selectedCameraId}"]`);
    if (!active) return;
    const listBox = list.getBoundingClientRect();
    const box = active.getBoundingClientRect();
    const margin = 16;
    const delta =
      box.left < listBox.left + margin
        ? box.left - listBox.left - margin
        : box.right > listBox.right - margin
          ? box.right - listBox.right + margin
          : 0;
    if (delta !== 0) list.scrollBy({ left: delta, behavior: "smooth" });
  }, [selectedCameraId, selectedType]);

  const groups = [
    { label: "Exterior", items: cameras.filter((c) => c.type === "exterior") },
    { label: "Interior", items: cameras.filter((c) => c.type === "interior") },
  ].filter((group) => group.items.length > 0);

  return (
    <div
      ref={listRef}
      role="toolbar"
      aria-label="Camera views"
      className={cn(
        "scrollbar-none flex touch-pan-x snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain bg-studio px-4 pt-3 pb-3.5 sm:px-6 lg:touch-auto",
        className,
      )}
    >
      {/* `w-max` + `mx-auto` centres the strip when it fits and scrolls from the left edge when it does not. */}
      <div className="mx-auto flex w-max items-end gap-5">
        {groups.map((group, groupIndex) => (
          <div key={group.label} className="flex items-end gap-5">
            {groupIndex > 0 && (
              <span
                className="mb-4 h-12 w-px shrink-0 bg-studio-border"
                aria-hidden="true"
              />
            )}
            <div className="flex flex-col gap-2">
              <span className="text-[10px] font-medium tracking-[0.2em] text-studio-muted uppercase">
                {group.label}
              </span>
              <div className="flex items-center gap-2.5">
                {group.items.map((camera) => {
                  const resolved = resolveCameraImage(
                    vehicle,
                    camera.id,
                    selections,
                  );
                  const isActive = camera.id === selectedCameraId;
                  const thumb = resolved.thumbnailSrc;
                  return (
                    <button
                      key={camera.id}
                      type="button"
                      data-camera-id={camera.id}
                      data-testid={`camera-${camera.id}`}
                      aria-pressed={isActive}
                      aria-label={`${camera.name} view`}
                      onClick={() => onSelect(camera.id)}
                      className={cn(
                        "group/thumb relative h-[4.5rem] w-28 shrink-0 snap-center overflow-hidden rounded-xl border transition-all duration-300 sm:h-20 sm:w-36 lg:h-20 lg:w-[8.75rem]",
                        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-studio",
                        isActive
                          ? "border-brand shadow-[0_0_0_1px_var(--brand),0_10px_30px_-10px_oklch(0.78_0.11_78/0.6)]"
                          : "border-white/10 opacity-75 hover:-translate-y-0.5 hover:border-white/30 hover:opacity-100",
                      )}
                    >
                      {/* Keyed by source so a colour change swaps the thumbnail outright (no transition). */}
                      <Image
                        key={thumb}
                        src={thumb}
                        alt=""
                        fill
                        sizes="160px"
                        className={cn("object-cover", !isActive && "group-hover/thumb:scale-105")}
                        unoptimized
                      />
                      <span className="absolute inset-x-0 bottom-0 flex items-center bg-gradient-to-t from-black/80 via-black/30 to-transparent px-2 pt-5 pb-1.5 text-left text-[11px] font-medium text-white/95">
                        <span className="truncate">{camera.name}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
