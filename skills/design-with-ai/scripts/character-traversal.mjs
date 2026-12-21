import RAPIER from '@dimforge/rapier3d-deterministic-compat'
import { Matrix4, Quaternion, Vector3 } from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'

const v = (...a) => new Vector3(...a)
const position = bone => bone.getWorldPosition(v())
const rotation = bone => bone.getWorldQuaternion(new Quaternion())
const smooth = (x, a, b) => {
  const t = Math.max(0, Math.min(1, (x-a)/(b-a)))
  return t*t*(3-2*t)
}
const identity = new Quaternion()
let ready

function course(boxes) {
  if (!Array.isArray(boxes) || !boxes.length || boxes.length > 64 ||
    boxes.some(b => !Array.isArray(b) || b.length !== 6 ||
      !Array.from(b).every(x => Number.isFinite(x) && Math.abs(x) <= 100) ||
      ![0,2,4].every(i => b[i+1]-b[i] >= 0.001))) throw Error('Expected local solid boxes')
  const world = new RAPIER.World(v())
  world.timestep = 1/60
  for (const [l,r,n,f,b,t] of boxes) {
    world.createCollider(RAPIER.ColliderDesc.cuboid((r-l)/2,(t-b)/2,(f-n)/2)
      .setTranslation((l+r)/2,(b+t)/2,(n+f)/2))
  }
  world.step()
  return world
}

function detect(world) {
  const down = (x,y,z) => world.castRayAndGetNormal(new RAPIER.Ray(v(x,y,z),v(0,-1,0)), 2, true)
  const supported = (x,y,z,owner) => {
    const hit = down(x,y+0.05,z)
    return hit && hit.normal.y > 0.999 && Math.abs(hit.timeOfImpact-0.05)<0.001 &&
      (!owner || hit.collider.handle === owner.handle)
  }
  const occupied = (z,y) => world.intersectionWithShape(v(0,y+0.96,z), identity,
    new RAPIER.Cuboid(0.74,0.95,0.52))
  if (occupied(0,0) || ![-0.4,0,0.4].every(x => [-0.3,0.5].every(z => supported(x,0,z))))
    return {reason:'start'}
  const face = world.castRayAndGetNormal(new RAPIER.Ray(v(0,0.15,0),v(0,0,1)),1,true)
  if (!face || face.normal.z > -0.999) return {reason:'no-face'}
  const edge = face.timeOfImpact
  if (Math.abs(edge-0.60)>0.041) return {reason:'distance'}
  const top = down(0,1.3,edge+0.035)
  if (!top || top.collider.handle !== face.collider.handle || top.normal.y < 0.999)
    return {reason:'no-top'}
  const height = 1.3-top.timeOfImpact
  const climb = height > 0.7
  const lift = height-(climb ? 1 : 0.4)
  if (Math.abs(lift)>0.1001) return {reason:'height'}
  const end = edge+0.42
  if (occupied(end,height) || ![-0.5,0,0.5].every(x =>
    [edge+0.02,end,end+0.5].every(z => supported(x,height,z,top.collider))))
    return {reason:'landing'}
  return {edge,height,lift,end,climb}
}

function bind(actor, clips) {
  actor.updateWorldMatrix(true,true)
  if (actor.parent || !actor.matrixWorld.equals(new Matrix4())) throw Error('Use a detached identity mannequin')
  const bones = {}, meshes = []
  actor.traverse(n => {
    if (n.isBone) bones[n.name] = n
    if (n.isSkinnedMesh) meshes.push(n)
  })
  if (Object.keys(bones).length !== 66 || !meshes.length || bones.pelvis?.parent !== bones.root ||
      bones.hand_l?.parent !== bones.lowerarm_l || bones.lowerarm_l?.parent !== bones.upperarm_l)
    throw Error('Expected KinemIQ mannequin')
  function source(name, frames) {
    const clip = clips[name]
    if (clip?.name !== name || !Number.isFinite(clip.duration) || Math.abs(clip.duration*30-frames)>0.001 || !clip.validate() ||
        clip.tracks.length !== 67 || new Set(clip.tracks.map(t=>t.name)).size !== 67)
      throw Error('Invalid clip '+name)
    const tracks = clip.tracks.map(t => {
      const [id,prop] = t.name.split('.')
      const q = prop === 'quaternion'
      if (!Object.hasOwn(bones,id) || t.name !== id+'.'+prop || (!q && t.name !== 'pelvis.position') || t.getValueSize() !== (q?4:3) ||
          !t.values.every(Number.isFinite) || !t.times.every(Number.isFinite))
        throw Error('Invalid track '+t.name)
      return [bones[id][prop], t.createInterpolant(), q ? new Quaternion() : v()]
    })
    return (frame, weight = 1) => {
      for (const [out,track,tmp] of tracks) {
        tmp.fromArray(track.evaluate(frame/30))
        if (tmp.isQuaternion) tmp.normalize()
        if (weight === 1) out.copy(tmp)
        else if (tmp.isQuaternion) out.slerp(tmp,weight)
        else out.lerp(tmp,weight)
      }
    }
  }
  return {actor,bones,meshes, take:source('Jump_take_off',37), air:source('Jump_in_the_air',75),
    land:source('Jump_landing',37), climb:source('Move_climb_up_1_m',19)}
}

