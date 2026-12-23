import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, symlinkSync, readdirSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import { hashArtifact, canonicalStringify } from '../scripts/validate-design-decision.mjs';
import { syntheticConceptReview, syntheticSceneScans, syntheticSceneContexts } from './helpers/synthetic-concept-review.mjs';
import { verifyConceptFiles } from '../scripts/concept-exploration.mjs';
import { structuralAuthoritySubjects, verifyStructuralAuthority, verifyPreEditAuthority } from '../scripts/structural-authority.mjs';
import {draftRegistration,registeredPreEditSubject,verifyRegisteredPreEdit,registeredFinalSubjects,evaluateRegisteredConsumer} from '../scripts/dwa-authority-coordinator.mjs';
import {inspectSigningStage,signObservedStage,verifyCurrentPreEdit} from '../authority-host/operator-signing.mjs';
import {operatorApprovalBytes} from '../authority-host/operator-confirmation.mjs';
import {reservePreEditRelease} from '../authority-host/pre-edit-reservation.mjs';
import { evaluateConsumerGate } from '../scripts/protected-consumer-gate.mjs';
import { snapshotRootedSource } from '../scripts/project-source-snapshot.mjs';
import { inspectStateEvidence } from '../scripts/state-render-evidence.mjs';
import {draftScopeReconciliation,inspectScopeReconciliation,inspectPostEditStatus} from '../scripts/reconcile-design-scope.mjs';
import { assembleStateEvidence, preflightStateEvidence } from '../scripts/assemble-state-evidence.mjs';
import { LENSES, RUBRIC_VERSION, buildExperienceReviewRequest } from '../scripts/experience-review.mjs';
import { initializeLedger, readLedger, makeLedgerBaseline, syncLedger } from '../scripts/findings-ledger.mjs';
import { decideRepairLoop } from '../scripts/repair-loop-controller.mjs';
import { runGate, checkProof } from '../scripts/run-iteration-gate.mjs';
import { verifyHostedDotQa } from '../scripts/verify-hosted-dot-qa.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let i=0;i<8;i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const name = Buffer.from(type), len = Buffer.alloc(4), crc = Buffer.alloc(4);
  len.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(Buffer.concat([name,data])));
  return Buffer.concat([len,name,data,crc]);
}
// Synthetic valid RGB PNGs, not browser screenshots or visual qualification.
function png(width, height, seed) {
  const header = Buffer.alloc(13); header.writeUInt32BE(width); header.writeUInt32BE(height,4);
  header[8]=8; header[9]=2;
  const scan = Buffer.alloc((width*3+1)*height);
  for(let y=0;y<height;y++) for(let x=0;x<width*3;x++) scan[y*(width*3+1)+1+x]=(x+y+seed)%256;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(scan)),chunk('IEND',Buffer.alloc(0))]);
}
function fixture(fn,{consumer=false,aliasedParent=false,registered=false,hostedLabRoot=null}={}) {
  const root=hostedLabRoot??mkdtempSync(join(realpathSync.native(tmpdir()),'dwa-state-proof-'));
  const cleanup=()=>{if(hostedLabRoot===null)rmSync(root,{recursive:true,force:true});};
  let asyncCleanup=false;
  try {
    let parent=root;
    if(aliasedParent){
      const actual=join(root,'actual'),alias=join(root,'alias');
      mkdirSync(actual);symlinkSync(actual,alias,process.platform==='win32'?'junction':'dir');parent=alias;
    }
    const source=join(parent,'source'), evidence=consumer?join(source,'.design-with-ai'):join(root,'evidence');
    mkdirSync(source); mkdirSync(evidence);
    let trust=null;
    function git(...args){
      const p=spawnSync('git',['-C',source,'-c','user.name=DWA Fixture','-c','user.email=dwa-fixture@example.invalid','-c','commit.gpgsign=false',...args],{encoding:'utf8',windowsHide:true,timeout:15000});
      assert.equal(p.status,0,p.stderr||String(p.error));return p.stdout.trim();
    }
    function commit(){git('add','-A');git('commit','--no-verify','--no-gpg-sign','-m','synthetic fixture');return git('rev-parse','HEAD');}
    if(consumer){
      git('init','--template=');
      const collector=generateKeyPairSync('ed25519'), reviewer=generateKeyPairSync('ed25519');
      const policy={projectId:registered?'github:123':'fixture-only',collectorPublicKey:collector.publicKey.export({type:'spki',format:'pem'}),reviewerPublicKey:reviewer.publicKey.export({type:'spki',format:'pem'})};
      const registration=registered?draftRegistration({repositoryId:'123',repository:'fixture/product',collector:{actorRef:'collector-operator',publicKey:policy.collectorPublicKey},reviewer:{actorRef:'reviewer-operator',publicKey:policy.reviewerPublicKey}}):null;
      writeFileSync(join(source,'.gitignore'),'/.design-with-ai/*\n!/.design-with-ai/consumer-policy.json\n');
      const bytes=Buffer.from(registration?.policyText??JSON.stringify({schemaVersion:1,nonvisualPaths:[],structuralAuthority:policy}));
      writeFileSync(join(evidence,'consumer-policy.json'),bytes);
      trust={collector,reviewer,policy,policySha256:sha(bytes),registration:registration?.registration};
    }
    writeFileSync(join(source,'app.js'),'export const ui = 1;');
    writeFileSync(join(source,'board.glb'),'asset-one');
    if(consumer)trust.base=commit();
    const beforeDigest=snapshotRootedSource(source).sha256;
    writeFileSync(join(source,'app.js'),'export const ui = 2;');
    if(consumer)trust.head=commit();
    const current=snapshotRootedSource(source).sha256;
    const record=JSON.parse(readFileSync(new URL('../presets/structural-design-decision.example.json',import.meta.url),'utf8'));
    const s=record.packet.structuralEvidence;
    const file=(path,bytes)=>{writeFileSync(join(evidence,path),bytes);return {path,sha256:sha(bytes)};};
    const baseline=file('before-inspection.json',Buffer.from('{"synthetic":true}'));
    s.baseline={sourceDigest:beforeDigest,evidenceHash:baseline.sha256,evidenceRef:baseline.path};
    s.riskInput.baseline.evidenceRef=baseline.path;
    s.inventory.sourceDigest=beforeDigest;
    for (const [i,d] of record.packet.directions.entries()) {
      d.comparison.evidence=s.stateMatrix.map((row,j)=>{
        const artifact=file('concept-'+i+'-'+row.id+'.png',png(64,48,70+i*10+j));
        return {ref:artifact.path,sha256:artifact.sha256,stateId:row.id};
      });
    }
    const captures=[];
    for(const [i,row] of s.stateMatrix.entries()) {
      row.captureContext={width:64,height:48,pixelRatio:1,platform:'web',theme:'dark',locale:'de-DE',role:'player',input:'keyboard',motion:'normal',dataKey:'fixture-1'};
      row.transition=false;
      for(const [j,phase] of ['BEFORE','FINAL'].entries()) {
        const image=file(row.id+'-'+phase+'.png',png(64,48,i*10+j+1));
        if(phase==='BEFORE')row.conceptBefore=image;
        const metadata={stateId:row.id,phase,surfaceId:row.surfaceId,state:row.state,viewport:row.viewport,
          context:row.captureContext,sourceDigest:phase==='BEFORE'?beforeDigest:current,
          command:'synthetic test fixture',environment:'node fixture',assertion:'declared state observed',result:'PASS'};
        const runtime=file(row.id+'-'+phase+'.json',Buffer.from(JSON.stringify(metadata)));
        captures.push({...metadata,image,runtime,transitionFrames:[]});
      }
    }
    s.sceneScans=syntheticSceneScans(record.packet,file);
    syntheticSceneContexts(record.packet,file,seed=>png(64,48,seed));
    record.decision.checkpointHash=hashArtifact(record.packet);
    record.decision.briefHash=hashArtifact(record.packet.brief);
    Object.assign(record.preEditCheckpoint,{checkpointHash:hashArtifact(record.packet),decisionHash:hashArtifact(record.decision),baselineHash:hashArtifact(s.baseline),sourceDigest:beforeDigest});
    record.preEditCheckpoint.conceptReview=syntheticConceptReview(record.packet,record.decision,hashArtifact(record.packet));
    const bundle={schemaVersion:1,decisionRecord:record,captures};
    const receipt=join(evidence,'receipt.json'), proof=join(evidence,'proof.json');
    const data={schemaVersion:2,iterationVerdict:'PARTIAL',verdictReason:'Independent review not available',gates:{render:'PASS',functional:'PASS',experience:'NOT_VERIFIED'},scope:[{route:'draw',task:'Review draw',coverage:'INSPECTED',semantics:{applicable:false,reason:'Synthetic fixture'}}],findings:[{id:'D1',route:'draw',symptom:'Existing draw controls',acceptance:'Clear controls',decision:'KEEP',disposition:'KEEP_JUSTIFIED',justification:'Retained in synthetic fixture',after:{ref:'ready-FINAL.png'}}],openCarryover:[]};
    function save(){const bytes=Buffer.from(JSON.stringify(bundle));writeFileSync(join(evidence,'bundle.json'),bytes);data.stateEvidence={path:'bundle.json',sha256:sha(bytes)};writeFileSync(receipt,JSON.stringify(data));}
    save();
    const result=fn({root,source,evidence,receipt,proof,data,bundle,save,current,file,trust,git,options:{receipt,proof,sourceRoot:source,workspaceCwd:source}});
    if(result&&typeof result.then==='function'){asyncCleanup=true;return Promise.resolve(result).finally(cleanup);}
    return result;
  } finally {if(!asyncCleanup)cleanup();}
}
const inspect=f=>inspectStateEvidence(f.receipt,f.data,f.current);
test('state matrix binds actual before and final PNG bytes and source identities',()=>fixture(f=>{
  const r=inspect(f); assert.equal(r.valid,true,r.problems.join('; ')); assert.equal(r.status,'MATCHED'); assert.ok(r.files.length>=11);
}));
test('missing state, wrong viewport, stale source and duplicate placeholder are rejected',()=>{
  for(const mutate of [
    f=>f.bundle.captures.pop(),
    f=>{f.bundle.captures[0].viewport='wrong';},
    f=>{f.bundle.captures[1].sourceDigest='f'.repeat(64);},
    f=>{f.bundle.captures[2].image=f.bundle.captures[0].image;}
  ]) fixture(f=>{mutate(f);f.save();assert.equal(inspect(f).valid,false);});
});
test('bad PNG dimensions, truncated PNG, missing or tampered runtime and path traversal fail',()=>{
  for(const mutate of [
    f=>{f.bundle.captures[0].image=f.file('wrong.png',png(65,48,44));},
    f=>{f.bundle.captures[0].image=f.file('bad.png',png(64,48,4).subarray(0,40));},
    f=>{writeFileSync(join(f.evidence,f.bundle.captures[0].runtime.path),'tampered');},
    f=>{f.bundle.captures[0].image.path='../source/app.js';},
    f=>{rmSync(join(f.evidence,f.bundle.captures[0].image.path));}
  ]) fixture(f=>{mutate(f);f.save();assert.equal(inspect(f).valid,false);});
});
test('transition cannot be accepted from endpoint only',()=>fixture(f=>{
  f.bundle.decisionRecord.packet.structuralEvidence.stateMatrix[0].transition=true;
  const r=f.bundle.decisionRecord;
  r.decision.checkpointHash=hashArtifact(r.packet);
  r.preEditCheckpoint.checkpointHash=hashArtifact(r.packet);
  r.preEditCheckpoint.decisionHash=hashArtifact(r.decision);
  r.preEditCheckpoint.conceptReview=syntheticConceptReview(r.packet,r.decision,hashArtifact(r.packet));
  f.save();assert.match(inspect(f).problems.join('; '),/transition/i);
}));
test('v2 valid PARTIAL proof rechecks artifact bytes and rejects changed binary asset',()=>fixture(f=>{
  const ran=runGate(f.options);assert.equal(ran.exitCode,0,JSON.stringify(ran.proof.result));assert.equal(ran.proof.schemaVersion,3);
  const check=()=>checkProof({...f.options,checkProof:f.proof});
  assert.equal(check().valid,true,check().issues.join('; '));assert.equal(check().completionEligible,false);
  writeFileSync(join(f.source,'board.glb'),'asset-two');
  assert.equal(check().valid,false);
}));
test('new structural COMPLETE is blocked until independent review and required evidence exist',()=>fixture(f=>{
  f.data.iterationVerdict='COMPLETE';f.data.gates.experience='PASS';f.save();
  const r=runGate(f.options);assert.notEqual(r.exitCode,0);assert.equal(checkProof({...f.options,checkProof:f.proof}).completionEligible,false);
}));
test('state artifact changes invalidate proof even without manifest changes',()=>fixture(f=>{
  assert.equal(runGate(f.options).exitCode,0);
  writeFileSync(join(f.evidence,f.bundle.captures[0].image.path),png(64,48,95));
  assert.equal(checkProof({...f.options,checkProof:f.proof}).valid,false);
}));
test('legacy proof version cannot satisfy a structural receipt',()=>fixture(f=>{
  assert.equal(runGate(f.options).exitCode,0);
  const proof=JSON.parse(readFileSync(f.proof,'utf8'));proof.schemaVersion=1;delete proof.stateEvidence;
  writeFileSync(f.proof,JSON.stringify(proof));
  assert.equal(checkProof({...f.options,checkProof:f.proof}).valid,false);
}));
test('missing state evidence cannot accompany a new render PASS',()=>fixture(f=>{
  delete f.data.stateEvidence;writeFileSync(f.receipt,JSON.stringify(f.data));
  assert.notEqual(runGate(f.options).exitCode,0);
}));

