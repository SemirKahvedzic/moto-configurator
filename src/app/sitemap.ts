import type { MetadataRoute } from "next";
import { listVehicles } from "@/lib/catalog";
import { absoluteUrl } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return [
    { url: absoluteUrl("/"), lastModified, changeFrequency: "weekly", priority: 1 },
    ...listVehicles().map((vehicle) => ({
      url: absoluteUrl(`/configurator/${vehicle.id}`),
      lastModified,
      changeFrequency: "weekly" as const,
      priority: 0.9,
      images: [absoluteUrl(vehicle.heroImage)],
    })),
  ];
}
