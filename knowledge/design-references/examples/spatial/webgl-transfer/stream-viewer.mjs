import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { EXRLoader } from "three/addons/loaders/EXRLoader.js";
import { RectAreaLightUniformsLib } from "three/addons/lights/RectAreaLightUniformsLib.js";
import { bindLiveShadows, configureRenderer, createWorkCamera, applyBakedLighting,
  installPracticalLights, installReflectionEnvironment } from "./lighting.mjs";
import { installZoneProbes, instanceStaticZones, probeTargetBytes } from "./zones.mjs";
import { createAuthoredVisibility, createOcclusionPass } from "./visibility.mjs";
import { budgets, packageIndex, createResidency, leasePool, createByteCache } from "./residency.mjs";
import { estimateTransferPackage, estimateRenderMemory, estimateProbeMemory } from "./memory.mjs";
import { createAnimationState } from "./animations.mjs";
import { createMaterialAssetPool } from "./material-assets.mjs";
import { partitionRails, createRailMotion } from "./camera-rail.mjs";
import { configureTransferLoader, inspectTransferTextures } from "./transfer-loader.mjs";

const params=new URLSearchParams(location.search);
const baseUrl=new URL("./data/",import.meta.url);
const canvas=document.querySelector("#shot"), status=document.querySelector("#status");
const nav=document.querySelector("#stream-nav"), actions=document.querySelector("#stream-controls");
const isAbort=signal=>{if(signal.aborted)throw new DOMException("Aborted","AbortError");};
const abortSignal=new AbortController();

function disposeModel(root,managed=()=>false) {
  const materials=new Set(), geometry=new Set(), textures=new Set(), images=new Set();
  root.traverse(o=>{
    if(o.geometry)geometry.add(o.geometry);
    for(const m of Array.isArray(o.material)?o.material:[o.material])if(m)materials.add(m);
    if(o.skeleton)o.skeleton.dispose();
  });
  for(const mat of materials){
    for(const v of Object.values(mat))if(v?.isTexture)textures.add(v);
    mat.dispose();
  }
  for(const t of textures){
    t.dispose();
    if(managed(t))continue;
    for(const i of Array.isArray(t.image)?t.image:[t.image])if(typeof i?.close==="function")images.add(i);
  }
  for(const i of images)i.close();
  for(const g of geometry)g.dispose();
}
async function raw(url,signal) {
  const response=await fetch(url,{signal});
  if(!response.ok)throw Error("Could not load "+new URL(url,location.href).pathname);
  return response.arrayBuffer();
}
async function exrTexture(url,signal,read=raw){
  const payload=new EXRLoader().parse(await read(url,signal));
  isAbort(signal);
  const texture=new THREE.DataTexture(payload.data,payload.width,payload.height,
    payload.format??THREE.RGBAFormat,payload.type??THREE.HalfFloatType);
  texture.colorSpace=THREE.LinearSRGBColorSpace;
  texture.minFilter=texture.magFilter=THREE.LinearFilter;
  texture.generateMipmaps=false;
  texture.needsUpdate=true;
  return texture;
}
const finiteAxis=a=>Array.isArray(a)&&a.length===3&&a.every(Number.isFinite)&&a.some(n=>n!==0);