function rebind(f) {
  const r=f.bundle.decisionRecord;
  r.decision.checkpointHash=hashArtifact(r.packet);
  r.decision.briefHash=hashArtifact(r.packet.brief);
  Object.assign(r.preEditCheckpoint,{checkpointHash:hashArtifact(r.packet),decisionHash:hashArtifact(r.decision),baselineHash:hashArtifact(r.packet.structuralEvidence.baseline)});
  r.preEditCheckpoint.conceptReview=syntheticConceptReview(r.packet,r.decision,hashArtifact(r.packet));
  f.save();
}
test('distinct transition frames can meet matrix coverage without approving the motion',()=>fixture(f=>{
  f.bundle.decisionRecord.packet.structuralEvidence.stateMatrix[0].transition=true;
  for(const [i,c] of f.bundle.captures.filter(c=>c.stateId==='ready').entries()) {
    c.transitionFrames=[{...f.file('frame-'+i+'-1.png',png(64,48,100+i*2)),offsetMs:0},{...f.file('frame-'+i+'-2.png',png(64,48,101+i*2)),offsetMs:150}];
  }
  rebind(f);assert.equal(inspect(f).valid,true,inspect(f).problems.join('; '));
}));
test('matching source and manifest cannot excuse mismatched runtime state',()=>fixture(f=>{
  const c=f.bundle.captures[0];
  const r=JSON.parse(readFileSync(join(f.evidence,c.runtime.path),'utf8'));r.state='different';
  c.runtime=f.file(c.runtime.path,Buffer.from(JSON.stringify(r)));f.save();
  assert.match(inspect(f).problems.join('; '),/runtime record does not match/);
}));
test('forged completion fields in an otherwise valid proof cannot upgrade PARTIAL',()=>fixture(f=>{
  assert.equal(runGate(f.options).exitCode,0);
  const proof=JSON.parse(readFileSync(f.proof,'utf8'));proof.result.verdict='COMPLETE';
  writeFileSync(f.proof,JSON.stringify(proof));
  const checked=checkProof({...f.options,checkProof:f.proof});
  assert.equal(checked.valid,false);assert.equal(checked.completionEligible,false);
}));
test('a declared evidence-free incomplete receipt remains honest PARTIAL',()=>fixture(f=>{
  delete f.data.stateEvidence;f.data.gates.render='NOT_VERIFIED';writeFileSync(f.receipt,JSON.stringify(f.data));
  assert.equal(runGate(f.options).exitCode,0);
  assert.equal(checkProof({...f.options,checkProof:f.proof}).completionEligible,false);
}));
test('legacy receipt cannot carry new structural claims',()=>fixture(f=>{
  f.data.schemaVersion=1;f.save();assert.notEqual(runGate(f.options).exitCode,0);
}));
test('symlinked artifact parent cannot escape evidence root', t=>fixture(f=>{
  const outside=join(f.root,'outside');mkdirSync(outside);
  const c=f.bundle.captures[0], bytes=readFileSync(join(f.evidence,c.image.path));
  writeFileSync(join(outside,'copy.png'),bytes);
  try {symlinkSync(outside,join(f.evidence,'linked'),'junction');}
  catch(error) {if(['EPERM','EACCES','ENOSYS'].includes(error.code)){t.skip('symlink capability unavailable');return;}throw error;}
  c.image={path:'linked/copy.png',sha256:sha(bytes)};f.save();
  assert.equal(inspect(f).valid,false);
}));
test('actual Chrome fixture captures are accepted by the same state and proof validators', {skip: !process.env.DWA_TEST_PLAYWRIGHT_ROOT},()=>fixture(f=>{
  const program=join(f.root,'browser-fixture.mjs');
  writeFileSync(program, [
    "import { pathToFileURL } from 'node:url';",
    "import { resolve,join } from 'node:path';",
    "import { readFileSync,writeFileSync } from 'node:fs';",
    "const {chromium}=await import(pathToFileURL(resolve(process.env.DWA_TEST_PLAYWRIGHT_ROOT,'index.mjs')).href);",
    "const rows=JSON.parse(readFileSync(process.argv[2],'utf8'));",
    "const browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'}),headless:true});",
    "try { for (const [i,row] of rows.entries()) {",
    "const page=await browser.newPage({viewport:{width:640,height:480},deviceScaleFactor:1,locale:'de-DE',colorScheme:'dark'});",
    "try { await page.setContent('<!doctype html><html lang=\"de\"><body style=\"margin:0;background:#152034;color:white;font:24px Arial\"><main data-state=\"'+row.state+'\"><h1>'+row.state+'</h1><p>'+row.phase+'</p><button>Auswahl</button></main></body></html>');",
    "if(await page.locator('[data-state=\"'+row.state+'\"]').count()!==1) throw Error('state not observed');",
    "await page.screenshot({path:join(process.argv[3],'browser-'+i+'.png'),fullPage:false});",
    "} finally { await page.close(); }",
    "} } finally { await browser.close(); }"
  ].join('\n'));
  const record=f.bundle.decisionRecord;
  const concepts=record.packet.directions.flatMap(d=>d.comparison.evidence.map(e=>({state:e.stateId,phase:'CONCEPT '+d.id,artifact:e})));
  const input=join(f.root,'browser-rows.json');writeFileSync(input,JSON.stringify([...f.bundle.captures,...concepts]));
  const ran=spawnSync(process.execPath,[program,input,f.evidence],{encoding:'utf8',timeout:45000,windowsHide:true});
  assert.equal(ran.status,0,ran.stderr||String(ran.error));
  for(const row of f.bundle.decisionRecord.packet.structuralEvidence.stateMatrix) {
    row.captureContext.width=640;row.captureContext.height=480;
  }
  for(const [i,c] of f.bundle.captures.entries()) {
    c.context={...c.context,width:640,height:480};
    c.command='Chrome isolated renderer fixture';c.environment='Playwright Chrome headless';c.assertion='fixture state marker observed';
    const name='browser-'+i+'.png';c.image={path:name,sha256:sha(readFileSync(join(f.evidence,name)))};
    const metadata={};for(const k of ['stateId','phase','surfaceId','state','viewport','context','sourceDigest','command','environment','assertion','result']) metadata[k]=c[k];
    c.runtime=f.file(c.runtime.path,Buffer.from(JSON.stringify(metadata)));
    if(c.phase==='BEFORE')record.packet.structuralEvidence.stateMatrix.find(r=>r.id===c.stateId).conceptBefore=c.image;
  }
  for(const [i,c] of concepts.entries()){
    const name='browser-'+(f.bundle.captures.length+i)+'.png';
    c.artifact.ref=name;c.artifact.sha256=sha(readFileSync(join(f.evidence,name)));
  }
  rebind(f);
  assert.equal(inspect(f).valid,true,inspect(f).problems.join('; '));
  assert.equal(runGate(f.options).exitCode,0);
  assert.equal(checkProof({...f.options,checkProof:f.proof}).completionEligible,false);
}));

test('re-encoded identical pixels cannot count as a second state',()=>fixture(f=>{
  const c=f.bundle.captures[0], target=f.bundle.captures[2];
  const bytes=readFileSync(join(f.evidence,c.image.path));
  // Insert a harmless ancillary chunk; the file hash changes but pixels do not.
  const altered=Buffer.concat([bytes.subarray(0,bytes.length-12),chunk('tEXt',Buffer.from('Comment\0re-encoded')),bytes.subarray(bytes.length-12)]);
  target.image=f.file('reencoded.png',altered);
  f.bundle.decisionRecord.packet.structuralEvidence.stateMatrix.find(r=>r.id===target.stateId).conceptBefore=target.image;
  rebind(f);
  assert.match(inspect(f).problems.join('; '),/duplicate screenshot/);
}));
test('new surface requires explicit adjacent baseline rather than a fabricated incumbent',()=>fixture(f=>{
  const packet=f.bundle.decisionRecord.packet;
  packet.workflowRoute='build-product-surface';packet.profile='standard';
  const risk=packet.structuralEvidence.riskInput;
  risk.baseline.status='NOT_EXISTING';risk.baseline.composition='UNKNOWN';
  risk.observations.push({kind:'NEW_SURFACE',evidenceRef:'scope:v1'});
  rebind(f);assert.match(inspect(f).problems.join('; '),/baseline kind mismatch/);
  for(const c of f.bundle.captures.filter(c=>c.phase==='BEFORE')) {
    c.baselineKind='ADJACENT';c.assertion='Incumbent neighboring surface observed; requested surface absent';
    const metadata=JSON.parse(readFileSync(join(f.evidence,c.runtime.path),'utf8'));
    c.runtime=f.file(c.runtime.path,Buffer.from(JSON.stringify({...metadata,baselineKind:c.baselineKind,assertion:c.assertion})));
  }
  f.save();assert.equal(inspect(f).valid,true,inspect(f).problems.join('; '));
}));

function attachReview(f,negative=false,request=buildExperienceReviewRequest(f.bundle,f.current)) {
  const review={schemaVersion:1,rubricVersion:RUBRIC_VERSION,requestHash:hashArtifact(request),
    reviewer:{kind:'AGENT',runId:'shadow-fixture',implementerRunId:'author-fixture',channelRef:'test:critic',mode:'SHADOW',context:'FRESH_SAME_MODEL'},
    inspection:{visualInput:'ACTUAL_IMAGES',order:'RENDERS_THEN_RATIONALE',readOnly:true},
    stateReviews:request.states.map(s=>({stateId:s.id,artifactRefs:s.artifactRefs,dimensions:{
      FUNCTIONAL_QUALITY:{verdict:'PASS',reason:'Synthetic assertion'},
      VISUAL_DIRECTION_FIT:{verdict:negative && s.id==='result'?'REVISE':'PASS',reason:'Synthetic assessment'}},
      lenses:LENSES.map(lens=>({lens,assessment:'INSPECTED',reason:'Synthetic contract test, not visual inspection'}))})),
    conceptReviews:request.concepts.map(c=>({directionId:c.id,artifactRefs:c.artifactRefs,assessment:'Synthetic comparison',verdict:'PASS'})),
    findings:negative?[{id:'D2',stateId:'result',dimension:'VISUAL_DIRECTION_FIT',lens:'HIERARCHY',severity:'HIGH',region:'center',symptom:'Wheel dominates result',impact:'Result hard to identify',acceptance:'Winner visually dominant',nextStep:'Review composition',evidenceRef:'result-FINAL.png'}]:[]};
  f.bundle.experienceReview=f.file('review.json',Buffer.from(JSON.stringify(review)));
  if(negative) f.data.gates.experience='REVISE';
  f.save();
  return review;
}
test('review proof binds exact current subject and actual review file but not independent authority',()=>fixture(f=>{
  attachReview(f);
  assert.equal(runGate(f.options).exitCode,0);
  const checked=checkProof({...f.options,checkProof:f.proof});
  assert.equal(checked.valid,true,checked.issues.join('; '));
  assert.equal(checked.experienceReview.verdict,'PASS');
  assert.equal(checked.experienceReview.authority,'UNVERIFIED');
  assert.equal(checked.completionEligible,false);
  writeFileSync(join(f.evidence,'review.json'),'{}');
  assert.equal(checkProof({...f.options,checkProof:f.proof}).valid,false);
}));
test('review cannot survive revised capture bytes or changed subject',()=>fixture(f=>{
  attachReview(f);
  const c=f.bundle.captures.find(c=>c.phase==='FINAL');c.image=f.file(c.image.path,png(64,48,95));f.save();
  assert.match(inspect(f).problems.join('; '),/REVIEW_STALE/);
}));
test('shadow finding cannot be omitted, closed, downgraded or hidden behind unverified verdict',()=>fixture(f=>{
  attachReview(f,true);
  assert.match(inspect(f).problems.join('; '),/REVIEW_FINDING_UNACCOUNTED/);
  const issue={id:'D2',route:'draw',kind:'VISUAL',priority:'HIGH',symptom:'Wheel dominates result',acceptance:'Winner visually dominant',decision:'VERIFY',disposition:'UNVERIFIED',reason:'Shadow lead needs real inspection',evidenceRef:'result-FINAL.png'};
  f.data.findings.push(issue);f.data.openCarryover.push(issue.id);f.save();
  assert.equal(inspect(f).valid,true,inspect(f).problems.join('; '));
  assert.notEqual(runGate(f.options).exitCode,0); // required durable ledger absent
  issue.priority='LOW';f.save();assert.equal(inspect(f).valid,false);
  issue.priority='HIGH';issue.disposition='RESOLVED';f.save();assert.equal(inspect(f).valid,false);
  issue.disposition='UNVERIFIED';f.data.gates.experience='NOT_VERIFIED';f.save();assert.equal(inspect(f).valid,false);
}));
test('current shadow lead is persisted by the existing ledger and verified before repair',()=>fixture(f=>{
  const ledger=join(f.evidence,'ledger.json'),baseline=join(f.evidence,'prior.json');
  initializeLedger(ledger);
  const prior=makeLedgerBaseline(readLedger(ledger),{scope:['draw'],runId:'review-fixture'});
  writeFileSync(baseline,JSON.stringify(prior));
  attachReview(f,true);
  Object.assign(f.data.findings[0],{kind:'VISUAL',priority:'LOW',evidenceRef:'ready-FINAL.png'});
  f.data.changeSummary={kind:'NO_CHANGE',rationale:'Verify shadow lead before further edits',addressedFindingIds:[]};
  f.data.findings.push({id:'D2',route:'draw',kind:'VISUAL',priority:'HIGH',symptom:'Wheel dominates result',acceptance:'Winner visually dominant',decision:'VERIFY',disposition:'UNVERIFIED',reason:'Shadow lead needs real inspection',evidenceRef:'result-FINAL.png'});
  f.data.openCarryover.push('D2');f.save();
  syncLedger(ledger,prior,f.data);
  const options={...f.options,baseline,ledger};
  const ran=runGate(options);assert.equal(ran.exitCode,0,JSON.stringify(ran.proof.result));
  const checked=checkProof({...options,checkProof:f.proof});
  assert.equal(checked.valid,true,checked.issues.join('; '));
  assert.equal(checked.experienceReview.verdict,'REVISE');
  assert.equal(checked.completionEligible,false);
  assert.equal(decideRepairLoop(f.data,prior,{checkedProof:checked}).action,'VERIFY_CURRENT');
  f.data.currentVisualObservations=[{findingId:'D2',observed:true,evidenceRef:'result-FINAL.png'}];
  assert.equal(decideRepairLoop(f.data,prior,{checkedProof:checked}).action,'REPAIR_SOURCE');
}));
test('matched render coverage with missing review requests acceptance instead of repeating proof',()=>fixture(f=>{
  assert.equal(runGate(f.options).exitCode,0);
  const checked=checkProof({...f.options,checkProof:f.proof});
  const prior={intent:'IMPROVE',findings:[]};
  const next=decideRepairLoop(f.data,prior,{checkedProof:checked});
  assert.equal(next.action,'VERIFY_ACCEPTANCE');
  const blocked=decideRepairLoop(f.data,prior,{checkedProof:checked,attempts:[{action:'VERIFY_ACCEPTANCE',target:'ACCEPTANCE:FINAL',result:'BLOCKED',blocker:'Independent reviewer unavailable',nextStep:'Request owner review',evidenceRef:'runner-log'}]});
  assert.equal(blocked.outcome,'STOP_BLOCKED');
}));

