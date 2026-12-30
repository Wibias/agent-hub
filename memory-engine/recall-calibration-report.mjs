import { localNegative, shadowVersion } from './recall-conservative.mjs';

/** @typedef {{source:string,policy_version:string,local_route:string,candidate_count:number,diagnostics:{candidates:unknown[]},judge_selected_keys:string[]}} Packet */
/** @param {Packet[]} rows @param {(row:Packet)=>boolean} propose */
function evaluate(rows, propose) {
  const decisions = rows.filter(propose);
  const misses = decisions.filter(row => row.judge_selected_keys.length > 0);
  return { cases:rows.length, proposedNegative:decisions.length, missedSelections:misses.length,
    missedItems:misses.reduce((sum,row) => sum + row.judge_selected_keys.length, 0) };
}

// Offline only. Never feed this report into a hook or optimize against live validation.
/** @param {Packet[]} packets */
export function calibrationReport(packets) {
  const rows = packets.filter(row => row.source === 'exact_runtime'
    && Array.isArray(row.diagnostics?.candidates) && row.candidate_count === row.diagnostics.candidates.length
    && Array.isArray(row.judge_selected_keys));
  const history = rows.filter(row => ['recall-fast-path-v2','recall-conservative-shadow-v1'].includes(row.policy_version));
  const current = rows.filter(row => row.policy_version === shadowVersion);
  const grid = [0.82,0.81,0.80,0.79,0.78,0.77,0.76,0.75,0.74,0.73,0.72].map(cap => ({
    cap, ...evaluate(history,row => localNegative(row.diagnostics.candidates,cap)),
  }));
  const proposedCap = grid.find(item => item.proposedNegative && !item.missedSelections)?.cap ?? null;
  const live = evaluate(current,row => row.local_route === 'fast_v1');
  const validation = proposedCap === null ? null
    : evaluate(current,row => localNegative(row.diagnostics.candidates,proposedCap));
  const status = live.missedSelections || validation?.missedSelections ? 'review' : 'collect';
  return { policy:shadowVersion,status,proposedCap,grid,live,validation };
}
