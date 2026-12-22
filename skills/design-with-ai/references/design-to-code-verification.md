# Trace rendered differences to JSX

Use an independent, approved design state. Record node IDs, strings, fonts,
theme, focus, motion time, viewport and DPR. For a local study, inspect the
[OpenPencil import and tree](local-ui-study.md). Match its regions to unique
DOM selectors. Capture reference pixels and exact computed expectations
from the approved HTML in the same browser or from separately reviewed
measurements. Imported geometry alone cannot establish browser text wrapping.
Keep the reference fixed across repairs. With only a PNG, compare pixels
and measure visible bounds. Do not invent a CSS contract.

## Trace in local development

Start with stable component IDs. If source attribution is missing, use the
reviewed [unplugin-jsx-source](https://github.com/astahmer/unplugin-jsx-source)
0.2.2 (MIT) only in an authorized private development environment. The
plugin executes during transformation and exposes filenames, components
and line ranges in markup. Keep the server on loopback with no tunnel.
Exclude third-party files and avoid existing data attribute collisions.
The Windows trial used React 19.3.1, Tailwind CSS 4.3.5 and Vite 8.4.4.
In the local Vite config, limit the match to your file.

```js
import jsxSource from 'unplugin-jsx-source/vite'
import tailwind from '@tailwindcss/vite'
export default ({command})=>({
  plugins:[tailwind(), command==='serve' && jsxSource({include:/screen\.jsx$/})],
  server:{host:'127.0.0.1',port:5236,strictPort:true,hmr:false}
})
```

Preserve the project's actual plugins and verify their order on a known
element. Never use these hints as executable paths. Check the source
and cascade manually, including tokens, inherited styles and media queries.

## Compare one state

Use a Playwright page at the reference size with fonts, data, images and
animations settled. Replay keyboard input and assert actual focus first.
Import `designSourceDiff` from `scripts/design-source-diff.mjs` in the
local test runner. For example, after tabbing to the only button at DPR 1:

```js
const report = await designSourceDiff(page, {
  viewport: {width: 320, height: 640},
  regions: [
    {selector: 'main', rect: {height: 388}, styles: {'row-gap': '18px'}},
    {selector: '.name', styles: {'white-space': 'normal'}, noOverflow: true},
    {selector: 'button', styles: {'outline-style': 'solid', 'outline-width': '3px'}}
  ]
})
console.log(report.mappings, report.findings)
if (report.findings.length) throw Error('Review rendered differences')
```

Missing, duplicate or hidden regions require investigation. A null source
means unresolved attribution. Check spread props and component boundaries
or return to explicit IDs. The overflow check measures scroll extents,
so inspect clipping, ellipses, overlays and contrast in the actual capture.
Compare [focused and resting screenshots](component-regression.md) separately
with `scripts/compare-component-pngs.mjs`. Reproduce the failure, correct
the responsible rule and repeat on narrow, intermediate and wide screens.
Rebuild and retest the production preview. Search both bundle and DOM for
injected `data-at`, `data-in`, `data-kind` and source paths. Stop on leaks.

For a repeatable metric mismatch, [inspect the cascade and test a reversible correction](css-cause.md). Keep the original reference fixed across states.
