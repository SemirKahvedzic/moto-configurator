import type { Vehicle } from "@/types/vehicle";
import type { PriceBreakdown, PriceLine, SelectionValue } from "@/types/configuration";
import { getSelectedIds } from "./lookup";

/**
 * Pricing engine. Prices are plain numbers in the vehicle currency; the demo
 * uses illustrative EUR amounts. Kept free of React so it can be unit tested
 * and reused server-side (e.g. to price an inquiry).
 */
export function calculatePrice(
  vehicle: Vehicle,
  selections: Record<string, SelectionValue>,
): PriceBreakdown {
  const lines: PriceLine[] = [];

  for (const category of vehicle.categories) {
    for (const group of category.groups) {
      const selectedIds = getSelectedIds(selections, group.id);
      for (const option of group.options) {
        if (!selectedIds.includes(option.id)) continue;
        lines.push({
          categoryId: category.id,
          categoryName: category.name,
          groupId: group.id,
          groupName: group.name,
          option,
        });
      }
    }
  }

  const optionsTotal = lines.reduce((sum, line) => sum + line.option.price, 0);
  return {
    basePrice: vehicle.basePrice,
    currency: vehicle.currency,
    lines,
    optionsTotal,
    total: vehicle.basePrice + optionsTotal,
  };
}

const formatterCache = new Map<string, Intl.NumberFormat>();

export function formatCurrency(amount: number, currency = "EUR", locale = "de-DE"): string {
  const key = `${locale}|${currency}`;
  let formatter = formatterCache.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
      minimumFractionDigits: 0,
    });
    formatterCache.set(key, formatter);
  }
  return formatter.format(amount);
}

/** "Included" for zero-priced options, otherwise a signed delta such as "+ 2.800 €". */
export function formatOptionPrice(price: number, currency = "EUR", locale = "de-DE"): string {
  if (price === 0) return "Included";
  const sign = price > 0 ? "+" : "−";
  return `${sign} ${formatCurrency(Math.abs(price), currency, locale)}`;
}
