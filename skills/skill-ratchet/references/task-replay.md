# Comparing real work across skill revisions

Use for a behavior change with a retained work sample or a known failure.
Pair the same task and acceptance rule across revisions. Preserve at least
one successful control. Historical tasks come from authorized, redacted
work products. Label generated cases and reduced reproductions separately.
An invented transcript or a successful structural validator cannot stand
in for an observed run.

1. Before editing, freeze a JSON plan with a short `owner` and a nonempty
   `tasks` array. Each task carries a unique `id`, `kind` (`historical` or
   `reproduction`), SHA-256 `input` of the retained request or fixture, and
   the observable `expected` outcome. Use short identifier strings for labels.
2. Run the existing owner against both revisions with the same model,
   tools, permissions and inputs. For regressions, include a real failing
   task or its smallest faithful reproduction. Keep reports and inputs
   outside the skill tree, including errors and skipped work. Follow project
   controls for any runtime execution. For an opted-in factory, use the
   `replay` stage and retain both attempts with the same frozen criteria.
3. Save two JSON captures. Each names a full Git `revision`, `conditions`
   (SHA-256 of the fixed environment description), `plan` (SHA-256 of
   UTF-8 `JSON.stringify(parsedPlan)`) and one `results` row per task.
   Each row carries `id`, `observed` outcome, SHA-256 `evidence` of its
   retained record, `duration_ms` and `cost_usd`. Use null for unknown
   measurements and `blocked` for inconclusive observations. Never give
   an unexecuted case the expected outcome.
4. Run `node scripts/replay-comparison.mjs plan.json before.json after.json`
   from this skill. Exit 2 means incomparable, 1 means regressions or
   unresolved expectations and 0 means the candidate matched this sample.
   Inspect the original records and check each input and evidence digest.
   The comparator checks pairing and summaries. It cannot authenticate
   an operator, verify a trace's contents or authorize publication.

Preserve prior controls and add a focused regression before correcting a
new failure. Do not trade a behavior regression for runtime savings. Keep
the mandatory two-model review separate. Route activation measurements
to `references/route-performance.md`.
