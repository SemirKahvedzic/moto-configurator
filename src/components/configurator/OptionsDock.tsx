"use client";

import { useEffect, useRef } from "react";
import { FileText, Send } from "lucide-react";
import type { ConfigurationOption, OptionGroup } from "@/types/vehicle";
import { Button } from "@/components/ui/button";
import { formatCurrency, formatOptionPrice } from "@/lib/configurator/pricing";
import { isOptionCompatible } from "@/lib/configurator/compatibility";
import { getSelectedIds } from "@/lib/configurator/lookup";
import { imageForOption, prefetchImage } from "@/lib/configurator/prefetch";
import { useConfiguratorStore } from "@/store/configuratorStore";
import { cn } from "@/lib/utils";
import { useOptionActions, usePrice, useVehicle } from "./hooks";

interface OptionsDockProps {
  /** `floating`: the glass bar over the showroom (desktop); `sheet`: the panel under the motorcycle (phones). */
  variant: "floating" | "sheet";
  className?: string;
}

/**
 * Every choice of the configurator: one tab per category (Paint, Exhaust, Seat…), the groups of the open tab
 * side by side, and the summary / request actions. Generated from the vehicle definition.
 */
export function OptionsDock({ variant, className }: OptionsDockProps) {
  const vehicle = useVehicle();
  const activeCategoryId = useConfiguratorStore((s) => s.activeCategoryId);
  const setActiveCategory = useConfiguratorStore((s) => s.setActiveCategory);
  const pendingScroll = useConfiguratorStore((s) => s.pendingScrollCategoryId);
  const requestScroll = useConfiguratorStore((s) => s.requestScrollToCategory);
  const rootRef = useRef<HTMLDivElement>(null);
  const category = vehicle.categories.find((c) => c.id === activeCategoryId) ?? vehicle.categories[0];
  const floating = variant === "floating";

  // "Edit" in the summary: open that category and, on phones, bring the panel into view.
  useEffect(() => {
    if (!pendingScroll) return;
    setActiveCategory(pendingScroll);
    const timer = window.setTimeout(() => {
      if (!floating) rootRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      requestScroll(null);
    }, 60);
    return () => window.clearTimeout(timer);
  }, [pendingScroll, requestScroll, setActiveCategory, floating]);

  // Tabs follow the WAI-ARIA pattern: arrow keys move between them.
  const onTabKey = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const ids = vehicle.categories.map((c) => c.id);
    const current = ids.indexOf(category.id);
    const next = ids[(current + (event.key === "ArrowRight" ? 1 : -1) + ids.length) % ids.length];
    setActiveCategory(next);
    rootRef.current?.querySelector<HTMLElement>(`[data-testid="tab-${next}"]`)?.focus();
  };

  return (
    <div
      ref={rootRef}
      data-testid="options-dock"
      className={cn(
        floating
          ? "glass flex items-center gap-5 rounded-[22px] p-3 pr-4 shadow-[0_30px_80px_-30px_rgb(0_0_0/0.8)]"
          : "flex flex-col gap-5 rounded-t-3xl border-t border-glass-border bg-card px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]",
        className,
      )}
    >
      {!floating && <span aria-hidden="true" className="mx-auto h-1 w-10 rounded-full bg-white/20" />}

      {vehicle.categories.length > 1 && (
        <div
          role="tablist"
          aria-label="Configuration categories"
          onKeyDown={onTabKey}
          className={cn("flex shrink-0 gap-1 rounded-2xl bg-white/5 p-1", !floating && "w-full")}
        >
          {vehicle.categories.map((c) => {
            const active = c.id === category.id;
            return (
              <button
                key={c.id}
                type="button"
                role="tab"
                id={`tab-${c.id}`}
                aria-selected={active}
                aria-controls={`panel-${c.id}`}
                tabIndex={active ? 0 : -1}
                data-testid={`tab-${c.id}`}
                onClick={() => setActiveCategory(c.id)}
                className={cn(
                  "h-11 rounded-xl px-4 text-[13px] font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                  !floating && "flex-1 px-2",
                  active ? "bg-white/12 text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {c.name}
              </button>
            );
          })}
        </div>
      )}

      <div
        role="tabpanel"
        id={`panel-${category.id}`}
        aria-labelledby={`tab-${category.id}`}
        data-testid={`category-${category.id}`}
        className={cn("flex min-w-0", floating ? "flex-1 items-start gap-8" : "flex-col gap-5")}
      >
        {category.groups.map((group) => (
          <GroupControl key={group.id} group={group} />
        ))}
      </div>

      <DockActions floating={floating} />
    </div>
  );
}

/** The selected option(s) of a group, by name. */
function useSelected(group: OptionGroup): ConfigurationOption[] {
  const selections = useConfiguratorStore((s) => s.configuration.selectedOptions);
  const ids = getSelectedIds(selections, group.id);
  return group.options.filter((option) => ids.includes(option.id));
}

function GroupControl({ group }: { group: OptionGroup }) {
  const vehicle = useVehicle();
  const { choose, isSelected } = useOptionActions();
  const selections = useConfiguratorStore((s) => s.configuration.selectedOptions);
  const cameraId = useConfiguratorStore((s) => s.configuration.selectedCameraId);
  const selected = useSelected(group);
  const showPrices = vehicle.showPrices !== false;
  // Hovering / focusing an option fetches its render for the current view, so the click is instant.
  const preview = (optionId: string) => prefetchImage(imageForOption(vehicle, selections, cameraId, group.id, optionId));
  // Groups like "upholstery colour" only list the options that go with the other choices.
  const options = group.hideIncompatible
    ? group.options.filter((o) => isSelected(group.id, o.id) || isOptionCompatible(vehicle, selections, o.id, group.id))
    : group.options;
  const role = group.selection === "multiple" ? "checkbox" : !group.required ? "switch" : "radio";
  const selectedText = selected.map((o) => o.name).join(", ") || "None";
  const finish = selected.length === 1 && group.display === "swatch" ? selected[0].description : undefined;

  return (
    <section aria-labelledby={`group-${group.id}`} data-testid={`group-${group.id}`} className="flex min-w-0 flex-col gap-2.5">
      <header className="flex items-baseline justify-between gap-3">
        <h3 id={`group-${group.id}`} className="font-mono text-[11px] font-normal tracking-[0.18em] text-studio-muted uppercase">
          {group.name}
        </h3>
        {group.display === "swatch" && (
          <p aria-live="polite" className="truncate text-[13px] font-semibold">
            {selectedText}
            {finish && <span className="ml-2 font-mono text-[10px] font-normal tracking-[0.16em] text-studio-muted uppercase">{finish}</span>}
          </p>
        )}
      </header>

      {group.display === "swatch" ? (
        <div role={role === "radio" ? "radiogroup" : "group"} aria-label={group.name} className="flex flex-wrap gap-3.5">
          {options.map((option) => {
            const active = isSelected(group.id, option.id);
            return (
              <button
                key={option.id}
                type="button"
                role={role}
                aria-checked={active}
                aria-label={showPrices ? `${option.name}, ${formatOptionPrice(option.price, vehicle.currency)}` : option.name}
                title={option.name}
                data-testid={`option-${option.id}`}
                onClick={() => choose(group, option)}
                onPointerEnter={() => preview(option.id)}
                onFocus={() => preview(option.id)}
                className={cn(
                  "size-11 shrink-0 rounded-full transition-[box-shadow,transform] duration-200 focus-visible:outline-offset-4 lg:size-12",
                  active
                    ? "shadow-[0_0_0_3px_var(--card),0_0_0_5px_var(--brand)]"
                    : "shadow-[inset_0_0_0_1px_rgb(255_255_255/0.22)] hover:scale-105",
                )}
                style={{ background: option.colorHex ?? "var(--muted)" }}
              />
            );
          })}
        </div>
      ) : (
        <div
          role={role === "radio" ? "radiogroup" : "group"}
          aria-label={group.name}
          className="flex flex-wrap gap-1 rounded-xl bg-white/5 p-1"
        >
          {options.map((option) => {
            const active = isSelected(group.id, option.id);
            return (
              <button
                key={option.id}
                type="button"
                role={role}
                aria-checked={active}
                title={option.description}
                data-testid={`option-${option.id}`}
                onClick={() => choose(group, option)}
                onPointerEnter={() => preview(option.id)}
                onFocus={() => preview(option.id)}
                className={cn(
                  "flex h-10 min-w-0 flex-1 items-center justify-center gap-2 rounded-lg px-3.5 text-[13px] whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                  active ? "bg-white/14 font-semibold text-foreground" : "font-medium text-muted-foreground hover:text-foreground",
                )}
              >
                {option.colorHex && (
                  <span
                    aria-hidden="true"
                    className="size-3.5 shrink-0 rounded-full shadow-[inset_0_0_0_1px_rgb(255_255_255/0.3)]"
                    style={{ background: option.colorHex }}
                  />
                )}
                {option.name}
                {showPrices && option.price > 0 && (
                  <span className="text-[11px] font-normal text-muted-foreground tabular-nums">
                    + {formatCurrency(option.price, vehicle.currency)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

/** Price (or "price on request") with the summary and request buttons. */
function DockActions({ floating }: { floating: boolean }) {
  const vehicle = useVehicle();
  const price = usePrice();
  const openDialog = useConfiguratorStore((s) => s.openDialog);
  const showPrices = vehicle.showPrices !== false;

  const priceLabel = showPrices ? (
    <span className="flex flex-col">
      <span className="font-mono text-[10px] tracking-[0.18em] text-studio-muted uppercase">Total</span>
      <span key={price.total} data-testid="total-price" aria-live="polite" className="animate-price-flash text-lg font-semibold tabular-nums">
        {formatCurrency(price.total, price.currency)}
      </span>
    </span>
  ) : (
    <span className="font-mono text-[10px] tracking-[0.18em] text-studio-muted uppercase">Price on request</span>
  );

  if (floating) {
    return (
      <div data-testid="price-bar" className="flex shrink-0 flex-col items-end gap-2 border-l border-glass-border pl-5">
        {priceLabel}
        <Button variant="outline" size="sm" data-testid="open-summary" onClick={() => openDialog("summary")} className="rounded-full">
          <FileText data-icon="inline-start" aria-hidden="true" />
          Summary
        </Button>
      </div>
    );
  }

  return (
    <div data-testid="price-bar" className="flex flex-col gap-3 border-t border-glass-border pt-4">
      {priceLabel}
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" size="lg" data-testid="open-summary" onClick={() => openDialog("summary")} className="h-12 rounded-full">
          <FileText data-icon="inline-start" aria-hidden="true" />
          Summary
        </Button>
        <Button size="lg" data-testid="open-request" onClick={() => openDialog("request")} className="h-12 rounded-full">
          <Send data-icon="inline-start" aria-hidden="true" />
          Request a quote
        </Button>
      </div>
    </div>
  );
}

/** "Your build": every category with the options chosen in it (desktop, over the showroom). */
export function BuildCard({ className }: { className?: string }) {
  const vehicle = useVehicle();
  const selections = useConfiguratorStore((s) => s.configuration.selectedOptions);
  const rows = vehicle.categories.map((category) => {
    const names = category.groups.flatMap((group) => {
      const ids = getSelectedIds(selections, group.id);
      return group.options.filter((o) => ids.includes(o.id)).map((o) => o.name);
    });
    return { id: category.id, name: category.name, names: names.length > 0 ? names : ["None"] };
  });

  return (
    <aside aria-label="Your build" data-testid="build-card" className={cn("glass flex w-72 flex-col gap-2.5 rounded-2xl px-5 py-4", className)}>
      <span className="font-mono text-[10px] tracking-[0.2em] text-studio-muted uppercase">Your build</span>
      <dl className="flex flex-col gap-2.5 text-[13px]">
        {rows.map((row) => (
          <div key={row.id} className="flex items-baseline justify-between gap-4">
            <dt className="shrink-0 text-studio-muted">{row.name}</dt>
            {/* Several choices in one category (e.g. exhaust colour and material): one per line, right-aligned. */}
            <dd className="flex min-w-0 flex-col items-end gap-0.5 text-right">
              {row.names.map((name, i) => (
                <span key={`${i}:${name}`} className="animate-in fade-in max-w-full truncate duration-300">
                  {name}
                </span>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </aside>
  );
}
