import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test, { after } from "node:test";
import { fileURLToPath } from "node:url";
import { execFileSync, spawnSync } from "../../lib/spawn.mjs";
import { decide } from "../../scripts/claude-publication-guard.mjs";

const HOOK = fileURLToPath(new URL("../../scripts/claude-publication-guard.mjs", import.meta.url));
const root = mkdtempSync(join(tmpdir(), "publication-guard-"));
after(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }));

function repository(name, origin) {
  const dir = join(root, name);
  mkdirSync(dir);
  execFileSync("git", ["-C", dir, "init", "-q"]);
  if (origin) execFileSync("git", ["-C", dir, "remote", "add", "origin", origin]);
  return dir.replaceAll("\\", "/");
}
const OWN = repository("own", "https://github.com/Octo/tool.git");
const SSH = repository("own ssh", "git@github.com:octo/tool.git");
const OTHER = repository("other", "https://github.com/someone/octo.git");
const BARE = repository("no-origin");

const run = (command, { tool = "Bash", cwd = OWN, ...input } = {}) =>
  decide({ tool_name: tool, tool_input: { command, ...input }, cwd }, "Octo")?.hookSpecificOutput;
const blocked = (command, options) => {
  const output = run(command, options);
  assert.equal(output?.permissionDecision, "deny", command);
  assert.match(output.permissionDecisionReason, /create-pr-from-local-work/, command);
};
const unresolved = (command, options) => {
  const output = run(command, options);
  assert.equal(output?.permissionDecision, "deny", command);
  assert.match(output.permissionDecisionReason, /cannot (tell which repository|read this command)/, command);
};
const allowed = (command, options) => assert.equal(run(command, options), undefined, command);

test("direct publication in an own repository is blocked", () => {
  for (const command of [
    "git push",
    "git push -u origin HEAD 2>&1 | tail -5",
    "git add . && git commit -m 'x' && git push --force-with-lease",
    "git -c push.default=current push origin feat/x",
    "GIT_TERMINAL_PROMPT=0 timeout 60 git push",
    "if true; then git push; fi",
    "env -u GIT_PAGER git push",
    "coproc git push",
    "git subtree push --prefix=docs origin docs",
    "git send-pack origin main",
    "(cd sub; ls); git push &>/dev/null",
    "out=$(git push 2>&1); echo $out",
    "echo \"result: $(git push)\"",
    "bash -lc 'git push origin main'",
    "bash <<'EOF'\ngit push\nEOF",
    "cat <<'EOF' > notes.txt\nsome text\nEOF\ngit push",
    "gh pr create --draft --fill",
    "gh pr new --title x --body '--help'",
    "gh pr create --dry-run",
    "gh api repos/Octo/tool/pulls -f title=x -f head=y -f base=main",
  ]) blocked(command);
});

test("the pull request denial says how to go on and outranks host buttons", () => {
  const { permissionDecisionReason: reason } = run("gh pr create --fill");
  assert.match(reason, /always creates a draft/);
  assert.match(reason, /app button/);
});

test("the push denial explains an update of an existing branch", () => {
  assert.match(run("git push").permissionDecisionReason, /CI fix.*push_code.*github-mutate\.mjs --request FILE --execute/);
});

test("the folder comes from the command, not only from the session", () => {
  blocked(`cd "${OWN}" && git push`, { cwd: OTHER });
  blocked(`git -C '${SSH}' push`, { cwd: OTHER });
  blocked("cd ../own && git push", { cwd: OTHER });
  blocked("git push https://github.com/octo/tool.git HEAD", { cwd: OTHER });
  blocked("gh pr create -R octo/tool --fill", { cwd: OTHER });
  allowed(`cd ${OTHER} && git push`);
  allowed(`(cd ${OWN} && git status); git push`, { cwd: OTHER });
  blocked(`(cd ${OTHER} && git status); git push`);
});

