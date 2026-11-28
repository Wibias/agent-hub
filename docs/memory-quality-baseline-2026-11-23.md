# Memory Quality Baseline — 2026-11-23

This baseline records what is currently measured for the normal local Memory MVP. It separates deterministic fixtures, real provider runs and unvalidated assumptions. It is not a claim of production accuracy.

## Scope

- Repository: `Wibias/agent-hub`
- Host: Windows 11 x64, Node.js 24
- Base revision before the atomic-capture changes: `2017c6e9b927e6da847d1bcd63521c3e548ce4e8`
- No protected-approval or Reference-Graph production claim is included.

## 1. Atomic extraction shadow

Command:

~~~text
node scripts/eval-memory-atomic-shadow.mjs
~~~

Dataset: `memory-engine/memory-atomic-shadow-fixtures.mjs`

| Metric | Value | Denominator / definition |
|---|---:|---|
| Fixtures | 22 | Hand-labeled synthetic messages |
| Expected review suggestions | 8 | Fixture labels |
| Actual review suggestions | 8 | Deterministic extractor output |
| Matched | 8 | Same fragment and disposition |
| Missed | 0 | Expected but absent |
| False positives | 0 | Present but not expected |
| Precision on fixtures | 1.0 | 8 / 8 |
| Recall on fixtures | 1.0 | 8 / 8 |
| Old baseline whole-prompt captures | 5 | Of 22 fixtures |

Limits:

- **Synthetic only.** These fixtures are not representative of production messages.
- The metric measures deterministic review-proposal coverage, not model judgment or promotion correctness.
- Status: `PROVISIONAL`, `NOT HUMAN-VALIDATED`.

## 2. Deterministic lifecycle smoke

Command:

~~~text
node scripts/eval-memory-end-to-end-smoke.mjs
~~~

The deterministic mode uses explicit fixture judges, not a model.

| Check | Result |
|---|---:|
| Lifecycle checks | 50 / 50 |
| Promoted candidates | 5 |
| Needs confirmation | 1 |
| Ignored | 1 |
| Kept for review | 1 |
| Superseded | 1 |
| Update | 1 |
| Conflict | 1 |

This verifies transaction and lifecycle mechanics. It does **not** measure real model precision.

## 3. Real provider runs

The isolated judge now copies only model-routing keys from the source Codex config. It uses the configured local `opencode-go` route and no longer falls back to the exhausted default provider.

Observed real results:

- Durable candidate: importance `promote`, relation `unrelated`, Claim created, zero failures.
- Contradiction: importance `promote`, relation `contradict`, new Claim created, one open conflict persisted, no winner chosen.
- Update: importance `promote`, relation `update`, old Claim superseded, new Claim active, lifecycle event persisted.

Full provider smoke:

- Run 1 stopped at `contradict.promoted` with the candidate still `pending`.
- Run 2 stopped at `same.superseded_candidate` with `needs_confirmation`.
- The isolated contradiction and update reruns passed the same stages.

Interpretation: the pipeline is functional; the model is conservative and nondeterministic on near-duplicate and contradiction cases. Do not convert these runs into an aggregate quality score. Status: `PROVISIONAL`, `NOT HUMAN-VALIDATED`.

## 4. Retrieval

Real query: "Which operating systems does the assistant host support?"

| Metric | Value |
|---|---:|
| Retrieval mode | hybrid |
| Fallback | none |
| Retrieved | 1 |
| Retained | 1 |
| Selected | 1 |
| Semantic rank | 1 |
| Similarity | 0.7798897848319597 |

Negative query "zzz": 0 retrieved. An unapproved project was denied with `project_not_approved`. Branch isolation was tested with a separate branch in a temporary database.

This is a small real acceptance sample, not a Precision@K/Recall@K benchmark. Status: `PROVISIONAL`.

## 5. Graph and dashboard

Graph fixture through the real HTTP route:

| Item | Value |
|---|---:|
| Nodes | 3 |
| Edges | 2 |
| Edge types | `conflicts_with`, `supersedes` |
| Claim states | `active`, `active`, `superseded` |

Live dashboard:

- 12 registered projects
- AgentHub: 2 branches, 2 active Claims
- Semantic embedding coverage for the inspected scope: 100%
- Pending candidate: 1 legacy 21,977-character record
- Historical pipeline run: `partial` from the earlier quota failure

Embedding coverage is not memory accuracy. It only means every inspected Claim has an embedding.

