#!/usr/bin/env node
import {lstatSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {draftConsumerAuthority} from './consumer-authority-setup.mjs';
import {inspectConsumerImpact,evaluateConsumerGate} from './protected-consumer-gate.mjs';
import {preEditAuthoritySubject,verifyPreEditAuthority,structuralAuthoritySubjects} from './structural-authority.mjs';

const demand=(v,m)=>{if(!v)throw Error(m);};
const keys=(v,required)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&required.every(k=>Object.hasOwn(v,k))&&Object.keys(v).length===required.length;
const commit=v=>typeof v==='string'&&/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(v);
const actor=v=>typeof v==='string'&&/^[a-z0-9][a-z0-9._:@/-]{0,127}$/.test(v);

export function projectIdentity(repositoryId,repository){
 demand(typeof repositoryId==='string'&&/^[1-9][0-9]{0,19}$/.test(repositoryId),'Expected immutable GitHub repository ID as a decimal string');
 demand(typeof repository==='string'&&repository.length<=200&&/^[a-z0-9][a-z0-9-]*\/[a-z0-9_.-]+$/i.test(repository)&&!repository.endsWith('/.')&&!repository.endsWith('/..'),'Expected repository owner/name');
 return {repositoryId,repository:repository.toLowerCase(),projectId:'github:'+repositoryId};
}

export function draftRegistration({repositoryId,repository,collector,reviewer}){
 const identity=projectIdentity(repositoryId,repository);
 for(const role of [collector,reviewer])demand(keys(role,['actorRef','publicKey'])&&actor(role.actorRef),'Expected explicit operator identity and public key for each role');
 demand(collector.actorRef!==reviewer.actorRef,'Collector and reviewer must be separate actors');
 const draft=draftConsumerAuthority({projectId:identity.projectId,collectorPublicKey:collector.publicKey,reviewerPublicKey:reviewer.publicKey});
 const registration={...identity,collector:{actorRef:collector.actorRef,publicKey:draft.policy.structuralAuthority.collectorPublicKey},reviewer:{actorRef:reviewer.actorRef,publicKey:draft.policy.structuralAuthority.reviewerPublicKey},policySha256:draft.policySha256};
 return {status:'REGISTRATION_DRAFT',registration,policyText:draft.policyText,fingerprints:draft.fingerprints,completionEligible:false,
  limitation:'Public metadata only. No enrollment, signer custody, protected mutation authority or approval is established by this draft.'};
}

// Only a separately controlled coordinator may supply this registry and
// authenticated event. Neither this API nor a caller-selected JSON file
// establishes their trusted origin.
export function validateRegistry(registry){
 demand(keys(registry,['schemaVersion','projects'])&&registry.schemaVersion===1&&Array.isArray(registry.projects)&&registry.projects.length<=128,'Invalid coordinator registry');
 const projects=new Map(),names=new Set(),roles=new Map();
 function recordRole(key,role){
  const previous=roles.get(key);
  demand(previous===undefined||previous===role,'Cross-role authority reuse is forbidden');
  roles.set(key,role);
 }
 for(const entry of registry.projects){
  demand(keys(entry,['repositoryId','repository','projectId','collector','reviewer','policySha256']),'Invalid project registration');
  const draft=draftRegistration(entry);
  demand(entry.repository===draft.registration.repository&&entry.projectId===draft.registration.projectId&&entry.policySha256===draft.registration.policySha256,'Registration does not bind the exact canonical policy');
  demand(!projects.has(entry.repositoryId)&&!names.has(entry.repository),'Duplicate repository registration');
  for(const role of ['collector','reviewer']){
   recordRole('actor:'+entry[role].actorRef,role);
   recordRole('key:'+draft.fingerprints[role],role);
  }
  names.add(entry.repository);projects.set(entry.repositoryId,draft.registration);
 }
 return projects;
}

export function registeredAuthorityContext({registry,event,repo}){
 demand(keys(event,['repositoryId','repository','base','head'])&&commit(event.base)&&commit(event.head),'Expected immutable trusted repository event');
 const identity=projectIdentity(event.repositoryId,event.repository);
 const entry=validateRegistry(registry).get(identity.repositoryId);
 demand(entry&&entry.repository===identity.repository,'Repository is not enrolled for this event identity');
 const impact=inspectConsumerImpact({repo,base:event.base,head:event.head});
 demand(impact.structuralAuthorityConfigured&&impact.policySha256===entry.policySha256,'Base policy does not match the independently registered authority');
 return {base:event.base,head:event.head,policySha256:entry.policySha256,policy:{projectId:entry.projectId,collectorPublicKey:entry.collector.publicKey,reviewerPublicKey:entry.reviewer.publicKey}};
}

export function registeredPreEditSubject(options,{baselineSha256,preEditCaptureHash}){
 const context=registeredAuthorityContext(options);
 return preEditAuthoritySubject(context,baselineSha256,preEditCaptureHash);
}

// The trusted caller must observe chronology, source, actual captures,
// owner response and reviewer channel before the actual mutation boundary.
export function verifyRegisteredPreEdit(options,{baselineSha256,preEditCaptureHash,attestation}){
 try{
  const context=registeredAuthorityContext(options);
  const check=verifyPreEditAuthority({...context,attestations:{preEdit:attestation}},baselineSha256,preEditCaptureHash);
  return {...check,status:check.valid?'PRE_EDIT_SIGNATURE_MATCHED':'PRE_EDIT_NOT_VERIFIED',mutationAuthorized:false,
   limitation:'Signature and immutable registry/base binding only. Trusted host must enforce the observed pre-edit chronology and actual write boundary.'};
 }catch(error){return {valid:false,status:'PRE_EDIT_NOT_VERIFIED',mutationAuthorized:false,problems:[error.message]};}
}

export function registeredFinalSubjects(options,inputs,state){
 return structuralAuthoritySubjects(registeredAuthorityContext(options),inputs,state);
}

// The canonical consumer gate remains the sole final acceptance validator.
// The registry does not enable a second verdict or replace any evidence.
export function evaluateRegisteredConsumer(options,{proofOptions=null,createProof=false}={}){
 try{
  const context=registeredAuthorityContext(options);
  return evaluateConsumerGate({repo:options.repo,base:context.base,head:context.head,projectId:context.policy.projectId,proofOptions,createProof});
 }catch(error){return {status:'BLOCKED',success:false,verdict:'NOT_VERIFIED',reason:error.message};}
}

function load(path,max){
 const stat=lstatSync(path);
 demand(stat.isFile()&&!stat.isSymbolicLink()&&stat.nlink===1&&stat.size>0&&stat.size<=max,'Invalid public metadata input');
 const bytes=readFileSync(path);demand(bytes.length===stat.size,'Public metadata changed');
 return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
}
function main(){
 const [mode,...args]=process.argv.slice(2);
 if(!mode||mode==='--help'){
  console.log('Usage: dwa-authority-coordinator.mjs identify --repository-id <id> --repository <owner/name>\n  draft --repository-id <id> --repository <owner/name> --collector-actor <id> --collector-public-key <pem> --reviewer-actor <id> --reviewer-public-key <pem>\n  inspect --registry <json> --repository-id <id> --repository <owner/name> --repo <git-root> --base <sha> --head <sha>');
  return;
 }
 try{
  const common=['repository-id','repository'];
  const required={identify:common,draft:[...common,'collector-actor','collector-public-key','reviewer-actor','reviewer-public-key'],inspect:[...common,'registry','repo','base','head']}[mode];
  demand(required,'Unknown command; use --help');
  const o={};
  for(let i=0;i<args.length;i+=2){const k=args[i].slice(2);demand(args[i].startsWith('--')&&required.includes(k)&&!Object.hasOwn(o,k)&&args[i+1]?.trim(),'Invalid or duplicate option');o[k]=args[i+1];}
  demand(required.every(k=>Object.hasOwn(o,k)),'Missing required option');
  const repositoryId=o['repository-id'],repository=o.repository;
  let result;
  if(mode==='identify')result={...projectIdentity(repositoryId,repository),status:'IDENTITY_ONLY',completionEligible:false};
  else if(mode==='draft')result=draftRegistration({repositoryId,repository,collector:{actorRef:o['collector-actor'],publicKey:load(o['collector-public-key'],4096)},reviewer:{actorRef:o['reviewer-actor'],publicKey:load(o['reviewer-public-key'],4096)}});
  else{
   const context=registeredAuthorityContext({registry:JSON.parse(load(o.registry,1024*1024)),event:{repositoryId,repository,base:o.base,head:o.head},repo:o.repo});
   result={status:'REGISTRY_BASE_MATCHED',projectId:context.policy.projectId,policySha256:context.policySha256,completionEligible:false,limitation:'Read-only metadata check; the local caller is not an authenticated coordinator.'};
  }
  console.log(JSON.stringify(result,null,2));
 }catch(error){console.error(JSON.stringify({status:'BLOCKED',reason:error.message,completionEligible:false}));process.exitCode=1;}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main();
