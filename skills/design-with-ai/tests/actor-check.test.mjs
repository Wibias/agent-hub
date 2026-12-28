import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {checkManifest,compare,expected} from '../scripts/actor-check.mjs';

const spec = JSON.parse(readFileSync(new URL('../references/actor.example.json',import.meta.url)));
checkManifest(spec);
assert.throws(()=>checkManifest({...spec,asset:'../actor.glb'}),/filename/);
assert.throws(()=>checkManifest({...spec,samples:[[0,0,0],[0,0,1]]}),/time/);
const ref = expected(spec);
for (const [label,change] of [
  ['pose',x=>x.samples[1][3]=0],
  ['morph',x=>x.samples[1][5]=0],
  ['material',x=>x.linear[0]=0],
  ['time',x=>x.samples[1][0]=0]
]) {
  const damaged = structuredClone(ref);
  change(damaged);
  assert.throws(()=>compare(damaged,ref),new RegExp(label));
}
const flipped = structuredClone(ref);
for(let i=1;i<=4;i++) flipped.samples[1][i]*=-1;
compare(flipped,ref);
console.log('manifest, pose, morph, material, time and quaternion sign controls passed');
