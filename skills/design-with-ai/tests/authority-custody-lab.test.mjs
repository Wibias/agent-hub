import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,readFileSync,rmSync,writeFileSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createPublicKey,verify} from 'node:crypto';
import {createLabWitness,verifyLabWitness} from '../authority-host/windows/custody-lab.mjs';
import {canonicalStringify} from '../scripts/validate-design-decision.mjs';

const challenge=(value='a',peerKeyRequired=false)=>({schemaVersion:1,kind:'DWA_CUSTODY_LAB_ONLY',nonce:value.repeat(64),peerKeyRequired});
function fixture(fn){
 const root=mkdtempSync(join(tmpdir(),'dwa-custody-'));
 try{const collector=join(root,'collector'),reviewer=join(root,'reviewer');mkdirSync(collector);mkdirSync(reviewer);fn(collector,reviewer);}
 finally{rmSync(root,{recursive:true,force:true});}
}

test('custody witness is role- and nonce-bound, distinct, and domain-separated from real authority',()=>fixture((c,r)=>{
 const first=createLabWitness(c,'collector',challenge()),other=createLabWitness(r,'reviewer',challenge('b'));
 const a=verifyLabWitness(first,'collector',challenge()),b=verifyLabWitness(other,'reviewer',challenge('b'));
 assert.notEqual(a,b);assert.equal(first.payload.productionAuthority,false);
 assert.throws(()=>verifyLabWitness(first,'reviewer',challenge()),/subject mismatch/);
 assert.throws(()=>verifyLabWitness(first,'collector',challenge('c')),/subject mismatch/);
 assert.throws(()=>verifyLabWitness({...first,signature:other.signature},'collector',challenge()),/signature mismatch/);
 const key=createPublicKey(first.publicKey);
 assert.equal(verify(null,Buffer.from(canonicalStringify(first.payload)),key,Buffer.from(first.signature,'base64')),false);
 assert.equal(Object.keys(first).sort().join(','),'payload,publicKey,signature');
 const restarted=createLabWitness(c,'collector',challenge('d',true));
 assert.equal(verifyLabWitness(restarted,'collector',challenge('d',true)),a);
 assert.notEqual(restarted.signature,first.signature);
}));
test('custody key pair refuses incomplete state and a changed public pin',()=>fixture((c,r)=>{
 const first=createLabWitness(c,'collector',challenge());
 const key=join(c,'custody-lab-private.pk8'),pin=join(c,'custody-lab-public.pem');
 const original=readFileSync(key);
 writeFileSync(pin,createLabWitness(r,'reviewer',challenge()).publicKey);
 assert.throws(()=>createLabWitness(c,'collector',challenge('c')),/public pin changed/);
 assert.deepEqual(readFileSync(key),original);
 rmSync(pin);
 assert.throws(()=>createLabWitness(c,'collector',challenge('d')),/Incomplete custody identity/);
 assert.equal(existsSync(pin),false);
 assert.deepEqual(readFileSync(key),original);
 assert.notEqual(first.publicKey,'');
}));
test('malformed challenges and unknown roles cannot generate a custody identity',()=>fixture((c)=>{
 for(const invalid of [{...challenge(),kind:'PRE_EDIT_CAPTURE'},{...challenge(),nonce:'bad'},{...challenge(),extra:'data'},{...challenge(),peerKeyRequired:'true'}]){
  assert.throws(()=>createLabWitness(c,'collector',invalid),/Invalid custody lab challenge/);
 }
 assert.throws(()=>createLabWitness(c,'unknown',challenge()),/Unknown custody lab role/);
 assert.equal(existsSync(join(c,'custody-lab-private.pk8')),false);
}));
