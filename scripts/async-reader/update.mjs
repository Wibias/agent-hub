import { execFileSync } from '../../lib/spawn.mjs';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const origin = 'https://github.com/Wibias/agent-hub.git';
const entry = 'scripts/run-codex-memory-mcp.mjs';
const suites = [
  'codex-global-memory-scope', 'codex-readonly-memory-mcp', 'codex-memory-discovery',
  'project-wide-user-memory', 'publication-lock', 'codex-local-read-doctor',
  'codex-approved-memory-write-mcp',
].map(name => 'tests/memory-engine/' + name + '.test.mjs');

function run(bin, args, cwd, timeout = 60000) {
  return execFileSync(bin, args, {
    cwd, timeout, windowsHide: true, encoding: 'utf8', maxBuffer: 8388608,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'Never' },
  }).trim();
}

export function checkTests(tap) {
  const counts = Object.fromEntries([...tap.matchAll(/^# (pass|fail|skipped|todo|cancelled) (\d+)\r?$/gm)]
    .map(([, key, value]) => [key, Number(value)]));
  if (!(counts.pass >= 42) || ['fail', 'skipped', 'todo', 'cancelled'].some(k => counts[k] !== 0)) {
    throw new Error('Incomplete reader tests');
  }
  return counts;
}

function validate(sha) {
  if (typeof sha !== 'string' || !/^[a-f0-9]{40}$/.test(sha)) throw new Error('Invalid release');
  return sha;
}

export function sameRelease(a, b) {
  const x = lstatSync(a);
  const y = lstatSync(b);
  if (x.isFile() && y.isFile()) return readFileSync(a).equals(readFileSync(b));
  if (!x.isDirectory() || !y.isDirectory()) return false;
  const names = readdirSync(a);
  const other = new Set(readdirSync(b));
  return names.length === other.size && names.every(name =>
    other.has(name) && sameRelease(join(a, name), join(b, name)));
}

export function update(root, { hub, git, tar }, action = 'update') {
  const active = join(root, 'active.json');
  const releases = join(root, 'releases');
  const read = () => existsSync(active) ? readFileSync(active, 'utf8') : '{}';
  const before = read();
  const state = JSON.parse(before);
  const local = (...args) => run(git, ['--no-replace-objects', ...args], hub);
  function publish(next) {
    if (read() !== before) throw new Error('Concurrent release change');
    const tmp = active + '.' + process.pid;
    writeFileSync(tmp, JSON.stringify(next, null, 2), { flag: 'wx', flush: true });
    renameSync(tmp, active);
  }
  if (action === 'rollback') {
    const current = validate(state.previous);
    if (!existsSync(join(releases, current, entry))) throw new Error('Rollback unavailable');
    return publish({ current, original: state.original, previous: state.current, paused: true });
  }
  if (action === 'resume' && state.paused) return publish({ ...state, paused: false });
  if (action !== 'update') throw new Error('Unexpected action');
  if (state.paused) return;
  const ref = validate(local('rev-parse', 'refs/heads/main'));
  if (state.current === ref && existsSync(join(releases, ref, entry))) return;
  function verify() {
    if (local('remote', 'get-url', 'origin') !== origin ||
        local('rev-parse', 'refs/heads/main') !== ref ||
        local('rev-parse', 'refs/remotes/origin/main') !== ref ||
        local('ls-remote', '--exit-code', origin, 'refs/heads/main').split(/\s/)[0] !== ref) {
      throw new Error('Expected synchronized AgentHub main');
    }
  }
  verify();
  if (state.current) local('merge-base', '--is-ancestor', validate(state.current), ref);
  mkdirSync(releases, { recursive: true });
  const tmp = mkdtempSync(join(root, 'stage-'));
  try {
    const archive = join(tmp, 'source.zip');
    const candidate = join(tmp, 'candidate');
    mkdirSync(candidate);
    local('archive', '--format=zip', '-o', archive, ref, 'memory-engine', 'scripts', 'lib', 'package.json', 'tests/memory-engine');
    run(tar, ['-xf', archive, '-C', candidate], root);
    const tap = run(process.execPath, ['--max-semi-space-size=2', '--optimize-for-size',
      '--test', '--test-reporter=tap', '--test-concurrency=2', ...suites], candidate, 420000);
    writeFileSync(join(root, ref + '.log'), tap);
    const tests = checkTests(tap);
    run(process.execPath, ['--input-type=module', '-e',
      "import * as m from './scripts/run-codex-memory-mcp.mjs'; if(typeof m.runMemoryMcp !== 'function' || m.parseMemoryMcpArgs(['--global-async']).mode !== 'global_async') process.exit(1)"], candidate);
    verify();
    const dest = join(releases, ref);
    if (!existsSync(dest)) renameSync(candidate, dest);
    else if (!sameRelease(candidate, dest)) throw new Error('Existing release differs');
    publish({ current: ref, previous: state.current, original: state.original ?? ref, tests });
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = join(import.meta.dirname, '../..');
  update(root, JSON.parse(readFileSync(join(root, 'paths.json'), 'utf8')), process.argv[2]);
}
