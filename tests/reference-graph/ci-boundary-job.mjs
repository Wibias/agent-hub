import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = p => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
export function boundaryJob(id) {
  assert.match(id, /^p(?:16|17|18|19|20|21)$/);
  const source=read('.github/workflows/verify-reference-graph-boundaries.yml');
  assert.match(source, /workflow_call:/);
  assert.match(source, /workflow_dispatch:/);
  assert.match(source, /permissions:\s*\n\s+contents: read/);
  const umbrella=read('.github/workflows/verify-skill-routing.yml');
  assert.match(umbrella, /pull_request:/);
  assert.match(umbrella, /push:\s*\n\s+branches:\s*\n\s+- main/);
  assert.match(umbrella, /reference-boundaries:\s*\n\s+if:.*needs\.scope\.outputs\.reference[\s\S]*?uses: \.\/\.github\/workflows\/verify-reference-graph-boundaries\.yml/);
  const jobs=source.split(/^jobs:\s*$/m)[1];
  assert.ok(jobs, 'Reference boundary jobs must exist');
  const start=jobs.indexOf('\n  '+id+':\n');
  assert.ok(start>=0, id+' isolation job missing');
  const remainder=jobs.slice(start+1);
  const next=remainder.slice(1).search(/\n  [a-z][a-z0-9-]*:\s*\n/);
  return next<0?remainder:remainder.slice(0,next+1);
}
