import sharp from "sharp";
import { getVehicle } from "@/lib/catalog";
import { getConfiguredCredentials } from "@/lib/basic-auth";
import { SHARE_PARAM } from "@/lib/configurator/serialization";
import { buildSharePreview, SHARE_IMAGE_SIZE } from "@/lib/share-preview";

/**
 * Link-preview image of a shared configuration: the exterior render of exactly
 * that configuration, cropped to 1200 x 630 with the brand mark, as a JPEG
 * (WhatsApp and Viber do not reliably show WebP previews).
 *
 * `/configurator/<vehicleId>/share-image?c=<share param>`; without `c` it shows
 * the default configuration.
 */
export async function GET(request: Request, { params }: { params: Promise<{ vehicleId: string }> }) {
  const { vehicleId } = await params;
  const vehicle = getVehicle(vehicleId);
  if (!vehicle) return new Response("Not found", { status: 404 });

  const url = new URL(request.url);
  const preview = buildSharePreview(vehicle, url.searchParams.get(SHARE_PARAM));

  // The renders live in /public, which serverless functions cannot read from disk on Vercel, so they are
  // fetched from this deployment; behind the site password the request carries the configured credentials.
  const credentials = getConfiguredCredentials();
  const headers: HeadersInit = credentials
    ? { authorization: `Basic ${btoa(`${credentials.username}:${credentials.password}`)}` }
    : {};
  const [render, logo] = await Promise.all(
    [preview.sourceImage, "/brand/logo.svg"].map(async (path) => {
      const response = await fetch(new URL(path, url.origin), { headers });
      if (!response.ok) throw new Error(`${path}: ${response.status}`);
      return Buffer.from(await response.arrayBuffer());
    }),
  ).catch(() => [null, null]);
  if (!render || !logo) return new Response("Preview image unavailable", { status: 502 });

  const { width, height } = SHARE_IMAGE_SIZE;
  const background = "#0f0f11";
  const logoHeight = 64;
  const mark = await sharp(logo, { density: 300 }).resize({ height: logoHeight }).png().toBuffer();
  // Renders have a transparent studio: trim it to the car (and its shadow) so the car fills the card,
  // leaving room for the mark in the top-left corner.
  const car = await sharp(render)
    .trim()
    .resize({ width: Math.round(width * 0.84), height: Math.round(height * 0.8), fit: "inside" })
    .toBuffer({ resolveWithObject: true });
  const image = await sharp({ create: { width, height, channels: 3, background } })
    .composite([
      {
        input: car.data,
        left: Math.round((width - car.info.width) / 2),
        top: Math.round(height * 0.58 - car.info.height / 2),
      },
      { input: mark, left: 36, top: 32 },
    ])
    .jpeg({ quality: 84, mozjpeg: true })
    .toBuffer();

  return new Response(new Uint8Array(image), {
    headers: {
      "content-type": "image/jpeg",
      // The URL contains the whole configuration, so the image for it never changes.
      "cache-control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400",
      "x-robots-tag": "noindex",
    },
  });
}
