import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { spawnSync } from '../../lib/spawn.mjs';
import {
  checkRepoReferences, listSkillsWithReferences,
} from '../../scripts/check-reference-reachability.mjs';

const repoRoot = path.resolve(import.meta.dirname, '../..');
const checker = path.join(repoRoot, 'scripts/check-reference-reachability.mjs');
const workflowPath = path.join(repoRoot, '.github/workflows/verify-skill-routing.yml');

function writeSkill(root, name, { skillText, references }) {
  const skillRoot = path.join(root, 'skills', name);
  mkdirSync(path.join(skillRoot, 'references'), { recursive: true });
  writeFileSync(path.join(skillRoot, 'SKILL.md'), skillText);
  for (const [file, text] of Object.entries(references)) {
    writeFileSync(path.join(skillRoot, 'references', file), text);
  }
  return skillRoot;
}

test('release core runs the repo-wide reference-reachability check', () => {
  const workflow = readFileSync(workflowPath, 'utf8');
  const start = workflow.indexOf('\n  core:');
  const end = workflow.indexOf('\n  dwa-unit:');
  assert.ok(start !== -1 && end > start, 'Release core job was not found');
  const core = workflow.slice(start, end);
  assert.match(core, /node scripts\/check-reference-reachability\.mjs/);
  assert.doesNotMatch(workflow, /validate --skill-root skills\/blood\b/);
});

test('live skills with references/ pass the repo-wide check without eval cases', () => {
  const skills = listSkillsWithReferences(repoRoot).map((skillRoot) => path.basename(skillRoot));
  assert.equal(skills.includes('blood'), true);
  assert.deepEqual(checkRepoReferences(repoRoot), []);
  const blood = spawnSync(
    process.execPath,
    [path.join(repoRoot, 'skills/skill-ratchet/scripts/reference-reachability.mjs'), '--skill-root', 'skills/blood'],
    { cwd: repoRoot, encoding: 'utf8' },
  );
  assert.equal(blood.status, 0, blood.stderr);
});

test('an unlinked reference in a skill outside the validate list is caught', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'reach-repo-'));
  try {
    writeSkill(root, 'unvalidated', {
      skillText: '# Unvalidated\n\nRead `references/used.md`.\n',
      references: {
        'used.md': '# Used\n',
        'orphan.md': '# Orphan\n',
      },
    });
    writeSkill(root, 'linked-only', {
      skillText: '# Linked\n\nRead `references/used.md`.\n',
      references: { 'used.md': '# Used\n' },
    });
    mkdirSync(path.join(root, 'skills', 'no-references'), { recursive: true });
    writeFileSync(path.join(root, 'skills', 'no-references', 'SKILL.md'), '# No references\n');

    assert.equal(existsSync(path.join(root, 'skills', 'unvalidated', 'tests/evals/cases.jsonl')), false);
    const listed = listSkillsWithReferences(root).map((skillRoot) => path.basename(skillRoot));
    assert.deepEqual(listed, ['linked-only', 'unvalidated']);

    const result = spawnSync(
      process.execPath,
      [checker, '--root', root],
      { cwd: repoRoot, encoding: 'utf8' },
    );
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, /skills\/unvalidated\/references\/orphan\.md is not reachable within 2 hops of SKILL\.md/);
    assert.doesNotMatch(result.stderr, /cases\.jsonl/);
    assert.doesNotMatch(result.stderr, /linked-only/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
