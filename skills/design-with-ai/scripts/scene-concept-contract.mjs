// Structural concept contract for existing-world integration.
// These checks bind evidence and reject detached-asset substitutions.
// They cannot authenticate rendered semantics or reviewer truthfulness.
const PURPOSES=['DISPLAY','REVEAL','TRANSITION','INTERACTION','ORIENTATION','FRAMING'];
const GEOMETRY=new Set(['SCENE_OBJECT','REGION','OCCLUDER']);
const CAMERAS=new Set(['CAMERA','CAMERA_ANCHOR']);
const IN_CONTEXT=new Set(['LIVE_SCENE','SOURCE_RERENDER','ALIGNED_EXISTING_PLATE']);
const MODES=new Set(['SEPARATE_UI','DETACHED_ASSET','IN_CONTEXT']);
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const keys=(v,required)=>object(v)&&required.every(k=>Object.hasOwn(v,k))&&Object.keys(v).every(k=>required.includes(k));
const text=v=>typeof v==='string'&&v.trim().length>0;
const unique=v=>Array.isArray(v)&&v.every(text)&&v.length===new Set(v).size;
const hash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const ref=(v,pattern)=>keys(v,['path','sha256'])&&text(v.path)&&pattern.test(v.path)&&hash(v.sha256);
const demand=(v,m)=>{if(!v)throw Error(m);};
const key=(r,p)=>JSON.stringify([r,p]);
const sourceExtensions=/\.(?:mjs|cjs|js|ts|tsx|jsx|py|gd|cs|cpp|c|h|rs|glsl|wgsl|json|html|vue|svelte|lua|usd|usda)$/i;
const viable=(i,p)=>i.affordances?.some(a=>a.purpose===p&&['READY','ADAPTABLE'].includes(a.status));
const reuse=(d,r,id)=>d.comparison.reuseDispositions?.some(x=>x.requestId===r&&x.itemId===id&&['REUSE','AUGMENT'].includes(x.choice));

