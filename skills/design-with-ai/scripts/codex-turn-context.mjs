#!/usr/bin/env node
// Host-native turn context for the design-with-ai Stop hook.
// UserPromptSubmit and PostToolUse have stable turn_id fields even when
// transcript_path is null. No prompt, command or tool output is persisted.
import { createHash } from "node:crypto";
import {
  appendFileSync, existsSync, lstatSync, mkdirSync, readFileSync,
  readdirSync, rmSync, statSync, writeFileSync,
} from "node:fs";
import { designSessionRoot } from "./codex-state-paths.mjs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { captureOwnerTurnApproval } from "./codex-preedit-guard.mjs";
import { resolveNestedProofPath } from "./proof-lookup.mjs";
import { beginDesignScope, inspectDesignScope, isDuplicateDesignPrompt, prepareDesignScope } from "./codex-design-scope.mjs";

const PATH_RE = /(?:^|[\\/])design-with-ai[\\/]SKILL\.md/i;
const MODIFY = /\b(?:improve-existing|restyle-existing|redesign-existing|build-product-surface|verbesser(?:e|n|ung|t)?|überarbeit(?:e|en|ung)|optimier(?:e|en|ung)|redesign|rework|restyle|polish|implement|make .{0,35}better|fix .{0,35}(?:ui|design)|update .{0,35}(?:ui|design)|improve .{0,35}(?:ui|design))\b/i;
const EXPLICIT = /design-with-ai|design with ai/i;
const STRUCTURAL_ROUTE = /\b(?:redesign-existing|build-product-surface|motion-build|motion-optimize)\b/i;
// A broad combined design/function assignment is structural even without a route name.
// This is a conservative positive signal, not exhaustive risk discovery.
const DESIGN_SCOPE = /\b(?:gestalterisch|gestaltung|visuell|visual(?:ly)?|design|aesthetic(?:s|ally)?)\b/i;
const FUNCTION_SCOPE = /\b(?:funktional|funktionalit(?:ät|aet)|bedienbarkeit|interaktion|functional(?:ly|ity)?|usability|interaction|workflow)\b/i;
const BROAD_REDESIGN = /\b(?:redesign|neu gestalten|neugestalt(?:e|en|ung)|strukturell(?:e|en)?|structural(?:ly)?|scene-native|scene-first)\b/i;
// These keep the full workflow contract; a compact receipt cannot finish them.
// Like the signals above this is positive evidence, not exhaustive detection.
const FULL_WORKFLOW = /\b(?:improve-existing|restyle-existing|redesign-existing|build-product-surface)\b/i;
const NEW_SURFACE = /\b(?:implement|build|create|implementier(?:e|en)|bau(?:e|en)|erstell(?:e|en))\s+(?:an?|eine?n?)\s+(?:new|neue[ns]?)\s+(?:[\p{L}\p{N}-]+\s+){0,2}[\p{L}\p{N}-]*(?:page|screen|view|dashboard|surface|seite|ansicht|oberfläche)(?![\p{L}\p{N}])/iu;
const CLAUSE_BOUNDARY = /[.!?;\n]|,\s*(?=(?:but|sondern|aber)\s)/iu;
const MUTATION_COORDINATION = new RegExp(String.raw`\s+(?=(?:and|und)\s+(?:${MODIFY.source}))`, "iu");
const READ_ONLY_START = /^(?:(?:please|bitte)\s+)?(?:audit|assess|check|compare|evaluate|inspect|review|analyse|analyze|bewerte|prüfe|vergleiche|analysiere)\b/iu;
const REVIEW_CONDITION = /\b(?:whether|ob)\b/iu;
const NEGATED_START = /^(?:(?:please|bitte)\s+)?(?:without|do not|don't|never|ohne|nicht|kein(?:e|en)?)\b/iu;
const READ_ONLY_ROUTE = /^(?:(?:use|nutze)\s+)?\s*(?:audit-surface|motion-audit|motion-review)\b/i;
const ARG = /(?:^|\s)--(receipt|baseline|ledger|render-evidence|source-root|proof|check-proof)\s+(?:"([^"]+)"|'([^']+)'|(\S+))/g;
const MAX_FILE = 48 * 1024;
const MAX_INPUT = 128 * 1024;
const MAX_AGE_MS = 48 * 60 * 60 * 1000;
const obj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const token = (v) => typeof v === "string" && v.length > 0 && v.length <= 512;
const sha = (v) => createHash("sha256").update(v).digest("hex");

