import { withGuidepup } from '@guidepup/playwright'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'

if (process.platform !== 'win32' || process.env.DWA_NVDA !== '1') {
  throw Error('Run only on an isolated interactive Windows desktop with DWA_NVDA=1')
}
execFileSync('pwsh.exe', ['-NoProfile', '-Command',
  "if (Get-Process -Name nvda -ErrorAction SilentlyContinue) {throw 'NVDA is already in use'}"],
{ windowsHide: true })
process.env.GUIDEPUP_SCREEN_READERS_PATH = resolve(import.meta.dirname, 'assets')
const baseURL = 'http://127.0.0.1:4197/motion/'
export default withGuidepup({
  testMatch: 'reader.spec.mjs', timeout: 175000,
  use: { browserName: 'chromium', channel: 'chrome', baseURL,
    launchOptions: { args: ['--force-renderer-accessibility'] } },
  webServer: {
    command: 'node node_modules/vite/bin/vite.js --config motion/reader-vite.mjs',
    cwd: '../component-regression', url: baseURL, reuseExistingServer: false,
  },
})
