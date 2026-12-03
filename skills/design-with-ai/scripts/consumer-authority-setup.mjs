#!/usr/bin/env node
import {createHash} from 'node:crypto';
import {lstatSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {validateAuthorityPolicy} from './structural-authority.mjs';
import {evaluateConsumerGate} from './protected-consumer-gate.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
const demand=(v,m)=>{if(!v)throw Error(m);};
function readPublicKey(path){
 const st=lstatSync(path);
 demand(st.isFile()&&!st.isSymbolicLink()&&st.size>0&&st.size<=4096,'Expected a regular public-key file');
 return readFileSync(path,'utf8');
}
export function draftConsumerAuthority({projectId,collectorPublicKey,reviewerPublicKey}){
 const structuralAuthority={projectId,collectorPublicKey,reviewerPublicKey};
 const {collector,reviewer}=validateAuthorityPolicy(structuralAuthority);
 const policy={schemaVersion:1,nonvisualPaths:[],structuralAuthority:{
  projectId,collectorPublicKey:collector.export({type:'spki',format:'pem'}),reviewerPublicKey:reviewer.export({type:'spki',format:'pem'})
 }};
 const policyText=JSON.stringify(policy,null,2)+'\n';
 return {status:'DRAFT_NOT_ENROLLED',policy,policyText,policySha256:sha(policyText),
  fingerprints:{collector:sha(collector.export({type:'spki',format:'der'})),reviewer:sha(reviewer.export({type:'spki',format:'der'}))},
  protectedAcceptance:'NOT_VERIFIED',completionEligible:false,
  limitation:'Public-key draft only. Verify actors and custody out of band; obtain separate owner approval and merge enrollment into the protected base. No keys generated, signatures made, policies committed or checks enabled.'};
}
export function inspectConsumerEnrollment({repo,base,head,expectedPolicySha256}){
 demand(typeof expectedPolicySha256==='string'&&/^[a-f0-9]{64}$/.test(expectedPolicySha256),'Expected approved policy byte hash');
 const gate=evaluateConsumerGate({repo,base,head});
 const matched=gate.structuralAuthorityConfigured===true&&gate.policySha256===expectedPolicySha256;
 return {status:matched?'BASE_POLICY_MATCHED':'ENROLLMENT_NOT_VERIFIED',base,head,expectedPolicySha256,
  observedPolicySha256:gate.policySha256??null,structuralAuthorityConfigured:gate.structuralAuthorityConfigured===true,
  gateStatus:gate.status,gateReason:gate.reason??null,protectedAcceptance:'NOT_VERIFIED',completionEligible:false,
  limitation:'Immutable base policy check only. Trusted event, independent custody, actual attestation services, branch protection and pre-edit chronology remain separate obligations.'};
}
function main(){
 const [mode,...args]=process.argv.slice(2);
 if(!mode||mode==='--help'){console.log('Usage: consumer-authority-setup.mjs draft --project-id <id> --collector-public-key <pem> --reviewer-public-key <pem>\n  inspect --repo <repo> --base <sha> --head <sha> --policy-sha256 <approved-byte-hash>');return;}
 try{
  const required={draft:['project-id','collector-public-key','reviewer-public-key'],inspect:['repo','base','head','policy-sha256']}[mode];
  demand(required,'Unknown command; use --help');
  const o={};
  for(let i=0;i<args.length;i+=2){const k=args[i].slice(2);demand(args[i].startsWith('--')&&required.includes(k)&&!Object.hasOwn(o,k)&&args[i+1]?.trim(),'Invalid or duplicate option');o[k]=args[i+1];}
  demand(required.every(k=>Object.hasOwn(o,k)),'Missing required option');
  const result=mode==='draft'?draftConsumerAuthority({projectId:o['project-id'],collectorPublicKey:readPublicKey(o['collector-public-key']),reviewerPublicKey:readPublicKey(o['reviewer-public-key'])}):inspectConsumerEnrollment({repo:o.repo,base:o.base,head:o.head,expectedPolicySha256:o['policy-sha256']});
  console.log(JSON.stringify(result,null,2));process.exitCode=result.status==='ENROLLMENT_NOT_VERIFIED'?1:0;
 }catch(error){console.error(JSON.stringify({status:'INVALID_INPUT',reason:error.message,completionEligible:false}));process.exitCode=2;}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main();
