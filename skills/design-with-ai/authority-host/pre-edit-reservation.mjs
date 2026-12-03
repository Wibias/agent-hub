// Trusted controller journal. This does not grant filesystem permission.
// The controller must hold its actual OS write lock throughout reservation
// and launch. The journal must be protected, preprovisioned and persistent.
import {lstatSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {isAbsolute,join,relative,resolve,sep} from 'node:path';
import {inspectSigningStage} from './operator-signing.mjs';
import {validateOperatorCredentials,operatorChallenge,verifyOperatorApproval} from './operator-confirmation.mjs';
import {verifyPreEditAuthority} from '../scripts/structural-authority.mjs';
import {hashArtifact} from '../scripts/validate-design-decision.mjs';

const demand=(v,m)=>{if(!v)throw Error(m);};
const norm=p=>process.platform==='win32'?p.toLowerCase():p;
const inside=(root,path)=>{
 const r=relative(norm(root),norm(path));
 return r!=='..'&&!r.startsWith('..'+sep)&&!isAbsolute(r);
};
function protectedJournal(root,repo){
 demand(typeof root==='string'&&isAbsolute(root),'Expected preprovisioned absolute journal directory');
 const path=resolve(root),st=lstatSync(path);
 demand(st.isDirectory()&&!st.isSymbolicLink()&&norm(realpathSync.native(path))===norm(path),'Invalid or aliased journal directory');
 const product=realpathSync.native(repo);
 demand(!inside(path,product)&&!inside(product,path),'Journal must be separate from candidate checkout');
 return path;
}

export function reservePreEditRelease(options,paths,{envelope,operatorApproval},{journalRoot,runId}){
 demand(typeof runId==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(runId),'Expected exact host run identity');
 const root=protectedJournal(journalRoot,options.repo);
 const current=inspectSigningStage(options,{stage:'PRE_EDIT_CAPTURE',paths});
 const subject=current.summary.subject;
 const pre=verifyPreEditAuthority({...current.context,attestations:{preEdit:envelope}},subject.baselineSha256,subject.preEditCaptureHash);
 demand(pre.valid,'Current pre-edit signature invalid: '+pre.problems.join('; '));
 // Corroborate the exact separate operator credential approval at the
 // original signing instant. Never create or refresh a pre-edit signature.
 const pins=validateOperatorCredentials(options.registry,options.operatorCredentials);
 const challenge=operatorApproval?.payload?.challenge;
 const offer=operatorChallenge(current.summary,current.reviewHash,challenge?.challengeId,pins.credentialsSha256,Date.parse(challenge?.issuedAt));
 const observed=verifyOperatorApproval(offer,operatorApproval,pins,{now:Date.parse(envelope.payload.issuedAt)});
 // One reservation per project/base, even after reset, re-sign or failed
 // launch. Recovery is an explicit trusted governance operation, not retry.
 const id=hashArtifact({repositoryId:options.event.repositoryId,baseCommit:subject.baseCommit});
 const record={schemaVersion:1,kind:'DWA_PRE_EDIT_RESERVATION',id,projectId:subject.projectId,repositoryId:options.event.repositoryId,
  baseCommit:subject.baseCommit,policySha256:subject.policySha256,sourceDigest:current.summary.sourceDigest,
  reviewHash:current.reviewHash,preEditAttestationHash:pre.attestationHash,operatorApprovalHash:observed.approvalHash,runId,createdAt:new Date().toISOString()};
 const path=join(root,id+'.json'),bytes=Buffer.from(JSON.stringify(record)+'\n','utf8');
 try{writeFileSync(path,bytes,{flag:'wx',mode:0o600,flush:true});}
 catch(error){if(error.code==='EEXIST')throw Error('PRE_EDIT_RELEASE_ALREADY_RESERVED: explicit protected recovery required');throw error;}
 demand(readFileSync(path).equals(bytes),'Protected reservation publication failed');
 // A failure after publication leaves the marker in place, by design.
 const again=inspectSigningStage(options,{stage:'PRE_EDIT_CAPTURE',paths});
 demand(again.reviewHash===current.reviewHash,'Source or evidence changed after reservation; recovery required');
 const fresh=verifyPreEditAuthority({...again.context,attestations:{preEdit:envelope}},subject.baselineSha256,subject.preEditCaptureHash);
 demand(fresh.valid,'Pre-edit authority expired after reservation; recovery required');
 demand(validateOperatorCredentials(options.registry,options.operatorCredentials).credentialsSha256===pins.credentialsSha256,'Operator enrollment changed after reservation; recovery required');
 return {status:'PRE_EDIT_RESERVED',reservation:record,completionEligible:false,mutationAuthorized:false,
  limitation:'Single-use reservation only; the external protected controller must enforce actual OS isolation and launch. No local write permission is granted.'};
}
