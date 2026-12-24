import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { execFileSync } from "../../../lib/spawn.mjs";
import { recordReceipt } from "../scripts/change-receipt.mjs";
import { handleStop } from "../scripts/codex-stop-gate.mjs";
import { recordTurnHook } from "../scripts/codex-turn-context.mjs";

const POLISH = "Polish the settings screen with design-with-ai.";

function turn(t, prompt = POLISH) {
  const temp = mkdtempSync(join(tmpdir(), "dwa-stop-compact-"));
  t.after(() => rmSync(temp, { recursive: true, force: true, maxRetries: 5 }));
  const dir = join(temp, "project");
  const turnRoot = join(temp, "turns");
  const git = (...args) => execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@example.invalid",
    "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const write = (path, content) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  };
  mkdirSync(dir);
  git("init", "-q", "-b", "main");
  write("src/ui/settings.css", "a{}\n");
  git("add", ".");
  git("commit", "-qm", "base");
  git("update-ref", "refs/remotes/origin/main", "HEAD");
  git("switch", "-qc", "work");
  const native = { session_id: "s1", turn_id: "t1", cwd: dir };
  const submit = (text = prompt, turn_id = "t1", now = Date.now()) => recordTurnHook(
    { ...native, turn_id, hook_event_name: "UserPromptSubmit", prompt: text },
    { root: turnRoot, preEditRoot: join(temp, "phases"), now });
  const edit = (content = "a{color:red}\n") => {
    write("src/ui/settings.css", content);
    write("shots/a.png", "a");
    write("shots/b.png", "b");
  };
  const record = (extra = {}, kind = "ISOLATED_MECHANICAL") => recordReceipt(dir, {
    workflow: "compact",
    risk: {
      visualImpact: "VISIBLE",
      affectedScope: { status: "COMPLETE", targets: ["settings"], evidenceRef: "diff" },
      baseline: { status: "INSPECTED", composition: "SOUND", evidenceRef: "before.png" },
      observations: [{ kind, evidenceRef: "diff" }],
    },
    noFindings: "Nothing off in either picture",
    views: [
      { view: "Settings", state: "dark", size: "1280x880", evidence: "shots/a.png" },
      { view: "Settings", state: "light", size: "1024x700", evidence: "shots/b.png" },
    ],
    ...extra,
  });
  const stop = (message = "Settings polished.", extra = {}) => handleStop(
    { ...native, hook_event_name: "Stop", stop_hook_active: false, transcript_path: null, last_assistant_message: message, ...extra },
    { turnRoot, gateIndexRoot: join(temp, "index"), preEditRoot: join(temp, "phases") });
  submit();
  return { dir, native, turnRoot, git, write, submit, edit, record, stop };
}
const blocked = (result, proof) => {
  assert.equal(result.decision, "block", JSON.stringify(result));
  if (proof) assert.equal(result.proofStatus, proof);
};

test("a current LOW compact receipt finishes the turn, also after a commit", async (t) => {
  const p = turn(t);
  p.edit();
  p.record();
  assert.equal((await p.stop()).status, "COMPACT_RECEIPT_CURRENT");
  p.git("add", "src");
  p.git("commit", "-qm", "change");
  assert.equal((await p.stop()).status, "COMPACT_RECEIPT_CURRENT");
});

test("a MEDIUM compact receipt without a review must be reported as PARTIAL", async (t) => {
  const p = turn(t);
  p.edit();
  p.record({}, "COMPOSITION_CHANGE");
  blocked(await p.stop(), "INCOMPLETE_NOT_DISCLOSED");
  const result = await p.stop("PARTIAL: no independent review ran.");
  assert.equal(result.status, "COMPACT_RECEIPT_CURRENT");
  assert.equal(result.proofStatus, "VERIFIED_INCOMPLETE");
});

