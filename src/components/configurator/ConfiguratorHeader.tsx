"use client";

import Link from "next/link";
import { Bookmark, FolderOpen, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { useConfiguratorStore } from "@/store/configuratorStore";
import { cn } from "@/lib/utils";
import { ResetButton } from "./ResetButton";
import { ShareButton } from "./ShareButton";

/** Round glass icon buttons; their text label stays for screen readers. */
const iconButton =
  "glass size-10 rounded-full p-0 text-studio-foreground hover:bg-white/12 hover:text-studio-foreground sm:size-11 [&>span]:sr-only [&_svg]:size-[18px]";

interface ConfiguratorHeaderProps {
  /** Desktop: the "Request a quote" button sits in the header (phones have it at the end of the options). */
  showRequest: boolean;
  className?: string;
}

/** Transparent top bar over the showroom: brand, load / save / share / reset and the request button. */
export function ConfiguratorHeader({ showRequest, className }: ConfiguratorHeaderProps) {
  const openDialog = useConfiguratorStore((s) => s.openDialog);

  return (
    <header className={cn("flex h-16 shrink-0 items-center justify-between gap-3 px-4 text-studio-foreground sm:h-[76px] sm:px-6 lg:px-10", className)}>
      <Link href="/" aria-label="Home" className="flex items-center rounded-full focus-visible:ring-2 focus-visible:ring-ring">
        <BrandLogo tone="light" withWordmark={false} className="sm:hidden" />
        <BrandLogo tone="light" className="hidden sm:inline-flex" />
      </Link>
      <div className="flex shrink-0 items-center gap-2">
        <Button variant="ghost" onClick={() => openDialog("load")} data-testid="open-load" aria-label="Load saved configuration" className={iconButton}>
          <FolderOpen aria-hidden="true" />
          <span>Load</span>
        </Button>
        <Button variant="ghost" onClick={() => openDialog("save")} data-testid="open-save" aria-label="Save configuration" className={iconButton}>
          <Bookmark aria-hidden="true" />
          <span>Save</span>
        </Button>
        <ShareButton className={iconButton} />
        <ResetButton className={iconButton} />
        {showRequest && (
          <Button
            onClick={() => openDialog("request")}
            data-testid="open-request"
            className="ml-1 h-11 rounded-full px-5 text-sm font-semibold"
          >
            <Send data-icon="inline-start" aria-hidden="true" />
            Request a quote
          </Button>
        )}
      </div>
    </header>
  );
}
