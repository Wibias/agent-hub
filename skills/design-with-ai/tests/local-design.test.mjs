import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const tool = fileURLToPath(new URL('../scripts/local-design.mjs', import.meta.url))

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'local design test-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  function put(file, content = '') {
    const path = join(root, 'node_modules', file)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, content)
    return path
  }
  function call(...args) {
    const result = spawnSync(process.execPath, [tool, ...args], {
      env: { ...process.env, AGENTHUB_DESIGN_TOOLS: root },
      cwd: root, encoding: 'utf8', windowsHide: true, timeout: 10000,
    })
    assert.ifError(result.error)
    return result
  }
  return { put, call }
}

test('scene and Pretext can be used without installing the other group', t => {
  const { put, call } = fixture(t)
  const blender = put('@el4cteo/blender-skills/skills/blender-core/scripts/run_in_blender.py')
  const gltf = put('@gltf-transform/cli/bin/cli.js', 'process.exitCode = 7')
  assert.deepEqual(JSON.parse(call('status', 'scene').stdout), { blender, gltf })
  assert.equal(call('gltf', 'inspect', 'two words.glb').status, 7)
  const entry = put('@chenglou/pretext/dist/layout.js')
  assert.equal(call('pretext').stdout.trim(), entry)
  assert.match(call('status', 'ui').stderr, /Missing local tool/)
  assert.notEqual(call('status', 'constructor').status, 0)
})

test('refuse external, authenticated and non-HTTP targets before launching anything', t => {
  const { call } = fixture(t)
  for (const url of ['https://localhost.example/', 'http://user@127.0.0.1/', 'file:///tmp/x']) {
    assert.match(call('critique', url, 'out').stderr, /credential-free loopback/)
  }
  assert.match(call('pencil', 'import', 'https://example.com').stderr, /local file/)
  assert.match(call('pencil', 'eval', 'x').stderr, /local file/)
})

test('loopback cannot fall back to an unknown Motion Debugger launcher', t => {
  const { put, call } = fixture(t)
  put('motion-debugger/build/cli/agenthub-sandbox.js', 'process.exitCode = 0')
  const result = call('critique', 'http://127.0.0.1:8123', 'report')
  assert.equal(result.status, 1)
  assert.match(result.stderr, /Unrecognized Motion Debugger/)
})

test('Rive requires a real local project and only accepts offline checks', t => {
  const { put, call } = fixture(t)
  put('../show/rive.yaml', 'name: show')
  for (const flags of [
    ['--publish'], ['--verify', '--publish=web'], ['--rev=private.rev'], ['--serve'],
    ['--screenshot', '--allow-net'], ['--screenshot=//remote/output'], ['--data=phase=1'],
  ]) {
    assert.match(call('rive', 'show', ...flags).stderr, /offline checks/)
  }
  assert.match(call('rive', 'https://example.com', '--verify').stderr, /local Rive project/)
  assert.match(call('rive', 'missing', '--verify').stderr, /local Rive project/)
  assert.match(call('rive', 'show', '--verify').stderr, /Missing local tool/)
  put('../rive/rive.exe', 'unreviewed')
  assert.match(call('rive', 'show', '--advance=8', '--data=phase=2', '--screenshot').stderr,
    /Unrecognized Rive/)
})

test('Rive accepts absolute capture paths but refuses URI, UNC and drive-relative output', t => {
  const { put, call } = fixture(t)
  const project = dirname(put('../Local Scene/rive.yaml', 'name: show'))
  const captures = ['--data=phase=1', '--advance=2', '--data=phase=2', '--advance=10',
    '--viewport=640x216', '--screenshot=C:\\My shots\\live.png', '--semantics=C:/My shots/live.json',
    '--data-dump=' + join(project, 'state.json')]
  // Valid arguments reach the binary pin. Never execute an unreviewed CLI.
  put('../rive/rive.exe', 'unreviewed')
  assert.match(call('rive', project, ...captures).stderr, /Unrecognized Rive/)
  for (const flag of ['--screenshot=\\\\server\\share\\live.png', '--data-dump=file:///release.json',
    '--semantics=https://example.com/data', '--screenshot=x://remote/live.png', '--data-dump=D:state.json']) {
    assert.match(call('rive', project, flag).stderr, /offline checks/, flag)
  }
})
