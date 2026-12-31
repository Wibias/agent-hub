import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { classifyPrompt, gateCommand, recordTurnHook, readTurnContext } from "../scripts/codex-turn-context.mjs";
import { handleStop } from "../scripts/codex-stop-gate.mjs";
import { runGate, checkProof } from "../scripts/run-iteration-gate.mjs";
import { initializeLedger, importFindings, makeLedgerBaseline, readLedger, syncLedger } from "../scripts/findings-ledger.mjs";
import { listRecentNativeGateProofs, inspectRecentNativeGateProofs, recordNativeGateProof } from "../scripts/native-gate-proof-index.mjs";
import { createDiagnostic } from "../scripts/stop-diagnostic-journal.mjs";

async function fixture(action) {
  const root = mkdtempSync(join(tmpdir(), "design-native-turn-test-"));
  const stateRoot = join(root, "hook-context");
  const event = { session_id: "session-1", turn_id: "turn-1", cwd: root };
  const prompt = (text) => ({ ...event, hook_event_name: "UserPromptSubmit", prompt: text });
  const tool = (command) => ({ ...event, hook_event_name: "PostToolUse", tool_name: "Bash",
    tool_input: { command }, tool_response: { ok: true } });
  const stop = { ...event, hook_event_name: "Stop", transcript_path: null,
    stop_hook_active: false, last_assistant_message: "Changes implemented." };
  try { return await action({ root, stateRoot, event, prompt, tool, stop }); }
  finally { rmSync(root, { recursive: true, force: true }); }
}

test("classifies short German design prompt and read-only critique", () => {
  assert.deepEqual(classifyPrompt("Verbessere die UI mit design-with-ai."),
    { modifying: true, explicit: true });
  assert.deepEqual(classifyPrompt("Bewerte die aktuelle UI mit design-with-ai."),
    { modifying: false, explicit: true });
  assert.deepEqual(classifyPrompt("Fix the Redis backend."),
    { modifying: false, explicit: false });
});

test("UserPromptSubmit stores only scope flags, not user prompt or IDs", () => fixture(async (f) => {
  const sent = f.prompt("Verbessere die UI mit design-with-ai. secret API key abcdef");
  assert.equal(recordTurnHook(sent, { root: f.stateRoot }).recorded, true);
  const entries = readdirSync(f.stateRoot);
  assert.equal(entries.length, 3);
  assert.equal(entries.filter(name => /^[a-f0-9]{64}\.jsonl$/.test(name)).length, 1);
  const state = entries.map(name => readFileSync(join(f.stateRoot, name), "utf8")).join("");
  for (const secret of ["API key", "abcdef", "session-1", "turn-1", f.root]) {
    assert.equal(state.includes(secret), false, "leaked: " + secret);
  }
  assert.deepEqual(readTurnContext(f.event, { root: f.stateRoot }).gateCommands, []);
}));

test("native prompt scope blocks missing proof with null transcript path", () => fixture(async (f) => {
  recordTurnHook(f.prompt("Verbessere die UI mit design-with-ai."), { root: f.stateRoot });
  const decision = await handleStop(f.stop, { turnRoot: f.stateRoot });
  assert.equal(decision.decision, "block");
  assert.equal(decision.proofStatus, "NO_GATE_COMMAND");
}));

test("read-only and unrelated prompts not blocked without transcript", () => fixture(async (f) => {
  for (const phrase of ["Bewerte den Screen mit design-with-ai.", "Fix the database connection."]) {
    recordTurnHook(f.prompt(phrase), { root: f.stateRoot });
    const d = await handleStop(f.stop, { turnRoot: f.stateRoot });
    assert.equal(d.continue, true, phrase);
  }
}));

test("grep or echo gate filename is not an executed proof", () => fixture(async (f) => {
  recordTurnHook(f.prompt("Verbessere die UI mit design-with-ai."), { root: f.stateRoot });
  recordTurnHook(f.tool('echo "node run-iteration-gate.mjs --receipt /r.json --proof /p.json"'),
    { root: f.stateRoot });
  const context = readTurnContext(f.event, { root: f.stateRoot });
  assert.equal(context.gateCommands.length, 0);
  assert.equal((await handleStop(f.stop, { turnRoot: f.stateRoot })).decision, "block");
}));

test("valid gate proof is checked at Stop without transcript", () => fixture(async (f) => {
  const receipt = join(f.root, "receipt.json");
  const baseline = join(f.root, "prior.json");
  const proof = join(f.root, "proof.json");
  writeFileSync(receipt, JSON.stringify({
    schemaVersion: 1, requiresPriorBaseline: true, iterationVerdict: "COMPLETE",
    gates: { render: "PASS", functional: "PASS" },
    changeSummary: { kind: "NO_CHANGE", rationale: "Existing UI is justified", addressedFindingIds: [] },
    scope: [{ route: "/settings", task: "Inspect", coverage: "INSPECTED",
      semantics: { applicable: false, reason: "No action workflow" } }],
    findings: [{ id: "UX-KEEP", route: "/settings", symptom: "Settings exist",
      acceptance: "Settings remain usable", decision: "KEEP",
      disposition: "KEEP_JUSTIFIED", justification: "Functionally checked",
      after: { ref: "settings.png" } }],
    openCarryover: [],
  }));
  writeFileSync(baseline, JSON.stringify({
    schemaVersion: 1, intent: "IMPROVE", scope: ["/settings"], findings: [],
  }));
  recordTurnHook(f.prompt("Verbessere die UI mit design-with-ai."), { root: f.stateRoot });
  assert.equal(runGate({ receipt, baseline, proof, workspaceCwd: f.root }).exitCode, 0);
  const cmd = 'node "skills/design-with-ai/scripts/run-iteration-gate.mjs" --receipt "' +
    receipt + '" --baseline "' + baseline + '" --proof "' + proof + '"';
  const result = recordTurnHook(f.tool(cmd), { root: f.stateRoot });
  assert.equal(result.cause, "GATE_CANDIDATE");
  const d = await handleStop(f.stop, { turnRoot: f.stateRoot });
  assert.equal(d.continue, true);
  assert.equal(d.status, "VERIFIED_COMPLETE");
}));

