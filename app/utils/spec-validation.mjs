const ALLOWED_WEIGHT_UNITS = new Set([
  "GRAMS",
  "KILOGRAMS",
  "OUNCES",
  "POUNDS",
]);

const KG_PER_UNIT = {
  GRAMS: 0.001,
  KILOGRAMS: 1,
  OUNCES: 0.028349523125,
  POUNDS: 0.45359237,
};

const MAX_WEIGHT_KG = 50;
const MAX_MATERIALS = 20;

export function validateSpecifications(input, ratingChoices) {
  const errors = {};
  const allowedFields = new Set([
    "weightValue",
    "weightUnit",
    "rating",
    "materials",
  ]);

  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return {
      valid: false,
      errors: { form: "Invalid form data." },
      values: null,
    };
  }

  for (const field of Object.keys(input)) {
    if (!allowedFields.has(field)) {
      errors.form = `Unexpected field: ${field}`;
    }
  }

  const weightValue = input.weightValue;
  const weightUnit = input.weightUnit;

  let weight = null;

  if (typeof weightValue !== "string" && typeof weightValue !== "number") {
    errors.weightValue = "Enter a valid weight.";
  } else if (String(weightValue).trim() !== "") {
    const amount = Number(weightValue);

    if (!Number.isFinite(amount) || amount <= 0) {
      errors.weightValue = "Weight must be greater than zero.";
    } else if (!ALLOWED_WEIGHT_UNITS.has(weightUnit)) {
      errors.weightUnit = "Select a supported weight unit.";
    } else if (amount * KG_PER_UNIT[weightUnit] > MAX_WEIGHT_KG) {
      errors.weightValue = "Weight cannot exceed 50 kg.";
    } else {
      weight = {
        value: amount,
        unit: weightUnit,
      };
    }
  } else if (!ALLOWED_WEIGHT_UNITS.has(weightUnit)) {
    errors.weightUnit = "Select a supported weight unit.";
  }

  let rating = null;

  if (typeof input.rating !== "string") {
    errors.rating = "Select a valid waterproof rating.";
  } else if (input.rating.trim() !== "") {
    if (
      !Array.isArray(ratingChoices) ||
      !ratingChoices.includes(input.rating)
    ) {
      errors.rating = "Select a rating defined in Shopify.";
    } else {
      rating = input.rating;
    }
  }

  let materials = [];

  if (!Array.isArray(input.materials)) {
    errors.materials = "Materials must be submitted as a list.";
  } else {
    const seen = new Set();

    for (const material of input.materials) {
      if (typeof material !== "string") {
        errors.materials = "Each material must be text.";
        break;
      }

      const trimmed = material.trim();

      if (!trimmed) continue;

      const duplicateKey = trimmed.toLocaleLowerCase();

      if (!seen.has(duplicateKey)) {
        seen.add(duplicateKey);
        materials.push(trimmed);
      }
    }

    if (materials.length > MAX_MATERIALS) {
      errors.materials = `You can add a maximum of ${MAX_MATERIALS} materials.`;
    }
  }

  if (Object.keys(errors).length > 0) {
    return {
      valid: false,
      errors,
      values: null,
    };
  }

  return {
    valid: true,
    errors: {},
    values: {
      weight,
      rating,
      materials,
    },
  };
}
