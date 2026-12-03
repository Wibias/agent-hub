// Separate operator credential verification. The enclosing trusted host must
// provision these pins out of band and keep them outside candidate write access.
import {createPublicKey,verify} from 'node:crypto';
import {canonicalStringify,hashArtifact} from '../scripts/validate-design-decision.mjs';
import {validateRegistry} from '../scripts/dwa-authority-coordinator.mjs';

const demand=(v,m)=>{if(!v)throw Error(m);};
const keys=(v,ks)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const equal=(a,b)=>canonicalStringify(a)===canonicalStringify(b);
const roles=['collector','reviewer'];
const stages={PRE_EDIT_CAPTURE:'collector',FINAL_RUNTIME:'collector',FINAL_EXPERIENCE:'reviewer'};
const domain='AgentHub:DWA:OperatorObservation:v1\n';
const MAX_AGE_MS=30*60*1000;
const fingerprint=key=>key.export({type:'spki',format:'der'}).toString('base64');

function publicPin(pem){
 demand(typeof pem==='string'&&pem.length<=4096&&pem.startsWith('-----BEGIN PUBLIC KEY-----'),'Expected only operator public key');
 const key=createPublicKey(pem);
 demand(key.asymmetricKeyType==='ed25519'&&key.export({type:'spki',format:'pem'})===pem,'Expected canonical Ed25519 operator public key');
 return key;
}

export function validateOperatorCredentials(registry,credentials){
 const projects=validateRegistry(registry);
 demand(keys(credentials,['schemaVersion','operators'])&&credentials.schemaVersion===1&&Array.isArray(credentials.operators)&&credentials.operators.length<=256,'Missing or invalid separately enrolled operator credentials');
 const expected=new Map(),servicePins=new Set();
 for(const project of projects.values())for(const role of roles){
  expected.set(project[role].actorRef,role);
  servicePins.add(fingerprint(publicPin(project[role].publicKey)));
 }
 const operators=new Map(),seen=new Set();
 for(const row of credentials.operators){
  demand(keys(row,['actorRef','publicKey'])&&expected.has(row.actorRef)&&!operators.has(row.actorRef),'Unknown or duplicate operator credential');
  const key=publicPin(row.publicKey),pin=fingerprint(key);
  demand(!servicePins.has(pin),'Operator authentication must not reuse a service signing key');
  demand(!seen.has(pin),'Distinct operator identities must have distinct authentication keys');
  seen.add(pin);operators.set(row.actorRef,{key,role:expected.get(row.actorRef)});
 }
 demand(operators.size===expected.size,'Missing enrolled operator credential');
 const normalized=[...credentials.operators].sort((a,b)=>a.actorRef<b.actorRef?-1:a.actorRef>b.actorRef?1:0);
 return {operators,credentialsSha256:hashArtifact({schemaVersion:1,operators:normalized})};
}

export function operatorChallenge(summary,reviewHash,challengeId,credentialsSha256,now=Date.now()){
 demand(Object.hasOwn(stages,summary.stage)&&stages[summary.stage]===summary.role&&hex(reviewHash)&&hashArtifact(summary)===reviewHash&&hex(challengeId)&&hex(credentialsSha256)&&Number.isSafeInteger(now),'Invalid exact observation subject');
 return {schemaVersion:1,kind:'DWA_OPERATOR_OBSERVATION',reviewHash,challengeId,credentialsSha256,
  stage:summary.stage,role:summary.role,actorRef:summary.actorRef,event:structuredClone(summary.event),policySha256:summary.policySha256,
  issuedAt:new Date(now).toISOString(),expiresAt:new Date(now+MAX_AGE_MS).toISOString(),assertions:structuredClone(summary.subject.assertions)};
}

// Public transport bytes for independently controlled operator applications.
// The authority host has no operator private key or automatic approval path.
export function operatorApprovalBytes(payload){return Buffer.from(domain+canonicalStringify(payload),'utf8');}

export function verifyOperatorApproval(offer,response,pinned,{now=Date.now()}={}){
 demand(keys(response,['payload','signature'])&&keys(response.payload,['challenge','decision','channelRef']),'Signed operator approval required');
 const p=response.payload;
 demand(equal(p.challenge,offer)&&p.decision==='APPROVE','Exact independent observation confirmation required');
 demand(typeof p.channelRef==='string'&&p.channelRef.trim().length>0&&p.channelRef.length<=2048,'Authenticated observation channel reference required');
 const issued=Date.parse(offer.issuedAt),expires=Date.parse(offer.expiresAt);
 demand(Number.isFinite(now)&&Number.isFinite(issued)&&Number.isFinite(expires)&&issued<=now&&now<expires&&expires-issued===MAX_AGE_MS,'Operator challenge expired or invalid');
 demand(pinned.credentialsSha256===offer.credentialsSha256,'Operator credential enrollment changed');
 const operator=pinned.operators.get(offer.actorRef);
 demand(operator&&operator.role===offer.role,'Operator credential role mismatch');
 demand(typeof response.signature==='string'&&/^[A-Za-z0-9+/]{86}==$/.test(response.signature),'Invalid operator approval signature encoding');
 const signature=Buffer.from(response.signature,'base64');
 demand(signature.toString('base64')===response.signature&&verify(null,operatorApprovalBytes(p),operator.key,signature),'Operator approval signature invalid');
 return {channelRef:p.channelRef,approvalHash:hashArtifact(response)};
}
