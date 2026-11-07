"use client";

import type { ConfigurationCategory as Category } from "@/types/vehicle";
import { formatCurrency } from "@/lib/configurator/pricing";
import { cn } from "@/lib/utils";
import { OptionSelector } from "./OptionSelector";
import { usePrice, useVehicle } from "./hooks";

interface ConfigurationCategoryProps {
  category: Category;
}

/** Heading used by both the desktop accordion and the mobile tabs. */
export function CategoryHeading({
  category,
  compact = false,
  active = false,
}: {
  category: Category;
  compact?: boolean;
  active?: boolean;
}) {
  const vehicle = useVehicle();
  const price = usePrice();
  const lines = price.lines.filter((line) => line.categoryId === category.id);
  const subtotal = lines.reduce((sum, line) => sum + line.option.price, 0);
  const upgrades = lines.filter((line) => line.option.price > 0).length;
  const showPrices = vehicle.showPrices !== false;
  // Without published prices the heading lists the number of choices instead of upgrades / subtotal.
  const subtitle = showPrices
    ? upgrades > 0
      ? `${upgrades} upgrade${upgrades === 1 ? "" : "s"}`
      : "Standard equipment"
    : `${category.groups.length} choice${category.groups.length === 1 ? "" : "s"}`;

  return (
    <span className="flex w-full items-center gap-3">
      <span
        className={cn(
          "flex size-8 shrink-0 items-center justify-center rounded-full border font-heading text-[11px] font-semibold tracking-[0.12em] transition-colors",
          active ? "border-brand bg-brand text-brand-foreground" : "border-border bg-background text-muted-foreground",
        )}
      >
        {category.index}
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="font-heading text-[15px] font-semibold">{category.name}</span>
        {!compact && (
          <span className="text-[11px] text-muted-foreground">{subtitle}</span>
        )}
      </span>
      {!compact && showPrices && (
        <span
          className={cn(
            "ml-auto shrink-0 text-xs tabular-nums",
            subtotal > 0 ? "font-semibold text-foreground" : "text-muted-foreground",
          )}
        >
          {subtotal > 0 ? `+ ${formatCurrency(subtotal, vehicle.currency)}` : "Included"}
        </span>
      )}
    </span>
  );
}

export function ConfigurationCategory({ category }: ConfigurationCategoryProps) {
  return (
    <div className="flex flex-col gap-7" data-testid={`category-${category.id}`}>
      {/* Phones skip the category intro to leave more room for the options; tablets and desktop keep it. */}
      {category.description && <p className="hidden text-xs text-muted-foreground md:block">{category.description}</p>}
      {category.groups.map((group) => (
        <OptionSelector key={group.id} group={group} />
      ))}
    </div>
  );
}
