# Design Reference Intelligence Library

Curated, reusable design evidence for design-with-ai. The committed library
contains structured observations and source links, not mirrored third-party
screenshots.

## Commands

Run these commands from this directory:

    node .\\scripts\\validate.mjs
    node .\\scripts\\validate.mjs --cache-root "$env:USERPROFILE\\.agents\\.cache\\design-references"
    node .\\scripts\\validate.mjs --production
    node .\\scripts\\build-index.mjs
    node .\\scripts\\query.mjs --profile deep --surface operator-control --job "launch or resume a stream tool" --platform web-responsive --dimensions ia,visual-world,responsive
    node .\\scripts\\freshness-report.mjs --offline
    node .\\scripts\\cache-cleanup.mjs --days 180
    node .\\scripts\\new-record.mjs --surface public-home --stratum direct-domain
    node .\\scripts\\review-batch.mjs --input .\\data\\wave-a.jsonl --review-log .\\reviews\\wave-a.jsonl --output .\\data\\wave-a.reviewed.jsonl
    node .\\scripts\\review-patterns.mjs --input .\\patterns\\candidates.jsonl --review-log .\\reviews\\patterns.jsonl --output .\\patterns\\reviewed.jsonl
    node .\\scripts\\revalidate-batch.mjs --plan --review-log .\\reviews\\p4-wave-01.jsonl
    node .\\scripts\\revalidate-batch.mjs --apply --review-log .\\reviews\\p4-wave-01.jsonl

All scripts use Node.js built-ins only.

## Decision-specific evidence (supplemental local query)

Keep the existing profile query and Reference Graph runtime/authorization
unchanged. For an unresolved MEDIUM/HIGH design problem, additionally run:

    node scripts/query-decisions.mjs --topic containment --state any --surface library-launcher --platform web-responsive --constraints "Compare predictable rows with grouped cards"

Topics: containment, hierarchy-reveal, controls, asset-identity,
motif-distribution, states, responsive, motion, spatial-camera,
semantic-reuse, accessibility, performance. Use the actual reference state
when known, or any for exploratory retrieval; the latter does not prove
a match to the task's state. Context platforms include native-desktop,
interactive-3d, spatial-xr and platform-independent as well as the existing
web/mobile targets. These describe the application of the decision, not
a change to the legacy production platform taxonomy.

Optional decisionEntries in a reference record have stable local IDs,
topic, polarity POSITIVE/NEGATIVE/MIXED, state from flowStates,
contextPlatform, observation, mechanism, appliesWhen, avoidWhen and
evidenceSection. Full IDs are record ID plus decision ID. Keep the existing
strengths/weaknesses/transferableDecisions, evidenceClass, source and rights
fields. A negative decision is a counterexample, not an instruction to copy
its treatment. Mixed evidence is a conditional tradeoff. An exact declared
topic/state/platform/surface match is still only a lead; constraints are
lexically ranked, not semantically proved. Cross-context matches are
transfer hypotheses and do not fill exact decision coverage. Existing
reviewed pattern worksWhen/failsWhen and eligible linked references are
returned as contextual leads, never recast as observed product defects.
Only explicitly typed positive and negative/mixed reviewed decisions fill
the supplemental coverage. Exit 2 reports missing decision coverage;
exit 1 reports tooling/invalid-input failure. This does not replace the
normal profile sample, quotas or visual-reference minimums.

For quick practical exploration, use `--resources-only`. Leave `--topic` out
if you know the creative intent but not the relevant family of tools:

    node scripts/query-decisions.mjs --resources-only --surface operator-control --platform interactive-3d --constraints "Materialfamilien, Lichtstimmung und Objektidentität"

This lexical lookup matches authoring tags across topics. A single shared word
or tag fragment may return no leads. For missing or off-target suggestions,
follow a direct study link or rephrase the constraint around the mechanism.
These optional leads neither load evidence batches nor prove decision coverage.
Specify a topic to narrow it. The combined `--resources` continues to attach
leads without changing eligibility or the coverage-gap exit status of the
evidence query. Use `--evidence-only` for the same decision evidence and exit
status without automatic technical leads. The [runnable studies](examples/spatial/README.md) are starting
points for adapting a mechanism, not design templates or verified references.

