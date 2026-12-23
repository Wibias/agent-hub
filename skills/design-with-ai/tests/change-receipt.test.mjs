import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "../../../lib/spawn.mjs";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { changedUiFiles, checkFiles, isUiFile, recordReceipt } from "../scripts/change-receipt.mjs";
import { REQUIRED_READS, publishingActions, unreadRules } from "../scripts/claude-push-check.mjs";

const HOOK = resolve(dirname(fileURLToPath(import.meta.url)), "../scripts/claude-push-check.mjs");
const REFERENCES = resolve(dirname(HOOK), "../references");

function project(t) {
  const dir = mkdtempSync(join(tmpdir(), "dwa-receipt-"));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
  const git = (...args) => execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@example.invalid",
    "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const write = (path, content) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  };
  git("init", "-q", "-b", "main");
  write("src/ui/settings.rs", "one\n");
  write("src/server.rs", "one\n");
  git("add", ".");
  git("commit", "-qm", "base");
  git("update-ref", "refs/remotes/origin/main", "HEAD");
  git("switch", "-qc", "work");
  const commit = () => { git("add", "src"); git("commit", "-qm", "change"); };
  return { dir, git, write, commit };
}

const risk = (kind = "ISOLATED_MECHANICAL") => ({
  visualImpact: "VISIBLE",
  affectedScope: { status: "COMPLETE", targets: ["settings"], evidenceRef: "diff" },
  baseline: { status: "INSPECTED", composition: "SOUND", evidenceRef: "before.png" },
  observations: [{ kind, evidenceRef: "diff" }],
});
const receipt = (extra = {}) => ({
  workflow: "improve-existing",
  risk: risk(),
  noFindings: "Same control as its neighbours, nothing off in either picture",
  views: [
    { view: "Settings", state: "dark", size: "1280x880", evidence: "shots/a.png" },
    { view: "Settings", state: "light", size: "1024x700", evidence: "shots/b.png" },
  ],
  ...extra,
});
function edited(t) {
  const p = project(t);
  p.write("src/ui/settings.rs", "two\n");
  p.write("shots/a.png", "a");
  p.write("shots/b.png", "b");
  return p;
}