function rotateTo(bone, child, goal, weight) {
  const origin = position(bone)
  const delta = new Quaternion().setFromUnitVectors(position(child).sub(origin).normalize(),
    goal.clone().sub(origin).normalize())
  const local = rotation(bone.parent).invert().multiply(delta).multiply(rotation(bone))
  bone.quaternion.slerp(local,weight)
}

function solve(a,b,c, target, palm, pole, weight) {
  const origin = position(a)
  const axis = target.clone().sub(origin)
  const d = axis.length(), l = b.position.length(), r = c.position.length()
  if (weight === 1 && (d >= l+r || d <= Math.abs(l-r))) return false
  axis.normalize()
  const along = Math.min(l,(l*l-r*r+d*d)/(2*d))
  pole.addScaledVector(axis,-pole.dot(axis)).normalize()
  const elbow = origin.addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(0,l*l-along*along)))
  rotateTo(a,b,elbow,weight)
  rotateTo(b,c,target,weight)
  c.quaternion.slerp(rotation(b).invert().multiply(palm),weight)
  return true
}

function sample(rig, plan, tick, contact) {
  const {actor,bones,take,air,land,climb} = rig
  const {edge,height,lift,end} = plan
  actor.position.set(0,0,0)
  if (!plan.climb) {
    const u = Math.max(0,Math.min(1,(tick-5)/48))
    actor.position.set(0, height*u + 3.14*u*(1-u),end*u)
    take(Math.min(37,tick<6 ? tick*0.42 : 2.52+(tick-6)*1.02))
    air(Math.max(0,tick-32)*1.5,smooth(tick,32,40))
    land(1+Math.max(0,(tick-53)/2),smooth(tick,41,53))
    actor.position.y += 0.014 - 0.003*smooth(tick,51,53) + 0.006*Math.exp(-((tick-54)**2))
    return tick<=5 ? 'takeoff' : tick<53 ? 'air' : 'landing'
  }
  const f = tick/4
  const settle = smooth(f,10,16)
  climb(f)
  land(10+Math.max(0,f-10)*2,settle)
  actor.position.z = edge-0.6 - 0.037*smooth(f,2,4)*(1-smooth(f,5.25,6.35)) +
    0.25*smooth(f,5,10) + 0.77*settle
  actor.position.y = 0.014-0.01*(1-smooth(f,0,1))+lift*smooth(f,0,4)+settle
  const w = smooth(f,3,5)*(1-smooth(f,8,10))
  if (w) {
    const wrist = contact.target.clone()
    wrist.y += 0.045*smooth(f,8,8.75)
    if (!solve(bones.upperarm_l,bones.lowerarm_l,bones.hand_l,wrist,contact.palm,v(1,0,-0.5),w)) return 'unreachable'
    for (const [bone,q] of contact.fingers) bone.quaternion.slerp(q,w)
  }
  const plant = smooth(f,6,9)
  if (plant && !solve(bones.thigh_r,bones.calf_r,bones.foot_r,contact.ankle,contact.sole,v(-0.2,0,1),plant))
    return 'unreachable'
  return w === 1 ? 'brace' : f<5 ? 'reach' : f<16 ? 'pull' : 'landing'
}

function skinDepth(meshes, boxes) {
  let depth = 0
  const p = v()
  for (const mesh of meshes) {
    for (let i=0;i<mesh.geometry.attributes.position.count;i++) {
      mesh.getVertexPosition(i,p).applyMatrix4(mesh.matrixWorld)
      if (!Number.isFinite(p.x+p.y+p.z)) throw Error('Non-finite skin')
      for (const [l,r,n,f,b,t] of boxes) {
        if (p.y<t && p.y>b && p.z>n && p.z<f && p.x>l && p.x<r)
          depth = Math.max(depth,Math.min(t-p.y,p.y-b,p.z-n,f-p.z,p.x-l,r-p.x))
      }
    }
  }
  return depth
}

