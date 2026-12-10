import assert from "node:assert/strict";
import {packageIndex} from "./residency.mjs";
import {partitionRails} from "./camera-rail.mjs";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [folder, three, unatlasedFolder] = process.argv.slice(2);
if (!folder || !three) throw new Error("Usage: node verify-export.mjs EXPORT_DIR THREE_PACKAGE_DIR [UNATLASED_BASELINE]");
const { EXRLoader } = await import(pathToFileURL(resolve(three, "examples/jsm/loaders/EXRLoader.js")).href);
const meta = JSON.parse(await readFile(resolve(folder, "lighting.json"), "utf8"));
assert.ok([1, 2].includes(meta.version));
if (meta.version === 2) assert.ok(meta.lights.every(l => ["baked", "live"].includes(l.contribution)));
const maps = new Map(meta.maps.map(m => [m.id, m]));
assert.equal(maps.size, meta.maps.length);
assert.ok(maps.size);
const list=meta.partition?[...packageIndex(meta.partition).index.values()]:[{id:"main",path:"scene.glb",maps:[...maps.keys()]}];
if (meta.partition) partitionRails(meta.partition);
let glbBytes=0, staticCount=0, dynamicCount=0, animationClips=0;
const seenMaps=new Set(), controlIds=new Set(), materialImages=[], packages=[];
const assets=new Map(), nativeAssets=new Set();
for(const entry of meta.partition?.assets??[]){
  const match=/^assets\/([a-f0-9]{64})\.(?:png|ktx2|webp|jpg)$/.exec(entry.path);
  assert.ok(match&&!assets.has(entry.path),"Invalid or duplicate shared material asset");
  const bytes=await readFile(resolve(folder,entry.path));
  assert.equal(bytes.length,entry.bytes);
  assert.equal(createHash("sha256").update(bytes).digest("hex"),match[1]);
  assets.set(entry.path,entry);
}
const clipSignature=doc=>(doc.animations??[]).map(clip=>[clip.name,clip.channels.map(c=>[
  doc.nodes[c.target.node]?.extras?.dwa_id??doc.nodes[c.target.node]?.name,c.target.path])]);
function verifyAssets(doc,allowed=[]){
  const wanted=new Set((doc.images??[]).filter(i=>i.uri).map(i=>i.uri));
  assert.deepEqual([...wanted].sort(),[...allowed].sort());
  for(const key of wanted)assert.ok(assets.has(key),"Missing shared material asset: "+key);
  return wanted;
}
function meshTriangles(doc){
  return (doc.meshes??[]).reduce((sum,mesh)=>sum+mesh.primitives.reduce((n,prim)=>{
    if((prim.mode??4)!==4)return n;
    return n+Math.floor(doc.accessors[prim.indices??prim.attributes.POSITION].count/3);
  },0),0);
}
async function inspect(name){
  const binary=await readFile(resolve(folder,name));
  assert.equal(binary.toString("ascii",0,4),"glTF");
  assert.equal(binary.readUInt32LE(4),2);
  assert.equal(binary.length,binary.readUInt32LE(8));
  assert.equal(binary.toString("ascii",16,20),"JSON");
  const document=JSON.parse(binary.toString("utf8",20,20+binary.readUInt32LE(12)));
  return {document,bytes:binary.length};
}
for(const row of list){
  const {document:gltf,bytes}=await inspect(row.path);
  glbBytes+=bytes;
  for(const key of verifyAssets(gltf,row.materialAssets))nativeAssets.add(key);
  const local=new Set(), ids=[], mobility=[];
  if(!meta.partition) assert.ok(gltf.cameras.some(c=>c.name===meta.camera.name||
    gltf.nodes.some(n=>n.name===meta.camera.name&&n.camera!==undefined)));
  for(const n of gltf.nodes){
    if(n.extras?.dwa_interact){
      assert.ok(typeof n.extras.dwa_id==="string" || !meta.partition);
      const id=n.extras.dwa_id??n.name;
      assert.ok(!controlIds.has(id),"Interactive IDs must be unique across packages");
      controlIds.add(id);ids.push(id);
    }
    if(n.extras?.dwa_role==="static"&&n.mesh!==undefined){
      const m=maps.get(n.extras.dwa_lightmap);
      assert.ok(m&&!seenMaps.has(m.id),"Static receiver needs exactly one declared map");
      for(const prim of gltf.meshes[n.mesh].primitives)assert.ok(Number.isInteger(prim.attributes["TEXCOORD_"+m.channel]));
      staticCount++;seenMaps.add(m.id);local.add(m.id);
    }
    if(n.extras?.dwa_role==="dynamic"&&n.mesh!==undefined){
      assert.equal(n.extras.dwa_lightmap,undefined,"Moving mesh cannot receive a static map");dynamicCount++;
    }
    if(n.extras?.dwa_id||n.extras?.dwa_lightmap)mobility.push([n.extras.dwa_id??null,n.extras.dwa_lightmap??null]);
  }
  assert.deepEqual([...local].sort(),[...row.maps].sort());
  if(row.mobilePath){
    const {document:mobile,bytes:mobileBytes}=await inspect(row.mobilePath);
    assert.deepEqual(mobile.nodes.filter(n=>n.extras?.dwa_id||n.extras?.dwa_lightmap)
      .map(n=>[n.extras.dwa_id??null,n.extras.dwa_lightmap??null]),mobility);
    assert.deepEqual(clipSignature(mobile),clipSignature(gltf));
    verifyAssets(mobile,row.mobileMaterialAssets);
    assert.ok(mobileBytes>0);
  }
  const images=(gltf.images??[]).map(i=>({mime:i.mimeType,asset:i.uri,
    bytes:i.uri?assets.get(i.uri).bytes:gltf.bufferViews?.[i.bufferView]?.byteLength}));
  materialImages.push(...images);
  animationClips+=gltf.animations?.length??0;
  packages.push({id:row.id,bytes,mobilePath:row.mobilePath,meshDefs:gltf.meshes?.length??0,controls:ids,
    codecs:gltf.extensionsUsed??[],mapCount:local.size,uniqueMeshTriangles:meshTriangles(gltf)});
}
assert.equal(staticCount,maps.size);
let transferBytes=glbBytes+[...nativeAssets].reduce((n,key)=>n+assets.get(key).bytes,0);
const exr = new EXRLoader();
const lumaSamples = [], decoded = new Map(), rectangles = new Map();
const unatlased = unatlasedFolder && new Map(JSON.parse(await readFile(resolve(unatlasedFolder, "lighting.json"), "utf8"))
  .maps.map(row=>[row.id,row]));
