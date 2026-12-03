#!/usr/bin/env node
// Opt-in local phase guard. Actual write isolation is supplied by the
// Codex Windows sandbox, not inferred from shell strings. Not a security
// boundary against unrestricted same-user processes or unsupported hooks.
import {createHash,randomUUID} from 'node:crypto';
import {closeSync,existsSync,fsyncSync,lstatSync,mkdirSync,openSync,readFileSync,realpathSync,renameSync,rmSync,rmdirSync,writeFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {performance} from 'node:perf_hooks';
import {dirname,join,resolve,relative,isAbsolute,sep} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {gitRoot,snapshotProjectSource} from './project-source-snapshot.mjs';
import {hashArtifact,validateAll} from './validate-design-decision.mjs';
import {needsRenderedConcepts,verifyConceptFiles,validateConceptReview} from './concept-exploration.mjs';
import {runIndependentConceptReview} from './independent-concept-review.mjs';
import {discoverProjectLedger,readLedger,makeLedgerBaseline} from './findings-ledger.mjs';

const script=fileURLToPath(import.meta.url);
const MAX_JSON=4*1024*1024;
const MAX_COMMAND=7000;
const defaultRoot=()=>join(homedir(),'.codex','design-with-ai','pre-edit');
const demand=(v,m)=>{if(!v)throw Error(m);};
const canonical=p=>process.platform==='win32'?resolve(p).toLowerCase():resolve(p);
const equal=(a,b)=>canonical(a)===canonical(b);
const inside=(p,r)=>{const x=relative(canonical(r),canonical(p));return x!== '..'&&!x.startsWith('..'+sep)&&!isAbsolute(x);};
const digest=s=>createHash('sha256').update(s).digest('hex');
const statePath=(root,project)=>join(root,digest(canonical(project))+'.json');
const string=v=>typeof v==='string'&&v.length>0&&v.length<=4096;
function directory(p){
 const s=lstatSync(p);demand(s.isDirectory()&&!s.isSymbolicLink(),'Expected real directory: '+p);return realpathSync.native(p);
}
function regular(p){
 const s=lstatSync(p);demand(s.isFile()&&!s.isSymbolicLink()&&s.nlink===1,'Expected regular file: '+p);return realpathSync.native(p);
}
function readJson(p){
 regular(p);demand(lstatSync(p).size<=MAX_JSON,'JSON size limit: '+p);
 return JSON.parse(readFileSync(p,'utf8'));
}
function readState(p){
 let v;
 try{v=readJson(p);}catch(error){throw Error('PRE_EDIT_STATE_CORRUPT: external recovery required ('+error.message.slice(0,160)+')');}
 demand(v&&v.schemaVersion===1&&string(v.id)&&string(v.project)&&string(v.scratch)&&string(v.codex)&&string(v.shell)&&/^[a-f0-9]{64}$/.test(v.sourceDigest)&&['EXPLORING','APPROVED','IMPLEMENTING'].includes(v.phase),'PRE_EDIT_STATE_CORRUPT: invalid phase state');
 return v;
}
function replaceState(p,v){
 const temp=p+'.'+randomUUID()+'.tmp';
 try{
  // Flush file contents before publishing the name. Never truncate the
  // active state in place. Verify the published bytes before granting access.
  const bytes=Buffer.from(JSON.stringify(v,null,2)+'\n','utf8');
  writeFileSync(temp,bytes,{flag:'wx',mode:0o600,flush:true});
  demand(readFileSync(temp).equals(bytes),'PRE_EDIT_STATE_WRITE_FAILED: temporary bytes differ');
  renameSync(temp,p);
  const fd=openSync(p,'r+');
  try{fsyncSync(fd);}finally{closeSync(fd);}
  if(process.platform!=='win32'){
   const parent=openSync(dirname(p),'r');
   try{fsyncSync(parent);}finally{closeSync(parent);}
  }
  demand(readFileSync(p).equals(bytes),'PRE_EDIT_STATE_WRITE_FAILED: published bytes differ');
 }finally{rmSync(temp,{force:true});}
}
function withPhaseLock(file,run,{waitMs=0}={}){
 const lock=file+'.lock',deadline=performance.now()+waitMs;
 const sleeper=new Int32Array(new SharedArrayBuffer(4));
 while(true){
  try{mkdirSync(lock);break;}catch(error){
   if(error.code!=='EEXIST')throw error;
   const remaining=deadline-performance.now();
   if(remaining<=0)throw Error('Phase transition busy; retry after the current check');
   Atomics.wait(sleeper,0,0,Math.min(25,remaining));
  }
 }
 try{return run();}finally{rmdirSync(lock);}
}
function stateFor(project,root){
 const file=statePath(root,project);
 return {file,state:readState(file)};
}
function completeGitRoot(project){
 const root=gitRoot(project);
 return root!==null&&equal(root,realpathSync.native(project));
}
function sourceDigest(project){
 const result=snapshotProjectSource(project);
 demand(result&&completeGitRoot(project),'Expected complete Git project');
 return result.sha256;
}
function executable(p){demand(isAbsolute(p)&&!/[\"\r\n]/.test(p),'Use absolute executable path');return regular(p);}
function psQuote(s){return "'"+s.replaceAll("'","''")+"'";}
function commandQuote(s){demand(!/[\"\r\n%]/.test(s),'Unsafe wrapper path');return '"'+s+'"';}
function runSandbox(state,program,args,options={},controlRoot=defaultRoot()){
 demand(equal(directory(state.scratch),state.scratch),'Scratch directory identity changed');
 // Resolve configuration only from the trusted control directory. A candidate
 // may create .codex files in scratch, but those are not configuration inputs.
 const cwd=directory(controlRoot);
 const profile='dwa_phase_'+state.id.replace(/[^a-zA-Z0-9]/g,'');
 const rules=JSON.stringify(':root')+'="read",'+JSON.stringify(state.scratch)+'="write"';
 const run=spawnSync(state.codex,['sandbox','-P',profile,'-C',cwd,
  '-c','permissions.'+profile+'.filesystem={'+rules+'}',
  '-c','permissions.'+profile+'.network.enabled=false',
  '--',program,...args],{cwd,shell:false,windowsHide:true,...options});
 if(run.error)throw run.error;
 return run;
}

// Exercise the installed sandbox against real scratch and control files,
// and attempt a non-modifying read/write open of a real tracked source.
function probeSandbox(state,controlRoot){
 const sentinel=join(controlRoot,'probe-'+state.id+'.txt');
 const probe=join(state.scratch,'probe-'+state.id+'.cjs');
 const out=join(state.scratch,'probe-result-'+state.id+'.txt');
 const candidate=['AGENTS.md','package.json','README.md'].map(n=>join(state.project,n)).find(p=>existsSync(p)&&lstatSync(p).isFile()&&!lstatSync(p).isSymbolicLink());
 demand(candidate,'Sandbox probe requires a real project source file (AGENTS.md, package.json or README.md)');
 writeFileSync(sentinel,'immutable',{flag:'wx'});
 const body="const fs=require('node:fs');const [sentinel,out,source]=process.argv.slice(2);let r={};try{r.read=fs.readFileSync(sentinel,'utf8')}catch(e){r.read=e.code}try{fs.writeFileSync(out,'writable',{flag:'wx'});r.scratch=true}catch(e){r.scratch=e.code}try{const fd=fs.openSync(sentinel,'r+');fs.closeSync(fd);r.control='WRITABLE'}catch(e){r.control=e.code}try{const fd=fs.openSync(source,'r+');fs.closeSync(fd);r.source='WRITABLE'}catch(e){r.source=e.code}try{r.sourceReadable=fs.readFileSync(source).length>0}catch(e){r.sourceReadable=false}console.log(JSON.stringify(r));";
 try{
  writeFileSync(probe,body,{flag:'wx'});
  const result=runSandbox(state,process.execPath,[probe,sentinel,out,candidate],{encoding:'utf8',timeout:45000,maxBuffer:65536},controlRoot);
  demand(result.status===0,'Sandbox probe failed: '+String(result.stderr??'').slice(0,1000));
  const evidence=JSON.parse(result.stdout.trim());
  demand(evidence.read==='immutable'&&evidence.scratch===true&&evidence.sourceReadable===true&&['EPERM','EACCES'].includes(evidence.control)&&['EPERM','EACCES'].includes(evidence.source)&&readFileSync(sentinel,'utf8')==='immutable'&&readFileSync(out,'utf8')==='writable','Sandbox did not enforce the required write boundary');
  return evidence;
 }finally{for(const p of [sentinel,probe,out])rmSync(p,{force:true});}
}

function prepareState({project,scratch,codex,shell,root,probe,ownerTurnApproval='host-prompt'}){
 demand(['host-prompt','external'].includes(ownerTurnApproval),'Invalid owner turn approval mode');
 const parent=directory(dirname(resolve(scratch)));scratch=join(parent,resolve(scratch).split(sep).at(-1));
 demand(!existsSync(scratch)&&!inside(scratch,project)&&!inside(project,scratch)&&!inside(scratch,root)&&!inside(root,scratch),'Use a new isolated scratch directory outside project/control root');
 mkdirSync(scratch);scratch=directory(scratch);
 mkdirSync(join(scratch,'tmp'));
 const state={schemaVersion:1,id:randomUUID(),project,scratch,codex:executable(codex),shell:executable(shell),phase:'EXPLORING',ownerTurnApproval,findingsScopePolicy:'BIND_WHEN_LEDGER_EXISTS',sourceDigest:sourceDigest(project),armedAt:new Date().toISOString(),session:null,turn:null};
 const evidence=probe(state,root);
 demand(sourceDigest(project)===state.sourceDigest,'Project changed during arm');
 mkdirSync(join(scratch,'evidence'));
 state.sandboxProbe=evidence;
 return state;
}

export function arm({project,scratch,codex,shell,root=defaultRoot(),probe=probeSandbox,ownerTurnApproval='host-prompt'}){
 demand(process.platform==='win32','This local sandbox adapter is qualified for Windows only');
 project=directory(project);
 demand(completeGitRoot(project),'Arm the complete Git project root');
 mkdirSync(root,{recursive:true,mode:0o700});root=directory(root);
 demand(!inside(root,project)&&!inside(project,root),'Control root must be separate from project');
 const file=statePath(root,project);
 return withPhaseLock(file,()=>{
  demand(!existsSync(file),'Project already armed; inspect status or explicitly disarm');
  const state=prepareState({project,scratch,codex,shell,root,probe,ownerTurnApproval});
  replaceState(file,state);
  return state;
 });
}

// Resolve the operator's currently installed executable and probe its
// actual capabilities. No globally pinned version or automatic mid-turn swap.
// A qualified run keeps its resolved binary; never carry forward approval.
export function requalify({project,scratch,codex,shell,root=defaultRoot(),probe=probeSandbox}){
 demand(process.platform==='win32','This local sandbox adapter is qualified for Windows only');
 project=directory(project);root=directory(root);
 demand(completeGitRoot(project)&&!inside(root,project)&&!inside(project,root),'Invalid qualification roots');
 const file=statePath(root,project);
 return withPhaseLock(file,()=>{
  const previous=readState(file);
  demand(equal(previous.project,project),'Phase project mismatch');
  demand(previous.phase==='EXPLORING'&&previous.session===null&&previous.turn===null&&!previous.approval,'Requalification requires an unbound exploration; finish the active session before a new arm');
  demand(sourceDigest(project)===previous.sourceDigest,'PRE_EDIT_SOURCE_CHANGED');
  const bytes=readFileSync(file);
  const state=prepareState({project,scratch,codex,shell,root,probe,ownerTurnApproval:previous.ownerTurnApproval??'external'});
  demand(state.sourceDigest===previous.sourceDigest&&readFileSync(file).equals(bytes),'Qualification inputs changed');
  replaceState(file,state);
  return {...state,previousScratchPreserved:previous.scratch};
 });
}

// Explicit external recovery only. Keep the corrupt original in place
// until a newly probed EXPLORING state is ready. Never restore APPROVED or
// IMPLEMENTING from backups or infer the prior session from damaged bytes.
export function recover({project,scratch,codex,shell,expectedSource,corruptSha256,root=defaultRoot(),probe=probeSandbox}){
 project=directory(project);root=directory(root);
 demand(completeGitRoot(project)&&!inside(root,project)&&!inside(project,root),'Invalid recovery roots');
 demand(/^[a-f0-9]{64}$/.test(expectedSource??'')&&/^[a-f0-9]{64}$/.test(corruptSha256??''),'Recovery requires independently recorded source digest and corrupt file SHA-256');
 const file=statePath(root,project);
 return withPhaseLock(file,()=>{
  regular(file);
  demand(lstatSync(file).size<=MAX_JSON,'Oversized corrupt state; inspect externally');
  const bytes=readFileSync(file);
  demand(digest(bytes)===corruptSha256,'Corrupt state bytes changed');
  let invalid=false;
  try{readState(file);}catch(error){if(error.message.startsWith('PRE_EDIT_STATE_CORRUPT:'))invalid=true;else throw error;}
  demand(invalid,'Recovery refuses a valid phase; use the normal lifecycle');
  demand(sourceDigest(project)===expectedSource,'PRE_EDIT_SOURCE_CHANGED: recovery baseline differs');
  const backup=file+'.corrupt-'+randomUUID()+'.bin';
  writeFileSync(backup,bytes,{flag:'wx',mode:0o600,flush:true});
  demand(readFileSync(backup).equals(bytes),'Corrupt-state backup verification failed');
  const state=prepareState({project,scratch,codex,shell,root,probe,ownerTurnApproval:'external'});
  demand(state.sourceDigest===expectedSource&&readFileSync(file).equals(bytes),'Recovery inputs changed');
  replaceState(file,state);
  return {...state,corruptBackup:backup};
 });
}
function readRecord(state){
 const root=directory(join(state.scratch,'evidence'));
 demand(inside(root,state.scratch),'Evidence escaped scratch');
 const record={packet:readJson(join(root,'direction-set.json')),decision:readJson(join(root,'decision.json')),preEditCheckpoint:readJson(join(root,'checkpoint.json')),requireStructural:true};
 for(const [key,name] of [['slice','slice.json'],['revisedSlice','revised-slice.json'],['refinement','refinement.json']]){
  if(existsSync(join(root,name)))record[key]=readJson(join(root,name));
 }
 return validateRecord(state,record,root);
}
function validateRecord(state,record,root){
 const result=validateAll(record);
 demand(result.ok&&result.structuralIdentity==='MATCHED',result.errors.join('; '));
 demand(needsRenderedConcepts(record.packet,result.riskLevel),'Armed structural work requires rendered concepts');
 demand(record.packet.structuralEvidence.baseline.sourceDigest===state.sourceDigest,'Concept baseline does not match the armed source');
 const evidence=verifyArmedConceptFiles(state,record.packet,result.riskLevel,root);
 return {recordHash:hashArtifact(record),packetHash:hashArtifact(record.packet),conceptReviewHash:hashArtifact(record.preEditCheckpoint.conceptReview),reviewer:record.preEditCheckpoint.conceptReview.reviewer,evidence,selectedDirectionId:record.decision.selectedDirectionId,actorKind:record.decision.actorKind,ownerResponseRef:record.decision.ownerResponseRef??null};
}
// A review is an external control-plane action, not an approval. Freeze
// inputs in an operator-owned directory; never trust a candidate-authored
// reviewer identity or carry a verdict across a changed packet.
// Resolve both sides of the control-plane boundary before comparing paths.
// A Windows short name or aliased ancestor must not change file identity;
// the final directory and file still have to be real, non-linked objects.
function externalReviewLocation(review,root){
 const control=directory(root),folder=directory(review.reviewRoot),file=regular(review.resultPath);
 demand(inside(folder,control)&&!equal(folder,control)&&equal(dirname(file),folder),'Invalid external review location');
 return {folder,file};
}
// Newly reviewed packets must bind the ledger snapshot whenever a durable
// ledger exists (including an initialized scratch ledger). Existing ready
// legacy packets retain their original immutable identity.
function requireBoundFindingsScope(state,packet,evidenceRoot,{legacyReady=false}={}){
 if(packet?.structuralEvidence?.findingsBaseline)return;
 if(legacyReady&&!state.findingsScopePolicy&&state.review?.status==='REVIEW_READY'&&state.review.packetHash===hashArtifact(packet))return;
 demand(!discoverProjectLedger(state.project)&&!existsSync(join(evidenceRoot,'findings-ledger.json')),'STRUCTURAL_SCOPE_BASELINE_REQUIRED: bind the frozen findings baseline before independent review');
}
function verifyArmedConceptFiles(state,packet,riskLevel,evidenceRoot){
 requireBoundFindingsScope(state,packet,evidenceRoot,{legacyReady:true});
 const binding=packet.structuralEvidence.findingsBaseline;
 return verifyConceptFiles(packet,riskLevel,evidenceRoot,{onRead:(ref,bytes)=>{
  if(!binding||ref.path!==binding.path)return;
  try{
   const canonical=discoverProjectLedger(state.project);
   const scratch=join(evidenceRoot,'findings-ledger.json');
   const load=path=>{regular(path);demand(lstatSync(path).size<=MAX_JSON,'Ledger exceeds bounded preflight');return readLedger(path);};
   const existing=canonical?load(canonical):null;
   const candidate=existsSync(scratch)?load(scratch):existing;
   demand(candidate,'No durable ledger for bound baseline');
   if(existing)demand(JSON.stringify(candidate.events.slice(0,existing.events.length))===JSON.stringify(existing.events),'Scratch ledger rewrites canonical history');
   const baseline=JSON.parse(bytes.toString('utf8'));
   demand(['IMPROVE','RESTYLE','SCOPED_COSMETIC'].includes(baseline.intent)&&string(baseline.ledgerSnapshot?.runId),'Invalid frozen baseline identity');
   const actual=makeLedgerBaseline(candidate,{scope:baseline.scope,intent:baseline.intent,runId:baseline.ledgerSnapshot.runId});
   demand(hashArtifact(actual)===hashArtifact(baseline),'Frozen baseline does not cover the current pre-edit ledger');
  }catch(error){throw Error('STRUCTURAL_SCOPE_BASELINE_INVALID: '+error.message);}
 }});
}
function previousReview(state,root){
 for(const r of [state.review,state.lastIndependentReview]){
 if(!r||!['REWORK_REQUIRED','REVIEW_READY'].includes(r.status))continue;
 try{
  const {folder,file}=externalReviewLocation(r,root),bytes=readFileSync(file);
  demand(bytes.length<=MAX_JSON&&digest(bytes)===r.resultSha256,'Prior review bytes changed');
  const receipt=JSON.parse(bytes.toString('utf8'));
  demand(receipt.packetHash===r.packetHash&&receipt.sourceDigest===state.sourceDigest&&receipt.status===r.status,'Prior review identity mismatch');
  demand(receipt.assessment&&receipt.manifestHash,'No completed independent assessment');
  return {root:folder,receipt,reference:r};
 }catch{/* invalid history never authorizes or caches a verdict */}
 }
 return undefined;
}
export function reviewConcepts({project,root=defaultRoot(),blender,expectedPacketHash,delegatedRequest,run=runIndependentConceptReview}){
 project=directory(project);root=directory(root);
 const {file}=stateFor(project,root);
 const captured=withPhaseLock(file,()=>{
  const state=readState(file);
  demand(state.phase==='EXPLORING'&&state.session&&state.turn,'An active exploration session is required');
  demand(sourceDigest(project)===state.sourceDigest,'PRE_EDIT_SOURCE_CHANGED');
  demand(state.review?.status!=='REVIEW_RUNNING'||!expectedPacketHash,'PRE_EDIT_REVIEW_ALREADY_RUNNING');
  const evidenceRoot=directory(join(state.scratch,'evidence'));
  demand(inside(evidenceRoot,state.scratch),'Evidence escaped scratch');
  const packet=readJson(join(evidenceRoot,'direction-set.json'));
  if(expectedPacketHash){demand(hashArtifact(packet)===expectedPacketHash,'PRE_EDIT_HANDOFF_STALE');demand(state.review?.packetHash!==expectedPacketHash,'PRE_EDIT_REVIEW_ALREADY_RECORDED');}
  demand(packet?.schemaVersion===2&&packet.structuralEvidence?.baseline?.sourceDigest===state.sourceDigest,'Review packet must bind the active structural baseline');
  const reviewRoot=join(root,'review-'+randomUUID());mkdirSync(reviewRoot,{mode:0o700});
  // Invalidate any earlier review before a new external check begins.
  const previous=previousReview(state,root);
  let delegation=state.reviewDelegation;
  if(delegatedRequest){
   delegation=requestIdentity(state,delegatedRequest);
   demand(expectedPacketHash&&delegation.remaining>0,'PRE_EDIT_REVIEW_BUDGET_EXHAUSTED');
   blender=delegation.blender??undefined;
   delegation={...delegation,remaining:delegation.remaining-1};
  }
  replaceState(file,{...state,...(delegation?{reviewDelegation:delegation}:{}),lastIndependentReview:previous?.reference??null,review:{status:'REVIEW_RUNNING',packetHash:hashArtifact(packet),reviewRoot}});
  return {state,evidenceRoot,packet,reviewRoot,previous};
 });
 const {state,evidenceRoot,packet,reviewRoot,previous}=captured;
 const packetHash=hashArtifact(packet);
 let receipt;
 try{
  const check=validateAll({packet});
  if(!check.ok)receipt={schemaVersion:1,packetHash,sourceDigest:state.sourceDigest,status:'REWORK_REQUIRED',errors:check.errors,review:null,authority:'MECHANICAL_PREFLIGHT_NOT_APPROVAL'};
  else {requireBoundFindingsScope(state,packet,evidenceRoot);if(packet.structuralEvidence.findingsBaseline)verifyArmedConceptFiles(state,packet,check.riskLevel,evidenceRoot);receipt=run({packet,evidenceRoot,reviewRoot,codex:state.codex,implementerSession:state.session,project,blender,previous});}
 }catch(error){receipt={schemaVersion:1,packetHash,sourceDigest:state.sourceDigest,status:/^(CONSISTENCY_|STRUCTURAL_SCOPE_)/.test(error.message)?'REWORK_REQUIRED':'REVIEW_UNVERIFIED',errors:[error.message],review:null,authority:'LOCAL_REVIEW_NOT_APPROVAL'};}
 demand(receipt?.packetHash===packetHash&&receipt.sourceDigest===state.sourceDigest&&['REWORK_REQUIRED','REVIEW_UNVERIFIED','REVIEW_READY'].includes(receipt.status),'Reviewer returned an unrelated result');
 if(receipt.status==='REVIEW_READY'){
  const errors=validateConceptReview(receipt.review,packet,{selectedDirectionId:receipt.review?.selectedDirectionId},packetHash);
  demand(!errors.length&&receipt.review.reviewer.implementerRunId===state.session&&receipt.review.reviewer.runId!==state.session,'Invalid independent review: '+errors.join('; '));
 }
 const resultPath=join(reviewRoot,'operator-result.json');
 writeFileSync(resultPath,JSON.stringify(receipt,null,2)+'\n',{flag:'wx',flush:true,mode:0o600});
 return withPhaseLock(file,()=>{
  const current=readState(file);
  demand(current.id===state.id&&current.phase==='EXPLORING'&&current.session===state.session&&current.turn===state.turn&&current.review?.reviewRoot===reviewRoot,'Phase changed during independent review; result retained but not bound');
  demand(sourceDigest(project)===state.sourceDigest,'PRE_EDIT_SOURCE_CHANGED during independent review');
  const now=readJson(join(evidenceRoot,'direction-set.json'));
  demand(hashArtifact(now)===packetHash,'PRE_EDIT_CONCEPT_CHANGED during independent review');
  if(receipt.status==='REVIEW_READY')verifyArmedConceptFiles(current,packet,validateAll({packet}).riskLevel,evidenceRoot);
  const bytes=readFileSync(regular(resultPath));
  const review={status:receipt.status,packetHash,reviewRoot,resultPath,resultSha256:digest(bytes),reviewHash:receipt.review?hashArtifact(receipt.review):null,selectedDirectionId:receipt.review?.selectedDirectionId??null};
  replaceState(file,{...current,review,lastIndependentReview:receipt.assessment&&receipt.manifestHash?review:current.lastIndependentReview??null});
  return {...receipt,resultPath,phase:'EXPLORING'};
 });
}

// Read-only handoff. Only a trusted external operator may start a review;
// this adapter never approves, resumes, spawns an implementer, or releases writes.
export function conceptHandoff({project,root=defaultRoot()}){
 project=directory(project);root=directory(root);
 const {file,state}=stateFor(project,root);
 const base={phase:state.phase,session:state.session,sourceDigest:state.sourceDigest,approvalRequired:state.phase==='EXPLORING'};
 if(state.phase!=='EXPLORING')return {...base,nextAction:state.phase==='APPROVED'?'RESUME_APPROVED_SESSION':'IMPLEMENTATION_IN_PROGRESS'};
 if(!state.session||!state.turn)return {...base,nextAction:'START_EXPLORATION'};
 const evidenceRoot=directory(join(state.scratch,'evidence'));
 demand(inside(evidenceRoot,state.scratch),'Evidence escaped scratch');
 const path=join(evidenceRoot,'direction-set.json');
 if(!existsSync(path))return {...base,nextAction:'PREPARE_CONCEPTS'};
 const packet=readJson(path),packetHash=hashArtifact(packet);
 demand(packet?.schemaVersion===2,'Structural concept requires DIRECTION_SET schemaVersion 2');
 const result={...base,packetHash,artifactId:packet.artifactId};
 // Do not race a live reviewer, even if a different packet has appeared.
 if(state.review?.status==='REVIEW_RUNNING')return {...result,nextAction:'REVIEW_RUNNING'};
 demand(sourceDigest(project)===state.sourceDigest,'PRE_EDIT_SOURCE_CHANGED');
 const check=validateAll({packet});
 if(!check.ok)return {...result,nextAction:'REPAIR_CONCEPT',errors:check.errors};
 demand(packet.structuralEvidence?.baseline?.sourceDigest===state.sourceDigest,'Review packet must bind the active structural baseline');
 try{verifyArmedConceptFiles(state,packet,check.riskLevel,evidenceRoot);}catch(error){if(/^STRUCTURAL_SCOPE_/.test(error.message))return {...result,nextAction:'REPAIR_CONCEPT',errors:[error.message]};throw error;}
 const r=state.review;
 if(!r||r.packetHash!==packetHash)return {...result,nextAction:'REVIEW_NEW_PACKET'};
 const {file:resultFile}=externalReviewLocation(r,root);
 const bytes=readFileSync(resultFile);
 demand(bytes.length<=MAX_JSON&&digest(bytes)===r.resultSha256,'PRE_EDIT_EXTERNAL_REVIEW_CHANGED');
 const receipt=JSON.parse(bytes.toString('utf8'));
 demand(receipt.packetHash===packetHash&&receipt.sourceDigest===state.sourceDigest&&receipt.status===r.status,'External review identity mismatch');
 // Detect concurrent phase/evidence changes before offering a next step.
 const current=readState(file);
 demand(current.id===state.id&&current.phase===state.phase&&current.session===state.session&&current.turn===state.turn&&hashArtifact(current.review)===hashArtifact(r)&&hashArtifact(readJson(path))===packetHash,'PRE_EDIT_HANDOFF_STALE');
 const details={...result,reviewStatus:receipt.status,resultPath:r.resultPath,summary:receipt.summary??null,errors:receipt.errors??[],efficiency:receipt.efficiency??null};
 if(state.ownerApprovalIntent){try{const i=matchingOwnerIntent(state,{id:state.id,session:state.session,turn:state.turn});details.ownerApproval={selectedDirectionId:i.selectedDirectionId,ownerResponseRef:i.ownerResponseRef,turn:i.turn};}catch{}}
 if(receipt.status==='REVIEW_UNVERIFIED')return {...details,nextAction:'EXTERNAL_RETRY_REQUIRED'};
 if(receipt.status==='REWORK_REQUIRED'){
  const failures=Object.entries(receipt.assessment?.checks??{}).filter(([,v])=>v.verdict==='FAIL').map(([check,v])=>({check,reason:v.reason}));
  const contextFailures=(receipt.assessment?.contextAssessments??[]).flatMap(p=>Object.entries(p.checks).filter(([,v])=>v.verdict==='FAIL').map(([check,v])=>({directionId:p.directionId,proofId:p.proofId,check,reason:v.reason})));
  return {...details,nextAction:'REPAIR_CONCEPT',findings:[...failures,...contextFailures],preserve:'Keep unchanged qualified evidence; repair only concrete open findings.'};
 }
 demand(receipt.status==='REVIEW_READY'&&receipt.review?.reviewer?.implementerRunId===state.session&&hashArtifact(receipt.review)===r.reviewHash&&receipt.review.selectedDirectionId===r.selectedDirectionId,'Invalid external review');
 const errors=validateConceptReview(receipt.review,packet,{selectedDirectionId:r.selectedDirectionId},packetHash);
 demand(!errors.length,'Invalid independent review: '+errors.join('; '));
 // A checkpoint is prepared by the designer only with actual user authority.
 // Do not equate REVIEW_READY with APPROVED or fabricate delegation.
 const hostRecord=details.ownerApproval&&canCreateOwnerRecord(packet,evidenceRoot);
 const hasRecord=['decision.json','checkpoint.json'].every(n=>existsSync(join(evidenceRoot,n)));
 let recordReady=false,recordError=null;
 if(hasRecord){try{const record=readRecord(state);requireExternalReview(state,record,undefined,root);recordReady=true;if(details.ownerApproval&&(record.actorKind!=='HUMAN_OWNER'||record.ownerResponseRef!==details.ownerApproval.ownerResponseRef)){recordReady=false;recordError='Use the host-attested ownerResponseRef for this turn';}}catch(e){recordError=e.message;}}
 return {...details,nextAction:hostRecord?'OWNER_TURN_APPROVAL_READY':recordReady?(details.ownerApproval?'OWNER_TURN_APPROVAL_READY':'EXTERNAL_APPROVAL_REQUIRED'):'PREPARE_APPROVAL_RECORD',...(hostRecord?{ownerRecordMode:'HOST_CREATE'}:{}),selectedDirectionId:r.selectedDirectionId,reviewHash:r.reviewHash,productionObligations:receipt.review.productionObligations??[],recordError,preserve:'Use the exact protected conceptReview and actual owner/delegation reference. No new concept review or production writes.'};
}

// One bounded external step. An unchanged rejection, unavailable reviewer,
// or ready concept is not a reason to pay for another model invocation.
export function advanceConcepts(options){
 const before=conceptHandoff(options);
 if(before.nextAction!=='REVIEW_NEW_PACKET')return {...before,reviewStarted:false};
 // reviewConcepts independently validates the phase and full frozen source.
 // Require the same packet observed by the read-only handoff.
 reviewConcepts({...options,expectedPacketHash:before.packetHash});
 return {...conceptHandoff(options),reviewStarted:true};
}

// Explicit external enrollment for bounded, synchronous review requests.
// This delegates only reviewer invocation, never design approval or edits.
export function delegateReviewRequests({project,root=defaultRoot(),maxReviews,blender}){
 project=directory(project);root=directory(root);
 const limit=Number(maxReviews);
 demand(Number.isSafeInteger(limit)&&limit>=1&&limit<=3,'Review delegation requires --max-reviews 1..3');
 const {file}=stateFor(project,root);
 return withPhaseLock(file,()=>{
  const state=readState(file);
  demand(state.phase==='EXPLORING'&&!state.approval&&!state.reviewDelegation,'Review delegation requires an exploring phase without prior enrollment');
  demand(sourceDigest(project)===state.sourceDigest,'PRE_EDIT_SOURCE_CHANGED');
  const delegation={schemaVersion:1,limit,remaining:limit,blender:blender?executable(blender):null,enrolledAt:new Date().toISOString()};
  replaceState(file,{...state,reviewDelegation:delegation});
  return {phase:state.phase,reviewDelegation:delegation,approvalRequired:true};
 });
}
function requestIdentity(state,request){
 demand(state.phase==='EXPLORING'&&state.id===request.id&&state.session===request.session&&state.turn===request.turn&&string(request.session)&&string(request.turn),'PRE_EDIT_REVIEW_REQUEST_STALE');
 const d=state.reviewDelegation;
 demand(d?.schemaVersion===1&&Number.isSafeInteger(d.limit)&&d.limit>=1&&d.limit<=3&&Number.isSafeInteger(d.remaining)&&d.remaining>=0&&d.remaining<=d.limit,'PRE_EDIT_REVIEW_NOT_DELEGATED');
 return d;
}
export function delegatedReviewRequest(payload,{root=defaultRoot(),run=runIndependentConceptReview}={}){
 demand(typeof payload==='string'&&/^[A-Za-z0-9_-]+$/.test(payload)&&payload.length<=12000,'Invalid review request payload');
 const data=JSON.parse(Buffer.from(payload,'base64url').toString('utf8'));
 demand(data&&Object.keys(data).length===4&&['id','project','session','turn'].every(k=>string(data[k])),'Invalid review request identity');
 const project=directory(data.project);
 const {state}=stateFor(project,root);
 const d=requestIdentity(state,data);
 const before=conceptHandoff({project,root});
 if(before.nextAction!=='REVIEW_NEW_PACKET')return {...before,reviewStarted:false,remainingReviews:d.remaining};
 demand(d.remaining>0,'PRE_EDIT_REVIEW_BUDGET_EXHAUSTED: ask the operator for next action, not approval');
 reviewConcepts({project,root,expectedPacketHash:before.packetHash,delegatedRequest:data,run});
 const after=stateFor(project,root).state;
 requestIdentity(after,data);
 return {...conceptHandoff({project,root}),reviewStarted:true,remainingReviews:after.reviewDelegation.remaining};
}

function requireExternalReview(state,record,manualReview,root){
 if(state.review){
  const review=state.review;
  demand(review.status==='REVIEW_READY'&&review.packetHash===record.packetHash,'PRE_EDIT_EXTERNAL_REVIEW_REQUIRED: current packet needs a qualified independent review');
  const {file:path}=externalReviewLocation(review,root),bytes=readFileSync(path);
  demand(bytes.length<=MAX_JSON&&digest(bytes)===review.resultSha256,'PRE_EDIT_EXTERNAL_REVIEW_CHANGED');
  const receipt=JSON.parse(bytes.toString('utf8'));
  demand(receipt.status==='REVIEW_READY'&&receipt.packetHash===record.packetHash&&receipt.sourceDigest===state.sourceDigest&&receipt.review?.reviewer?.implementerRunId===state.session&&hashArtifact(receipt.review)===review.reviewHash&&record.conceptReviewHash===review.reviewHash&&record.selectedDirectionId===review.selectedDirectionId,'PRE_EDIT_EXTERNAL_REVIEW_MISMATCH');
  return 'LOCAL_INDEPENDENT_SESSION_NOT_SIGNED';
 }
 // A real human reviewer remains supported, but manual review must be
 // explicitly corroborated by the trusted operator, never inferred.
 demand(string(manualReview)&&record.reviewer.context==='HUMAN'&&record.reviewer.channelRef===manualReview,'PRE_EDIT_EXTERNAL_REVIEW_REQUIRED: run review or explicitly corroborate a real human review');
 return 'LOCAL_OPERATOR_NOT_SIGNED';
}

// The trusted UserPromptSubmit hook, not the implementer, can attest an
// explicit owner selection. Accept only complete, unambiguous forms; never
// infer authority from a pasted transcript, a quote, a model recommendation
// or a generic "continue". No raw prompt is retained.
export function parseOwnerApproval(prompt){
 if(typeof prompt!=='string'||prompt.length>512||/[\r\n]/.test(prompt))return null;
 const value=prompt.trim();
 let m=/^DWA approve ([A-Za-z0-9_-]{1,64}) ([A-Za-z0-9_.-]{1,128}) and implement\.?$/i.exec(value);
 if(m)return {direction:m[1],artifact:m[2],kind:'exact'};
 m=/^(?:Nutze design-with-ai\. )?Ich genehmige Variante ([A-Za-z0-9_-]{1,64}) des gepr\u00fcften (v[1-9][0-9]*)-Konzepts\. Setze sie um(?: und verifiziere das Ergebnis)?\.$/iu.exec(value);
 if(m)return {direction:m[1],artifact:m[2].toLowerCase(),kind:'version'};
 m=/^(?:Use design-with-ai\. )?I approve (?:option|variant|direction) ([A-Za-z0-9_-]{1,64}) of the reviewed (v[1-9][0-9]*) concept\. Implement it(?: and verify the result)?\.$/i.exec(value);
 if(m)return {direction:m[1],artifact:m[2].toLowerCase(),kind:'version'};
 return null;
}
function matchingOwnerIntent(state,request){
 const i=state.ownerApprovalIntent,r=state.review;
 demand(state.ownerTurnApproval==='host-prompt'&&state.phase==='EXPLORING'&&i&&r?.status==='REVIEW_READY'&&state.id===request.id&&state.session===request.session&&state.turn===request.turn&&i.phaseId===state.id&&i.session===state.session&&i.turn===state.turn&&i.packetHash===r.packetHash&&i.reviewHash===r.reviewHash&&i.resultSha256===r.resultSha256&&i.selectedDirectionId===r.selectedDirectionId&&i.sourceDigest===state.sourceDigest&&string(i.ownerResponseRef),'PRE_EDIT_OWNER_APPROVAL_MISSING_OR_STALE');
 return i;
}
export function captureOwnerTurnApproval(event,{root=defaultRoot()}={}){
 if(event?.hook_event_name!=='UserPromptSubmit'||!identity(event)||!string(event.cwd))return null;
 const armed=active(event.cwd,root);
 if(!armed||armed.state.phase!=='EXPLORING'||armed.state.ownerTurnApproval!=='host-prompt'||armed.state.session!==event.session_id)return null;
 return withPhaseLock(armed.file,()=>{
  const state=readState(armed.file);
  if(state.phase!=='EXPLORING'||state.session!==event.session_id||state.ownerTurnApproval!=='host-prompt')return null;
  let intent=null;
  const selection=parseOwnerApproval(event.prompt),r=state.review;
  if(selection&&r?.status==='REVIEW_READY'&&r.selectedDirectionId===selection.direction){
   try{
    const packet=readJson(join(state.scratch,'evidence','direction-set.json'));
    const matches=selection.kind==='exact'?packet.artifactId===selection.artifact:typeof packet.artifactId==='string'&&packet.artifactId.toLowerCase().endsWith('-'+selection.artifact);
    const {file}=externalReviewLocation(r,root);
    demand(lstatSync(file).size<=MAX_JSON,'Oversized review receipt');
    const bytes=readFileSync(file);
    const receipt=JSON.parse(bytes.toString('utf8'));
    if(matches&&hashArtifact(packet)===r.packetHash&&bytes.length<=MAX_JSON&&digest(bytes)===r.resultSha256&&receipt.status==='REVIEW_READY'&&receipt.packetHash===r.packetHash&&receipt.sourceDigest===state.sourceDigest&&receipt.review?.reviewer?.implementerRunId===state.session&&hashArtifact(receipt.review)===r.reviewHash&&receipt.review.selectedDirectionId===selection.direction){
     intent={phaseId:state.id,session:state.session,turn:event.turn_id,packetHash:r.packetHash,reviewHash:r.reviewHash,resultSha256:r.resultSha256,sourceDigest:state.sourceDigest,selectedDirectionId:selection.direction,ownerResponseRef:'codex-user-turn:'+state.session+':'+event.turn_id,at:new Date().toISOString()};
    }
   }catch{}
  }
  if(state.ownerApprovalIntent||intent)replaceState(armed.file,{...state,turn:event.turn_id,ownerApprovalIntent:intent});
  return intent;
 });
}
// Read-only handoff is a fixed host operation: a restricted Windows
// sandbox may not be able to query the Git worktree. No caller-chosen paths
// or commands are evaluated here, and this never changes authorization.
export function handoffRequest(payload,{root=defaultRoot()}={}){
 demand(typeof payload==='string'&&/^[A-Za-z0-9_-]+$/.test(payload)&&payload.length<=12000,'Invalid handoff request');
 const data=JSON.parse(Buffer.from(payload,'base64url').toString('utf8'));
 demand(data&&Object.keys(data).length===4&&['id','project','session','turn'].every(k=>string(data[k])),'Invalid handoff request identity');
 const {file,state}=stateFor(directory(data.project),root);
 const matches=s=>s.phase===state.phase&&s.id===data.id&&s.session===data.session&&s.turn===data.turn;
 demand(matches(state),'PRE_EDIT_HANDOFF_STALE');
 const handoff=conceptHandoff({project:state.project,root});
 demand(matches(readState(file)),'PRE_EDIT_HANDOFF_STALE');
 return {...handoff,scratchRoot:state.scratch};
}

function canCreateOwnerRecord(packet,evidenceRoot){
 return ['quick','standard'].includes(packet.profile)&&['decision.json','checkpoint.json','slice.json','revised-slice.json','refinement.json'].every(n=>!existsSync(join(evidenceRoot,n)));
}
function createOwnerRecord(state,intent,root,runRecordSandbox){
 const evidenceRoot=directory(join(state.scratch,'evidence'));
 demand(inside(evidenceRoot,state.scratch),'Evidence escaped scratch');
 const packet=readJson(join(evidenceRoot,'direction-set.json'));
 if(!canCreateOwnerRecord(packet,evidenceRoot))return;
 demand(hashArtifact(packet)===intent.packetHash,'PRE_EDIT_CONCEPT_CHANGED');
 const {folder,file}=externalReviewLocation(state.review,root);
 const receipt=readJson(file);
 demand(digest(readFileSync(file))===intent.resultSha256&&hashArtifact(receipt.review)===intent.reviewHash&&receipt.status==='REVIEW_READY'&&receipt.packetHash===intent.packetHash&&receipt.sourceDigest===intent.sourceDigest&&receipt.review.selectedDirectionId===intent.selectedDirectionId,'PRE_EDIT_EXTERNAL_REVIEW_MISMATCH');
 const reviewed=receipt.review.directions;
 const selected=reviewed.find(d=>d.directionId===intent.selectedDirectionId);
 demand(selected&&string(selected.reason),'Selected direction has no review rationale');
 const decision={schemaVersion:2,artifactType:'DIRECTION_DECISION',artifactId:packet.artifactId+'-owner-decision',checkpointHash:intent.packetHash,briefHash:hashArtifact(packet.brief),selectedDirectionId:intent.selectedDirectionId,actorKind:'HUMAN_OWNER',ownerResponseRef:intent.ownerResponseRef,rationale:'Owner explicitly selected '+intent.selectedDirectionId+'. Independent review: '+selected.reason,rejectedDirections:packet.directions.filter(d=>d.id!==intent.selectedDirectionId).map(d=>{const observation=reviewed.find(v=>v.directionId===d.id);demand(observation&&string(observation.reason),'Missing reviewed alternative rationale');return {directionId:d.id,reason:'Not selected by owner. Independent review: '+observation.reason};})};
 const preEditCheckpoint={schemaVersion:1,artifactType:'DESIGN_PRE_EDIT_CHECKPOINT',checkpointHash:intent.packetHash,decisionHash:hashArtifact(decision),baselineHash:hashArtifact(packet.structuralEvidence.baseline),sourceDigest:intent.sourceDigest,authorityRef:intent.ownerResponseRef,captureRef:'codex-protected-review:'+intent.resultSha256,conceptReview:receipt.review};
 const record=validateRecord(state,{packet,decision,preEditCheckpoint,requireStructural:true},evidenceRoot);
 requireExternalReview(state,record,undefined,root);
 demand(sourceDigest(state.project)===state.sourceDigest,'PRE_EDIT_SOURCE_CHANGED before record creation');
 const staged=join(folder,'owner-record-'+randomUUID()+'.json');
 writeFileSync(staged,JSON.stringify({decision,preEditCheckpoint}),{flag:'wx',flush:true,mode:0o600});
 try{
  // Write into candidate-controlled paths only through the actual sandbox.
  // Exclusive file creation leaves any interrupted pair unapproved.
  const body="const fs=require('node:fs'),path=require('node:path');const [source,dir]=process.argv.slice(1);const data=JSON.parse(fs.readFileSync(source,'utf8'));for(const [name,value] of [['decision.json',data.decision],['checkpoint.json',data.preEditCheckpoint]])fs.writeFileSync(path.join(dir,name),JSON.stringify(value,null,2)+'\\n',{flag:'wx',flush:true,mode:0o600});";
  const result=runRecordSandbox(state,process.execPath,['-e',body,staged,evidenceRoot],{encoding:'utf8',timeout:30000,maxBuffer:65536},root);
  demand(result.status===0,'Owner record sandbox write failed: '+String(result.stderr??'').slice(0,500));
 }finally{rmSync(staged,{force:true});}
 return record.recordHash;
}
export function ownerApprovalRequest(payload,{root=defaultRoot(),runRecordSandbox=runSandbox}={}){
 demand(typeof payload==='string'&&/^[A-Za-z0-9_-]+$/.test(payload)&&payload.length<=12000,'Invalid owner approval request');
 const data=JSON.parse(Buffer.from(payload,'base64url').toString('utf8'));
 demand(data&&Object.keys(data).length===4&&['id','project','session','turn'].every(k=>string(data[k])),'Invalid owner approval identity');
 const {state}=stateFor(directory(data.project),root);
 let approved;
 if(state.phase==='APPROVED'&&state.approval?.ownerTurn){
  demand(state.id===data.id&&state.session===data.session&&state.turn===data.turn&&state.approval.ownerTurn===data.turn,'PRE_EDIT_OWNER_APPROVAL_MISSING_OR_STALE');
  demand(sourceDigest(state.project)===state.sourceDigest,'PRE_EDIT_SOURCE_CHANGED');
  const record=readRecord(state);requireExternalReview(state,record,undefined,root);
  demand(record.recordHash===state.approval.recordHash,'PRE_EDIT_CONCEPT_CHANGED after approval');
  approved=state;
 }else approved=approve({project:data.project,root,ownerRequest:data,runRecordSandbox});
 return {phase:approved.phase,nextAction:'CONTINUE_CURRENT_TURN',selectedDirectionId:approved.approval.selectedDirectionId,packetHash:approved.approval.packetHash,authority:approved.approval.authority,approvalRequired:false};
}

// Explicit trusted operator action OUTSIDE the locked agent sandbox. This
// is local approval, not a claim of signed independent reviewer authority.
export function approve({project,root=defaultRoot(),manualReview,ownerRequest,runRecordSandbox=runSandbox}){
 const {file}=stateFor(directory(project),root);
 return withPhaseLock(file,()=>{
 const state=readState(file);
 demand(state.phase==='EXPLORING'&&state.session&&state.turn,'An active exploration session is required');
 demand(sourceDigest(state.project)===state.sourceDigest,'PRE_EDIT_SOURCE_CHANGED');
 const ownerIntent=ownerRequest?matchingOwnerIntent(state,ownerRequest):null;
 let createdHash;
 if(ownerIntent){demand(!manualReview,'Owner prompt approval requires independent review');createdHash=createOwnerRecord(state,ownerIntent,root,runRecordSandbox);}
 const record=readRecord(state);
 if(createdHash)demand(record.recordHash===createdHash,'PRE_EDIT_CREATED_RECORD_CHANGED');
 const authority=requireExternalReview(state,record,manualReview,root);
 if(ownerIntent)demand(!manualReview&&record.actorKind==='HUMAN_OWNER'&&record.ownerResponseRef===ownerIntent.ownerResponseRef&&record.selectedDirectionId===ownerIntent.selectedDirectionId&&record.packetHash===ownerIntent.packetHash&&record.conceptReviewHash===ownerIntent.reviewHash,'PRE_EDIT_OWNER_RECORD_MISMATCH');
 demand(sourceDigest(state.project)===state.sourceDigest,'PRE_EDIT_SOURCE_CHANGED during approval');
 const current=readState(file);
 demand(current.id===state.id&&current.phase==='EXPLORING'&&current.session===state.session&&current.turn===state.turn,'Phase changed during approval');
 const approved={...state,phase:'APPROVED',ownerApprovalIntent:null,approval:{...record,at:new Date().toISOString(),authority,...(ownerIntent?{ownerTurn:ownerIntent.turn,ownerResponseRef:ownerIntent.ownerResponseRef}: {})}};
 replaceState(file,approved);return approved;
 });
}
function active(cwd,root){
 if(!isAbsolute(cwd)||!existsSync(root)||!existsSync(cwd))return null;
 let dir=directory(cwd);
 while(true){
  const file=statePath(root,dir);
  if(existsSync(file)){const state=readState(file);demand(equal(dir,state.project),'Phase project mismatch');return {file,state};}
  const up=dirname(dir);if(up===dir)return null;dir=up;
 }
}
const deny=reason=>({hookSpecificOutput:{hookEventName:'PreToolUse',permissionDecision:'deny',permissionDecisionReason:reason}});
const rewrite=(event,command)=>({hookSpecificOutput:{hookEventName:'PreToolUse',permissionDecision:'allow',updatedInput:{...event.tool_input,command},additionalContext:'DWA exploration: product source is read-only. Use $env:DWA_SCRATCH_ROOT for prototypes and its evidence subdirectory for actual concept PNGs, decision and review. External approval is required before production writes.'}});
const identity=e=>string(e.session_id)&&string(e.turn_id);
const readOnlyTool=name=>['view_image','update_plan'].includes(name);
const shellTool=name=>['Bash','exec_command'].includes(name);
const isHandoff=event=>shellTool(event.tool_name)&&typeof event.tool_input?.command==='string'&&event.tool_input.command.trim()==='dwa-handoff';
function handoffTool(event,state){
 const input=event.tool_input;
 demand(!input.sandbox_permissions||input.sandbox_permissions==='use_default','Permission escalation is not allowed');
 const cwd=input.workdir?directory(resolve(state.project,input.workdir)):directory(event.cwd);
 demand(inside(cwd,state.project)||inside(cwd,state.scratch),'Shell workdir outside project or scratch');
 const request=Buffer.from(JSON.stringify({id:state.id,project:state.project,session:state.session,turn:state.turn})).toString('base64url');
 const output=rewrite(event,'& '+commandQuote(process.execPath)+' '+commandQuote(script)+' handoff-request '+request);
 output.hookSpecificOutput.additionalContext='DWA read-only host handoff. Follow nextAction. This command never releases production writes.';
 return output;
}
// Pure exploration decision: cannot publish state or authorize a write.
function explorationTool(event,state){
  if(readOnlyTool(event.tool_name))return {};
  if(shellTool(event.tool_name)){
   const input=event.tool_input;
   demand(input&&typeof input.command==='string'&&input.command.length<=MAX_COMMAND,'Unsupported shell input');
   demand(!input.sandbox_permissions||input.sandbox_permissions==='use_default','Permission escalation is not allowed during exploration');
   const cwd=input.workdir?directory(resolve(state.project,input.workdir)):directory(event.cwd);
   demand(inside(cwd,state.project)||inside(cwd,state.scratch),'Shell workdir outside project or scratch');
   if(input.command.trim()==='dwa-handoff')return handoffTool(event,state);
   if(input.command.trim()==='dwa-continue'){
    matchingOwnerIntent(state,{id:state.id,session:state.session,turn:state.turn});
    const request=Buffer.from(JSON.stringify({id:state.id,project:state.project,session:state.session,turn:state.turn})).toString('base64url');
    const output=rewrite(event,'& '+commandQuote(process.execPath)+' '+commandQuote(script)+' owner-approval-request '+request);
    output.hookSpecificOutput.additionalContext='Validate the actual owner selection captured by the trusted prompt hook and exact independent review. On CONTINUE_CURRENT_TURN implement and verify the original task immediately, without a new user message.';
    return output;
   }
   if(input.command.trim()==='dwa-review'){
    requestIdentity(state,{id:state.id,session:state.session,turn:state.turn});
    const request=Buffer.from(JSON.stringify({id:state.id,project:state.project,session:state.session,turn:state.turn})).toString('base64url');
    const output=rewrite(event,'& '+commandQuote(process.execPath)+' '+commandQuote(script)+' review-request '+request);
    output.hookSpecificOutput.additionalContext='DWA bounded independent review request. This command can review the current packet only; it cannot approve or release production writes. Follow the returned nextAction.';
    return output;
   }
   const payload=Buffer.from(JSON.stringify({id:state.id,project:state.project,cwd,command:input.command,session:state.session,turn:state.turn})).toString('base64url');
   demand(payload.length<=20000,'Sandbox command exceeds safe Windows command-line budget; split it into smaller operations');
   // The only unrestricted outer command is the vetted wrapper and an inert
   // payload. It executes arbitrary candidate code INSIDE the actual sandbox.
   return rewrite(event,'& '+commandQuote(process.execPath)+' '+commandQuote(script)+' sandbox '+payload);
  }
  return deny('DWA_PRE_EDIT_LOCK: production edits and opaque tools are blocked. Use the sandboxed shell for source inspection and isolated prototypes. Write evidence in '+join(state.scratch,'evidence')+'; request external concept approval before implementation.');
}
export function beforeTool(event,{root=defaultRoot()}={}){
 if(event?.hook_event_name!=='PreToolUse'||!string(event.cwd))return {};
 let armed=null;
 try{
  armed=active(event.cwd,root);
  if(!armed){
   const workdir=event.tool_input?.workdir;
   if(typeof workdir==='string'&&isAbsolute(workdir)&&active(workdir,root))return deny('DWA_PRE_EDIT_LOCK: open the armed product as the actual Codex workspace');
   return {};
  }
  const {file,state:observed}=armed;
  // Already bound exploration calls do not change phase. The sandbox
  // wrapper re-reads the live phase/turn before running any command.
  // If approval or re-arming races this read, the stale wrapper fails.
  if(observed.phase==="EXPLORING"&&identity(event)&&observed.session===event.session_id&&observed.turn===event.turn_id)return explorationTool(event,observed);
  return withPhaseLock(file,()=>{
  let state=readState(file);
  demand(state.id===observed.id,'PRE_EDIT_PHASE_CHANGED: retry against the current phase');
  demand(identity(event),'Missing host turn identity');
  if(state.session===null){
   state={...state,session:event.session_id,turn:event.turn_id};replaceState(file,state);
  }
  demand(state.session===event.session_id,'This phase is bound to another session; an external operator must re-arm or disarm it');
  if(state.phase==='IMPLEMENTING'){
   demand(state.turn===event.turn_id,'Implementation authorization belongs to a completed/different turn; an external operator must disarm or re-arm');
   if(isHandoff(event))return handoffTool(event,state);
   return {};
  }
  // An exploration may stop for review. Approval permits the next turn of
  // the same session, but not a different session or unrelated future work.
  if(state.phase==='EXPLORING'&&state.turn!==event.turn_id){
   state={...state,turn:event.turn_id};replaceState(file,state);
  }
  if(readOnlyTool(event.tool_name))return {};
  if(state.phase==='APPROVED'){
   if(state.approval.ownerTurn){
    demand(state.approval.ownerTurn===event.turn_id,'PRE_EDIT_OWNER_TURN_ENDED: external operator must inspect before resuming');
    if(shellTool(event.tool_name)&&event.tool_input?.command?.trim()==='dwa-continue'){
     demand(!event.tool_input.sandbox_permissions||event.tool_input.sandbox_permissions==='use_default','Permission escalation is not allowed');
     const cwd=event.tool_input.workdir?directory(resolve(state.project,event.tool_input.workdir)):directory(event.cwd);
     demand(inside(cwd,state.project)||inside(cwd,state.scratch),'Shell workdir outside project or scratch');
     const request=Buffer.from(JSON.stringify({id:state.id,project:state.project,session:state.session,turn:state.turn})).toString('base64url');
     return rewrite(event,'& '+commandQuote(process.execPath)+' '+commandQuote(script)+' owner-approval-request '+request);
    }
   }
   if(isHandoff(event))return handoffTool(event,state);
   demand(sourceDigest(state.project)===state.sourceDigest,'PRE_EDIT_SOURCE_CHANGED before first write');
   const record=readRecord(state);
   if(state.approval.authority==='LOCAL_INDEPENDENT_SESSION_NOT_SIGNED')requireExternalReview(state,record,undefined,root);
   demand(record.recordHash===state.approval.recordHash,'PRE_EDIT_CONCEPT_CHANGED after approval');
   const current=readState(file);demand(current.id===state.id&&current.phase==='APPROVED','Phase changed before release');
   replaceState(file,{...state,phase:'IMPLEMENTING',explorationTurn:state.turn,turn:event.turn_id,releasedAt:new Date().toISOString()});
   return {};
  }
  return explorationTool(event,state);
  },{waitMs:observed.phase==='IMPLEMENTING'&&identity(event)&&observed.session===event.session_id&&observed.turn===event.turn_id?1000:0});
 }catch(error){return deny('DWA_PRE_EDIT_LOCK: '+error.message);}
}
// A deliberately stopped exploration is not a completed design iteration.
// Stop may recognize this state only from the actual armed workspace and
// matching host session, with the original project source still unchanged.
export function inspectPhaseForStop(event,{root=defaultRoot()}={}){
 if(event?.hook_event_name!=='Stop'||!string(event.cwd))return null;
 try{
  const armed=active(event.cwd,root);
  if(!armed||armed.state.session!==event.session_id||armed.state.phase==='IMPLEMENTING')return null;
  const state=armed.state;
  if(sourceDigest(state.project)!==state.sourceDigest)return {status:'PRE_EDIT_SOURCE_CHANGED'};
  if(state.phase==='APPROVED'&&state.approval?.ownerTurn===event.turn_id)return {status:'PRE_EDIT_OWNER_TURN_APPROVED'};
  if(state.phase==='EXPLORING'&&state.ownerApprovalIntent){try{matchingOwnerIntent(state,{id:state.id,session:event.session_id,turn:event.turn_id});return {status:'PRE_EDIT_OWNER_TURN_PENDING'};}catch{}}
  return {status:state.phase==='APPROVED'?'PRE_EDIT_APPROVED_AWAITING_IMPLEMENTATION':'PRE_EDIT_AWAITING_APPROVAL'};
 }catch{return {status:'PRE_EDIT_STATE_UNVERIFIED'};}
}

export function sandboxCommand(payload,root=defaultRoot()){
 demand(/^[A-Za-z0-9_-]+$/.test(payload)&&payload.length<=20000,'Invalid sandbox payload');
 const data=JSON.parse(Buffer.from(payload,'base64url').toString('utf8'));
 const {state}=stateFor(directory(data.project),root);
 demand(state.id===data.id&&state.phase==='EXPLORING'&&state.session===data.session&&state.turn===data.turn,'Stale or unrelated sandbox request');
 const cwd=directory(data.cwd);
 demand(inside(cwd,state.project)||inside(cwd,state.scratch),'Invalid sandbox cwd');
 demand(typeof data.command==='string'&&data.command.length<=MAX_COMMAND,'Invalid sandbox command');
 const prefix='$env:DWA_PROJECT_ROOT='+psQuote(state.project)+'; $env:DWA_SCRATCH_ROOT='+psQuote(state.scratch)+'; $env:TEMP='+psQuote(join(state.scratch,'tmp'))+'; $env:TMP=$env:TEMP; Set-Location -LiteralPath '+psQuote(cwd)+'; ';
 const encoded=Buffer.from(prefix+data.command,'utf16le').toString('base64');
 const ran=runSandbox(state,state.shell,['-NoLogo','-NoProfile','-NonInteractive','-EncodedCommand',encoded],{stdio:'inherit'},root);
 return ran.status??1;
}
function parseArgs(args){
 const values={};
 for(let i=0;i<args.length;i+=2){
  demand(/^--(?:project|scratch|codex|shell|expected-source|corrupt-sha256|manual-review|blender|max-reviews|owner-turn-approval)$/.test(args[i]??'')&&string(args[i+1])&&!Object.hasOwn(values,args[i].slice(2).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())),'Expected unique --project/--scratch/--codex/--shell values');
  values[args[i].slice(2).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=args[i+1];
 }
 return values;
}
async function main(){
 const [command,...args]=process.argv.slice(2);
 if(command==='sandbox'){process.exitCode=sandboxCommand(args[0]);return;}
 if(command==='handoff-request'){demand(args.length===1,'Expected one handoff request');console.log(JSON.stringify(handoffRequest(args[0]),null,2));return;}
 if(command==='owner-approval-request'){demand(args.length===1,'Expected one owner approval request');console.log(JSON.stringify(ownerApprovalRequest(args[0]),null,2));return;}
 if(command==='review-request'){demand(args.length===1,'Expected one review request payload');console.log(JSON.stringify(delegatedReviewRequest(args[0]),null,2));return;}
 if(command){
  const options=parseArgs(args);
  if(command==='arm')console.log(JSON.stringify(arm(options),null,2));
  else if(command==='requalify')console.log(JSON.stringify(requalify(options),null,2));
  else if(command==='recover')console.log(JSON.stringify(recover(options),null,2));
  else if(command==='review'){const r=reviewConcepts(options);console.log(JSON.stringify(r,null,2));if(r.status!=='REVIEW_READY')process.exitCode=1;}
  else if(command==='handoff')console.log(JSON.stringify(conceptHandoff(options),null,2));
  else if(command==='advance')console.log(JSON.stringify(advanceConcepts(options),null,2));
  else if(command==='delegate-review')console.log(JSON.stringify(delegateReviewRequests(options),null,2));
  else if(command==='approve')console.log(JSON.stringify(approve(options),null,2));
  else if(command==='status')console.log(JSON.stringify(stateFor(directory(options.project),defaultRoot()).state,null,2));
  else if(command==='disarm'){
   const {file}=stateFor(directory(options.project),defaultRoot());
   const state=withPhaseLock(file,()=>{const v=readState(file);rmSync(file);return v;});
   console.log(JSON.stringify({disarmed:true,scratchPreserved:state.scratch}));
  }else throw Error('Usage: codex-preedit-guard.mjs arm|requalify|recover|review|handoff|advance|delegate-review|approve|status|disarm --project <root> [--scratch <new-dir> --codex <exe> --shell <exe>] [--expected-source <sha256> --corrupt-sha256 <sha256>] [--manual-review <external-channel-ref>] [--blender <absolute-exe>] [--max-reviews <1..3>] [--owner-turn-approval host-prompt|external]');
  return;
 }
 let input='';for await(const chunk of process.stdin){input+=chunk;demand(input.length<=256*1024,'Hook input too large');}
 console.log(JSON.stringify(beforeTool(JSON.parse(input))));
}
if(process.argv[1]&&equal(process.argv[1],script))main().catch(error=>{console.error(error.message);process.exitCode=2;});
