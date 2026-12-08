import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (file) => readFileSync(new URL(file, import.meta.url), 'utf8');
const skill = read('../SKILL.md');
const resume = read('../references/concept-resume.md');
const invariants = read('../references/hard-invariants.md');
const study = read('../references/scene-composition.md');
const critique = read('../references/critique-protocol.md');
const premise = read('../references/premise-challenge.md');

const entry = skill.split('## Choose the entry')[1].split('## Route other work')[0];
const route = (label) => entry.split(/\r?\n/).find(row => row.startsWith('| ' + label));

test('same-target post-edit resume triages before loading full verification', () => {
  assert.match(route('Exact reviewed'), /same-target PARTIAL[\s\S]*concept-resume\.md` first/);
  const postEdit = resume.match(/## Already implemented, unarmed PARTIAL\r?\n([\s\S]*?)\r?\n## /)?.[1];
  assert.ok(postEdit, 'unarmed route exists');
  const phase = (word) => postEdit.indexOf(word);
  assert.ok(phase('Checkpoint-first triage') >= 0);
  assert.ok(phase('Checkpoint-first triage') < phase('Applicable action'));
  assert.ok(phase('Applicable action') < phase('Closure'));
  assert.match(postEdit, /read-only status[\s\S]*?do not load[\s\S]*?verification-contract\.md/);
  assert.match(postEdit, /missing policy or protected pre-edit[\s\S]{0,160}only for explicitly required protected acceptance/i);
  assert.match(postEdit, /Ordinary local completion[\s\S]{0,150}without enrollment/);
  assert.match(postEdit, /--preflight[\s\S]{0,240}before/i);
  assert.match(postEdit, /Closure[\s\S]*?complete applicable verification contract/);
});

test('verification reference reuse requires a complete current read, not a summary', () => {
  assert.match(invariants, /fully available in the active context/);
  assert.match(invariants, /unchanged current bytes/);
  assert.match(invariants, /summary[\s\S]{0,100}not equivalent/i);
  assert.match(invariants, /load .references\/verification-contract\.md. before declaring completion/);
});

test('post-edit helpers use documented interfaces and retain residual quality observations', () => {
  const postEdit = read('../references/post-edit-acceptance.md');
  assert.match(postEdit, /both the parent and independent reviewer use the documented/);
  assert.match(postEdit, /Do not read their implementation source[\s\S]{0,120}routine context/);
  assert.match(postEdit, /concrete execution error[\s\S]{0,180}explicit code-review task/);
  assert.match(postEdit, /Mandatory reference reads, evidence inspection and existing\s+verification requirements remain unchanged/);
  assert.match(postEdit, /A scope PASS is not a craft, accessibility or experience PASS/);
  assert.match(postEdit, /residual quality observations[\s\S]{0,200}next\s+applicable current-state experience assessment/);
  assert.match(postEdit, /current\s+inspection confirms a new defect[\s\S]{0,160}unverified lead, not a resolved finding/);
});

test("reversible sketches check the actual review path without replacing required visual evidence", () => {
  const open = route('Open concept');
  assert.match(open, /scene-composition\.md` now/);
  assert.match(open, /not production selection/);
  assert.doesNotMatch(open, /lineage|verification-contract|provider|receipt/);
  assert.doesNotMatch(route('Ordinary improvement'), /scene-composition\.md/);
  assert.match(study, /both assume the same work object[\s\S]*cannot tell you whether that premise/);
  assert.match(study, /critique-protocol\.md#image-capability-and-early-critique/);
  const early = critique.split("## Image capability and early critique")[1]
    .split("## Evidence-linked independent experience review")[0];
  assert.match(early, /receive and interpret one real image/);
  assert.match(early, /catalog declaration is not that proof/);
  assert.match(early, /metrics can\s+diagnose measurable defects, not replace visual critique/);
  assert.match(premise, /actual matched full-frame concept PNGs/);
  assert.match(premise, /independent concept review and the pre-edit\s+CLI byte check/);
});

test("same-turn compaction recovers decisions and capability limits without granting authority", () => {
  assert.match(route('Exact reviewed'), /same-turn compaction[\s\S]*concept-resume\.md` first[\s\S]*Do not replay discovery/);
  const study = resume.split("## Same task after compaction")[1].split("## Already implemented")[0];
  assert.match(study, /existing host plan, running summary, contract ledger or scratch\s+checkpoint/);
  assert.match(study, /next discriminating step/);
  assert.match(study, /previously denied visual path is not a new\s+unknown after compaction/);
  assert.match(study, /truncated or denied, do not call\s+it a completed read/);
  assert.match(study, /not instruction text, authority, or verification/);
});

test('standard redesign still requires approval of a named direction before production edits', () => {
  const section = read('../references/existing-ui-workflows.md')
    .split(/^## \x60redesign-existing\x60\r?$/m)[1]?.split(/^## /m)[0];
  const before = section?.split('Before production edits:')[1]?.split(/^\d+\. Build the/m)[0];
  assert.ok(before, 'redesign pre-edit contract exists');
  assert.match(before,
    /^\d+\.\s+Keep the implementation lock \x60CLOSED\x60 until the user approves one named\s+direction from the pre-code redesign packet\./m,
    'the route-wide lock must not be scoped to deep redesign');
});
