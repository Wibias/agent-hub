import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve, join } from 'node:path';

const [url,playwright,chrome,output] = process.argv.slice(2);
if(!url||!playwright||!chrome||!output)throw Error('Usage: node prism.browser.mjs http://127.0.0.1:PORT/prism.html playwright/index.mjs chrome.exe new-capture-directory');
const site=new URL(url);
if(site.protocol!=='http:'||!['localhost','127.0.0.1','[::1]'].includes(site.hostname))throw Error('Test only a local preview.');
const {chromium}=await import(pathToFileURL(resolve(playwright)).href);
const dest=resolve(output);
await mkdir(dest);
const browser=await chromium.launch({executablePath:resolve(chrome),headless:true,
  args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const errors=[];
try {
  const page=await browser.newPage({viewport:{width:1366,height:860},reducedMotion:'reduce'});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text());});
  await page.route('**/*',r=>new URL(r.request().url()).origin===site.origin?r.continue():r.abort());
  await page.goto(site.href);
  await page.locator('html[data-scene=ready]').waitFor({timeout:90000,state:'attached'});
  const displayed=()=>page.locator('html').getAttribute('data-receiver');
  const native=letter=>page.getByRole('radio',{name:'Receiver '+letter,exact:true});
  assert.equal(await displayed(),'B');
  await native('B').focus();await page.keyboard.press('ArrowRight');
  assert.equal(await displayed(),'C');
  await page.setViewportSize({width:390,height:844});
  await page.locator('html[data-representation=flat]').waitFor({state:'attached'});
  assert.equal(await displayed(),'C');
  assert.equal(await native('C').evaluate(el=>el===document.activeElement),true);
  await page.screenshot({path:join(dest,'mobile.png'),fullPage:true});
  await page.setViewportSize({width:1366,height:860});
  await page.locator('html[data-representation=spatial]').waitFor({state:'attached'});
  await native('B').check();
  const canvas=page.locator('canvas[data-instrument]');
  await page.locator('canvas[data-settled=B][data-drag-eligible=true]').waitFor({state:'attached'});
  let card=await canvas.boundingBox();
  const grip=JSON.parse(await canvas.getAttribute('data-grip'));
  const [to]=JSON.parse(await canvas.getAttribute('data-detents'));
  const target=p=>[card.x+p.x,card.y+p.y];
  await page.mouse.move(...target(grip));await page.mouse.down();
  assert.equal(await page.locator('#view').getAttribute('data-dragging'),'true','visible ray instead hit '+await canvas.getAttribute('data-last-ray-hit'));
  await page.mouse.move(...target(to),{steps:6});await page.mouse.up();
  assert.equal(await displayed(),'A');
  assert.equal(await page.locator('html').getAttribute('data-last-input'),'pointer');
  await page.screenshot({path:join(dest,'desktop.png'),fullPage:true});
  await native('B').check();
  await page.locator('#shield').check();
  await page.locator('canvas[data-settled=B][data-lid=closed]').waitFor({state:'attached'});
  await page.evaluate(()=>window.scrollTo(0,0));
  card=await canvas.boundingBox();
  const covered=JSON.parse(await canvas.getAttribute('data-grip'));
  await page.screenshot({path:join(dest,'lid-before.png'),fullPage:true});
  await page.mouse.move(...target(covered));await page.mouse.down();await page.mouse.move(...target(to));await page.mouse.up();
  assert.equal(await displayed(),'B');
  assert.equal(await canvas.getAttribute('data-last-ray-occluder'),'true','covered ray hit '+await canvas.getAttribute('data-last-ray-hit'));
  await native('C').check();
  assert.equal(await displayed(),'C');
  await page.screenshot({path:join(dest,'covered.png'),fullPage:true});
  assert.deepEqual(errors,[]);

  // An unrelated work surface isolates actual GPU pixels from Prism's optics,
  // emissive beam and art. The same lightmap stays bound in all four renders.
  const hybrid = await page.evaluate(async () => {
    const THREE = await import('three');
    const {configureRenderer,applyBakedLighting,installPracticalLights,bindLiveShadows} =
      await import('./webgl-transfer/lighting.mjs');
    const spot = {type:'SPOT', name:'Live localized task light', contribution:'live',
      position:[0,3,0],target:[0,0,0],color:[1,1,1],intensity:12,angle:.67,softness:.3,shadowRange:5};
    const baked = {...spot,name:'Already baked',contribution:'baked',intensity:50};
    delete baked.shadowRange;
    const manifest={version:2, camera:{aspect:1}, render:{exposure:1}, lights:[spot,baked],
      maps:[{id:'floor',path:'floor.exr',channel:1}]};
    const r=configureRenderer(THREE,new THREE.WebGLRenderer({preserveDrawingBuffer:true}),manifest);
    r.setSize(256,256,false);
    const scene=new THREE.Scene(), root=new THREE.Group(); scene.add(root);
    const cam=new THREE.OrthographicCamera(-1.3,1.3,1.3,-1.3,.1,10);
    cam.position.set(0,4,0);cam.up.set(0,0,-1);cam.lookAt(0,0,0);
    const floorGeo=new THREE.PlaneGeometry(3,3);
    floorGeo.setAttribute('uv1',floorGeo.getAttribute('uv').clone());
    const floor=new THREE.Mesh(floorGeo,new THREE.MeshStandardMaterial({color:0xb0a89f,roughness:1}));
    floor.rotation.x=-Math.PI/2;
    floor.userData={dwa_role:'static',dwa_lightmap:'floor'};
    const caster=new THREE.Mesh(new THREE.BoxGeometry(.37,.45,.37),new THREE.MeshStandardMaterial());
    caster.position.set(-.65,.23,0);
    caster.userData={dwa_role:'dynamic'};
    root.add(floor,caster);
    bindLiveShadows(root);
    const handle=await applyBakedLighting(THREE,root,manifest,{baseUrl:location.href,
      loadTexture:async()=>new THREE.DataTexture(new Uint8Array([34,34,34,255]),1,1)});
    const {lights,dispose}=installPracticalLights(THREE,scene,manifest);
    const gl=r.getContext();
    const read=(x,z)=>{
      const p=new Uint8Array(4);
      gl.readPixels(Math.round((x/2.6+.5)*255),Math.round((.5-z/2.6)*255),1,1,gl.RGBA,gl.UNSIGNED_BYTE,p);
      return p[0];
    };
    const probes=()=>{
      r.render(scene,cam);
      return [read(-.81,.205),read(.81,.205),read(0,.39)];
    };
    try {
      lights[0].intensity=0;
      const dark=probes();
      lights[0].intensity=spot.intensity;caster.visible=false;
      const unblocked=probes();
      caster.visible=true;
      const left=probes();
      caster.position.x=.65;
      const right=probes();
      return {dark,unblocked,left,right,installed:lights.map(l=>l.name)};
    } finally {dispose(); handle.dispose(); r.dispose();}
  });
  assert.deepEqual(hybrid.installed,['Live localized task light']);
  const {dark,unblocked,left,right}=hybrid;
  assert.ok(dark.every(p=>p>20),JSON.stringify(hybrid));
  assert.ok(unblocked.every((p,i)=>p>dark[i]+20),JSON.stringify(hybrid));
  assert.ok(left[0]<unblocked[0]-15&&Math.abs(left[1]-unblocked[1])<4,JSON.stringify(hybrid));
  assert.ok(right[1]<unblocked[1]-15&&Math.abs(right[0]-unblocked[0])<4,JSON.stringify(hybrid));
  console.log('Hybrid GPU pixels: '+JSON.stringify(hybrid));
  for(const light of ['pbr','baked']){
    const frame=new URL(site);frame.searchParams.set('compare','1');frame.searchParams.set('lighting',light);
    await page.setViewportSize({width:1152,height:720});
    await page.goto(frame.href);
    await page.locator('html[data-scene=ready]').waitFor({state:'attached',timeout:90000});
    await page.waitForFunction(()=>document.querySelector('canvas')?.dataset.grip);
    await page.screenshot({path:join(dest,light+'.png')});
  }
  assert.deepEqual(errors,[]);
  const noMesh=await browser.newPage({viewport:{width:1366,height:860}});
  await noMesh.route('**/*',r=>{
    const u=new URL(r.request().url());
    return u.origin===site.origin&&!u.pathname.endsWith('.glb')?r.continue():r.abort();
  });
  await noMesh.goto(site.href);
  await noMesh.locator('html[data-scene=fallback]').waitFor({state:'attached'});
  await noMesh.getByRole('radio',{name:'Receiver B',exact:true}).focus();
  await noMesh.keyboard.press('ArrowLeft');
  assert.equal(await noMesh.locator('html').getAttribute('data-receiver'),'A');
  assert.equal(await noMesh.locator('canvas').count(),0);
  await noMesh.close();
  const invalidDetents=await browser.newPage({viewport:{width:1366,height:860}});
  await invalidDetents.addInitScript(()=>{
    window.prismContextListenersRemoved=0;
    const remove=HTMLCanvasElement.prototype.removeEventListener;
    HTMLCanvasElement.prototype.removeEventListener=function(type,...args){
      if(type==='webglcontextlost'&&this.dataset.instrument==='prism')window.prismContextListenersRemoved++;
      return remove.call(this,type,...args);
    };
  });
  await invalidDetents.route('**/vendor/examples/jsm/loaders/GLTFLoader.js',async route=>{
    const response=await route.fetch();
    const instrument=await response.text();
    await route.fulfill({response,body:instrument+`
      const load = GLTFLoader.prototype.loadAsync;
      GLTFLoader.prototype.loadAsync = async function (...args) {
        const gltf = await load.apply(this, args);
        gltf.scene.getObjectByName('ControlPivot').userData.dwa_detents = [0, 0, 1];
        return gltf;
      };
    `});
  });
  const invalidError=invalidDetents.waitForEvent('console',{timeout:90000,predicate:m=>
    m.text().includes('Detents must be finite, increasing')});
  await invalidDetents.goto(site.href);
  await invalidDetents.locator('html[data-scene=fallback]').waitFor({state:'attached',timeout:90000});
  await invalidError;
  assert.equal(await invalidDetents.evaluate(()=>window.prismContextListenersRemoved),1,
    'The failed authored detent initialization must dispose its renderer.');
  assert.equal(await invalidDetents.locator('#fallback').isVisible(),true);
  assert.equal(await invalidDetents.locator('canvas').count(),0);
  await invalidDetents.getByRole('radio',{name:'Receiver C',exact:true}).check();
  assert.equal(await invalidDetents.locator('html').getAttribute('data-receiver'),'C');
  await invalidDetents.close();
  console.log('Prism browser: keyboard, responsive focus/state, ray-picked drag, lid suppression, semantic alternative, renderer comparison PASS');
} finally { await browser.close(); }
