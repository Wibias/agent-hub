// External, bounded source corroboration. No candidate script execution.
// Blender is a separately supplied operator executable, not an author path.
import {createHash} from 'node:crypto';
import {lstatSync,readFileSync,realpathSync} from 'node:fs';
import {join,resolve,relative,isAbsolute,sep} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const script=fileURLToPath(new URL('./observe-blender-source.py',import.meta.url));
const demand=(v,m)=>{if(!v)throw Error(m);};
const sha=b=>createHash('sha256').update(b).digest('hex');
const inside=(root,p)=>{const r=relative(root,p);return r!==''&&r!=='..'&&!r.startsWith('..'+sep)&&!isAbsolute(r);};
function sourcePath(root,path){
 const parts=path.split('/');
 demand(parts.every(p=>/^[A-Za-z0-9_.-]+$/.test(p)&&p!=='.'&&p!=='..'&&!p.endsWith('.')&&!/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(p)),'REVIEW_SOURCE_PATH_UNSAFE');
 let full=root;
 for(const [i,p] of parts.entries()){
  full=join(full,p);const st=lstatSync(full);
  demand(!st.isSymbolicLink()&&(i===parts.length-1?st.isFile():st.isDirectory()),'REVIEW_SOURCE_PATH_UNSAFE');
 }
 const real=realpathSync(full),s=lstatSync(full);
 demand(inside(root,real)&&s.nlink===1&&s.size>0&&s.size<=64*1024*1024,'REVIEW_SOURCE_PATH_UNSAFE_OR_OVERSIZED');
 return real;
}
export function collectSourceBindings(packet,scans){
 const bindings=[];
 for(const d of packet.directions)for(const p of d.comparison.contextProofs??[]){
  for(const id of [...p.subjectItemIds,...p.landmarkItemIds]){
   const rows=[];
   for(const scan of scans.filter(x=>x.sceneId===p.sceneId)){
    const map=new Map(scan.items.map(x=>[x.id,x]));
    for(const entry of scan.included.filter(x=>x.inventoryItemId===id))for(const sourceId of entry.sourceIds){
     const x=map.get(sourceId);demand(x,'REVIEW_SOURCE_MAPPING_MISSING');rows.push({scanRef:scan.ref,rawId:x.id,sourceRef:x.sourceRef,kind:x.kind});
    }
   }
   demand(rows.length>0,'REVIEW_SOURCE_MAPPING_MISSING: '+id);
   bindings.push({directionId:d.id,proofId:p.id,inventoryItemId:id,role:p.subjectItemIds.includes(id)?'SUBJECT':'LANDMARK',rawSources:rows});
  }
 }
 return bindings;
}
export function observeOriginalSources({project,blender,bindings,recipes,root}){
 if(!project||!bindings.length)return {status:'NOT_REQUESTED',files:[]};
 const projectRoot=realpathSync(project);
 const tracked=spawnSync('git',['-C',projectRoot,'ls-files','--cached','-z'],{encoding:'utf8',maxBuffer:8*1024*1024,windowsHide:true});
 demand(!tracked.error&&tracked.status===0,'REVIEW_SOURCE_TRACKING_UNAVAILABLE');
 const names=new Set(tracked.stdout.split('\0').filter(Boolean));
 const groups=new Map();
 for(const binding of bindings)for(const raw of binding.rawSources){
  const at=raw.sourceRef.indexOf('#'),path=at<0?raw.sourceRef:raw.sourceRef.slice(0,at),node=at<0?null:raw.sourceRef.slice(at+1);
  // Only an explicitly supported authored scene format is inspected here.
  // Never read arbitrary path-like prose or unrelated credentials.
  if(!/\.blend$/i.test(path))continue;
  const group=groups.get(path)??new Set();
  if(node)group.add(node);groups.set(path,group);
 }
 demand(groups.size<=4,'REVIEW_SOURCE_FILE_BUDGET');
 const files=[];
 for(const [path,nodes] of groups){
  demand(names.has(path),'REVIEW_SOURCE_NOT_TRACKED: '+path);
  const full=sourcePath(projectRoot,path),before=sha(readFileSync(full));
  for(const r of recipes){
   if(!/\.json$/i.test(r.ref))continue;
   const declaration=JSON.parse(r.source).original;
   if(declaration?.projectRelativePath===path)demand(declaration.sha256===before,'REVIEW_ORIGINAL_SOURCE_HASH_MISMATCH: '+path);
  }
  if(!blender){files.push({path,sha256:before,status:'BYTES_MATCHED_NODE_INSPECTION_UNAVAILABLE',nodes:[...nodes]});continue;}
  demand(isAbsolute(blender)&&lstatSync(blender).isFile()&&!lstatSync(blender).isSymbolicLink(),'REVIEW_BLENDER_PATH_INVALID');
  const run=spawnSync(blender,['--background','--factory-startup','--disable-autoexec',full,'--python-exit-code','5','--python',script],{cwd:root,encoding:'utf8',timeout:60000,maxBuffer:4*1024*1024,windowsHide:true,shell:false});
  demand(!run.error&&run.status===0,'REVIEW_ORIGINAL_NODE_SCAN_FAILED: '+path);
  const lines=run.stdout.split(/\r?\n/).filter(x=>x.startsWith('DWA_SOURCE_OBSERVATION='));
  demand(lines.length===1,'REVIEW_ORIGINAL_NODE_SCAN_INVALID');
  const observation=JSON.parse(lines[0].slice('DWA_SOURCE_OBSERVATION='.length));
  demand(observation.sha256===before&&sha(readFileSync(full))===before&&Array.isArray(observation.objects)&&observation.objects.length<=8192,'REVIEW_ORIGINAL_SOURCE_CHANGED');
  const actual=new Set(observation.objects.map(o=>o.name));
  const missing=[...nodes].filter(n=>!actual.has(n));
  demand(!missing.length,'REVIEW_ORIGINAL_NODE_MISSING: '+missing.join(', '));
  files.push({path,sha256:before,status:'OBSERVED_ORIGINAL_NODES',scenes:observation.scenes,objectCount:observation.objects.length,linkedLibraries:observation.linkedLibraries,matchedNodes:observation.objects.filter(o=>nodes.has(o.name))});
 }
 return {status:files.length?'PARTIAL_FORMAT_COVERAGE':'NO_SUPPORTED_SOURCE_FORMAT',files,limitations:'Independent source read/hash and exact Blender object names only. Does not authenticate original-to-deployed render lineage, candidate execution, material/geometry equivalence or semantic roles. Other formats require separate corroboration.'};
}
