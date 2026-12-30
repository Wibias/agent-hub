import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, win32 } from 'node:path';
import { fileURLToPath } from 'node:url';

/** @param {{hook_event_name:string,prompt?:string}} event */
export function isSuggestion(event) {
  return event?.hook_event_name === 'UserPromptSubmit' && typeof event.prompt === 'string'
    && event.prompt.startsWith('This is an app-generated request for a suggested next user message. The user did not write this ');
}

const hub = fileURLToPath(new URL('../', import.meta.url)).replace(/[\\/]$/, '');
/** @param {string} a @param {unknown} b */
function same(a, b) {
  return typeof b === 'string' && win32.isAbsolute(a) && win32.isAbsolute(b)
    && win32.relative(a,b) === '';
}

/** @param {string} cwd @param {Record<string,unknown>} base
 * @param {{phase:number,agentHubWorkspace?:string,calibratedShadow?:boolean,queueReceipt?:boolean}} settings
 * @param {string} repo @param {boolean} ready */
export function desktopOptions(cwd, base, settings, repo, ready) {
  const phase = settings?.phase;
  if (![1,2,3,4].includes(phase)) return { cwd, options: base };
  const root = same(cwd, settings.agentHubWorkspace) && !existsSync(join(cwd,'.git')) ? repo : cwd;
  const options = { ...base };
  if (ready) options.durableStop = true;
  if (settings.queueReceipt === true && !ready && base.judgeTimeoutMs !== undefined) {
    options.durableStop = true;
    if (!base.queueReceipt) options.drainOnce = true;
  }
  if (phase >= 2 && base.recallRelevance) options.warmRecall = true;
  if (phase >= 3 && base.recallRelevance) options.decisionCache = true;
  if (phase >= 4 && same(root, repo)) {
    options.marrowProject = 'AgentHub';
    options.historyRoot = cwd;
  }
  if (settings.calibratedShadow === true && base.recallRelevance && base.recallFastPathShadowReplay
      && !base.recallFastPath && !base.recallFastPathShadow) options.calibratedShadow = true;
  return { cwd: root, options };
}

/** @param {{cwd:string,hook_event_name:string}} event @param {Record<string,unknown>} base */
export function applyDesktopRollout(event, base) {
  const local = process.env.LOCALAPPDATA;
  if (!local || !base.ignoreMemoryEnv || !event?.cwd) return;
  try {
    const dir = join(local,'agent-hub');
    const settings = JSON.parse(readFileSync(join(dir,'desktop-memory.json'),'utf8'));
    let ready = false;
    if (event.hook_event_name === 'Stop') {
      const beat = statSync(join(dir,'memory.sqlite3.worker'), {throwIfNoEntry:false});
      const age = beat ? Date.now() - beat.mtimeMs : Infinity;
      ready = age >= 0 && age < 30000;
    }
    if (event.hook_event_name !== 'Stop') settings.queueReceipt = false;
    const result = desktopOptions(event.cwd, base, settings, hub, ready);
    event.cwd = result.cwd;
    Object.assign(base, result.options);
  } catch { /* Missing or invalid settings leave the installed flags intact. */ }
}