let halfSamples = 0, changedHalfSamples = 0, inexactExtrusion = 0, rgbSamplesAboveOne = 0;
for (const row of meta.maps) {
  assert.match(row.path, /^lightmaps\/(?:irradiance|page)-\d+\.exr$/);
  if (!decoded.has(row.path)) {
    const bytes = await readFile(resolve(folder, row.path));
    transferBytes += bytes.length;
    assert.equal(bytes.readUInt32LE(0), 20000630, "OpenEXR header");
    decoded.set(row.path, exr.parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)));
  }
  const parsed = decoded.get(row.path);
  assert.ok(parsed.width >= 32 && parsed.height >= 32);
  let [x,y,width,height] = [0,0,parsed.width,parsed.height];
  if (row.rect) {
    [x,y,width,height] = row.rect;
    const p = row.padding;
    assert.equal(row.width, parsed.width);
    assert.equal(row.height, parsed.height);
    assert.ok([x,y,width,height,p].every(Number.isInteger) && p >= 2 && width === row.size && height === row.size);
    const rect = [x-p,y-p,x+width+p,y+height+p];
    assert.ok(rect[0] >= 0 && rect[1] >= 0 && rect[2] <= row.width && rect[3] <= row.height);
    const pixel = (u,v,c) => parsed.data[(v*parsed.width+u)*4+c];
    for (let v=rect[1]; v<rect[3]; v++) for (let u=rect[0]; u<rect[2]; u++) {
      if (u>=x&&u<x+width&&v>=y&&v<y+height) continue;
      for(let c=0;c<3;c++) inexactExtrusion += Number(pixel(u,v,c)!==
        pixel(Math.max(x,Math.min(x+width-1,u)), Math.max(y,Math.min(y+height-1,v)),c));
    }
    if (unatlased) {
      const match = unatlased.get(row.id);
      assert.equal(match?.object, row.object);
      assert.match(match.path, /^lightmaps\/irradiance-\d+\.exr$/);
      const bytes=await readFile(resolve(unatlasedFolder,match.path));
      const tile=exr.parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
      assert.equal(tile.width,width); assert.equal(tile.height,height);
      for(let v=0;v<height;v++) for(let u=0;u<width;u++) for(let c=0;c<3;c++){
        halfSamples++;
        changedHalfSamples+=Number(pixel(x+u,y+v,c)!==tile.data[(v*width+u)*4+c]);
      }
    }
    const previous = rectangles.get(row.path) ?? [];
    for (const [a,b,c,d] of previous) assert.ok(
      rect[2] <= a || rect[0] >= c || rect[3] <= b || rect[1] >= d, "Atlas gutters overlap");
    previous.push(rect); rectangles.set(row.path, previous);
  } else if (row.size) assert.ok(parsed.width === row.size && parsed.height === row.size);
  // EXRLoader default HalfFloat. Capture the count of positive finite RGB texels,
  // not file size or manifest flags as a proxy for a successful bake.
  let lit = 0;
  for (let j = y; j < y + height; j++) for (let i = x; i < x + width; i++) {
    let anyLit=false;
    for (let c=0;c<3;c++) {
      const sample = parsed.data[(j * parsed.width + i) * 4 + c];
      if(sample > 0 && sample < 0x7c00) anyLit=true;
      if(sample > 0x3c00 && sample < 0x7c00) rgbSamplesAboveOne++;
    }
    if(anyLit)lit++;
  }
  lumaSamples.push({ object: row.object, lit, texels: width * height });
}
assert.ok(lumaSamples.some(q => q.lit > q.texels / 16), "Bake resulted in valid irradiance, not only black data");
if (meta.environment != null) {
  assert.equal(meta.environment, "environment.exr", "Expected the exported environment filename");
  transferBytes += (await readFile(resolve(folder, meta.environment))).length;
}
for (const p of meta.probes ?? []) {
  assert.match(p.path, /^probe-[a-z0-9][a-z0-9-]{0,30}\.exr$/);
  transferBytes += (await readFile(resolve(folder, p.path))).length;
}
assert.equal(inexactExtrusion, 0, "Padding must exactly repeat edge values");
if (unatlased) {
  assert.ok(halfSamples > 0, "A same-bake comparison needs atlas sample coverage");
  assert.equal(changedHalfSamples, 0, "Same-bake EXR atlas must preserve half-float RGB samples");
}
console.log(JSON.stringify({halfSamples, changedHalfSamples, inexactExtrusion, rgbSamplesAboveOne,
  materialImages, packages,sharedAssetCount:assets.size,nativelyReferencedSharedAssets:nativeAssets.size,
  staticCount, dynamicCount, animationClips,
  glbBytes, transferBytes, lightmapFiles:decoded.size, probes:meta.probes?.length ?? 0, environment:meta.environment, lumaSamples}, null, 2));
