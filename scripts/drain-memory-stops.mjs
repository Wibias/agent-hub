import { DatabaseSync } from 'node:sqlite';
import { existsSync, writeFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { openStopQueue } from '../memory-engine/stop-queue.mjs';
import { defaultCodexMemoryDbPath } from '../memory-engine/adapters/codex-hook-cli-core.mjs';
import { memoryRestoreLocked } from '../memory-engine/memory-maintenance-lock.mjs';
import { runCodexPassiveMemoryHook } from '../memory-engine/adapters/codex-passive-memory-hook-cli.mjs';

const dbPath = defaultCodexMemoryDbPath();
async function drain() {
  if (!existsSync(dbPath) || !existsSync(dbPath + '.stops') || memoryRestoreLocked({ dbPath })) return;
  const queue = openStopQueue(dbPath);
  try {
    for (let i = 0; i < 32; i++) {
      const job = queue.take();
      if (!job) break;
      let state = job.attempts > 4 ? 'review' : 'retry';
      if (job.previous) {
        const db = new DatabaseSync(dbPath, { readOnly: true });
        try {
          const prior = db.prepare('SELECT status FROM memory_pipeline_runs WHERE id=?').get(job.previous);
          if (prior?.status === 'drained') state = 'done';
          if (prior?.status === 'partial') state = 'review';
        } finally { db.close(); }
      }
      if (state === 'retry') {
        await runCodexPassiveMemoryHook({
          queuedJob: { ...job, dbPath },
          event: { hook_event_name: 'Stop', cwd: job.cwd, session_id: job.sessionId, turn_id: job.turnId },
          configOptions: { ignoreMemoryEnv: true, model: job.model, reasoningEffort: job.reasoningEffort, judgeTimeoutMs: job.judgeTimeoutMs },
          createPipelineRunId: () => job.run,
          onOutcome: value => { state = value; },
        });
      }
      const recorded = queue.finish(job, state);
      console.log(JSON.stringify({ job: job.id, state: recorded, attempt: job.attempts }));
    }
  } finally { queue.close(); }
}
const watch = process.argv.includes('--watch');
if (watch) {
  const heartbeat = () => writeFileSync(dbPath + '.worker', String(process.pid));
  heartbeat();
  setInterval(heartbeat, 5000).unref();
}
do {
  try { await drain(); } catch (error) {
    if (!watch) throw error;
    console.error('Stop worker unavailable', error.code);
  }
  if (watch) await delay(5000);
} while (watch);
