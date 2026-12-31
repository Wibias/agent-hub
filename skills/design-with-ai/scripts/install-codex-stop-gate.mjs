#!/usr/bin/env node
// Opt-in additive Codex hook installer. Dry-run by default.
// The Stop hook cannot rely only on transcript_path: Codex permits null.
// Supporting UserPromptSubmit/PostToolUse hooks capture turn-scoped metadata.
import {
  copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, writeFileSync,
} from "node:fs";
import { codexSessionHome } from "./codex-state-paths.mjs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const file = fileURLToPath(import.meta.url);
const defaultSkill = resolve(dirname(file), "..");
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const markers = {
  Stop: /(?:^|[\\/])codex-stop-gate\.mjs(?:"|\s|$)/i,
  UserPromptSubmit: /(?:^|[\\/])codex-turn-context\.mjs(?:"|\s|$)/i,
  PostToolUse: /(?:^|[\\/])codex-turn-context\.mjs(?:"|\s|$)/i,
  PreToolUse: /(?:^|[\\/])codex-preedit-guard\.mjs(?:"|\s|$)/i,
};

// Exact historical standalone Impeccable lifecycle scripts. A path in
// commandWindows OR command is enough; never touch design-with-ai's vendored
// Impeccable references, unrelated hooks, or the skill directory itself.
const oldImpeccableHook = /(?:^|[\s"'\\/])impeccable[\\/]scripts[\\/][\w.-]*hook\.(?:mjs|js|cjs)(?=["'\s;)\]}]|$)/i;
function removeImpeccableHookEntries(config) {
  let removed = 0;
  for (const [event, groups] of Object.entries(config.hooks)) {
    if (!Array.isArray(groups)) throw new Error("Hook event registry must be an array");
    const kept = [];
    for (const group of groups) {
      if (!isObject(group) || !Array.isArray(group.hooks)) {
        kept.push(group);
        continue;
      }
      const hooks = group.hooks.filter(h => {
        const matches = oldImpeccableHook.test(String(h?.command ?? "")) ||
          oldImpeccableHook.test(String(h?.commandWindows ?? ""));
        if (matches) removed++;
        return !matches;
      });
      if (hooks.length) kept.push({ ...group, hooks });
    }
    config.hooks[event] = kept;
  }
  return removed;
}

function readConfig(path) {
  if (!existsSync(path)) return { hooks: {} };
  const stat = lstatSync(path);
  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw new Error("Refusing symlinked or non-file hooks.json: " + path);
  }
  const data = JSON.parse(readFileSync(path, "utf8"));
  if (!isObject(data) || (data.hooks !== undefined && !isObject(data.hooks))) {
    throw new Error("Existing hooks.json must be an object with an object hooks property");
  }
  return { ...data, hooks: { ...(data.hooks || {}) } };
}

function updateEvent(existing, marker, entry) {
  if (!Array.isArray(existing)) throw new Error("Hook event registry must be an array");
  const groups = [];
  for (const group of existing) {
    if (!isObject(group) || !Array.isArray(group.hooks)) {
      groups.push(group);
      continue;
    }
    const remaining = group.hooks.filter((item) =>
      !marker.test(String(item?.commandWindows ?? item?.command ?? "")));
    if (remaining.length) groups.push({ ...group, hooks: remaining });
  }
  groups.push(entry);
  return groups;
}

export function planInstall({
  hooksPath = join(codexSessionHome(), "hooks.json"),
  skillDir = defaultSkill,
  removeImpeccableHooks = false,
  preEditGuard = false,
} = {}) {
  const destination = resolve(hooksPath);
  const root = resolve(skillDir);
  const stopFile = join(root, "scripts", "codex-stop-gate.mjs");
  const contextFile = join(root, "scripts", "codex-turn-context.mjs");
  const preEditFile = join(root, "scripts", "codex-preedit-guard.mjs");
  for (const source of [stopFile, contextFile, ...(preEditGuard ? [preEditFile] : [])]) {
    if (!existsSync(source)) throw new Error("Codex hook script is missing: " + source);
    if (/["\r\n]/.test(source)) throw new Error("Unsafe hook script path");
  }
  const config = readConfig(destination);
  const original = JSON.stringify(config);
  const removedImpeccableHooks = removeImpeccableHooks ? removeImpeccableHookEntries(config) : 0;
  const stopCommand = "node \"" + stopFile + "\"";
  const contextCommand = "node \"" + contextFile + "\"";
  const entry = (command, statusMessage, matcher, timeout = 15) => ({
    ...(matcher ? { matcher } : {}),
    hooks: [{ type: "command", command, commandWindows: command,
      timeout, statusMessage }],
  });
  // Stop hashes the source twice around an independent validator (up to 30s).
  config.hooks.Stop = updateEvent(config.hooks.Stop ?? [], markers.Stop,
    entry(stopCommand, "Checking design iteration proof", undefined, 90));
  config.hooks.UserPromptSubmit = updateEvent(config.hooks.UserPromptSubmit ?? [],
    markers.UserPromptSubmit, entry(contextCommand, "Recording design turn scope"));
  config.hooks.PostToolUse = updateEvent(config.hooks.PostToolUse ?? [],
    markers.PostToolUse, entry(contextCommand, "Recording design gate and patch calls", "Bash|exec_command|functions\\.exec|apply_patch"));
  if (preEditGuard) {
    const guard = entry('node "' + preEditFile + '"', 'Checking armed design phase', undefined, 90);
    config.hooks.PreToolUse = updateEvent(config.hooks.PreToolUse ?? [], markers.PreToolUse, guard);
  }
  return {
    hooksPath: destination, skillDir: root,
    changed: JSON.stringify(config) !== original,
    config, command: stopCommand, contextCommand, removedImpeccableHooks,
  };
}

export function installCodexStopGate(options = {}) {
  const plan = planInstall(options);
  const apply = options.apply === true;
  let backupPath = null;
  if (apply && plan.changed) {
    mkdirSync(dirname(plan.hooksPath), { recursive: true });
    if (existsSync(plan.hooksPath)) {
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      backupPath = plan.hooksPath + ".backup-" + stamp;
      copyFileSync(plan.hooksPath, backupPath);
    }
    writeFileSync(plan.hooksPath, JSON.stringify(plan.config, null, 2) + "\n");
  }
  return {
    schemaVersion: 2, hooksPath: plan.hooksPath, skillDir: plan.skillDir,
    wouldChange: plan.changed, applied: apply && plan.changed, backupPath,
    removedImpeccableHooks: apply ? plan.removedImpeccableHooks : 0,
    plannedImpeccableHookRemoval: plan.removedImpeccableHooks,
    hooks: ["UserPromptSubmit", "PostToolUse", "Stop", ...(options.preEditGuard ? ["PreToolUse"] : [])],
    nextAction: "Restart Codex if needed; run /hooks and review/trust all installed design-with-ai commands.",
    warning: "Hooks are opt-in, may be disabled, and cannot certify actual UI correctness.",
  };
}

function main() {
  try {
    const args = process.argv.slice(2);
    const parsed = {};
    for (let i = 0; i < args.length; i++) {
      const arg = args[i];
      if (arg === "--apply") parsed.apply = true;
      else if (arg === "--pre-edit-guard") parsed.preEditGuard = true;
      else if (arg === "--remove-impeccable-hooks") parsed.removeImpeccableHooks = true;
      else if (arg === "--hooks" || arg === "--skill-dir") {
        const v = args[++i];
        if (!v || v.startsWith("--")) throw new Error(arg + " requires a path");
        parsed[arg === "--hooks" ? "hooksPath" : "skillDir"] = v;
      } else if (arg === "--help") {
        process.stdout.write("Usage: node install-codex-stop-gate.mjs [--apply] [--pre-edit-guard] [--remove-impeccable-hooks] [--hooks <file>] [--skill-dir <skill-root>]\nDry-run by default.\n"); return;
      } else throw new Error("Unexpected argument: " + arg);
    }
    process.stdout.write(JSON.stringify(installCodexStopGate(parsed), null, 2) + "\n");
  } catch (error) {
    process.stderr.write(error.message + "\n");
    process.exitCode = 2;
  }
}
if (process.argv[1] && resolve(process.argv[1]) === file) main();
