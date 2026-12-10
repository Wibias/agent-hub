/** A/B of the existing color-pass visibility path under continuous, matched camera rails. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {serve} from "./serve.mjs";

const [bundle,three,playwright,chrome,evidence]=process.argv.slice(2);
assert.ok(evidence,"Usage: node occlusion-proof.mjs BUNDLE THREE PLAYWRIGHT CHROME NEW_EVIDENCE_DIRECTORY");
const {chromium}=await import(pathToFileURL(resolve(playwright)).href);
const meta=JSON.parse(await readFile(resolve(bundle,"lighting.json"),"utf8"));
assert.ok(meta.partition?.rails?.length,"The benchmark requires authored camera rails");
await mkdir(evidence,{recursive:false});
const preview=await serve({bundle,three});
let browser;
const report={method:"WebGL Chromium, same asset bytes, camera checkpoints and product state; explicit CPU and GPU frame samples",runs:[]};
try{
  browser=await chromium.launch({executablePath:chrome,headless:true,
    args:["--use-gl=angle","--use-angle=d3d11"]});
  // Reverse the order for the second lap to account for warm caches and workload drift.
  const order=[["off","flat","hierarchy"],["hierarchy","flat","off"]];
  for(const [lap,modes] of order.entries())for(const mode of modes){
    const context=await browser.newContext({viewport:{width:1150,height:920},deviceScaleFactor:1});
    try{
      const page=await context.newPage(),errors=[];
      page.on("pageerror",error=>errors.push(error.message));
      page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
      await page.goto(preview.url+"?"+new URLSearchParams({"budget":"desktop","budget-mib":"640",
        "occlusion":mode,"prefetch":"off"}));
      try{await page.waitForFunction(()=>window.dwaStream,undefined,{timeout:60_000});}
      catch(e){throw Error("Preview did not start: "+await page.locator("#status").textContent()+" "+errors.join("; "),{cause:e});}
      const run={mode,lap,rails:[],poses:[],captures:{},stationary:{},errors};
      report.runs.push(run);
      async function saveImage(key, png) {
        const bytes=Buffer.from(png.split(",")[1],"base64");
        run.captures[key]=createHash("sha256").update(bytes).digest("hex");
        if(lap===0)await writeFile(resolve(evidence,mode+"-"+key+".png"),bytes);
      }
      for(const rail of meta.partition.rails){
        assert.equal(await page.evaluate(a=>window.dwaStream.travel(a),rail.from),true);
        for(const [from,to] of [[rail.from,rail.to],[rail.to,rail.from]]){
          const result=await page.evaluate(async({to,capture})=>{
            const api=window.dwaStream, frames=[],snapshots=[];
            const marks=capture?[0,.17,.36,.53,.73,.92,1]:[];
            const before=api.state();
            const moved=await api.move(to,{measureGPU:true,checkpoints:marks,onFrame(frame){
              const {visibilityStats}=api.frameResources();
              frames.push({fraction:frame.fraction,cpuMs:frame.frameMs,gpuMs:frame.gpuMs,
                calls:frame.calls,triangles:frame.triangles,...visibilityStats});
              if(marks.length&&frame.fraction>=marks[0]-1e-8){
                snapshots.push({mark:marks.shift(),position:frame.position,orientation:frame.quaternion,
                  png:document.querySelector("#shot").toDataURL("image/png")});
              }
            }});
            return {moved,frames,snapshots,before,after:api.state()};
          },{to,capture:lap===0});
          assert.ok(result.moved&&result.frames.length>35);
          assert.equal(result.after.room,to);
          assert.deepEqual(result.after.values,result.before.values);
          for(const image of result.snapshots){
            assert.ok(image.position.every(Number.isFinite));
            await saveImage(from+"-to-"+to+"-"+image.mark,image.png);
            delete image.png;
          }
          run.rails.push({from,to,...result});
        }
      }
      await page.evaluate(()=>window.dwaStream.travel("chart-hall"));
      run.stationary.chart=await page.evaluate(()=>window.dwaStream.sample(68));
      await page.evaluate(()=>window.dwaStream.travel("instrument-bay"));
      const shutter=(await page.evaluate(()=>window.dwaStream.animation.controls()))
        .find(item=>item.name==="Survey shutter traverse");
      assert.ok(shutter,"The exported fixture must contain the shutter clip");
      for(const [name,phase] of [["closed",0],["opening",.21],["open",.5],["return",.71],["reclosed",1]]){
        const pose=await page.evaluate(({clip,phase})=>{
          const api=window.dwaStream;
          api.animation.pause(clip.packageId,clip.name);
          const state=api.animation.seek(clip.packageId,clip.name,clip.duration*phase);
          return {state,visibility:api.frameResources().visibilityStats,png:document.querySelector("#shot").toDataURL("image/png")};
        },{clip:shutter,phase});
        if(lap===0)await saveImage("shutter-"+name,pose.png);
        delete pose.png;run.poses.push({name,phase,...pose});
        if(name==="closed"||name==="open")
          run.stationary["shutter-"+name]=await page.evaluate(()=>window.dwaStream.sample(68));
      }
      if(lap===0){
        const moving=await page.evaluate(async clip=>{
          const api=window.dwaStream, marks=[0,.17,.36,.53,.73,.92,1], snapshots=[];
          api.animation.pause(clip.packageId,clip.name);
          const moved=await api.move("plate-lab",{checkpoints:marks,onFrame(frame){
            // Repeat exactly the same deform-free authoring pose across modes.
            const state=api.animation.seek(clip.packageId,clip.name,clip.duration*frame.fraction);
            if(marks.length&&frame.fraction>=marks[0]-1e-8){
              snapshots.push({mark:marks.shift(),phase:state.phase,visibility:api.frameResources().visibilityStats,
                png:document.querySelector("#shot").toDataURL("image/png")});
            }
          }});
          return {moved,snapshots};
        },shutter);
        assert.equal(moving.moved,true);
        for(const row of moving.snapshots){await saveImage("moving-shutter-"+row.mark,row.png);delete row.png;}
        run.movingShutter=moving.snapshots;
      }else await page.evaluate(()=>window.dwaStream.travel("plate-lab"));
      const before=(await page.evaluate(()=>window.dwaStream.state())).values["filter-wheel"]??0;
      const pixel=await page.evaluate(()=>{const a=window.dwaStream.controlPixel("filter-wheel");
        if(!a)return null;const r=document.querySelector("#shot").getBoundingClientRect();return [r.left+a[0],r.top+a[1]];});
      assert.ok(pixel,"Production control must remain ray-pickable");
      await page.mouse.click(...pixel);
      assert.equal((await page.evaluate(()=>window.dwaStream.state())).values["filter-wheel"],(before+1)%3);
      run.controlVerified=true;
      run.adapter=(await page.evaluate(()=>window.dwaStream.sample(6))).renderer;
      assert.deepEqual(errors,[]);
      console.log(mode,lap,run.rails.map(x=>Math.max(...x.frames.map(f=>f.occluded))));
    } finally {await context.close();}
  }
} finally {
  await writeFile(resolve(evidence,"occlusion.json"),JSON.stringify(report,null,2));
  await browser?.close();
  await preview.close();
}