export function validateSceneContexts(packet){
 const s=packet?.structuralEvidence,inv=s?.inventory;
 if(!object(inv)||!Array.isArray(inv.requests)||!Array.isArray(inv.items))return [];
 const requests=inv.requests.filter(r=>r?.sceneUse);
 if(!requests.length)return s.sceneIntents?.length||(packet.directions??[]).some(d=>d.comparison?.sceneCompositions?.length||d.comparison?.contextProofs?.length)?['SCENE_CONTEXT_UNSCOPED']:[];
 const errors=[];
 try{
  const reqs=new Map(requests.map(r=>[r.id,r]));
  const scopes=new Set(requests.map(r=>r.sceneUse.sceneId));
  const items=new Map(inv.items.map(i=>[i.id,i]));
  const aliases=new Map((inv.aliases??[]).flatMap(g=>[g.role,...g.aliases].map(r=>[r,g.role])));
  const role=r=>aliases.get(r)??r;
  const scanRefs=sceneId=>(s.sceneScans??[]).filter(x=>x.sceneId===sceneId).map(x=>x.ref);
  const seenIntents=new Set();
  demand(Array.isArray(s.sceneIntents)&&s.sceneIntents.length===scopes.size,'SCENE_INTENT_REQUIRED: assess all six scene purposes before selection');
  for(const entry of s.sceneIntents){
   demand(keys(entry,['sceneId','scanRefs','purposes'])&&scopes.has(entry.sceneId)&&!seenIntents.has(entry.sceneId)&&unique(entry.scanRefs)&&entry.scanRefs.length===scanRefs(entry.sceneId).length&&entry.scanRefs.every(x=>scanRefs(entry.sceneId).includes(x))&&Array.isArray(entry.purposes)&&entry.purposes.length===PURPOSES.length,'SCENE_INTENT_INVALID');
   seenIntents.add(entry.sceneId);
   const seen=new Set(),sceneRequests=requests.filter(r=>r.sceneUse.sceneId===entry.sceneId);
   for(const p of entry.purposes){
    demand(keys(p,['purpose','status','reason'])&&PURPOSES.includes(p.purpose)&&!seen.has(p.purpose)&&['IN_SCOPE','NOT_APPLICABLE'].includes(p.status)&&text(p.reason),'SCENE_INTENT_PURPOSE_INVALID');
    seen.add(p.purpose);
    const assessed=sceneRequests.some(r=>r.sceneUse.purposes.includes(p.purpose));
    demand(assessed===(p.status==='IN_SCOPE'),'SCENE_INTENT_REQUEST_MISMATCH: '+entry.sceneId+':'+p.purpose);
   }
  }
  const pairs=requests.flatMap(r=>r.sceneUse.purposes.map(p=>({request:r,purpose:p})));
  const needed=new Set(pairs.filter(({request:r,purpose:p})=>inv.items.some(i=>i.sceneId===r.sceneUse.sceneId&&viable(i,p))).map(({request:r,purpose:p})=>key(r.id,p)));
  const qualified=new Set(),artifactPaths=new Set();
  for(const d of packet.directions??[]){
   const c=d.comparison,proofs=new Map(),used=new Set();
   demand(Array.isArray(c?.sceneCompositions)&&c.sceneCompositions.length===pairs.length,'SCENE_COMPOSITION_REQUIRED: '+d.id+' must distinguish detached reuse from in-context use for each scoped purpose');
   demand(Array.isArray(c.contextProofs),'SCENE_CONTEXT_PROOFS_REQUIRED: '+d.id);
   const rows=new Map((s.stateMatrix??[]).map(r=>[r.id,r]));
   const rendered=(c.evidence??[]).map(e=>rows.get(e.stateId)).filter(Boolean);
   for(const proof of c.contextProofs){
    demand(keys(proof,['id','sceneId','sourceDigest','renderKind','contextKind','subjectItemIds','landmarkItemIds','surfaceId','frameStateIds','framing','fallbackReason','overview','recipe'])&&text(proof.id)&&!proofs.has(proof.id)&&scopes.has(proof.sceneId)&&proof.sourceDigest===s.baseline.sourceDigest&&IN_CONTEXT.has(proof.renderKind)&&['WORLD','SINGLE_SUBJECT'].includes(proof.contextKind)&&unique(proof.subjectItemIds)&&proof.subjectItemIds.length&&unique(proof.landmarkItemIds)&&unique(proof.frameStateIds)&&proof.frameStateIds.length&&text(proof.surfaceId)&&text(proof.fallbackReason),'SCENE_CONTEXT_PROOF_INVALID: '+d.id);
    const subjects=new Set(proof.subjectItemIds);
    const sceneRequests=requests.filter(r=>r.sceneUse.sceneId===proof.sceneId);
    const taskRoles=new Set(sceneRequests.flatMap(r=>r.semanticRoles.map(role)));
    for(const id of subjects){
     const i=items.get(id);
     demand(i?.sceneId===proof.sceneId&&[...GEOMETRY,...CAMERAS].includes(i.kind),'SCENE_CONTEXT_SUBJECT_INVALID: '+id);
    }
    for(const id of proof.landmarkItemIds){
     const i=items.get(id);
     demand(i?.sceneId===proof.sceneId&&GEOMETRY.has(i.kind)&&!subjects.has(id)&&!i.semanticRoles.some(r=>taskRoles.has(role(r))),'SCENE_CONTEXT_LANDMARK_INVALID: '+id);
    }
    demand(proof.contextKind==='WORLD'?proof.landmarkItemIds.length>0:proof.landmarkItemIds.length===0,'SCENE_CONTEXT_LANDMARK_REQUIRED: '+d.id);
    const surface=rendered.filter(r=>r.surfaceId===proof.surfaceId);
    demand(surface.length>0,'SCENE_CONTEXT_SURFACE_UNKNOWN: '+d.id);
    const widest=Math.max(...surface.map(r=>r.captureContext?.width??0));
    demand(widest>0&&surface.filter(r=>r.captureContext.width===widest).every(r=>proof.frameStateIds.includes(r.id))&&proof.frameStateIds.every(id=>surface.some(r=>r.id===id)),'SCENE_CONTEXT_TASK_STATES_REQUIRED: '+d.id+' needs all representative states at the widest viewport of its declared affected surface');
    const f=proof.framing;
    demand(keys(f,['mode','cameraRef','reason'])&&['STATIC','REFRAMED','CUT','MOVE'].includes(f.mode)&&text(f.cameraRef)&&text(f.reason),'SCENE_CONTEXT_FRAMING_REQUIRED: '+d.id);
    const camera=items.get(f.cameraRef);
    demand((camera?.sceneId===proof.sceneId&&CAMERAS.has(camera.kind))||f.cameraRef.startsWith('proposed:'),'SCENE_CONTEXT_CAMERA_UNBOUND: '+d.id);
    if(['CUT','MOVE'].includes(f.mode))demand(c.shots?.some(x=>x.sceneId===proof.sceneId&&x.mode===f.mode&&x.toAnchor===f.cameraRef),'SCENE_CONTEXT_SHOT_UNBOUND: '+d.id);
    demand(ref(proof.overview,/\.png$/i)&&ref(proof.recipe,sourceExtensions),'SCENE_CONTEXT_ARTIFACTS_REQUIRED: '+d.id);
    for(const a of [proof.overview,proof.recipe]){
     demand(!artifactPaths.has(a.path),'SCENE_CONTEXT_ARTIFACT_REUSED: '+a.path);artifactPaths.add(a.path);
    }
    proofs.set(proof.id,proof);
   }
   const seen=new Set();
   for(const row of c.sceneCompositions){
    demand(keys(row,['requestId','purpose','mode','reason','contextProofId'])&&reqs.has(row.requestId)&&MODES.has(row.mode)&&text(row.reason),'SCENE_COMPOSITION_INVALID: '+d.id);
    const r=reqs.get(row.requestId),k=key(row.requestId,row.purpose);
    demand(r.sceneUse.purposes.includes(row.purpose)&&!seen.has(k),'SCENE_COMPOSITION_PURPOSE_INVALID: '+d.id);
    seen.add(k);
    if(row.mode==='IN_CONTEXT'){
     const proof=proofs.get(row.contextProofId);
     demand(proof?.sceneId===r.sceneUse.sceneId,'SCENE_CONTEXT_PROOF_MISSING: '+d.id+':'+row.requestId+':'+row.purpose);
     demand(proof.subjectItemIds.some(id=>viable(items.get(id),row.purpose)&&reuse(d,r.id,id)),'SCENE_CONTEXT_REUSE_UNBOUND: '+d.id+':'+row.requestId+':'+row.purpose);
     used.add(proof.id);qualified.add(k);
    }else demand(row.contextProofId===null,'SCENE_DETACHED_CANNOT_CLAIM_CONTEXT: '+d.id);
   }
   demand(used.size===proofs.size,'SCENE_CONTEXT_UNUSED_PROOF: '+d.id);
   for(const proof of proofs.values())for(const id of proof.subjectItemIds){
    demand(c.sceneCompositions.some(row=>row.contextProofId===proof.id&&viable(items.get(id),row.purpose)&&reuse(d,row.requestId,id)),'SCENE_CONTEXT_UNUSED_SUBJECT: '+id);
   }
  }
  for(const k of needed)if(!qualified.has(k))errors.push('SCENE_IN_CONTEXT_ALTERNATIVE_REQUIRED: '+k+' (detached geometry, image or separate UI is not a world-integrated alternative)');
 }catch(error){errors.push(error.message);}
 return errors;
}

