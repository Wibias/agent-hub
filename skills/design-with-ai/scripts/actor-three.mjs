import {AnimationMixer, LoopOnce, REVISION} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import assert from 'node:assert/strict';

export async function sampleThree(bytes, spec) {
  const {scene, animations} = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
  const mixer = new AnimationMixer(scene);
  const clip = animations.find(a=>a.name===spec.clip);
  assert(clip, 'clip');
  assert(spec.samples.at(-1)[0]<=clip.duration+1e-6,'sample beyond clip');
  const action = mixer.clipAction(clip).setLoop(LoopOnce,1);
  action.clampWhenFinished = true;
  action.play();
  const meshes = [];
  scene.traverse(n=>{if(n.isSkinnedMesh) meshes.push(n)});
  const mesh = meshes.find(n=>n.material.name===spec.material);
  assert(mesh,'material');
  const bone = mesh.skeleton.getBoneByName(spec.bone);
  assert(bone,'bone');
  const m = mesh.material;
  const samples = spec.samples.map(([t])=>{
    mixer.setTime(t);
    scene.updateMatrixWorld(true);
    const weights = meshes.map(n=>n.morphTargetInfluences[n.morphTargetDictionary[spec.morph]]);
    assert(weights.every(w=>Number.isFinite(w)&&w===weights[0]),'morph');
    return [t,...bone.quaternion.toArray(),weights[0]];
  });
  return {version:REVISION,samples,linear:[...m.color.toArray(),m.opacity,m.roughness,m.metalness]};
}
