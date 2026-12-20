import test from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { cpSync, mkdtempSync, rmSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { checkProject, endpoint, matchesProject, proxyEnv } from '../scripts/unreal-shot.mjs'
import { prepare } from '../scripts/enginewire-msvc.mjs'

const pin = '0.6.1-beta-c'

test('only the exact editor project argument qualifies for a local token', () => {
  const editor = '"C:\\Epic Games\\UnrealEditor-Cmd.exe" '
  const shot = 'C:\\Scene folder\\Bühne.uproject'
  assert.ok(matchesProject(editor + '"c:/Scene folder/Bühne.uproject" -Unattended', shot))
  assert.ok(matchesProject('UE.exe C:/A/Stage.uproject', 'c:\\A\\Stage.uproject'))
  for (const arg of ['"other.uproject" -log="' + shot + '"', '"' + shot + '.tmp"', '"' + shot + '"x',
    '-project="' + shot + '"', shot, '']) assert.equal(matchesProject(editor + arg, shot), false)
})

test('compatibility edits require the pinned descriptor and an explicit mode', t => {
  const folder = mkdtempSync(join(tmpdir(), 'compat-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  writeFileSync(join(folder, 'EngineWire.uplugin'), JSON.stringify({ VersionName: pin }))
  assert.throws(() => prepare(folder, 'force'), /Usage/)
  assert.throws(() => prepare(folder, 'apply'), /descriptor/)
})

test('reject unrelated EngineWire source drift before any compatibility edit', {
  skip: !process.env.ENGINEWIRE_TEST_PLUGIN && 'Set ENGINEWIRE_TEST_PLUGIN to the original pinned plugin.',
}, t => {
  const folder = mkdtempSync(join(tmpdir(), 'wire-source-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  cpSync(process.env.ENGINEWIRE_TEST_PLUGIN, folder, { recursive: true })
  const pending = prepare(folder).files
  assert.equal(pending.length, 8)
  const snapshot = () => pending.map(name => readFileSync(join(folder, 'Source', name)))
  const before = snapshot()
  const other = join(folder, 'Source/EngineWire/Public/EngineWireLog.h')
  const original = readFileSync(other)
  const changed = Buffer.concat([original, Buffer.from('\n// local edit\n')])
  writeFileSync(other, changed)
  for (const mode of ['check', 'apply']) {
    assert.throws(() => prepare(folder, mode), /source tree/i)
    assert.deepEqual(snapshot(), before)
    assert.deepEqual(readFileSync(other), changed)
  }
  writeFileSync(other, original)
  assert.deepEqual(prepare(folder, 'apply').files, pending)
  assert.deepEqual(prepare(folder, 'apply').files, [])
  writeFileSync(join(folder, 'Source/EngineWire/Private/Extra.cpp'), '// extra source')
  assert.throws(() => prepare(folder), /source tree/i)
})

test('reject a stale endpoint, an unpinned peer and invalid ports', () => {
  const valid = { state: 'listening', pid: 987, port: 43210, pluginVersion: pin }
  assert.deepEqual(endpoint(valid), { pid: 987, port: 43210 })
  for (const change of [{ state: 'closed_cleanly' }, { pluginVersion: 'older' },
    { pid: -1 }, { port: 0 }, { port: 65536 }, { port: '3000' }, { pid: '987' }]) {
    assert.throws(() => endpoint({ ...valid, ...change }))
  }
})

test('child only gets the chosen local peer and project-specific cache', () => {
  const folder = join(tmpdir(), 'Local Shot')
  const env = proxyEnv(folder, 51000, { UNREAL_MCP_ALLOW_REMOTE_TOKEN: '1', UNREAL_MCP_URL: 'https://remote',
    MCP_AUTOMATION_CAPABILITY_TOKEN: 'discard', UE_PROJECT_PATH: 'other', NODE_OPTIONS: 'unsafe',
    UNREAL_MCP_PROXY_CACHE: 'shared', HTTP_PROXY: 'remote', EXTRA: 'unused' })
  assert.equal(env.UE_PROJECT_PATH, folder)
  assert.equal(env.UNREAL_MCP_URL, 'http://127.0.0.1:51000/mcp')
  assert.equal(env.UNREAL_MCP_PROXY_CACHE, join(folder, 'Saved', 'MCP', 'proxy-51000.json'))
  for (const key of ['UNREAL_MCP_ALLOW_REMOTE_TOKEN', 'MCP_AUTOMATION_CAPABILITY_TOKEN',
    'NODE_OPTIONS', 'HTTP_PROXY', 'EXTRA']) assert.equal(env[key], undefined)
  assert.throws(() => proxyEnv(folder, '123@elsewhere'))
})

test('require an explicit project, matching proxy, plugin and Movie Render Queue', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'stage-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const pluginDir = join(dir, 'tool', 'Plugins')
  const project = join(dir, 'Shot.uproject')
  const plugin = join(pluginDir, 'EngineWire', 'EngineWire.uplugin')
  const files = ['package.json', 'dist/cli.js', 'Plugins/EngineWire/EngineWire.uplugin',
    'Plugins/EngineWire/Source/ThirdParty/ortools/Win64-x64/ortools/.libs/ortools.dll']
  for (const file of files) {
    const path = join(dir, 'tool', file)
    mkdirSync(join(path, '..'), { recursive: true })
    writeFileSync(path, JSON.stringify({ version: pin, VersionName: pin }))
  }
  const value = { AdditionalPluginDirectories: [pluginDir],
    Plugins: [{ Name: 'EngineWire', Enabled: true }, { Name: 'MovieRenderPipeline', Enabled: true }] }
  const check = () => checkProject(project, join(dir, 'tool'))
  writeFileSync(project, JSON.stringify(value))
  assert.doesNotThrow(check)
  value.Plugins[1].Enabled = false
  writeFileSync(project, JSON.stringify(value))
  assert.throws(check, /MovieRenderPipeline/)
  value.Plugins[1].Enabled = true
  writeFileSync(project, JSON.stringify(value))
  writeFileSync(plugin, JSON.stringify({ VersionName: 'mismatch' }))
  assert.throws(check, /version/i)
})
