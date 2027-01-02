import {createHash} from 'node:crypto';

// Only this neutral packet may be sent to a fresh context. Keep evaluation
// policy, parent messages, old results and local receipts out of the brief.
export function blindPacket(scans) {
  const digest = createHash('sha256').update(JSON.stringify(scans)).digest('hex');
  return {
    digest,
    images: scans.map((_,i)=>'view-'+(i+1)),
    prompt: 'Independently critique each desktop screenshot against the supplied peer images. Consider hierarchy, legibility, spacing, icon consistency, controls, interaction feedback and task clarity. Score each on a continuous 0 to 10 scale. Return JSON with views [{name,score,reason,blockers}], weakest and reason. Use distinct concrete observations of 32 or more characters. Report defects in blockers, an empty array if none. Do not decide acceptance.'
  };
}

export function recordBlindReview(scans, packet, raw, reviewer) {
  const expected = blindPacket(scans);
  if (JSON.stringify(packet)!==JSON.stringify(expected)) throw Error('Review packet mismatch');
  const convert = name => {
    const index=packet.images.indexOf(name);
    if(index<0) throw Error('Unknown view');
    return scans[index].ref;
  };
  if (!Array.isArray(raw?.views) || raw.views.length !== scans.length || packet.images.length !== scans.length)
    throw Error('Review coverage mismatch');
  const views=raw.views.map(({name,score,reason,blockers})=>({ref:convert(name),score,reason,blockers}));
  if (new Set(views.map(view=>view.ref)).size !== scans.length || !('weakest' in raw))
    throw Error('Review coverage mismatch');
  return {reviewer,mode:'AGENT',digest:packet.digest,protocol:'BLIND_V1',
    weakestRef:convert(raw.weakest),reason:raw.reason,views};
}
