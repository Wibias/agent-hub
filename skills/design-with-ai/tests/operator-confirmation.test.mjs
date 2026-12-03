import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {draftRegistration} from '../scripts/dwa-authority-coordinator.mjs';
import {canonicalStringify,hashArtifact} from '../scripts/validate-design-decision.mjs';
import {validateOperatorCredentials,operatorChallenge,operatorApprovalBytes,verifyOperatorApproval} from '../authority-host/operator-confirmation.mjs';

function fixture(){
 const pairs=Array.from({length:4},()=>generateKeyPairSync('ed25519'));
 const pub=i=>pairs[i].publicKey.export({type:'spki',format:'pem'});
 const {registration}=draftRegistration({repositoryId:'123',repository:'fixture/product',collector:{actorRef:'collector-a',publicKey:pub(0)},reviewer:{actorRef:'reviewer-a',publicKey:pub(1)}});
 const registry={schemaVersion:1,projects:[registration]};
 const credentials={schemaVersion:1,operators:[{actorRef:'collector-a',publicKey:pub(2)},{actorRef:'reviewer-a',publicKey:pub(3)}]};
 const pins=validateOperatorCredentials(registry,credentials);
 const summary={stage:'PRE_EDIT_CAPTURE',role:'collector',actorRef:'collector-a',event:{repositoryId:'123',repository:'fixture/product',base:'a'.repeat(40),head:'a'.repeat(40)},policySha256:registration.policySha256,subject:{assertions:{scopeVerified:true}}};
 const now=Date.now();
 const offer=operatorChallenge(summary,hashArtifact(summary),'a'.repeat(64),pins.credentialsSha256,now);
 function approval(challenge=offer,key=2,decision='APPROVE',channelRef='synthetic-observation'){
  const payload={challenge,decision,channelRef};
  return {payload,signature:sign(null,operatorApprovalBytes(payload),pairs[key].privateKey).toString('base64')};
 }
 return {pub,registry,credentials,pins,summary,now,offer,approval,pairs};
}

test('operator keys are independently pinned and may not reuse service or peer keys',()=>{
 const f=fixture(),bad=structuredClone(f.credentials);
 bad.operators[0].publicKey=f.pub(0);
 assert.throws(()=>validateOperatorCredentials(f.registry,bad),/reuse a service/);
 bad.operators[0].publicKey=f.pub(3);
 assert.throws(()=>validateOperatorCredentials(f.registry,bad),/distinct authentication keys/);
 assert.throws(()=>validateOperatorCredentials(f.registry,{...f.credentials,operators:[]}),/Missing enrolled/);
 bad.operators[0]={actorRef:'unknown',publicKey:f.pub(2)};
 assert.throws(()=>validateOperatorCredentials(f.registry,bad),/Unknown or duplicate/);
 assert.equal(validateOperatorCredentials(f.registry,{...f.credentials,operators:[...f.credentials.operators].reverse()}).credentialsSha256,f.pins.credentialsSha256);
});
test('operator approval is exact subject bound, domain separated, role bound and time limited',()=>{
 const f=fixture(),check=(response,offer=f.offer,now=f.now)=>verifyOperatorApproval(offer,response,f.pins,{now});
 const ok=f.approval();
 assert.equal(check(ok).approvalHash,hashArtifact(ok));
 assert.throws(()=>check({payload:ok.payload}),/Signed operator approval/);
 assert.throws(()=>check(f.approval(f.offer,3)),/signature invalid/);
 assert.throws(()=>check(f.approval(f.offer,0)),/signature invalid/);
 assert.throws(()=>check(f.approval(f.offer,2,'REJECT')),/Exact independent observation/);
 for(const change of [{challengeId:'b'.repeat(64)},{event:{...f.offer.event,repositoryId:'999'}},{assertions:{scopeVerified:false}},{stage:'FINAL_RUNTIME'},{reviewHash:'b'.repeat(64)}]){
  assert.throws(()=>check(f.approval({...f.offer,...change})),/Exact independent observation/);
 }
 assert.throws(()=>check(ok,f.offer,f.now-1),/expired or invalid/);
 assert.throws(()=>check(ok,f.offer,f.now+30*60*1000),/expired or invalid/);
 const plain={...ok,signature:sign(null,Buffer.from(canonicalStringify(ok.payload)),f.pairs[2].privateKey).toString('base64')};
 assert.throws(()=>check(plain),/signature invalid/);
 const changed=structuredClone(f.credentials);
 changed.operators[0].publicKey=generateKeyPairSync('ed25519').publicKey.export({type:'spki',format:'pem'});
 assert.throws(()=>verifyOperatorApproval(f.offer,ok,validateOperatorCredentials(f.registry,changed),{now:f.now}),/enrollment changed/);
 assert.throws(()=>operatorChallenge(f.summary,'b'.repeat(64),'a'.repeat(64),f.pins.credentialsSha256,f.now),/Invalid exact observation subject/);
});
