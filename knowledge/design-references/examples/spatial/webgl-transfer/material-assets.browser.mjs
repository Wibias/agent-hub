/** Real WebGL proof of cross-package decoded source leases; accepts the packaged fixture. */
import assert from "node:assert/strict";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {serve} from "./serve.mjs";

const [bundle,three,entry,chrome]=process.argv.slice(2);
if(!chrome)throw Error("Usage: node material-assets.browser.mjs BUNDLE THREE PLAYWRIGHT_ENTRY CHROME_EXE");
const {chromium}=await import(pathToFileURL(resolve(entry)));
const server=await serve({bundle,three});
const browser=await chromium.launch({executablePath:chrome,headless:true,
  args:["--use-gl=angle","--use-angle=d3d11"]});
try{
  const page=await browser.newPage();
  await page.route(new URL("/proof-material-assets",server.url).href,r=>r.fulfill({
    contentType:"text/html",body:`<!doctype html><meta charset="utf-8"><script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script>`,
  }));
  await page.goto(new URL("/proof-material-assets",server.url).href);
  const proof=await page.evaluate(async()=>{
    const [THREE,{GLTFLoader},{DRACOLoader},{KTX2Loader},{createMaterialAssetPool},{configureTransferLoader}]=await Promise.all([
      import("three"),import("three/addons/loaders/GLTFLoader.js"),import("three/addons/loaders/DRACOLoader.js"),
      import("three/addons/loaders/KTX2Loader.js"),import("/material-assets.mjs"),import("/transfer-loader.mjs"),
    ]);
    const renderer=new THREE.WebGLRenderer();
    const gl=renderer.getContext(), adapter=gl.getExtension("WEBGL_debug_renderer_info");
    const device=adapter&&gl.getParameter(adapter.UNMASKED_RENDERER_WEBGL);
    const loader=new GLTFLoader(),codec=configureTransferLoader(loader,renderer,{KTX2Loader,DRACOLoader,texture:"uastc",geometry:"draco",workers:1});
    const manifest=(await (await fetch("/data/lighting.json")).json()).partition;
    const baseUrl=new URL("/data/",location.href);
    const fetchAsset=async(url,signal)=>{
      const response=await fetch(url,{signal});
      if(!response.ok)throw Error("Material proof fetch failed "+response.status+" "+url);
      return response.arrayBuffer();
    };
    const pool=createMaterialAssetPool({THREE,fetchAsset,baseUrl,loadKtx2:codec.loadKtx2,assets:manifest.assets});
    const rooms=manifest.packages.filter(row=>row.materialAssets?.length).slice(0,2);
    function textures(gltf){
      const picks=new Set(),mats=new Set(),geometry=new Set();
      gltf.scene.traverse(o=>{
        if(o.geometry)geometry.add(o.geometry);
        for(const m of Array.isArray(o.material)?o.material:[o.material]){
          if(m)mats.add(m);
          for(const tex of Object.values(m??{}))if(tex?.isTexture)picks.add(tex);
        }
      });
      return {picks,managed:[...picks].filter(pool.isManaged),dispose(){
        const images=new Set();
        for(const t of picks){
          if(t.image?.close&&!pool.isManaged(t))images.add(t.image);
          t.dispose();
        }
        for(const i of images)i.close();
        for(const m of mats)m.dispose();
        for(const g of geometry)g.dispose();
      }};
    }
    const loads=[];
    async function acquire(row){
      const result=await pool.parse(loader,await fetchAsset(new URL(row.path,baseUrl)),undefined,row.materialAssets);
      const data=textures(result.gltf);
      loads.push(data);
      for(const t of data.managed)renderer.initTexture(t);
      return {lease:result,data,count:renderer.info.memory.textures};
    }
    let restricted=false;
    try{await pool.parse(loader,await fetchAsset(new URL(rooms[0].path,baseUrl)),undefined,[]);}
    catch(e){restricted=/undeclared/.test(e.message);}
    const a=await acquire(rooms[0]),b=await acquire(rooms[1]);
    const both=pool.stats();
    const sourceOverlap=[...new Set(a.data.managed.map(t=>t.source))]
      .filter(source=>b.data.managed.some(t=>t.source===source)).length;
    const compressed=b.data.managed.filter(t=>t.isCompressedTexture).map(t=>[t.format,t.mipmaps.length,t.colorSpace]);
    a.data.dispose();a.lease.release();
    const firstRelease={...pool.stats(),textures:renderer.info.memory.textures};
    b.data.dispose();b.lease.release();
    const lastRelease={...pool.stats(),textures:renderer.info.memory.textures};
    const c=await acquire(rooms[1]);
    const reloaded={...pool.stats(),textures:renderer.info.memory.textures};
    c.data.dispose();c.lease.release();codec.dispose();renderer.dispose();
    return {rooms:rooms.map(x=>x.id),device,restricted,both,sourceOverlap,gpuCounts:[a.count,b.count],compressed,
      firstRelease,lastRelease,reloaded};
  });
  assert.equal(proof.restricted,true);
  assert.ok(proof.sourceOverlap>=2);
  assert.equal(proof.both.loads,proof.both.entries);
  assert.equal(proof.gpuCounts[0],proof.gpuCounts[1]);
  assert.ok(proof.compressed.length>0);
  assert.equal(proof.firstRelease.entries,proof.both.entries);
  assert.equal(proof.lastRelease.entries,0);
  assert.equal(proof.lastRelease.textures,0);
  assert.equal(proof.reloaded.loads,proof.both.loads*2);
  console.log(JSON.stringify(proof,null,2));
}finally{await browser.close();await server.close();}