function prepareAuthorityFixture(f,changeFinal=()=>{}){
  const review=attachReview(f);
  review.reviewer.kind='HUMAN';review.reviewer.mode='HUMAN_REVIEW';review.reviewer.context='HUMAN';
  f.bundle.experienceReview=f.file('review.json',Buffer.from(JSON.stringify(review)));
  f.bundle.productTestEvidence=f.file('product-tests.json',Buffer.from(JSON.stringify({sourceDigest:f.current,command:'synthetic fixture only',environment:'node',exitCode:0,result:'PASS',checks:['FUNCTIONAL','ACCESSIBILITY','PERFORMANCE'].map(kind=>({kind,result:'PASS',evidence:'synthetic assertion, not actual qualification'}))})));
  const ledger=join(f.evidence,'findings-ledger.json'),baseline=join(f.evidence,'prior.json');
  initializeLedger(ledger);
  const prior=makeLedgerBaseline(readLedger(ledger),{scope:['draw'],runId:'authority-fixture'});
  writeFileSync(baseline,JSON.stringify(prior));
  Object.assign(f.data.findings[0],{kind:'VISUAL',priority:'LOW',evidenceRef:'ready-FINAL.png'});
  f.data.changeSummary={kind:'NO_CHANGE',rationale:'Synthetic contract fixture',addressedFindingIds:[]};
  f.save();
  syncLedger(ledger,prior,f.data);
  f.data.iterationVerdict='COMPLETE';f.data.gates.experience='PASS';delete f.data.verdictReason;changeFinal(f.data);f.save();
  const state=inspect(f);
  assert.equal(state.valid,true,state.problems.join('; '));
  const inputs={receiptSha256:sha(readFileSync(f.receipt)),baselineSha256:sha(readFileSync(baseline)),ledgerSha256:sha(readFileSync(ledger)),renderEvidenceSha256:null,renderScreens:null};
  const context={base:f.trust.base,head:f.trust.head,policySha256:f.trust.policySha256,policy:f.trust.policy};
  const subjects=structuralAuthoritySubjects(context,inputs,state);
  const now=Date.now();
  function envelope(subject,key,offset){
    const payload={...subject,issuedAt:new Date(now-offset).toISOString(),expiresAt:new Date(now+3600000).toISOString()};
    return {payload,signature:sign(null,Buffer.from(canonicalStringify(payload)),key).toString('base64')};
  }
  const preEdit=envelope(subjects.preEdit,f.trust.collector.privateKey,60000);
  const runtime=envelope({...subjects.final,kind:'FINAL_RUNTIME',preEditAttestationHash:hashArtifact(preEdit),assertions:{actualProductTests:true,sourceAndRenderOrigin:true,completeScope:true,functionalQuality:true,accessibility:true,performance:true}},f.trust.collector.privateKey,30000);
  const experience=envelope({...subjects.final,kind:'FINAL_EXPERIENCE',runtimeAttestationHash:hashArtifact(runtime),assertions:{independentHumanReviewer:true,actualImages:true,readOnlyReview:true,functionalQuality:true,visualDirectionFit:true,selectedConcept:true}},f.trust.reviewer.privateKey,10000);
  context.attestations={preEdit,runtime,experience};
  const authority=join(f.evidence,'authority.json');
  writeFileSync(authority,JSON.stringify(context.attestations));
  const proofOptions={receipt:f.receipt,baseline,ledger,proof:f.proof,renderEvidence:null,authority};
  return {context,inputs,state,proofOptions,options:{...f.options,baseline,ledger,authorityContext:context,requireStructural:true}};
}
test('ordinary local structural completion needs evidence and a separate review, not enrolled signers',()=>fixture(f=>{
 const ledger=join(f.evidence,'findings-ledger.json'),baseline=join(f.evidence,'prior.json');
 initializeLedger(ledger);
 const frozen=makeLedgerBaseline(readLedger(ledger),{scope:['draw'],runId:'local-review-fixture'});
 const record=f.bundle.decisionRecord;
 record.packet.structuralEvidence.findingsBaseline=f.file('prior.json',Buffer.from(JSON.stringify(frozen)));
 rebind(f);
 record.preEditCheckpoint.conceptReview=syntheticConceptReview(record.packet,record.decision,record.decision.checkpointHash);
 Object.assign(f.data.findings[0],{kind:'VISUAL',priority:'LOW',evidenceRef:'ready-FINAL.png'});
 f.data.changeSummary={kind:'NO_CHANGE',rationale:'Synthetic fixture only',addressedFindingIds:[]};
 const review=attachReview(f);
 syncLedger(ledger,frozen,f.data);
 f.data.iterationVerdict='COMPLETE';f.data.gates.experience='PASS';delete f.data.verdictReason;
 f.bundle.productTestEvidence=f.file('product-tests.json',Buffer.from(JSON.stringify({sourceDigest:f.current,command:'synthetic fixture only',environment:'node fixture',exitCode:0,result:'PASS',checks:['FUNCTIONAL','ACCESSIBILITY','PERFORMANCE'].map(kind=>({kind,result:'PASS',evidence:'synthetic assertion only'}))})));
 const opts={...f.options,baseline,ledger,requireStructural:true};
 const failed=(name)=>{f.save();const proof=join(f.evidence,name+'.json');const ran=runGate({...opts,proof});assert.notEqual(ran.exitCode,0,JSON.stringify(ran.proof.result));};
 failed('shadow-cannot-complete');
 review.reviewer.mode='INDEPENDENT_REVIEW';
 f.bundle.experienceReview=f.file('review.json',Buffer.from(JSON.stringify(review)));
 const product=f.bundle.productTestEvidence;delete f.bundle.productTestEvidence;
 failed('missing-product-evidence');
 f.bundle.productTestEvidence=product;
 f.data.gates.functional='NOT_VERIFIED';failed('functional-failure');f.data.gates.functional='PASS';
 f.save();
 const ran=runGate(opts);assert.equal(ran.exitCode,0,JSON.stringify(ran.proof.result));
 const checked=checkProof({...opts,checkProof:f.proof});
 assert.equal(checked.valid,true,JSON.stringify(checked));assert.equal(checked.completionEligible,true);
 const qa={target:f.source,receipt:f.receipt,baseline,ledger,proof:f.proof};
 const hosted=verifyHostedDotQa(qa);
 assert.equal(hosted.qaStatus,'LOCAL_QA_COMPLETE',JSON.stringify(hosted));
 assert.equal(hosted.hostMutationAuthority,'NOT_ESTABLISHED');
 assert.equal(hosted.nativeCodexStop,'NOT_VERIFIED');
 assert.equal(hosted.protectedAcceptance,'NOT_VERIFIED');
 assert.equal(verifyHostedDotQa({...qa,hostGrant:{status:'ALLOWED'}}).qaStatus,'NOT_VERIFIED');
 assert.equal(verifyHostedDotQa({...qa,ledger:baseline}).qaStatus,'NOT_VERIFIED');
 assert.equal(verifyHostedDotQa({...qa,target:f.evidence}).qaStatus,'NOT_VERIFIED');
 assert.equal(verifyHostedDotQa({...qa,proof:baseline}).qaStatus,'NOT_VERIFIED');
 assert.equal(checked.acceptanceMode,'LOCAL');assert.equal(checked.protectedAcceptance,'NOT_VERIFIED');assert.equal(checked.preEditAuthority,'UNVERIFIED');
 assert.equal(checked.experienceReview.authority,'UNVERIFIED');
 const r=evaluateConsumerGate({repo:f.source,base:f.trust.base,head:f.trust.head,proofOptions:{receipt:f.receipt,baseline,ledger,proof:f.proof,renderEvidence:null}});
 assert.equal(r.success,false,JSON.stringify(r));
 writeFileSync(join(f.source,'app.js'),'export const ui = 9;');
 assert.equal(verifyHostedDotQa(qa).qaStatus,'NOT_VERIFIED');
 assert.equal(checkProof({...opts,checkProof:f.proof}).completionEligible,false);
},{consumer:true}));

test('base-enrolled independent signed authority permits a synthetic structural COMPLETE through the existing gate',()=>fixture(f=>{
  const a=prepareAuthorityFixture(f);
  assert.equal(verifyStructuralAuthority(a.context,a.inputs,a.state).valid,true);
  const args={repo:f.source,base:f.trust.base,head:f.trust.head,projectId:f.trust.policy.projectId,proofOptions:a.proofOptions};
  const r=evaluateConsumerGate({...args,createProof:true});
  assert.equal(r.success,true,JSON.stringify(r));
  assert.equal(r.verdict,'COMPLETE');assert.equal(r.proofStatus.preEditAuthority,'VERIFIED_BY_PINNED_SIGNERS');assert.equal(r.proofStatus.experienceReview.authority,'VERIFIED_BY_PINNED_SIGNERS');
  assert.equal(evaluateConsumerGate(args).success,true);
  assert.equal(checkProof({...a.options,authorityContext:null,checkProof:f.proof}).completionEligible,false);
  assert.equal(evaluateConsumerGate({...args,projectId:'wrong'}).success,false);
  writeFileSync(join(f.source,'app.js'),'export const ui = 9;');
  assert.equal(evaluateConsumerGate(args).success,false);
},{consumer:true}));
test('independent signatures are required, subject-bound, role-separated, ordered and time-bounded',()=>fixture(f=>{
  const a=prepareAuthorityFixture(f);
  const check=(c=a.context,i=a.inputs,s=a.state,opts={})=>verifyStructuralAuthority(c,i,s,opts).valid;
  assert.equal(check(),true);
  assert.equal(check({...a.context,head:'f'.repeat(40)}),false);
  assert.equal(check({...a.context,policy:{...a.context.policy,reviewerPublicKey:a.context.policy.collectorPublicKey}}),false);
  assert.equal(check({...a.context,policy:{...a.context.policy,reviewerPublicKey:a.context.policy.reviewerPublicKey+'extra data'}}),false);
  assert.equal(check({...a.context,attestations:{...a.context.attestations,experience:a.context.attestations.runtime}}),false);
  assert.equal(check(a.context,{...a.inputs,receiptSha256:'d'.repeat(64)}),false);
  assert.equal(check(a.context,a.inputs,{...a.state,experienceReview:{...a.state.experienceReview,mode:'SHADOW'}}),false);
  assert.equal(check(a.context,a.inputs,a.state,{now:Date.now()+86400000}),false);
  const bad=structuredClone(a.context);bad.attestations.experience.payload.assertions.visualDirectionFit=false;
  assert.equal(check(bad),false);
},{consumer:true}));
test('a candidate-provided replacement authority policy cannot satisfy protected acceptance',()=>fixture(f=>{
  const a=prepareAuthorityFixture(f);
  const fake=generateKeyPairSync('ed25519');
  const raw={schemaVersion:1,nonvisualPaths:[],structuralAuthority:{...f.trust.policy,reviewerPublicKey:fake.publicKey.export({type:'spki',format:'pem'})}};
  writeFileSync(join(f.evidence,'consumer-policy.json'),JSON.stringify(raw));
  f.git('add','-f','.design-with-ai/consumer-policy.json');f.git('commit','--no-verify','--no-gpg-sign','-m','candidate policy replacement');
  const r=evaluateConsumerGate({repo:f.source,base:f.trust.base,head:f.git('rev-parse','HEAD'),projectId:f.trust.policy.projectId,proofOptions:a.proofOptions,createProof:true});
  assert.equal(r.success,false);
},{consumer:true}));

