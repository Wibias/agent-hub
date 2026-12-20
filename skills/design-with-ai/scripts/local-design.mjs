#!/usr/bin/env node
// Resolve the optional local toolkit without relying on PATH shims, a live design
// document, or npm's implicit download behavior. The caller owns its working tree.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'

const [command, ...args] = process.argv.slice(2)
const usage = 'local-design.mjs status [scene|ui] | blender ... | gltf ... | pencil ... | pretext | critique <loopback-url> <output-directory>'
const files = {
  blender: '@el4cteo/blender-skills/skills/blender-core/scripts/run_in_blender.py',
  gltf: '@gltf-transform/cli/bin/cli.js',
  pencil: '@open-pencil/cli/bin/openpencil.js',
  pretext: '@chenglou/pretext/dist/layout.js',
  critique: 'motion-debugger/build/cli/agenthub-sandbox.js',
}
const groups = { scene: ['blender', 'gltf'], ui: ['pencil', 'pretext', 'critique'] }

function location(name) {
  const local = process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'AgentHub', 'design-tools')
  const root = process.env.AGENTHUB_DESIGN_TOOLS ||
    (local && existsSync(local) ? local : join(homedir(), 'AppData', 'Local', 'AgentHub', 'design-tools'))
  return resolve(root, 'node_modules', files[name])
}

function entry(name) {
  const path = location(name)
  if (!existsSync(path)) throw new Error('Missing local tool: ' + path)
  if (name === 'critique') {
    // Refuse the unmodified upstream CLI, which explicitly disables the browser sandbox.
    const hash = createHash('sha256').update(readFileSync(path)).digest('hex')
    if (hash !== 'f16bccc131ae6204aac7bf07857afd85ae1f1f0ab0989cd9e34674293a63ef59') {
      throw new Error('Unrecognized Motion Debugger sandbox launcher: ' + path)
    }
  }
  return path
}

function run(binary, argv, env = {}) {
  const result = spawnSync(binary, argv, {
    stdio: 'inherit', windowsHide: true, env: { ...process.env, ...env },
  })
  if (result.error) throw result.error
  process.exitCode = result.status ?? 1
}

async function main() {
  if (command === 'status') {
    if (args.length > 1 || (args.length && !Object.hasOwn(groups, args[0]))) throw new Error(usage)
    const tools = args.length ? groups[args[0]] : Object.keys(files)
    console.log(JSON.stringify(Object.fromEntries(tools.map(name => [name, entry(name)])), null, 2))
    return
  }
  if (!Object.hasOwn(files, command)) throw new Error(usage)
  if (command === 'pretext') {
    if (args.length) throw new Error(usage)
    console.log(entry(command))
    return
  }
  if (command === 'critique') {
    if (args.length !== 2 || !args[1].trim()) throw new Error(usage)
    const url = new URL(args[0])
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
        !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) {
      throw new Error('Only credential-free loopback previews are supported.')
    }
    run(process.execPath, [entry(command), 'critique', url.href, '--json', '--offline', '--out', resolve(args[1])],
      { MOTION_BROWSER_MODE: 'headless' })
    return
  }
  if (command === 'blender') {
    run('python', ['-B', entry(command), ...args], { PYTHONDONTWRITEBYTECODE: '1' })
    return
  }
  if (command === 'pencil') {
    if (!['import', 'export', 'info', 'tree', 'lint', 'fonts', 'tokens'].includes(args[0]) ||
        !args[1] || args[1].startsWith('-') || /^(?:https?:|[\\/]{2})/i.test(args[1]) || !existsSync(args[1])) {
      throw new Error('Pass an authorized local file immediately after the OpenPencil subcommand.')
    }
    if (args[0] === 'import') args.push('--no-icon-names')
    const cli = entry(command)
    process.argv = [process.execPath, cli, ...args]
    process.env.OPENPENCIL_TELEMETRY = '0'
    process.env.DO_NOT_TRACK = '1'
    // Same local-font mode as the CLI's fonts command. HTML resources must also be local.
    const core = createRequire(cli).resolve('@open-pencil/core/text')
    const { fontManager } = await import(pathToFileURL(core).href)
    fontManager.setOnlineFontProviders({})
    fontManager.setWebFontFetch(null)
    await import(pathToFileURL(cli).href)
    return
  }
  run(process.execPath, [entry(command), ...args])
}

try { await main() } catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