export async function startStreamView(manifest, started) {
  const mode=params.get("budget")==="mobile" || (!params.has("budget")&&matchMedia("(max-width: 650px)").matches)?"mobile":"desktop";
  const requestedBudget=params.has("budget-mib")?Number(params.get("budget-mib")):null;
  if(requestedBudget!==null&&(!Number.isFinite(requestedBudget)||requestedBudget<1||requestedBudget>1024))
    throw Error("budget-mib must be between 1 and 1024");
  const defaults={desktop:128,mobile:72};
  const limits={...budgets[mode],bytes:Math.floor((requestedBudget??defaults[mode])*2**20)};
  const byteCache=createByteCache(params.get("cache")==="on"?(mode==="mobile"?4:12)*2**20:0);
  async function fetchAsset(url,signal){
    isAbort(signal);
    const key=String(url), cached=byteCache.get(key);
    if(cached)return cached;
    const buffer=await raw(url,signal);isAbort(signal);
    byteCache.set(key,buffer);
    return buffer;
  }
  const partition=structuredClone(manifest.partition);
  const qualityLevels=mode==="mobile"||params.get("quality")==="compact"?["compact"]:
    params.get("tiers")==="off"?["native"]:["native","compact"];
  function packageVariant(p,quality){
    return quality==="compact"&&p.mobilePath
      ? {...p,path:p.mobilePath,estimatedBytes:p.mobileEstimatedBytes??p.estimatedBytes}
      : p;
  }
  function packageAssets(p){return (p.path===p.mobilePath?p.mobileMaterialAssets:p.materialAssets)??[];}
  const {views,closure}=packageIndex(partition);
  const smallestAspect=Math.min(...[...views.values()].map(view=>view.camera.aspect));
  const rails=partitionRails(partition);
  const streamPartition={...partition,views:[...partition.views,...rails.routeViews]};
  const renderer=configureRenderer(THREE,new THREE.WebGLRenderer({canvas,antialias:mode==="desktop",preserveDrawingBuffer:true}),manifest);
  const gl=renderer.getContext(), samples=Math.max(1,gl.getParameter(gl.SAMPLES)||1);
  const bufferBpp=8*(samples>1?samples+1:1);
  const bufferAllowance=Math.floor(limits.bytes*.48);
  let resizeAllowance=bufferAllowance;
  let adaptiveResolution=1, resolutionDowngrades=0;
  function frameSize(aspect){
    const width=Math.max(16,Math.min(1150,canvas.parentElement.clientWidth-40));
    const height=Math.round(width/aspect);
    const pixelRatio=Math.min(window.devicePixelRatio||1,limits.pixelRatio,
      Math.sqrt(Math.max(bufferBpp,resizeAllowance)/(width*height*bufferBpp)))*adaptiveResolution;
    return {width,height,pixelRatio,physicalWidth:Math.max(1,Math.floor(width*pixelRatio)),
      physicalHeight:Math.max(1,Math.floor(height*pixelRatio))};
  }
  const scene=new THREE.Scene();
  scene.background=new THREE.Color("#202729");
  const lampRig=installPracticalLights(THREE,scene,manifest,{mode:"baked",shadowSize:mode==="mobile"?512:1024,rectArea:(RectAreaLightUniformsLib.init(),true)});
  scene.add(new THREE.HemisphereLight("#d9e8ff","#6e5346",.28));
  const loader=new GLTFLoader();
  let codec;
  if(["etc1s","uastc"].includes(partition.codecs?.texture)||partition.codecs?.geometry==="draco") {
    const {KTX2Loader}=await import("three/addons/loaders/KTX2Loader.js");
    const {DRACOLoader}=await import("three/addons/loaders/DRACOLoader.js");
    codec=configureTransferLoader(loader,renderer,{KTX2Loader,DRACOLoader,
      texture:["etc1s","uastc"].includes(partition.codecs.texture),geometry:partition.codecs.geometry==="draco",
      workers:mode==="mobile"?1:2});
  }
  const materialAssets=partition.assets?.length?createMaterialAssetPool({
    THREE,fetchAsset,loadKtx2:codec?.loadKtx2,baseUrl,assets:partition.assets
  }):null;
  const clips=createAnimationState(THREE);
  const values=new Map(), ready=new Set(), scopeDefs=new Map();
  const maps=new Map(manifest.maps.map(m=>[m.id,m]));
  let camera, firstFrameMs, navigationMs=0, navigationSerial=0, visibilityStats;
  const occlusionMode=params.get("occlusion");
  const occlusionEnabled=["hierarchy","on","flat"].includes(occlusionMode);
  const occlusionPass=createOcclusionPass(THREE,{hierarchy:occlusionMode!=="flat"});
  let activeRoom, motion=null, moveInProgress=false, cutInProgress=false, renderSize, isClosed=false;
  const pool=leasePool((key,signal)=>exrTexture(JSON.parse(key)[0],signal,fetchAsset),t=>t.dispose(),
    t=>t.image?.data?.byteLength??0);
  const probePool=leasePool(async(url,signal)=>{
    const tex=await exrTexture(url,signal,fetchAsset);
    const generator=new THREE.PMREMGenerator(renderer);
    try {
      tex.mapping=THREE.EquirectangularReflectionMapping;
      return generator.fromEquirectangular(tex);
    } finally {tex.dispose();generator.dispose();}
  },target=>target.dispose(),probeTargetBytes);
  const shadowSizes=lampRig.lights.filter(light=>light.castShadow).map(light=>({
    width:light.shadow.mapSize.x,height:light.shadow.mapSize.y,faces:light.isPointLight?6:1
  }));
  function frameReserve(){
    const frame=frameSize(smallestAspect);
    return estimateRenderMemory({width:frame.physicalWidth,height:frame.physicalHeight,samples,shadowSizes});
  }
  const startupProbe=manifest.environment ? estimateProbeMemory(manifest.environmentMemory) : {bytes:0,decodeBytes:0};
  const environmentStartupEstimate=Object.values(frameReserve()).reduce((a,b)=>a+b,0)+
    startupProbe.bytes+startupProbe.decodeBytes+byteCache.stats().budget;
  if(params.get("enforce")!=="off"&&environmentStartupEstimate>limits.bytes){
    codec?.dispose?.();lampRig.dispose();renderer.dispose();
    const error=Error("Shared environment startup needs a modeled "+environmentStartupEstimate+" bytes.");
    error.code="DWA_STREAM_BUDGET";throw error;
  }
  const environment=await installReflectionEnvironment(THREE,renderer,scene,manifest,{baseUrl,
    loadTexture:url=>exrTexture(url,abortSignal.signal,fetchAsset)}).catch(error=>{
    abortSignal.abort();codec?.dispose?.();lampRig.dispose();renderer.dispose();
    throw error;
  });

  async function load(original,signal,quality) {
    const p=packageVariant(original,quality);
    let model,bake,zones,instances,visibility,materialLease,binding;
    try {
      const bytes=await fetchAsset(new URL(p.path,baseUrl),signal);isAbort(signal);
      materialLease=materialAssets?await materialAssets.parse(loader,bytes,signal,packageAssets(p)):null;
      const gltf=materialLease?.gltf??await loader.parseAsync(bytes,baseUrl.href);
      model=gltf.scene;isAbort(signal);
      binding=clips.bind(p.id,model,gltf.animations);
      const animatedObjects=binding.targets;
      bindLiveShadows(model);
      if(p.maps.some(id=>!maps.has(id)))throw Error("Package refers to an unknown map");
      bake=await applyBakedLighting(THREE,model,{...manifest,maps:p.maps.map(id=>maps.get(id))},{baseUrl,
        acquireTexture:(url,channel)=>pool.acquire(JSON.stringify([url,channel]),signal)});
      isAbort(signal);
      if(p.id!=="shared"&&params.get("probes")!=="global"&&manifest.probes?.length) {
        zones=await installZoneProbes(THREE,renderer,model,manifest,{baseUrl,acquireProbe:url=>probePool.acquire(url,signal)});
      }
      isAbort(signal);
      if(params.get("batch")!=="off")instances=instanceStaticZones(THREE,model,{animatedObjects});
      visibility=createAuthoredVisibility(THREE,model,{lod:params.get("lod")!=="off",occlusion:occlusionEnabled,animatedObjects});
      const controls=new Map(), ownedIds=[];
      model.traverse(o=>{
        if(o.userData?.dwa_interact!==true)return;
        const id=o.userData.dwa_id;
        if(typeof id!=="string"||!/^[a-z0-9][a-z0-9-]{0,40}$/.test(id)||controls.has(id))throw Error("Interactive object needs a unique stable dwa_id");
        if(scopeDefs.has(id)&&scopeDefs.get(id)!==p.id)throw Error("Control cannot belong to multiple room packages");
        ownedIds.push(id);
        const b=o.userData.dwa_turn_axis ?? [0,0,1];
        if(!finiteAxis(b))throw Error("Invalid control axis");
        controls.set(id,{object:o,binding,rest:o.quaternion.clone(),axis:new THREE.Vector3(b[0],b[2],-b[1]).normalize()});
      });
      for(const id of ownedIds) scopeDefs.set(id,p.id);
      const value={model,bake,zones,instances,visibility,controls,materialLease,binding};
      return value;
    } catch(error) {
      visibility?.restore();instances?.restore();zones?.dispose();bake?.dispose();
      binding?.dispose();
      if(model)disposeModel(model,materialAssets?.isManaged);
      materialLease?.release();
      throw error;
    }
  }
  const release=({model,bake,zones,instances,visibility,binding,materialLease})=>{
    binding.dispose();visibility?.restore();instances?.restore();zones?.dispose();bake?.dispose();
    disposeModel(model,materialAssets?.isManaged);materialLease?.release();
  };
  const show=(item,on)=>{
    if(!item)return;
    if(on&&!ready.has(item)){scene.add(item.model);ready.add(item);item.binding.mount();}
    else if(!on&&ready.delete(item)){item.binding.unmount();item.model.removeFromParent();}
  };
  function fixedBytes(){
    return {...frameReserve(),sharedEnvironment:environment.pmremBytes??0,transportCache:byteCache.stats().budget};
  }
  const stream=createResidency(streamPartition,{load,release,show,budget:limits,all:params.get("all")==="1",
    preload:params.get("prefetch")!=="off",enforceBudget:params.get("enforce")!=="off",fixedBytes,
    qualityLevels, estimatePackage:(p,quality)=>estimateTransferPackage(packageVariant(p,quality),manifest,{probesEnabled:params.get("probes")!=="global"})});

  async function admitViewWithResolutionFallback(id){
    try {return await stream.travel(id);}
    catch(error) {
      if(error.code!=="DWA_STREAM_BUDGET"||adaptiveResolution<1||
          params.get("adaptive")==="off")throw error;
      const before=frameReserve().backbuffer;
      adaptiveResolution=.8;
      if(error.estimatedBytes-error.budgetBytes>before-frameReserve().backbuffer){
        adaptiveResolution=1;throw error;
      }
      paint();
      try{
        const changed=await stream.travel(id);
        if(changed)resolutionDowngrades++;
        else {adaptiveResolution=1;paint();}
        return changed;
      } catch(nextError){adaptiveResolution=1;paint();throw nextError;}
    }
  }

  function allControls(){
    const available=new Map();
    for(const p of ready)for(const [id,control] of p.controls) available.set(id,control);
    return available;
  }
  // With the full comparison loaded, never expose controls in rooms outside the visible working view.
  function activeControls(){
    const allowed=closure((motion?[motion.from,motion.to]:[activeRoom])
      .flatMap(id=>views.get(id)?.required??[]));
    return new Map([...allControls()].filter(([id])=>allowed.has(scopeDefs.get(id))));
  }
  function applyControls() {
    for(const [id,c] of allControls())if(!c.binding.owns(c.object,"quaternion"))c.object.quaternion.copy(c.rest)
      .multiply(new THREE.Quaternion().setFromAxisAngle(c.axis,(values.get(id)??0)*.91));
  }
  function paint() {
    if(!camera)return;
    const frame=frameSize(camera.aspect);
    const {width,height,pixelRatio}=frame;
    if (renderSize?.width!==width || renderSize?.height!==height || renderSize?.pixelRatio!==pixelRatio) {
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(width,height,false);
      renderSize=frame;
    }
    applyControls();
    // LOD follows working-pixel size. The occlusion safety margin is measured
    // in the actual framebuffer, including DPR and adaptive rendering scale.
    visibilityStats={lodLow:0,occluded:0};
    const mounted=[...ready].map(p=>p.visibility);
    for(const helper of mounted){
      const stat=helper.update(camera,{width,height,deferOcclusion:true});
      visibilityStats.lodLow+=stat.lodLow;
    }
    if(occlusionEnabled){
      const safe=!scene.overrideMaterial&&!renderer.clippingPlanes?.length&&!renderer.xr.isPresenting;
      const stats=occlusionPass(camera,mounted,{width:frame.physicalWidth,height:frame.physicalHeight,safe,scene});
      Object.assign(visibilityStats,stats);
    }
    renderer.render(scene,camera);
  }
  function step(id) {
    const control=activeControls().get(id);
    if(!control)return false;
    control.binding.stopTarget(control.object,"quaternion");
    values.set(id,((values.get(id)??0)+1)%3);paint();
    const out=actions.querySelector("[data-state]");
    if(out)out.textContent=controlSummary();
    return true;
  }
  function controlSummary(){
    return [...activeControls().keys()].map(id=>id.replaceAll("-"," ")+": "+((values.get(id)??0)+1)+" of 3").join("  ");
  }
  function renderActions(){
    const last=document.activeElement?.dataset.control;
    actions.replaceChildren();
    for(const id of activeControls().keys()){
      const button=document.createElement("button");button.type="button";button.dataset.control=id;
      button.textContent="Advance "+id.replaceAll("-"," ");
      button.addEventListener("click",()=>step(id));actions.append(button);
    }
    const out=document.createElement("output");out.dataset.state="";out.setAttribute("aria-live","polite");
    out.textContent=controlSummary();
    actions.append(out);
    if(last && !actions.querySelector("[data-control='"+last+"']"))nav.querySelector("[aria-current=true]")?.focus();
    else if(last)actions.querySelector("[data-control='"+last+"']")?.focus();
  }
  async function travel(id) {
    if(moveInProgress||cutInProgress||isClosed)return false;
    cutInProgress=true;
    const token=++navigationSerial;
    const began=performance.now();
    status.textContent="Preparing "+(views.get(id)?.label??id)+"…";
    try {
      const changed=await admitViewWithResolutionFallback(id);
      if(!changed||token!==navigationSerial)return false;
      activeRoom=id;
      camera=createWorkCamera(THREE,{...manifest,camera:views.get(id).camera});
      if(camera.isOrthographicCamera) camera.aspect=views.get(id).camera.aspect;
      nav.querySelectorAll("button").forEach(button=>button.setAttribute("aria-current",String(button.dataset.room===id)));
      paint();renderActions();
      navigationMs=performance.now()-began;
      firstFrameMs??=performance.now()-started;
      status.textContent=views.get(id).label+" · "+mode+" budget";
      return true;
    } catch(error) {if(token===navigationSerial) status.textContent=error.message;throw error;}
    finally {cutInProgress=false;}
  }

  async function move(id,{onFrame,checkpoints=[],measureGPU=false}={}) {
    if(moveInProgress||cutInProgress||isClosed)return false;
    const rail=rails.between(activeRoom,id);
    if(!rail || matchMedia("(prefers-reduced-motion: reduce)").matches)return travel(id);
    moveInProgress=true;
    const from=activeRoom, original=camera.clone(), began=performance.now();
    const next=createWorkCamera(THREE,{...manifest,camera:views.get(id).camera});
    if(next.isOrthographicCamera)next.aspect=views.get(id).camera.aspect;
    const pose=createRailMotion(THREE,original,next,rail);
    const queryExt=measureGPU?gl.getExtension("EXT_disjoint_timer_query_webgl2"):null;
    const gpuQueries=[];
    let frameIndex=0;
    function consumeGPU(frame){
      if(!queryExt)return;
      if(gl.getParameter(queryExt.GPU_DISJOINT_EXT)){
        for(const q of gpuQueries.splice(0))gl.deleteQuery(q);
        return;
      }
      for(let i=gpuQueries.length-1;i>=0;i--){
        const q=gpuQueries[i];
        if(!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE))continue;
        frame.push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6);
        gl.deleteQuery(q);gpuQueries.splice(i,1);
      }
    }
    status.textContent="Preparing "+views.get(id).label+".";
    try {
      if(!await admitViewWithResolutionFallback(rail.id))return false;
      await renderer.compileAsync(scene,camera);
      for(const item of ready) {
        const textures=new Set();
        item.model.traverse(o=>{
          for(const m of Array.isArray(o.material)?o.material:[o.material])
            if(m)for(const value of Object.values(m))if(value?.isTexture)textures.add(value);
        });
        for(const t of textures)renderer.initTexture(t);
      }
      motion={from,to:id,fraction:0,waitingMs:performance.now()-began};
      renderActions();
      const marks=checkpoints.filter(t=>Number.isFinite(t)&&t>0&&t<1).sort((a,b)=>a-b);
      let previous=await new Promise(r=>requestAnimationFrame(r)), elapsed=0;
      while(!isClosed){
        const fraction=Math.min(elapsed/rail.ms,1);
        motion.fraction=fraction;pose(camera,fraction);
        const gpuMs=[];
        consumeGPU(gpuMs);
        const q=queryExt&&frameIndex++%10===0&&gpuQueries.length<5?gl.createQuery():null;
        if(q){gl.beginQuery(queryExt.TIME_ELAPSED_EXT,q);gpuQueries.push(q);}
        const cpuStart=performance.now();
        try {paint();} finally {if(q)gl.endQuery(queryExt.TIME_ELAPSED_EXT);}
        onFrame?.({fraction,position:camera.position.toArray(),quaternion:camera.quaternion.toArray(),
          frameMs:performance.now()-cpuStart,gpuMs,calls:renderer.info.render.calls,
          triangles:renderer.info.render.triangles,...motion});
        if(fraction===1)break;
        const now=await new Promise(r=>requestAnimationFrame(r));
        if(previous>now)previous=now;
        // A slow frame stretches the traversal instead of skipping a stretch of the authored path.
        const candidate=elapsed+Math.min(50,now-previous);
        const mark=marks[0]*rail.ms;
        elapsed=mark>elapsed&&mark<=candidate?marks.shift()*rail.ms:candidate;
        previous=now;
      }
      if(isClosed)return false;
      if(!await stream.travel(id))return false;
      activeRoom=id;camera=next;motion=null;
      nav.querySelectorAll("button").forEach(button=>button.setAttribute("aria-current",String(button.dataset.room===id)));
      paint();renderActions();
      navigationMs=performance.now()-began;
      status.textContent=views.get(id).label+" / "+mode+" budget";
      return true;
    } catch(error) {
      if(!isClosed && activeRoom===from) {
        camera=original;motion=null;
        try {
          if(stream.resources().room===rail.id)await stream.travel(from);
          status.textContent=error.message;
        } catch(restoreError) {
          status.textContent=error.message+" Could not release the staged route.";
          throw new AggregateError([error,restoreError],status.textContent);
        } finally {
          paint();renderActions();
        }
      } else if(!isClosed) status.textContent=error.message;
      throw error;
    } finally {
      for(const q of gpuQueries)gl.deleteQuery(q);
      motion=null;moveInProgress=false;
    }
  }

  for(const view of views.values()){
    const b=document.createElement("button");b.type="button";b.dataset.room=view.id;b.textContent=view.label;
    b.addEventListener("click",()=>move(view.id).catch(()=>{}));nav.append(b);
  }
  function hitControl(pixelX,pixelY){
    if(!camera)return;
    const pointer=new THREE.Vector2(pixelX/canvas.clientWidth*2-1,1-pixelY/canvas.clientHeight*2);
    const ray=new THREE.Raycaster();ray.setFromCamera(pointer,camera);
    const hit=ray.intersectObjects([...ready].map(p=>p.model),true).find(row=>{
      for(let o=row.object;o;o=o.parent)if(!o.visible)return false;
      return true;
    });
    for(let o=hit?.object;o;o=o.parent)if(o.userData.dwa_interact)return o.userData.dwa_id;
  }
  canvas.addEventListener("click",e=>{
    const b=canvas.getBoundingClientRect();
    const id=hitControl(e.clientX-b.left,e.clientY-b.top);
    if(id)step(id);
  });
  let clipFrame=0,lastClipStamp;
  function tickClips(stamp){
    if(isClosed)return;
    const advanced=clips.update(lastClipStamp===undefined?0:Math.min(.1,(stamp-lastClipStamp)/1000));
    lastClipStamp=stamp;
    if(advanced&&!motion)paint();
    clipFrame=requestAnimationFrame(tickClips);
  }
  function close(){
    if(isClosed)return;
    cancelAnimationFrame(clipFrame);
    isClosed=true;removeEventListener("resize",resize);const settled=stream.close();
    byteCache.clear();abortSignal.abort();
    void settled.then(()=>codec?.dispose?.());
    environment.dispose();lampRig.dispose();renderer.dispose();
  }
  function resize(){
    if(params.get("enforce")!=="off"){
      const memory=stream.resources().memory;
      resizeAllowance=Math.max(bufferBpp,Math.min(bufferAllowance,limits.bytes-
        Math.max(memory.totalBytes,memory.transitionBytes??0)+memory.fixed.backbuffer));
    }
    paint();
  }
  addEventListener("resize",resize);
  document.querySelectorAll("button[data-mode]").forEach(b=>b.hidden=true);
  nav.hidden=actions.hidden=false;
  canvas.addEventListener("webglcontextlost",e=>{
    e.preventDefault();status.textContent="WebGL context lost. Reopen this preview to restore rendering.";close();
  },{once:true});
  try { await travel(partition.initial); }
  catch(error) {if(isClosed)return;close();throw error;}
  if(isClosed)return;
  clipFrame=requestAnimationFrame(tickClips);
  window.dwaStream={
    animation:{
      controls:()=>clips.controls(), snapshot:()=>clips.snapshot(),
      play:(...args)=>{const out=clips.play(...args);paint();return out;},
      pause:(...args)=>{const out=clips.pause(...args);paint();return out;},
      seek:(...args)=>{const out=clips.seek(...args);paint();return out;}
    },
    rooms:()=>[...views.keys()],travel,move,step,choose:travel,
    cancelLoad:()=>{
      if(motion||!(moveInProgress||cutInProgress)||!stream.cancelPending())return false;
      status.textContent=views.get(activeRoom)?.label??"Loading cancelled.";
      return true;
    },
    state:()=>({room:activeRoom,motion:motion?{...motion}:null,
      values:Object.fromEntries(values),controls:[...activeControls().keys()]}),
    controlPixel:id=>{
      const c=activeControls().get(id);
      if(!c||!camera)return null;
      const candidates=[c.object.getWorldPosition(new THREE.Vector3())];
      c.object.traverse(o=>{
        if(!o.isMesh)return;
        o.geometry.computeBoundingBox();
        candidates.push(o.localToWorld(o.geometry.boundingBox.getCenter(new THREE.Vector3())));
      });
      for(const v of candidates){
        const p=v.project(camera);
        const point=[(p.x+1)*canvas.clientWidth/2,(1-p.y)*canvas.clientHeight/2];
        if(point[0]>=0&&point[0]<canvas.clientWidth&&point[1]>=0&&point[1]<canvas.clientHeight&&
          hitControl(...point)===id)return point;
      }
      return null;
    },
    frameResources:()=>({...stream.resources(),visibilityStats}),
    resources:()=>({...stream.resources(),materialAssets:materialAssets?.stats?.()??null,textureLeases:pool.stats(),transportCache:byteCache.stats(),firstFrameMs,navigationMs,visibilityStats,
      rendererTextureCount:renderer.info.memory.textures,rendererGeometryCount:renderer.info.memory.geometries,
      environmentStartupEstimate,environmentStartupDecodeBytes:startupProbe.decodeBytes,renderSize,samples,
      adaptiveResolution,resolutionDowngrades,
      textures:inspectTransferTextures(scene,THREE),
      probeLeases:probePool.stats(),pmremBytes:(environment.pmremBytes??0)+probePool.stats().bytes,
      batches:[...ready].reduce((n,p)=>n+(p.instances?.batches.length??0),0)}),
    sample: count=>sampleFrames(renderer,scene,camera,count),
    close,
  };
  addEventListener("pagehide",e=>{if(!e.persisted)window.dwaStream?.close();},{once:true});
}

