// Trusted operator integration only. Not a Codex tool, service listener or
// permission release. The host owns the event, registry, immutable evidence,
// observation channel, independent actor custody and actual mutation boundary.
import {createHash,createPublicKey,randomBytes,sign} from 'node:crypto';
import {lstatSync,readFileSync,realpathSync} from 'node:fs';
import {join,basename,dirname} from 'node:path';
import {registeredAuthorityContext,validateRegistry} from '../scripts/dwa-authority-coordinator.mjs';
import {validateOperatorCredentials,operatorChallenge,verifyOperatorApproval} from './operator-confirmation.mjs';
import {assertConsumerCheckout,consumerArtifactPath,inspectConsumerImpact} from '../scripts/protected-consumer-gate.mjs';
import {snapshotRootedSource,nativeReceiptFreshness} from '../scripts/project-source-snapshot.mjs';
import {inspectPreEditStateEvidence,inspectStateEvidence} from '../scripts/state-render-evidence.mjs';
import {makeLedgerBaseline,readLedger,verifyLedgerCoverage} from '../scripts/findings-ledger.mjs';
import {validateIterationReceipt} from '../scripts/verify-iteration-receipt.mjs';
import {snapshotDesktopCaptureFiles} from '../scripts/desktop-render-evidence.mjs';
import {canonicalStringify,hashArtifact} from '../scripts/validate-design-decision.mjs';
import {preEditAuthoritySubject,structuralAuthoritySubjects,runtimeAuthoritySubject,experienceAuthoritySubject,
 verifyPreEditAuthority,verifyRuntimeAuthority,verifyStructuralAuthority} from '../scripts/structural-authority.mjs';

const demand=(v,m)=>{if(!v)throw Error(m);};
const same=(a,b)=>canonicalStringify(a)===canonicalStringify(b);
const sha=b=>createHash('sha256').update(b).digest('hex');
const keys=(v,ks)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
const stages=['PRE_EDIT_CAPTURE','FINAL_RUNTIME','FINAL_EXPERIENCE'];
const DAY=86400000;
const MAX_CONFIRMATION_MS=30*60*1000;
const MAX_FILE=16*1024*1024;

function file(root,path){
 const current=consumerArtifactPath(root,path);
 const size=lstatSync(current).size,bytes=readFileSync(current);
 demand(bytes.length===size&&bytes.length>0&&bytes.length<=MAX_FILE,'Invalid or changed evidence bytes');
 return {path:current,bytes,sha256:sha(bytes)};
}
function json(input){return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(input.bytes));}
function evidenceRoot(repo){
 const root=join(repo,'.design-with-ai'),stat=lstatSync(root);
 demand(stat.isDirectory()&&!stat.isSymbolicLink()&&realpathSync(root)===root,'Invalid evidence directory');
 return root;
}
function canonicalLedger(root,path){
 const result=file(root,path);
 demand(result.path===join(root,'findings-ledger.json'),'Expected canonical findings ledger');
 const ledger=readLedger(result.path);
 demand(readFileSync(result.path).equals(result.bytes),'Ledger changed during inspection');
 return {input:result,ledger};
}
function inputIdentity(list){return list.map(x=>({path:x.path,sha256:x.sha256}));}

