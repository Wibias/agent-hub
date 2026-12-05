import { lstatSync, readFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { activationReceiptPath, readActivationReceipt } from '../skills/github-delivery/scripts/lib/watchdog-activation.mjs';
import { watchdogStatePath } from '../skills/github-delivery/scripts/lib/watchdog-state-store.mjs';

const registry = JSON.parse(readFileSync(new URL('../agent-runtime/host-capabilities.json', import.meta.url), 'utf8'));
const hookEvents = ['PreToolUse', 'PostToolUse', 'Stop', 'SubagentStop', 'SessionEnd'];
const reasons = new Set(['streaming_interruption_unavailable', 'hook_trust_required', 'progress_watchdog_unavailable']);
const count = v => Number.isSafeInteger(v) && v >= 0 ? v : null;
function regular(path, max) {
  try {
    const s = lstatSync(path);
    return s.isFile() && !s.isSymbolicLink() && s.size <= max;
  } catch { return false; }
}
function readJson(path, max = 1024 * 1024) {
  if (!regular(path, max)) return null;
  try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return null; }
}
function configuredEvents(config) {
  return hookEvents.filter(event => Array.isArray(config?.hooks?.[event]) &&
    config.hooks[event].some(group => Array.isArray(group?.hooks) &&
      group.hooks.some(hook => hook?.type === 'command' &&
        [hook.command, hook.commandWindows].some(cmd => typeof cmd === 'string' &&
          /(?:^|[\\/])codex-watchdog-hook\.mjs(?:["'\s]|$)/i.test(cmd)))));
}
export function inspectAgentRuntime({ frontend = 'unknown', codexHome = process.env.CODEX_HOME?.trim() || join(homedir(), '.codex'),
  stateRoot = process.env.GITHUB_DELIVERY_WATCHDOG_STATE_DIR || join(tmpdir(), 'github-delivery-watchdog'),
  sessionId, turnId, agentId = 'main' } = {}) {
  const known = Object.hasOwn(registry.hosts.codex.frontends, frontend) ? registry.hosts.codex.frontends[frontend] : null;
  const home = resolve(codexHome);
  const config = readJson(join(home, 'hooks.json'));
  const events = configuredEvents(config);
  const receipt = regular(activationReceiptPath({ codexHome: home }), 64 * 1024) ? readActivationReceipt({ codexHome: home }) : null;
  const progress = sessionId && turnId ? readJson(watchdogStatePath(stateRoot, { sessionId, turnId, agentId }))?.watchdog : null;
  return {
    frontend: known ? frontend : 'unknown',
    frontendSource: known ? 'caller-selected' : 'unknown',
    runtime: 'codex',
    capabilityEvidence: known?.evidence?.status ?? 'unverified',
    watchdog: {
      configuredEvents: events,
      missingEvents: hookEvents.filter(event => !events.includes(event)),
      configurationReadable: config !== null,
      receiptMode: receipt?.mode ?? 'unknown',
      receiptHookTrustVerified: receipt?.hookTrustVerified ?? false,
      receiptDegradationReason: reasons.has(receipt?.degradationReason) ? receipt.degradationReason : null,
      hookTrustNow: 'unverified',
      liveEnforcement: 'unverified',
      reason: !receipt ? 'activation_receipt_missing_or_invalid' :
        events.length !== hookEvents.length ? 'hook_configuration_incomplete' : 'historical_receipt_not_live_proof',
      progress: progress?.schemaVersion === 2 ? {
        evidenceAttempts: count(progress.consecutiveEvidenceAttempts),
        executionProgress: count(progress.executionProgressCount),
        stateProgress: count(progress.stateProgressCount),
        workflowProgress: count(progress.workflowProgressCount),
        stateGeneration: count(progress.stateGeneration),
        source: 'stored_turn_snapshot_not_live_status',
      } : null,
    },
  };
}
function main() {
  const options = {};
  const keys = { '--frontend': 'frontend', '--codex-home': 'codexHome', '--session': 'sessionId', '--turn': 'turnId', '--agent': 'agentId' };
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const key = keys[args[i]];
    const value = args[++i];
    if (!key || !value || value.startsWith('--')) throw new Error('Invalid runtime status argument');
    options[key] = value;
  }
  if (Boolean(options.sessionId) !== Boolean(options.turnId)) throw new Error('Specify both --session and --turn');
  console.log(JSON.stringify(inspectAgentRuntime(options), null, 2));
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(); } catch { console.error('Runtime status arguments invalid'); process.exitCode = 2; }
}