test("a passing proof with an old executedAt cannot certify a later turn", () => fixture(async (f) => {
  const receipt = join(f.root, "receipt.json");
  const baseline = join(f.root, "prior.json");
  const proof = join(f.root, "proof.json");
  writeFileSync(receipt, JSON.stringify({
    schemaVersion: 1, requiresPriorBaseline: true, iterationVerdict: "COMPLETE",
    gates: { render: "PASS", functional: "PASS" },
    changeSummary: { kind: "NO_CHANGE", rationale: "Existing UI reviewed", addressedFindingIds: [] },
    scope: [{ route: "/settings", task: "Inspect", coverage: "INSPECTED",
      semantics: { applicable: false, reason: "No guarded action" } }],
    findings: [{ id: "UX-KEEP", route: "/settings", symptom: "Settings exist",
      acceptance: "Settings remain usable", decision: "KEEP",
      disposition: "KEEP_JUSTIFIED", justification: "Verified", after: { ref: "settings.png" } }],
    openCarryover: [],
  }));
  writeFileSync(baseline, JSON.stringify({
    schemaVersion: 1, intent: "IMPROVE", scope: ["/settings"], findings: [],
  }));
  assert.equal(runGate({ receipt, baseline, proof, workspaceCwd: f.root }).exitCode, 0);
  const old = JSON.parse(readFileSync(proof, "utf8"));
  old.executedAt = "2000-01-01T00:00:00.000Z";
  writeFileSync(proof, JSON.stringify(old));
  assert.equal(checkProof({ receipt, baseline, checkProof: proof, workspaceCwd: f.root }).completionEligible, true);
  recordTurnHook(f.prompt("Verbessere die UI mit design-with-ai."), { root: f.stateRoot });
  const command = 'node run-iteration-gate.mjs --receipt "' + receipt +
    '" --baseline "' + baseline + '" --proof "' + proof + '"';
  recordTurnHook(f.tool(command), { root: f.stateRoot });
  const result = await handleStop(f.stop, { turnRoot: f.stateRoot });
  assert.equal(result.decision, "block");
  assert.equal(result.proofStatus, "PROOF_TOO_OLD");
}));

test("relative gate paths are resolved against the project working directory", () => fixture(async (f) => {
  recordTurnHook(f.prompt("Verbessere die UI mit design-with-ai."), { root: f.stateRoot });
  recordTurnHook(f.tool('node run-iteration-gate.mjs --receipt receipt.json --proof proof.json'),
    { root: f.stateRoot });
  const report = readTurnContext(f.event, { root: f.stateRoot });
  assert.equal(report.gateCommands.length, 1);
  assert.equal(report.gateCommands[0].receipt, join(f.root, "receipt.json"));
  assert.equal(report.gateCommands[0].proof, join(f.root, "proof.json"));
}));

test("new turn cannot inherit old gate candidate", () => fixture(async (f) => {
  recordTurnHook(f.prompt("Verbessere UI mit design-with-ai"), { root: f.stateRoot });
  recordTurnHook(f.tool('node run-iteration-gate.mjs --receipt "/old.json" --proof "/old-proof.json"'),
    { root: f.stateRoot });
  const newTurn = { ...f.event, turn_id: "new-turn" };
  assert.equal(readTurnContext(newTurn, { root: f.stateRoot }), null);
  assert.equal((await handleStop({ ...f.stop, turn_id: "new-turn" },
    { turnRoot: f.stateRoot })).status, "TRANSCRIPT_UNAVAILABLE");
}));

test("stale checkpoint is ignored", () => fixture(async (f) => {
  const now = Date.now();
  recordTurnHook(f.prompt("Verbessere UI mit design-with-ai"), { root: f.stateRoot });
  const file = join(f.stateRoot, readdirSync(f.stateRoot)[0]);
  const old = new Date(now - 72 * 60 * 60 * 1000);
  utimesSync(file, old, old);
  assert.equal(readTurnContext(f.event, { root: f.stateRoot, now }), null);
}));

test("implicit skill read opts in for a modifying UI request", () => fixture(async (f) => {
  recordTurnHook(f.prompt("Improve the existing UI."), { root: f.stateRoot });
  recordTurnHook(f.tool('Get-Content "/workspace/.agents/skills/design-with-ai/SKILL.md"'),
    { root: f.stateRoot });
  const context = readTurnContext(f.event, { root: f.stateRoot });
  assert.equal(context.readsSkill, true);
  assert.equal((await handleStop(f.stop, { turnRoot: f.stateRoot })).decision, "block");
}));

test("exec_command native events recognize actual PowerShell gate invocations", () => fixture(async (f) => {
  recordTurnHook(f.prompt("Verbessere PCGuardian mit design-with-ai."), { root: f.stateRoot });
  const command = 'node run-iteration-gate.mjs --receipt "receipt.json" --proof "proof.json"';
  const result = recordTurnHook({
    ...f.event, hook_event_name: "PostToolUse", tool_name: "exec_command",
    tool_input: { cmd: ["powershell", "-NoProfile", "-Command", command] },
    tool_response: { exit_code: 0 },
  }, { root: f.stateRoot });
  assert.equal(result.cause, "GATE_CANDIDATE");
  const report = readTurnContext(f.event, { root: f.stateRoot });
  assert.equal(report.gateCommands.length, 1);
  assert.equal(report.gateCommands[0].proof, join(f.root, "proof.json"));
}));
test("functions.exec accepts exposed commands but not opaque wrapper JavaScript", () => fixture(async (f) => {
  recordTurnHook(f.prompt("Verbessere PCGuardian mit design-with-ai."), { root: f.stateRoot });
  const raw = 'node run-iteration-gate.mjs --receipt receipt.json --proof proof.json';
  const direct = recordTurnHook({
    ...f.event, hook_event_name: "PostToolUse", tool_name: "functions.exec",
    tool_input: { command: raw }, tool_response: { ok: true },
  }, { root: f.stateRoot });
  assert.equal(direct.cause, "GATE_CANDIDATE");
  const opaque = recordTurnHook({
    ...f.event, hook_event_name: "PostToolUse", tool_name: "functions.exec",
    tool_input: { code: 'text("node run-iteration-gate.mjs --receipt receipt.json --proof proof.json")' },
    tool_response: { ok: true },
  }, { root: f.stateRoot });
  assert.equal(opaque.cause, "NOT_RELEVANT");
  assert.equal(readTurnContext(f.event, { root: f.stateRoot }).gateCommands.length, 1);
}));
test("failed host command events never register a successful gate candidate", () => fixture(async (f) => {
  recordTurnHook(f.prompt("Verbessere PCGuardian mit design-with-ai."), { root: f.stateRoot });
  const failed = recordTurnHook({
    ...f.event, hook_event_name: "PostToolUse", tool_name: "exec_command",
    tool_input: { cmd: ["bash", "-lc", "node run-iteration-gate.mjs --receipt receipt.json --proof proof.json"] },
    tool_response: { exit_code: 1 },
  }, { root: f.stateRoot });
  assert.equal(failed.cause, "NOT_RELEVANT");
  assert.deepEqual(readTurnContext(f.event, { root: f.stateRoot }).gateCommands, []);
}));

test("native root flag is recorded as a version-bound gate input without storing commands", () => fixture(async (f) => {
  recordTurnHook(f.prompt("Verbessere PCGuardian mit design-with-ai"), { root: f.stateRoot });
  const command = 'node run-iteration-gate.mjs --receipt receipt.json --ledger ledger.json --proof proof.json --source-root project';
  const recorded = recordTurnHook(f.tool(command), { root: f.stateRoot });
  assert.equal(recorded.cause, "GATE_CANDIDATE");
  const context = readTurnContext(f.event, { root: f.stateRoot });
  assert.equal(context.gateCommands[0]["source-root"], join(f.root, "project"));
}));

