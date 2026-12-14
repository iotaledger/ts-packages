# @iota/apps-backend-client

## 0.3.0
### Minor Changes

- 511ba4d: Support `minVersion` on feature definitions to gate flags by the client's `version` attribute.
- c17e90c: Remove `getProductAnalyticsConfig` and the `ProductAnalyticsConfigResponse` type, which were only used by the removed Amplitude integration

### Patch Changes

- d936611: Build with TypeScript 7, declare every package the published type declarations import, ship the
  GraphQL schema introspection types, and update the create-dapp templates to TypeScript 7

## 0.2.1

### Patch Changes

-   bb72856: Properly build package.

## 0.2.0

### Minor Changes

-   dcb960a: Change the url to be an attribute that can be shared with getAttributes and updated with setAttributes
