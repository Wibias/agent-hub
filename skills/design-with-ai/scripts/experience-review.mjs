// Evidence-linked experience review, not a model invocation or attestation.
// Reviewer declarations are untrusted until a separate host verifies them.
import { hashArtifact, canonicalStringify } from './validate-design-decision.mjs';

export const RUBRIC_VERSION = 'DWA-EXPERIENCE-1';
export const LENSES = Object.freeze(['PURPOSE','HIERARCHY','COMPOSITION','CONTAINMENT','REUSE','DENSITY','TYPOGRAPHY','RHYTHM','ASSET_CRAFT','INTERACTION','STATE_COMPLETENESS','SPECIFICITY','MOTION_SPATIAL','ACCESSIBILITY','PERFORMANCE','RESPONSIVE','PRODUCT_FIT']);
const core = new Set(['PURPOSE','HIERARCHY','COMPOSITION','CONTAINMENT','PRODUCT_FIT','SPECIFICITY','STATE_COMPLETENESS','INTERACTION']);
const dimensions = ['FUNCTIONAL_QUALITY','VISUAL_DIRECTION_FIT'];
const verdicts = new Set(['PASS','REVISE','NOT_VERIFIED']);
const obj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const text = v => typeof v === 'string' && v.trim().length > 0;
const keys = (v, required) => obj(v) && required.every(k => Object.hasOwn(v,k)) && Object.keys(v).every(k => required.includes(k));
const demand = (ok,msg) => {if(!ok) throw new Error(msg);};
const sameSet = (actual,expected) => Array.isArray(actual) && actual.every(text) && new Set(actual).size===actual.length && canonicalStringify([...actual].sort())===canonicalStringify([...expected].sort());

export function buildExperienceReviewRequest(bundle,sourceDigest,scope={}) {
  demand(typeof sourceDigest==='string' && /^[a-f0-9]{64}$/.test(sourceDigest),'current source digest required');
  const record=bundle.decisionRecord, packet=scope.packet??record.packet;
  // Do not hash the review itself: the request identifies only the subject.
  return {
    schemaVersion:1,rubricVersion:RUBRIC_VERSION,
    sourceDigest,subjectHash:hashArtifact({decisionRecord:record,captures:bundle.captures,sourceDigest,...(scope.scopeSubjectHash?{scopeSubjectHash:scope.scopeSubjectHash}:{})}),
    brief:packet.brief,selectedDirectionId:record.decision.selectedDirectionId,
    requiredLenses:[...new Set([
      ...(packet.structuralEvidence.riskInput?.observations?.some(o=>['SEMANTIC_DUPLICATION','ASSET_PRESENTATION','SCENE_CHANGE','CAMERA_MOVEMENT'].includes(o.kind))?['REUSE','ASSET_CRAFT']:[]),
      ...(packet.structuralEvidence.riskInput?.observations?.some(o=>['MOTION_CHANGE','SCENE_CHANGE','CAMERA_MOVEMENT','RESULT_REVEAL'].includes(o.kind)) || packet.structuralEvidence.stateMatrix.some(s=>s.transition)?['MOTION_SPATIAL']:[])
    ])].sort(),
    states:packet.structuralEvidence.stateMatrix.map(row=>{
      const captures=bundle.captures.filter(c=>c.stateId===row.id);
      return {id:row.id,surfaceId:row.surfaceId,outcome:row.outcome,
        artifactRefs:captures.flatMap(c=>[c.image.path,c.runtime.path,...c.transitionFrames.map(f=>f.path)]),
        finalArtifactRefs:captures.filter(c=>c.phase==='FINAL').flatMap(c=>[c.image.path,c.runtime.path,...c.transitionFrames.map(f=>f.path)])};
    }),
    concepts:packet.directions.map(d=>({id:d.id,artifactRefs:d.comparison.evidence.map(e=>e.ref)}))
  };
}