function transcript(p, calls) {
  const rows = calls.flatMap(([name, input, result = {}], index) => [
    { type: "assistant", message: { content: [{ type: "tool_use", id: `t${index}`, name, input }] } },
    { type: "user", message: { content: [{ type: "tool_result", tool_use_id: `t${index}`, content: "text", ...result }] } },
  ]);
  const path = join(p.dir, ".git", "transcript.jsonl");
  writeFileSync(path, rows.map((row) => JSON.stringify(row)).join("\n"));
  return path;
}
const readAll = REQUIRED_READS.map((file) => ["Read", { file_path: join(REFERENCES, file) }]);
function hook(p, command, calls = readAll, script = HOOK) {
  const event = { tool_name: "Bash", cwd: p.dir, transcript_path: transcript(p, calls), tool_input: { command } };
  const run = spawnSync(process.execPath, [script], { input: JSON.stringify(event), encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  return run.stdout ? JSON.parse(run.stdout).hookSpecificOutput : null;
}

test("UI files are told apart from other source, tests and docs", () => {
  for (const path of ["app/src/ui/settings.rs", "web/App.tsx", "app/src/theme.rs", "app/assets/logo.svg"]) assert.ok(isUiFile(path), path);
  for (const path of ["app/src/server.rs", "web/App.test.tsx", "app/src/ui/behaviour_tests.rs", "tests/fixtures/a.html", "docs/index.html", ".design-with-ai/a.html"]) assert.ok(!isUiFile(path), path);
});

test("a receipt survives the commit and ends with the next edit", (t) => {
  const p = edited(t);
  recordReceipt(p.dir, receipt());
  p.commit();
  assert.deepEqual(checkFiles(p.dir, changedUiFiles(p.dir)).missing, []);
  p.write("src/ui/settings.rs", "three\n");
  assert.deepEqual(checkFiles(p.dir, changedUiFiles(p.dir)).missing, ["src/ui/settings.rs"]);
});

test("a receipt needs current pictures, two views and an answer about findings", (t) => {
  const p = edited(t);
  assert.throws(() => recordReceipt(p.dir, receipt({ views: receipt().views.slice(0, 1) })), /two different views/);
  assert.throws(() => recordReceipt(p.dir, receipt({ noFindings: "" })), /findings/);
  assert.throws(() => recordReceipt(p.dir, receipt({ findings: [{ id: "X-1", disposition: "RESOLVED", reason: "fixed" }] })), /not in the findings ledger/);
  utimesSync(join(p.dir, "shots/a.png"), new Date(0), new Date(0));
  assert.throws(() => recordReceipt(p.dir, receipt()), /older than the last UI edit/);
});

test("higher risk needs the structural decision and an independent review", (t) => {
  const p = edited(t);
  const input = receipt({ risk: risk("INTERACTION_CHANGE") });
  assert.throws(() => recordReceipt(p.dir, input), /MEDIUM risk also needs decision/);
  p.write("shots/decision.json", "{}");
  p.write("shots/review.json", "{}");
  const stored = recordReceipt(p.dir, { ...input, decision: "shots/decision.json", independentReview: "shots/review.json" });
  assert.equal(stored.receipt.risk, "MEDIUM");
});

test("a medium change on the compact route passes with the missing review on record", (t) => {
  const p = edited(t);
  p.commit();
  const input = receipt({ workflow: "compact", risk: risk("INTERACTION_CHANGE") });
  const { receipt: stored } = recordReceipt(p.dir, input);
  assert.equal(stored.verdict, "PARTIAL");
  assert.match(stored.open.join(), /Independent review not run/);
  const answer = hook(p, "git push origin work");
  assert.equal(answer.permissionDecision, undefined);
  assert.match(answer.additionalContext, /Independent review not run/);
  p.write("shots/review.json", "{}");
  assert.equal(recordReceipt(p.dir, { ...input, independentReview: "shots/review.json" }).receipt.verdict, "COMPLETE");
  assert.throws(() => recordReceipt(p.dir, { ...input, independentReview: "" }), /MEDIUM risk also needs independentReview/);
});

test("the compact route gives high risk no exception", (t) => {
  const p = edited(t);
  const weak = { ...risk("INTERACTION_CHANGE"), baseline: { status: "INSPECTED", composition: "WEAK", evidenceRef: "before.png" } };
  for (const high of [risk("STRUCTURAL_REDESIGN"), risk("NEW_OVERLAY"), weak]) {
    assert.throws(() => recordReceipt(p.dir, receipt({ workflow: "compact", risk: high })), /HIGH risk also needs decision/);
  }
});

test("a push without a receipt is refused, with one it passes", (t) => {
  const p = edited(t);
  p.commit();
  assert.match(hook(p, "git push origin work").permissionDecisionReason, /no receipt for the current content of src\/ui\/settings\.rs/);
  recordReceipt(p.dir, receipt());
  assert.equal(hook(p, "git push origin work"), null);
  p.write("src/ui/settings.rs", "three\n");
  p.commit();
  assert.equal(hook(p, "git push").permissionDecision, "deny");
});

test("the check also runs through a linked skill folder", (t) => {
  const p = edited(t);
  p.commit();
  const link = join(p.dir, ".git", "skill");
  symlinkSync(resolve(dirname(HOOK), ".."), link, "junction");
  assert.equal(hook(p, "git push", readAll, join(link, "scripts/claude-push-check.mjs"))?.permissionDecision, "deny");
});

test("the push made inside github-mutate.mjs is seen, other requests are not", (t) => {
  const p = edited(t);
  p.commit();
  p.write("push.json", JSON.stringify({ action: "push_code" }));
  p.write("body.json", JSON.stringify({ action: "update_pr_body" }));
  assert.equal(hook(p, "node scripts/github-mutate.mjs --request push.json --execute").permissionDecision, "deny");
  assert.equal(hook(p, 'node "/x y/github-mutate.mjs" --request "$K/push.json" --execute').permissionDecision, "deny");
  assert.equal(hook(p, "node scripts/github-mutate.mjs --request body.json --execute"), null);
  assert.equal(hook(p, "node scripts/github-mutate.mjs --request push.json"), null);
  const requests = [{ action: "push_code" }, { action: "create_pr" }];
  for (const plan of [{ operations: requests }, { requests }, requests]) {
    p.write("plan.json", JSON.stringify(plan));
    assert.equal(hook(p, "node scripts/github-mutate.mjs --request plan.json --execute")?.permissionDecision, "deny");
  }
});

test("loading rules without reading them in full is not enough", (t) => {
  const p = edited(t);
  recordReceipt(p.dir, receipt());
  p.commit();
  assert.match(hook(p, "git push", [["Skill", { skill: "design-with-ai" }]]).permissionDecisionReason, /not read in full/);
  const cat = `cat C:/x/design-with-ai/references/${REQUIRED_READS[0]}`;
  const first = (calls) => !unreadRules(transcript(p, calls)).includes(REQUIRED_READS[0]);
  assert.ok(first([["Bash", { command: `cd /tmp; ${cat}` }]]));
  assert.ok(!first([["Bash", { command: `${cat} | head -20` }]]));
  assert.ok(!first([["Bash", { command: cat }, { content: "<persisted-output>" }]]));
  assert.ok(!first([["Read", { file_path: join(REFERENCES, REQUIRED_READS[0]), limit: 5 }]]));
  assert.ok(!first([["Read", { file_path: join(REFERENCES, REQUIRED_READS[0]) }, { is_error: true }]]));
});

test("only this branch counts: pushed files and other source are left alone", (t) => {
  const p = project(t);
  p.write("src/server.rs", "two\n");
  p.commit();
  assert.equal(hook(p, "git push"), null);
  p.write("src/ui/settings.rs", "two\n");
  p.commit();
  p.git("update-ref", "refs/remotes/origin/work", "HEAD");
  p.write("src/server.rs", "three\n");
  p.commit();
  assert.equal(hook(p, "git push"), null);
  assert.equal(hook(p, "gh pr create --fill").permissionDecision, "deny");
});

test("an open point does not stop the push but is passed on", (t) => {
  const p = edited(t);
  recordReceipt(p.dir, receipt({ open: ["Keyboard focus not checked"] }));
  p.commit();
  const output = hook(p, "git push");
  assert.equal(output.permissionDecision, undefined);
  assert.match(output.additionalContext, /PARTIAL.*Keyboard focus not checked/);
});

test("commands are read, not text about commands", (t) => {
  const p = project(t);
  const count = (command) => publishingActions(command, p.dir).length;
  for (const command of ["git stash push", 'echo "git push"', "git push --delete origin old", "git push --dry-run", "git status"]) assert.equal(count(command), 0, command);
  assert.equal(count("npm test && git -C sub push -u origin work"), 1);
  assert.equal(count("git --no-pager -c a=b -c c=d push"), 1);
  // Far too long for a pattern that tries every way to split the options.
  const started = Date.now();
  for (const option of [" --a", " -c"]) assert.equal(count(`git${option.repeat(27)}`), 0);
  assert.ok(Date.now() - started < 200);
  assert.equal(publishingActions('cd "sub dir" && git push', p.dir)[0].dir, join(p.dir, "sub dir"));
});
