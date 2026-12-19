# Iteration records and replay

Read only the sections selected by the [verification contract](verification-contract.md#read-by-applicable-section).

- [Execution provenance when a repeated fix has not landed](#execution-provenance-when-a-repeated-fix-has-not-landed)
- [Autonomous repair-before-handoff for improve-existing](#autonomous-repair-before-handoff-for-improve-existing)
- [Machine-checkable iteration closure (standard/deep modifying work)](#machine-checkable-iteration-closure-standarddeep-modifying-work)
- [Executed gate evidence (standard/deep modifying work)](#executed-gate-evidence-standarddeep-modifying-work)
- [Example partial iteration receipt](#example-partial-iteration-receipt)

## Execution provenance when a repeated fix has not landed

When prior design issues recur despite a claimed successful iteration,
use `references/activation-debug.md` to check the installed skill copy and
host trace before diagnosing the UI result. Distinguish:

- `DISCOVERABLE_MATCH`: equivalent installed files, **not** proven activation;
- observed host skill/reference reads and gate commands with exit status;
- product/browser assertion results and current matched renders.

Hub CI alone cannot certify which skill another agent loaded, or whether
a target app's publish/route behavior was tested. Record missing runtime
evidence as `NOT_VERIFIED`. Do not turn another cosmetic refinement into
a false resolution of a known functional finding.

## Autonomous repair-before-handoff for improve-existing

For authorized modifying `improve-existing` work, follow
`autonomous-repair-loop.md` as the owner of iteration control, evidence
freshness, controller actions, and bounded stopping conditions. In particular,
a valid PARTIAL is not terminal while actionable authorized work remains.
A native final receipt must follow the last source edit (NATIVE_RECEIPT_STALE
otherwise); render/export/test failures remain actionable, not completion.
Reconcile the current candidate before each new proof.

## Machine-checkable iteration closure (standard/deep modifying work)

**Iterative known-issue review:** Before any edit, freeze a separate
`prior-findings.json` from the user's request, previous review/handoff, and
observed incumbent screens. The list defines the authorized in-scope routes,
the user intent (`IMPROVE`, `RESTYLE`, or `SCOPED_COSMETIC`), and all known
findings with stable `id`, `route`, `kind` (`NAVIGATION`, `WORKFLOW`,
`DETAIL`, `VISUAL`, or `OTHER`), `priority` (`HIGH`, `MEDIUM`, `LOW`),
`symptom`, `acceptance`, and pre-edit `evidenceRef`. The after-change
agent must not regenerate this baseline from its own final report. An empty
findings list is valid only when an actual pre-edit inspection found no
known defects; it is not a way to discard earlier findings.

For standard/deep work in a native Codex session with the DWA hooks installed,
register this frozen baseline and the actual project root before edits:

```shell
node SKILL/scripts/codex-design-scope.mjs --mode start --project-root PRODUCT --baseline PRIOR_FINDINGS
```

Use the session, turn, and prompt-revision arguments from the hook when provided. On a
follow-up, re-read the current verification contract and register the scope
as `same`, `expanded`, or `new` (a genuinely separate design task). For added
views, `expanded` requires a fresh baseline containing the old and new routes.
For additional states within an existing route, retain the route and update its
existing state/evidence obligations before verification. On each newly in-scope
view, apply the rendered checklist to the complete working view and record a
concrete observation for each applicable check. An inspection-only
turn can register `inspect` without evidence arguments; it authorizes no edits.
Reuse unchanged evidence only where it still applies. The existing Stop check
requires the bound baseline and project root, not just a newly created proof.
For non-Git native projects, pass the actual project path as `--source-root`
when running the verification gate. Keep the receipt and proof under the
product's `.design-with-ai/` so Stop can find them even if the host does not
expose nested tool results. The exact frozen baseline may stay in the current
workspace outside the product if it is still bound to this scope and its path
does not pass through a linked subdirectory. Build candidates as needed for inspection;
do not call a handoff verified before the gate passes. If host registration is
unavailable, use ordinary verification and disclose that native scope
enforcement was not checked.

For iterative `improve-existing` and other multi-screen modification requests
with known issues, write `requiresPriorBaseline: true` and a `changeSummary`.
Use the baseline and ledger with [the executed gate](#executed-gate-evidence-standarddeep-modifying-work); it already invokes
`verify-iteration-receipt.mjs`. Run the standalone validator only to diagnose
a concrete error, not as a second routine validation.

The baseline is independently matched by ID, route, and acceptance condition.
Missing known findings or routes, unsupported `KEEP_JUSTIFIED` downgrades, and
cosmetic-only work presented as a remedy for unresolved HIGH-priority
`IMPROVE` findings fail the gate. Verified resolution of prior navigation or
workflow defects needs `verification.method: TEST | RUNTIME`; screenshots
alone cannot prove action or route behavior. A strictly requested `RESTYLE`
may proceed while documenting unrelated open issues in a truthful `PARTIAL`
receipt. `TASK_REPAIR` lists addressed known IDs plus implementation/test
evidence; `COSMETIC_ONLY` and `NO_CHANGE` do not claim repaired IDs.
`KEEP_JUSTIFIED` for a prior defect requires a `reassessment` with reason
and new evidence of why the original finding was incorrect or no longer
applies. New findings can be appended to the receipt without rewriting the
frozen baseline.

This check cannot read the user's mind or authenticate its evidence paths.
If the pre-edit review is unavailable, do not invent a baseline or assert
product-wide completion: report that verification is missing and preserve
known concerns in the handoff.

The narrative ledger alone is not a closure gate. After the final render
and relevant functional checks, write the temporary JSON iteration receipt
and use [Executed gate evidence](#executed-gate-evidence-standarddeep-modifying-work).

See [an example partial receipt](#example-partial-iteration-receipt) and
[the receipt tests](../tests/verify-iteration-receipt.test.mjs) for a passing `COMPLETE`
example, matched before/after evidence, `KEEP_JUSTIFIED`, and a full
workflow-semantics check. Each scoped route declares whether workflow
semantics apply; an inapplicable route requires a concrete rationale.
`COMPLETE` requires inspected route coverage, a resolved or justified
finding for every route, matched before/after evidence for resolved changes,
passing functional/render checks, and `PASS` for applicable workflow
semantics. `PASS` workflow semantics requires a product contract, evidence
for phase/filter/count/readiness/action checks, and representative states.
Screen captures alone do not prove filter or action behavior.

An invalid or missing receipt, missing required executed-gate proof, or
failing required command **blocks a complete claim**. A valid `PARTIAL`
receipt is not a pass for unresolved defects. Quick, read-only or narrowly
cosmetic work may use the narrative ledger and truthful evidence labels
unless the request includes a consequential stateful action.

The validator checks structural consistency and contradictory completion
claims. It cannot authenticate screenshot links or test results, replay UI
interactions, or establish actual usability; use real browser/runtime and
product-state evidence for that. Keep the receipt in an authorized scratch
or task artifact rather than committing user-specific screenshots, paths,
or secrets to the skill repository. No new shared storage is required.

## Executed gate evidence (standard/deep modifying work)

Codex users may optionally install a Stop hook to prompt **one** additional
self-verification attempt if this evidence is missing. See
`codex-stop-enforcement.md` only for installation/troubleshooting; the hook
is not enabled by loading this reference and is not a substitute for the
final actual product/behavior review.

The final agent-written receipt is a **claim**, not evidence that its validator
ran. After the receipt and, when applicable, frozen prior-findings baseline
are prepared, run the validator through the Node runner and write a fresh
per-run proof in authorized task/temp storage outside the skill repository:

```shell
node <skill-base-dir>/scripts/run-iteration-gate.mjs --receipt "<iteration-receipt.json>" --baseline "<prior-findings.json>" --ledger "<project/.design-with-ai/findings-ledger.json>" --proof "<new-gate-proof.json>"
node <skill-base-dir>/scripts/run-iteration-gate.mjs --receipt "<iteration-receipt.json>" --baseline "<prior-findings.json>" --ledger "<project/.design-with-ai/findings-ledger.json>" --check-proof "<new-gate-proof.json>"
```

Omit both `--baseline` flags only when an independent pre-edit manifest is
not applicable. An iterative receipt with `requiresPriorBaseline: true`
still fails without its baseline. The runner invokes
`verify-iteration-receipt.mjs` as a real child process (no shell),
and captures its observed exit code, validator verdict, argument vector,
and SHA-256 of the receipt, baseline when present, and validator script.
An existing proof file cannot be overwritten. The checker compares the
recorded hashes to current inputs. It exits nonzero unless the proof is
current and the validator produced a valid `COMPLETE` verdict.

**Required complete handoff:** exact runner command, observed exit code,
proof path, receipt path, baseline path or `not applicable`, and
`--check-proof` result. A screenshot, narrative assertion, green Hub CI,
or hand-authored `Gate: PASS` cannot replace this evidence. If execution
or checking is missing or fails, report `PARTIAL` or `NOT_VERIFIED` and
carry unresolved finding IDs forward. A valid `PARTIAL` receipt remains
partial even when the validator exits zero.

The proof is **not a signed attestation**. A malicious actor can forge
JSON; the shared skill also cannot force a separate host to invoke it.
Project CI checking this evidence or an independently recorded host tool
trace provides stronger enforcement. Runtime browser/product checks
remain separate and mandatory where applicable.

## Example partial iteration receipt

The minimal structure is:

```json
{
  "schemaVersion": 1,
  "requiresPriorBaseline": true,
  "changeSummary": {
    "kind": "NO_CHANGE",
    "addressedFindingIds": [],
    "rationale": "Awaiting behavioral verification; no cosmetic substitution"
  },
  "scope": [{
    "route": "/jobs",
    "task": "Inspect and publish a completed video",
    "coverage": "INSPECTED",
    "semantics": {
      "applicable": true,
      "verdict": "NOT_VERIFIED",
      "reason": "Publish handler and authorization state not yet exercised"
    }
  }],
  "findings": [{
    "id": "UX-01",
    "route": "/jobs",
    "symptom": "QA passed looks equivalent to publish-ready",
    "acceptance": "Blocked publication visibly explains missing authorization",
    "decision": "Verify and repair the publish affordance",
    "disposition": "UNVERIFIED",
    "reason": "No runtime evidence for the handler"
  }],
  "openCarryover": ["UX-01"],
  "iterationVerdict": "PARTIAL",
  "verdictReason": "Authorization-dependent interaction is not verified"
}
```
