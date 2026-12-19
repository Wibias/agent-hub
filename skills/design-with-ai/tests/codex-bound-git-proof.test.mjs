import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { bindDesignScope } from "../scripts/codex-design-scope.mjs";
import { handleStop } from "../scripts/codex-stop-gate.mjs";
import { recordTurnHook, readTurnContext } from "../scripts/codex-turn-context.mjs";
import { initializeLedger, makeLedgerBaseline, readLedger, syncLedger } from "../scripts/findings-ledger.mjs";
import { runGate } from "../scripts/run-iteration-gate.mjs";

async function fixture(run) {
  const tmp = mkdtempSync(join(tmpdir(), "dwa-bound-git-proof-"));
  const workspace = join(tmp, "workspace");
  const indexRoot = join(tmp, "index");
  const turnRoot = join(tmp, "turns");
  const scratch = join(workspace, ".codex-scratch", "evidence");
  const event = { cwd: workspace, session_id: "bound-git", turn_id: "turn-1" };
  const git = (...args) => {
    const r = spawnSync("git", ["-C", workspace, "-c", "core.hooksPath=" + join(tmp, "no-hooks"), ...args],
      { encoding: "utf8", windowsHide: true });
    assert.equal(r.status, 0, r.stderr);
  };
  const project = (name, { alias = false } = {}) => {
    const spelling = alias ? join(tmp, "workspace-alias") : workspace;
    if (alias) symlinkSync(workspace, spelling, "junction");
    const product = name ? join(spelling, name) : spelling;
    const design = join(product, ".design-with-ai");
    mkdirSync(design, { recursive: true });
    const ledger = join(design, "findings-ledger.json");
    const baseline = join(design, "baseline.json");
    const output = join(spelling, ".codex-scratch", "evidence");
    const receipt = join(output, (name || "root") + "-receipt.json");
    const proof = join(output, (name || "root") + "-proof.json");
    const route = "/" + (name || "root");
    const record = {
      schemaVersion: 1, iterationVerdict: "COMPLETE", requiresPriorBaseline: true,
      requiresFindingsLedger: true, gates: { render: "PASS", functional: "PASS" },
      changeSummary: { kind: "NO_CHANGE", rationale: "Existing UI reviewed", addressedFindingIds: [] },
      scope: [{ route, task: "Inspect the existing surface", coverage: "INSPECTED",
        semantics: { applicable: false, reason: "No guarded action" } }],
      findings: [{ id: "UX-KEEP", route, kind: "VISUAL", priority: "LOW", evidenceRef: "before.png",
        symptom: "Section starts aligned", acceptance: "The section remains usable", decision: "KEEP",
        disposition: "KEEP_JUSTIFIED", justification: "Reviewed the current section", after: { ref: "after.png" } }],
      openCarryover: [],
    };
    initializeLedger(ledger);
    const prior = makeLedgerBaseline(readLedger(ledger), { scope: [route], runId: "start" });
    writeFileSync(baseline, JSON.stringify(prior));
    writeFileSync(receipt, JSON.stringify(record));
    syncLedger(ledger, prior, record);
    const prove = () => {
      const result = runGate({ receipt, baseline, ledger, proof, workspaceCwd: product, nativeGateIndexRoot: indexRoot });
      assert.equal(result.exitCode, 0, JSON.stringify(result.proof.result));
      assert.equal(result.proof.sourceRoot, null);
      assert.equal(realpathSync.native(result.proof.projectRoot), realpathSync.native(workspace));
      return result.proof;
    };
    return { product, ledger, baseline, receipt, proof, prove };
  };
  try {
    mkdirSync(scratch, { recursive: true });
    git("init", "--quiet");
    writeFileSync(join(workspace, "README.md"), "# Fixture\n");
    git("add", "README.md");
    git("-c", "user.name=Scope test", "-c", "user.email=scope@example.invalid",
      "-c", "commit.gpgsign=false", "commit", "--quiet", "-m", "Fixture");
    recordTurnHook({ ...event, hook_event_name: "UserPromptSubmit", prompt: "Improve the design" }, { root: turnRoot });
    const bind = ({ product, baseline }, now = Date.now()) => bindDesignScope({
      session: event.session_id, turn: event.turn_id, mode: "start", projectRoot: product, baseline,
    }, { root: turnRoot, now });
    const stop = (gateIndexRoot = indexRoot) =>
      handleStop({ ...event, hook_event_name: "Stop" }, { turnRoot, gateIndexRoot });
    const report = () => readTurnContext(event, { root: turnRoot });
    const noteCommand = ({ receipt, baseline, ledger, proof }) => recordTurnHook({
      ...event, hook_event_name: "PostToolUse", tool_name: "exec_command",
      tool_input: { command: `node run-iteration-gate.mjs --receipt "${receipt}" --baseline "${baseline}" --ledger "${ledger}" --proof "${proof}"` },
      tool_response: { exit_code: 0 },
    }, { root: turnRoot });
    await run({ project, bind, stop, report, noteCommand, tmp });
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

test("bound Git root still discovers an opaque indexed proof in worktree scratch", () => fixture(async f => {
  const p = f.project();
  f.bind(p);
  p.prove();
  assert.deepEqual(f.report().gateCommands, []);
  const stop = await f.stop();
  assert.equal(stop.status, "VERIFIED_COMPLETE", JSON.stringify(stop));
}));

test("Git fingerprint remains at the worktree root while Stop uses the bound subproduct ledger", () => fixture(async f => {
  const p = f.project("product");
  const sibling = f.project("sibling");
  f.bind(p);
  sibling.prove();
  const foreign = await f.stop();
  assert.equal(foreign.status, "MISSING_VERIFIED_GATE_PROOF", JSON.stringify(foreign));
  p.prove();
  assert.deepEqual(f.report().gateCommands, []);
  const indexed = await f.stop();
  assert.equal(indexed.status, "VERIFIED_COMPLETE", JSON.stringify(indexed));
  assert.equal(f.noteCommand(p).cause, "GATE_CANDIDATE");
  const direct = await f.stop(join(f.tmp, "missing-index"));
  assert.equal(direct.status, "VERIFIED_COMPLETE", JSON.stringify(direct));
}));

test("nested Git proof preserves its Windows lexical artifact and ledger paths", { skip: process.platform !== "win32" }, () => fixture(async f => {
  const p = f.project("product", { alias: true });
  f.bind(p);
  p.prove();
  const indexed = await f.stop();
  assert.equal(indexed.status, "VERIFIED_COMPLETE", JSON.stringify(indexed));
}));

test("indexed Git proof does not complete a later scope registration", () => fixture(async f => {
  const p = f.project("product");
  const proof = p.prove();
  f.bind(p, Date.parse(proof.executedAt) + 1);
  const stop = await f.stop();
  assert.equal(stop.status, "MISSING_VERIFIED_GATE_PROOF", JSON.stringify(stop));
  assert.equal(stop.proofStatus, "PROOF_TOO_OLD", JSON.stringify(stop));
}));
