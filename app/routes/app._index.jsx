import { useLoaderData, useNavigate } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";

const PRODUCTS_QUERY = `#graphql
  query SpecManagerProducts($first: Int, $last: Int, $after: String, $before: String) {
    products(first: $first, after: $after, last: $last, before: $before) {
      nodes {
        id
        title
        handle
        status
        weight: metafield(namespace: "custom", key: "weight") {
          value
          type
        }
        waterproofRating: metafield(namespace: "custom", key: "waterproof_rating") {
          value
        }
        materials: metafield(namespace: "custom", key: "materials") {
          value
        }
      }
      pageInfo {
        hasNextPage
        hasPreviousPage
        startCursor
        endCursor
      }
    }
  }
`;

function formatWeight(value) {
  if (!value) return "?";

  try {
    const parsed = JSON.parse(value);
    const amount = Number(parsed.value);

    if (!Number.isFinite(amount)) return value;

    const units = {
      GRAMS: "g",
      KILOGRAMS: "kg",
      OUNCES: "oz",
      POUNDS: "lb",
    };

    const formattedAmount = new Intl.NumberFormat("en-ZA", {
      maximumFractionDigits: 3,
    }).format(amount);

    const unit = units[parsed.unit] || parsed.unit || "";
    return `${formattedAmount} ${unit}`.trim();
  } catch {
    return value;
  }
}

export const loader = async ({ request }) => {
  const { admin } = await authenticate.admin(request);
  const url = new URL(request.url);
  const after = url.searchParams.get("after");
  const before = url.searchParams.get("before");

  const response = await admin.graphql(PRODUCTS_QUERY, {
    variables: {
      first: before ? null : 10,
      last: before ? 10 : null,
      after: after || null,
      before: before || null,
    },
  });

  const result = await response.json();

  if (result.errors?.length) {
    throw new Response("Unable to load products from Shopify.", {
      status: 500,
    });
  }

  const connection = result.data?.products;

  if (!connection) {
    throw new Response("Shopify returned no product data.", {
      status: 500,
    });
  }

  const products = connection.nodes.map((product) => {
    const weight = product.weight?.value ?? null;
    const formattedWeight = formatWeight(weight);
    const rating = product.waterproofRating?.value ?? null;
    const materialsValue = product.materials?.value ?? null;

    let materials = [];

    if (materialsValue) {
      try {
        const parsed = JSON.parse(materialsValue);
        materials = Array.isArray(parsed) ? parsed : [];
      } catch {
        materials = [];
      }
    }

    const hasWeight = Boolean(weight);
    const hasRating = Boolean(rating?.trim());
    const hasMaterials = materials.some(
      (material) => typeof material === "string" && material.trim(),
    );

    return {
      id: product.id,
      title: product.title,
      handle: product.handle,
      status: product.status,
      weight,
      formattedWeight,
      rating,
      materials,
      complete: hasWeight && hasRating && hasMaterials,
    };
  });

  return {
    products,
    pageInfo: connection.pageInfo,
  };
};

export default function Index() {
  const { products, pageInfo } = useLoaderData();
  const navigate = useNavigate();

  const goToNextPage = () => {
    if (pageInfo.hasNextPage && pageInfo.endCursor) {
      navigate(`?after=${encodeURIComponent(pageInfo.endCursor)}`);
    }
  };

  const goToPreviousPage = () => {
    if (pageInfo.hasPreviousPage && pageInfo.startCursor) {
      navigate(`?before=${encodeURIComponent(pageInfo.startCursor)}`);
    }
  };

  return (
    <s-page heading="Trailhead Gear Spec Manager">
      <s-section heading="Product specifications">
        <s-paragraph>
          Review product specifications and identify products that still need
          information.
        </s-paragraph>

        {products.length === 0 ? (
          <s-banner tone="info">
            No products were found in this store.
          </s-banner>
        ) : (
          <s-table
            paginate
            hasNextPage={pageInfo.hasNextPage}
            hasPreviousPage={pageInfo.hasPreviousPage}
            onNextPage={goToNextPage}
            onPreviousPage={goToPreviousPage}
          >
            <s-table-header-row>
              <s-table-header listSlot="primary">Product</s-table-header>
              <s-table-header listSlot="labeled">Weight</s-table-header>
              <s-table-header listSlot="labeled">Waterproof rating</s-table-header>
              <s-table-header listSlot="labeled">Materials</s-table-header>
              <s-table-header listSlot="secondary">Specification status</s-table-header>
              <s-table-header listSlot="secondary">Action</s-table-header>
            </s-table-header-row>

            <s-table-body>
              {products.map((product) => (
                <s-table-row key={product.id}>
                  <s-table-cell>
                    <s-text>{product.title}</s-text>
                  </s-table-cell>

                  <s-table-cell>
                    {product.formattedWeight || "?"}
                  </s-table-cell>

                  <s-table-cell>
                    {product.rating || "—"}
                  </s-table-cell>

                  <s-table-cell>
                    {product.materials.length > 0
                      ? product.materials.join(", ")
                      : "—"}
                  </s-table-cell>

                  <s-table-cell>
                    {product.complete ? (
                      <s-badge tone="success">Complete</s-badge>
                    ) : (
                      <s-badge tone="warning">Missing specs</s-badge>
                    )}
                  </s-table-cell>

                  <s-table-cell>
                    <s-link href={`/app/products/${encodeURIComponent(product.id)}`}>
                      Edit specifications
                    </s-link>
                  </s-table-cell>
                </s-table-row>
              ))}
            </s-table-body>
          </s-table>
        )}
      </s-section>
    </s-page>
  );
}

export const headers = (headersArgs) => {
  return boundary.headers(headersArgs);
};
