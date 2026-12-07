import { describe, expect, it } from "vitest";
import { cartLinesDiscountsGenerateRun } from "../src/cart_lines_discounts_generate_run.js";

const config = {
  twoKindDiscountPercent: 5,
  threeKindDiscountPercent: 10,
  shippingThreshold: 2500,
  maxShippingWeightKg: 10,
  mainGearTypes: ["Jacket", "Tent", "Boots", "Pack"],
};

function createInput(types, metafieldConfig = config) {
  return {
    cart: {
      lines: types.map((type, index) => ({
        id: `gid://shopify/CartLine/${index}`,
        quantity: 1,
        cost: { subtotalAmount: { amount: "100.0" } },
        merchandise: { product: { productType: type } },
      })),
    },
    discount: {
      discountClasses: ["PRODUCT"],
      metafield: metafieldConfig ? { jsonValue: metafieldConfig } : null,
    },
  };
}

function getDiscount(input) {
  const result = cartLinesDiscountsGenerateRun(input);
  return result.operations[0]?.productDiscountsAdd?.candidates[0];
}

describe("Kit Deal product discounts", () => {
  it("does not discount a cart with one gear type", () => {
    expect(cartLinesDiscountsGenerateRun(createInput(["Jacket"])).operations).toEqual([]);
  });

  it("applies 5% to two distinct gear types", () => {
    const candidate = getDiscount(createInput(["Jacket", "Tent"]));
    expect(candidate.value.percentage.value).toBe(5);
    expect(candidate.targets).toHaveLength(2);
  });

  it("applies 10% to three distinct gear types", () => {
    const candidate = getDiscount(createInput(["Jacket", "Tent", "Boots"]));
    expect(candidate.value.percentage.value).toBe(10);
    expect(candidate.targets).toHaveLength(3);
  });

  it("counts distinct types, not repeated products", () => {
    const candidate = getDiscount(createInput(["Jacket", "Jacket", "Tent"]));
    expect(candidate.value.percentage.value).toBe(5);
    expect(candidate.targets).toHaveLength(3);
  });

  it("excludes accessories from the discount", () => {
    const candidate = getDiscount(createInput(["Jacket", "Tent", "Accessory"]));
    expect(candidate.value.percentage.value).toBe(5);
    expect(candidate.targets).toHaveLength(2);
  });

  it("returns no discount for invalid configuration", () => {
    const invalidConfig = { ...config, threeKindDiscountPercent: 150 };
    expect(cartLinesDiscountsGenerateRun(
      createInput(["Jacket", "Tent", "Boots"], invalidConfig)
    ).operations).toEqual([]);
  });

  it("returns no discount when the product discount class is absent", () => {
    const input = createInput(["Jacket", "Tent"]);
    input.discount.discountClasses = ["SHIPPING"];
    expect(cartLinesDiscountsGenerateRun(input).operations).toEqual([]);
  });
});
