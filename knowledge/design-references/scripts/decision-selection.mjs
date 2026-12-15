// Supplementary local decision retrieval over the canonical reference library.
// Existing Graph/public profile contracts are intentionally unchanged.
export const TOPICS=Object.freeze(['containment','hierarchy-reveal','controls','asset-identity','motif-distribution','states','responsive','motion','spatial-camera','semantic-reuse','accessibility','performance']);
export const CONTEXT_PLATFORMS=Object.freeze(['web-responsive','native-mobile','native-desktop','spatial-xr','interactive-3d','platform-independent']);
const text=v=>typeof v==='string' && v.trim().length>0;
const obj=v=>v!==null && typeof v==='object' && !Array.isArray(v);
const keys=(v,required)=>obj(v)&&required.every(k=>Object.hasOwn(v,k))&&Object.keys(v).every(k=>required.includes(k));
const list=v=>Array.isArray(v)&&v.length>0&&v.every(text)&&new Set(v).size===v.length;
const fields=['id','topic','polarity','state','contextPlatform','observation','mechanism','appliesWhen','avoidWhen','evidenceSection'];
const patternTopics={
 'pattern-card-grid-heterogeneous-telemetry':['containment','hierarchy-reveal','motif-distribution'],
 'pattern-primary-table-side-diagnostics':['containment','hierarchy-reveal','responsive'],
 'pattern-editable-kpi-canvas':['controls','hierarchy-reveal'],
 'pattern-mobile-summary-not-console':['responsive','hierarchy-reveal'],
 'pattern-safety-controls-one-layer-deep':['controls','accessibility'],
 'pattern-chaptered-long-homepage':['motif-distribution','hierarchy-reveal'],
 'pattern-working-canvas-as-proof':['asset-identity'],
 'pattern-stable-shell-orientation':['motif-distribution','responsive','controls'],
 'pattern-wizard-only-when-dependent':['controls','states'],
 'pattern-destructive-in-overflow':['controls','hierarchy-reveal'],
 'pattern-essential-vs-advanced-tiers':['controls','hierarchy-reveal'],
 'pattern-empty-state-outcome-headline':['states','hierarchy-reveal'],
 'pattern-scan-progress-non-modal':['states','containment'],
 'pattern-density-toggle-for-volume':['responsive','controls'],
 'pattern-pinned-shortcuts-above-list':['hierarchy-reveal','controls']
};
export function validateDecisionEntries(record) {
 if(!Object.hasOwn(record,'decisionEntries'))return [];
 const entries=record.decisionEntries, errors=[], ids=new Set();
 if(!Array.isArray(entries)||!entries.length)return ['decisionEntries must be a nonempty array'];
 for(const d of entries){
  if(!keys(d,fields)||typeof d.id!=='string'||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(d.id)||ids.has(d.id)||
    !TOPICS.includes(d.topic)||!['POSITIVE','NEGATIVE','MIXED'].includes(d.polarity)||
    !Array.isArray(record.flowStates)||!record.flowStates.includes(d.state)||!CONTEXT_PLATFORMS.includes(d.contextPlatform)||
    ![d.observation,d.mechanism,d.evidenceSection].every(text)||!list(d.appliesWhen)||!list(d.avoidWhen))errors.push('invalid or duplicate decision entry: '+String(d?.id));
  ids.add(d?.id);
 }
 return errors;
}
function eligible(record,now) {
 const date=Date.parse(record.lastVerifiedAt+'T00:00:00Z'), reviewed=Date.parse(record.reviewedAt+'T00:00:00Z');
 return record.reviewStatus==='reviewed'&&record.accessStatus==='AVAILABLE'&&
 ['TESTED','OBSERVED','INTERPRETED'].includes(record.evidenceClass)&&
 text(record.reviewedBy)&&text(record.researchedBy)&&record.reviewedBy!==record.researchedBy&&
 Number.isFinite(date)&&Number.isFinite(reviewed)&&reviewed<=date&&date<=now.getTime()&&
 Number.isFinite(record.ttlDays)&&now.getTime()-date<(record.ttlDays+1)*86400000;
}
const source=r=>({id:r.id,title:r.title,url:r.canonicalUrl,evidenceClass:r.evidenceClass,sourceKind:r.sourceKind,surface:r.surfaceFamily,platform:r.platform,flowStates:r.flowStates,visualVerified:r.tags?.includes('visual-verified')===true,lastVerifiedAt:r.lastVerifiedAt});
const tokens=s=>new Set(String(s??'').toLowerCase().split(/[^a-z0-9]+/).filter(t=>t.length>2));
const overlap=(a,b)=>[...a].filter(t=>b.has(t)).length;
const words=s=>new Set(s.toLowerCase().normalize('NFKD').replace(/\p{M}+/gu,'').match(/[\p{L}\p{N}]{3,}/gu)??[]);
function openResourceLeads(resources,query) {
 const leads=resources.map(r=>({
  r,matched:[...words(r.tags.join(' '))].filter(term=>query.has(term))
 })).filter(({r,matched})=>{
  // A lone clue must match a whole tag, not a fragment of e.g. "named cameras".
  if(matched.length!==1)return matched.length>1;
  return r.tags.some(tag=>{
   const terms=words(tag);
   return terms.size===1&&terms.has(matched[0]);
  });
 });
 // Context bonuses should not choose a technique from one shared word.
 return leads.filter(lead=>lead.matched.length>1||
  !leads.some(other=>other!==lead&&other.matched.includes(lead.matched[0])))
  .map(({r,matched})=>({r,matches:matched.length}));
}
export function selectAuthoringResources(resources, request) {
 const openTopic=request.topic===undefined;
 const query=openTopic?words(request.constraints):tokens(request.constraints);
 const eligible=resources.filter(r=>(openTopic||r.topics.includes(request.topic))&&
  (r.platforms.includes(request.platform)||r.platforms.includes('platform-independent')));
 const leads=openTopic?openResourceLeads(eligible,query):
  eligible.map(r=>({r,matches:overlap(query,tokens(r.tags.join(' ')))}));
 return leads
  .map(({r,matches})=>({r,score:(r.surfaces.includes(request.surface)?(openTopic?1:4):0)+
   matches*(openTopic?4:2)+(r.platforms.includes(request.platform)?1:0)}))
  .sort((a,b)=>b.score-a.score||a.r.id.localeCompare(b.r.id))
  .slice(0,Math.min(request.limit,4))
  .map(({r})=>({id:r.id,use:r.use,avoid:r.avoid,resource:r.resource}));
}

