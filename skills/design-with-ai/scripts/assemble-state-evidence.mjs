#!/usr/bin/env node
// Assemble recorded state observations; never invent PASS, source identities,
// runtime assertions or authority. The ordinary iteration gate remains required.
import {createHash} from 'node:crypto';
import {existsSync,lstatSync,readFileSync,realpathSync,writeFileSync,rmSync} from 'node:fs';
import {dirname,relative,resolve,isAbsolute,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {inspectStateEvidence} from './state-render-evidence.mjs';
import {checkStructuralScope} from './concept-exploration.mjs';
import {gitRoot,snapshotProjectSource,snapshotRootedSource} from './project-source-snapshot.mjs';

const demand=(v,m)=>{if(!v)throw Error(m);};
const sha=b=>createHash('sha256').update(b).digest('hex');
const text=v=>typeof v==='string'&&v.trim().length>0;
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const keys=(v,required,optional=[])=>object(v)&&required.every(k=>Object.hasOwn(v,k))&&Object.keys(v).every(k=>required.includes(k)||optional.includes(k));
const portable=p=>text(p)&&p.split('/').every(part=>/^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(part)&&!part.endsWith('.')&&!/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part));
const MAX_FILE=16*1024*1024;
const captureKeys=['stateId','phase','surfaceId','state','viewport','context','sourceDigest','command','environment','assertion','result'];

function evidenceReader(root){
 const realRoot=realpathSync(root);
 let count=0,total=0;
 demand(lstatSync(root).isDirectory()&&!lstatSync(root).isSymbolicLink(),'Invalid evidence root');
 return path=>{
  demand(portable(path),'Unsafe evidence path: '+String(path));
  let file=root;
  for(const [i,part] of path.split('/').entries()){
   file=resolve(file,part);const st=lstatSync(file);
   demand(!st.isSymbolicLink()&&(i===path.split('/').length-1?st.isFile():st.isDirectory()),'Unsafe evidence artifact: '+path);
  }
  const rel=relative(realRoot,realpathSync(file)),st=lstatSync(file);
  demand(rel!=='..'&&!rel.startsWith('..'+sep)&&!isAbsolute(rel)&&st.nlink===1&&st.size>0&&st.size<=MAX_FILE,'Invalid artifact size or identity: '+path);
  total+=st.size;count++;
  demand(total<=256*1024*1024&&count<=1024,'Assembly artifact budget exceeded');
  const bytes=readFileSync(file);
  demand(bytes.length===st.size,'Artifact changed while reading: '+path);
  return {bytes,ref:{path,sha256:sha(bytes)}};
 };
}

export function assembleStateEvidence({receiptPath,receipt,decisionRecord,manifest,sourceDigest,bundleName,findingsBaselineSha256}){
 demand(receipt?.schemaVersion===2,'A v2 draft iteration receipt is required');
 demand(typeof sourceDigest==='string'&&/^[a-f0-9]{64}$/.test(sourceDigest),'Current product fingerprint required');
 demand(portable(bundleName)&&!bundleName.includes('/')&&/\.json$/i.test(bundleName),'Use a fresh JSON bundle filename beside the receipt');
 const root=dirname(resolve(receiptPath)),read=evidenceReader(root);
 const scope=checkStructuralScope(decisionRecord?.packet,(Array.isArray(receipt.scope)?receipt.scope:[]).map(x=>x?.route),'receipt');
 demand(scope.ok,scope.problems.join('; '));
 demand(keys(manifest,['schemaVersion','captures'],['experienceReview','productTestEvidence'])&&manifest.schemaVersion===1&&Array.isArray(manifest.captures)&&manifest.captures.length>0&&manifest.captures.length<=256,'Invalid capture manifest');
 const captures=manifest.captures.map(c=>{
  demand(keys(c,['image','runtime','transitionFrames'])&&Array.isArray(c.transitionFrames)&&c.transitionFrames.length<=64,'Invalid capture input');
  const runtime=read(c.runtime),observed=JSON.parse(runtime.bytes.toString('utf8'));
  demand(object(observed)&&captureKeys.every(k=>Object.hasOwn(observed,k)),'Runtime observation missing required fields: '+c.runtime);
  const capture=Object.fromEntries(captureKeys.map(k=>[k,observed[k]]));
  if(Object.hasOwn(observed,'baselineKind'))capture.baselineKind=observed.baselineKind;
  return {...capture,image:read(c.image).ref,runtime:runtime.ref,transitionFrames:c.transitionFrames.map(f=>{
   demand(keys(f,['path','offsetMs']),'Invalid transition input');
   return {...read(f.path).ref,offsetMs:f.offsetMs};
  })};
 });
 const bundle={schemaVersion:1,decisionRecord,captures};
 for(const k of ['experienceReview','productTestEvidence'])if(Object.hasOwn(manifest,k))bundle[k]=read(manifest[k]).ref;
 const bytes=Buffer.from(JSON.stringify(bundle,null,2)+'\n');
 demand(bytes.length<=MAX_FILE,'Bundle exceeds evidence budget');
 const ref={path:bundleName,sha256:sha(bytes)},output=resolve(root,bundleName);
 // No existing receipt, evidence file or previous proof is overwritten.
 writeFileSync(output,bytes,{flag:'wx'});
 try{
  const verified=inspectStateEvidence(receiptPath,{...receipt,stateEvidence:ref},sourceDigest,{findingsBaselineSha256});
  demand(verified.valid,verified.problems.join('; '));
  return {status:'MATCHED',stateEvidence:ref,captureCount:captures.length,reviewRequest:verified.reviewRequest,experienceReviewStatus:verified.experienceReview.status,limitation:'Mechanical evidence assembly only; no independent approval, test execution or COMPLETE verdict.'};
 }catch(error){rmSync(output,{force:true});throw error;}
}

