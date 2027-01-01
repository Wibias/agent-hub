# Local software factory

Use this route only when a project opts in. The manager's workflow artifacts retain owners and decisions. The factory stores the evidence for each commit. GitHub Delivery owns publication. These commands neither start agents nor grant delivery authority.

## Before editing

Have the acceptance owner describe the task independently of the proposed solution. Use a private JSON request with `repository`, `objective`, `author`, `implementer`, and `criteria`. Each criterion names a `feature`, check `id`, observable `action` and `expected` outcome. Capture expected failures as well as successes where relevant. Tell the operator if you are retrofitting a check after implementation.

The project owns `verification/factory.json`. Version 1 declares the repository, surface, project verifier path, feature-to-check map, path-prefix rules, explicit exemptions, conservative fallback, quality checks and rollback recommendation. Use the existing quality contract. See the streamer-content pilot for a complete policy. Treat changes to this file, the driver, tests and underlying commands as review surfaces. Never execute an untrusted checkout or use project-provided evidence paths.

From the project directory, point to a trusted Hub checkout. The installed Delivery version must provide `scripts/lib/runtime-gate.mjs`. During a local upstream evaluation, append `--delivery-root <trusted-checkout>` to every command. This explicit choice leaves the managed Hub distribution untouched.

```powershell
$factory = Join-Path $hub 'scripts/software-factory.mjs'
$ticket = node $factory intake --request $request --base origin/main | ConvertFrom-Json
node $factory plan --id $ticket.id
node $factory run --id $ticket.id
```

Intake binds a clean starting commit, base, approved policy and request to a digest. Bootstrap a new policy with `--policy <independently-reviewed-file>`. Implement and commit with user authority between intake and plan. Plan reads both committed policies and both names of a rename. The highest applicable risk wins. Explicit acceptance remains required even if paths were exempt. Map uncovered product behavior first. Generic smoke checks cannot substantiate a different feature.

## Execute and review

Run only on trusted local code after the host's resource check. The project controls isolated runtime setup, time limits and cleanup. The coordinator runs the declared commands, validates the portable verifier, drives one batch, confirms cleanup and validates each receipt. Existing CI, specialist reviews for sensitive changes, and human decisions still apply. A critical risk requires explicit human review before external action.

A successful execution waits in `awaiting-review` with exit 2. Give a fresh independent reviewer only the immutable QA brief, exact commit, verifier and feature references, observation paths and required format. Do not forward the implementation transcript or self-assessment. Check the actual outcome against each expectation. Reject unsupported claims. If the task requires an independent live repeat, use a separate isolated replay. One reviewer identity string cannot prove independence. Use separate workers and retain provenance.

The reviewer writes a separate decision JSON with `reviewer`, `head_sha`, `stage`, `run_id`, `brief_sha256`, `result`, and one item per expected check in `checks`. Each positive item includes `feature`, `id`, `result` and an observed outcome in `observed`. Report a `reason` on fail or blocked. Never ask the implementation worker to fill in missing evidence.

```powershell
node $factory review --id $ticket.id --decision $decision
node $factory status --id $ticket.id
node $factory metrics
```

Only `verified` with result `pass` after review is a positive decision. Recheck before delivery. A new run immediately invalidates the previous result. Logs and receipts live below the worktree's Git path `factory-evidence`. Use `GD_RUNTIME_EVIDENCE_ROOT` only for a trusted private location outside the candidate tree. Keep it consistent across Hub and Delivery. A digest detects drift. Local evidence assumes a trusted operator.

## Recovery, integration and replay

A failing observation returns 1. Incomplete proof returns 2. Preserve the failing case, fix its owner, repeat plan and run on the new commit, and obtain fresh QA. Allow at most two retries on the same intake, stage and commit. Investigate before starting a replacement intake. A concurrent operation holds an exclusive directory. If interrupted, inspect the owner, stack and retained logs before any manual lock recovery. Never assume a stopped coordinator proves cleanup.

After integration, repeat plan, run, review and status with `--stage staging --integration-ref <local-ref>` at the exact integrated HEAD. For a separate integration commit, supply `--candidate <approved-sha>` throughout. Share the trusted evidence root across worktrees. The prior candidate must be verified for the same intake and be an ancestor or have an identical tree. Replacing the approval invalidates the rehearsal. This rehearses the commit locally in isolation. Record actual deployment evidence separately if authorized. On failure inspect `recovery.json`, hold rollout and seek approval for a real revert. Never run rollback automatically.

To replay a captured task in a disposable trusted checkout, use its frozen request with `--stage replay`. Compare the first failing observation and final evidence. A replay cannot satisfy the candidate gate. Metrics report recorded outcomes, first failures, duration, retries and per-check results. Historical counts never substitute for current status. Cost stays unknown where no meter exists.