Candidate batch: candidates/2026-12-02-experience-decisions.jsonl contains
nine source-text inspections and 21 candidate decisions. It is intentionally
outside data/ and excluded from production selection, generated indexes and
Graph ingestion. A second reviewer must verify each decision, source,
context, limitations and rights before review-batch approval; typed records
require decisionsChecked: true for approval and revalidation confirmation.
No candidate carries visual-verified. Actual visual inspection is still
needed for appearance claims. Current candidate source/platform context is
explicitly separated from the legacy source platform. Do not publish a
desktop/XR record with misleading legacy classification. Qualify new
metadata and appropriate platform representation against Graph projection,
public output and production policy before admitting it to data/.
No production record, Graph activation or existing reviewed pattern was
changed by this initial decision-query increment.

Reviewed decision-only shards under `decisions/` use the same record schema,
independent `review-batch.mjs` workflow, freshness and duplicate checks.
Write approved decision-only output there rather than adding to the fixed
600-record `data/` profile corpus. Only the supplemental decision query reads
these shards for selection; profile quotas, generated profile indexes and
Reference Graph do not include them. Use the existing freshness report and
revalidation command for either type of reviewed record.

See [spatial decision context](patterns/spatial-decision-examples.md) for
source-level research contrasts and limitations outside the profile corpus.

## Storage contract

- Records are split into JSONL shards under data/.
- index.json and INDEX.md are generated and committed.
- Screenshots live below USERPROFILE/.agents/.cache/design-references/<record-id>/.
- Cache folders contain manifest.json, optional originals, and previews.
- Cache cleanup is dry-run by default. `approved-comparison` manifests are
  retained; only an explicit `--apply` removes expired cache directories.
- The cache is local, gitignored, never bulk-loaded into model context, and may
  only contain captures allowed by the record's rights decision.
- Directory pages, search results, pricing pages, and vendor corpus claims do
  not qualify as references.

## Review contract

Records enter as candidate. A different reviewer verifies the underlying
source, observations, evidence class, rights decision, and duplicate status.
Only reviewed, non-stale records are eligible for normal task selection.
Stale and archived records remain as provenance and are never silently deleted.
Queries append only selected record IDs and coarse request metadata to the local,
gitignored cache so quarterly maintenance can include frequently used records.

P4 separates revalidation from original review authority. A `confirm` decision
may advance `lastVerifiedAt` and update access state only after the verifier has
explicitly checked the source, the referenced analysis, and the rights decision.
It does **not** change `reviewedAt` or `reviewedBy`. A link-health HTTP success is
triage/maintenance evidence only and cannot make a record fresh by itself.

## P4 maintenance and revalidation

P4 freezes the full stale maintainable population independently of the shadow
benchmark. The queue must be benchmark-independent: case membership and expected
retrieval results never decide which records are refreshed.

From the repository root, inspect the deterministic full stale maintainable
queue before any review work:

    node reference-graph/cli/plan-revalidation.mjs --now 2026-10-23 --wave-size 50

A revalidation decision is explicit evidence. It must include a stable record ID,
`verifiedAt`, verifier identity, `sourceChecked: true`, `analysisChecked: true`,
`rightsChecked: true`, an access status, a substantive note, and one verdict:
`confirm`, `stale`, or `archive`.

Use `revalidate-batch.mjs --plan` before `--apply`. Confirmed records retain their
existing review authority while advancing verification freshness; stale/archive
outcomes remove records from normal selection without deleting provenance.
Incomplete waves stay incomplete. Do not extend TTLs, mass-rewrite timestamps, or
stop after only the references used by a benchmark happen to become fresh.

## Maintenance

- Monthly: run the health report with live links and use link health for triage
  and maintenance planning only; it is not a revalidation decision.
- P4/full refresh: process the entire stale maintainable population in the frozen,
  benchmark-independent deterministic waves until every target has a terminal
  decision or record the run as incomplete.
- Quarterly: generate a queue covering at least 15 percent of the oldest,
  most-used, or highest-risk records for ongoing post-P4 maintenance.
- Task time: revalidate stale or decision-critical records and return new
  discoveries as candidates.
