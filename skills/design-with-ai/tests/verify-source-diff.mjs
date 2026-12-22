import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { designSourceDiff } from '../scripts/design-source-diff.mjs'

const viewport = { width: 320, height: 640 }
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport })
  await page.setContent(`<button data-at="card.jsx:7-7" data-in="Card"
    style="width: 80px; white-space: nowrap">A long unbroken button name</button>
    <p></p><p></p><div style="opacity:0">Hidden</div><aside>Visible</aside>`)
  const run = regions => designSourceDiff(page, { viewport, regions })
  const { findings, mappings } = await run([
    { selector: 'button', noOverflow: true, styles: { width: '120px' } },
    { selector: 'p', noOverflow: true },
    { selector: '#absent', noOverflow: true },
    { selector: 'div', noOverflow: true },
    { selector: 'aside', noOverflow: true },
  ])
  assert.deepEqual(findings.map(f => [f.property, f.actual]), [
    ['width', '80px'], ['overflow', true], ['matches', 2], ['matches', 0], ['visible', false],
  ])
  assert.equal(findings[0].source, 'card.jsx:7-7')
  assert.equal(findings[1].component, 'Card')
  assert.equal(mappings.at(-1).source, null)
  const region = { selector: 'button', rect: { width: 80 } }
  assert.deepEqual((await run([region])).findings, [])
  for (const invalid of [[], [region, region], [{ selector: 'p', styles: 'bad' }]]) {
    await assert.rejects(run(invalid), /Expected/)
  }
  await page.setViewportSize({ width: 768, height: 640 })
  await assert.rejects(run([region]), /viewport mismatch/)
} finally {
  await browser.close()
}
