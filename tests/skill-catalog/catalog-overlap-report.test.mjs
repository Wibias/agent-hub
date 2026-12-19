import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const root = fileURLToPath(new URL('../../', import.meta.url));
const cli = path.join(root, 'scripts', 'audit-skill-catalog.mjs');
const run = async (...args) => (await exec(process.execPath, [cli, ...args], { cwd: root })).stdout;

test('default cases only target owners in the Hub tree; non-Hub expectations are retained separately', async () => {
  const local = JSON.parse(await run('--json'));
  const catalog = new Set(local.catalog.filter((row) =>
    ['active', 'redirect'].includes(row.classification)).map((row) => row.name));
  const nonHubPath = path.join(root, 'tests', 'skill-catalog', 'non-hub-routing.jsonl');
  const nonHub = (await readFile(nonHubPath, 'utf8')).trim().split(/\r?\n/).map(JSON.parse);
  const localIds = new Set(local.cases.map((row) => row.id));
  assert.ok(nonHub.length > 0);
  assert.ok(local.cases.some((row) => row.expected_skill === null));
  for (const row of local.cases) {
    if (row.expected_skill !== null) assert.ok(catalog.has(row.expected_skill), row.id);
  }
  for (const row of nonHub) {
    assert.equal(localIds.has(row.id), false, row.id);
    assert.equal(catalog.has(row.expected_skill), false, row.id);
  }
  assert.ok(catalog.has('babysit-pr') && catalog.has('review-security'));
  for (const id of ['D4', 'D23']) {
    const row = local.cases.find((entry) => entry.id === id);
    assert.equal(row?.actual_skill, 'diagnose', `${id} must reach Diagnose`);
    assert.equal(row.pass, true, `${id} must have one clear owner`);
  }
});

test('the overlap report agrees with the live Hub inventory and audit cases', async () => {
  const report = await run('--overlap-report');
  const { summary, cases } = JSON.parse(await run('--json'));
  assert.ok(report.includes(`Catalog: ${summary.skills} entries`));
  assert.ok(report.includes(`Routing-case mismatches (${summary.case_failures}/${cases.length})`));
  for (const row of cases.filter((row) => !row.pass)) {
    assert.ok(report.includes(`- \`${row.id}\`: expected`), row.id);
  }
  assert.doesNotMatch(report, /\x60(?:ceo|pre-ship-review)\x60/);
});

test('overlap report reflects active metadata changes and excludes inactive skills', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'catalog-overlap-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const cases = path.join(dir, 'cases.jsonl');
  await writeFile(cases, '');
  const desc = 'Widget diagnostics report packet latency congestion retry timeout protocol.';
  for (const [name, status] of [['alpha', 'active'], ['beta', 'active'], ['retired', 'retired']]) {
    const folder = path.join(dir, name);
    await mkdir(folder);
    await writeFile(path.join(folder, 'SKILL.md'),
      `---\nname: ${name}\ndescription: ${desc}\nstatus: ${status}\n---\n`);
  }
  const opts = ['--skills-root', dir, '--cases', cases, '--overlap-report'];
  const first = await run(...opts);
  assert.match(first, /`alpha` ↔ `beta`/);
  assert.doesNotMatch(first, /`retired`/);
  await rm(path.join(dir, 'beta'), { recursive: true });
  assert.doesNotMatch(await run(...opts), /`beta`/);
});

test('a missing case file fails instead of producing a vacuous pass', async () => {
  await assert.rejects(run('--cases', path.join(root, 'tests', 'nonexistent-catalog-cases.jsonl'), '--strict'), /ENOENT/);
});
