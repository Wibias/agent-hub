import assert from "node:assert/strict";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, rmdirSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import test from "node:test";
import { bindDesignScope } from "../scripts/codex-design-scope.mjs";
import { handleStop } from "../scripts/codex-stop-gate.mjs";
import { recordTurnHook, readTurnContext } from "../scripts/codex-turn-context.mjs";
import { initializeLedger, makeLedgerBaseline, readLedger, syncLedger } from "../scripts/findings-ledger.mjs";
import { checkProof, runGate } from "../scripts/run-iteration-gate.mjs";

async function fixture(run, { alias = false, bound = true } = {}) {
  const tmp = mkdtempSync(join(tmpdir(), "dwa-bound-workspace-baseline-"));
  const workspace = join(tmp, "workspace");
  mkdirSync(workspace);
  const cwd = alias ? join(tmp, "workspace-alias") : workspace;
  if (alias) symlinkSync(workspace, cwd, "junction");
  const turnRoot = join(tmp, "turns");
  const gateIndexRoot = join(tmp, "private-index");
  const event = { cwd, session_id: "bound-workspace-baseline", turn_id: "turn-1" };
  const baseline = join(cwd, "work", "design09", "baseline.json");
  const createProject = (name, filename = baseline) => {
    const root = join(cwd, "outputs", name);
    const design = join(root, ".design-with-ai");
    const receipt = join(design, "iteration-receipt.json");
    const proof = join(design, "iteration-proof.json");
    const ledger = join(design, "findings-ledger.json");
    mkdirSync(design, { recursive: true });
    writeFileSync(join(root, "main.rs"), "fn main() {}\n");
    initializeLedger(ledger);
    const prior = makeLedgerBaseline(readLedger(ledger), { scope: ["/briefing"], runId: "native-run" });
    mkdirSync(dirname(filename), { recursive: true });
    if (name === "pult") writeFileSync(filename, JSON.stringify(prior));
    const data = {
      schemaVersion: 1, iterationVerdict: "COMPLETE", requiresPriorBaseline: true,
      requiresFindingsLedger: true, gates: { render: "PASS", functional: "PASS" },
      changeSummary: { kind: "NO_CHANGE", rationale: "Existing UI reviewed", addressedFindingIds: [] },
      scope: [{ route: "/briefing", task: "Inspect briefing", coverage: "INSPECTED",
        semantics: { applicable: false, reason: "No guarded action" } }],
      findings: [{ id: "UX-KEEP", route: "/briefing", kind: "VISUAL", priority: "LOW", evidenceRef: "before.png",
        symptom: "Section starts aligned", acceptance: "The section remains usable", decision: "KEEP",
        disposition: "KEEP_JUSTIFIED", justification: "Reviewed the current section", after: { ref: "after.png" } }],
      openCarryover: [],
    };
    writeFileSync(receipt, JSON.stringify(data));
    syncLedger(ledger, prior, data);
    const prove = (baselinePath = filename, receiptPath = receipt) => {
      const inputs = { receipt: receiptPath, baseline: baselinePath, ledger, sourceRoot: root, workspaceCwd: cwd };
      const result = runGate({ ...inputs, proof, nativeGateIndexRoot: gateIndexRoot });
      assert.equal(result.exitCode, 0, JSON.stringify(result.proof.result));
      const recheck = checkProof({ ...inputs, checkProof: proof });
      assert.equal(recheck.completionEligible, true, JSON.stringify(recheck));
    };
    return { root, receipt, proof, ledger, prove };
  };
  try {
    recordTurnHook({
      ...event, hook_event_name: "UserPromptSubmit", prompt: "Improve the Briefing design",
    }, { root: turnRoot, preEditRoot: join(tmp, "no-preedit") });
    const target = createProject("pult");
    const bind = ({ filename = baseline, now } = {}) => bindDesignScope({
      session: event.session_id, turn: event.turn_id, mode: "start", projectRoot: target.root, baseline: filename,
    }, { root: turnRoot, now });
    if (bound) bind();
    const hint = proof => recordTurnHook({
      ...event, hook_event_name: "PostToolUse", tool_name: "functions.exec",
      tool_input: { code: "opaque execution wrapper" },
      tool_response: { content: [{ type: "text", text: JSON.stringify({ proofPath: proof }) }] },
    }, { root: turnRoot });
    const stop = async () => {
      const turn = readTurnContext(event, { root: turnRoot });
      assert.deepEqual(turn.gateCommands, []);
      return handleStop({ ...event, hook_event_name: "Stop" }, {
        turnRoot, gateIndexRoot, preEditRoot: join(tmp, "no-preedit"),
      });
    };
    await run({ tmp, cwd, workspace, target, baseline, bind, hint, stop, createProject, gateIndexRoot });
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

test("opaque rooted Rust proof accepts its exact bound baseline in the surrounding workspace", () => fixture(async f => {
  f.target.prove();
  assert.equal(existsSync(f.gateIndexRoot), false);
  const stop = await f.stop();
  assert.equal(stop.status, "VERIFIED_COMPLETE", JSON.stringify(stop));
}));

test("wrong baseline path is rejected even when its bytes are identical and its proof is valid", () => fixture(async f => {
  const other = join(dirname(f.baseline), "other.json");
  copyFileSync(f.baseline, other);
  f.target.prove(other);
  assert.equal((await f.stop()).status, "MISSING_VERIFIED_GATE_PROOF");
}));

test("the baseline exception does not admit a receipt outside the product", () => fixture(async f => {
  const receipt = join(dirname(f.baseline), "workspace-receipt.json");
  copyFileSync(f.target.receipt, receipt);
  f.target.prove(f.baseline, receipt);
  assert.equal((await f.stop()).status, "MISSING_VERIFIED_GATE_PROOF");
}));

test("replaced baseline cannot validate after the same canonical path was bound", () => fixture(async f => {
  writeFileSync(f.baseline, readFileSync(f.baseline, "utf8") + "\n");
  f.target.prove();
  assert.equal((await f.stop()).status, "MISSING_VERIFIED_GATE_PROOF");
}));

test("otherwise valid external-baseline proof still cannot belong to another product", () => fixture(async f => {
  const sibling = f.createProject("sibling");
  sibling.prove();
  assert.equal(f.hint(sibling.proof).cause, "PROOF_HINT_CANDIDATE");
  const stop = await f.stop();
  assert.equal(stop.status, "WORKSPACE_SCOPE_MISMATCH", JSON.stringify(stop));
}));

test("baseline outside the current workspace stays rejected even if it is the one explicitly bound", () => fixture(async f => {
  const other = join(f.tmp, "other-workspace", "baseline.json");
  mkdirSync(dirname(other));
  copyFileSync(f.baseline, other);
  f.bind({ filename: other });
  f.target.prove(other);
  assert.equal((await f.stop()).status, "MISSING_VERIFIED_GATE_PROOF");
}, { bound: false }));

test("a workspace junction cannot redirect the bound baseline after registration", () => fixture(async f => {
  const targetDir = join(f.tmp, "different-workspace");
  mkdirSync(targetDir);
  copyFileSync(f.baseline, join(targetDir, "baseline.json"));
  const directory = dirname(f.baseline);
  rmSync(f.baseline);
  rmdirSync(directory);
  symlinkSync(targetDir, directory, process.platform === "win32" ? "junction" : "dir");
  f.target.prove();
  assert.equal((await f.stop()).status, "MISSING_VERIFIED_GATE_PROOF");
}));

test("even an exactly bound baseline inside the workspace may not traverse a linked child directory", () => fixture(async f => {
  const directory = dirname(f.baseline);
  const targetDir = join(f.workspace, "frozen-design09");
  renameSync(directory, targetDir);
  symlinkSync(targetDir, directory, process.platform === "win32" ? "junction" : "dir");
  f.bind();
  f.target.prove();
  assert.equal((await f.stop()).status, "MISSING_VERIFIED_GATE_PROOF");
}, { bound: false }));

test("current candidate hash still rejects a Rust change after opaque proof execution", () => fixture(async f => {
  f.target.prove();
  writeFileSync(join(f.target.root, "main.rs"), "fn main() { println!(\"changed\"); }\n");
  const result = await f.stop();
  assert.equal(result.status, "MISSING_VERIFIED_GATE_PROOF");
  assert.equal(result.proofStatus, "WORKTREE_CHANGED");
}));

test("proof execution must follow the exact scope registration even for an external baseline", () => fixture(async f => {
  f.target.prove();
  const timestamp = Date.parse(JSON.parse(readFileSync(f.target.proof, "utf8")).executedAt);
  f.bind({ now: timestamp + 1 });
  const result = await f.stop();
  assert.equal(result.status, "MISSING_VERIFIED_GATE_PROOF");
  assert.equal(result.proofStatus, "PROOF_TOO_OLD");
}, { bound: false }));

test("Windows workspace alias preserves same-workspace baseline and native proof spelling", { skip: process.platform !== "win32" }, () => fixture(async f => {
  assert.equal(relative(f.cwd, f.baseline).startsWith(".."), false);
  f.target.prove();
  const stop = await f.stop();
  assert.equal(stop.status, "VERIFIED_COMPLETE", JSON.stringify(stop));
}, { alias: true }));
