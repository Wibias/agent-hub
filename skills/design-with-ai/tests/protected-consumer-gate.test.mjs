import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync,mkdirSync,writeFileSync,rmSync,renameSync,symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generateKeyPairSync } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import {draftRegistration,validateRegistry,registeredAuthorityContext,evaluateRegisteredConsumer} from '../scripts/dwa-authority-coordinator.mjs';
import {draftConsumerAuthority,inspectConsumerEnrollment} from '../scripts/consumer-authority-setup.mjs';
import { inspectConsumerImpact, evaluateConsumerGate, sameRepositoryRoot } from '../scripts/protected-consumer-gate.mjs';

function fixture(fn,{policy=true}={}) {
 const repo=mkdtempSync(join(tmpdir(),'dwa-consumer-'));
 const git=(...args)=>{
  const p=spawnSync('git',['-C',repo,'-c','user.name=DWA Fixture','-c','user.email=dwa-fixture@example.invalid','-c','commit.gpgsign=false',...args],{encoding:'utf8',windowsHide:true,timeout:15000});
  if(p.error||p.status!==0)throw new Error(p.stderr||String(p.error));
  return p.stdout.trim();
 };
 const put=(path,text)=>{writeFileSync(join(repo,path),text)};
 const commit=()=>{git('add','-A');git('commit','--no-verify','--no-gpg-sign','-m','fixture');return git('rev-parse','HEAD');};
 try{
  git('init','--template=');
  mkdirSync(join(repo,'docs'));mkdirSync(join(repo,'src'));mkdirSync(join(repo,'.design-with-ai'));
  put('docs/internal.txt','Internal developer instructions only');
  put('src/app.ts','export const view = 1;');
  if(policy) put('.design-with-ai/consumer-policy.json',JSON.stringify({schemaVersion:1,nonvisualPaths:[{path:'docs/internal.txt',reason:'Internal instructions not shipped or consumed by the application'}]}));
  const base=commit();
  return fn({repo,base,put,commit,git});
 }finally{rmSync(repo,{recursive:true,force:true});}
}
test('base-approved exact nonvisual edit receives explicit NOT_APPLICABLE',()=>fixture(f=>{
 f.put('docs/internal.txt','Revised internal developer instructions');
 const head=f.commit();
 const r=evaluateConsumerGate({repo:f.repo,base:f.base,head});
 assert.equal(r.success,true,JSON.stringify(r));assert.equal(r.status,'NOT_APPLICABLE');assert.equal(r.changedPaths.length,1);
}));
test('unknown UI and newly added docs fail closed despite caller claims',()=>fixture(f=>{
 f.put('src/app.ts','export const view = 2;');f.put('docs/new.txt','New docs');
 const head=f.commit();
 const r=evaluateConsumerGate({repo:f.repo,base:f.base,head,impact:'NONVISUAL'});
 assert.equal(r.success,false);assert.equal(r.status,'STRUCTURAL_EVIDENCE_REQUIRED');
 assert.deepEqual(r.requiredPaths.sort(),['docs/new.txt','src/app.ts']);
}));
test('candidate cannot use its own policy to exempt a changed UI file',()=>fixture(f=>{
 f.put('.design-with-ai/consumer-policy.json',JSON.stringify({schemaVersion:1,nonvisualPaths:[{path:'src/app.ts',reason:'Claimed nonvisual'}]}));
 f.put('src/app.ts','export const view = 2;');
 const head=f.commit();
 const r=inspectConsumerImpact({repo:f.repo,base:f.base,head});
 assert.ok(r.requiredPaths.includes('src/app.ts'));assert.ok(r.requiredPaths.includes('.design-with-ai/consumer-policy.json'));
}));
test('rename from allowed path to unknown destination is not nonvisual',()=>fixture(f=>{
 renameSync(join(f.repo,'docs/internal.txt'),join(f.repo,'src/internal.ts'));
 const head=f.commit();const r=inspectConsumerImpact({repo:f.repo,base:f.base,head});
 assert.ok(r.requiredPaths.includes('src/internal.ts'));assert.equal(r.status,'STRUCTURAL_EVIDENCE_REQUIRED');
}));
test('missing policy and non-commit refs are errors, never nonvisual',()=>{
 fixture(f=>{f.put('docs/internal.txt','changed');assert.equal(evaluateConsumerGate({repo:f.repo,base:f.base,head:f.commit()}).success,false);},{policy:false});
 fixture(f=>{assert.equal(evaluateConsumerGate({repo:f.repo,base:'HEAD',head:f.base}).success,false);});
});
test('base policy must not exempt governance paths or wildcards',()=>fixture(f=>{
 for(const path of ['docs/*','.design-with-ai/consumer-policy.json','.github/workflows/test.yml','../outside']){
  f.put('.design-with-ai/consumer-policy.json',JSON.stringify({schemaVersion:1,nonvisualPaths:[{path,reason:'Bad exemption'}]}));
  const bad=f.commit();
  assert.equal(evaluateConsumerGate({repo:f.repo,base:bad,head:bad}).success,false);
 }
}));
test('tracked executable mode change on otherwise exempt file is not nonvisual',()=>fixture(f=>{
 f.git('update-index','--chmod=+x','docs/internal.txt');
 f.git('commit','--no-verify','--no-gpg-sign','-m','mode change');
 const r=evaluateConsumerGate({repo:f.repo,base:f.base,head:f.git('rev-parse','HEAD')});
 assert.equal(r.success,false);assert.ok(r.requiredPaths.includes('docs/internal.txt'));
}));
test('a base-approved file cannot be used to exempt newly added paths',()=>fixture(f=>{
 f.put('.design-with-ai/consumer-policy.json',JSON.stringify({schemaVersion:1,nonvisualPaths:[{path:'docs/new.txt',reason:'Future file'}]}));
 const bad=f.commit();f.put('docs/new.txt','New');
 const r=evaluateConsumerGate({repo:f.repo,base:bad,head:f.commit()});
 assert.equal(r.success,false);
}));

