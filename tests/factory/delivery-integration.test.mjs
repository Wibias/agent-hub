// Cross-repository check. Run explicitly with FACTORY_DELIVERY_ROOT during local upstream development.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from '../../lib/spawn.mjs';
import { mkdirSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { git, load, save } from '../../scripts/factory/project.mjs';

const hub = resolve(import.meta.dirname, '../..');
const delivery = process.env.FACTORY_DELIVERY_ROOT ?? join(hub, 'skills/github-delivery');
const repository = 'fixture/local-demo';
const verifier = '.agents/skills/verify-demo/scripts/control.mjs';
const request = { repository, objective: 'Check the demo', author: 'intake', implementer: 'builder',
  criteria: [{ feature: 'demo', id: 'value', action: 'read fixture', expected: '42' }] };
const policy = { version: 1, repository, surface: 'cli', verifier, features: { demo: ['value'] },
  quality: [{ id: 'fixture', kind: 'node-test', files: ['tests/demo.test.mjs'], blocking: true },
    { id: 'check-npm', kind: 'npm', script: 'qa', blocking: true }],
  rules: [], exemptPrefixes: ['docs/'], fallback: ['demo'], rollback: 'Hold the fixture' };

function fixture(t) {
  const parent = mkdtempSync(join(tmpdir(), 'factory-integration-'));
  t.after(() => rmSync(parent, { recursive: true, force: true }));
  const project = join(parent, 'project');
  function write(file, data) {
    mkdirSync(dirname(join(project, file)), { recursive: true });
    writeFileSync(join(project, file), data);
  }
  write('demo.txt', '42');
  git(project, 'init', '-q');
  git(project, 'remote', 'add', 'origin', 'https://github.com/' + repository + '.git');
  function commit() {
    git(project, 'add', '.');
    git(project, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'sample');
    return git(project, 'rev-parse', 'HEAD');
  }
  const base = commit();
  save(join(parent, 'request.json'), request);
  save(join(parent, 'policy.json'), policy);
  const root = join(parent, 'evidence');
  const env = { ...process.env, GD_RUNTIME_EVIDENCE_ROOT: root };
  const cliAt = (source, exit, ...args) => {
    const child = spawnSync(process.execPath, [join(hub, 'scripts/software-factory.mjs'), ...args,
      '--project', project, '--delivery-root', source], { env, encoding: 'utf8', windowsHide: true });
    assert.equal(child.status, exit, child.stderr || child.stdout);
    return JSON.parse(child.stdout || child.stderr);
  };
  const cli = (...args) => cliAt(delivery, ...args);
  const { id } = cli(0, 'intake', '--request', join(parent, 'request.json'), '--policy', join(parent, 'policy.json'));
  write('tests/demo.test.mjs', "import assert from 'node:assert/strict'; import {readFileSync} from 'node:fs'; assert.equal(readFileSync('demo.txt','utf8'),'42');");
  const owner = '.agents/skills/verify-demo/';
  write(owner + 'SKILL.md', [
    '---', 'name: verify-demo', 'description: Exercise the CLI test fixture', '---',
    '## Launch', 'Use control.', '## Doctor', 'Check repository.', '## Control surface', 'Mode: helper',
    'Command: node ' + verifier, 'Helper: scripts/control.mjs', '## Drive', 'Read demo.',
    '## Evidence', 'Record output.', '## Cleanup', 'No services.', '## Feature map', 'Read features/README.md.',
  ].join('\n'));
  write(owner + 'features/README.md', 'demo');
  write(verifier, `
    import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
    import {dirname,join} from 'node:path';
    import {createHash} from 'node:crypto';
    import {execFileSync} from ${JSON.stringify(pathToFileURL(join(hub, 'lib/spawn.mjs')).href)};
    const arg = name => process.argv[process.argv.indexOf(name) + 1];
    const state = '.git/fixture-run.json';
    if (process.argv[2] === 'launch') writeFileSync(state,JSON.stringify({run_id:arg('--run-id'),stage:arg('--stage')}));
    if (process.argv[2] === 'doctor' && process.env.FIXTURE_LOG_BYTES) {
      writeFileSync(1, JSON.stringify('x'.repeat(Number(process.env.FIXTURE_LOG_BYTES) - 2)));
    }
    if (process.argv[2] === 'drive' && readFileSync('demo.txt','utf8') !== '42') process.exitCode = 1;
    if (process.argv[2] === 'receipt') {
      const file = arg('--out'), dir = dirname(file);
      mkdirSync(dir,{recursive:true});
      const data = {...JSON.parse(readFileSync(state)), repository:'fixture/local-demo', feature:'demo', surface:'cli',
        head_sha:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),cleanup:'pass',result:'pass',
        checks:[{id:'value',result:'pass',action:'read fixture',observed:readFileSync('demo.txt','utf8')}]};
      const bytes=JSON.stringify({...data,driver:'fixture'});
      writeFileSync(join(dir,'execution.json'),bytes);
      writeFileSync(file,JSON.stringify({...data,schema_version:2,started_resources:[],side_effects:[],
        artifacts:[{type:'execution',path:'execution.json',sha256:createHash('sha256').update(bytes).digest('hex')}]}));
    }
  `);
  save(join(project, 'verification/factory.json'), policy);
  const manifest = JSON.stringify({ scripts: { qa: 'node --test tests/demo.test.mjs' } });
  write('.gitignore', '/package.json\n');
  write('package.json', manifest);
  commit();
  assert.match(cli(2, 'plan', '--id', id).reason, /tracked file.*package\.json/);
  write('.gitignore', '');
  for (const qa of [undefined, '  ']) {
    write('package.json', JSON.stringify({ scripts: { qa } }));
    commit();
    assert.match(cli(2, 'plan', '--id', id).reason, /npm script.*qa/);
  }
  write('package.json', manifest);
  const index = owner + 'features/README.md';
  git(project, 'rm', '--cached', '--', index);
  write('.gitignore', '/' + index + '\n');
  commit();
  assert.match(cli(2, 'run', '--id', id).reason, /tracked file.*features\/README\.md/);
  write('.gitignore', '');
  const headSha = commit();
  return { parent, project, cli, cliAt, base, headSha, root, id, write, commit, env };
}

test('frozen intake, real CLI transport, fresh approval, delivery, staging, regression and stale proof', async t => {
  const { parent, project, cli, cliAt, base, headSha, root, id, write, commit, env } = fixture(t);
  const api = await import(pathToFileURL(join(delivery, 'scripts/lib/runtime-gate.mjs')));
  const gate = () => api.runtimeGate({ repository, root, baseSha: base, headSha,
    files: [{ path: 'verification/factory.json' }], policies: [null, policy] });
  assert.equal(gate().decision, 'blocked');
  assert.equal(cli(2, 'gate', '--id', id).decision, 'blocked');
  assert.equal(cli(0, 'plan', '--id', id).risk, 'high');
  const limit = 16 * 1024 * 1024;
  env.FIXTURE_LOG_BYTES = String(limit + 1);
  const oversized = cli(2, 'run', '--id', id);
  assert.equal(oversized.phase, 'stopped');
  assert.equal(oversized.result, 'blocked');
  assert.match(oversized.reason, /doctor\.log/);
  assert.equal(oversized.gates.find(g => g.id === 'doctor').result, 'blocked');
  assert.equal(oversized.gates.at(-1).id, 'cleanup');
  assert.equal(gate().decision, 'blocked');
  env.FIXTURE_LOG_BYTES = String(limit);
  const run = cli(2, 'run', '--id', id);
  delete env.FIXTURE_LOG_BYTES;
  assert.equal(run.phase, 'awaiting-review', JSON.stringify(run));
  assert.equal(run.gates.find(g => g.id === 'quality-check-npm').result, 'pass');
  assert.equal(gate().decision, 'blocked');
  const staging = ['--id', id, '--stage', 'staging', '--integration-ref', headSha];
  assert.match(cli(2, 'plan', ...staging).reason, /candidate/);
  const decision = join(parent, 'qa.json');
  save(decision, { reviewer: 'fixture-qa', run_id: run.run_id, stage: run.stage, head_sha: headSha,
    brief_sha256: run.brief_sha256, result: 'pass', checks: [{ feature: 'demo', id: 'value', result: 'pass', observed: '42' }] });
  assert.equal(cli(0, 'review', '--id', id, '--decision', decision).result, 'pass');
  assert.equal(cli(0, 'status', '--id', id).phase, 'verified');
  const active = join(root, headSha, 'candidate/run.json');
  const saved = load(active);
  for (const change of [{ result: undefined }, { result: 'unknown' }, { phase: 'stopped' }, { schema_version: 2 }]) {
    save(active, { ...saved, ...change });
    assert.match(cli(2, 'status', '--id', id).reason, /invalid.*attempt/);
  }
  save(active, saved);
  assert.equal(gate().decision, 'ready');
  assert.equal(cli(0, 'gate', '--id', id).approvedRun, run.run_id);
  const moving = join(parent, 'moving');
  const marker = join(project, 'changed-after-proof');
  mkdirSync(join(moving, 'scripts/lib'), { recursive: true });
  for (const script of ['lib/runtime-gate.mjs', 'lib/branch-review-input.mjs', 'runtime-verification-receipt.mjs']) {
    const source = JSON.stringify(pathToFileURL(join(delivery, 'scripts', script)).href);
    const wrap = script === 'lib/runtime-gate.mjs' ? `
      import { runtimeGate as evaluate } from ${source};
      import { writeFileSync } from 'node:fs';
      export function runtimeGate(input) {
        const answer = evaluate(input);
        if (answer.decision === 'ready') writeFileSync(${JSON.stringify(marker)}, 'changed');
        return answer;
      }` : '';
    writeFileSync(join(moving, 'scripts', script), `export * from ${source};\n${wrap}`);
  }
  assert.match(cliAt(moving, 2, 'gate', '--id', id).reason, /clean committed HEAD/);
  unlinkSync(marker);
  assert.match(cli(2, 'gate', '--id', id, '--stage', 'replay').reason, /candidate/);
  assert.match(cli(2, 'plan', '--id', id, '--stage', 'staging', '--integration-ref', base).reason, /integration/);
  const rehearsal = cli(2, 'run', ...staging);
  assert.equal(rehearsal.phase, 'awaiting-review');
  assert.equal(rehearsal.candidate_run_id, run.run_id);
  assert.notEqual(rehearsal.run_id, run.run_id);
  assert.match(cli(2, 'review', ...staging, '--decision', decision).reason, /stale/);
  const reject = join(parent, 'rejection.json');
  save(reject, { ...load(decision), result: 'fail', reason: 'Wrong staging behavior', stage: 'staging',
    run_id: rehearsal.run_id, brief_sha256: rehearsal.brief_sha256 });
  assert.equal(cli(1, 'review', ...staging, '--decision', reject).phase, 'stopped');
  const rollback = load(join(dirname(rehearsal.brief), 'recovery.json'));
  assert.equal(rollback.executed, false);
  assert.equal(rollback.recommendation, policy.rollback);
  const receipt = join(root, headSha, 'candidate/demo/receipt.json');
  save(receipt, { ...load(receipt), feature: 'other' });
  assert.equal(gate().decision, 'blocked');
  assert.equal(cli(2, 'status', '--id', id).result, 'blocked');
  assert.equal(cli(2, 'gate', '--id', id).decision, 'blocked');
  assert.match(cli(2, 'plan', ...staging).reason, /candidate/);
  write('demo.txt', '41');
  assert.match(cli(2, 'plan', '--id', id).reason, /clean/);
  commit();
  const failing = cli(1, 'run', '--id', id, '--stage', 'replay');
  assert.equal(failing.result, 'fail');
  assert.equal(failing.gates.length, 1);
  const metrics = cli(0, 'metrics');
  assert.equal(metrics.count, 4);
  assert.deepEqual(metrics.outcomes, { pass: 1, fail: 2, blocked: 1 });
  assert.equal(metrics.runs.find(r => r.stage === 'replay').first_failure, 'quality-fixture');
  assert.equal(metrics.runs.find(r => r.stage === 'staging').first_failure, 'review');
  assert.equal(metrics.total_cost, null);
  save(join(project, 'verification/factory.json'), { ...policy, fallback: [] });
  commit();
  assert.match(cli(2, 'plan', '--id', id).reason, /frozen/);
});
