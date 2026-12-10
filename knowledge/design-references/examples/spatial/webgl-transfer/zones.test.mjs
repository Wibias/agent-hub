import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { test } from "node:test";
import { createZoneProbeMaterial, installZoneProbes, instanceStaticZones } from "./zones.mjs";

const packagePath = process.env.THREE_PACKAGE_DIR;
if (!packagePath) throw new Error("Set THREE_PACKAGE_DIR to the installed Three.js package directory.");
const THREE = await import(pathToFileURL(resolve(packagePath, "build/three.module.js")));

test("zones preserve geometry, bounds, shadows, transforms and scene restoration", () => {
  const scene = new THREE.Scene();
  const zone = new THREE.Group();
  zone.name = "west"; zone.userData.dwa_batch_zone = true;
  zone.position.set(1, 2, 3); zone.rotation.y = Math.PI / 3;
  const otherZone = zone.clone();
  otherZone.name = "east";
  scene.add(zone, otherZone);
  const geo = new THREE.BoxGeometry(1, 2, 3), mat = new THREE.MeshStandardMaterial();
  function prop(name, x, parent = zone, material = mat, geometry = geo) {
    const node = new THREE.Mesh(geometry, material);
    node.name = name;
    node.userData.dwa_instance = true;
    node.castShadow = true; node.receiveShadow = true; node.layers.enable(2);
    node.position.x = x; parent.add(node);
    return node;
  }
  const ordinary = prop("not opted in", 1); ordinary.userData.dwa_instance = false;
  const one = prop("one", 0), two = prop("two", 2);
  const semantic = prop("semantic target", 6); semantic.userData.dwa_semantic = true;
  const three = prop("three", 4);
  const animated = prop("animated", 1);
  const sub = new THREE.Group(); sub.userData.dwa_role = "dynamic"; zone.add(sub);
  const dynamic = prop("dynamic", 2, sub);
  const mirrored = prop("mirrored", 3); mirrored.scale.x = -1;
  const transparent = prop("transparent", 1, zone, new THREE.MeshStandardMaterial({ transparent: true }));
  const shadeFlagsDiffer = prop("special shadows", 1); shadeFlagsDiffer.castShadow = false;
  const meshDataDiffers = prop("not identical geometry", 1, zone, mat, geo.clone());
  const fourth = prop("separate east group", 5, otherZone);
  const originalOrder = [...zone.children];
  scene.updateMatrixWorld(true);
  const transforms = [one, two, three].map(o => o.matrixWorld.clone());
  const done = instanceStaticZones(THREE, scene, { animatedObjects: new Set([animated]) });
  assert.equal(done.replaced, 3);
  const [instanced] = done.batches;
  assert.equal(instanced.count, 3);
  assert.equal(instanced.parent, zone);
  assert.equal(instanced.geometry, geo);
  assert.equal(instanced.material, mat);
  assert.equal(instanced.layers.mask, one.layers.mask);
  assert.equal(instanced.castShadow, true);
  assert.equal(instanced.receiveShadow, true);
  assert.ok(instanced.boundingSphere.radius > 3);
  assert.deepEqual(instanced.boundingBox.min.toArray().map(n => Math.round(n * 10) / 10), [-.5, -1, -1.5]);
  transforms.forEach((world, i) => {
    const got = new THREE.Matrix4();
    instanced.getMatrixAt(i, got);
    got.premultiply(zone.matrixWorld);
    assert.ok(got.elements.every((n, k) => Math.abs(n - world.elements[k]) < 1e-6));
  });
  for (const untouched of [ordinary, semantic, animated, dynamic, mirrored, transparent, shadeFlagsDiffer,
    meshDataDiffers, fourth]) assert.ok(untouched.parent, untouched.name);
  done.restore(); done.restore();
  assert.deepEqual(zone.children, originalOrder);
});

