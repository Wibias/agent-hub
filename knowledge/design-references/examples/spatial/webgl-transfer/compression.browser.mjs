import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { serve } from "./serve.mjs";

const [bundle, three, playwright, executablePath] = process.argv.slice(2);
if (!bundle || !three || !playwright) {
  throw new Error("Usage: node compression.browser.mjs COMPRESSED_BUNDLE THREE_DIR PLAYWRIGHT_ENTRY [CHROME_EXE]");
}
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
  const proof = await page.evaluate(async () => {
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
      const loaded = await loader.loadAsync("/data/scene.glb");
      const scene = loaded.scene;
      scene.background = new THREE.Color(0);
      scene.add(new THREE.AmbientLight(0xffffff, 3));
      const camera = new THREE.PerspectiveCamera(45, 1, .1, 100);
      camera.position.z = 3;
      renderer.render(scene, camera);
      const gl = renderer.getContext(), center = new Uint8Array(4);
      gl.readPixels(64, 64, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, center);
      const glError = gl.getError();
      return { extensionNames: loaded.parser.json.extensionsRequired, triangles: renderer.info.render.triangles,
        stats: transfer.inspectTransferTextures(scene, THREE), glError, center: Array.from(center) };
    } finally { context.dispose(); renderer.dispose(); }
  });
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
