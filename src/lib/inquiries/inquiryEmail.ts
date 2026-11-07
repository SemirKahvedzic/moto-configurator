import type { Vehicle } from "@/types/vehicle";
import type { InquiryPayload } from "@/types/inquiry";
import { formatCurrency } from "@/lib/configurator/pricing";
import { countryName } from "./countries";

/**
 * The e-mail the dealer receives for every inquiry (HTML + plain text).
 *
 * Built with tables and inline styles so it renders the same in Gmail,
 * Outlook and Apple Mail. Everything the customer typed is escaped.
 */

export interface InquiryEmailInput {
  inquiryId: string;
  vehicle: Vehicle;
  payload: InquiryPayload;
  /** Link that reopens the configurator with this configuration. */
  configurationUrl: string;
  /** Absolute URL of the configured motorcycle's image (the share preview), when the site is public. */
  imageUrl?: string;
}

export interface InquiryEmail {
  subject: string;
  html: string;
  text: string;
}

const COLORS = {
  page: "#f2f1ee",
  card: "#ffffff",
  ink: "#1c1c1f",
  muted: "#6b6b70",
  line: "#e6e4df",
  brand: "#5cc8ff", // the app's --brand (electric blue): buttons, the dark header
  brandText: "#0b6fa8", // the same blue, dark enough for text on the white card
  dark: "#151517",
};

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Removes line breaks so customer input cannot leak into other header lines. */
function oneLine(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Europe/Rome",
  }).format(date);
}

interface SelectionRow {
  label: string;
  value: string;
  colorHex?: string;
  price: number;
}

interface CategoryBlock {
  index: string;
  name: string;
  rows: SelectionRow[];
}

function selectionBlocks(payload: InquiryPayload): CategoryBlock[] {
  return payload.summary.categories.map((category) => ({
    index: category.index,
    name: category.name,
    rows: category.items.map((item) => ({
      label: item.groupName,
      value: item.option.name,
      colorHex: item.option.colorHex,
      price: item.option.price,
    })),
  }));
}

