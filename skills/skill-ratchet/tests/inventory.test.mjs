import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { runPreflight } from '../scripts/preflight.mjs';
import { mapInventory, walkFiles } from '../scripts/shared.mjs';

test('inventory overlaps reads within its limit and returns results in input order', async () => {
  let active = 0;
  let peak = 0;
  const inputs = Array.from({ length: 11 }, (_, i) => i);
  const values = await mapInventory(inputs, async (i) => {
    active += 1;
    peak = Math.max(peak, active);
    if (i % 2 === 0) await new Promise((resolve) => setImmediate(resolve));
    active -= 1;
    return i;
  });
  assert.ok(peak > 1 && peak <= 4, `peak concurrent reads: ${peak}`);
  assert.equal(active, 0);
  assert.deepEqual(values, inputs);
});

test('discovery-only ranking excludes negative clauses without removing positive triggers', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'skill-boundaries-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const file = path.join(root, 'SKILL.md');
  const find = (query) => runPreflight({ query, includeDefaults: false, skillRoots: [root], discoveryOnly: true });
  for (const boundary of ['Not for', 'Do not use for:', 'Do not use merely to']) {
    await writeFile(file, `---\nname: monitor\ndescription: Inspect server metrics. ${boundary} inspect server logs.\n---\n`);
    const excluded = await find('server logs');
    assert.equal(excluded.status, 'NO_MATCHES', boundary);
    assert.equal(excluded.top_score, 0, boundary);
    assert.equal((await find('server metrics')).status, 'REVIEW_MATCHES', boundary);
  }
  await writeFile(file, '---\nname: monitor\ndescription: Do not forget server metrics.\n---\n');
  assert.equal((await find('server metrics')).status, 'REVIEW_MATCHES');
});

test('inventory preserves depth-first order and skips excluded paths and links', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'skill-inventory-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const files = ['a/deeper/one.md', 'a/two.md', 'b.md', 'c/three.md', 'd/four.md', 'e/five.md', 'f/six.md'];
  for (const name of [...files.toReversed(), 'a/SeCrEtS/hidden.md', 'node_modules/hidden.md', '.git/config']) {
    const file = path.join(root, name);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, 'fixture');
  }
  await symlink(path.join(root, 'a'), path.join(root, 'linked'), 'junction');
  assert.deepEqual(await walkFiles(root), files.map((name) => path.join(root, name)));
  assert.deepEqual(await walkFiles(path.join(root, 'a', 'SeCrEtS')), []);
});

test('a mixed inventory keeps rule, skill and variant ownership stable across batches', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'skill-mixed-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const name of ['z', 'e', 'd', 'c', 'b', 'a']) {
    await mkdir(path.join(root, name));
    await writeFile(path.join(root, name, 'SKILL.md'), `---\nname: ${name === 'z' ? 'a' : name}\ndescription: widget diagnostics\n---\n`);
  }
  await writeFile(path.join(root, 'widget.mdc'), 'widget diagnostics');
  await writeFile(path.join(root, 'unrelated.txt'), 'widget diagnostics');
  const result = await runPreflight({
    query: 'widget diagnostics', roots: [root], includeDefaults: false, discoveryOnly: true,
  });
  assert.deepEqual(result.ranked.map(({ path: file, kind }) => [path.relative(root, file).split(path.sep).join('/'), kind]), [
    ['a/SKILL.md', 'skill'], ['b/SKILL.md', 'skill'], ['c/SKILL.md', 'skill'],
    ['d/SKILL.md', 'skill'], ['e/SKILL.md', 'skill'], ['widget.mdc', 'rule'],
  ]);
});
