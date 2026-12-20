import test from 'node:test'
import assert from 'node:assert/strict'
import { crc32, deflateSync } from 'node:zlib'
import { indexed, inspect, level } from '../scripts/sprite-assets.mjs'

function chunk(name, data) {
  const b = Buffer.alloc(12+data.length)
  b.writeUInt32BE(data.length)
  b.write(name,4)
  data.copy(b,8)
  b.writeUInt32BE(crc32(b.subarray(4,-4)), b.length-4)
  return b
}

function png(row = [0,0,1,1,0]) {
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',Buffer.from('00000004000000010803000000','hex')),
    chunk('PLTE',Buffer.from('000000ff8800','hex')),
    chunk('tRNS',Buffer.of(0)),
    chunk('IDAT',deflateSync(Buffer.from(row))),
    chunk('IEND',Buffer.alloc(0))
  ])
}

const sheet = indexed(png())
const meta = {
  sourceSize:{w:2,h:1}, size:{w:4,h:1},
  frames:[0,2].map(x => ({rect:{x,y:0,w:2,h:1},pivotPx:{x:1,y:1},durationMs:100}))
}
const map = {
  orientation:'orthogonal', width:2,height:1,tilewidth:2,tileheight:1,
  tilesets:[{firstgid:5,columns:2,tilecount:2,tilewidth:2,tileheight:1,imagewidth:4,imageheight:1,
    tiles:[{id:1,properties:[{name:'solid',type:'bool',value:true}]}]}],
  layers:[{type:'tilelayer',width:2,height:1,data:[5,6]}]
}

test('detect damaged bytes, filters and undeclared colors', () => {
  const bad = png()
  bad[20] ^= 1
  assert.throws(() => indexed(bad), /CRC/)
  assert.throws(() => indexed(png([1,0,1,0,1])), /filter/)
  assert.throws(() => indexed(png([0,2,1,0,1])), /index/)
})
test('measure actual cells including deliberate holds', () => {
  assert.equal(inspect(sheet,meta,1,2).unique,2)
  assert.equal(inspect(indexed(png([0,0,1,0,1])),meta,1,2).unique,1)
  assert.throws(() => inspect(indexed(png([0,0,0,1,0])),meta,1,2), /empty/)
  assert.throws(() => inspect(sheet,meta,2,1), /dimensions/)
})
test('reject bad packing, zero time and pivot drift', () => {
  for (const patch of [{rect:meta.frames[0].rect},{durationMs:0},{pivotPx:{x:0,y:0}}]) {
    const bad = structuredClone(meta)
    Object.assign(bad.frames[1],patch)
    assert.throws(() => inspect(sheet,bad,1,2), /rectangle|timing/)
  }
})
test('resolve local solid IDs relative to firstgid and enforce palette', () => {
  assert.equal(level(sheet,sheet,map).blocked,1)
  assert.throws(() => level(sheet,{...sheet,palette:Buffer.alloc(6)},map), /palette/)
})
test('reject bad cells and missing playable space', () => {
  for (const data of [[5],[5,7],[0,6],[5,5],[6,6]]) {
    const bad = structuredClone(map)
    bad.layers[0].data = data
    assert.throws(() => level(sheet,sheet,bad), /layer|GID|walkable/)
  }
})

test('reject shifts and transformed ids unsupported by the adapter', () => {
  for (const patch of [{x: 1}, {offsety: 2}, {data: [5, 0x80000006]}]) {
    const bad = structuredClone(map)
    Object.assign(bad.layers[0], patch)
    assert.throws(() => level(sheet,sheet,bad), /offset|GID/)
  }
})

test('count empty cells separately from traversable tiles', () => {
  const mixed = structuredClone(map)
  mixed.width = mixed.layers[0].width = 3
  mixed.layers[0].data = [5,0,6]
  const result = level(sheet,sheet,mixed)
  assert.equal(result.empty,1)
  assert.equal(result.blocked,1)
})
