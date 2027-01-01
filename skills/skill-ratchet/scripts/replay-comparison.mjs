#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value) && !/^0+$/.test(value);
const label = value => typeof value === 'string' && /^[\w.-]{1,128}$/.test(value) && value !== 'blocked';
const optional = value => value === null || (Number.isFinite(value) && value >= 0);
export const fingerprint = plan => createHash('sha256').update(JSON.stringify(plan)).digest('hex');

function verify(source, plan) {
  if (typeof source?.revision !== 'string' || !/^[a-f0-9]{40}$/.test(source.revision)
    || /^0+$/.test(source.revision) || !digest(source.conditions) || source.plan !== fingerprint(plan)
    || !Array.isArray(source.results) || source.results.length !== plan.tasks.length) {
    throw new Error('incomplete or mismatched capture');
  }
  const results = new Map();
  for (const row of source.results) {
    if (!label(row?.id) || results.has(row.id) || !label(row.observed) || !digest(row.evidence)
      || !optional(row.duration_ms) || !optional(row.cost_usd)) throw new Error('invalid or blocked observation');
    results.set(row.id, row.observed);
  }
  return results;
}

function totals(source) {
  function sum(field) {
    if (source.results.some(row => row[field] === null)) return null;
    const value = source.results.reduce((n, row) => n + row[field], 0);
    if (!Number.isFinite(value)) throw new Error('invalid total');
    return value;
  }
  return { revision: source.revision, duration_ms: sum('duration_ms'), cost_usd: sum('cost_usd') };
}

export function compare(plan, baseline, candidate) {
  if (!label(plan?.owner) || !Array.isArray(plan.tasks) || !plan.tasks.length
      || plan.tasks.length > 10000) throw new Error('invalid replay plan');
  const before = verify(baseline, plan);
  const after = verify(candidate, plan);
  if (baseline.revision === candidate.revision || baseline.conditions !== candidate.conditions) {
    throw new Error('distinct revisions and matching conditions required');
  }
  const report = { owner: plan.owner, plan: fingerprint(plan), status: 'compared', releaseApproved: false,
    before: totals(baseline), after: totals(candidate), historical: [], reproductions: [],
    retained: [], improvements: [], regressions: [], unresolved: [] };
  for (const task of plan.tasks) {
    if (!label(task?.id) || !label(task.expected) || !digest(task.input) ||
      !['historical', 'reproduction'].includes(task.kind) || !before.has(task.id) || !after.has(task.id)) {
      throw new Error('invalid or unmatched task');
    }
    const was = before.get(task.id) === task.expected;
    const now = after.get(task.id) === task.expected;
    report[task.kind === 'historical' ? 'historical' : 'reproductions'].push(task.id);
    report[was ? (now ? 'retained' : 'regressions') : (now ? 'improvements' : 'unresolved')].push(task.id);
    if (!now) report.status = 'fail';
    before.delete(task.id);
  }
  return report;
}

function read(file) {
  const stat = lstatSync(file);
  if (!stat.isFile() || stat.size > 4 * 1024 * 1024) throw new Error('expected regular file up to 4 MiB');
  return JSON.parse(readFileSync(file, 'utf8'));
}

if (import.meta.main ?? (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)) {
  try {
    if (process.argv.length !== 5) throw new Error('expected plan.json before.json after.json');
    const report = compare(...process.argv.slice(2).map(read));
    console.log(JSON.stringify(report, null, 2));
    if (report.status !== 'compared') process.exitCode = 1;
  } catch (error) {
    console.error(JSON.stringify({ status: 'blocked', reason: error.message }));
    process.exitCode = 2;
  }
}
