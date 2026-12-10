import assert from "node:assert/strict";
import test from "node:test";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {createAnimationState} from "./animations.mjs";

const pkg=process.env.THREE_PACKAGE_DIR;
if(!pkg)throw Error("Supply THREE_PACKAGE_DIR for actual glTF animation tests");
const base=pathToFileURL(resolve(pkg)+"/");
const THREE=await import(new URL("build/three.module.js",base));
const {GLTFLoader}=await import(new URL("examples/jsm/loaders/GLTFLoader.js",base));

async function fixture({duration=2,liftName="Lift"}={}){
  const values=Float32Array.from([0,duration, 0,0,0,4,0,0, 0,0,0,8,0,0, 1,1,1,2,2,2]);
  const json=JSON.stringify({
    asset:{version:"2.0"},scene:0,scenes:[{nodes:[0,1]}],nodes:[{name:"Lever",extras:{dwa_id:"lever"}},{name:"Lamp"}],
    buffers:[{byteLength:values.byteLength}],
    bufferViews:[{byteOffset:0,byteLength:8},{byteOffset:8,byteLength:24},{byteOffset:32,byteLength:24},{byteOffset:56,byteLength:24}]
      .map(row=>({...row,buffer:0})),
    accessors:[{bufferView:0,componentType:5126,count:2,type:"SCALAR",min:[0],max:[duration]},
      ...[1,2,3].map(bufferView=>({bufferView,componentType:5126,count:2,type:"VEC3"}))],
    animations:[[liftName,0,"translation",1],["Override",0,"translation",2],["Pulse",1,"scale",3]]
      .map(([name,node,path,output])=>({name,channels:[{sampler:0,target:{node,path}}],
        samplers:[{input:0,output,interpolation:"LINEAR"}]})),
  });
  const doc=Buffer.from(json+" ".repeat((4-Buffer.byteLength(json)%4)%4),"utf8"), bin=Buffer.from(values.buffer);
  const bytes=Buffer.alloc(28+doc.length+bin.length);
  for(const [offset,value] of [[0,0x46546c67],[4,2],[8,bytes.length],[12,doc.length],[16,0x4e4f534a],
    [20+doc.length,bin.length],[24+doc.length,0x004e4942]])bytes.writeUInt32LE(value,offset);
  doc.copy(bytes,20);bin.copy(bytes,28+doc.length);
  const gltf=await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer,"");
  return {gltf,lever:gltf.scene.getObjectByName("Lever"),lamp:gltf.scene.getObjectByName("Lamp")};
}
const pose=(obj,x)=>assert.ok(Math.abs(obj.position.x-x)<1e-5,`expected x=${x}; got ${obj.position.x}`);
test("eviction removes the mixer; re-entry and variant replacement keep logical phase and rate",async()=>{
  const state=createAnimationState(THREE);
  const a=await fixture(), old=state.bind("tool",a.gltf.scene,a.gltf.animations);
  assert.ok(old.targets.has(a.lever));
  assert.deepEqual(state.controls(),[]);
  old.mount();state.play("tool","Lift",{rate:1.5});
  assert.equal(old.owns(a.lever,"position"),true);
  assert.equal(old.owns(a.lever,"quaternion"),false);
  state.update(.5);pose(a.lever,1.5);
  old.dispose();
  assert.equal(state.update(20),false);
  const b=await fixture({duration:4}), replacement=state.bind("tool",b.gltf.scene,b.gltf.animations);
  pose(b.lever,0);replacement.mount();pose(b.lever,1.5);
  assert.equal(state.snapshot().find(clip=>clip.name==="Lift").time,1.5);
  state.update(.5);pose(b.lever,2.25);
  state.pause("tool","Lift");state.update(8);pose(b.lever,2.25);
  const c=await fixture(), third=state.bind("tool",c.gltf.scene,c.gltf.animations);
  third.mount();assert.equal(replacement.owns(b.lever),false);
  replacement.dispose();pose(c.lever,2.25);
  assert.equal(third.owns(c.lever),true);
  assert.equal(third.stopTarget(c.lever,"position"),true);
  pose(c.lever,0);
  assert.equal(third.owns(c.lever),false);
  c.lever.position.x=9;state.update(9);pose(c.lever,9);
});
test("conflicting writers never blend accidentally; unrelated channels keep playing",async()=>{
  const state=createAnimationState(THREE);
  const a=await fixture(), binding=state.bind("tool",a.gltf.scene,a.gltf.animations);
  binding.mount();state.play("tool","Lift");state.play("tool","Pulse",{loop:true});
  state.update(1);pose(a.lever,2);assert.equal(a.lamp.scale.x,1.5);
  state.seek("tool","Override",1);pose(a.lever,4);
  assert.equal(state.controls().find(clip=>clip.name==="Lift").playing,false);
  assert.equal(state.controls().find(clip=>clip.name==="Lift").applied,false);
  state.update(1.5);assert.equal(a.lamp.scale.x,1.25);
  state.play("tool","Override");state.update(3);pose(a.lever,8);
  assert.equal(state.controls().find(clip=>clip.name==="Override").playing,false);
  assert.equal(state.controls().find(clip=>clip.name==="Override").phase,1);
});
test("reject an incompatible package before replacing its live binding",async()=>{
  const state=createAnimationState(THREE);
  const a=await fixture(), binding=state.bind("tool",a.gltf.scene,a.gltf.animations);
  binding.mount();state.seek("tool","Lift",1);
  const b=await fixture({liftName:"Other"});
  assert.throws(()=>state.bind("tool",b.gltf.scene,b.gltf.animations),/preserve authored clip names/);
  pose(a.lever,2);
  assert.ok(binding.owns(a.lever));
});

test("explicit IDs cannot collide with another object's fallback path",()=>{
  const root=new THREE.Group(), a=new THREE.Object3D(), b=new THREE.Object3D();
  a.name="Axle";a.userData.dwa_id="Lever";b.name="Lever";root.add(a,b);
  const clip=(name,node)=>new THREE.AnimationClip(name,1,[
    new THREE.VectorKeyframeTrack(node+".position",[0,1],[0,0,0,3,0,0])]);
  const state=createAnimationState(THREE), binding=state.bind("bench",root,[clip("Axle","Axle"),clip("Lever","Lever")]);
  binding.mount();state.play("bench","Axle");state.play("bench","Lever");
  assert.equal(state.snapshot().filter(row=>row.playing).length,2);
  binding.dispose();
});

test("incompatible content can retry when a staged animation was never mounted",async()=>{
  const source=await fixture(), alternative=await fixture({liftName:"New lift"}), state=createAnimationState(THREE);
  state.bind("room",source.gltf.scene,source.gltf.animations).dispose();
  assert.doesNotThrow(()=>state.bind("room",alternative.gltf.scene,alternative.gltf.animations).dispose());
});
