import test from 'node:test';
import assert from 'node:assert/strict';
import {writeFileSync, mkdtempSync, readFileSync, rmSync} from 'node:fs';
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
  const second = await run();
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

test('Draht rejects backfilled history and a second attempt at a rejected tile treatment', async t => {
  const options = session(t);
  const file = join(options.dir,'picker');
  writeFileSync(file, 'original');
  let reviewer = 0;
  const run = props => runRound({...options, files:[file], tests:{picker:()=>true},
    review: (_,source) => ({source, reviewer:'blind'+(++reviewer), evidenceRef:'review'+reviewer,
      scope:'picker', scores:[8,7], improvedIds:[], critical:0,regressions:0,high:0,medium:1,low:0}),
    ...props});
  const issue = {id:'D1',priority:'HIGH',disposition:'PERSISTS',reassessment:{observed:true}};
  const prepare = {baseline:{intent:'IMPROVE',findings:[issue]},receipt:{findings:[issue]},
    view:'chat',strategy:'light-tiles',usage:{tokens:10,context:100,budget:40}};
  await run();
  writeFileSync(file,'already edited');
  await assert.rejects(run({prepare}), /before controller/);
  await assert.rejects(run(), /Unplanned/);
  writeFileSync(file,'original');
  const stop = await run({prepare:{...prepare,usage:{...prepare.usage,tokens:40}}});
  assert.equal(stop.outcome,'STOP_LIMIT');
  assert.equal((await run({prepare})).action,'REPAIR_SOURCE');
  writeFileSync(file,'light tiles');
  const round = await run();
  assert.equal(round.summary.best,1);
  assert.equal(round.summary.rejected,1);
  const next = await run({prepare});
  assert.equal(next.action,'RERENDER');
  await assert.rejects(run({prepare:{...prepare,receipt:{...prepare.receipt,
    repairLoop:{attempts:[{}]}}}}), /history/);
});

test('a fresh better review selects the matching source and retains rejected approaches', async t => {
  const options = session(t);
  const file = join(options.dir,'source');
  writeFileSync(file,'v1');
  const issue = {id:'D1',priority:'HIGH',disposition:'PERSISTS',reassessment:{observed:true}};
  const prepare = {baseline:{intent:'IMPROVE',findings:[issue]},receipt:{findings:[issue]},
    view:'chat',strategy:'tiles',usage:{tokens:10,context:100,budget:40}};
  let nth = 0;
  const run = props => runRound({...options, files:[file], tests:{picker:()=>true},
    review: (_,source) => ({source,reviewer:'agent'+(++nth),evidenceRef:'ref'+nth,
      scope:'picker',scores:[nth === 3 ? 9 : 7],improvedIds:['D1'],
      critical:0,regressions:0,high:0,medium:1,low:0}), ...props});
  await run();
  await run({prepare});
  writeFileSync(file,'v2');
  const second = await run({capture:ids => {
    const frames = options.capture(ids);
    frames.chat.bytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR4nGNkYPjPwMDAxAAGAAsfAQMU4wsAAAAAAElFTkSuQmCC','base64');
    return frames;
  }});
  assert.equal(second.summary.best,1);
  await assert.rejects(run({prepare}), /Rejected strategy/);
  const usage = {tokens:22,context:130,budget:40};
  await run({prepare:{...prepare,strategy:'outline',usage}});
  writeFileSync(file,'v3');
  const last = await run({final:true});
  assert.equal(last.summary.best,3);
  assert.equal(last.plan.contextGrowth,30);
  assert.match(readFileSync(join(options.dir,'report.md'),'utf8'), /Best reviewed round: 3/);
});