import { readFileSync } from 'node:fs';

test('consumer example is an always-triggered base-only check, not candidate execution',()=>{
 const sample=readFileSync(new URL('../presets/consumer-required-check.example.yml',import.meta.url),'utf8');
 assert.match(sample,/pull_request:\s*\n\s*types:/);
 assert.doesNotMatch(sample,/\bpaths\s*:|pull_request_target|continue-on-error|npm (?:install|ci|run)/);
 assert.match(sample,/ref: \$\{\{ github\.event\.pull_request\.base\.sha \}\}/);
 assert.match(sample,/test "\$\(git rev-parse refs\/dwa\/candidate\)" = "\$HEAD_SHA"/);
 assert.match(sample,/protected-consumer-gate\.mjs --repo "\$PWD" --base "\$BASE_SHA" --head "\$HEAD_SHA"/);
 assert.match(sample,/contents: read/);
});

test('Git root identity resolves equivalent filesystem aliases, not different roots',()=>fixture(f=>{
 const alias=join(f.repo,'root-alias');
 try{
  symlinkSync(f.repo,alias,process.platform==='win32'?'junction':'dir');
  assert.equal(sameRepositoryRoot(f.repo,alias),true);
  assert.equal(sameRepositoryRoot(f.repo,join(f.repo,'src')),false);
  assert.equal(sameRepositoryRoot(f.repo,'src'),false);
  assert.equal(sameRepositoryRoot(f.repo,join(f.repo,'missing')),false);
 }finally{rmSync(alias,{force:true,recursive:true});}
}));

test('preflight exposes absent base authority even before edits, and ignores candidate enrollment',()=>fixture(f=>{
 const initial=evaluateConsumerGate({repo:f.repo,base:f.base,head:f.base});
 assert.equal(initial.structuralAuthorityConfigured,false);
 const collector=generateKeyPairSync('ed25519'),reviewer=generateKeyPairSync('ed25519');
 f.put('.design-with-ai/consumer-policy.json',JSON.stringify({schemaVersion:1,nonvisualPaths:[],structuralAuthority:{projectId:'test',collectorPublicKey:collector.publicKey.export({type:'spki',format:'pem'}),reviewerPublicKey:reviewer.publicKey.export({type:'spki',format:'pem'})}}));
 const candidate=f.commit();
 const unapproved=evaluateConsumerGate({repo:f.repo,base:f.base,head:candidate});
 assert.equal(unapproved.success,false);assert.equal(unapproved.structuralAuthorityConfigured,false);assert.match(unapproved.reason,/Missing independently enrolled/);
 const enrolled=evaluateConsumerGate({repo:f.repo,base:candidate,head:candidate});
 assert.equal(enrolled.structuralAuthorityConfigured,true);
}));

