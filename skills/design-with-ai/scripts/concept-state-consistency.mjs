// Cross-representation consistency for data-driven concept interactions.
// Validates observed records, not the authenticity of prototype execution.
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const keys=(v,k)=>obj(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const text=v=>typeof v==='string'&&v.trim().length>0&&v.length<=2000;
const unique=a=>new Set(a).size===a.length;
const demand=(v,m)=>{if(!v)throw Error(m);};
export function needsResultConsistency(packet){return packet?.schemaVersion===2&&packet.structuralEvidence?.riskInput?.observations?.some(o=>o.kind==='RESULT_REVEAL');}
export function validateConsistencyRef(ref){
 return keys(ref,['path','sha256'])&&text(ref.path)&&/\.json$/i.test(ref.path)&&/^[a-f0-9]{64}$/.test(ref.sha256);
}
export function validateConsistencyReport(value,directionId){
 demand(keys(value,['schemaVersion','directionId','mode','modeReason','retention','retentionReason','command','representations','steps','limitations'])&&value.schemaVersion===1&&value.directionId===directionId&&['DISTINCT_RESULTS','SINGLE_POSSIBLE_RESULT'].includes(value.mode)&&['PER_ENTITY','CURRENT_ONLY'].includes(value.retention)&&text(value.modeReason)&&text(value.retentionReason)&&text(value.command)&&text(value.limitations),'CONSISTENCY_REPORT_INVALID');
 const reps=value.representations;
 demand(Array.isArray(reps)&&reps.length>=1&&reps.length<=16&&reps.every(text)&&unique(reps),'CONSISTENCY_REPRESENTATIONS_INVALID');
 const steps=value.steps;
 demand(Array.isArray(steps)&&steps.length<=32&&steps.length>0,'CONSISTENCY_STEPS_INVALID');
 const committed=new Map(),values=new Set(),capturePaths=new Set();let revisit=false;
 for(const step of steps){
  demand(keys(step,['action','entityId','expectedValue','observed','capture'])&&['COMMIT','REVISIT'].includes(step.action)&&text(step.entityId)&&text(step.expectedValue)&&keys(step.observed,reps)&&Object.values(step.observed).every(text)&&keys(step.capture,['path','sha256'])&&text(step.capture.path)&&/\.png$/i.test(step.capture.path)&&/^[a-f0-9]{64}$/.test(step.capture.sha256)&&!capturePaths.has(step.capture.path),'CONSISTENCY_STEP_INVALID');
  capturePaths.add(step.capture.path);
  if(step.action==='COMMIT'){committed.set(step.entityId,step.expectedValue);values.add(step.expectedValue);}
  else{demand(committed.get(step.entityId)===step.expectedValue,'CONSISTENCY_REVISIT_MISMATCH: '+step.entityId);if([...committed].some(([id,value])=>id!==step.entityId&&value!==step.expectedValue))revisit=true;}
  for(const [name,value] of Object.entries(step.observed))demand(value===step.expectedValue,'CONSISTENCY_VALUE_MISMATCH: '+step.entityId+':'+name);
 }
 if(value.mode==='DISTINCT_RESULTS')demand(values.size>=2&&(value.retention==='CURRENT_ONLY'||(committed.size>=2&&revisit)),'CONSISTENCY_DISTINCT_OUTCOMES_AND_REVISIT_REQUIRED');
 else demand(values.size===1,'CONSISTENCY_SINGLE_RESULT_CONTRADICTION');
 return value;
}
export function inspectConsistencyEvidence(packet,read,knownFrames,pngDimensions){
 for(const d of packet.directions??[])if(d.comparison?.consistencyEvidence){
  const ref=d.comparison.consistencyEvidence;
  demand(validateConsistencyRef(ref),'CONSISTENCY_REF_INVALID: '+d.id);
  const report=validateConsistencyReport(JSON.parse(read(ref,'CONSISTENCY_REPORT').toString('utf8')),d.id);
  const known=knownFrames.get(d.id)??new Map();
  for(const step of report.steps){
   const capture=step.capture;
   if(known.has(capture.path))demand(known.get(capture.path)===capture.sha256,'CONSISTENCY_CAPTURE_HASH_MISMATCH');
   else pngDimensions(read(capture,'CONSISTENCY_FRAME'));
  }
 }
}
export function selectedConsistencyErrors(packet,id){
 if(!needsResultConsistency(packet))return [];
 const d=packet.directions?.find(x=>x.id===id);
 return d&&validateConsistencyRef(d.comparison?.consistencyEvidence)?[]:['CONSISTENCY_EVIDENCE_REQUIRED: '+id+' requires observed distinct outcomes and revisit, or an independently justified single possible outcome'];
}
