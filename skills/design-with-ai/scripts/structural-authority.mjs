// Trust is supplied by the protected caller from the approved base policy.
// No key generation, enrollment, signing or external reviewer execution here.
import { createPublicKey, verify } from 'node:crypto';
import { canonicalStringify, hashArtifact } from './validate-design-decision.mjs';

const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const keys=(v,required)=>obj(v)&&required.every(k=>Object.hasOwn(v,k))&&Object.keys(v).every(k=>required.includes(k));
const text=v=>typeof v==='string'&&v.trim().length>0;
const digest=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const commit=v=>typeof v==='string'&&/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(v);
const demand=(ok,msg)=>{if(!ok)throw new Error(msg);};
const same=(a,b)=>canonicalStringify(a)===canonicalStringify(b);
const DAY=86400000;
function publicKey(pem){
 demand(text(pem)&&pem.length<=4096&&pem.startsWith('-----BEGIN PUBLIC KEY-----'),'Expected an enrolled public key');
 const key=createPublicKey(pem);
 demand(key.asymmetricKeyType==='ed25519','Ed25519 public key required');
 demand(pem.replace(/\r\n/g,'\n').trim()===key.export({type:'spki',format:'pem'}).trim(),'Expected only canonical public key data');
 return key;
}
export function validateAuthorityPolicy(policy){
 demand(keys(policy,['projectId','collectorPublicKey','reviewerPublicKey'])&&text(policy.projectId)&&policy.projectId.length<=256,'Invalid structural authority policy');
 const collector=publicKey(policy.collectorPublicKey),reviewer=publicKey(policy.reviewerPublicKey);
 demand(!collector.export({type:'spki',format:'der'}).equals(reviewer.export({type:'spki',format:'der'})),'Collector and reviewer must be independently enrolled keys');
 return {collector,reviewer};
}
function date(value){
 demand(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value),'Expected exact UTC authority timestamp');
 const n=Date.parse(value);
 demand(Number.isFinite(n)&&new Date(n).toISOString()===value,'Invalid authority timestamp');
 return n;
}
export function preEditCaptureIdentity(record,beforeCaptures){
 return hashArtifact({packet:record.packet,decision:record.decision,preEditCheckpoint:record.preEditCheckpoint,
  slice:record.slice??null,revisedSlice:record.revisedSlice??null,refinement:record.refinement??null,
  beforeCaptures});
}
export function preEditAuthoritySubject(context,baselineSha256,preEditCaptureHash){
 demand(commit(context.base)&&digest(context.policySha256)&&text(context.policy?.projectId)&&digest(baselineSha256)&&digest(preEditCaptureHash),'Expected frozen pre-edit authority subject');
 return {schemaVersion:1,projectId:context.policy.projectId,baseCommit:context.base,policySha256:context.policySha256,
   kind:'PRE_EDIT_CAPTURE',preEditCaptureHash,baselineSha256,
   assertions:{capturedBeforeProductionEdits:true,actualBaselineAndConcepts:true,independentConceptReview:true,ownerOrDelegationCorroborated:true,scopeVerified:true}};
}
export function structuralAuthoritySubjects(context,inputs,state){
 demand(state?.scopeReconciliation===undefined,'Post-edit scope reconciliation is local-only, not protected pre-edit authority');
 demand(commit(context.base)&&commit(context.head)&&digest(context.policySha256),'Expected trusted immutable PR context');
 demand(digest(inputs.receiptSha256)&&digest(inputs.baselineSha256)&&digest(inputs.ledgerSha256)&&
  (inputs.renderEvidenceSha256===null||digest(inputs.renderEvidenceSha256)),'Independent receipt, baseline and ledger hashes required');
 demand(state?.valid===true&&state.status==='MATCHED'&&digest(state.preEditCaptureHash)&&
  digest(state.reviewRequest?.sourceDigest)&&state.productTestEvidence?.status==='MATCHED'&&
  state.experienceReview?.status==='MATCHED'&&state.experienceReview.verdict==='PASS'&&
  state.experienceReview.mode==='HUMAN_REVIEW'&&state.experienceReview.findings.length===0,'Current human review and native test evidence required');
 const common={schemaVersion:1,projectId:context.policy.projectId,baseCommit:context.base,policySha256:context.policySha256};
 const preEdit=preEditAuthoritySubject(context,inputs.baselineSha256,state.preEditCaptureHash);
 const final={...common,headCommit:context.head,sourceDigest:state.reviewRequest.sourceDigest,
  finalSubjectHash:hashArtifact({inputs,state})};
 return {preEdit,final};
}
function verifyEnvelope(envelope,expected,key,maxAge,now){
 demand(keys(envelope,['payload','signature'])&&keys(envelope.payload,[...Object.keys(expected),'issuedAt','expiresAt']),'Invalid authority envelope shape');
 const {issuedAt,expiresAt,...subject}=envelope.payload;
 demand(same(subject,expected),'Authority subject, assertions or policy mismatch');
 const issued=date(issuedAt),expires=date(expiresAt);
 demand(issued<=now&&expires>=now&&expires>issued&&expires-issued<=maxAge,'Authority expired, future-dated or overlong');
 const sig=envelope.signature;
 demand(typeof sig==='string'&&/^[A-Za-z0-9+/]{86}==$/.test(sig),'Invalid Ed25519 signature encoding');
 const bytes=Buffer.from(sig,'base64');
 demand(bytes.length===64&&bytes.toString('base64')===sig&&verify(null,Buffer.from(canonicalStringify(envelope.payload),'utf8'),key,bytes),'Authority signature invalid');
 return {issued,expires,hash:hashArtifact(envelope)};
}
// Call at the actual mutation boundary with independently supplied policy,
// source/capture identity and frozen ledger hash. This checks only authority;
// the host must already have inspected the current source, actual PNGs,
// complete scan, reviewer channel and captured-before-edit chronology.
export function verifyPreEditAuthority(context,baselineSha256,preEditCaptureHash,{now=Date.now()}={}){
 try{
  demand(obj(context)&&Number.isFinite(now),'Trusted pre-edit context missing');
  const {collector}=validateAuthorityPolicy(context.policy);
  const subject=preEditAuthoritySubject(context,baselineSha256,preEditCaptureHash);
  const result=verifyEnvelope(context.attestations?.preEdit,subject,collector,30*DAY,now);
  return {valid:true,attestationHash:result.hash,expiresAt:new Date(result.expires).toISOString(),problems:[]};
 }catch(error){return {valid:false,problems:[error.message]};}
}

