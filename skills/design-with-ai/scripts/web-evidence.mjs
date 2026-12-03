// Reusable settled web-state observations for product-owned Playwright adapters.
// This module captures; it does not authorize implementation, review design,
// authenticate provenance, or replace assemble-state-evidence/run-iteration-gate.
import {execFileSync} from 'node:child_process';
import {lstatSync,mkdirSync,realpathSync,writeFileSync,rmSync} from 'node:fs';
import {isAbsolute,join,relative,resolve,sep} from 'node:path';
import {gitRoot,snapshotProjectSource,snapshotRootedSource} from './project-source-snapshot.mjs';
import {canonicalStringify,validCaptureContext} from './validate-design-decision.mjs';
import {pngDimensions} from './concept-png.mjs';

const demand=(ok,message)=>{if(!ok)throw Error(message);};
const text=v=>typeof v==='string'&&v.trim().length>0;
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const safeName=v=>typeof v==='string'&&/^[A-Za-z0-9_-][A-Za-z0-9_.-]{0,95}$/.test(v)&&!v.endsWith('.')&&!/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(v);
const same=(a,b)=>canonicalStringify(a)===canonicalStringify(b);
const pathEqual=(a,b)=>process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b;
const inside=(root,path)=>{const rel=relative(root,path);return rel!=='..'&&!rel.startsWith('..'+sep)&&!isAbsolute(rel);};
const MAX_FILE=16*1024*1024,MAX_TOTAL=256*1024*1024;

export async function observeWebContext(page){
 return page.evaluate(()=>({
  cssWidth:innerWidth,cssHeight:innerHeight,pixelRatio:devicePixelRatio,
  locale:navigator.language,maxTouchPoints:navigator.maxTouchPoints,
  pointer:matchMedia('(pointer: coarse)').matches?'coarse':matchMedia('(pointer: fine)').matches?'fine':'none',
  hover:matchMedia('(hover: hover)').matches,
  reducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches,
  forcedColors:matchMedia('(forced-colors: active)').matches,
  colorScheme:matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light',
  scrollX,scrollY,documentWidth:document.documentElement.scrollWidth,
  pathname:['http:','https:'].includes(location.protocol)?location.pathname:null,userAgent:navigator.userAgent,
 }));
}

// Readiness is an explicit product locator; no global network-idle guess.
export async function settleWebFrame(page,{ready,images=[],timeoutMs=15000}={}){
 demand(ready&&typeof ready.waitFor==='function','Explicit product readiness locator required');
 demand(Array.isArray(images)&&images.length<=32&&images.every(text),'Invalid image selector list');
 demand(Number.isInteger(timeoutMs)&&timeoutMs>0&&timeoutMs<=120000,'Invalid settling timeout');
 await ready.waitFor({state:'visible',timeout:timeoutMs});
 await page.evaluate(async({images,timeoutMs})=>{
  let timer;
  try{
   await Promise.race([
    (async()=>{
     await document.fonts.ready;
     for(const selector of images){
      const nodes=[...document.querySelectorAll(selector)];
      if(!nodes.length||nodes.length>128||nodes.some(n=>!(n instanceof HTMLImageElement)))throw Error('Missing or invalid image: '+selector);
      await Promise.all(nodes.map(async n=>{await n.decode();if(!n.complete||!n.naturalWidth)throw Error('Image did not decode: '+selector);}));
     }
     await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    })(),
    new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Web frame did not settle')),timeoutMs);}),
   ]);
  }finally{clearTimeout(timer);}
 },{images,timeoutMs});
}

// CSS geometry only: overlap is not an occlusion or full accessibility verdict.
export async function measureHitTargets(page,selector,{minimumCssPx=24,maxTargets=200}={}){
 demand(text(selector)&&Number.isFinite(minimumCssPx)&&minimumCssPx>0&&Number.isInteger(maxTargets)&&maxTargets>0&&maxTargets<=500,'Invalid hit-target probe');
 return page.evaluate(({selector,minimumCssPx,maxTargets})=>{
  const nodes=[...document.querySelectorAll(selector)];
  if(!nodes.length||nodes.length>maxTargets)throw Error('Missing or excessive hit targets: '+selector);
  const targets=nodes.map((node,index)=>{
   const r=node.getBoundingClientRect(),s=getComputedStyle(node);
   const visible=r.width>0&&r.height>0&&s.display!=='none'&&s.visibility==='visible'&&Number(s.opacity)>0&&(!node.checkVisibility||node.checkVisibility({opacityProperty:true,visibilityProperty:true}));
   return {index,x:r.x,y:r.y,width:r.width,height:r.height,visible,
    inViewport:visible&&r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight};
  });
  const overlaps=[],undersized=[],hidden=[];
  for(const a of targets){
   if(!a.visible){hidden.push(a.index);continue;}
   if(a.width<minimumCssPx||a.height<minimumCssPx)undersized.push(a.index);
   for(const b of targets.slice(a.index+1)){
    if(!b.visible)continue;
    const width=Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x);
    const height=Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y);
    if(width>0&&height>0)overlaps.push({a:a.index,b:b.index,width,height});
   }
  }
  return {minimumCssPx,cssWidth:innerWidth,cssHeight:innerHeight,pixelRatio:devicePixelRatio,documentWidth:document.documentElement.scrollWidth,targets,overlaps,undersized,hidden};
 },{selector,minimumCssPx,maxTargets});
}

