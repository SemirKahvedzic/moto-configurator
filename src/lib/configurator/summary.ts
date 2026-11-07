import type { Vehicle } from "@/types/vehicle";
import type { ConfigurationSummary, SummaryCategory, VehicleConfiguration } from "@/types/configuration";
import { calculatePrice } from "./pricing";

/** Groups the priced selections by category for the summary view and inquiries. */
export function buildSummary(vehicle: Vehicle, configuration: VehicleConfiguration): ConfigurationSummary {
  const breakdown = calculatePrice(vehicle, configuration.selectedOptions);

  const categories: SummaryCategory[] = vehicle.categories.map((category) => {
    const items = breakdown.lines.filter((line) => line.categoryId === category.id);
    return {
      categoryId: category.id,
      index: category.index,
      name: category.name,
      items,
      subtotal: items.reduce((sum, line) => sum + line.option.price, 0),
    };
  });

  return {
    vehicleId: vehicle.id,
    vehicleName: `${vehicle.manufacturer} ${vehicle.model} ${vehicle.variant}`.trim(),
    basePrice: breakdown.basePrice,
    currency: breakdown.currency,
    categories,
    optionsTotal: breakdown.optionsTotal,
    total: breakdown.total,
  };
}
