# Check a rendered typeface

## Font loading and layout shifts

For a delayed swap or reflow, use the project Playwright adapter on a trusted local page.
In a disposable project install `npm install --ignore-scripts web-vitals@6.2.3`.
Import watchFontLoading and sampleFontLoading from [font-loading-audit.mjs](../scripts/font-loading-audit.mjs).
Before navigation call once per fresh page:

```js
await watchFontLoading(page, 'node_modules/web-vitals/dist/web-vitals.attribution.iife.js')
await page.goto(url, {waitUntil:'domcontentloaded'})
await page.locator('#below').waitFor()
const before = await sampleFontLoading(page, '#below')
// Release the held local font response here, then use the usual web-evidence settleWebFrame.
await page.evaluate(() => document.fonts.ready)
await page.waitForTimeout(250)
const after = await sampleFontLoading(page, '#below')
```

Hold the specific font via page.route until fallback text paints. Save both screenshots,
font events, bounds, raw shifts (including recent input), reported CLS and attribution.
Sample the affected heading and its neighbour. Confirm response and actual face separately.
Missing observation support or null CLS means unmeasured. CLS is page-wide and cannot
prove font causation. Repeat with failed response and a warm unmocked reload (routing disables cache).
Keep selectors local. A shifted element may be a victim of an earlier change.

For a demonstrated mismatch try `npm install -D fontaine@1.1.1` in the test project.
Import FontaineTransform from fontaine and add
`FontaineTransform.vite({fallbacks:['Arial'],resolvePath:id=>new URL('./public'+id,import.meta.url)})`
for trusted root-relative local font URLs in public. Adapt the resolver to the actual font
directory. Use only one transform and inspect built CSS for metric overrides and the fallback
family, especially with Tailwind variables. Check font rights. Plugins and injected JS run code.
Replay identical viewports/cache conditions. In a Windows Chrome React 19/Vite/Tailwind 4
control, delayed Roboto Condensed moved the next block 41.39 CSS px at 390 and 1280 widths,
then 0 with Fontaine. A failed download also scored zero, so inspect loadingerror and line breaks.

Use this check when German copy switches face, a subset loses spacing or a weight looks wrong. Start with the visible text and intended typeface, locale, weight and feature settings. Record the viewport and application state. Use trusted, licensed local files. Keep any private page text and captures local.

## Reproduce the controls on Windows x64

Copy type-audit.py, type-browser.mjs, type-regression.mjs and optionally type-fontkit.mjs from scripts into ready/scripts inside an empty scratch directory. Run from that directory in PowerShell 7 with installed Chrome, Python 3.14 and Node 24. Installation needs registry access. No browser download, project edit or global install is needed. The scripts overwrite named files under evidence. Keep generated lockfiles. For a repeat with those lockfiles, use `npm ci --prefix . --ignore-scripts --no-audit --no-fund` in place of npm install. The version pins alone leave transitive versions open.

```powershell
$env:TEMP=$env:TMP=$PWD.Path
$env:npm_config_cache="$PWD/.cache"
python -m venv .venv
.venv/Scripts/python -m pip install --no-cache-dir --disable-pip-version-check fonttools==4.69.1 uharfbuzz==0.57.0 brotli==1.2.1
npm install --prefix . --ignore-scripts --no-audit --no-fund --save-exact react@19.3.1 react-dom@19.3.1 playwright-core@1.66.1 esbuild@0.28.2 @fontsource-variable/source-serif-4@5.3.2
.venv/Scripts/python ready/scripts/type-audit.py node_modules/@fontsource-variable/source-serif-4/files/source-serif-4-latin-wght-normal.woff2 --controls evidence
if ($LASTEXITCODE) { throw 'subset failure' }
node ready/scripts/type-regression.mjs
if ($LASTEXITCODE) { throw 'Chrome regression' }
foreach ($case in 'good','missing','layout') {
  .venv/Scripts/python ready/scripts/type-audit.py "evidence/$case.woff2" --weight 400 --require-layout > "evidence/$case.json"
  "$case $LASTEXITCODE"
  if ($LASTEXITCODE -ne [int]($case -ne 'good')) { throw $case }
}
.venv/Scripts/python ready/scripts/type-audit.py evidence/good.woff2 --weight 999
if ($LASTEXITCODE -ne 2) { throw 'axis bounds' }
```

