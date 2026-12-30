import { DatabaseSync } from 'node:sqlite';
import { createHash, randomUUID } from 'node:crypto';

// Keep the writer lock on a separate SQLite file. Process termination releases
// it immediately, even while the judge is waiting. Enqueues remain independent.
/** @typedef {{projectId:string, branch:string, revisionSha:string, cwd:string, sessionId:string, turnId:string, model?:string|null, reasoningEffort?:string, judgeTimeoutMs?:number}} StopJob */
/** @param {string} dbPath */
export function openStopQueue(dbPath) {
  const db = new DatabaseSync(dbPath + '.stops');
  const mutex = new DatabaseSync(dbPath + '.stops.lock');
  db.exec(`PRAGMA busy_timeout=2500; PRAGMA synchronous=FULL;
    CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY, payload TEXT NOT NULL, state TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0, ready INTEGER NOT NULL DEFAULT 0,
      run TEXT, previous TEXT
    )`);
  /** @type {string|null} */
  let active = null;
  return {
    /** @param {StopJob} job */
    enqueue(job) {
      const id = createHash('sha256').update(JSON.stringify([
        job.projectId, job.branch, job.sessionId, job.turnId,
      ])).digest('hex');
      db.prepare("INSERT OR IGNORE INTO jobs(id,payload,state) VALUES(?,?,'queued')")
        .run(id, JSON.stringify(job));
      return id;
    },
    take() {
      if (active) throw Error('Finish the current job first');
      try { mutex.exec('BEGIN IMMEDIATE'); } catch (error) {
        if (error instanceof Error && 'errcode' in error && error.errcode === 5) return null;
        throw error;
      }
      const row = db.prepare(`UPDATE jobs SET state='running', attempts=attempts+1,
        previous=run, run=? WHERE id=(SELECT id FROM jobs
          WHERE state IN ('queued','running') AND ready<=? ORDER BY ready,rowid LIMIT 1)
        RETURNING *`).get('pipeline-run:' + randomUUID(), Date.now());
      if (!row) { mutex.exec('ROLLBACK'); return null; }
      active = String(row.run);
      const payload = /** @type {StopJob} */ (JSON.parse(String(row.payload)));
      return { ...payload, id: String(row.id), attempts: Number(row.attempts), run: active, previous: row.previous };
    },
    /** @param {{run:string,id:string,attempts:number}} job @param {string} state */
    finish(job, state) {
      if (!active || active !== job.run || !['done','retry','review'].includes(state)) throw Error('Invalid Stop receipt');
      const retry = state === 'retry' && job.attempts < 4;
      const next = retry ? 'queued' : state === 'done' ? 'done' : 'review';
      const { changes } = db.prepare('UPDATE jobs SET state=?,ready=? WHERE id=? AND run=?')
        .run(next, Date.now() + 30000 * job.attempts, job.id, active);
      if (changes !== 1) throw Error('Stop receipt does not match the active job');
      active = null;
      mutex.exec('ROLLBACK');
      return next;
    },
    close() { mutex.close(); db.close(); },
  };
}
