import {createHash} from 'node:crypto';
import {readFileSync, readdirSync, writeFileSync, renameSync, unlinkSync} from 'node:fs';
import {join} from 'node:path';
import {pngDimensions} from './concept-png.mjs';

import {assessment, authorize, pending, progress, sourceDigest} from './repair-progress.mjs';

const hash = data => createHash('sha256').update(data).digest('hex');
const label = id => typeof id === 'string' && /^[a-zA-Z0-9][\w.-]{0,100}$/.test(id);
const list = ids => Array.isArray(ids) && ids.length > 0 && ids.every(label);

function report(rows) {
  const lines = ['# Repair evidence' + (rows[0].replay ? ' (historical replay)' : ''),
    'Mechanical observations only. Visual review and the iteration gate remain separate.'];
  for (const {round, source, frames, tests, failed, final, selected} of rows) {
    lines.push('', '## Round ' + round + (failed ? ' FAILED' : final ? ' FINAL CAPTURE' : ''),
      'Source ' + source, 'Requested ' + selected.join(', '));
    const {plan,review} = rows[round-1];
    if (plan) lines.push('Controller: ' + plan.decision.action + ' ' + plan.findingId,
      plan.usage ? 'Tokens ' + plan.usage.tokens + '/' + plan.usage.budget +
        ', context ' + plan.usage.context + ', growth ' + (plan.contextGrowth ?? 'unknown') : 'Usage unavailable');
    if (review) lines.push('Weakest ' + review.weakest + ', mean ' + review.mean.toFixed(2));
    for (const test of tests) lines.push('- ' + test.name + ' ' + test.result);
    if (!tests.length) lines.push('No functional tests recorded.');
    for (const f of frames) lines.push('- ' + f.view + ' ' + f.delta + ' ' + f.width + '×' + f.height);
  }
  const {best,rejected} = progress(rows);
  if (best) lines.push('', 'Best reviewed round: ' + best.round);
  for (const r of rejected) lines.push('Rejected approach in round ' + r.round + ' for ' + r.findingId);
  return lines.join('\n') + '\n';
}

export async function runRound({dir, views, suite, changed, source, capture,
  files, prepare, review, tests = {}, final = false, replay = false}) {
  if (files) source = sourceDigest(files);
  if (!list(views) || new Set(views).size !== views.length ||
      typeof source !== 'string' || !/^[a-f0-9]{64}$/.test(source) ||
      typeof final !== 'boolean' || typeof replay !== 'boolean' ||
      typeof capture !== 'function' || !suite || typeof suite !== 'object' ||
      !Object.values(suite).every(ids => list(ids) && ids.every(v => views.includes(v))) ||
      !Object.entries(tests).every(([name, fn]) => label(name) && typeof fn === 'function'))
    throw Error('Invalid repair session configuration');
  const lock = join(dir, '.running');
  writeFileSync(lock, '', {flag:'wx'});
  try {
    const session = hash(JSON.stringify({views, suite, replay, files}));
    const rows = readdirSync(dir).filter(n => /^round-\d+\.json$/.test(n))
      .map(n => JSON.parse(readFileSync(join(dir,n),'utf8'))).sort((a,b) => a.round-b.round);
    if (rows.some((row,i) => row.session !== session || row.round !== i+1))
      throw Error('Incompatible or incomplete session');
    for (let i=1; i<rows.length && !replay; i++) {
      const expected = pending(dir,rows.slice(0,i),rows[i].source);
      if (JSON.stringify(expected) !== JSON.stringify(rows[i].plan))
        throw Error('Repair history does not match the pre-edit decision');
    }
    const prior = rows.at(-1);
    if (prior?.final && !prior.failed) throw Error('Session closed');
    if (prepare) return authorize(dir, rows, {...prepare, files});
    const plan = pending(dir,rows,source);
    if (plan && (!files || !review || !Object.keys(tests).length))
      throw Error('Repair requires source files, tests and review');
    const full = !prior || prior.failed || final || !list(changed) ||
      changed.some(key => !Object.hasOwn(suite,key));
    const affected = full ? views : changed.flatMap(key => suite[key]);
    if (plan && !affected.includes(plan.view)) throw Error("Missing repair target");
    const selected = views.filter(view => affected.includes(view));
    const last = new Map(rows.filter(r => !r.failed).flatMap(r => r.frames.map(f => [f.view,f])));
    const row = {session, plan, round:rows.length+1, source, replay, final, selected,
      tests:[], frames:[], failed:true};
    try {
      for (const [name, check] of Object.entries(tests)) {
        const test = {name, result:'FAIL'};
        row.tests.push(test);
        if (await check() !== true) throw Error('Test failed: ' + name);
        test.result = 'PASS';
      }
      const captures = await capture([...selected]);
      for (const view of selected) {
        const frame = captures?.[view];
        if (!Buffer.isBuffer(frame?.bytes) || typeof frame.ref !== 'string' || !frame.ref.trim())
          throw Error('Missing capture: ' + view);
        const info = pngDimensions(frame.bytes);
        const previous = last.get(view);
        const unchanged = previous?.pixelSha256 === info.pixelSha256;
        row.frames.push({view, ref:frame.ref, ...info, sha256:hash(frame.bytes), unchanged,
          delta:!previous ? 'first' : unchanged ? 'unchanged' : 'changed'});
      }
      if (review) {
        if (replay) throw Error('Replay cannot certify a repair');
        row.review = assessment(await review(structuredClone(row.frames),source),row,rows);
      }
      if (files && sourceDigest(files) !== source) throw Error('Source changed during capture');
      row.failed = false;
    } finally {
      writeFileSync(join(dir,'round-'+row.round+'.json'), JSON.stringify(row), {flag:'wx',mode:0o600});
      const tmp = join(dir,'report.tmp');
      writeFileSync(tmp, report([...rows,row]), {flag:'wx',mode:0o600});
      renameSync(tmp,join(dir,'report.md'));
    }
    const changedViews = row.frames.filter(f => !f.unchanged).map(f => f.view);
    const {best,rejected} = progress([...rows,row]);
    return {...row, summary:{round:row.round, best:best?.round, rejected:rejected.length || undefined,
      changed:changedViews,
      unchanged:row.frames.length-changedViews.length, tests:row.tests}};
  } finally {
    unlinkSync(lock);
  }
}
