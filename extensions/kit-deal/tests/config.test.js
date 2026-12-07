import { describe, expect, it } from "vitest";
import { readConfig } from "../src/config.js";

const validConfig = {
  twoKindDiscountPercent: 5,
  threeKindDiscountPercent: 10,
  shippingThreshold: 2500,
  maxShippingWeightKg: 10,
  mainGearTypes: ["Jacket", "Tent", "Boots", "Pack"],
};

describe("readConfig", () => {
  it("accepts valid configuration", () => {
    expect(readConfig(JSON.stringify(validConfig))).toEqual(validConfig);
  });

  it("rejects missing configuration", () => {
    expect(readConfig(null)).toBeNull();
  });

  it("rejects invalid JSON", () => {
    expect(readConfig("{invalid json")).toBeNull();
  });

  it("rejects percentages above 100", () => {
    expect(readConfig({ ...validConfig, threeKindDiscountPercent: 150 })).toBeNull();
  });

  it("rejects negative shipping weight", () => {
    expect(readConfig({ ...validConfig, maxShippingWeightKg: -10 })).toBeNull();
  });

  it("rejects an empty main gear list", () => {
    expect(readConfig({ ...validConfig, mainGearTypes: [] })).toBeNull();
  });

  it("rejects unknown configuration fields", () => {
    expect(readConfig({ ...validConfig, unexpectedField: true })).toBeNull();
  });
});
