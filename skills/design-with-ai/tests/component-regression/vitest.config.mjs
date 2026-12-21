import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import { playwright } from '@vitest/browser-playwright';

export default defineConfig({
  server: { host: '127.0.0.1' },
  plugins: [storybookTest({ configDir: fileURLToPath(new URL('.storybook', import.meta.url)) })],
  test: {
    api: { host: '127.0.0.1', port: 61994, strictPort: true, allowWrite: true, allowExec: false },
    browser: {
      enabled: true,
      headless: true,
      api: { host: '127.0.0.1', port: 61992, strictPort: true },
      provider: playwright({
        launchOptions: {
          executablePath: process.env.COMPONENT_CHROMIUM_PATH,
          args: ['--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=localhost;127.0.0.1'],
        },
        contextOptions: { deviceScaleFactor: 1, reducedMotion: 'reduce', locale: 'en-US', serviceWorkers: 'block' },
      }),
      instances: [{ browser: 'chromium' }],
      viewport: { width: 360, height: 480 },
      screenshotDirectory: './captures/vitest',
    },
  },
});