export function runtimeAuthoritySubject(final,preEditAttestationHash){
 demand(digest(preEditAttestationHash),'Expected verified pre-edit attestation hash');
 return {...final,kind:'FINAL_RUNTIME',preEditAttestationHash,
   assertions:{actualProductTests:true,sourceAndRenderOrigin:true,completeScope:true,functionalQuality:true,accessibility:true,performance:true}};
}
export function experienceAuthoritySubject(final,runtimeAttestationHash){
 demand(digest(runtimeAttestationHash),'Expected verified runtime attestation hash');
 return {...final,kind:'FINAL_EXPERIENCE',runtimeAttestationHash,
   assertions:{independentHumanReviewer:true,actualImages:true,readOnlyReview:true,functionalQuality:true,visualDirectionFit:true,selectedConcept:true}};
}

// Verify the existing chain through runtime before an independent reviewer signs.
export function verifyRuntimeAuthority(context,inputs,state,{now=Date.now()}={}){
 try{
  demand(obj(context)&&Number.isFinite(now),'Trusted authority context missing');
  const {collector}=validateAuthorityPolicy(context.policy);
  const {preEdit,final}=structuralAuthoritySubjects(context,inputs,state);
  const p=verifyEnvelope(context.attestations?.preEdit,preEdit,collector,30*DAY,now);
  const r=verifyEnvelope(context.attestations?.runtime,runtimeAuthoritySubject(final,p.hash),collector,7*DAY,now);
  demand(p.issued<=r.issued,'Authority attestation chronology mismatch');
  return {valid:true,attestationHash:r.hash,expiresAt:new Date(Math.min(p.expires,r.expires)).toISOString(),problems:[]};
 }catch(error){return {valid:false,problems:[error.message]};}
}

export function verifyStructuralAuthority(context,inputs,state,{now=Date.now()}={}){
 try{
  demand(obj(context)&&Number.isFinite(now),'Trusted authority context missing');
  const {collector,reviewer}=validateAuthorityPolicy(context.policy);
  const a=context.attestations;
  demand(keys(a,['preEdit','runtime','experience']),'Missing independent authority attestations');
  const {preEdit,final}=structuralAuthoritySubjects(context,inputs,state);
  const p=verifyEnvelope(a.preEdit,preEdit,collector,30*DAY,now);
  const r=verifyEnvelope(a.runtime,runtimeAuthoritySubject(final,p.hash),collector,7*DAY,now);
  const e=verifyEnvelope(a.experience,experienceAuthoritySubject(final,r.hash),reviewer,7*DAY,now);
  demand(p.issued<=r.issued&&r.issued<=e.issued,'Authority attestation chronology mismatch');
  return {valid:true,base:context.base,head:context.head,policySha256:context.policySha256,attestationsSha256:hashArtifact(a),
   expiresAt:new Date(Math.min(p.expires,r.expires,e.expires)).toISOString(),problems:[]};
 }catch(error){return {valid:false,problems:[error.message]};}
}
