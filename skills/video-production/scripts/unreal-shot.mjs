// Project-scoped EngineWire launcher. Does not install, edit a project or register a client.
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { dirname, extname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { homedir } from 'node:os'
import { execFileSync, spawnSync } from 'node:child_process'

const pin = '0.6.1-beta-c'
const json = path => JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''))
const validPort = p => Number.isInteger(p) && p > 0 && p <= 65535

export function checkProject(project, root) {
  if (extname(project).toLowerCase() !== '.uproject') throw Error('Name one reviewed .uproject.')
  const descriptor = json(project)
  const plugins = join(root, 'Plugins')
  const plugin = join(plugins, 'EngineWire')
  if (json(join(root, 'package.json')).version !== pin || json(join(plugin, 'EngineWire.uplugin')).VersionName !== pin)
    throw Error('Check the EngineWire proxy and plugin versions against ' + pin)
  for (const file of [join(root, 'dist', 'cli.js'),
    join(plugin, 'Source', 'ThirdParty', 'ortools', 'Win64-x64', 'ortools', '.libs', 'ortools.dll')]) {
    if (!statSync(file).isFile()) throw Error('Missing local component ' + file)
  }
  for (const name of ['EngineWire', 'MovieRenderPipeline']) {
    if (!descriptor.Plugins?.some(p => p.Name === name && p.Enabled === true))
      throw Error('The selected project must explicitly enable ' + name)
  }
  const local = join(dirname(project), 'Plugins', 'EngineWire')
  const matches = descriptor.AdditionalPluginDirectories?.some(p =>
    realpathSync(resolve(dirname(project), p)) === realpathSync(plugins))
  if (!matches || existsSync(local)) throw Error('Check AdditionalPluginDirectories and duplicate EngineWire installs.')
}

export function endpoint(data) {
  const { pid, port, pluginVersion, state } = data
  if (state !== 'listening' || !validPort(port) || !Number.isSafeInteger(pid) || pid <= 0 || pluginVersion !== pin)
    throw Error('A live endpoint for the pinned project plugin is required.')
  return { pid, port }
}

export function proxyEnv(folder, port, env = process.env) {
  if (!validPort(port)) throw Error('Invalid editor port.')
  const child = {}
  for (const key of ['SystemRoot', 'TEMP', 'TMP', 'USERPROFILE', 'LOCALAPPDATA']) {
    if (env[key]) child[key] = env[key]
  }
  return { ...child, UE_PROJECT_PATH: folder, UNREAL_MCP_URL: 'http://127.0.0.1:' + port + '/mcp',
    UNREAL_MCP_PROXY_CACHE: join(folder, 'Saved', 'MCP', 'proxy-' + port + '.json') }
}

// Only accept a complete positional project argument immediately after the executable.
export function matchesProject(command, project) {
  const first = /^\s*(?:"[^"]+"|[^\s"]+)\s+(?:"([^"]+)"|([^\s"]+))(?=\s|$)/.exec(command)
  const canonical = path => path.replaceAll('\\', '/').toLowerCase()
  return Boolean(first && canonical(first[1] ?? first[2]) === canonical(project))
}

// A stale file or an unrelated listener on the previous port must not receive the token.
function checkOwner(pid, port, engine, project) {
  const shell = join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  const query = [
    "$ErrorActionPreference = 'Stop'",
    '[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)',
    "$socket = Get-NetTCPConnection -State Listen -LocalPort " + port + " -OwningProcess " + pid,
    "if (@($socket).Count -ne 1 -or $socket.LocalAddress -ne '127.0.0.1') { exit 1 }",
    "$editor = Get-CimInstance Win32_Process -Filter 'ProcessId = " + pid + "'",
    "$editor | Select-Object ExecutablePath,CommandLine | ConvertTo-Json -Compress",
  ].join('\n')
  let info
  try {
    info = JSON.parse(execFileSync(shell, ['-NoProfile', '-NonInteractive', '-Command', query],
      { encoding: 'utf8', windowsHide: true, timeout: 20000, stdio: ['ignore', 'pipe', 'pipe'] }))
  } catch {
    throw Error('Cannot verify the loopback listener and Unreal process. Check editor state and local permissions.')
  }
  const match = ['UnrealEditor.exe', 'UnrealEditor-Cmd.exe'].some(name => {
    const file = join(engine, 'Engine', 'Binaries', 'Win64', name)
    return existsSync(file) && realpathSync(file) === realpathSync(info.ExecutablePath)
  })
  if (!match || !matchesProject(info.CommandLine, project))
    throw Error('Launch the expected Unreal Editor with the absolute path to this project.')
}

function main([command, target, engine, ...extra]) {
  if (!['status', 'doctor', 'mcp'].includes(command) || !target || extra.length)
    throw Error('Usage: node unreal-shot.mjs status|doctor|mcp shot.uproject [engine-directory]')
  const local = join(process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'), 'AgentHub', 'design-tools')
  const base = process.env.AGENTHUB_DESIGN_TOOLS || (existsSync(local) ? local : join(homedir(), 'AppData', 'Local', 'AgentHub', 'design-tools'))
  const root = resolve(base, 'enginewire')
  const project = realpathSync(target)
  const folder = dirname(project)
  checkProject(project, root)
  const saved = join(folder, 'Saved', 'MCP')
  if (command === 'status') {
    console.log(JSON.stringify({ project, pin, offline: true,
      endpointFile: existsSync(join(saved, 'endpoint.json')), editorVerified: false }))
    return
  }
  if (process.platform !== 'win32' || !engine) throw Error('Supply the local Windows engine directory.')
  if (!existsSync(join(saved, 'endpoint.json')))
    throw Error('Missing Saved/MCP/endpoint.json. Open this project with the compiled EngineWire plugin first.')
  const { pid, port } = endpoint(json(join(saved, 'endpoint.json')))
  checkOwner(pid, port, engine, project)
  const tokenFile = join(saved, 'capability-token')
  if (!/^[0-9a-f]{64}$/.test(readFileSync(tokenFile, 'utf8').trim()))
    throw Error('A current project capability token is required.')
  const args = [join(root, 'dist', 'cli.js')]
  if (command === 'doctor') args.push('doctor')
  const child = spawnSync(process.execPath, args, {
    cwd: folder, env: proxyEnv(folder, port), stdio: 'inherit', windowsHide: true,
  })
  if (child.error) throw child.error
  process.exitCode = child.status ?? 1
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try { main(process.argv.slice(2)) } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
