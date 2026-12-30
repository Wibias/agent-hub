import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { recordTurnHook, readTurnContext } from "../scripts/codex-turn-context.mjs";
import { decideStop } from "../scripts/codex-stop-gate.mjs";
import { runGate } from "../scripts/run-iteration-gate.mjs";
import { initializeLedger, makeLedgerBaseline, readLedger, syncLedger } from "../scripts/findings-ledger.mjs";
import { bindDesignScope, inspectDesignScope, matchDesignScopeProof } from "../scripts/codex-design-scope.mjs";

function fixture(run) {
  const temp = mkdtempSync(join(tmpdir(), "dwa-requalify-"));
  const root = join(temp, "turns");
  const cwd = join(temp, "workspace");
  const product = join(cwd, "app");
  const sibling = join(cwd, "other");
  mkdirSync(product, { recursive: true });
  mkdirSync(sibling);
  let now = Date.now() - 1000;
  const session_id = "native-test-session";
  const event = (turn_id, extra = {}) => ({ session_id, turn_id, cwd, ...extra });
  const submit = (turn, prompt, extra) => recordTurnHook(
    event(turn, { hook_event_name: "UserPromptSubmit", prompt, ...extra }),
    { root, now: ++now, preEditRoot: join(temp, "pre-edit") },
  );
  const baseline = (name, scope, target = product) => {
    const file = join(target, name + ".json");
    const ledger = join(target, ".design-with-ai", "findings-ledger.json");
    mkdirSync(join(target, ".design-with-ai"), { recursive: true });
    if (!fs.existsSync(ledger)) initializeLedger(ledger);
    writeFileSync(file, JSON.stringify(makeLedgerBaseline(readLedger(ledger), { scope })));
    return file;
  };
  const bind = (turn, mode, file, target = product, session = session_id, promptRevision) => bindDesignScope(
    { session, turn, promptRevision, mode, baseline: file, projectRoot: target }, { root, now: ++now },
  );
  const stop = (turn, extra = {}) => {
    const e = event(turn, { hook_event_name: "Stop", ...extra });
    return decideStop(e, readTurnContext(e, { root, now }), { gateIndexRoot: join(temp, "no-index") });
  };
  try { return run({ root, event, submit, baseline, bind, stop, product, sibling }); }
  finally { rmSync(temp, { recursive: true, force: true }); }
}

test("Draht story expansion rejects a hand-written baseline before binding and allows a frozen retry", () => fixture(f => {
  f.submit("first", "Improve the chat design");
  f.bind("first", "start", f.baseline("initial", ["Chats"]));
  f.submit("stories", "Add story viewer and editor");
  const scope = ["Chats", "Story-Viewer", "Story-Editor"];
  const file = join(f.product, "stories-baseline.json");
  const bind = () => f.bind("stories", "expanded", file);
  const draft = { intent: "IMPROVE", scope, findings: [] };
  writeFileSync(file, JSON.stringify(draft));
  assert.throws(bind, /schemaVersion/);
  writeFileSync(file, JSON.stringify({ schemaVersion: 1, ...draft }));
  assert.throws(bind, /ledgerSnapshot/);
  assert.equal(f.stop("stories").status, "DESIGN_SCOPE_RECHECK_REQUIRED");
  f.baseline("stories-baseline", scope);
  assert.equal(bind().status, "DESIGN_SCOPE_BOUND");
}));

test("scope registration checks the snapshot hash against the product ledger", () => fixture(f => {
  f.submit("first", "Improve the chat design");
  const file = f.baseline("initial", ["Chats"]);
  const baseline = JSON.parse(readFileSync(file, "utf8"));
  baseline.ledgerSnapshot.eventsSha256 = "0".repeat(64);
  writeFileSync(file, JSON.stringify(baseline));
  assert.throws(() => f.bind("first", "start", file), /ledger prefix changed/);
}));