// Install before navigation. Missing API, missing timings and truncation
// remain explicit; dev-stack measurements are not production benchmarks.
export async function installWebPerformanceProbe(page){
 await page.addInitScript(()=>{
  const key=Symbol.for('design-with-ai.web-performance');
  if(globalThis[key])return;
  const data={supported:false,longTasks:[],dropped:0};
  globalThis[key]=data;
  try{
   performance.setResourceTimingBufferSize(2048);
   if(!globalThis.PerformanceObserver?.supportedEntryTypes?.includes('longtask'))return;
   const observer=new PerformanceObserver(list=>{
    for(const entry of list.getEntries()){
     if(data.longTasks.length>=256){data.dropped++;continue;}
     data.longTasks.push({startTime:entry.startTime,duration:entry.duration});
    }
   });
   observer.observe({type:'longtask',buffered:true});data.supported=true;
  }catch{data.supported=false;}
 });
}

export async function readWebPerformance(page,{images=[]}={}){
 demand(Array.isArray(images)&&images.length<=32&&images.every(text),'Invalid resource probe selectors');
 return page.evaluate(selectors=>{
  const data=globalThis[Symbol.for('design-with-ai.web-performance')];
  const images=[];
  for(const selector of selectors){
   const nodes=[...document.querySelectorAll(selector)];
   if(!nodes.length||nodes.length>128||nodes.some(n=>!(n instanceof HTMLImageElement)))throw Error('Missing or invalid image: '+selector);
   for(const [index,image] of nodes.entries()){
    const entry=performance.getEntriesByName(image.currentSrc).filter(e=>e.entryType==='resource').at(-1);
    images.push({selector,index,decoded:image.complete&&image.naturalWidth>0,naturalWidth:image.naturalWidth,naturalHeight:image.naturalHeight,
     timing:entry?{durationMs:entry.duration,encodedBytes:entry.encodedBodySize,decodedBytes:entry.decodedBodySize,transferBytes:entry.transferSize}:null});
   }
  }
  return {observedAtMs:performance.now(),longTasks:data?{supported:data.supported,samples:data.longTasks,dropped:data.dropped}:null,images};
 },images);
}

// Sweep the product's exact breakpoints in one existing browser context.
// No preset sizes or automatic PASS: the adapter must assess every row.
export async function probeWebBoundaries(page,{viewports,ready,images=[],targetSelector,minimumCssPx=24,timeoutMs=15000}){
 demand(Array.isArray(viewports)&&viewports.length>0&&viewports.length<=32&&viewports.every(v=>Number.isInteger(v?.width)&&Number.isInteger(v?.height)&&v.width>0&&v.height>0&&v.width*v.height<=16*1024*1024),'Invalid breakpoint viewports');
 demand(new Set(viewports.map(v=>v.width+'x'+v.height)).size===viewports.length,'Duplicate breakpoint viewport');
 const observations=[];
 for(const {width,height} of viewports){
  await page.setViewportSize({width,height});
  await settleWebFrame(page,{ready,images,timeoutMs});
  const view=await observeWebContext(page);
  demand(view.cssWidth===width&&view.cssHeight===height,'Observed CSS viewport differs from requested breakpoint');
  const targets=await measureHitTargets(page,targetSelector,{minimumCssPx});
  const resources=await readWebPerformance(page,{images});
  observations.push({view,targets,resources});
 }
 return observations;
}

