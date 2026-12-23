import { closeSync, constants, fstatSync, lstatSync, openSync, readFileSync, readSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { activationReceiptPath, readActivationReceipt } from '../skills/github-delivery/scripts/lib/watchdog-activation.mjs';
import { watchdogStatePath } from '../skills/github-delivery/scripts/lib/watchdog-state-store.mjs';

const registry = JSON.parse(readFileSync(new URL('../agent-runtime/host-capabilities.json', import.meta.url), 'utf8'));
const hookEvents = ['PreToolUse', 'PostToolUse', 'Stop', 'SubagentStop', 'SessionEnd'];
const reasons = new Set(['streaming_interruption_unavailable', 'hook_trust_required', 'progress_watchdog_unavailable']);
const count = v => Number.isSafeInteger(v) && v >= 0 ? v : null;
const modelCatalogs = new Set(['models_cache.json', 'opencodex-catalog.json']);
const modelSlug = /^[a-z0-9][a-z0-9._:-]*(?:\/[a-z0-9][a-z0-9._:-]*)*$/i;
function regular(path, max) {
  try {
    const s = lstatSync(path);
    return s.isFile() && !s.isSymbolicLink() && s.size <= max;
  } catch { return false; }
}
function readJson(path, max = 1024 * 1024) {
  let fd;
  try {
    const before = lstatSync(path);
    if (!before.isFile() || before.size > max) return null;
    fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
    const opened = fstatSync(fd);
    if (!opened.isFile() || opened.size > max || opened.dev !== before.dev || opened.ino !== before.ino) return null;
    const bytes = Buffer.alloc(opened.size + 1);
    let length = 0;
    while (length < bytes.length) {
      const received = readSync(fd, bytes, length, bytes.length - length, null);
      if (!received) break;
      length += received;
    }
    return length === opened.size ? JSON.parse(bytes.toString('utf8', 0, length)) : null;
  } catch { return null; }
  finally { if (fd !== undefined) closeSync(fd); }
}
function describeModel(home, model, modelCatalog) {
  if (typeof model !== 'string' || model.length > 200 || model.trim() !== model || !modelSlug.test(model) || !modelCatalogs.has(modelCatalog)) {
    throw new Error('Invalid model or catalog');
  }
  const file = readJson(join(home, modelCatalog), 4 * 1024 * 1024);
  const matches = Array.isArray(file?.models) ? file.models.filter(entry => entry?.slug === model) : null;
  const entry = matches?.length === 1 ? matches[0] : null;
  const declared = entry?.input_modalities;
  const valid = Array.isArray(declared) && declared.length > 0 &&
    declared.every(modality => modality === 'text' || modality === 'image') &&
    new Set(declared).size === declared.length;
  return {
    slug: model,
    slugSource: 'caller-selected',
    catalog: modelCatalog,
    status: !matches ? 'catalog_unavailable' : matches.length === 0 ? 'model_not_found' :
      matches.length > 1 ? 'model_ambiguous' : valid ? 'catalog_declared' : 'modalities_unknown',
    inputModalities: valid ? declared : null,
    imageInputDeclared: valid ? declared.includes('image') : null,
    contextWindow: count(entry?.context_window),
    autoCompactTokenLimit: count(entry?.auto_compact_token_limit),
    liveImageDelivery: 'unverified',
  };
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
  sessionId, turnId, agentId = 'main', model, modelCatalog = 'models_cache.json' } = {}) {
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
    ...(model !== undefined ? { model: describeModel(home, model, modelCatalog) } : {}),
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
export function inspectHostedDot() {
  const { status, reason, requiredEvidence } = registry.hosts.dot.workspaceAuthority;
  return { host: 'dot', hostSource: 'caller-selected', diagnosticOnly: true,
    workspaceAuthority: { status, reason, requiredEvidence }, codexStopEnforcement: 'not-established' };
}

function main() {
  if (process.argv.length === 4 && process.argv[2] === '--host' && process.argv[3] === 'dot') {
    console.log(JSON.stringify(inspectHostedDot(), null, 2));
    return;
  }
  const options = {};
  const keys = { '--frontend': 'frontend', '--codex-home': 'codexHome', '--session': 'sessionId', '--turn': 'turnId', '--agent': 'agentId',
    '--model': 'model', '--catalog': 'modelCatalog' };
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const key = Object.hasOwn(keys, args[i]) ? keys[args[i]] : null;
    const value = args[++i];
    if (!key || !value || value.startsWith('--')) throw new Error('Invalid runtime status argument');
    options[key] = value;
  }
  if (Boolean(options.sessionId) !== Boolean(options.turnId)) throw new Error('Specify both --session and --turn');
  if (options.modelCatalog && !options.model) throw new Error('Specify --model with --catalog');
  console.log(JSON.stringify(inspectAgentRuntime(options), null, 2));
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(); } catch { console.error('Runtime status arguments invalid'); process.exitCode = 2; }
}
