# Check a component for visual and accessibility regressions

Use the reviewed project's component, stories, token files, viewport, fonts, theme and providers. The [component catalog](component-catalog.md) can supply story IDs. Run regression checks from a separate local CLI using the project's locked dependencies. Building stories executes project, plugin and addon code. Review those inputs, run on IPv4 loopback, set `STORYBOOK_DISABLE_TELEMETRY=1` and `DO_NOT_TRACK=1` before startup, and keep captures local.

## Follow tokens through the CSS cascade

Use the [project token compiler](design-token-sync.md) for generation. For DTCG 2025.10 JSON, the optional [token lint helper](../scripts/component-token-lint.mjs) runs locally installed and reviewed `open-design-tokens@0.7.0`. Run from the project root and supply a reviewed JSON lint config and explicit project-local JSON inputs.

```sh
node path/to/component-token-lint.mjs dtcg-lint.config.json tokens/approved.json
```

Exit 0 means the CLI accepted the files. Exit 1 means validation or lint failed. Exit 2 means invocation or configuration failed. Read the report's validator and lint findings. Check resolved design roles against independent approved values, then measure the consuming element's computed color, font size and spacing. A valid alias can point at the wrong design role. A correct custom property can coexist with a Tailwind utility that wins the cascade.

## Exercise the Storybook stories

Register `@storybook/addon-vitest` and `@storybook/addon-a11y` in the reviewed Storybook config. Use the Vitest browser project and its Playwright provider. Set `parameters.a11y.test = 'error'` for stories that must pass axe. Confirm the local runner renders the intended story, and confirm that the addon reports a clean scan for a known-good story and fails a disposable unnamed-button story with `button-name`. Review the project's targeted rules and any manual or skipped stories. [Storybook Vitest addon](https://storybook.js.org/docs/writing-tests/integrations/vitest-addon) · [Storybook accessibility testing](https://storybook.js.org/docs/writing-tests/accessibility-testing)

Drive Tab, Enter and Space for the applicable control, observe the focus ring and keep checking through pending, completion or retry. Assert the visible status and the accessible state. Run again in the real Storybook manager or story iframe at the relevant narrow and wide widths. Include a clean replay plus a relevant defect in a disposable fixture when checking the test's sensitivity.

## Compare matched captures

Wait for fonts and a stable state. Match viewport, device scale, theme, motion preference, keyboard focus and the element being cropped. Capture the approved baseline and repeat the clean capture before judging the candidate. Keep the approved baseline read-only during candidate testing.

Place the [PNG comparator](../scripts/compare-component-pngs.mjs) under the reviewed local project with `pngjs` and `pixelmatch` installed.

```sh
node scripts/compare-component-pngs.mjs approved.png candidate.png new-diff.png
```

Exit 0 means no pixels differed. Exit 1 means pixel or dimension drift. Exit 2 means a read, write or usage failure. A diff image is optional, requires equal dimensions, and must have a fresh output path. Inspect the screenshots and diff before deciding whether to accept the change. Automated axe scans cover detectable rules for the exercised states. Check keyboard behavior and any required assistive technology independently. Stop the local test servers when finished.

## Replay commands

Copy `tests/component-regression/` to a new working directory and copy `scripts/component-token-lint.mjs` and `scripts/compare-component-pngs.mjs` into that copy's `scripts/`. From the copy in PowerShell, run the following using a reviewed local Chromium installation.

```powershell
$env:STORYBOOK_DISABLE_TELEMETRY='1'
$env:DO_NOT_TRACK='1'
$env:CI='true'
$env:PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD='1'
$env:npm_config_update_notifier='false'
$env:COMPONENT_CHROMIUM_PATH='C:/Program Files/Google/Chrome/Application/chrome.exe'
npm ci --cache ./npm-cache --ignore-scripts --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { throw 'Dependency install failed' }
node --test helpers.test.mjs
if ($LASTEXITCODE -ne 0) { throw 'Helper tests failed' }

New-Item -ItemType Directory -Force captures/vitest | Out-Null
node node_modules/vitest/vitest.mjs run -t Clean
if ($LASTEXITCODE -ne 0) { throw 'Clean stories failed' }
node node_modules/vitest/vitest.mjs run --reporter ./a11y-reporter.mjs --reporter json --outputFile.json captures/vitest/matrix.json
if ($LASTEXITCODE -ne 1) { throw 'Expected failures were not observed' }
node verify-matrix.mjs
if ($LASTEXITCODE -ne 0) { throw 'Regression evidence did not match' }
```

In the first shell, start the live Storybook with the same environment. In a second shell, set `COMPONENT_CHROMIUM_PATH` and the telemetry variables again and run `node storybook-browser.mjs 61991` from the copy. Stop Storybook after the browser command and verify the listener closed.

```powershell
node node_modules/storybook/dist/bin/dispatcher.js dev --host 127.0.0.1 --port 61991 --exact-port --ci --disable-telemetry --no-version-updates
```

Use only the trusted fixture in a private working directory. Vitest allows screenshot writes through its local test API on loopback. Keep ports 61991, 61992 and 61994 private. These synthetic checks run with reduced motion. Verify full motion and real component behavior in the target application.

On a provisioned Windows host, the optional fixture under `$HOME/AppData/Local/AgentHub/design-tools/field/ui` includes the locked dependencies. Compare the fixture and helpers against this skill before reuse. Use a private copy for captures. Skip installation when the exact dependencies are already available.
