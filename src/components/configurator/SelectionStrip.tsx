import type { Vehicle } from "@/types/vehicle";
import type { SelectionValue } from "@/types/configuration";
import { findGroup, getSelectedIds } from "@/lib/configurator/lookup";
import { cn } from "@/lib/utils";

interface SelectionStripProps {
  vehicle: Vehicle;
  selections: Record<string, SelectionValue>;
  /** Group IDs to display (typically the visual groups of the active camera). */
  groupIds: string[];
  className?: string;
}

/**
 * Compact overlay on the preview that always reflects the current choices of
 * the visual groups (paint, wheels, interior…), so every change is visible
 * even when the photograph itself does not change.
 */
export function SelectionStrip({ vehicle, selections, groupIds, className }: SelectionStripProps) {
  const items = groupIds.flatMap((groupId) => {
    const location = findGroup(vehicle, groupId);
    if (!location) return [];
    const selected = getSelectedIds(selections, groupId);
    return location.group.options
      .filter((option) => selected.includes(option.id))
      .map((option) => ({ groupId, groupName: location.group.name, option }));
  });

  if (items.length === 0) return null;

  return (
    <ul
      data-testid="selection-strip"
      aria-label="Current selection"
      className={cn("pointer-events-none flex flex-wrap justify-end gap-1.5", className)}
    >
      {items.map(({ groupId, groupName, option }) => (
        <li
          key={`${groupId}:${option.id}`}
          className="animate-in fade-in slide-in-from-bottom-1 flex items-center gap-1.5 rounded-full border border-studio-border bg-black/45 py-1 pr-2.5 pl-1.5 text-[11px] text-studio-foreground/90 backdrop-blur duration-300"
        >
          {option.colorHex ? (
            <span
              aria-hidden="true"
              className="size-3.5 rounded-full border border-white/30"
              style={{ background: option.colorHex }}
            />
          ) : (
            <span aria-hidden="true" className="size-1.5 rounded-full bg-brand" />
          )}
          <span className="sr-only">{groupName}: </span>
          <span className="max-w-40 truncate">{option.name}</span>
        </li>
      ))}
    </ul>
  );
}
