import {
  DeliveryDiscountSelectionStrategy,
  DeliveryMethod,
  DiscountClass,
} from "../generated/api";
import { readConfig } from "./config.js";

/**
 * @typedef {import("../generated/api").DeliveryInput} RunInput
 * @typedef {import("../generated/api").CartDeliveryOptionsDiscountsGenerateRunResult} CartDeliveryOptionsDiscountsGenerateRunResult
 */

function weightInKilograms(weight, unit) {
  if (typeof weight !== "number" || !Number.isFinite(weight) || weight < 0) {
    return null;
  }

  switch (unit) {
    case "GRAMS":
      return weight / 1000;
    case "KILOGRAMS":
      return weight;
    case "OUNCES":
      return weight * 0.028349523125;
    case "POUNDS":
      return weight * 0.45359237;
    default:
      return null;
  }
}

/**
 * @param {RunInput} input
 * @returns {CartDeliveryOptionsDiscountsGenerateRunResult}
 */
export function cartDeliveryOptionsDiscountsGenerateRun(input) {
  if (
    !input.discount.discountClasses.includes(DiscountClass.Shipping) ||
    !input.cart.deliveryGroups.length
  ) {
    return { operations: [] };
  }

  const config = readConfig(input.discount.metafield?.jsonValue);

  if (!config) {
    return { operations: [] };
  }

  const subtotal = Number(input.cart.cost.subtotalAmount.amount);

  if (
    !Number.isFinite(subtotal) ||
    subtotal < config.shippingThreshold
  ) {
    return { operations: [] };
  }

  let totalWeightKg = 0;

  for (const line of input.cart.lines) {
    const merchandise = line.merchandise;

    if (!merchandise || typeof merchandise.weight !== "number") {
      return { operations: [] };
    }

    const lineWeightKg = weightInKilograms(
      merchandise.weight,
      merchandise.weightUnit
    );

    if (lineWeightKg === null) {
      return { operations: [] };
    }

    totalWeightKg += lineWeightKg * line.quantity;
  }

  if (totalWeightKg > config.maxShippingWeightKg) {
    return { operations: [] };
  }

  const targets = input.cart.deliveryGroups
    .filter(({ deliveryOptions }) =>
      deliveryOptions.some(
        ({ deliveryMethodType }) =>
          deliveryMethodType === DeliveryMethod.Shipping
      )
    )
    .map(({ id }) => ({ deliveryGroup: { id } }));

  if (!targets.length) {
    return { operations: [] };
  }

  return {
    operations: [
      {
        deliveryDiscountsAdd: {
          candidates: [
            {
              message: "FREE DELIVERY",
              targets,
              value: {
                percentage: {
                  value: 100,
                },
              },
            },
          ],
          selectionStrategy: DeliveryDiscountSelectionStrategy.All,
        },
      },
    ],
  };
}
