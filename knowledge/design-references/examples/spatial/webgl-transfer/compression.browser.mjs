import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { serve } from "./serve.mjs";
import { partitionPath } from "./residency.mjs";
import { open, readFile } from "node:fs/promises";

const [bundle, three, playwright, executablePath, explicitPackage] = process.argv.slice(2);
if (!bundle || !three || !playwright) {
  throw new Error("Usage: node compression.browser.mjs COMPRESSED_BUNDLE THREE_DIR PLAYWRIGHT_ENTRY [CHROME_EXE] [PACKAGE_GLB]");
}
const manifest=await readFile(resolve(bundle,"lighting.json"),"utf8").then(JSON.parse,error=>{
  if(error.code==="ENOENT")return {};
  throw error;
});
const validPackage=path=>path==="scene.glb"||(partitionPath(path)&&path.endsWith(".glb"));
async function hasBothCodecs(path){
  if(!validPackage(path))return false;
  const file=await open(resolve(bundle,path),"r");
  try{
    const header=Buffer.alloc(20);
    const start=await file.read(header,0,20,0);
    const size=header.readUInt32LE(12);
    if(start.bytesRead!==20||header.toString("ascii",0,4)!=="glTF"||
       header.toString("ascii",16,20)!=="JSON"||size>(await file.stat()).size-20)return false;
    const json=Buffer.alloc(size);
    const document=await file.read(json,0,size,20);
    if(document.bytesRead!==size)return false;
    const required=JSON.parse(json.toString("utf8")).extensionsRequired??[];
    return required.includes("KHR_texture_basisu")&&required.includes("KHR_draco_mesh_compression");
  }finally{await file.close();}
}
let packageFile;
for(const path of explicitPackage?[explicitPackage]:manifest.partition?
    manifest.partition.packages.flatMap(p=>[p.path,p.mobilePath].filter(Boolean)):["scene.glb"]){
  if(await hasBothCodecs(path)){packageFile=path;break;}
}
if(!packageFile)throw Error("Choose an exported package with both required BasisU and Draco extensions");
const row=manifest.partition?.packages.find(p=>p.path===packageFile||p.mobilePath===packageFile);
const packageAssets=(row?.mobilePath===packageFile?row.mobileMaterialAssets:row?.materialAssets)??[];
const { chromium } = await import(pathToFileURL(resolve(playwright)).href);
const host = await serve({ bundle, three });
let browser;
try {
  browser = await chromium.launch({ executablePath, headless: true,
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await browser.newPage();
  const observed = [];
  page.on("response", response => observed.push([new URL(response.url()).pathname, response.status()]));
  await page.route(host.url + "compression-fixture", route => route.fulfill({ contentType: "text/html", body:
    '<!doctype html><script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script>' }));
  await page.goto(host.url + "compression-fixture");
  const proof = await page.evaluate(async ({packageFile,packageAssets,assets}) => {
    const THREE = await import("three");
    const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
    const { KTX2Loader } = await import("three/addons/loaders/KTX2Loader.js");
    const { DRACOLoader } = await import("three/addons/loaders/DRACOLoader.js");
    const transfer = await import("/transfer-loader.mjs");
    const renderer = new THREE.WebGLRenderer({ preserveDrawingBuffer: true });
    renderer.setSize(128, 128);
    const loader = new GLTFLoader();
    const context = transfer.configureTransferLoader(loader, renderer, {
      KTX2Loader, DRACOLoader, texture: true, geometry: true,
    });
    try {
      const baseUrl=new URL("/data/",location.href);
      const fetchAsset=async(url,signal)=>{
        const response=await fetch(url,{signal});
        if(!response.ok)throw Error("Unavailable proof asset");
        return response.arrayBuffer();
      };
      const path=new URL(packageFile,baseUrl);
      const bytes=await fetchAsset(path);
      let materialLease;
      if(packageAssets.length){
        const {createMaterialAssetPool}=await import("/material-assets.mjs");
        const pool=createMaterialAssetPool({THREE,fetchAsset,loadKtx2:context.loadKtx2,baseUrl,assets});
        materialLease=await pool.parse(loader,bytes,undefined,packageAssets);
      }
      const loaded = materialLease?.gltf??await loader.parseAsync(bytes,baseUrl.href);
      const scene = loaded.scene;
      scene.background = new THREE.Color(0);
      scene.add(new THREE.AmbientLight(0xffffff, 3));
      const camera = new THREE.PerspectiveCamera(45, 1, .1, 100);
      const bounds=new THREE.Box3().setFromObject(scene);
      const centerPoint=bounds.getCenter(new THREE.Vector3());
      camera.far=Math.max(100,bounds.getSize(new THREE.Vector3()).length()*8);
      camera.position.copy(centerPoint).add(new THREE.Vector3(0,0,Math.max(3, bounds.getBoundingSphere(new THREE.Sphere()).radius*3)));
      camera.lookAt(centerPoint);camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      const gl = renderer.getContext(), center = new Uint8Array(4);
      gl.readPixels(64, 64, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, center);
      const glError = gl.getError();
      const stats=transfer.inspectTransferTextures(scene,THREE);
      materialLease?.release();
      return { extensionNames: loaded.parser.json.extensionsRequired, triangles: renderer.info.render.triangles,
        stats, glError, center: Array.from(center) };
    } finally { context.dispose(); renderer.dispose(); }
  },{packageFile,assets:manifest.partition?.assets??[],packageAssets});
  assert.ok(proof.extensionNames.includes("KHR_texture_basisu"), proof);
  assert.ok(proof.extensionNames.includes("KHR_draco_mesh_compression"), proof);
  assert.ok(proof.triangles > 0 && proof.center.slice(0, 3).some(value => value > 20), proof);
  assert.equal(proof.glError, 0);
  assert.ok(proof.stats.compressedCount > 0, proof.stats);
  assert.ok(proof.stats.textures.some(t => t.slots.includes("map") && t.gpuCompressed && t.colorSpace === "srgb"), proof.stats);
  for (const asset of ["/three/examples/jsm/libs/basis/basis_transcoder.wasm",
    "/three/examples/jsm/libs/draco/gltf/draco_decoder.wasm"]) {
    assert.ok(observed.some(([path, status]) => path === asset && status === 200), observed);
  }
  console.log(JSON.stringify({ ...proof, decoderResponses: observed.filter(([path]) => path.endsWith(".wasm")) }, null, 2));
} finally {
  if (browser) await browser.close();
  await host.close();
}