test("local PMREM box modifies specular lookup and composes with the prior shader adapter", () => {
  const source = new THREE.MeshPhysicalMaterial();
  const texture = new THREE.Texture();
  texture.isPMREMTexture = true;
  source.onBeforeCompile = shader => { shader.fragmentShader += "\n// existing lightmap adapter"; };
  source.customProgramCacheKey = () => "custom-lightmap";
  const box = { min: [-1, -2, -3], max: [1, 2, 3], capture: [0, .1, -.1] };
  const material = createZoneProbeMaterial(THREE, source, { texture, box, intensity: .72 });
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader,
    fragmentShader: THREE.ShaderLib.physical.fragmentShader };
  material.onBeforeCompile(shader);
  assert.equal(material.envMap, texture);
  assert.equal(material.envMapIntensity, .72);
  assert.equal(source.envMap, null);
  assert.notEqual(material.customProgramCacheKey(), source.customProgramCacheKey());
  assert.match(shader.vertexShader, /dwaProbeWorld = worldPosition.xyz/);
  assert.match(shader.fragmentShader, /existing lightmap adapter/);
  assert.match(shader.fragmentShader, /envMapRotation \* dwaProjectReflection\( reflectVec, dwaProbeMinimum, dwaProbeMaximum, dwaProbeCapture \)/);
  assert.match(shader.fragmentShader, /envMapRotation \* worldNormal/);
  assert.deepEqual(shader.uniforms.dwaProbeCapture.value.toArray(), box.capture);
  assert.throws(() => createZoneProbeMaterial(THREE, source, { texture, box: { ...box, capture: [0, 0, 8] } }),
    /capture point/);
  const plain = createZoneProbeMaterial(THREE, source, { texture });
  assert.equal(plain.customProgramCacheKey(), source.customProgramCacheKey());
});