function nativeGateFixture(projectRoot) {
  const artifacts = join(projectRoot, ".design-with-ai");
  mkdirSync(artifacts, { recursive: true });
  writeFileSync(join(projectRoot, "PCGuardian.csproj"),
    "<Project Sdk='Microsoft.NET.Sdk.WindowsDesktop' />");
  writeFileSync(join(projectRoot, "MainForm.cs"), "public class MainForm { public int Rows = 4; }");
  const ledger = join(artifacts, "findings-ledger.json");
  initializeLedger(ledger);
  const issue = { id: "PCG-11", route: "PCGuardian/MainForm", kind: "VISUAL",
    priority: "MEDIUM", symptom: "Process table occupies insufficient height",
    acceptance: "Four rows fit without inspector clipping", evidenceRef: "renders/old.png" };
  importFindings(ledger, { findings: [issue] });
  const frozen = makeLedgerBaseline(readLedger(ledger),
    { scope: ["PCGuardian/MainForm"], runId: "native-functions-proof-run" });
  const baseline = join(artifacts, "prior.json");
  writeFileSync(baseline, JSON.stringify(frozen));
  const receipt = join(artifacts, "receipt.json");
  const data = {
    schemaVersion: 1, requiresPriorBaseline: true, requiresFindingsLedger: true,
    surfaceKind: "DENSE_DESKTOP_MONITOR", iterationVerdict: "PARTIAL",
    verdictReason: "Current final render remains unverified",
    gates: { render: "NOT_VERIFIED", functional: "PASS" },
    changeSummary: { kind: "NO_CHANGE", rationale: "Read-only verification pass",
      addressedFindingIds: [] },
    scope: [{ route: "PCGuardian/MainForm", task: "Inspect final native layout",
      coverage: "INSPECTED", semantics: { applicable: false, reason: "No destructive actions tested" } }],
    findings: [{ ...issue, decision: "Verify current state", disposition: "PERSISTS",
      reason: "Latest inspector state needs a new render" }],
    openCarryover: [issue.id],
  };
  writeFileSync(receipt, JSON.stringify(data));
  syncLedger(ledger, frozen, data);
  const proof = join(artifacts, "iteration-proof-40.json");
  return { projectRoot, artifacts, ledger, baseline, receipt, proof };
}

test("opaque functions.exec results register a typed current native gate proof, not the wrapper code", () => fixture(async f => {
  const projectRoot = join(f.root, "nested", "PCGuardian");
  mkdirSync(projectRoot, { recursive: true });
  const n = nativeGateFixture(projectRoot);
  recordTurnHook(f.prompt("Verbessere PCGuardian mit design-with-ai."), { root: f.stateRoot });
  assert.equal(runGate({ receipt: n.receipt, baseline: n.baseline,
    ledger: n.ledger, proof: n.proof, workspaceCwd: f.root }).exitCode, 0);
  const event = {
    ...f.event, hook_event_name: "PostToolUse", tool_name: "functions.exec",
    tool_input: { code: 'text({ proofPath: "this is only an example" })' },
    tool_response: { content: [{ type: "text", text: JSON.stringify({
      proofPath: n.proof, processExitCode: 0,
    }) }] },
  };
  const recorded = recordTurnHook(event, { root: f.stateRoot });
  assert.equal(recorded.cause, "PROOF_HINT_CANDIDATE");
  const ctx = readTurnContext(f.event, { root: f.stateRoot });
  assert.equal(ctx.gateCommands.length, 0);
  assert.deepEqual(ctx.proofHints, [n.proof]);
  const status = await handleStop({
    ...f.stop, last_assistant_message: "PARTIAL: finale native Renderprüfung offen.",
  }, { turnRoot: f.stateRoot });
  assert.equal(status.status, "ACTIONABLE_PARTIAL_CONTINUATION", JSON.stringify(status));
  assert.notEqual(status.proofStatus, "NO_GATE_COMMAND");
}));

test("Stop independently discovers a current canonical native proof even without any tool event", () => fixture(async f => {
  const n = nativeGateFixture(f.root);
  recordTurnHook(f.prompt("Verbessere PCGuardian mit design-with-ai."), { root: f.stateRoot });
  assert.equal(runGate({ receipt: n.receipt, baseline: n.baseline,
    ledger: n.ledger, proof: n.proof, workspaceCwd: f.root }).exitCode, 0);
  assert.deepEqual(readTurnContext(f.event, { root: f.stateRoot }).gateCommands, []);
  const status = await handleStop({
    ...f.stop, last_assistant_message: "PARTIAL: Render-Manifest fehlt.",
  }, { turnRoot: f.stateRoot });
  assert.equal(status.status, "ACTIONABLE_PARTIAL_CONTINUATION", JSON.stringify(status));
}));

test("Stop finds the canonical current proof when Codex cwd is one level above the native project", () => fixture(async f => {
  const project = join(f.root, "MemoryGuardian");
  mkdirSync(project, { recursive: true });
  const n = nativeGateFixture(project);
  recordTurnHook(f.prompt("Verbessere PCGuardian mit design-with-ai."), { root: f.stateRoot });
  assert.equal(runGate({ receipt: n.receipt, baseline: n.baseline,
    ledger: n.ledger, proof: n.proof, workspaceCwd: f.root }).exitCode, 0);
  // No PostToolUse event, as can happen for nested functions.exec execution.
  const decision = await handleStop({
    ...f.stop, last_assistant_message: "PARTIAL: weitere Renderprüfung fehlt.",
  }, { turnRoot: f.stateRoot });
  assert.equal(decision.status, "ACTIONABLE_PARTIAL_CONTINUATION", JSON.stringify(decision));
  assert.equal(decision.proofStatus, "VERIFIED_INCOMPLETE");
}));

test("Stop refuses ambiguous direct-child project proof discovery", () => fixture(async f => {
  const first = join(f.root, "MemoryGuardian");
  const second = join(f.root, "OtherProduct");
  mkdirSync(first, { recursive: true });
  mkdirSync(second, { recursive: true });
  const a = nativeGateFixture(first);
  const b = nativeGateFixture(second);
  recordTurnHook(f.prompt("Verbessere PCGuardian mit design-with-ai."), { root: f.stateRoot });
  for (const x of [a, b]) {
    assert.equal(runGate({ receipt: x.receipt, baseline: x.baseline,
      ledger: x.ledger, proof: x.proof, workspaceCwd: f.root }).exitCode, 0);
  }
  const decision = await handleStop({
    ...f.stop, last_assistant_message: "PARTIAL: weitere Renderprüfung fehlt.",
  }, { turnRoot: f.stateRoot });
  assert.equal(decision.proofStatus, "NO_GATE_COMMAND", JSON.stringify(decision));
  assert.equal(decision.decision, "block");
}));

