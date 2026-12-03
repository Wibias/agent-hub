#!/usr/bin/env node
import {createHash} from 'node:crypto';
import {lstatSync,readFileSync,mkdirSync,writeFileSync,realpathSync} from 'node:fs';
import {dirname,resolve,join,relative,isAbsolute,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {canonicalStringify,hashArtifact,validateAll,validateDecisionPacket} from './validate-design-decision.mjs';
import {checkStructuralScope,verifyConceptFiles} from './concept-exploration.mjs';
import {makeLedgerBaseline,readLedger,verifyLedgerCoverage} from './findings-ledger.mjs';
import {checkProof} from './run-iteration-gate.mjs';

const demand=(v,m)=>{if(!v)throw Error(m);};
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const text=v=>typeof v==='string'&&v.trim().length>0&&v.length<=2048;
const keys=(v,required)=>object(v)&&required.every(k=>Object.hasOwn(v,k))&&Object.keys(v).length===required.length;
const same=(a,b)=>canonicalStringify(a)===canonicalStringify(b);
const sha=b=>createHash('sha256').update(b).digest('hex');
const portable=p=>typeof p==='string'&&p.length<=1024&&p.split('/').every(s=>/^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(s)&&!s.endsWith('.')&&!/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(s));
const MAX=16*1024*1024;
function readBytes(path){
 const s=lstatSync(path);
 demand(s.isFile()&&!s.isSymbolicLink()&&s.nlink===1&&s.size>0&&s.size<=MAX,'Unsafe or oversized input: '+path);
 const b=readFileSync(path);
 demand(b.length===s.size,'Input changed while reading: '+path);
 return b;
}
const parse=b=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b));
const load=p=>parse(readBytes(p));
function originalIdentity(record){
 const r=validateAll({...record,requireStructural:true});
 demand(r.ok&&r.structuralIdentity==='MATCHED'&&record.decision.selectedDirectionId!=='REJECT_BOTH','Historical decision identity invalid: '+r.errors.join('; '));
 return r;
}
function frozenBaseline(bytes,ledger,receipt){
 demand(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=MAX,'Exact frozen baseline bytes required');
 const baseline=parse(bytes),s=baseline.ledgerSnapshot;
 demand(Number.isInteger(s?.eventCount)&&s.eventCount>=0&&s.eventCount<=ledger.events.length,'Invalid frozen ledger prefix');
 const reconstructed=makeLedgerBaseline({events:ledger.events.slice(0,s.eventCount)},{scope:baseline.scope,intent:baseline.intent,runId:s.runId});
 demand(same(baseline,reconstructed),'Frozen findings baseline does not match canonical ledger prefix');
 demand(receipt?.schemaVersion===2&&receipt.iterationVerdict==='PARTIAL','Expected existing structural PARTIAL receipt');
 const coverage=verifyLedgerCoverage(ledger,baseline,receipt);
 demand(coverage.valid,'Current ledger coverage invalid: '+coverage.problems.join('; '));
 return baseline;
}

// Only the named scope fields may change. A one-to-one mapping cannot add,
// merge, remove or redefine a surface; semantic equivalence needs human review.
export function draftScopeReconciliation({record,artifactId,scopeMap,baselineBytes,baselinePath,ledger,receipt}){
 const old=originalIdentity(record);
 const baseline=frozenBaseline(baselineBytes,ledger,receipt);
 const original=record.packet,source=original.structuralEvidence;
 demand(text(artifactId)&&artifactId!==original.artifactId,'Fresh packet ID required');
 demand(portable(baselinePath),'Portable findings baseline path required');
 const targets=source.riskInput.affectedScope.targets;
 demand(Array.isArray(scopeMap)&&scopeMap.length===targets.length&&scopeMap.every(m=>keys(m,['from','to'])&&text(m.from)&&text(m.to)),'Explicit complete surface mapping required');
 const mapping=new Map(scopeMap.map(m=>[m.from,m.to]));
 demand(mapping.size===targets.length&&targets.every(t=>mapping.has(t))&&new Set(mapping.values()).size===targets.length&&scopeMap.some(m=>m.from!==m.to),'Scope mapping must be a nontrivial bijection');
 const packet=structuredClone(original);
 packet.artifactId=artifactId;
 const s=packet.structuralEvidence;
 s.riskInput.affectedScope.targets=targets.map(t=>mapping.get(t));
 for(const row of s.stateMatrix){demand(mapping.has(row.surfaceId),'Unknown historical state surface');row.surfaceId=mapping.get(row.surfaceId);}
 for(const d of packet.directions)for(const p of d.comparison.contextProofs??[]){demand(mapping.has(p.surfaceId),'Unknown historical context surface');p.surfaceId=mapping.get(p.surfaceId);}
 const binding={path:baselinePath,sha256:sha(baselineBytes)};
 // A pre-existing different frozen baseline cannot be replaced by this route.
 // That would require a new iteration, not merely an identifier correction.
 demand(!source.findingsBaseline||same(source.findingsBaseline,binding),'Historical frozen findings binding cannot be replaced');
 s.findingsBaseline=binding;
 for(const [ids,label] of [[baseline.scope,'findings baseline'],[receipt.scope.map(r=>r.route),'receipt']]){
  const check=checkStructuralScope(packet,ids,label);demand(check.ok,check.problems.join('; '));
 }
 const result=validateDecisionPacket(packet);
 demand(!result.errors.length,'Corrected packet invalid: '+result.errors.join('; '));
 return {packet,originalHash:old.hashes.checkpointHash,packetHash:result.checkpointHash,decisionHash:old.hashes.decisionHash,selectedDirectionId:record.decision.selectedDirectionId,riskLevel:result.riskLevel};
}

