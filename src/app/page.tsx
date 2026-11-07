import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { JsonLd } from "@/components/seo/JsonLd";
import { absoluteUrl, HOME_TITLE, SITE_DESCRIPTION, SITE_NAME } from "@/lib/site";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { listVehicleSummaries } from "@/lib/catalog";
import { formatCurrency } from "@/lib/configurator/pricing";

export const metadata: Metadata = {
  title: { absolute: HOME_TITLE },
  description: SITE_DESCRIPTION,
  alternates: { canonical: "/" },
};

export default function HomePage() {
  const vehicles = listVehicleSummaries();

  return (
    <main className="studio-gradient flex min-h-dvh flex-col text-studio-foreground">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "WebSite",
              "@id": absoluteUrl("/#website"),
              url: absoluteUrl("/"),
              name: SITE_NAME,
              description: SITE_DESCRIPTION,
              inLanguage: "en",
            },
            {
              "@type": "WebApplication",
              name: SITE_NAME,
              url: absoluteUrl("/"),
              applicationCategory: "AutomotiveApplication",
              operatingSystem: "Web",
              description: SITE_DESCRIPTION,
              offers: { "@type": "Offer", price: 0, priceCurrency: "EUR" },
            },
            {
              "@type": "ItemList",
              name: "Vehicles available to configure",
              itemListElement: vehicles.map((vehicle, index) => ({
                "@type": "ListItem",
                position: index + 1,
                name: `${vehicle.manufacturer} ${vehicle.model}`,
                url: absoluteUrl(`/configurator/${vehicle.id}`),
                image: absoluteUrl(vehicle.heroImage),
              })),
            },
          ],
        }}
      />
      <header className="flex h-14 items-center justify-between border-b border-studio-border px-4 sm:px-5">
        <BrandLogo tone="light" />
        <span className="text-[11px] tracking-[0.18em] text-studio-muted uppercase">Preview build</span>
      </header>

      <section className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-12 px-5 py-14 sm:px-8 lg:py-20">
        <div className="max-w-2xl">
          <p className="text-[11px] font-medium tracking-[0.22em] text-brand uppercase">Motorcycle configurator</p>
          <h1 className="mt-3 text-balance font-heading text-4xl font-semibold tracking-tight sm:text-5xl">
            Your motorcycle, built one choice at a time.
          </h1>
          <p className="mt-4 text-balance text-base leading-relaxed text-studio-muted sm:text-lg">
            Choose the paint, the exhaust finish and the seat, and see every combination from all sides and in 360°.
            Save it, share it or request an offer.
          </p>
        </div>

        <ul className="grid gap-6 sm:grid-cols-2" aria-label="Available vehicles">
          {vehicles.map((vehicle) => (
            <li key={vehicle.id}>
              <Link
                href={`/configurator/${vehicle.id}`}
                data-testid={`vehicle-card-${vehicle.id}`}
                className="group block overflow-hidden rounded-2xl border border-studio-border bg-white/[0.03] transition hover:border-brand/60 hover:bg-white/[0.05] focus-visible:ring-2 focus-visible:ring-ring"
              >
                <div className="relative aspect-[16/9] w-full overflow-hidden bg-black/30">
                  <Image
                    src={vehicle.heroImage}
                    alt={`${vehicle.manufacturer} ${vehicle.model}`}
                    fill
                    sizes="(min-width: 640px) 50vw, 100vw"
                    loading="eager"
                    className="object-cover transition duration-700 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="flex items-start justify-between gap-4 p-5">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-heading text-xl font-semibold">
                        {vehicle.manufacturer} {vehicle.model}
                      </h2>
                      {vehicle.isDemoData && (
                        <Badge variant="outline" className="border-brand/60 text-[10px] tracking-wide text-brand uppercase">
                          Demo
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-studio-muted">{vehicle.variant}</p>
                    {vehicle.showPrices === false ? (
                      <p className="mt-3 text-sm text-studio-muted">Price on request</p>
                    ) : (
                      <p className="mt-3 text-sm">
                        <span className="text-studio-muted">From </span>
                        <span className="tabular-nums">{formatCurrency(vehicle.basePrice, vehicle.currency)}</span>
                        {vehicle.isDemoData && <span className="text-studio-muted"> · illustrative</span>}
                      </p>
                    )}
                  </div>
                  <Button
                    variant="outline"
                    size="icon-lg"
                    tabIndex={-1}
                    aria-hidden="true"
                    className="shrink-0 border-studio-border bg-transparent text-studio-foreground group-hover:border-brand group-hover:bg-brand group-hover:text-brand-foreground"
                  >
                    <ArrowRight />
                  </Button>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <footer className="border-t border-studio-border px-5 py-5 text-xs text-studio-muted sm:px-8">
        Images are rendered from a sample 3D model (&ldquo;Sports Bike&rdquo; by Futurealiti, CC BY 4.0) until the
        client&apos;s model is supplied. Specifications and availability are confirmed on request.
      </footer>
    </main>
  );
}