// Product supplies its installed AxeBuilder; no duplicate browser dependencies.
// Preserve incomplete checks instead of treating "zero violations" as full PASS.
export async function collectScopedAxe(page,{scope,AxeBuilder}){
 demand(text(scope)&&typeof AxeBuilder==='function','Explicit Axe scope and product AxeBuilder required');
 const tags=['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa'];
 const report=await new AxeBuilder({page}).include(scope).withTags(tags).analyze();
 demand(Array.isArray(report?.violations)&&Array.isArray(report.incomplete)&&Array.isArray(report.passes),'Invalid Axe report');
 return {scope,tags,violations:report.violations,incomplete:report.incomplete,passes:report.passes.map(({id})=>id)};
}

// Inspect a real Chromium accessibility tree, but never claim screen-reader
// speech from tree signals. Report roles/counts, not an entire page text dump.
export async function readChromiumAXSignals(page,{nameContains}){
 demand(text(nameContains)&&nameContains.length<=512,'Explicit observed accessible name fragment required');
 const context=page.context();
 demand(context.browser()?.browserType().name()==='chromium','Accessibility tree signal probe requires Chromium');
 const session=await context.newCDPSession(page);
 try{
  const {nodes}=await session.send('Accessibility.getFullAXTree');
  demand(Array.isArray(nodes)&&nodes.length<=20000,'AX tree exceeds bounded probe; use a scoped product test');
  const visible=nodes.filter(n=>!n.ignored);
  const roles=visible.filter(n=>String(n.name?.value??'').includes(nameContains)).map(n=>n.role?.value??'unknown');
  return {scope:'page',politeRegions:visible.filter(n=>n.properties?.some(p=>p.name==='live'&&p.value?.value==='polite')).length,matchedRoles:roles,focusedNodes:visible.filter(n=>n.properties?.some(p=>p.name==='focused'&&p.value?.value===true)).length};
 }finally{await session.detach();}
}

function sourceIdentity(projectRoot){
 const project=resolve(projectRoot),git=gitRoot(project);
 demand(!git||pathEqual(git,realpathSync.native(project)),'Use complete Git project root');
 const readHead=()=>git?execFileSync('git',['-C',project,'rev-parse','HEAD'],{encoding:'utf8',timeout:15000,windowsHide:true}).trim():null;
 const snapshot=()=>{
  const head=readHead(),result=git?snapshotProjectSource(project):snapshotRootedSource(project);
  demand(readHead()===head,'Git HEAD changed during source snapshot');
  return {...result,head};
 };
 return {project,git,snapshot};
}

function validateInspection(value,view){
 const labels=['platform','theme','role','input','dataKey'];
 demand(object(value)&&object(value.context)&&Object.keys(value.context).length===labels.length&&labels.every(k=>text(value.context[k]))&&text(value.assertion),'Product adapter must observe identity labels and execute a state assertion');
 demand(value.details===undefined||object(value.details),'Invalid product assertion details');
 if(/\btouch\b/i.test(value.context.input))demand(view.maxTouchPoints>0,'Expected touch input context was not observed');
 return value;
}

