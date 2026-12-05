import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { decideStop, inspectTurnTranscript, handleStop } from "../scripts/codex-stop-gate.mjs";
import { runGate } from "../scripts/run-iteration-gate.mjs";

async function fixture(run) {
  const dir = mkdtempSync(join(tmpdir(), "codex-design-stop-test-"));
  const transcript = join(dir, "session.jsonl");
  const receipt = join(dir, "receipt.json");
  const baseline = join(dir, "prior.json");
  const proof = join(dir, "proof.json");
  const defaultEvent = {
    hook_event_name: "Stop", session_id: "s1", turn_id: "t1",
    stop_hook_active: false, cwd: dir, transcript_path: transcript,
    last_assistant_message: "Implementation done.",
  };
  const prompt = (value) => ({ type: "event_msg", payload: { type: "user_message", message: value } });
  const call = (name, command) => ({
    type: "response_item",
    payload: { type: "function_call", name, call_id: "abc", arguments: JSON.stringify({ command }) },
  });
  const write = (events) => writeFileSync(transcript, events.map(JSON.stringify).join("\n") + "\n");
  const putReceipt = (verdict = "COMPLETE") => {
    const v = {
      schemaVersion: 1, requiresPriorBaseline: true, iterationVerdict: verdict,
      gates: { render: "PASS", functional: "PASS" },
      changeSummary: { kind: "NO_CHANGE", rationale: "Existing setting grouping is appropriate", addressedFindingIds: [] },
      scope: [{
        route: "/settings", task: "Inspect existing setup form", coverage: "INSPECTED",
        semantics: { applicable: false, reason: "No queue or guarded publishing" },
      }],
      findings: [{
        id: "UX-KEEP", route: "/settings", symptom: "Settings hierarchy",
        acceptance: "Existing hierarchy is usable", decision: "KEEP",
        disposition: "KEEP_JUSTIFIED", justification: "Current inspected state is usable",
        after: { ref: "current-settings.png" },
      }],
      openCarryover: [],
    };
    if (verdict !== "COMPLETE") v.verdictReason = "Some runtime acceptance remains unverified";
    writeFileSync(receipt, JSON.stringify(v));
    writeFileSync(baseline, JSON.stringify({
      schemaVersion: 1, intent: "IMPROVE", scope: ["/settings"], findings: [],
    }));
  };
  try { return await run({ dir, transcript, receipt, baseline, proof,
    event: defaultEvent, prompt, call, write, putReceipt }); }
  finally { rmSync(dir, { recursive: true, force: true }); }
}

test("one automatic continuation for a short German design improvement prompt", () => fixture(async (f) => {
  f.write([f.prompt("Nutze design-with-ai. Verbessere die bestehende UI.")]);
  const result = await handleStop(f.event);
  assert.equal(result.decision, "block");
  assert.match(result.reason, /--check-proof/);
}));

test("second Stop after automatic continuation is never blocked again", () => fixture(async (f) => {
  f.write([f.prompt("Verbessere mit design-with-ai die UI.")]);
  const result = await handleStop({ ...f.event, stop_hook_active: true });
  assert.equal(result.continue, true);
  assert.match(result.systemMessage, /NOT_VERIFIED/);
}));

test("read-only UX critique and unrelated coding tasks do not require gates", () => fixture(async (f) => {
  for (const p of [
    "Bewerte mit design-with-ai die aktuelle Seite.",
    "audit-surface standard mit design-with-ai",
    "Fix the backend Redis connection.",
  ]) {
    f.write([f.prompt(p)]);
    const result = await handleStop(f.event);
    assert.equal(result.continue, true, p);
  }
}));

test("old skill and gate calls in earlier turn are never valid proof for the next one", () => fixture(async (f) => {
  f.write([
    f.prompt("Verbessere das Dashboard mit design-with-ai."),
    f.call("exec_command", "node scripts/run-iteration-gate.mjs --receipt old.json --proof old-proof.json"),
    f.prompt("Debugge den Backend-Server."),
  ]);
  const report = await inspectTurnTranscript(f.transcript);
  assert.equal(report.gateCommands.length, 0);
  assert.equal(report.userPrompt, "Debugge den Backend-Server.");
  assert.equal((await handleStop(f.event)).continue, true);
}));

