#!/usr/bin/env node
// Claude Code PreToolUse hook, registered once for the user. Before UI files
// leave the computer it asks for a change receipt for exactly this content and
// for a full read of the rules every visible change shares.
// It sees that rules were opened and evidence was recorded, not how carefully.
import { closeSync, existsSync, openSync, readFileSync, readSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { checkFiles, outgoingUiFiles, repositoryRoot } from "./change-receipt.mjs";

export const REQUIRED_READS = ["hard-invariants.md", "premise-challenge.md", "verification-contract.md"];
const REFERENCES = resolve(dirname(fileURLToPath(import.meta.url)), "../references");
const SHELL = /^(Bash|PowerShell|mcp__.*(PowerShell|start_process|run_in_terminal))$/;

// Quoted text and here-documents are data, not commands. Quoted paths stay
// available by number.
function split(command) {
  const quoted = [];
  const plain = command
    .replace(/<<-?\s*(['"]?)(\w+)\1[^\n]*\n[\s\S]*?\n\s*\2(?=\s|$)/g, " ")
    .replace(/@(['"])\r?\n[\s\S]*?\n\1@/g, " ")
    .replace(/"(?:\\.|[^"\\])*"|'[^']*'/g, (part) => `\u0001${quoted.push(part.slice(1, -1)) - 1}\u0001`);
  return { plain, unquote: (part) => part.replace(/\u0001(\d+)\u0001/g, (_, number) => quoted[number]) };
}

function toPath(value) {
  const path = value.replace(/^~(?=[/\\]|$)/, () => homedir());
  return process.platform === "win32" ? path.replace(/^\/([a-z])(?=\/|$)/i, "$1:/") : path;
}

export function publishingActions(command, cwd) {
  const { plain, unquote } = split(command);
  const actions = [];
  const folderAt = (index, option) => {
    let dir = cwd;
    const moves = [...plain.slice(0, index).matchAll(/(?:^|[\s;&|(])(?:cd|Set-Location|pushd)\s+([^\s;&|)]+)/g)];
    for (const step of [...moves.map((move) => move[1]), option]) {
      if (!step) continue;
      const target = toPath(unquote(step));
      if (!target.includes("$")) dir = resolve(dir, target);
    }
    return dir;
  };
  for (const match of plain.matchAll(/\bgit(?:\.exe)?((?:\s+(?:-[Cc]\s+\S+|-(?![Cc]\s)[\w-]+(?:=\S+)?))*)\s+push(?![\w-])([^\n;&|]*)/g)) {
    if (/\s(--delete|-d|--dry-run|-n)(?=\s|$)/.test(match[2])) continue;
    actions.push({ dir: folderAt(match.index, match[1].match(/-C\s+(\S+)/)?.[1]), wholeBranch: false });
  }
  for (const match of plain.matchAll(/\bgh(?:\.exe)?\s+pr\s+(?:create|new)(?![\w-])/g)) {
    actions.push({ dir: folderAt(match.index), wholeBranch: true });
  }
  // github-delivery pushes from inside its own script; the request names the action.
  for (const match of command.matchAll(/github-mutate\.mjs\b([^\n;&|]*)/g)) {
    if (!/\s--execute(?=\s|$)/.test(match[1])) continue;
    const dir = folderAt(plain.indexOf("github-mutate.mjs") < 0 ? plain.length : plain.indexOf("github-mutate.mjs"));
    const file = match[1].match(/--request(?:=|\s+)(?:"([^"]+)"|'([^']+)'|(\S+))/)?.slice(1).find(Boolean);
    // An unreadable request (a shell variable, for example) may be a push.
    let requested = ["push_code"];
    try {
      const document = JSON.parse(readFileSync(resolve(dir, toPath(file)), "utf8"));
      requested = [document.operations ?? document.requests ?? document].flat().map((item) => item.action);
    } catch {}
    if (requested.includes("push_code") || requested.includes("create_pr")) {
      actions.push({ dir, wholeBranch: requested.includes("create_pr") });
    }
  }
  return actions;
}

function* transcriptLines(path) {
  const file = openSync(path, "r");
  try {
    const buffer = Buffer.allocUnsafe(1024 * 1024);
    let rest = Buffer.alloc(0);
    for (let size; (size = readSync(file, buffer, 0, buffer.length, null)) > 0;) {
      const chunk = Buffer.concat([rest, buffer.subarray(0, size)]);
      const end = chunk.lastIndexOf(10);
      if (end >= 0) yield* chunk.toString("utf8", 0, end).split("\n");
      rest = Buffer.from(chunk.subarray(end + 1));
    }
    if (rest.length) yield rest.toString("utf8");
  } finally {
    closeSync(file);
  }
}

function filesRead(name, input) {
  if (name === "Read") {
    const file = REQUIRED_READS.find((item) => new RegExp(`design-with-ai[\\\\/]references[\\\\/]${item.replace(".", "\\.")}$`, "i").test(input?.file_path ?? ""));
    if (!file) return [];
    const lines = readFileSync(resolve(REFERENCES, file), "utf8").split("\n").length;
    return (input.offset ?? 1) <= 1 && (input.limit ?? lines) >= lines - 1 ? [file] : [];
  }
  if (!SHELL.test(name)) return [];
  const command = String(input?.command ?? "");
  if (!command.includes("design-with-ai")) return [];
  // Only a plain, unfiltered print shows the whole file.
  return command.split(/[\n;]|&&|\|\|/).flatMap((part) =>
    /^\s*(cat|type|Get-Content|gc)\s/i.test(part) && !part.includes("|") && !/\s-(TotalCount|Tail|First|Last)\b/i.test(part)
      ? REQUIRED_READS.filter((item) => part.includes(item)) : []);
}

/** Required rules this session has not opened in full. */
export function unreadRules(transcript) {
  if (!transcript || !existsSync(transcript)) return [...REQUIRED_READS];
  const calls = new Map();
  const read = new Set();
  for (const line of transcriptLines(transcript)) {
    if (!line.includes("tool_use") && !line.includes("tool_result")) continue;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    const content = entry.message?.content;
    if (!Array.isArray(content)) continue;
    for (const block of content) {
      if (entry.type === "assistant" && block.type === "tool_use") {
        const files = filesRead(block.name, block.input);
        if (files.length) calls.set(block.id, files);
      } else if (entry.type === "user" && block.type === "tool_result" && calls.has(block.tool_use_id)) {
        const cut = JSON.stringify(block.content ?? "").includes("<persisted-output>");
        if (!block.is_error && !cut) calls.get(block.tool_use_id).forEach((file) => read.add(file));
      }
    }
  }
  return REQUIRED_READS.filter((file) => !read.has(file));
}

const decision = (value, reason) => ({
  hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: value, permissionDecisionReason: reason },
});

/** Hook output for one tool call, or null when it has nothing to say. */
export function decide(event) {
  if (!SHELL.test(event?.tool_name ?? "")) return null;
  const notes = [];
  for (const action of publishingActions(String(event.tool_input?.command ?? ""), event.cwd ?? process.cwd())) {
    if (!existsSync(action.dir)) continue;
    const root = repositoryRoot(action.dir);
    if (!root) continue;
    try {
      const files = outgoingUiFiles(root, action);
      if (files.size === 0) continue;
      const { missing, open } = checkFiles(root, files);
      const unread = unreadRules(event.transcript_path);
      if (missing.length || unread.length) {
        const reasons = [];
        if (unread.length) reasons.push(`not read in full in this session: ${unread.map((file) => `design-with-ai/references/${file}`).join(", ")}`);
        if (missing.length) {
          const shown = missing.slice(0, 5).join(", ") + (missing.length > 5 ? ` and ${missing.length - 5} more` : "");
          reasons.push(`no receipt for the current content of ${shown}`);
        }
        return decision("deny", `design-with-ai is not finished for this change: ${reasons.join("; ")}. ` +
          "Follow \"Finish a visible change\" in design-with-ai/SKILL.md, then record it with scripts/change-receipt.mjs. " +
          "Do not work around this; if it cannot be finished, ask the user.");
      }
      if (open.length) notes.push(`design-with-ai is recorded as PARTIAL. Tell the user what is open: ${open.join("; ")}`);
    } catch (error) {
      return decision("deny", `The design-with-ai push check failed (${error.message}). Tell the user.`);
    }
  }
  return notes.length ? { hookSpecificOutput: { hookEventName: "PreToolUse", additionalContext: notes.join("\n") } } : null;
}

// Skill folders are often links; Node reports the real path of a module.
if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const output = decide(JSON.parse(readFileSync(0, "utf8")));
  if (output) console.log(JSON.stringify(output));
}
