import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import { hashArtifact } from '../scripts/validate-design-decision.mjs';
import { snapshotRootedSource } from '../scripts/project-source-snapshot.mjs';
import { inspectStateEvidence } from '../scripts/state-render-evidence.mjs';
import { LENSES, RUBRIC_VERSION, buildExperienceReviewRequest } from '../scripts/experience-review.mjs';
import { initializeLedger, readLedger, makeLedgerBaseline, syncLedger } from '../scripts/findings-ledger.mjs';
import { decideRepairLoop } from '../scripts/repair-loop-controller.mjs';
import { runGate, checkProof } from '../scripts/run-iteration-gate.mjs';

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
function fixture(fn) {
  const root=mkdtempSync(join(tmpdir(),'dwa-state-proof-'));
  try {
    const source=join(root,'source'), evidence=join(root,'evidence');
    mkdirSync(source); mkdirSync(evidence);
    writeFileSync(join(source,'app.js'),'export const ui = 1;');
    writeFileSync(join(source,'board.glb'),'asset-one');
    const beforeDigest=snapshotRootedSource(source).sha256;
    writeFileSync(join(source,'app.js'),'export const ui = 2;');
    const current=snapshotRootedSource(source).sha256;
    const record=JSON.parse(readFileSync(new URL('../presets/structural-design-decision.example.json',import.meta.url),'utf8'));
    const s=record.packet.structuralEvidence;
    const file=(path,bytes)=>{writeFileSync(join(evidence,path),bytes);return {path,sha256:sha(bytes)};};
    const baseline=file('before-inspection.json',Buffer.from('{"synthetic":true}'));
    s.baseline={sourceDigest:beforeDigest,evidenceHash:baseline.sha256,evidenceRef:baseline.path};
    s.riskInput.baseline.evidenceRef=baseline.path;
    s.inventory.sourceDigest=beforeDigest;
    for (const [i,d] of record.packet.directions.entries()) {
      const artifact=file('concept-'+i+'.png',png(64,48,70+i));
      d.comparison.evidence=[{ref:artifact.path,sha256:artifact.sha256}];
    }
    const captures=[];
    for(const [i,row] of s.stateMatrix.entries()) {
      row.captureContext={width:64,height:48,pixelRatio:1,platform:'web',theme:'dark',locale:'de-DE',role:'player',input:'keyboard',motion:'normal',dataKey:'fixture-1'};
      row.transition=false;
      for(const [j,phase] of ['BEFORE','FINAL'].entries()) {
        const image=file(row.id+'-'+phase+'.png',png(64,48,i*10+j+1));
        const metadata={stateId:row.id,phase,surfaceId:row.surfaceId,state:row.state,viewport:row.viewport,
          context:row.captureContext,sourceDigest:phase==='BEFORE'?beforeDigest:current,
          command:'synthetic test fixture',environment:'node fixture',assertion:'declared state observed',result:'PASS'};
        const runtime=file(row.id+'-'+phase+'.json',Buffer.from(JSON.stringify(metadata)));
        captures.push({...metadata,image,runtime,transitionFrames:[]});
      }
    }
    record.decision.checkpointHash=hashArtifact(record.packet);
    record.decision.briefHash=hashArtifact(record.packet.brief);
    Object.assign(record.preEditCheckpoint,{checkpointHash:hashArtifact(record.packet),decisionHash:hashArtifact(record.decision),baselineHash:hashArtifact(s.baseline),sourceDigest:beforeDigest});
    const bundle={schemaVersion:1,decisionRecord:record,captures};
    const receipt=join(evidence,'receipt.json'), proof=join(evidence,'proof.json');
    const data={schemaVersion:2,iterationVerdict:'PARTIAL',verdictReason:'Independent review not available',gates:{render:'PASS',functional:'PASS',experience:'NOT_VERIFIED'},scope:[{route:'draw',task:'Review draw',coverage:'INSPECTED',semantics:{applicable:false,reason:'Synthetic fixture'}}],findings:[{id:'D1',route:'draw',symptom:'Existing draw controls',acceptance:'Clear controls',decision:'KEEP',disposition:'KEEP_JUSTIFIED',justification:'Retained in synthetic fixture',after:{ref:'ready-FINAL.png'}}],openCarryover:[]};
    function save(){const bytes=Buffer.from(JSON.stringify(bundle));writeFileSync(join(evidence,'bundle.json'),bytes);data.stateEvidence={path:'bundle.json',sha256:sha(bytes)};writeFileSync(receipt,JSON.stringify(data));}
    save();
    return fn({root,source,evidence,receipt,proof,data,bundle,save,current,file,options:{receipt,proof,sourceRoot:source,workspaceCwd:source}});
  } finally {rmSync(root,{recursive:true,force:true});}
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
  f.save();assert.match(inspect(f).problems.join('; '),/transition/i);
}));
test('v2 valid PARTIAL proof rechecks artifact bytes and rejects changed binary asset',()=>fixture(f=>{
  const ran=runGate(f.options);assert.equal(ran.exitCode,0,JSON.stringify(ran.proof.result));assert.equal(ran.proof.schemaVersion,3);
  const check=()=>checkProof({...f.options,checkProof:f.proof});
  assert.equal(check().valid,true,check().issues.join('; '));assert.equal(check().completionEligible,false);
  writeFileSync(join(f.source,'board.glb'),'asset-two');
  assert.equal(check().valid,false);
}));
test('new structural COMPLETE is blocked until independent authority and review exist',()=>fixture(f=>{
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
  const input=join(f.root,'browser-rows.json');writeFileSync(input,JSON.stringify(f.bundle.captures));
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
  target.image=f.file('reencoded.png',altered);f.save();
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

function attachReview(f,negative=false) {
  const request=buildExperienceReviewRequest(f.bundle,f.current);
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
  const c=f.bundle.captures[0];c.image=f.file(c.image.path,png(64,48,95));f.save();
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