test("same-session scope correction reopens design review without repeating DWA or an edit verb", () => fixture(f => {
  f.submit("first", "Verbessere Add-ons und Cockpit");
  f.bind(null, "start", f.baseline("initial", ["/addons", "/cockpit"]));
  const correction = "ich meinte eigentlich das ganze design von pult, nicht nur addons und cockpit";
  const activation = f.submit("expanded", correction);
  assert.match(activation.additionalContext, /expanded/);
  const stop = f.stop("expanded");
  assert.equal(stop.decision, "block");
  assert.equal(stop.status, "DESIGN_SCOPE_RECHECK_REQUIRED");
  assert.match(stop.reason, /scope/i);
  assert.equal(f.submit("expanded", correction).cause, "SAME_DESIGN_TURN");
  const retry = f.stop("expanded", { stop_hook_active: true });
  assert.equal(retry.continue, true);
  assert.match(retry.systemMessage, /NOT_VERIFIED/);
}));

test("an expanded design scope rejects a narrow or rewritten baseline and a different product", () => fixture(f => {
  f.submit("first", "Improve the add-on panels");
  const old = f.baseline("initial", ["/addons", "/cockpit"]);
  f.bind(null, "start", old);
  const correction = "Prüfe erst den aktuellen Stand, danach überarbeite das restliche Design.";
  assert.match(f.submit("next", correction).additionalContext, /expanded/);
  assert.throws(() => f.bind("first", "expanded", old), /turn/i);
  assert.throws(() => f.bind("next", "expanded", old), /additional route/i);
  assert.throws(() => f.bind("next", "expanded", f.baseline("missing", ["/addons", "/briefing"])), /prior route/i);
  assert.throws(() => f.bind("next", "expanded", f.baseline("foreign", ["/addons", "/cockpit", "/briefing"], f.sibling), f.sibling), /same product/i);
  const expanded = f.baseline("expanded", ["/addons", "/cockpit", "/briefing"]);
  f.bind("next", "expanded", expanded);
  assert.equal(f.submit("next", correction).cause, "SAME_DESIGN_TURN");
  const scope = inspectDesignScope(f.event("next"), { root: f.root });
  assert.equal(matchDesignScopeProof(scope, { baseline: old, sourceRoot: f.product }), false);
  assert.equal(matchDesignScopeProof(scope, { baseline: expanded, sourceRoot: f.sibling }), false);
  assert.equal(matchDesignScopeProof(scope, { baseline: expanded, sourceRoot: f.product }), true);
  writeFileSync(expanded, JSON.stringify({ schemaVersion: 1, intent: "IMPROVE", scope: ["/addons"], findings: [] }));
  assert.equal(matchDesignScopeProof(scope, { baseline: expanded, sourceRoot: f.product }), false);
  assert.equal(f.stop("next").status, "MISSING_VERIFIED_GATE_PROOF");
}));

test("unchanged scope, explicit read-only questions and a different workspace do not require widening", () => fixture(f => {
  f.submit("first", "Improve the add-on panel");
  const b = f.baseline("prior", ["/addons"]);
  f.bind(null, "start", b);
  assert.equal(f.submit("read", "audit-surface: review whether the design looks aligned. Do not edit.").additionalContext, undefined);
  assert.equal(f.stop("read").status, "READ_ONLY_OR_OUT_OF_SCOPE");
  assert.equal(f.submit("elsewhere", "A different task now", { cwd: f.sibling }).additionalContext, undefined);
  assert.equal(f.stop("elsewhere", { cwd: f.sibling }).status, "READ_ONLY_OR_OUT_OF_SCOPE");
  f.submit("same", "Please continue");
  f.bind("same", "same", b);
  const scope = inspectDesignScope(f.event("same"), { root: f.root });
  assert.equal(matchDesignScopeProof(scope, { baseline: b, sourceRoot: f.product }), true);
  assert.equal(f.stop("same").status, "MISSING_VERIFIED_GATE_PROOF");
  f.submit("question", "And why was that done?");
  f.bind("question", "inspect", null, null);
  assert.equal(f.stop("question").status, "READ_ONLY_OR_OUT_OF_SCOPE");
}));

