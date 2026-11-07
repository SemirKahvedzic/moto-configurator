import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CarConfigurator } from "@/components/configurator/CarConfigurator";
import { JsonLd } from "@/components/seo/JsonLd";
import { getVehicle, getVehicleDisplayName, listVehicles } from "@/lib/catalog";
import { absoluteUrl, SITE_NAME } from "@/lib/site";

type Params = Promise<{ vehicleId: string }>;

/** Every catalog vehicle is prerendered; unknown IDs resolve to `notFound()`. */
export function generateStaticParams() {
  return listVehicles().map((vehicle) => ({ vehicleId: vehicle.id }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { vehicleId } = await params;
  const vehicle = getVehicle(vehicleId);
  if (!vehicle) return { title: "Vehicle not found", robots: { index: false } };

  const name = getVehicleDisplayName(vehicle);
  // "Sports Bike Configurator", without the site-name suffix of the layout template.
  const title = `${name} Configurator`;
  // "choose paint, exhaust colour, … and seat colour" from the vehicle's own option groups.
  const groupNames = vehicle.categories.flatMap((category) => category.groups.map((group) => group.name.toLowerCase()));
  const listed = groupNames.length > 1 ? `${groupNames.slice(0, -1).join(", ")} and ${groupNames.at(-1)}` : (groupNames[0] ?? "the options");
  const scope = `choose ${listed}${vehicle.showPrices === false ? "" : " with live pricing"}`;
  // The scope plus the vehicle's first sentence (its description repeats the scope in prose).
  const intro = vehicle.description.split(/(?<=\.)\s/)[0];
  const description = `Configure the ${[name, vehicle.variant.replace(/\s*—\s*demo$/i, "")].filter(Boolean).join(" ")}: ${scope}. ${intro}`;
  const path = `/configurator/${vehicle.id}`;

  return {
    title: { absolute: title },
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      title,
      description,
      url: path,
      // JPEG 1200 x 630 of the default configuration (WhatsApp / Viber do not reliably preview WebP).
      images: [{ url: `/configurator/${vehicle.id}/share-image`, width: 1200, height: 630, alt: `${name} — front view` }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [`/configurator/${vehicle.id}/share-image`],
    },
  };
}

export default async function ConfiguratorPage({ params }: { params: Params }) {
  const { vehicleId } = await params;
  const vehicle = getVehicle(vehicleId);
  if (!vehicle) notFound();

  const name = getVehicleDisplayName(vehicle);
  const pageUrl = absoluteUrl(`/configurator/${vehicle.id}`);

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "WebPage",
              "@id": pageUrl,
              url: pageUrl,
              name: `${name} Configurator`,
              description: vehicle.description,
              isPartOf: { "@id": absoluteUrl("/#website") },
              primaryImageOfPage: absoluteUrl(vehicle.heroImage),
            },
            {
              "@type": "Product",
              name,
              description: vehicle.description,
              image: vehicle.cameras.map((camera) => absoluteUrl(camera.imageUrl)),
              brand: { "@type": "Brand", name: SITE_NAME },
              model: vehicle.model,
              category: "Motorcycle",
              ...(vehicle.showPrices === false
                ? {}
                : {
                    offers: {
                      "@type": "Offer",
                      url: pageUrl,
                      price: vehicle.basePrice,
                      priceCurrency: vehicle.currency,
                      availability: "https://schema.org/PreOrder",
                      description: vehicle.isDemoData ? "Illustrative demo starting price" : "Starting price",
                    },
                  }),
            },
            {
              "@type": "BreadcrumbList",
              itemListElement: [
                { "@type": "ListItem", position: 1, name: "Vehicles", item: absoluteUrl("/") },
                { "@type": "ListItem", position: 2, name, item: pageUrl },
              ],
            },
          ],
        }}
      />
      <CarConfigurator vehicle={vehicle} />
    </>
  );
}
