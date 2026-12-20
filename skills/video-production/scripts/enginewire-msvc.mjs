// Replay only the reviewed EngineWire 0.6.1-beta-c changes for UE 5.9.0 / MSVC 14.44.
// Source and license in UPSTREAM.md, copyright (c) 2025 EngineWire Contributors (MIT).
import { createHash } from 'node:crypto'
import { lstatSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const digest = text => createHash('sha256').update(text).digest('hex')
const descriptor = 'e5d0c8b76f4890654c343c36eced3583a8b809eb43255a5008ce0ff8e6c07826'
const revision = 'c745adfbc1af8bcfb7dbf2d9260cb1841ab0c982'
// The tracked plugin on its own, or with the nine pinned Win64 OR-Tools files.
const sourceTrees = new Set([
  'ec06b64f1e070d9d5e91282f4979d9cd6b7855c5c34141ed3a5db28ef770fa5b',
  '66e4f13de7f49187320928aea2afa4e28ab4f2e55d83ee0bb0be8e14908c0e4e',
])
const graph = '\texplicit FMcpEGraph(const IMcpEGraphAnalysis* InAnalysis = nullptr);'
const fixes = [
  ['EngineWire/Public/McpEGraph.h',
    '54ec15cc072a46652719992ff4048e9d748cc8f1826614313e132b0b230f3510',
    '7f3914288e8f982c84d38910994a26373f9827f3f5ec2f2205164419aa217c74',
    [[graph, [graph,
      "\t// MSVC / DLL export cannot instantiate copy for Storage's unique class owners.",
      '\tFMcpEGraph(const FMcpEGraph&) = delete;',
      '\tFMcpEGraph& operator=(const FMcpEGraph&) = delete;',
      '\tFMcpEGraph(FMcpEGraph&&) = default;',
      '\tFMcpEGraph& operator=(FMcpEGraph&&) = default;',
    ].join('\n')]]],
  ['EngineWire/Private/Domains/ControlActor/Placement/Coplanar/McpCoplanarPairs.cpp',
    '57a00a4690608aefce748a08baea8587bc9f6d68994d6144659a14dfa08726e5',
    'abbde6dcb4719976c1c427e71f381ab74e632142bd38ac7e5e304876383d19b1',
    [['FMath::RoundToInt(', 'FMath::RoundToInt32(']]],
  ['EngineWire/Private/Domains/SystemControl/McpSystemProcessRun.cpp',
    '6420afcf6a30870ae7b3195dc71457b28e8386a205372b55d94815b752cf987f',
    'b98a60293428c47011c03a635e9eedcf7b80718f085b8c941208b454ed08d3ff',
    [['const FString& LogPath,', 'const FString& ProcessLogPath,'],
      ['if (!LogPath.IsEmpty())', 'if (!ProcessLogPath.IsEmpty())'],
      ['CreateFileWriter(*LogPath,', 'CreateFileWriter(*ProcessLogPath,'],
      ['Start(Url, Params, LogPath,', 'Start(Url, Params, ProcessLogPath,']]],
  ['EngineWire/Private/Foundation/Datalog/Souffle/McpSouffleLowering.cpp',
    'd963161d738cea9a6a1a47fb81f5f9b82d7597189389c5492bfa5f8d7b9678e4',
    '788ddc695b3855ad989c02291040d59ddeddcaae31ed6b43482a9235c08062d1',
    [['LoadSouffle(const FString& Program)', 'LoadSouffle(const FString& SourceProgram)'],
      ['Souffle::Parse(Program, Ast, Error)', 'Souffle::Parse(SourceProgram, Ast, Error)']]],
  ['EngineWireFab/Private/EngineWireFabModule.cpp',
    'bf1addc8bd3be50756c15a5c4e0426776eac1b006bd1665d55d85e652afbca00',
    '750c592ff5c26a7847b3181c89af3cd61972e60e1cecfadcd635d308fc37a004',
    [['#if MCP_FAB_ADAPTER_HAS_FAB && __has_include',
      '// UE 5.9 keeps FFabDownloadQueue private. Use the existing unavailable path.\n' +
      '#if MCP_FAB_ADAPTER_HAS_FAB && !(ENGINE_MAJOR_VERSION == 5 && ENGINE_MINOR_VERSION == 9) && __has_include']]],
  ['EngineWireOnline/Private/LagComp/McpLagCompProbe.h',
    '7763ceb346434a44f728f7deec885c5d37044a9b201b33277658ef8b09c1571a',
    'a90428cb046316dbbf53d633a78eee2a237f134308a1f34651b72854c476f100',
    [['Chaos::FPBDRigidsSolver* Solver =', 'Chaos::FPBDRigidsSolver* RigidSolver ='],
      ['Solver->', 'RigidSolver->']]],
  ['EngineWireFullBodyIK/EngineWireFullBodyIK.Build.cs',
    '86787cfeb8828436ef5e8f27b0a1ba6599ec7a93fa2a37c7e8ebf907913ac699',
    '4106159f2245460e688257899fe6ec9224810241be8f9e3b33887c288510b41c',
    [['"IKRig", "IKRigEditor"', '"IKRig", "IKRigEditor", "Slate", "SlateCore"']]],
  ['EngineWire/EngineWire.Build.cs',
    '34820f53cc6f45b1e9d3ea9e80a35a4e74f155cf762365a92f9779b96324285d',
    'fe03febe5fc13215d438862d4eac890d2db8dde502d3b4b5cb9c96897647c93b',
    [['"D|ControlRig|ControlRig"', '"C|ControlRig|ControlRig"']]],
]

function readLocal(file, encoding = 'utf8') {
  const stat = lstatSync(file)
  if (realpathSync(file) !== file || !stat.isFile() || stat.nlink !== 1)
    throw Error('Expected an unlinked file in a private plugin copy: ' + file)
  return readFileSync(file, encoding)
}

function verifySourceTree(root) {
  const known = new Map(fixes.map(([path, before, after]) => ['Source/' + path, { before, after }]))
  const entries = []
  function visit(folder, prefix) {
    for (const item of readdirSync(folder, { withFileTypes: true })) {
      const file = join(folder, item.name)
      const path = prefix + item.name
      if (item.isSymbolicLink()) throw Error('Linked EngineWire source tree entry: ' + path)
      if (item.isDirectory()) {
        if (path !== 'Intermediate' && path !== 'Binaries') visit(file, path + '/')
        continue
      }
      const bytes = readLocal(file, null)
      // Latin-1 round-trips every byte while normalizing text checkouts.
      const hash = digest(bytes.includes(0) ? bytes : Buffer.from(bytes.toString('latin1').replaceAll('\r\n', '\n'), 'latin1'))
      const fix = known.get(path)
      entries.push(path + '\0' + (fix?.after === hash ? fix.before : hash) + '\n')
    }
  }
  visit(root, '')
  if (!sourceTrees.has(digest(entries.sort().join(''))))
    throw Error('EngineWire source tree differs from ' + revision + '. Check local edits and the Win64 runtime.')
}

export function prepare(plugin, mode = 'check') {
  if (!plugin || !['check', 'apply'].includes(mode))
    throw Error('Usage: node enginewire-msvc.mjs check|apply path/to/Plugins/EngineWire')
  const root = resolve(plugin)
  const manifest = readLocal(join(root, 'EngineWire.uplugin'))
  if (digest(manifest.replaceAll('\r\n', '\n')) !== descriptor) throw Error('Unexpected EngineWire descriptor.')
  // Verify the whole set before the first write. Keep an existing checkout's line endings.
  const pending = []
  for (const [path, before, after, edits] of fixes) {
    const file = join(root, 'Source', path)
    const raw = readLocal(file)
    const source = raw.replaceAll('\r\n', '\n')
    if (digest(source) === after) continue
    if (digest(source) !== before) throw Error('Unexpected source: ' + path)
    const patched = edits.reduce((text, [from, to]) => text.replaceAll(from, to), source)
    if (digest(patched) !== after) throw Error('Unexpected transformation: ' + path)
    pending.push({ path, file, raw, next: raw.includes('\r\n') ? patched.replaceAll('\n', '\r\n') : patched })
  }
  verifySourceTree(root)
  if (mode === 'apply') {
    for (const { file, raw, next } of pending) {
      if (readLocal(file) !== raw) throw Error('Source changed during preparation: ' + file)
      writeFileSync(file, next)
      if (readLocal(file) !== next) throw Error('Failed to verify ' + file)
    }
  }
  return { mode, files: pending.map(change => change.path) }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const [mode, plugin, ...rest] = process.argv.slice(2)
    if (rest.length) throw Error('Expected one plugin directory.')
    console.log(JSON.stringify(prepare(plugin, mode)))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
