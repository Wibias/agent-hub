import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { resolve, relative, isAbsolute, sep } from 'node:path';
import {inspectConsistencyEvidence,selectedConsistencyErrors} from './concept-state-consistency.mjs';
import { pngDimensions } from './concept-png.mjs';
import { validateSceneContexts, checkContextScan, inspectContextArtifacts, sceneReviewRefs, validateSceneContextReview } from './scene-concept-contract.mjs';

const demand=(ok,message)=>{if(!ok)throw new Error(message);};
const sha=b=>createHash('sha256').update(b).digest('hex');
const rowsOf=packet=>packet?.structuralEvidence?.stateMatrix;
// Same canonical scope across concept, ledger and receipt. No fuzzy aliases.
export function checkStructuralScope(packet,scope,label='findings baseline'){
 const targets=packet?.structuralEvidence?.riskInput?.affectedScope?.targets;
 const valid=a=>Array.isArray(a)&&a.length>0&&a.every(x=>typeof x==='string'&&x.trim().length>0)&&new Set(a).size===a.length;
 const ok=valid(targets)&&valid(scope)&&targets.length===scope.length&&targets.every(t=>scope.includes(t));
 return {ok,targets:targets??null,scope:scope??null,problems:ok?[]:['STRUCTURAL_SCOPE_MISMATCH: '+label+' must use the exact affected surface IDs; targets='+JSON.stringify(targets??null)+' scope='+JSON.stringify(scope??null)]};
}
export function inspectFindingsScope(packet,read){
 const ref=packet?.structuralEvidence?.findingsBaseline;
 if(ref===undefined)return null;
 const baseline=JSON.parse(read(ref,'FINDINGS_BASELINE').toString('utf8'));
 demand(baseline?.schemaVersion===1&&typeof baseline.ledgerSnapshot?.runId==='string'&&baseline.ledgerSnapshot.runId.trim()&&Number.isInteger(baseline.ledgerSnapshot.eventCount)&&baseline.ledgerSnapshot.eventCount>=0&&/^[a-f0-9]{64}$/.test(baseline.ledgerSnapshot.eventsSha256??'')&&Array.isArray(baseline.findings),'STRUCTURAL_SCOPE_BASELINE_INVALID: expected frozen findings baseline');
 const check=checkStructuralScope(packet,baseline.scope);
 demand(check.ok,check.problems.join('; '));
 demand(baseline.findings.every(f=>baseline.scope.includes(f?.route)),'STRUCTURAL_SCOPE_BASELINE_INVALID: finding outside scope');
 return {sha256:ref.sha256,scope:baseline.scope};
}
export function needsRenderedConcepts(packet,riskLevel) {
  return packet?.schemaVersion===2 && (riskLevel==='HIGH' ||
    (Array.isArray(packet.structuralEvidence?.inventory?.requests) && packet.structuralEvidence.inventory.requests.some(r=>r?.sceneUse || r?.domains?.includes('spatial'))));
}

