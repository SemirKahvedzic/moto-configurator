import { getVehicle } from "@/lib/catalog";
import { SHARE_PARAM } from "@/lib/configurator/serialization";
import { buildSharePreview, SHARE_IMAGE_SIZE } from "@/lib/share-preview";
import { SITE_NAME } from "@/lib/site";

const escape = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * What link-preview fetchers (WhatsApp, Viber, Facebook…) receive for a
 * configurator link: only the Open Graph / Twitter tags of the shared
 * configuration, none of the application. `src/proxy.ts` rewrites their
 * requests for `/configurator/<vehicleId>?c=…` here, also behind the site
 * password, so a shared link unfurls with the configured car.
 */
export async function GET(request: Request, { params }: { params: Promise<{ vehicleId: string }> }) {
  const { vehicleId } = await params;
  const vehicle = getVehicle(vehicleId);
  if (!vehicle) return new Response("Not found", { status: 404 });

  const url = new URL(request.url);
  const preview = buildSharePreview(vehicle, url.searchParams.get(SHARE_PARAM));
  const absolute = (path: string) => new URL(path, url.origin).toString();
  const title = escape(preview.title);
  const description = escape(preview.description);
  const image = escape(absolute(preview.imagePath));
  const page = escape(absolute(preview.pagePath));

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${title}</title>
<meta name="description" content="${description}">
<meta name="robots" content="noindex, nofollow">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${escape(SITE_NAME)}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${page}">
<meta property="og:image" content="${image}">
<meta property="og:image:secure_url" content="${image}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="${SHARE_IMAGE_SIZE.width}">
<meta property="og:image:height" content="${SHARE_IMAGE_SIZE.height}">
<meta property="og:image:alt" content="${title}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${title}">
<meta name="twitter:description" content="${description}">
<meta name="twitter:image" content="${image}">
</head>
<body><h1>${title}</h1><p>${description}</p></body>
</html>`;

  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=3600, s-maxage=86400",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}
