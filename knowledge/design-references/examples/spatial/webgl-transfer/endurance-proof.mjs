/** Hardware-backed desktop endurance and reduced quality profile, with one controlled load cancellation. */
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs, promisify } from "node:util";
import { serve } from "./serve.mjs";

const {positionals,values} = parseArgs({allowPositionals:true,options:{
  profile:{type:"string",default:"desktop"}, seconds:{type:"string",default:"480"},
  "budget-mib":{type:"string"}, wddm:{type:"boolean"}, latency:{type:"string",default:"0"}
}});
const [bundle,three,playwright,chrome,evidence]=positionals;
const seconds=Number(values.seconds), latency=Number(values.latency), small=values.profile==="mobile";
assert.ok(positionals.length===5&&["desktop","mobile"].includes(values.profile)&&
  Number.isFinite(seconds)&&seconds>=15&&seconds<=3600&&Number.isFinite(latency)&&latency>=0,
  "Usage: node endurance-proof.mjs BUNDLE THREE PLAYWRIGHT_ENTRY CHROME_EXE NEW_DIR [--profile desktop|mobile] [--seconds 480] [--budget-mib 256] [--wddm] [--latency 65]");
const {chromium}=await import(pathToFileURL(resolve(playwright)).href);
await mkdir(evidence,{recursive:false});
let server,browser,session,gpuPid;
const report={mode:small?"desktop-hardware-mobile-profile":"physical-desktop",loops:[],errors:[],
  caveat:"WDDM is the whole Chrome GPU process. The small desktop profile is not a physical mobile run.",
  seconds,started:new Date().toISOString()};
