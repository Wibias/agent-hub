/** Live RAF-driven camera traversal proof. Uses an actual Chromium WebGL context. */
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { serve } from "./serve.mjs";

const [bundle, three, entry, chrome, evidence] = process.argv.slice(2);
if (!evidence) throw Error("Usage: node rail-proof.mjs BUNDLE THREE PLAYWRIGHT_ENTRY CHROME_EXE NEW_EVIDENCE_DIR");
await mkdir(evidence,{recursive:false});
const {chromium}=await import(pathToFileURL(resolve(entry)).href);
const server=await serve({bundle,three});
const browser=await chromium.launch({executablePath:chrome,headless:true,args:["--use-gl=angle","--use-angle=d3d11"]});
const report={runs:[],wddmScope:"GPU-process counters include Chrome, driver/context and presentation; not scene-only allocation."};
let gpuPid;
async function wddm() {
  if(process.platform!=="win32"||process.env.DWA_RAIL_WDDM!=="1")return null;
  try {
    if(!gpuPid){
      const session=await browser.newBrowserCDPSession();
      try {gpuPid=(await session.send("SystemInfo.getProcessInfo")).processInfo.find(row=>row.type.toLowerCase()==="gpu")?.id;}
      finally {await session.detach();}
    }
    if(!Number.isSafeInteger(gpuPid)||gpuPid<1)return null;
    const cmd="$rows=Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUProcessMemory | Where-Object Name -Like 'pid_"+gpuPid+"_*'; @($rows|Select-Object DedicatedUsage,SharedUsage)|ConvertTo-Json -Compress";
    const {stdout}=await promisify(execFile)("powershell.exe",["-NoProfile","-NonInteractive","-Command",cmd],
      {timeout:8_000,windowsHide:true});
    const rows=[JSON.parse(stdout)].flat();
    if(!rows.length)return null;
    return {gpuPid,dedicatedBytes:rows.reduce((n,r)=>n+(r.DedicatedUsage??0),0),
      sharedBytes:rows.reduce((n,r)=>n+(r.SharedUsage??0),0)};
  } catch{return null;}
}
try {
  for(const [label,config] of Object.entries({
    desktop:{budget:"desktop","budget-mib":"128"},
    full:{budget:"desktop",all:"1","budget-mib":"128"},
    small:{budget:"mobile","budget-mib":"72"},
    "small-hi-detail":{budget:"mobile","budget-mib":"72",lod:"off"},
    pressure:{budget:"mobile","budget-mib":"40"},
  })) {
    const context=await browser.newContext({viewport:config.budget==="mobile"?{width:390,height:844}:{width:1150,height:920}});
    try {
      const page=await context.newPage(), faults=[];
      page.on("pageerror",error=>faults.push(error.message));
      page.on("console",msg=>{if(msg.type()==="error")faults.push(msg.location().url+" "+msg.text());});
      const cdp=await context.newCDPSession(page);
      if(config.budget==="mobile") {
        await cdp.send("Network.enable");
        await cdp.send("Network.emulateNetworkConditions",{offline:false,latency:65,downloadThroughput:2_500_000,uploadThroughput:2_500_000});
      }
      await page.goto(server.url+"?"+new URLSearchParams(config));
      try {await page.waitForFunction(()=>window.dwaStream,undefined,{timeout:30_000});}
      catch(e){throw Error(label+" startup: "+(await page.locator("#status").textContent())+" / "+faults.join("; "),{cause:e});}
      await page.evaluate(()=>window.dwaStream.travel("plate-lab"));
      const button=page.locator("[data-control=filter-wheel]");
      await button.focus();
      await page.keyboard.press("Enter");
      const run={label,initial:await page.evaluate(()=>window.dwaStream.resources()),measuredBefore:await wddm(),moves:[],faults};
      report.runs.push(run);
      const canvas=page.locator("#shot");
      await canvas.screenshot({path:resolve(evidence,label+"-before.png")});
      let repetitions=label==="pressure"?1:label==="full"||label==="small-hi-detail"?2:4;
      for(let iteration=0;iteration<repetitions;iteration++) {
        const to=iteration%2===0?"instrument-bay":"plate-lab";
        const result=await page.evaluate(async({to,iteration})=>{
          const api=window.dwaStream,canvas=document.querySelector("#shot"), old=api.state();
          const frames=[], images=[], checks=[], checkpoints=[0,.18,.38,.55,.72,.90,1];
          const during=()=>{
            const id="filter-wheel";
            const pixel=api.controlPixel(id);
            if(!pixel)return null;
            const rect=canvas.getBoundingClientRect();
            const p=new MouseEvent("click",{bubbles:true,clientX:rect.left+pixel[0],clientY:rect.top+pixel[1]});
            return {dispatch:()=>canvas.dispatchEvent(p),before:api.state().values[id]};
          };
          let last=0, clicked=false, error=null, code=null, moved=false;
          try {
            moved=await api.move(to,{checkpoints:iteration<2?checkpoints:[],onFrame(frame){
              const {memory,...r}=api.frameResources();
              const now=performance.now();
              frames.push({...frame,intervalMs:last?now-last:0,active:r.active,pending:r.pending,
                lod:r.visibilityStats,estimate:memory?.totalBytes??null});
              last=now;
              if(!clicked&&iteration===3&&frame.fraction>.04&&frame.fraction<.97) {
                const c=during();
                if(c){c.dispatch();checks.push([c.before,api.state().values["filter-wheel"]]);clicked=true;}
              }
              if(iteration<2&&checkpoints.length&&frame.fraction>=checkpoints[0]){
                images.push({checkpoint:checkpoints.shift(),fraction:frame.fraction,png:canvas.toDataURL("image/png")});
              }
            }});
          } catch(e){error=e.message;code=e.code??null;}
          return {moved,error,code,old,end:api.state(),frames,images,checks,resources:api.resources()};
        },{to,iteration});
        for (const {checkpoint,png} of result.images) {
          await writeFile(resolve(evidence,label+"-"+iteration+"-"+checkpoint+".png"),Buffer.from(png.split(",")[1],"base64"));
        }
        result.images=result.images.map(({checkpoint,fraction})=>({checkpoint,fraction}));
        run.moves.push(result);
        assert.equal(result.end.values["filter-wheel"],result.checks.at(-1)?.[1]??result.old.values["filter-wheel"]);
        if (label==="pressure") {
          assert.equal(result.moved,false);
          assert.equal(result.frames.length,0);
          assert.equal(result.end.room,result.old.room);
          assert.equal(result.code,"DWA_STREAM_BUDGET");
          await button.focus();
          await page.keyboard.press("Enter");
          const current=await page.evaluate(()=>window.dwaStream.state());
          assert.equal(current.values["filter-wheel"],(result.old.values["filter-wheel"]+1)%3);
        } else {
          assert.equal(result.moved,true,result.error??label);
          assert.equal(result.end.room,to);
          assert.ok(result.frames.length>35);
          assert.ok(result.frames.at(-1).fraction===1);
          assert.ok(result.frames.every(frame=>!frame.pending.some(id=>frame.active.includes(id))));
          assert.ok(result.frames.every(frame=>JSON.stringify(frame.active)===JSON.stringify(result.frames[0].active)));
          if (iteration===3)assert.ok(result.checks.some(([before,after])=>after===(before+1)%3),"Expected a live ray click during motion");
        }
      }
      run.gpu=await page.evaluate(()=>window.dwaStream.sample(28));
      run.measuredAfter=await wddm();
      if(label==="desktop"){
        run.otherPassage=await page.evaluate(async()=>{
          const api=window.dwaStream,canvas=document.querySelector("#shot"),frames=[];
          await api.travel("chart-hall");
          let image;
          const moved=await api.move("specimen",{checkpoints:[.62],onFrame(frame){
            frames.push(frame);
            if(!image&&frame.fraction>=.62)image=canvas.toDataURL("image/png");
          }});
          return {moved,frames,image,state:api.state(),resources:api.resources()};
        });
        assert.ok(run.otherPassage.moved&&run.otherPassage.frames.length>35);
        assert.equal(run.otherPassage.state.room,"specimen");
        await writeFile(resolve(evidence,"desktop-chart-specimen.png"),
          Buffer.from(run.otherPassage.image.split(",")[1],"base64"));
        delete run.otherPassage.image;
      }
      assert.deepEqual(faults,[]);
      console.log(label,run.moves.map(m=>[m.end.room,m.frames.length,m.code,m.checks.length]));
    } finally {await context.close();}
  }
} finally {
  await writeFile(resolve(evidence,"rails.json"),JSON.stringify(report,null,2));
  await browser.close();await server.close();
}