test("implicit skill path read triggers gate for an ordinary UI improvement", () => fixture(async (f) => {
  f.write([
    f.prompt("Improve the existing UI without redesigning it."),
    f.call("exec_command", 'Get-Content "/workspace/.agents/skills/design-with-ai/SKILL.md"'),
  ]);
  assert.equal((await handleStop(f.event)).decision, "block");
}));

test("valid complete proof from a real runner satisfies Stop hook", () => fixture(async (f) => {
  f.putReceipt();
  const result = runGate({ receipt: f.receipt, baseline: f.baseline, proof: f.proof, workspaceCwd: f.dir });
  assert.equal(result.exitCode, 0);
  const command = 'node "skills/design-with-ai/scripts/run-iteration-gate.mjs" --receipt "' +
    f.receipt + '" --baseline "' + f.baseline + '" --proof "' + f.proof + '"';
  f.write([f.prompt("Verbessere mit design-with-ai die Einstellungen."), f.call("exec_command", command)]);
  const report = await inspectTurnTranscript(f.transcript);
  assert.equal(report.gateCommands.length, 1);
  const verdict = await handleStop(f.event);
  assert.equal(verdict.continue, true, JSON.stringify(verdict));
  const retried = await handleStop({ ...f.event, stop_hook_active: true });
  assert.equal(retried.continue, true);
  assert.equal(retried.systemMessage, undefined);
}));

test("Codex exec_command arrays are accepted as current-turn validator invocations", () => fixture(async (f) => {
  f.putReceipt();
  assert.equal(runGate({ receipt: f.receipt, baseline: f.baseline, proof: f.proof, workspaceCwd: f.dir }).exitCode, 0);
  const command = 'node run-iteration-gate.mjs --receipt "' + f.receipt +
    '" --baseline "' + f.baseline + '" --proof "' + f.proof + '"';
  const arrayCall = {
    type: "response_item", payload: {
      type: "function_call", name: "exec_command", call_id: "cmd-array",
      arguments: JSON.stringify({ cmd: ["bash", "-lc", command] }),
    },
  };
  f.write([f.prompt("Improve the current UI with design-with-ai."), arrayCall]);
  assert.equal((await inspectTurnTranscript(f.transcript)).gateCommands.length, 1);
  const verdict = await handleStop(f.event);
  assert.equal(verdict.continue, true, JSON.stringify(verdict));
}));

test("Git project Stop cannot accept legacy proof before durable history is initialized", () => fixture(async (f) => {
  f.putReceipt();
  const run = runGate({ receipt: f.receipt, baseline: f.baseline, proof: f.proof,
    workspaceCwd: f.dir });
  assert.equal(run.exitCode, 0);
  mkdirSync(join(f.dir, ".git"));
  const command = 'node run-iteration-gate.mjs --receipt "' + f.receipt +
    '" --baseline "' + f.baseline + '" --proof "' + f.proof + '"';
  f.write([f.prompt("Verbessere die UI mit design-with-ai."), f.call("exec_command", command)]);
  const decision = await handleStop(f.event);
  assert.equal(decision.decision, "block");
  assert.match(decision.reason, /initialize or locate the canonical/);
  assert.equal((await handleStop({ ...f.event, stop_hook_active: true })).continue, true);
}));

