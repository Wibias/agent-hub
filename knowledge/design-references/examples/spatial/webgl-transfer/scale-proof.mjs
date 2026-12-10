/** Opt-in controlled measurement on two exports of the same source/camera. */
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { serve } from "./serve.mjs";

const [tiles, atlas, three, entry, chrome, evidence, backend = "gpu", extra, explicitOrder] = process.argv.slice(2);
const orderOnly=explicitOrder===undefined&&["forward","reverse"].includes(extra);
const order=orderOnly?extra:explicitOrder??"forward";
const webp=orderOnly?undefined:extra;
if (!evidence || !["gpu","software"].includes(backend) || !["forward","reverse"].includes(order)) throw new Error(
  "Usage: node scale-proof.mjs TILES ATLAS THREE_DIR PLAYWRIGHT_ENTRY CHROME_EXE NEW_EVIDENCE_DIR [gpu|software] [WEBP_BUNDLE] [forward|reverse]");
const {chromium} = await import(pathToFileURL(resolve(entry)).href);
await mkdir(evidence);
const configs = [
  ["tiles", tiles, "?batch=off&probes=global"],
  ["atlas", atlas, "?batch=off&probes=global"],
  ["instanced", atlas, "?probes=global"],
  ["local-probes", atlas, ""],
];
if (webp) configs.push(["webp", webp, ""]);
if (order==="reverse") configs.reverse();
function stats(values) {
  const x = values.slice().sort((a,b)=>a-b);
  const at = p => +(x[Math.floor(p*(x.length-1))]?.toFixed(2) ?? NaN);
  return x.length ? {n:x.length,p50:at(.5),p95:at(.95)} : null;
}
function compare(a,b) {
  assert.equal(a.length,b.length);
  let ae=0, above8=0, n=0;
  for(let i=0;i<a.length;i+=4) for(let j=0;j<3;j++){
    const d=Math.abs(a[i+j]-b[i+j]); ae+=d; above8+=Number(d>8); n++;
  }
  return {mae:ae/n, pctChannelSamplesDeltaGT8:100*above8/n};
}
const measurements = Object.create(null), pixels = {};
const browser=await chromium.launch({executablePath:chrome,headless:true,
  args:backend==="software"?["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]:["--use-gl=angle","--use-angle=d3d11"]});
try {
  for (const [profile,bundle,query] of configs) {
    const server=await serve({bundle,three});
    const context=await browser.newContext({viewport:{width:1120,height:900},deviceScaleFactor:1});
    try {
      const page=await context.newPage(), errors=[];
      page.on("pageerror", e=>errors.push(e.message));
      page.on("console", e=>{if(e.type()==="error") errors.push(e.text());});
      await page.route("**/favicon.ico", route=>route.fulfill({status:204}));
      await page.goto(server.url+query);
      await page.waitForFunction(()=>window.transferProof?.selected==="baked",null,{timeout:45000});
      const proof=await page.evaluate(()=>{
        const {controlPixel,...p}=window.transferProof;
        const payload=performance.getEntriesByType("resource").filter(r=>r.name.includes("/data/")&&!r.name.endsWith(".png"));
        return {...p,dataRequests:payload.length,dataBodyBytes:payload.reduce((n,r)=>n+r.encodedBodySize,0)};
      });
      const {raf,submit,gpu,renderer}=await page.evaluate(()=>window.sampleTransferFrames());
      measurements[profile]={...proof,renderer,frameIntervalMs:stats(raf),submissionMs:stats(submit),gpuElapsedMs:stats(gpu)};
      const canvas=page.locator("canvas");
      pixels[profile]=Buffer.from(await canvas.evaluate(el=>{
        const gl=el.getContext("webgl2"), data=new Uint8Array(el.width*el.height*4);
        gl.readPixels(0,0,el.width,el.height,gl.RGBA,gl.UNSIGNED_BYTE,data);
        let s="";for(let i=0;i<data.length;i+=8192)s+=String.fromCharCode(...data.subarray(i,i+8192));
        return btoa(s);
      }),"base64");
      await canvas.screenshot({path:resolve(evidence,profile+".png")});
      assert.ok(proof.calls > 0 && proof.triangles > 0);
      if (profile==="local-probes") {
        const point=await page.evaluate(()=>window.transferProof.controlPixel());
        const status=page.locator("#detent");
        await canvas.click({position:{x:point[0],y:point[1]}});
        assert.equal(await status.textContent(),"Index 2 of 3","Pointer must hit the articulated scene control");
        await page.locator("#rotate").focus();
        await page.keyboard.press("Enter");
        assert.equal(await status.textContent(),"Index 3 of 3","Keyboard must drive the same state");
        await canvas.screenshot({path:resolve(evidence,"index-3.png")});
        measurements.interaction={scenePointer:"Index 2 of 3",keyboard:"Index 3 of 3"};
      }
      assert.deepEqual(errors,[]);
    } finally { await context.close(); await server.close(); }
  }
  const colorDelta={atlasVsTiles:compare(pixels.tiles,pixels.atlas),instancedVsAtlas:compare(pixels.atlas,pixels.instanced),
    localVsGlobal:compare(pixels.instanced,pixels["local-probes"]),
    ...(webp && {webpVsOriginal:compare(pixels["local-probes"],pixels.webp)})};
  const json=JSON.stringify({backend,order,measurements,colorDelta},null,2)+"\n";
  await writeFile(resolve(evidence,"metrics.json"),json);
  console.log(json);
  assert.ok(measurements.atlas.lightmapTextures < measurements.tiles.lightmapTextures);
  assert.ok(measurements.instanced.calls < measurements.atlas.calls);
  assert.ok(colorDelta.atlasVsTiles.mae<2.5,"Atlasing should preserve the matched tile render");
  assert.ok(colorDelta.instancedVsAtlas.mae<1,"Inert instancing should not change the art");
} finally { await browser.close(); }
