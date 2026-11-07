"use client";

import { Link2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { buildShareUrl, SHARE_PARAM } from "@/lib/configurator/serialization";
import { useConfiguration } from "./hooks";

interface ShareButtonProps {
  variant?: "ghost" | "outline";
  size?: "sm" | "default";
  className?: string;
}

/** Copies a link that encodes the current configuration (no server storage). */
export function ShareButton({ variant = "ghost", size = "sm", className }: ShareButtonProps) {
  const configuration = useConfiguration();

  const share = async () => {
    const base = new URL(window.location.href);
    base.searchParams.delete(SHARE_PARAM);
    const url = buildShareUrl(base.toString(), configuration);
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Share link copied", {
        description: "The link contains your selections. Nothing is stored on a server.",
      });
    } catch {
      toast("Share link", { description: url });
    }
  };

  return (
    <Button
      variant={variant}
      size={size}
      onClick={share}
      data-testid="share-button"
      className={className}
      aria-label="Copy share link"
    >
      <Link2 data-icon="inline-start" aria-hidden="true" />
      <span className="hidden sm:inline">Share</span>
    </Button>
  );
}