test("what cannot be resolved is blocked", () => {
  for (const command of [
    "git -C \"$REPO\" push",
    "cd $DIR && git push",
    "cd \"$(git rev-parse --show-toplevel)\" && git push",
    "cd - && git push",
    "cd missing || cd elsewhere; git push",
    "git -C does-not-exist push",
    `git -C ${BARE} push`,
    "git --git-dir=../own/.git push",
    "GIT_DIR=../own/.git git push",
    "git remote set-url origin https://github.com/Octo/tool && git push",
    "$GIT push",
    "git $ACTION # push",
    "gh pr create -R $REPO",
    "git push 'unfinished",
  ]) unresolved(command, { cwd: OTHER });
});

test("dry runs, quoted text, here-documents and other commands pass", () => {
  for (const command of [
    "git push --dry-run",
    "git push -n origin main",
    "git push --help",
    "gh pr create --dry-run --head feat/x --fill",
    "git commit -m 'git push later'",
    "git commit -m \"then gh pr create\"",
    "rg \"git push\" docs",
    "cat > notes.md <<'EOF'\ngit push\ngh pr create\nEOF",
    "node -e 'list.push(1)'",
    "# git push\ngit status",
    "git stash push -m wip",
    "gh pr view 5 --json state",
    "gh api repos/Octo/tool/pulls --jq .[].number",
    "gh api -X GET repos/Octo/tool/pulls -f state=open",
    "node skills/github-delivery/scripts/github-mutate.mjs --request push.json --execute --checkpoint c.json",
  ]) allowed(command);
  allowed("git push", { cwd: OTHER });
  assert.equal(decide({ tool_name: "Read", tool_input: { command: "git push" }, cwd: OWN }, "Octo"), null);
});

test("PowerShell commands follow PowerShell quoting", () => {
  const tool = "PowerShell";
  blocked("& \"C:\\Program Files\\Git\\bin\\git.exe\" push", { tool });
  blocked("$result = git push 2>&1; $result", { tool });
  blocked("if ($ok) { git push }", { tool });
  blocked("git push `\n  origin main", { tool });
  blocked("pwsh -NoProfile -Command \"git push\"", { tool });
  blocked(`Set-Location -LiteralPath '${SSH}'; gh pr create --fill`, { tool, cwd: OTHER });
  unresolved("git -C ${repo} push", { tool, cwd: OTHER });
  unresolved("Start-Process git -ArgumentList 'push','origin'", { tool });
  allowed("git commit -m @'\ngit push\n'@", { tool });
  allowed("Write-Output 'it''s git push'", { tool });
});

test("shells outside the session need a literal folder", () => {
  for (const tool of ["mcp__Windows-MCP__PowerShell", "mcp__Desktop_Commander__start_process"]) {
    unresolved("git push", { tool, cwd: OTHER });
    blocked(`git -C "${OWN}" push`, { tool });
    allowed(`git -C "${OTHER}" push`, { tool });
  }
  blocked(`cmd /c "cd /d ${OWN} && git push"`, { tool: "mcp__Desktop_Commander__start_process", shell: "cmd" });
  const tool = "mcp__terminal__run_in_terminal";
  blocked("git push", { tool, cwd: OWN });
  unresolved("git push", { tool, cwd: OTHER, tab_id: "3" });
});

test("the hook answers on stdin and stdout, and fails closed", () => {
  const hook = (input, args = ["--owner", "Octo"]) => spawnSync(process.execPath, [HOOK, ...args], { input, encoding: "utf8" });
  const event = (command) => JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command }, cwd: resolve(OWN) });
  const denied = hook(event("git push"));
  assert.equal(denied.status, 0);
  assert.equal(JSON.parse(denied.stdout).hookSpecificOutput.permissionDecision, "deny");
  assert.equal(hook(event("git push --dry-run")).stdout, "");
  assert.match(hook("not json").stdout, /"deny"/);
  assert.match(hook(event("git push"), []).stdout, /no --owner/);
});
