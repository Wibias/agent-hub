# AgentHub CI governance

The always-running Release governance workflow retains the required
`AgentHub release governance` check. Its scope job compares the actual
checked-out commit against the event's base, without a truncated API
file list. Unknown paths, failed ancestry/diff checks, empty changes
and manual dispatch run every routed domain. Cross-domain dependencies
are selected together. The final job requires the core and scope to
succeed, every selected reusable lane to succeed, and every unselected
lane to be skipped. No required check is path-filtered at workflow level.

## Compare a narrower selection

The scope step also runs `node scripts/ci-scope-shadow.mjs report`. This
publishes an advisory summary only. The existing selector, required jobs
and final release decision remain authoritative. Only a pure forward import
with matching release metadata, source commit, manifest and tree qualifies.
The only allowed generated-index difference is the delivery entry's hash.
Local consistency checks do not prove provenance. Keep the existing independent
archive, attestation and sync checks. Keep release core, skills, memory,
reference checks and DWA unit coverage, including tests reading the pin or
importing delivery code. Only DWA decision lineage and formal are compared.

Run `node scripts/ci-scope-shadow.mjs replay origin/main 50 [samples.json]`
against first-parent merges. Optional samples map each exact second-parent
SHA to the corresponding release workflow's jobs. Each row has `name`,
`conclusion` and numeric `seconds`. Supply the entire job list from one
attempt. All 31 jobs must be unique, complete and successful, including
retained controls. Missing, changed, duplicated or skipped jobs invalidate
the comparison. Reconcile any matrix change before using new samples.
Only the seven proposed exclusions contribute to the duration. The advisory
step has a one-minute limit and cannot block the authoritative scope step.
Durations are summed job time, never savings
or wall time. Investigate every discrepancy. Before a separate routing
change, verify release provenance and the dependency boundary, compare
fresh runs with full selection, and demonstrate that seeded regressions
and real failures remain caught. Unknowns retain the existing selection.

## Domain ownership

| Lane | Owner |
|---|---|
| Release core | Public release, catalog, generated index, skill contracts, CI routing |
| DWA | Decision lineage, pre-edit and review tests, handoff and source/render verification |
| Memory | Graph, console, capture/reconciliation, evidence/authorization, MCP and foundation |
| Reference graph | Governance and isolated P16-P21 jobs |
| Formal | Statechart compiler and real native toolchain checks |
| Skills | Focused skill checks and native workflow structure |

P16-P21 retain separate services, migration chains and smoke tests.
Their contract tests inspect the individual job instead of conflating
independent authority boundaries. Other specialist jobs (attested
package, real browser/engine, native Windows service/authority,
P49/P50 mTLS, semantic evaluation and online upstream checks) retain
their independent triggers and actual runtime checks. They are not
substituted by Node unit tests. Do not equate aggregate green with an
unobserved independent runtime lane.

The upstream authoring schedule monitors source drift and fails on outstanding
review or adoption work. Online integration validates every live monitor row
and its exit status. PRs changing the registry or upstream review records
and manual dispatches additionally reject unreviewed drift. Other monitor
maintenance PRs report drift as warnings without claiming adoption approval.
Local structural and adaptation checks are owned by release core/DWA.
GitHub Delivery release sync retains its scoped synchronization credentials
and PR flow.
Historical C9 is manual only. The obsolete candidate echo, superseded
Impeccable candidate smoke and direct-push generated-index job are retired.
Regenerate the index locally with `node knowledge/build-index.mjs` and
commit changes together with their source.

Use Node 24 for the default release runtime. Retain explicit compatibility
runtimes until their compatibility intent is requalified. Node-based Actions
use verified Node 24 runtime revisions. Automatic package-manager caching
is disabled to preserve explicit cache ownership. Reviewed Action revisions
are full SHA pins; Dependabot proposes updates in PRs,
not automatic installation or merge. Engine smoke derives its runtime
version from the canonical VERSION file, while independent release
digest tests still bind the exact approved release.

## Execution budgets and test ownership

Every runner job has an explicit timeout. Existing measured native/browser
budgets remain intact; new bounds are chosen by lane (15 minutes for
focused checks, 25 for database/reference integration). Workflow concurrency
namespaces include the workflow file identity, caller workflow, event and ref
so a reusable lane cannot cancel its caller or a separate manual run.
Verification lanes cancel superseded runs; manual attestation, semantic
evaluation, historical C9 and release synchronization do not cancel active
runs. Release sync keeps its existing dedicated job-level lock.

Memory graph, console, capture, evidence and MCP suites share
`.github/ci/memory-suites.json`. Each path or glob is maintained once and
may belong to more than one named suite. The runner resolves nonempty
test lists, rejects unknown memberships and propagates Node test failures.
Console design/navigation use a single identical-environment job and retain
the union of syntax, taste and regression checks. Capture, evidence and MCP
jobs keep separate clean runner/authority boundaries and platform matrices;
overlapping tests across distinct lanes are intentional. The broad memory
foundation retains its dependency-installed context and full test discovery.
Use `node scripts/run-ci-suite.mjs --list` to inspect resolved memberships.

## Maintenance

For any future CI change, check the exact base and candidate job/step
coverage, OS and toolchain matrix, isolated service configuration,
negative tests and scope routing. A reused or renamed job must not
lose its assertions. Run actionlint and the CI scope tests. On manual
dispatch the release workflow runs all routed groups.

Workflow registrations left in GitHub's Actions sidebar are not
repository files. Reconcile them after merge, including other active
branches, and disable only genuinely retired workflows. Preserve run
history. Do not delete refs, change the live ruleset, or disable current
checks as part of this source migration.
