import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { classifyMemoryCandidatePrompt } from '../memory-engine/memory-capture-policy.mjs';
import { MAX_ATOMIC_CAPTURE_SUGGESTIONS, proposeAtomicCandidateShadows } from '../memory-engine/memory-atomic-candidate-shadow.mjs';
import { planShortMemoryCapture } from '../memory-engine/memory-short-capture.mjs';

const hash = value => createHash('sha256').update(value, 'utf8').digest('hex');

function verifiedFragments(source, suggestions) {
  return suggestions.map(suggestion => {
    const { start, end, fragment, sourceHash, fragmentHash } = suggestion;
    if (source.slice(start, end) !== fragment || sourceHash !== hash(source)
      || fragmentHash !== hash(fragment)) {
      throw new Error('source integrity mismatch');
    }
    return fragment;
  });
}

for (const name of ['short-capture-v1', 'short-capture-holdout-v1']) {
  const cases = JSON.parse(readFileSync(new URL('../tests/memory-engine/fixtures/' + name + '.json', import.meta.url), 'utf8'));
  const counts = { total: cases.length, baseline: 0, shadow: 0, shadowFirst: 0, current: 0 };
  for (const { id, source, expected } of cases) {
    const candidate = classifyMemoryCandidatePrompt(source);
    const baseline = candidate ? [candidate.value] : [];
    const shadow = verifiedFragments(source, proposeAtomicCandidateShadows(source).suggestions);
    const plan = planShortMemoryCapture(source);
    const current = plan === null ? baseline
      : verifiedFragments(source, plan.suggestions.slice(0, MAX_ATOMIC_CAPTURE_SUGGESTIONS));
    const eq = value => JSON.stringify(value) === JSON.stringify(expected);
    counts.baseline += Number(eq(baseline));
    counts.shadow += Number(eq(shadow));
    counts.shadowFirst += Number(eq(shadow.length ? shadow : baseline));
    counts.current += Number(eq(current));
    console.log(JSON.stringify({ id, baseline: eq(baseline), current: eq(current) }));
  }
  console.log(JSON.stringify({ corpus: name, synthetic: true, humanValidated: false, ...counts }));
}
