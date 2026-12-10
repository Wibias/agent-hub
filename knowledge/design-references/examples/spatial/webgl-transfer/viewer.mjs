import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { EXRLoader } from "three/addons/loaders/EXRLoader.js";
import { RectAreaLightUniformsLib } from "three/addons/lights/RectAreaLightUniformsLib.js";
import { applyBakedLighting, configureRenderer, createWorkCamera,
  bindLiveShadows, installPracticalLights, installReflectionEnvironment } from "./lighting.mjs";

import { installZoneProbes, instanceStaticZones } from "./zones.mjs";

const params = new URLSearchParams(location.search);
const baseUrl = new URL("./data/", import.meta.url);
const canvas = document.querySelector("#shot"), still = document.querySelector("#image");
const status = document.querySelector("#status");
const controls = [...document.querySelectorAll("button[data-mode]")];
const report = { selected: null, calls: null, triangles: null, receivers: 0 };
try {
  const started = performance.now();
  const response = await fetch(new URL("lighting.json", baseUrl));
  if (!response.ok) throw new Error("Cannot load the transfer manifest.");
  const manifest = await response.json();
  if (manifest.partition) {
    await (await import("./stream-viewer.mjs")).startStreamView(manifest, started);
  } else {
  const referenceButton=controls.find(button=>button.dataset.mode==="reference");
  let referenceRequest=0;
  let referenceRequested=false;
  async function showReferenceFallback(){
    const request=++referenceRequest;
    referenceRequested=true;
    try {
      await still.decode();
      if(request!==referenceRequest)return;
      canvas.hidden=true;still.hidden=false;
      report.selected="reference";window.transferProof=report;
      controls.forEach(button=>button.setAttribute("aria-pressed",String(button===referenceButton)));
      status.textContent="Cycles reference, original geometry";
    } catch(error) {
      if(request!==referenceRequest)return;
      referenceRequested=false;
      fail(error);
    }
  }
  if(manifest.reference==="reference.png") {
    still.src=new URL(manifest.reference,baseUrl).href;
    referenceButton?.addEventListener("click",showReferenceFallback);
  }
  await new Promise(resolve => requestAnimationFrame(resolve));
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  configureRenderer(THREE, renderer, manifest);
  renderer.setPixelRatio(1);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#272b2e");
  const camera = createWorkCamera(THREE, manifest);
  const gltf = await new GLTFLoader().loadAsync(new URL(manifest.scene, baseUrl).href).catch(error=>{
    renderer.dispose();
    for(const button of controls)if(button!==referenceButton)button.disabled=true;
    throw error;
  });
  scene.add(gltf.scene);
  const exr = new EXRLoader(), loadTexture = url => exr.loadAsync(url);
  RectAreaLightUniformsLib.init();
  bindLiveShadows(gltf.scene);
  const hemi = new THREE.HemisphereLight("#d9e8ff", "#6e5346", 0.28);
  scene.add(hemi);
  const environment = await installReflectionEnvironment(THREE, renderer, scene, manifest, { baseUrl, loadTexture }).catch(error => {
    renderer.dispose();
    throw error;
  });
  let handle, lamps, zones, batches, interactionMode;
  const control = gltf.scene.getObjectsByProperty("isObject3D", true)
    .find(o => o.userData?.dwa_interact === true);
  let detent = 0;
  let axis, rest;
  if (control) {
    const direction = control.userData.dwa_turn_axis ?? [0,0,1];
    axis = new THREE.Vector3(direction[0], direction[2], -direction[1]).normalize();
    rest = control.quaternion.clone();
    document.querySelector("#interaction").hidden = false;
    document.querySelector("#detent").textContent = "Index 1 of 3";
    const step = () => {
      if (!interactionMode) return;
      detent = (detent + 1) % 3;
      control.quaternion.copy(rest).multiply(new THREE.Quaternion().setFromAxisAngle(axis, detent * .91));
      document.querySelector("#detent").textContent = "Index " + (detent + 1) + " of 3";
      paint();
    };
    document.querySelector("#rotate").addEventListener("click", step);
    canvas.addEventListener("click", e => {
      const r = canvas.getBoundingClientRect();
      const p = new THREE.Vector2((e.clientX-r.left)/r.width*2-1, 1-(e.clientY-r.top)/r.height*2);
      const ray = new THREE.Raycaster();
      ray.setFromCamera(p, camera);
      const pick = ray.intersectObject(gltf.scene, true).find(hit => {
        for (let o = hit.object; o; o = o.parent) if (!o.visible) return false;
        return true;
      });
      for (let o = pick?.object; o; o = o.parent) if (o === control) { step(); break; }
    });
    report.controlPixel = () => {
      const p = control.getWorldPosition(new THREE.Vector3()).project(camera);
      return [(p.x+1)*canvas.clientWidth/2, (1-p.y)*canvas.clientHeight/2];
    };
  }
  function payloadEstimate() {
    const arrays = new Set(), textures = new Set();
    gltf.scene.traverse(o => {
      if (!o.isMesh) return;
      for (const a of [...Object.values(o.geometry.attributes), o.geometry.index, o.instanceMatrix]) {
        if (a) arrays.add(a.isInterleavedBufferAttribute ? a.data.array : a.array);
      }
      for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
        for (const t of Object.values(mat)) if (t?.isTexture) textures.add(t);
      }
    });
    if (scene.environment) textures.add(scene.environment);
    let gpuTextureLevel0Estimate = 0, mipOverheadEstimate = 0;
    for (const t of textures) {
      if (t.isRenderTargetTexture || t.isPMREMTexture) continue; // measured separately by allocation dimensions
      const im = t.image;
      const bytes = im?.data?.byteLength ?? ((im?.width ?? 0) * (im?.height ?? 0) *
        (t.type === THREE.HalfFloatType ? 8 : t.type === THREE.FloatType ? 16 : 4));
      gpuTextureLevel0Estimate += bytes;
      if (t.generateMipmaps) mipOverheadEstimate += Math.floor(bytes / 3);
    }
    return {gpuTextureLevel0Estimate, mipOverheadEstimate,
      geometryArrayBytes:[...arrays].reduce((n,a)=>n+a.byteLength,0), uniqueMaterialTextures:textures.size};
  }
  function paint() {
    const width = Math.min(1150, canvas.parentElement.clientWidth - 40);
    renderer.setSize(width, Math.round(width / manifest.camera.aspect), false);
    renderer.render(scene, camera);
    report.calls = renderer.info.render.calls;
    report.triangles = renderer.info.render.triangles;
  }
  async function applyMode(mode) {
    interactionMode = mode !== "reference";
    document.querySelector("#rotate").disabled = !interactionMode;
    batches?.restore(); batches = null;
    zones?.dispose(); zones = null;
    handle?.dispose(); handle = null;
    canvas.hidden = mode === "reference";
    still.hidden = mode !== "reference";
    if (mode !== "reference") {
      lamps?.dispose();
      lamps = installPracticalLights(THREE, scene, manifest, { rectArea: true, mode });
      handle = await applyBakedLighting(THREE, gltf.scene, manifest, { baseUrl, loadTexture, mode });
      if (mode === "baked" && manifest.probes?.length && params.get("probes") !== "global") {
        zones = await installZoneProbes(THREE, renderer, gltf.scene, manifest, {baseUrl, loadTexture});
      }
      if (params.get("batch") !== "off") batches = instanceStaticZones(THREE, gltf.scene);
      paint();
    }
    controls.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.mode === mode)));
    report.selected = mode;
    report.readyMs ??= Math.round(performance.now()-started);
    window.transferProof=report;
    report.receivers = handle?.receivers ?? 0;
    report.lightmapTextures = handle?.lightmapTextures ?? 0;
    report.lightmapBytes = handle?.lightmapBytes ?? 0;
    report.batches = batches?.batches.length ?? 0;
    report.replaced = batches?.replaced ?? 0;
    report.rendererTextures = renderer.info.memory.textures;
    report.rendererGeometries = renderer.info.memory.geometries;
    Object.assign(report, payloadEstimate());
    report.reflectionPmremBytes = (environment.pmremBytes ?? 0) + (zones?.pmremBytes ?? 0);
    report.gpuTextureLevel0Estimate += report.reflectionPmremBytes;
    status.textContent = mode === "reference" ? "Cycles reference, original geometry"
      : (mode === "baked" ? report.receivers + " baked mesh receivers" : "Unbaked PBR")
        + " · " + report.calls + " draw calls";
  }
  async function pick(mode) {
    referenceRequest++;
    const previous=report.selected;
    if (previous === mode) return;
    for (const control of controls) control.disabled = true;
    try {
      if (mode === "reference") await still.decode();
      try { await applyMode(mode); }
      catch (error) {
        if (previous && previous !== mode) {
          try { await applyMode(previous); }
          catch (restoreError) { throw new AggregateError([error,restoreError],"Display change and restore both failed"); }
        }
        throw error;
      }
    } finally { for (const control of controls) control.disabled = control.dataset.mode === "reference" && !manifest.reference; }
  }
  referenceButton?.removeEventListener("click",showReferenceFallback);
  controls.forEach(btn => btn.addEventListener("click", () => pick(btn.dataset.mode).catch(fail)));
  addEventListener("resize", () => { if (!canvas.hidden && report.selected) paint(); });
  window.sampleTransferFrames = async (count = 90) => {
    const timestamps = [], submit = [];
    const gl = renderer.getContext();
    const ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
    const queries = [];
    for (let i=0; i<count+10; i++) {
      const stamp = await new Promise(resolve => requestAnimationFrame(resolve));
      const q = ext && i%10===0 ? gl.createQuery() : null;
      if (q) { gl.beginQuery(ext.TIME_ELAPSED_EXT, q); queries.push(q); }
      const start = performance.now();
      renderer.render(scene, camera);
      const end = performance.now();
      if (q) gl.endQuery(ext.TIME_ELAPSED_EXT);
      if (i >= 10) { timestamps.push(stamp); submit.push(end-start); }
    }
    const gpu = [];
    for (let i=0; ext && i<6 && queries.some(q => !gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE)); i++) {
      await new Promise(resolve => requestAnimationFrame(resolve));
    }
    for (const q of queries) {
      if (!gl.getParameter(ext.GPU_DISJOINT_EXT) && gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE)) {
        gpu.push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6);
      }
      gl.deleteQuery(q);
    }
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    return { raf:timestamps.slice(1).map((t,i)=>t-timestamps[i]), submit, gpu,
      renderer:info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) };
  };
  if(!referenceRequested)await pick("baked");
  }
} catch (error) { fail(error); }
function fail(error) { status.textContent = String(error); console.error(error); }
