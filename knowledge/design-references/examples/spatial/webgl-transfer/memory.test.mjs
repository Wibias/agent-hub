import test from "node:test";
import assert from "node:assert/strict";
import {mipPixels,estimateRenderMemory,estimateProbeMemory,estimateTransferPackage} from "./memory.mjs";

test("records irregular mip sizes and distinguishes resolved, sampled and separate render targets",()=>{
  assert.equal(mipPixels(9,5),45+8+2+1);
  assert.equal(mipPixels(9,5,1),45);
  assert.deepEqual(estimateRenderMemory({
    width:640,height:480,samples:4,shadowSizes:[512,{width:64,faces:6}],
    targets:[{width:128,height:64,bytesPerPixel:12}]
  }),{backbuffer:640*480*8*5,shadowMaps:512**2*8+64**2*6*8,renderTargets:128*64*12});
  assert.throws(()=>estimateRenderMemory({width:0,height:480}),/Invalid width/);
});

test("split package estimates charge per-device GLB, unique atlas and complete connected probe generation",()=>{
  assert.equal(estimateProbeMemory({width:64,height:32}).bytes,
    (256**2+128**2+64**2+32**2+16**2+8**2)*6*8);
  const manifest={
    maps:[{id:"near",path:"page.exr",width:64,height:32,wireBytes:100},{id:"seam",path:"page.exr",width:64,height:32,wireBytes:100}],
    probes:[{zone:"west",path:"probe-west.exr",width:128,height:64,wireBytes:80,position:[0,0,0]},
      {zone:"east",path:"probe-east.exr",width:64,position:[1,0,0]},
      {zone:"far",path:"probe-far.exr",width:64,position:[2,0,0]}],
    probeTransitions:[{from:"west",to:"east",axis:"x",min:0,max:1},{from:"east",to:"far",axis:"x",min:1,max:2}],
  };
  const room={id:"west",maps:["near","seam"],path:"scene-west-mobile.glb",mobilePath:"scene-west-mobile.glb",
    estimatedBytes:40000,memory:{geometryBytes:300,textureBytes:400,wireBytes:130},
    mobileMemory:{geometryBytes:300,textureBytes:200,wireBytes:70}};
  const estimate=estimateTransferPackage(room,manifest);
  assert.equal(estimate.residentBytes,1000);
  assert.equal(estimate.decodeBytes,640);
  assert.equal(estimate.shared.length,4);
  assert.deepEqual(estimate.shared[0],{key:"exr:page.exr:0",bytes:32768,decodeBytes:16484});
  assert.deepEqual(estimate.shared.find(row=>row.key==="pmrem:probe-west.exr"),{key:"pmrem:probe-west.exr",...estimateProbeMemory(manifest.probes[0])});
  assert.equal(estimateTransferPackage(room,manifest,{probesEnabled:false}).shared.length,1);
});

test("external material costs follow the chosen GLB and shared decoded sources stay identifiable",()=>{
  const path="assets/"+"a".repeat(64)+".ktx2";
  const mobilePath="scene-west-mobile.glb";
  const room={id:"west",maps:[],path:"scene-west.glb",mobilePath,
    materialAssets:[path],memory:{wireBytes:10,geometryBytes:10,textureBytes:10},
    mobileMemory:{wireBytes:5,geometryBytes:10,textureBytes:10}};
  const manifest={partition:{assets:[{path,bytes:44,decodedBytes:512}]}};
  assert.deepEqual(estimateTransferPackage(room,manifest).shared,[{
    key:"material:"+path,bytes:1024,decodeBytes:600,concurrentDecode:true,
  }]);
  assert.deepEqual(estimateTransferPackage({...room,path:mobilePath},manifest).shared,[]);
  assert.throws(()=>estimateTransferPackage(room,{}),/Unknown shared material memory dependency/);
});
