import test from 'node:test';
import assert from 'node:assert/strict';
import { calibrationReport } from '../../memory-engine/recall-calibration-report.mjs';

const row = (score,selected=false,live=false) => ({
  source:'exact_runtime',policy_version:live?'recall-conservative-shadow-v2':'recall-fast-path-v2',
  candidate_count:1,judge_selected_keys:selected?['hit']:[],local_route:'fast_v1',
  diagnostics:{candidates:[{similarity:score,semantic_rank:1,lexical_rank:null,budget_retained:true}]},
});

test('fit uses only older observations and flags a new miss without tuning on it', () => {
  const history = [row(0.75),row(0.805,true)];
  const before = calibrationReport(history);
  const after = calibrationReport([...history,row(0.74,true,true)]);
  assert.equal(before.proposedCap,0.8);
  assert.equal(after.proposedCap,before.proposedCap);
  assert.equal(after.live.missedSelections,1);
  assert.equal(after.status,'review');
});

test('no safe coverage yields no threshold proposal and no live evidence', () => {
  const report = calibrationReport([row(0.6,true)]);
  assert.equal(report.proposedCap,null);
  assert.equal(report.status,'collect');
});