The final command deliberately requests an invalid weight. Expect an argparse error and status 2. Run the optional check separately.

```powershell
npm install --prefix optional --ignore-scripts --no-audit --no-fund --save-exact fontkit@3.1.1
node ready/scripts/type-fontkit.mjs
```

Fontkit checks cmap coverage and different total advances at 400 and 750. Compare evidence/fontkit.json with the sums of normal x advances in shapes.json. This independent reader cannot identify the browser's fallback.

## Read the evidence

React renders “AVATAR office – Grüße aus Köln” four times in headless installed Chrome. Playwright intercepts the synthetic origin in memory and serves only the document and local WOFF2. Each case uses a fresh context. Compare good.png, missing.png and layout.png at the same scale. The rows isolate normal shaping, heavier weight, disabled ligatures and disabled kerning. Check the joins in office, the spacing in AVATAR and the umlauts and sharp S.

| Control | Expected observation at 400 with both features on |
| --- | --- |
| good | 28 custom glyphs. Disabling liga yields 30. Disabling kern increases width. |
| missing | Removed ü, ß and ö. Expect 25 custom and three system glyphs. Arial was observed on Windows. |
| layout | Removed GSUB and GPOS. All characters map, but all 30 glyphs remain separate and toggling kern has no width effect. |

A regression PASS means the controls behaved as expected, including both intentional failures. Inspect chrome.json for CSS, widths in CSS pixels and CDP font records per row. Compare SHA-256 with shapes.json for each served file. The hash identifies the supplied bytes. CDP reports aggregate family, PostScript name, custom status and glyph count per node. It gives neither a file hash nor a character-to-font map. The deliberate removals and matching control isolate fallback here. On a real page, inspect smaller existing leaves and actual network responses before assigning a cause. Splitting a run can itself change shaping.

## Apply to an existing page

Import `renderedFonts` from `scripts/type-browser.mjs` into an authorized Playwright Chromium run. After the final state renders, call `await renderedFonts(page, 'h1 > span.title')` with a unique plain CSS selector for a visible main-document text leaf. Capture a matching screenshot. Avoid frames, shadow roots, generated text, transformations and changing nodes. Empty CDP results or unsupported sessions leave the check unverified. A loaded face or computed family alone cannot establish what rendered. Intentional script or emoji fallback can be correct.

Run ` .venv/Scripts/python ready/scripts/type-audit.py face.woff2 --text "AVATAR office – Grüße aus Köln" --weight 750` against the matching single face. Omit weight for default coordinates or static fonts. FontTools reads cmap and fvar and decompresses to SFNT. HarfBuzz shapes a single German run with guessed segment properties and explicit liga/kern toggles. Each tuple contains glyph ID, cluster, x advance, x offset and y offset in that order. Positions use font units. Axes list minimum, default and maximum. Missing records unique unmapped scalars and notdef lists clusters with glyph ID zero.

Default status 1 flags cmap gaps or glyph zero. Add --require-layout only for a known sample and face expected to change glyph IDs with liga and total advance with kern. A zero net delta can hide opposing adjustments. Invalid axis requests exit 2. Treat parser failures and tracebacks as execution errors. These checks do not model mixed scripts, normalization, CSS unicode ranges, optical sizing, synthetic styles, platform rasterization or font loading transitions. Width changes support weight response without proving exact browser axis coordinates. Review readability and wrapping in the target application separately.

## Licensing

FontTools, Brotli, React, React DOM, esbuild and optional Fontkit use MIT. uharfbuzz and playwright-core use Apache-2.0. Chrome is separately installed under Google's terms. The Fontsource Source Serif 4 package supplies SIL OFL 1.1 text. Keep generated derivatives local to the test. Before redistributing fonts, verify upstream copyright and reserved names, rename derivatives where required and include applicable notices and license text. Preserve bundled third-party notices when distributing dependencies. The integration scripts contain no font binaries.