// Compare the same representative task states in every candidate. Cover
// every affected surface/viewport pair, not every permutation of states.
export function validateConceptCoverage(packet) {
  const errors=[];
  const rows=Array.isArray(rowsOf(packet))?rowsOf(packet):[];
  const byId=new Map(rows.filter(r=>r&&typeof r==='object').map(r=>[r.id,r]));
  const required=new Set([...byId.values()].map(r=>JSON.stringify([r.surfaceId,r.viewport])));
  let reference=null;
  for(const d of Array.isArray(packet.directions)?packet.directions:[]) {
    const seen=new Set(), covered=new Set();
    for(const a of Array.isArray(d?.comparison?.evidence)?d.comparison.evidence:[]) {
      const row=byId.get(a?.stateId);
      if(!row || typeof a?.ref!=='string' || !/\.png$/i.test(a.ref)) {
        errors.push('CONCEPT_RENDER_REQUIRED: '+d.id+' needs PNG and frozen stateId'); continue;
      }
      const c=row.captureContext;
      if(!c||!Number.isInteger(c.width)||!Number.isInteger(c.height)||c.width<=0||c.height<=0||c.width*c.height>16*1024*1024)
        errors.push('CONCEPT_CONTEXT_REQUIRED: '+row.id);
      const before=row.conceptBefore;
      if(!before||Object.keys(before).length!==2||typeof before.path!=='string'||!/\.png$/i.test(before.path)||!/^[a-f0-9]{64}$/.test(before.sha256??'')) errors.push('CONCEPT_BASELINE_REQUIRED: '+row.id);
      if(seen.has(row.id)) errors.push('CONCEPT_STATE_DUPLICATE: '+d.id+':'+row.id);
      seen.add(row.id); covered.add(JSON.stringify([row.surfaceId,row.viewport]));
    }
    for(const pair of required)if(!covered.has(pair))errors.push('CONCEPT_VIEWPORT_MISSING: '+d.id+':'+pair);
    const signature=JSON.stringify([...seen].sort());
    if(reference!==null&&signature!==reference)errors.push('CONCEPT_STATES_UNMATCHED: '+d.id);
    reference=reference??signature;
  }
  return errors;
}

export function inspectConceptImages(packet,riskLevel,read) {
  const required=needsRenderedConcepts(packet,riskLevel);
  const rows=new Map(rowsOf(packet).map(r=>[r.id,r]));
  const conceptHashes=new Set(),conceptPixels=new Set(),knownFrames=new Map();
  for(const direction of packet.directions)for(const artifact of direction.comparison.evidence) {
    const bytes=read({path:artifact.ref,sha256:artifact.sha256},'CONCEPT');
    if(required) {
      const dims=pngDimensions(bytes), row=rows.get(artifact.stateId);
      demand(row&&dims.width===row.captureContext.width&&dims.height===row.captureContext.height,'CONCEPT_VIEWPORT_MISMATCH: '+direction.id+':'+artifact.stateId);
      demand(!conceptPixels.has(dims.pixelSha256),'duplicate decoded concept image');
      conceptPixels.add(dims.pixelSha256);
    }
    conceptHashes.add(artifact.sha256);
    const known=knownFrames.get(direction.id)??new Map();known.set(artifact.ref,artifact.sha256);knownFrames.set(direction.id,known);
  }
  inspectContextArtifacts(packet,read,pngDimensions,conceptPixels,knownFrames);
  inspectConsistencyEvidence(packet,read,knownFrames,pngDimensions);
  return {conceptHashes,conceptPixels};
}

