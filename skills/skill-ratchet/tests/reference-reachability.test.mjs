import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  checkSkill, reachabilityErrors, readBaseline, unreachableReferences,
} from '../scripts/reference-reachability.mjs';

const repoRoot = path.resolve(import.meta.dirname, '../../..');
const baselinePath = path.join(repoRoot, 'scripts/baselines/reference-reachability.txt');
const removed = [
  'skills/design-with-ai/references/review-205-final-consistency.md',
  'skills/design-with-ai/references/review-205-proof-hardening.md',
  'skills/design-with-ai/references/combined-provider-validation-2026-11-06.md',
  'skills/design-with-ai/references/impeccable-design-root-memo.md',
];

test('the four unreferenced review notes are gone and the remaining allowlist matches the tree', () => {
  const baseline = readBaseline(readFileSync(baselinePath, 'utf8'));
  for (const file of removed) {
    assert.equal(baseline.includes(file), false, file);
    assert.equal(existsSync(path.join(repoRoot, file)), false, file);
  }
});

test('live skills have no new unreachable references', () => {
  for (const skill of ['design-with-ai', 'github-delivery', 'diagram-design', 'skill-ratchet']) {
    assert.deepEqual(checkSkill(path.join(repoRoot, 'skills', skill), repoRoot), [], skill);
  }
});

test('removing a real allowlisted reference fails and names SKILL.md or docs', () => {
  const skillRoot = path.join(repoRoot, 'skills/diagram-design');
  const baseline = readBaseline(readFileSync(baselinePath, 'utf8'))
    .filter((line) => line !== 'skills/diagram-design/references/doctor.md');
  const errors = reachabilityErrors({ skillRoot, repoRoot, baseline });
  assert.match(errors.join('\n'), /skills\/diagram-design\/references\/doctor\.md is not reachable within 2 hops of SKILL\.md/);
  assert.match(errors.join('\n'), /docs\//);
});

test('a new orphan and a dated review note fail before they can be added', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'reach-'));
  const skillRoot = path.join(root, 'skills', 'demo');
  mkdirSync(path.join(skillRoot, 'references'), { recursive: true });
  writeFileSync(path.join(skillRoot, 'SKILL.md'), '# Demo\n\nRead `references/used.md`.\n');
  writeFileSync(path.join(skillRoot, 'references/used.md'), '# Used\n');
  writeFileSync(path.join(skillRoot, 'references/review-205-note.md'), '# Review\n');
  writeFileSync(path.join(skillRoot, 'references/note-2026-11-06.md'), '# Dated\n');
  writeFileSync(path.join(skillRoot, 'references/orphan.md'), '# Orphan\n');
  try {
    const errors = reachabilityErrors({
      skillRoot,
      repoRoot: root,
      baseline: [],
    }).join('\n');
    assert.match(errors, /skills\/demo\/references\/review-205-note\.md is a dated or PR-numbered review note/);
    assert.match(errors, /skills\/demo\/references\/note-2026-11-06\.md is a dated or PR-numbered review note/);
    assert.match(errors, /Move it to docs\//);
    assert.match(errors, /skills\/demo\/references\/orphan\.md is not reachable within 2 hops of SKILL\.md/);
    assert.equal(unreachableReferences(skillRoot).includes('references/used.md'), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
