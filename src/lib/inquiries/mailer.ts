import nodemailer from "nodemailer";
import { SITE_NAME } from "@/lib/site";
import type { InquiryEmail } from "./inquiryEmail";

/**
 * Inquiry e-mail delivery over SMTP (server only).
 *
 * Configured with environment variables, see `.env.example` and the README:
 * INQUIRY_EMAIL_TO (one or more addresses, comma-separated), SMTP_HOST,
 * SMTP_PORT, SMTP_USER, SMTP_PASSWORD and optionally INQUIRY_EMAIL_FROM.
 */

export interface MailConfig {
  to: string[];
  from: string;
  host: string;
  port: number;
  secure: boolean;
  user?: string;
  password?: string;
}

/** The mail settings, or `null` when e-mail delivery is not configured. */
export function getMailConfig(env: Record<string, string | undefined> = process.env): MailConfig | null {
  const to = (env.INQUIRY_EMAIL_TO ?? "")
    .split(/[,;]/)
    .map((address) => address.trim())
    .filter(Boolean);
  const host = env.SMTP_HOST?.trim();
  if (to.length === 0 || !host) return null;

  const port = Number(env.SMTP_PORT) || 465;
  const user = env.SMTP_USER?.trim() || undefined;
  const from = env.INQUIRY_EMAIL_FROM?.trim() || user || to[0];
  return {
    to,
    from,
    host,
    port,
    // Port 465 uses TLS from the start; 587 / 25 upgrade with STARTTLS.
    secure: env.SMTP_SECURE ? env.SMTP_SECURE === "true" : port === 465,
    user,
    password: env.SMTP_PASSWORD,
  };
}

export async function sendInquiryEmail(
  config: MailConfig,
  email: InquiryEmail,
  replyTo: { name: string; address: string },
): Promise<void> {
  const transport = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: config.user ? { user: config.user, pass: config.password ?? "" } : undefined,
  });
  await transport.sendMail({
    from: { name: SITE_NAME, address: config.from },
    to: config.to,
    replyTo,
    subject: email.subject,
    html: email.html,
    text: email.text,
  });
}
