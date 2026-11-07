import { NextResponse } from "next/server";
import { getVehicle } from "@/lib/catalog";
import { sanitizeConfiguration } from "@/lib/configurator/engine";
import { inquiryRequestSchema } from "@/lib/configurator/validation";
import { encodeShareParam, SHARE_PARAM } from "@/lib/configurator/serialization";
import { buildInquiryPayload } from "@/lib/inquiries/InquiryService";
import { buildInquiryEmail } from "@/lib/inquiries/inquiryEmail";
import { getMailConfig, sendInquiryEmail } from "@/lib/inquiries/mailer";
import { absoluteUrl, getSiteUrl } from "@/lib/site";

/**
 * Inquiry endpoint.
 *
 * Validates the customer data and configuration server-side and re-prices the
 * configuration from the catalog (never trusting client totals). The inquiry
 * is delivered by e-mail (`INQUIRY_EMAIL_TO` + SMTP settings, see
 * `src/lib/inquiries/mailer.ts`) and/or to `INQUIRY_WEBHOOK_URL`. With neither
 * configured the handler answers 501 so the UI can show an honest
 * "demo — not sent" state.
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ status: "error", message: "Request body must be JSON." }, { status: 400 });
  }

  const parsed = inquiryRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { status: "error", message: "Invalid inquiry.", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const vehicle = getVehicle(parsed.data.configuration.vehicleId);
  if (!vehicle) {
    return NextResponse.json({ status: "error", message: "Unknown vehicle." }, { status: 404 });
  }

  const { configuration } = sanitizeConfiguration(vehicle, parsed.data.configuration);
  const payload = buildInquiryPayload(vehicle, configuration, parsed.data.customer, parsed.data.shareUrl);

  const mailConfig = getMailConfig();
  const webhookUrl = process.env.INQUIRY_WEBHOOK_URL;
  if (!mailConfig && !webhookUrl) {
    return NextResponse.json(
      {
        status: "not_configured",
        message:
          "No inquiry delivery is configured for this deployment (set INQUIRY_EMAIL_TO with the SMTP settings, or INQUIRY_WEBHOOK_URL).",
      },
      { status: 501 },
    );
  }

  const inquiryId = `inq_${crypto.randomUUID()}`;

  if (mailConfig) {
    // Links are built here from the validated configuration, never taken from the request.
    const query = `?${SHARE_PARAM}=${encodeURIComponent(encodeShareParam(configuration))}`;
    const configurationUrl = absoluteUrl(`/configurator/${vehicle.id}${query}`);
    // The image only loads in the mail client when the site is public (no local URL, no site password).
    const imageIsPublic = !process.env.SITE_PASSWORD && !/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(getSiteUrl());
    const email = buildInquiryEmail({
      inquiryId,
      vehicle,
      payload,
      configurationUrl,
      imageUrl: imageIsPublic ? absoluteUrl(`/configurator/${vehicle.id}/share-image${query}`) : undefined,
    });
    try {
      await sendInquiryEmail(mailConfig, email, { name: payload.customer.fullName, address: payload.customer.email });
    } catch (error) {
      console.error("Inquiry e-mail could not be sent:", error);
      return NextResponse.json(
        { status: "error", message: "The inquiry could not be sent. Please try again later." },
        { status: 502 },
      );
    }
  }

  if (webhookUrl) {
    try {
      const response = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inquiryId, ...payload }),
      });
      if (!response.ok) {
        return NextResponse.json(
          { status: "error", message: `Delivery service responded with ${response.status}.` },
          { status: 502 },
        );
      }
    } catch {
      return NextResponse.json({ status: "error", message: "Delivery service is unreachable." }, { status: 502 });
    }
  }

  return NextResponse.json({ status: "sent", inquiryId }, { status: 201 });
}
