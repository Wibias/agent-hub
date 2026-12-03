import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checkInstructionContext } from '../../scripts/check-instruction-context.mjs';

test('canonical AgentHub root fits instruction budget and references exist', () => {
  const root = fileURLToPath(new URL('../..', import.meta.url));
  const result = checkInstructionContext(root);
  assert.equal(result.ok, true, result.problems.join('; '));
  assert.ok(result.references >= 6);
});
test('context check catches oversize, missing, ignored and traversing references', () => {
  const root = mkdtempSync(join(tmpdir(), 'instruction-context-'));
  try {
    const git = spawnSync('git', ['init', '-q', '--template=', root], { windowsHide: true });
    assert.equal(git.status, 0);
    mkdirSync(join(root, 'policy'));
    writeFileSync(join(root, 'policy', 'good.md'), 'good');
    writeFileSync(join(root, 'AGENTS.md'), 'Read `policy/good.md` only when applicable.');
    assert.equal(checkInstructionContext(root, 1024).ok, true);
    writeFileSync(join(root, '.gitignore'), '/policy/good.md\n');
    writeFileSync(join(root, 'AGENTS.md'), 'x'.repeat(1025)+' `policy/good.md` `policy/missing.md` `policy/../AGENTS.md`');
    const result = checkInstructionContext(root, 1024);
    assert.equal(result.ok, false);
    for (const pattern of ['INSTRUCTION_BUDGET_EXCEEDED', 'REFERENCE_IGNORED', 'REFERENCE_INVALID: policy/missing.md', 'REFERENCE_INVALID: policy/../AGENTS.md']) assert.ok(result.problems.some(x => x.startsWith(pattern)), pattern);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