// Standalone early file check. Same image requirements as final state
// verification; this cannot authenticate who produced/reviewed an image.
export function verifyConceptFiles(packet,riskLevel,root,{onRead}={}) {
  if(needsRenderedConcepts(packet,riskLevel)){
    const errors=[...validateConceptCoverage(packet),...validateSceneScanCoverage(packet),...validateSceneContexts(packet)];
    demand(!errors.length,errors.join('; '));
  }
  const st=lstatSync(root);
  demand(st.isDirectory()&&!st.isSymbolicLink(),'Invalid concept evidence root');
  const realRoot=realpathSync(root),seen=new Set();
  let total=0;
  function read(ref) {
    const parts=ref.path.split('/');
    demand(parts.every(p=>/^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(p)&&!p.endsWith('.')&&!/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(p)),'Unsafe concept path: '+ref.path);
    let path=root;
    for(const [i,part] of parts.entries()) {
      path=resolve(path,part);
      const st=lstatSync(path);
      demand(!st.isSymbolicLink()&&(i===parts.length-1?st.isFile():st.isDirectory()),'Unsafe concept file');
    }
    const real=realpathSync(path),rel=relative(realRoot,real),st=lstatSync(path);
    demand(rel!=='..'&&!rel.startsWith('..'+sep)&&!isAbsolute(rel)&&st.nlink===1&&st.size>0&&st.size<=16*1024*1024,'Unsafe or oversized concept artifact');
    const key=process.platform==='win32'?real.toLowerCase():real;
    demand(!seen.has(key),'Reused concept artifact path');
    seen.add(key);total+=st.size;
    demand(seen.size<=128&&total<=256*1024*1024,'Concept evidence budget exceeded');
    const bytes=readFileSync(path);
    demand(bytes.length===st.size&&sha(bytes)===ref.sha256,'Concept bytes changed: '+ref.path);
    onRead?.(ref,bytes);
    return bytes;
  }
  const baseline=packet.structuralEvidence.baseline;
  read({path:baseline.evidenceRef,sha256:baseline.evidenceHash});
  inspectFindingsScope(packet,read);
  const observations=inspectSceneScans(packet,read);
  const result=inspectConceptImages(packet,riskLevel,read);
  const rows=new Map(rowsOf(packet).map(r=>[r.id,r]));
  const representativeIds=new Set(packet.directions.flatMap(d=>d.comparison.evidence.map(e=>e.stateId)));
  const beforePixels=new Set();
  for(const id of representativeIds) {
    const row=rows.get(id);
    const image=pngDimensions(read(row.conceptBefore));
    demand(image.width===row.captureContext.width&&image.height===row.captureContext.height,'CONCEPT_BASELINE_VIEWPORT_MISMATCH: '+id);
    demand(!beforePixels.has(image.pixelSha256),'Duplicate representative baseline image');
    demand(!result.conceptPixels.has(image.pixelSha256),'Concept reuses baseline pixels');
    beforePixels.add(image.pixelSha256);
  }
  return {status:'BYTES_MATCHED',images:result.conceptPixels.size,baselineImages:beforePixels.size,sceneObservations:observations,authority:'UNVERIFIED'};
}

const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const keys=(v,required)=>object(v)&&required.every(k=>Object.hasOwn(v,k))&&Object.keys(v).every(k=>required.includes(k));
const text=v=>typeof v==='string'&&v.trim().length>0;
const sameSet=(a,b)=>Array.isArray(a)&&a.every(text)&&a.length===new Set(a).size&&a.length===b.length&&a.every(x=>b.includes(x));

// Review record describes independent inspection, but self-authored fields
// cannot authenticate a reviewer. The enrolled external collector still
// has to corroborate the channel and inspect the evidence before signing.
export function validateConceptReview(review,packet,decision,packetHash) {
  try {
    demand(keys(review,['schemaVersion','packetHash','selectedDirectionId','reviewer','inspection','checks','directions',...(scopeIds(packet).size?['contextAssessments']:[]),...(Object.hasOwn(review??{},'productionObligations')?['productionObligations']:[])])&&review.schemaVersion===1,'PRE_EDIT_REVIEW_REQUIRED: missing concept review');
    demand(review.packetHash===packetHash&&review.selectedDirectionId===decision?.selectedDirectionId,'PRE_EDIT_REVIEW_STALE: packet or selection changed');
    const actor=review.reviewer;
    demand(keys(actor,['runId','implementerRunId','channelRef','context'])&&[actor.runId,actor.implementerRunId,actor.channelRef].every(text)&&actor.runId!==actor.implementerRunId&&['FRESH_SAME_MODEL','DIFFERENT_MODEL','FRESH_SESSION','HUMAN'].includes(actor.context),'PRE_EDIT_REVIEW_IDENTITY: distinct read-only reviewer required');
    if(Object.hasOwn(review,'productionObligations')){
      const a=review.productionObligations;demand(Array.isArray(a)&&a.length<=24&&new Set(a.map(x=>x.id)).size===a.length&&a.every(x=>keys(x,['id','kind','requirement','verification'])&&/^[A-Za-z0-9_-]{1,64}$/.test(x.id)&&['FUNCTIONAL','ACCESSIBILITY','PERFORMANCE'].includes(x.kind)&&text(x.requirement)&&text(x.verification)),'PRE_EDIT_PRODUCTION_OBLIGATIONS_INVALID');
    }
    const inspection=review.inspection;
    demand(keys(inspection,['visualInput','order','readOnly'])&&inspection.visualInput==='ACTUAL_IMAGES'&&inspection.order==='RENDERS_THEN_RATIONALE'&&inspection.readOnly===true,'PRE_EDIT_REVIEW_IMAGES: actual images before rationale required');
    demand(keys(review.checks,['inventory','constraints','comparability','opportunities',...(scopeIds(packet).size?['sceneComposition']:[])]),'PRE_EDIT_REVIEW_SCOPE: missing review dimensions');
    for(const [name,check] of Object.entries(review.checks))demand(keys(check,['verdict','reason'])&&check.verdict==='PASS'&&text(check.reason),'PRE_EDIT_REVIEW_OPEN: '+name);
    const directions=new Map(packet.directions.map(d=>[d.id,d]));
    demand(Array.isArray(review.directions)&&review.directions.length===directions.size,'PRE_EDIT_REVIEW_CANDIDATES: every direction must be reviewed');
    const seen=new Set();
    for(const row of review.directions){
      demand(keys(row,['directionId','artifactRefs','verdict','reason'])&&directions.has(row.directionId)&&!seen.has(row.directionId)&&text(row.reason)&&['VIABLE','REJECT'].includes(row.verdict),'PRE_EDIT_REVIEW_CANDIDATE_INVALID');
      const d=directions.get(row.directionId);
      demand(sameSet(row.artifactRefs,sceneReviewRefs(d)),'PRE_EDIT_REVIEW_ARTIFACTS: '+row.directionId);
      if(row.directionId===decision.selectedDirectionId)demand(row.verdict==='VIABLE','PRE_EDIT_REVIEW_SELECTION_REJECTED');
      seen.add(row.directionId);
    }
    return [...validateSceneContextReview(review,packet,decision),...selectedConsistencyErrors(packet,decision.selectedDirectionId)];
  }catch(error){return [error.message];}
}