// Raw observations must independently account for the original subject and
// world landmarks. A camera, scene root or extracted asset is not a landmark.
// SINGLE_SUBJECT is only for a scan with no other world geometry, including
// excluded source entries. Semantic role and visibility still require review.
export function checkContextScan(packet,scans){
 for(const d of packet.directions??[])for(const p of d.comparison?.contextProofs??[]){
  const relevant=scans.filter(x=>x.scan.sceneId===p.sceneId),mappings=new Map(),observations=new Map();
  for(const [index,{scan,items}] of relevant.entries()){
   for(const i of items)observations.set(index+':'+i.id,i);
   for(const x of scan.included){const old=mappings.get(x.inventoryItemId)??[];mappings.set(x.inventoryItemId,[...old,...x.sourceIds.map(id=>index+':'+id)]);}
  }
  const subjectSources=new Set(p.subjectItemIds.flatMap(id=>mappings.get(id)??[]));
  demand(p.subjectItemIds.every(id=>(mappings.get(id)??[]).length>0),'SCENE_CONTEXT_SUBJECT_NOT_SCANNED: '+d.id);
  for(const id of p.landmarkItemIds){
   const sources=mappings.get(id)??[];
   demand(sources.some(source=>GEOMETRY.has(observations.get(source)?.kind)&&!subjectSources.has(source)),'SCENE_CONTEXT_LANDMARK_NOT_SCANNED: '+id);
  }
  if(p.contextKind==='SINGLE_SUBJECT')
   demand([...observations].filter(([,i])=>GEOMETRY.has(i.kind)).every(([id])=>subjectSources.has(id)),'SCENE_CONTEXT_WORLD_OMITTED: '+d.id+' cannot isolate a subject from an existing world');
 }
}


