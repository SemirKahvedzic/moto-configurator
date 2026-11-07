"use client";

import { useCallback, useEffect, useState } from "react";
import { FolderOpen, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { SavedConfiguration } from "@/types/configuration";
import type { Vehicle } from "@/types/vehicle";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { findOption, getSelectedIds } from "@/lib/configurator/lookup";
import { formatCurrency } from "@/lib/configurator/pricing";
import { getConfigurationRepository } from "@/lib/persistence";
import { useConfiguratorStore } from "@/store/configuratorStore";
import { notifyAdjustments, useVehicle } from "./hooks";

/** "Fire Red · Fard 2374 · Silver": the colour choices of a saved configuration, for vehicles priced on request. */
function colourSummary(vehicle: Vehicle, saved: SavedConfiguration): string {
  return vehicle.categories
    .flatMap((category) => category.groups.filter((group) => group.display === "swatch"))
    .flatMap((group) => getSelectedIds(saved.configuration.selectedOptions, group.id))
    .map((optionId) => findOption(vehicle, optionId)?.option.name)
    .filter(Boolean)
    .join(" · ");
}

export function LoadConfigurationModal() {
  const vehicle = useVehicle();
  const open = useConfiguratorStore((s) => s.activeDialog === "load");
  const openDialog = useConfiguratorStore((s) => s.openDialog);
  const closeDialog = useConfiguratorStore((s) => s.closeDialog);
  const loadConfiguration = useConfiguratorStore((s) => s.loadConfiguration);
  const repository = getConfigurationRepository();

  const [items, setItems] = useState<SavedConfiguration[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("loading");

  const refresh = useCallback(async () => {
    try {
      const list = await repository.list(vehicle.id);
      setItems(list);
      setStatus("idle");
    } catch {
      setStatus("error");
    }
  }, [repository, vehicle.id]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    repository
      .list(vehicle.id)
      .then((list) => {
        if (cancelled) return;
        setItems(list);
        setStatus("idle");
      })
      .catch(() => {
        if (!cancelled) setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [open, repository, vehicle.id]);

  const restore = (saved: SavedConfiguration) => {
    const adjustments = loadConfiguration(saved.configuration);
    toast.success(`Loaded “${saved.name}”`);
    notifyAdjustments(adjustments);
    closeDialog();
  };

  const remove = async (saved: SavedConfiguration) => {
    await repository.delete(saved.id);
    toast(`Deleted “${saved.name}”`);
    void refresh();
  };

  return (
    <Dialog open={open} onOpenChange={(value) => (value ? openDialog("load") : closeDialog())}>
      <DialogContent data-testid="load-dialog" className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Saved configurations</DialogTitle>
          <DialogDescription>
            Configurations stored in {repository.storageLabel}
            {repository.isServerBacked ? "." : " (demo — not synced to a server)."}
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[50dvh] overflow-y-auto">
          {status === "loading" && <p className="py-6 text-center text-sm text-muted-foreground">Loading…</p>}
          {status === "error" && (
            <p className="py-6 text-center text-sm text-destructive" role="alert">
              Could not read saved configurations.
            </p>
          )}
          {status === "idle" && items.length === 0 && (
            <div className="flex flex-col items-center gap-2 py-8 text-center text-sm text-muted-foreground">
              <FolderOpen className="size-6" aria-hidden="true" />
              No saved configurations yet.
            </div>
          )}
          {items.length > 0 && (
            <ul className="divide-y rounded-lg border">
              {items.map((saved) => (
                <li key={saved.id} data-testid={`load-item-${saved.id}`} className="flex items-center gap-3 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{saved.name}</p>
                    {vehicle.showPrices === false ? (
                      // Priced on request: the date, then what was chosen instead of a price.
                      <>
                        <p className="text-xs text-muted-foreground tabular-nums">
                          {new Date(saved.createdAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}
                        </p>
                        <p className="text-xs text-muted-foreground">{colourSummary(vehicle, saved)}</p>
                      </>
                    ) : (
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {new Date(saved.createdAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })} ·{" "}
                        {formatCurrency(saved.totalPrice, saved.currency)}
                      </p>
                    )}
                  </div>
                  <Button size="sm" onClick={() => restore(saved)} data-testid="load-restore">
                    Load
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Delete ${saved.name}`}
                    onClick={() => void remove(saved)}
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <DialogFooter showCloseButton />
      </DialogContent>
    </Dialog>
  );
}
