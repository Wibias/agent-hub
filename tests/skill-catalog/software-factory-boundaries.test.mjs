import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { commands } from '../../scripts/factory/commands.mjs';
import { connect, intake, load, plan, save } from '../../scripts/factory/project.mjs';

const repository = 'fixture/local-demo';
const headSha = 'a'.repeat(40);
const verifier = '.agents/skills/verify-demo/scripts/control.mjs';

function fixture(t) {
  const parent = mkdtempSync(join(tmpdir(), 'factory-boundaries-'));
  t.after(() => rmSync(parent, { recursive: true, force: true }));
  const project = join(parent, 'project');
  function write(file, data) {
    const path = join(project, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, data);
    return path;
  }
  return { parent, project, write };
}

// Exercise real process exits and the Hub validator with a file-only control surface.
function controls(t, scenario) {
  const { parent, project, write } = fixture(t);
  const rootPath = join(project, '.agents/skills/verify-demo');
  write('.agents/skills/verify-demo/SKILL.md', [
    '---', 'name: verify-demo', 'description: Local fixture', '---',
    '## Launch', '## Doctor', '## Control surface', 'Mode: helper', 'Command: node ' + verifier,
    'Helper: scripts/control.mjs', '## Drive', '## Evidence', '## Cleanup', '## Feature map',
  ].join('\n'));
  write('.agents/skills/verify-demo/features/README.md', 'demo');
  write('scenario.json', JSON.stringify(scenario));
  const entry = write(verifier, `
    import { readFileSync, writeFileSync } from 'node:fs';
    const scenario = JSON.parse(readFileSync('scenario.json'));
    const command = process.argv[2];
    const arg = key => process.argv[process.argv.indexOf(key) + 1];
    if (command === 'launch') {
      const session = { runId: arg('--run-id'), stage: arg('--stage'), ...scenario.session };
      writeFileSync('session.json', JSON.stringify(session));
      if (scenario.launchBytes) writeFileSync(1, Buffer.alloc(scenario.launchBytes, 120));
    }
    if (command === 'inspect') {
      console.log(JSON.stringify({ command, session: JSON.parse(readFileSync('session.json')) }));
    }
    if (command === 'cleanup') {
      writeFileSync('cleaned', JSON.stringify({ runId: arg('--run-id'), stage: arg('--stage') }));
    }
    process.exitCode = scenario[command] ?? 0;
  `);
  const run = { repository, head_sha: headSha, stage: 'candidate', run_id: 'our-run', gates: [] };
  const selection = { surface: 'cli', features: { demo: ['value'] } };
  const driver = commands({ project }, { rootPath, entry, selection }, run, parent);
  return { driver, gates: run.gates, cleaned: join(project, 'cleaned') };
}

for (const [scenario, gate, verdict] of [
  [{ doctor: 2 }, 'doctor', 'blocked'],
  [{ drive: 2 }, 'drive', 'blocked'],
  [{ drive: 1 }, 'drive', 'fail'],
  [{ cleanup: 1 }, 'cleanup', 'blocked'],
  [{ receipt: 1 }, 'seal-demo', 'blocked'],
  [{}, 'verify-demo', 'blocked'], // receipt exited zero without writing any proof
]) {
  test(gate + ' reports ' + verdict + ' for ' + JSON.stringify(scenario), t => {
    const { driver, gates, cleaned } = controls(t, scenario);
    assert.throws(driver.browser, { verdict });
    assert.equal(gates.find(row => row.id === gate)?.result, verdict);
    assert.deepEqual(JSON.parse(readFileSync(cleaned)), { runId: 'our-run', stage: 'candidate' });
  });
}

test('owned launches always clean up, including a rejected launch log', t => {
  const limit = 16 * 1024 * 1024;
  for (const [scenario, launch, failure] of [
    [{ launch: 1 }, 'blocked', /launch/],
    [{ launchBytes: limit, inspect: 1, doctor: 2 }, 'pass', /doctor/],
    [{ launchBytes: limit + 1, inspect: 1 }, 'blocked', /launch\.log/],
  ]) {
    const { driver, gates, cleaned } = controls(t, scenario);
    assert.throws(driver.browser, { verdict: 'blocked', message: failure });
    assert.deepEqual(JSON.parse(readFileSync(cleaned)), { runId: 'our-run', stage: 'candidate' });
    assert.equal(gates.find(row => row.id === 'launch').result, launch);
    assert.equal(gates.filter(row => row.id === 'cleanup' && row.result === 'pass').length, 1);
    assert.equal(gates.some(row => row.id === 'inspect'), scenario.launch === 1);
    assert.equal(gates.some(row => row.id === 'doctor'), launch === 'pass');
    assert.ok(!gates.some(row => ['drive', 'seal-demo'].includes(row.id)));
  }
});

