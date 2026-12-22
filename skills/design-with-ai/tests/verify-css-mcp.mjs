import assert from 'node:assert/strict'
import { spawn } from '../../../lib/spawn.mjs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { createInterface } from 'node:readline'

const require = createRequire(import.meta.url)
const manifest = require.resolve('chrome-devtools-mcp/package.json')
const pkg = require(manifest)
assert.equal(pkg.version, '1.17.0')
const bin = resolve(dirname(manifest), pkg.bin['chrome-devtools-mcp'])
const fixture = createServer((_, res) => {
  res.setHeader('content-type', 'text/html')
  res.end('<style>button {padding-left: 5px} .proof {padding-left: 37px}</style><button class="proof">Local probe</button>')
})
await new Promise(r => fixture.listen(0, '127.0.0.1', r))
const child = spawn(process.execPath, [bin, '--headless', '--isolated', '--no-usage-statistics',
  '--no-performance-crux', '--chrome-arg=--disable-background-networking'],
  { stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true })
const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]()
let id = 0

async function rpc(method, params, notify = false) {
  const request = { jsonrpc: '2.0', method, params }
  if (!notify) request.id = ++id
  child.stdin.write(JSON.stringify(request) + '\n')
  if (notify) return
  while (true) {
    const { value, done } = await lines.next()
    if (done) throw Error('MCP closed before reply')
    const message = JSON.parse(value)
    if (message.id !== request.id) continue
    if (message.error || message.result.isError) throw Error(value)
    return message.result
  }
}

async function call(name, args) {
  const reply = await rpc('tools/call', { name, arguments: args })
  return reply.content.map(x => x.text).join('\n')
}

const timeout = setTimeout(() => child.stdin.end(), 45000)
try {
  const init = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {},
    clientInfo: { name: 'css-test', version: '1' } })
  assert.equal(init.serverInfo.version, pkg.version)
  await rpc('notifications/initialized', {}, true)
  assert.ok((await rpc('tools/list', {})).tools.some(t => t.name === 'get_css_styles'))
  const pages = await call('new_page', { url: 'http://127.0.0.1:' + fixture.address().port })
  const pageId = Number(pages.match(/(\d+): http:/)[1])
  const snapshot = await call('take_snapshot', { pageId })
  const uid = snapshot.match(/uid=(\S+) button "Local probe"/)[1]
  const css = await call('get_css_styles', { pageId, uid })
  console.log(css)
  assert.match(css.split('.proof (index:1)')[0], /Computed styles:[\s\S]*padding-left: 37px;/)
  assert.match(css, /\.proof \(index:1\) \{\s+padding-left: 37px;/)
  assert.match(css, /\[overloaded\]\s+padding-left: 5px;/)
  console.log('PASS', pkg.version, { pageId, uid })
} finally {
  clearTimeout(timeout)
  child.stdin.end()
  fixture.close()
  fixture.closeAllConnections()
}
