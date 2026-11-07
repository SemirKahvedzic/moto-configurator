import type { SavedConfiguration, VehicleConfiguration } from "@/types/configuration";

export interface SaveConfigurationInput {
  name: string;
  configuration: VehicleConfiguration;
  totalPrice: number;
  currency: string;
}

/**
 * Storage abstraction for saved configurations.
 *
 * The demo app ships a browser localStorage implementation. A production
 * implementation can call Next.js Route Handlers backed by PostgreSQL/Prisma
 * and return server-generated IDs without changing any UI code.
 */
export interface ConfigurationRepository {
  /** Human-readable description shown in the UI, e.g. "this browser". */
  readonly storageLabel: string;
  readonly isServerBacked: boolean;
  list(vehicleId?: string): Promise<SavedConfiguration[]>;
  get(id: string): Promise<SavedConfiguration | undefined>;
  save(input: SaveConfigurationInput): Promise<SavedConfiguration>;
  delete(id: string): Promise<void>;
}
