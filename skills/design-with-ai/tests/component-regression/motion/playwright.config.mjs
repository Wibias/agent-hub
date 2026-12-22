import { defineConfig } from '@playwright/test';
import { LAUNCH_ARGS } from 'framesheet';

const baseURL = 'http://127.0.0.1:4174/motion/';
export default defineConfig({
  testDir: '.',
  outputDir: '../evidence/motion',
  workers: 1,
  reporter: 'list',
  use: {
    headless: true, viewport: { width: 480, height: 320 }, deviceScaleFactor: 1,
    baseURL, reducedMotion: 'no-preference', screenshot: 'only-on-failure',
  },
  globalSetup: './server.mjs',
  projects: [
    { name: 'framesheet', testMatch: 'sheet.spec.mjs',
      use: { browserName: 'chromium', launchOptions: { args: LAUNCH_ARGS } } },
    ...['chromium', 'firefox', 'webkit'].map(browserName => ({
      name: browserName, testMatch: 'live.spec.mjs', use: { browserName },
    })),
  ],
});
