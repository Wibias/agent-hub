# Local UI study

Use only the operation that resolves an open product decision. Preserve the
established canvas, source components, design system and existing tests.
Work from the authorized project directory. Here `$skill` points to the
resolved design-with-ai directory and all paths are local examples.
`node $tool status ui` checks the whole group only when needed. Individual
commands work independently. [Provisioning](../UPSTREAM.md#local-design-toolchain)
is separate and never automatic.

## Make an editable study

Use a small sanitized HTML/CSS specimen with local resources, actual text,
realistic constraints and CSS variables. Confirm rights for fonts and assets.
OpenPencil's headless commands use a local file, disable online font providers
and skip icon matching on import. Those settings are not a network sandbox.
Do not pass live documents, private pages, remote resources or credentials.

```powershell
$tool = Join-Path $skill 'scripts/local-design.mjs'
node $tool pencil import study.html --css study.css --variables -o study.fig --json
node $tool pencil info study.fig --json
node $tool pencil tokens study.fig --json
node $tool pencil fonts study.fig --json
node $tool pencil export study.fig -f tailwind-jsx -o study.jsx
```

Open the file again and check text layers, component boundaries and variables.
Compare requested faces with imported and browser-resolved faces. A bundled
substitution can be available yet wrong for the design. Treat exported JSX as
a study. Recover semantic buttons, reading order, fluid constraints, focus and
interaction states in the project's components. Fixed positions may fit only
the imported viewport. Never run unreviewed output as project code.

## Predict the wrap

Pretext can estimate the height of variable names, captions or labels before a
layout transition. `node $tool pretext` prints the installed browser ESM entry.
Use an existing project dependency or a temporary Vite alias for an isolated
study. Do not commit machine paths or silently add production dependencies.

```js
import { prepare, layout } from '@chenglou/pretext'

await document.fonts.ready
const css = getComputedStyle(label)
const font = [css.fontStyle, css.fontWeight, css.fontSize, css.fontFamily].join(' ')
const text = prepare(label.textContent, font)
const estimate = layout(text, contentWidth, lineHeightPx)
```

Measure the **content** width without padding and use the actual numeric line
height. Reuse prepared text across widths. Re-prepare when text or loaded
font metrics change. Check line boxes in the DOM, overflow, the next control
and reading order at the narrowest supported width and desktop. Include long
strings, real locales, zoom and font fallback where relevant. CSS hyphenation,
spacing and wrapping can disagree with the prediction. The browser decides.

## Check a disposable preview

```powershell
node $tool critique http://127.0.0.1:4173/ ./review
```

Use the actual loopback port of a trusted disposable preview. The critic runs
page code, can interact with controls and writes screenshots and JSON. Use
synthetic data, no authenticated profile and no live write targets. The
launcher requires the reviewed sandbox-enabled build, forces headless
`--offline` mode and declines external target URLs. Keep the report local.
If Chrome cannot start, retain the blocker and use existing runtime evidence.
Do not weaken the sandbox or launch the upstream CLI as a fallback.

Reproduce each relevant finding against the same content before and after the
change. A quiet screen can yield a false missing-motion warning when the
effect starts only on click. Exercise the first action, keyboard, normal and
reduced motion on fresh loads. Review intermediate states and the settled
result using the [motion checks](motion-build.md#7-verify-the-actual-motion).
Never use the grade as a taste gate or add an entrance just to raise it.
