import { sceneReviewRefs } from '../../scripts/scene-concept-contract.mjs';
// Synthetic metadata for validator tests only; never use as reviewer authority.
export function syntheticConceptReview(packet,decision,packetHash) {
  return {
    schemaVersion:1,packetHash,selectedDirectionId:decision.selectedDirectionId,
    reviewer:{runId:'synthetic-reviewer',implementerRunId:'synthetic-builder',channelRef:'fixture-only',context:'HUMAN'},
    inspection:{visualInput:'ACTUAL_IMAGES',order:'RENDERS_THEN_RATIONALE',readOnly:true},
    checks:Object.fromEntries(['inventory','constraints','comparability','opportunities',...(packet.structuralEvidence.inventory.requests.some(r=>r.sceneUse)?['sceneComposition']:[])].map(key=>[key,{verdict:'PASS',reason:'Synthetic assertion for schema fixture only'}])),
    ...(packet.structuralEvidence.inventory.requests.some(r=>r.sceneUse)?{contextAssessments:packet.directions.flatMap(d=>(d.comparison.contextProofs??[]).map(p=>({directionId:d.id,proofId:p.id,verdict:'QUALIFIED',checks:Object.fromEntries(['sourceIdentity','worldContinuity','taskCoupling','comparisonFairness'].map(k=>[k,{verdict:'PASS',reason:'Synthetic assertion for schema fixture only'}]))})))}:{}),
    directions:packet.directions.map(d=>({directionId:d.id,artifactRefs:sceneReviewRefs(d),verdict:'VIABLE',reason:'Synthetic fixture only'}))
  };
}

export function syntheticSceneScans(packet,file) {
  const inventory=packet.structuralEvidence.inventory;
  const scopes=new Set(inventory.requests.filter(r=>r.sceneUse).map(r=>r.sceneUse.sceneId));
  return [...scopes].map(sceneId=>{
    const items=inventory.items.filter(i=>i.id===sceneId||i.sceneId===sceneId);
    const artifact=file('scan-'+sceneId+'.json',Buffer.from(JSON.stringify({items})));
    return {sceneId,format:'OBSERVATIONS',ref:artifact.path,sha256:artifact.sha256,
      included:items.map(i=>({inventoryItemId:i.id,sourceIds:[i.id],reason:'Synthetic identity mapping'})),excluded:[]};
  });
}

// Test-only scene-context fixtures. These do not assert actual visual quality.
export function syntheticSceneContexts(packet,file,png){
 const s=packet.structuralEvidence,inv=s.inventory;
 const requests=inv.requests.filter(r=>r.sceneUse);
 const purposes=['DISPLAY','REVEAL','TRANSITION','INTERACTION','ORIENTATION','FRAMING'];
 const scopes=[...new Set(requests.map(r=>r.sceneUse.sceneId))];
 s.sceneIntents=scopes.map(sceneId=>({sceneId,scanRefs:s.sceneScans.filter(x=>x.sceneId===sceneId).map(x=>x.ref),purposes:purposes.map(purpose=>({purpose,status:requests.some(r=>r.sceneUse.sceneId===sceneId&&r.sceneUse.purposes.includes(purpose))?'IN_SCOPE':'NOT_APPLICABLE',reason:'Synthetic purpose assessment for schema fixture only'}))}));
 for(const d of packet.directions){
  const c=d.comparison;c.contextProofs=[];c.sceneCompositions=[];
  for(const r of requests)for(const purpose of r.sceneUse.purposes){
   const subjects=inv.items.filter(i=>i.sceneId===r.sceneUse.sceneId&&i.affordances?.some(a=>a.purpose===purpose&&['READY','ADAPTABLE'].includes(a.status))&&c.reuseDispositions.some(x=>x.requestId===r.id&&x.itemId===i.id&&['REUSE','AUGMENT'].includes(x.choice))).map(i=>i.id);
   let proof=null;
   if(subjects.length){
    const sceneId=r.sceneUse.sceneId,id=r.id+'-'+purpose;
    const landmarks=inv.items.filter(i=>i.sceneId===sceneId&&i.kind==='SCENE_OBJECT'&&i.semanticRoles.includes('room-wall')).map(i=>i.id);
    const shot=c.shots.find(x=>x.sceneId===sceneId);
    const surfaceId=s.stateMatrix[0].surfaceId;
    proof={id,sceneId,sourceDigest:s.baseline.sourceDigest,renderKind:'SOURCE_RERENDER',contextKind:landmarks.length?'WORLD':'SINGLE_SUBJECT',subjectItemIds:subjects,landmarkItemIds:landmarks,surfaceId,frameStateIds:s.stateMatrix.filter(x=>x.surfaceId===surfaceId).map(x=>x.id),framing:{mode:shot?.mode??'STATIC',cameraRef:shot?.toAnchor??'proposed:fixture',reason:'Synthetic framing assessment'},fallbackReason:'Synthetic fallback description',overview:file('overview-'+d.id+'-'+id+'.png',png?png(190+c.contextProofs.length):Buffer.from('fixture')),recipe:file('recipe-'+d.id+'-'+id+'.mjs',Buffer.from('// Synthetic renderer recipe only\n'))};
    c.contextProofs.push(proof);
   }
   c.sceneCompositions.push({requestId:r.id,purpose,mode:proof?'IN_CONTEXT':'SEPARATE_UI',reason:'Synthetic representation decision',contextProofId:proof?.id??null});
  }
 }
}