export async function planTraversal(actor, clips, boxes) {
  await (ready ??= RAPIER.init())
  if (actor.parent) throw Error('Use a detached mannequin')
  const world = course(boxes)
  try {
    const plan = detect(world)
    if (plan.reason) return {ok:false,...plan}
    const rig = bind(clone(actor),clips)
    const {bones} = rig
    rig.climb(6)
    rig.actor.updateMatrixWorld(true)
    const target = v(0.29,plan.height+0.058,plan.edge-0.045)
    const pitch = new Quaternion().setFromAxisAngle(v(1,0,0),0.09)
    const palm = rotation(bones.hand_l).premultiply(pitch)
    const knuckle = target.clone().add(position(bones.middle_01_l).sub(position(bones.hand_l)).applyQuaternion(pitch))
    const fingers = []
    bones.hand_l.traverse(b => { if (b !== bones.hand_l) fingers.push([b,b.quaternion.clone()]) })
    rig.land(25)
    rig.actor.updateMatrixWorld(true)
    const ankle = position(bones.foot_r).add(v(0,plan.height+0.014,plan.end))
    const sole = rotation(bones.foot_r)
    const obstacles = []
    world.forEachCollider(c => obstacles.push(c))
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased())
    const collider = world.createCollider(RAPIER.ColliderDesc.capsule(0.16,0.19),body)
    const proxy = collider.shape
    const frames = []
    let previous
    for (let tick=0;tick<=(plan.climb?94:126);tick++) {
      const phase = sample(rig,plan,tick,{target,palm,fingers,ankle,sole})
      if (phase === 'unreachable') return {ok:false,reason:phase,tick}
      rig.actor.updateMatrixWorld(true)
      const center = position(bones.pelvis).add(v(0,0.28,0))
      if (![center.x,center.y,center.z].every(Number.isFinite) || Math.abs(center.x)>0.05 ||
          center.z < -0.05 || center.z>plan.end+0.05 || center.y<0.6 || center.y>2.45 ||
          (previous && previous.distanceTo(center)>0.14)) return {ok:false,reason:'travel',tick}
      if (world.intersectionWithShape(center,identity,proxy,undefined,undefined,collider) ||
          (previous && world.castShape(previous,identity,center.clone().sub(previous),proxy,0,1,true,undefined,undefined,collider)))
        return {ok:false,reason:'sweep',tick}
      if (!previous) body.setTranslation(center,true)
      body.setNextKinematicTranslation(center)
      world.step()
      previous = v().copy(body.translation())
      const proxyDepth = Math.max(0,...obstacles.map(o=>-(collider.contactCollider(o,0)?.distance ?? 0)))
      if (proxyDepth>0 || previous.distanceTo(center)>1e-5) return {ok:false,reason:'proxy',tick}
      const depth = skinDepth(rig.meshes,boxes)
      if (depth>0.001) return {ok:false,reason:'skin',tick,depth}
      const hand = phase === 'brace' ? Math.max(position(bones.hand_l).distanceTo(target),
        position(bones.middle_01_l).distanceTo(knuckle)) : null
      if (hand>0.002) return {ok:false,reason:'contact',tick}
      frames.push({tick,phase,center:previous.toArray(),proxyDepth,depth,hand,
        feet:[bones.ball_l,bones.ball_r].map(b=>position(b).toArray()),
        root:rig.actor.position.toArray(),pelvis:bones.pelvis.position.toArray(),
        rotations:Object.values(bones).flatMap(b=>b.quaternion.toArray())})
    }
    return {ok:true,...plan,hz:60,names:Object.keys(bones),frames,
      targets:plan.climb ? [target.toArray(),knuckle.toArray()] : []}
  } finally {
    world.free()
  }
}

export function traversalPlayer(actor, take) {
  if (!take.ok || !take.frames.length) throw Error('Rejected traversal')
  const bones = take.names.map(n=>actor.getObjectByName(n))
  if (bones.some(b=>!b?.isBone) || actor.parent) throw Error('Use a detached mannequin')
  const pelvis = actor.getObjectByName('pelvis')
  let tick = 0, retreat = false
  function seek(index) {
    if (!Number.isInteger(index) || !take.frames[index]) throw RangeError('Outside take')
    const frame = take.frames[index]
    actor.position.fromArray(frame.root)
    pelvis.position.fromArray(frame.pelvis)
    bones.forEach((b,i)=>b.quaternion.fromArray(frame.rotations,4*i))
    actor.updateMatrixWorld(true)
    tick = index
    return frame
  }
  seek(0)
  return {
    seek,
    step(cancel = false) {
      if (typeof cancel !== 'boolean') throw TypeError('Expected boolean')
      if (tick === take.frames.length-1) return take.frames[tick]
      retreat ||= cancel
      return seek(retreat ? Math.max(0,tick-1) : tick+1)
    },
    get state() {
      return retreat ? (tick ? 'retreat' : 'aborted') : tick === take.frames.length-1 ? 'landed' : 'active'
    },
  }
}
