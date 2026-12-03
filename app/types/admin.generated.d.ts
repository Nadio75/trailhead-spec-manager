/* eslint-disable eslint-comments/disable-enable-pair */
/* eslint-disable eslint-comments/no-unlimited-disable */
/* eslint-disable */
import type * as AdminTypes from './admin.types.d.ts';

export type SpecManagerProductsQueryVariables = AdminTypes.Exact<{
  first?: AdminTypes.InputMaybe<AdminTypes.Scalars['Int']['input']>;
  last?: AdminTypes.InputMaybe<AdminTypes.Scalars['Int']['input']>;
  after?: AdminTypes.InputMaybe<AdminTypes.Scalars['String']['input']>;
  before?: AdminTypes.InputMaybe<AdminTypes.Scalars['String']['input']>;
}>;


export type SpecManagerProductsQuery = { products: { nodes: Array<(
      Pick<AdminTypes.Product, 'id' | 'title' | 'handle' | 'status'>
      & { weight?: AdminTypes.Maybe<Pick<AdminTypes.Metafield, 'value' | 'type'>>, waterproofRating?: AdminTypes.Maybe<Pick<AdminTypes.Metafield, 'value'>>, materials?: AdminTypes.Maybe<Pick<AdminTypes.Metafield, 'value'>> }
    )>, pageInfo: Pick<AdminTypes.PageInfo, 'hasNextPage' | 'hasPreviousPage' | 'startCursor' | 'endCursor'> } };

interface GeneratedQueryTypes {
  "#graphql\n  query SpecManagerProducts($first: Int, $last: Int, $after: String, $before: String) {\n    products(first: $first, after: $after, last: $last, before: $before) {\n      nodes {\n        id\n        title\n        handle\n        status\n        weight: metafield(namespace: \"custom\", key: \"weight\") {\n          value\n          type\n        }\n        waterproofRating: metafield(namespace: \"custom\", key: \"waterproof_rating\") {\n          value\n        }\n        materials: metafield(namespace: \"custom\", key: \"materials\") {\n          value\n        }\n      }\n      pageInfo {\n        hasNextPage\n        hasPreviousPage\n        startCursor\n        endCursor\n      }\n    }\n  }\n": {return: SpecManagerProductsQuery, variables: SpecManagerProductsQueryVariables},
}

interface GeneratedMutationTypes {
}
declare module '@shopify/admin-api-client' {
  type InputMaybe<T> = AdminTypes.InputMaybe<T>;
  interface AdminQueries extends GeneratedQueryTypes {}
  interface AdminMutations extends GeneratedMutationTypes {}
}
