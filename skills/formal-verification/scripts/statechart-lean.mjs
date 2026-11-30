import { existsSync, statSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { parseArgs } from 'node:util';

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
if (!env.LEAN_SYSROOT) reject('Explicit approved LEAN_SYSROOT is required; no implicit bootstrap');
const sysroot = resolve(env.LEAN_SYSROOT);
for (const name of ['lean', 'lake']) {
  const executable = join(sysroot, 'bin', name + (process.platform === 'win32' ? '.exe' : ''));
  if (!existsSync(executable) || !statSync(executable).isFile()) reject('LEAN_SYSROOT is missing bin/' + name);
}
process.env.LEAN_SYSROOT = sysroot;
await import('../statechart/scripts/statechart.ts');
