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
- `write_discounts`: required to create and manage the Kit Deal automatic app discount.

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

# Assignment 14.1 — The Kit Deal

## 1. Overview

The Kit Deal is a Shopify Discount Function extension implemented in JavaScript.

It provides two discount operations:

- Product discounts based on the number of distinct main gear product types in the cart.
- Free shipping when the cart reaches the configured subtotal threshold and remains within the maximum permitted weight.

The function uses an app-owned JSON metafield attached to the automatic discount. This allows the merchant to change discount settings without redeploying the function.

## 2. Product discount rules

The main gear product types are:

- Jacket
- Tent
- Boots
- Pack

The function counts distinct qualifying product types, not product quantities or cart lines.

| Qualifying distinct types | Discount |
|---|---:|
| One or fewer | No discount |
| Two | 5% |
| Three or more | 10% |

All qualifying main gear lines receive the same percentage discount.

Accessories do not count towards the kit and are never discounted by this product discount operation.

Repeated products or multiple lines with the same product type count as one distinct type.

The function returns no product discount when the cart does not qualify.

## 3. Free shipping rules

Free shipping is available when both conditions are met:

- Cart subtotal is at least R2,500.
- Total cart weight does not exceed 10 kg.

The function calculates weight using each variant's weight multiplied by its quantity.

Supported weight units are:

- Grams
- Kilograms
- Ounces
- Pounds

The function converts weights to kilograms before comparing the total against the configured limit.

Only shipping delivery options are targeted. Pickup delivery options are not discounted.

If the subtotal is below the threshold, the weight exceeds the limit, or the configuration is invalid, the function returns no shipping discount.

## 4. Discount configuration

Configuration is stored in the app-owned JSON metafield:

- Namespace: `app--455429062657`
- Key: `kit_deal_config`
- Type: `json`

The configuration contains:

```json
{
  "twoKindDiscountPercent": 5,
  "threeKindDiscountPercent": 10,
  "shippingThreshold": 2500,
  "maxShippingWeightKg": 10,
  "mainGearTypes": [
    "Jacket",
    "Tent",
    "Boots",
    "Pack"
  ]
}
```

The function reads this configuration through its Shopify Function input queries.

Changing the metafield updates the discount configuration without requiring a new function deployment.

The 15% demonstration was performed by changing `threeKindDiscountPercent` to 15, testing the same three-type cart, and then restoring the live configuration to 10%.

## 5. Configuration validation and safe failure

The shared configuration validator is implemented in:

`extensions/kit-deal/src/config.js`

It checks:

- Missing configuration.
- Invalid JSON.
- Unsupported configuration fields.
- Discount percentages outside the permitted range.
- Invalid shipping thresholds.
- Invalid maximum shipping weights.
- Empty or invalid main gear type lists.
- Duplicate main gear types.

The validator returns `null` for invalid configuration instead of throwing an exception.

When configuration is invalid, the product and shipping functions return empty discount operations. This prevents malformed configuration from interrupting checkout.

Unknown configuration fields are rejected rather than silently accepted.

## 6. Shopify Function implementation

The extension is located at:

`extensions/kit-deal`

Important files:

| File | Responsibility |
|---|---|
| `src/config.js` | Shared configuration validation |
| `src/cart_lines_discounts_generate_run.js` | Main gear product discounts |
| `src/cart_delivery_options_discounts_generate_run.js` | Shipping discount calculation |
| `src/cart_lines_discounts_generate_run.graphql` | Product discount input query |
| `src/cart_delivery_options_discounts_generate_run.graphql` | Delivery discount input query |

The function uses Shopify's product and shipping discount classes.

The automatic discount is created using `discountAutomaticAppCreate`. Its configuration is subsequently updated using `metafieldsSet`.

The GraphQL operations and variables are stored in:

`graphql/discounts/`

## 7. Running the Kit Deal tests

From the extension directory:

```powershell
cd extensions/kit-deal
npm install
npm test -- --run
npm run build
```

The test suite covers configuration validation, product discount calculations, shipping calculations and Shopify Function integration fixtures.

The completed test suite contains 35 tests across four test files.

### Product discount tests

- One product type receives no kit discount.
- Two distinct types receive 5%.
- Three distinct types receive 10%.
- Repeated product types count only once.
- Accessories are excluded.
- Invalid configuration produces no discount.
- Missing product discount class produces no discount.

### Shipping tests

- R2,500 and 10 kg qualifies.
- Subtotal below R2,500 does not qualify.
- Weight above 10 kg does not qualify.
- Kilograms, grams, ounces and pounds are converted.
- Pickup-only delivery groups are not discounted.
- Shipping delivery groups are targeted.
- Invalid configuration produces no discount.

## 8. Checkout verification

The implementation was verified against the Shopify development store.

The checkout scenarios included:

| Scenario | Expected result |
|---|---|
| One main gear type | No product discount |
| Two distinct main gear types | 5% product discount |
| Three distinct main gear types | 10% product discount |
| Three types plus an accessory | Accessory excluded |
| R2,500 threshold with weight below 10 kg | Free shipping |
| R2,500 threshold with weight above 10 kg | No free shipping |
| Subtotal below R2,500 | No free shipping |
| Invalid 150% configuration | No product discount; checkout remains functional |

The three-type cart was also tested at 15% by changing the JSON metafield without redeploying the function. The original 10% configuration was restored afterwards.

## 9. Function replay and logs

Shopify Function replay was used to inspect a successful three-type cart execution.

The replay confirmed:

- The function received the configured 10% discount.
- Three qualifying product lines were targeted.
- The output contained a 10% product discount candidate.
- The buyer-facing message was `10% OFF YOUR KIT`.
- The function completed successfully.

Function logs were also inspected to verify successful execution and safe handling of invalid configuration.

## 10. Discount decisions (Q1–Q7)

### Q1. How is a qualifying kit identified?

A kit is identified by the number of distinct qualifying product types. Product quantities and repeated lines do not increase the distinct type count.

### Q2. How are product discount tiers applied?

Two distinct types receive 5%. Three or more receive 10%. One or fewer types receive no product discount.

### Q3. How are accessories handled?

Accessories are excluded from the main gear type list. They neither contribute to kit qualification nor receive the kit product discount.

### Q4. How is free shipping determined?

The cart must reach R2,500 and weigh no more than 10 kg. Both conditions must be satisfied.

### Q5. How are different weight units handled?

Variant weights are converted to kilograms before quantities are applied and the total is compared with the configured maximum.

### Q6. How is discount configuration managed?

An app-owned JSON metafield stores the discount percentages, shipping threshold, maximum shipping weight and qualifying product types. The merchant can change these values without redeploying the function.

### Q7. How does the implementation handle invalid configuration?

The shared validator rejects missing, malformed or invalid configuration. The functions return empty discount operations rather than throwing errors, allowing checkout to continue without the affected discount.

## 11. Implementation limitations and decisions

- The implementation uses the configured product type values to identify main gear.
- The shipping calculation uses variant weights supplied by Shopify.
- Unsupported or invalid weight data results in no shipping discount.
- Pickup delivery options remain untouched.
- Product and shipping discount operations are generated independently according to their respective discount classes.
- The automatic discount is configured not to combine with other product, order or shipping discounts.