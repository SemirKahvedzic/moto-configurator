"use client";

import { Check, Info, Plus } from "lucide-react";
import type { ConfigurationOption, OptionGroup } from "@/types/vehicle";
import { formatCurrency, formatOptionPrice } from "@/lib/configurator/pricing";
import { getOptionConstraints, isOptionCompatible } from "@/lib/configurator/compatibility";
import { getSelectedIds } from "@/lib/configurator/lookup";
import { imageForOption, prefetchImage } from "@/lib/configurator/prefetch";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useConfiguratorStore } from "@/store/configuratorStore";
import { ColorSwatch } from "./ColorSwatch";
import { useOptionActions, useVehicle } from "./hooks";

interface OptionSelectorProps {
  group: OptionGroup;
}

/** Renders one option group with the control type declared in the vehicle data. */
export function OptionSelector({ group }: OptionSelectorProps) {
  const vehicle = useVehicle();
  const { choose, isSelected } = useOptionActions();
  const selections = useConfiguratorStore((s) => s.configuration.selectedOptions);
  const cameraId = useConfiguratorStore((s) => s.configuration.selectedCameraId);
  // Hovering / focusing an option fetches its render for the current camera, so the click is instant.
  const preview = (optionId: string) => prefetchImage(imageForOption(vehicle, selections, cameraId, group.id, optionId));
  const currency = vehicle.currency;
  const showPrices = vehicle.showPrices !== false;

  const selectedIds = getSelectedIds(selections, group.id);
  const selectedOptions = group.options.filter((o) => selectedIds.includes(o.id));
  // Groups like "upholstery colour" only list the codes that belong to the chosen material.
  const visibleOptions = group.hideIncompatible
    ? group.options.filter((o) => selectedIds.includes(o.id) || isOptionCompatible(vehicle, selections, o.id, group.id))
    : group.options;
  const selectedTotal = selectedOptions.reduce((sum, o) => sum + o.price, 0);

  return (
    <section aria-labelledby={`group-${group.id}`} data-testid={`group-${group.id}`} className="space-y-3">
      <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <div className="min-w-0">
          <h4 id={`group-${group.id}`} className="text-[13px] font-semibold tracking-wide text-foreground uppercase">
            {group.name}
            {!group.required && group.selection === "single" && (
              <span className="ml-1.5 text-[11px] font-normal tracking-normal text-muted-foreground normal-case">
                optional
              </span>
            )}
          </h4>
          {group.description && <p className="mt-0.5 text-xs text-muted-foreground">{group.description}</p>}
        </div>
        <SelectionPill
          key={selectedOptions.map((o) => o.id).join("|")}
          names={selectedOptions.map((o) => o.name)}
          total={showPrices ? selectedTotal : 0}
          currency={currency}
        />
      </header>

      {group.display === "swatch" && (
        <div role="radiogroup" aria-label={group.name} className="flex flex-wrap gap-x-2 gap-y-3">
          {visibleOptions.map((option) => {
            const selected = isSelected(group.id, option.id);
            return (
              <div
                key={option.id}
                className="flex w-16 flex-col items-center gap-1.5 text-center"
                onPointerEnter={() => preview(option.id)}
                onFocusCapture={() => preview(option.id)}
              >
                <ColorSwatch
                  option={option}
                  currency={currency}
                  selected={selected}
                  onSelect={() => choose(group, option)}
                  size="lg"
                />
                <span
                  className={cn(
                    "line-clamp-2 text-[11px] leading-tight",
                    selected ? "font-semibold text-foreground" : "text-muted-foreground",
                  )}
                >
                  {option.name}
                </span>
                {showPrices && option.price > 0 && (
                  <span className="-mt-1 text-[10px] text-muted-foreground tabular-nums">
                    + {formatCurrency(option.price, currency)}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}

      {group.display === "material" && (
        <div role="radiogroup" aria-label={group.name} className="grid grid-cols-3 gap-2">
          {visibleOptions.map((option) => (
            <MaterialTile
              key={option.id}
              option={option}
              currency={currency}
              showPrices={showPrices}
              selected={isSelected(group.id, option.id)}
              onSelect={() => choose(group, option)}
              onPreview={() => preview(option.id)}
            />
          ))}
        </div>
      )}

      {(group.display === "card" || group.display === "toggle") && (
        <div role={group.selection === "single" ? "radiogroup" : "group"} aria-label={group.name} className="flex flex-col gap-2">
          {visibleOptions.map((option) => (
            <OptionCard
              key={option.id}
              option={option}
              group={group}
              currency={currency}
              showPrices={showPrices}
              constraints={getOptionConstraints(vehicle, option.id)}
              selected={isSelected(group.id, option.id)}
              onSelect={() => choose(group, option)}
              onPreview={() => preview(option.id)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

/** Shows what is currently selected in a group; re-mounts (and animates) on change. */
function SelectionPill({ names, total, currency }: { names: string[]; total: number; currency: string }) {
  if (names.length === 0) {
    return <span className="shrink-0 text-[11px] text-muted-foreground lg:text-xs">None selected</span>;
  }
  return (
    <span
      aria-live="polite"
      className="animate-in fade-in slide-in-from-right-1 ml-auto flex min-w-0 max-w-full items-center gap-1 rounded-full border border-brand/40 bg-brand/10 py-0.5 pr-2 pl-1 text-[10px] font-medium duration-300 lg:gap-1.5 lg:py-1 lg:pr-2.5 lg:pl-1.5 lg:text-[11px]"
    >
      <span className="flex size-3.5 shrink-0 items-center justify-center rounded-full bg-brand text-brand-foreground lg:size-4">
        <Check className="size-2 lg:size-2.5" strokeWidth={3.5} aria-hidden="true" />
      </span>
      <span className="truncate">{names.join(", ")}</span>
      {total > 0 && <span className="shrink-0 whitespace-nowrap text-muted-foreground tabular-nums">+ {formatCurrency(total, currency)}</span>}
    </span>
  );
}

interface TileProps {
  option: ConfigurationOption;
  currency: string;
  showPrices: boolean;
  selected: boolean;
  onSelect: () => void;
  /** Hover / focus: prefetch the render for this option. */
  onPreview?: () => void;
}

function MaterialTile({ option, currency, showPrices, selected, onSelect, onPreview }: TileProps) {
  const className = cn(
    "flex flex-col overflow-hidden rounded-xl border bg-card text-left transition-all duration-200",
    selected
      ? "border-brand shadow-[0_0_0_1px_var(--brand)]"
      : "border-border hover:-translate-y-px hover:border-foreground/30 hover:shadow-sm",
    "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
  );
  const body = (
    <>
      <span
        aria-hidden="true"
        className="relative block h-16 w-full"
        style={{
          background: option.colorHex
            ? `linear-gradient(135deg, ${option.colorHex} 0%, color-mix(in oklab, ${option.colorHex}, white 22%) 50%, ${option.colorHex} 100%)`
            : "var(--muted)",
        }}
      >
        <span className="absolute inset-0 opacity-40 [background-image:repeating-linear-gradient(45deg,rgba(255,255,255,0.09)_0_2px,transparent_2px_6px)]" />
        {selected && (
          <span className="absolute top-1.5 right-1.5 flex size-5 items-center justify-center rounded-full bg-brand text-brand-foreground shadow">
            <Check className="size-3" strokeWidth={3.5} />
          </span>
        )}
      </span>
      <span className={cn("flex flex-col gap-0.5 px-2.5 py-2", selected && "bg-brand/5")}>
        <span className={cn("text-xs", selected ? "font-semibold" : "font-medium")}>{option.name}</span>
        {option.description && <span className="line-clamp-2 text-[10px] leading-snug text-muted-foreground">{option.description}</span>}
        {showPrices && (
          <span className="text-[11px] text-muted-foreground tabular-nums">{formatOptionPrice(option.price, currency)}</span>
        )}
      </span>
    </>
  );
  const trigger = (
    <button type="button" role="radio" aria-checked={selected} data-testid={`option-${option.id}`} onClick={onSelect} />
  );
  if (!option.description) {
    return (
      <button
        type="button"
        role="radio"
        aria-checked={selected}
        data-testid={`option-${option.id}`}
        onClick={onSelect}
        onPointerEnter={onPreview}
        onFocus={onPreview}
        className={className}
      >
        {body}
      </button>
    );
  }
  // Descriptions are clamped on the tile; hovering or focusing it shows the full text.
  return (
    <Tooltip>
      <TooltipTrigger render={trigger} className={className} onPointerEnter={onPreview} onFocus={onPreview}>
        {body}
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-56 whitespace-normal">
        <span className="flex flex-col gap-0.5">
          <span className="font-medium">{option.name}</span>
          <span className="opacity-90">{option.description}</span>
        </span>
      </TooltipContent>
    </Tooltip>
  );
}

interface OptionCardProps extends TileProps {
  group: OptionGroup;
  constraints: string[];
}

function OptionCard({ option, group, currency, showPrices, constraints, selected, onSelect, onPreview }: OptionCardProps) {
  const isMultiple = group.selection === "multiple";
  const isToggle = group.display === "toggle" || (!group.required && group.selection === "single");
  const role = isMultiple ? "checkbox" : isToggle ? "switch" : "radio";

  return (
    <button
      type="button"
      role={role}
      aria-checked={selected}
      data-testid={`option-${option.id}`}
      onClick={onSelect}
      onPointerEnter={onPreview}
      onFocus={onPreview}
      className={cn(
        "group/card relative flex w-full items-start gap-3 overflow-hidden rounded-xl border bg-card px-3.5 py-3 text-left transition-all duration-200",
        selected
          ? "border-brand bg-brand/[0.06] shadow-[0_0_0_1px_var(--brand)]"
          : "border-border hover:-translate-y-px hover:border-foreground/30 hover:shadow-sm",
        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
      )}
    >
      {selected && <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1 bg-brand" />}
      <span
        aria-hidden="true"
        className={cn(
          "mt-0.5 flex size-5 shrink-0 items-center justify-center border transition-all duration-200",
          isMultiple || isToggle ? "rounded-md" : "rounded-full",
          selected
            ? "scale-105 border-brand bg-brand text-brand-foreground"
            : "border-input bg-background text-transparent group-hover/card:border-foreground/50",
        )}
      >
        {selected ? (
          <Check className="size-3" strokeWidth={3.5} />
        ) : isToggle ? (
          <Plus className="size-3 text-muted-foreground" />
        ) : null}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={cn("text-sm", selected ? "font-semibold" : "font-medium")}>{option.name}</span>
          {option.badge && (
            <Badge variant="secondary" className="h-5 rounded-sm px-1.5 text-[10px] tracking-wide uppercase">
              {option.badge}
            </Badge>
          )}
          {option.description && (
            <Tooltip>
              <TooltipTrigger
                render={<span tabIndex={0} role="button" aria-label={`More about ${option.name}`} />}
                className="inline-flex text-muted-foreground hover:text-foreground"
              >
                <Info className="size-3.5" aria-hidden="true" />
              </TooltipTrigger>
              <TooltipContent className="max-w-64 whitespace-normal">{option.description}</TooltipContent>
            </Tooltip>
          )}
        </span>
        {option.description && (
          <span className="line-clamp-1 text-[11px] text-muted-foreground">{option.description}</span>
        )}
        {constraints.length > 0 && (
          <span className="text-[11px] text-muted-foreground/80">{constraints.join(" · ")}</span>
        )}
      </span>
      {showPrices && (
        <span
          className={cn(
            "shrink-0 pt-0.5 text-xs tabular-nums",
            option.price === 0 ? "text-muted-foreground" : selected ? "font-semibold text-foreground" : "font-medium",
          )}
        >
          {formatOptionPrice(option.price, currency)}
        </span>
      )}
    </button>
  );
}
