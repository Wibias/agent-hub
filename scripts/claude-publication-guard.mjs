#!/usr/bin/env node
// Claude Code PreToolUse hook: in repositories of the given GitHub owner,
// `git push` and `gh pr create` must go through the github-delivery broker.
//   node claude-publication-guard.mjs --owner OWNER
// It reads the command text only. A push inside a script file, or outside
// Claude Code, is invisible to it.
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "../lib/spawn.mjs";
import { parseShell } from "./lib/shell-words.mjs";

const TOOLS = new Set(["Bash", "PowerShell", "mcp__Windows-MCP__PowerShell",
  "mcp__Desktop_Commander__start_process", "mcp__terminal__run_in_terminal"]);
const MENTIONS_PUBLISHING = /\bpush\b|\bsend-pack\b|\bpr\b|\/pulls\b/i;
const SKILL = fileURLToPath(new URL("../skills/github-delivery", import.meta.url)).replaceAll("\\", "/");

const PREFIXES = new Set(["if", "then", "else", "elif", "do", "while", "until", "!", "time", "command", "exec",
  "builtin", "coproc", "nohup", "sudo", "env", "winpty", "rtk", "proxy", "timeout", "xargs", "nice", "stdbuf"]);
const REPO_ENVIRONMENT = /^(?:\$env:)?(?:GIT_DIR|GIT_WORK_TREE|GH_REPO)(?:=|$)/i;
const LOCATION = new Set(["cd", "chdir", "sl", "set-location", "pushd", "push-location"]);

const programName = (word) => word.text.split(/[\\/]/).at(-1).toLowerCase().replace(/\.(exe|cmd|bat)$/, "");
const isFlag = (word, ...names) => !word.quoted && names.includes(word.text);

function moveTo(dir, word, flavour) {
  if (word.dynamic) return null;
  let path = word.text.replace(/^~(?=[/\\]|$)/, () => homedir());
  if (process.platform === "win32") {
    if (flavour === "posix") path = path.replace(/^\/([a-z])(?=\/|$)/i, "$1:/");
    // Git Bash mounts such as /tmp have no fixed Windows path.
    if (/^[/\\](?![/\\])/.test(path)) return null;
  }
  if (path === "-") return null;
  if (isAbsolute(path)) return resolve(path);
  return dir && resolve(dir, path);
}

function withoutPrefixes(input, context) {
  const words = [...input];
  while (words.length) {
    const [first, second] = words;
    if (REPO_ENVIRONMENT.test(first.text)) context.repositoryChanged = true;
    if (first.dynamic && second?.text === "=") {
      words.splice(0, 2);
    } else if (/^\$[\w:]+=./.test(first.text)) {
      words[0] = { ...first, text: first.text.replace(/^\$[\w:]+=/, ""), dynamic: false };
    } else if (/^\w+=/.test(first.text)) {
      words.shift();
    } else if (PREFIXES.has(first.text)) {
      words.shift();
      while (words.length && /^(-.*|\d+(\.\d+)?[smhd]?)$/.test(words[0].text)) {
        words.splice(0, words[0].text === "-u" ? 2 : 1);
      }
    } else break;
  }
  return words;
}

function gitAction(words, context) {
  let { dir } = context;
  let unclear = context.repositoryChanged;
  let index = 1;
  for (; index < words.length && words[index].text.startsWith("-"); index += 1) {
    const option = words[index].text;
    if (option === "-C") dir = words[index + 1] ? moveTo(dir, words[++index], context.flavour) : null;
    else if (/^--(git-dir|work-tree)/.test(option)) {
      unclear = true;
      if (!option.includes("=")) index += 1;
    } else if (["-c", "--namespace", "--config-env"].includes(option)) index += 1;
  }
  const command = words[index];
  if (!command) return null;
  const rest = words.slice(index + 1);
  if (command.text === "clone" || command.text === "init" ||
      (command.text === "remote" && ["add", "set-url", "rename", "remove", "rm"].includes(rest[0]?.text)) ||
      (command.text === "config" && rest.some((word) => /^(remote|url)\./i.test(word.text)))) {
    context.repositoryChanged = true;
  }
  const pushes = ["push", "send-pack"].includes(command.text) || (command.text === "subtree" && rest[0]?.text === "push");
  if (!pushes && !command.dynamic) return null;
  if (rest.some((word) => isFlag(word, "--dry-run", "-n", "--help", "-h"))) return null;
  return { kind: "push", dir, unclear: unclear || command.dynamic, targets: rest.map((word) => word.text) };
}