test("real WebGL: local PMREM projections and transitions, plus pixel-stable instancing",
  { skip: !process.env.PLAYWRIGHT_ENTRY || !process.env.CHROME_EXE }, async context => {
    const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_ENTRY).href);
    const browser = await chromium.launch({ executablePath: process.env.CHROME_EXE, headless: true,
      args: process.env.DWA_PROBE_GPU === "1" ? ["--use-gl=angle", "--use-angle=d3d11"] : ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
    try {
      const page = await browser.newPage();
      const shaderErrors = [];
      page.on("pageerror", error => shaderErrors.push(String(error)));
      page.on("console", event => { if (event.type() === "error") shaderErrors.push(event.text()); });
      await page.route("https://zones.test/**", async route => {
        const path = new URL(route.request().url()).pathname;
        if (path === "/") {
          await route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Local probe proof</title>" });
        } else if (["/zones.mjs","/lighting.mjs"].includes(path)) {
          await route.fulfill({ contentType: "text/javascript", body: await readFile(fileURLToPath(new URL("." + path, import.meta.url))) });
        } else if (["/three.module.js", "/three.core.js"].includes(path)) {
          await route.fulfill({ contentType: "text/javascript", body: await readFile(resolve(packagePath, "build", basename(path))) });
        } else await route.fulfill({ status: 404 });
      });
      await page.goto("https://zones.test/");
      const result = await page.evaluate(async () => {
        const T = await import("/three.module.js");
        const { installZoneProbes, instanceStaticZones } = await import("/zones.mjs");
        const renderer = new T.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
        renderer.setSize(230, 160);
        const scene = new T.Scene();
        const zone = new T.Group(); zone.userData = { dwa_zone: "work", dwa_batch_zone: true }; scene.add(zone);
        const camera = new T.PerspectiveCamera(42, 230 / 160, .1, 50);
        camera.position.set(6, 3, 5); camera.lookAt(1, 0, 0);
        const geometry = new T.SphereGeometry(.55, 24, 16);
        const material = new T.MeshStandardMaterial({ metalness: 1, roughness: .12 });
        for (let i = 0; i < 3; i++) {
          const mesh = new T.Mesh(geometry, material); mesh.userData.dwa_instance = true;
          mesh.position.set(i * 1.22, 0, 0); zone.add(mesh);
        }
        const globalObject = new T.Mesh(geometry, material);
        globalObject.position.set(0, -1.5, 0); scene.add(globalObject);
        let loads = 0;
        function load() {
          loads++;
          const data = new Float32Array(64 * 32 * 4);
          for (let y = 0; y < 32; y++) for (let x = 0; x < 64; x++) {
            const palette = x < 25 ? [2, .08, .045] : y < 10 ? [.08, .35, 1.8] : [.06, 1, .18];
            data.set([...palette, 1], (y * 64 + x) * 4);
          }
          const t = new T.DataTexture(data, 64, 32, T.RGBAFormat, T.FloatType);
          t.needsUpdate = true;
          return t;
        }
        const local = { zone: "work", position: [1, 0, 0], path: "probe-work.exr" };
        const options = { baseUrl: location.href, loadTexture: load };
        let probes = await installZoneProbes(T, renderer, scene, { probes: [local] }, options);
        renderer.render(scene, camera);
        const unprojected = renderer.domElement.toDataURL();
        probes.dispose();
        probes = await installZoneProbes(T, renderer, scene, { probes: [{ ...local, halfExtents: [2, 1.5, 2] }] }, options);
        renderer.render(scene, camera);
        const projected = renderer.domElement.toDataURL(), before = renderer.info.render.calls;
        const frame = () => {
          const gl=renderer.getContext(), pixels=new Uint8Array(230*160*4);
          gl.readPixels(0,0,230,160,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
          return pixels;
        };
        const beforeFrame = frame();
        const shared = zone.children.every(mesh => mesh.material === zone.children[0].material);
        const globalUnchanged = globalObject.material === material;
        const instances = instanceStaticZones(T, scene);
        renderer.render(scene, camera);
        const afterFrame=frame(), after = renderer.info.render.calls;
        let delta=0, largeDelta=0;
        for(let i=0;i<beforeFrame.length;i++){
          const diff=Math.abs(beforeFrame[i]-afterFrame[i]);delta+=diff;
          if(diff>4)largeDelta++;
        }
        const instancingError={mae:delta/beforeFrame.length,largePixels:largeDelta};
        instances.restore();
        probes.dispose();
        const restore = zone.children.every(mesh => mesh.material === material);
        const transitionScene = new T.Scene();
        const transitionCamera = new T.OrthographicCamera(-2, 2, 1, -1, .1, 10);
        transitionCamera.position.z = 3;
        const mirror = new T.MeshStandardMaterial({ metalness: 1, roughness: .15 });
        const surface = new T.PlaneGeometry(2, 2);
        const west = new T.Mesh(surface, mirror), east = new T.Mesh(surface, mirror);
        west.position.x = -1; west.userData.dwa_zone = "west"; transitionScene.add(west);
        east.position.x = 1; east.userData.dwa_zone = "east"; transitionScene.add(east);
        let transitionLoads = 0;
        const colored = url => {
          transitionLoads++;
          const color = url.endsWith("west.exr") ? [1.4, .009, .009, 1] : [.009, .009, 1.4, 1];
          const data = new Float32Array(128 * 64 * 4);
          for (let i = 0; i < data.length; i += 4) data.set(color, i);
          const tex = new T.DataTexture(data, 128, 64, T.RGBAFormat, T.FloatType);
          tex.needsUpdate = true;
          return tex;
        };
        const room = {
          probes: [
            { zone: "west", path: "probe-west.exr", position: [-1, 0, 0], halfExtents: [1.5, 1, 1] },
            { zone: "east", path: "probe-east.exr", position: [1, 0, 0], halfExtents: [1.5, 1, 1] },
          ],
          probeTransitions: [{ from: "west", to: "east", axis: "x", min: -.5, max: .5 }],
        };
        const sourceCache = new Map(), probesOptions = { baseUrl: location.href, loadTexture: colored, sourceCache };
        const installed = await installZoneProbes(T, renderer, transitionScene, room, probesOptions);
        renderer.render(transitionScene, transitionCamera);
        function pixel(x) {
          const gl = renderer.getContext(), rgba = new Uint8Array(4);
          gl.readPixels(x, 80, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
          return [rgba[0], rgba[2]];
        }
        const ramp = [25, 100, 114, 115, 129, 210].map(pixel);
        installed.dispose();
        const cached = await installZoneProbes(T, renderer, transitionScene, room, probesOptions);
        cached.dispose();
        for (const texture of sourceCache.values()) texture.dispose();
        east.removeFromParent();
        const fallback = await installZoneProbes(T, renderer, transitionScene, room, {
          baseUrl: location.href, loadTexture(url) {
            if (url.endsWith("east.exr")) throw new Error("Missing optional secondary capture");
            return colored(url);
          },
        });
        const blendFallbacks = fallback.blendFallbacks;
        fallback.dispose();
        // A 2x2 neighborhood overlaps in both axes; each tile has a different room
        // tag, material roughness, capture size and physical capture bounds.
        const junction = new T.Scene();
        const inspection = new T.PerspectiveCamera(42, 230 / 160, .1, 25);
        const junctionProbes = [
          { zone: "sw", path: "probe-sw.exr", position: [-1, -1, 0], halfExtents: [1.1, 1.15, 2] },
          { zone: "se", path: "probe-se.exr", position: [1, -1, 0], halfExtents: [1.2, 1.05, 2] },
          { zone: "nw", path: "probe-nw.exr", position: [-1, 1, 0], halfExtents: [1.3, 1.25, 2] },
          { zone: "ne", path: "probe-ne.exr", position: [1, 1, 0], halfExtents: [1.05, 1.2, 2] },
        ];
        for (const {zone,position} of junctionProbes) {
          const wall = new T.Mesh(surface, new T.MeshStandardMaterial({ metalness:1,roughness: zone[0] === "s" ? .2 : .5 }));
          wall.position.set(...position); wall.userData.dwa_zone=zone; junction.add(wall);
        }
        const junctionInstallation = await installZoneProbes(T, renderer, junction, {
          probes: junctionProbes,
          probeTransitions: [
            {from:"sw",to:"se",axis:"x",min:-.55,max:.55},
            {from:"nw",to:"ne",axis:"x",min:-.55,max:.55},
            {from:"sw",to:"nw",axis:"y",min:-.65,max:.65},
            {from:"se",to:"ne",axis:"y",min:-.65,max:.65},
          ],
        }, {baseUrl:location.href,loadTexture(url){
          const palette={sw:[.45,.015,.015,1],se:[.015,.45,.015,1],nw:[.015,.015,.45,1],ne:[.45,.45,.45,1]};
          const id=url.match(/probe-(..).exr$/)[1], size=id==="sw"?2048:64;
          const values=new Float32Array(size * (size/2) * 4);
          for(let j=0;j<values.length;j+=4){
            values.set(palette[id],j);
            if(id==="sw")values[j]*=1+.08*Math.sin((j/4%size)*Math.PI*24/size);
          }
          const tex=new T.DataTexture(values,size,size/2,T.RGBAFormat,T.FloatType);
          tex.needsUpdate=true;
          return tex;
        }});
        const clip = renderer.getContext(), rgba = new Uint8Array(4);
        const sweep = [];
        for(let i=0;i<=40;i++) {
          const v=i/20-1;
          inspection.position.set(v-.24*Math.sin(v),v,2.4);
          inspection.lookAt(v,v,0);
          renderer.render(junction,inspection);
          clip.readPixels(115,80,1,1,clip.RGBA,clip.UNSIGNED_BYTE,rgba);
          sweep.push([...rgba]);
        }
        const pmremBytes = junctionInstallation.pmremBytes;
        const debug=clip.getExtension("WEBGL_debug_renderer_info");
        const gpu=clip.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? clip.RENDERER);
        junctionInstallation.dispose();
        renderer.dispose();
        return { visibleProjection: unprojected !== projected, instancingError,
          before, after, shared, globalUnchanged, restore, loads, ramp, transitionLoads, blendFallbacks, sweep, pmremBytes, gpu };
      });
      assert.deepEqual(shaderErrors, []);
      const { ramp, transitionLoads, blendFallbacks, sweep, pmremBytes, gpu, instancingError, ...prior } = result;
      context.diagnostic("Specular red/blue samples across the two-mesh seam: " + JSON.stringify(ramp));
      assert.deepEqual(prior, { visibleProjection: true, before: 4, after: 2,
        shared: true, globalUnchanged: true, restore: true, loads: 2 });
      assert.equal(transitionLoads, 3, "two distinct capture loads, then one fallback run after cache release");
      assert.deepEqual(blendFallbacks, [{ zone: "west", missing: "east" }]);
      assert.ok(ramp[0][0] > ramp[0][1] + 85 && ramp.at(-1)[1] > ramp.at(-1)[0] + 85, JSON.stringify(ramp));
      assert.ok(ramp.slice(1, -1).every(pair => Math.min(...pair) > 40), JSON.stringify(ramp));
      assert.ok(ramp.every(([r, b], i) => i === 0 || (r <= ramp[i - 1][0] && b >= ramp[i - 1][1])), JSON.stringify(ramp));
      assert.ok(ramp[2].every((n, i) => Math.abs(n - ramp[3][i]) <= 10), JSON.stringify(ramp));
      // Three allocates at least 256² per face, even with small EXRs.
      assert.equal(pmremBytes, 6 * 8 * (512 ** 2 + 4*(256 ** 2 + 128 ** 2 + 64 ** 2 + 32 ** 2 + 16 ** 2 + 8 ** 2)));
      const [r,g,b] = sweep[0];
      assert.ok(r > g + 75 && r > b + 75, JSON.stringify(sweep[0]));
      assert.ok(Math.max(...sweep[20].slice(0,3)) - Math.min(...sweep[20].slice(0,3)) < 8, JSON.stringify(sweep[20]));
      assert.ok(sweep.at(-1).slice(0,3).every(n=>n>135), JSON.stringify(sweep.at(-1)));
      const maxFrameStep = Math.max(...sweep.slice(1).flatMap((rx,k)=>rx.map((v,c)=>Math.abs(v-sweep[k][c]))));
      assert.ok(maxFrameStep < 16, JSON.stringify({maxFrameStep,sweep}));
      assert.ok(instancingError.mae<.04 && instancingError.largePixels<16, JSON.stringify(instancingError));
      context.diagnostic(gpu+"; instancing error "+JSON.stringify(instancingError));
      context.diagnostic("Four-way overlap, continuous 41-frame move and pan: largest channel step "+maxFrameStep+"/255.");
    } finally { await browser.close(); }
  });

test("a local probe in another room does not prevent the global fallback",async()=>{
  const root=new THREE.Group(), east=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial());
  east.userData.dwa_zone="east";root.add(east);
  const handle=await installZoneProbes(THREE,null,root,
    {probes:[{zone:"west",path:"probe-west.exr",position:[0,0,0]}]},
    {baseUrl:"http://127.0.0.1/",loadTexture(){throw Error("unnecessary probe load");}});
  assert.equal(handle.receivers,0);
  handle.dispose();east.geometry.dispose();east.material.dispose();
});

