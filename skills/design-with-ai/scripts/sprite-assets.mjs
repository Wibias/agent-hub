// Narrow, read-only validator for Pixel Art MCP indexed exports and Tiled JSON.
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { pathToFileURL } from 'node:url'
import { crc32, inflateSync } from 'node:zlib'

function check(ok, message) {
  if (!ok) throw new Error(message)
}

// The MCP writer emits unfiltered indexed scanlines. Reject other encodings
// instead of mistaking filter bytes or packed samples for palette indices.
export function indexed(bytes) {
  check(bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a', 'PNG signature')
  const chunks = []
  for (let i = 8; i < bytes.length;) {
    const end = i + 8 + bytes.readUInt32BE(i)
    check(end + 4 <= bytes.length && crc32(bytes.subarray(i+4, end)) === bytes.readUInt32BE(end), 'PNG CRC')
    chunks.push([bytes.toString('latin1', i+4, i+8), bytes.subarray(i+8, end)])
    i = end + 4
  }
  check(/^IHDRPLTEtRNS(IDAT)+IEND$/.test(chunks.map(([key]) => key).join('')), 'unsupported chunks')
  const [, header] = chunks[0]
  const palette = chunks[1][1]
  const width = header.readUInt32BE(0)
  const height = header.readUInt32BE(4)
  check(width && height && width * height <= 16777216 &&
    header.subarray(8).toString('hex') === '0803000000', 'expected 8-bit indexed PNG')
  check(palette.length >= 6 && palette.length <= 768 && palette.length % 3 === 0 &&
    chunks[2][1].toString('hex') === '00', 'palette or transparency')
  const size = (width+1)*height
  const pixels = inflateSync(Buffer.concat(chunks.slice(3,-1).map(([,data]) => data)), { maxOutputLength: size })
  check(pixels.length === size, 'scanline length')
  for (let i=0; i<size; i++) {
    check(i % (width+1) ? pixels[i]*3 < palette.length : pixels[i] === 0, 'index or filter')
  }
  return { width, height, palette, pixels }
}

export function inspect(sheet, meta, rows, columns) {
  const { w, h } = meta.sourceSize
  check([w,h,rows,columns].every(n => Number.isSafeInteger(n) && n > 0) &&
    sheet.width === w*columns && sheet.height === h*rows &&
    meta.size.w === sheet.width && meta.size.h === sheet.height &&
    meta.frames.length === rows*columns, 'sheet dimensions or count')
  const seen = new Set()
  const pivot = meta.frames[0].pivotPx
  check(pivot.x >= 0 && pivot.x <= w && pivot.y >= 0 && pivot.y <= h &&
    Number.isInteger(pivot.x) && Number.isInteger(pivot.y), 'pivot bounds')
  for (const [i, frame] of meta.frames.entries()) {
    const { rect, durationMs, pivotPx } = frame
    check(rect.w === w && rect.h === h && rect.x === i%columns*w &&
      rect.y === Math.floor(i/columns)*h, 'frame rectangle ' + i)
    check(Number.isSafeInteger(durationMs) && durationMs > 0 &&
      pivotPx.x === pivot.x && pivotPx.y === pivot.y, 'timing or pivot ' + i)
    const cell = Buffer.alloc(w*h)
    for (let y=0; y<h; y++) {
      const start = (rect.y+y)*(sheet.width+1)+1+rect.x
      sheet.pixels.copy(cell, y*w, start, start+w)
    }
    check(cell.some(Boolean) && cell.includes(0), 'empty or opaque frame ' + i)
    seen.add(cell.toString('base64'))
  }
  return { rows, columns, w, h, frames: meta.frames.length, unique: seen.size, pivot }
}

export function level(sheet, atlas, map) {
  check(atlas.palette.equals(sheet.palette), 'palette mismatch')
  const [tiles] = map.tilesets
  const [layer] = map.layers
  const { width, height, tilewidth, tileheight } = map
  check(map.orientation === 'orthogonal' && !map.infinite &&
    [width,height,tilewidth,tileheight,tiles.columns,tiles.tilecount,tiles.firstgid].every(n => Number.isSafeInteger(n) && n>0) &&
    map.tilesets.length === 1 && !tiles.spacing && !tiles.margin &&
    tiles.tilewidth === tilewidth && tiles.tileheight === tileheight &&
    tiles.imagewidth === atlas.width && tiles.imageheight === atlas.height &&
    tiles.columns*tilewidth === atlas.width && tiles.tilecount*tilewidth*tileheight === atlas.width*atlas.height, 'atlas layout')
  check(map.layers.length === 1 && layer.type === 'tilelayer' && layer.width === width &&
    layer.height === height && Array.isArray(layer.data) && layer.data.length === width*height, 'layer dimensions')
  for (const key of ['x','y','offsetx','offsety','startx','starty']) {
    check((layer[key] ?? 0) === 0, 'unsupported layer offset')
  }
  check(!layer.chunks && !tiles.source && !tiles.tileoffset &&
    tiles.firstgid + tiles.tilecount <= 0x10000000, 'unsupported tile layout')
  const solid = new Set()
  for (const tile of tiles.tiles ?? []) {
    check(Number.isInteger(tile.id) && tile.id >= 0 && tile.id < tiles.tilecount, 'tile id')
    for (const p of tile.properties ?? []) {
      if (p.name !== 'solid') continue
      check(p.type === 'bool' && typeof p.value === 'boolean', 'solid property')
      if (p.value) solid.add(tile.id)
    }
  }
  let blocked = 0, empty = 0
  for (const gid of layer.data) {
    if (gid === 0) { empty++; continue }
    const id = gid - tiles.firstgid
    check(Number.isInteger(gid) && id >= 0 && id < tiles.tilecount, 'invalid GID')
    if (solid.has(id)) blocked++
  }
  check(blocked && blocked + empty < width*height, 'need blocked and walkable cells')
  return { width, height, blocked, ...(empty ? { empty } : {}), tilewidth, tileheight }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [png, json, rows, cols, terrain, tmj] = process.argv.slice(2)
  check([4,6].includes(process.argv.length-2), 'usage: sprite-assets.mjs sheet.png sheet.json rows columns [terrain.png map.tmj]')
  const sheet = indexed(readFileSync(png))
  const meta = JSON.parse(readFileSync(json))
  check(meta.image === basename(png), 'sheet image reference')
  const result = inspect(sheet, meta, Number(rows), Number(cols))
  if (terrain) {
    const map = JSON.parse(readFileSync(tmj))
    check(map.tilesets[0].image === basename(terrain), 'atlas image reference')
    result.map = level(sheet, indexed(readFileSync(terrain)), map)
  }
  console.log(JSON.stringify(result))
}