async function sampleFrames(renderer,scene,camera,count=30) {
  const gl=renderer.getContext(), ext=gl.getExtension("EXT_disjoint_timer_query_webgl2");
  const stamp=[],submit=[],queries=[],gpu=[];
  for(let i=0;i<Math.max(1,Math.min(120,count))+6;i++){
    const t=await new Promise(r=>requestAnimationFrame(r));
    const q=ext&&i>=6&&i%4===0?gl.createQuery():null;
    if(q){gl.beginQuery(ext.TIME_ELAPSED_EXT,q);queries.push(q);}
    const s=performance.now();renderer.render(scene,camera);const ms=performance.now()-s;
    if(q)gl.endQuery(ext.TIME_ELAPSED_EXT);
    if(i>=6){stamp.push(t);submit.push(ms);}
  }
  for(let i=0;i<6&&queries.some(q=>!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE));i++)await new Promise(r=>requestAnimationFrame(r));
  for(const q of queries){
    if(!gl.getParameter(ext.GPU_DISJOINT_EXT)&&gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE))
      gpu.push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6);
    gl.deleteQuery(q);
  }
  const dbg=gl.getExtension("WEBGL_debug_renderer_info");
  return {raf:stamp.slice(1).map((t,i)=>t-stamp[i]),submit,gpu,
    renderer:dbg?gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),
    calls:renderer.info.render.calls,triangles:renderer.info.render.triangles};
}