test("a material only retains its opacity proof while its tested shader is installed", async()=>{
  const {transferPreservesOpaque,preserveOpaqueTransfer}=await import("./lighting.mjs");
  const source=new THREE.MeshStandardMaterial(), copy=source.clone();
  copy.onBeforeCompile=()=>{};
  preserveOpaqueTransfer(THREE,source,copy);
  assert.equal(transferPreservesOpaque(THREE,copy),true);
  copy.onBeforeCompile=()=>{throw Error("different shader");};
  assert.equal(transferPreservesOpaque(THREE,copy),false);
  copy.dispose();source.dispose();
});

test("spot cutoff is separate from the Three shadow projection, including after update",async()=>{
  const {installPracticalLights}=await import("./lighting.mjs");
  const scene=new THREE.Scene();
  const spot={name:"Bench spot",type:"SPOT",position:[0,0,1],target:[0,0,0],color:[1,1,1],
    intensity:10,contribution:"live",distance:3,shadowRange:8,angle:.5,softness:.2};
  const manifest={version:2,maps:[],camera:{aspect:1},render:{exposure:1},lights:[spot]};
  const rig=installPracticalLights(THREE,scene,manifest);
  scene.updateMatrixWorld(true);
  const lamp=rig.lights[0];lamp.shadow.updateMatrices(lamp);
  assert.equal(lamp.distance,3);assert.equal(lamp.shadow.camera.far,8);
  rig.dispose();assert.equal(scene.children.length,0);
  assert.throws(()=>installPracticalLights(THREE,scene,{...manifest,lights:[spot,
    {name:"Broken light",type:"POINT",contribution:"baked",color:[1,1,1],intensity:1}]},{mode:"pbr"}),/Invalid authored light/);
  assert.equal(scene.children.length,0);
});