test("Stop rejects a valid freshly executed narrow proof after scope expansion and accepts full coverage", () => fixture(f => {
  const cwd = f.event("next").cwd;
  const artifacts = join(f.product, ".design-with-ai");
  mkdirSync(artifacts);
  mkdirSync(join(f.product, "src"));
  writeFileSync(join(f.product, "Cargo.toml"), "[package]\nname = \"native-review-fixture\"\nversion = \"0.1.0\"\n");
  writeFileSync(join(f.product, "src", "main.rs"), "fn main() {}\n");
  const ledger = join(artifacts, "findings-ledger.json");
  initializeLedger(ledger);
  const freeze = (name, scope) => {
    const file = join(artifacts, name + ".json");
    writeFileSync(file, JSON.stringify(makeLedgerBaseline(readLedger(ledger), { scope, runId: name })));
    return file;
  };
  f.submit("first", "Improve the add-ons design", { cwd });
  const narrow = freeze("initial", ["/addons"]);
  f.bind(null, "start", narrow);
  f.submit("next", "I meant the entire design", { cwd });
  const expanded = freeze("expanded", ["/addons", "/briefing"]);
  f.bind("next", "expanded", expanded);
  function proofFor(baseline, scope) {
    const receipt = baseline.replace(".json", "-receipt.json");
    const proof = baseline.replace(".json", "-proof.json");
    const data = {
      schemaVersion: 1, requiresPriorBaseline: true, requiresFindingsLedger: true, iterationVerdict: "COMPLETE",
      gates: { render: "PASS", functional: "PASS" },
      changeSummary: { kind: "NO_CHANGE", rationale: "Existing UI reviewed", addressedFindingIds: [] },
      scope: scope.map(route => ({ route, task: "Inspect", coverage: "INSPECTED",
        semantics: { applicable: false, reason: "No guarded action" } })),
      findings: scope.map((route, index) => ({ id: "UX-KEEP-" + index, route, kind: "VISUAL", priority: "LOW", evidenceRef: "before-" + index + ".png", symptom: "Section starts aligned", acceptance: "The section remains usable", decision: "KEEP", disposition: "KEEP_JUSTIFIED", justification: "Reviewed the current section", after: { ref: "section-" + index + ".png" } })), openCarryover: [],
    };
    writeFileSync(receipt, JSON.stringify(data));
    syncLedger(ledger, JSON.parse(readFileSync(baseline, "utf8")), data);
    const result = runGate({ receipt, baseline, ledger, sourceRoot: f.product, proof, workspaceCwd: cwd,
      nativeGateIndexRoot: join(f.root, "fixture-index") });
    assert.equal(result.exitCode, 0, JSON.stringify(result.proof.result));
    assert.equal(recordTurnHook(f.event("next", { cwd, hook_event_name: "PostToolUse", tool_name: "functions.exec",
      tool_input: { code: "opaque execution wrapper" }, tool_response: { content: [] },
    }), { root: f.root }).recorded, false);
  }
  proofFor(narrow, ["/addons"]);
  const missed = f.stop("next", { cwd });
  assert.equal(missed.decision, "block");
  assert.equal(missed.proofStatus, "DESIGN_SCOPE_BASELINE_MISMATCH");
  proofFor(expanded, ["/addons", "/briefing"]);
  assert.equal(f.stop("next", { cwd }).status, "VERIFIED_COMPLETE");
}));

test("a new workspace starts its own task and returning preserves the original one", () => fixture(f => {
  f.submit("first", "Improve the add-ons design");
  const a = f.baseline("a-original", ["/addons"]);
  f.bind("first", "start", a);
  const other = { cwd: f.sibling };
  assert.match(f.submit("new", "Improve the design of this project", other).additionalContext, /--mode start/);
  const b = f.baseline("b-original", ["/landing"], f.sibling);
  f.bind("new", "start", b, f.sibling);
  assert.match(f.submit("b-next", "I meant all the screens", other).additionalContext, /expanded/);
  assert.equal(f.stop("b-next", other).status, "DESIGN_SCOPE_RECHECK_REQUIRED");
  assert.match(f.submit("a-next", "Continue this project").additionalContext, /expanded/);
  f.bind("a-next", "same", a);
  const result = inspectDesignScope(f.event("a-next"), { root: f.root });
  assert.equal(matchDesignScopeProof(result, { baseline: a, sourceRoot: f.product }), true);
  assert.equal(matchDesignScopeProof(result, { baseline: b, sourceRoot: f.sibling }), false);
}));

