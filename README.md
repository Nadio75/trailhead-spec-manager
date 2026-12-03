# Trailhead Gear — Spec Manager

An embedded Shopify Admin app built with React Router. It allows a merchant to view products, identify missing specifications, and edit product weight, waterproof rating and materials.

The app writes to the same merchant-owned product metafields used by the Trailhead Gear storefront theme.

## Requirements

- Node.js 22.12 or newer
- npm
- Shopify CLI 5.0.1
- A Shopify development store
- Access to the Shopify Dev Dashboard

## Run it

### 1. Install dependencies

The project uses a committed `package-lock.json` to pin dependency versions. Dependencies were installed with the two-week cutoff:

```powershell
npm install --before=2026-11-19
```

### 2. Generate the Prisma client

```powershell
npx prisma generate
```

### 3. Start the embedded app

```powershell
shopify app dev
```

Follow the CLI prompts to connect the app to the Shopify Dev Dashboard and install it on the development store. The app runs inside Shopify Admin.

Do not commit `.env` files, access tokens, API secrets or other credentials.

### 4. Quality checks

```powershell
npm run typecheck
npm run lint
npm run build
```

Run the unit tests with:

```powershell
npm test
```

## Where product data comes from

Product data is retrieved from the Shopify Admin GraphQL API through the authenticated server-side Admin API client.

The app reads and writes the following merchant-owned product metafields:

| Namespace and key | Type | Purpose |
|---|---|---|
| `custom.weight` | Weight | Shopper-facing product weight |
| `custom.waterproof_rating` | Single line text | Waterproof rating |
| `custom.materials` | List of single line text | Product materials |

These are the same fields used by the Trailhead Gear theme. Product specifications are not stored in a separate application database.

The Prisma database is retained for Shopify app session storage.

---

# App decisions

## 1. Routes

| URL | Route | Loader | Action |
|---|---|---|---|
| `/app` | `app._index.jsx` | Authenticates the merchant and reads one page of products and their specification metafields | Not required |
| `/app/products/:id` | `app.products.$id.jsx` | Authenticates the merchant and reads the selected product, its specifications and the waterproof rating definition choices | Validates submitted form values and writes or removes specification metafields |
| `/app` layout | `app.jsx` | Authenticates the Admin request and provides the embedded app layout | Not required |

Every loader and action that accesses Shopify data begins with `authenticate.admin(request)`. The Admin API token remains on the server and is never exposed to the browser.

The home page reads product information. The edit page reads one product and its current specifications. Its action performs the specification mutation.

Navigation uses Shopify Polaris web components or React Router navigation so that the merchant remains inside Shopify Admin.

## 2. Access scopes

The app requests:

- `write_products`: required to read product information, write product metafields, and create product metafield definitions for products.

A write scope includes read access, so a separate `read_products` scope is unnecessary.

The app does not request metaobject scopes because it does not create or edit size-chart metaobjects. It also does not request scopes for unrelated Shopify resources.

Only the permissions needed by the implemented product operations should be declared in `shopify.app.toml`.

## 3. Missing specs

The app manages three product specifications:

- `custom.weight`
- `custom.waterproof_rating`
- `custom.materials`

A product is marked **Missing specs** if one or more of these three metafield values is blank. It is marked complete only when all three contain nonblank values.

The app uses the same blank-value principle as the theme's Liquid checks. An empty materials list is treated as missing.

The theme's `product-specifications.liquid` snippet also checks `custom.size_chart` when deciding whether to display its overall specifications section. The app does not edit the size chart, so the app's completion badge measures only the three fields it manages.

The storefront continues to omit individual empty specification rows rather than displaying blank values.

## 4. Form values and validation

The edit form accepts:

### Weight

- A numeric value.
- A Shopify-supported weight unit.
- The value must be greater than zero and no more than 50 kg.
- The server validates the number and unit before any Shopify mutation.

The 50 kg maximum follows the existing `custom.weight` definition from Assignment 13.3.

### Waterproof rating

