import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {NodeIO} from '@gltf-transform/core';

const digest = data=>createHash('sha256').update(data).digest('hex');

export async function inspectSurface(bytes,spec) {
  const root = (await new NodeIO().readBinary(bytes)).getRoot();
  const parts = root.listNodes().filter(n=>n.getMesh());
  const names = parts.map(n=>n.getName()).sort();
  assert(names.length>=3 && new Set(names).size===names.length && names.every(Boolean),'mesh names');
  const [skin] = root.listSkins();
  assert(root.listSkins().length===1 && parts.every(n=>n.getSkin()===skin),'shared skin');
  const joints = skin.listJoints().map(j=>j.getName());
  assert(joints.includes(spec.bone) && new Set(joints).size===joints.length,'joints');
  const mapped = root.listMaterials().filter(m=>m.getName()===spec.surface);
  assert(mapped.length===1 && parts.some(n=>n.getMesh().listPrimitives()
    .some(p=>p.getMaterial()===mapped[0])),'surface');
  const textures = [mapped[0].getBaseColorTexture(),mapped[0].getNormalTexture()];
  assert(textures.every(t=>t?.getImage()?.length),'base color and normal required');
  const clip = root.listAnimations().find(a=>a.getName()===spec.clip);
  const channels = clip.listChannels().map(ch=>ch.getTargetNode().getName()+':'+ch.getTargetPath()).sort();
  assert(channels.includes(spec.bone+':rotation') && channels.some(c=>c.endsWith(':weights')),'channels');
  const bindings = parts.map(n=>[n.getName(),n.getMesh().listPrimitives().map(p=>p.getMaterial()?.getName())]);
  return {meshNodes:names,joints,bindings,channels,bindHash:digest(skin.getInverseBindMatrices().getArray()),
    baseColorHash:digest(textures[0].getImage()),normalHash:digest(textures[1].getImage())};
}