test("a real user steering message reopens a bound scope even when Codex keeps the same turn ID", () => fixture(f => {
  const narrow = "Improve the add-ons design";
  f.submit("t1", narrow);
  const old = f.baseline("narrow", ["/addons"]);
  f.bind("t1", "start", old);
  assert.equal(f.submit("t1", narrow).cause, "SAME_DESIGN_TURN");
  const steered = f.submit("t1", "I meant the entire design").additionalContext;
  assert.match(steered, /expanded/);
  const pending = inspectDesignScope(f.event("t1"), { root: f.root });
  assert.equal(matchDesignScopeProof(pending, { baseline: old, sourceRoot: f.product }), false);
  assert.equal(f.stop("t1").status, "DESIGN_SCOPE_RECHECK_REQUIRED");
  const expanded = f.baseline("steered", ["/addons", "/briefing"]);
  assert.throws(() => f.bind("t1", "same", old), /current prompt revision/);
  const revision = steered.match(/--prompt-revision ([a-f0-9]{64})/)[1];
  f.bind("t1", "expanded", expanded, f.product, undefined, revision);
  assert.equal(matchDesignScopeProof(inspectDesignScope(f.event("t1"), { root: f.root }),
    { baseline: expanded, sourceRoot: f.product }), true);
}));

test("bound product follows a new native turn into a descendant but not a sibling", () => fixture(f => {
  const subdir = join(f.product, "src");
  mkdirSync(subdir);
  f.submit("first", "Improve the add-ons design");
  f.bind("first", "start", f.baseline("initial", ["/addons"]));
  assert.equal(f.submit("sibling", "I meant the entire design", { cwd: f.sibling }).additionalContext, undefined);
  const local = { cwd: subdir };
  assert.match(f.submit("local", "I meant the entire design", local).additionalContext, /expanded/);
  assert.equal(f.stop("local", local).status, "DESIGN_SCOPE_RECHECK_REQUIRED");
  const expanded = f.baseline("expanded", ["/addons", "/briefing"]);
  f.bind("local", "expanded", expanded);
  const state = inspectDesignScope(f.event("local", local), { root: f.root });
  assert.equal(matchDesignScopeProof(state, { baseline: expanded, sourceRoot: f.product }), true);
}));

for (const failingWrite of [1, 2]) {
  test("failed scope publication write " + failingWrite + " cannot leave the older same-turn decision usable", t => fixture(f => {
    f.submit("steered", "Improve the add-ons design");
    const narrow = f.baseline("initial", ["/addons"]);
    f.bind("steered", "start", narrow);
    const renamed = fs.renameSync;
    let writes = 0;
    const fault = t.mock.method(fs, "renameSync", (from, to) => {
      if (to.startsWith(f.root) && /scope-[a-f0-9]{64}\.json$/.test(to) &&
          ++writes === failingWrite) throw new Error("Scope write fault");
      return renamed(from, to);
    });
    syncBuiltinESMExports();
    try {
      assert.equal(f.submit("steered", "I meant the entire design").recorded, true);
      assert.equal(f.stop("steered").status, "DESIGN_SCOPE_RECHECK_REQUIRED");
      assert.equal(f.stop("steered", { stop_hook_active: true }).continue, true);
    } finally {
      fault.mock.restore();
      syncBuiltinESMExports();
    }
    const retried = f.submit("steered", "I meant the entire design");
    const revision = retried.additionalContext.match(/--prompt-revision ([a-f0-9]{64})/)[1];
    const expanded = f.baseline("expanded", ["/addons", "/briefing"]);
    f.bind("steered", "expanded", expanded, f.product, undefined, revision);
    assert.equal(f.stop("steered").status, "MISSING_VERIFIED_GATE_PROOF");
  }));
}

test("switching to the already bound product folder preserves its active scope", () => fixture(f => {
  f.submit("first", "Improve the add-ons design");
  const baseline = f.baseline("a-original", ["/addons"]);
  f.bind("first", "start", baseline);
  assert.match(f.submit("in-product", "I meant the entire design", { cwd: f.product }).additionalContext, /expanded/);
  const expanded = f.baseline("a-expanded", ["/addons", "/briefing"]);
  f.bind("in-product", "expanded", expanded);
  assert.match(f.submit("back", "Continue this project").additionalContext, /expanded/);
  f.bind("back", "same", expanded);
  assert.equal(matchDesignScopeProof(inspectDesignScope(f.event("back"), { root: f.root }),
    { baseline: expanded, sourceRoot: f.product }), true);
}));