const spatialKinds=new Set(['SCENE','SCENE_OBJECT','CAMERA','CAMERA_ANCHOR','OCCLUDER','REGION']);
const scopeIds=packet=>new Set((Array.isArray(packet.structuralEvidence?.inventory?.requests)?packet.structuralEvidence.inventory.requests:[]).filter(r=>r?.sceneUse).map(r=>r.sceneUse.sceneId));

export function validateSceneScanCoverage(packet) {
  const errors=[], scopes=scopeIds(packet);
  if(!scopes.size)return packet.structuralEvidence.sceneScans!==undefined&&(!Array.isArray(packet.structuralEvidence.sceneScans)||packet.structuralEvidence.sceneScans.length)?['SCENE_SCAN_UNSCOPED']:errors;
  const scans=packet.structuralEvidence.sceneScans;
  if(!Array.isArray(scans)||!scans.length)return ['SCENE_SCAN_REQUIRED: bind the actual scoped source observations'];
  const covered=new Set(),refs=new Set();
  for(const scan of scans){
    if(!keys(scan,['sceneId','format','ref','sha256','included','excluded'])||
      !scopes.has(scan.sceneId)||!['DWA_CONTEXT','OBSERVATIONS'].includes(scan.format)||
      !text(scan.ref)||!/\.json$/i.test(scan.ref)||!/^[a-f0-9]{64}$/.test(scan.sha256??'')||
      refs.has(scan.ref)||!Array.isArray(scan.included)||!Array.isArray(scan.excluded)){
      errors.push('SCENE_SCAN_INVALID');continue;
    }
    refs.add(scan.ref);covered.add(scan.sceneId);
    for(const entry of scan.included)if(!keys(entry,['inventoryItemId','sourceIds','reason'])||!text(entry.inventoryItemId)||!text(entry.reason)||!Array.isArray(entry.sourceIds)||!entry.sourceIds.length||!entry.sourceIds.every(text))
      errors.push('SCENE_SCAN_MAPPING_INVALID: '+scan.sceneId);
    for(const entry of scan.excluded)if(!keys(entry,['sourceIds','reason'])||!text(entry.reason)||!Array.isArray(entry.sourceIds)||!entry.sourceIds.length||!entry.sourceIds.every(text))
      errors.push('SCENE_SCAN_EXCLUSION_INVALID: '+scan.sceneId);
  }
  for(const id of scopes)if(!covered.has(id))errors.push('SCENE_SCAN_MISSING: '+id);
  return errors;
}

