import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (file) => readFileSync(new URL(file, import.meta.url), 'utf8');
const skill = read('../SKILL.md');
const resume = read('../references/concept-resume.md');
const invariants = read('../references/hard-invariants.md');

test('same-target post-edit resume triages before loading full verification', () => {
  assert.match(skill, /same-target PARTIAL[\s\S]{0,280}checkpoint-first triage/);
  const postEdit = resume.match(/## Already implemented, unarmed PARTIAL\r?\n([\s\S]*?)\r?\n## /)?.[1];
  assert.ok(postEdit, 'unarmed route exists');
  const phase = (word) => postEdit.indexOf(word);
  assert.ok(phase('Checkpoint-first triage') >= 0);
  assert.ok(phase('Checkpoint-first triage') < phase('Applicable action'));
  assert.ok(phase('Applicable action') < phase('Closure'));
  assert.match(postEdit, /read-only status[\s\S]*?do not load[\s\S]*?verification-contract\.md/);
  assert.match(postEdit, /missing[\s\S]{0,200}authority blocker/i);
  assert.match(postEdit, /--preflight[\s\S]{0,240}before/i);
  assert.match(postEdit, /Closure[\s\S]*?complete applicable verification contract/);
});

test('verification reference reuse requires a complete current read, not a summary', () => {
  assert.match(invariants, /fully available in the active context/);
  assert.match(invariants, /unchanged current bytes/);
  assert.match(invariants, /summary[\s\S]{0,100}not equivalent/i);
  assert.match(invariants, /load .references\/verification-contract\.md. before declaring completion/);
});
