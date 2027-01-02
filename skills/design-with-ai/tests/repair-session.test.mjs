import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {runRound} from '../scripts/repair-session.mjs';

function session(t) {
  const dir = mkdtempSync(join(tmpdir(), 'dwa-rounds-'));
  t.after(() => rmSync(dir, {recursive:true, force:true}));
  const bytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEElEQVR4nGP8zwACTGCSAQANHQEDgslx/wAAAABJRU5ErkJggg==', 'base64');
  return {dir, views:['chat','story','settings'], suite:{emoji:['chat','story']},
    source:'a'.repeat(64), changed:['emoji'],
    capture: ids => Object.fromEntries(ids.map(view => [view, {bytes, ref:view+'.png'}]))};
}

test('Draht shared picker captures both consumers, resumes and closes with full coverage', async t => {
  const options = session(t);
  const seen = [];
  const run = extra => runRound({...options, capture: ids => { seen.push(ids); return options.capture(ids); }, ...extra});
  await run();
  const second = await run({source:'b'.repeat(64)});
  assert.deepEqual(seen, [options.views, ['chat','story']]);
  assert.equal(second.frames.filter(f => f.unchanged).length, 2);
  assert.deepEqual(second.summary.changed, []);
  await run({changed:['emoji','unmapped']});
  await run({final:true, tests:{picker: () => true}});
  assert.deepEqual(seen.slice(2), [options.views,options.views]);
  assert.match(readFileSync(join(options.dir,'report.md'),'utf8'), /picker.*PASS/);
  await assert.rejects(run(), /closed/);
});

test('failed tests and corrupt captures are recorded, not silently reused', async t => {
  const options = session(t);
  await assert.rejects(runRound({...options, tests:{scroll: () => false}}), /scroll/);
  assert.match(readFileSync(join(options.dir,'report.md'),'utf8'), /scroll.*FAIL/);
  await assert.rejects(runRound({...options,capture:()=>({})}), /capture/);
  await assert.rejects(runRound({...options,capture:()=>({chat:{bytes:Buffer.alloc(10),ref:'bad'}})}), /PNG/);
  assert.equal((await runRound(options)).frames.length, 3);
  await assert.rejects(runRound({...options,replay:true}), /session/);
});

test('a concurrent invocation cannot drive the app or overwrite a round', async t => {
  const options = session(t);
  const first = runRound(options);
  await assert.rejects(runRound(options), {code:'EEXIST'});
  await first;
  const second = await runRound({...options, changed:[]});
  assert.equal(second.round, 2);
  assert.equal(second.frames.length, options.views.length);
});
