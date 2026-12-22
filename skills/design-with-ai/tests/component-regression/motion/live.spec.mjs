import { writeFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';

async function ready(page, fault = '') {
  await page.goto(`?fault=${fault}`);
  const open = page.getByRole('button', { name: 'Open dialog', exact: true });
  const dialog = page.getByRole('dialog', { name: 'Motion settings', exact: true });
  const close = dialog.getByRole('button', { name: 'Close dialog', exact: true });
  await expect(open).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(open).toBeFocused();
  return { open, dialog, close };
}

async function observeOpening(page, info) {
  await page.evaluate(() => {
    window.samples = new Promise(resolve => {
      document.addEventListener('click', () => {
        const dialog = document.querySelector('dialog');
        const samples = [];
        const start = performance.now();
        function sample() {
          const box = dialog.getBoundingClientRect();
          const ms = performance.now() - start;
          samples.push({
            ms, x: box.x + box.width / 2 - innerWidth / 2,
            y: box.y + box.height / 2 - innerHeight / 2,
            focus: document.activeElement.textContent.trim(),
          });
          if (ms < 550) requestAnimationFrame(sample);
          else resolve(samples);
        }
        requestAnimationFrame(sample);
      }, { once: true });
    });
  });
  await page.keyboard.press('Enter');
  const samples = await page.evaluate(() => window.samples);
  writeFileSync(info.outputPath('trajectory.json'), JSON.stringify(samples, null, 2));
  await page.screenshot({ path: info.outputPath('opened.png') });
  expect(samples.length).toBeGreaterThan(5);
  expect(samples.every(s => s.focus === 'Close dialog')).toBe(true);
  expect(Math.abs(samples.at(-1).y)).toBeLessThan(1);
  return samples;
}

function trajectoryFault(samples) {
  if (samples.some(s => Math.abs(s.x) > 1)) return 'lateral shift';
  if (samples.some(s => s.y < -1)) return 'from above';
  if (!samples.some(s => s.y > 32) || !samples.some(s => s.y > 4 && s.y < 32)) return 'missing travel';
  if (samples.some((s, i) => i && s.y > samples[i - 1].y + 1)) return 'backtrack';
  return null;
}

for (const [label, fault, expected] of [
  ['clean', '', null], ['repeat', '', null],
  ['reverse', 'reverse', 'from above'], ['midframe', 'midframe', 'lateral shift'],
]) {
  test(label, async ({ page }, info) => {
    const { dialog, open, close } = await ready(page, fault);
    const samples = await observeOpening(page, info);
    expect(trajectoryFault(samples)).toBe(expected);
    await expect(close).toBeFocused();
    await page.keyboard.press(label === 'repeat' ? 'Escape' : 'Enter');
    await expect(dialog).toBeHidden();
    await expect(open).toBeFocused();
  });
}

test('reduced motion', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { open } = await ready(page);
  const samples = await observeOpening(page, info);
  expect(samples.every(s => Math.abs(s.x) < 1 && Math.abs(s.y) < 1)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(open).toBeFocused();
});

test('Escape reverses from the current position', async ({ page }) => {
  const { dialog, open } = await ready(page, 'interrupt');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => {
    const [opening] = document.querySelector('dialog').getAnimations();
    if (!(opening?.currentTime > 180 && opening.currentTime < 330)) return false;
    opening.pause();
    return true;
  }, null, { timeout: 2000 });
  await dialog.evaluate(element => {
    window.reversePath = [];
    element.addEventListener('cancel', () => {
      const [opening] = element.getAnimations();
      opening.play();
      function record() {
        if (!element.open) return;
        window.reversePath.push(element.getBoundingClientRect().top);
        requestAnimationFrame(record);
      }
      record();
    }, { once: true, capture: true });
  });
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(open).toBeFocused();
  const path = await page.evaluate(() => window.reversePath);
  expect(path.length).toBeGreaterThan(3);
  expect(path.at(-1) - path[0]).toBeGreaterThan(15);
  expect(path.every((y, i) => !i || y >= path[i - 1] - 4)).toBe(true);
});

test('rapid reopen interrupts entrance', async ({ page }, info) => {
  const { dialog, open, close } = await ready(page);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => {
    const box = document.querySelector('dialog').getBoundingClientRect();
    const y = box.top + box.height / 2 - innerHeight / 2;
    return y > 12 && y < 62;
  }, null, { timeout: 2000 });
  await page.keyboard.press('Escape');
  await expect(open).toBeFocused();
  expect(trajectoryFault(await observeOpening(page, info))).toBeNull();
  await expect(close).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden();
  await expect(open).toBeFocused();
});

for (const fault of ['focus', 'restore']) {
  test(`catch ${fault} fault`, async ({ page }, info) => {
    const { dialog, open, close } = await ready(page, fault);
    await page.keyboard.press('Enter');
    await expect(dialog).toBeVisible();
    if (fault === 'focus') {
      await expect(dialog.getByRole('heading', { name: 'Motion settings' })).toBeFocused();
      await expect(close).not.toBeFocused();
    } else {
      await expect(close).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(page.locator('body')).toBeFocused();
      await expect(open).not.toBeFocused();
    }
    await page.screenshot({ path: info.outputPath('fault.png') });
    const active = await page.evaluate(() => document.activeElement.tagName);
    console.log({ fault, active });
  });
}
