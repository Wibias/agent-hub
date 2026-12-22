import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { cssCause } from '../scripts/css-cause.mjs'

const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  const url = 'http://127.0.0.1/layout.css'
  await page.route('**/*', route => route.request().url() === url
    ? route.fulfill({ contentType: 'text/css', body: 'main{--size:140px}\n#box{width:var(--size)}' })
    : route.abort())
  await page.setContent('<link rel="stylesheet" href="' + url + '"><main><div id="box">a</div><div hidden>b</div></main>')
  // Generated line 2 column 6 maps to original line 4 column 1.
  const maps = new Map([[url, { version: 3, sources: ['layout.scss'], names: [], mappings: ';KAGA' }]])
  const probe = options => cssCause(page, {
    selector: '#box', property: 'width', override: '100px', metric: 'width', expected: 100, maps, ...options
  })
  const r = await probe()
  assert.equal(r.supported, true)
  assert.equal(r.before.actual, 140)
  assert.deepEqual(r.before, r.restored)
  assert.equal(r.source, null)
  assert.equal(await page.locator('#box').getAttribute('style'), null)
  assert.ok(r.candidates.some(d => d.depth === 1 && d.name === '--size'))
  const width = r.candidates.find(d => d.selector === '#box')
  assert.deepEqual(width.original, { source: 'layout.scss', line: 4, column: 1 })
  assert.equal((await probe({maps:new Map()})).candidates.find(d => d.selector === '#box').original, null)
  assert.equal((await probe({ property: '--size' })).supported, true)
  const raw = 'width: 170px !important; color:red'
  await page.locator('#box').evaluate((n,s) => n.setAttribute('style',s), raw)
  const inline = await probe()
  assert.equal(inline.before.actual, 170)
  assert.ok(inline.candidates.some(d => d.selector === '<inline>' && d.important))
  assert.equal(await page.locator('#box').getAttribute('style'), raw)
  assert.equal((await probe({ expected: 170 })).supported, false)
  assert.equal((await probe({ override: '101px' })).supported, false)
  assert.equal((await probe({ property: 'color', override: 'blue' })).supported, false)
  assert.equal((await probe({ property: '--size' })).supported, false)
  assert.equal((await probe({ property: '--unrelated' })).supported, false)
  await assert.rejects(probe({ selector: 'div' }), /got 2/)
  await assert.rejects(probe({ selector: 'aside' }), /got 0/)
  await assert.rejects(probe({ selector: '[hidden]' }), /Hidden target/)
  await assert.rejects(probe({ override: 'bogus' }), /Unsupported declaration/)
  await page.setContent('<style>#box{width:140px}#box[style]{width:100px}</style><div id="box">a</div>')
  await assert.rejects(probe(), /control changed baseline/)
  assert.equal(await page.locator('#box').getAttribute('style'), null)
  await page.setContent('<style>#box{width:100px}</style><div id="box">a</div>')
  const fixed = await probe()
  assert.equal(fixed.before.actual, 100)
  assert.equal(fixed.supported, false)
  console.log('PASS', browser.version(), JSON.stringify(r))
} finally {
  await browser.close()
}
