import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {deflateSync} from 'node:zlib';
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync,rmSync,realpathSync,existsSync,symlinkSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {pngDimensions} from '../scripts/concept-png.mjs';
import {handleStop} from '../scripts/codex-stop-gate.mjs';
import {recordTurnHook,readTurnContext} from '../scripts/codex-turn-context.mjs';
import {tmpdir} from 'node:os';
import {spawnSync,spawn} from 'node:child_process';
import {arm,approve,beforeTool,sandboxCommand,inspectPhaseForStop,recover,requalify,reviewConcepts,conceptHandoff,advanceConcepts,delegateReviewRequests,delegatedReviewRequest,parseOwnerApproval,captureOwnerTurnApproval,ownerApprovalRequest,handoffRequest} from '../scripts/codex-preedit-guard.mjs';
import {runIndependentConceptReview} from '../scripts/independent-concept-review.mjs';
import {snapshotProjectSource} from '../scripts/project-source-snapshot.mjs';
import {hashArtifact} from '../scripts/validate-design-decision.mjs';
import {syntheticConceptReview,syntheticSceneScans,syntheticSceneContexts} from './helpers/synthetic-concept-review.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
function chunk(type,bytes){
 const body=Buffer.concat([Buffer.from(type),bytes]);let crc=0xffffffff;
 for(const b of body){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
 const len=Buffer.alloc(4),tail=Buffer.alloc(4);len.writeUInt32BE(bytes.length);tail.writeUInt32BE((crc^0xffffffff)>>>0);
 return Buffer.concat([len,body,tail]);
}
function png(seed){
 const header=Buffer.alloc(13);header.writeUInt32BE(64);header.writeUInt32BE(48,4);header[8]=8;header[9]=2;
 const bytes=Buffer.alloc((64*3+1)*48);
 for(let y=0;y<48;y++)for(let x=0;x<64*3;x++)bytes[y*(64*3+1)+1+x]=(x+y+seed)%256;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(bytes)),chunk('IEND',Buffer.alloc(0))]);
}
function fixture(run,{real=false}={}){
 const root=mkdtempSync(join(real?process.env.LOCALAPPDATA:tmpdir(),'dwa-preedit-'));
 try{
  const project=join(root,'product'),scratch=join(root,'scratch'),control=join(root,'control');
  mkdirSync(project);mkdirSync(control);
  const git=spawnSync('git',['init','--template=','-q',project],{encoding:'utf8',windowsHide:true});
  assert.equal(git.status,0,git.stderr);
  writeFileSync(join(project,'README.md'),'original source');
  const sourceDigest=snapshotProjectSource(project).sha256;
  const stateFile=join(control,sha(process.platform==='win32'?realpathSync.native(project).toLowerCase():realpathSync.native(project))+'.json');
  let state;
  if(real)state=arm({project,scratch,root:control,codex:process.env.DWA_TEST_CODEX_EXE,shell:process.env.DWA_TEST_PWSH_EXE});
  else{
   mkdirSync(join(scratch,'evidence'),{recursive:true});
   state={schemaVersion:1,id:'fixture-id',project:realpathSync.native(project),scratch:realpathSync.native(scratch),codex:process.execPath,shell:process.execPath,phase:'EXPLORING',sourceDigest,session:null,turn:null};
   writeFileSync(stateFile,JSON.stringify(state));
  }
  const opts={root:control},event={hook_event_name:'PreToolUse',cwd:project,session_id:'fixture-session',turn_id:'exploration-turn'};
  const hook=(tool_name,tool_input={},extra={})=>beforeTool({...event,tool_name,tool_input,...extra},opts).hookSpecificOutput;
  const readState=()=>JSON.parse(readFileSync(stateFile,'utf8'));
  return run({root,project,scratch,control,state,stateFile,opts,event,hook,readState,approve:()=>approve({project,root:control,manualReview:"fixture-only"})});
 }finally{rmSync(root,{recursive:true,force:true});}
}
function validRecord(f){
 const record=JSON.parse(readFileSync(new URL('../presets/structural-design-decision.example.json',import.meta.url),'utf8'));
 const packet=record.packet,s=packet.structuralEvidence;
 const file=(path,bytes)=>{writeFileSync(join(f.scratch,'evidence',path),bytes);return {path,sha256:sha(bytes)};};
 const baseline=file('inspection.json',Buffer.from('{}'));
 s.baseline={sourceDigest:f.state.sourceDigest,evidenceRef:baseline.path,evidenceHash:baseline.sha256};
 s.riskInput.baseline.evidenceRef=baseline.path;s.inventory.sourceDigest=f.state.sourceDigest;
 for(const [i,row] of s.stateMatrix.entries())row.conceptBefore=file(row.id+'-before.png',png(10+i));
 for(const [i,d] of packet.directions.entries())d.comparison.evidence=s.stateMatrix.map((row,j)=>{const a=file('concept-'+i+'-'+j+'.png',png(50+i*10+j));return {ref:a.path,sha256:a.sha256,stateId:row.id};});
 s.sceneScans=syntheticSceneScans(packet,file);
 syntheticSceneContexts(packet,file,seed=>png(seed));
 record.decision.checkpointHash=hashArtifact(packet);record.decision.briefHash=hashArtifact(packet.brief);
 Object.assign(record.preEditCheckpoint,{checkpointHash:hashArtifact(packet),decisionHash:hashArtifact(record.decision),baselineHash:hashArtifact(s.baseline),sourceDigest:s.baseline.sourceDigest,conceptReview:syntheticConceptReview(packet,record.decision,hashArtifact(packet))});
 for(const [name,value] of [['direction-set.json',packet],['decision.json',record.decision],['checkpoint.json',record.preEditCheckpoint]])file(name,Buffer.from(JSON.stringify(value)));
 return record;
}
const isDenied=r=>assert.equal(r?.permissionDecision,'deny');
test('unarmed workspace and unrelated tools are unaffected',()=>fixture(f=>{
 assert.equal(f.hook('apply_patch',{}, {cwd:f.root}),undefined);
 assert.equal(f.hook('view_image'),undefined);
 isDenied(f.hook('Bash',{command:'anything',workdir:f.project},{cwd:f.root}));
}));
test('armed phase denies production patch and opaque tools, and rewrites actual shell to isolated wrapper',()=>fixture(f=>{
 for(const name of ['apply_patch','functions.exec','mcp__filesystem__write_file','spawn_agent'])isDenied(f.hook(name));
 const command='Set-Content README.md bad';
 const r=f.hook('Bash',{command});
 assert.equal(r.permissionDecision,'allow');
 assert.match(r.updatedInput.command,/codex-preedit-guard\.mjs" sandbox /);
 assert.ok(!r.updatedInput.command.includes(command));
 const payload=JSON.parse(Buffer.from(r.updatedInput.command.split(' ').at(-1),'base64url'));
 assert.equal(payload.command,command);assert.equal(payload.id,f.state.id);
 assert.equal(f.readState().session,f.event.session_id);
 isDenied(f.hook('Bash',{command,sandbox_permissions:'require_escalated'}));
 isDenied(f.hook('Bash',{command,workdir:f.root}));
 isDenied(f.hook('apply_patch',{},{session_id:'other'}));
}));
test('approval requires complete rendered evidence and current source; release is session and turn scoped',()=>fixture(f=>{
 isDenied(f.hook('apply_patch'));
 assert.throws(f.approve);
 validRecord(f);
 assert.equal(f.approve().phase,'APPROVED');
 assert.equal(f.hook('view_image'),undefined);assert.equal(f.readState().phase,'APPROVED');
 isDenied(f.hook('apply_patch',{},{session_id:'other'}));
 assert.equal(f.hook('apply_patch',{},{turn_id:'implementation-turn'}),undefined);
 assert.equal(f.readState().phase,'IMPLEMENTING');
 assert.equal(f.readState().approval.authority,'LOCAL_OPERATOR_NOT_SIGNED');
 assert.equal(f.hook('Bash',{command:'normal'},{turn_id:'implementation-turn'}),undefined);
 isDenied(f.hook('apply_patch',{},{turn_id:'unrelated-turn'}));
}));
test('changed project before approval or before first write blocks release',()=>{
 fixture(f=>{isDenied(f.hook('apply_patch'));validRecord(f);writeFileSync(join(f.project,'README.md'),'changed');assert.throws(f.approve,/PRE_EDIT_SOURCE_CHANGED/);});
 fixture(f=>{isDenied(f.hook('apply_patch'));validRecord(f);f.approve();writeFileSync(join(f.project,'README.md'),'changed');isDenied(f.hook('apply_patch'));assert.equal(f.readState().phase,'APPROVED');});
});
test('tampered concept bytes after approval cannot release production writes',()=>fixture(f=>{
 isDenied(f.hook('apply_patch'));validRecord(f);f.approve();
 writeFileSync(join(f.scratch,'evidence','concept-0-0.png'),png(99));
 isDenied(f.hook('apply_patch'));assert.equal(f.readState().phase,'APPROVED');
}));
test('parallel transition lock refuses competing phase updates',()=>fixture(f=>{
 mkdirSync(f.stateFile+'.lock');
 isDenied(f.hook('apply_patch'));
 assert.equal(f.readState().session,null);
}));
test('actual Windows sandbox runner allows prototype writes but rejects project and guard state changes',{
 skip:process.platform!=='win32'||!process.env.DWA_TEST_CODEX_EXE||!process.env.DWA_TEST_PWSH_EXE
},()=>fixture(f=>{
 assert.equal(f.state.sandboxProbe.scratch,true);
 const command="Set-Content -LiteralPath (Join-Path $env:DWA_SCRATCH_ROOT 'prototype.txt') -Value 'ok'; try { Set-Content -LiteralPath (Join-Path $env:DWA_PROJECT_ROOT 'README.md') -Value 'bad' -ErrorAction Stop; exit 9 } catch { }; try { Set-Content -LiteralPath '"+f.stateFile.replaceAll("'","''")+"' -Value 'bad' -ErrorAction Stop; exit 8 } catch { }; exit 0";
 const rewrite=f.hook('Bash',{command});
 assert.equal(rewrite.permissionDecision,'allow',JSON.stringify(rewrite));
 const payload=rewrite.updatedInput.command.split(' ').at(-1);
 assert.equal(sandboxCommand(payload,f.control),0);
 assert.equal(readFileSync(join(f.project,'README.md'),'utf8'),'original source');
 assert.match(readFileSync(join(f.scratch,'prototype.txt'),'utf8'),/ok/);
 assert.equal(f.readState().phase,'EXPLORING');
},{real:true}));

test('Stop recognizes a real unchanged exploration pause without certifying a final design',async()=>{
 fixture(f=>{
  isDenied(f.hook('apply_patch'));
  const event={...f.event,hook_event_name:'Stop'};
  assert.equal(inspectPhaseForStop(event,f.opts).status,'PRE_EDIT_AWAITING_APPROVAL');
  assert.equal(inspectPhaseForStop({...event,session_id:'other'},f.opts),null);
  writeFileSync(join(f.project,'README.md'),'outside modification');
  assert.equal(inspectPhaseForStop(event,f.opts).status,'PRE_EDIT_SOURCE_CHANGED');
 });
 const awaiting=await fixture(f=>{
  isDenied(f.hook('apply_patch'));
  return handleStop({...f.event,hook_event_name:'Stop',transcript_path:null,last_assistant_message:'PRE_EDIT_AWAITING_APPROVAL: actual concepts ready'},{preEditRoot:f.control});
 });
 assert.equal(awaiting.status,'PRE_EDIT_AWAITING_APPROVAL');assert.equal(awaiting.continue,true);assert.equal(awaiting.proofStatus,'NOT_CHECKED');
 const wrong=await fixture(f=>{
  isDenied(f.hook('apply_patch'));
  return handleStop({...f.event,hook_event_name:'Stop',transcript_path:null,last_assistant_message:'COMPLETE: done'},{preEditRoot:f.control});
 });
 assert.equal(wrong.decision,'block');assert.equal(wrong.status,'PRE_EDIT_AWAITING_APPROVAL');
});

test('actual sandbox ignores candidate-local config and produces browser and Blender PNGs',{
 skip:process.platform!=='win32'||!process.env.DWA_TEST_CODEX_EXE||!process.env.DWA_TEST_PWSH_EXE||!process.env.DWA_TEST_PLAYWRIGHT_ROOT||!process.env.DWA_TEST_BLENDER_EXE
},()=>fixture(f=>{
 const quote=s=>"'"+s.replaceAll("'","''")+"'";
 // A candidate-local config must never affect the trusted runner profile.
 mkdirSync(join(f.scratch,'.codex'));
 writeFileSync(join(f.scratch,'.codex','config.toml'),'invalid local configuration intentionally ignored');
 const run=command=>{
  const r=f.hook('Bash',{command});
  assert.equal(r.permissionDecision,'allow',JSON.stringify(r));
  assert.equal(sandboxCommand(r.updatedInput.command.split(' ').at(-1),f.control),0);
 };
 const output=join(f.scratch,'browser.png');
 const browserScript=join(f.scratch,'browser.mjs');
 const pw=pathToFileURL(join(process.env.DWA_TEST_PLAYWRIGHT_ROOT,'index.mjs')).href;
 writeFileSync(browserScript,"import {chromium} from "+JSON.stringify(pw)+";import {createServer} from 'node:http';const server=createServer((req,res)=>{res.setHeader('content-type','text/html');res.end('<main style=\"background:#152034;color:white;padding:2rem\"><h1>Isolated concept</h1><button>Select</button></main>');});const browser=await chromium.launch({channel:'chrome',headless:true});try{await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok);});const p=await browser.newPage({viewport:{width:640,height:480}});await p.goto('http://127.0.0.1:'+server.address().port);await p.screenshot({path:"+JSON.stringify(output)+"});}finally{await browser.close();server.close();}");
 run('& '+quote(process.execPath)+' '+quote(browserScript)+'; exit $LASTEXITCODE');
 const browser=pngDimensions(readFileSync(output));
 assert.equal(browser.width,640);assert.equal(browser.height,480);
 const blenderScript=join(f.scratch,'blender.py'),blenderImage=join(f.scratch,'blender.png');
 writeFileSync(blenderScript,["import bpy","s=bpy.context.scene","s.render.engine='CYCLES'","s.cycles.device='CPU'","s.cycles.samples=1","s.render.resolution_x=128","s.render.resolution_y=128","s.render.resolution_percentage=100","s.render.image_settings.file_format='PNG'","s.render.image_settings.color_mode='RGB'","s.render.filepath="+JSON.stringify(blenderImage.replaceAll("\\","/")),"bpy.ops.render.render(write_still=True)"].join('\n'));
 run("$env:BLENDER_USER_CONFIG=Join-Path $env:DWA_SCRATCH_ROOT 'blender-config'; & "+quote(process.env.DWA_TEST_BLENDER_EXE)+" --background --factory-startup --disable-autoexec --python-exit-code 1 --python "+quote(blenderScript)+"; exit $LASTEXITCODE");
 const image=pngDimensions(readFileSync(blenderImage));
 assert.equal(image.width,128);assert.equal(image.height,128);
 assert.equal(readFileSync(join(f.project,'README.md'),'utf8'),'original source');
},{real:true}));

test('all-zero state stays locked and explicit recovery preserves the corrupt bytes', {skip:process.platform!=='win32'},()=>fixture(f=>{
 const bytes=Buffer.alloc(751);
 writeFileSync(f.stateFile,bytes);
 const denied=f.hook('Bash',{command:'Get-Content README.md'});
 isDenied(denied);assert.match(denied.permissionDecisionReason,/PRE_EDIT_STATE_CORRUPT/);
 assert.equal(inspectPhaseForStop({...f.event,hook_event_name:'Stop'},f.opts).status,'PRE_EDIT_STATE_UNVERIFIED');
 const options={project:f.project,scratch:join(f.root,'recovered'),root:f.control,codex:process.execPath,shell:process.execPath,expectedSource:f.state.sourceDigest,corruptSha256:sha(bytes),probe:()=>({synthetic:true})};
 assert.throws(()=>recover({...options,corruptSha256:'0'.repeat(64)}),/bytes changed/);
 assert.throws(()=>recover({...options,expectedSource:'0'.repeat(64)}),/PRE_EDIT_SOURCE_CHANGED/);
 assert.deepEqual(readFileSync(f.stateFile),bytes);
 const result=recover(options);
 assert.deepEqual(readFileSync(result.corruptBackup),bytes);
 assert.equal(result.phase,'EXPLORING');assert.equal(result.session,null);
 assert.notEqual(result.id,f.state.id);assert.equal(result.approval,undefined);
 assert.equal(f.readState().sourceDigest,f.state.sourceDigest);
 assert.throws(()=>recover(options),/bytes changed/);
 isDenied(f.hook('apply_patch'));
}));

test('failed recovery probe cannot unlock the project', {skip:process.platform!=='win32'},()=>fixture(f=>{
 const bytes=Buffer.alloc(751);writeFileSync(f.stateFile,bytes);
 const options={project:f.project,scratch:join(f.root,'failed'),root:f.control,codex:process.execPath,shell:process.execPath,expectedSource:f.state.sourceDigest,corruptSha256:sha(bytes),probe:()=>{throw Error('probe failed');}};
 assert.throws(()=>recover(options),/probe failed/);
 assert.deepEqual(readFileSync(f.stateFile),bytes);
 isDenied(f.hook('apply_patch'));
}));

test('valid approval state is never restored or reset through corrupt-state recovery', {skip:process.platform!=='win32'},()=>fixture(f=>{
 isDenied(f.hook('apply_patch'));validRecord(f);f.approve();
 const bytes=readFileSync(f.stateFile);
 assert.throws(()=>recover({project:f.project,scratch:join(f.root,'recovered'),root:f.control,codex:process.execPath,shell:process.execPath,expectedSource:f.state.sourceDigest,corruptSha256:sha(bytes),probe:()=>({synthetic:true})}),/refuses a valid phase/);
 assert.deepEqual(readFileSync(f.stateFile),bytes);
}));

test('runtime requalification is capability-based, preserves the source and old scratch, and keeps the guard closed on failure',{skip:process.platform!=='win32'},()=>fixture(f=>{
 const previous=readFileSync(f.stateFile);
 const options={project:f.project,scratch:join(f.root,'new-runtime'),root:f.control,codex:process.execPath,shell:process.execPath,probe:()=>{throw Error('new runtime failed');}};
 assert.throws(()=>requalify(options),/new runtime failed/);
 assert.deepEqual(readFileSync(f.stateFile),previous);
 const updated=requalify({...options,scratch:join(f.root,'qualified-runtime'),probe:()=>({synthetic:true})});
 assert.equal(updated.sourceDigest,f.state.sourceDigest);
 assert.equal(updated.previousScratchPreserved,f.state.scratch);
 assert.ok(existsSync(f.state.scratch));
 assert.notEqual(updated.id,f.state.id);
 assert.equal(updated.session,null);
 assert.equal(updated.phase,'EXPLORING');
 assert.equal(updated.approval,undefined);
 isDenied(f.hook('apply_patch'));
 assert.throws(()=>requalify({...options,scratch:join(f.root,'another-runtime')}),/unbound exploration/);
}));

test('runtime requalification rejects a changed source or prior approval',{skip:process.platform!=='win32'},()=>{
 fixture(f=>{
  writeFileSync(join(f.project,'README.md'),'changed');
  assert.throws(()=>requalify({project:f.project,scratch:join(f.root,'new'),root:f.control,codex:process.execPath,shell:process.execPath,probe:()=>({})}),/PRE_EDIT_SOURCE_CHANGED/);
 });
 fixture(f=>{
  isDenied(f.hook('apply_patch'));validRecord(f);f.approve();
  const previous=readFileSync(f.stateFile);
  assert.throws(()=>requalify({project:f.project,scratch:join(f.root,'new'),root:f.control,codex:process.execPath,shell:process.execPath,probe:()=>({})}),/unbound exploration/);
  assert.deepEqual(readFileSync(f.stateFile),previous);
 });
});

test('external review is mandatory for normal approval; agent-declared metadata is insufficient',()=>fixture(f=>{
 isDenied(f.hook('apply_patch'));validRecord(f);
 assert.throws(()=>approve({project:f.project,root:f.control}),/PRE_EDIT_EXTERNAL_REVIEW_REQUIRED/);
 assert.equal(f.readState().phase,'EXPLORING');
}));
test('independent host result binds exact packet, reviewer session and selection before release',()=>fixture(f=>{
 isDenied(f.hook('apply_patch'));
 const record=validRecord(f);
 const review=syntheticConceptReview(record.packet,record.decision,hashArtifact(record.packet));
 review.reviewer={runId:'fresh-reviewer-session',implementerRunId:f.event.session_id,channelRef:'local-review:synthetic',context:'FRESH_SESSION'};
 const r=reviewConcepts({project:f.project,root:f.control,run:({packet})=>({schemaVersion:1,packetHash:hashArtifact(packet),sourceDigest:f.state.sourceDigest,status:'REVIEW_READY',review})});
 assert.equal(r.status,'REVIEW_READY');assert.equal(f.readState().phase,'EXPLORING');
 assert.throws(f.approve,/PRE_EDIT_EXTERNAL_REVIEW_MISMATCH/);
 record.preEditCheckpoint.conceptReview=review;
 writeFileSync(join(f.scratch,'evidence','checkpoint.json'),JSON.stringify(record.preEditCheckpoint));
 assert.equal(approve({project:f.project,root:f.control}).approval.authority,'LOCAL_INDEPENDENT_SESSION_NOT_SIGNED');
 writeFileSync(r.resultPath,'{}');
 isDenied(f.hook('apply_patch',{}, {turn_id:'implementation-turn'}));
 assert.equal(f.readState().phase,'APPROVED');
}));
test('external rejection cannot be bypassed by a self-authored or manual-review declaration',()=>fixture(f=>{
 isDenied(f.hook('apply_patch'));const record=validRecord(f);
 const r=reviewConcepts({project:f.project,root:f.control,run:({packet})=>({schemaVersion:1,packetHash:hashArtifact(packet),sourceDigest:f.state.sourceDigest,status:'REWORK_REQUIRED',review:null})});
 assert.equal(r.status,'REWORK_REQUIRED');
 assert.throws(f.approve,/PRE_EDIT_EXTERNAL_REVIEW_REQUIRED/);assert.equal(f.readState().phase,'EXPLORING');
}));
test('review does not bind a verdict when the packet changes during independent inspection',()=>fixture(f=>{
 isDenied(f.hook('apply_patch'));validRecord(f);
 assert.throws(()=>reviewConcepts({project:f.project,root:f.control,run:({packet})=>{
  const changed=structuredClone(packet);changed.recommendation=changed.recommendation==='A'?'B':'A';
  writeFileSync(join(f.scratch,'evidence','direction-set.json'),JSON.stringify(changed));
  return {schemaVersion:1,packetHash:hashArtifact(packet),sourceDigest:f.state.sourceDigest,status:'REWORK_REQUIRED',review:null};
 }}),/PRE_EDIT_CONCEPT_CHANGED/);
 assert.equal(f.readState().phase,'EXPLORING');assert.equal(f.readState().review.status,'REVIEW_RUNNING');
}));
test('old packet fails before invoking the external model',()=>fixture(f=>{
 isDenied(f.hook('apply_patch'));const record=validRecord(f);
 delete record.packet.structuralEvidence.sceneIntents;
 writeFileSync(join(f.scratch,'evidence','direction-set.json'),JSON.stringify(record.packet));
 const r=reviewConcepts({project:f.project,root:f.control,run:()=>{throw Error('must not invoke');}});
 assert.equal(r.status,'REWORK_REQUIRED');assert.match(r.errors.join('; '),/SCENE_INTENT_REQUIRED/);
 assert.equal(f.readState().phase,'EXPLORING');
}));

test('review runner snapshots verified bytes, withholds recommendation in visual pass and binds the later assessment',()=>fixture(f=>{
 const record=validRecord(f);
 const root=join(f.control,'review-fixture');mkdirSync(root);
 const r=runIndependentConceptReview({packet:record.packet,evidenceRoot:join(f.scratch,'evidence'),reviewRoot:root,codex:process.execPath,implementerSession:'builder-thread',invoke:({stage,prompt,images,schema})=>{
  assert.ok(images.every(p=>existsSync(p)&&dirname(realpathSync.native(p))===realpathSync.native(root)));
  const manifest=JSON.parse(readFileSync(join(root,'manifest.json'),'utf8'));
  assert.equal(manifest.labels.length,images.length);
  for(const [i,p] of images.entries())assert.ok(pngDimensions(readFileSync(p)).width>0);
  if(stage==='visual'){
   assert.ok(!prompt.includes(record.packet.directions[0].structuralModel));
   assert.ok(!prompt.includes('"recommendation"'));
   assert.ok(!Object.hasOwn(schema.properties,'selectedDirectionId'));
   return {threadId:'visual-thread',value:{observations:manifest.labels.map(l=>({imageId:l.imageId,observation:'Synthetic image fixture'})),concerns:[]}};
  }
  assert.ok(prompt.includes('Independent visual observations'));
  assert.ok(prompt.includes(record.packet.directions[0].structuralModel));
  const review=syntheticConceptReview(record.packet,record.decision,hashArtifact(record.packet));
  return {threadId:'assessment-thread',value:{selectedDirectionId:record.decision.selectedDirectionId,checks:review.checks,directions:review.directions.map(({artifactRefs,...x})=>x),contextAssessments:review.contextAssessments,productionObligations:[],summary:'Synthetic assessment only'}};
 }});
 assert.equal(r.status,'REVIEW_READY');
 assert.equal(r.visualRunId,'visual-thread');assert.equal(r.reviewRunId,'assessment-thread');
 assert.equal(r.review.reviewer.implementerRunId,'builder-thread');
 assert.ok(existsSync(join(root,'review.json')));
}));

test('bound exploration stays usable during a concurrent phase lock without allowing production writes',()=>fixture(f=>{
 isDenied(f.hook('apply_patch'));
 const original=readFileSync(f.stateFile);
 mkdirSync(f.stateFile+'.lock');
 assert.equal(f.hook('view_image'),undefined);
 assert.equal(f.hook('Bash',{command:'Get-Content README.md'}).permissionDecision,'allow');
 isDenied(f.hook('apply_patch'));
 isDenied(f.hook('Bash',{command:'anything'},{turn_id:'new-turn'}));
 isDenied(f.hook('Bash',{command:'anything'},{session_id:'other'}));
 assert.deepEqual(readFileSync(f.stateFile),original);
}));

// A synthetic host validates transport/cache behavior, never visual quality.
test('review reuses only identical image bytes and exact current evidence, and keeps rejection on cache hit',()=>fixture(f=>{
 const record=validRecord(f),packet=record.packet;
 const base={packet,evidenceRoot:join(f.scratch,'evidence'),codex:process.execPath,implementerSession:'builder-thread'};
 let calls=[],serial=0;
 const invoke=({stage,prompt,images})=>{
  calls.push({stage,count:images.length});
  const threadId='review-thread-'+(++serial);
  if(stage==='visual'){
   const labels=JSON.parse(prompt.split('Capture labels (attachments in this order): ').at(-1));
   assert.equal(labels.length,images.length);
   return {threadId,value:{observations:labels.map(x=>({imageId:x.imageId,observation:'Synthetic observed image'})),concerns:[]}};
  }
  const r=syntheticConceptReview(packet,record.decision,hashArtifact(packet));
  return {threadId,value:{selectedDirectionId:'REWORK_REQUIRED',checks:r.checks,directions:r.directions.map(({artifactRefs,...x})=>x),contextAssessments:r.contextAssessments,productionObligations:[],summary:'Synthetic unresolved issue'}};
 };
 const run=(name,previous)=>{const root=join(f.control,name);mkdirSync(root);const receipt=runIndependentConceptReview({...base,reviewRoot:root,previous,invoke});return {root,receipt};};
 const first=run('review-first');assert.equal(first.receipt.efficiency.modelCalls,2);
 const second=run('review-second',first);assert.equal(second.receipt.status,'REWORK_REQUIRED');assert.equal(second.receipt.efficiency.modelCalls,0);assert.equal(calls.length,2);
 assert.equal(second.receipt.modelUsage.totals.input_tokens,0);
 assert.equal(second.receipt.modelUsage.totals.output_tokens,0);
 const artifact=packet.directions[1].comparison.evidence[0],bytes=png(234);
 writeFileSync(join(base.evidenceRoot,artifact.ref),bytes);artifact.sha256=sha(bytes);
 const third=run('review-third',second);
 assert.equal(third.receipt.efficiency.newVisualImages,1);assert.equal(third.receipt.efficiency.modelCalls,2);assert.equal(calls.at(-2).count,1);
 assert.ok(third.receipt.efficiency.reusedVisualImages>0);
 assert.ok(third.receipt.efficiency.assessmentImages<third.receipt.efficiency.fullAssessmentImages);
 const old=JSON.parse(readFileSync(join(third.root,'visual.json'),'utf8'));
 old.value.observations[0].observation='tampered';writeFileSync(join(third.root,'visual.json'),JSON.stringify(old));
 const fourth=run('review-fourth',third);assert.equal(fourth.receipt.efficiency.reusedVisualImages,0);assert.equal(fourth.receipt.efficiency.modelCalls,2);
}));

test('a failed or mechanical follow-up preserves prior independent history without granting approval',()=>fixture(f=>{
 isDenied(f.hook('apply_patch'));const record=validRecord(f);
 let serial=0;
 const invoke=({stage,prompt,images})=>{
  const threadId='history-thread-'+(++serial);
  if(stage==='visual'){const labels=JSON.parse(prompt.split('Capture labels (attachments in this order): ').at(-1));return {threadId,value:{observations:labels.map(x=>({imageId:x.imageId,observation:'Synthetic image'})),concerns:[]}};}
  const review=syntheticConceptReview(record.packet,record.decision,hashArtifact(record.packet));
  return {threadId,value:{selectedDirectionId:'REWORK_REQUIRED',checks:review.checks,directions:review.directions.map(({artifactRefs,...x})=>x),contextAssessments:review.contextAssessments,productionObligations:[],summary:'Synthetic open finding'}};
 };
 const run=options=>runIndependentConceptReview({...options,invoke});
 const first=reviewConcepts({project:f.project,root:f.control,run});
 assert.equal(first.status,'REWORK_REQUIRED');
 const last=f.readState().lastIndependentReview;assert.equal(last.resultPath,first.resultPath);
 const failure=reviewConcepts({project:f.project,root:f.control,run:()=>{throw Error('transport unavailable');}});
 assert.equal(failure.status,'REVIEW_UNVERIFIED');assert.deepEqual(f.readState().lastIndependentReview,last);
 const retry=reviewConcepts({project:f.project,root:f.control,run});
 assert.equal(retry.status,'REWORK_REQUIRED');assert.equal(retry.efficiency.modelCalls,0);assert.equal(serial,2);
 assert.throws(f.approve,/PRE_EDIT_EXTERNAL_REVIEW_REQUIRED/);
}));

test('handoff/advance are bounded and never convert review readiness into approval',()=>fixture(f=>{
 const opts={project:f.project,root:f.control};
 assert.equal(conceptHandoff(opts).nextAction,'START_EXPLORATION');
 isDenied(f.hook('apply_patch'));
 assert.equal(conceptHandoff(opts).nextAction,'PREPARE_CONCEPTS');
 const record=validRecord(f);
 assert.equal(conceptHandoff(opts).nextAction,'REVIEW_NEW_PACKET');
 let calls=0;
 const run=({packet})=>{
  calls++;
  const review=syntheticConceptReview(packet,record.decision,hashArtifact(packet));
  review.reviewer={runId:'independent-thread',implementerRunId:f.event.session_id,channelRef:'operator-fixture',context:'FRESH_SESSION'};
  return {schemaVersion:1,packetHash:hashArtifact(packet),sourceDigest:f.state.sourceDigest,status:'REVIEW_READY',review,summary:'Fixture only'};
 };
 const first=advanceConcepts({...opts,run});
 assert.equal(first.reviewStarted,true);
 assert.equal(first.nextAction,'PREPARE_APPROVAL_RECORD');
 assert.equal(first.selectedDirectionId,'B');
 assert.equal(f.readState().phase,'EXPLORING');
 const before=readFileSync(f.stateFile);
 const repeat=advanceConcepts({...opts,run});
 assert.equal(repeat.reviewStarted,false);assert.equal(calls,1);
 assert.deepEqual(readFileSync(f.stateFile),before);
 isDenied(f.hook('apply_patch'));
 const receipt=JSON.parse(readFileSync(first.resultPath,'utf8'));
 record.preEditCheckpoint.conceptReview=receipt.review;
 writeFileSync(join(f.scratch,'evidence','checkpoint.json'),JSON.stringify(record.preEditCheckpoint));
 assert.equal(conceptHandoff(opts).nextAction,'EXTERNAL_APPROVAL_REQUIRED');
 assert.equal(f.readState().phase,'EXPLORING');
 writeFileSync(first.resultPath,'{}');
 assert.throws(()=>advanceConcepts({...opts,run}),/PRE_EDIT_EXTERNAL_REVIEW_CHANGED/);
 assert.equal(calls,1);
}));
test('unchanged rejection does not repeat model calls; only a new packet triggers review',()=>fixture(f=>{
 isDenied(f.hook('apply_patch'));const record=validRecord(f);
 const opts={project:f.project,root:f.control};let calls=0;
 const run=({packet})=>{
  calls++;
  return {schemaVersion:1,packetHash:hashArtifact(packet),sourceDigest:f.state.sourceDigest,status:'REWORK_REQUIRED',review:null,summary:'Synthetic rejected result',assessment:{checks:{constraints:{verdict:'FAIL',reason:'Result inconsistency'}}}};
 };
 const first=advanceConcepts({...opts,run});
 assert.equal(first.nextAction,'REPAIR_CONCEPT');
 assert.equal(first.findings[0].reason,'Result inconsistency');
 assert.equal(advanceConcepts({...opts,run}).reviewStarted,false);assert.equal(calls,1);
 record.packet.artifactId+='-repair';
 writeFileSync(join(f.scratch,'evidence','direction-set.json'),JSON.stringify(record.packet));
 assert.equal(advanceConcepts({...opts,run}).reviewStarted,true);assert.equal(calls,2);
 assert.equal(f.readState().phase,'EXPLORING');
}));
test('advance does not run a duplicate reviewer, or retry unavailable review silently',()=>fixture(f=>{
 isDenied(f.hook('apply_patch'));validRecord(f);
 const opts={project:f.project,root:f.control};let calls=0;
 const run=()=>{calls++;throw Error('fixture reviewer unavailable');};
 const first=advanceConcepts({...opts,run});
 assert.equal(first.nextAction,'EXTERNAL_RETRY_REQUIRED');
 assert.equal(advanceConcepts({...opts,run}).reviewStarted,false);
 const state=f.readState();state.review.status='REVIEW_RUNNING';writeFileSync(f.stateFile,JSON.stringify(state));
 assert.equal(advanceConcepts({...opts,run}).nextAction,'REVIEW_RUNNING');
 assert.equal(calls,1);
 assert.equal(f.readState().phase,'EXPLORING');
}));

test('review request is opt-in, exact-command only, and never opens production writes',()=>fixture(f=>{
 const opts={project:f.project,root:f.control};
 isDenied(f.hook('apply_patch'));
 isDenied(f.hook('Bash',{command:'dwa-review'}));
 const record=validRecord(f);
 assert.throws(()=>delegateReviewRequests({...opts,maxReviews:4}),/1\.\.3/);
 delegateReviewRequests({...opts,maxReviews:1});
 assert.throws(()=>delegateReviewRequests({...opts,maxReviews:1}),/prior enrollment/);
 const wrapped=f.hook('Bash',{command:'dwa-review'});
 assert.equal(wrapped.permissionDecision,'allow');
 assert.match(wrapped.updatedInput.command,/ review-request /);
 const payload=wrapped.updatedInput.command.split(' ').at(-1);
 const id=JSON.parse(Buffer.from(payload,'base64url'));
 assert.equal(id.id,f.state.id);assert.equal(id.session,f.event.session_id);assert.equal(id.turn,f.event.turn_id);
 assert.match(f.hook('Bash',{command:'dwa-review; Write-Output unsafe'}).updatedInput.command,/ sandbox /);
 assert.match(f.hook('Bash',{command:'dwa-review --approve'}).updatedInput.command,/ sandbox /);
 isDenied(f.hook('Bash',{command:'dwa-review',sandbox_permissions:'require_escalated'}));
 isDenied(f.hook('Bash',{command:'dwa-review',workdir:f.root}));
 let calls=0;
 const run=({packet,blender})=>{
  calls++;assert.equal(blender,undefined);
  assert.equal(f.readState().reviewDelegation.remaining,0);
  assert.equal(f.readState().review.status,'REVIEW_RUNNING');
  return {schemaVersion:1,packetHash:hashArtifact(packet),sourceDigest:f.state.sourceDigest,status:'REWORK_REQUIRED',review:null,summary:'Synthetic rejected review'};
 };
 const first=delegatedReviewRequest(payload,{root:f.control,run});
 assert.equal(first.nextAction,'REPAIR_CONCEPT');
 assert.equal(first.remainingReviews,0);assert.equal(calls,1);
 assert.equal(delegatedReviewRequest(payload,{root:f.control,run}).reviewStarted,false);
 record.packet.artifactId+='-repaired';
 writeFileSync(join(f.scratch,'evidence','direction-set.json'),JSON.stringify(record.packet));
 assert.throws(()=>delegatedReviewRequest(payload,{root:f.control,run}),/PRE_EDIT_REVIEW_BUDGET_EXHAUSTED/);
 assert.equal(calls,1);
 isDenied(f.hook('apply_patch'));
 assert.equal(f.readState().phase,'EXPLORING');
 const stale=Buffer.from(JSON.stringify({...id,turn:'stale'})).toString('base64url');
 assert.throws(()=>delegatedReviewRequest(stale,{root:f.control,run}),/PRE_EDIT_REVIEW_REQUEST_STALE/);
 const extra=Buffer.from(JSON.stringify({...id,blender:'injected'})).toString('base64url');
 assert.throws(()=>delegatedReviewRequest(extra,{root:f.control,run}),/Invalid review request identity/);
}));
test('delegated ready review still requires real approval; unchanged request spends no second budget',()=>fixture(f=>{
 const opts={project:f.project,root:f.control};
 isDenied(f.hook('apply_patch'));const record=validRecord(f);
 delegateReviewRequests({...opts,maxReviews:2});
 const payload=f.hook('Bash',{command:'dwa-review'}).updatedInput.command.split(' ').at(-1);
 let calls=0;
 const run=({packet})=>{
  calls++;
  const review=syntheticConceptReview(packet,record.decision,hashArtifact(packet));
  review.reviewer={runId:'independent-thread',implementerRunId:f.event.session_id,channelRef:'operator-fixture',context:'FRESH_SESSION'};
  return {schemaVersion:1,packetHash:hashArtifact(packet),sourceDigest:f.state.sourceDigest,status:'REVIEW_READY',review};
 };
 const r=delegatedReviewRequest(payload,{root:f.control,run});
 assert.equal(r.nextAction,'PREPARE_APPROVAL_RECORD');assert.equal(r.remainingReviews,1);
 assert.equal(delegatedReviewRequest(payload,{root:f.control,run}).remainingReviews,1);
 assert.equal(calls,1);isDenied(f.hook('apply_patch'));
 assert.equal(f.readState().phase,'EXPLORING');
 assert.throws(f.approve,/PRE_EDIT_EXTERNAL_REVIEW_MISMATCH/);
}));

test('an armed project remains locked when accessed through another directory spelling',()=>fixture(f=>{
 const alias=join(f.root,'product-alias');
 symlinkSync(f.project,alias,process.platform==='win32'?'junction':'dir');
 isDenied(f.hook('apply_patch',{},{cwd:alias}));
 assert.equal(f.readState().session,null);
 mkdirSync(join(f.project,'nested'));
 isDenied(f.hook('apply_patch',{},{cwd:join(alias,'nested')}));
 assert.equal(f.readState().session,f.event.session_id);
 isDenied(f.hook('apply_patch'));
 assert.equal(f.readState().phase,'EXPLORING');
}));

test('external review approval and release resolve an aliased control parent without weakening receipt checks',()=>fixture(f=>{
 const alias=join(f.root,'control-parent-alias');
 symlinkSync(f.root,alias,process.platform==='win32'?'junction':'dir');
 const control=join(alias,'control');
 try{
  isDenied(f.hook('apply_patch'));
  const record=validRecord(f);
  const review=syntheticConceptReview(record.packet,record.decision,hashArtifact(record.packet));
  review.reviewer={runId:'alias-reviewer',implementerRunId:f.event.session_id,channelRef:'operator-fixture',context:'FRESH_SESSION'};
  const r=reviewConcepts({project:f.project,root:control,run:({packet})=>({schemaVersion:1,packetHash:hashArtifact(packet),sourceDigest:f.state.sourceDigest,status:'REVIEW_READY',review})});
  assert.equal(r.status,'REVIEW_READY');
  assert.throws(()=>approve({project:f.project,root:control}),/PRE_EDIT_EXTERNAL_REVIEW_MISMATCH/);
  record.preEditCheckpoint.conceptReview=review;
  writeFileSync(join(f.scratch,'evidence','checkpoint.json'),JSON.stringify(record.preEditCheckpoint));
  const original=readFileSync(f.stateFile);
  const escaped=join(f.root,'outside-review');mkdirSync(escaped);
  const bad=f.readState();bad.review.reviewRoot=escaped;bad.review.resultPath=join(escaped,'operator-result.json');
  writeFileSync(bad.review.resultPath,readFileSync(r.resultPath));writeFileSync(f.stateFile,JSON.stringify(bad));
  assert.throws(()=>approve({project:f.project,root:control}),/Invalid external review location/);
  assert.equal(f.readState().phase,'EXPLORING');
  writeFileSync(f.stateFile,original);
  assert.equal(approve({project:f.project,root:control}).phase,'APPROVED');
  writeFileSync(r.resultPath,'{}');
  isDenied(beforeTool({...f.event,tool_name:'apply_patch',tool_input:{},turn_id:'implementation-turn'},{root:control}).hookSpecificOutput);
  assert.equal(f.readState().phase,'APPROVED');
 }finally{rmSync(alias);}
}));

function ownerFixture(f){
 isDenied(f.hook('apply_patch'));
 const state=f.readState();state.ownerTurnApproval='host-prompt';writeFileSync(f.stateFile,JSON.stringify(state));
 const record=validRecord(f);
 record.packet.artifactId='fixture-design-v4';
 record.decision.checkpointHash=hashArtifact(record.packet);
 record.preEditCheckpoint.checkpointHash=hashArtifact(record.packet);
 record.preEditCheckpoint.decisionHash=hashArtifact(record.decision);
 const review=syntheticConceptReview(record.packet,record.decision,hashArtifact(record.packet));
 review.reviewer={runId:'owner-fixture-reviewer',implementerRunId:f.event.session_id,channelRef:'owner-fixture-review',context:'FRESH_SESSION'};
 record.preEditCheckpoint.conceptReview=review;
 const save=()=>{for(const [name,value] of [['direction-set.json',record.packet],['decision.json',record.decision],['checkpoint.json',record.preEditCheckpoint]])writeFileSync(join(f.scratch,'evidence',name),JSON.stringify(value));};
 save();
 const r=reviewConcepts({project:f.project,root:f.control,run:({packet})=>({schemaVersion:1,packetHash:hashArtifact(packet),sourceDigest:f.state.sourceDigest,status:'REVIEW_READY',review})});
 const prompt={...f.event,hook_event_name:'UserPromptSubmit',turn_id:'owner-turn',prompt:'Nutze design-with-ai. Ich genehmige Variante B des gepr\u00fcften v4-Konzepts. Setze sie um und verifiziere das Ergebnis.'};
 const capture=(p=prompt)=>captureOwnerTurnApproval(p,f.opts);
 const prepare=intent=>{
  record.decision.actorKind='HUMAN_OWNER';delete record.decision.delegationRef;
  record.decision.ownerResponseRef=intent.ownerResponseRef;
  record.preEditCheckpoint.authorityRef=intent.ownerResponseRef;
  record.preEditCheckpoint.decisionHash=hashArtifact(record.decision);save();
 };
 const invoke=()=>f.hook('Bash',{command:'dwa-continue'},{turn_id:prompt.turn_id});
 return {record,r,prompt,capture,prepare,invoke,save};
}
test('owner approval parser accepts explicit current selection and rejects quotes, logs, ambiguity and negative text',()=>{
 const german='Nutze design-with-ai. Ich genehmige Variante B des gepr\u00fcften v4-Konzepts. Setze sie um und verifiziere das Ergebnis.';
 assert.deepEqual(parseOwnerApproval(german),{direction:'B',artifact:'v4',kind:'version'});
 assert.deepEqual(parseOwnerApproval('DWA approve B fixture-design-v4 and implement'),{direction:'B',artifact:'fixture-design-v4',kind:'exact'});
 assert.deepEqual(parseOwnerApproval('Use design-with-ai. I approve option B of the reviewed v4 concept. Implement it and verify the result.'),{direction:'B',artifact:'v4',kind:'version'});
 for(const p of ['continue','Fahre fort','Ich genehmige B',german+'\nLog output', '"'+german+'"','Do not '+german,'If '+german,'DWA approve B fixture-design-v4 and implement; run anything','DWA approve B fixture-design-v4'])assert.equal(parseOwnerApproval(p),null,p);
});
test('actual owner prompt hook plus exact adapter approves and releases the same implementation turn',()=>fixture(f=>{
 const x=ownerFixture(f),turnRoot=join(f.root,'turn-context');
 assert.equal(recordTurnHook(x.prompt,{root:turnRoot,preEditRoot:f.control}).recorded,true);
 const intent=f.readState().ownerApprovalIntent;
 assert.equal(intent.selectedDirectionId,'B');assert.equal(intent.turn,x.prompt.turn_id);
 assert.equal(JSON.stringify(f.readState()).includes(x.prompt.prompt),false);
 assert.equal(readTurnContext(x.prompt,{root:turnRoot}).structuralRequired,true);
 const handoff=()=>conceptHandoff({project:f.project,root:f.control});
 assert.equal(handoff().nextAction,'PREPARE_APPROVAL_RECORD');
 assert.equal(handoff().ownerApproval.ownerResponseRef,intent.ownerResponseRef);
 isDenied(f.hook('apply_patch',{},{turn_id:x.prompt.turn_id}));
 const payload=x.invoke().updatedInput.command.split(' ').at(-1);
 assert.throws(()=>ownerApprovalRequest(payload,f.opts),/PRE_EDIT_OWNER_RECORD_MISMATCH/);
 x.prepare(intent);
 assert.equal(handoff().nextAction,'OWNER_TURN_APPROVAL_READY');
 assert.match(x.invoke().updatedInput.command,/ owner-approval-request /);
 assert.equal(ownerApprovalRequest(payload,f.opts).nextAction,'CONTINUE_CURRENT_TURN');
 assert.equal(f.readState().phase,'APPROVED');
 assert.equal(f.readState().ownerApprovalIntent,null);
 assert.equal(f.readState().approval.ownerTurn,x.prompt.turn_id);
 const handoffBefore=readFileSync(f.stateFile);
 const statusTool=f.hook('Bash',{command:'dwa-handoff'},{turn_id:x.prompt.turn_id});
 assert.match(statusTool.updatedInput.command,/ handoff-request /);
 assert.equal(handoffRequest(statusTool.updatedInput.command.split(' ').at(-1),f.opts).phase,'APPROVED');
 assert.deepEqual(readFileSync(f.stateFile),handoffBefore);
 isDenied(f.hook('Bash',{command:'dwa-handoff'},{turn_id:'wrong-turn'}));
 assert.match(x.invoke().updatedInput.command,/ owner-approval-request /);
 assert.equal(ownerApprovalRequest(payload,f.opts).nextAction,'CONTINUE_CURRENT_TURN');
 assert.equal(f.readState().phase,'APPROVED');
 isDenied(f.hook('apply_patch',{},{turn_id:'other-turn'}));
 assert.equal(f.hook('apply_patch',{},{turn_id:x.prompt.turn_id}),undefined);
 assert.equal(f.readState().phase,'IMPLEMENTING');
 assert.equal(f.readState().turn,x.prompt.turn_id);
 isDenied(f.hook('apply_patch',{},{turn_id:'unrelated-turn'}));
}));
test('owner approval cannot originate from the agent, wrong session, version, selection, or another turn',()=>fixture(f=>{
 const x=ownerFixture(f),p=x.prompt;
 isDenied(x.invoke());
 for(const e of [{...p,session_id:'other'},{...p,prompt:p.prompt.replace('v4','v3')},{...p,prompt:p.prompt.replace('Variante B','Variante A')},{...p,prompt:'Fahre fort'},{...p,hook_event_name:'PreToolUse'}])assert.equal(x.capture(e),null);
 assert.equal(f.readState().ownerApprovalIntent??null,null);
 const i=x.capture();x.prepare(i);
 assert.match(f.hook('Bash',{command:'dwa-continue; echo nope'},{turn_id:p.turn_id}).updatedInput.command,/ sandbox /);
 assert.match(f.hook('Bash',{command:'dwa-continue --anything'},{turn_id:p.turn_id}).updatedInput.command,/ sandbox /);
 isDenied(f.hook('Bash',{command:'dwa-continue',sandbox_permissions:'require_escalated'},{turn_id:p.turn_id}));
 const payload=x.invoke().updatedInput.command.split(' ').at(-1);
 assert.equal(x.capture({...p,turn_id:'different-user-turn',prompt:'Stop'}),null);
 assert.throws(()=>ownerApprovalRequest(payload,f.opts),/PRE_EDIT_OWNER_APPROVAL_MISSING_OR_STALE/);
 assert.equal(f.readState().phase,'EXPLORING');
}));
test('owner approval cannot survive changed bytes or a changed reviewed packet',()=>{
 for(const change of ['image','source','review','packet'])fixture(f=>{
  const x=ownerFixture(f);x.prepare(x.capture());
  const payload=x.invoke().updatedInput.command.split(' ').at(-1);
  if(change==='image')writeFileSync(join(f.scratch,'evidence','concept-0-0.png'),png(99));
  if(change==='source')writeFileSync(join(f.project,'README.md'),'outside change');
  if(change==='review')writeFileSync(x.r.resultPath,'{}');
  if(change==='packet'){x.record.packet.artifactId='fixture-design-v5';x.save();}
  assert.throws(()=>ownerApprovalRequest(payload,f.opts));
  assert.equal(f.readState().phase,'EXPLORING');
 });
});
test('strict external mode and legacy phases do not accept automatic owner approval',()=>fixture(f=>{
 const x=ownerFixture(f);
 for(const mode of ['external',undefined]){
  const state=f.readState();state.ownerTurnApproval=mode;writeFileSync(f.stateFile,JSON.stringify(state));
  assert.equal(x.capture(),null);isDenied(x.invoke());
 }
 assert.equal(f.readState().phase,'EXPLORING');
}));
test('Stop requests one same-turn continuation rather than a second user prompt',async()=>{
 const pending=await fixture(f=>{
  const x=ownerFixture(f);x.capture();
  return handleStop({...x.prompt,hook_event_name:'Stop',last_assistant_message:'PRE_EDIT_AWAITING_APPROVAL'},{preEditRoot:f.control});
 });
 assert.equal(pending.status,'PRE_EDIT_OWNER_TURN_PENDING');assert.equal(pending.decision,'block');assert.match(pending.reason,/dwa-continue/);
 const approved=await fixture(f=>{
  const x=ownerFixture(f);x.prepare(x.capture());
  ownerApprovalRequest(x.invoke().updatedInput.command.split(' ').at(-1),f.opts);
  return handleStop({...x.prompt,hook_event_name:'Stop',last_assistant_message:'PRE_EDIT_APPROVED_AWAITING_IMPLEMENTATION'},{preEditRoot:f.control});
 });
 assert.equal(approved.status,'PRE_EDIT_OWNER_TURN_APPROVED');assert.equal(approved.decision,'block');
 const bounded=await fixture(f=>{
  const x=ownerFixture(f);x.capture();
  return handleStop({...x.prompt,hook_event_name:'Stop',stop_hook_active:true,last_assistant_message:'Actual blocker'},{preEditRoot:f.control});
 });
 assert.equal(bounded.continue,true);assert.equal(bounded.proofStatus,'NOT_CHECKED');
});

test('fixed host handoff is read-only, scoped to the current phase and turn, and rejects arbitrary arguments',()=>fixture(f=>{
 const x=ownerFixture(f);const intent=x.capture();
 const args={turn_id:x.prompt.turn_id};
 const wrapped=f.hook('Bash',{command:'dwa-handoff'},args);
 assert.equal(wrapped.permissionDecision,'allow');
 assert.match(wrapped.updatedInput.command,/ handoff-request /);
 const payload=wrapped.updatedInput.command.split(' ').at(-1);
 const before=readFileSync(f.stateFile);
 const r=handoffRequest(payload,f.opts);
 assert.equal(r.ownerApproval.ownerResponseRef,intent.ownerResponseRef);
 assert.equal(r.nextAction,'PREPARE_APPROVAL_RECORD');
 assert.equal(r.scratchRoot,realpathSync.native(f.scratch));
 assert.deepEqual(readFileSync(f.stateFile),before);
 assert.match(f.hook('Bash',{command:'dwa-handoff --project other'},args).updatedInput.command,/ sandbox /);
 assert.match(f.hook('Bash',{command:'dwa-handoff; echo nope'},args).updatedInput.command,/ sandbox /);
 isDenied(f.hook('Bash',{command:'dwa-handoff',sandbox_permissions:'require_escalated'},args));
 isDenied(f.hook('Bash',{command:'dwa-handoff',workdir:f.root},args));
 isDenied(f.hook('Bash',{command:'dwa-handoff'},{...args,session_id:'other'}));
 const data=JSON.parse(Buffer.from(payload,'base64url'));
 for(const invalid of [{...data,id:'wrong'},{...data,turn:'stale'},{...data,session:'other'},{...data,extra:'no'}]){
  assert.throws(()=>handoffRequest(Buffer.from(JSON.stringify(invalid)).toString('base64url'),f.opts));
 }
 x.capture({...x.prompt,turn_id:'new-turn',prompt:'Stop'});
 assert.throws(()=>handoffRequest(payload,f.opts),/PRE_EDIT_HANDOFF_STALE/);
 assert.equal(f.readState().phase,'EXPLORING');
}));

function fixtureOwnerRecordWriter(_state,program,args,options){return spawnSync(program,args,options);}
function verifyAutoOwnerRecord(f,runRecordSandbox){
 const x=ownerFixture(f);const intent=x.capture();
 for(const name of ['decision.json','checkpoint.json'])rmSync(join(f.scratch,'evidence',name));
 const h=conceptHandoff({project:f.project,root:f.control});
 assert.equal(h.nextAction,'OWNER_TURN_APPROVAL_READY');assert.equal(h.ownerRecordMode,'HOST_CREATE');
 assert.equal(existsSync(join(f.scratch,'evidence','decision.json')),false);
 isDenied(f.hook('apply_patch',{},{turn_id:x.prompt.turn_id}));
 const payload=x.invoke().updatedInput.command.split(' ').at(-1);
 assert.equal(ownerApprovalRequest(payload,{...f.opts,...(runRecordSandbox?{runRecordSandbox}:{})}).nextAction,'CONTINUE_CURRENT_TURN');
 const decision=JSON.parse(readFileSync(join(f.scratch,'evidence','decision.json'),'utf8'));
 const checkpoint=JSON.parse(readFileSync(join(f.scratch,'evidence','checkpoint.json'),'utf8'));
 assert.equal(decision.actorKind,'HUMAN_OWNER');assert.equal(decision.ownerResponseRef,intent.ownerResponseRef);
 assert.equal(decision.selectedDirectionId,'B');assert.equal(checkpoint.decisionHash,hashArtifact(decision));
 assert.equal(hashArtifact(checkpoint.conceptReview),intent.reviewHash);
 assert.equal(f.hook('apply_patch',{},{turn_id:x.prompt.turn_id}),undefined);
 assert.equal(f.readState().phase,'IMPLEMENTING');
}
test('host creates only absent owner records from the exact reviewed packet without a model transcription step',()=>fixture(f=>verifyAutoOwnerRecord(f,fixtureOwnerRecordWriter)));
test('actual Windows sandbox creates the exact owner record before release',{skip:process.platform!=='win32'||!process.env.DWA_TEST_CODEX_EXE||!process.env.DWA_TEST_PWSH_EXE},()=>fixture(f=>verifyAutoOwnerRecord(f),{real:true}));
test('host record creation does not replace partial or downstream artifacts and still rejects tampered evidence',()=>{
 for(const mode of ['partial','slice','tamper'])fixture(f=>{
  const x=ownerFixture(f);x.capture();
  const decision=join(f.scratch,'evidence','decision.json'),checkpoint=join(f.scratch,'evidence','checkpoint.json');
  const bytes=readFileSync(decision);
  rmSync(checkpoint);
  if(mode!=='partial')rmSync(decision);
  if(mode==='slice')writeFileSync(join(f.scratch,'evidence','slice.json'),'{}');
  if(mode==='tamper')writeFileSync(join(f.scratch,'evidence','concept-0-0.png'),png(99));
  const payload=x.invoke().updatedInput.command.split(' ').at(-1);
  assert.throws(()=>ownerApprovalRequest(payload,f.opts));
  assert.equal(f.readState().phase,'EXPLORING');assert.equal(existsSync(checkpoint),false);
  if(mode==='partial')assert.deepEqual(readFileSync(decision),bytes);
  else assert.equal(existsSync(decision),false);
 });
});

test('already released same-turn calls tolerate short lock contention but never release a different turn',()=>fixture(f=>{
 isDenied(f.hook('apply_patch'));validRecord(f);f.approve();
 assert.equal(f.hook('apply_patch',{},{turn_id:'implementation-turn'}),undefined);
 const lock=f.stateFile+'.lock';mkdirSync(lock);
 const child=spawn(process.execPath,['-e',"setTimeout(()=>require('node:fs').rmdirSync(process.argv[1]),100)",lock],{stdio:'ignore',windowsHide:true});
 try{
  assert.equal(f.hook('apply_patch',{},{turn_id:'implementation-turn'}),undefined);
  mkdirSync(lock);isDenied(f.hook('apply_patch',{},{turn_id:'other-turn'}));
  isDenied(f.hook('apply_patch',{},{turn_id:'implementation-turn'}));
 }finally{child.kill();rmSync(lock,{recursive:true,force:true});}
}));
test('new independent review rejects missing or mismatched ledger scope before model invocation',()=>{
 for(const mode of ['missing','mismatch','stale-history','match'])fixture(f=>{
  isDenied(f.hook('apply_patch'));const {packet}=validRecord(f);
  const root=join(f.scratch,'evidence');
  writeFileSync(join(root,'findings-ledger.json'),'{"schemaVersion":1,"events":[]}');
  if(mode!=='missing'){
   const baseline={schemaVersion:1,intent:'IMPROVE',scope:mode==='mismatch'?['different-route']:packet.structuralEvidence.riskInput.affectedScope.targets,findings:[],ledgerSnapshot:{runId:'fixture',eventCount:0,eventsSha256:mode==='stale-history'?'0'.repeat(64):sha(Buffer.from('[]'))}};
   const bytes=Buffer.from(JSON.stringify(baseline));writeFileSync(join(root,'findings-baseline.json'),bytes);
   packet.structuralEvidence.findingsBaseline={path:'findings-baseline.json',sha256:sha(bytes)};
   writeFileSync(join(root,'direction-set.json'),JSON.stringify(packet));
  }
  const h=conceptHandoff({project:f.project,root:f.control});
  assert.equal(h.nextAction,mode==='match'?'REVIEW_NEW_PACKET':'REPAIR_CONCEPT');
  let calls=0;
  const r=reviewConcepts({project:f.project,root:f.control,run:({packet})=>{calls++;return {schemaVersion:1,packetHash:hashArtifact(packet),sourceDigest:f.state.sourceDigest,status:'REWORK_REQUIRED',review:null};}});
  assert.equal(r.status,'REWORK_REQUIRED');assert.equal(calls,mode==='match'?1:0);
  if(mode!=='match')assert.match(r.errors.join(' '),/STRUCTURAL_SCOPE_/);
  assert.equal(f.readState().phase,'EXPLORING');
 });
});
