# @iota/apps-ui-kit

## 0.13.1
### Patch Changes

- 7124f74: Render `Tooltip` content in a `div` so it can hold block elements such as icons.
  
  Add an optional `open` prop to `Tooltip` so another element can show it.
- d936611: Build with TypeScript 7, declare every package the published type declarations import, ship the
  GraphQL schema introspection types, and update the create-dapp templates to TypeScript 7
- Updated dependencies [d936611]
  - @iota/apps-ui-icons@0.7.7

## 0.13.0
### Minor Changes

- 94c9333: Clickable `TableRow`s ignore clicks coming from interactive elements inside them (links, buttons, inputs, `role="button"`…) or that end a text selection, and accept an `onAuxClick` handler. While one of those elements is hovered the row is not highlighted and the hovered link is highlighted instead. Links spread with `ROW_LINK_PROPS`, which go where the row goes, keep the row hover and are not highlighted. Adds `INTERACTIVE_ELEMENT_SELECTOR`, `ROW_LINK_ATTRIBUTE`, `ROW_LINK_PROPS` and the `row-hover`, `inner-link` and `inner-link-hover` Tailwind variants.

### Patch Changes

- b1718f3: add overflow wrap to infobox
- a24230f: align Cardaction supporting text
- fe39bd9: Improve tooltip positioning when there's not enough space
- 9fe2669: Allow `CardBody` to receive a React node as `title`, not only a string.
- Updated dependencies [fecdf36]
  - @iota/apps-ui-icons@0.7.6

## 0.12.0

### Minor Changes

-   352991b: fix checkbox alignment

### Patch Changes

-   dd41759: Add icon for Badge
-   437f907: Fix Tooltip not closing on scroll and overflowing the viewport.
-   3ac0260: add prop to disable state layer in the accordion and add a receipt layout option for the keyvalue
-   2dcb8d1: update some types in displaystats and keyvalueinfo components

## 0.11.0

### Minor Changes

-   bf352b1: Add `actionLeft` and `actionRight` props to `TableHeaderCell` to render content (e.g. a tooltip icon) alongside the header label.

### Patch Changes

-   140abe4: Add actionLeft and actionRight to TableHeaderCell
-   b9462f0: Accept `ReactNode` in `KeyValueInfo` `supportingLabel` and `CardAction` `subtitle`, and fix `InfoBox` elevated-style left padding when no icon is provided.
-   b656aef: Align card body title and subtitle text to the start.

## 0.10.1

### Patch Changes

-   e3f680f: update storybook version

## 0.10.0

### Minor Changes

-   c1b33e9: add date picker component

### Patch Changes

-   e5a945f: Allow react components to be passed to LabelText
-   1ac779f: Add outlined type badge
-   5942eac: Tooltip can have links in text prop

## 0.9.5

### Patch Changes

-   e19cf85: add badge size property
-   Updated dependencies [ced5c54]
    -   @iota/apps-ui-icons@0.7.5

## 0.9.4

### Patch Changes

-   4a5ec26: Always show Copy and explorer buttons in Address component.
-   adea573: Enable declarationMap in TS packages
-   8ec6dd5: Extend support for aria props
-   caf344f: Animations for dialog and Select.
-   Updated dependencies [adea573]
-   Updated dependencies [0142ab5]
    -   @iota/apps-ui-icons@0.7.4

## 0.9.3

### Patch Changes

-   67cba64: improve Address component to allow onOpen prop
-   54c7803: Update @types/node to v24.
-   0528d86: add data testId to Account component
-   10ee721: Increase Dialog height
-   fc9eba3: Add "isDisabled" to TableRowCheckbox
-   205e35d: improve button segment for mobile devices
-   10ee721: remove lock action from account component
-   5613ae1: Correct Toggle's right spacing when enabled
-   b294bf5: add proper readme
-   Updated dependencies [bb33d49]
    -   @iota/apps-ui-icons@0.7.3

## 0.9.2

### Patch Changes

-   1925bea: Bump with no changes to fix NPM versions
-   Updated dependencies [1925bea]
    -   @iota/apps-ui-icons@0.7.2

## 0.9.1

### Patch Changes

-   Updated dependencies [c395af9]
    -   @iota/apps-ui-icons@0.7.1

## 0.9.0

### Minor Changes

-   ae1385d: Update dependencies.

### Patch Changes

