import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {NodeIO} from '@gltf-transform/core';
import {spawnSync} from '../../../lib/spawn.mjs';

const dir = resolve(process.argv[2]);
const godot = resolve(process.argv[3]);
const spec = JSON.parse(readFileSync('walk.json'));
const bytes = readFileSync('actor.glb');
const hash = data=>createHash('sha256').update(data).digest('hex');
assert.equal(hash(bytes),spec.sha256,'use the reviewed walking fixture');
mkdirSync(dir);
const io = new NodeIO();
const cases = {normal:'base color and normal required',channel:'channels',rotation:'pose at 0.541'};
for (const [name,reason] of Object.entries(cases)) {
  const doc = await io.readBinary(bytes);
  const root = doc.getRoot();
  const clip = root.listAnimations()[0];
  const channel = clip.listChannels().find(c=>c.getTargetNode().getName()==='Crown' && c.getTargetPath()==='rotation');
  if (name==='normal') root.listMaterials().find(m=>m.getName()==='Jade').setNormalTexture(null);
  if (name==='channel') clip.removeChannel(channel);
  if (name==='rotation') {
    const values = channel.getSampler().getOutput();
    for (let i=0;i<values.getCount();i++) values.setElement(i,[0,0,0,1]);
  }
  for (const accessor of root.listAccessors()) accessor.setSparse(false);
  const candidate = await io.writeBinary(doc);
  const asset = name+'.glb';
  const file = resolve(dir,name+'.json');
  writeFileSync(resolve(dir,asset),candidate);
  writeFileSync(file,JSON.stringify({...spec,asset,sha256:hash(candidate)}));
  const run = spawnSync(process.execPath,[resolve(import.meta.dirname,'../scripts/compare-actor.mjs'),
    file,godot,resolve(dir,name)],{encoding:'utf8',timeout:90000});
  if (run.error) throw run.error;
  assert(run.status===1 && run.stderr.includes('AssertionError [ERR_ASSERTION]: '+reason),run.stderr);
  console.log('rejected',name,reason);
}
