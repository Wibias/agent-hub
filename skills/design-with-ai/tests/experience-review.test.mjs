import test from 'node:test';
import assert from 'node:assert/strict';
import { hashArtifact } from '../scripts/validate-design-decision.mjs';
import { buildExperienceReviewRequest, validateExperienceReview, evaluateCriticCalibration } from '../scripts/experience-review.mjs';

const h=c=>c.repeat(64);
const ref=(path,c)=>({path,sha256:h(c)});
const dimensions=()=>({FUNCTIONAL_QUALITY:{verdict:'PASS',reason:'Task and states are clear'},VISUAL_DIRECTION_FIT:{verdict:'PASS',reason:'Purposeful composition'}});
function fixture() {
  const bundle={decisionRecord:{packet:{brief:{purpose:'Select position'},directions:[{id:'A',comparison:{evidence:[{ref:'a.png',sha256:h('a')}]}},{id:'B',comparison:{evidence:[{ref:'b.png',sha256:h('b')}]}}],structuralEvidence:{stateMatrix:[{id:'ready',surfaceId:'draw',outcome:'Selection clear'},{id:'result',surfaceId:'draw',outcome:'Result focal'}]}},decision:{selectedDirectionId:'B'}},captures:[]};
  for(const [i,stateId] of ['ready','result'].entries()) for(const [j,phase] of ['BEFORE','FINAL'].entries()) bundle.captures.push({stateId,phase,image:ref(stateId+phase+'.png',String(i*2+j+1)),runtime:ref(stateId+phase+'.json',String(i*2+j+5)),transitionFrames:[]});
  const request=buildExperienceReviewRequest(bundle,h('c'));
  const review={schemaVersion:1,rubricVersion:'DWA-EXPERIENCE-1',requestHash:hashArtifact(request),reviewer:{kind:'AGENT',runId:'critic-run',implementerRunId:'author-run',channelRef:'runner:critic-run',mode:'SHADOW',context:'FRESH_SAME_MODEL'},inspection:{visualInput:'ACTUAL_IMAGES',order:'RENDERS_THEN_RATIONALE',readOnly:true},stateReviews:request.states.map(s=>({stateId:s.id,artifactRefs:s.artifactRefs,dimensions:dimensions(),lenses:['PURPOSE','HIERARCHY','COMPOSITION','CONTAINMENT','REUSE','DENSITY','TYPOGRAPHY','RHYTHM','ASSET_CRAFT','INTERACTION','STATE_COMPLETENESS','SPECIFICITY','MOTION_SPATIAL','ACCESSIBILITY','PERFORMANCE','RESPONSIVE','PRODUCT_FIT'].map(lens=>({lens,assessment:'NOT_APPLICABLE',reason:'Fixture-specific rationale'}))})),conceptReviews:request.concepts.map(c=>({directionId:c.id,artifactRefs:c.artifactRefs,assessment:'Material comparison considered',verdict:'PASS'})),findings:[]};
  // Every positive review must cover at least core visual lenses.
  for(const state of review.stateReviews) for(const lens of state.lenses) if(['PURPOSE','HIERARCHY','COMPOSITION','CONTAINMENT','PRODUCT_FIT','SPECIFICITY','STATE_COMPLETENESS','INTERACTION'].includes(lens.lens)) lens.assessment='INSPECTED';
  return {request,review};
}
const validate=f=>validateExperienceReview(f.review,f.request);
test('complete declared review is matched, never authenticated by author-writable fields',()=>{
  const f=fixture();const r=validate(f);assert.equal(r.valid,true,r.problems.join('; '));assert.equal(r.status,'MATCHED');assert.equal(r.verdict,'PASS');assert.equal(r.authority,'UNVERIFIED');assert.equal(r.completionEligible,false);
});
test('stale request, self-review, missing visual access and non-shadow automated claim fail',()=>{
  for(const mutate of [f=>{f.review.requestHash=h('f')},f=>{f.review.reviewer.runId=f.review.reviewer.implementerRunId},f=>{f.review.inspection.visualInput='PATHS_ONLY'},f=>{f.review.reviewer.mode='BLOCKING'},f=>{f.review.reviewer.authenticated=true}]) {const f=fixture();mutate(f);assert.equal(validate(f).valid,false);}
});
test('missing state, concept, lens or actual artifact binding fails',()=>{
  for(const mutate of [f=>{f.review.stateReviews.pop()},f=>{f.review.conceptReviews.pop()},f=>{f.review.stateReviews[0].lenses.pop()},f=>{f.review.stateReviews[0].artifactRefs.pop()},f=>{f.review.stateReviews[0].lenses[0].assessment='NOT_APPLICABLE'}]) {const f=fixture();mutate(f);assert.equal(validate(f).valid,false);}
});
test('a material defect requires a stable evidence-linked actionable finding',()=>{
  const f=fixture();f.review.stateReviews[1].dimensions.VISUAL_DIRECTION_FIT.verdict='REVISE';
  assert.equal(validate(f).valid,false);
  f.review.findings=[{id:'UX-REVEAL',stateId:'result',dimension:'VISUAL_DIRECTION_FIT',lens:'HIERARCHY',severity:'HIGH',region:'center result',symptom:'Wheel dominates result',impact:'Winner unclear',acceptance:'Winner visually dominant',nextStep:'Recompose result',evidenceRef:'resultFINAL.png'}];
  const r=validate(f);assert.equal(r.valid,true,r.problems.join('; '));assert.equal(r.verdict,'REVISE');assert.equal(r.findings[0].route,'draw');
  f.review.findings[0].evidenceRef='readyFINAL.png';assert.equal(validate(f).valid,false);
});
test('not verified and valid negative reviews remain incomplete',()=>{
  const f=fixture();f.review.stateReviews[0].dimensions.FUNCTIONAL_QUALITY.verdict='NOT_VERIFIED';assert.equal(validate(f).verdict,'NOT_VERIFIED');
  const g=fixture();g.review.reviewer.kind='HUMAN';g.review.reviewer.mode='HUMAN_REVIEW';g.review.reviewer.context='HUMAN';assert.equal(validate(g).authority,'UNVERIFIED');
});
test('calibration is category-specific, accounts for abstentions and cannot auto-promote',()=>{
  const cases=Array.from({length:24},(_,i)=>({id:'c'+i,category:'HIERARCHY',expected:i<12?'DEFECT':'NO_DEFECT',predicted:i<12?'DEFECT':'NO_DEFECT',critical:i===0}));
  let r=evaluateCriticCalibration(cases);assert.equal(r.categories[0].pilotEligible,true);assert.equal(r.categories[0].precision,1);assert.equal(r.categories[0].recall,1);assert.equal(r.promotionAuthorized,false);
  cases[0].predicted='ABSTAIN';r=evaluateCriticCalibration(cases);assert.equal(r.categories[0].pilotEligible,false);assert.equal(r.categories[0].missedCritical,1);assert.equal(r.categories[0].abstentions,1);
  assert.throws(()=>evaluateCriticCalibration([...cases,cases[0]]));
});