// Account for actual scan entries without forcing every decorative mesh
// into the per-candidate decision matrix. The reviewer must corroborate
// the raw scan and the classification; this is not a scanner or authority.
export function inspectSceneScans(packet,read) {
  const scans=packet.structuralEvidence.sceneScans??[];
  const inventory=packet.structuralEvidence.inventory;
  const targets=new Map(inventory.items.map(i=>[i.id,i]));
  const aliases=new Map(inventory.aliases.flatMap(g=>[g.role,...g.aliases].map(r=>[r,g.role])));
  const role=r=>aliases.get(r)??r;
  let observations=0;const actualScans=[];
  for(const scan of scans){
    const raw=JSON.parse(read({path:scan.ref,sha256:scan.sha256},'SCENE_SCAN').toString('utf8'));
    const items=scan.format==='DWA_CONTEXT'?raw.dwaInventoryItems:raw.items;
    demand(Array.isArray(items)&&items.length>0&&items.length<=8192,'SCENE_SCAN_OBSERVATIONS_REQUIRED: '+scan.sceneId);
    if(scan.format==='DWA_CONTEXT')demand(Array.isArray(raw.inspections)&&raw.inspections.length>0,'SCENE_SCAN_SOURCE_UNINSPECTED: catalog alone is insufficient');
    const map=new Map();
    for(const item of items){
      demand(object(item)&&text(item.id)&&text(item.sourceRef)&&text(item.kind)&&!map.has(item.id),'SCENE_SCAN_OBSERVATION_INVALID');
      map.set(item.id,item);
    }
    const seen=new Set();
    const requiredRoles=new Set(inventory.requests.filter(r=>r.sceneUse?.sceneId===scan.sceneId).flatMap(r=>r.semanticRoles.map(role)));
    function account(ids){
      return ids.map(id=>{
        demand(map.has(id)&&!seen.has(id),'SCENE_SCAN_UNRESOLVED_OR_DUPLICATE: '+id);
        seen.add(id);return map.get(id);
      });
    }
    for(const group of scan.included){
      const target=targets.get(group.inventoryItemId);
      demand(target&&(target.id===scan.sceneId||target.sceneId===scan.sceneId||!spatialKinds.has(target.kind)),'SCENE_SCAN_MAPPING_TARGET_INVALID: '+group.inventoryItemId);
      for(const source of account(group.sourceIds)){
        demand(target.sourceRef===source.sourceRef||source.sourceRef.startsWith(target.sourceRef+'#'),'SCENE_SCAN_SOURCE_REF_MISMATCH: '+source.id);
        demand(!spatialKinds.has(source.kind)||(spatialKinds.has(target.kind)&&(source.kind==='SCENE'?target.kind==='SCENE':target.kind!=='SCENE'&&target.sceneId===scan.sceneId)),'SCENE_SCAN_OBJECT_HIDDEN_IN_ROOT: '+source.id);
        const matched=(Array.isArray(source.semanticRoles)?source.semanticRoles:[]).map(role).filter(r=>requiredRoles.has(r));
        demand(matched.every(r=>target.semanticRoles.map(role).includes(r)),'SCENE_SCAN_MATCH_HIDDEN: '+source.id);
      }
    }
    for(const group of scan.excluded)for(const source of account(group.sourceIds)){
      const roles=Array.isArray(source.semanticRoles)?source.semanticRoles:[];
      demand(!roles.some(r=>requiredRoles.has(role(r))),'SCENE_SCAN_MATCH_EXCLUDED: '+source.id);
    }
    demand(seen.size===map.size,'SCENE_SCAN_ITEMS_UNACCOUNTED: '+[...map.keys()].filter(k=>!seen.has(k)).slice(0,8).join(', '));
    actualScans.push({scan,items});
    observations+=map.size;
  }
  checkContextScan(packet,actualScans);
  return observations;
}
