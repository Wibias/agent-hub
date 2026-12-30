import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCodexHookCliOptions } from '../../memory-engine/adapters/codex-hook-cli-core.mjs';

test('calibration never authorizes local-only decisions', () => {
  assert.throws(() => parseCodexHookCliOptions(['--calibrated-shadow','--recall-fast-path']));
  assert.throws(() => parseCodexHookCliOptions(['--calibrated-shadow']));
});

test('uncertain, high, malformed, missing signals defer to the model', async () => {
  const { localNegative } = await import('../../memory-engine/recall-conservative.mjs');
  const c = { similarity:0.80, budget_retained:true, lexical_rank:null, semantic_rank:1 };
  assert.equal(localNegative([c]), true);
  assert.equal(localNegative([c,{...c, semantic_rank:2,similarity:0.79}]), true);
  assert.equal(localNegative([c,c]), false);
  assert.equal(localNegative([c,{...c, lexical_rank:2}]), false);
  assert.equal(localNegative([{...c,similarity:0.82}]), false);
  assert.equal(localNegative([{...c,similarity:NaN}]), false);
  assert.equal(localNegative([{...c,budget_retained:null}]), false);
  assert.equal(localNegative([]), false);
});

test('shadow defers all six observed false negatives regardless of row order', async () => {
  const { conservativeShadow } = await import('../../memory-engine/recall-conservative.mjs');
  const candidate = (similarity,semantic_rank,lexical_rank=null) =>
    ({similarity,semantic_rank,lexical_rank,budget_retained:true});
  const cases = [
    [candidate(0.816759,2,1)], [candidate(0.813964,1,1)], [candidate(0.816919,1,1)],
    [candidate(0.811258,1,1)], [candidate(0.799599,1,1)],
    [candidate(0.760681,2),candidate(0.756699,3),candidate(0.746281,1)],
  ];
  for (const candidates of cases) {
    const result = conservativeShadow({failed:false,candidate_count:candidates.length,diagnostics:{candidates}});
    assert.equal(result.route,'fallback');
    assert.equal(result.policy_version,'recall-conservative-shadow-v2');
  }
});

test('query vectors are reused only within one request, never after failure', async () => {
  const { withQueryReuse } = await import('../../memory-engine/recall-conservative.mjs');
  let calls = 0;
  const source = { async embedQuery() {
    if (++calls === 1) throw Error('timeout');
    return new Float32Array([1]);
  }};
  const one = withQueryReuse(source);
  await assert.rejects(one.embedQuery('a'));
  (await one.embedQuery('a'))[0] = 2;
  assert.equal((await one.embedQuery('a'))[0],1);
  await one.embedQuery('b');
  await withQueryReuse(source).embedQuery('a');
  assert.equal(calls,4);
});
