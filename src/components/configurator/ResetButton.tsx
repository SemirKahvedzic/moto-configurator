"use client";

import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useConfiguratorStore } from "@/store/configuratorStore";

interface ResetButtonProps {
  variant?: "ghost" | "outline";
  size?: "sm" | "default";
  className?: string;
}

export function ResetButton({ variant = "ghost", size = "sm", className }: ResetButtonProps) {
  const reset = useConfiguratorStore((s) => s.reset);
  const [open, setOpen] = useState(false);

  const confirm = () => {
    reset();
    setOpen(false);
    toast("Configuration reset to defaults");
  };

  return (
    <>
      <Button
        variant={variant}
        size={size}
        onClick={() => setOpen(true)}
        data-testid="reset-button"
        className={className}
        aria-label="Reset configuration"
      >
        <RotateCcw data-icon="inline-start" aria-hidden="true" />
        <span className="hidden sm:inline">Reset</span>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Reset configuration?</DialogTitle>
            <DialogDescription>
              All selections return to the vehicle defaults. Saved configurations are not affected.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirm} data-testid="reset-confirm">
              Reset
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