test("current valid PARTIAL with missing gates requires a continuation even without known open findings", () => fixture(async (f) => {
  f.putReceipt("PARTIAL");
  assert.equal(runGate({ receipt: f.receipt, baseline: f.baseline, proof: f.proof, workspaceCwd: f.dir }).exitCode, 0);
  const command = 'node run-iteration-gate.mjs --receipt "' + f.receipt +
    '" --baseline "' + f.baseline + '" --proof "' + f.proof + '"';
  f.write([f.prompt("Verbessere mit design-with-ai die Einstellungen."), f.call("exec_command", command)]);
  const verdict = await handleStop({ ...f.event, last_assistant_message: "PARTIAL: noch offen." });
  assert.equal(verdict.decision, "block", JSON.stringify(verdict));
  assert.equal(verdict.status, "ACTIONABLE_PARTIAL_CONTINUATION");
  assert.match(verdict.reason, /RUN_GATES/);
  assert.doesNotMatch(verdict.reason, /finding null/);
  const oneRetry = await handleStop({ ...f.event, stop_hook_active: true, last_assistant_message: "PARTIAL: noch offen." });
  assert.equal(oneRetry.continue, true);
  assert.equal(oneRetry.status, "VERIFIED_INCOMPLETE");
  assert.equal((await handleStop(f.event)).decision, "block");
}));

test("Stop requests one real next action even when a PARTIAL gate proof is valid", () => fixture(async f => {
  f.putReceipt("PARTIAL");
  const base = JSON.parse(readFileSync(f.baseline, "utf8"));
  base.findings.push({
    id: "UX-VISUAL", route: "/settings", kind: "VISUAL", priority: "MEDIUM",
    symptom: "Text crowds a divider", acceptance: "Readable separation in compact view",
    evidenceRef: "render/earlier.png",
  });
  const payload = JSON.parse(readFileSync(f.receipt, "utf8"));
  payload.findings.push({
    id: "UX-VISUAL", route: "/settings", kind: "VISUAL", priority: "MEDIUM",
    symptom: "Text crowds a divider", acceptance: "Readable separation in compact view",
    decision: "Investigate current compact rendering", disposition: "UNVERIFIED",
    reason: "Latest compact screenshot not inspected yet",
  });
  payload.openCarryover.push("UX-VISUAL");
  writeFileSync(f.baseline, JSON.stringify(base));
  writeFileSync(f.receipt, JSON.stringify(payload));
  const result = runGate({
    receipt: f.receipt, baseline: f.baseline, proof: f.proof, workspaceCwd: f.dir,
  });
  assert.equal(result.exitCode, 0);
  const command = 'node run-iteration-gate.mjs --receipt "' + f.receipt +
    '" --baseline "' + f.baseline + '" --proof "' + f.proof + '"';
  f.write([f.prompt("Verbessere mit design-with-ai die aktuelle UI."), f.call("exec_command", command)]);
  const verdict = await handleStop({
    ...f.event, last_assistant_message: "PARTIAL: nicht alles geprüft.",
  });
  assert.equal(verdict.decision, "block", JSON.stringify(verdict));
  assert.equal(verdict.status, "ACTIONABLE_PARTIAL_CONTINUATION");
  assert.match(verdict.reason, /VERIFY_CURRENT/);
  assert.match(verdict.reason, /UX-VISUAL/);
  const retried = await handleStop({
    ...f.event, stop_hook_active: true,
    last_assistant_message: "PARTIAL: nicht alles geprüft.",
  });
  assert.equal(retried.continue, true);
  assert.equal(retried.status, "VERIFIED_INCOMPLETE");
}));

