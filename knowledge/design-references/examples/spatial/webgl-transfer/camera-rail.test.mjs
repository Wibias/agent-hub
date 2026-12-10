import assert from "node:assert/strict";
import test from "node:test";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {createRailMotion,partitionRails} from "./camera-rail.mjs";

const pkg=process.env.THREE_PACKAGE_DIR;
if(!pkg)throw Error("Supply THREE_PACKAGE_DIR for actual camera projection tests");
const THREE=await import(pathToFileURL(resolve(pkg,"build/three.module.js")));
const base={from:"a",to:"b",ms:1000,coverage:[],waypoints:[]};
const partition=(rails)=>({
  packages:[],
  views:["a","b","rail-internal-0"].map(id=>({id,camera:{type:"PERSP",aspect:1.5},required:[]})),
  rails,
});
test("camera rail verifier matches playback and never collides with authored view IDs",()=>{
  assert.equal(partitionRails(partition([base])).routeViews[0].id,"rail-internal-1");
  assert.doesNotThrow(()=>partitionRails(partition([{...base,reversible:false},{
    ...base,from:"b",to:"a",reversible:false}])));
  assert.throws(()=>partitionRails(partition([base,{...base,from:"b",to:"a"}])),/Duplicate/);
  assert.throws(()=>partitionRails(partition([{...base,waypoints:Array.from({length:33},(_,i)=>({position:[i,0,0]}))}])),/Invalid/);
  assert.throws(()=>partitionRails(partition([{...base,waypoints:[{position:[0,0,0],target:[0,0,0]}]}])),/Invalid/);
});
test("duplicate initial and final position keys never replace endpoint orientations",()=>{
  const start=new THREE.PerspectiveCamera(), end=start.clone(), frame=start.clone();
  end.position.set(3,0,0);
  end.lookAt(3,0,1);
  const waypoints=[{position:[0,0,0],target:[1,0,0]},{position:[0,0,0]},{position:[0,0,0]},
    {position:[3,0,0]},{position:[3,0,0],target:[3,1,0]}];
  for(const forward of [true,false]){
    const a=forward?start:end,b=forward?end:start;
    const run=createRailMotion(THREE,a,b,{waypoints,forward});
    run(frame,0);assert.ok(frame.quaternion.angleTo(a.quaternion)<1e-7);
    run(frame,1);assert.ok(frame.quaternion.angleTo(b.quaternion)<1e-7);
  }
});