test('a failed partial cleanup retains both launch and cleanup diagnostics', t => {
  const { driver, gates } = controls(t, { launch: 1, cleanup: 1 });
  assert.throws(driver.browser, { verdict: 'blocked', message: /launch did not pass[\s\S]*cleanup did not pass/ });
  assert.deepEqual(gates.filter(row => row.result === 'blocked').map(row => row.id), ['launch', 'cleanup']);
});

test('failed launch cannot clean a foreign or unconfirmed session', t => {
  for (const scenario of [{ session: { runId: 'other' } }, { session: { stage: 'replay' } },
    { session: { headSha: 'b'.repeat(40) } }, { session: { repository: 'other/project' } }, { inspect: 1 }]) {
    const { driver, cleaned } = controls(t, { ...scenario, launch: 1 });
    assert.throws(driver.browser, { verdict: 'blocked', message: /launch/ });
    assert.equal(existsSync(cleaned), false);
  }
});

const base = 'b'.repeat(40);
const candidate = 'c'.repeat(40);
const request = { repository, objective: 'Check the demo', author: 'acceptance', implementer: 'builder',
  criteria: [{ feature: 'demo', id: 'value', action: 'read fixture', expected: '42' }] };
const unit = { id: 'unit', kind: 'node-test', files: ['tests/demo.test.mjs'], blocking: true };

test('skipped Node tests block proof while a failing assertion fails the quality gate', t => {
  const { parent, project, write } = fixture(t);
  const gates = [];
  for (const [id, body, verdict, exit] of [
    ['skipped', "test.skip('demo', () => {});", 'blocked', 0],
    ['wrong', "test('demo', () => assert.equal(41, 42));", 'fail', 1],
  ]) {
    write(unit.files[0], "import test from 'node:test'; import assert from 'node:assert/strict'; " + body);
    const driver = commands({ project }, { gates: [{ ...unit, id }] }, { gates }, parent);
    assert.throws(driver.quality, { verdict });
    assert.equal(gates.at(-1).exit, exit);
    assert.equal(gates.at(-1).result, verdict);
  }
});

function planning(t) {
  const { parent, project, write } = fixture(t);
  const root = join(parent, 'evidence');
  const tracked = new Set([verifier, '.agents/skills/verify-demo/SKILL.md',
    '.agents/skills/verify-demo/features/README.md', ...unit.files]);
  for (const file of tracked) write(file, 'fixture');
  const refs = { HEAD: headSha, base, candidate };
  const exec = t.mock.method(childProcess, 'execFileSync', (file, [command, ...args]) => {
    assert.equal(file, 'git');
    if (command === 'rev-parse') {
      if (args.includes('--show-toplevel')) return project;
      const ref = args.at(-1).split('^')[0];
      return refs[ref] ?? ref;
    }
    if (command === 'remote') return 'https://example.invalid/' + repository + '.git';
    if (['status', 'diff', 'merge-base'].includes(command)) return '';
    const paths = args.slice(args.indexOf('--') + 1);
    if (command === 'ls-files' && paths.every(path => tracked.has(path))) return paths.join('\n');
    if (command === 'ls-tree' && args.includes(headSha)) {
      return paths.filter(path => tracked.has(path)).map(path => '100644 blob ' + 'd'.repeat(40) + '\t' + path).join('\n');
    }
    throw new Error('Unexpected Git request: ' + command + ' ' + args.join(' '));
  });
  syncBuiltinESMExports();
  t.after(() => {
    exec.mock.restore();
    syncBuiltinESMExports();
  });
  const policy = { version: 1, repository, verifier, surface: 'cli', quality: [unit],
    features: { demo: ['value'] }, rollback: 'Hold the fixture' };
  const api = {
    readProjectPolicy: sha => sha === base ? null : policy,
    planRuntime: ({ headSha }) => ({ repository, headSha, surface: 'cli', features: {} }),
  };
  const ctx = { project, root, repository, api, diff: { parseNullDelimitedNameStatus: () => [] } };
  const freeze = (data = request) => intake(ctx, { base: 'base', request: write('request.json', JSON.stringify(data)) }).id;
  return { ctx, freeze, refs, write, policy };
}