export function inspectSigningStage(options,{stage,paths,prior={}}){
 demand(stages.includes(stage),'Unknown DWA signing stage');
 const context=registeredAuthorityContext(options);
 const repo=assertConsumerCheckout(options.repo,context.head),root=evidenceRoot(repo);
 const before=stage==='PRE_EDIT_CAPTURE';
 demand(keys(paths,before?['bundle','baseline','ledger']:['receipt','baseline','ledger','renderEvidence']),'Unexpected signing input paths');
 const baseline=file(root,paths.baseline),b=json(baseline),{input:ledger,ledger:events}=canonicalLedger(root,paths.ledger);
 const role=stage==='FINAL_EXPERIENCE'?'reviewer':'collector';
 const registration=validateRegistry(options.registry).get(options.event.repositoryId);
 const source=snapshotRootedSource(repo);
 let state,subject,inputs=null,observations,artifactRoot;
 if(before){
  demand(context.base===context.head,'Pre-edit pilot requires a clean checkout of the enrolled base');
  demand(keys(prior,[]),'Pre-edit cannot reuse or replace prior attestations');
  demand(same(b,makeLedgerBaseline(events,{scope:b.scope,intent:b.intent,runId:b.ledgerSnapshot?.runId})),'Pre-edit ledger must equal the current complete frozen ledger');
  const bundle=file(root,paths.bundle);
  state=inspectPreEditStateEvidence(bundle.path,{path:basename(bundle.path),sha256:bundle.sha256},source.sha256,{scope:b.scope,findingsBaselineSha256:baseline.sha256});
  demand(state.valid&&state.status==='PRE_EDIT_BYTES_MATCHED',state.problems.join('; '));
  demand(state.selectedDirectionId!=='REJECT_BOTH','No approved design direction');
  subject=preEditAuthoritySubject(context,baseline.sha256,state.preEditCaptureHash);
  observations=inputIdentity([bundle,baseline,ledger]);artifactRoot=dirname(bundle.path);
 }else{
  const impact=inspectConsumerImpact({repo,base:context.base,head:context.head});
  demand(impact.status==='STRUCTURAL_EVIDENCE_REQUIRED','No structural final acceptance required for this event');
  demand(keys(prior,stage==='FINAL_RUNTIME'?['preEdit']:['preEdit','runtime']),'Missing or unexpected preceding authority envelopes');
  const receipt=file(root,paths.receipt),r=json(receipt),render=paths.renderEvidence===null?null:file(root,paths.renderEvidence);
  demand(r.schemaVersion===2&&r.iterationVerdict==='COMPLETE'&&r.gates?.experience==='PASS','Expected proposed structural COMPLETE with human experience review');
  const desktop=render===null?null:json(render);
  demand(r.surfaceKind!=='DENSE_DESKTOP_MONITOR'||render!==null,'Native desktop final evidence is required');
  if(r.surfaceKind==='DENSE_DESKTOP_MONITOR')demand(nativeReceiptFreshness(receipt.path,repo).valid,'Native receipt is stale');
  const validated=validateIterationReceipt(r,b,desktop,{authorityVerified:true});
  demand(validated.valid,'Final receipt is not signable: '+validated.problems.join('; '));
  const coverage=verifyLedgerCoverage(events,b,r);
  demand(coverage.valid,'Final ledger is not signable: '+coverage.problems.join('; '));
  state=inspectStateEvidence(receipt.path,r,source.sha256,{findingsBaselineSha256:baseline.sha256});
  demand(state.valid,state.problems.join('; '));
  let renderScreens=null;
  if(render){
   demand(desktop.candidateSourceSha256===source.sha256,'Desktop source is stale');
   const captures=snapshotDesktopCaptureFiles(render.path);
   demand(captures.valid,captures.problems.join('; '));renderScreens=captures.files;
  }
  inputs={receiptSha256:receipt.sha256,baselineSha256:baseline.sha256,ledgerSha256:ledger.sha256,renderEvidenceSha256:render?.sha256??null,renderScreens};
  const derived=structuralAuthoritySubjects(context,inputs,state);
  const chain={...context,attestations:prior};
  if(stage==='FINAL_RUNTIME'){
   const check=verifyPreEditAuthority(chain,inputs.baselineSha256,state.preEditCaptureHash);
   demand(check.valid,'Pre-edit signature is not valid: '+check.problems.join('; '));
   subject=runtimeAuthoritySubject(derived.final,check.attestationHash);
  }else{
   const check=verifyRuntimeAuthority(chain,inputs,state);
   demand(check.valid,'Runtime chain is not valid: '+check.problems.join('; '));
   subject=experienceAuthoritySubject(derived.final,check.attestationHash);
  }
  observations=inputIdentity([receipt,baseline,ledger,...(render?[render]:[])]);artifactRoot=dirname(receipt.path);
 }
 demand(assertConsumerCheckout(repo,context.head)===repo&&snapshotRootedSource(repo).sha256===source.sha256,'Source changed during signing inspection');
 for(const item of observations)demand(file(root,item.path).sha256===item.sha256,'Evidence changed during inspection');
 const summary={schemaVersion:1,stage,role,actorRef:registration[role].actorRef,event:structuredClone(options.event),policySha256:context.policySha256,sourceDigest:source.sha256,subject,observations,artifactRoot,files:state.files,...(before?{selectedDirectionId:state.selectedDirectionId,scope:state.scope}:{reviewRequest:state.reviewRequest,experienceReview:state.experienceReview})};
 const reviewHash=hashArtifact(summary);
 return {status:'OBSERVATION_REQUIRED',summary,reviewHash,context,inputs,state,completionEligible:false,mutationAuthorized:false};
}