test('valid signatures cannot waive failed functional checks in the actual receipt validator',()=>fixture(f=>{
  const a=prepareAuthorityFixture(f,data=>{data.gates.functional='NOT_VERIFIED'});
  assert.equal(verifyStructuralAuthority(a.context,a.inputs,a.state).valid,true);
  const r=evaluateConsumerGate({repo:f.source,base:f.trust.base,head:f.trust.head,projectId:f.trust.policy.projectId,proofOptions:a.proofOptions,createProof:true});
  assert.equal(r.success,false,JSON.stringify(r));assert.equal(r.verdict,'NOT_VERIFIED');
  assert.match(JSON.stringify(r.proofStatus),/COMPLETE requires passing functional/);
},{consumer:true}));
test('a mechanically valid PARTIAL with exit zero cannot pass the protected check',()=>fixture(f=>{
  const a=prepareAuthorityFixture(f);
  f.data.iterationVerdict='PARTIAL';f.data.gates.experience='NOT_VERIFIED';f.data.verdictReason='Authentication not established';f.save();
  const opts={...a.options,authorityContext:null};
  assert.equal(runGate(opts).exitCode,0);
  const {authority,...proofOptions}=a.proofOptions;
  const r=evaluateConsumerGate({repo:f.source,base:f.trust.base,head:f.trust.head,proofOptions});
  assert.equal(r.success,false);assert.equal(r.proofStatus.valid,true,JSON.stringify(r));assert.equal(r.proofStatus.verdict,'PARTIAL');
},{consumer:true}));

test('hashed text masquerading as PNG, mismatched viewport and duplicate pixels cannot pass the pre-edit image check',()=>fixture(f=>{
  const record=f.bundle.decisionRecord,packet=record.packet;
  const good=verifyConceptFiles(packet,'HIGH',f.evidence);
  assert.equal(good.status,'BYTES_MATCHED');
  assert.equal(good.images,4);assert.equal(good.baselineImages,2);
  const a=packet.directions[0].comparison.evidence[0];
  const original={...a};
  const text=f.file('fake.png',Buffer.from('This is a concept, not a render.'));
  Object.assign(a,{ref:text.path,sha256:text.sha256});
  assert.throws(()=>verifyConceptFiles(packet,'HIGH',f.evidence),/PNG/);
  const wrong=f.file('wrong-concept.png',png(65,48,18));
  Object.assign(a,{ref:wrong.path,sha256:wrong.sha256});
  assert.throws(()=>verifyConceptFiles(packet,'HIGH',f.evidence),/CONCEPT_VIEWPORT_MISMATCH/);
  Object.assign(a,original);
  const b=packet.directions[1].comparison.evidence[0];
  const bytes=readFileSync(join(f.evidence,a.ref));
  const altered=Buffer.concat([bytes.subarray(0,bytes.length-12),chunk('tEXt',Buffer.from('Comment\\0duplicate concept')),bytes.subarray(bytes.length-12)]);
  const reencoded=f.file('reencoded-concept.png',altered);
  Object.assign(b,{ref:reencoded.path,sha256:reencoded.sha256});
  assert.throws(()=>verifyConceptFiles(packet,'HIGH',f.evidence),/duplicate decoded concept image/);
}));

test('pre-edit baseline must be the full viewport and stay bound to the final comparison',()=>fixture(f=>{
  const packet=f.bundle.decisionRecord.packet;
  const row=packet.structuralEvidence.stateMatrix[0];
  row.conceptBefore=f.file('crop.png',png(32,48,20));
  assert.throws(()=>verifyConceptFiles(packet,'HIGH',f.evidence),/CONCEPT_BASELINE_VIEWPORT_MISMATCH/);
  rebind(f);
  assert.match(inspect(f).problems.join('; '),/CONCEPT_BASELINE_CHANGED/);
}));

test('separate scene candidates still require genuine rendered and scanned evidence',()=>fixture(f=>{
 const packet=f.bundle.decisionRecord.packet;
 for(const d of packet.directions){
  d.comparison.contextProofs=[];
  for(const row of d.comparison.sceneCompositions){
   row.mode='SEPARATE_UI';row.contextProofId=null;
  }
  for(const disposition of d.comparison.reuseDispositions)disposition.choice='KEEP_SEPARATE_WITH_JUSTIFICATION';
 }
 rebind(f);
 const observed=verifyConceptFiles(packet,'HIGH',f.evidence);
 assert.equal(observed.status,'BYTES_MATCHED');
 assert.equal(observed.images,4);
 assert.ok(observed.sceneObservations>0);
 assert.equal(inspect(f).valid,true,inspect(f).problems.join('; '));
 writeFileSync(join(f.evidence,packet.directions[1].comparison.evidence[0].ref),'changed');
 assert.throws(()=>verifyConceptFiles(packet,'HIGH',f.evidence),/Concept bytes changed/);
}));

test('actual pre-edit CLI checks current whole project, image bytes, and source changes',()=>fixture(f=>{
  const r=f.bundle.decisionRecord;
  // Recreate the actual frozen source state, not just its hash string.
  writeFileSync(join(f.source,'app.js'),'export const ui = 1;');
  const packetFile=f.file('packet.json',Buffer.from(JSON.stringify(r.packet)));
  const decisionFile=f.file('decision.json',Buffer.from(JSON.stringify(r.decision)));
  const checkpointFile=f.file('checkpoint.json',Buffer.from(JSON.stringify(r.preEditCheckpoint)));
  const cli=new URL('../scripts/validate-design-decision.mjs',import.meta.url);
  const args=[fileURLToPath(cli),'--packet',join(f.evidence,packetFile.path),'--decision',join(f.evidence,decisionFile.path),'--pre-edit-checkpoint',join(f.evidence,checkpointFile.path),'--require-structural','--evidence-root',f.evidence,'--project-root',f.source,'--json'];
  const good=spawnSync(process.execPath,args,{encoding:'utf8',windowsHide:true});
  assert.equal(good.status,0,good.stdout+good.stderr);
  assert.equal(JSON.parse(good.stdout).conceptEvidence.images,4);
  writeFileSync(join(f.source,'app.js'),'export const ui = 3;');
  const stale=spawnSync(process.execPath,args,{encoding:'utf8',windowsHide:true});
  assert.equal(stale.status,1);assert.match(stale.stdout,/PRE_EDIT_SOURCE_CHANGED/);
}));

test('raw scene inventory cannot silently omit or exclude a known matching node',()=>fixture(f=>{
  const packet=f.bundle.decisionRecord.packet,scan=packet.structuralEvidence.sceneScans[0];
  const raw=JSON.parse(readFileSync(join(f.evidence,scan.ref),'utf8'));
  const board=raw.items.find(i=>i.id==='board'&&i.kind==='SCENE_OBJECT');
  assert.ok(board);
  raw.items.push({id:'extra-camera',kind:'CAMERA',sourceRef:'scene.blend#Camera2',semanticRoles:[]});
  const artifact=f.file('complete-scan.json',Buffer.from(JSON.stringify(raw)));
  Object.assign(scan,{ref:artifact.path,sha256:artifact.sha256});
  packet.structuralEvidence.sceneIntents[0].scanRefs=[artifact.path];
  assert.throws(()=>verifyConceptFiles(packet,'HIGH',f.evidence),/SCENE_SCAN_ITEMS_UNACCOUNTED: extra-camera/);
  scan.excluded.push({sourceIds:['extra-camera'],reason:'Synthetic irrelevant camera for this task'});
  assert.equal(verifyConceptFiles(packet,'HIGH',f.evidence).sceneObservations,raw.items.length);
  scan.included=scan.included.filter(g=>!g.sourceIds.includes(board.id));
  scan.excluded.push({sourceIds:[board.id],reason:'Existing view is inconvenient'});
  assert.throws(()=>verifyConceptFiles(packet,'HIGH',f.evidence),/SCENE_SCAN_MATCH_EXCLUDED/);
}));

test('catalog-only adapter output cannot be relabeled as an inspected scene source',()=>fixture(f=>{
  const packet=f.bundle.decisionRecord.packet,scan=packet.structuralEvidence.sceneScans[0];
  const raw=JSON.parse(readFileSync(join(f.evidence,scan.ref),'utf8'));
  const a=f.file('catalog-only.json',Buffer.from(JSON.stringify({dwaInventoryItems:raw.items,inspections:[]})));
  Object.assign(scan,{format:'DWA_CONTEXT',ref:a.path,sha256:a.sha256});
  packet.structuralEvidence.sceneIntents[0].scanRefs=[a.path];
  assert.throws(()=>verifyConceptFiles(packet,'HIGH',f.evidence),/SCENE_SCAN_SOURCE_UNINSPECTED/);
}));

test('a scene scan remains bound to its actual bytes and the final state bundle',()=>fixture(f=>{
  const scan=f.bundle.decisionRecord.packet.structuralEvidence.sceneScans[0];
  assert.equal(inspect(f).valid,true);
  writeFileSync(join(f.evidence,scan.ref),'{}');
  assert.throws(()=>verifyConceptFiles(f.bundle.decisionRecord.packet,'HIGH',f.evidence),/Concept bytes changed/);
  assert.match(inspect(f).problems.join('; '),/artifact bytes changed/);
}));

test('pre-edit authority can be checked before production writes, but cannot be forged by a final receipt',()=>fixture(f=>{
  const a=prepareAuthorityFixture(f);
  assert.equal(verifyPreEditAuthority(a.context,a.inputs.baselineSha256,a.state.preEditCaptureHash).valid,true);
  assert.equal(verifyPreEditAuthority(a.context,a.inputs.baselineSha256,'9'.repeat(64)).valid,false);
  assert.equal(verifyPreEditAuthority(a.context,'8'.repeat(64),a.state.preEditCaptureHash).valid,false);
  assert.equal(verifyPreEditAuthority({...a.context,attestations:{preEdit:a.context.attestations.runtime}},a.inputs.baselineSha256,a.state.preEditCaptureHash).valid,false);
  assert.equal(verifyPreEditAuthority(a.context,a.inputs.baselineSha256,a.state.preEditCaptureHash,{now:Date.now()+86400000}).valid,false);
},{consumer:true}));

test('an isolated subject cannot be relabeled as the whole world when the raw scan has other geometry',()=>fixture(f=>{
 const packet=f.bundle.decisionRecord.packet,scan=packet.structuralEvidence.sceneScans[0];
 const raw=JSON.parse(readFileSync(join(f.evidence,scan.ref),'utf8'));
 raw.items.push({id:'room-wall-source',kind:'SCENE_OBJECT',sourceRef:'src/scene/room#wall',semanticRoles:['room-wall']});
 const a=f.file('scan-with-world.json',Buffer.from(JSON.stringify(raw)));
 scan.ref=a.path;scan.sha256=a.sha256;scan.excluded.push({sourceIds:['room-wall-source'],reason:'Decoration'});
 packet.structuralEvidence.sceneIntents[0].scanRefs=[a.path];
 rebind(f);
 assert.match(inspect(f).problems.join('; '),/SCENE_CONTEXT_WORLD_OMITTED/);
}));

test('context overview and render recipe are bound to actual bytes at early and final gates',()=>{
 for(const field of ['overview','recipe'])fixture(f=>{
  const proof=f.bundle.decisionRecord.packet.directions[1].comparison.contextProofs[0];
  const artifact=proof[field];writeFileSync(join(f.evidence,artifact.path),'changed');
  assert.throws(()=>verifyConceptFiles(f.bundle.decisionRecord.packet,'HIGH',f.evidence),/Concept bytes changed/);
  assert.match(inspect(f).problems.join('; '),/artifact bytes changed/);
 });
});