function cli(args){
 if(args.length===1&&args[0]==='--help'){
  console.log('Usage: node assemble-state-evidence.mjs --receipt <draft.json> --captures <manifest.json> --bundle <fresh-filename.json> --project-root <root> [--record <decision-record.json>] [--baseline <frozen-findings.json>]');
  return 0;
 }
 const opts=new Map();
 for(let i=0;i<args.length;i+=2){demand(['--receipt','--captures','--bundle','--project-root','--record','--baseline'].includes(args[i])&&text(args[i+1])&&!opts.has(args[i]),'Expected unique options; use --help');opts.set(args[i],args[i+1]);}
 for(const k of ['--receipt','--captures','--bundle','--project-root'])demand(opts.has(k),'Missing '+k);
 const receiptPath=resolve(opts.get('--receipt')),root=dirname(receiptPath),read=evidenceReader(root);
 const load=name=>JSON.parse(read(name).bytes.toString('utf8'));
 const relativeName=path=>relative(root,resolve(path)).split(sep).join('/');
 const receipt=load(relativeName(receiptPath)),manifest=load(relativeName(opts.get('--captures')));
 const record=opts.has('--record')?load(relativeName(opts.get('--record'))):{packet:load('direction-set.json'),decision:load('decision.json'),preEditCheckpoint:load('checkpoint.json')};
 if(!opts.has('--record'))for(const [key,name] of [['slice','slice.json'],['revisedSlice','revised-slice.json'],['refinement','refinement.json'],['designContract','design-contract.json'],['implementationBinding','implementation-binding.json']])if(existsSync(resolve(root,name)))record[key]=load(name);
 const project=realpathSync.native(resolve(opts.get('--project-root'))),git=gitRoot(project);
 demand(!git||realpathSync.native(git)===project,'Use the complete Git project root');
 demand(!git||gitRoot(process.cwd())===git,'Run in the actual project workspace');
 const snapshot=()=>git?snapshotProjectSource(project):snapshotRootedSource(project);
 const source=snapshot();
 const baseline=opts.has('--baseline')?read(relativeName(opts.get('--baseline'))).ref.sha256:null;
 const result=assembleStateEvidence({receiptPath,receipt,decisionRecord:record,manifest,sourceDigest:source.sha256,bundleName:opts.get('--bundle'),findingsBaselineSha256:baseline});
 try{demand(snapshot().sha256===source.sha256,'Product source changed during evidence assembly; use a project-ignored evidence directory');}
 catch(error){rmSync(resolve(root,result.stateEvidence.path),{force:true});throw error;}
 console.log(JSON.stringify(result,null,2));
 return 0;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{process.exitCode=cli(process.argv.slice(2));}catch(error){console.error(JSON.stringify({status:'INVALID',problems:[error.message]}));process.exitCode=1;}
}
