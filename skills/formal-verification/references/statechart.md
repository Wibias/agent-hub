# Statechart mode

Use this mode when formal verification needs to make a TLA+/TLC state machine readable or show a concrete checker failure as a path through states. `formal-verification` owns the proof claim and final verdict. A chart is interpretation evidence, not proof by itself.

The vendored compiler consumes a TLA+ specification and configuration, checks them with TLC, then produces a report and, when the graph fits the chart budget, a Mermaid statechart. The November 30 candidate additionally supports Lean 4 proof interpretation; do not use that path as fresh proof evidence until its runtime is qualified. The old `from-chart`, `--against`, and `--fixed` interfaces were removed upstream and are not downstream capabilities.

## Run the compiler

From the formal-verification skill root, use the vendored launcher on POSIX systems:

```text
statechart/scripts/statechart SPEC.tla [--config FILE] [--view FILE] [--out DIR]
```

The launcher selects a TypeScript-capable runtime. On systems without a POSIX shell, invoke `statechart/scripts/statechart.ts` directly with a supported Node runtime. The vendored upstream requires Node 22.18 to 22.x, Node 23.6 or later, Bun 1.1.5 or later, or Deno 2.0 or later.

Use `--config` when the configuration is not the default beside the spec. Use `--out` for a fresh scratch or project-owned output directory. On Windows choose a previously nonexistent path; do not pre-create even an empty directory. Use `--view` for the reader-facing presentation layer.

## Model and rules

Write each agreed safety rule as an `INVARIANT`; preserve relevant `PROPERTY` rules already owned by the verification. Never weaken a rule merely to make the checker pass. Keep constants and constraints small enough that the explored state space is meaningful and bounded, and disclose those bounds in the project-local verification record.

Write `Next` as a disjunction of named actions so TLC can report meaningful action names. When the model describes implementation code, bind modeled state and actions to code a reviewer can open and make each model action correspond to one indivisible implementation step.

Statechart also checks deadlock behavior. A legitimate terminal state still looks like a deadlock unless the model explicitly represents the intended terminal behavior. Do not suppress a deadlock finding without explaining why the model makes the state terminal.

## Reader-facing view

The optional view module is where judgment about presentation belongs. It can label states with `state(vars)`, label transitions with `step(action, from, to)`, group states into phases with `group(vars)`, assign group colors, and provide a title.

Use words the reader can observe or care about, not raw TLA+ variable or action names. A flat string label creates one state; arrays can represent parent states; objects can represent parallel regions. If a hidden value materially changes behavior, split or label the state so the chart does not conceal the distinction.

Keep charts small enough to read. Upstream targets roughly 20 arrows or fewer for a useful overview. A view may omit unimportant steps only when every retained chart state remains reachable, at least one outgoing transition remains for a model state that can move, and an entire visual arrow is hidden consistently rather than only some of its underlying transitions.

## Interpret results

For every TLA+/TLC handoff, use Statechart as an interpretation layer before reporting the result when a state-machine view materially helps.

When a rule breaks, surface the shortest readable path reported for that rule. Preserve qualified TLA+ action names such as `C!Up`; the current upstream snapshot includes the fix that prevents those names from being truncated in PROPERTY traces.

When the explored graph is within the compiler's chart budget, `chart.mmd` shows the reachable state-machine view and marks states that break or may break rules. Above the current 500-state chart budget, the compiler still checks the model and reports bug paths, but it may emit only the paths needed for failures or no chart for a passing run. Never invent an overview that the compiler did not produce.

The durable textual evidence is the generated report plus TLC output. Depending on the result, useful files include `report.md`, `chart.mmd`, `tlc.out`, and per-rule `tlc-RULE.out` files. Retain them when they materially support the project-local verification record.

## Evidence boundary

A TLC counterexample is evidence about the model. When the model describes implementation code, replay each reported bug path against the current implementation before calling it a product bug. Drive feasible entry points and map one model action to one real implementation step. If the path does not occur in the code, treat that as model drift or a modeling error until evidence shows otherwise.

For a design model with no implementation yet, the result establishes only what was checked about that design model. Do not upgrade it into a claim about future code.

A Java, TLC, `mise`, runtime, renderer, or bootstrap failure is a tooling failure. It is never a PASS or FAIL property verdict. Likewise, a chart is presentation and interpretation evidence; `formal-verification` remains responsible for the proof scope, assumptions, code binding, and final status.

## Bootstrap and rendering

TLC and Java may be supplied by the environment. Otherwise the vendored compiler can use `mise` to bootstrap its toolchain on first use, which requires network access. Do not hide that download or present successful bootstrap as verification evidence.

For an image, render the generated Mermaid with the vendored upstream guidance in `statechart/references/render.md`. Pele rendering is presentation only. A render failure does not change the model-check verdict, and the Mermaid text remains usable evidence.

The project-local formal-verification artifact defined in `project-contract.md` remains the durable owner of the property, harm, covered code, command, bounds, assumptions, sync commit, failure-sensitivity evidence, and outcome.

## Lean 4 candidate boundary

For fresh Lean interpretation use the AgentHub-owned `node scripts/statechart-lean.mjs FILE.lean THEOREM [--view FILE] [--tactics] [--out DIR]` entrypoint from the skill root. The raw vendored entrypoint is not a fresh-proof authority: it can emit a clean replay report even when the requested source is absent. The guarded entrypoint rejects replay/custom-extractor variables and requires an explicit existing toolchain and source. It is not a sandbox or a cryptographic toolchain attestation. Use Node on native Windows and an explicitly approved, checksum-verified Lean v4.34.1 toolchain via `LEAN_SYSROOT`; the vendored automatic bootstrap has no Windows asset pin. Never auto-install or execute untrusted package code: Lean elaboration, Lake setup and executable view modules can run code, and Lake can write package artifacts. Use reviewed inputs and a fresh, previously nonexistent scratch output path (do not pre-create it). The guarded Lean entrypoint refuses existing paths without deleting them, including empty directories; the raw upstream Windows rename into an existing empty directory fails with EPERM, including the older TLC path.

Require both `STATECHART_LEAN_REPLAY` and `STATECHART_LEAN_EXTRACT_CMD` to be absent for any fresh proof claim. Their output is test or replay evidence only. Report the exact toolchain, source identity, theorem and independent Lean build/axiom evidence. Exit 0 is a clean compiler audit, not proof of the implementation; exit 1 is an audit finding; exit 2 is a tooling failure or unsupported input. Preserve report.md, facts.json, lemmas.mmd and proof.mmd when present. Never claim an absent chart exists or hide an unproved dependency.
