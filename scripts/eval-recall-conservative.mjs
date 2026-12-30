import { writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { localNegative } from '../memory-engine/recall-conservative.mjs';
import { calibrationReport } from '../memory-engine/recall-calibration-report.mjs';
import { RecallShadowCalibrationStore } from '../memory-engine/recall-shadow-calibration-store.mjs';

const dir = join(process.env.LOCALAPPDATA,'agent-hub','shadow-replay');
const packets = new RecallShadowCalibrationStore({rootDir:dir}).list()
  .filter(row => row.source === 'exact_runtime'
    && row.candidate_count === row.diagnostics?.candidates?.length && Array.isArray(row.judge_selected_keys))
  .sort((a,b) => a.captured_at.localeCompare(b.captured_at));
const rows = packets.filter(row => row.policy_version === 'recall-fast-path-v2');
const cutoff = '2026-12-19T23:48:56.702Z';
for (const [label, group] of [['training',rows.filter(r=>r.captured_at <= cutoff)],['later',rows.filter(r=>r.captured_at > cutoff)]]) {
  const local = group.filter(r => localNegative(r.diagnostics.candidates));
  const baseline = group.filter(r => r.local_route !== 'fallback');
  console.log({ label, cases:group.length, previousLocal:baseline.length,
    previousDifferences:baseline.filter(r=>r.replay_status.endsWith('_mismatch')).length,
    proposedNegative:local.length, missedSelections:local.filter(r=>r.judge_selected_keys.length).length,
    deferred:group.length-local.length });
}
const report = calibrationReport(packets);
console.log({label:'live-shadow', policy:report.policy, status:report.status,
  proposedCap:report.proposedCap, ...report.live});
if (process.argv.includes('--report')) {
  const path = join(dir,'calibration-report.json');
  const temp = path + '.' + process.pid + '.tmp';
  writeFileSync(temp, JSON.stringify({generatedAt:new Date().toISOString(),...report},null,2),{flag:'wx'});
  renameSync(temp,path);
  if (report.status === 'review') process.exitCode = 2;
}