test('context overview cannot reuse candidate pixels as a fake independent scene view',()=>fixture(f=>{
 const packet=f.bundle.decisionRecord.packet,proof=packet.directions[1].comparison.contextProofs[0];
 const image=packet.directions[1].comparison.evidence[0];
 proof.overview=f.file('duplicate-overview.png',readFileSync(join(f.evidence,image.ref)));
 rebind(f);
 assert.match(inspect(f).problems.join('; '),/SCENE_CONTEXT_OVERVIEW_DUPLICATE/);
}));

test('actual contextual scene witness qualifies while a task prop or camera does not substitute for it',()=>fixture(f=>{
 const packet=f.bundle.decisionRecord.packet,s=packet.structuralEvidence,scan=s.sceneScans[0];
 const wall={id:'wall',kind:'SCENE_OBJECT',sceneId:'room',sourceRef:'src/scene/room#wall',semanticRoles:['room-wall'],evidenceRef:'source:wall',affordances:[{purpose:'DISPLAY',status:'UNSUITABLE',reason:'Architecture, not a task display',evidenceRef:'source:wall'}]};
 s.inventory.items.push(wall);
 const raw=JSON.parse(readFileSync(join(f.evidence,scan.ref),'utf8'));raw.items.push(wall);
 const a=f.file('scan-with-landmark.json',Buffer.from(JSON.stringify(raw)));
 scan.ref=a.path;scan.sha256=a.sha256;scan.included.push({inventoryItemId:'wall',sourceIds:['wall'],reason:'Existing room landmark'});
 s.sceneIntents[0].scanRefs=[a.path];
 const proof=packet.directions[1].comparison.contextProofs[0];proof.contextKind='WORLD';proof.landmarkItemIds=['wall'];
 rebind(f);assert.equal(inspect(f).valid,true,inspect(f).problems.join('; '));
 proof.landmarkItemIds=['wide'];rebind(f);assert.match(inspect(f).problems.join('; '),/SCENE_CONTEXT_LANDMARK_INVALID/);
}));

test('recipe dependency files are verified at early and final gates, not just their manifest',()=>fixture(f=>{
 const packet=f.bundle.decisionRecord.packet,proof=packet.directions[1].comparison.contextProofs[0];
 const dep=f.file('projected-nodes.json',Buffer.from('{"synthetic":true}'));
 const source=f.file('renderer.py',Buffer.from('# synthetic source fixture'));
 const frame=f.file('raw-frame.png',png(64,48,230));
 proof.recipe=f.file('context-manifest.json',Buffer.from(JSON.stringify({artifacts:[{...dep,kind:'OBSERVATION'},{...source,kind:'SOURCE'},{...frame,kind:'RAW_FRAME'}]})));
 rebind(f);
 assert.equal(verifyConceptFiles(packet,'HIGH',f.evidence).status,'BYTES_MATCHED');
 assert.equal(inspect(f).valid,true,inspect(f).problems.join('; '));
 writeFileSync(join(f.evidence,dep.path),'{"tampered":true}');
 assert.throws(()=>verifyConceptFiles(packet,'HIGH',f.evidence),/Concept bytes changed/);
 assert.match(inspect(f).problems.join('; '),/artifact bytes changed/);
}));

test('deferred production obligations need exact source-bound test evidence before completion',()=>fixture(f=>{
 const obligation={id:'verify-authority',kind:'FUNCTIONAL',requirement:'Preserve host authority',verification:'Try the host and nonhost actions'};
 const checkpoint=f.bundle.decisionRecord.preEditCheckpoint;
 checkpoint.conceptReview.productionObligations=[obligation];
 f.data.iterationVerdict='COMPLETE';
 f.save();
 assert.match(inspect(f).problems.join('; '),/PRODUCT_OBLIGATIONS_REQUIRE_FINAL_TESTS/);
 const report={sourceDigest:f.current,command:'synthetic fixture only',environment:'node',exitCode:0,result:'PASS',checks:['FUNCTIONAL','ACCESSIBILITY','PERFORMANCE'].map(kind=>({kind,result:'PASS',evidence:'synthetic'}))};
 f.bundle.productTestEvidence=f.file('product-obligations.json',Buffer.from(JSON.stringify(report)));f.save();
 assert.match(inspect(f).problems.join('; '),/PRODUCT_OBLIGATIONS_INCOMPLETE/);
 const obligationHash=hashArtifact(obligation);
 const evidence=f.file('obligation-runtime.json',Buffer.from(JSON.stringify({id:obligation.id,obligationHash,sourceDigest:f.current,result:'PASS',exitCode:0,command:'synthetic',environment:'node fixture',assertion:'authority checked'})));
 report.obligations=[{id:obligation.id,obligationHash,result:'PASS',evidence}];
 f.bundle.productTestEvidence=f.file('product-obligations.json',Buffer.from(JSON.stringify(report)));f.save();
 assert.equal(inspect(f).valid,true,inspect(f).problems.join('; '));
 report.obligations[0].obligationHash='f'.repeat(64);
 f.bundle.productTestEvidence=f.file('product-obligations.json',Buffer.from(JSON.stringify(report)));f.save();
 assert.match(inspect(f).problems.join('; '),/PRODUCT_OBLIGATION_UNVERIFIED/);
}));

test('result consistency evidence binds actual captures including retained outcome after a second commit',()=>fixture(f=>{
 const packet=f.bundle.decisionRecord.packet,chosen=packet.directions[1];
 packet.structuralEvidence.riskInput.observations.push({kind:'RESULT_REVEAL',evidenceRef:packet.structuralEvidence.baseline.evidenceRef});
 const a=chosen.comparison.evidence[0];
 const b=f.file('distinct-result.png',png(64,48,211)),c=f.file('revisited-result.png',png(64,48,212));
 const report={schemaVersion:1,directionId:chosen.id,mode:'DISTINCT_RESULTS',modeReason:'Two possible values',retention:'PER_ENTITY',retentionReason:'Stored by entity',command:'Synthetic fixture',representations:['indicator','caption'],steps:[
 {action:'COMMIT',entityId:'one',expectedValue:'first',observed:{indicator:'first',caption:'first'},capture:{path:a.ref,sha256:a.sha256}},
 {action:'COMMIT',entityId:'two',expectedValue:'second',observed:{indicator:'second',caption:'second'},capture:b},
 {action:'REVISIT',entityId:'one',expectedValue:'first',observed:{indicator:'first',caption:'first'},capture:c}],limitations:'Synthetic only'};
 chosen.comparison.consistencyEvidence=f.file('state-agreement.json',Buffer.from(JSON.stringify(report)));
 rebind(f);
 assert.equal(verifyConceptFiles(packet,'HIGH',f.evidence).status,'BYTES_MATCHED');
 assert.equal(inspect(f).valid,true,inspect(f).problems.join('; '));
 writeFileSync(join(f.evidence,b.path),png(64,48,213));
 assert.throws(()=>verifyConceptFiles(packet,'HIGH',f.evidence),/Concept bytes changed/);
 assert.match(inspect(f).problems.join('; '),/artifact bytes changed/);
}));

test('bound findings baseline must match the exact matrix scope and selected ledger baseline',()=>{
 for(const mode of ['valid','mismatched-scope','changed-selected-baseline','omitted-selected-baseline'])fixture(f=>{
  const r=f.bundle.decisionRecord;
  const baseline={schemaVersion:1,scope:mode==='mismatched-scope'?['wrong']:['draw'],findings:[],ledgerSnapshot:{runId:'scope-fixture',eventCount:0,eventsSha256:sha(Buffer.from('[]'))}};
  const ref=f.file('findings-baseline.json',Buffer.from(JSON.stringify(baseline)));
  r.packet.structuralEvidence.findingsBaseline=ref;
  r.decision.checkpointHash=hashArtifact(r.packet);
  r.preEditCheckpoint.checkpointHash=r.decision.checkpointHash;
  r.preEditCheckpoint.decisionHash=hashArtifact(r.decision);
  r.preEditCheckpoint.conceptReview=syntheticConceptReview(r.packet,r.decision,r.decision.checkpointHash);
  f.save();
  const result=inspectStateEvidence(f.receipt,f.data,f.current,{findingsBaselineSha256:mode==='changed-selected-baseline'?'0'.repeat(64):mode==='omitted-selected-baseline'?null:ref.sha256});
  assert.equal(result.valid,mode==='valid',result.problems.join('; '));
  if(mode!=='valid')assert.match(result.problems.join(' '),/STRUCTURAL_SCOPE_/);
 });
});

test('standard assembly reuses exact runtime observations and emits only mechanically validated evidence',()=>fixture(f=>{
 const manifest={schemaVersion:1,captures:f.bundle.captures.map(c=>({image:c.image.path,runtime:c.runtime.path,transitionFrames:c.transitionFrames.map(t=>({path:t.path,offsetMs:t.offsetMs}))}))};
 const opts={receiptPath:f.receipt,receipt:f.data,decisionRecord:f.bundle.decisionRecord,manifest,sourceDigest:f.current,bundleName:'assembled.json'};
 const r=assembleStateEvidence(opts);
 assert.equal(r.status,'MATCHED');assert.equal(r.captureCount,f.bundle.captures.length);
 const assembled=JSON.parse(readFileSync(join(f.evidence,'assembled.json'),'utf8'));
 assert.deepEqual(assembled,f.bundle);
 assert.equal(r.experienceReviewStatus,'MISSING');
 assert.throws(()=>assembleStateEvidence(opts),/EEXIST/);
 assert.equal(inspectStateEvidence(f.receipt,{...f.data,stateEvidence:r.stateEvidence},f.current).valid,true);
}));
test('assembler rejects scope errors and stale runtime records without publishing a bundle',()=>{
 for(const mode of ['scope','stale','missing','assertion','path'])fixture(f=>{
  const manifest={schemaVersion:1,captures:f.bundle.captures.map(c=>({image:c.image.path,runtime:c.runtime.path,transitionFrames:[]}))};
  if(mode==='scope')f.data.scope[0].route='unrelated';
  if(mode==='stale'||mode==='assertion'){
   const path=join(f.evidence,manifest.captures[1].runtime),r=JSON.parse(readFileSync(path,'utf8'));
   if(mode==='stale')r.sourceDigest='0'.repeat(64);else delete r.assertion;
   writeFileSync(path,JSON.stringify(r));
  }
  if(mode==='missing')manifest.captures.pop();
  if(mode==='path')manifest.captures[0].image='../outside.png';
  assert.throws(()=>assembleStateEvidence({receiptPath:f.receipt,receipt:f.data,decisionRecord:f.bundle.decisionRecord,manifest,sourceDigest:f.current,bundleName:'must-not-exist.json'}));
  assert.throws(()=>readFileSync(join(f.evidence,'must-not-exist.json')),/ENOENT/);
 });
});

for(const aliasedParent of [false,true])test('actual assembly CLI produces a new bundle from captured observations without changing the draft receipt'+(aliasedParent?' through a directory alias':''),()=>fixture(f=>{
 const manifest={schemaVersion:1,captures:f.bundle.captures.map(c=>({image:c.image.path,runtime:c.runtime.path,transitionFrames:[]}))};
 const draft=readFileSync(f.receipt);
 const captures=join(f.evidence,'capture-manifest.json'),record=join(f.evidence,'record.json');
 writeFileSync(captures,JSON.stringify(manifest));writeFileSync(record,JSON.stringify(f.bundle.decisionRecord));
 const script=fileURLToPath(new URL('../scripts/assemble-state-evidence.mjs',import.meta.url));
 const result=spawnSync(process.execPath,[script,'--receipt',f.receipt,'--captures',captures,'--record',record,'--bundle','cli-assembled.json','--project-root',f.source],{cwd:f.source,encoding:'utf8',timeout:15000,windowsHide:true});
 assert.equal(result.status,0,result.stderr);
 const value=JSON.parse(result.stdout);
 assert.equal(value.status,'MATCHED');assert.deepEqual(readFileSync(f.receipt),draft);
 assert.equal(inspectStateEvidence(f.receipt,{...f.data,stateEvidence:value.stateEvidence},f.current).valid,true);
},{aliasedParent}));

test('capture preflight checks frozen identity before collecting new runtime evidence',()=>fixture(f=>{
 const opts={receiptPath:f.receipt,receipt:f.data,decisionRecord:f.bundle.decisionRecord};
 const r=preflightStateEvidence(opts);
 assert.equal(r.status,'READY_FOR_CAPTURE',r.problems.join('; '));assert.equal(r.conceptEvidence,'BYTES_MATCHED');assert.equal(r.completionEligible,false);
 const wrong=structuredClone(f.data);wrong.scope[0].route='/other';
 assert.match(preflightStateEvidence({...opts,receipt:wrong}).problems.join(' '),/STRUCTURAL_SCOPE_MISMATCH/);
 const draft=structuredClone(opts.decisionRecord);delete draft.preEditCheckpoint;
 assert.match(preflightStateEvidence({...opts,decisionRecord:draft}).problems.join(' '),/MISSING_PRE_EDIT/);
 const baseline=Buffer.from(JSON.stringify({scope:['/different']}));
 assert.match(preflightStateEvidence({...opts,findingsBaseline:baseline}).problems.join(' '),/STRUCTURAL_SCOPE_MISMATCH/);
 const ref=opts.decisionRecord.packet.structuralEvidence.baseline.evidenceRef;
 writeFileSync(join(f.evidence,ref),'changed historical inspection');
 assert.equal(preflightStateEvidence(opts).status,'BLOCKED');
}));

