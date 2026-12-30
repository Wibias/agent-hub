import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { parseRecallRelevanceJudgment, validateRecallRelevanceJudgment, cacheHit } from './recall-relevance-selector.mjs';

const ttl = 120_000;
/** @param {string|Buffer} value */
const digest = value => createHash('sha256').update(value).digest('hex');

/** @param {{env:NodeJS.ProcessEnv, projectId:string, git:{repoPath:string,branch:string,revisionSha:string},model?:string,cwd:string}} opts */
export function decisionScope({ env, projectId, git, model, cwd }) {
  const home = env.CODEX_HOME || join(homedir(), '.codex');
  const auth = statSync(join(home, 'auth.json'));
  return [home, auth.mtimeMs, auth.size, digest(readFileSync(join(home, 'config.toml'))),
    projectId, git.repoPath, git.branch, git.revisionSha, cwd, model, env.CODEX_BIN, 'low', 1];
}

/** @template T
 * @param {string} path
 * @param {(db:DatabaseSync)=>T} fn
 */
function access(path, fn) {
  let db;
  try {
    db = new DatabaseSync(path);
    db.exec('PRAGMA busy_timeout=50; CREATE TABLE IF NOT EXISTS decisions (key TEXT PRIMARY KEY, created INTEGER, positions TEXT, checksum TEXT)');
    return fn(db);
  } catch { return null; }
  finally { db?.close(); }
}

// Cache only ordered offsets into an exact, freshly authorized candidate set.
// Never persist the prompt, claim text, IDs or model rationale.
/** @typedef {{items:Array<{claim:{id:string}}>,maxSelected:number,policyVersion:string,prompt:string}} Request */
/** @param {{path:string,scope:unknown,judge:(args:Request)=>Promise<unknown>,now?:()=>number}} options */
export function cachedRecallJudge({ path, scope, judge, now = Date.now }) {
  /** @param {Request} args */
  return async args => {
    const ids = args.items.map(item => item.claim.id);
    const options = { allowedIds: new Set(ids), maxSelected: args.maxSelected };
    let key;
    try { key = digest(JSON.stringify([scope, args.policyVersion, args.prompt, args.items, args.maxSelected])); }
    catch { return judge(args); }
    const row = access(path, db => db.prepare('SELECT * FROM decisions WHERE key=?').get(key));
    if (row && typeof row.created === 'number' && typeof row.positions === 'string'
        && now() >= row.created && now() - row.created < ttl
        && digest(JSON.stringify([key,row.created,row.positions])) === row.checksum) {
      try {
        const positions = /** @type {number[]} */ (JSON.parse(row.positions));
        const selected = positions.map(i => Number.isInteger(i) && i >= 0 ? ids[i] : null);
        const result = validateRecallRelevanceJudgment({ selected_ids: selected, reason: 'Validated exact recall cache hit' }, options);
        Object.defineProperty(result, cacheHit, { value: true });
        return result;
      } catch { /* Treat corrupt entries as misses. */ }
    }
    const raw = await judge(args);
    const result = typeof raw === 'string' ? parseRecallRelevanceJudgment(raw, options)
      : validateRecallRelevanceJudgment(raw, options);
    const positions = JSON.stringify(result.selected_ids.map(id => ids.indexOf(id)));
    const created = now();
    access(path, db => {
      db.prepare('DELETE FROM decisions WHERE created<=? OR created>?').run(created - ttl, created);
      db.prepare('INSERT OR REPLACE INTO decisions VALUES(?,?,?,?)')
        .run(key, created, positions, digest(JSON.stringify([key,created,positions])));
      db.exec('DELETE FROM decisions WHERE key IN (SELECT key FROM decisions ORDER BY created DESC LIMIT -1 OFFSET 256)');
    });
    return result;
  };
}
