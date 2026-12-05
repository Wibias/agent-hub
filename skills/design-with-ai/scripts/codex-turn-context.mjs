#!/usr/bin/env node
// Host-native turn context for the design-with-ai Stop hook.
// UserPromptSubmit and PostToolUse have stable turn_id fields even when
// transcript_path is null. No prompt, command or tool output is persisted.
import { createHash } from "node:crypto";
import {
  appendFileSync, existsSync, lstatSync, mkdirSync, readFileSync,
  readdirSync, rmSync, statSync, writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { captureOwnerTurnApproval } from "./codex-preedit-guard.mjs";

const PATH_RE = /(?:^|[\\/])design-with-ai[\\/]SKILL\.md/i;
const MODIFY = /\b(?:improve-existing|restyle-existing|redesign-existing|build-product-surface|verbesser(?:e|n|ung|t)?|überarbeit(?:e|en|ung)|optimier(?:e|en|ung)|redesign|rework|restyle|polish|implement|make .{0,35}better|fix .{0,35}(?:ui|design)|update .{0,35}(?:ui|design)|improve .{0,35}(?:ui|design))\b/i;
const EXPLICIT = /design-with-ai|design with ai/i;
const STRUCTURAL_ROUTE = /\b(?:redesign-existing|build-product-surface|motion-build|motion-optimize)\b/i;
// A broad combined design/function assignment is structural even without a route name.
// This is a conservative positive signal, not exhaustive risk discovery.
const DESIGN_SCOPE = /\b(?:gestalterisch|gestaltung|visuell|visual(?:ly)?|design|aesthetic(?:s|ally)?)\b/i;
const FUNCTION_SCOPE = /\b(?:funktional|funktionalit(?:ät|aet)|bedienbarkeit|interaktion|functional(?:ly|ity)?|usability|interaction|workflow)\b/i;
const BROAD_REDESIGN = /\b(?:redesign|neu gestalten|neugestalt(?:e|en|ung)|strukturell(?:e|en)?|structural(?:ly)?|scene-native|scene-first)\b/i;
const ART_TARGET = String.raw`(?:assets?|artwork|backdrops?|backgrounds?|scenes?|illustrations?|compositions?|hintergr(?:und|ünde[n]?|uende[n]?)|szenen?|illustrationen|bildwelt(?:en)?|komposition(?:en)?|visual (?:identity|world)|visuelle identität)`;
const ART_CHANGE = String.raw`(?:improv(?:e|ing)|creat(?:e|ing)|rework(?:ing)?|redesign(?:ing)?|remodel(?:ing)?|develop(?:ing)?|updat(?:e|ing)|refresh(?:ing)?|verbesser(?:e|n)|erstell(?:e|en)|überarbeit(?:e|en)|(?:weiter(?:zu)?)?entwick(?:le|ele|eln)|gestalt(?:e|en)|entwirf|entwerf(?:e|en))`;
const ART_DEPENDENCY_HEAD = String.raw`(?:url|path|loader|loading|pipeline|file\s+path)`;
const ART_NP_BOUNDARY = String.raw`(?:and|or|but|for|from|of|using|over|with|on|to|without|in|not|und|oder|aber|sondern|für|von|vom|aus|mit|über|auf|zu|ohne|im|nicht|${ART_DEPENDENCY_HEAD})`;
const ART_MODIFIER = String.raw`(?!(?:${ART_NP_BOUNDARY})(?![\p{L}\p{N}_-]))[\p{L}\p{N}]+(?:[-'’][\p{L}\p{N}]+)*`;
const ART_HEAD = String.raw`(?:${ART_MODIFIER}\s+){0,4}${ART_TARGET}(?![\p{L}\p{N}_-])`;
const ART_HEAD_END = /^(?:\s*(?:$|[,()])|\s+(?:and|or|but|for|from|of|using|over|with|on|to|without|in|und|oder|aber|sondern|für|von|vom|des|der|aus|mit|über|auf|zu|ohne|im|weiter|neu|gestalterisch|visuell|substanziell|[\p{L}]+ly)\b)/iu;
const ART_DIRECT = new RegExp(
  String.raw`^(?:(?:please|bitte|then|dann|also|zusätzlich|neu|[\p{L}]+ly)\s+|(?:can|could|would) you\s+|kannst du\s+|(?:we need to|i want you to)\s+){0,3}` +
  String.raw`${ART_CHANGE}(?![\p{L}])\s+${ART_HEAD}`, "iu");
const ART_TARGET_FIRST = new RegExp(
  String.raw`^(?:(?:bitte|please)\s+)?${ART_HEAD}(?:(?:,\s*|\s+(?:und|and|oder|or)\s+)${ART_HEAD})*\s+` +
  String.raw`(?:(?:(?:shall|should|must) be|soll(?:en)?|muss|müssen)\s+(?:(?:gestalterisch|visuell|substanziell|visually|substantially|neu)\s+){0,3}` +
  String.raw`(?:verbessert|erstellt|überarbeitet|weiterentwickelt|gestaltet|entworfen|improved|created|reworked|redesigned)|(?:neu\s+)?(?:zu\s+)?${ART_CHANGE})\b`, "iu");
const ART_FOCUS = new RegExp(
  String.raw`^(?:focus\s+(?:(?:especially|primarily|this time)\s+){0,3}on|konzentrier(?:e)? (?:dich|euch)\s+(?:(?:diesmal|insbesondere|besonders|vor allem)\s+){0,3}auf)\s+` +
  ART_HEAD, "iu");
const ART_CLAUSE_BOUNDARY = /[.!?;\n]|,\s*(?=(?:but|sondern|aber)\s)/iu;
const MUTATION_COORDINATION = new RegExp(String.raw`\s+(?=(?:and|und)\s+(?:${ART_CHANGE}\b|${MODIFY.source}))`, "iu");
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

function authoredArtScope(clauses, hasMutationRequest) {
  return clauses.some(clause => {
    if (ART_TARGET_FIRST.test(clause)) return true;
    const match = ART_DIRECT.exec(clause) ?? (hasMutationRequest ? ART_FOCUS.exec(clause) : null);
    return match !== null && ART_HEAD_END.test(clause.slice(match[0].length));
  });
}

export function classifyPrompt(prompt) {
  const value = typeof prompt === "string" ? prompt : "";
  const scopeWithoutSkillName = value
    .replace(/^\s*(?:(?:use|nutze|with|mit)\s+)?design[- ]with[- ]ai(?:-skill)?\b\s*[:,—-]?\s*(?:(?:to|um)\s+)?/iu, "")
    .replace(/design[- ]with[- ]ai/giu, "");
  const clauses = scopeWithoutSkillName.split(ART_CLAUSE_BOUNDARY)
    .map(part => part.trim().replace(/^(?:but|sondern|aber|and|und)\s+|^[-*]\s+/iu, ""))
    .filter(clause => !NEGATED_START.test(clause))
    .flatMap(clause => READ_ONLY_START.test(clause) && REVIEW_CONDITION.test(clause) ? [] :
      clause.split(MUTATION_COORDINATION).map(part => part.replace(/^(?:and|und)\s+/iu, "")))
    .filter(clause => !READ_ONLY_START.test(clause));
  const namedMutation = clauses.some(clause => MODIFY.test(clause) || STRUCTURAL_ROUTE.test(clause));
  const explicitArt = authoredArtScope(clauses, namedMutation);
  const modifying = (namedMutation || explicitArt) && !READ_ONLY_ROUTE.test(scopeWithoutSkillName);
  const structural = modifying && (explicitArt ||
    clauses.some(clause => STRUCTURAL_ROUTE.test(clause) || BROAD_REDESIGN.test(clause)) ||
    (DESIGN_SCOPE.test(scopeWithoutSkillName) && FUNCTION_SCOPE.test(scopeWithoutSkillName)));
  return { modifying, explicit: EXPLICIT.test(value), ...(structural ? {structuralRequired:true} : {}) };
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
// functions.exec often invokes nested tools through JavaScript. Its code
// is NOT a shell command. Record only a typed proofPath from a completed
// tool result; the Stop hook must independently validate the artifact,
// source root, receipt, turn time and canonical ledger before accepting it.
function proofPathFromResponse(value, depth = 0) {
  if (depth > 5 || value == null) return null;
  if (typeof value === "string") {
    if (value.length > MAX_INPUT) return null;
    try { return proofPathFromResponse(JSON.parse(value), depth + 1); }
    catch { return null; }
  }
  if (Array.isArray(value)) {
    for (const x of value.slice(0, 20)) {
      const proof = proofPathFromResponse(x, depth + 1);
      if (proof) return proof;
    }
    return null;
  }
  if (!obj(value)) return null;
  // Arbitrary path strings in stdout are not enough. Require the exact
  // structured property emitted by the real iteration-gate runner.
  if (typeof value.proofPath === "string" && value.proofPath.length > 0 &&
      value.proofPath.length <= 2048 && isAbsolute(value.proofPath)) return value.proofPath;
  for (const key of ["result", "output", "content", "data", "text"]) {
    const proof = proofPathFromResponse(value[key], depth + 1);
    if (proof) return proof;
  }
  return null;
}

function gateOptions(command) {
  // Don't classify grep, echo, or arbitrary strings containing the filename
  // as an executed validator. Proof and original input hashes are checked at Stop.
  if (!/(?:^|[;&\n])\s*(?:(?:bash|sh)\s+-lc\s+["'])?\s*(?:&\s*)?node(?:\.exe)?\s+(?:"[^"]*run-iteration-gate\.mjs"|[^\s;"']*run-iteration-gate\.mjs)/i.test(command)) return null;
  const values = new Map();
  for (const match of command.matchAll(ARG)) {
    if (values.has(match[1])) return null;
    values.set(match[1], match[2] ?? match[3] ?? match[4]);
  }
  if (!values.has("receipt") || !values.has("proof") || values.has("check-proof")) return null;
  const options = Object.fromEntries(values);
  if (Object.values(options).some(x => typeof x !== "string" || x.length > 2048)) return null;
  return options;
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
  root = join(homedir(), ".codex", "design-with-ai", "turns"),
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
      let ownerIntent=null;
      try{ownerIntent=captureOwnerTurnApproval(event,preEditRoot?{root:preEditRoot}:{});}catch{}
      entry = { kind: "prompt", at: new Date(now).toISOString(), ...classifyPrompt(event.prompt), ...(ownerIntent?{modifying:true,explicit:true,structuralRequired:true}:{}) };
      // Start the current turn fresh: never reuse a previous prompt or gate.
      writeFileSync(target, JSON.stringify(entry) + "\n", { mode: 0o600, flag: "w" });
      cleanup(dir, now);
      return { recorded: true, cause: "PROMPT_CONTEXT" };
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
    const proof = allowedTool && !failed ? gateOptions(command) : null;
    if (proof) {
      // The runner resolves relative input paths against the process cwd.
      // Store that same absolute interpretation for the Stop-side proof check.
      const options = Object.fromEntries(Object.entries(proof).map(([key, value]) =>
        [key, isAbsolute(value) ? value : resolve(event.cwd, value)]));
      entry = { kind: "gate", options };
    } else if (toolName === "functions.exec" && !failed) {
      // Never parse the opaque JS wrapper as an executed shell command.
      const path = proofPathFromResponse(response);
      if (path) entry = { kind: "proof-hint", proofPath: path };
    }
    if (!entry || !existsSync(target)) return { recorded: false, cause: "NOT_RELEVANT" };
    if (statSync(target).size > MAX_FILE) return { recorded: false, cause: "SIZE_LIMIT" };
    appendFileSync(target, JSON.stringify(entry) + "\n", { encoding: "utf8", mode: 0o600 });
    return { recorded: true, cause: entry.kind === "gate" ? "GATE_CANDIDATE" :
      entry.kind === "proof-hint" ? "PROOF_HINT_CANDIDATE" : "SKILL_CANDIDATE" };
  } catch {
    return { recorded: false, cause: "IO_ERROR" };
  }
}

export function readTurnContext(event, {
  root = join(homedir(), ".codex", "design-with-ai", "turns"),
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
    return {
      userBoundary: true, userPrompt: "", promptAt: parsed[0].at, modifying: parsed[0].modifying,
      explicit: parsed[0].explicit,
      ...(parsed[0].structuralRequired === true ? {structuralRequired:true} : {}),
      readsSkill: parsed.some(x => x.kind === "skill"),
      gateCommands, proofHints, confidence: "NATIVE_TURN_EVENTS",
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
    recordTurnHook(JSON.parse(raw));
  } catch { /* fail open; never report a tool hook failure for diagnostic state */ }
  // Successful empty stdout is supported by both UserPromptSubmit and
  // PostToolUse. Do not send unsupported continuation fields to tool hooks.
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
