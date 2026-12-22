import { execFileSync } from 'node:child_process'
import { nvdaTest } from '@guidepup/playwright'
import { expect } from '@playwright/test'

const title = 'DWA reader ' + process.pid + ' test'
function checkWindow(activate = false) {
  execFileSync('pwsh.exe', ['-NoProfile', '-Command', `
    Add-Type -Namespace Reader -Name Guard -MemberDefinition '[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern System.IntPtr GetForegroundWindow(); [System.Runtime.InteropServices.DllImport("user32.dll")] public static extern void SwitchToThisWindow(System.IntPtr hwnd, bool altTab);'
    $window = @(Get-Process chrome | Where-Object { $_.MainWindowTitle -like '${title}*' })
    if ($window.Count -ne 1) {throw 'Expected one test window'}
    if ($${activate} -and $window[0].MainWindowHandle -ne [Reader.Guard]::GetForegroundWindow()) {
      [Reader.Guard]::SwitchToThisWindow($window[0].MainWindowHandle, $true)
      Start-Sleep -Milliseconds 750
    }
    $deadline = [DateTime]::UtcNow.AddSeconds(${activate ? 120 : 3})
    while ($window[0].MainWindowHandle -ne [Reader.Guard]::GetForegroundWindow()) {
      if ([DateTime]::UtcNow -gt $deadline) { throw 'Focus the DWA reader test window' }
      Start-Sleep -Milliseconds 250
    }
  `], { windowsHide: true })
}

const test = nvdaTest.extend({
  page: async ({ page }, use) => {
    await page.goto('./')
    await expect(page.getByRole('button', { name: 'Open dialog' })).toBeVisible()
    await page.evaluate(value => { document.title = value }, title)
    await page.bringToFront()
    console.log('Keep this Chrome test window active:', title)
    checkWindow(true)
    await use(page)
  },
})
test.use({ nvdaStartOptions: { capture: true } })

test('NVDA announces dialog title, close control and return to opener', async ({ page, nvda }) => {
  const opener = page.getByRole('button', { name: 'Open dialog' })
  const close = page.getByRole('button', { name: 'Close dialog' })
  checkWindow()
  await nvda.capture(() => page.bringToFront(), { capture: true })
  checkWindow()
  const initial = await nvda.capture(() => page.keyboard.press('Tab'), { capture: true, captureOptions: { initialTimeout: 3000 } })
  expect(/Open dialog/i.test(initial.spokenPhrase)).toBe(true)
  await expect(opener).toBeFocused()
  const listen = async key => {
    checkWindow()
    expect(await page.evaluate(() => document.hasFocus())).toBe(true)
    const result = await nvda.capture(() => page.keyboard.press(key), {
      capture: true, captureOptions: { initialTimeout: 2500 },
    })
    return result.spokenPhrase
  }
  const opened = await listen('Enter')
  await expect(close).toBeFocused()
  console.log('dialog speech sequence', opened.match(/Motion settings|Close dialog|button|heading|dialog/gi))
  expect(/Motion settings[\s\S]*Close dialog/i.test(opened)).toBe(true)
  if ((opened.match(/Motion settings/gi) ?? []).length > 1) {
    test.info().annotations.push({ type: 'review', description: 'Repeated dialog title in NVDA relay' })
    console.warn('REVIEW repeated dialog title in NVDA relay')
  }
  const closed = await listen('Escape')
  await expect(opener).toBeFocused()
  console.log('opener', /Open dialog/i.test(closed))
  expect(/Open dialog/i.test(closed)).toBe(true)
})