const save=()=>writeFile(resolve(evidence,"endurance.json"),JSON.stringify(report,null,2));
async function monitor(){
  if(!values.wddm||process.platform!=="win32")return null;
  try{
    if(!gpuPid){
      const cdp=await browser.newBrowserCDPSession();
      try{gpuPid=(await cdp.send("SystemInfo.getProcessInfo")).processInfo.find(row=>row.type.toLowerCase()==="gpu")?.id;}
      finally{await cdp.detach();}
    }
    if(!Number.isSafeInteger(gpuPid)||gpuPid<1)return null;
    const cmd="$rows=Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUProcessMemory | Where-Object Name -Like 'pid_"+gpuPid+"_*'; @($rows|Select-Object DedicatedUsage,SharedUsage)|ConvertTo-Json -Compress";
    const {stdout}=await promisify(execFile)("powershell.exe",["-NoProfile","-NonInteractive","-Command",cmd],
      {timeout:8_000,windowsHide:true});
    const rows=[JSON.parse(stdout)].flat();
    return {gpuPid,dedicatedBytes:rows.reduce((n,r)=>n+(r.DedicatedUsage??0),0),
      sharedBytes:rows.reduce((n,r)=>n+(r.SharedUsage??0),0)};
  }catch{return null;}
}
try{
  server=await serve({bundle,three});
  const url=new URL(server.url);
  url.searchParams.set("budget",values.profile);
  if(values["budget-mib"])url.searchParams.set("budget-mib",values["budget-mib"]);
  url.searchParams.set("cache","on");
  url.searchParams.set("prefetch","off");
  browser=await chromium.launch({executablePath:chrome,headless:true,
    args:["--use-gl=angle","--use-angle=d3d11"]});
  const context=await browser.newContext({viewport:small?{width:390,height:844}:{width:1150,height:920},hasTouch:small});
  const page=await context.newPage();
  if(latency){
    session=await context.newCDPSession(page);
    await session.send("Network.enable");
    await session.send("Network.emulateNetworkConditions",{offline:false,latency,downloadThroughput:2_500_000,uploadThroughput:2_500_000});
  }
  page.on("pageerror",error=>report.errors.push(error.message));
  page.on("console",msg=>{
    if(msg.type()==="error"&&!/net::ERR_ABORTED.*|Failed to load resource: net::ERR_ABORTED/.test(msg.text()))
      report.errors.push(msg.location().url+" "+msg.text());
  });
  page.on("crash",()=>report.errors.push("Tab crashed"));
  const began=performance.now();
  await page.goto(url.href,{waitUntil:"domcontentloaded",timeout:60_000});
  try {await page.waitForFunction(()=>window.dwaStream,undefined,{timeout:60_000});}
  catch(error){throw Error("Preview startup: "+await page.locator("#status").textContent()+" / "+report.errors.join("; "),{cause:error});}
  report.coldStartMs=performance.now()-began;
  const e=fn=>page.evaluate(fn);
  const local=(fn,arg)=>page.evaluate(fn,arg);
  async function tapWheel() {
    await page.locator("#shot").scrollIntoViewIfNeeded();
    const before=(await e(()=>window.dwaStream.state())).values["filter-wheel"]??0;
    const pixel=await e(()=>{const a=window.dwaStream.controlPixel("filter-wheel");if(!a)return null;
      const r=document.querySelector("#shot").getBoundingClientRect();return [r.left+a[0],r.top+a[1]];});
    assert.ok(pixel,"No visible/touchable wheel");
    if(small)await page.touchscreen.tap(...pixel);else await page.mouse.click(...pixel);
    await page.waitForFunction(n=>window.dwaStream.state().values["filter-wheel"]===n,(before+1)%3,{timeout:5000});
  }
  const compactResources=r=>({active:r.active,pending:r.pending,qualities:r.qualities,
    memory:r.memory,materialAssets:r.materialAssets,probeLeases:r.probeLeases,
    textureLeases:r.textureLeases,textures:r.rendererTextureCount,geometry:r.rendererGeometryCount});
  const getResources=async()=>compactResources(await e(()=>window.dwaStream.resources()));
  const sample=()=>e(()=>window.dwaStream.sample(23));
  const move=to=>local(async id=>{
    const stamps=[],cpu=[],gpu=[];let calls=0,triangles=0,waiting;
    const t0=performance.now(),ok=await window.dwaStream.move(id,{measureGPU:true,onFrame:f=>{
      stamps.push(performance.now());cpu.push(f.frameMs);gpu.push(...f.gpuMs);
      calls=Math.max(calls,f.calls);triangles=Math.max(triangles,f.triangles);waiting=f.waitingMs;
    }});
    return {ok,waiting,elapsed:performance.now()-t0,calls,triangles,cpu,gpu,
      interval:stamps.slice(1).map((t,i)=>t-stamps[i])};
  },to);
  if((await e(()=>window.dwaStream.state())).room!=="plate-lab")assert.equal((await move("plate-lab")).ok,true);
  await page.locator("#shot").screenshot({path:resolve(evidence,"plate-cold.png")});
  report.gpu=await sample();report.deviceBefore=await monitor();
  const formats=await e(()=>window.dwaStream.resources().textures.textures);
  report.compressed=formats.filter(t=>t.gpuCompressed);
  report.layout=await e(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,
    minNavHit:Math.min(...[...document.querySelectorAll("#stream-nav button")].map(b=>b.getBoundingClientRect().height)),
    canvasWidth:document.querySelector("#shot").clientWidth}));
  assert.ok(report.layout.scrollWidth<=report.layout.width+1&&report.layout.minNavHit>=44,"Viewport overflow or small nav targets");
  await tapWheel();
  const accessible=page.locator("[data-control=filter-wheel]");
  const keyBefore=(await e(()=>window.dwaStream.state())).values["filter-wheel"];
  await accessible.focus();await page.keyboard.press("Enter");
  assert.equal((await e(()=>window.dwaStream.state())).values["filter-wheel"],(keyBefore+1)%3);

  // Stall the actual Chart Hall GLB request, withdraw it, then retry with the ordinary loader.
  let notified,unblock, timer;
  const issued=new Promise(ok=>{notified=ok;});
  const hold=new Promise(ok=>{unblock=ok;});
  const pattern=/\/data\/scene-chart-hall(?:-mobile)?\.glb$/;
  const gate=async route=>{notified(route.request().url());await hold;await route.continue().catch(()=>{});};
  await page.route(pattern,gate);
  const navigation=e(()=>window.dwaStream.travel("chart-hall"));
  navigation.catch(()=>{});
  try {
    const heldUrl=await Promise.race([issued,new Promise((_,no)=>{timer=setTimeout(()=>no(Error("No cancellable GLB request")),15000);})]);
    assert.equal(await e(()=>window.dwaStream.cancelLoad()),true);
    unblock();
    assert.equal(await navigation,false);
    assert.equal((await e(()=>window.dwaStream.state())).room,"plate-lab");
    report.interruption={path:new URL(heldUrl).pathname,beforeRetry:await getResources()};
  } finally {clearTimeout(timer);unblock();await page.unroute(pattern,gate);}
  assert.equal((await move("chart-hall")).ok,true);
  assert.equal((await move("plate-lab")).ok,true);
  report.interruption.recovered=await getResources();

  const clock=performance.now();
  for(let round=0;round<2||performance.now()-clock<seconds*1000;round++){
    await tapWheel();
    const clip=(await e(()=>window.dwaStream.animation.controls())).find(x=>x.packageId==="plate-lab");
    assert.ok(clip,"Expected exported Plate Lab clip");
    await local(c=>window.dwaStream.animation.play(c.packageId,c.name,{loop:false,restart:true}),clip);
    await page.waitForFunction(c=>window.dwaStream.animation.snapshot().find(x=>x.packageId===c.packageId&&x.name===c.name)?.phase>.08,clip,{timeout:5000});
    const animationBefore=await local(c=>{const a=window.dwaStream.animation;
      a.seek(c.packageId,c.name,.38);a.pause(c.packageId,c.name);
      return a.snapshot().find(x=>x.packageId===c.packageId&&x.name===c.name);
    },clip);
    const outgoing=await move("instrument-bay");
    assert.ok(outgoing.ok&&outgoing.cpu.length>4,"Expected actual continuous traversal");
    if(round===0)await page.locator("#shot").screenshot({path:resolve(evidence,"instrument-bay.png")});
    const away=await getResources(), stateAway=await e(()=>window.dwaStream.state());
    const same=(await e(()=>window.dwaStream.animation.snapshot())).find(x=>x.packageId===clip.packageId&&x.name===clip.name);
    assert.equal(same.phase,animationBefore.phase,"Phase changed in unloaded package");
    assert.equal(same.mounted,false,"Endurance route must actually evict Clip package");
    const incoming=await move("plate-lab");
    assert.ok(incoming.ok&&incoming.cpu.length>4,"Expected actual return traversal");
    const animationAfter=(await e(()=>window.dwaStream.animation.snapshot())).find(x=>x.packageId===clip.packageId&&x.name===clip.name);
    assert.deepEqual(animationAfter,animationBefore,"Authoring state changed during residency change");
    assert.deepEqual((await e(()=>window.dwaStream.state())).values,stateAway.values);
    const returned=await getResources();
    const entry={round,elapsed:performance.now()-clock,outgoing,incoming,away,returned,animationBefore,animationAfter};
    if(round%4===0)entry.device=await monitor();
    report.loops.push(entry);
    if(round%2===0)await save();
  }
  await page.locator("#shot").screenshot({path:resolve(evidence,"plate-warm.png")});
  report.finalGpu=await sample();
  report.finalDevice=await monitor();
  report.finalResources=await getResources();
  report.released=await e(()=>{const a=window.dwaStream;a.close();return {
    shared:a.resources().materialAssets,
    resident:a.resources().resident, pending:a.resources().pending,
    probes:a.resources().probeLeases.entries,lightmaps:a.resources().textureLeases.entries
  };});
  assert.equal(report.released.resident.length,0);
  assert.equal(report.released.pending.length,0);
  assert.equal(report.released.probes,0);
  assert.equal(report.released.lightmaps,0);
  if(report.released.shared)assert.equal(report.released.shared.entries,0);
  assert.deepEqual(report.errors,[]);
  report.pass=true;
}catch(error){
  report.pass=false;report.error=error.message;
  throw error;
}finally{
  await browser?.close();
  await server?.close();
  await save();
}
