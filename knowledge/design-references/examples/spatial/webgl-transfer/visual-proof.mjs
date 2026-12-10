/** Opt-in actual Chromium/Cycles comparison. No package installation or CI hook. */
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { serve } from "./serve.mjs";

const [bundle, three, playwrightModule, chrome, evidence] = process.argv.slice(2);
if (!evidence) throw new Error("Usage: node visual-proof.mjs EXPORT_DIR THREE_DIR PLAYWRIGHT_ENTRY CHROME_EXE NEW_EVIDENCE_DIR");
const { chromium } = await import(pathToFileURL(resolve(playwrightModule)).href);
const meta = JSON.parse(await readFile(resolve(bundle, "lighting.json"), "utf8"));
await mkdir(evidence, { recursive:false });
const preview = await serve({ bundle, three });
let browser;
try {
  browser = await chromium.launch({ executablePath: chrome, headless: true,
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await browser.newPage({ viewport: { width: 1120, height: 900 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", e => { if (e.type() === "error") errors.push(e.text()); });
  // Some browser builds request favicon separately. Avoid conflating it with a shader error.
  await page.route("**/favicon.ico", route => route.fulfill({ status:204 }));
  await page.goto(preview.url);
  await page.waitForFunction(() => window.transferProof?.selected === "baked", undefined, { timeout:45_000 });
  const baked = await page.evaluate(() => ({...window.transferProof}));
  assert.ok(baked.receivers >= meta.maps.length);
  assert.ok(baked.calls > 0 && baked.triangles > 0);
  const canvas = page.locator("canvas");
  const bakedPixels = await canvas.evaluate(el => el.toDataURL());
  await canvas.screenshot({path:resolve(evidence,"baked.png")});
  await page.getByRole("button",{name:"WebGL · PBR"}).click();
  await page.waitForFunction(() => window.transferProof?.selected === "pbr");
  const pbrPixels = await canvas.evaluate(el => el.toDataURL());
  assert.notEqual(pbrPixels, bakedPixels, "Lightmap path must change the rendered frame.");
  await canvas.screenshot({path:resolve(evidence,"pbr.png")});
  if (meta.reference) {
    await page.getByRole("button",{name:"Cycles"}).click();
    await page.waitForFunction(() => window.transferProof?.selected === "reference");
    await page.locator("#image").screenshot({path:resolve(evidence,"blender.png")});
    const race=await browser.newPage({viewport:{width:1120,height:900}});
    const releaseGlb=Promise.withResolvers(), releaseBake=Promise.withResolvers();
    await race.addInitScript(()=>{
      const decode=HTMLImageElement.prototype.decode;
      HTMLImageElement.prototype.decode=function(){
        if(this.id!=="image")return decode.call(this);
        return new Promise(resolve=>{window.finishReferenceDecode=resolve;});
      };
    });
    const sceneRequest="**/data/"+meta.scene, bakeRequest="**/data/lightmaps/*.exr";
    await race.route(sceneRequest,async route=>{
      await releaseGlb.promise;
      await route.continue();
    });
    await race.route(bakeRequest,async route=>{
      await releaseBake.promise;
      await route.continue();
    });
    try {
      await Promise.all([race.waitForRequest(sceneRequest),race.goto(preview.url,{waitUntil:"domcontentloaded"})]);
      await race.locator("[data-mode=reference]").click();
      await race.waitForFunction(()=>typeof window.finishReferenceDecode==="function");
      releaseGlb.resolve();
      await race.waitForFunction(()=>typeof window.sampleTransferFrames==="function");
      await Promise.all([race.waitForRequest(bakeRequest),race.locator("[data-mode=baked]").click()]);
      await race.evaluate(async()=>{
        window.finishReferenceDecode();
        await new Promise(resolve=>requestAnimationFrame(resolve));
      });
      releaseBake.resolve();
      await race.waitForFunction(()=>window.transferProof?.selected==="baked");
      assert.equal(await race.locator("#shot").isVisible(),true,"An older reference decode must not hide the selected WebGL canvas.");
      assert.equal(await race.locator("#image").isVisible(),false);
      assert.equal(await race.locator("[data-mode=baked]").getAttribute("aria-pressed"),"true");
      assert.equal(await race.locator("[data-mode=reference]").getAttribute("aria-pressed"),"false");
    } finally {
      releaseGlb.resolve();releaseBake.resolve();
      await race.close();
    }
    const noWebGL=await browser.newPage();
    try {
      await noWebGL.route(sceneRequest,route=>route.fulfill({status:404}));
      await noWebGL.goto(preview.url);
      await noWebGL.locator("[data-mode=reference]").click();
      await noWebGL.waitForFunction(()=>window.transferProof?.selected==="reference");
      assert.equal(await noWebGL.locator("#image").isVisible(),true);
      assert.equal(await noWebGL.locator("#shot").isVisible(),false);
    } finally { await noWebGL.close(); }
  }
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({baked, environment:meta.environment}, null, 2));
} finally { await browser?.close(); await preview.close(); }
