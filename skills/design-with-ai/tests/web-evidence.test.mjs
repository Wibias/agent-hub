import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {deflateSync} from 'node:zlib';
import {snapshotRootedSource} from '../scripts/project-source-snapshot.mjs';
import {createWebCaptureRun,measureHitTargets,observeWebContext,settleWebFrame,installWebPerformanceProbe,readWebPerformance,collectScopedAxe,readChromiumAXSignals,probeWebBoundaries} from '../scripts/web-evidence.mjs';

function png(width,height){
 const crc=b=>{let c=0xffffffff;for(const byte of b){c^=byte;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;};
 const chunk=(type,data)=>{const head=Buffer.alloc(8),tail=Buffer.alloc(4);head.writeUInt32BE(data.length);head.write(type,4);tail.writeUInt32BE(crc(Buffer.concat([head.subarray(4),data])));return Buffer.concat([head,data,tail]);};
 const header=Buffer.alloc(13);header.writeUInt32BE(width);header.writeUInt32BE(height,4);header[8]=8;header[9]=2;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(Buffer.alloc((width*3+1)*height))),chunk('IEND',Buffer.alloc(0))]);
}
const observed={cssWidth:320,cssHeight:200,pixelRatio:2,locale:'de-DE',maxTouchPoints:1,pointer:'coarse',hover:false,reducedMotion:true,forcedColors:false,colorScheme:'dark',scrollX:0,scrollY:0,documentWidth:320,pathname:'/draw',userAgent:'test browser'};
const labels={platform:'web-chromium',theme:'dark',role:'host',input:'touch',dataKey:'fixture'};
const row={id:'ready-mobile',surfaceId:'/draw',state:'ready',viewport:'mobile',transition:false,captureContext:{...labels,width:640,height:400,pixelRatio:2,locale:'de-DE',motion:'reduced'}};
const inspect=async()=>({context:labels,assertion:'Observed ready state',details:{ready:true}});
function page({view=observed,image=png(640,400)}={}){
 return {evaluate:async()=>structuredClone(view),screenshot:async opts=>{assert.equal(opts.fullPage,false);assert.equal(opts.scale,'device');return image;}};
}
async function fixture(fn){
 const root=mkdtempSync(join(tmpdir(),'dwa-web-capture-'));
 try{const source=join(root,'source'),evidence=join(root,'evidence');mkdirSync(source);mkdirSync(evidence);writeFileSync(join(source,'index.html'),'<main>fixture</main>');
 const digest=snapshotRootedSource(source).sha256;
 const opts={projectRoot:source,evidenceRoot:evidence,runId:'capture',phase:'FINAL',rows:[row],command:'node fixture.mjs',environment:'test fixture'};
 await fn({source,evidence,digest,opts});
 }finally{rmSync(root,{recursive:true,force:true});}
}
test('capture writes an observed physical frame and compatible manifest, with actual source identity',()=>fixture(async f=>{
 const run=createWebCaptureRun(f.opts);
 await run.capture({stateId:row.id,page:page(),inspect});
 const manifest=run.finish();
 assert.deepEqual(manifest,{schemaVersion:1,captures:[{image:'capture/ready-mobile.png',runtime:'capture/ready-mobile.json',transitionFrames:[]}]});
 const r=JSON.parse(readFileSync(join(f.evidence,manifest.captures[0].runtime),'utf8'));
 assert.deepEqual(r.context,row.captureContext);assert.equal(r.sourceDigest,f.digest);assert.equal(r.result,'PASS');assert.equal(r.observed.cssWidth,320);assert.equal(r.details.ready,true);
 assert.throws(()=>createWebCaptureRun(f.opts),/EEXIST/);
 assert.throws(()=>run.finish(),/closed/);
}));
test('wrong physical dimensions, touch context, locale, or failed state assertion never publish a capture',()=>fixture(async f=>{
 const run=createWebCaptureRun(f.opts);
 await assert.rejects(run.capture({stateId:row.id,page:page({image:png(780,400)}),inspect}),/dimensions/i);
 await assert.rejects(run.capture({stateId:row.id,page:page({view:{...observed,maxTouchPoints:0}}),inspect}),/touch/i);
 await assert.rejects(run.capture({stateId:row.id,page:page({view:{...observed,locale:'en-US'}}),inspect}),/context/i);
 await assert.rejects(run.capture({stateId:row.id,page:page(),inspect:async()=>{throw Error('wrong state');}}),/wrong state/);
 assert.equal(existsSync(join(f.evidence,'capture','ready-mobile.png')),false);
 assert.throws(()=>run.finish(),/missing/i);
}));
test('BEFORE must bind the original fingerprint and a changed source cannot publish a manifest',()=>fixture(async f=>{
 assert.throws(()=>createWebCaptureRun({...f.opts,phase:'BEFORE'}),/baseline digest/i);
 assert.throws(()=>createWebCaptureRun({...f.opts,phase:'BEFORE',expectedSourceDigest:'0'.repeat(64)}),/source/i);
 const run=createWebCaptureRun({...f.opts,phase:'BEFORE',expectedSourceDigest:f.digest});
 await run.capture({stateId:row.id,page:page(),inspect});
 writeFileSync(join(f.source,'index.html'),'<main>changed</main>');
 assert.throws(()=>run.finish(),/source changed/i);
 assert.equal(existsSync(join(f.evidence,'capture','captures.json')),false);
}));
test('transition rows and unsafe state names are not silently treated as settled captures',()=>fixture(async f=>{
 assert.throws(()=>createWebCaptureRun({...f.opts,rows:[{...row,transition:true}]}),/transition/i);
 assert.throws(()=>createWebCaptureRun({...f.opts,rows:[{...row,id:'../escape'}]}),/state/i);
}));
test('scoped Axe retains incomplete results and uses the caller-installed provider',async()=>{
 const p={};let includes,tags;
 class Axe{constructor({page}){assert.equal(page,p)}include(scope){includes=scope;return this}withTags(values){tags=values;return this}async analyze(){return {violations:[],incomplete:[{id:'color-contrast'}],passes:[{id:'button-name'}]}}}
 const r=await collectScopedAxe(p,{scope:'main',AxeBuilder:Axe});
 assert.equal(includes,'main');assert.ok(tags.includes('wcag22aa'));assert.deepEqual(r.incomplete,[{id:'color-contrast'}]);assert.deepEqual(r.passes,['button-name']);
});
test('actual Chromium captures input/media, DPR geometry, overlap, decoded images and performance', {skip:!process.env.DWA_TEST_PLAYWRIGHT_ROOT},()=>fixture(async f=>{
 const {chromium}=await import(pathToFileURL(resolve(process.env.DWA_TEST_PLAYWRIGHT_ROOT,'index.mjs')).href);
 const browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'}),headless:true});
 try {
  const context=await browser.newContext({viewport:{width:320,height:200},deviceScaleFactor:2,hasTouch:true,locale:'de-DE',colorScheme:'dark',reducedMotion:'reduce'});
  const p=await context.newPage();
  await installWebPerformanceProbe(p);
  await p.goto('data:text/html,'+encodeURIComponent('<!doctype html><meta charset=utf-8><style>body{margin:0}button{position:absolute;width:26px;height:26px;left:8px;top:8px}#b{left:32px}</style><main><h1>Ready</h1><p aria-live=polite>Ready state</p><button id=a>A</button><button id=b>B</button><img id=img src="data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%271%27 height=%271%27/%3E"></main>'));
  await settleWebFrame(p,{ready:p.locator('h1'),images:['#img']});
  const v=await observeWebContext(p);assert.equal(v.cssWidth,320);assert.equal(v.pixelRatio,2);assert.ok(v.maxTouchPoints>0);assert.equal(v.reducedMotion,true);
  const hits=await measureHitTargets(p,'button');assert.equal(hits.targets.length,2);assert.equal(hits.overlaps.length,1);assert.equal(hits.overlaps[0].width,2);assert.equal(hits.undersized.length,0);
  await p.locator('#b').evaluate(el=>el.style.left='36px');
  assert.equal((await measureHitTargets(p,'button')).overlaps.length,0);
  const sweep=await probeWebBoundaries(p,{viewports:[{width:390,height:200},{width:320,height:200}],ready:p.locator('h1'),images:['#img'],targetSelector:'button'});
  assert.deepEqual(sweep.map(r=>r.view.cssWidth),[390,320]);assert.ok(sweep.every(r=>r.view.pixelRatio===2&&r.targets.overlaps.length===0));
  const perf=await readWebPerformance(p,{images:['#img']});assert.equal(perf.images[0].decoded,true);assert.ok(Number.isFinite(perf.observedAtMs));
  const ax=await readChromiumAXSignals(p,{nameContains:'Ready state'});assert.ok(ax.politeRegions>0);assert.ok(ax.matchedRoles.includes('StaticText'));
  const run=createWebCaptureRun(f.opts);
  await run.capture({stateId:row.id,page:p,inspect:async page=>{assert.equal(await page.locator('h1').innerText(),'Ready');assert.equal((await measureHitTargets(page,'button')).overlaps.length,0);return {context:labels,assertion:'Ready and non-overlapping targets observed',details:{targets:2}};}});
  assert.equal(run.finish().captures.length,1);
 }finally{await browser.close();}
}));