export function buildInquiryEmail(input: InquiryEmailInput): InquiryEmail {
  const { inquiryId, vehicle, payload, configurationUrl, imageUrl } = input;
  const { customer, summary } = payload;
  const showPrices = vehicle.showPrices !== false;
  const country = countryName(customer.country);
  const received = formatDate(payload.createdAt);
  const blocks = selectionBlocks(payload);
  const total = showPrices ? formatCurrency(summary.total, summary.currency) : "Price on request";

  const subject = oneLine(`New configuration request: ${summary.vehicleName} from ${customer.fullName}`);

  // ---------- HTML ----------
  const e = escapeHtml;
  const phoneHref = customer.phone.replace(/[^+\d]/g, "");

  const contactRow = (label: string, value: string) => `
              <tr>
                <td style="padding:6px 0;width:110px;color:${COLORS.muted};font-size:13px;vertical-align:top;">${label}</td>
                <td style="padding:6px 0;color:${COLORS.ink};font-size:14px;vertical-align:top;">${value}</td>
              </tr>`;

  const swatch = (hex?: string) =>
    hex && /^#[0-9a-f]{3,8}$/i.test(hex)
      ? `<span style="display:inline-block;width:12px;height:12px;border-radius:6px;background:${hex};border:1px solid rgba(0,0,0,0.15);vertical-align:-1px;margin-right:8px;"></span>`
      : "";

  const categoriesHtml = blocks
    .map(
      (block) => `
          <tr>
            <td style="padding:18px 0 6px;font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:${COLORS.brandText};font-weight:600;">
              ${e(block.index)}&nbsp;&nbsp;${e(block.name)}
            </td>
          </tr>
          <tr>
            <td>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                ${
                  block.rows.length === 0
                    ? `<tr><td style="padding:8px 0;border-top:1px solid ${COLORS.line};color:${COLORS.muted};font-size:14px;">No selection</td></tr>`
                    : block.rows
                        .map(
                          (row) => `
                <tr>
                  <td style="padding:8px 12px 8px 0;border-top:1px solid ${COLORS.line};color:${COLORS.muted};font-size:13px;width:40%;vertical-align:top;">${e(row.label)}</td>
                  <td style="padding:8px 0;border-top:1px solid ${COLORS.line};color:${COLORS.ink};font-size:14px;vertical-align:top;">${swatch(row.colorHex)}${e(row.value)}</td>
                  ${
                    showPrices
                      ? `<td align="right" style="padding:8px 0 8px 12px;border-top:1px solid ${COLORS.line};color:${COLORS.ink};font-size:14px;white-space:nowrap;vertical-align:top;">${row.price === 0 ? "Included" : e(formatCurrency(row.price, summary.currency))}</td>`
                      : ""
                  }
                </tr>`,
                        )
                        .join("")
                }
              </table>
            </td>
          </tr>`,
    )
    .join("");

  const messageHtml = customer.message.trim()
    ? `
          <tr>
            <td style="padding:24px 32px 0;">
              <div style="font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:${COLORS.muted};font-weight:600;padding-bottom:8px;">Message</div>
              <div style="border-left:3px solid ${COLORS.brand};padding:10px 14px;background:${COLORS.page};color:${COLORS.ink};font-size:14px;line-height:1.55;white-space:pre-wrap;">${e(customer.message.trim())}</div>
            </td>
          </tr>`
    : "";

  const imageHtml = imageUrl
    ? `
          <tr>
            <td style="padding:0;">
              <a href="${e(configurationUrl)}" style="text-decoration:none;">
                <img src="${e(imageUrl)}" width="600" alt="${e(summary.vehicleName)}: the configured motorcycle" style="display:block;width:100%;max-width:600px;height:auto;border:0;background:${COLORS.dark};" />
              </a>
            </td>
          </tr>`
    : "";

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="color-scheme" content="light" />
<title>${e(subject)}</title>
</head>
<body style="margin:0;padding:0;background:${COLORS.page};font-family:${FONT};-webkit-font-smoothing:antialiased;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${e(customer.fullName)} (${e(country)}) requested information about a ${e(summary.vehicleName)}.</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${COLORS.page};">
    <tr>
      <td align="center" style="padding:24px 12px;">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:${COLORS.card};border-radius:10px;overflow:hidden;">
          <tr>
            <td style="background:${COLORS.dark};padding:22px 32px;">
              <div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${COLORS.brand};font-weight:600;">New configuration request</div>
              <div style="font-size:22px;line-height:1.3;color:#ffffff;font-weight:600;padding-top:6px;">${e(summary.vehicleName)}</div>
              <div style="font-size:12px;color:#a5a5ab;padding-top:6px;">${e(received)} &middot; Ref. ${e(inquiryId)}</div>
            </td>
          </tr>
          ${imageHtml}
          <tr>
            <td style="padding:26px 32px 0;">
              <div style="font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:${COLORS.muted};font-weight:600;padding-bottom:6px;">Customer</div>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                ${contactRow("Name", `<strong>${e(customer.fullName)}</strong>`)}
                ${contactRow("Email", `<a href="mailto:${e(customer.email)}" style="color:${COLORS.ink};">${e(customer.email)}</a>`)}
                ${contactRow("Phone", `<a href="tel:${e(phoneHref)}" style="color:${COLORS.ink};">${e(customer.phone)}</a>`)}
                ${contactRow("Country", e(country))}
              </table>
            </td>
          </tr>
          ${messageHtml}
          <tr>
            <td style="padding:24px 32px 0;">
              <div style="font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:${COLORS.muted};font-weight:600;">Configuration</div>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                ${categoriesHtml}
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 32px 0;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:2px solid ${COLORS.ink};">
                <tr>
                  <td style="padding:12px 0;color:${COLORS.ink};font-size:14px;font-weight:600;">${showPrices ? `Total${vehicle.isDemoData ? " (demo pricing)" : ""}` : "Price"}</td>
                  <td align="right" style="padding:12px 0;color:${COLORS.ink};font-size:16px;font-weight:600;">${e(total)}</td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:20px 32px 8px;">
              <a href="mailto:${e(customer.email)}?subject=${encodeURIComponent(`Your ${summary.vehicleName} configuration`)}" style="display:inline-block;background:${COLORS.brand};color:${COLORS.dark};font-size:14px;font-weight:600;text-decoration:none;padding:12px 22px;border-radius:6px;margin:4px;">Reply to ${e(customer.fullName.split(" ")[0] ?? customer.fullName)}</a>
              <a href="${e(configurationUrl)}" style="display:inline-block;background:${COLORS.card};color:${COLORS.ink};font-size:14px;font-weight:600;text-decoration:none;padding:11px 21px;border-radius:6px;border:1px solid ${COLORS.ink};margin:4px;">Open configuration</a>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 32px 26px;color:${COLORS.muted};font-size:12px;line-height:1.5;">
              Sent by the online configurator. Replying to this e-mail answers ${e(customer.fullName)} directly.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  // ---------- Plain text ----------
  const lines: string[] = [
    "NEW CONFIGURATION REQUEST",
    summary.vehicleName,
    `${received} · Ref. ${inquiryId}`,
    "",
    "CUSTOMER",
    `Name:    ${customer.fullName}`,
    `Email:   ${customer.email}`,
    `Phone:   ${customer.phone}`,
    `Country: ${country}`,
  ];
  if (customer.message.trim()) lines.push("", "MESSAGE", customer.message.trim());
  lines.push("", "CONFIGURATION");
  for (const block of blocks) {
    lines.push("", `${block.index} ${block.name}`);
    if (block.rows.length === 0) lines.push("  No selection");
    for (const row of block.rows) {
      const price = showPrices ? ` (${row.price === 0 ? "included" : formatCurrency(row.price, summary.currency)})` : "";
      lines.push(`  ${row.label}: ${row.value}${price}`);
    }
  }
  lines.push("", `${showPrices ? "Total" : "Price"}: ${total}`, "", `Open configuration: ${configurationUrl}`);

  return { subject, html, text: lines.join("\n") };
}