export function validateExperienceReview(review,request) {
  try {
    demand(keys(review,['schemaVersion','rubricVersion','requestHash','reviewer','inspection','stateReviews','conceptReviews','findings']) && review.schemaVersion===1 && review.rubricVersion===RUBRIC_VERSION,'invalid experience review schema');
    demand(review.requestHash===hashArtifact(request),'REVIEW_STALE: reviewed subject changed');
    const actor=review.reviewer;
    demand(keys(actor,['kind','runId','implementerRunId','channelRef','mode','context']) && [actor.runId,actor.implementerRunId,actor.channelRef].every(text) && actor.runId!==actor.implementerRunId,'invalid or self-review identity');
    demand(actor.kind==='AGENT' && ['SHADOW','INDEPENDENT_REVIEW'].includes(actor.mode) && ['FRESH_SAME_MODEL','DIFFERENT_MODEL'].includes(actor.context) || actor.kind==='HUMAN' && actor.mode==='HUMAN_REVIEW' && actor.context==='HUMAN','unsupported review mode or context');
    const inspection=review.inspection;
    demand(keys(inspection,['visualInput','order','readOnly']) && inspection.visualInput==='ACTUAL_IMAGES' && inspection.order==='RENDERS_THEN_RATIONALE' && inspection.readOnly===true,'actual visual input, independent order and read-only review required');
    const states=new Map(request.states.map(s=>[s.id,s]));
    const concepts=new Map(request.concepts.map(c=>[c.id,c]));
    const seen=new Set(), revised=new Set(), notVerified=new Set();
    demand(Array.isArray(review.stateReviews) && review.stateReviews.length===states.size,'missing state review');
    for(const state of review.stateReviews) {
      demand(keys(state,['stateId','artifactRefs','dimensions','lenses']) && states.has(state.stateId) && !seen.has(state.stateId),'invalid or duplicate state review');
      seen.add(state.stateId);
      demand(sameSet(state.artifactRefs,states.get(state.stateId).artifactRefs),'state review artifacts mismatch');
      demand(keys(state.dimensions,dimensions),'both independent review dimensions required');
      for(const d of dimensions) {
        const result=state.dimensions[d];
        demand(keys(result,['verdict','reason']) && verdicts.has(result.verdict) && text(result.reason),'invalid dimension verdict');
        if(result.verdict==='REVISE') revised.add(state.stateId+':'+d);
        if(result.verdict==='NOT_VERIFIED') notVerified.add(state.stateId+':'+d);
      }
      demand(Array.isArray(state.lenses) && state.lenses.length===LENSES.length,'missing review lens');
      const checked=new Set();
      for(const lens of state.lenses) {
        demand(keys(lens,['lens','assessment','reason']) && LENSES.includes(lens.lens) && !checked.has(lens.lens) && ['INSPECTED','NOT_APPLICABLE','NOT_VERIFIED'].includes(lens.assessment) && text(lens.reason),'invalid review lens');
        demand(!(core.has(lens.lens) || request.requiredLenses.includes(lens.lens)) || lens.assessment!=='NOT_APPLICABLE','required experience lens cannot be omitted');
        if(lens.assessment==='NOT_VERIFIED') notVerified.add(state.stateId+':'+lens.lens);
        checked.add(lens.lens);
      }
    }
    const seenConcepts=new Set();
    demand(Array.isArray(review.conceptReviews) && review.conceptReviews.length===concepts.size,'missing concept review');
    for(const c of review.conceptReviews) {
      demand(keys(c,['directionId','artifactRefs','assessment','verdict']) && concepts.has(c.directionId) && !seenConcepts.has(c.directionId) && text(c.assessment) && verdicts.has(c.verdict) && sameSet(c.artifactRefs,concepts.get(c.directionId).artifactRefs),'invalid concept review');
      if(c.directionId===request.selectedDirectionId && c.verdict==='REVISE') demand(revised.size>0,'selected concept REVISE requires actionable state review');
      if(c.directionId===request.selectedDirectionId && c.verdict==='NOT_VERIFIED') notVerified.add('SELECTED_CONCEPT');
      seenConcepts.add(c.directionId);
    }
    const findings=[], ids=new Set(), linked=new Set();
    demand(Array.isArray(review.findings),'expected findings array');
    for(const f of review.findings) {
      demand(keys(f,['id','stateId','dimension','lens','severity','region','symptom','impact','acceptance','nextStep','evidenceRef']) &&
        typeof f.id==='string' && /^[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(f.id) && !ids.has(f.id) &&
        states.has(f.stateId) && dimensions.includes(f.dimension) && LENSES.includes(f.lens) &&
        ['HIGH','MEDIUM','LOW'].includes(f.severity) &&
        [f.region,f.symptom,f.impact,f.acceptance,f.nextStep,f.evidenceRef].every(text),'invalid or duplicate experience finding');
      const state=states.get(f.stateId);
      const reviewState=review.stateReviews.find(r=>r.stateId===f.stateId);
      demand(state.finalArtifactRefs.includes(f.evidenceRef) && reviewState.lenses.find(l=>l.lens===f.lens)?.assessment==='INSPECTED','finding must reference an inspected lens and artifact of its own state');
      const key=f.stateId+':'+f.dimension;
      demand(revised.has(key),'actionable finding contradicts dimension verdict');
      ids.add(f.id);linked.add(key);
      findings.push({...f,route:state.surfaceId});
    }
    for(const key of revised) demand(linked.has(key),'REVISE requires actionable evidence-linked finding: '+key);
    return {valid:true,status:'MATCHED',verdict:revised.size?'REVISE':notVerified.size?'NOT_VERIFIED':'PASS',
      authority:'UNVERIFIED',completionEligible:false,mode:actor.mode,findings,problems:[]};
  } catch(error) {
    return {valid:false,status:'INVALID',verdict:'NOT_VERIFIED',authority:'UNVERIFIED',completionEligible:false,findings:[],problems:[error.message]};
  }
}

// Pilot metrics only. Human labels, held-out independence and promotion
// authorization must be verified outside this function.
export function evaluateCriticCalibration(cases) {
  demand(Array.isArray(cases) && cases.length>0,'nonempty labeled cases required');
  const seen=new Set(), groups=new Map();
  for(const c of cases) {
    demand(keys(c,['id','category','expected','predicted','critical']) && text(c.id) && LENSES.includes(c.category) &&
      ['DEFECT','NO_DEFECT'].includes(c.expected) && ['DEFECT','NO_DEFECT','ABSTAIN'].includes(c.predicted) &&
      typeof c.critical==='boolean' && (!c.critical || c.expected==='DEFECT'),'invalid calibration case');
    const key=c.id+':'+c.category;
    demand(!seen.has(key),'duplicate labeled case/category');seen.add(key);
    const g=groups.get(c.category)??{category:c.category,cases:0,positives:0,negatives:0,tp:0,fp:0,fn:0,tn:0,abstentions:0,missedCritical:0,errors:[]};
    g.cases++;
    if(c.expected==='DEFECT') {g.positives++;if(c.predicted==='DEFECT')g.tp++;else g.fn++;}
    else {g.negatives++;if(c.predicted==='DEFECT')g.fp++;else if(c.predicted==='NO_DEFECT')g.tn++;}
    if(c.predicted==='ABSTAIN')g.abstentions++;
    if(c.critical && c.predicted!=='DEFECT')g.missedCritical++;
    if(c.predicted!==c.expected)g.errors.push(c.id);
    groups.set(c.category,g);
  }
  const uniqueCases=new Set(cases.map(c=>c.id)).size;
  return {uniqueCases,promotionAuthorized:false,categories:[...groups.values()].map(g=>{
    const precision=g.tp+g.fp?g.tp/(g.tp+g.fp):null, recall=g.positives?g.tp/g.positives:null;
    const coverage=(g.cases-g.abstentions)/g.cases;
    return {...g,precision,recall,coverage,pilotEligible:coverage>=0.80 && uniqueCases>=24 && g.positives>=6 && g.negatives>=6 &&
      precision!==null && precision>=0.85 && recall>=0.80 && g.missedCritical===0};
  })};
}