function reviewIdentity(result,review,owner){
 if(review===undefined&&owner===undefined)return {status:'REVIEW_REQUIRED',owner:'NOT_RECORDED'};
 demand(review!==undefined&&keys(review,['schemaVersion','kind','subjectHash','reviewerRunId','implementerRunId','channelRef','inspectedImages','verdict','reason'])&&review.schemaVersion===1&&review.kind==='POST_EDIT_SCOPE_REVIEW','Expected separate post-edit review record');
 demand(review.subjectHash===result.subjectHash&&text(review.reviewerRunId)&&text(review.implementerRunId)&&review.reviewerRunId!==review.implementerRunId&&text(review.channelRef)&&text(review.reason),'Review identity or subject mismatch');
 demand(Array.isArray(review.inspectedImages)&&new Set(review.inspectedImages).size===review.inspectedImages.length&&result.requiredImages.every(p=>review.inspectedImages.includes(p))&&review.inspectedImages.every(p=>portable(p)&&/\.png$/i.test(p)&&result.artifacts.some(a=>a.path===p)),'Review must record every required actual image');
 demand(['PASS','REVISE'].includes(review.verdict),'Invalid scope review verdict');
 if(review.verdict==='REVISE'){demand(owner===undefined,'Cannot accept a rejected scope review');return {status:'REVIEW_REVISE',owner:'NOT_RECORDED'};}
 if(owner===undefined)return {status:'OWNER_CONFIRMATION_REQUIRED',owner:'NOT_RECORDED',reviewHash:hashArtifact(review)};
 demand(keys(owner,['schemaVersion','kind','subjectHash','reviewHash','selectedDirectionId','ownerResponseRef'])&&owner.schemaVersion===1&&owner.kind==='POST_EDIT_SCOPE_CONFIRMATION'&&owner.subjectHash===result.subjectHash&&owner.reviewHash===hashArtifact(review)&&owner.selectedDirectionId===result.selectedDirectionId&&text(owner.ownerResponseRef)&&!/(^|[:/#@])latest($|[:/#@.?])/i.test(owner.ownerResponseRef),'Exact fresh owner confirmation required');
 return {status:'POST_EDIT_SCOPE_RECONCILED',owner:'RECORDED_UNAUTHENTICATED',reviewHash:hashArtifact(review),ownerHash:hashArtifact(owner)};
}

export function inspectScopeReconciliation({record,candidate,scopeMap,baselineBytes,ledger,receipt,evidenceRoot,review,owner}){
 const expected=draftScopeReconciliation({record,artifactId:candidate?.artifactId,scopeMap,baselineBytes,baselinePath:candidate?.structuralEvidence?.findingsBaseline?.path,ledger,receipt});
 demand(same(candidate,expected.packet),'Candidate includes changes outside the exact scope reconciliation');
 const artifacts=[];
 const verified=verifyConceptFiles(candidate,expected.riskLevel,evidenceRoot,{onRead:ref=>artifacts.push({path:ref.path,sha256:ref.sha256})});
 const requiredImages=[...new Set([
  ...candidate.structuralEvidence.stateMatrix.filter(r=>r.conceptBefore).map(r=>r.conceptBefore.path),
  ...candidate.directions.flatMap(d=>[...d.comparison.evidence.map(e=>e.ref),...(d.comparison.contextProofs??[]).map(p=>p.overview.path)])
 ])].sort();
 demand(requiredImages.every(p=>artifacts.some(a=>a.path===p)),'Required review image is not hash-bound');
 const subject={schemaVersion:1,kind:'POST_EDIT_SCOPE_RECONCILIATION',originalHash:expected.originalHash,packetHash:expected.packetHash,decisionHash:expected.decisionHash,selectedDirectionId:expected.selectedDirectionId,scopeMap:structuredClone(scopeMap),baselineSha256:sha(baselineBytes),receiptHash:hashArtifact(receipt),artifacts};
 const result={...subject,subjectHash:hashArtifact(subject),requiredImages,conceptEvidence:verified.status,
  candidateSummaries:candidate.directions.map(d=>({id:d.id,title:d.title,tradeoffs:d.tradeoffs,images:d.comparison.evidence.map(e=>e.ref)})),
  historicalSourceDigest:record.packet.structuralEvidence.baseline.sourceDigest,preEditAuthority:'UNVERIFIED',protectedAcceptance:'NOT_VERIFIED',completionEligible:false,
  limitation:'Mechanical scope/byte/ledger reconciliation only. Review actual images before rationale, corroborate reviewer and owner channels; no new pre-edit checkpoint, runtime verification or protected acceptance.'};
 return {...result,...reviewIdentity(result,review,owner)};
}

export function inspectLocalScope({record,reconciliation,baselineBytes,ledger,receipt,evidenceRoot}){
 demand(keys(reconciliation,['candidate','scopeMap','historicalReceipt','review','owner']),'Expected existing candidate, mapping, historical receipt, review and owner confirmation');
 const result=inspectScopeReconciliation({record,candidate:reconciliation.candidate,scopeMap:reconciliation.scopeMap,baselineBytes,ledger,receipt:reconciliation.historicalReceipt,evidenceRoot,review:reconciliation.review,owner:reconciliation.owner});
 demand(result.status==='POST_EDIT_SCOPE_RECONCILED','Scope reconciliation is not confirmed: '+result.status);
 const scope=checkStructuralScope(reconciliation.candidate,receipt.scope.map(r=>r.route),'current receipt');
 demand(scope.ok,scope.problems.join('; '));
 return result;
}

// A current proof can establish input freshness, not authenticity or a
// previously missing render gate. Never use reconciliation to upgrade it.
export function inspectPostEditStatus({receipt,baseline,ledger,proof,projectRoot,sourceRoot=null,renderEvidence=null}){
 const receiptBytes=readBytes(receipt),proofBytes=readBytes(proof),data=parse(receiptBytes);
 const checked=checkProof({receipt,baseline,ledger,checkProof:proof,workspaceCwd:projectRoot,sourceRoot,renderEvidence});
 if(!readBytes(receipt).equals(receiptBytes)||!readBytes(proof).equals(proofBytes))return {status:'EVIDENCE_INVALID_OR_STALE',reason:'Receipt or proof changed during status check',completionEligible:false,protectedAcceptance:'NOT_VERIFIED'};
 if(!checked.valid||!checked.sourceBound||checked.verdict!=='PARTIAL'||checked.processExitCode!==0)return {status:'EVIDENCE_INVALID_OR_STALE',proof:checked,completionEligible:false,protectedAcceptance:'NOT_VERIFIED'};
 const open=data.findings.filter(f=>!['RESOLVED','KEEP_JUSTIFIED'].includes(f.disposition));
 return {status:open.length||data.openCarryover.length?'LOCAL_FINDINGS_OPEN':'LOCAL_FINDINGS_CLOSED',
  receiptHash:hashArtifact(data),proofSha256:sha(proofBytes),sourceBound:true,localGates:data.gates,openFindings:open.map(f=>f.id),openCarryover:data.openCarryover,
  verdict:'PARTIAL',proof:checked,completionEligible:false,protectedAcceptance:'NOT_VERIFIED'};
}

function prepare({record,scopeMap,baselineBytes,ledger,receipt,artifactId,historicalRoot,outputDir}){
 const draft=draftScopeReconciliation({record,scopeMap,baselineBytes,baselinePath:record.packet.structuralEvidence.findingsBaseline?.path??'findings-baseline.json',ledger,receipt,artifactId});
 const root=resolve(realpathSync(dirname(resolve(outputDir))),resolve(outputDir).split(sep).at(-1));
 const oldRoot=realpathSync(historicalRoot),rel=relative(oldRoot,root);
 demand(rel&&(isAbsolute(rel)||rel==='..'||rel.startsWith('..'+sep)),'Use a fresh output directory outside the historical archive');
 // The existing verifier bounds the total artifact bytes. Copy only those
 // verified bytes, with no executable interpretation or historical edits.
 const files=[];
 verifyConceptFiles(record.packet,draft.riskLevel,historicalRoot,{onRead:(ref,bytes)=>files.push({path:ref.path,bytes})});
 if(!record.packet.structuralEvidence.findingsBaseline)files.push({path:draft.packet.structuralEvidence.findingsBaseline.path,bytes:baselineBytes});
 const names=files.map(f=>f.path.toLowerCase());
 demand(new Set(names).size===names.length&&!names.includes('direction-set.json'),'Artifact path collides with new packet');
 mkdirSync(root);
 for(const f of files){const dest=join(root,...f.path.split('/'));mkdirSync(dirname(dest),{recursive:true});writeFileSync(dest,f.bytes,{flag:'wx'});}
 const result=inspectScopeReconciliation({record,candidate:draft.packet,scopeMap,baselineBytes,ledger,receipt,evidenceRoot:root});
 writeFileSync(join(root,'direction-set.json'),JSON.stringify(draft.packet,null,2)+'\n',{flag:'wx'});
 return result;
}
function main(){
 const [mode,...args]=process.argv.slice(2);
 if(mode==='--help'||!mode){console.log('Usage: reconcile-design-scope.mjs inspect --original <record> --candidate <packet> --mapping <json-array-file> --baseline <json> --ledger <json> --receipt <json> [--review <json>] [--owner <json>]\n  brief --original <record> --candidate <packet> --mapping <json-array-file> --baseline <json> --ledger <json> --receipt <json>\n  prepare --original <record> --mapping <json-array-file> --baseline <json> --ledger <json> --receipt <json> --artifact-id <new-id> --historical-root <dir> --output-dir <new-dir>\n  status --receipt <json> --baseline <json> --ledger <json> --proof <json> --project-root <dir> [--render-evidence <json>] [--source-root <dir>]');return;}
 try{
  const required={inspect:['original','candidate','mapping','baseline','ledger','receipt'],brief:['original','candidate','mapping','baseline','ledger','receipt'],prepare:['original','mapping','baseline','ledger','receipt','artifact-id','historical-root','output-dir'],status:['receipt','baseline','ledger','proof','project-root']}[mode];
  demand(required,'Unknown command; use --help');
  const optional=mode==='inspect'?['review','owner']:mode==='status'?['render-evidence','source-root']:[];
  const o={};
  for(let i=0;i<args.length;i+=2){const k=args[i].slice(2);demand(args[i].startsWith('--')&&[...required,...optional].includes(k)&&!Object.hasOwn(o,k)&&text(args[i+1]),'Invalid or duplicate option');o[k]=args[i+1];}
  demand(required.every(k=>Object.hasOwn(o,k)),'Missing required option');
  let result;
  if(mode==='status')result=inspectPostEditStatus({receipt:o.receipt,baseline:o.baseline,ledger:o.ledger,proof:o.proof,projectRoot:o['project-root'],sourceRoot:o['source-root']??null,renderEvidence:o['render-evidence']??null});
  else{
   const common={record:load(o.original),scopeMap:load(o.mapping),baselineBytes:readBytes(o.baseline),ledger:readLedger(o.ledger),receipt:load(o.receipt)};
   result=mode==='prepare'?prepare({...common,artifactId:o['artifact-id'],historicalRoot:resolve(o['historical-root']),outputDir:o['output-dir']}):inspectScopeReconciliation({...common,candidate:load(o.candidate),evidenceRoot:dirname(resolve(o.candidate)),review:o.review?load(o.review):undefined,owner:o.owner?load(o.owner):undefined});
  }
  if(mode==='brief')result={status:result.status,subjectHash:result.subjectHash,packetHash:result.packetHash,requiredImages:result.requiredImages,artifactCount:result.artifacts.length,conceptEvidence:result.conceptEvidence,completionEligible:false,protectedAcceptance:'NOT_VERIFIED'};
  console.log(JSON.stringify(result,null,2));
  process.exitCode=['EVIDENCE_INVALID_OR_STALE','REVIEW_REVISE'].includes(result.status)?1:0;
 }catch(error){console.error(JSON.stringify({status:'INVALID_INPUT_OR_EVIDENCE',completionEligible:false,protectedAcceptance:'NOT_VERIFIED',reason:error.message}));process.exitCode=2;}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main();