// JSON recipes may carry a bounded manifest of their actual dependencies.
// The manifest is transitively bound to the packet via recipe.sha256.
// Read through the SAME safe evidence reader; never execute author code.
// Older source bundles with explicit sources/projection/sessionChecks/
// rawSceneFrames references are supported without rewriting their hashes.
export function recipeDependencies(bytes,recipeRef,overviewRef){
 if(!/\.json$/i.test(recipeRef.path))return [];
 const value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
 demand(object(value),'SCENE_RECIPE_JSON_INVALID');
 const rows=[];
 const add=(a,kind)=>{
  demand(object(a)&&text(a.path)&&hash(a.sha256),'SCENE_RECIPE_DEPENDENCY_INVALID');
  const pattern=kind==='RAW_FRAME'?/\.png$/i:kind==='SOURCE'?/\.(?:mjs|cjs|js|ts|tsx|jsx|py|gd|cs|cpp|c|h|rs|glsl|wgsl|json|html|vue|svelte|lua|usd|usda|css|scss|txt)$/i:/\.json$/i;
  demand(pattern.test(a.path),'SCENE_RECIPE_DEPENDENCY_TYPE');
  if(a.path===overviewRef.path){demand(a.sha256===overviewRef.sha256&&kind==='RAW_FRAME','SCENE_RECIPE_OVERVIEW_MISMATCH');return;}
  demand(a.path!==recipeRef.path&&!rows.some(x=>x.path===a.path),'SCENE_RECIPE_DEPENDENCY_DUPLICATE');
  rows.push({path:a.path,sha256:a.sha256,kind});
 };
 if(Object.hasOwn(value,'artifacts')){
  demand(Array.isArray(value.artifacts)&&value.artifacts.length<=48,'SCENE_RECIPE_DEPENDENCY_BUDGET');
  for(const a of value.artifacts){
   demand(keys(a,['path','sha256','kind'])&&['RAW_FRAME','SOURCE','OBSERVATION','INTERACTION_TEST'].includes(a.kind),'SCENE_RECIPE_DEPENDENCY_KIND');
   add(a,a.kind);
  }
 }else{
  if(Object.hasOwn(value,'sources')){demand(Array.isArray(value.sources)&&value.sources.length<=32,'SCENE_RECIPE_DEPENDENCY_BUDGET');for(const a of value.sources)add(a,'SOURCE');}
  if(Object.hasOwn(value,'projection'))add(value.projection,'OBSERVATION');
  if(Object.hasOwn(value,'sessionChecks'))add(value.sessionChecks,'INTERACTION_TEST');
  if(Object.hasOwn(value,'rawSceneFrames')){demand(Array.isArray(value.rawSceneFrames)&&value.rawSceneFrames.length<=16,'SCENE_RECIPE_DEPENDENCY_BUDGET');for(const a of value.rawSceneFrames)add(a,'RAW_FRAME');}
 }
 demand(rows.length<=48,'SCENE_RECIPE_DEPENDENCY_BUDGET');
 return rows;
}

