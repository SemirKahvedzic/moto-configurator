"use client";

import type { VehicleCamera } from "@/types/vehicle";
import { cn } from "@/lib/utils";

interface ViewSliderProps {
  cameras: VehicleCamera[];
  selectedCameraId: string;
  onSelect: (cameraId: string) => void;
  className?: string;
}

/**
 * The views of the photo mode as a rotation slider: drag the knob (or use the arrow keys on it) to turn the
 * motorcycle from view to view; the names under the track jump straight to a view.
 */
export function ViewSlider({ cameras, selectedCameraId, onSelect, className }: ViewSliderProps) {
  const count = cameras.length;
  const index = Math.max(
    0,
    cameras.findIndex((camera) => camera.id === selectedCameraId),
  );
  if (count === 0) return null;
  const percent = count > 1 ? (index / (count - 1)) * 100 : 0;
  // The knob and the names sit on the same scale: the first name at the left end, the last at the right end.
  const position = (i: number) => (count > 1 ? (i / (count - 1)) * 100 : 50);

  return (
    <div className={cn("flex w-full flex-col gap-2", className)} data-testid="view-slider">
      <div className="relative flex h-6 items-center">
        <span aria-hidden="true" className="absolute inset-x-0 h-0.5 rounded-full bg-white/15" />
        <span
          aria-hidden="true"
          className="absolute left-0 h-0.5 rounded-full bg-brand transition-[width] duration-300 ease-out"
          style={{ width: `${percent}%` }}
        />
        {cameras.map((camera, i) => (
          <span
            key={camera.id}
            aria-hidden="true"
            className={cn("absolute size-1.5 -translate-x-1/2 rounded-full", i <= index ? "bg-brand" : "bg-white/30")}
            style={{ left: `${position(i)}%` }}
          />
        ))}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute size-5 -translate-x-1/2 rounded-full bg-brand shadow-[0_0_0_6px_rgb(92_200_255/0.18)] transition-[left] duration-300 ease-out"
          style={{ left: `${percent}%` }}
        />
        <input
          type="range"
          min={0}
          max={Math.max(0, count - 1)}
          step={1}
          value={index}
          aria-label="Turn the motorcycle"
          aria-valuetext={`${cameras[index]?.name ?? ""} view`}
          onChange={(event) => {
            const next = cameras[Number(event.target.value)];
            if (next) onSelect(next.id);
          }}
          className="absolute inset-x-[-10px] h-8 w-[calc(100%+20px)] cursor-grab opacity-0 active:cursor-grabbing"
        />
      </div>
      <div className="relative h-8">
        {cameras.map((camera, i) => {
          const active = i === index;
          return (
            <button
              key={camera.id}
              type="button"
              data-camera-id={camera.id}
              data-testid={`camera-${camera.id}`}
              aria-pressed={active}
              aria-label={`${camera.name} view`}
              onClick={() => onSelect(camera.id)}
              className={cn(
                "absolute top-0 flex h-8 items-center rounded-md px-1.5 font-mono text-[10px] tracking-[0.06em] uppercase transition-colors sm:text-[11px] sm:tracking-[0.18em]",
                i === 0 ? "left-0 -ml-1.5" : i === count - 1 ? "right-0 -mr-1.5" : "-translate-x-1/2",
                active ? "text-foreground" : "text-studio-muted hover:text-foreground",
              )}
              style={i === 0 || i === count - 1 ? undefined : { left: `${position(i)}%` }}
            >
              {camera.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}
