import test from "node:test";
import assert from "node:assert/strict";
import { ensureSpecDefinitions } from "../app/utils/ensure-spec-definitions.server.js";

function createMockAdmin(initialDefinitions = [], options = {}) {
  const definitions = [...initialDefinitions];
  const creationAttempts = [];

  const admin = {
    async graphql(query, requestOptions = {}) {
      if (query.includes("SpecManagerAllDefinitions")) {
        return {
          async json() {
            return {
              data: {
                metafieldDefinitions: {
                  nodes: [...definitions],
                },
              },
            };
          },
        };
      }

      if (query.includes("CreateSpecDefinition")) {
        const definition = requestOptions.variables.definition;
        creationAttempts.push(definition.key);

        if (options.failKey === definition.key) {
          return {
            async json() {
              return {
                data: {
                  metafieldDefinitionCreate: {
                    createdDefinition: null,
                    userErrors: [
                      { message: "Simulated Shopify creation failure." },
                    ],
                  },
                },
              };
            },
          };
        }

        if (options.concurrentKey === definition.key) {
          definitions.push({
            key: definition.key,
            type: { name: definition.type },
            validations: definition.validations ?? [],
          });

          return {
            async json() {
              return {
                data: {
                  metafieldDefinitionCreate: {
                    createdDefinition: null,
                    userErrors: [
                      { message: "Definition already exists." },
                    ],
                  },
                },
              };
            },
          };
        }

        const created = {
          key: definition.key,
          type: { name: definition.type },
          validations: definition.validations ?? [],
        };

        definitions.push(created);

        return {
          async json() {
            return {
              data: {
                metafieldDefinitionCreate: {
                  createdDefinition: {
                    id: `gid://shopify/MetafieldDefinition/${definition.key}`,
                    namespace: definition.namespace,
                    key: definition.key,
                    type: { name: definition.type },
                  },
                  userErrors: [],
                },
              },
            };
          },
        };
      }

      throw new Error("Unexpected GraphQL operation.");
    },
  };

  return { admin, definitions, creationAttempts };
}

test("creates all three definitions when none exist", async () => {
  const mock = createMockAdmin();

  const result = await ensureSpecDefinitions(mock.admin);

  assert.deepEqual(mock.creationAttempts, [
    "weight",
    "waterproof_rating",
    "materials",
  ]);
  assert.equal(result.created.length, 3);
  assert.equal(result.alreadyPresent.length, 0);
  assert.equal(mock.definitions.length, 3);
});

test("does not recreate or overwrite existing definitions", async () => {
  const existing = [
    {
      key: "weight",
      type: { name: "weight" },
      validations: [],
    },
    {
      key: "waterproof_rating",
      type: { name: "single_line_text_field" },
      validations: [],
    },
    {
      key: "materials",
      type: { name: "list.single_line_text_field" },
      validations: [],
    },
  ];

  const mock = createMockAdmin(existing);
  const original = structuredClone(mock.definitions);

  const result = await ensureSpecDefinitions(mock.admin);

  assert.equal(mock.creationAttempts.length, 0);
  assert.equal(result.created.length, 0);
  assert.equal(result.alreadyPresent.length, 3);
  assert.deepEqual(mock.definitions, original);
});

test("creates only the missing definition", async () => {
  const existing = [
    { key: "weight", type: { name: "weight" }, validations: [] },
    {
      key: "waterproof_rating",
      type: { name: "single_line_text_field" },
      validations: [],
    },
  ];

  const mock = createMockAdmin(existing);

  const result = await ensureSpecDefinitions(mock.admin);

  assert.deepEqual(mock.creationAttempts, ["materials"]);
  assert.deepEqual(result.created, ["materials"]);
  assert.equal(result.alreadyPresent.length, 2);
});

test("reports a Shopify definition creation failure", async () => {
  const mock = createMockAdmin([], { failKey: "weight" });

  await assert.rejects(
    () => ensureSpecDefinitions(mock.admin),
    /Could not create custom\.weight: Simulated Shopify creation failure/,
  );
});

test("handles a definition created concurrently", async () => {
  const mock = createMockAdmin([], {
    concurrentKey: "weight",
  });

  const result = await ensureSpecDefinitions(mock.admin);

  assert.equal(mock.definitions.length, 3);
  assert.equal(result.created.length, 2);
  assert.ok(result.alreadyPresent.includes("weight"));
  assert.deepEqual(mock.creationAttempts, [
    "weight",
    "waterproof_rating",
    "materials",
  ]);
});
