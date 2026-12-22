import { createHash } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { inspectPage } from 'framesheet';
import { PNG } from 'pngjs';

const reviewed = '2156c69362020ad5a4773e12257e0a386d00219f625a2fd99d747ba666662215';

function digest(png) {
  const { width, height, data } = PNG.sync.read(png);
  expect([width, height]).toEqual([1522, 558]);
  return createHash('sha256').update(data).digest('hex');
}

async function capture(browser, info, label, fault = '') {
  const page = await browser.newPage({
    viewport: { width: 480, height: 320 }, deviceScaleFactor: 1, reducedMotion: 'no-preference',
  });
  try {
    await page.goto(new URL(`?fault=${fault}`, info.project.use.baseURL).href);
    const open = page.getByRole('button', { name: 'Open dialog' });
    await expect(open).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(open).toBeFocused();
    const result = await inspectPage(page, {
      title: 'Motion settings',
      trigger: async () => {
        await page.keyboard.press('Enter');
        // Motion resolves keyframes on rAF. Hold the real WAAPI track until
        // Framesheet can seek it, without replacing the browser clock.
        await page.waitForFunction(() => {
          const [track] = document.querySelector('dialog').getAnimations();
          if (!track) return false;
          track.pause();
          track.currentTime = 0;
          return true;
        }, null, { timeout: 2000 });
      },
      duration: 0.45, frames: 10, columns: 5, tile: 288, heatFrames: 9,
      keepFrames: true, out: info.outputPath(label),
    });
    expect(result.errors).toEqual([]);
    await expect(page.getByRole('button', { name: 'Close dialog' })).toBeFocused();
    return result.images;
  } finally {
    await page.close();
  }
}

function samePixels(left, right) {
  const a = PNG.sync.read(left);
  const b = PNG.sync.read(right);
  return a.width === b.width && a.height === b.height && a.data.equals(b.data);
}

test('reviewed sheet, repeat and isolated faults', async ({ browser }, info) => {
  test.setTimeout(60000);
  const clean = await capture(browser, info, 'clean');
  expect(digest(clean.sheet), 'clean sheet differs from reviewed baseline').toBe(reviewed);
  for (const [label, fault, expectedChanges] of [
    ['repeat', '', []],
    ['midframe', 'midframe', [4]],
    ['reverse', 'reverse', [0, 1, 2, 3, 4, 5, 6, 7]],
  ]) {
    const actual = await capture(browser, info, label, fault);
    const changed = actual.frames.flatMap((png, i) => samePixels(png, clean.frames[i]) ? [] : [i]);
    const match = digest(actual.sheet) === reviewed;
    console.log({ label, match, changed });
    expect(match, label).toBe(expectedChanges.length === 0);
    expect(changed, label).toEqual(expectedChanges);
  }
});