function ghAction(words, context) {
  const names = [];
  const targets = [];
  let unclear = context.repositoryChanged;
  for (let index = 1; index < words.length; index += 1) {
    const { text } = words[index];
    const inline = text.match(/^(?:--repo=|-R=?)(.+)$/);
    if (inline || text === "--repo" || text === "-R") {
      const repo = inline ? words[index] : words[++index];
      if (!repo || repo.dynamic) unclear = true;
      else targets.push(`gh:${inline?.[1] ?? repo.text}`);
    } else if (!text.startsWith("-")) names.push(words[index]);
  }
  const action = { kind: "pr", dir: context.dir, unclear, targets };
  const has = (...flags) => words.some((word) => isFlag(word, ...flags));
  const [group, verb] = names;
  if (group?.text === "repo" && ["clone", "create", "fork"].includes(verb?.text)) context.repositoryChanged = true;
  if (group?.dynamic) return { ...action, unclear: true };
  if (group?.text === "pr" && (["create", "new"].includes(verb?.text) || verb?.dynamic)) {
    if (has("--help", "-h")) return null;
    // Without --head, gh may push the branch even in a dry run.
    if (has("--dry-run", "--dry-run=true") && words.some((word) => /^(--head(=|$)|-H)/.test(word.text))) return null;
    return { ...action, unclear: unclear || verb.dynamic };
  }
  const endpoint = names.find((word) => /(^|\/)repos\/[^/]+\/[^/]+\/pulls$/.test(word.text))?.text;
  if (group?.text === "api" && endpoint) {
    const method = words.map((word, index) => word.text.match(/^(?:--method=|-X=?)(.+)$/)?.[1] ??
      (isFlag(word, "--method", "-X") ? words[index + 1]?.text : undefined)).find(Boolean);
    const fields = words.some((word) => /^(-[fF]|--(raw-)?field|--input)/.test(word.text));
    if (method ? method.toUpperCase() !== "POST" : !fields) return null;
    return { ...action, targets: [`gh:${endpoint.split("repos/")[1].replace(/\/pulls$/, "")}`] };
  }
  return null;
}

function nestedScript(program, words, heredoc) {
  const join = (list) => list.map((word) => word.text).join(" ");
  if (["eval", "invoke-expression", "iex"].includes(program)) {
    return { text: join(words.slice(1)), flavour: program === "eval" ? "posix" : "powershell" };
  }
  const flavour = { bash: "posix", sh: "posix", zsh: "posix", dash: "posix", pwsh: "powershell", powershell: "powershell", cmd: "cmd" }[program];
  if (!flavour) return null;
  const pattern = { posix: /^-[a-z]*c$/, powershell: /^-c(ommand)?$/i, cmd: /^\/[ck]$/i }[flavour];
  const at = words.findIndex((word) => pattern.test(word.text));
  if (at > 0) return { text: flavour === "posix" ? words[at + 1]?.text ?? "" : join(words.slice(at + 1)), flavour };
  return heredoc ? { text: heredoc, flavour } : null;
}

const unknownTarget = (kind) => ({ kind, dir: null, unclear: true, targets: [] });

/** Publishing actions in one command; dir is null when it cannot be known. */
export function publishingActions(command, dir, flavour = "posix") {
  const actions = [];
  const context = { dir, flavour, repositoryChanged: false };
  const scopes = [];
  for (const item of parseShell(command, flavour)) {
    if (item.type === "open") scopes.push(context.dir);
    if (item.type === "close" && scopes.length) context.dir = scopes.pop();
    if (item.type !== "command") continue;
    const words = withoutPrefixes(item.words, context);
    if (!words.length) continue;
    const program = programName(words[0]);
    const texts = words.map((word) => word.text);
    const nested = nestedScript(program, words, item.heredoc);
    if (nested) {
      actions.push(...publishingActions(nested.text, context.dir, nested.flavour)
        .map((action) => ({ ...action, unclear: action.unclear || context.repositoryChanged })));
    } else if (LOCATION.has(program)) {
      const target = words.slice(1).find((word) => !/^(-.+|\/d)$/i.test(word.text));
      // After `||` it is unknown whether this move happens.
      if (item.after === "||") context.dir = null;
      else context.dir = target ? moveTo(context.dir, target, flavour) : homedir();
    } else if (["popd", "pop-location"].includes(program)) {
      context.dir = null;
    } else if (["export", "set"].includes(program) && texts.some((text) => REPO_ENVIRONMENT.test(text))) {
      context.repositoryChanged = true;
    } else if (program === "git" || program === "gh") {
      const action = (program === "git" ? gitAction : ghAction)(words, context);
      if (action) actions.push(action);
    } else if (words[0].dynamic && (texts[1] === "push" || (texts[1] === "pr" && texts[2] === "create"))) {
      actions.push(unknownTarget(texts[1]));
    } else if (["start-process", "saps", "start"].includes(program)) {
      const line = texts.join(" ");
      if (/\bgit\b.*\bpush\b/i.test(line)) actions.push(unknownTarget("push"));
      else if (/\bgh\b.*\bpr\b.*\bcreate\b/i.test(line)) actions.push(unknownTarget("pr"));
    }
  }
  return actions;
}