## 6. Atomic capture integration

The productive capture path now:

1. Sends prompts above 4,000 characters through the deterministic atomic extractor.
2. Accepts at most 5 suggestions per prompt.
3. Stores the full prompt as parent Evidence.
4. Stores each verbatim fragment as derived Evidence with `parent_evidence_id`, `span_start`, `span_end`, source hash and fragment hash.
5. Creates one ordinary Candidate per fragment, with the existing authority, fingerprint, judge, promotion and lifecycle rules.

Verified cases:

- Long prompt with no durable information: no Evidence, no Candidate.
- Long prompt with one durable statement: one exact span and one Candidate.
- Long prompt with independent statements at start, middle and end: separate Candidates.
- Contradictory or similar statements: separate Candidates; no automatic merge.
- Quoted injection: rejected.
- Prompt above the 20,000-character source bound: rejected.
- Duplicate fragment: no second Candidate.
- Prompt above 24 sentences but below 200 segments: extraction still works.
- Exact source invariant: `parent.slice(start, end) === candidate.proposed_value`.

Limits:

- The extractor is deterministic and cue-based; it is not a semantic model extraction.
- It rejects sources above 20,000 characters and more than 200 segments.
- It caps capture at 5 suggestions.
- Human review and the existing judge remain required.
- The 21,977-character legacy Candidate predates this path and remains non-actionable.

## 7. Human validation status

No independent human ground-truth review has been completed for this baseline. Therefore:

- All quality numbers above are `PROVISIONAL`.
- No accuracy, F1 or retrieval benchmark is reported as human-validated.
- The protected approval lane is unchanged and remains `NO-GO`.

## 8. Repetition commands

~~~text
node --test tests/memory-engine/memory-candidates.test.mjs
node --test tests/memory-engine/memory-atomic-candidate-shadow.test.mjs
node scripts/eval-memory-atomic-shadow.mjs
node scripts/eval-memory-end-to-end-smoke.mjs
node --test tests/memory-engine/codex-hybrid-recall.test.mjs
~~~

The provider smoke requires the configured local Codex provider and a disposable database.

## 9. Human review packet (2026-11-27)

`docs/memory-quality-review-2026-11-27.json` contains 20 synthetic review cases across capture, importance, dedupe, update, conflict, agent provenance and retrieval. It contains no production memory text. The packet is intentionally marked `humanValidated: false`; until a human reviews it, no score derived from these cases is human-validated.


## 10. Short capture development corpus (2026-11-28)

The public synthetic corpus `tests/memory-engine/fixtures/short-capture-v1.json` contains 24 German and English cases. Run `node scripts/eval-memory-short-capture.mjs` to compare exact candidate spans against its aspirational labels.

- Original whole-prompt classifier: 12/24 exact.
- Atomic shadow alone: 12/24 exact.
- Shadow-first fallback: 13/24 exact.
- Short capture planner with existing fallback: 22/24 exact.

The two remaining deviations are transient single statements intentionally admitted to the existing importance-review lane. Their expected importance is ignore; a real model verdict was not yet measured at this development stage (see the later isolated importance check). The actual hook integration test checks all 24 cases against the two-stage capture contract, validates verbatim source spans, and verifies zero promoted claims before judgment. Context-dependent or unrecognized fragments retain the original whole-prompt handling. Independent statement types are preserved for fingerprint deduplication.

These are development cases, not an independent holdout or production precision estimate. No live memory data was used. The ordinary long-prompt extraction algorithm and protected-write behavior are unchanged. Later review adds the explicit-command exclusion described below. No provider or human validation was claimed at this stage.


### Additional development holdout and isolated importance check

The separate synthetic holdout `tests/memory-engine/fixtures/short-capture-holdout-v1.json` was fixed before the next code change (Git blob e8c320b8c5d0dc6376638310d23c5f4ea0bd2229). The original whole-prompt classifier matched 12/24, the improved planner before the two German follow-up repairs matched 22/24, and the repaired planner matched 24/24. The latter was also verified via the actual Codex hook. The two repairs addressed German question and polite imperative follow-up forms. Since the holdout was used for repairs, it is now a development regression set, not independent validation.

The development and former holdout corpora together yield 46/48 exact desired capture results; the two remaining transient single statements enter the ordinary importance-review lane. A single isolated real Codex importance-v2 run (`node scripts/eval-memory-short-importance.mjs`, default configured model routing, low reasoning effort) returned ignore with high confidence for both. No production data or hooks were inherited; the judge used an empty workspace and copied authentication/model routing. Two successful model calls do not establish general model precision.

