import { existsSync, lstatSync, statSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { parseArgs } from 'node:util';
import { shortName } from '../statechart/scripts/lean/ir.ts';

const reject = message => { console.error('statechart-lean: ' + message); process.exit(2); };
const env = { ...process.env };
for (const name of ['STATECHART_LEAN_REPLAY', 'STATECHART_LEAN_EXTRACT_CMD']) {
  if (Object.keys(env).some(key => key.toUpperCase() === name)) {
    reject(name + ' is prohibited for fresh proof interpretation');
  }
}
let args;
try {
  args = parseArgs({ allowPositionals: true, options: {
    view: { type: 'string' }, tactics: { type: 'boolean' }, out: { type: 'string' },
  } });
} catch (error) { reject(error.message); }
const [source, theorem] = args.positionals;
if (args.positionals.length !== 2 || !source.endsWith('.lean') || !theorem.trim()) {
  reject('Give FILE.lean THEOREM [--view FILE] [--tactics] [--out DIR]');
}
if (!existsSync(source) || !statSync(source).isFile()) reject('Lean source must exist as a file');
const output = args.values.out ?? join(dirname(source), shortName(theorem).replace(/[^A-Za-z0-9._-]+/g, '_') + '-proof');
try {
  if (lstatSync(output, { throwIfNoEntry: false })) reject('Output path must not exist; choose a fresh --out directory');
} catch (error) { reject('Cannot validate output path: ' + error.message); }
if (!env.LEAN_SYSROOT) reject('Explicit approved LEAN_SYSROOT is required; no implicit bootstrap');
const sysroot = resolve(env.LEAN_SYSROOT);
for (const name of ['lean', 'lake']) {
  const executable = join(sysroot, 'bin', name + (process.platform === 'win32' ? '.exe' : ''));
  if (!existsSync(executable) || !statSync(executable).isFile()) reject('LEAN_SYSROOT is missing bin/' + name);
}
process.env.LEAN_SYSROOT = sysroot;
await import('../statechart/scripts/statechart.ts');
