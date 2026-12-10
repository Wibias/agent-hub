import { probeGroupIndex } from "./zones.mjs";

/** Nominal working-set estimates, never a measurement of browser/driver residency. */
function integer(value,label,{min=0}={}) {
  if(!Number.isSafeInteger(value)||value<min)throw new RangeError("Invalid "+label);
  return value;
}
function pixels(width,height) {
  return integer(integer(width,"width",{min:1})*integer(height,"height",{min:1}),"pixel count");
}
export function mipPixels(width,height,count=Infinity) {
  if(count!==Infinity)integer(count,"mip count",{min:1});
  let sum=pixels(width,height);
  for(let i=1;i<count&&(width>1||height>1);i++){
    width=Math.max(1,Math.floor(width/2));height=Math.max(1,Math.floor(height/2));
    sum=integer(sum+pixels(width,height),"mip pixels");
  }
  return sum;
}

/**
 * width/height are drawing-buffer pixels, not CSS units. Include both MSAA
 * and resolved color/depth for a conservative reserve. Renderer internals,
 * presentation buffering, driver padding and code are not WebGL telemetry.
 */
export function estimateRenderMemory({width,height,samples=1,shadowSizes=[],targets=[]}) {
  integer(samples,"samples",{min:1});
  const attachments=(w,h,bytes,s)=>integer(pixels(w,h)*integer(bytes,"attachment bytes")*(s>1?s+1:1),"attachment size");
  return {
    backbuffer:attachments(width,height,8,samples),
    shadowMaps:shadowSizes.reduce((sum,size)=>{
      const {width:w,height:h=w,faces=1,bytesPerPixel=8}=typeof size==="number"?{width:size}:size;
      return sum+attachments(w,h,bytesPerPixel,1)*integer(faces,"shadow faces",{min:1});
    },0),
    renderTargets:targets.reduce((sum,{width:w,height:h,bytesPerPixel=8,samples:s=1,faces=1})=>
      sum+attachments(w,h,bytesPerPixel,integer(s,"target samples",{min:1}))*integer(faces,"target faces",{min:1}),0),
  };
}

// A Three PMREM target can be a half float cubemap or a cubeUV atlas.
// Explicit manifest formats make the reserve portable across versions.
export function estimateProbeMemory({width=1024,height=Math.floor(width/2),wireBytes,
  pmremWidth,pmremHeight,pmremFormat="cube",pmremMinEdge,pmremMipCount,pmremBytes}={}) {
  if(!["cube","cubeUV"].includes(pmremFormat))throw new RangeError("Invalid PMREM format");
  const sourceBytes=pixels(width,height)*8;
  const minEdge=integer(pmremMinEdge??(pmremFormat==="cube"?256:16),"PMREM minimum edge",{min:1});
  const edge=Math.max(minEdge,2**Math.floor(Math.log2(width/4)));
  const w=pmremWidth??edge,h=pmremHeight??edge;
  const cubeLevels=pmremMipCount??Math.max(1,Math.floor(Math.log2(Math.max(w,h)))-2);
  const targetBytes=pmremBytes!==undefined ? integer(pmremBytes,"PMREM bytes")
    : pmremFormat==="cubeUV" ? pixels(pmremWidth??3*Math.max(edge,112),pmremHeight??4*edge)*8
      : mipPixels(w,h,cubeLevels)*8*6;
  // Current Three builds a separate full-mip source cube; the result itself
  // is already reserved against residency. The legacy atlas uses a ping-pong target.
  const temporary=pmremFormat==="cube"?mipPixels(w,h)*8*6:targetBytes;
  return {bytes:targetBytes,decodeBytes:(wireBytes??sourceBytes)+sourceBytes*2+temporary};
}

/**
 * New exports emit profile-specific cost parts; old v1 manifests still work.
 * GLB attributes and images reserve CPU backing and GPU storage. EXR atlases
 * and PMREMs are assigned shared identities matching the actual lease paths.
 */
export function estimateTransferPackage(p,manifest,{probesEnabled=true}={}) {
  const relevant=new Set(p.maps), maps=new Map();
  for(const row of manifest.maps??[]){
    if(!relevant.has(row.id))continue;
    const sourceBytes=pixels(row.width??row.size,row.height??row.size)*8;
    const key="exr:"+row.path+":"+(row.channel??0);
    maps.set(key,{key,bytes:sourceBytes*2,decodeBytes:sourceBytes+(row.wireBytes??sourceBytes)});
  }
  const mobile=p.path===p.mobilePath;
  const profile=mobile?p.mobileMemory??p.memory:p.memory;
  let privateBytes,wireBytes;
  if(profile){
    privateBytes=integer(profile.geometryBytes,"geometry bytes")+integer(profile.textureBytes,"texture bytes");
    wireBytes=integer(profile.wireBytes,"GLB wire bytes");
  } else {
    privateBytes=Math.max(0,p.estimatedBytes-[...maps.values()].reduce((sum,m)=>sum+m.bytes/2,0));
    const recorded=mobile?p.mobileCompression?.afterBytes:p.compression?.afterBytes;
    wireBytes=Number.isSafeInteger(recorded)?recorded:privateBytes;
  }
  const assetPaths=(mobile?p.mobileMaterialAssets:p.materialAssets)??[];
  const assetIndex=new Map((manifest.partition?.assets??[]).map(asset=>[asset.path,asset]));
  for(const path of new Set(assetPaths)){
    const row=assetIndex.get(path);
    if(!row)throw Error("Unknown shared material memory dependency: "+path);
    const decoded=integer(row.decodedBytes,"shared decoded image bytes",{min:1});
    const encoded=integer(row.bytes,"shared material wire bytes",{min:1});
    const key="material:"+path;
    // All GLTFs share one decoded source; independently bound samplers and
    // colorspaces are already reserved in the exported decodedBytes.
    maps.set(key,{key,bytes:decoded*2,decodeBytes:encoded*2+decoded,concurrentDecode:true});
  }
  if(probesEnabled&&p.id!=="shared"&&manifest.probes?.length){
    const {definitions,groups}=probeGroupIndex(manifest);
    const relevantProbes=new Set((p.probeZones??[p.id]).flatMap(zone=>groups.get(zone)?.members??[]));
    for(const zone of relevantProbes){
      const probe=definitions.get(zone), key="pmrem:"+probe.path;
      maps.set(key,{key,...estimateProbeMemory(probe)});
    }
  }
  return {residentBytes:privateBytes*2,
    // Source ArrayBuffer, transfer/JS copy and output scratch while parsers build
    // allocations charged as resident above. Native heap overhead is unmeasured.
    decodeBytes:wireBytes*2+privateBytes,
    serialSharedDecode:true,shared:[...maps.values()]};
}
