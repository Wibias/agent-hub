import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { cp, mkdir, readFile, realpath, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { inspectStaticTiles } from '../scripts/check-static-tiles.mjs'

const [nativeArg, outputArg, runtimeArg, chromeArg] = process.argv.slice(2)
if (!nativeArg || !outputArg || !runtimeArg || !chromeArg) {
  throw new Error('Usage: node verify-static-tiles.mjs <native-tiles-dir> <new-evidence-dir> <npm-project-dir> <chrome-executable>')
}
const native = await realpath(nativeArg)
const output = resolve(outputArg)
const runtime = await realpath(runtimeArg)
const chrome = await realpath(chromeArg)
const outputParent = await realpath(dirname(output))
const outputPath = relative(native, join(outputParent, basename(output)))
assert.ok(outputPath === '..' || outputPath.startsWith('..' + sep) || isAbsolute(outputPath),
  `Evidence directory must be outside ${native}`)
const viewer = fileURLToPath(new URL('./static-tiles-viewer.html', import.meta.url))
const require = createRequire(join(runtime, 'package.json'))
const packageVersions = {
  '3d-tiles-renderer': '0.5.5',
  'three': '0.187.0',
  'playwright-core': '1.61.1',
}
for (const [name, version] of Object.entries(packageVersions)) {
  const file = join(runtime, 'node_modules', name, 'package.json')
  assert.equal(JSON.parse(await readFile(file, 'utf8')).version, version, name)
}
const { chromium } = require('playwright-core')
const run = promisify(execFile)
const tileDirectory = join(output, 'tiles')
const nested = join(tileDirectory, 'nested')
const manifestName = 'tileset.json'
const broken = 'missing-root.glb'

await mkdir(output)
await mkdir(tileDirectory)
await cp(native, nested, { recursive: true, errorOnExist: true, force: false })
const writeJson = (file, value) => writeFile(file, JSON.stringify(value, null, 2) + '\n')
const nativeAudit = await inspectStaticTiles(join(native, manifestName))
const landscape = JSON.parse(await readFile(join(nested, manifestName), 'utf8'))
assert.equal(landscape.root.content.uri, 'root.glb', 'Expected the Obj2Tiles landscape fixture')

// Obj2Tiles writes null for unused properties. Omit those fields in the
// nested fixture, preserving geometry, refinement, transforms and tile URIs.
function omitUnused(tile) {
  for (const key of ['transform', 'children']) {
    if (tile[key] === null) delete tile[key]
  }
  for (const child of tile.children ?? []) omitUnused(child)
}
omitUnused(landscape.root)
await writeJson(join(nested, manifestName), landscape)
await writeJson(join(nested, 'bad.json'), {
  ...landscape,
  root: { ...landscape.root, content: { uri: broken } },
})
function wrapper(name) {
  return {
    asset: { version: '1.1' },
    geometricError: landscape.geometricError,
    root: {
      geometricError: landscape.root.geometricError,
      boundingVolume: landscape.root.boundingVolume,
      refine: 'REPLACE',
      // The Z-up OBJ became -Y-up in tile coordinates. Restore +Z for this fixture.
      transform: [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1],
      content: { uri: `nested/${name}` },
    },
  }
}
await writeJson(join(tileDirectory, manifestName), wrapper(manifestName))
await writeJson(join(tileDirectory, 'bad.json'), wrapper('bad.json'))
const audit = await inspectStaticTiles(join(tileDirectory, manifestName))
assert.equal(audit.tilesets, 2)
assert.equal(audit.glbs, 85)
assert.equal(audit.glbsWithImages, audit.glbs)
assert.deepEqual(audit.glbsByDepth, { 1: 1, 2: 4, 3: 16, 4: 64 })
const report = {
  nativeAudit, audit, packageVersions, states: {}, gpu: {},
  responses: [], failedRequests: [], pageErrors: [], blockedRequests: [],
}
await assert.rejects(inspectStaticTiles(join(tileDirectory, 'bad.json')), error => {
  report.badAudit = error.message.replaceAll(output, '<evidence>')
  return error.message.includes(broken) && error.cause?.code === 'ENOENT'
})

const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.glb': 'model/gltf-binary',
}
const vendor = join(runtime, 'node_modules')
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://127.0.0.1')
    if (url.pathname === '/favicon.ico') {
      res.writeHead(204).end()
      return
    }
    let file = viewer
    if (url.pathname !== '/') {
      const base = url.pathname.startsWith('/tiles/') ? tileDirectory
        : /^\/vendor\/(?:three\/(?:build|examples\/jsm)\/|3d-tiles-renderer\/build\/)/.test(url.pathname)
          ? vendor : null
      if (!base) throw new Error('Path outside the preview')
      file = await realpath(resolve(base, decodeURIComponent(url.pathname.split('/').slice(2).join('/'))))
      const path = relative(base, file)
      if (path === '..' || path.startsWith('..' + sep) || isAbsolute(path)) {
        throw new Error('Path outside the preview')
      }
    }
    const type = mime[extname(file)]
    if (req.method !== 'GET' || !type) throw new Error('Unsupported request')
    const body = await readFile(file)
    res.writeHead(200, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', Connection: 'close' }).end(body)
  } catch {
    res.writeHead(404).end('Missing preview file')
  }
})