test("baked PBR keeps multiscattering specular and suppresses direct diffuse only for legacy bundles",async()=>{
  const {applyBakedLighting}=await import("./lighting.mjs");
  const source=new THREE.MeshStandardMaterial(), geometry=new THREE.PlaneGeometry();
  geometry.setAttribute("uv1",geometry.getAttribute("uv").clone());
  const mesh=new THREE.Mesh(geometry,source);
  mesh.userData={dwa_role:"static",dwa_lightmap:"bake"};
  for(const version of [1,2]){
    const report=await applyBakedLighting(THREE,mesh,{version,camera:{aspect:1},render:{exposure:1},lights:[],
      maps:[{id:"bake",path:"lightmaps/irradiance-1.exr",channel:1}]},
      {baseUrl:"http://127.0.0.1/",loadTexture:async()=>new THREE.Texture()});
    const shader={fragmentShader:"#include <lights_fragment_maps>\n#include <lights_fragment_end>"};
    mesh.material.onBeforeCompile(shader);
    assert.match(shader.fragmentShader,/RE_IndirectSpecular\( radiance, iblIrradiance,/);
    assert.match(shader.fragmentShader,/indirectDiffuse = dwaBakedDiffuse/);
    assert.equal(shader.fragmentShader.includes("reflectedLight.directDiffuse = vec3(0.0)"),version===1);
    report.dispose();
  }
  geometry.dispose();source.dispose();
});