// Use a fresh run directory per phase/repair. Product adapters provide actual
// interaction and semantic assertions; this helper provides measured context,
// exact PNG dimensions, source identity, exclusive writes and a manifest fragment.
export function createWebCaptureRun({projectRoot,evidenceRoot,runId,phase,rows,expectedSourceDigest,command,environment,baselineKind}){
 demand(text(projectRoot)&&text(evidenceRoot)&&safeName(runId)&&['BEFORE','FINAL'].includes(phase)&&text(command)&&text(environment),'Invalid web capture run');
 demand(phase!=='BEFORE'||hex(expectedSourceDigest),'BEFORE requires the original frozen baseline digest');
 demand(expectedSourceDigest===undefined||hex(expectedSourceDigest),'Invalid expected source digest');
 demand(baselineKind===undefined||(phase==='BEFORE'&&['MATCHED','ADJACENT'].includes(baselineKind)),'Invalid baseline kind');
 demand(Array.isArray(rows)&&rows.length>0&&rows.length<=128,'Invalid state rows');
 const byId=new Map(),names=new Set();
 for(const row of rows){
  demand(object(row)&&safeName(row.id)&&!names.has(row.id.toLowerCase())&&['surfaceId','state','viewport'].every(k=>text(row[k]))&&validCaptureContext(row.captureContext),'Invalid or duplicate state row');
  demand(row.transition===false,'Transition rows require actual ordered frame sampling, not settled captures');
  demand(['reduced','normal'].includes(row.captureContext.motion),'Web capture motion label must be reduced or normal');
  names.add(row.id.toLowerCase());byId.set(row.id,structuredClone(row));
 }
 const source=sourceIdentity(projectRoot),start=source.snapshot();
 demand(!expectedSourceDigest||expectedSourceDigest===start.sha256,'Source digest differs from the frozen baseline/current source; do not relabel replayed captures');
 const root=resolve(evidenceRoot);
 demand(lstatSync(root).isDirectory()&&!lstatSync(root).isSymbolicLink(),'Invalid evidence root');
 const realRoot=realpathSync.native(root),realProject=realpathSync.native(source.project),runDir=join(realRoot,runId);
 if(inside(realProject,runDir)){
  const rel=relative(realProject,runDir).split(sep).join('/');
  let allowed=rel.startsWith('.design-with-ai/');
  if(!allowed&&source.git){
   try{execFileSync('git',['-C',source.project,'check-ignore','-q','--',rel+'/'],{timeout:15000,windowsHide:true});allowed=true;}catch{}
  }
  demand(allowed,'Use external or established project-ignored evidence storage');
 }
 mkdirSync(runDir);
 const captures=[],seen=new Set();let active=false,closed=false,total=0;
 const ensureDir=()=>demand(lstatSync(runDir).isDirectory()&&!lstatSync(runDir).isSymbolicLink()&&pathEqual(realpathSync.native(runDir),runDir),'Capture directory identity changed');
 async function capture({stateId,page,inspect}){
  demand(!closed&&!active,'Capture run closed or already active');
  const row=byId.get(stateId);
  demand(row&&!seen.has(stateId)&&typeof inspect==='function','Unknown/duplicate capture state or missing product adapter');
  active=true;
  try{
   const before=await observeWebContext(page),first=validateInspection(await inspect(page),before);
   const image=await page.screenshot({type:'png',fullPage:false,scale:'device'});
   demand(Buffer.isBuffer(image)&&image.length>0&&image.length<=MAX_FILE,'Invalid or oversized screenshot');
   const dims=pngDimensions(image);
   demand(dims.width===row.captureContext.width&&dims.height===row.captureContext.height,'PNG dimensions differ from frozen state: '+stateId);
   demand(Math.abs(dims.width-before.cssWidth*before.pixelRatio)<=1&&Math.abs(dims.height-before.cssHeight*before.pixelRatio)<=1,'PNG dimensions differ from observed viewport/DPR');
   const after=await observeWebContext(page),last=validateInspection(await inspect(page),after);
   demand(same(before,after)&&same(first.context,last.context),'Browser context changed during capture');
   const context={...last.context,width:dims.width,height:dims.height,pixelRatio:after.pixelRatio,locale:after.locale,motion:after.reducedMotion?'reduced':'normal'};
   demand(validCaptureContext(context)&&same(context,row.captureContext),'Observed capture context differs from frozen state: '+stateId);
   const report={stateId,phase,surfaceId:row.surfaceId,state:row.state,viewport:row.viewport,context,sourceDigest:start.sha256,sourceHead:start.head,command,environment,assertion:last.assertion,result:'PASS',observed:after,details:last.details??{},...(baselineKind?{baselineKind}:{})};
   const bytes=Buffer.from(JSON.stringify(report,null,2)+'\n');
   demand(bytes.length<=MAX_FILE&&total+image.length+bytes.length<=MAX_TOTAL,'Capture evidence budget exceeded');
   ensureDir();
   const png=join(runDir,stateId+'.png'),json=join(runDir,stateId+'.json');
   writeFileSync(png,image,{flag:'wx'});
   try{writeFileSync(json,bytes,{flag:'wx'});}catch(error){rmSync(png,{force:true});throw error;}
   total+=image.length+bytes.length;seen.add(stateId);
   const entry={image:runId+'/'+stateId+'.png',runtime:runId+'/'+stateId+'.json',transitionFrames:[]};
   captures.push(entry);return structuredClone(entry);
  }finally{active=false;}
 }
 function finish(){
  demand(!closed&&!active,'Capture run closed or already active');
  demand(seen.size===byId.size,'Missing requested state captures');
  demand(source.snapshot().sha256===start.sha256,'Product source changed during capture; manifest not published');
  ensureDir();
  const manifest={schemaVersion:1,captures:structuredClone(captures)},path=join(runDir,'captures.json');
  writeFileSync(path,JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
  try{demand(source.snapshot().sha256===start.sha256,'Product source changed during capture; manifest not published');}
  catch(error){rmSync(path,{force:true});throw error;}
  closed=true;return manifest;
 }
 return {sourceDigest:start.sha256,sourceHead:start.head,capture,finish};
}