test('planning rejects an ignored local test absent from HEAD, including an inherited gate', t => {
  const { ctx, freeze, write, policy } = planning(t);
  const ignored = 'tests/generated/receipt.test.mjs';
  write(ignored, 'export {};');
  const extra = { ...unit, id: 'receipt', files: [...unit.files, ignored] };
  const id = freeze();
  assert.equal(plan(ctx, { id }).gates.length, 1);
  ctx.api.readProjectPolicy = sha => sha === base ? { ...policy, quality: [extra] } : policy;
  assert.throws(() => plan(ctx, { id }), /receipt\.test\.mjs/);
  const npmGate = { id: 'check-npm', kind: 'npm', script: 'qa', blocking: true };
  write('package.json', JSON.stringify({ scripts: { qa: 'node --test' } }));
  ctx.api.readProjectPolicy = sha => sha === base ? { ...policy, quality: [npmGate] } : policy;
  assert.throws(() => plan(ctx, { id }), /tracked file.*package\.json/);
  policy.quality = [extra];
  ctx.api.readProjectPolicy = sha => sha === base ? null : policy;
  const next = freeze();
  assert.throws(() => plan(ctx, { id: next }), /receipt\.test\.mjs/);
});

test('intake rejects a request whose stored UTF-8 envelope would exceed the reader limit', t => {
  const { ctx, freeze } = planning(t);
  const large = { ...request, objective: 'é'.repeat(524100) };
  assert.ok(Buffer.byteLength(JSON.stringify(large)) < 1024 * 1024);
  assert.throws(() => freeze(large), /bounded|too large/);
  assert.equal(existsSync(join(ctx.root, 'intake')), false);
  const file = join(ctx.root, 'sample.json');
  const exact = 'x'.repeat(1024 * 1024 - 3);
  save(file, exact);
  assert.equal(load(file).length, exact.length);
  assert.throws(() => save(file, exact + 'x'), /bounded|too large/);
  assert.equal(load(file).length, exact.length);
});

test('evidence roots distinguish a parent segment from a child beginning with two dots', async t => {
  const { ctx, write } = planning(t);
  write('delivery/scripts/runtime-verification-receipt.mjs', 'export {};');
  write('delivery/scripts/lib/branch-review-input.mjs', 'export {};');
  write('delivery/scripts/lib/runtime-gate.mjs', 'export let evidenceRoot; export function set(root) { evidenceRoot = () => root; }');
  const options = { project: ctx.project, 'delivery-root': join(ctx.project, 'delivery') };
  const api = await import(pathToFileURL(join(options['delivery-root'], 'scripts/lib/runtime-gate.mjs')));
  for (const path of ['..evidence', '..archive/private', '.', '.git-files', 'private']) {
    api.set(join(ctx.project, path));
    await assert.rejects(connect(options), /outside/);
  }
  for (const root of [ctx.root, join(ctx.project, '.git/factory-evidence')]) {
    api.set(root);
    assert.equal((await connect(options)).root, root);
  }
  try {
    symlinkSync(ctx.project, ctx.root, 'junction');
  } catch (error) {
    if (error.code !== 'EPERM') throw error;
    // Restricted Windows hosts cannot create junctions. Model the same resolved parent there.
    mkdirSync(ctx.root);
    const native = realpathSync.native;
    t.mock.method(realpathSync, 'native', file => native(file === ctx.root ? ctx.project : file));
  }
  api.set(join(ctx.root, 'private', 'evidence'));
  await assert.rejects(connect(options), /outside/);
});

test('staging rechecks the original candidate approval and both gates bind the frozen base', t => {
  const { ctx, freeze, refs } = planning(t);
  const id = freeze();
  const inputs = [];
  let approvedRun = 'first';
  ctx.api.runtimeGate = input => {
    inputs.push(input);
    return { decision: 'ready', approvedRun };
  };
  const opts = { id, stage: 'staging', 'integration-ref': 'HEAD', candidate: 'candidate' };
  const target = plan(ctx, opts);
  assert.equal(plan(ctx, { id }).deliveryInput.baseSha, base);
  assert.equal(inputs[0].baseSha, base);
  assert.equal(inputs[0].headSha, candidate);
  target.checkCandidate();
  assert.equal(inputs.length, 2);
  assert.deepEqual(inputs[1], inputs[0]);
  approvedRun = 'replacement';
  assert.throws(target.checkCandidate, /candidate/);
  approvedRun = 'first';
  refs.candidate = headSha;
  assert.throws(target.checkCandidate, /candidate/);
  refs.candidate = candidate;
  refs.HEAD = base;
  assert.throws(target.checkCandidate, /integration/);
  refs.HEAD = headSha;
  ctx.api.runtimeGate = () => ({ decision: 'blocked', blockers: ['approval revoked'] });
  assert.throws(target.checkCandidate, /approval revoked/);
});
