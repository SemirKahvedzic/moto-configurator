import { describe, expect, it } from "vitest";
import { sportsBike } from "@/data/vehicles/sports-bike";
import { buildDefaultConfiguration } from "@/lib/configurator/defaults";
import { selectOption } from "@/lib/configurator/engine";
import { encodeShareParam } from "@/lib/configurator/serialization";
import { isPreviewBot } from "@/lib/preview-bots";
import { buildSharePreview } from "@/lib/share-preview";

describe("share preview", () => {
  it("describes and pictures exactly the shared configuration", () => {
    let config = buildDefaultConfiguration(sportsBike);
    config = selectOption(sportsBike, config, "paint", "paint-ocean-blue").configuration;
    config = selectOption(sportsBike, config, "seat-color", "seat-tan").configuration;
    const preview = buildSharePreview(sportsBike, encodeShareParam(config));
    expect(preview.title).toBe("My Sports Bike configuration");
    expect(preview.description).toBe(
      "Ocean Blue · Exhaust colour: Natural metal · Exhaust material: Titanium · Seat material: Leather · Seat colour: Tan",
    );
    expect(preview.sourceImage).toMatch(/\/paint-ocean-blue\/exhaust-natural\/exhaust-titanium\/seat-leather\/seat-tan\/left\.webp$/);
    expect(preview.imagePath).toMatch(/^\/configurator\/sports-bike\/share-image\?c=/);
  });

  it("falls back to the default configuration for a missing or tampered link", () => {
    for (const param of [null, "not-a-configuration"]) {
      const preview = buildSharePreview(sportsBike, param);
      expect(preview.title).toBe("Sports Bike Configurator");
      expect(preview.imagePath).toBe("/configurator/sports-bike/share-image");
    }
  });

  it("recognises link-preview fetchers but not search engines or browsers", () => {
    expect(isPreviewBot("WhatsApp/2.23.20.0 A")).toBe(true);
    expect(isPreviewBot("facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)")).toBe(true);
    expect(isPreviewBot("Viber/22.0")).toBe(true);
    expect(isPreviewBot("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)")).toBe(false);
    expect(isPreviewBot("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1")).toBe(false);
    expect(isPreviewBot(null)).toBe(false);
  });
});
