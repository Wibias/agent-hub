import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { buildSync } from 'esbuild';
import { chromium } from 'playwright-core';
import { renderedFonts } from './type-browser.mjs';

const out = 'evidence';
const shapes = JSON.parse(readFileSync(out + '/shapes.json'));
const sample = 'AVATAR office – Grüße aus Köln';
const rows = [
  ['normal', 400, 1, 1], ['heavy', 750, 1, 1],
  ['plain', 400, 0, 1], ['loose', 400, 1, 0]
];
const bundle = buildSync({
  stdin: { resolveDir: process.cwd(), contents: `
    import React from 'react';
    import {createRoot} from 'react-dom/client';
    document.body.dataset.react = React.version;
    createRoot(document.querySelector('main')).render(
      ${JSON.stringify(rows)}.map(([id, weight, liga, kern]) =>
        React.createElement('section', {key:id},
          React.createElement('label', null, weight+'   /   liga '+liga+'   /   kern '+kern),
          React.createElement('span', {id, style:{fontWeight:weight,
            fontFeatureSettings:'"liga" '+liga+', "kern" '+kern}}, ${JSON.stringify(sample)}))))
  ` }, bundle: true, minify: true, write: false
}).outputFiles[0].text;

const browser = await chromium.launch({channel:'chrome', headless:true});
const report = { chrome: browser.version(), host: process.platform, arch: process.arch, cases:{} };
try {
  for (const name of ['good','missing','layout']) {
    const bytes = readFileSync(out+'/'+name+'.woff2');
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const page = await browser.newPage({viewport:{width:920,height:490}});
    const html = `<!doctype html><html lang="de"><meta charset=utf-8><style>
      @font-face{font-family:Probe;src:url(/face.woff2);font-weight:200 900}
      body{margin:28px 42px;color:#192637;background:#faf9f5;font:600 16px Arial}
      section{margin-top:22px}label{color:#356962;font:14px Consolas}
      span{display:block;width:max-content;font:48px/1.35 Probe,Arial,sans-serif;
           font-synthesis:none;font-kerning:normal}
      </style>Source Serif 4 / ${name}<main></main><script>${bundle}</script></html>`;
    await page.route('**/*', route => {
      switch (route.request().url()) {
        case 'https://type.invalid/': return route.fulfill({contentType:'text/html',body:html});
        case 'https://type.invalid/face.woff2': return route.fulfill({contentType:'font/woff2',body:bytes});
        default: return route.abort();
      }
    });
    await page.goto('https://type.invalid/');
    report.react = await page.locator('body').getAttribute('data-react');
    const data = report.cases[name] = {sha256};
    for (const [id] of rows) data[id] = await renderedFonts(page, '#'+id);
    await page.screenshot({path:out+'/'+name+'.png',fullPage:true});
    await page.close();
    console.log(name, data.normal.fonts, rows.map(([id])=>data[id].width));
  }
  writeFileSync(out+'/chrome.json',JSON.stringify(report,null,2));
  assert.match(report.react,/^19\./);
  for (const [name,data] of Object.entries(report.cases)) {
    const missing = name === 'missing', layout = name === 'layout';
    for (const [id,weight] of rows) {
      const file = shapes[name][Number(weight === 750)];
      const row = data[id];
      assert.equal(file.sha256,data.sha256);
      assert.equal(file.text,sample);
      assert.equal(row.text,sample);
      assert.equal(row.weight,String(weight));
      assert.equal(file.weight,weight);
      assert.deepEqual(file.missing,missing ? ['ß','ö','ü'] : []);
      assert.equal(file.notdef.length,missing ? 3 : 0);
      assert.equal(file.ligaChangesGlyphs,!layout);
      assert.equal(file.kernDelta !== 0,!layout);
      assert.deepEqual(row.fonts.filter(f=>f.isCustomFont).map(f=>f.familyName),['Source Serif 4']);
      const system = row.fonts.filter(f=>!f.isCustomFont);
      assert.equal(system.reduce((n,f)=>n+f.glyphCount,0),missing ? 3 : 0);
      assert.equal(row.fonts.reduce((n,f)=>n+f.glyphCount,0),layout || id==='plain' ? 30 : 28);
    }
    assert.notEqual(data.normal.width,data.heavy.width);
    assert.equal(data.normal.width < data.loose.width,!layout);
    if (layout) assert.equal(data.normal.width,data.loose.width);
  }
  console.log('PASS',report.chrome,report.react);
} finally {
  await browser.close();
}
