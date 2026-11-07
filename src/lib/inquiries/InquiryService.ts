import type { Vehicle } from "@/types/vehicle";
import type { VehicleConfiguration } from "@/types/configuration";
import type { InquiryCustomer, InquiryPayload, InquiryResult } from "@/types/inquiry";
import { buildSummary } from "@/lib/configurator/summary";

/**
 * Inquiry submission abstraction.
 *
 * The demo implementation posts to `/api/inquiries`, which answers with
 * "not configured" unless a delivery target is set via environment variables.
 * The UI never claims an inquiry was sent unless the service reports `sent`.
 */
export interface InquiryService {
  submit(payload: InquiryPayload): Promise<InquiryResult>;
}

export function buildInquiryPayload(
  vehicle: Vehicle,
  configuration: VehicleConfiguration,
  customer: InquiryCustomer,
  shareUrl?: string,
): InquiryPayload {
  return {
    customer,
    configuration,
    summary: buildSummary(vehicle, configuration),
    shareUrl,
    createdAt: new Date().toISOString(),
  };
}
