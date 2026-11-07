/**
 * Public surface of the configurator module for host applications.
 *
 * import { CarConfigurator } from "@/components/configurator";
 */
export { CarConfigurator, type CarConfiguratorProps } from "./CarConfigurator";
export { VehicleViewer, type VehicleViewerProps } from "./VehicleViewer";
export type { Vehicle, VehicleCamera, ConfigurationCategory, OptionGroup, ConfigurationOption, CompatibilityRule } from "@/types/vehicle";
export type { VehicleConfiguration, SavedConfiguration, PriceBreakdown, ConfigurationSummary } from "@/types/configuration";
export type { InquiryPayload, InquiryResult } from "@/types/inquiry";
export { calculatePrice, formatCurrency } from "@/lib/configurator/pricing";
export { buildSummary } from "@/lib/configurator/summary";
export { encodeShareParam, decodeShareParam, buildShareUrl } from "@/lib/configurator/serialization";
export { setConfigurationRepository, type ConfigurationRepository } from "@/lib/persistence";
export { setInquiryService } from "@/lib/inquiries/httpInquiryService";
export type { InquiryService } from "@/lib/inquiries/InquiryService";
