import { Info } from "lucide-react";
import type { Vehicle } from "@/types/vehicle";
import { findGroup } from "@/lib/configurator/lookup";

interface RepresentativePreviewNoticeProps {
  vehicle: Vehicle;
  groupIds: string[];
}

/** Tells the user that the photo does not show every selected option. */
export function RepresentativePreviewNotice({ vehicle, groupIds }: RepresentativePreviewNoticeProps) {
  const names = groupIds
    .map((id) => findGroup(vehicle, id)?.group.name.toLowerCase())
    .filter((name): name is string => Boolean(name));

  return (
    <span
      data-testid="representative-notice"
      role="status"
      className="pointer-events-auto inline-flex max-w-[min(90vw,28rem)] items-start gap-1.5 rounded-md border border-studio-border bg-black/45 px-2.5 py-1.5 text-[11px] leading-snug text-studio-foreground/85 backdrop-blur"
    >
      <Info className="mt-px size-3.5 shrink-0 text-brand" aria-hidden="true" />
      <span>
        Representative preview — the selected {names.join(" and ") || "options"} are not shown in this photo, but are
        included in your summary and price.
      </span>
    </span>
  );
}
