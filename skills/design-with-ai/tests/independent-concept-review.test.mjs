
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseReviewerEvents,normalizeIndependentReview,compactScanEvidence,reviewerUsage} from '../scripts/independent-concept-review.mjs';
import {syntheticConceptReview} from './helpers/synthetic-concept-review.mjs';
import {collectSourceBindings} from '../scripts/independent-scene-source.mjs';
import {recipeDependencies} from '../scripts/scene-concept-contract.mjs';
import {validateConsistencyReport,selectedConsistencyErrors} from '../scripts/concept-state-consistency.mjs';
import {hashArtifact} from '../scripts/validate-design-decision.mjs';
const record=()=>JSON.parse(readFileSync(new URL('../presets/structural-design-decision.example.json',import.meta.url),'utf8'));
const events=(extra=[])=>[
 {type:'thread.started',thread_id:'fresh-review'},
 {type:'turn.started'},
 ...extra,
 {type:'item.completed',item:{type:'agent_message',text:'{"answer":"ok"}'}},
 {type:'turn.completed'}
].map(x=>JSON.stringify(x)).join('\n');
test('host event parser accepts only a complete separate response, rejects tool use and failed turns',()=>{
 assert.deepEqual(parseReviewerEvents(events()),{threadId:'fresh-review',value:{answer:'ok'}});
 for(const type of ['command_execution','mcp_tool_call','file_change','error','web_search']){
  assert.throws(()=>parseReviewerEvents(events([{type:'item.completed',item:{type}}])),/REVIEW_HOST_TOOL_OR_ERROR/);
 }
 assert.throws(()=>parseReviewerEvents(events().split('\n').slice(0,-1).join('\n')),/REVIEW_HOST_INCOMPLETE/);
});
function response(){
 const f=record(),review=syntheticConceptReview(f.packet,f.decision,hashArtifact(f.packet));
 const value={selectedDirectionId:f.decision.selectedDirectionId,checks:review.checks,directions:review.directions.map(({artifactRefs,...x})=>x),contextAssessments:review.contextAssessments,productionObligations:[],summary:'Synthetic assessment only'};
 return {packet:f.packet,visual:{threadId:'visual-thread'},assessment:{threadId:'assessment-thread',value},implementerSession:'builder-thread',channelRef:'synthetic external session'};
}
test('host binds identity and actual evidence refs without trusting model-written reviewer metadata',()=>{
 const r=normalizeIndependentReview(response());assert.equal(r.status,'REVIEW_READY');
 assert.equal(r.review.reviewer.runId,'assessment-thread');assert.equal(r.review.reviewer.context,'FRESH_SESSION');
 assert.notEqual(r.review.reviewer.runId,r.review.reviewer.implementerRunId);
 assert.ok(r.review.directions[1].artifactRefs.length>2);
});
test('same reviewer thread, missing proof, bad checks or a rejected selected context claim cannot qualify',()=>{
 let f=response();f.assessment.threadId=f.implementerSession;assert.throws(()=>normalizeIndependentReview(f),/REVIEW_SESSION_IDENTITY/);
 f=response();f.assessment.value.contextAssessments=[];assert.throws(()=>normalizeIndependentReview(f),/REVIEW_CONTEXT_COVERAGE/);
 f=response();f.assessment.value.checks.inventory.verdict='FAIL';assert.equal(normalizeIndependentReview(f).status,'REWORK_REQUIRED');
 f=response();f.assessment.value.contextAssessments[0].verdict='NOT_QUALIFIED';f.assessment.value.contextAssessments[0].checks.worldContinuity.verdict='FAIL';assert.equal(normalizeIndependentReview(f).status,'REWORK_REQUIRED');
});

test('scoped scene review can recommend a separate direction without a context proof',()=>{
 const f=response();
 for(const d of f.packet.directions){
  d.comparison.contextProofs=[];
  for(const row of d.comparison.sceneCompositions){
   row.mode='SEPARATE_UI';row.contextProofId=null;
  }
 }
 delete f.assessment.value.contextAssessments;
 const result=normalizeIndependentReview(f);
 assert.equal(result.status,'REVIEW_READY');
 assert.deepEqual(result.review.contextAssessments,[]);
 assert.equal(result.review.checks.sceneComposition.verdict,'PASS');
 f.assessment.value.checks.sceneComposition.verdict='FAIL';
 assert.equal(normalizeIndependentReview(f).status,'REWORK_REQUIRED');
});

test('pure UI review has no scene proof assessments and cannot fabricate them',()=>{
 const f=response();
 f.packet.structuralEvidence.inventory.requests=[];
 for(const d of f.packet.directions){d.comparison.contextProofs=[];d.comparison.sceneCompositions=[];}
 delete f.assessment.value.checks.sceneComposition;delete f.assessment.value.contextAssessments;
 assert.equal(normalizeIndependentReview(f).status,'REVIEW_READY');
 f.assessment.value.contextAssessments=[];
 assert.throws(()=>normalizeIndependentReview(f),/REVIEW_RESULT_INVALID/);
});