// The trusted host supplies a private key only inside the independent role's
// custody and a real observation channel. Operator confirmation uses a
// separately pinned authentication key, never the service signing key.
export async function signObservedStage(options,request,{actorRef,privateKey,confirmObservation}){
 demand(typeof confirmObservation==='function','Independent observation and confirmation channel required');
 const first=inspectSigningStage(options,request),{summary,reviewHash}=first;
 demand(actorRef===summary.actorRef,'Wrong enrolled operator for stage');
 demand(privateKey?.type==='private'&&privateKey.asymmetricKeyType==='ed25519','Expected role-local Ed25519 key');
 const expected=summary.role==='collector'?first.context.policy.collectorPublicKey:first.context.policy.reviewerPublicKey;
 demand(createPublicKey(privateKey).export({type:'spki',format:'pem'})===expected,'Key does not match enrolled operator role');
 const pinned=validateOperatorCredentials(options.registry,options.operatorCredentials);
 const challengeId=randomBytes(32).toString('hex'),started=performance.now();
 const challenge=operatorChallenge(summary,reviewHash,challengeId,pinned.credentialsSha256);
 const response=structuredClone(await confirmObservation(structuredClone({summary,reviewHash,challengeId,challenge,requiredAssertions:Object.keys(summary.subject.assertions)})));
 demand(performance.now()-started<=MAX_CONFIRMATION_MS,'Observation confirmation expired');
 verifyOperatorApproval(challenge,response,pinned);
 const current=inspectSigningStage(options,request);
 demand(current.reviewHash===reviewHash,'Evidence or event changed after operator inspection');
 const currentPins=validateOperatorCredentials(options.registry,options.operatorCredentials);
 const observed=verifyOperatorApproval(challenge,response,currentPins);
 const now=Date.now();
 const prior= request.prior??{};
 const predecessors=Object.values(prior);
 const expires=Math.min(now+(request.stage==='PRE_EDIT_CAPTURE'?7*DAY:DAY),...predecessors.map(e=>Date.parse(e.payload.expiresAt)));
 demand(expires>now&&predecessors.every(e=>Date.parse(e.payload.issuedAt)<=now),'Prior authority expired or has invalid chronology');
 const payload={...current.summary.subject,issuedAt:new Date(now).toISOString(),expiresAt:new Date(expires).toISOString()};
 const envelope={payload,signature:sign(null,Buffer.from(canonicalStringify(payload),'utf8'),privateKey).toString('base64')};
 const chain={...current.context,attestations:{...prior,[request.stage==='PRE_EDIT_CAPTURE'?'preEdit':request.stage==='FINAL_RUNTIME'?'runtime':'experience']:envelope}};
 const checked=request.stage==='PRE_EDIT_CAPTURE'?verifyPreEditAuthority(chain,payload.baselineSha256,payload.preEditCaptureHash):request.stage==='FINAL_RUNTIME'?verifyRuntimeAuthority(chain,current.inputs,current.state):verifyStructuralAuthority(chain,current.inputs,current.state);
 demand(checked.valid,'Generated authority envelope does not verify: '+checked.problems.join('; '));
 return {status:'SIGNED_OBSERVATION',envelope,reviewHash,challengeId,channelRef:observed.channelRef,operatorApproval:response,operatorApprovalHash:observed.approvalHash,attestationHash:hashArtifact(envelope),completionEligible:false,mutationAuthorized:false};
}

// Use from the external protected write boundary while the workspace is still
// the exact base and before any edit. Returning true is signature verification,
// not enforcement of a write lease or an OS isolation mechanism.
export function verifyCurrentPreEdit(options,paths,attestation){
 try{
  const current=inspectSigningStage(options,{stage:'PRE_EDIT_CAPTURE',paths});
  const subject=current.summary.subject;
  const check=verifyPreEditAuthority({...current.context,attestations:{preEdit:attestation}},subject.baselineSha256,subject.preEditCaptureHash);
  return {...check,status:check.valid?'CURRENT_PRE_EDIT_MATCHED':'PRE_EDIT_NOT_VERIFIED',mutationAuthorized:false};
 }catch(error){return {valid:false,status:'PRE_EDIT_NOT_VERIFIED',mutationAuthorized:false,problems:[error.message]};}
}