test("a real evidence-backed blocker may end a PARTIAL Stop without another automatic retry", () => fixture(async f => {
  f.putReceipt("PARTIAL");
  const base = JSON.parse(readFileSync(f.baseline, "utf8"));
  base.findings.push({
    id: "UX-VISUAL", route: "/settings", kind: "VISUAL", priority: "MEDIUM",
    symptom: "Text crowds a divider", acceptance: "Readable separation in compact view",
    evidenceRef: "render/earlier.png",
  });
  const payload = JSON.parse(readFileSync(f.receipt, "utf8"));
  payload.findings.push({
    id: "UX-VISUAL", route: "/settings", kind: "VISUAL", priority: "MEDIUM",
    symptom: "Text crowds a divider", acceptance: "Readable separation in compact view",
    decision: "Await authorized capture", disposition: "UNVERIFIED",
    reason: "The graphical desktop cannot be accessed",
  });
  payload.openCarryover.push("UX-VISUAL");
  payload.visualCarryoverReviews = [{
    findingId: "UX-VISUAL", status: "NOT_VERIFIED",
    reason: "Authorized UI automation process cannot reach the desktop",
    evidenceRef: "logs/capture-denied.txt",
    nextStep: "Run capture in a user-approved interactive session",
  }];
  writeFileSync(f.baseline, JSON.stringify(base));
  writeFileSync(f.receipt, JSON.stringify(payload));
  assert.equal(runGate({
    receipt: f.receipt, baseline: f.baseline, proof: f.proof, workspaceCwd: f.dir,
  }).exitCode, 0);
  const command = 'node run-iteration-gate.mjs --receipt "' + f.receipt +
    '" --baseline "' + f.baseline + '" --proof "' + f.proof + '"';
  f.write([f.prompt("Verbessere mit design-with-ai die aktuelle UI."), f.call("exec_command", command)]);
  const verdict = await handleStop({
    ...f.event, last_assistant_message: "PARTIAL: nicht alles geprüft.",
  });
  assert.equal(verdict.continue, true, JSON.stringify(verdict));
  assert.equal(verdict.status, "VERIFIED_INCOMPLETE");
}));

test("stale proof after changes to receipt cannot be reused", () => fixture(async (f) => {
  f.putReceipt();
  runGate({ receipt: f.receipt, baseline: f.baseline, proof: f.proof, workspaceCwd: f.dir });
  const receiptObject = JSON.parse(readFileSync(f.receipt, "utf8"));
  receiptObject.findings[0].acceptance = "New value";
  writeFileSync(f.receipt, JSON.stringify(receiptObject));
  f.write([
    f.prompt("Verbessere mit design-with-ai die Einstellungen."),
    f.call("exec_command", 'node run-iteration-gate.mjs --receipt "' + f.receipt +
      '" --baseline "' + f.baseline + '" --proof "' + f.proof + '"'),
  ]);
  assert.equal((await handleStop(f.event)).decision, "block");
}));

test("invalid PARTIAL receipt with nonzero validator exit does not satisfy the Stop hook", () => fixture(async (f) => {
  f.putReceipt("PARTIAL");
  const invalid = JSON.parse(readFileSync(f.receipt, "utf8"));
  invalid.findings[0].disposition = "PERSISTS";
  invalid.findings[0].reason = "Still open";
  // Deliberately omit the required openCarryover ID so the real validator exits 1.
  writeFileSync(f.receipt, JSON.stringify(invalid));
  assert.equal(runGate({ receipt: f.receipt, baseline: f.baseline, proof: f.proof, workspaceCwd: f.dir }).exitCode, 1);
  const command = 'node run-iteration-gate.mjs --receipt "' + f.receipt +
    '" --baseline "' + f.baseline + '" --proof "' + f.proof + '"';
  f.write([f.prompt("Verbessere mit design-with-ai die Einstellungen."), f.call("exec_command", command)]);
  assert.equal((await handleStop({
    ...f.event, last_assistant_message: "PARTIAL: noch offen.",
  })).decision, "block");
}));

test("gate path mentioned in prompt or echo output is not process proof", () => fixture(async (f) => {
  f.write([
    f.prompt("Verbessere mit design-with-ai die UI."),
    f.call("exec_command", 'echo "node run-iteration-gate.mjs --receipt /x.json --proof /y.json"'),
  ]);
  assert.equal((await handleStop(f.event)).decision, "block");
}));

test("transcript missing or unscoped cannot force unrelated work to continue", async () => {
  assert.equal((await handleStop({
    hook_event_name: "Stop", cwd: tmpdir(), turn_id: "t", transcript_path: join(tmpdir(), "missing.jsonl"),
  })).continue, true);
  assert.equal(decideStop({ hook_event_name: "Stop", cwd: tmpdir(), turn_id: "t" },
    { userBoundary: false, userPrompt: "", gateCommands: [] }).continue, true);
});

