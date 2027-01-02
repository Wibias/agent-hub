import test from 'node:test';
import assert from 'node:assert/strict';
import {assessDesign} from '../scripts/surface-review.mjs';

test('quiet pixel checks cannot qualify a multi-view redesign',()=>{
  const scans=['chat','menu'].map(ref=>({ref,pixelSha256:ref.repeat(16)}));
  const pending=assessDesign(scans);
  assert.ok(pending.issues.includes('VIEW_ASSESSMENT_REQUIRED'));
  const review={
    author:'builder',
    comparisons:['A','B'].map(product=>({product,url:'https://example.org/'+product,ref:'chat',
      difference:'Peer shows a narrow rail beside the wider chat list.',
      decision:'Reserve the extra width for the contact preview.'})),
    critique:Object.fromEntries(['hierarchy','proportions','typography','density','icons','composition','interaction'].map(key=>
      [key,{ref:'menu',observation:key+' visible in the compact menu and primary action.'}])),
    independent:{reviewer:'peer',mode:'AGENT',reason:'The menu fits and the chat task remains visible.',
      views:scans.map(({ref})=>({ref,score:9,reason:ref+' has clear affordances and sufficient spacing.',blockers:[]})),weakestRef:'menu',protocol:'BLIND_V1',digest:pending.digest}
  };
  assert.deepEqual(assessDesign(scans,review).issues,[]);
  const previous=structuredClone(review);
  previous.independent.views[0].score=8.99;
  assert.ok(assessDesign(scans,previous).issues.includes('DESIGN_REWORK_REQUIRED'));
  previous.independent.views[0].score=10;
  previous.independent.views[0].blockers.push('Unread badge clipped');
  assert.ok(assessDesign(scans,previous).issues.includes('DESIGN_REWORK_REQUIRED'));
  previous.independent.views.pop();
  assert.ok(assessDesign(scans,previous).issues.includes('VIEW_COVERAGE_MISMATCH'));
  for(const [field,value,issue] of [['reviewer','Builder','INDEPENDENT_REVIEW_REQUIRED'],
    ['verdict','REVISE','DESIGN_REWORK_REQUIRED'],['digest','old','INDEPENDENT_REVIEW_REQUIRED']]){
    assert.ok(assessDesign(scans,{...review,independent:{...review.independent,[field]:value}}).issues.includes(issue));
  }
  assert.ok(assessDesign(scans,{...review,comparisons:[review.comparisons[0]]}).issues.length);
  assert.ok(assessDesign(scans,{...review,critique:{}}).issues.includes('CHECK_DENSITY'));
});

import {blindPacket,recordBlindReview} from '../scripts/blind-review.mjs';
test('blinded recheck hides scores, paths, policy and prior critiques',()=>{
  const scans=[{ref:'sample-8.5-PASS.png',pixelSha256:'test',score:8.5}];
  const packet=blindPacket(scans);
  assert.doesNotMatch(JSON.stringify(packet),/8[.,]5|PASS|REVISE|minimum|threshold/i);
  const review=recordBlindReview(scans,packet,{weakest:'view-1',views:[{name:'view-1',score:7.7,reason:'The active action covers the input field.',blockers:[]}]},'peer');
  assert.equal(review.views[0].score,7.7);
  assert.ok(assessDesign(scans,{independent:review}).issues.includes('DESIGN_REWORK_REQUIRED'));
  assert.throws(()=>recordBlindReview([],packet,{},'peer'));
  assert.throws(()=>recordBlindReview(scans,packet,{weakest:'view-1',views:[]},'peer'),/coverage/);
});
