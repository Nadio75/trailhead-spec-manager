const SPEC_DEFINITIONS_QUERY = `#graphql
  query SpecManagerAllDefinitions {
    metafieldDefinitions(
      ownerType: PRODUCT
      namespace: "custom"
      first: 50
    ) {
      nodes {
        key
        type {
          name
        }
        validations {
          name
          value
        }
      }
    }
  }
`;

const CREATE_DEFINITION_MUTATION = `#graphql
  mutation CreateSpecDefinition($definition: MetafieldDefinitionInput!) {
    metafieldDefinitionCreate(definition: $definition) {
      createdDefinition {
        id
        namespace
        key
        type {
          name
        }
      }
      userErrors {
        field
        message
        code
      }
    }
  }
`;

const REQUIRED_DEFINITIONS = [
  {
    name: "Product weight",
    namespace: "custom",
    key: "weight",
    type: "weight",
    ownerType: "PRODUCT",
    validations: [
      {
        name: "min",
        value: JSON.stringify({ unit: "KILOGRAMS", value: "0.000001" }),
      },
      {
        name: "max",
        value: JSON.stringify({ unit: "KILOGRAMS", value: "50" }),
      },
    ],
    access: {
      storefront: "PUBLIC_READ",
    },
  },
  {
    name: "Waterproof rating",
    namespace: "custom",
    key: "waterproof_rating",
    type: "single_line_text_field",
    ownerType: "PRODUCT",
    validations: [
      {
        name: "choices",
        value: JSON.stringify([
          "Not waterproof",
          "Water-resistant",
          "Waterproof 10 000 mm",
          "Waterproof 20 000 mm",
        ]),
      },
    ],
    access: {
      storefront: "PUBLIC_READ",
    },
  },
  {
    name: "Materials",
    namespace: "custom",
    key: "materials",
    type: "list.single_line_text_field",
    ownerType: "PRODUCT",
    access: {
      storefront: "PUBLIC_READ",
    },
  },
];

async function readDefinitions(admin) {
  const response = await admin.graphql(SPEC_DEFINITIONS_QUERY);
  const result = await response.json();

  if (result.errors?.length) {
    throw new Error(
      `Unable to read product metafield definitions: ${result.errors
        .map((error) => error.message)
        .join("; ")}`,
    );
  }

  const definitions = result.data?.metafieldDefinitions?.nodes;

  if (!definitions) {
    throw new Error("Shopify did not return product metafield definitions.");
  }

  return definitions;
}

export async function ensureSpecDefinitions(admin) {
  let existingDefinitions = await readDefinitions(admin);
  const created = [];
  const alreadyPresent = [];

  for (const definition of REQUIRED_DEFINITIONS) {
    const existing = existingDefinitions.find(
      (item) => item.key === definition.key,
    );

    if (existing) {
      alreadyPresent.push(definition.key);
      continue;
    }

    const response = await admin.graphql(CREATE_DEFINITION_MUTATION, {
      variables: { definition },
    });

    const result = await response.json();
    const payload = result.data?.metafieldDefinitionCreate;
    const userErrors = payload?.userErrors ?? [];

    if (result.errors?.length || userErrors.length || !payload?.createdDefinition) {
      // Another request may have created this definition concurrently.
      existingDefinitions = await readDefinitions(admin);

      const createdByAnotherRequest = existingDefinitions.some(
        (item) => item.key === definition.key,
      );

      if (createdByAnotherRequest) {
        alreadyPresent.push(definition.key);
        continue;
      }

      const messages = [
        ...(result.errors ?? []).map((error) => error.message),
        ...userErrors.map((error) => error.message),
      ];

      throw new Error(
        `Could not create custom.${definition.key}: ${
          messages.join("; ") || "Shopify returned no created definition."
        }`,
      );
    }

    created.push(definition.key);
    existingDefinitions = await readDefinitions(admin);
  }

  return {
    created,
    alreadyPresent,
    definitions: existingDefinitions,
  };
}
