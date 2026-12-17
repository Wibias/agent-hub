# Phase 5: guarded provider selection and release evaluation

## Integrated DWA Gate supplement

Design-with-AI remains the only default design owner. For a resolved local web source target, run the profile-aware provider check in Gate. It executes the native DWA taste gate itself; do not rerun its wrapper for identical current scope and intent. The normalized provider report does not replace required raw source/render fusion, actual render inspection, ledger sync, evidence receipt or iteration proof.

From the target product root, substitute the absolute path of the selected,
trusted DWA skill for `<skill-root>`. The script is in that skill; `src` and
`.` are in the product checkout, not the skill or AgentHub checkout.

```sh
node "<skill-root>/scripts/providers/quality-audit.mjs" --profile standard --path src --project-root . --route /settings
```

Profile policy:

| Profile | Provider policy |
| --- | --- |
| quick | Required native DWA static scan only; no automatic browser or Impeccable |
| standard | Required native DWA plus optional bundled Impeccable JS static detector |
| deep | Same static set as standard |

Both standard and deep can explicitly opt in to the [reviewed Taste Skill 2.5.0/2.5.1 browser adapter](taste-skill-provider.md); neither enables it by default.

For standard **or** deep, add `--with-taste --html dist/settings/index.html --browser-root dist --taste-root /absolute/trusted/skill/path` to run the third provider against a locally built HTML page. The browser serves only the HTML file's containing build directory by default. The supplied `--route /settings` must map to the actual `dist/settings/index.html` under `--browser-root dist`; one SPA `dist/index.html` cannot be relabeled as several deep routes. For nested output layouts, pass `--browser-root dist`; it must be a **separate build subtree** within `--project-root` and contain the requested page. Serving the entire repository root is rejected so local project secrets are not incidentally exposed by the loopback webserver. Write browser artifacts outside the served directory. `--require-taste` demands this runtime instead of recording it as optional. A missing runtime reports `INCOMPLETE` (optional) or `BLOCKED` (required), never scoped success. `--no-impeccable` disables the supplementary static provider in standard/deep; it does not turn absent evidence into a verified result. A quick profile rejects `--with-taste`. Existing native DWA source P0/HOLD remains blocking, regardless of specialist output.

Outputs go to a unique per-run folder below a pre-existing `--output-root` or the OS temporary directory. Every run records a source-scope manifest with file digests across the union of eligible source types, Git HEAD when available, requested route, optional intent digest, source fingerprint, and exact rendered HTML hash. Pre/post file content and high-resolution change-time checks reject ordinary mid-run edits, including files restored to original bytes; this is not an atomic snapshot, and a concurrently malicious writer cannot be ruled out. The source-only route is explicitly a declared label, not proof of browser navigation. The source manifest's file count is DWA-eligible coverage; the optional Impeccable provider now also requires a versioned receipt with detector-completed, eligible and ignored source-file counts. These counts have different extension and exclusion rules and must not be equated. A valid receipt proves that the local detector visited its own eligible file set, not that rendered UI was fully reviewed. The runner persists each provider JSON report, the fusion JSON and a summary. No network install is attempted, and no product file is edited. The CLI returns exit 0 for `REVIEW` or `SCOPED_CLEAR`, exit 1 for blocked/incomplete evidence, and exit 2 for invalid invocation. **Neither exit 0 nor `SCOPED_CLEAR` is a DWA product-completion result.** The final DWA completion receipt/proof remains unchanged.

To explicitly append a fusion snapshot to an already initialized v2 sidecar, pass `--journal .design-with-ai/provider-evidence-journal.json --ledger .design-with-ai/findings-ledger.json --run-id <unique-review-run-id>` together. This does not create or modify the legacy ledger. Adjudications and any optional v1 import still follow `provider-fusion-journal.md`. Do not capture a provider run automatically unless the project opted in.

## Actual test coverage and limits

The CI source end-to-end test executes the **real** built-in DWA source scanner and the vendored local Impeccable JavaScript detector on an isolated HTML fixture through the profile-aware CLI, then reads and checks both persisted reports and the fusion. The separate `Design provider real browser smoke` workflow fetches the two exact reviewed Taste Skill commits (2.5.0 and 2.5.1), verifies each SHA and version, and runs each actual Chrome/CDP checker on a local static HTML fixture. Both must cover 1440/768/390 px; 2.5.1 additionally must provide 320 px narrow-phone evidence. The workflow can run on matching pull-request paths or by manual dispatch; Markdown-only changes to these references do not trigger it automatically. No remote page, external assets, global installer, or live agent mode is used in the fixture. The browser job is isolated from the release-governance job and uses read-only repository permissions. Fetching/executing a reviewed upstream commit is still external code execution, **not** a security sandbox or independent binary attestation.

Tests establish adapter and orchestration behavior on synthetic fixtures. They **do not** measure preference rates, UI acceptance on production routes, actual functional backend semantics, or multi-project false positives. Before default-on external browser audits or wider rollout, collect representative project results and manually review the findings.

Recommended evaluation metrics: P0/P1 escapes; render/responsive escapes; reviewer-accepted vs rejected external findings; missing/blocked browser coverage; repeated ledger findings; iteration counts and time overhead; and the proportion of iterations backed by fresh completion proofs. Record baseline vs intervention with the same route set and blind evaluation to avoid rewarding a scanner merely for creating more warnings.

## Integrated Impeccable architecture

The static JS detector is a local, source-only **internal DWA provider**.
Its implementation is held in `skills/design-with-ai/internal/impeccable/`.
The optional engine, CLI, hooks and Live mode are separate capabilities
**inside the same DWA owner**, reached only from an explicit
`design-with-ai impeccable <verb>` route defined in
`references/impeccable-routes.md`.

The static provider must never use the Rust engine launcher or start Live or
install hooks. The shared UI quality ledger and final product acceptance
remain owned by DWA. The old independent discovery entry will be retired
only after exact path, command, hook, Live and launcher tests pass; copying
source files is not qualification.

## Rollback

Turn off Taste Skill by omitting `--with-taste`, turn off the extra static detector with `--no-impeccable`, or revert to the original `taste-gate.mjs` / PowerShell wrapper and verification contract. No persisted legacy-ledger migration is needed. Sidecar v2 data remains isolated and readable. Do not delete captured evidence during rollback.

## Review gate before merging

The sample CI page is a controlled fixture, not a production acceptance cohort. A P1/P2 from Impeccable or Taste Skill remains a *review hypothesis*. Impeccable's regular configured pass includes project-specific inline waivers; `--no-config` disables waivers **and** DESIGN.md, so a raw-vs-configured delta alone does not identify its source. Run controlled modes separately when investigating a difference. In particular, Taste Skill's layout/imagery house rules and Impeccable's font/palette preferences can be false positives against a deliberately approved design world. A reviewer must compare the reported rule, screenshot/source evidence, and project design brief before accepting a proposed visual change. P0 from the native DWA source gate is not downgraded. Never compute a scanner's quality from raw warning counts alone; quantify accepted findings, false positive rate and time overhead on representative product routes before enabling external checks more broadly.

The integrated quality audit now adds a static route/import closure to each
finding. Treat `CONTEXT` findings as genuine observations about another surface,
not as route coverage, and do not reward a scanner for producing more warnings.
`SHARED` findings still need rendered confirmation; `UNBOUND` findings expose a
binding limitation rather than a false claim. The detailed protocol is in
`audit-surface-evidence.md`.