test("Stop does not accept a direct-child native proof from a previous turn", () => fixture(async f => {
  const project = join(f.root, "MemoryGuardian");
  mkdirSync(project, { recursive: true });
  const n = nativeGateFixture(project);
  assert.equal(runGate({ receipt: n.receipt, baseline: n.baseline,
    ledger: n.ledger, proof: n.proof, workspaceCwd: f.root }).exitCode, 0);
  recordTurnHook(f.prompt("Verbessere PCGuardian mit design-with-ai."), { root: f.stateRoot });
  const old = JSON.parse(readFileSync(n.proof, "utf8"));
  old.executedAt = "2000-01-01T00:00:00.000Z";
  writeFileSync(n.proof, JSON.stringify(old));
  const decision = await handleStop({
    ...f.stop, last_assistant_message: "PARTIAL: weitere Renderprüfung fehlt.",
  }, { turnRoot: f.stateRoot });
  assert.equal(decision.proofStatus, "NO_GATE_COMMAND");
}));


test("a real native gate registers a verified hint even when Codex cwd is several levels above the project", () => fixture(async f => {
  const project = join(f.root, "deep", "2026-07-23", "ca", "work", "MemoryGuardian");
  mkdirSync(project, { recursive: true });
  const n = nativeGateFixture(project);
  const indexRoot = join(f.root, "private-index");
  recordTurnHook(f.prompt("Verbessere PCGuardian mit design-with-ai."), { root: f.stateRoot });
  assert.equal(runGate({ receipt: n.receipt, baseline: n.baseline,
    ledger: n.ledger, proof: n.proof, workspaceCwd: f.root,
    nativeGateIndexRoot: indexRoot }).exitCode, 0);
  const turn = readTurnContext(f.event, { root: f.stateRoot });
  const hints = listRecentNativeGateProofs({
    cwd: f.root, startedAt: turn.promptAt, indexRoot,
  });
  assert.deepEqual(hints, [n.proof]);
  assert.deepEqual(turn.gateCommands, []);
  assert.deepEqual(turn.proofHints, []);
  const result = await handleStop({ ...f.stop,
    last_assistant_message: "PARTIAL: Auswahlzustand nicht visuell überprüft.",
  }, { turnRoot: f.stateRoot, gateIndexRoot: indexRoot });
  assert.equal(result.status, "ACTIONABLE_PARTIAL_CONTINUATION", JSON.stringify(result));
  assert.equal(result.proofStatus, "VERIFIED_INCOMPLETE");
}));