export function inspectContextArtifacts(packet,read,pngDimensions,conceptPixels,knownFrames=new Map()){
 const seen=new Set(conceptPixels);
 for(const d of packet.directions??[])for(const p of d.comparison?.contextProofs??[]){
  const overview=pngDimensions(read(p.overview,'SCENE_CONTEXT_OVERVIEW'));
  demand(!seen.has(overview.pixelSha256),'SCENE_CONTEXT_OVERVIEW_DUPLICATE: '+d.id);
  seen.add(overview.pixelSha256);
  const bytes=read(p.recipe,'SCENE_CONTEXT_RECIPE');
  const source=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  demand(source.trim().length>0&&!source.includes('\0'),'SCENE_CONTEXT_RECIPE_INVALID: '+d.id);
  for(const artifact of recipeDependencies(bytes,p.recipe,p.overview)){
   const content=read({path:artifact.path,sha256:artifact.sha256},'SCENE_RECIPE_'+artifact.kind);
   if(artifact.kind==='RAW_FRAME'){const known=knownFrames.get(d.id)??new Map();known.set(artifact.path,artifact.sha256);knownFrames.set(d.id,known);const dims=pngDimensions(content);demand(!seen.has(dims.pixelSha256),'SCENE_RECIPE_FRAME_DUPLICATE: '+artifact.path);seen.add(dims.pixelSha256);}
   else{const value=new TextDecoder('utf-8',{fatal:true}).decode(content);demand(value.trim().length>0&&!value.includes('\0'),'SCENE_RECIPE_TEXT_INVALID: '+artifact.path);if(artifact.kind!=='SOURCE')JSON.parse(value);}
  }
 }
}

export function sceneReviewRefs(direction){
 return [...direction.comparison.evidence.map(e=>e.ref),...(direction.comparison.consistencyEvidence?[direction.comparison.consistencyEvidence.path]:[]),...(direction.comparison.contextProofs??[]).flatMap(p=>[p.overview.path,p.recipe.path])];
}

export function validateSceneContextReview(review,packet,decision){
 const inv=packet.structuralEvidence.inventory,requests=inv.requests.filter(r=>r.sceneUse);
 if(!requests.length)return [];
 try{
  const records=new Map(),all=[];
  for(const d of packet.directions)for(const p of d.comparison.contextProofs??[])all.push({d,p});
  demand(Array.isArray(review.contextAssessments)&&review.contextAssessments.length===all.length,'PRE_EDIT_CONTEXT_REVIEW_REQUIRED: inspect every claimed in-context proof independently');
  for(const row of review.contextAssessments){
   const match=all.find(({d,p})=>d.id===row?.directionId&&p.id===row?.proofId);
   const id=key(row?.directionId,row?.proofId);
   demand(match&&!records.has(id)&&keys(row,['directionId','proofId','verdict','checks'])&&['QUALIFIED','NOT_QUALIFIED'].includes(row.verdict)&&keys(row.checks,['sourceIdentity','worldContinuity','taskCoupling','comparisonFairness']),'PRE_EDIT_CONTEXT_REVIEW_INVALID');
   for(const [name,check] of Object.entries(row.checks))demand(keys(check,['verdict','reason'])&&['PASS','FAIL'].includes(check.verdict)&&text(check.reason),'PRE_EDIT_CONTEXT_REVIEW_CHECK_INVALID: '+name);
   demand((row.verdict==='QUALIFIED')===Object.values(row.checks).every(c=>c.verdict==='PASS'),'PRE_EDIT_CONTEXT_REVIEW_CONTRADICTION');
   if(row.directionId===decision.selectedDirectionId)demand(row.verdict==='QUALIFIED','PRE_EDIT_CONTEXT_SELECTED_NOT_QUALIFIED');
   records.set(id,row.verdict);
  }
  for(const r of requests)for(const purpose of r.sceneUse.purposes){
   if(!inv.items.some(i=>i.sceneId===r.sceneUse.sceneId&&viable(i,purpose)))continue;
   demand(packet.directions.some(d=>d.comparison.sceneCompositions.some(c=>c.requestId===r.id&&c.purpose===purpose&&c.mode==='IN_CONTEXT'&&records.get(key(d.id,c.contextProofId))==='QUALIFIED')),'PRE_EDIT_CONTEXT_ALTERNATIVE_NOT_QUALIFIED: '+r.id+':'+purpose);
  }
  return [];
 }catch(error){return [error.message];}
}
