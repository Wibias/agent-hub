#!/usr/bin/env node
import { spawnSync } from '../../lib/spawn.mjs';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, relative, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { walkFiles } from '../../skills/skill-ratchet/scripts/shared.mjs';
import { fileURLToPath } from 'node:url';

const pilotDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(pilotDir, '..', '..');
const nodeScript = resolve(repoRoot, 'scripts', 'audit-skill-catalog.mjs');
const bloodExe = resolve(pilotDir, 'build', 'skill-audit.exe');
const fixtures = 'experiments/blood-skill-audit/fixtures';

let samples = 20;
let benchmark = true;
let qualify = false;
for (let i = 2; i < process.argv.length; i += 1) {
  const arg = process.argv[i];
  if (arg === '--qualify') {
    qualify = true;
  } else if (arg === '--no-benchmark') {
    benchmark = false;
  } else if (arg === '--samples') {
    samples = Number(process.argv[++i]);
    if (!Number.isInteger(samples) || samples < 3 || samples > 50) {
      throw new Error('--samples must be an integer between 3 and 50');
    }
  } else {
    throw new Error(`Unknown argument: ${arg}`);
  }
}

if (!existsSync(bloodExe)) {
  console.error(`Missing ${bloodExe}. Run .\\experiments\\blood-skill-audit\\build-pilot.ps1 first.`);
  process.exit(2);
}

const digest = data => createHash('sha256').update(data).digest('hex');
async function snapshot() {
  const files = (await walkFiles(resolve(repoRoot, 'skills'))).filter(file => basename(file) === 'SKILL.md');
  const inputs = [
    ...files, nodeScript, bloodExe, resolve(repoRoot, 'tests/skill-catalog/catalog-routing.jsonl'),
    resolve(repoRoot, 'skills/skill-ratchet/scripts/shared.mjs'),
  ];
  return Object.fromEntries(inputs.sort().map(file => [relative(repoRoot, file), digest(readFileSync(file))]));
}
const initial = qualify ? await snapshot() : null;

const liveModes = [
  ['default', []],
  ['json', ['--json']],
  ['overlap', ['--overlap-report']],
  ['review', ['--review-prompt']],
  ['strict', ['--strict']],
  ['threshold-strict', ['--threshold', '0.99', '--strict']],
  ['json-threshold-strict', ['--json', '--threshold', '0.99', '--strict']],
];
const fixtureArgs = [
  '--skills-root', `${fixtures}/skills`,
  '--cases', `${fixtures}/cases.jsonl`,
];
const fixtureModes = liveModes.slice(0, 5);

const parityCases = [
  ...liveModes.map(([name, args]) => ({ name: `live/${name}`, args })),
  { name: 'live/help', args: ['--help'] },
  ...fixtureModes.map(([name, args]) => ({ name: `fixture/${name}`, args: [...fixtureArgs, ...args] })),
  { name: 'fixture/threshold-strict', args: [...fixtureArgs, '--threshold', '0.9', '--strict'] },
  { name: 'fixture/json-threshold-strict', args: [...fixtureArgs, '--json', '--threshold', '0.9', '--strict'] },
];

function invoke(exe, args) {
  const started = process.hrtime.bigint();
  const result = spawnSync(exe, args, {
    cwd: repoRoot,
    maxBuffer: 32 * 1024 * 1024,
    windowsHide: true,
  });
  const ms = Number(process.hrtime.bigint() - started) / 1e6;
  if (result.error) throw result.error;
  return {
    ms,
    status: result.status,
    stdout: result.stdout ?? Buffer.alloc(0),
    stderr: result.stderr ?? Buffer.alloc(0),
  };
}

function describeFailure(actual, expected) {
  if (actual.status !== expected.status) {
    return `exit ${actual.status} != ${expected.status}`;
  }
  const label = actual.stdout.equals(expected.stdout) ? 'stderr' : 'stdout';
  const a = label === 'stdout' ? actual.stdout : actual.stderr;
  const e = label === 'stdout' ? expected.stdout : expected.stderr;
  return `${label} differs (${a.length} vs ${e.length} bytes)`;
}

