import { describe, expect, it } from "vitest";
import { demoVehicle } from "../fixtures/demo-vehicle";
import { buildDefaultConfiguration } from "@/lib/configurator/defaults";
import { selectOption } from "@/lib/configurator/engine";
import { buildShareUrl, decodeShareParam, encodeShareParam, SHARE_PARAM } from "@/lib/configurator/serialization";
import { inquiryCustomerSchema, vehicleConfigurationSchema } from "@/lib/configurator/validation";

const vehicle = demoVehicle;

describe("share param serialization", () => {
  it("round-trips a configuration", () => {
    let config = buildDefaultConfiguration(vehicle);
    config = selectOption(vehicle, config, "paint", "paint-blue").configuration;
    config = selectOption(vehicle, config, "safety", "safety-night").configuration;
    config = { ...config, selectedCameraId: "interior-seats" };

    const param = encodeShareParam(config);
    expect(param).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeShareParam(param)).toEqual(config);
  });

  it("returns null for garbage, tampered or empty input", () => {
    expect(decodeShareParam(null)).toBeNull();
    expect(decodeShareParam("")).toBeNull();
    expect(decodeShareParam("not-base64!!")).toBeNull();
    const valid = encodeShareParam(buildDefaultConfiguration(vehicle));
    expect(decodeShareParam(valid.slice(0, -10))).toBeNull();
    // Valid base64url JSON but wrong shape.
    expect(decodeShareParam(btoa(JSON.stringify({ v: 2, foo: "bar" })))).toBeNull();
  });

  it("builds a share URL carrying the parameter", () => {
    const config = buildDefaultConfiguration(vehicle);
    const url = new URL(buildShareUrl("https://example.com/configurator/demo-coupe", config));
    expect(url.searchParams.get(SHARE_PARAM)).toBe(encodeShareParam(config));
  });
});

describe("validation schemas", () => {
  it("accepts a valid configuration and rejects a malformed one", () => {
    expect(vehicleConfigurationSchema.safeParse(buildDefaultConfiguration(vehicle)).success).toBe(true);
    expect(vehicleConfigurationSchema.safeParse({ version: 1, vehicleId: "", selectedOptions: {}, selectedCameraId: "x" }).success).toBe(false);
    expect(vehicleConfigurationSchema.safeParse({ version: 1, vehicleId: "p", selectedOptions: { paint: 3 }, selectedCameraId: "x" }).success).toBe(false);
  });

  it("validates inquiry customer data", () => {
    const ok = inquiryCustomerSchema.safeParse({
      fullName: "Ada Lovelace",
      email: "ada@example.com",
      phone: "+387 61 123 456",
      country: "BA",
      message: "",
    });
    expect(ok.success).toBe(true);

    const bad = inquiryCustomerSchema.safeParse({ fullName: "A", email: "nope", phone: "12", country: "", message: "" });
    expect(bad.success).toBe(false);
    if (!bad.success) {
      const fields = bad.error.issues.map((i) => i.path[0]);
      expect(fields).toEqual(expect.arrayContaining(["fullName", "email", "phone", "country"]));
    }
  });
});