function ownerOf(target) {
  const match = target.match(/^gh:(?:[^/]+\/)?([^/]+)\/[^/]+$/) ??
    target.match(/^[a-z][a-z+]*:\/\/[^/]+\/([^/]+)\/[^/]+\/?$/i) ??
    target.match(/^[^/\\:]{2,}:([^/\\]+)\/[^/]+$/);
  return match?.[1].toLowerCase();
}

function originUrls(dir) {
  const read = (...flags) => execFileSync("git", ["-C", dir, "remote", "get-url", "--all", ...flags, "origin"],
    { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).split(/\r?\n/).filter(Boolean);
  return [...read(), ...read("--push")];
}

const deny = (reason) => ({
  hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: reason },
});
const COMMANDS = { push: "git push", pr: "gh pr create" };
const FOOTER = "This also applies when an app button, a prompt or another skill tells you to run the direct command. " +
  "Do not work around this; if the workflow cannot run, tell the user.";

function blocked(kind, owner) {
  const newPr = `New pull request: follow the route create-pr-from-local-work in ${SKILL}/references/create-pr-from-local-work.md. ` +
    "It always creates a draft; marking it ready is a separate later step.";
  const update = "Update of an existing branch, such as a CI fix: write one push_code request (schemaVersion 1, mutationMode \"maintainer\", " +
    "repo, remote, branch, expectedRemoteTip, originalLocalTip and newTip as full SHAs, forceWithLease false) " +
    `and run node ${SKILL}/scripts/github-mutate.mjs --request FILE --execute.`;
  return deny(`${COMMANDS[kind]} is blocked in repositories of ${owner}: publish through github-delivery. ` +
    `${kind === "pr" ? newPr : `${newPr} ${update}`} ${FOOTER}`);
}

function unresolved(kind) {
  return deny(`${COMMANDS[kind]} is blocked because the hook cannot tell which repository it is for. ` +
    "Name the folder literally, for example git -C C:/path/to/repo, without shell variables. " +
    "Change folders or remotes, and clone, in an earlier separate call. " +
    `In the user's own repositories publish through github-delivery (${SKILL}/SKILL.md). ${FOOTER}`);
}

function startingPoint({ tool_name: tool, tool_input: input, cwd }) {
  if (tool === "Bash") return { dir: cwd ?? null, flavour: "posix" };
  if (tool === "PowerShell") return { dir: cwd ?? null, flavour: "powershell" };
  // These shells do not start in the session's folder.
  const shell = programName({ text: String(input?.shell ?? "powershell") });
  const flavour = shell === "cmd" ? "cmd" : /^(ba|z|da)?sh$/.test(shell) ? "posix" : "powershell";
  const dir = tool === "mcp__terminal__run_in_terminal" && !input?.tab_id ? input?.cwd ?? cwd : null;
  return { dir: dir && isAbsolute(dir) ? dir : null, flavour };
}

/** Hook output for one tool call, or null when it has nothing to say. */
export function decide(event, owner) {
  const command = String(event?.tool_input?.command ?? "");
  if (!TOOLS.has(event?.tool_name) || !MENTIONS_PUBLISHING.test(command)) return null;
  const { dir, flavour } = startingPoint(event);
  let actions;
  try {
    actions = publishingActions(command, dir, flavour);
  } catch (error) {
    return deny(`The publication guard cannot read this command (${error.message}). It mentions a push or a pull request, ` +
      `so it is blocked. Split it into simpler calls, or put text into a file. ${FOOTER}`);
  }
  for (const action of actions) {
    if (!owner) return deny("The publication guard has no --owner in ~/.claude/settings.json. Tell the user.");
    const owned = (target) => ownerOf(target) === owner.toLowerCase();
    if (action.targets.some(owned)) return blocked(action.kind, owner);
    if (action.unclear || !action.dir) return unresolved(action.kind);
    let urls;
    try {
      urls = originUrls(action.dir);
    } catch {
      return unresolved(action.kind);
    }
    if (urls.some(owned)) return blocked(action.kind, owner);
  }
  return null;
}

if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  let output;
  try {
    const at = process.argv.indexOf("--owner");
    output = decide(JSON.parse(readFileSync(0, "utf8")), at < 0 ? undefined : process.argv[at + 1]);
  } catch (error) {
    output = deny(`The publication guard failed (${error.message}). Tell the user.`);
  }
  if (output) console.log(JSON.stringify(output));
}