test('authority draft accepts only distinct canonical public keys and zero exemptions',()=>{
 const collector=generateKeyPairSync('ed25519'),reviewer=generateKeyPairSync('ed25519');
 const publicPem=key=>key.publicKey.export({type:'spki',format:'pem'});
 const opts={projectId:'test',collectorPublicKey:publicPem(collector),reviewerPublicKey:publicPem(reviewer)};
 const draft=draftConsumerAuthority(opts);
 assert.equal(draft.status,'DRAFT_NOT_ENROLLED');assert.deepEqual(draft.policy.nonvisualPaths,[]);
 assert.notEqual(draft.fingerprints.collector,draft.fingerprints.reviewer);
 assert.equal(draft.completionEligible,false);
 assert.throws(()=>draftConsumerAuthority({...opts,reviewerPublicKey:opts.collectorPublicKey}),/independently enrolled/);
 assert.throws(()=>draftConsumerAuthority({...opts,collectorPublicKey:collector.privateKey.export({type:'pkcs8',format:'pem'})}),/public key/);
});
test('enrollment inspection uses exact immutable base bytes, never candidate-only authority',()=>fixture(f=>{
 const publicPem=()=>generateKeyPairSync('ed25519').publicKey.export({type:'spki',format:'pem'});
 const draft=draftConsumerAuthority({projectId:'test',collectorPublicKey:publicPem(),reviewerPublicKey:publicPem()});
 f.put('.design-with-ai/consumer-policy.json',draft.policyText);
 const head=f.commit();
 const opts={repo:f.repo,base:f.base,head,expectedPolicySha256:draft.policySha256};
 assert.equal(inspectConsumerEnrollment(opts).status,'ENROLLMENT_NOT_VERIFIED');
 const r=inspectConsumerEnrollment({...opts,base:head});assert.equal(r.status,'BASE_POLICY_MATCHED');assert.equal(r.protectedAcceptance,'NOT_VERIFIED');assert.equal(r.completionEligible,false);
 assert.equal(inspectConsumerEnrollment({...opts,base:head,expectedPolicySha256:'0'.repeat(64)}).status,'ENROLLMENT_NOT_VERIFIED');
}));

test('central registration has stable project IDs, distinct role identities and only public keys',()=>{
 const collector={actorRef:'collector-1',publicKey:generateKeyPairSync('ed25519').publicKey.export({type:'spki',format:'pem'})};
 const reviewer={actorRef:'reviewer-1',publicKey:generateKeyPairSync('ed25519').publicKey.export({type:'spki',format:'pem'})};
 const opts={repositoryId:'123',repository:'Fixture/Product',collector,reviewer};
 const draft=draftRegistration(opts);
 assert.equal(draft.status,'REGISTRATION_DRAFT');
 assert.equal(draft.registration.projectId,'github:123');
 assert.equal(draft.registration.repository,'fixture/product');
 assert.equal(draft.completionEligible,false);
 const reg={schemaVersion:1,projects:[draft.registration]};
 assert.equal(validateRegistry(reg).size,1);
 assert.throws(()=>draftRegistration({...opts,reviewer:{...reviewer,actorRef:collector.actorRef}}),/separate actors/);
 assert.throws(()=>draftRegistration({...opts,reviewer:{...reviewer,publicKey:collector.publicKey}}),/independently enrolled/);
 assert.throws(()=>validateRegistry({...reg,projects:[draft.registration,draft.registration]}),/Duplicate repository/);
 const second=draftRegistration({...opts,repositoryId:'124',repository:'fixture/other'}).registration;
 assert.equal(validateRegistry({...reg,projects:[draft.registration,second]}).size,2);
 const swapped=draftRegistration({...opts,repositoryId:'124',repository:'fixture/other',collector:reviewer,reviewer:collector}).registration;
 assert.throws(()=>validateRegistry({...reg,projects:[draft.registration,swapped]}),/Cross-role authority reuse/);
 assert.throws(()=>validateRegistry({...reg,projects:[{...draft.registration,policySha256:'0'.repeat(64)}]}),/exact canonical policy/);
 assert.throws(()=>validateRegistry({...reg,projects:[{...draft.registration,projectId:'github:999'}]}),/exact canonical policy/);
});
test('central coordinator does not trust a candidate-only policy or a changed enrolled policy',()=>fixture(f=>{
 const collector={actorRef:'collector-1',publicKey:generateKeyPairSync('ed25519').publicKey.export({type:'spki',format:'pem'})};
 const reviewer={actorRef:'reviewer-1',publicKey:generateKeyPairSync('ed25519').publicKey.export({type:'spki',format:'pem'})};
 const d=draftRegistration({repositoryId:'123',repository:'fixture/product',collector,reviewer});
 const registry={schemaVersion:1,projects:[d.registration]};
 f.put('.design-with-ai/consumer-policy.json',d.policyText);
 const head=f.commit();
 const opts={registry,event:{repositoryId:'123',repository:'fixture/product',base:f.base,head},repo:f.repo};
 assert.throws(()=>registeredAuthorityContext(opts),/Base policy does not match/);
 assert.equal(evaluateRegisteredConsumer(opts).success,false);
 const accepted={...opts,event:{...opts.event,base:head}};
 assert.equal(registeredAuthorityContext(accepted).policy.projectId,'github:123');
 f.put('.design-with-ai/consumer-policy.json',d.policyText.trimEnd());
 const altered=f.commit();
 assert.throws(()=>registeredAuthorityContext({...opts,event:{...opts.event,base:altered,head:altered}}),/Base policy does not match/);
}));
