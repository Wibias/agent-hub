import {readFileSync,lstatSync,writeFileSync,mkdirSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {spawnSync} from '../../../lib/spawn.mjs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {validateGLB} from './actor-validator.mjs';
import {sampleThree} from './actor-three.mjs';
import {checkManifest,compare,expected} from './actor-check.mjs';

const file = resolve(process.argv[2]);
const spec = JSON.parse(readFileSync(file));
checkManifest(spec);
const path = resolve(dirname(file),spec.asset);
assert(lstatSync(path).isFile(),'expected a regular asset');
const bytes = readFileSync(path);
const issues = await validateGLB(bytes);
assert.equal(createHash('sha256').update(bytes).digest('hex'),spec.sha256,'asset hash');
const json = JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
assert(json.buffers.every(b=>b.uri===undefined),'external buffer');
const out = process.argv[4] && resolve(process.argv[4]);
const textured = Object.hasOwn(spec,'surface');
if (textured) {
  assert(json.images?.every(i=>i.uri===undefined && Number.isInteger(i.bufferView)
    && ['image/jpeg','image/png'].includes(i.mimeType)),'embedded PNG or JPEG only');
  assert(!json.extensionsRequired?.length && json.cameras?.length===1 &&
    json.cameras[0].type==='orthographic' && json.nodes.filter(n=>n.camera===0).length===1,'camera or extension');
  assert(out,'fresh render directory required');
} else {
  assert(!json.images?.length,'embedded untextured GLB required');
  assert(json.skins?.length===1 && json.meshes?.length===1 &&
  json.nodes.filter(n=>n.skin===0 && n.mesh===0).length===1,'expected one skinned actor');
}
for (const [items,name] of [[json.nodes,spec.bone],[json.materials,spec.material],[json.animations,spec.clip]])
  assert.equal(items.filter(item=>item.name===name).length,1,'missing or ambiguous '+name);
async function renderTextured() {
  const {inspectSurface} = await import('./actor-surface.mjs');
  const actual = await inspectSurface(bytes,spec);
  assert.deepEqual(actual,spec.inventory,'reviewed surface inventory');
  const {renderWeb} = await import('./actor-web.mjs');
  const {frames,...result} = await renderWeb(bytes,spec);
  compare(result,expected(spec));
  mkdirSync(out);
  for (const engine of ['khronos','three']) {
    assert.equal(new Set(frames.map(f=>f[engine])).size,spec.samples.length,engine+' duplicate frame');
    frames.forEach((f,i)=>writeFileSync(resolve(out,engine+'-'+i+'.png'),
      Buffer.from(f[engine].split(',')[1],'base64'),{flag:'wx'}));
  }
  return result;
}
const three = textured ? await renderTextured() : await sampleThree(bytes,spec);
const godotPath = resolve(process.argv[3]);

const args = out ? ['--rendering-method','gl_compatibility','--resolution','480x480'] : ['--headless'];
const run = spawnSync(godotPath,[...args,'--quit-after','600','--script',
  resolve(import.meta.dirname,'actor-probe.gd'),'--',path,file,...(out?[out]:[])],
  {encoding:'utf8',timeout:30000,windowsHide:true});
if (run.error) throw run.error;
assert(run.status===0 && !/ERROR:/.test(run.stderr+run.stdout),run.stderr+run.stdout);
const godot = JSON.parse(run.stdout.match(/^ACTOR=(.+)$/m)?.[1] ?? 'null');
assert(godot,'missing Godot results');
if (!textured) compare(three,expected(spec));
compare(godot,expected(spec));
compare(godot,three);
const frames = out && spec.samples.map((_,i)=>{
  const png = readFileSync(resolve(out,"pod-"+i+".png"));
  assert(png.readUInt32BE(16)===480 && png.readUInt32BE(20)===480,"viewport");
  return createHash("sha256").update(png).digest("hex");
});
if(frames) assert.equal(new Set(frames).size, frames.length,"duplicate frame");
console.log(JSON.stringify({frames,id:spec.id,sha256:spec.sha256,issues,three,godot},null,2));