const baselines = new Map();
let parityFailures = 0;
console.log('Parity checks');
for (const testCase of parityCases) {
  const expected = invoke(process.execPath, [nodeScript, ...testCase.args]);
  const actual = invoke(bloodExe, testCase.args);
  const expectedExit = testCase.args.includes('--strict') &&
    (testCase.name.startsWith('fixture/') || testCase.args.includes('--threshold')) ? 1 : 0;
  if (expected.status !== expectedExit) {
    throw new Error(`${testCase.name}: reference exit ${expected.status}, expected ${expectedExit}`);
  }
  baselines.set(testCase.name, expected);
  const ok = actual.status === expected.status
    && actual.stdout.equals(expected.stdout)
    && actual.stderr.equals(expected.stderr);
  if (!ok) parityFailures += 1;
  const detail = ok ? `${actual.stdout.length} bytes, exit ${actual.status}` : describeFailure(actual, expected);
  console.log(`  ${ok ? 'PASS' : 'FAIL'} ${testCase.name}: ${detail}`);
}
console.log(`Parity: ${parityCases.length - parityFailures}/${parityCases.length} passed`);

function percentile(sorted, q) {
  return sorted[Math.min(sorted.length - 1, Math.ceil(q * sorted.length) - 1)];
}

function stats(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return {
    median: (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2,
    p95: percentile(sorted, 0.95),
    min: sorted[0],
    max: sorted[sorted.length - 1],
  };
}

let speedFailures = 0;
if (benchmark && parityFailures === 0) {
  console.log(`Benchmark (${samples} interleaved samples after 2 warmups, wall-clock CLI invocation)`);
  console.log('  mode      node median/p95   blood median/p95   median reduction');
  for (const [name, args] of liveModes.slice(0, 5)) {
    const baseline = baselines.get(`live/${name}`);
    function timed(exe, argv) {
      const result = invoke(exe, argv);
      if (result.status !== baseline.status || !result.stdout.equals(baseline.stdout)
          || !result.stderr.equals(baseline.stderr)) {
        throw new Error(`${exe} ${name}: ${describeFailure(result, baseline)}`);
      }
      return result.ms;
    }
    for (let i = 0; i < 2; i += 1) {
      timed(process.execPath, [nodeScript, ...args]);
      timed(bloodExe, args);
    }
    const nodeTimes = [];
    const bloodTimes = [];
    for (let i = 0; i < samples; i += 1) {
      if (i % 2 === 0) {
        nodeTimes.push(timed(process.execPath, [nodeScript, ...args]));
        bloodTimes.push(timed(bloodExe, args));
      } else {
        bloodTimes.push(timed(bloodExe, args));
        nodeTimes.push(timed(process.execPath, [nodeScript, ...args]));
      }
    }
    const nodeStats = stats(nodeTimes);
    const bloodStats = stats(bloodTimes);
    const reduction = (nodeStats.median - bloodStats.median) / nodeStats.median * 100;
    if (bloodStats.median >= nodeStats.median) speedFailures += 1;
    console.log(
      `  ${name.padEnd(8)} ${nodeStats.median.toFixed(1).padStart(6)}/${nodeStats.p95.toFixed(1).padEnd(6)} ms`
      + `   ${bloodStats.median.toFixed(1).padStart(5)}/${bloodStats.p95.toFixed(1).padEnd(6)} ms`
      + `   ${reduction.toFixed(1)}%`,
    );
  }
  console.log(`Speed gate: ${speedFailures === 0 ? 'PASS' : 'FAIL'} (Blood median must be lower in every measured live mode)`);
}

if (parityFailures > 0 || speedFailures > 0) process.exit(1);
if (qualify) {
  if (JSON.stringify(initial) !== JSON.stringify(await snapshot())) throw new Error('Inputs changed during verification');
  const outputs = Object.fromEntries(liveModes.slice(0, 5).map(([name, args]) => {
    const result = baselines.get('live/' + name);
    if (result.status !== 0 || result.stderr.length) throw new Error('Unexpected diagnostics for ' + name);
    return [args[0] ?? 'default', digest(result.stdout)];
  }));
  writeFileSync(resolve(pilotDir, 'build/verified.json'), JSON.stringify({ root: repoRoot, inputs: initial, outputs }));
  console.log('Verified local catalog snapshot saved');
}
