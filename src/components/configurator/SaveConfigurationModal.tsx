"use client";

import { useState } from "react";
import { toast } from "sonner";
import type { SavedConfiguration } from "@/types/configuration";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { configurationNameSchema } from "@/lib/configurator/validation";
import { getConfigurationRepository } from "@/lib/persistence";
import { useConfiguratorStore } from "@/store/configuratorStore";
import { useConfiguration, usePrice, useVehicle } from "./hooks";

interface SaveConfigurationModalProps {
  onSaved?: (saved: SavedConfiguration) => void;
}

export function SaveConfigurationModal({ onSaved }: SaveConfigurationModalProps) {
  const vehicle = useVehicle();
  const configuration = useConfiguration();
  const price = usePrice();
  const open = useConfiguratorStore((s) => s.activeDialog === "save");
  const openDialog = useConfiguratorStore((s) => s.openDialog);
  const closeDialog = useConfiguratorStore((s) => s.closeDialog);

  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const repository = getConfigurationRepository();

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = configurationNameSchema.safeParse(name);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Invalid name.");
      return;
    }
    setIsSaving(true);
    try {
      const saved = await repository.save({
        name: parsed.data || `${vehicle.manufacturer} ${vehicle.model} — ${new Date().toLocaleDateString("en-GB")}`,
        configuration,
        totalPrice: price.total,
        currency: price.currency,
      });
      toast.success(`Saved “${saved.name}”`, {
        description: repository.isServerBacked
          ? "Stored in your account."
          : `Stored locally in ${repository.storageLabel} only (demo). It is not synced to a server.`,
      });
      onSaved?.(saved);
      setName("");
      setError(null);
      closeDialog();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save the configuration.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(value) => (value ? openDialog("save") : closeDialog())}>
      <DialogContent data-testid="save-dialog" className="sm:max-w-md">
        <form onSubmit={submit} className="contents">
          <DialogHeader>
            <DialogTitle>Save configuration</DialogTitle>
            <DialogDescription>
              {repository.isServerBacked
                ? "Save this configuration to your account."
                : "Demo mode: the configuration is stored in this browser’s local storage only. It will not be available on other devices."}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor="configuration-name">Name (optional)</Label>
            <Input
              id="configuration-name"
              data-testid="save-name"
              placeholder={`My ${vehicle.model}`}
              value={name}
              maxLength={80}
              autoFocus
              onChange={(event) => {
                setName(event.target.value);
                setError(null);
              }}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "configuration-name-error" : undefined}
            />
            {error && (
              <p id="configuration-name-error" className="text-xs text-destructive" role="alert">
                {error}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={closeDialog}>
              Cancel
            </Button>
            <Button type="submit" data-testid="save-submit" disabled={isSaving}>
              {isSaving ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
