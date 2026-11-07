"use client";

import Link from "next/link";
import { Bookmark, FolderOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { useConfiguratorStore } from "@/store/configuratorStore";
import { ResetButton } from "./ResetButton";
import { ShareButton } from "./ShareButton";
import { useVehicle } from "./hooks";

/** Top bar: brand, vehicle name and secondary actions (load / save / share / reset). */
export function ConfiguratorHeader() {
  const vehicle = useVehicle();
  const openDialog = useConfiguratorStore((s) => s.openDialog);

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-studio-border bg-studio px-4 text-studio-foreground sm:px-5">
      <div className="flex min-w-0 items-center gap-4">
        <Link href="/" aria-label="Home" className="flex items-center rounded-sm focus-visible:ring-2 focus-visible:ring-ring">
          <BrandLogo tone="light" withWordmark={false} className="sm:hidden" />
          <BrandLogo tone="light" className="hidden sm:inline-flex" />
        </Link>
        <span className="hidden h-5 w-px bg-studio-border md:block" aria-hidden="true" />
        <div className="flex min-w-0 items-center gap-2">
          <h1 className="truncate font-heading text-sm font-semibold sm:text-base">
            {vehicle.manufacturer} {vehicle.model}{" "}
            <span className="hidden font-normal text-studio-muted md:inline">{vehicle.variant}</span>
          </h1>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1 [&_button]:text-studio-foreground/85 [&_button:hover]:bg-white/10 [&_button:hover]:text-studio-foreground">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => openDialog("load")}
          data-testid="open-load"
          aria-label="Load saved configuration"
        >
          <FolderOpen data-icon="inline-start" aria-hidden="true" />
          <span className="hidden sm:inline">Load</span>
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => openDialog("save")}
          data-testid="open-save"
          aria-label="Save configuration"
        >
          <Bookmark data-icon="inline-start" aria-hidden="true" />
          <span className="hidden sm:inline">Save</span>
        </Button>
        <ShareButton />
        <ResetButton />
      </div>
    </header>
  );
}