The unchanged 25-case relevance benchmark is supplemented by 14 synthetic German/English relevance cases in `tests/memory-engine/fixtures/recall-relevance-benchmark-v2-supplement.json`. These cover paraphrases across languages, multiple relevant claims, distractors, unrelated queries and a current-query override. The fixture-oracle test validates the evaluator contract, not model accuracy. A separate deterministic temporal-filter test verifies exclusion of superseded, stale, expired and future claims and retention of the conflict between two still-current claims. Relevance selection is distinct from candidate retrieval; no hybrid retrieval improvement is inferred from the selector benchmark alone.


Real provider relevance supplement result (one run; default configured Codex model routing, low reasoning effort, 20 s timeout): 14/14 calls completed, TP=10, FP=3, FN=0, precision=10/13 (76.92%), recall=10/10 (100%), exact selection=11/14 (78.57%), negative false-positive rate=1/6 (16.67%), mean selector duration=4727.71 ms. The existing enablement gate failed precision, exact selection rate and negative false-positive rate. The three extra selections were local SQLite context for the server migration question and multi-part server migration question, and CSV default context despite an explicit current XLSX override. Do not enable or retune production recall on this evidence. This is one synthetic selector-only run, not a retrieval or production accuracy estimate.

Regression verification: 126/126 tests passed, zero failures or skipped tests. No protected Memory behavior or production database changed.


## Recall relevance policy v2 (2026-11-28)

The policy now requires direct utility for a requested fact or material qualifier/conflict, rejects unrelated environment/component comparisons, and excludes an overridden default when the current query already supplies the fact. The policy version is recall-relevance-v2. The existing enablement gate and feature defaults are unchanged.

On the unchanged 14-case supplement, the isolated provider run (default configured model route, low reasoning effort, 20 s timeout) completed 14/14 calls: TP=10, FP=0, FN=0, precision=1, recall=1, exact selection=1, negative false-positive rate=0, mean selector duration=4613.5 ms. All previously observed extra selections disappeared. The enablement gate passes on this corpus. Since this corpus informed the rule changes, this is a development-set result, not independent validation.

Expanded regression: 192/192 tests passed, zero failures or skips. The prompt contract test was observed failing before the rule change and passing afterward; it verifies the prompt contract, not model semantics. No production flag or database was changed.


The original unchanged 25-case relevance benchmark also completed successfully using v2 (same default model route, low reasoning effort, 20 s timeout): TP=25, FP=0, FN=0, precision=1, recall=1, exact selection=1, negative false-positive rate=0, mean selector duration=4557.12 ms, enablement gate PASS. Across both separate runs: 39/39 exact selections, 35 true-positive selections, 0 false positives, 0 false negatives, 11/11 negative cases correct, and no failed model calls. These are finite synthetic relevance-selector evaluations, not proof of general production recall quality or retrieval coverage. The original benchmark was not used to tune v2 in this iteration, but is an existing known benchmark rather than a newly blinded holdout. No automatic enablement is authorized by these results alone.


### Final local code and security review (2026-11-28)

The review found and repaired loss of later uncertainty/qualifiers during short-prompt splitting, silent truncation of more than five independently captured short statements, a sensitive-URL fallback, and reinterpretation of disabled explicit Memory commands by automatic capture. The existing five-candidate cap is shared; short plans that exceed it fall back intact. Explicit command attempts and management prefixes are excluded from ordinary candidate capture, including the long-prompt path. This does not enable or alter explicit/protected writes. Additional tests verify exact source spans, SHA-256 hashes, direct-user evidence authority, quote handling, zero promoted claims, and no candidate/evidence capture for the tested sensitive and disabled-command inputs.

Both frozen capture corpora retain 22/24 and 24/24 exact desired capture results respectively. The two temporary statements were already checked by the isolated Importance Judge. The earlier 39/39 relevance result applies to the unchanged recall-relevance-v2 prompt; no retrieval or production-quality claim is made. The final focused Windows x64 regression ran 36 test files: 255/255 passed, zero failures or skips, exit 0. The checked remote main and isolated worktree base were both edee44813b8ef62f5e0f6b5969d9b82ae0a48498. No live database, installed hooks, or protected authority configuration changed. Independent human validation and final PR-head CI/publication gates remain outstanding.