test('preflight CLI is read-only and requires neither a current capture manifest nor bundle output',()=>fixture(f=>{
 const record=join(f.evidence,'record.json');writeFileSync(record,JSON.stringify(f.bundle.decisionRecord));
 const script=fileURLToPath(new URL('../scripts/assemble-state-evidence.mjs',import.meta.url));
 const draft=readFileSync(f.receipt);
 const args=[script,'--preflight','--receipt',f.receipt,'--record',record];
 const r=spawnSync(process.execPath,args,{cwd:f.source,encoding:'utf8',timeout:15000,windowsHide:true});
 assert.equal(r.status,0,r.stderr||r.stdout);assert.equal(JSON.parse(r.stdout).status,'READY_FOR_CAPTURE');
 assert.deepEqual(readFileSync(f.receipt),draft);
 const changed=structuredClone(f.data);changed.scope[0].route='/mismatch';writeFileSync(f.receipt,JSON.stringify(changed));
 const bad=spawnSync(process.execPath,args,{cwd:f.source,encoding:'utf8',timeout:15000,windowsHide:true});
 assert.equal(bad.status,1);assert.match(JSON.parse(bad.stdout).problems.join(' '),/STRUCTURAL_SCOPE_MISMATCH/);
}));

test('web capture manifest integrates with the existing state assembler without a second gate',()=>fixture(f=>{
 // Synthetic transport fixture, not a real browser or independent review.
 const program=join(f.root,'web-capture-fixture.mjs');
 const helper=fileURLToPath(new URL('../scripts/web-evidence.mjs',import.meta.url));
 const spec={helper,source:f.source,evidence:f.evidence,rows:f.bundle.decisionRecord.packet.structuralEvidence.stateMatrix,before:f.bundle.decisionRecord.packet.structuralEvidence.baseline.sourceDigest,current:f.current,images:f.bundle.captures.map(c=>({id:c.stateId,phase:c.phase,path:c.image.path}))};
 const input=join(f.root,'web-spec.json');writeFileSync(input,JSON.stringify(spec));
 writeFileSync(program, [
  "import {readFileSync,writeFileSync} from 'node:fs';",
  "import {join} from 'node:path';",
  "import {pathToFileURL} from 'node:url';",
  "const spec=JSON.parse(readFileSync(process.argv[2],'utf8'));",
  "const {createWebCaptureRun}=await import(pathToFileURL(spec.helper).href);",
  "const manifests=[];",
  "for(const phase of ['BEFORE','FINAL']){",
  "writeFileSync(join(spec.source,'app.js'),'export const ui = '+(phase==='BEFORE'?1:2)+';');",
  "const run=createWebCaptureRun({projectRoot:spec.source,evidenceRoot:spec.evidence,runId:phase.toLowerCase(),phase,rows:spec.rows,expectedSourceDigest:phase==='BEFORE'?spec.before:spec.current,command:'synthetic fixture',environment:'synthetic transport'});",
  "for(const row of spec.rows){const c=row.captureContext,labels=Object.fromEntries(['platform','theme','role','input','dataKey'].map(k=>[k,c[k]]));",
  "const image=spec.images.find(i=>i.id===row.id&&i.phase===phase);",
  "const page={evaluate:async()=>({cssWidth:c.width,cssHeight:c.height,pixelRatio:c.pixelRatio,locale:c.locale,maxTouchPoints:0,reducedMotion:false}),screenshot:async()=>readFileSync(join(spec.evidence,image.path))};",
  "await run.capture({stateId:row.id,page,inspect:async()=>({context:labels,assertion:'Synthetic test assertion'})});}",
  "manifests.push(...run.finish().captures);}",
  "console.log(JSON.stringify({schemaVersion:1,captures:manifests}));"
 ].join('\n'));
 const r=spawnSync(process.execPath,[program,input],{cwd:f.source,encoding:'utf8',timeout:20000,windowsHide:true});
 assert.equal(r.status,0,r.stderr||String(r.error));
 const manifest=JSON.parse(r.stdout);
 // Only a test fixture: bind the new synthetic BEFORE artifact to the packet.
 for(const row of spec.rows){
  const entry=manifest.captures.find(c=>c.image==='before/'+row.id+'.png');
  const target=f.bundle.decisionRecord.packet.structuralEvidence.stateMatrix.find(x=>x.id===row.id);
  target.conceptBefore={path:entry.image,sha256:sha(readFileSync(join(f.evidence,entry.image)))};
 }
 rebind(f);
 const assembled=assembleStateEvidence({receiptPath:f.receipt,receipt:f.data,decisionRecord:f.bundle.decisionRecord,manifest,sourceDigest:f.current,bundleName:'web-assembled.json'});
 assert.equal(assembled.status,'MATCHED');assert.equal(assembled.captureCount,manifest.captures.length);assert.equal(assembled.experienceReviewStatus,'MISSING');
 assert.equal(inspectStateEvidence(f.receipt,{...f.data,stateEvidence:assembled.stateEvidence},f.current).valid,true);
}));

function scopeReconciliationFixture(f){
 const record=structuredClone(f.bundle.decisionRecord);
 const receipt=structuredClone(f.data);
 delete receipt.stateEvidence;
 receipt.gates.render='NOT_VERIFIED';
 receipt.scope[0].route='/draw';
 Object.assign(receipt.findings[0],{route:'/draw',kind:'VISUAL',priority:'LOW',evidenceRef:'ready-FINAL.png'});
 const found={type:'FOUND',id:'D1',route:'/draw',kind:'VISUAL',priority:'LOW',symptom:receipt.findings[0].symptom,acceptance:receipt.findings[0].acceptance,evidenceRef:'ready-FINAL.png'};
 const ledger={schemaVersion:1,events:[found]};
 const baseline=makeLedgerBaseline(ledger,{scope:['/draw'],runId:'post-edit-fixture'});
 ledger.events.push({type:'REVIEWED',runId:'post-edit-fixture',id:'D1',disposition:'KEEP_JUSTIFIED',reason:receipt.findings[0].justification,evidenceRef:'ready-FINAL.png'});
 const baselineBytes=Buffer.from(JSON.stringify(baseline));
 const scopeMap=[{from:'draw',to:'/draw'}],artifactId='canonical-draw';
 const args={record,artifactId,scopeMap,baselineBytes,baselinePath:'frozen-findings.json',ledger,receipt};
 const candidate=draftScopeReconciliation(args).packet;
 writeFileSync(join(f.evidence,'frozen-findings.json'),baselineBytes);
 return {...args,candidate,evidenceRoot:f.evidence};
}

