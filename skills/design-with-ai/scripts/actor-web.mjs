import {chromium} from 'playwright';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {dirname,resolve} from 'node:path';

export async function renderWeb(bytes,spec) {
  const bundle = await build({entryPoints:[resolve(import.meta.dirname,'actor-browser.mjs')],
    bundle:true,format:'esm',write:false,logLevel:'silent'});
  const browser = await chromium.launch({channel:'chrome'});
  const timeout = setTimeout(()=>browser.close(),45000);
  try {
    const page = await browser.newPage({serviceWorkers:'block'});
    const errors = [];
    page.on('pageerror',err=>errors.push(err.message));
    page.on('console',msg=>{if(msg.type()==='error') errors.push(msg.text())});
    await page.route('**/*',route=>{
      const url = route.request().url();
      if (url==='http://localhost/') return route.fulfill({contentType:'text/html',body:'<script type="module" src="/render.js"></script>'});
      if (url==='http://localhost/render.js') return route.fulfill({contentType:'text/javascript',body:bundle.outputFiles[0].text});
      if (url==='http://localhost/actor.glb') return route.fulfill({contentType:'model/gltf-binary',body:bytes});
      if (/^http:\/\/localhost\/libs\/(libktx|mikktspace_bg)\.wasm$/.test(url)) {
        const dist = dirname(createRequire(import.meta.url).resolve('@khronosgroup/gltf-viewer'));
        return route.fulfill({contentType:'application/wasm',path:resolve(dist,url.slice('http://localhost/'.length))});
      }
      errors.push(url);
      return route.abort();
    });
    await page.goto('http://localhost/');
    if (errors.length) throw Error(errors.join('\n'));
    const result = await page.evaluate(input=>window.renderActor(input),spec);
    if (errors.length) throw Error(errors.join('\n'));
    return result;
  } finally {
    clearTimeout(timeout);
    await browser.close();
  }
}
