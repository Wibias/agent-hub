# Source and web verification

Read only the sections selected by the [verification contract](verification-contract.md#read-by-applicable-section).

- [Profile-aware provider execution](#profile-aware-provider-execution)
- [Quality-stack evidence](#quality-stack-evidence)
- [Native source evidence](#native-source-evidence)
- [Rendered web detector evidence](#rendered-web-detector-evidence)
- [Multi-route web evidence](#multi-route-web-evidence)

## Profile-aware provider execution

For a resolved local web UI, run the existing profile-aware provider check
on the stable candidate; see `provider-quality-rollout.md`. It runs the
native taste gate itself (quick: native only; standard/deep: optional
Impeccable as configured; browser Taste Skill: explicit opt-in only).
Use its native result for the same unchanged source scope and intent;
do not run the standalone PowerShell wrapper again for identical coverage.
Use `--intent` for the same applicable exception contract. Run any uncovered
required source checks separately. Preserve all provider statuses and artifacts,
including unavailable/failed evidence. Native HOLD remains blocking; scoped
clear is not COMPLETE.

## Quality-stack evidence

For look-better and final redesign/new-surface polish, record evidence for the
applicable internal phases:

1. Direction (`taste-workflow.md`)
2. Baseline (`baseline-ui.md`)
3. Craft (`micro-craft.md`)
4. Gate (taste gate + rendered verification)

A read-only audit does not need to pretend implementation gates ran.

## Native source evidence

Run PowerShell scripts with `pwsh`, never through Node. For native source
coverage not already measured by the profile-aware provider or receipt below, use:

```powershell
pwsh -File "$env:USERPROFILE\.agents\skills\design-with-ai\scripts\taste-gate.ps1" -Path "<files or dir>"
```

If a documented contextual-intent contract applies, pass
`-IntentPath "<intent.json>"`. Use `-Json` when the handoff needs the
family-level cluster score, suppressed contextual hits, or machine-readable
evidence.

A non-zero required gate blocks completion. Report the command and failure; do
not suppress or relabel it. `REVIEW` and `REVIEW_CLUSTER` intentionally keep
exit code zero because they require contextual and rendered adjudication.
Neither is a mechanical pass: inspect the named families against
`anti-slop-gates.md` and the rendered result before making a quality claim.

## Rendered web detector evidence

For rendered web targets with read-only browser evaluation, load
`rendered-slop-review.md` and capture `scripts/render-snapshot.js` for
representative viewports. Prefer the existing `scripts/taste-evidence-receipt.mjs`
for the final mechanical handoff when a source target is available: it runs
the native source gate, `render-taste-gate.mjs` and
`taste-evidence-fusion.mjs` itself. Do not run these again as separate steps
for the same final inputs. The provider report is normalized, not a raw
fusion input; the receipt's own native scan remains necessary when using it.
If taking the manual diagnostic path instead, save the actual source and
render JSON for the same candidate and run the fusion. The fusion layer
deduplicates by semantic family and keeps the maximum family score across
channels; the same G31/G64/etc. family must never count twice.
A source `HOLD` remains blocking. `REVIEW_RENDER`, `REVIEW_RENDER_CLUSTER`,
`REVIEW_FUSED` and `REVIEW_FUSED_CLUSTER` are contextual leads; adjudicate
against the actual render, surface role and project intent.

A single rendered candidate must declare the expected route explicitly, and the
receipt verifies that route against `snapshot.url` before fusion:

```shell
node <skill-base-dir>/scripts/taste-evidence-receipt.mjs --path "<target>" --snapshot "<snapshot.json>" --route "/settings" --json
```

For work that genuinely spans two or more distinct rendered routes, use
[Multi-route web evidence](#multi-route-web-evidence) instead of the single-route
command. Skip that section for single-route work.

Omit rendered snapshots only when rendered DOM measurement is genuinely
unavailable. The receipt must then say `SOURCE_CLEAR_RENDER_NOT_MEASURED` or
mark render coverage `not_measured` / `partial`; this is not a visual quality
pass.

If browser JavaScript evaluation is unavailable, do not invent DOM measurements.
Continue with screenshot/live-render inspection and label DOM-derived evidence
`not measured`. The absence of this optional mechanical assist is not itself a
visual failure when equivalent rendered evidence is available.

## Multi-route web evidence

A multi-route handoff uses a receipt manifest so every source target, route, and
snapshot is bound as one candidate:

```json
{
  "schemaVersion": 1,
  "candidates": [
    { "id": "home", "path": "src/routes/home.tsx", "route": "/home", "snapshot": "home.json" },
    { "id": "pricing", "path": "src/routes/pricing.tsx", "route": "/pricing", "snapshot": "pricing.json" }
  ]
}
```

```shell
node <skill-base-dir>/scripts/taste-evidence-receipt.mjs --manifest "<receipt-manifest.json>" --cross-surface-report "<cross-surface.json>" --json
```

When a cross-surface report is attached, its snapshot paths and routes must match
the route-bound rendered candidate set exactly. G02 remains a separate contextual
lane and never contributes to the fused source/render family score.

When the active task genuinely spans two or more distinct rendered routes in the
same product, load `cross-surface-slop-review.md` after the per-route snapshots.
Run `scripts/compare-render-snapshots.mjs` only across in-scope routes at the
same viewport band. `REVIEW_CROSS_SURFACE` is a contextual G02 lead, not a
mechanical failure: shared shells and related workflow families can justify
macro similarity. Do not load or run this comparison for a single-route task.