test('external review keeps later product obligations separate from concept acceptance',()=>{
 const f=response(),obligation={id:'host-auth',kind:'FUNCTIONAL',requirement:'Keep host authority',verification:'Run authorized and unauthorized product actions'};
 f.assessment.value.productionObligations=[obligation];
 const r=normalizeIndependentReview(f);
 assert.equal(r.status,'REVIEW_READY');
 assert.deepEqual(r.review.productionObligations,[obligation]);
 f.assessment.value.productionObligations.push(obligation);
 assert.throws(()=>normalizeIndependentReview(f),/REVIEW_PRODUCTION_OBLIGATIONS_INVALID/);
 f.assessment.value.productionObligations=[obligation];f.assessment.value.checks.constraints.verdict='FAIL';
 assert.equal(normalizeIndependentReview(f).status,'REWORK_REQUIRED');
});
test('raw to inventory mappings do not require equal identifiers',()=>{
 const packet=record().packet,proof=packet.directions[1].comparison.contextProofs[0],id=proof.subjectItemIds[0],sceneId=proof.sceneId;
 const scan={sceneId,ref:'fixture-scan.json',items:[...proof.subjectItemIds,...proof.landmarkItemIds].map((x,i)=>({id:'raw-'+i,kind:'SCENE_OBJECT',sourceRef:'scene.blend#'+x})),included:[...proof.subjectItemIds,...proof.landmarkItemIds].map((inventoryItemId,i)=>({inventoryItemId,sourceIds:['raw-'+i],reason:'fixture mapping'}))};
 const bindings=collectSourceBindings(packet,[scan]);
 const binding=bindings.find(x=>x.inventoryItemId===id);
 assert.equal(binding.rawSources[0].rawId,'raw-0');
 assert.equal(binding.rawSources[0].sourceRef,'scene.blend#'+id);
});
test('recipe manifests are bounded, typed and cannot reuse or alter overview identity',()=>{
 const sha='a'.repeat(64),recipe={path:'recipe.json',sha256:sha},overview={path:'overview.png',sha256:sha};
 const parse=x=>recipeDependencies(Buffer.from(JSON.stringify(x)),recipe,overview);
 assert.deepEqual(parse({rawSceneFrames:[overview,{path:'raw.png',sha256:sha}],projection:{path:'points.json',sha256:sha}}).map(x=>x.kind),['OBSERVATION','RAW_FRAME']);
 assert.throws(()=>parse({rawSceneFrames:[{...overview,sha256:'b'.repeat(64)}]}),/OVERVIEW_MISMATCH/);
 assert.throws(()=>parse({artifacts:[{path:'recipe.json',sha256:sha,kind:'SOURCE'}]}),/DEPENDENCY_DUPLICATE/);
 assert.throws(()=>parse({artifacts:[{path:'script.exe',sha256:sha,kind:'SOURCE'}]}),/DEPENDENCY_TYPE/);
});

test('data-driven results require multiple distinct outcomes and retained entity state',()=>{
 const report={schemaVersion:1,directionId:'B',mode:'DISTINCT_RESULTS',modeReason:'Multiple outcomes',retention:'PER_ENTITY',retentionReason:'Independent stored results',command:'Synthetic prototype fixture',representations:['indicator','caption','accessibleName'],steps:[
  {action:'COMMIT',entityId:'first',expectedValue:'alpha',observed:{indicator:'alpha',caption:'alpha',accessibleName:'alpha'},capture:{path:'first.png',sha256:'a'.repeat(64)}},
  {action:'COMMIT',entityId:'second',expectedValue:'beta',observed:{indicator:'beta',caption:'beta',accessibleName:'beta'},capture:{path:'second.png',sha256:'b'.repeat(64)}},
  {action:'REVISIT',entityId:'first',expectedValue:'alpha',observed:{indicator:'alpha',caption:'alpha',accessibleName:'alpha'},capture:{path:'revisit.png',sha256:'c'.repeat(64)}}],limitations:'Synthetic only'};
 assert.equal(validateConsistencyReport(report,'B'),report);
 const bad=structuredClone(report);bad.steps[1].observed.indicator='alpha';
 assert.throws(()=>validateConsistencyReport(bad,'B'),/CONSISTENCY_VALUE_MISMATCH/);
 const lost=structuredClone(report);lost.steps[2].expectedValue='beta';
 assert.throws(()=>validateConsistencyReport(lost,'B'),/CONSISTENCY_REVISIT_MISMATCH/);
 assert.throws(()=>validateConsistencyReport({...report,steps:report.steps.slice(0,2)},'B'),/DISTINCT_OUTCOMES_AND_REVISIT_REQUIRED/);
 const p=record().packet;p.structuralEvidence.riskInput.observations.push({kind:'RESULT_REVEAL',evidenceRef:'fixture'});
 assert.match(selectedConsistencyErrors(p,'B').join('; '),/CONSISTENCY_EVIDENCE_REQUIRED/);
 p.directions[1].comparison.consistencyEvidence={path:'consistency.json',sha256:'a'.repeat(64)};
 assert.deepEqual(selectedConsistencyErrors(p,'B'),[]);
});

