# Reusable browser runtime evidence

Use for product-owned interactive Playwright captures and probes. The product
adapter owns fixture setup, roles, routes, readiness, state transitions,
assertions, auth and the actual server. Do not copy entire previous
capture-before/final, boundary or probe scripts into a new task. Import
`scripts/web-evidence.mjs` from the installed skill using its real path.
No additional Playwright/Axe install is required by DWA. Reuse the product's
existing transport and browser test runner. For anonymous DOM-signal checks
use the existing rendered-state provider; for anti-slop use
`render-snapshot.js` and the existing render-taste gate.

## Preflight once, before expensive new capture

- For an implemented structural iteration, run the assembler's read-only
  `--preflight` against the exact existing decision/checkpoint and receipt
  scope (plus frozen findings baseline). See [iteration closure](verification-iteration.md#machine-checkable-iteration-closure-standarddeep-modifying-work).
  Missing authority does not justify replaying all product tests.
- Product source fingerprints include the actual checkout identity. BEFORE
  evidence must bind the original frozen digest; a different replay checkout
  can provide additional diagnostic evidence, not silently replace the
  historical source identity. Before freezing a new concept, capture the
  actual baseline and bind its exact image path/hash as conceptBefore.
- Use the existing product-native test server lifecycle and fresh isolated
  ports. Verify the served route/state and source identity, not merely an
  open port. Reuse a server only when its worktree/source, test environment
  and route are confirmed; stop only processes you own. Never switch to a
  production service or bypass real auth because fixture startup failed.
- Use private fixture evidence directories outside product source or its
  established ignored evidence directory. Keep historical artifacts intact;
  new phase/repair uses a fresh portable run ID.

## Shared API (settled states)

`createWebCaptureRun({projectRoot, evidenceRoot, runId, phase, rows,
expectedSourceDigest, command, environment, baselineKind})` snapshots the
actual source once at the beginning and checks freshness on finish. Pass
only the required, frozen settled matrix rows. BEFORE requires the frozen
original digest. FINAL can additionally require the expected current digest.
`evidenceRoot` must already exist and `runId` must be new.

For each row, the product adapter navigates and performs the required
interaction. `settleWebFrame(page,{ready,images,timeoutMs})` waits for an
explicit visible locator, fonts, named image decodes and two paint frames.
Do not use arbitrary sleep or network-idle as evidence of product readiness.

Call `await run.capture({stateId,page,inspect})`. The async inspect callback
is read-only and runs on both sides of the actual screenshot. It executes
real assertions (throw on failure), and returns:

- context: observed platform, theme, role, input and dataKey. Derive these
  from the actual browser and verified fixture/application, not the desired
  matrix. Touch emulation alone is not proof of an actual tap or keyboard
  operation; record the interaction in the product adapter.
- assertion: concise description of the actual checked state/outcome.
- details: JSON object with measured product signals, geometry, interactions
  or accessibility/performance observations as applicable.

The helper measures CSS viewport, DPR, locale, motion (normal/reduced),
pointer, touch points, color-scheme preference, forced colors and scroll
position. It verifies the actual decoded full-frame PNG's **physical**
dimensions against both the observed viewport/DPR and frozen matrix,
rejects changed context and stale identity, and writes a new PNG and
runtime JSON without overwriting prior evidence. An inspection assertion
does not authenticate capture chronology or observer authority.

`run.finish()` checks all requested rows and current source, writes a
schemaVersion 1 capture-manifest fragment in the run directory and returns it.
Combine valid BEFORE and FINAL fragments and any existing qualified entries
under the same evidence root into the standard assembler manifest. Preserve
unchanged historical paths and hashes. Do not modify the approved packet
to fit a new capture. Transition rows are rejected by this settled helper:
capture actual ordered frame samples using the existing transition contract.

## Reusable observations

| API | Measured evidence / limit |
|---|---|
| observeWebContext(page) | Actual viewport/input/media/scroll; no claim of product role or theme |
| measureHitTargets(page,selector,{minimumCssPx,maxTargets}) | CSS rects, hidden/undersized targets, pairwise overlap, viewport fit; not occlusion or full WCAG |
| probeWebBoundaries(page,{viewports,ready,images,targetSelector,minimumCssPx,timeoutMs}) | Exact specified CSS sizes in the same context; geometry and image resource data for each. Assess every row; no generic PASS |
| installWebPerformanceProbe(page), readWebPerformance(page,{images}) | Install before navigation; observed long tasks with support/truncation flags, decoded image and resource timing. Missing timings stay null; no production/INP claim |
| collectScopedAxe(page,{scope,AxeBuilder}) | Uses the product's installed AxeBuilder and retains violations AND incomplete checks; zero violations is not full accessibility |
| readChromiumAXSignals(page,{nameContains}) | Page-wide actual AX tree roles/counts and polite region/focus signals; no screen-reader speech claim |

Use the product-specific tests for actual keyboard/tap, focus restoration,
state persistence, timing of application events, viewers/reconnect, permissions,
and semantic outcomes. Do not create a generic test that guesses app behavior.
Image-background text contrast needs a justified measurement method and
human/independent inspection; do not promote a color-masking pixel heuristic
to WCAG certification. Use the existing surface accessibility gate for its
supported control/solid-background checks. Keep incomplete measurements
explicit.

Use the existing assembler and iteration gate after collection. A valid
manifest or a green probe is not a COMPLETE verdict.