export function validateDecisionRequest(request,{allowOpenTopic=false}={}) {
 if((!TOPICS.includes(request.topic)&&!(allowOpenTopic&&request.topic===undefined))||!CONTEXT_PLATFORMS.includes(request.platform)||!text(request.state)||!text(request.surface)||!text(request.constraints)||!Number.isInteger(request.limit)||request.limit<2||request.limit>12)throw new TypeError('Invalid decision query: topic, state, surface, platform, constraints, limit (2-12) required');
}

export function selectDesignDecisions(records,patterns,request,{now=new Date()}={}) {
 validateDecisionRequest(request);
 if(!(now instanceof Date)||!Number.isFinite(now.getTime()))throw new TypeError('Invalid decision query time');
 const eligibleRecords=records.filter(r=>eligible(r,now)&&validateDecisionEntries(r).length===0);
 if(new Set(eligibleRecords.map(r=>r.id)).size!==eligibleRecords.length)throw new Error('Duplicate eligible reference identity');
 const byId=new Map(eligibleRecords.map(r=>[r.id,r]));
 const query=tokens(request.constraints);
 const matches=eligibleRecords.flatMap(r=>(r.decisionEntries??[]).filter(d=>d.topic===request.topic&&
   (request.state==='any'||d.state===request.state)&&
   (d.contextPlatform===request.platform||d.contextPlatform==='platform-independent'))
   .map(d=>({...d,recordId:r.id,source:source(r),visualVerified:false,
     use:d.polarity==='NEGATIVE'?'COUNTEREXAMPLE_ONLY':d.polarity==='MIXED'?'CONDITIONAL_TRADEOFF':'CONDITIONAL_EXAMPLE',
     applicability:d.contextPlatform===request.platform && r.surfaceFamily===request.surface?'EXACT_CONTEXT':'TRANSFER_HYPOTHESIS',
     score:(r.surfaceFamily===request.surface?10:0)+(d.contextPlatform===request.platform?5:0)+overlap(query,tokens([...d.appliesWhen,...d.avoidWhen,d.observation].join(' ')))})))
   .sort((a,b)=>b.score-a.score||a.recordId.localeCompare(b.recordId)||a.id.localeCompare(b.id));
 // Reserve a positive and a counterexample before filling remaining slots.
 const decisions=[];
 for(const polarity of ['POSITIVE','NEGATIVE','MIXED']){
  const candidate=matches.find(d=>d.polarity===polarity);
  if(candidate&&decisions.length<request.limit)decisions.push(candidate);
 }
 for(const d of matches)if(decisions.length<request.limit&&!decisions.includes(d))decisions.push(d);
 const linked=(ids)=>ids.map(id=>byId.get(id)).filter(r=>r&&r.platform===request.platform&&
   (request.state==='any'||r.flowStates.includes(request.state))).map(source);
 const contextualPatterns=patterns.filter(p=>p.reviewStatus==='reviewed'&&text(p.reviewedBy)&&p.reviewedBy!==p.synthesizedBy&&patternTopics[p.id]?.includes(request.topic))
  .map(p=>({id:p.id,name:p.name,problem:p.problem,worksWhen:p.worksWhen,failsWhen:p.failsWhen,
    examples:linked(p.examples),counterexamples:linked(p.counterexamples),interpretation:'CONTEXTUAL_ALTERNATIVE_NOT_PROVEN_DEFECT'}))
  .filter(p=>p.examples.length||p.counterexamples.length)
  .sort((a,b)=>Number(b.examples.length>0&&b.counterexamples.length>0)-Number(a.examples.length>0&&a.counterexamples.length>0)||a.id.localeCompare(b.id)).slice(0,request.limit);
 // Pattern examples are conditional leads; only explicitly typed decisions
 // meet the new decision-level coverage. Do not equate alternatives with defects.
 const coverageGaps=[];
 if(!decisions.some(d=>d.polarity==='POSITIVE'&&d.applicability==='EXACT_CONTEXT'))coverageGaps.push({kind:'positive',topic:request.topic});
 if(!decisions.some(d=>['NEGATIVE','MIXED'].includes(d.polarity)&&d.applicability==='EXACT_CONTEXT'))coverageGaps.push({kind:'counterexample',topic:request.topic});
 return {requested:request,decisions,patterns:contextualPatterns,coverageGaps,requiresTargetedResearch:coverageGaps.length>0,scope:'LOCAL_DECISION_SUPPLEMENT_NOT_PROFILE_COVERAGE'};
}
