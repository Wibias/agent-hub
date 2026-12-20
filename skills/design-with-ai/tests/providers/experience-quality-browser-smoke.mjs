#!/usr/bin/env node
// Real-browser fixture, not product acceptance or an independently labeled holdout.
// Capture bytes and measured state observations outside the skill tree.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync,writeFileSync,mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve,join } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwright=process.env.DWA_TEST_PLAYWRIGHT_ROOT;
assert.ok(playwright,'DWA_TEST_PLAYWRIGHT_ROOT must name explicit test-only Playwright transport');
const {chromium}=await import(pathToFileURL(resolve(playwright,'index.mjs')).href);
const fixture=new URL('../fixtures/experience-surfaces.html',import.meta.url);
const probe=readFileSync(new URL('../../scripts/audit-surface-probe.js',import.meta.url),'utf8');
const out=mkdtempSync(join(tmpdir(),'dwa-experience-browser-'));
const sha=b=>createHash('sha256').update(b).digest('hex');
const browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'}),headless:true});
const captures=[],checks=[];
const record=(id,detail)=>checks.push({id,result:'PASS',detail});
async function capture(page,id){
 const path=join(out,id+'.png');
 const bytes=await page.screenshot({path});
 const viewport=page.viewportSize();
 const metrics=await page.evaluate(()=>({width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth,scrollHeight:document.documentElement.scrollHeight}));
 assert.equal(metrics.scrollWidth,viewport.width,id+' horizontal overflow');
 captures.push({id,file:id+'.png',sha256:sha(bytes),viewport,metrics});
}
async function withPage(surface,style,viewport,fn,reducedMotion='no-preference'){
 const page=await browser.newPage({viewport,deviceScaleFactor:1,locale:'de-DE',colorScheme:'dark',reducedMotion});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  const url=new URL(fixture);url.searchParams.set('surface',surface);url.searchParams.set('style',style);
  await page.goto(url.href);await page.locator('h1').waitFor();
  await fn(page);
  assert.deepEqual(errors,[]);
 }finally{await page.close();}
}
const widths=[{width:1280,height:800},{width:390,height:844}];
try{
 await withPage('wheel','free',widths[0],async page=>{
  await page.locator('#action').evaluate(button=>button.setAttribute('aria-expanded','false'));
  await page.addStyleTag({content:'.draw[aria-selected="true"] > button[data-state="active"]:focus { color: red } .absent[aria-selected] > button:focus { color: blue }'});
  const evidence=await page.evaluate(probe);
  const focus=evidence.elements.find(element=>element.id==='action').rules.focus;
  assert.ok(focus.some(rule=>rule.selector.includes('.draw[')));
  assert.ok(!focus.some(rule=>rule.selector.includes('.absent[')));
 });
 for(const [surface,selector] of [['wheel','.draw'],['board','.scene']]){
  const literal='test" data-extra="fixture & <plain>';
  await withPage(surface,literal,widths[0],async page=>{
   const section=page.locator(selector);
   assert.equal(await section.getAttribute('data-style'),literal);
   assert.equal(await section.getAttribute('data-extra'),null);
  });
 }
 for(const viewport of widths){
  const w=viewport.width;
  for(const style of ['buried','modal','free']){
   await withPage('wheel',style,viewport,async page=>{
    const prefix='wheel-'+style+'-'+w;
    const draw=page.locator('.draw'),wheel=page.locator('.wheel'),action=page.locator('#action');
    await capture(page,prefix+'-ready');
    await action.focus();await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.querySelector('.draw').dataset.state==='spin');
    assert.equal(await action.isDisabled(),true);
    assert.equal(await page.locator('.wheel-wrap').evaluate(el=>getComputedStyle(el).transform),'none');
    await capture(page,prefix+'-spin');
    await page.waitForFunction(()=>document.querySelector('.draw').dataset.state==='settle');
    assert.equal(await action.isDisabled(),true);
    await capture(page,prefix+'-settle');
    await page.waitForFunction(()=>document.querySelector('.draw').dataset.state==='result');
    assert.equal(await action.isEnabled(),true);
    assert.equal(await page.locator('[role=status]').innerText(),'Stürmer (ST)');
    const m=await page.evaluate(()=>{
     const box=s=>document.querySelector(s).getBoundingClientRect();
     const wheel=box('.wheel'),draw=box('.draw'),result=box('.result'),action=box('#action');
     return {fit:wheel.left>=draw.left&&wheel.right<=draw.right&&wheel.top>=draw.top&&wheel.bottom<=draw.bottom&&action.bottom<=innerHeight,resultFont:parseFloat(getComputedStyle(document.querySelector('.result')).fontSize),wheelWidth:wheel.width,resultWidth:result.width};
    });
    assert.equal(m.fit,true,prefix);
    // Fixture-specific negative/positive control; not a universal aesthetic threshold.
    assert.equal(m.resultFont>=30,style!=='buried',prefix);
    assert.equal(m.wheelWidth<m.resultWidth,style!=='buried',prefix);
    await capture(page,prefix+'-result');
    record(prefix,{...m,expectedControl:style==='buried'?'GEOMETRY_PASS_WEAK_RESULT':'GEOMETRY_PASS_RESULT_EMPHASIZED'});
   });
  }
  await withPage('wheel','free',viewport,async page=>{
   await page.locator('#action').click();assert.equal(await page.locator('.draw').getAttribute('data-state'),'result');
   await capture(page,'wheel-reduced-'+w);record('wheel-reduced-'+w,'Immediate result for reduced-motion preference');
  },'reduce');
  for(const style of ['duplicate','reuse','separate']){
   await withPage('board',style,viewport,async page=>{
    const prefix='board-'+style+'-'+w;
    assert.equal(await page.locator('[data-existing-asset=tactics-board]').count(),1);
    assert.equal(await page.locator('[data-foreground-pitch]').count(),style==='reuse'?0:1);
    await capture(page,prefix+'-wide');
    const button=page.getByRole('button',{name:'Stürmer'});
    await button.focus();await page.keyboard.press('Enter');
    assert.equal(await button.getAttribute('aria-pressed'),'true');
    assert.equal(await page.getByRole('status').innerText(),'Stürmer ausgewählt');
    assert.equal(await page.locator('.scene').getAttribute('data-shot'),style==='reuse'?'close':'wide');
    if(style==='reuse')await page.waitForTimeout(100);
    await capture(page,prefix+'-transition');
    await page.waitForTimeout(350);
    assert.equal(await page.getByRole('status').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight),true,prefix+' status visible');
    assert.equal(await page.locator('.board .dot.selected').innerText(),'ST');
    await capture(page,prefix+'-selected');
    // Repeated selection must immediately update authoritative HTML controls.
    await page.getByRole('button',{name:'Torwart'}).click();
    assert.equal(await page.getByRole('status').innerText(),'Torwart ausgewählt');
    assert.equal(await button.getAttribute('aria-pressed'),'false');
    assert.equal(await page.locator('.board .dot.selected').innerText(),'TW');
    record(prefix,{existingBoard:true,separatePitch:style!=='reuse',semanticReuseDecision:style==='duplicate'?'OMITTED_NEGATIVE_CONTROL':style==='reuse'?'AUGMENT':'JUSTIFIED_SEPARATE_CONTROL',sceneImplementation:'CSS perspective fixture, not a 3D engine'});
   });
  }
  await withPage('board','reuse',viewport,async page=>{
   await page.getByRole('button',{name:'Mittelfeld'}).click();
   assert.equal(await page.locator('.board').evaluate(el=>getComputedStyle(el).transitionDuration),'0s');
   await capture(page,'board-reduced-'+w);record('board-reduced-'+w,'Static cut and synchronized selection');
  },'reduce');
  for(const style of ['consistent','broken']){
   await withPage('shared',style,viewport,async page=>{
    const prefix='shared-'+style+'-'+w,b=page.getByRole('button',{name:'Training bestätigen'});
    await capture(page,prefix+'-normal');await b.hover();await capture(page,prefix+'-hover');
    await page.getByRole('button',{name:'Aufstellung bestätigen'}).focus();await page.keyboard.press('Tab');
    assert.equal(await b.evaluate(el=>document.activeElement===el),true);
    const focusStyle=await b.evaluate(el=>getComputedStyle(el).outlineStyle);
    assert.equal(focusStyle!=='none',style==='consistent');
    await capture(page,prefix+'-focus');
    const bounds=await b.boundingBox();await page.mouse.move(bounds.x+bounds.width/2,bounds.y+bounds.height/2);await page.mouse.down();
    assert.equal(await b.evaluate(el=>el.matches(':active')),true);await capture(page,prefix+'-pressed');await page.mouse.up();
    await page.keyboard.press('Enter');
    assert.equal(await page.getByRole('status').innerText(),'Training bestätigen');
    assert.equal(await page.getByRole('button',{name:'Nicht verfügbar'}).isDisabled(),true);
    await capture(page,prefix+'-activated');
    record(prefix,{keyboard:true,focusIndicator:focusStyle,expectedControl:style==='broken'?'FOCUS_DEFECT':'FOCUS_VISIBLE'});
   });
  }
  await withPage('settings','plain',viewport,async page=>{
   const box=page.getByRole('checkbox').first();assert.equal(await box.isChecked(),true);
   await box.focus();await page.keyboard.press('Space');assert.equal(await box.isChecked(),false);
   await page.getByRole('button',{name:'Speichern'}).click();assert.equal(await page.getByRole('status').innerText(),'Gespeichert');
   await capture(page,'settings-'+w);record('settings-'+w,'Ordinary form retains direct controls and keyboard operation');
  });
  await withPage('dense','plain',viewport,async page=>{
   await capture(page,'dense-'+w+'-all');
   await page.getByRole('searchbox').fill('Kaya');
   assert.equal(await page.getByRole('status').innerText(),'1 Spieler');
   assert.equal(await page.locator('tbody tr:visible').count(),1);
   await capture(page,'dense-'+w+'-filtered');
   record('dense-'+w,'Filter count follows visible table rows');
  });
 }
 assert.equal(new Set(captures.map(c=>c.id)).size,captures.length);
 assert.ok(new Set(captures.map(c=>c.sha256)).size>=24);
 const manifest={schemaVersion:1,fixtureSha256:sha(readFileSync(fixture)),browserVersion:browser.version(),status:'MECHANICAL_FIXTURE_PASS',experienceVerdict:'NOT_VERIFIED',independentReview:'MISSING',productionPilot:'NOT_RUN',checks,captures};
 writeFileSync(join(out,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
 console.log(JSON.stringify({status:manifest.status,checks:checks.length,captures:captures.length,uniqueImages:new Set(captures.map(c=>c.sha256)).size,evidence:out,experienceVerdict:manifest.experienceVerdict}));
}finally{await browser.close();}
