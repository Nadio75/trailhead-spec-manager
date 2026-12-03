import test from "node:test";
import assert from "node:assert/strict";
import { validateSpecifications } from "../app/utils/spec-validation.mjs";

const choices = [
  "Not waterproof",
  "Water-resistant",
  "Waterproof 10 000 mm",
  "Waterproof 20 000 mm",
];

function validInput(overrides = {}) {
  return {
    weightValue: "420",
    weightUnit: "GRAMS",
    rating: "Waterproof 10 000 mm",
    materials: ["Polyester", "Nylon"],
    ...overrides,
  };
}

test("accepts valid product specifications", () => {
  const result = validateSpecifications(validInput(), choices);

  assert.equal(result.valid, true);
  assert.deepEqual(result.values.materials, ["Polyester", "Nylon"]);
});

test("accepts a weight of 50 kilograms", () => {
  const result = validateSpecifications(
    validInput({ weightValue: "50", weightUnit: "KILOGRAMS" }),
    choices,
  );

  assert.equal(result.valid, true);
});

test("rejects zero and negative weights", () => {
  for (const weightValue of ["0", "-60", "-1"]) {
    const result = validateSpecifications(
      validInput({ weightValue }),
      choices,
    );

    assert.equal(result.valid, false);
    assert.ok(result.errors.weightValue);
  }
});

test("rejects weights above 50 kilograms after unit conversion", () => {
  const result = validateSpecifications(
    validInput({ weightValue: "50001", weightUnit: "GRAMS" }),
    choices,
  );

  assert.equal(result.valid, false);
  assert.ok(result.errors.weightValue);
});

test("rejects unsupported weight units", () => {
  const result = validateSpecifications(
    validInput({ weightUnit: "STONE" }),
    choices,
  );

  assert.equal(result.valid, false);
  assert.ok(result.errors.weightUnit);
});

test("rejects ratings not defined in Shopify", () => {
  const result = validateSpecifications(
    validInput({ rating: "Super waterproof" }),
    choices,
  );

  assert.equal(result.valid, false);
  assert.ok(result.errors.rating);
});

test("trims materials and removes blanks and duplicates", () => {
  const result = validateSpecifications(
    validInput({
      materials: [" Polyester ", "", "Nylon", "polyester", "  "],
    }),
    choices,
  );

  assert.equal(result.valid, true);
  assert.deepEqual(result.values.materials, ["Polyester", "Nylon"]);
});

test("rejects more than 20 unique materials", () => {
  const materials = Array.from({ length: 21 }, (_, index) => `Material ${index + 1}`);

  const result = validateSpecifications(
    validInput({ materials }),
    choices,
  );

  assert.equal(result.valid, false);
  assert.ok(result.errors.materials);
});

test("allows empty fields to be removed", () => {
  const result = validateSpecifications(
    validInput({
      weightValue: "",
      rating: "",
      materials: ["", "  "],
    }),
    choices,
  );

  assert.equal(result.valid, true);
  assert.equal(result.values.weight, null);
  assert.equal(result.values.rating, null);
  assert.deepEqual(result.values.materials, []);
});

test("rejects unexpected form fields", () => {
  const result = validateSpecifications(
    validInput({ admin: true }),
    choices,
  );

  assert.equal(result.valid, false);
  assert.ok(result.errors.form);
});
