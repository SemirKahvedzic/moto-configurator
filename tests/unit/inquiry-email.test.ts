import { describe, expect, it } from "vitest";
import { sportsBike } from "@/data/vehicles/sports-bike";
import { buildDefaultConfiguration } from "@/lib/configurator/defaults";
import { selectOption } from "@/lib/configurator/engine";
import { buildInquiryPayload } from "@/lib/inquiries/InquiryService";
import { buildInquiryEmail } from "@/lib/inquiries/inquiryEmail";
import { getMailConfig } from "@/lib/inquiries/mailer";

function sampleEmail(message = "Delivery in spring, please.\nTrade-in: <b>R6</b>") {
  let config = buildDefaultConfiguration(sportsBike);
  config = selectOption(sportsBike, config, "paint", "paint-ocean-blue").configuration;
  const payload = buildInquiryPayload(sportsBike, config, {
    fullName: "Ada <Lovelace>",
    email: "ada@example.com",
    phone: "+387 61 123 456",
    country: "BA",
    message,
  });
  return buildInquiryEmail({
    inquiryId: "inq_test",
    vehicle: sportsBike,
    payload,
    configurationUrl: "https://configurator.example.com/configurator/sports-bike?c=abc",
    imageUrl: "https://configurator.example.com/configurator/sports-bike/share-image?c=abc",
  });
}

describe("inquiry e-mail", () => {
  it("lists the customer, the configuration and the links", () => {
    const email = sampleEmail();
    expect(email.subject).toBe("New configuration request: Sports Bike Sample model from Ada <Lovelace>");
    expect(email.html).toContain("Bosnia and Herzegovina");
    expect(email.html).toContain("Ocean Blue");
    expect(email.html).toContain("mailto:ada@example.com");
    expect(email.html).toContain("tel:+38761123456");
    expect(email.html).toContain("share-image?c=abc");
    expect(email.html).toContain("Price on request");
    expect(email.text).toContain("Country: Bosnia and Herzegovina");
    expect(email.text).toContain("Open configuration: https://configurator.example.com/configurator/sports-bike?c=abc");
  });

  it("escapes everything the customer typed", () => {
    const email = sampleEmail();
    expect(email.html).not.toContain("<Lovelace>");
    expect(email.html).not.toContain("<b>R6</b>");
    expect(email.html).toContain("Ada &lt;Lovelace&gt;");
    expect(email.html).toContain("&lt;b&gt;R6&lt;/b&gt;");
  });

  it("leaves out the message block when there is no message", () => {
    expect(sampleEmail("").html).not.toContain(">Message<");
  });
});

describe("mail config", () => {
  it("is off until a recipient and an SMTP host are set", () => {
    expect(getMailConfig({})).toBeNull();
    expect(getMailConfig({ INQUIRY_EMAIL_TO: "a@x.com" })).toBeNull();
  });

  it("reads several recipients and defaults the sender and TLS", () => {
    const config = getMailConfig({
      INQUIRY_EMAIL_TO: "sales@x.com, owner@x.com",
      SMTP_HOST: "smtp.x.com",
      SMTP_USER: "configurator@x.com",
      SMTP_PASSWORD: "secret",
    });
    expect(config).toMatchObject({
      to: ["sales@x.com", "owner@x.com"],
      from: "configurator@x.com",
      port: 465,
      secure: true,
    });
    expect(getMailConfig({ INQUIRY_EMAIL_TO: "a@x.com", SMTP_HOST: "h", SMTP_PORT: "587" })?.secure).toBe(false);
  });
});