test('review evidence compaction keeps exact scan mapping and every observed source identity',()=>{
 const scan={sceneId:'scene',ref:'scan.json',inspectionCount:1,included:[{inventoryItemId:'group',sourceIds:['r1','r2']}],excluded:[{sourceId:'r3',reason:'irrelevant'}],items:[
 {id:'r1',kind:'SCENE_OBJECT',sourceRef:'scene.blend#Board.001',semanticRoles:['surface']},
 {id:'r2',kind:'SCENE_OBJECT',sourceRef:'scene.blend#Support',semanticRoles:[]},
 {id:'r3',kind:'SCENE_OBJECT',sourceRef:'scene.blend#Other',semanticRoles:[]}]};
 const packet={structuralEvidence:{sceneScans:[{sceneId:scan.sceneId,ref:scan.ref,included:scan.included,excluded:scan.excluded}]}};
 const bindings=[{directionId:'B',proofId:'p1',inventoryItemId:'group',role:'SUBJECT',rawSources:scan.items.slice(0,2).map(i=>({scanRef:scan.ref,rawId:i.id,sourceRef:i.sourceRef,kind:i.kind}))}];
 const packed=compactScanEvidence(packet,[scan],bindings);
 const restore=(cols,rows)=>rows.map(row=>Object.fromEntries(cols.map((k,i)=>[k,row[i]])));
 assert.deepEqual(restore(packed.scans[0].itemColumns,packed.scans[0].items),scan.items);
 assert.deepEqual(packed.sourceBindings[0].sourceGroups.flatMap(g=>restore(packed.sourceBindings[0].rawSourceColumns,g.rows).map(row=>({scanRef:g.scanRef,...row}))),bindings[0].rawSources);
 assert.equal(Object.hasOwn(packed.scans[0],'included'),false);
 assert.deepEqual(packet.structuralEvidence.sceneScans[0].included,scan.included);
 assert.throws(()=>compactScanEvidence(packet,[{...scan,excluded:[]}],bindings),/REVIEW_SCAN_MAPPING_MISMATCH/);
});
test('reviewer usage only reports actual host counters, not guesses or inherited history',()=>{
 const line=v=>JSON.stringify({type:'turn.completed',usage:v});
 assert.deepEqual(reviewerUsage(line({input_tokens:123,cached_input_tokens:20,output_tokens:9,reasoning_output_tokens:3})),{input_tokens:123,cached_input_tokens:20,output_tokens:9,reasoning_output_tokens:3});
 assert.equal(reviewerUsage(line(undefined)),null);
 assert.equal(reviewerUsage(line({input_tokens:-1,output_tokens:1})),null);
 assert.equal(reviewerUsage(line({input_tokens:1,output_tokens:1})+'\n'+line({input_tokens:1,output_tokens:1})),null);
});

test('structured host response may exceed the individual field limit',()=>{
 for(const size of [12000,12001,12362]){
  const f=response(),value=f.assessment.value;
  value.checks.inventory.reason='a'.repeat(6000);
  value.summary='';
  value.summary='b'.repeat(size-JSON.stringify(value).length);
  const payload=JSON.stringify(value);
  assert.equal(payload.length,size);
  const stream=events().split(String.fromCharCode(10)).map(line=>{
   const row=JSON.parse(line);
   if(row.item?.type==='agent_message')row.item.text=payload;
   return JSON.stringify(row);
  }).join(String.fromCharCode(10));
  const parsed=parseReviewerEvents(stream);
  assert.deepEqual(parsed.value,value);
  assert.equal(normalizeIndependentReview({...f,assessment:parsed}).status,"REVIEW_READY");
 }
 const f=response();
 f.assessment.value.checks.inventory.reason='b'.repeat(12001);
 assert.throws(()=>normalizeIndependentReview(f),/REVIEW_CHECK_INVALID/);
});

test('missing, malformed and oversized UTF-8 responses remain distinct failures',()=>{
 const stream=text=>events().split(String.fromCharCode(10)).map(line=>{
  const row=JSON.parse(line);
  if(row.item?.type==='agent_message')row.item.text=text;
  return JSON.stringify(row);
 }).join(String.fromCharCode(10));
 assert.throws(()=>parseReviewerEvents(stream(undefined)),/REVIEW_HOST_NO_RESPONSE/);
 assert.throws(()=>parseReviewerEvents(stream('  ')),/REVIEW_HOST_NO_RESPONSE/);
 assert.throws(()=>parseReviewerEvents(stream('}synthetic-private-fixture')),{message:'REVIEW_HOST_MALFORMED_RESPONSE'});
 const oversize=stream(JSON.stringify({summary:'ä'.repeat(1100000)}));
 assert.ok(oversize.length<2*1024*1024);
 assert.throws(()=>parseReviewerEvents(oversize),/REVIEW_OUTPUT_BUDGET/);
 assert.throws(()=>parseReviewerEvents(events([{type:'turn.failed'}])),/REVIEW_HOST_INCOMPLETE/);
});