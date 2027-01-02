export const MAX_ROUNDS = 12;
export const MAX_EVENTS = 120;
const text = v => typeof v === 'string' && v.trim().length > 0;
const dimensions = ['consistency','spacing','usability','clarity','peerFit','weakestScore'];
const counts = ['critical','regressions','high','medium','low'];
const score = n => Number.isFinite(n) && n >= 0 && n <= 10;

// Comparable, independently assessed snapshots only. Raw file changes never
// constitute progress. Count material defects before aesthetic preferences.
function quality(q) {
  if (!q || !text(q.scope) || !text(q.evidenceRef) || !text(q.reviewer) || !text(q.checkpoint) ||
      !counts.every(k => Number.isSafeInteger(q[k]) && q[k] >= 0) ||
      !dimensions.every(k => score(q[k]))) return null;
  return [...counts.map(k => -q[k]), q.weakestScore,
    dimensions.slice(0,-1).reduce((s,k) => s+q[k],0)];
}
function compare(a,b) {
  for (let i=0;i<a.length;i++) if (a[i] !== b[i]) return a[i]-b[i];
  return 0;
}

export function assessRounds(events, findings) {
  const rounds = [], streak = new Map(), deferred = new Set();
  const reviewers = new Set(), evidence = new Set();
  let active, best, lastQuality, regression = false;
  for (const event of events) {
    if (event.action === 'REPAIR_SOURCE') {
      active = null;
      if (event.result === 'BLOCKED') continue;
      active = { ...event };
      rounds.push(active);
    } else if (active && ['RERENDER','VERIFY_ACCEPTANCE','RUN_GATES'].includes(event.action) &&
        (!event.findingId || event.findingId === active.findingId) &&
        (!event.sourceAfter || event.sourceAfter === active.sourceAfter)) {
      if (event.action === 'RERENDER' && event.result === 'PASS' && event.renderAfter)
        active.renderAfter = event.renderAfter;
      if (event.assessment) active.assessment = event.assessment;
    }
  }
  for (const round of rounds) {
    const id = round.findingId;
    const finding = findings.find(f => f?.id === id);
    const q = round.assessment;
    const vector = quality(q);
    const matched = text(round.renderAfter) && text(round.sourceAfter) && round.renderAfter !== round.renderBefore;
    let progress = false;
    regression = finding?.disposition === 'REGRESSED';
    if (matched && vector && (!lastQuality || (q.scope === lastQuality.scope &&
        !reviewers.has(q.reviewer.trim().toLowerCase()) && !evidence.has(q.evidenceRef)))) {
      const delta = best ? compare(vector,best.vector) : 0;
      regression ||= delta < 0 || q.regressions > 0;
      progress = delta > 0 && !regression && Array.isArray(q.improvedIds) && q.improvedIds.includes(id);
      if ((!best || delta > 0) && !regression)
        best = {vector, source:round.sourceAfter, render:round.renderAfter,
          evidenceRef:q.evidenceRef, checkpoint:q.checkpoint};
      reviewers.add(q.reviewer.trim().toLowerCase());
      evidence.add(q.evidenceRef);
      lastQuality = q;
    }
    if (!q && matched && round.result === 'PASS' && finding?.disposition === 'RESOLVED')
      progress = true;
    const n = progress ? 0 : (streak.get(id) ?? 0)+1;
    streak.set(id,n);
    if (n >= 3) deferred.add(id);
    else deferred.delete(id);
  }
  return {rounds:rounds.length, streak, deferred, best, regression};
}
