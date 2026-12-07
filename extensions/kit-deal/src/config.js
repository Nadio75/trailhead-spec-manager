const ALLOWED_KEYS = [
  "twoKindDiscountPercent",
  "threeKindDiscountPercent",
  "shippingThreshold",
  "maxShippingWeightKg",
  "mainGearTypes",
];

export function readConfig(rawConfig) {
  try {
    const config =
      typeof rawConfig === "string"
        ? JSON.parse(rawConfig)
        : rawConfig;

    if (
      !config ||
      typeof config !== "object" ||
      Array.isArray(config)
    ) {
      return null;
    }

    if (Object.keys(config).some((key) => !ALLOWED_KEYS.includes(key))) {
      return null;
    }

    const validPercentage = (value) =>
      typeof value === "number" &&
      Number.isFinite(value) &&
      value > 0 &&
      value <= 100;

    if (
      !validPercentage(config.twoKindDiscountPercent) ||
      !validPercentage(config.threeKindDiscountPercent) ||
      typeof config.shippingThreshold !== "number" ||
      !Number.isFinite(config.shippingThreshold) ||
      config.shippingThreshold <= 0 ||
      typeof config.maxShippingWeightKg !== "number" ||
      !Number.isFinite(config.maxShippingWeightKg) ||
      config.maxShippingWeightKg <= 0 ||
      !Array.isArray(config.mainGearTypes) ||
      config.mainGearTypes.length === 0 ||
      !config.mainGearTypes.every(
        (type) => typeof type === "string" && type.trim().length > 0
      ) ||
      new Set(config.mainGearTypes).size !== config.mainGearTypes.length
    ) {
      return null;
    }

    return config;
  } catch {
    return null;
  }
}
