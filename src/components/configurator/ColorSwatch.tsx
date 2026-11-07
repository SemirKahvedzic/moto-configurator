"use client";

import { Check } from "lucide-react";
import type { ConfigurationOption } from "@/types/vehicle";
import { formatOptionPrice } from "@/lib/configurator/pricing";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

interface ColorSwatchProps {
  option: ConfigurationOption;
  currency: string;
  selected: boolean;
  onSelect: () => void;
  size?: "md" | "lg";
}

function isLight(hex?: string): boolean {
  if (!hex) return false;
  const value = hex.replace("#", "");
  if (value.length !== 6) return false;
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.72;
}

export function ColorSwatch({ option, currency, selected, onSelect, size = "md" }: ColorSwatchProps) {
  const light = isLight(option.colorHex);
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={`${option.name}, ${formatOptionPrice(option.price, currency)}`}
            data-testid={`option-${option.id}`}
            onClick={onSelect}
          />
        }
        className={cn(
          "relative flex shrink-0 items-center justify-center rounded-full border transition-all duration-200",
          size === "lg" ? "size-12" : "size-10",
          selected
            ? "scale-105 border-brand ring-2 ring-brand ring-offset-2 ring-offset-background shadow-md"
            : "border-border hover:scale-105",
          "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        )}
        style={{
          background: option.colorHex
            ? `radial-gradient(circle at 35% 30%, ${light ? "rgba(255,255,255,0.9)" : "rgba(255,255,255,0.35)"} 0%, ${option.colorHex} 45%, ${option.colorHex} 100%)`
            : undefined,
        }}
      >
        {selected && <Check className={cn("size-4", light ? "text-black" : "text-white")} strokeWidth={3} aria-hidden="true" />}
      </TooltipTrigger>
      <TooltipContent>
        {option.name} · {formatOptionPrice(option.price, currency)}
      </TooltipContent>
    </Tooltip>
  );
}
