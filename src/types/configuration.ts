import type { ConfigurationOption } from "./vehicle";

export const CONFIGURATION_VERSION = 1 as const;

export type SelectionValue = string | string[];

/** The user's current configuration for one vehicle. */
export interface VehicleConfiguration {
  version: typeof CONFIGURATION_VERSION;
  vehicleId: string;
  /** groupId -> optionId (single groups) or optionId[] (multiple groups). */
  selectedOptions: Record<string, SelectionValue>;
  selectedCameraId: string;
}

export interface SavedConfiguration {
  id: string;
  name: string;
  /** ISO 8601 timestamp. */
  createdAt: string;
  configuration: VehicleConfiguration;
  totalPrice: number;
  currency: string;
}

export type AdjustmentType = "auto-selected" | "auto-deselected";

/** A change the engine made automatically to keep the configuration valid. */
export interface ConfigurationAdjustment {
  type: AdjustmentType;
  groupId: string;
  optionId: string;
  optionName: string;
  reason: string;
}

export interface SelectionResult {
  configuration: VehicleConfiguration;
  adjustments: ConfigurationAdjustment[];
  /** Set when the requested change was rejected; `configuration` is unchanged. */
  error?: string;
}

export interface PriceLine {
  categoryId: string;
  categoryName: string;
  groupId: string;
  groupName: string;
  option: ConfigurationOption;
}

export interface PriceBreakdown {
  basePrice: number;
  currency: string;
  lines: PriceLine[];
  optionsTotal: number;
  total: number;
}

export interface SummaryCategory {
  categoryId: string;
  index: string;
  name: string;
  items: PriceLine[];
  subtotal: number;
}

export interface ConfigurationSummary {
  vehicleId: string;
  vehicleName: string;
  basePrice: number;
  currency: string;
  categories: SummaryCategory[];
  optionsTotal: number;
  total: number;
}
