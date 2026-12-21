import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

const port = process.argv[2] ?? '61991';
assert.match(port, /^[1-9][0-9]{0,4}$/u);
assert.ok(Number(port) <= 65535);
const origin = `http://127.0.0.1:${port}`;
mkdirSync('captures', { recursive: true });
const out = mkdtempSync(join('captures', 'storybook-'));
const executablePath = process.env.COMPONENT_CHROMIUM_PATH;
const browser = await chromium.launch({ executablePath });
const report = { chromium: browser.version(), origin, blockedRequests: [], viewports: {} };

function compare(baseline, candidate, expectChange) {
  const child = spawnSync(process.execPath, [
    'scripts/compare-component-pngs.mjs', baseline, candidate, `${candidate}.diff.png`,
  ], { encoding: 'utf8' });
  assert.ifError(child.error);
  assert.equal(child.status, expectChange ? 1 : 0, child.stderr || child.stdout);
  return JSON.parse(child.stdout);
}

try {
  const context = await browser.newContext({
    viewport: { width: 360, height: 480 },
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
    locale: 'en-US',
    serviceWorkers: 'block',
  });
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    report.blockedRequests.push(url.origin);
    return route.abort();
  });
  await context.routeWebSocket('**/*', socket => {
    const url = new URL(socket.url());
    if (url.protocol === 'ws:' && url.host === new URL(origin).host) return socket.connectToServer();
    report.blockedRequests.push(url.origin);
    socket.close();
  });

  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`${origin}/?path=/story/field-action--clean-light`);
  const manager = page.frameLocator('#storybook-preview-iframe');
  await manager.getByRole('button', { name: 'Save changes' }).waitFor();
  report.managerStory = 'field-action--clean-light';

  async function open(id, focus = false) {
    const response = await page.goto(`${origin}/iframe.html?id=field-action--${id}&viewMode=story`);
    assert.ok(response?.ok());
    assert.equal(new URL(page.url()).origin, origin);
    const component = page.locator('[data-fixture]');
    await component.waitFor();
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    if (focus) {
      await page.keyboard.press('Tab');
      assert.equal(await page.locator('button.action').evaluate(button => document.activeElement === button), true);
    }
    return component;
  }

  async function capture(id, label, focus) {
    const component = await open(id, focus);
    const file = join(out, `${label}.png`);
    await component.screenshot({ path: file, animations: 'disabled', scale: 'css' });
    return file;
  }

  for (const width of [360, 900]) {
    await page.setViewportSize({ width, height: 480 });
    const evidence = report.viewports[width] = {};
    for (const [label, clean, defect, focus] of [
      ['focus', 'clean-light', 'defect-focus', true],
      ['type', 'clean-light', 'defect-type', false],
      ['spacing', 'clean-light', 'defect-spacing', false],
      ['loading', 'clean-loading', 'defect-loading', false],
      ['theme', 'clean-dark', 'defect-theme', false],
      ['override', 'clean-light', 'defect-override', false],
      ['name', 'clean-light', 'defect-name', false],
    ]) {
      const base = await capture(clean, `${width}-${label}-clean`, focus);
      const changed = await capture(defect, `${width}-${label}-defect`, focus);
      // Font changes can change the crop dimensions. The CLI reports those as drift too.
      evidence[label] = compare(base, changed, true);
    }
    const repeat = await capture('clean-light', `${width}-focus-repeat`, true);
    evidence.control = compare(join(out, `${width}-focus-clean.png`), repeat, false);

    await open('clean-light', true);
    const button = page.getByRole('button', { name: 'Save changes' });
    for (const key of ['Enter', 'Space']) {
      await page.keyboard.press(key);
      await page.getByRole('status').getByText('Saving').waitFor();
      assert.equal(await button.getAttribute('aria-busy'), 'true');
      await page.getByRole('status').getByText('Saved').waitFor();
      assert.equal(await button.getAttribute('aria-busy'), null);
      assert.equal(await button.evaluate(element => document.activeElement === element), true);
    }
    evidence.keyboard = 'Tab, Enter, Space; loading, recovery and retained focus';
  }
  assert.deepEqual(errors, []);
  writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2));
  console.log(out);
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser.close();
}
