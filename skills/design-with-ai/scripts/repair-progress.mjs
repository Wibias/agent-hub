import {createHash} from 'node:crypto';
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {decideRepairLoop} from './repair-loop-controller.mjs';

const hash = data => createHash('sha256').update(data).digest('hex');
const digest = value => hash(JSON.stringify(value));
const valid = value => typeof value === 'string' && value.trim().length > 0;
const count = x => Number.isSafeInteger(x) && x >= 0;
const score = x => Number.isFinite(x) && x >= 0 && x <= 10;
const metrics = ['critical','regressions','high','medium','low'];

export function sourceDigest(files) {
  if (!Array.isArray(files) || !files.length || !files.every(valid)) throw Error('Missing source files');
  return digest([...new Set(files)].sort().map(file => [file, hash(readFileSync(file))]));
}

function better(a,b) {
  if (!b) return true;
  for (const key of metrics) if (a[key] !== b[key]) return a[key] < b[key];
  return a.weakest !== b.weakest ? a.weakest > b.weakest : a.mean > b.mean;
}

export function progress(rows) {
  let best;
  const rejected = [], attempts = [];
  for (const row of rows) {
    if (row.failed || !row.review) {
      if (row.plan) {
        const {findingId,strategy,before} = row.plan;
        rejected.push({findingId,strategy,round:row.round});
        attempts.push({action:'REPAIR_SOURCE',findingId,result:'BLOCKED',sourceBefore:before,sourceAfter:row.source});
      }
      continue;
    }
    const {review, plan, round, source} = row;
    const improved = (!plan || row.frames.some(f => f.view === plan.view && !f.unchanged)) && better(review,best?.review) && !review.regressions;
    if (improved) best = {round,source,review};
    if (!plan) {
      const last = attempts.at(-1);
      if (last?.action === 'REPAIR_SOURCE' && last.result === 'REVISE' &&
          last.renderAfter === last.renderBefore && last.sourceAfter === source) {
        const target = rows.find(r => r.plan && r.source === source)?.plan.view;
        const frame = row.frames.find(f => f.view === target);
        if (frame && frame.pixelSha256 !== last.renderBefore)
          attempts.push({...last,action:'RERENDER',result:'PASS',renderAfter:frame.pixelSha256,evidenceRef:frame.ref});
      }
      continue;
    }
    const frame = row.frames.find(f => f.view === plan.view);
    const gain = improved && review.improvedIds.includes(plan.findingId) &&
      frame.pixelSha256 !== plan.renderBefore;
    if (!gain) rejected.push({findingId:plan.findingId, strategy:plan.strategy, round});
    attempts.push({action:'REPAIR_SOURCE', findingId:plan.findingId, result:gain?'PASS':'REVISE',
      sourceBefore:plan.before, sourceAfter:source, renderBefore:plan.renderBefore,
      renderAfter:frame.pixelSha256, evidenceRef:frame.ref});
  }
  return {best,rejected,attempts};
}

export function authorize(dir, rows, {receipt, baseline, files, strategy, view, usage}) {
  const prior = rows.at(-1);
  if (!prior?.review || prior.failed || prior.final || prior.replay)
    throw Error('Need a current reviewed live capture');
  if (receipt?.repairLoop?.attempts?.length || rows.some(r => r.replay)) throw Error('External repair history refused');
  const before = sourceDigest(files);
  if (before !== prior.source) throw Error('Source changed before controller decision');
  const frozen = digest(baseline);
  if (rows.some(r => r.plan && r.plan.baseline !== frozen)) throw Error('Baseline changed');
  const {attempts,rejected} = progress(rows);
  const decision = decideRepairLoop(receipt,baseline,{attempts});
  if (decision.outcome !== 'CONTINUE' || decision.action !== 'REPAIR_SOURCE') return decision;
  const {findingId} = decision;
  if (!valid(strategy) || !/^[\w.-]{1,100}$/.test(strategy)) throw Error('Missing strategy');
  strategy = strategy.trim().toLowerCase();
  if (rejected.some(r => r.findingId === findingId && r.strategy === strategy))
    throw Error('Rejected strategy already tried');
  const frame = prior.frames.find(f => f.view === view);
  if (!frame) throw Error('Capture target before repair');
  const previous = rows.filter(r => r.plan).at(-1)?.plan.usage;
  if (usage != null) {
    const {tokens,context,budget} = usage;
    if (![tokens,context,budget].every(count) || !budget ||
        (previous && (tokens < previous.tokens || budget !== previous.budget)))
      throw Error('Invalid cumulative usage');
    if (tokens >= budget) return {outcome:'STOP_LIMIT',reason:'Token budget exhausted'};
  } else if (previous) throw Error('Missing cumulative usage');
  const plan = {decision, findingId, view, strategy, baseline:frozen, before, previous:digest(prior),
    renderBefore:frame.pixelSha256, usage:usage ?? null,
    contextGrowth:previous ? usage.context-previous.context : null};
  writeFileSync(join(dir,'plan-'+(rows.length+1)+'.json'),JSON.stringify(plan),{flag:'wx',mode:0o600});
  return decision;
}

export function pending(dir, rows, source) {
  const prior = rows.at(-1);
  if (!prior || prior.replay) return;
  const path = join(dir,'plan-'+(rows.length+1)+'.json');
  if (!existsSync(path)) {
    if (prior.source !== source) throw Error('Unplanned source change');
    return;
  }
  const plan = JSON.parse(readFileSync(path,'utf8'));
  if (plan.previous !== digest(prior) || plan.before !== prior.source ||
      plan.before === source || plan.decision?.action !== 'REPAIR_SOURCE' ||
      plan.decision.outcome !== 'CONTINUE' || plan.findingId !== plan.decision.findingId)
    throw Error('Stale or incomplete repair plan');
  return plan;
}

export function assessment(raw, row, rows) {
  const previous = rows.filter(r => r.review && !r.failed);
  if (!valid(raw?.reviewer) || !valid(raw.scope) || !valid(raw.evidenceRef) ||
      raw.source !== row.source || !metrics.every(k => count(raw[k])) ||
      !Array.isArray(raw.scores) || !raw.scores.length || !raw.scores.every(score) ||
      !Array.isArray(raw.improvedIds) || !raw.improvedIds.every(valid) ||
      previous.some(({review:r}) => r.scope !== raw.scope || r.scores.length !== raw.scores.length ||
        r.evidenceRef === raw.evidenceRef || r.reviewer.trim().toLowerCase() === raw.reviewer.trim().toLowerCase()))
    throw Error('Need fresh comparable review');
  return {...raw, weakest:Math.min(...raw.scores),
    mean:raw.scores.reduce((a,b) => a+b,0)/raw.scores.length};
}
