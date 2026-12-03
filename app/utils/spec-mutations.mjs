export const SAVE_SPECIFICATIONS_MUTATION = `#graphql
  mutation SaveSpecifications(
    $metafields: [MetafieldsSetInput!]!
    $deleteIdentifiers: [MetafieldIdentifierInput!]!
  ) {
    metafieldsSet(metafields: $metafields) {
      metafields {
        namespace
        key
        value
      }
      userErrors {
        field
        message
        code
      }
    }

    metafieldsDelete(metafields: $deleteIdentifiers) {
      deletedMetafields {
        ownerId
        namespace
        key
      }
      userErrors {
        field
        message
      }
    }
  }
`;
