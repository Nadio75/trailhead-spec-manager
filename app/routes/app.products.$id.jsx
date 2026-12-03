import { useEffect, useRef, useState } from "react";
import { useFetcher, useLoaderData, useNavigate } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import { validateSpecifications } from "../utils/spec-validation.mjs";
import { SAVE_SPECIFICATIONS_MUTATION } from "../utils/spec-mutations.mjs";
import { ensureSpecDefinitions } from "../utils/ensure-spec-definitions.server.js";

const PRODUCT_QUERY = `#graphql
  query SpecManagerProduct($id: ID!) {
    product(id: $id) {
      id
      title
      handle
      weight: metafield(namespace: "custom", key: "weight") {
        value
        type
      }
      waterproofRating: metafield(
        namespace: "custom"
        key: "waterproof_rating"
      ) {
        value
      }
      materials: metafield(namespace: "custom", key: "materials") {
        value
      }
    }
  }
`;

const DEFINITIONS_QUERY = `#graphql
  query SpecManagerDefinitions {
    metafieldDefinitions(
      ownerType: PRODUCT
      namespace: "custom"
      first: 20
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

function parseJson(value, fallback) {
  if (!value) return fallback;

  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

export const loader = async ({ request, params }) => {
  const { admin } = await authenticate.admin(request);

  const productId = params.id;

  if (!productId || !productId.startsWith("gid://shopify/Product/")) {
    throw new Response("Invalid product ID.", { status: 400 });
  }

  await ensureSpecDefinitions(admin);

  const [productResponse, definitionsResponse] = await Promise.all([
    admin.graphql(PRODUCT_QUERY, {
      variables: { id: productId },
    }),
    admin.graphql(DEFINITIONS_QUERY),
  ]);

  const [productResult, definitionsResult] = await Promise.all([
    productResponse.json(),
    definitionsResponse.json(),
  ]);

  if (productResult.errors?.length || definitionsResult.errors?.length) {
    throw new Response("Unable to load product specifications from Shopify.", {
      status: 500,
    });
  }

  const product = productResult.data?.product;

  if (!product) {
    throw new Response("Product not found.", { status: 404 });
  }

  const definitions =
    definitionsResult.data?.metafieldDefinitions?.nodes ?? [];

  const ratingDefinition = definitions.find(
    (definition) => definition.key === "waterproof_rating",
  );

  if (!ratingDefinition) {
    throw new Response(
      "The custom.waterproof_rating metafield definition is missing.",
      { status: 500 },
    );
  }

  const choicesValidation = ratingDefinition.validations.find(
    (validation) => validation.name === "choices",
  );

  const ratingChoices = parseJson(choicesValidation?.value, []);

  if (
    !Array.isArray(ratingChoices) ||
    !ratingChoices.every((choice) => typeof choice === "string")
  ) {
    throw new Response(
      "The waterproof rating definition has invalid choices.",
      { status: 500 },
    );
  }

  const weight = parseJson(product.weight?.value, null);
  const materials = parseJson(product.materials?.value, []);

  return {
    product: {
      id: product.id,
      title: product.title,
      handle: product.handle,
      weight: weight && typeof weight === "object" ? weight : null,
      rating: product.waterproofRating?.value ?? "",
      materials: Array.isArray(materials) ? materials : [],
    },
    ratingChoices,
  };
};


export const action = async ({ request, params }) => {
  const { admin } = await authenticate.admin(request);

  const productId = params.id;

  if (!productId || !productId.startsWith("gid://shopify/Product/")) {
    throw new Response("Invalid product ID.", { status: 400 });
  }

  const formData = await request.formData();
  const submittedKeys = [...new Set(formData.keys())];
  const allowedKeys = new Set([
    "weightValue",
    "weightUnit",
    "rating",
    "materials",
  ]);

  const unexpectedKey = submittedKeys.find((key) => !allowedKeys.has(key));

  const input = {
    weightValue: formData.get("weightValue") ?? "",
    weightUnit: formData.get("weightUnit") ?? "",
    rating: formData.get("rating") ?? "",
    materials: formData.getAll("materials"),
  };

  if (unexpectedKey) {
    return {
      success: false,
      errors: { form: `Unexpected field: ${unexpectedKey}` },
      values: input,
    };
  }

  await ensureSpecDefinitions(admin);
  const definitionsResponse = await admin.graphql(DEFINITIONS_QUERY);
  const definitionsResult = await definitionsResponse.json();

  if (
    definitionsResult.errors?.length ||
    !definitionsResult.data?.metafieldDefinitions
  ) {
    return {
      success: false,
      errors: { form: "Unable to verify Shopify metafield definitions." },
      values: input,
    };
  }

  const definitions = definitionsResult.data.metafieldDefinitions.nodes ?? [];
  const ratingDefinition = definitions.find(
    (definition) => definition.key === "waterproof_rating",
  );

  if (!ratingDefinition) {
    return {
      success: false,
      errors: { rating: "The waterproof rating definition is missing." },
      values: input,
    };
  }

  const choicesValidation = ratingDefinition.validations.find(
    (validation) => validation.name === "choices",
  );
  const ratingChoices = parseJson(choicesValidation?.value, []);

  const validation = validateSpecifications(input, ratingChoices);

  if (!validation.valid) {
    return {
      success: false,
      errors: validation.errors,
      values: input,
    };
  }

  const metafields = [];
  const deleteIdentifiers = [];

  const specifications = [
    {
      key: "weight",
      type: "weight",
      value: validation.values.weight
        ? JSON.stringify(validation.values.weight)
        : null,
    },
    {
      key: "waterproof_rating",
      type: "single_line_text_field",
      value: validation.values.rating,
    },
    {
      key: "materials",
      type: "list.single_line_text_field",
      value: validation.values.materials.length > 0
        ? JSON.stringify(validation.values.materials)
        : null,
    },
  ];

  for (const specification of specifications) {
    if (specification.value === null || specification.value === "") {
      deleteIdentifiers.push({
        ownerId: productId,
        namespace: "custom",
        key: specification.key,
      });
    } else {
      metafields.push({
        ownerId: productId,
        namespace: "custom",
        key: specification.key,
        type: specification.type,
        value: specification.value,
      });
    }
  }

  const mutationResponse = await admin.graphql(
    SAVE_SPECIFICATIONS_MUTATION,
    {
      variables: {
        metafields,
        deleteIdentifiers,
      },
    },
  );

  const mutationResult = await mutationResponse.json();

  if (mutationResult.errors?.length) {
    return {
      success: false,
      errors: {
        form: "Shopify could not save these specifications. Please try again.",
      },
      values: input,
    };
  }

  const savePayload = mutationResult.data?.metafieldsSet;
  const deletePayload = mutationResult.data?.metafieldsDelete;

  const userErrors = [
    ...(savePayload?.userErrors ?? []),
    ...(deletePayload?.userErrors ?? []),
  ];

  if (userErrors.length > 0) {
    const errors = {};

    for (const error of userErrors) {
      const message = error.message || "Shopify rejected this value.";
      const fieldPath = error.field ?? [];

      const messageText = fieldPath.join(".").toLowerCase();

      if (messageText.includes("weight")) {
        errors.weightValue = message;
      } else if (messageText.includes("waterproof_rating")) {
        errors.rating = message;
      } else if (messageText.includes("materials")) {
        errors.materials = message;
      } else {
        errors.form = errors.form
          ? `${errors.form} ${message}`
          : message;
      }
    }

    return {
      success: false,
      errors,
      values: input,
    };
  }

  return {
    success: true,
    errors: {},
    values: null,
  };
};

export default function ProductEditor() {
  const { product, ratingChoices } = useLoaderData();
  const navigate = useNavigate();
  const fetcher = useFetcher();
  const handledSubmission = useRef(null);

  const [weightValue, setWeightValue] = useState(
    product.weight?.value?.toString() ?? "",
  );
  const [weightUnit, setWeightUnit] = useState(
    product.weight?.unit ?? "GRAMS",
  );
  const [rating, setRating] = useState(product.rating ?? "");
  const [materials, setMaterials] = useState(
    product.materials.length > 0 ? product.materials : [""],
  );

  const [savedSnapshot, setSavedSnapshot] = useState(() => ({
    weightValue: product.weight?.value?.toString() ?? "",
    weightUnit: product.weight?.unit ?? "GRAMS",
    rating: product.rating ?? "",
    materials: [...product.materials],
  }));

  const saveBarId = "spec-manager-save-bar";
  const isSaving = fetcher.state !== "idle";

  const cleanMaterials = (items) =>
    items.map((item) => item.trim()).filter(Boolean);

  const currentSnapshot = {
    weightValue,
    weightUnit,
    rating,
    materials: cleanMaterials(materials),
  };

  const isDirty =
    weightValue !== savedSnapshot.weightValue ||
    weightUnit !== savedSnapshot.weightUnit ||
    rating !== savedSnapshot.rating ||
    JSON.stringify(currentSnapshot.materials) !==
      JSON.stringify(savedSnapshot.materials);

  const errors = fetcher.data?.errors ?? {};

  useEffect(() => {
    const saveBar = window.shopify?.saveBar;

    if (!saveBar) return;

    if (isDirty) {
      saveBar.show(saveBarId);
    } else {
      saveBar.hide(saveBarId);
    }

    return () => {
      saveBar.hide(saveBarId);
    };
  }, [isDirty]);

  useEffect(() => {
    if (
      fetcher.state === "idle" &&
      fetcher.data?.success &&
      handledSubmission.current !== fetcher.data
    ) {
      handledSubmission.current = fetcher.data;
      setSavedSnapshot({
        weightValue,
        weightUnit,
        rating,
        materials: cleanMaterials(materials),
      });
      window.shopify?.toast?.show("Product specifications saved successfully.");
    }
  }, [fetcher.state, fetcher.data, weightValue, weightUnit, rating, materials]);

  const updateMaterial = (index, value) => {
    setMaterials((current) =>
      current.map((material, i) => (i === index ? value : material)),
    );
  };

  const addMaterial = () => {
    setMaterials((current) => [...current, ""]);
  };

  const removeMaterial = (index) => {
    setMaterials((current) => current.filter((_, i) => i !== index));
  };

  const saveSpecifications = () => {
    if (isSaving || !isDirty) return;

    const formData = new FormData();
    formData.append("weightValue", weightValue);
    formData.append("weightUnit", weightUnit);
    formData.append("rating", rating);

    cleanMaterials(materials).forEach((material) => {
      formData.append("materials", material);
    });

    fetcher.submit(formData, { method: "post" });
  };

  const discardChanges = () => {
    setWeightValue(savedSnapshot.weightValue);
    setWeightUnit(savedSnapshot.weightUnit);
    setRating(savedSnapshot.rating);
    setMaterials(
      savedSnapshot.materials.length > 0
        ? [...savedSnapshot.materials]
        : [""],
    );
  };

  return (
    <s-page heading={`Edit specifications: ${product.title}`}>
      <s-section heading="Product weight">
        <s-paragraph>
          Enter the product weight. The maximum allowed weight is 50 kg.
        </s-paragraph>

        <s-text-field
          label="Weight"
          type="number"
          min="0"
          step="any"
          value={weightValue}
          error={errors.weightValue}
          onChange={(event) => setWeightValue(event.currentTarget.value)}
        />

        <s-select
          label="Weight unit"
          value={weightUnit}
          onChange={(event) => setWeightUnit(event.currentTarget.value)}
        >
          <s-option value="GRAMS">Grams (g)</s-option>
          <s-option value="KILOGRAMS">Kilograms (kg)</s-option>
          <s-option value="OUNCES">Ounces (oz)</s-option>
          <s-option value="POUNDS">Pounds (lb)</s-option>
        </s-select>
      </s-section>

      <s-section heading="Waterproof rating">
        <s-paragraph>
          Select one of the rating options configured in Shopify.
        </s-paragraph>

        <s-select
          label="Waterproof rating"
          value={rating}
          error={errors.rating}
          onChange={(event) => setRating(event.currentTarget.value)}
        >
          <s-option value="">Select a rating</s-option>
          {ratingChoices.map((choice) => (
            <s-option key={choice} value={choice}>
              {choice}
            </s-option>
          ))}
        </s-select>
      </s-section>

      <s-section heading="Materials">
        <s-paragraph>
          Add the materials used to manufacture this product. Maximum 20 entries.
        </s-paragraph>

        {materials.map((material, index) => (
          <s-box key={index} padding="small">
            <s-stack direction="inline" gap="base" alignItems="center">
              <s-text-field
                label={`Material ${index + 1}`}
                value={material}
                error={errors.materials}
                onChange={(event) =>
                  updateMaterial(index, event.currentTarget.value)
                }
              />

              <s-button
                variant="secondary"
                tone="critical"
                disabled={materials.length === 1 || isSaving}
                onClick={() => removeMaterial(index)}
              >
                Remove
              </s-button>
            </s-stack>
          </s-box>
        ))}

        <s-button
          variant="secondary"
          disabled={materials.length >= 20 || isSaving}
          onClick={addMaterial}
        >
          Add material
        </s-button>
      </s-section>

      {errors.form && (
        <s-section>
          <s-banner tone="critical">{errors.form}</s-banner>
        </s-section>
      )}

      <s-section>
        <s-stack direction="inline" gap="base">
          <s-button
            variant="secondary"
            disabled={isSaving}
            onClick={() => navigate("/app")}
          >
            Cancel
          </s-button>
        </s-stack>
      </s-section>

      <ui-save-bar id={saveBarId}>
        <button
          type="button"
          variant="primary"
          disabled={isSaving || !isDirty}
          onClick={saveSpecifications}
        >
          {isSaving ? "Saving..." : "Save"}
        </button>
        <button
          type="button"
          disabled={isSaving}
          onClick={discardChanges}
        >
          Discard
        </button>
      </ui-save-bar>
    </s-page>
  );
}

export const headers = (headersArgs) => {
  return boundary.headers(headersArgs);
};
