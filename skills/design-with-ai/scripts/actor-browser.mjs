import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {GltfView,ResourceLoader} from '@khronosgroup/gltf-viewer';

function canvas() {
  const c = document.createElement('canvas');
  c.width = c.height = 480;
  return c;
}

function capture(c) {
  const ctx = canvas().getContext('2d');
  ctx.drawImage(c,0,0);
  const bytes = ctx.getImageData(0,0,480,480).data;
  const pixels = new Uint32Array(bytes.buffer);
  if (!pixels.some(p=>p!==pixels[0])) throw Error('blank frame');
  return c.toDataURL();
}

window.renderActor = async spec => {
  const data = await (await fetch('/actor.glb')).arrayBuffer();
  const three = await new GLTFLoader().parseAsync(data.slice(0),'');
  const clip = three.animations.find(a=>a.name===spec.clip);
  if (spec.samples.at(-1)[0]>clip.duration+1e-6) throw Error('sample beyond clip');
  const mixer = new T.AnimationMixer(three.scene);
  const action = mixer.clipAction(clip).setLoop(T.LoopOnce,1);
  action.clampWhenFinished = true;
  action.play();
  const meshes = [];
  three.scene.traverse(n=>{if(n.isSkinnedMesh) meshes.push(n)});
  const mapped = meshes.find(n=>n.material.name===spec.surface);
  if (!mapped?.material.map?.image || !mapped.material.normalMap?.image) throw Error('Three PBR maps');
  const m = meshes.find(n=>n.material.name===spec.material).material;
  const bone = mapped.skeleton.getBoneByName(spec.bone);
  const targets = meshes.filter(n=>n.morphTargetDictionary?.[spec.morph]!==undefined);
  if (!targets.length) throw Error('missing morph');
  const renderer = new T.WebGLRenderer({canvas:canvas(),antialias:true,preserveDrawingBuffer:true});
  const sun = new T.DirectionalLight(0xffffff,2);
  sun.position.set(2,3,5);
  renderer.setClearColor(0x192238);
  three.scene.add(sun,new T.AmbientLight(0xffffff,1));
  const other = canvas();
  const gl = other.getContext('webgl2',{antialias:true,preserveDrawingBuffer:true});
  const view = new GltfView(gl);
  const state = view.createState();
  state.gltf = await new ResourceLoader(view).loadGltf('http://localhost/actor.glb',[],false);
  state.sceneIndex = state.gltf.scene ?? 0;
  state.cameraNodeIndex = state.gltf.nodes.findIndex(n=>n.camera===0);
  state.animationIndices = [state.gltf.animations.findIndex(a=>a.name===spec.clip)];
  Object.assign(state.renderingParameters,{useIBL:false,useDirectionalLightsWithDisabledIBL:true});
  state.animationTimer.start();
  state.animationTimer.setFixedTime(spec.samples[0][0]);
  view.renderFrame(state,480,480);
  const frames = [];
  const samples = spec.samples.map(([t])=>{
    mixer.setTime(t);
    renderer.render(three.scene,three.cameras[0]);
    state.animationTimer.setFixedTime(t);
    view.renderFrame(state,480,480);
    frames.push({three:capture(renderer.domElement),khronos:capture(other)});
    const weights = targets.map(n=>n.morphTargetInfluences[n.morphTargetDictionary[spec.morph]]);
    if (!weights.every(w=>w===weights[0])) throw Error('inconsistent morph');
    return [t,...bone.quaternion.toArray(),weights[0]];
  });
  return {version:T.REVISION,frames,samples,linear:[...m.color.toArray(),m.opacity,m.roughness,m.metalness]};
};