test("without a receipt the one continuation offers the compact receipt first", async (t) => {
  const p = turn(t);
  p.edit();
  const result = await p.stop();
  blocked(result, "NO_GATE_COMMAND");
  assert.match(result.reason, /change-receipt\.mjs record/);
  assert.equal((await p.stop("Done.", { stop_hook_active: true })).status, "RETRY_LIMIT_NOT_VERIFIED");
  p.record();
  assert.equal((await p.stop("Done.", { stop_hook_active: true })).status, "COMPACT_RECEIPT_CURRENT");
});

test("a later UI edit or a receipt from an earlier turn does not pass", async (t) => {
  const p = turn(t);
  p.edit();
  p.record();
  p.write("src/ui/settings.css", "a{color:blue}\n");
  blocked(await p.stop(), "COMPACT_RECEIPT_STALE");
  p.edit();
  const { receipt } = p.record();
  p.submit(POLISH, "t2", Date.parse(receipt.recordedAt) + 1);
  blocked(await p.stop("Done.", { turn_id: "t2" }), "NO_GATE_COMMAND");
});

test("a changed receipt or changed evidence does not pass", async (t) => {
  const p = turn(t);
  p.edit();
  const { path } = p.record({}, "COMPOSITION_CHANGE");
  const original = readFileSync(path, "utf8");
  const forge = (change) => {
    const store = JSON.parse(original);
    change(store.receipts.at(-1));
    writeFileSync(path, JSON.stringify(store));
  };
  forge((receipt) => { receipt.verdict = "COMPLETE"; receipt.open = []; });
  blocked(await p.stop(), "COMPACT_RECEIPT_INVALID");
  forge((receipt) => { delete receipt.digest; });
  blocked(await p.stop("PARTIAL"), "COMPACT_RECEIPT_INVALID");
  writeFileSync(path, "{");
  blocked(await p.stop("PARTIAL"), "COMPACT_RECEIPT_INVALID");
  writeFileSync(path, original);
  p.write("shots/b.png", "other");
  blocked(await p.stop("PARTIAL"), "COMPACT_RECEIPT_INVALID");
});

test("HIGH risk and receipts of a full workflow still need the full proof", async (t) => {
  const p = turn(t);
  p.edit();
  p.record();
  p.write("decision.json", "{}");
  p.write("review.json", "{}");
  p.record({ decision: "decision.json", independentReview: "review.json" }, "STRUCTURAL_REDESIGN");
  blocked(await p.stop(), "COMPACT_RECEIPT_NOT_ELIGIBLE");
  p.record({ workflow: "improve-existing" });
  blocked(await p.stop(), "COMPACT_RECEIPT_NOT_ELIGIBLE");
});

test("full commands, redesigns and new surfaces cannot finish with a compact receipt", async (t) => {
  for (const prompt of [
    "improve-existing standard: settings with design-with-ai",
    "Nutze design-with-ai: restyle-existing für die Einstellungen",
    "Redesign the settings screen with design-with-ai.",
    "Implement a new billing page with design-with-ai.",
    "Verbessere die App mit design-with-ai und erstelle eine neue Einstellungsseite.",
  ]) {
    const p = turn(t, prompt);
    p.edit();
    p.record();
    const result = await p.stop();
    blocked(result, "NO_GATE_COMMAND");
    assert.doesNotMatch(result.reason, /change-receipt/, prompt);
  }
  const p = turn(t, "Polish the new settings page with design-with-ai.");
  p.edit();
  p.record();
  assert.equal((await p.stop()).status, "COMPACT_RECEIPT_CURRENT");
});

test("a gate started in this turn keeps the full contract", async (t) => {
  const p = turn(t);
  p.edit();
  p.record();
  recordTurnHook({ ...p.native, hook_event_name: "PostToolUse", tool_name: "Bash",
    tool_input: { command: "node run-iteration-gate.mjs --receipt r.json --proof p.json" }, tool_response: { exit_code: 0 } },
  { root: p.turnRoot });
  blocked(await p.stop());
});
