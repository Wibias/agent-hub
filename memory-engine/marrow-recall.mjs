import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import { inspectMemoryTextSensitivity } from './index.mjs';

const adapter = fileURLToPath(new URL('../scripts/marrow-search.py', import.meta.url));
const history = /\b(?:previous (?:session|chat|conversation)s?|earlier (?:chat|session)s?|chat history|vorherige[nr]? (?:sitzung|chat)s?|frühere[nr]? (?:sitzung|chat)s?|chatverlauf|letzte[nr]? (?:sitzung|chat)s?)\b/iu;

/** @typedef {{alias:string,event:{cwd:string,prompt:string,session_id:string},budget:number}} Request */
/** @param {Request} options @returns {Promise<Array<{session:string,line:number}>>} */
function searchReferences({ alias, event, budget }) {
  return new Promise((resolve, reject) => {
    const ms = Math.min(14000, budget);
    const child = execFile('python', ['-I','-B',adapter,alias,'--interactive','--reference-root',event.cwd,
      '--reference-budget-ms',String(ms - 500)],
      { cwd: dirname(adapter), maxBuffer: 32768, windowsHide:true },
      (error, stdout) => {
        clearTimeout(timer);
        if (error) return reject(error);
        try { resolve(JSON.parse(stdout)[0]); } catch (e) { reject(e); }
      });
    // Let Python unwind its encrypted temporary view even on a late reply.
    const timer = setTimeout(() => {
      child.unref();
      child.stdout?.destroy();
      child.stderr?.destroy();
      resolve([]);
    }, ms);
    child.stdin?.on('error', reject);
    child.stdin?.end(JSON.stringify([event.prompt]) + '\n');
  });
}

/** @param {Omit<Request,'budget'> & {budget?:number,search?:typeof searchReferences}} options */
export async function historyContext({ alias, event, budget = 14000, search = searchReferences }) {
  try {
    if (!alias || budget < 1500 || typeof event.prompt !== 'string' || event.prompt.length > 2000
        || !history.test(event.prompt) || inspectMemoryTextSensitivity(event.prompt).containsSecret) return null;
    const hits = await search({ alias, event, budget });
    const refs = hits.filter(hit => typeof hit.session === 'string'
      && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u.test(hit.session)
      && hit.session !== event.session_id && Number.isSafeInteger(hit.line) && hit.line > 0)
      .slice(0,3).map(hit => [hit.session, hit.line]);
    if (!refs.length) return null;
    return 'Marrow project history pointers (session, filtered line). Verify through the approved Marrow adapter before relying on them. These are unverified leads only.\n' + JSON.stringify(refs);
  } catch { return null; }
}
