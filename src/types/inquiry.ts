import type { VehicleConfiguration, ConfigurationSummary } from "./configuration";

export interface InquiryCustomer {
  fullName: string;
  email: string;
  phone: string;
  country: string;
  message: string;
}

/** Payload sent to the inquiry endpoint (and offered for download in demo mode). */
export interface InquiryPayload {
  customer: InquiryCustomer;
  configuration: VehicleConfiguration;
  summary: ConfigurationSummary;
  /** Shareable configurator URL, when available. */
  shareUrl?: string;
  createdAt: string;
}

export type InquiryResult =
  | { status: "sent"; inquiryId: string }
  | { status: "demo-not-sent"; payload: InquiryPayload; reason: string }
  | { status: "error"; message: string };