-   Updated dependencies [ae1385d]
    -   @iota/apps-ui-icons@0.7.0

## 0.8.0

### Minor Changes

-   147c97e: Update repository URLs.

### Patch Changes

-   Updated dependencies [147c97e]
    -   @iota/apps-ui-icons@0.6.0

## 0.7.4

### Patch Changes

-   f1c52c0: Add description and supporting label for RadioButton
-   ffc8261: add ref to Button component
-   abfff2a: remove format from ui-kit
-   Updated dependencies [83fd8ac]
    -   @iota/apps-ui-icons@0.5.0

## 0.7.3

### Patch Changes

-   6bfb900: Avoid overflowing situations in components
-   6ce4a20: improve components for names compatibility
-   Updated dependencies [65fafe4]
    -   @iota/apps-ui-icons@0.4.2

## 0.7.2

### Patch Changes

-   f5b6b19: Allow using defaultValue to avoid react warning

## 0.7.1

### Patch Changes

-   b3b2b4b: fix double scroll bar in the select component
-   5a3fd67: remove gradient from outline button & add CSS classes to components
-   8b8bf41: Improve typeset for the names theme
-   4a25f42: Add supportingValue to input
-   23c13dc: add new state-layer-secondary
-   4e7d5ae: Add colors for iota names
-   eebb4f5: add gradient border to outline button
-   c7ba8c4: export SecondaryText component
-   Updated dependencies [3d09899]
    -   @iota/apps-ui-icons@0.4.1

## 0.7.0

### Minor Changes

-   9b4b517: support multi-theme
-   6fcddb3: Make react a peer dependency

### Patch Changes

-   b83d356: add chip size prop
-   01f03fb: Refactor components to improve reusability
-   Updated dependencies [6fcddb3]
    -   @iota/apps-ui-icons@0.4.0

## 0.6.0

### Minor Changes

-   53d5058: Added iota names rpc methods to IotaClient and also GraphQL queries.

### Patch Changes

-   6e45a2a: Fix tooltip being cut by other boxes
-   b80df15: show horizontal scroll in underlined segmented buttons
-   Updated dependencies [7f0803f]
    -   @iota/apps-ui-icons@0.3.1

## 0.5.1

### Patch Changes

-   0524b61: add Tooltip to Badge in Account component
-   a6d0c82: Add eslint config. Resolve eslint errors/warnings.
-   a756bbc: add copy button to DisplayStats component
-   9d01a25: Fix dialog to prevent closing popup when closing a toast
-   0edfd4e: Update dependencies.
-   be15d98: Update imports to avoid cycle dependencies

## 0.5.0

### Minor Changes

-   a4b46bc: add more badge types

### Patch Changes

-   6d274df: make renderSuggestion prop optional in Search component
-   976e7f8: Add heightFull configuration props to Table component
-   bb45cb5: Add new type for CardImage component
-   Updated dependencies [a4b46bc]
    -   @iota/apps-ui-icons@0.3.0

## 0.4.0

### Minor Changes

-   a3f08da: add toggle component

### Patch Changes

-   1ad39f9: Update dependencies
-   4e4f710: replace supportingText from string to ReactNode in InfoBox component
-   d0cb92e: manage unreachable images by displaying a placeholder instead in VisualAssetCard

## 0.3.0

### Minor Changes

-   3b8b320: update input styles for darkmode
-   b28a0be: Improve search input behavior:

    -   Allow navigation through suggestions with arrow up/down keys
    -   Select suggestion on Enter

### Patch Changes

-   b83b198: improve darkmode styles for destructive button
-   b06e657: Improve styling for small screens
-   9f4c5e4: Enhance snackbar and infobox with warning type. Update styles for default type.
-   2bd31a2: fix tooltip max-width
-   Updated dependencies [8f73b75]
    -   @iota/apps-ui-icons@0.2.2

## 0.2.2

### Patch Changes

-   c0ef9f2: Update scrollbar styles for firefox and add firefox only class selector

## 0.2.1

### Patch Changes

-   b772ffa: Add correct prepublish script
-   Updated dependencies [b772ffa]
    -   @iota/apps-ui-icons@0.2.1

## 0.2.0

### Minor Changes

-   c1c5e9b: Initial npm release

### Patch Changes

-   Updated dependencies [c1c5e9b]
    -   @iota/apps-ui-icons@0.2.0
