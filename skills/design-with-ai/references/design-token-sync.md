# Follow a design token into the running component

Use the project's existing token compiler first. For an approved small
variable set, copy [token-css.mjs](../scripts/token-css.mjs) beside a local
Style Dictionary 5 installation. Work on a reviewed export. Map OpenPencil
or design-tool variables explicitly to existing roles, units and modes.
Keep fonts, brand assets and product defaults under project ownership.

The adapter accepts a narrow JSON subset. Use lower-case kebab names,
simple hex colors, unsigned numbers, px, rem, ms, percentages and aliases.
Resolve a separate approved set per mode. Reject ambiguous names, cycles,
unresolved references and unsupported values. Do not execute exported code.

```json
{"palette":{"ink":{"value":"#173e50"}},"action":{"bg":{"value":"{palette.ink}"},"gap":{"value":"16px"}}}
```

```powershell
node token-css.mjs build tokens.json candidate.css
if ($LASTEXITCODE) { throw 'Inspect token input or output collision' }
node token-css.mjs check tokens.json approved.css
if ($LASTEXITCODE) { throw 'Compare the candidate and the approved token file' }
```

Build writes a new file only. Check compares with an existing generated file
and never updates the baseline. For a first import review the candidate before
selecting it as a baseline. To use these sample aliases with Tailwind 4:

```css
@import 'tailwindcss';
@import './approved.css';
@theme inline {
  --color-action: var(--action-bg);
  --spacing-action: var(--action-gap);
}
```

Apply bg-action and gap-action to the [actual component](component-catalog.md).
Verify computed color, layout and focus after cascade, theme changes and
responsive overrides. Compare at the exact design viewport and a real narrow
viewport. A byte match cannot catch a later CSS override. Use the same
approved tokens for film graphics when applicable.

For a missing alias or a value overridden in the consuming element, continue with [token lint and rendered regression checks](component-regression.md).
