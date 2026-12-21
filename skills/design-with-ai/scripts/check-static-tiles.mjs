import { open, readFile, realpath, stat } from 'node:fs/promises'
import { dirname, extname, isAbsolute, relative, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const isOutside = (directory, file) => {
  const path = relative(directory, file)
  return path === '..' || path.startsWith('..' + sep) || isAbsolute(path)
}

async function glbManifest(file) {
  const handle = await open(file)
  try {
    const header = Buffer.alloc(20)
    const { bytesRead } = await handle.read(header, 0, header.length, 0)
    const length = header.readUInt32LE(12)
    const fileLength = (await handle.stat()).size
    if (bytesRead !== 20 || header.toString('ascii', 0, 4) !== 'glTF'
      || header.readUInt32LE(4) !== 2 || header.readUInt32LE(8) !== fileLength
      || header.toString('ascii', 16, 20) !== 'JSON'
      || length === 0 || length % 4 !== 0 || length > Math.min(fileLength - 20, 32 * 1024 * 1024)) {
      throw new Error(`Invalid or oversized GLB manifest in ${file}`)
    }
    const manifest = Buffer.alloc(length)
    if ((await handle.read(manifest, 0, length, 20)).bytesRead !== length) {
      throw new Error(`Truncated GLB manifest in ${file}`)
    }
    return JSON.parse(manifest.toString('utf8'))
  } finally {
    await handle.close()
  }
}

/** Audit local references in a trusted, explicit 3D Tiles 1.1 JSON/GLB tree. */
export async function inspectStaticTiles(entry) {
  const rootDirectory = await realpath(dirname(resolve(entry)))
  const manifests = new Set()
  const active = new Set()
  const models = new Map()
  const glbsByDepth = new Map()
  let tiles = 0
  let fileReferences = 0

  async function localFile(uri, owner) {
    if (typeof uri !== 'string' || !uri || /[\s\\?#]/u.test(uri)
      || /^(?:\/|[a-z][a-z0-9+.-]*:)/iu.test(uri)) {
      throw new Error(`${owner}: expected a relative local file URI, got ${JSON.stringify(uri)}`)
    }
    try {
      const path = fileURLToPath(new URL(uri, pathToFileURL(owner)))
      if (isOutside(rootDirectory, path)) throw new Error('path escapes the tileset directory')
      const actual = await realpath(path)
      if (isOutside(rootDirectory, actual)) throw new Error('link escapes the tileset directory')
      if (!(await stat(actual)).isFile()) throw new Error('path is not a file')
      fileReferences++
      // Resolve child URIs relative to the request path, as browsers do.
      return path
    } catch (error) {
      throw new Error(`${owner}: bad URI "${uri}" (${error.code ?? error.message})`, { cause: error })
    }
  }

  async function inspectModel(file, depth) {
    glbsByDepth.set(depth, (glbsByDepth.get(depth) ?? 0) + 1)
    if (models.has(file)) return
    const model = await glbManifest(file)
    for (const resource of [...(model.buffers ?? []), ...(model.images ?? [])]) {
      if (resource.uri !== undefined && !/^data:/i.test(resource.uri)) {
        await localFile(resource.uri, file)
      }
    }
    models.set(file, model.images?.length ?? 0)
  }

  async function inspectTile(tile, file, depth) {
    if (tile?.implicitTiling) throw new Error(`${file}: implicit tiling is outside this audit`)
    if (!tile?.boundingVolume || !Number.isFinite(tile.geometricError) || tile.geometricError < 0) {
      throw new Error(`${file}: tile is missing a bounding volume or valid geometric error`)
    }
    if (tile.content != null && tile.contents != null) {
      throw new Error(`${file}: tile declares both content and contents`)
    }
    tiles++
    const contents = tile.contents ?? (tile.content ? [tile.content] : [])
    for (const content of contents) {
      const path = await localFile(content.uri, file)
      switch (extname(path).toLowerCase()) {
        case '.json':
          await inspectManifest(path, depth + 1)
          break
        case '.glb':
          await inspectModel(path, depth)
          break
        default:
          throw new Error(`${file}: unsupported tile content "${content.uri}"`)
      }
    }
    for (const child of tile.children ?? []) await inspectTile(child, file, depth + 1)
  }

  async function inspectManifest(file, depth) {
    const identity = await realpath(file)
    if (active.has(identity)) throw new Error(`${file}: external tileset cycle`)
    active.add(identity)
    manifests.add(file)
    try {
      const tileset = JSON.parse(await readFile(file, 'utf8'))
      if (tileset.asset?.version !== '1.1') throw new Error(`${file}: expected 3D Tiles 1.1`)
      if (tileset.schemaUri !== undefined) await localFile(tileset.schemaUri, file)
      await inspectTile(tileset.root, file, depth)
    } finally {
      active.delete(identity)
    }
  }

  const entryPath = resolve(entry)
  if (isOutside(rootDirectory, await realpath(entryPath))) {
    throw new Error(`${entryPath}: entry escapes the tileset directory`)
  }
  await inspectManifest(entryPath, 0)
  if (models.size === 0) throw new Error('No reachable GLB tile content')
  return {
    tilesets: manifests.size,
    tiles,
    glbs: models.size,
    fileReferences,
    glbsWithImages: [...models.values()].filter(Boolean).length,
    glbsByDepth: Object.fromEntries([...glbsByDepth].sort(([a], [b]) => a - b)),
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length !== 3) throw new Error('Usage: node check-static-tiles.mjs <tileset.json>')
    console.log(JSON.stringify(await inspectStaticTiles(process.argv[2]), null, 2))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