export function classifyPrompt(prompt) {
  const value = typeof prompt === "string" ? prompt : "";
  const scopeWithoutSkillName = value
    .replace(/^\s*(?:(?:use|nutze|with|mit)\s+)?design[- ]with[- ]ai(?:-skill)?\b\s*[:,—-]?\s*(?:(?:to|um)\s+)?/iu, "")
    .replace(/design[- ]with[- ]ai/giu, "");
  const clauses = scopeWithoutSkillName.split(CLAUSE_BOUNDARY)
    .map(part => part.trim().replace(/^(?:but|sondern|aber|and|und)\s+|^[-*]\s+/iu, ""))
    .filter(clause => !NEGATED_START.test(clause))
    .flatMap(clause => READ_ONLY_START.test(clause) && REVIEW_CONDITION.test(clause) ? [] :
      clause.split(MUTATION_COORDINATION).map(part => part.replace(/^(?:and|und)\s+/iu, "")))
    .filter(clause => !READ_ONLY_START.test(clause));
  const modifying = clauses.some(clause => MODIFY.test(clause) || STRUCTURAL_ROUTE.test(clause)) &&
    !READ_ONLY_ROUTE.test(scopeWithoutSkillName);
  const structural = modifying && (
    clauses.some(clause => STRUCTURAL_ROUTE.test(clause) || BROAD_REDESIGN.test(clause)) ||
    (DESIGN_SCOPE.test(scopeWithoutSkillName) && FUNCTION_SCOPE.test(scopeWithoutSkillName)));
  const fullWorkflow = clauses.some(clause => FULL_WORKFLOW.test(clause) || NEW_SURFACE.test(clause));
  return { modifying, explicit: EXPLICIT.test(value), ...(structural ? {structuralRequired:true} : {}),
    ...(fullWorkflow ? {fullWorkflow:true} : {}) };
}
function commandText(payload) {
  let v = payload?.tool_input;
  if (typeof v === "string") {
    try { v = JSON.parse(v); }
    catch { return v; }
  }
  if (!obj(v)) return "";
  // Do not interpret arbitrary functions.exec JavaScript `code` as an executed
  // shell command: the wrapper can contain comments or quoted examples.
  // Only inspect command/cmd/script fields exposed by the host event.
  const command = v.command ?? v.cmd ?? v.script ?? "";
  if (Array.isArray(command)) {
    const first = String(command[0] ?? "");
    if (/^(?:bash|sh|pwsh|powershell)(?:\.exe)?$/i.test(first)) {
      return String(command.at(-1) ?? "");
    }
    return command.map(String).join(" ");
  }
  return typeof command === "string" ? command : "";
}
export function gateCommand(command) {
  if (typeof command !== "string" || command.length > MAX_INPUT) return null;
  const shell = /^\s*(?:bash|sh)(?:\.exe)?\s+-l?c\s+(?:'([^']*)'|"((?:[^"\\]|\\["\\])*)")\s*$/i.exec(command);
  if (shell) command = shell[1] ?? shell[2].replace(/\\(["\\])/g, "$1");
  const commands = [];
  let argsStart = null;
  let nextCommand = true;
  for (const token of command.matchAll(/"[^"\r\n]*"|'[^'\r\n]*'|(?<![^\s;&|])#[^\r\n]*|[^\s"';&|]+|[;&|\r\n]/g)) {
    const value = token[0];
    if (/^[;&|\r\n]$/.test(value) || (value.startsWith("#") &&
        (token.index === 0 || /[\s;&|]/.test(command[token.index - 1])))) {
      nextCommand = true;
      if (argsStart !== null) commands.at(-1).end = token.index;
      argsStart = null;
      continue;
    }
    if (!nextCommand) continue;
    nextCommand = false;
    const prefix = /^node(?:\.exe)?\s+(?:"[^"]*run-iteration-gate\.mjs"|'[^']*run-iteration-gate\.mjs'|[^\s;"'&|]*run-iteration-gate\.mjs)(?=\s|$)/i.exec(command.slice(token.index));
    if (prefix) {
      argsStart = token.index + prefix[0].length;
      commands.push({start:argsStart,end:command.length});
    }
  }
  if (commands.length !== 1) return null;
  const args = command.slice(commands[0].start,commands[0].end);
  const values = new Map();
  for (const match of args.matchAll(ARG)) {
    if (values.has(match[1])) return null;
    values.set(match[1], match[2] ?? match[3] ?? match[4]);
  }
  if (!values.has("receipt") || !values.has("proof") || values.has("check-proof")) return null;
  const options = Object.fromEntries(values);
  if (Object.values(options).some(x => typeof x !== "string" || x.length > 2048)) return null;
  const tokens = args.match(/"[^"]*"|'[^']*'|[^\s"']+/g) ?? [];
  return { options, requireStructural: tokens.includes("--require-structural") };
}
function hasProjectPatch(input, cwd) {
  const patch = typeof input === "string" ? input : input?.patch ?? input?.input;
  if (typeof patch !== "string" || patch.length > MAX_INPUT ||
      !patch.startsWith("*** Begin Patch") || typeof cwd !== "string") return false;
  return Array.from(patch.matchAll(/^\*\*\* (?:(?:Add|Update|Delete) File|Move to): (.+)$/gm)).some(match => {
    const rel = relative(cwd, resolve(cwd, match[1].trim()));
    return rel !== "" && rel !== ".." && !rel.startsWith(".." + sep) && !isAbsolute(rel) &&
      !rel.split(sep).some(part => /^\.(?:codex(?:-scratch)?|design-with-ai)(?:$|\.)/i.test(part));
  });
}
function statePath(event, root) {
  if (!token(event?.session_id) || !token(event?.turn_id) ||
      typeof event.cwd !== "string" || !event.cwd.length) return null;
  const digest = sha(event.session_id + "\0" + event.turn_id + "\0" + resolve(event.cwd).toLowerCase());
  return join(resolve(root), digest + ".jsonl");
}
function safeFile(path) {
  if (!existsSync(path)) return true;
  const st = lstatSync(path);
  return !st.isSymbolicLink() && st.isFile();
}
function cleanup(dir, now) {
  // Best-effort, bounded cleanup of stale internal files; do not traverse.
  try {
    const files = readdirSync(dir).filter(s => /^[a-f0-9]{64}\.jsonl$/.test(s));
    for (const name of files.slice(0, 200)) {
      const file = join(dir, name);
      if (safeFile(file) && existsSync(file) &&
          now - statSync(file).mtimeMs > MAX_AGE_MS) rmSync(file, { force: true });
    }
  } catch { /* never stop user work for cleanup */ }
}

export function recordTurnHook(event, {
  root = join(designSessionRoot(), "turns"),
  now = Date.now(),
  preEditRoot,
} = {}) {
  if (!obj(event) || !["UserPromptSubmit", "PostToolUse"].includes(event.hook_event_name)) {
    return { recorded: false, cause: "IGNORED_EVENT" };
  }
  const target = statePath(event, root);
  if (!target) return { recorded: false, cause: "INVALID_IDENTITY" };
  try {
    const dir = resolve(root);
    if (existsSync(dir) && (lstatSync(dir).isSymbolicLink() ||
        !lstatSync(dir).isDirectory())) return { recorded: false, cause: "UNSAFE_DIRECTORY" };
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    if (!safeFile(target)) return { recorded: false, cause: "UNSAFE_FILE" };

    let entry;
    if (event.hook_event_name === "UserPromptSubmit") {
      if (existsSync(target) && isDuplicateDesignPrompt(event, {
        root, now, journalScope: readTurnContext(event, { root, now })?.designScope,
      })) return { recorded: false, cause: "SAME_DESIGN_TURN" };
      let ownerIntent=null;
      try{ownerIntent=captureOwnerTurnApproval(event,preEditRoot?{root:preEditRoot}:{});}catch{}
      entry = { kind: "prompt", at: new Date(now).toISOString(), ...classifyPrompt(event.prompt), ...(ownerIntent?{modifying:true,explicit:true,structuralRequired:true}:{}) };
      const readOnly = READ_ONLY_ROUTE.test(event.prompt?.trim() ?? "");
      const offerStart = entry.modifying && (entry.explicit || DESIGN_SCOPE.test(event.prompt ?? ""));
      let prepared;
      try { prepared = prepareDesignScope(event, { root, now, readOnly }); }
      catch { prepared = null; }
      if (prepared) entry.scopeRevision = { promptHash: prepared.promptHash, required: prepared.decision === "pending" };
      // Publish the prompt revision before the scope record so Stop can reject an older binding.
      writeFileSync(target, JSON.stringify(entry) + "\n", { mode: 0o600, flag: "w" });
      cleanup(dir, now);
      let additionalContext = null;
      try {
        additionalContext = beginDesignScope(event, { root, now, offerStart, readOnly, prepared });
      } catch {
        if (entry.scopeRevision?.required) {
          additionalContext = "Design-with-AI scope could not be recorded for the current prompt. Do not reuse the previous scope or claim verification; report NOT_VERIFIED if scope cannot be registered.";
        }
      }
      return { recorded: true, cause: "PROMPT_CONTEXT", ...(additionalContext ? { additionalContext } : {}) };
    }
    const command = commandText(event);
    const toolName = String(event.tool_name ?? "");
    const allowedTool = /^(?:Bash|exec_command|functions\.exec)$/i.test(toolName);
    // Failed subprocesses must not register a successful gate candidate.
    const response = event.tool_response;
    const failed = obj(response) && (
      response.is_error === true || response.ok === false || response.success === false ||
      (Number.isInteger(response.exit_code) && response.exit_code !== 0) ||
      (Number.isInteger(response.exitCode) && response.exitCode !== 0)
    );
    if (allowedTool && !failed && PATH_RE.test(command)) entry = { kind: "skill" };
    const gate = allowedTool ? gateCommand(command) : null;
    if (gate && !failed) {
      // The runner resolves relative input paths against the process cwd.
      // Store that same absolute interpretation for the Stop-side proof check.
      const options = Object.fromEntries(Object.entries(gate.options).map(([key, value]) =>
        [key, isAbsolute(value) ? value : resolve(event.cwd, value)]));
      entry = { kind: "gate", options, ...(gate.requireStructural ? {requireStructural:true} : {}) };
    } else if (gate?.requireStructural) {
      entry = { kind: "structural-attempt" };
    } else if (toolName === "functions.exec" && !failed) {
      const path = resolveNestedProofPath(response);
      if (path) entry = { kind: "proof-hint", proofPath: path };
    }
    if (!failed && /^apply_patch$/i.test(toolName) && hasProjectPatch(event.tool_input, event.cwd)) {
      entry = { kind: "project-patch" };
    }
    if (!entry || !existsSync(target)) return { recorded: false, cause: "NOT_RELEVANT" };
    if (statSync(target).size > MAX_FILE) return { recorded: false, cause: "SIZE_LIMIT" };
    appendFileSync(target, JSON.stringify(entry) + "\n", { encoding: "utf8", mode: 0o600 });
    return { recorded: true, cause: entry.kind === "gate" ? "GATE_CANDIDATE" :
      entry.kind === "proof-hint" ? "PROOF_HINT_CANDIDATE" :
      entry.kind === "structural-attempt" ? "STRUCTURAL_ATTEMPT" :
      entry.kind === "project-patch" ? "PROJECT_PATCH" : "SKILL_CANDIDATE" };
  } catch {
    return { recorded: false, cause: "IO_ERROR" };
  }
}

export function readTurnContext(event, {
  root = join(designSessionRoot(), "turns"),
  now = Date.now(),
} = {}) {
  const target = statePath(event, root);
  if (!target || !safeFile(target) || !existsSync(target)) return null;
  try {
    const st = statSync(target);
    if (!st.isFile() || st.size > MAX_FILE ||
        now - st.mtimeMs > MAX_AGE_MS || st.mtimeMs - now > 60000) return null;
    const lines = readFileSync(target, "utf8").trimEnd().split("\n");
    const parsed = lines.map(x => JSON.parse(x));
    if (parsed[0]?.kind !== "prompt" || typeof parsed[0].modifying !== "boolean" ||
        typeof parsed[0].explicit !== "boolean") return null;
    const gateCommands = parsed.filter(x => x.kind === "gate" && obj(x.options))
      .slice(-8).map(x => x.options);
    const proofHints = parsed.filter(x => x.kind === "proof-hint" && token(x.proofPath))
      .slice(-8).map(x => x.proofPath);
    const scope = inspectDesignScope(event, { root, now });
    const revision = parsed[0].scopeRevision;
    const matchesRevision = !revision || (scope?.promptHash === revision.promptHash &&
      scope.openedAt === Date.parse(parsed[0].at));
    const designScope = matchesRevision ? scope : revision.required ? { decision: "pending" } : null;
    return {
      userBoundary: true, userPrompt: "", promptAt: parsed[0].at, modifying: parsed[0].modifying,
      explicit: parsed[0].explicit,
      ...(parsed[0].structuralRequired === true || parsed.some(x =>
        x.kind === "structural-attempt" || (x.kind === "gate" && x.requireStructural === true))
        ? {structuralRequired:true} : {}),
      ...(parsed[0].fullWorkflow === true ? {fullWorkflow:true} : {}),
      structuralAttempt: parsed.some(x => x.kind === "structural-attempt"),
      projectPatched: parsed.some(x => x.kind === "project-patch"),
      readsSkill: parsed.some(x => x.kind === "skill"),
      gateCommands, proofHints, confidence: "NATIVE_TURN_EVENTS",
      designScope,
    };
  } catch { return null; }
}

async function main() {
  try {
    let raw = "";
    for await (const chunk of process.stdin) {
      raw += chunk;
      if (raw.length > MAX_INPUT) throw new Error("Too much hook input");
    }
    const event = JSON.parse(raw);
    const result = recordTurnHook(event);
    if (event.hook_event_name === "UserPromptSubmit" && result.additionalContext) {
      process.stdout.write(JSON.stringify({ hookSpecificOutput: {
        hookEventName: "UserPromptSubmit", additionalContext: result.additionalContext,
      } }) + "\n");
    }
  } catch { /* fail open; never report a tool hook failure for diagnostic state */ }
  // Successful empty stdout is supported by both UserPromptSubmit and
  // PostToolUse. Do not send unsupported continuation fields to tool hooks.
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
