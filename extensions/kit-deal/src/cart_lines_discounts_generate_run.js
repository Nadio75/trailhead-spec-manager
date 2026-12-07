import {
  DiscountClass,
  ProductDiscountSelectionStrategy,
} from "../generated/api";
import { readConfig } from "./config.js";

/**
 * @typedef {import("../generated/api").CartInput} RunInput
 * @typedef {import("../generated/api").CartLinesDiscountsGenerateRunResult} CartLinesDiscountsGenerateRunResult
 */

/**
 * @param {RunInput} input
 * @returns {CartLinesDiscountsGenerateRunResult}
 */
export function cartLinesDiscountsGenerateRun(input) {
  if (
    !input.discount.discountClasses.includes(DiscountClass.Product) ||
    !input.cart.lines.length
  ) {
    return { operations: [] };
  }

  const config = readConfig(input.discount.metafield?.jsonValue);

  if (!config) {
    return { operations: [] };
  }

  const qualifyingLines = input.cart.lines.filter((line) => {
    const productType = line.merchandise?.product?.productType;

    return (
      typeof productType === "string" &&
      config.mainGearTypes.includes(productType)
    );
  });

  const distinctTypes = new Set(
    qualifyingLines.map((line) => line.merchandise.product.productType)
  );

  let discountPercent = 0;
  let message = "";

  if (distinctTypes.size >= 3) {
    discountPercent = config.threeKindDiscountPercent;
    message = `${discountPercent}% OFF YOUR KIT`;
  } else if (distinctTypes.size === 2) {
    discountPercent = config.twoKindDiscountPercent;
    message = `${discountPercent}% OFF YOUR KIT`;
  }

  if (discountPercent === 0) {
    return { operations: [] };
  }

  return {
    operations: [
      {
        productDiscountsAdd: {
          candidates: [
            {
              message,
              targets: qualifyingLines.map((line) => ({
                cartLine: {
                  id: line.id,
                },
              })),
              value: {
                percentage: {
                  value: discountPercent,
                },
              },
            },
          ],
          selectionStrategy: ProductDiscountSelectionStrategy.All,
        },
      },
    ],
  };
}