test('selected concept objections and unverified required lenses cannot be silently passed',()=>{
  const f=fixture();f.review.conceptReviews.find(c=>c.directionId==='B').verdict='REVISE';
  assert.equal(validate(f).valid,false);
  const g=fixture();g.review.conceptReviews.find(c=>c.directionId==='B').verdict='NOT_VERIFIED';
  assert.equal(validate(g).verdict,'NOT_VERIFIED');
  const h=fixture();h.request.requiredLenses=['MOTION_SPATIAL'];h.review.requestHash=hashArtifact(h.request);
  assert.equal(validate(h).valid,false);
  for(const s of h.review.stateReviews) s.lenses.find(l=>l.lens==='MOTION_SPATIAL').assessment='NOT_VERIFIED';
  assert.equal(validate(h).verdict,'NOT_VERIFIED');
});
test('high abstention or sparse category cannot qualify even with perfect selective accuracy',()=>{
  const cases=Array.from({length:24},(_,i)=>({id:'c'+i,category:'REUSE',expected:i<12?'DEFECT':'NO_DEFECT',predicted:i<12?'DEFECT':'ABSTAIN',critical:false}));
  const r=evaluateCriticCalibration(cases);assert.equal(r.categories[0].precision,1);assert.equal(r.categories[0].recall,1);assert.equal(r.categories[0].pilotEligible,false);
  assert.equal(evaluateCriticCalibration(cases.slice(0,6)).categories[0].pilotEligible,false);
});