test('post-edit scope reconciliation preserves original decision and artifact identity without granting acceptance',()=>fixture(f=>{
 const args=scopeReconciliationFixture(f);
 const old=hashArtifact(args.record),candidate=hashArtifact(args.candidate);
 const prepared=inspectScopeReconciliation(args);
 assert.equal(prepared.status,'REVIEW_REQUIRED');assert.equal(prepared.selectedDirectionId,f.bundle.decisionRecord.decision.selectedDirectionId);
 assert.equal(prepared.packetHash,candidate);assert.equal(prepared.conceptEvidence,'BYTES_MATCHED');
 assert.ok(prepared.requiredImages.includes('ready-BEFORE.png'));
 assert.ok(prepared.artifacts.length>prepared.requiredImages.length);
 assert.equal(hashArtifact(args.record),old);assert.equal(prepared.protectedAcceptance,'NOT_VERIFIED');assert.equal(prepared.completionEligible,false);
 const review={schemaVersion:1,kind:'POST_EDIT_SCOPE_REVIEW',subjectHash:prepared.subjectHash,reviewerRunId:'synthetic-reviewer',implementerRunId:'synthetic-builder',channelRef:'fixture-review',inspectedImages:prepared.requiredImages,verdict:'PASS',reason:'Synthetic identity fixture; no visual acceptance'};
 assert.equal(inspectScopeReconciliation({...args,review}).status,'OWNER_CONFIRMATION_REQUIRED');
 const owner={schemaVersion:1,kind:'POST_EDIT_SCOPE_CONFIRMATION',subjectHash:prepared.subjectHash,reviewHash:hashArtifact(review),selectedDirectionId:prepared.selectedDirectionId,ownerResponseRef:'fixture-owner-response'};
 const reconciled=inspectScopeReconciliation({...args,review,owner});
 assert.equal(reconciled.status,'POST_EDIT_SCOPE_RECONCILED');assert.equal(reconciled.owner,'RECORDED_UNAUTHENTICATED');assert.equal(reconciled.preEditAuthority,'UNVERIFIED');assert.equal(reconciled.completionEligible,false);
 assert.throws(()=>inspectScopeReconciliation({...args,review:{...review,reviewerRunId:review.implementerRunId}}),/Review identity/);
 assert.throws(()=>inspectScopeReconciliation({...args,review:{...review,inspectedImages:[]}}),/required actual image/);
 assert.throws(()=>inspectScopeReconciliation({...args,review,owner:{...owner,subjectHash:'0'.repeat(64)}}),/fresh owner/);
 assert.throws(()=>inspectScopeReconciliation({...args,review:{...review,verdict:'REVISE'},owner}),/rejected scope/);
 assert.equal(inspectScopeReconciliation({...args,review:{...review,verdict:'REVISE'}}).status,'REVIEW_REVISE');
 assert.equal(hashArtifact(args.record),old);
}));
test('confirmed scope correction feeds the existing local gate without rewriting original runtime observations',()=>fixture(f=>{
 const a=scopeReconciliationFixture(f),prepared=inspectScopeReconciliation(a);
 const review={schemaVersion:1,kind:'POST_EDIT_SCOPE_REVIEW',subjectHash:prepared.subjectHash,reviewerRunId:'synthetic-reviewer',implementerRunId:'synthetic-builder',channelRef:'fixture-review',inspectedImages:prepared.requiredImages,verdict:'PASS',reason:'Synthetic identity fixture'};
 const owner={schemaVersion:1,kind:'POST_EDIT_SCOPE_CONFIRMATION',subjectHash:prepared.subjectHash,reviewHash:hashArtifact(review),selectedDirectionId:prepared.selectedDirectionId,ownerResponseRef:'fixture-owner-response'};
 const correction={candidate:a.candidate,scopeMap:a.scopeMap,historicalReceipt:a.receipt,review,owner};
 const ledgerPath=join(f.evidence,'scope-ledger.json'),baseline=join(f.evidence,'frozen-findings.json');
 writeFileSync(ledgerPath,JSON.stringify(a.ledger));
 Object.assign(f.data,structuredClone(a.receipt));
 f.data.findings[0].reassessment={method:'VISUAL',reason:a.receipt.findings[0].justification,evidenceRef:'ready-FINAL.png'};
 f.data.gates.render='PASS';
 const opts={receiptPath:f.receipt,receipt:f.data,decisionRecord:a.record,findingsBaseline:a.baselineBytes,scopeReconciliation:correction,ledgerPath};
 const pre=preflightStateEvidence(opts);assert.equal(pre.status,'READY_FOR_CAPTURE',JSON.stringify(pre));
 assert.equal(pre.scopeReconciliation,'POST_EDIT_SCOPE_RECONCILED');
 assert.equal(preflightStateEvidence({...opts,scopeReconciliation:{...correction,owner:{...owner,subjectHash:'0'.repeat(64)}}}).status,'BLOCKED');
 const originalRuntime=readFileSync(join(f.evidence,f.bundle.captures[0].runtime.path));
 const manifest={schemaVersion:1,captures:f.bundle.captures.map(c=>({image:c.image.path,runtime:c.runtime.path,transitionFrames:[]}))};
 const assemble={...opts,manifest,sourceDigest:f.current,bundleName:'reconciled.json',findingsBaselineSha256:sha(a.baselineBytes)};
 const first=assembleStateEvidence(assemble);
 assert.equal(first.status,'MATCHED');assert.equal(first.reviewRequest.states[0].surfaceId,'/draw');
 const assembled=JSON.parse(readFileSync(join(f.evidence,'reconciled.json'),'utf8'));
 assert.deepEqual(assembled.decisionRecord,a.record);
 assert.equal(assembled.captures[0].surfaceId,'draw');assert.deepEqual(readFileSync(join(f.evidence,f.bundle.captures[0].runtime.path)),originalRuntime);
 f.bundle.scopeReconciliation=correction;
 const finalReview=attachReview(f,false,first.reviewRequest);
 finalReview.reviewer.mode='INDEPENDENT_REVIEW';
 f.bundle.experienceReview=f.file('review.json',Buffer.from(JSON.stringify(finalReview)));
 f.bundle.productTestEvidence=f.file('product-tests.json',Buffer.from(JSON.stringify({sourceDigest:f.current,command:'synthetic fixture only',environment:'node fixture',exitCode:0,result:'PASS',checks:['FUNCTIONAL','ACCESSIBILITY','PERFORMANCE'].map(kind=>({kind,result:'PASS',evidence:'synthetic assertion only'}))})));
 f.data.iterationVerdict='COMPLETE';f.data.gates.experience='PASS';delete f.data.verdictReason;
 f.data.changeSummary={kind:'NO_CHANGE',rationale:'Synthetic fixture only',addressedFindingIds:[]};
 f.save();
 const gate={...f.options,baseline,ledger:ledgerPath,requireStructural:true};
 const ran=runGate(gate);assert.equal(ran.exitCode,0,JSON.stringify(ran.proof.result));
 const checked=checkProof({...gate,checkProof:f.proof});
 assert.equal(checked.completionEligible,true,JSON.stringify(checked));
 assert.equal(checked.protectedAcceptance,'NOT_VERIFIED');
 assert.equal(checked.preEditAuthority,'UNVERIFIED');
 assert.throws(()=>structuralAuthoritySubjects({}, {},ran.proof.stateEvidence),/local-only/);
 const saved=f.bundle.scopeReconciliation;f.bundle.scopeReconciliation={...saved,owner:{...owner,ownerResponseRef:''}};f.save();
 assert.equal(inspectStateEvidence(f.receipt,f.data,f.current,{findingsBaselineSha256:sha(a.baselineBytes),ledgerPath}).valid,false);
 f.bundle.scopeReconciliation=saved;f.save();
 const runtime=join(f.evidence,f.bundle.captures[1].runtime.path);
 writeFileSync(runtime,'tampered');
 assert.equal(checkProof({...gate,checkProof:f.proof}).completionEligible,false);
}));
test('post-edit scope reconciliation rejects semantic changes, dropped findings, rewritten ledger and tampered images',()=>fixture(f=>{
 const args=scopeReconciliationFixture(f);
 for(const mutate of [
  a=>a.candidate.directions[0].tradeoffs.push('new choice'),
  a=>a.candidate.structuralEvidence.baseline.sourceDigest='0'.repeat(64),
  a=>a.candidate.structuralEvidence.stateMatrix[0].captureContext.width++,
  a=>a.candidate.structuralEvidence.stateMatrix.pop(),
  a=>a.candidate.directions[0].comparison.evidence[0].sha256='0'.repeat(64),
  a=>a.scopeMap[0].to='/unrelated',
  a=>a.ledger.events[0].symptom='rewritten',
  a=>a.receipt.findings=[],
  a=>a.baselineBytes=Buffer.from(JSON.stringify({...JSON.parse(a.baselineBytes),findings:[]})),
 ]){const a=structuredClone(args);a.baselineBytes=Buffer.from(a.baselineBytes);mutate(a);assert.throws(()=>inspectScopeReconciliation(a));}
 const ref=args.candidate.directions[0].comparison.evidence[0].ref;
 writeFileSync(join(f.evidence,ref),'tampered');
 assert.throws(()=>inspectScopeReconciliation(args),/Concept bytes changed/);
}));
test('scope prepare CLI copies only verified historical artifacts to a fresh directory; brief hides rationale',()=>fixture(f=>{
 const a=scopeReconciliationFixture(f);
 const original=join(f.evidence,'original-record.json'),mapping=join(f.evidence,'scope-map.json'),baseline=join(f.evidence,'frozen-findings.json'),ledger=join(f.evidence,'scope-ledger.json'),receipt=join(f.evidence,'post-edit-receipt.json'),output=join(f.root,'scope-reconciliation');
 for(const [p,v] of [[original,a.record],[mapping,a.scopeMap],[ledger,a.ledger],[receipt,a.receipt]])writeFileSync(p,JSON.stringify(v));
 const old=readFileSync(original);
 const script=fileURLToPath(new URL('../scripts/reconcile-design-scope.mjs',import.meta.url));
 const common=['--original',original,'--mapping',mapping,'--baseline',baseline,'--ledger',ledger,'--receipt',receipt];
 const run=(mode,extra)=>spawnSync(process.execPath,[script,mode,...common,...extra],{cwd:f.source,encoding:'utf8',timeout:20000,windowsHide:true});
 const opts=['--artifact-id',a.artifactId,'--historical-root',f.evidence,'--output-dir',output];
 const r=run('prepare',opts);assert.equal(r.status,0,r.stderr);const report=JSON.parse(r.stdout);
 assert.equal(report.status,'REVIEW_REQUIRED');assert.deepEqual(readFileSync(original),old);
 for(const ref of report.artifacts){assert.equal(sha(readFileSync(join(output,ref.path))),ref.sha256);}
 assert.equal(run('prepare',opts).status,2);
 const brief=run('brief',['--candidate',join(output,'direction-set.json')]);assert.equal(brief.status,0,brief.stderr);
 const b=JSON.parse(brief.stdout);assert.equal(b.subjectHash,report.subjectHash);assert.equal(b.artifactCount,report.artifacts.length);assert.equal(b.candidateSummaries,undefined);assert.deepEqual(b.requiredImages,report.requiredImages);
 assert.equal(run('prepare',[...opts.slice(0,-1),join(f.evidence,'nested')]).status,2);
}));
test('post-edit status rechecks source-bound PARTIAL proof and never upgrades the render gate',()=>fixture(f=>{
 const ledger=join(f.evidence,'ledger.json'),baseline=join(f.evidence,'prior.json');
 initializeLedger(ledger);const prior=makeLedgerBaseline(readLedger(ledger),{scope:['draw'],runId:'status-fixture'});
 writeFileSync(baseline,JSON.stringify(prior));
 delete f.data.stateEvidence;f.data.gates.render='NOT_VERIFIED';f.data.gates.experience='NOT_VERIFIED';
 Object.assign(f.data.findings[0],{kind:'VISUAL',priority:'LOW',evidenceRef:'ready-FINAL.png'});
 f.data.changeSummary={kind:'NO_CHANGE',rationale:'Verify local status only',addressedFindingIds:[]};
 writeFileSync(f.receipt,JSON.stringify(f.data));syncLedger(ledger,prior,f.data);
 const opts={...f.options,ledger,baseline};assert.equal(runGate(opts).exitCode,0);
 const input={receipt:f.receipt,baseline,ledger,proof:f.proof,projectRoot:f.source,sourceRoot:f.source};
 const report=inspectPostEditStatus(input);assert.equal(report.status,'LOCAL_FINDINGS_CLOSED',JSON.stringify(report));assert.equal(report.localGates.render,'NOT_VERIFIED');assert.equal(report.completionEligible,false);
 writeFileSync(join(f.source,'app.js'),'stale');
 assert.equal(inspectPostEditStatus(input).status,'EVIDENCE_INVALID_OR_STALE');
}));

test('registered coordinator binds actual base policy, pre-edit signer and final gate to immutable repository event',()=>fixture(f=>{
 const a=prepareAuthorityFixture(f);
 const registry={schemaVersion:1,projects:[f.trust.registration]};
 const event={repositoryId:'123',repository:'fixture/product',base:f.trust.base,head:f.trust.head};
 const options={registry,event,repo:f.source};
 const measured={baselineSha256:a.inputs.baselineSha256,preEditCaptureHash:a.state.preEditCaptureHash};
 assert.deepEqual(registeredPreEditSubject(options,measured),structuralAuthoritySubjects(a.context,a.inputs,a.state).preEdit);
 const pre=verifyRegisteredPreEdit(options,{...measured,attestation:a.context.attestations.preEdit});
 assert.equal(pre.status,'PRE_EDIT_SIGNATURE_MATCHED',JSON.stringify(pre));
 assert.equal(pre.mutationAuthorized,false);
 assert.equal(verifyRegisteredPreEdit(options,{...measured,attestation:a.context.attestations.runtime}).valid,false);
 assert.equal(verifyRegisteredPreEdit(options,{...measured,preEditCaptureHash:'0'.repeat(64),attestation:a.context.attestations.preEdit}).valid,false);
 assert.deepEqual(registeredFinalSubjects(options,a.inputs,a.state),structuralAuthoritySubjects(a.context,a.inputs,a.state));
 for(const bad of [{...event,repositoryId:'456'},{...event,repository:'fixture/other'},{...event,base:'0'.repeat(40)}]){
  assert.equal(verifyRegisteredPreEdit({...options,event:bad},{...measured,attestation:a.context.attestations.preEdit}).valid,false);
  assert.equal(evaluateRegisteredConsumer({...options,event:bad},{proofOptions:a.proofOptions,createProof:true}).success,false);
 }
 const result=evaluateRegisteredConsumer(options,{proofOptions:a.proofOptions,createProof:true});
 assert.equal(result.status,'VERIFIED_COMPLETE',JSON.stringify(result));assert.equal(result.success,true);
 assert.equal(evaluateRegisteredConsumer(options,{proofOptions:a.proofOptions}).success,true);
 writeFileSync(join(f.source,'app.js'),'stale');
 assert.equal(evaluateRegisteredConsumer(options,{proofOptions:a.proofOptions}).success,false);
},{consumer:true,registered:true}));

function prepareOperatorFixture(f){
 const ledger=join(f.evidence,'findings-ledger.json'),baseline=join(f.evidence,'prior.json');
 initializeLedger(ledger);
 const frozen=makeLedgerBaseline(readLedger(ledger),{scope:['draw'],runId:'authority-fixture'});
 const baselineBytes=Buffer.from(JSON.stringify(frozen));
 writeFileSync(baseline,baselineBytes);
 const record=f.bundle.decisionRecord,s=record.packet.structuralEvidence;
 s.findingsBaseline={path:'prior.json',sha256:sha(baselineBytes)};
 record.decision.checkpointHash=hashArtifact(record.packet);
 record.preEditCheckpoint.checkpointHash=record.decision.checkpointHash;
 record.preEditCheckpoint.decisionHash=hashArtifact(record.decision);
 record.preEditCheckpoint.conceptReview=syntheticConceptReview(record.packet,record.decision,record.decision.checkpointHash);
 const beforeBundle={schemaVersion:1,decisionRecord:record,captures:f.bundle.captures.filter(c=>c.phase==='BEFORE')};
 const bundle=join(f.evidence,'before-bundle.json');
 writeFileSync(bundle,JSON.stringify(beforeBundle));
 f.git('checkout','--detach',f.trust.base);
 const registry={schemaVersion:1,projects:[f.trust.registration]};
 const authKeys=Object.fromEntries(['collector','reviewer'].map(role=>[role,generateKeyPairSync('ed25519')]));
 const operatorCredentials={schemaVersion:1,operators:Object.entries(authKeys).map(([role,pair])=>({actorRef:role+'-operator',publicKey:pair.publicKey.export({type:'spki',format:'pem'})}))};
 const options={registry,operatorCredentials,event:{repositoryId:'123',repository:'fixture/product',base:f.trust.base,head:f.trust.base},repo:f.source};
 const paths={bundle,baseline,ledger};
 const approve=(role,challenge)=>{const payload={challenge,decision:'APPROVE',channelRef:'synthetic-fixture:'+role};return {payload,signature:sign(null,operatorApprovalBytes(payload),authKeys[role].privateKey).toString('base64')};};
 const operator=(role,confirmObservation=async({challenge})=>approve(role,challenge))=>({actorRef:role+'-operator',privateKey:f.trust[role].privateKey,confirmObservation});
 function final(){
  f.git('checkout','--detach',f.trust.head);
  const review=attachReview(f);review.reviewer.kind='HUMAN';review.reviewer.mode='HUMAN_REVIEW';review.reviewer.context='HUMAN';
  f.bundle.experienceReview=f.file('review.json',Buffer.from(JSON.stringify(review)));
  f.bundle.productTestEvidence=f.file('product-tests.json',Buffer.from(JSON.stringify({sourceDigest:f.current,command:'synthetic fixture only',environment:'node fixture',exitCode:0,result:'PASS',checks:['FUNCTIONAL','ACCESSIBILITY','PERFORMANCE'].map(kind=>({kind,result:'PASS',evidence:'synthetic assertion; no real qualification'}))})));
  Object.assign(f.data.findings[0],{kind:'VISUAL',priority:'LOW',evidenceRef:'ready-FINAL.png'});
  f.data.changeSummary={kind:'NO_CHANGE',rationale:'Synthetic contract fixture',addressedFindingIds:[]};f.save();syncLedger(ledger,frozen,f.data);
  f.data.iterationVerdict='COMPLETE';f.data.gates.experience='PASS';delete f.data.verdictReason;f.save();
  return {options:{...options,event:{...options.event,head:f.trust.head}},paths:{receipt:f.receipt,baseline,ledger,renderEvidence:null}};
 }
 return {options,paths,operator,approve,authKeys,final,beforeBundle};
}
test('operator signing derives a fresh before-only subject and chains canonical signatures through the existing protected gate',async()=>fixture(async f=>{
 const a=prepareOperatorFixture(f),request={stage:'PRE_EDIT_CAPTURE',paths:a.paths};
 const before=inspectSigningStage(a.options,request);
 assert.equal(before.state.status,'PRE_EDIT_BYTES_MATCHED');assert.equal(before.completionEligible,false);
 const signed=await signObservedStage(a.options,request,a.operator('collector'));
 assert.equal(signed.status,'SIGNED_OBSERVATION');assert.equal(signed.mutationAuthorized,false);
 const preEdit=signed.envelope;
 assert.equal(Date.parse(preEdit.payload.expiresAt)-Date.parse(preEdit.payload.issuedAt),7*86400000);
 assert.equal(signed.operatorApprovalHash,hashArtifact(signed.operatorApproval));
 await assert.rejects(signObservedStage(a.options,request,a.operator('collector',async()=>signed.operatorApproval)),/Exact independent observation/);
 assert.equal(verifyCurrentPreEdit(a.options,a.paths,preEdit).status,'CURRENT_PRE_EDIT_MATCHED');
 assert.equal(verifyCurrentPreEdit(a.options,a.paths,preEdit).mutationAuthorized,false);
 const target=a.final();
 assert.equal(verifyCurrentPreEdit(a.options,a.paths,preEdit).valid,false);
 const runtimeRequest={stage:'FINAL_RUNTIME',paths:target.paths,prior:{preEdit}};
 const runtime=(await signObservedStage(target.options,runtimeRequest,a.operator('collector'))).envelope;
 const experienceRequest={stage:'FINAL_EXPERIENCE',paths:target.paths,prior:{preEdit,runtime}};
 const experience=(await signObservedStage(target.options,experienceRequest,a.operator('reviewer'))).envelope;
 const authority=join(f.evidence,'authority.json');
 writeFileSync(authority,JSON.stringify({preEdit,runtime,experience}));
 const result=evaluateRegisteredConsumer(target.options,{proofOptions:{...target.paths,authority,proof:f.proof},createProof:true});
 assert.equal(result.status,'VERIFIED_COMPLETE',JSON.stringify(result));assert.equal(result.success,true);
},{consumer:true,registered:true}));