test("foreign index is not a turn mismatch until a same-turn tool event points at that proof", () => fixture(async f => {
  const workspace = join(f.root, "session-workspace");
  const otherProject = join(f.root, "unrelated-workspace", "PCGuardian");
  mkdirSync(workspace, { recursive: true });
  mkdirSync(otherProject, { recursive: true });
  const indexRoot = join(f.root, "private-index");
  const n = nativeGateFixture(otherProject);
  const event = { ...f.event, cwd: workspace };
  recordTurnHook({ ...event, hook_event_name: "UserPromptSubmit",
    prompt: "Verbessere PCGuardian mit design-with-ai." }, { root: f.stateRoot });
  assert.equal(runGate({ receipt: n.receipt, baseline: n.baseline,
    ledger: n.ledger, proof: n.proof, workspaceCwd: f.root,
    nativeGateIndexRoot: indexRoot }).exitCode, 0);
  const turn = readTurnContext(event, { root: f.stateRoot });
  assert.equal(inspectRecentNativeGateProofs({
    cwd: workspace, startedAt: turn.promptAt, indexRoot,
  }).status, "INDEX_CWD_DISJOINT");
  const stop = { ...event, hook_event_name: "Stop", stop_hook_active: false,
    last_assistant_message: "PARTIAL: Auswahlzustand offen." };
  const opts = { turnRoot: f.stateRoot, gateIndexRoot: indexRoot };
  const unbound = await handleStop(stop, opts);
  assert.equal(unbound.decision, "block");
  assert.equal(unbound.status, "MISSING_VERIFIED_GATE_PROOF");
  assert.equal(unbound.proofStatus, "NO_GATE_COMMAND");
  assert.equal(unbound.gateIndexStatus, "INDEX_CWD_DISJOINT");

  assert.equal(recordTurnHook({
    ...event, hook_event_name: "PostToolUse", tool_name: "functions.exec",
    tool_input: { code: "opaque host wrapper" },
    tool_response: { content: [{ type: "text", text: JSON.stringify({
      proofPath: n.proof, processExitCode: 0,
    }) }] },
  }, { root: f.stateRoot }).cause, "PROOF_HINT_CANDIDATE");
  const result = await handleStop(stop, opts);
  assert.equal(result.decision, "block");
  assert.equal(result.status, "WORKSPACE_SCOPE_MISMATCH");
  assert.equal(result.proofStatus, "NO_GATE_COMMAND");
  assert.equal(result.gateIndexStatus, "INDEX_PROOF_ROOT_DISJOINT");
  assert.match(result.reason, /Do not rerun the same gate/);
  assert.match(result.reason, /open a Codex session with the target native project's/);
  assert.doesNotMatch(result.reason, /Before finishing, write the iteration receipt/);
  const retried = await handleStop({
    ...event, hook_event_name: "Stop", stop_hook_active: true,
    last_assistant_message: "PARTIAL: Auswahlzustand offen.",
  }, { turnRoot: f.stateRoot, gateIndexRoot: indexRoot });
  assert.equal(retried.continue, true);
  assert.equal(retried.status, "WORKSPACE_SCOPE_MISMATCH");
  assert.equal(retried.proofStatus, "NO_GATE_COMMAND");
  assert.equal(retried.gateIndexStatus, "INDEX_PROOF_ROOT_DISJOINT");
  assert.match(retried.systemMessage, /Do not rerun the same gate/);
  const diagnostic = createDiagnostic({
    event, report: turn, result, transcriptState: "NATIVE_TURN_EVENTS",
  });
  assert.equal(diagnostic.nativeIndex, "INDEX_PROOF_ROOT_DISJOINT");
  assert.equal(diagnostic.cause, "WORKSPACE_SCOPE_MISMATCH");
  assert.ok(!JSON.stringify(diagnostic).includes(otherProject));

  recordTurnHook({ ...event, hook_event_name: "UserPromptSubmit",
    prompt: "Verbessere PCGuardian mit design-with-ai." }, { root: f.stateRoot });
  const command = 'node run-iteration-gate.mjs --receipt "' + n.receipt +
    '" --baseline "' + n.baseline + '" --ledger "' + n.ledger + '" --source-root "' +
    otherProject + '" --proof "' + n.proof + '"';
  assert.equal(recordTurnHook({ ...f.tool(command), cwd: workspace },
    { root: f.stateRoot }).cause, "GATE_CANDIDATE");
  const explicit = await handleStop(stop, opts);
  assert.equal(explicit.decision, "block");
  assert.equal(explicit.status, "WORKSPACE_SCOPE_MISMATCH");
  assert.equal(explicit.proofStatus, "WORKSPACE_SCOPE_MISMATCH");
}));

test("Blood explicit root survives opaque gate execution and detects Blood edits", () => fixture(async f => {
  const project = join(f.root, "nested", "Draht");
  const n = nativeGateFixture(project);
  rmSync(join(project, "PCGuardian.csproj"));
  rmSync(join(project, "MainForm.cs"));
  writeFileSync(join(project, "build.ps1"), "# build");
  writeFileSync(join(project, "package.blood"), "package");
  const main = join(project, "main.blood");
  writeFileSync(main, "before");
  const data = JSON.parse(readFileSync(n.receipt, "utf8"));
  delete data.surfaceKind;
  writeFileSync(n.receipt, JSON.stringify(data));
  const gateIndexRoot = join(f.root, "private-index");
  mkdirSync(gateIndexRoot);
  recordTurnHook(f.prompt("Verbessere Draht mit design-with-ai."), { root: f.stateRoot });
  const inputs = { ...n, sourceRoot: project, workspaceCwd: project, nativeGateIndexRoot: gateIndexRoot };
  assert.equal(runGate(inputs).exitCode, 0);
  const stop = await handleStop({ ...f.stop, last_assistant_message: "PARTIAL: Prüfung offen." },
    { turnRoot: f.stateRoot, gateIndexRoot });
  assert.equal(stop.proofStatus, "VERIFIED_INCOMPLETE", JSON.stringify(stop));
  writeFileSync(main, "after");
  assert.equal(checkProof({ ...inputs, checkProof: n.proof }).valid, false);
}));

test("native index distinguishes a registered but rejected proof from no registration", () => fixture(async f => {
  const project = join(f.root, "nested", "PCGuardian");
  mkdirSync(project, { recursive: true });
  const indexRoot = join(f.root, "private-index");
  const n = nativeGateFixture(project);
  recordTurnHook(f.prompt("Verbessere PCGuardian mit design-with-ai."), { root: f.stateRoot });
  assert.equal(runGate({ receipt: n.receipt, baseline: n.baseline,
    ledger: n.ledger, proof: n.proof, workspaceCwd: f.root,
    nativeGateIndexRoot: indexRoot }).exitCode, 0);
  const proof = JSON.parse(readFileSync(n.proof, "utf8"));
  proof.ledger = null;
  writeFileSync(n.proof, JSON.stringify(proof));
  const result = await handleStop({
    ...f.stop, last_assistant_message: "PARTIAL: Nachprüfung offen.",
  }, { turnRoot: f.stateRoot, gateIndexRoot: indexRoot });
  assert.equal(result.proofStatus, "NO_GATE_COMMAND");
  assert.equal(result.gateIndexStatus, "INDEX_PROOF_METADATA_INVALID");
}));

test("native index exposes timing rejection without storing paths in the Stop journal", () => fixture(async f => {
  const indexRoot = join(f.root, "private-index");
  const project = join(f.root, "deep", "PCGuardian");
  mkdirSync(project, { recursive: true });
  const n = nativeGateFixture(project);
  assert.equal(recordNativeGateProof({ proofPath: n.proof,
    sourceRoot: project, executedAt: "2000-01-01T00:00:00.000Z",
  }, { indexRoot }).recorded, true);
  recordTurnHook(f.prompt("Verbessere PCGuardian mit design-with-ai."), { root: f.stateRoot });
  const turn = readTurnContext(f.event, { root: f.stateRoot });
  const inspected = inspectRecentNativeGateProofs({
    cwd: f.root, startedAt: turn.promptAt, indexRoot,
  });
  assert.deepEqual(inspected.proofPaths, []);
  assert.equal(inspected.status, "INDEX_OUTSIDE_TURN_TIME");
  const result = await handleStop({
    ...f.stop, last_assistant_message: "PARTIAL: visuelle Prüfung offen.",
  }, { turnRoot: f.stateRoot, gateIndexRoot: indexRoot });
  assert.equal(result.gateIndexStatus, "INDEX_OUTSIDE_TURN_TIME");
  const journal = createDiagnostic({
    event: f.stop, report: turn, result, transcriptState: "NATIVE_TURN_EVENTS",
  });
  assert.equal(journal.nativeIndex, "INDEX_OUTSIDE_TURN_TIME");
  assert.ok(!JSON.stringify(journal).includes(project));
}));

test("the proof index refuses to select ambiguous deep native projects", () => fixture(async f => {
  const indexRoot = join(f.root, "private-index");
  recordTurnHook(f.prompt("Verbessere PCGuardian mit design-with-ai."), { root: f.stateRoot });
  for (const name of ["first", "second"]) {
    const project = join(f.root, "deep", name, "project");
    mkdirSync(project, { recursive: true });
    const n = nativeGateFixture(project);
    assert.equal(runGate({ receipt: n.receipt, baseline: n.baseline,
      ledger: n.ledger, proof: n.proof, workspaceCwd: f.root,
      nativeGateIndexRoot: indexRoot }).exitCode, 0);
  }
  const result = await handleStop({ ...f.stop,
    last_assistant_message: "PARTIAL: finale Native-QA unvollständig.",
  }, { turnRoot: f.stateRoot, gateIndexRoot: indexRoot });
  assert.equal(result.proofStatus, "NO_GATE_COMMAND", JSON.stringify(result));
  assert.equal(result.decision, "block");
}));

test("stale or out-of-scope native proof index hints do not count as a gate command", () => fixture(async f => {
  const indexRoot = join(f.root, "private-index");
  const project = join(f.root, "many", "levels", "below");
  mkdirSync(project, { recursive: true });
  const n = nativeGateFixture(project);
  const earlier = "2000-01-01T00:00:00.000Z";
  assert.equal(recordNativeGateProof({ proofPath: n.proof, sourceRoot: project,
    executedAt: earlier }, { indexRoot }).recorded, true);
  recordTurnHook(f.prompt("Verbessere PCGuardian mit design-with-ai."), { root: f.stateRoot });
  const context = readTurnContext(f.event, { root: f.stateRoot });
  assert.deepEqual(listRecentNativeGateProofs({
    cwd: f.root, startedAt: context.promptAt, indexRoot,
  }), []);
  const result = await handleStop({ ...f.stop,
    last_assistant_message: "PARTIAL: Quelle unverifiziert.",
  }, { turnRoot: f.stateRoot, gateIndexRoot: indexRoot });
  assert.equal(result.proofStatus, "NO_GATE_COMMAND");
  const outside = join(f.root, "outsider");
  mkdirSync(outside);
  assert.deepEqual(listRecentNativeGateProofs({
    cwd: outside, startedAt: context.promptAt, indexRoot,
  }), []);
}));

test("malformed index entries cannot manufacture gate execution", () => fixture(async f => {
  const indexRoot = join(f.root, "private-index");
  mkdirSync(indexRoot);
  writeFileSync(join(indexRoot, "0".repeat(64) + ".json"),
    JSON.stringify({ schemaVersion: 1, proofPath: "/tmp/unrelated.json",
      sourceRoot: "/tmp/unrelated", executedAt: new Date().toISOString() }));
  const other = join(f.root, "other");
  mkdirSync(other);
  assert.deepEqual(listRecentNativeGateProofs({
    cwd: other, startedAt: new Date(Date.now() - 30000).toISOString(),
    indexRoot,
  }), []);
}));

test("a proof from before the current user turn is not accepted through opaque output or filesystem scanning", () => fixture(async f => {
  const n = nativeGateFixture(f.root);
  assert.equal(runGate({ receipt: n.receipt, baseline: n.baseline,
    ledger: n.ledger, proof: n.proof, workspaceCwd: f.root }).exitCode, 0);
  const old = JSON.parse(readFileSync(n.proof, "utf8"));
  old.executedAt = "2000-01-01T00:00:00.000Z";
  writeFileSync(n.proof, JSON.stringify(old));
  recordTurnHook(f.prompt("Verbessere PCGuardian mit design-with-ai."), { root: f.stateRoot });
  recordTurnHook({
    ...f.event, hook_event_name: "PostToolUse", tool_name: "functions.exec",
    tool_input: { code: "text({})" },
    tool_response: { content: [{ type: "text", text: JSON.stringify({ proofPath: n.proof }) }] },
  }, { root: f.stateRoot });
  const status = await handleStop({
    ...f.stop, last_assistant_message: "PARTIAL: angeblich abgeschlossen.",
  }, { turnRoot: f.stateRoot });
  assert.equal(status.proofStatus, "NO_GATE_COMMAND");
  assert.equal(status.decision, "block");
}));

test("unstructured functions.exec text is never treated as a gate command", () => fixture(async f => {
  recordTurnHook(f.prompt("Verbessere PCGuardian mit design-with-ai."), { root: f.stateRoot });
  const result = recordTurnHook({
    ...f.event, hook_event_name: "PostToolUse", tool_name: "functions.exec",
    tool_input: { code: 'text("node run-iteration-gate.mjs --receipt receipt.json --proof proof.json")' },
    tool_response: { content: [{ type: "text",
      text: 'node run-iteration-gate.mjs --receipt receipt.json --proof proof.json' }] },
  }, { root: f.stateRoot });
  assert.equal(result.cause, "NOT_RELEVANT");
  const ctx = readTurnContext(f.event, { root: f.stateRoot });
  assert.equal(ctx.gateCommands.length, 0);
  assert.deepEqual(ctx.proofHints, []);
}));

test("broad natural-language design and interaction assignments require structural proof", () => {
  for (const prompt of [
    "Nutze design-with-ai, um die Positionsauslosung der Bruchchallenge gestalterisch und funktional zu verbessern.",
    "Use design-with-ai to improve the visual design and functionality of the draw UI.",
    "Verbessere mit design-with-ai die Gestaltung und Bedienbarkeit des Spielfelds.",
  ]) assert.equal(classifyPrompt(prompt).structuralRequired,true,prompt);
  assert.equal(classifyPrompt("Fix the UI clipping with design-with-ai.").structuralRequired,undefined);
  assert.equal(classifyPrompt("Bewerte die Gestaltung und Funktionalität mit design-with-ai.").structuralRequired,undefined);
});

const naturalArtRequests = [
  "Erstelle für Sub Schulden neue Assets.",
  "Ich möchte, dass du die vorhandenen Assets verbesserst.",
  "Verbessere das Design von Sub Schulden und die vorhandenen Assets.",
  "Nutze den aktualisierten design-with-ai-Skill und führe die Designverbesserung von Sub Schulden fort. Die bisherigen funktionalen Verbesserungen bleiben erhalten. Konzentriere dich diesmal insbesondere auf Assets, Hintergründe, visuelle Identität und die Konsistenz sämtlicher Modulansichten. Arbeite eigenständig und schließe die gestalterische Verbesserung ab.",
  "Verbessere die vorhandenen Assets",
  "Erstelle neue Assets",
];

test("the observed structural gate selects existing enforcement for verbatim natural-language requests", () => fixture(async f => {
  for (const prompt of naturalArtRequests) {
    assert.equal(recordTurnHook(f.prompt(prompt), {root:f.stateRoot}).recorded,true);
    assert.equal(readTurnContext(f.event,{root:f.stateRoot}).structuralRequired,undefined);
    assert.equal(recordTurnHook(f.tool('node run-iteration-gate.mjs --receipt receipt.json --proof proof.json --require-structural'),{root:f.stateRoot}).cause,"GATE_CANDIDATE");
    const context = readTurnContext(f.event,{root:f.stateRoot});
    assert.equal(context.structuralRequired,true,prompt);
    assert.equal(context.gateCommands.length,1,prompt);
    assert.equal(context.userPrompt,"");
    const result = await handleStop(f.stop, {turnRoot:f.stateRoot});
    assert.equal(result.decision,"block",prompt);
    assert.notEqual(result.proofStatus,"VERIFIED_COMPLETE",prompt);
  }
}));

test("structured mode is an actual runner flag, not a quoted filename or an example", () => {
  const cmd = "node run-iteration-gate.mjs --receipt receipt.json --proof proof.json";
  assert.equal(gateCommand("echo \"" + cmd + " --require-structural\""),null);
  assert.equal(gateCommand("echo \"example; " + cmd + " --require-structural\""),null);
  assert.equal(gateCommand(cmd + "; echo --require-structural").requireStructural,false);
  assert.equal(gateCommand('node run-iteration-gate.mjs --receipt "folder --require-structural test.json" --proof proof.json').requireStructural,false);
  assert.equal(gateCommand("cd product && " + cmd + " --require-structural").requireStructural,true);
  assert.equal(gateCommand(cmd + "; " + cmd),null);
});

test("notification commands unwrap one shell layer and ignore shell comments, not literal hashes", () => {
  const cmd = "node run-iteration-gate.mjs --receipt receipt.json --proof proof.json";
  assert.equal(gateCommand(`bash -lc '${cmd} --require-structural'`).requireStructural,true);
  assert.equal(gateCommand(`sh -c "${cmd} --require-structural"`).requireStructural,true);
  assert.equal(gateCommand(cmd + " # note --require-structural --proof stale.json").requireStructural,false);
  assert.equal(gateCommand(cmd + " # note --require-structural --proof stale.json").options.proof,"proof.json");
  assert.equal(gateCommand("# echo ignored; " + cmd),null);
  assert.equal(gateCommand('# skipped\n' + cmd).options.proof,"proof.json");
  assert.equal(gateCommand('node run-iteration-gate.mjs --receipt "dir/#receipt.json" --proof folder/proof#1.json').options.proof,"folder/proof#1.json");
  assert.equal(gateCommand('node run-iteration-gate.mjs --receipt "dir/#receipt.json" --proof folder/proof#1.json').options.receipt,"dir/#receipt.json");
});

test("a rejected structured attempt affects proof mode but never registers a proof candidate", () => fixture(f => {
  recordTurnHook(f.prompt(naturalArtRequests[0]),{root:f.stateRoot});
  const failed = {...f.tool("node run-iteration-gate.mjs --receipt receipt.json --proof proof.json --require-structural"),tool_response:{exit_code:1}};
  assert.equal(recordTurnHook(failed,{root:f.stateRoot}).cause,"STRUCTURAL_ATTEMPT");
  let context=readTurnContext(f.event,{root:f.stateRoot});
  assert.equal(context.structuralRequired,true);
  assert.deepEqual(context.gateCommands,[]);
  recordTurnHook(f.prompt("Evaluate the existing art"),{root:f.stateRoot});
  context=readTurnContext(f.event,{root:f.stateRoot});
  assert.equal(context.structuralRequired,undefined);
  assert.deepEqual(context.gateCommands,[]);
}));

test("a same-turn project patch activates existing completion checks without a gate invocation", () => fixture(async f => {
  for (const prompt of naturalArtRequests.slice(0,3)) {
    recordTurnHook(f.prompt(prompt),{root:f.stateRoot});
    recordTurnHook(f.tool('Get-Content "/workspace/.agents/skills/design-with-ai/SKILL.md"'),{root:f.stateRoot});
    const patch = path => ({...f.event,hook_event_name:"PostToolUse",tool_name:"apply_patch",
      tool_input:{patch:`*** Begin Patch\n*** Add File: ${path}\n+fixture\n*** End Patch\n`},tool_response:{ok:true}});
    assert.equal(recordTurnHook(patch(".codex-scratch/concept.svg"),{root:f.stateRoot}).recorded,false);
    assert.equal(recordTurnHook(patch("../foreign.svg"),{root:f.stateRoot}).recorded,false);
    const failed = {...patch("src/illustration.svg"),tool_response:{ok:false}};
    assert.equal(recordTurnHook(failed,{root:f.stateRoot}).recorded,false);
    writeFileSync(join(f.root,"illustration.svg"),"<svg/>");
    assert.equal(recordTurnHook(patch("illustration.svg"),{root:f.stateRoot}).cause,"PROJECT_PATCH");
    const result = await handleStop(f.stop,{turnRoot:f.stateRoot});
    assert.equal(result.decision,"block",prompt);
    assert.equal(result.proofStatus,"NO_GATE_COMMAND",prompt);
  }
}));

test("a mere skill read during a read-only audit is not a modifying turn", () => fixture(async f => {
  recordTurnHook(f.prompt("Prüfe, ob wir die vorhandenen Assets verbessern sollten."),{root:f.stateRoot});
  recordTurnHook(f.tool('Get-Content "/workspace/.agents/skills/design-with-ai/SKILL.md"'),{root:f.stateRoot});
  assert.equal((await handleStop(f.stop,{turnRoot:f.stateRoot})).status,"READ_ONLY_OR_OUT_OF_SCOPE");
}));

test("original general module improvement does not create an asset mandate", () => {
  assert.deepEqual(classifyPrompt("Nutze den aktualisierten design-with-ai-Skill und verbessere das nächste Modul eigenständig."),
    { modifying: true, explicit: true });
});

test("independent implementation co-task is distinct from reviewing whether to implement", () => {
  assert.deepEqual(classifyPrompt("Review and implement the existing UI fixes with design-with-ai."),
    { modifying: true, explicit: true });
  assert.deepEqual(classifyPrompt("Review whether to implement the UI fixes and create new assets with design-with-ai."),
    { modifying: false, explicit: true });
});

test("read-only and bounded repairs do not request structural art work", () => {
  for (const prompt of [
    "Bewerte und vergleiche die vorhandenen Assets.",
    "Bewerte das Modul. Konzentriere dich besonders auf Assets und Hintergründe.",
    "Prüfe, ob wir die vorhandenen Assets verbessern sollten.",
    "Do not create new assets; fix the missing title.",
    "Do not redesign the existing scene.",
    "Do not improve the UI and rework the existing scene.",
    "Use design-with-ai audit-surface. Assess whether we should rework the existing scene.",
    "Prüfe, ob wir die vorhandenen Assets verbessern sollten. Konzentriere dich auf die Assets.",
    "Die vorhandenen Assets nicht überarbeiten.",
    "Fix the cropped background on mobile.",
    "Improve UI readability over existing assets.",
    "Verbessere den Kontrast der UI über dem vorhandenen Hintergrund.",
    "Update the asset URL to fix a 404.",
    "Use design-with-ai. Please update the existing asset manifest.",
    "Use design-with-ai. Please update existing asset attribution.",
    "Use design-with-ai: Improve the UI with clearer overlays over the existing assets.",
    "Gestalte einen neuen Dialog für die vorhandenen Assets.",
    "Improve the loader for the existing scenes.",
    "Rework the asset pipeline, not the artwork.",
  ]) assert.equal(classifyPrompt(prompt).structuralRequired, undefined, prompt);
});

async function gitScratchGateFixture(root) {
  const { spawnSync } = await import("node:child_process");
  mkdirSync(root, { recursive: true });
  const result = spawnSync("git", ["init", "--quiet", root], { encoding: "utf8", windowsHide: true });
  assert.equal(result.status, 0, result.stderr);
  const original = nativeGateFixture(root);
  const scratch = join(root, ".codex-scratch", "sub-debts-surface-finish");
  mkdirSync(scratch, { recursive: true });
  const proof = join(scratch, "iteration-proof.json");
  const receipt = join(scratch, "iteration-receipt.json");
  const baseline = join(scratch, "prior.json");
  const data = JSON.parse(readFileSync(original.receipt, "utf8"));
  delete data.surfaceKind;
  writeFileSync(receipt, JSON.stringify(data));
  writeFileSync(baseline, readFileSync(original.baseline));
  return { proof, receipt, baseline, ledger: original.ledger };
}

test("Stop discovers an opaque Git v2 gate under project scratch instead of blaming a stale foreign index", () => fixture(async f => {
  const workspace = join(f.root, "streamer-content");
  const sibling = join(f.root, "streamer-content-sibling");
  const p = await gitScratchGateFixture(workspace);
  const { spawnSync } = await import("node:child_process");
  const git = (...args) => {
    const result = spawnSync("git", ["-C", workspace, ...args], { encoding: "utf8", windowsHide: true });
    assert.equal(result.status, 0, result.stderr);
  };
  git("-c", "user.name=Scope test", "-c", "user.email=scope@example.invalid",
    "-c", "commit.gpgsign=false", "-c", "core.hooksPath=" + join(f.root, "empty-hooks"),
    "commit", "--allow-empty", "--message", "Fixture");
  git("worktree", "add", "--detach", sibling);
  const indexRoot = join(f.root, "private-index");
  const staleProject = join(f.root, "unrelated", "DesktopProject");
  assert.equal(recordNativeGateProof({
    proofPath: join(staleProject, ".design-with-ai", "iteration-proof.json"),
    sourceRoot: staleProject, executedAt: "2000-01-01T00:00:00.000Z",
  }, { indexRoot }).recorded, true);
  const event = { ...f.event, cwd: workspace };
  const subfolder = join(workspace, "src");
  mkdirSync(subfolder);
  for (const cwd of [workspace, subfolder, sibling, f.root]) {
    recordTurnHook({ ...f.prompt("Improve the Sub Schulden UI with design-with-ai."), cwd }, { root: f.stateRoot });
  }
  const g = runGate({ ...p, workspaceCwd: workspace, nativeGateIndexRoot: indexRoot });
  assert.equal(g.exitCode, 0, JSON.stringify(g.proof.result));
  assert.equal(g.proof.schemaVersion, 2);
  assert.deepEqual(readTurnContext(event, { root: f.stateRoot }).gateCommands, []);
  const stop = { ...f.stop, cwd: workspace, stop_hook_active: true,
    last_assistant_message: "PARTIAL: final render remains open." };
  const opts = { turnRoot: f.stateRoot, gateIndexRoot: indexRoot };
  const verified = await handleStop(stop, opts);
  assert.equal(verified.status, "VERIFIED_INCOMPLETE", JSON.stringify(verified));

  const inside = await handleStop({ ...stop, cwd: subfolder }, opts);
  assert.equal(inside.status, "VERIFIED_INCOMPLETE", JSON.stringify(inside));
  const otherWorktree = await handleStop({ ...stop, cwd: sibling }, opts);
  assert.equal(otherWorktree.gateIndexStatus, "INDEX_CWD_DISJOINT", JSON.stringify(otherWorktree));
  assert.equal(otherWorktree.status, "RETRY_LIMIT_NOT_VERIFIED", JSON.stringify(otherWorktree));
  assert.equal(recordTurnHook({
    ...f.event, cwd: sibling, hook_event_name: "PostToolUse", tool_name: "functions.exec",
    tool_input: { code: "opaque host wrapper" },
    tool_response: { content: [{ type: "text", text: JSON.stringify({
      proofPath: p.proof, processExitCode: 0,
    }) }] },
  }, { root: f.stateRoot }).cause, "PROOF_HINT_CANDIDATE");
  const boundSibling = await handleStop({ ...stop, cwd: sibling }, opts);
  assert.equal(boundSibling.status, "WORKSPACE_SCOPE_MISMATCH", JSON.stringify(boundSibling));
  const parent = await handleStop({ ...stop, cwd: f.root }, opts);
  assert.equal(parent.proofStatus, "NO_GATE_COMMAND", JSON.stringify(parent));
  assert.equal(parent.status, "RETRY_LIMIT_NOT_VERIFIED", JSON.stringify(parent));

  writeFileSync(join(workspace, "MainForm.cs"), "Changed after gate.");
  const changed = await handleStop(stop, opts);
  assert.equal(changed.proofStatus, "WORKTREE_CHANGED", JSON.stringify(changed));
}));

test("Windows Git proof retains lexical artifact ownership through a worktree path alias", { skip: process.platform !== "win32" }, () => fixture(async f => {
  const { realpathSync, symlinkSync } = await import("node:fs");
  const realTree = join(f.root, "workspaces");
  const workspace = join(realTree, "streamer-content");
  await gitScratchGateFixture(workspace);
  const aliasTree = join(f.root, "workspaces-alias");
  symlinkSync(realTree, aliasTree, "junction");
  const alias = join(aliasTree, "streamer-content");
  assert.notEqual(alias, realpathSync.native(alias));
  const scratch = join(alias, ".codex-scratch", "sub-debts-surface-finish");
  const p = {
    proof: join(scratch, "iteration-proof.json"),
    receipt: join(scratch, "iteration-receipt.json"),
    baseline: join(scratch, "prior.json"),
    ledger: join(alias, ".design-with-ai", "findings-ledger.json"),
  };
  const indexRoot = join(f.root, "private-index");
  recordTurnHook({ ...f.prompt("Improve the Sub Schulden UI with design-with-ai."), cwd: alias }, { root: f.stateRoot });
  const g = runGate({ ...p, workspaceCwd: alias, nativeGateIndexRoot: indexRoot });
  assert.equal(g.exitCode, 0, JSON.stringify(g.proof.result));
  assert.equal(g.proof.projectRoot, realpathSync.native(alias));
  const stop = { ...f.stop, cwd: alias, stop_hook_active: true,
    last_assistant_message: "PARTIAL: final render remains open." };
  const options = { turnRoot: f.stateRoot, gateIndexRoot: indexRoot };
  const matched = await handleStop(stop, options);
  assert.equal(matched.status, "VERIFIED_INCOMPLETE", JSON.stringify(matched));

  const outside = join(f.root, "outside-worktree");
  mkdirSync(outside);
  writeFileSync(join(outside, "receipt.json"), readFileSync(p.receipt));
  const redirect = join(scratch, "outside");
  symlinkSync(outside, redirect, "junction");
  g.proof.receipt.path = join(redirect, "receipt.json");
  writeFileSync(p.proof, JSON.stringify(g.proof));
  const rejected = await handleStop(stop, options);
  assert.equal(rejected.proofStatus, "NO_GATE_COMMAND");
  assert.equal(rejected.gateIndexStatus, "INDEX_PROOF_FILES_UNSAFE");
}));

test("indexed Git scratch cannot follow an intermediate junction out of the selected workspace", () => fixture(async f => {
  const { symlinkSync } = await import("node:fs");
  const workspace = join(f.root, "streamer-content");
  const p = await gitScratchGateFixture(workspace);
  const indexRoot = join(f.root, "private-index");
  recordTurnHook({ ...f.prompt("Improve the Sub Schulden UI with design-with-ai."), cwd: workspace }, { root: f.stateRoot });
  const g = runGate({ ...p, workspaceCwd: workspace, nativeGateIndexRoot: indexRoot });
  assert.equal(g.exitCode, 0, JSON.stringify(g.proof.result));
  const other = join(f.root, "outside-worktree");
  mkdirSync(other);
  writeFileSync(join(other, "receipt.json"), readFileSync(p.receipt));
  const link = join(workspace, ".codex-scratch", "outside");
  symlinkSync(other, link, process.platform === "win32" ? "junction" : "dir");
  g.proof.receipt.path = join(link, "receipt.json");
  writeFileSync(p.proof, JSON.stringify(g.proof));
  const result = await handleStop({ ...f.stop, cwd: workspace }, { turnRoot: f.stateRoot, gateIndexRoot: indexRoot });
  assert.equal(result.decision, "block");
  assert.equal(result.proofStatus, "NO_GATE_COMMAND");
  assert.equal(result.gateIndexStatus, "INDEX_PROOF_FILES_UNSAFE");
}));

test("a stale unrelated index is not evidence that the current workspace is wrong", () => fixture(async f => {
  const indexRoot = join(f.root, "private-index");
  const foreign = join(f.root, "outside");
  const cwd = join(f.root, "active");
  mkdirSync(cwd);
  assert.equal(recordNativeGateProof({
    proofPath: join(foreign, ".design-with-ai", "proof.json"),
    sourceRoot: foreign, executedAt: "2000-01-01T00:00:00.000Z",
  }, { indexRoot }).recorded, true);
  recordTurnHook({ ...f.prompt("Improve the UI with design-with-ai."), cwd }, { root: f.stateRoot });
  const result = await handleStop({ ...f.stop, cwd }, { turnRoot: f.stateRoot, gateIndexRoot: indexRoot });
  assert.equal(result.status, "MISSING_VERIFIED_GATE_PROOF", JSON.stringify(result));
}));
