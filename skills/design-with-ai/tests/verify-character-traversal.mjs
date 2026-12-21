import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { fixture, course } from './traversal-fixture.mjs'
import { planTraversal, traversalPlayer } from '../scripts/character-traversal.mjs'

const root = process.argv[2] || 'kin'
const {actor,clips} = await fixture(root)
const plan = boxes => planTraversal(actor,clips,boxes)
const distance = (a,b) => Math.hypot(...a.map((x,i)=>x-b[i]))
const at = (model,name) => model.getObjectByName(name).getWorldPosition(new Vector3()).toArray()

function inspect(model, take, h, face) {
  const player = traversalPlayer(model,JSON.parse(JSON.stringify(take)))
  const mesh = model.getObjectByName('SuperHero_Male')
  const ids = mesh.geometry.attributes.skinIndex
  const labels = Array.from({length:ids.count},(_,i)=>mesh.skeleton.bones[ids.getX(i)].name)
  const p = new Vector3()
  const planted = {}
  let slip=0, gap=0, penetration=0, proxyDepth=0, handSkin=0, error=0, holds=0, step=0
  const phases = new Set()
  for (const [i,record] of take.frames.entries()) {
    const frame = i ? player.step() : player.seek(0)
    assert.equal(frame.tick,i)
    phases.add(frame.phase)
    const hip = at(model,'pelvis')
    hip[1]+=0.28
    assert.ok(distance(frame.center,hip)<1e-5)
    if(i) step=Math.max(step,distance(frame.center,take.frames[i-1].center))
    const [,y,z]=frame.center
    proxyDepth=Math.max(proxyDepth,0.35-y,0.19-Math.hypot(Math.max(0,y-0.16-h),Math.max(0,face-z)))
    const min = {l:Infinity,r:Infinity,hand:Infinity}
    for (let j=0;j<ids.count;j++) {
      mesh.getVertexPosition(j,p).applyMatrix4(mesh.matrixWorld)
      penetration=Math.max(penetration,-p.y,Math.min(p.z-face,h-p.y,1-Math.abs(p.x),2.4-p.z))
      if (p.z<face) continue
      const name = labels[j]
      if (/^(foot|ball)_[lr]$/.test(name)) {
        const side = name.at(-1)
        min[side]=Math.min(min[side],p.y-h)
      }
      if (/^(hand|middle_0.|index_0.|ring_0.|pinky_0.|thumb_0.)_l$/.test(name))
        min.hand=Math.min(min.hand,p.y-h)
    }
    if(frame.phase==='brace') {
      holds++
      const wrist=at(model,'hand_l'), knuckle=at(model,'middle_01_l')
      assert.ok(knuckle[2]>face && wrist[2]<face)
      error=Math.max(error,distance(wrist,[0.29,h+0.058,face-0.045]),distance(knuckle,take.targets[1]))
      handSkin=Math.max(handSkin,Math.abs(min.hand))
    }
    for (const s of ['l','r']) {
      const foot=at(model,'ball_'+s)
      assert.ok(distance(foot,record.feet[s==='l'?0:1])<1e-7)
      if (i < (take.climb ? (s==='r'?36:64) : 53)) continue
      planted[s] ??= foot
      assert.ok(foot[2]>face && foot[2]<face+0.85)
      slip=Math.max(slip,Math.hypot(foot[0]-planted[s][0],foot[2]-planted[s][2]))
      gap=Math.max(gap,Math.abs(min[s]))
    }
  }
  console.log({h,face,frames:take.frames.length,holds,slip,gap,handSkin,error,penetration,proxyDepth,step})
  assert.equal(player.state,'landed')
  assert.equal(player.step(true).tick,take.frames.length-1)
  assert.deepEqual([...phases],take.climb ? ['reach','brace','pull','landing'] : ['takeoff','air','landing'])
  assert.equal(holds,take.climb ? 13 : 0)
  assert.ok(error<0.00001 && handSkin<0.005)
  assert.ok(slip<0.03 && gap<0.012 && Object.keys(planted).length===2)
  assert.ok(penetration<0.001 && proxyDepth===0 && step<0.14)
  assert.ok(Math.abs(model.position.z-(face+0.42))<1e-5)
  for(const i of [25,take.frames.length-1,0,42,19]) {
    player.seek(i)
    assert.ok(distance(at(model,'ball_l'),take.frames[i].feet[0])<1e-7)
  }
  assert.throws(()=>player.seek(-1),RangeError)
  for(let i=18;i>=0;i--) assert.equal(player.step(i===18).tick,i)
  assert.equal(player.state,'aborted')
  assert.equal(player.step().tick,0)
}

for(const [h,face] of [[0.3,0.56],[0.4,0.6],[0.5,0.64],[0.9,0.56],[1,0.6],[1.1,0.64]]) {
  test('collision and skinned replay at '+h+' m', async () => {
    const take = await plan(course(h,face))
    assert.ok(take.ok,JSON.stringify([take.reason,take.tick]))
    assert.ok(Math.abs(take.height-h)<1e-5 && Math.abs(take.edge-face)<1e-5)
    assert.equal(take.climb,h>0.5)
    assert.ok(Math.abs(take.lift)<0.101)
    if (h===1 || h===0.4) {
      const fresh = await fixture(root)
      assert.deepEqual(await planTraversal(fresh.actor,fresh.clips,course(h,face)),take)
    }
    inspect((await fixture(root)).actor,take,h,face)
  })
}

test('reject unsafe geometry before releasing any samples', async () => {
  const start = at(actor,'pelvis')
  const flat = course(0.4)
  for (const [boxes,reason] of [
    [course(1.2),'height'], [course(0.72),'height'], [course(1,0.8),'distance'],
    [[flat[0]],'no-face'], [[flat[1]],'start'],
    [[flat[0],[-1,1,0.6,0.95,0,0.4]],'landing'],
    [[...flat,[-0.1,0.1,0.92,1.1,0.4,0.8]],'landing'],
    [[...flat,[-0.1,0.1,0.31,0.315,2.14,2.17]],'sweep'],
    [[...flat,[0.49,0.62,0.56,0.58,2.33,2.7]],'skin'],
  ]) {
    const take = await plan(boxes)
    assert.equal(take.reason,reason)
    assert.equal(take.frames,undefined)
    assert.throws(()=>traversalPlayer(actor,take),/Rejected/)
  }
  assert.deepEqual(at(actor,'pelvis'),start)
  await assert.rejects(plan([[0,1,0,NaN,-1,0]]),/boxes/)
  await assert.rejects(planTraversal(actor,{...clips,Jump_landing:clips.Jump_take_off},flat),/clip/)
  const broken=await fixture(root)
  broken.actor.getObjectByName('hand_l').name='Missing'
  await assert.rejects(planTraversal(broken.actor,clips,flat),/mannequin/)
})
