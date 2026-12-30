# Codex memory pilot on Windows

## Desktop rollout

The installed Node hooks can read `%LOCALAPPDATA%\agent-hub\desktop-memory.json` when running with `--ignore-memory-env`. This is a per-user setting shared with other Codex clients that invoke those hooks. Missing settings or phase 0 retain the installed flags. Phases 1 to 4 are cumulative. The exact non-Git folder named by `agentHubWorkspace` uses the Hub checkout for project identity. Subdirectories retain ordinary discovery. Marrow independently checks the original directory against its approved AgentHub roots. Desktop-generated next-message requests are filtered before buffering or recall.

1. The user-level scheduled task `AgentHub-Memory-Stop` runs `node scripts/drain-memory-stops.mjs --watch` at sign-in. Set `queueReceipt` to true in the rollout settings and preview `node scripts/install-codex-passive-memory-hooks.mjs --queue-receipt`. Adding `--apply` backs up the hooks file and appends a synchronous Stop companion without moving existing hooks. In Codex review and trust only the new **Queueing project memory** command ending in `--queue-receipt`. Keep **Extracting durable project memory** enabled. Verify both are trusted with the Desktop app-server before relying on the receipt. The two paths enqueue the same unique job. With a missing or stale heartbeat the asynchronous path also starts a one-shot drain. Use the companion installer for subsequent updates. The standalone `--durable-stop` installer replaces the pair.
2. Warm Git resolution and isolated relevance evaluation are enabled for regular recall.
3. Exact decision reuse suppresses speculative judge startup while keeping Git resolution.
4. History pointers are restricted to AgentHub. The independent `calibratedShadow` setting requires existing relevance and replay flags. Inspect live comparisons with `node scripts/eval-recall-conservative.mjs`. No local prediction authorizes a selection.

To roll back, set phase to 0 and calibratedShadow to false. Let pending jobs finish and inspect review jobs before stopping the task. Disable its logon trigger if retiring the worker. Keep the queue and decision files with their database when reviewing backups or restores.

Desktop verification on the local changes over `ced7c1f360d79ab2adc57407e0144815c1ab40cc` used the installed Desktop app-server and normal turns. The same platform question selected one item and returned Windows x64 twice. Selector time fell from 7216 ms to 1 ms. The history test returned Marrow after empty primary selection. These checks do not establish an overall latency distribution or lossless processing during forced termination.

### Stop receipt verification

On the same base revision, an isolated Desktop app-server left a committed job when terminated immediately at turn completion. With both paths active, a 1400 ms queue lock delayed completion until the lock was released and only one job ran. A separate fault injection terminated the receipt process just before the insert and the asynchronous path recovered the job once. These tests use disposable homes. They cannot establish production hook trust. A host crash before either insert, prolonged storage failure or simultaneous failure of both hooks can still prevent capture.

## Phase 5 shadow calibration

The v2 shadow policy defers lexical matches and requires complete semantic ranks in strictly decreasing similarity order. Five earlier false negatives had a first-place lexical match. The sixth had inconsistent semantic order. On the 105 cases used to refine the rule, v2 proposed 10 negatives with zero missed selections. This is development evidence only.

Run `node scripts/eval-recall-conservative.mjs --report` for offline recalibration. The command compares 11 ceilings using earlier policy versions, then checks the proposal separately against v2 observations. The aggregate output is written to `%LOCALAPPDATA%\agent-hub\shadow-replay\calibration-report.json`. Exit code 2 requests review for a live or simulated miss. A collect status gives no release approval. The report never changes selection settings.

The local Windows task `AgentHub-Memory-Calibration` runs this command four times daily under the signed-in user. Missed runs can catch up when available. It does not wake the machine. Use `Get-ScheduledTaskInfo -TaskName AgentHub-Memory-Calibration` to check the last result and next run. Check the report timestamp as well because a failed read leaves the last valid report in place. To pause reporting independently of recall and Stop processing, run `Disable-ScheduledTask -TaskName AgentHub-Memory-Calibration`. Resume with `Enable-ScheduledTask -TaskName AgentHub-Memory-Calibration`.

Desktop verification on local changes over `ced7c1f360d79ab2adc57407e0144815c1ab40cc` exercised five turns, including one cache hit excluded from calibration. Three shadow decisions deferred. The fourth proposed no selection for an arithmetic query and agreed with the model.

## Earlier isolated pilot

Local changes over `ced7c1f360d79ab2adc57407e0144815c1ab40cc`. All five options are off by default. These observations cover real Codex CLI 0.180.0 sessions with isolated hook trust, a separate local database and synthetic claims. They do not establish Desktop behavior, PostToolUse coverage, sustained throughput or production recall quality.

## Repeating the checks

Use a disposable Codex home from the behavioral evaluation harness, a separate LOCALAPPDATA and the same checkout for both requests. Verify the hook commands and trust them only inside that home. Use read-only Codex exec sessions with no tools. Seed a unique project claim and ask for its value without including the value in the question. Inspect memory_recall_selector_runs, memory_model_judge_runs and memory_pipeline_runs in the test database. Times below measure the selector unless otherwise specified.

1. Preview with `node scripts/install-codex-passive-memory-hooks.mjs --durable-stop`. In the isolated hooks, use synchronous Stop for the enqueue receipt. Start `node scripts/drain-memory-stops.mjs --watch` independently with the same database environment, or omit --watch for a single batch. Session left a queued job. Terminating a worker immediately after take and starting another yielded done on attempt two, with a 5068 ms pipeline. Repeating the drain produced no work. This covers interruption before processing. A crash during promotion still requires reconciliation. Inspect review jobs in the .stops sidecar, including changed revisions, partial outcomes and exhausted retries.
2. On the UserPromptSubmit recall command, keep `--recall-relevance` and add `--warm-recall`. The warm run measured 6657 ms against 7761 ms. One pair is inconclusive. The isolated judge starts within the existing deadline. Enabling the cache skips speculative model startup.
3. Add `--recall-decision-cache`. Recheck authorization and candidate order each turn. The .decisions sidecar holds up to 256 selections for 120 seconds. Three sessions took 5031, 1 and 5470 ms respectively. Changing the question invoked the judge again.
4. Add `--marrow-history AgentHub` only for an approved [Blood Marrow project](marrow-history.md). Ask explicitly about an earlier chat with no regular hits. Session received project history references. These pointers require separate verification and carry no authority. The adapter uses a cooperative timeout to allow encrypted view cleanup.
5. Add `--hybrid-recall --recall-fast-path-shadow-replay --calibrated-shadow` with an indexed test claim and the local embedding worker. Session deferred to the model. Run `node scripts/eval-recall-conservative.mjs` to compare local proposals with saved model selections. The older 291 cases yielded 44 proposals with zero misses. The later 98 yielded 40 proposals with six misses. Keep this policy observational.

## Combined check and rollback

Two sessions returned the expected synthetic code with hybrid retrieval. Selection took 6351 and 2 ms with one model call total. Both Stop jobs completed on attempt one in 6229 and 5192 ms of pipeline time. A second drain found no work.

To revert a trial, restore the original hook commands and async settings, drain pending jobs, reconcile review entries and then stop the independent worker. Preserve the sidecars for reconciliation. No worker was installed by this pilot.
