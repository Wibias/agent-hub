import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve, isAbsolute } from 'node:path'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { fixture, course } from './traversal-fixture.mjs'
import { views } from './traversal-views.mjs'
import { planTraversal, traversalPlayer } from '../scripts/character-traversal.mjs'

const [root,folder,ffmpeg] = process.argv.slice(2)
if (!root || !folder || !ffmpeg || !isAbsolute(ffmpeg)) throw Error('Pass pack, fresh folder and absolute FFmpeg path')
await mkdir(folder)
const files = []
for (const [height,edge] of [[0.4,0.6],[0.9,0.56],[1,0.6],[1.1,0.64]]) {
  const {actor,clips} = await fixture(root)
  const boxes = course(height,edge)
  const take = await planTraversal(actor,clips,boxes)
  if (!take.ok) throw Error(JSON.stringify(take))
  const file = resolve(folder,height+'.json')
  await writeFile(file,JSON.stringify({boxes,take}),{flag:'wx'})
  files.push(file)
}
const encoder = spawn(ffmpeg,['-v','error','-nostdin','-f','rawvideo','-pix_fmt','rgb24',
  '-s','960x540','-r','30','-i','pipe:0','-an','-c:v','libx264','-pix_fmt','yuv420p','-crf','16',
  '-movflags','+faststart','-n',resolve(folder,'traversal.mp4')],
  {windowsHide:true,stdio:['pipe','ignore','inherit']})
const closed = once(encoder,'close')
let count = 0
try {
  for (const file of files) {
    const {actor} = await fixture(root)
    const {boxes,take} = JSON.parse(await readFile(file,'utf8'))
    const player = traversalPlayer(actor,take)
    const view = views(actor,boxes)
    console.log('Start frame',count,'height',take.height)
    for (let i=0;i<take.frames.length;i+=2) {
      player.seek(i)
      if (!encoder.stdin.write(Buffer.from(view()))) await once(encoder.stdin,'drain')
      count++
    }
  }
} finally {
  encoder.stdin.end()
}
const [code] = await closed
if (code !== 0) throw Error('Encoder exited '+code)
console.log(count,'frames')
