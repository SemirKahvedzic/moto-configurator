"use client";

import { FileText, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/configurator/pricing";
import { useConfiguratorStore } from "@/store/configuratorStore";
import { cn } from "@/lib/utils";
import { usePrice, useVehicle } from "./hooks";

interface PriceSummaryProps {
  className?: string;
}

/** Sticky bar with the live total and the primary actions. */
export function PriceSummary({ className }: PriceSummaryProps) {
  const price = usePrice();
  const vehicle = useVehicle();
  const showPrices = vehicle.showPrices !== false;
  const openDialog = useConfiguratorStore((s) => s.openDialog);

  return (
    <div
      data-testid="price-bar"
      className={cn(
        // Phones/tablets: a slimmer bar (buttons only, closer to the bottom edge) leaves more room for the options.
        "flex flex-col gap-3 border-t bg-background/95 px-4 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] backdrop-blur supports-[backdrop-filter]:bg-background/80 max-lg:gap-2.5 max-lg:pt-2.5 max-lg:pb-[calc(0.625rem+env(safe-area-inset-bottom,0px))] sm:px-5",
        className,
      )}
    >
      {!showPrices && (
        <p className="hidden text-[11px] font-medium tracking-[0.16em] text-muted-foreground uppercase lg:block">
          {vehicle.manufacturer} {vehicle.model} · price on request
        </p>
      )}
      {showPrices && (
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[11px] font-medium tracking-[0.16em] text-muted-foreground uppercase">
            Total price
          </p>
          <p
            key={price.total}
            data-testid="total-price"
            className="animate-price-flash font-heading text-2xl font-semibold tracking-tight tabular-nums"
            aria-live="polite"
          >
            {formatCurrency(price.total, price.currency)}
          </p>
        </div>
        <p className="shrink-0 text-right text-xs text-muted-foreground tabular-nums">
          Base {formatCurrency(price.basePrice, price.currency)}
          <br />
          Options <span data-testid="options-total">{formatCurrency(price.optionsTotal, price.currency)}</span>
        </p>
      </div>
      )}
      {/* Save lives in the top bar next to Load / Share / Reset. */}
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" size="lg" data-testid="open-summary" onClick={() => openDialog("summary")}>
          <FileText data-icon="inline-start" aria-hidden="true" />
          Summary
        </Button>
        <Button size="lg" data-testid="open-request" onClick={() => openDialog("request")}>
          <Send data-icon="inline-start" aria-hidden="true" />
          Request
        </Button>
      </div>
    </div>
  );
}