test('before-only observation fails closed for altered source, artifact bytes, ledger and operator confirmation',async()=>fixture(async f=>{
 const a=prepareOperatorFixture(f),req={stage:'PRE_EDIT_CAPTURE',paths:a.paths};
 await assert.rejects(signObservedStage(a.options,req,a.operator('reviewer')),/Wrong enrolled operator/);
 await assert.rejects(signObservedStage(a.options,req,{...a.operator('collector'),privateKey:f.trust.reviewer.privateKey}),/Key does not match/);
 await assert.rejects(signObservedStage(a.options,req,a.operator('collector',async()=>null)),/Signed operator approval/);
 await assert.rejects(signObservedStage(a.options,req,a.operator('collector',async({challenge})=>a.approve('collector',{...challenge,assertions:{...challenge.assertions,scopeVerified:false}}))),/Exact independent observation/);
 await assert.rejects(signObservedStage(a.options,req,a.operator('collector',async({challenge})=>a.approve('reviewer',challenge))),/Operator approval signature invalid/);
 await assert.rejects(signObservedStage(a.options,req,a.operator('collector',async({reviewHash,summary,challengeId})=>({reviewHash,challengeId,assertions:summary.subject.assertions,channelRef:'forged JSON'}))),/Signed operator approval/);
 const artifact=join(f.evidence,a.beforeBundle.captures[0].runtime.path),original=readFileSync(artifact);
 await assert.rejects(signObservedStage(a.options,req,a.operator('collector',async({challenge})=>{
  writeFileSync(artifact,'tampered');
  return a.approve('collector',challenge);
 })),/artifact bytes changed/);
 writeFileSync(artifact,original);
 const b=readFileSync(a.paths.bundle);writeFileSync(a.paths.bundle,JSON.stringify({...a.beforeBundle,captures:f.bundle.captures}));
 assert.throws(()=>inspectSigningStage(a.options,req),/expected BEFORE capture/);
 writeFileSync(a.paths.bundle,b);
 const ledger=readFileSync(a.paths.ledger);
 writeFileSync(a.paths.ledger,JSON.stringify({schemaVersion:1,events:[{type:'FOUND',id:'late',route:'draw',kind:'VISUAL',priority:'LOW',symptom:'new',acceptance:'fixed',evidenceRef:'ready-BEFORE.png'}]}));
 assert.throws(()=>inspectSigningStage(a.options,req),/complete frozen ledger/);
 writeFileSync(a.paths.ledger,ledger);
 writeFileSync(join(f.source,'app.js'),'changed');
 assert.throws(()=>inspectSigningStage(a.options,req),/not clean/);
},{consumer:true,registered:true}));

test('runtime and human experience signing refuse missing prior authority and stale or failing final evidence',async()=>fixture(async f=>{
 const a=prepareOperatorFixture(f);
 const preEdit=(await signObservedStage(a.options,{stage:'PRE_EDIT_CAPTURE',paths:a.paths},a.operator('collector'))).envelope;
 const target=a.final(),request={stage:'FINAL_RUNTIME',paths:target.paths,prior:{preEdit}};
 await assert.rejects(signObservedStage(target.options,{...request,prior:{}},a.operator('collector')),/preceding authority/);
 await assert.rejects(signObservedStage(target.options,{...request,prior:{preEdit:{...preEdit,signature:'A'.repeat(86)+'=='}}},a.operator('collector')),/Pre-edit signature/);
 f.data.gates.functional='NOT_VERIFIED';f.save();
 await assert.rejects(signObservedStage(target.options,request,a.operator('collector')),/Final receipt is not signable/);
 f.data.gates.functional='PASS';f.save();
 const runtime=(await signObservedStage(target.options,request,a.operator('collector'))).envelope;
 const experienceRequest={stage:'FINAL_EXPERIENCE',paths:target.paths,prior:{preEdit,runtime}};
 await assert.rejects(signObservedStage(target.options,experienceRequest,a.operator('collector')),/Wrong enrolled operator/);
 await assert.rejects(signObservedStage(target.options,{...experienceRequest,prior:{preEdit,runtime:preEdit}},a.operator('reviewer')),/Runtime chain/);
 await assert.rejects(signObservedStage(target.options,experienceRequest,a.operator('reviewer',async({challenge})=>{
  writeFileSync(target.paths.receipt,readFileSync(target.paths.receipt,'utf8')+'\n');
  return a.approve('reviewer',challenge);
 })),/Runtime chain|Evidence or event changed/);
},{consumer:true,registered:true}));

test('protected pre-edit reservation consumes the exact enrolled base once and never grants local mutation permission',async()=>fixture(async f=>{
 const a=prepareOperatorFixture(f),request={stage:'PRE_EDIT_CAPTURE',paths:a.paths};
 const signed=await signObservedStage(a.options,request,a.operator('collector'));
 const journal=join(f.root,'protected-journal');mkdirSync(journal);
 const reserve=(e=signed,runId='host-run-1',journalRoot=journal)=>reservePreEditRelease(a.options,a.paths,e,{journalRoot,runId});
 assert.throws(()=>reserve(signed,'run',f.evidence),/separate from candidate/);
 const aliasParent=join(f.root,'journal-alias');
 symlinkSync(journal,aliasParent,process.platform==='win32'?'junction':'dir');
 assert.throws(()=>reserve(signed,'run',aliasParent),/Invalid or aliased journal directory/);
 const actualParent=join(f.root,'journal-parent');mkdirSync(actualParent);mkdirSync(join(actualParent,'child'));
 const indirect=join(f.root,'journal-parent-alias');symlinkSync(actualParent,indirect,process.platform==='win32'?'junction':'dir');
 assert.throws(()=>reserve(signed,'run',join(indirect,'child')),/Invalid or aliased journal directory/);
 assert.throws(()=>reserve({...signed,operatorApproval:null}),/Invalid exact observation subject/);
 const forged=structuredClone(signed);forged.operatorApproval.signature='A'.repeat(86)+'==';
 assert.throws(()=>reserve(forged),/Operator approval signature invalid/);
 const r=reserve();
 assert.equal(r.status,'PRE_EDIT_RESERVED');assert.equal(r.mutationAuthorized,false);
 assert.equal(r.reservation.preEditAttestationHash,hashArtifact(signed.envelope));
 assert.equal(r.reservation.operatorApprovalHash,hashArtifact(signed.operatorApproval));
 const marker=join(journal,r.reservation.id+'.json');
 assert.deepEqual(JSON.parse(readFileSync(marker,'utf8')),r.reservation);
 const input=join(f.root,'reservation-input.json');
 writeFileSync(input,JSON.stringify({options:a.options,paths:a.paths,signed,journalRoot:journal}));
 const moduleUrl=new URL('../authority-host/pre-edit-reservation.mjs',import.meta.url).href;
 const script="import {readFileSync} from 'node:fs'; import {reservePreEditRelease} from "+JSON.stringify(moduleUrl)+"; const i=JSON.parse(readFileSync(process.argv[1],'utf8'));try{reservePreEditRelease(i.options,i.paths,i.signed,{journalRoot:i.journalRoot,runId:'new-process'});process.exitCode=2}catch(e){console.error(e.message);process.exitCode=1;}";
 const child=spawnSync(process.execPath,['--input-type=module','-e',script,input],{encoding:'utf8',timeout:30000,windowsHide:true});
 assert.equal(child.status,1,child.stderr);assert.match(child.stderr,/PRE_EDIT_RELEASE_ALREADY_RESERVED/);
 const renewed=await signObservedStage(a.options,request,a.operator('collector'));
 assert.throws(()=>reserve(renewed,'fresh-run'),/PRE_EDIT_RELEASE_ALREADY_RESERVED/);
 assert.deepEqual(JSON.parse(readFileSync(marker,'utf8')),r.reservation);
 writeFileSync(marker,'incomplete reservation');
 assert.throws(()=>reserve(signed,'after-crash'),/PRE_EDIT_RELEASE_ALREADY_RESERVED/);
},{consumer:true,registered:true}));

if(process.env.DWA_WINDOWS_BOUNDARY_LAB!==undefined)test('native protected write boundary lab consumes a real reservation before granting a fixed restricted service write',async()=>{
 assert.equal(process.platform,'win32');assert.equal(process.env.GITHUB_ACTIONS,'true');assert.equal(process.env.RUNNER_OS,'Windows');
 const expected=join(process.env.ProgramData,'AgentHubDwaCustodyLab','write-boundary');
 const root=realpathSync(expected);
 assert.equal(root.toLowerCase(),process.env.DWA_WINDOWS_BOUNDARY_LAB.toLowerCase());
 const controller=join(root,'..','runtime','DwaCustodyLab.exe');
 await fixture(async f=>{
  const a=prepareOperatorFixture(f);
  const signed=await signObservedStage(a.options,{stage:'PRE_EDIT_CAPTURE',paths:a.paths},a.operator('collector'));
  const journal=join(root,'journal'),input=join(journal,'reservation-input.json'),product=join(f.source,'app.js');
  const reserveInput=s=>writeFileSync(input,JSON.stringify({options:a.options,paths:a.paths,signed:s}));
  const run=()=>spawnSync(controller,['--write-boundary-controller'],{encoding:'utf8',timeout:120000,windowsHide:true});
  const bad=structuredClone(signed);bad.operatorApproval.signature='A'.repeat(86)+'==';
  reserveInput(bad);
  let result=run();
  assert.equal(result.status,1,result.stderr||String(result.error));assert.match(result.stderr,/reservation_denied: Operator approval signature invalid/);
  assert.equal(readFileSync(product,'utf8'),'export const ui = 1;');
  assert.equal(readdirSync(journal).filter(p=>/^[a-f0-9]{64}\.json$/.test(p)).length,0);
  reserveInput(signed);result=run();
  assert.equal(result.status,0,result.stderr||String(result.error));assert.match(result.stdout,/real reservation followed by restricted service write and ACL revocation/);
  assert.equal(readFileSync(product,'utf8'),'export const ui = 2;');
  const marker=readdirSync(journal).filter(p=>/^[a-f0-9]{64}\.json$/.test(p));
  assert.equal(marker.length,1);
  const original=readFileSync(join(journal,marker[0]),'utf8');
  assert.equal(JSON.parse(original).preEditAttestationHash,hashArtifact(signed.envelope));
  f.git('checkout','--','app.js');
  result=run();
  assert.equal(result.status,1,result.stderr||String(result.error));assert.match(result.stderr,/PRE_EDIT_RELEASE_ALREADY_RESERVED/);
  assert.equal(readFileSync(product,'utf8'),'export const ui = 1;');
  assert.equal(readFileSync(join(journal,marker[0]),'utf8'),original);
  console.log('PASS native write boundary: invalid approval denied, reserved service write, revoked ACL, replay denied after reset');
 },{consumer:true,registered:true,hostedLabRoot:root});
});
