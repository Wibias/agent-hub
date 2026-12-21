// Run from the staged project root with esbuild, playwright-core and installed Chrome.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';

const {outputFiles} = await build({bundle:true, write:false, platform:'browser',
  stdin:{resolveDir:process.cwd(),contents:`
    import * as T from 'three';
    import {filmPasses} from './scripts/scene-effects.mjs';
    const renderer=new T.WebGLRenderer({preserveDrawingBuffer:true});
    const scene=new T.Scene(), camera=new T.OrthographicCamera(-1,1,1,-1,.1,10);
    camera.position.z=2;
    const square=new T.Mesh(new T.PlaneGeometry(.2,.2),
      new T.MeshBasicMaterial({color:new T.Color(8,4,1)}));
    scene.add(square);
    renderer.setSize(128,128);
    renderer.toneMapping=T.ReinhardToneMapping;
    let rejected=false;
    try { filmPasses(renderer,scene,camera); } catch { rejected=true; }
    renderer.toneMapping=T.NoToneMapping;
    const gl=renderer.getContext();
    function sample(intensity) {
      const fx=filmPasses(renderer,scene,camera,intensity);
      let disposed=false;
      fx.inputBuffer.addEventListener('dispose',()=>{disposed=true});
      const hdr=fx.inputBuffer.texture.type===T.HalfFloatType;
      fx.render(1/60);
      const bytes=new Uint8Array(128*128*4);
      gl.readPixels(0,0,128,128,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
      fx.dispose();
      const red=x=>bytes[(64*128+x)*4];
      return {hdr,disposed,center:red(64),halo:red(75),edge:red(0),error:gl.getError()};
    }
    const off=sample(0),on=sample(1);
    square.geometry.dispose();
    square.material.dispose();
    renderer.dispose();
    window.result={off,on,rejected};
  `}});
const browser=await chromium.launch({channel:'chrome',headless:true});
try {
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror', e=>errors.push(String(e)));
  await page.addScriptTag({content:outputFiles[0].text});
  const result=await page.evaluate(()=>window.result);
  assert.deepEqual(errors,[]);
  assert.ok(result?.rejected);
  for(const image of [result.off,result.on]) {
    assert.ok(image.hdr && image.disposed && image.error===0);
    assert.ok(image.center>200 && image.center>image.halo && image.halo>=image.edge);
  }
  assert.ok(result.on.halo > result.off.halo);
  console.log(result);
} finally {
  await browser.close();
}
