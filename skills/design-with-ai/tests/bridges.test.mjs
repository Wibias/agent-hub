import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync, writeFileSync, readFileSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {spawnSync} from 'node:child_process'

test('tokens resolve aliases and check mode detects drift without modifying the destination', async t => {
  try { void import.meta.resolve('style-dictionary') } catch { return t.skip('Requires local Style Dictionary') }
  const folder = mkdtempSync(join(tmpdir(), 'tokens-'))
  t.after(() => rmSync(folder, {recursive:true, force:true}))
  const input = join(folder, 'tokens.json'), output = join(folder, 'tokens.css')
  const script = fileURLToPath(new URL('../scripts/token-css.mjs', import.meta.url))
  const run = (mode, destination=output) => spawnSync(process.execPath,[script,mode,input,destination],{encoding:'utf8'})
  writeFileSync(input,'{"ink":{"value":"#234"},"accent":{"value":"{ink}"}}')
  assert.equal(run('build').status,0)
  const saved = readFileSync(output,'utf8')
  assert.match(saved,/--accent: var\(--ink\)/)
  assert.equal(run('check').status,0)
  writeFileSync(input,'{"ink":{"value":"#456"}}')
  assert.match(run('check').stderr,/Token drift/)
  assert.match(run('build').stderr,/EEXIST/)
  for (const bad of ['{"a-b":{"value":"0"},"a":{"b":{"value":"0"}}}',
     '{"a":{"value":"0; color:red"}}','{"a":{"value":"{missing}"}}']) {
    writeFileSync(input,bad)
    const candidate = join(folder, 'invalid.css')
    const result = run('build',candidate)
    assert.notEqual(result.status,0)
    assert.throws(()=>readFileSync(candidate), { code:'ENOENT' })
  }
  assert.equal(readFileSync(output,'utf8'),saved)
})

test('moving joint and morph deltas are checked at interior samples', async t => {
  try { void import.meta.resolve('three') } catch { return t.skip('Requires local Three.js') }
  const {AnimationClip, Bone, Skeleton, NumberKeyframeTrack, SkinnedMesh} = await import('three')
  const {compareTake} = await import('../scripts/compare-take.mjs')
  function asset(x=1, weight=1) {
    const scene = new SkinnedMesh()
    const bone = new Bone()
    bone.name='wrist'
    scene.name='face'
    scene.add(bone)
    scene.skeleton=new Skeleton([bone])
    scene.geometry.morphAttributes.position=[]
    scene.morphTargetDictionary={blink:0}
    scene.morphTargetInfluences=[0]
    const clip=new AnimationClip('move',1,[
      new NumberKeyframeTrack('wrist.position[x]', [0,.5,1], [0,x,0]),
      new NumberKeyframeTrack('face.morphTargetInfluences[blink]', [0,.5,1], [0,weight,0])
    ])
    return {scene,animations:[clip]}
  }
  const compare = target => compareTake(asset(),target,'move',10,{position:.01,angle:.01,weight:.01})
  assert.equal(compare(asset()).samples,11)
  assert.throws(()=>compare(asset(.5)),/position exceeds/)
  assert.throws(()=>compare(asset(1,.5)),/weight exceeds/)
})

test('catalog rejects publication before contacting a service', () => {
  const script = fileURLToPath(new URL('../scripts/component-query.mjs', import.meta.url))
  const result = spawnSync(process.execPath,[script,'--port','1','review-create'],{encoding:'utf8'})
  assert.notEqual(result.status,0)
  assert.match(result.stderr,/Expected docs-list/)
})

test('animated packing retains a named morph and rejects static input', async t => {
  for (const dep of ['@gltf-transform/core','@gltf-transform/extensions','@gltf-transform/functions','meshoptimizer']) {
    try { void import.meta.resolve(dep) } catch { return t.skip('Requires the optional animated GLB toolchain') }
  }
  const { Document, NodeIO } = await import('@gltf-transform/core')
  const { ALL_EXTENSIONS } = await import('@gltf-transform/extensions')
  const { MeshoptDecoder } = await import('meshoptimizer')
  await MeshoptDecoder.ready
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({'meshopt.decoder': MeshoptDecoder})
  const dir = mkdtempSync(join(tmpdir(),'anim-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const script = fileURLToPath(new URL('../scripts/optimize-animated-glb.mjs', import.meta.url))
  const input = join(dir,'mesh.glb'), output = join(dir,'packed.glb')
  const pack = () => spawnSync(process.execPath,[script,input,output],{encoding:'utf8'})
  const doc = new Document(), buffer = doc.createBuffer()
  const data = (values, type) => doc.createAccessor().setBuffer(buffer).setType(type)
    .setArray(new Float32Array(values))
  const tri = doc.createPrimitive().setAttribute('POSITION',data([0,0,0,1,0,0,0,1,0],'VEC3'))
    .setIndices(doc.createAccessor().setBuffer(buffer).setType('SCALAR').setArray(new Uint16Array([0,1,2])))
  const node = doc.createNode('Head').setMesh(doc.createMesh().addPrimitive(tri))
  doc.createScene().addChild(node)
  await io.write(input,doc)
  assert.match(pack().stderr,/embedded animated GLB/)
  assert.throws(()=>readFileSync(output), {code:'ENOENT'})
  tri.addTarget(doc.createPrimitiveTarget('Smile').setAttribute('POSITION',
    data([0,0,0,0,0,0,0,.1,0],'VEC3')))
  node.getMesh().setWeights([0])
  const s = doc.createAnimationSampler().setInput(data([0,.5,1],'SCALAR')).setOutput(data([0,1,0],'SCALAR'))
  doc.createAnimation('Grin').addSampler(s).addChannel(
    doc.createAnimationChannel().setSampler(s).setTargetNode(node).setTargetPath('weights'))
  await io.write(input,doc)
  const result=pack()
  assert.equal(result.status,0,result.stderr)
  const packed=(await io.read(output)).getRoot()
  assert.equal(packed.listMeshes()[0].listPrimitives()[0].listTargets()[0].getName(),'Smile')
  const ch=packed.listAnimations()[0].listChannels()[0]
  assert.equal(ch.getTargetNode().getName(),'Head')
  assert.deepEqual([...ch.getSampler().getOutput().getArray()],[0,1,0])
  assert.match(pack().stderr,/EEXIST/)
})