- The selected value must be one of the choices stored in the Shopify metafield definition.
- The app reads the definition's validations from Shopify.
- The app does not maintain a second hardcoded list of rating choices.

The existing choices are:

- Not waterproof
- Water-resistant
- Waterproof 10 000 mm
- Waterproof 20 000 mm

### Materials

- Materials are submitted as a list.
- Each entry is trimmed.
- Blank entries are removed.
- Repeated entries are removed.
- The list is limited to a maximum of 20 entries.

All form values are validated on the server before they reach Shopify. Unexpected fields are rejected. Invalid values return field-specific errors and remain available in the form.

The validation function is independent of Shopify so that it can be unit tested.

## 5. Definition setup on another store

The app must also work on a store where the required product metafield definitions do not exist.

Before reading or editing specifications, the app checks for the required definitions:

- `custom.weight`
- `custom.waterproof_rating`
- `custom.materials`

If a definition is missing, the app creates it using `metafieldDefinitionCreate`, preserving the types, validations and Storefronts access configured in Assignment 13.3.

If a definition already exists, the app leaves it unchanged.

Definition setup is safe to repeat. The app handles an existing-definition response or concurrent setup attempt without overwriting the definition.

The app creates definitions only. It does not invent or populate product specification values.

If Shopify refuses to create a definition, the app reports the setup error to the merchant rather than silently failing later during a save.

## 6. Product pagination

The home page displays 10 products per page.

It uses Shopify cursor pagination:

- Forward navigation uses `endCursor` and `hasNextPage`.
- Backward navigation uses `startCursor` and `hasPreviousPage`.

The app requests only the current page of products and their required metafields. It does not load the entire catalogue into memory.

The Polaris table's pagination controls trigger the appropriate loader request.

This approach supports larger catalogues without requiring all products to be retrieved at once.

## 7. Where the data lives

### Merchant-owned metafields

The product specifications live in the merchant's `custom` namespace:

- `custom.weight`
- `custom.waterproof_rating`
- `custom.materials`

These values belong to the merchant because they describe the merchant's products and are displayed by the storefront theme.

### App-owned metafields

The app does not create app-owned product specification metafields. The theme reads merchant-owned `custom` metafields, so writing to an app-specific namespace would prevent the theme from seeing the values.

### Database

Prisma and SQLite remain responsible for Shopify session storage.

A separate database is not necessary for the product specifications because Shopify already stores and serves them through the Admin API.

## 8. What automated checks cannot prove

### Typecheck

Typecheck catches many component property mistakes, invalid types and incorrect code references. It cannot prove that a Shopify API request succeeds on a real store or that an embedded page behaves correctly.

Manual verification includes checking the Polaris web components in Shopify Admin and deliberately testing a misspelled component property.

### Lint

Lint catches code-quality issues and configured style or correctness rules. It cannot prove that the app's business rules match the theme or that Shopify accepts a mutation.

Manual verification includes checking the actual product metafields and the storefront after saving.

### Unit tests

Unit tests verify the pure server-side validation function with valid values, invalid values, unexpected fields, invalid ratings and invalid weights.

They cannot prove that the Admin API definitions exist, that the merchant has granted the required scopes, or that the embedded app works in Shopify Admin.

Manual verification includes testing a real store, cancelling the resource picker, checking authentication, saving specifications and verifying the storefront product page, product card and stat block.

### Embedded app verification

The final manual checks cover:

- Shopify Admin authentication.
- Embedded navigation.
- Resource picker cancellation.
- Save bar and busy-state behaviour.
- Successful saves and Shopify `userErrors`.
- Automatic definition setup on a fresh store.
- Product pagination in both directions.
- Storefront updates after saving.

---

## Development notes

- Use Polaris Web Components, not Polaris React.
- Use App Bridge for the resource picker and success toasts.
- Use `metafieldsSet` with GraphQL variables and the explicit `custom` namespace.
- Remove emptied metafields rather than saving blank values.
- Never display a success toast when Shopify returns `userErrors`.
- Never expose Shopify access tokens or API secrets to the browser.
- Keep the original Shopify template as the first commit on `main`.
