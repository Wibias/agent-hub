import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { Worker } from 'node:worker_threads';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readPublishedProjectUserMemories } from '../../memory-engine/adapters/project-wide-user-memory.mjs';

test('publication reads tolerate brief locks and surface persistent contention', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'publication-lock-'));
  const dbPath = join(root, 'test.sqlite');
  const db = new DatabaseSync(dbPath);
  t.after(() => { db.close(); rmSync(root, { recursive: true, force: true }); });
  db.exec('PRAGMA journal_mode=DELETE; CREATE TABLE evidence(id,captured_at,metadata_json,project_id,harness,source_kind,source_ref,authority_class)');
  const read = () => readPublishedProjectUserMemories({
    dbPath, projectId: 'example', currentBranch: 'main', query: 'database',
  });
  const locker = new Worker(`
    const { parentPort, workerData } = require('node:worker_threads');
    const db = new (require('node:sqlite').DatabaseSync)(workerData);
    db.exec('BEGIN EXCLUSIVE');
    parentPort.postMessage('locked');
    setTimeout(() => { db.exec('ROLLBACK'); db.close(); }, 80);
  `, { eval: true, workerData: dbPath });
  const finished = once(locker, 'exit');
  await once(locker, 'message');
  try {
    assert.deepEqual(read(), []);
  } finally {
    await finished;
  }
  db.exec('BEGIN EXCLUSIVE');
  try {
    assert.throws(read, { code: 'ERR_SQLITE_ERROR', errcode: 5 });
  } finally {
    db.exec('ROLLBACK');
  }
  assert.deepEqual(read(), []);
});
