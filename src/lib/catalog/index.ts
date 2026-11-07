import type { Vehicle, VehicleSummary } from "@/types/vehicle";
import { sportsBike } from "@/data/vehicles/sports-bike";

/**
 * Vehicle catalog.
 *
 * The demo catalog is a static map of vehicle definitions bundled with the
 * app. A production catalog can replace these functions with async loaders
 * (database, CMS, API) without touching the configurator UI, which only ever
 * receives a `Vehicle` object.
 */

/**
 * Confidential client models (`model3d.private`) exist only on local machines
 * (their folders are git-ignored). Unless this flag is set the catalog drops
 * `model3d`, so deployments offer the pre-rendered image set without a broken
 * 3D mode. Set `NEXT_PUBLIC_LOCAL_MODELS=1` in `.env.local` to work with the
 * model and the render tool locally.
 */
const LOCAL_MODELS = process.env.NEXT_PUBLIC_LOCAL_MODELS === "1";

function publish(vehicle: Vehicle): Vehicle {
  if (vehicle.model3d?.private && !LOCAL_MODELS) {
    const { model3d: _private, ...withoutModel } = vehicle;
    void _private;
    return withoutModel;
  }
  return vehicle;
}

const vehicles: Record<string, Vehicle> = Object.fromEntries(
  [sportsBike].map((vehicle) => [vehicle.id, publish(vehicle)]),
);

export function getVehicle(vehicleId: string): Vehicle | undefined {
  return vehicles[vehicleId];
}

export function listVehicles(): Vehicle[] {
  return Object.values(vehicles);
}

export function listVehicleSummaries(): VehicleSummary[] {
  return listVehicles().map(
    ({ id, manufacturer, model, variant, year, description, basePrice, currency, heroImage, isDemoData, showPrices }) => ({
      id,
      manufacturer,
      model,
      variant,
      year,
      description,
      basePrice,
      currency,
      heroImage,
      isDemoData,
      showPrices,
    }),
  );
}

export function getVehicleDisplayName(vehicle: Pick<Vehicle, "manufacturer" | "model">): string {
  return `${vehicle.manufacturer} ${vehicle.model}`;
}
