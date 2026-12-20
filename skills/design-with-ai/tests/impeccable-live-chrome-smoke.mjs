#!/usr/bin/env node
// Real isolated Chrome smoke for the optional internal Impeccable Live overlay.
// This proves script initialization and visible overlay, not variant acceptance.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const serverScript = path.join(root, 'internal/impeccable/scripts/live-server.mjs');
const playwrightRoot = process.env.DWA_PLAYWRIGHT_ROOT;
const chrome = process.env.CHROME_PATH;
assert.ok(playwrightRoot && existsSync(path.join(playwrightRoot, 'index.mjs')));
assert.ok(chrome && existsSync(chrome));
const { chromium } = await import(pathToFileURL(path.join(playwrightRoot, 'index.mjs')).href);

function ready(child) {
  return new Promise((resolve, reject) => {
    let output = '', errors = '', finished = false;
    const timer = setTimeout(() => end(new Error('Live helper startup timed out')), 12000);
    const end = (err, value) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      if (err) reject(new Error(err.message + ': ' + errors.slice(-500)));
      else resolve(value);
    };
    child.stderr.on('data', chunk => { errors += chunk.toString(); });
    child.stdout.on('data', chunk => {
      output += chunk.toString();
      const p = output.match(/Impeccable live server running on http:\/\/localhost:(\d+)/);
      const t = output.match(/Token: ([0-9a-f-]{36})/i);
      if (p && t) end(null, { port: Number(p[1]), token: t[1] });
    });
    child.once('error', err => end(err));
    child.once('exit', code => end(new Error('Live helper exited before ready: ' + code)));
  });
}

const project = mkdtempSync(path.join(tmpdir(), 'dwa-live-chrome-'));
writeFileSync(path.join(project, 'index.html'), '<main><button id="fixture">Local fixture</button></main>');
const helper = spawn(process.execPath, [serverScript], {
  cwd: project, stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...process.env, IMPECCABLE_NO_UPDATE_CHECK: '1' },
  windowsHide: true,
});
let browser;
try {
  const { port, token } = await ready(helper);
  browser = await chromium.launch({
    executablePath: chrome, headless: true,
    args: ['--no-first-run', '--no-default-browser-check'],
  });
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  const extraScripts = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path === '/detect.js' || path === '/modern-screenshot.js') extraScripts.push(path);
  });
  // A data: document has an opaque origin: modern Chrome may reject local
  // network script loads from it. Navigate to the loopback helper first and
  // replace that document with a minimal fixture in the *same origin*.
  const helperOrigin = 'http://127.0.0.1:' + port;
  assert.equal((await page.request.get(helperOrigin + '/live.js')).status(), 401);
  const poll = params => page.request.get(helperOrigin + '/poll', { params: { token, ...params }, timeout: 3000 });
  assert.equal((await poll({ token: 'wrong', timeout: '1' })).status(), 401);
  assert.deepEqual(await (await poll({ timeout: '5', leaseMs: '600000' })).json(), { type: 'timeout' });
  for (const timeout of ['0', '-1', '1.5', '12ms', '600001']) {
    assert.equal((await poll({ timeout })).status(), 400, 'invalid timeout ' + timeout);
  }
  assert.equal((await poll({ timeout: '5', leaseMs: '600001' })).status(), 400);
  await page.goto(helperOrigin + '/health');
  await page.setContent('<!DOCTYPE html><html><body><main><button id="fixture">Local fixture</button></main></body></html>');
  const scriptUrl = helperOrigin + '/live.js?token=' + encodeURIComponent(token);
  const source = await page.request.get(scriptUrl);
  assert.equal(source.status(), 200, 'tokenized Live asset must be available before browser injection');
  await page.addScriptTag({ url: scriptUrl });
  await page.waitForFunction(() =>
    window.__IMPECCABLE_LIVE_INIT__ === true &&
    !!document.getElementById('impeccable-live-global-bar'), null, { timeout: 12000 });
  assert.equal(await page.locator('#fixture').count(), 1, 'must preserve product content');
  assert.equal(errors.length, 0, 'browser script must not raise page exceptions: ' + errors.join('; '));
  const state = await page.evaluate(() => ({
    initialized: window.__IMPECCABLE_LIVE_INIT__,
    overlay: !!document.getElementById('impeccable-live-global-bar'),
    tokenExposed: Object.prototype.hasOwnProperty.call(window, '__IMPECCABLE_TOKEN__'),
  }));
  assert.equal(state.initialized, true);
  assert.equal(state.overlay, true);
  assert.equal(state.tokenExposed, false, 'script must clear token-bearing bootstrap global');
  assert.equal(await page.evaluate(() => window.__IMPECCABLE_COMMAND_PREFIX__), '$design-with-ai ',
    'Live UI must recommend the canonical DWA command rather than retired $impeccable');
  await page.evaluate(() => {
    window.addEventListener('message', event => {
      if (event.source === window && event.data?.source === 'impeccable-results') window.detectorRan = true;
    });
  });
  await page.locator('#impeccable-live-detect-toggle').click({ timeout: 5000 });
  await page.waitForFunction(() => window.detectorRan, null, { timeout: 10000 });
  assert.equal(await page.evaluate(() => document.documentElement.hasAttribute('data-impeccable-extension')), false);
  await page.locator('#impeccable-live-detect-toggle').click();
  // Exercise the real screenshot helper without forwarding a generation request.
  let captures = 0;
  await page.route('**/events?*', route => {
    const request = route.request();
    if (request.method() !== 'POST') return route.continue();
    if (request.postDataJSON().type === 'generate') captures++;
    return route.fulfill({ json: { ok: true }, headers: { 'Access-Control-Allow-Origin': helperOrigin } });
  });
  const pick = page.locator('#impeccable-live-pick-toggle');
  if (await pick.getAttribute('data-active') !== 'true') await pick.click();
  await page.locator('#fixture').click({ timeout: 5000 });
  await page.getByRole('button', { name: 'Generate variants', exact: true }).click({ timeout: 5000 });
  await page.locator('#impeccable-live-shader').waitFor({ state: 'attached', timeout: 10000 });
  assert.equal(captures, 1, 'a single generation request was intercepted');
  assert.equal(await page.evaluate(() => Object.hasOwn(window, 'modernScreenshot')), false);
  assert.deepEqual(extraScripts, [], 'Live tools must run from the token-protected bundle');
  assert.deepEqual(errors, []);
  await context.close();
  console.log('PASS: isolated Chrome verified poll bounds, Live overlay, bundled detection and screenshot capture.');
} finally {
  if (browser) await browser.close().catch(() => {});
  if (helper.exitCode === null) helper.kill('SIGTERM');
  if (helper.exitCode === null) await Promise.race([
    once(helper, 'exit').catch(() => {}),
    new Promise(resolve => setTimeout(resolve, 1500)),
  ]);
  rmSync(project, { recursive: true, force: true });
}
