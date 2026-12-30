import assert from 'node:assert/strict';
import { spawnSync } from '../../lib/spawn.mjs';
import { join } from 'node:path';
import { classifyCodexTool } from '../../skills/github-delivery/scripts/lib/codex-watchdog-hook.mjs';
import { gateCommand } from '../../skills/design-with-ai/scripts/codex-turn-context.mjs';

const exe = join(import.meta.dirname, 'build', 'hook-probe.exe');
const gate = 'node scripts/run-iteration-gate.mjs --receipt a.json --proof b.json';
const cases = [
  ['view_image', ''], ['apply_patch', ''], ['functions.exec', ''],
  ['exec_command', 'git status'], ['exec_command', gate],
  ['exec_command', gate + ' --require-structural'], ['exec_command', gate + ' --proof duplicate'],
  ['exec_command', gate + ' --check-proof file'], ['exec_command', 'node run-iteration-gate.mjs --proof b'],
  ['mcp__tools__get_status', ''], ['spawn_agent', ''], ['list_create', ''],
  ['update_plan', ''], ['read_file', ''], ['Agent', ''], ['Write', ''],
  ['Bash', 'git status'], ['exec_command', gate + ' && echo done'],
  ['exec_command', gate + ' --baseline "file name"'],
];
let delegated = 0;
for (const [name, command] of cases) {
  const result = spawnSync(exe, [name, command], { encoding: 'utf8', windowsHide: true });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  const [watch, design] = result.stdout.trim().split('|');
  const expected = classifyCodexTool(name, { command });
  const expectedGate = gateCommand(command);
  if (name === 'Bash') assert.equal(watch, 'fallback');
  else assert.equal(watch, [expected.kind, expected.volatility].filter(Boolean).join(':'), name);
  if (/[&"]/.test(command)) assert.equal(design, 'fallback');
  else assert.equal(design, expectedGate
    ? [expectedGate.options.receipt, expectedGate.options.proof, Number(expectedGate.requireStructural)].join(':')
    : 'none', command);
  if (watch === 'fallback' || design === 'fallback') delegated++;
}
console.log(cases.length + ' hook comparisons passed, including ' + delegated + ' explicit fallbacks');