test("an explicit structural route cannot finish using a green legacy proof", () => fixture(async f => {
  f.putReceipt();
  assert.equal(runGate({receipt:f.receipt,baseline:f.baseline,proof:f.proof,workspaceCwd:f.dir}).exitCode,0);
  const command='node scripts/run-iteration-gate.mjs --receipt "'+f.receipt+'" --baseline "'+f.baseline+'" --proof "'+f.proof+'"';
  f.write([f.prompt("Use design-with-ai redesign-existing. Improve the UI."),f.call("exec_command",command)]);
  const result=await handleStop(f.event);
  assert.equal(result.decision,"block");
  assert.equal(result.proofStatus,"STRUCTURAL_RECEIPT_REQUIRED");
  assert.match(result.reason,/--require-structural/);
}));
test("explicit motion build is a modifying structural route",()=>fixture(async f=>{
  f.write([f.prompt("design-with-ai motion-build")]);
  assert.equal((await handleStop(f.event)).decision,"block");
}));

test("observed broad German design assignment cannot finish with a green mechanical legacy proof", () => fixture(async f => {
  f.putReceipt();
  assert.equal(runGate({receipt:f.receipt,baseline:f.baseline,proof:f.proof,workspaceCwd:f.dir}).exitCode,0);
  const command='node scripts/run-iteration-gate.mjs --receipt "'+f.receipt+'" --baseline "'+f.baseline+'" --proof "'+f.proof+'"';
  f.write([f.prompt("Nutze design-with-ai, um die Positionsauslosung der Bruchchallenge gestalterisch und funktional zu verbessern."),f.call("exec_command",command)]);
  const result=await handleStop(f.event);
  assert.equal(result.decision,"block");
  assert.equal(result.proofStatus,"STRUCTURAL_RECEIPT_REQUIRED");
}));

test("explicit authored art scope cannot finish with a green UI-only proof", () => fixture(async f => {
  f.putReceipt();
  assert.equal(runGate({receipt:f.receipt,baseline:f.baseline,proof:f.proof,workspaceCwd:f.dir}).exitCode,0);
  const command='node scripts/run-iteration-gate.mjs --receipt "'+f.receipt+'" --baseline "'+f.baseline+'" --proof "'+f.proof+'"';
  const structural = [
    "Nutze design-with-ai, um Sub Schulden gestalterisch weiterzuentwickeln. Die Bedienung soll erhalten bleiben. Überarbeite die vorhandenen Hintergründe, Assets oder Szenen, damit Lobby, Spiel und Ergebnis als eine zusammenhängende visuelle Welt lesbar werden. Belass es nicht bei einer UI-Reparatur.",
    "Use design-with-ai. Rework the existing scene composition.",
    "Nutze den aktualisierten design-with-ai-Skill und führe die Designverbesserung von Sub Schulden fort. Die bisherigen funktionalen Verbesserungen bleiben erhalten. Konzentriere dich diesmal insbesondere auf Assets, Hintergründe, visuelle Identität und die Konsistenz sämtlicher Modulansichten. Arbeite eigenständig und schließe die gestalterische Verbesserung ab.",
    "Verbessere die vorhandenen Assets",
    "Erstelle neue Assets",
  ];
  const readsSkill = f.call("exec_command", 'Get-Content "/workspace/.agents/skills/design-with-ai/SKILL.md"');
  for (const prompt of structural) {
    f.write([f.prompt(prompt),readsSkill,f.call("exec_command",command)]);
    const result=await handleStop(f.event);
    assert.equal(result.decision,"block",prompt);
    assert.equal(result.proofStatus,"STRUCTURAL_RECEIPT_REQUIRED",prompt);
  }
  for (const prompt of [
    "Nutze den aktualisierten design-with-ai-Skill und verbessere das nächste Modul eigenständig.",
    "Use design-with-ai improve-existing quick. Fix the cropped background on mobile without reworking any artwork.",
    "Nutze design-with-ai improve-existing quick und behebe den abgeschnittenen Titel, ohne die Assets zu überarbeiten.",
  ]) {
    f.write([f.prompt(prompt),f.call("exec_command",command)]);
    assert.equal((await handleStop(f.event)).continue,true);
  }
}));
