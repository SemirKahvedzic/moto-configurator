import type { InquiryPayload, InquiryResult } from "@/types/inquiry";
import type { InquiryService } from "./InquiryService";

/**
 * Posts inquiries to the app's own Route Handler. When the handler reports
 * that no delivery target is configured (HTTP 501), the result is
 * `demo-not-sent` so the UI can offer the payload for download instead of
 * pretending the inquiry was delivered.
 */
export class HttpInquiryService implements InquiryService {
  constructor(private readonly endpoint = "/api/inquiries") {}

  async submit(payload: InquiryPayload): Promise<InquiryResult> {
    try {
      const response = await fetch(this.endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer: payload.customer,
          configuration: payload.configuration,
          shareUrl: payload.shareUrl,
        }),
      });

      const body = (await response.json().catch(() => ({}))) as {
        status?: string;
        inquiryId?: string;
        message?: string;
      };

      if (response.status === 501 || body.status === "not_configured") {
        return {
          status: "demo-not-sent",
          payload,
          reason: body.message ?? "No inquiry delivery service is configured for this deployment.",
        };
      }
      if (response.ok && body.status === "sent" && body.inquiryId) {
        return { status: "sent", inquiryId: body.inquiryId };
      }
      return { status: "error", message: body.message ?? `Request failed with status ${response.status}.` };
    } catch (error) {
      return { status: "error", message: error instanceof Error ? error.message : "Network error." };
    }
  }
}

let service: InquiryService | undefined;

export function getInquiryService(): InquiryService {
  if (!service) service = new HttpInquiryService();
  return service;
}

export function setInquiryService(custom: InquiryService): void {
  service = custom;
}
