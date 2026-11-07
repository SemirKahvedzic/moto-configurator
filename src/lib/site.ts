/**
 * Site-wide constants used for SEO metadata, sitemap and structured data.
 *
 * The canonical URL comes from `NEXT_PUBLIC_SITE_URL`; on Vercel previews it
 * falls back to the deployment URL, and locally to http://localhost:3000.
 */
export const SITE_NAME = "Moto Configurator";
export const SITE_TAGLINE = "Build your motorcycle";
/** Browser tab / share title of the home page: "Moto Configurator: Build your motorcycle". */
export const HOME_TITLE = `${SITE_NAME}: ${SITE_TAGLINE}`;
export const SITE_DESCRIPTION =
  "Configure your motorcycle online: paint, exhaust colour and material, seat material and colour, shown in rendered images from every side and in live 360° 3D. Save, share or request an offer.";

export function getSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, "");
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL;
  if (vercel) return `https://${vercel}`;
  return "http://localhost:3000";
}

export function absoluteUrl(path: string): string {
  return new URL(path, getSiteUrl()).toString();
}
