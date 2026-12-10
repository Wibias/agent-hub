import {mkdir,readFile,copyFile} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {isAbsolute,relative,sep} from 'node:path';

const [lightingDir, destination, threeDir] = process.argv.slice(2);
if (!lightingDir || !destination || !threeDir) throw new Error('Usage: node prepare-prism.mjs <export directory> <new preview directory> <local node_modules/three>');
const source=resolve(lightingDir),out=resolve(destination),three=resolve(threeDir);
const here=dirname(fileURLToPath(import.meta.url));
const pkg=JSON.parse(await readFile(join(three,'package.json'),'utf8'));
if (pkg.name !== 'three') throw new Error('The third argument must point to a trusted local Three.js package.');
const fromWorktree=relative(resolve(here,'../../../..'),out);
if (fromWorktree===''||(!isAbsolute(fromWorktree)&&fromWorktree!=='..'&&!fromWorktree.startsWith('..'+sep))) throw new Error('Place the browser preview in scratch, outside the source directory.');
await mkdir(out); // refuse to overwrite prior previews
const copy=async (root,name,local=name)=>{
  const d=join(out,local);await mkdir(dirname(d),{recursive:true});await copyFile(join(root,name),d);
};
for(const name of ['prism.html','prism.css','prism.mjs','detented-action.mjs','projection.mjs']) await copy(here,name);
await copy(here,'webgl-transfer/lighting.mjs');
for(const name of ['scene.glb','lighting.json']) await copy(source,name);
const manifest=JSON.parse(await readFile(join(source,'lighting.json'),'utf8'));
// Copy only payload files emitted by this scratch export, not arbitrary supplied paths.
for (const part of ['lightmaps','environment']){
  const {readdir}=await import('node:fs/promises');
  const files=await readdir(join(source,part)).catch(e=>{if(e.code==='ENOENT')return [];throw e});
  for(const name of files.filter(n=>/\.(png|jpe?g|exr|hdr)$/i.test(n))) await copy(source,part+'/'+name);
}
await copy(source,'reference.png').catch(e=>{if(e.code!=='ENOENT')throw e});
for(const asset of ['environment.hdr','environment.exr','environment.png']){
  await copy(source,asset).catch(e=>{if(e.code!=='ENOENT')throw e});
}
for(const name of ['build/three.module.js','build/three.core.js','examples/jsm/loaders/GLTFLoader.js',
  'examples/jsm/loaders/RGBELoader.js','examples/jsm/loaders/HDRLoader.js','examples/jsm/loaders/EXRLoader.js',
  'examples/jsm/utils/BufferGeometryUtils.js','examples/jsm/utils/WorkerPool.js','examples/jsm/utils/SkeletonUtils.js',
  'examples/jsm/libs/fflate.module.js','LICENSE']){
  await copy(three,name,'vendor/'+name).catch(e=>{
    if(!['RGBELoader.js','HDRLoader.js','WorkerPool.js','SkeletonUtils.js'].some(n=>name.endsWith(n))||e.code!=='ENOENT')throw e;
  });
}
console.log('Preview prepared with Three.js '+pkg.version+'; serve the directory on loopback and open prism.html.');
console.log('Export manifest keys: '+Object.keys(manifest).join(', '));