async function gpu(label) {
  try {
    const { stdout } = await run('nvidia-smi', [
      '--query-gpu=timestamp,name,driver_version,memory.total,memory.used,utilization.gpu',
      '--format=csv',
    ], { windowsHide: true, timeout: 5000 })
    report.gpu[label] = stdout.trim().split(/\r?\n/)
  } catch (error) {
    report.gpu[label] = { unavailable: error.code ?? error.message }
  }
}

await new Promise((resolveListen, rejectListen) => {
  server.once('error', rejectListen)
  server.listen(0, '127.0.0.1', resolveListen)
})
const origin = `http://127.0.0.1:${server.address().port}`
let browser
try {
  await gpu('desktopBefore')
  const profileTemp = join(output, 'chrome-temp')
  await mkdir(profileTemp)
  Object.assign(process.env, { TMP: profileTemp, TEMP: profileTemp, TMPDIR: profileTemp })
  browser = await chromium.launch({
    executablePath: chrome,
    headless: true,
    args: ['--disable-background-networking'],
  })
  report.chrome = browser.version()
  const context = await browser.newContext({ viewport: { width: 960, height: 640 }, serviceWorkers: 'block' })
  await context.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin === origin) return route.continue()
    report.blockedRequests.push(url.origin)
    return route.abort()
  })
  const page = await context.newPage()
  page.on('response', response => {
    report.responses.push([new URL(response.url()).pathname, response.status()])
  })
  page.on('requestfailed', req => report.failedRequests.push([new URL(req.url()).pathname, req.failure()?.errorText]))
  page.on('pageerror', error => report.pageErrors.push(error.message))
  await page.goto(origin)
  await page.waitForFunction(() => Boolean(window.tileTest), null, { timeout: 45000 })
  report.browser = await page.evaluate(() => ({
    hardware: tileTest.hardware,
    threeRevision: tileTest.revision,
  }))

  async function capture(label, distance) {
    try {
      if (distance) await Promise.all([page.evaluate(value => tileTest.sweep(value), distance), gpu(`${label}Sweep`)])
      await page.waitForFunction(() => tileTest.settled() && tileTest.state().triangles > 0, null, { timeout: 15000 })
    } finally {
      report.states[label] = await page.evaluate(() => tileTest.state())
      report.good = await page.evaluate(() => ({ errors: tileTest.errors, loads: tileTest.loads }))
    }
    await Promise.all([page.screenshot({ path: join(output, label + '.png') }), gpu(label)])
  }
  await capture('far')
  await capture('middle', 330)
  await capture('detail', 172)
  await capture('near', 86)
  await capture('farAgain', 1400)
  await page.setViewportSize({ width: 800, height: 560 })
  await capture('resizedFar')

  const { far, middle, detail, near, farAgain, resizedFar } = report.states
  assert.deepEqual(far.visible, ['/tiles/nested/root.glb'])
  assert.ok(middle.visible.some(uri => uri.includes('/LOD-2/')), 'Expected coarse spatial tiles')
  assert.ok(detail.visible.some(uri => uri.includes('/LOD-1/')), 'Expected intermediate spatial tiles')
  assert.ok(near.visible.some(uri => uri.includes('/LOD-0/')), 'Expected finest tiles')
  assert.ok(near.triangles > detail.triangles && detail.triangles > middle.triangles
    && middle.triangles > far.triangles,
    'Expected successively more terrain triangles at closer distances')
  assert.deepEqual(farAgain.visible, far.visible)
  assert.deepEqual(resizedFar.visible, far.visible)
  assert.equal(farAgain.triangles, far.triangles)
  assert.equal(resizedFar.blankFrames, 0, 'Terrain vanished after first paint')
  assert.ok(near.textures > 1, 'Expected uploaded textures')
  assert.deepEqual(report.good.errors, [])
  assert.ok(report.good.loads.includes('/tiles/nested/tileset.json'), 'Nested tileset never loaded')
  assert.ok(report.responses.every(([, status]) => status === 200 || status === 204))
  await page.evaluate(() => tileTest.dispose())

  await page.goto(origin + '/?bad')
  await page.waitForFunction(name => window.tileTest?.errors.some(error => error.url.endsWith('/' + name)),
    broken, { timeout: 45000 })
  report.badRenderer = await page.evaluate(() => tileTest.errors)
  assert.ok(report.responses.some(([url, status]) => url.endsWith('/' + broken) && status === 404))
  await page.evaluate(() => tileTest.dispose())
  assert.deepEqual(report.pageErrors, [])
  assert.deepEqual(report.blockedRequests, [])
  report.passed = true
} finally {
  try {
    await browser?.close()
  } finally {
    server.closeAllConnections()
    await new Promise(resolveClose => server.close(resolveClose))
    await writeJson(join(output, 'report.json'), report)
  }
}
console.log(`PASS: nested landscape, reversible LoD, resize, and bad URI (${join(output, 'report.json')})`)
