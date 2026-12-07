import { describe, expect, it } from "vitest";
import { cartDeliveryOptionsDiscountsGenerateRun } from "../src/cart_delivery_options_discounts_generate_run.js";

const config = {
  twoKindDiscountPercent: 5,
  threeKindDiscountPercent: 10,
  shippingThreshold: 2500,
  maxShippingWeightKg: 10,
  mainGearTypes: ["Jacket", "Tent", "Boots", "Pack"],
};

function createInput({
  subtotal = "2500",
  weight = 10000,
  unit = "GRAMS",
  deliveryTypes = ["SHIPPING"],
  configValue = config,
} = {}) {
  return {
    discount: {
      discountClasses: ["SHIPPING"],
      metafield: configValue ? { jsonValue: configValue } : null,
    },
    cart: {
      cost: { subtotalAmount: { amount: subtotal } },
      lines: [
        {
          quantity: 1,
          merchandise: {
            weight,
            weightUnit: unit,
          },
        },
      ],
      deliveryGroups: deliveryTypes.map((type, index) => ({
        id: `gid://shopify/CartDeliveryGroup/${index}`,
        deliveryOptions: [{ deliveryMethodType: type }],
      })),
    },
  };
}

function getShippingDiscount(input) {
  return cartDeliveryOptionsDiscountsGenerateRun(input)
    .operations[0]?.deliveryDiscountsAdd?.candidates[0];
}

describe("Kit Deal free shipping", () => {
  it("gives free shipping at exactly R2500 and 10kg", () => {
    expect(getShippingDiscount(createInput())?.value.percentage.value).toBe(100);
  });

  it("does not give free shipping below R2500", () => {
    expect(cartDeliveryOptionsDiscountsGenerateRun(
      createInput({ subtotal: "2499.99" })
    ).operations).toEqual([]);
  });

  it("does not give free shipping above 10kg", () => {
    expect(cartDeliveryOptionsDiscountsGenerateRun(
      createInput({ weight: 10001 })
    ).operations).toEqual([]);
  });

  it("converts kilograms correctly", () => {
    expect(getShippingDiscount(createInput({
      weight: 10,
      unit: "KILOGRAMS",
    }))?.value.percentage.value).toBe(100);
  });

  it("converts pounds correctly", () => {
    expect(getShippingDiscount(createInput({
      weight: 22.0462262,
      unit: "POUNDS",
    }))?.value.percentage.value).toBe(100);
  });

  it("converts ounces correctly", () => {
    expect(getShippingDiscount(createInput({
      weight: 352.739619,
      unit: "OUNCES",
    }))?.value.percentage.value).toBe(100);
  });

  it("does not discount pickup-only delivery", () => {
    expect(cartDeliveryOptionsDiscountsGenerateRun(
      createInput({ deliveryTypes: ["PICK_UP"] })
    ).operations).toEqual([]);
  });

  it("discounts shipping but not pickup in mixed delivery groups", () => {
    const input = createInput({
      deliveryTypes: ["SHIPPING", "PICK_UP"],
    });

    const candidate = getShippingDiscount(input);

    expect(candidate.targets).toEqual([
      { deliveryGroup: { id: "gid://shopify/CartDeliveryGroup/0" } },
    ]);
  });

  it("does not discount when configuration is invalid", () => {
    const invalidConfig = { ...config, maxShippingWeightKg: -10 };

    expect(cartDeliveryOptionsDiscountsGenerateRun(
      createInput({ configValue: invalidConfig })
    ).operations).toEqual([]);
  });

  it("does not discount when the shipping discount class is absent", () => {
    const input = createInput();
    input.discount.discountClasses = ["PRODUCT"];

    expect(cartDeliveryOptionsDiscountsGenerateRun(input).operations).toEqual([]);
  });
});
