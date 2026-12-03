// State-matrix and artifact identity checks. No capture, render authenticity,
// source chronology or aesthetic review is inferred from these checks.
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, resolve, relative, isAbsolute, sep } from 'node:path';
import { inspectConceptImages, inspectSceneScans, inspectFindingsScope, checkStructuralScope } from './concept-exploration.mjs';
import { pngDimensions } from './concept-png.mjs';
import { canonicalStringify, hashArtifact, validateAll, validCaptureContext } from './validate-design-decision.mjs';
import { buildExperienceReviewRequest, validateExperienceReview } from './experience-review.mjs';
import { preEditCaptureIdentity } from './structural-authority.mjs';
import { inspectLocalScope } from './reconcile-design-scope.mjs';
import { readLedger } from './findings-ledger.mjs';

const obj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const text = v => typeof v === 'string' && v.trim().length > 0;
const hex = v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const demand = (ok, message) => { if (!ok) throw new Error(message); };
const keys = (v, required, optional = []) => obj(v) && required.every(k => Object.hasOwn(v,k)) && Object.keys(v).every(k => required.includes(k) || optional.includes(k));
const same = (a,b) => canonicalStringify(a) === canonicalStringify(b);
const inside = (root, path) => {
  const rel = relative(root,path);
  return rel !== '..' && !rel.startsWith('..'+sep) && !isAbsolute(rel);
};
const MAX_FILE = 16*1024*1024, MAX_TOTAL = 256*1024*1024;
const MAX_ROWS = 128, MAX_FILES = 1024;


export function inspectStateEvidence(receiptPath, receipt, currentDigest, options={}) {
  return inspectEvidence(receiptPath,receipt,currentDigest,options.findingsBaselineSha256,false,options.ledgerPath);
}

// A separate pre-edit diagnostic never supplies a final MATCHED state.
export function inspectPreEditStateEvidence(bundlePath, bundleRef, currentDigest, {scope,findingsBaselineSha256}={}) {
  return inspectEvidence(bundlePath,{schemaVersion:2,scope:Array.isArray(scope)?scope.map(route=>({route})):[],stateEvidence:bundleRef},currentDigest,findingsBaselineSha256,true);
}

function inspectEvidence(receiptPath, receipt, currentDigest, findingsBaselineSha256, beforeOnly, ledgerPath) {
  const files=[], problems=[];
  let total=0;
  try {
    demand(receipt?.schemaVersion===2 && hex(currentDigest), 'STATE_SOURCE_UNBOUND: v2 receipt requires current source fingerprint');
    const root=dirname(resolve(receiptPath)), realRoot=realpathSync(root);
    demand(lstatSync(root).isDirectory() && !lstatSync(root).isSymbolicLink(), 'invalid evidence root');
    const seenPaths=new Set();
    function read(ref, kind) {
      demand(keys(ref,['path','sha256']) && hex(ref.sha256) && text(ref.path), 'invalid artifact reference');
      // A portable relative path, no drive/UNC/ADS/traversal or aliased names.
      const parts=ref.path.split('/');
      demand(parts.every(p=>/^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(p) && !p.endsWith('.') && !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(p)), 'unsafe artifact path: '+ref.path);
      let path=root;
      for(const [i,part] of parts.entries()) {
        path=resolve(path,part);
        const st=lstatSync(path);
        demand(!st.isSymbolicLink() && (i===parts.length-1?st.isFile():st.isDirectory()), 'artifact path is not a regular file/directory: '+ref.path);
      }
      const real=realpathSync(path), st=lstatSync(path);
      demand(inside(realRoot,real) && st.nlink===1 && st.size>0 && st.size<=MAX_FILE, 'unsafe or oversized artifact: '+ref.path);
      const identity=process.platform==='win32'?real.toLowerCase():real;
      demand(!seenPaths.has(identity),'reused artifact path: '+ref.path);
      seenPaths.add(identity);
      total+=st.size;
      demand(total<=MAX_TOTAL && files.length<MAX_FILES,'state evidence budget exceeded');
      const bytes=readFileSync(path);
      demand(bytes.length===st.size && sha(bytes)===ref.sha256,'artifact bytes changed: '+ref.path);
      files.push({path:ref.path,sha256:ref.sha256,bytes:bytes.length,kind});
      return bytes;
    }
    const bundle=JSON.parse(read(receipt.stateEvidence,'BUNDLE').toString('utf8'));
    demand(keys(bundle,['schemaVersion','decisionRecord','captures'],beforeOnly?[]:['experienceReview','productTestEvidence','scopeReconciliation']) && bundle.schemaVersion===1,'invalid state evidence bundle');
    const record=bundle.decisionRecord;
    demand(keys(record,['packet','decision','preEditCheckpoint'],['slice','revisedSlice','refinement','designContract','implementationBinding','requireStructural']),'invalid decision record');
    const check=validateAll({...record,requireStructural:true});
    demand(check.ok && check.structuralIdentity==='MATCHED','MISSING_PRE_EDIT: '+check.errors.join('; '));
    let packet=record.packet,scopeReconciliation=null,baselineBytes;
    if(bundle.scopeReconciliation!==undefined){
      demand(ledgerPath&&hex(findingsBaselineSha256),'Reconciled local scope requires the canonical ledger and exact frozen baseline');
      const candidate=bundle.scopeReconciliation.candidate;
      baselineBytes=read(candidate?.structuralEvidence?.findingsBaseline,'FINDINGS_BASELINE');
      demand(sha(baselineBytes)===findingsBaselineSha256,'STRUCTURAL_SCOPE_BASELINE_CHANGED');
      scopeReconciliation=inspectLocalScope({record,reconciliation:bundle.scopeReconciliation,baselineBytes,ledger:readLedger(ledgerPath),receipt,evidenceRoot:root});
      packet=candidate;
    }
    const s=packet.structuralEvidence;
    demand(Array.isArray(s.stateMatrix) && s.stateMatrix.length<=MAX_ROWS,'state matrix exceeds budget');
    const scope=checkStructuralScope(packet,(Array.isArray(receipt.scope)?receipt.scope:[]).map(x=>x?.route),'receipt');
    demand(scope.ok,'state matrix scope differs from receipt scope; '+scope.problems.join('; '));
    const frozenFindings=inspectFindingsScope(packet,baselineBytes?()=>baselineBytes:read);
    if(frozenFindings&&findingsBaselineSha256!==undefined)demand(frozenFindings.sha256===findingsBaselineSha256,'STRUCTURAL_SCOPE_BASELINE_CHANGED: selected ledger baseline differs from approved packet');
    if(beforeOnly){
      demand(frozenFindings&&hex(findingsBaselineSha256),'PRE_EDIT_FROZEN_LEDGER_REQUIRED');
      demand(s.baseline.sourceDigest===currentDigest,'PRE_EDIT_SOURCE_CHANGED before observation');
    }
    read({path:s.baseline.evidenceRef,sha256:s.baseline.evidenceHash},'BASELINE_INSPECTION');
    inspectSceneScans(packet,read);
    const {conceptHashes,conceptPixels}=inspectConceptImages(packet,check.riskLevel,read);
    const rows=new Map();
    for(const row of s.stateMatrix) {
      demand(validCaptureContext(row.captureContext) && typeof row.transition==='boolean','MISSING_STATE: frozen capture context/transition flag missing: '+row.id);
      rows.set(row.id,row);
    }
    const phases=beforeOnly?['BEFORE']:['BEFORE','FINAL'];
    demand(Array.isArray(bundle.captures) && bundle.captures.length===rows.size*phases.length,'MISSING_STATE: expected '+phases.join(' and ')+' capture for every row');
    const seen=new Set(), imageOwners=new Map();
    const absent=s.riskInput.baseline.status==='NOT_EXISTING';
    function image(ref, row, owner, kind) {
      const bytes=read(ref,kind);
      const dims=pngDimensions(bytes);
      demand(dims.width===row.captureContext.width && dims.height===row.captureContext.height,'PNG dimensions differ from frozen viewport: '+row.id);
      demand(!conceptHashes.has(ref.sha256) && !conceptPixels.has(dims.pixelSha256),'concept image reused as runtime capture');
      const previous=imageOwners.get(dims.pixelSha256);
      // A deliberately unchanged before/final of the same state is valid.
      demand(!previous || previous===owner,'duplicate screenshot across states or frames');
      imageOwners.set(dims.pixelSha256,owner);
    }
    for(const c of bundle.captures) {
      demand(keys(c,['stateId','phase','surfaceId','state','viewport','context','sourceDigest','command','environment','assertion','result','image','runtime','transitionFrames'],['baselineKind']), 'invalid capture record');
      const row=rows.get(c.stateId);
      demand(row && phases.includes(c.phase),'unexpected capture state or phase');
      const key=c.stateId+':'+c.phase;
      demand(!seen.has(key),'duplicate state capture: '+key); seen.add(key);
      const historicalSurface=scopeReconciliation?record.packet.structuralEvidence.stateMatrix.find(r=>r.id===row.id)?.surfaceId:row.surfaceId;
      demand((c.surfaceId===row.surfaceId || c.surfaceId===historicalSurface) && c.state===row.state && c.viewport===row.viewport && same(c.context,row.captureContext),'capture context mismatch: '+key);
      demand(c.sourceDigest===(c.phase==='BEFORE'?s.baseline.sourceDigest:currentDigest),'STATE_SOURCE_STALE: '+key);
      demand(c.phase==='BEFORE' && absent ? c.baselineKind==='ADJACENT' : c.baselineKind===undefined || c.baselineKind==='MATCHED','baseline kind mismatch: '+key);
      demand(['command','environment','assertion'].every(k=>text(c[k])) && c.result==='PASS','runtime assertion missing or not passing: '+key);
      if(c.phase==='BEFORE' && row.conceptBefore!==undefined) demand(same(c.image,row.conceptBefore),'CONCEPT_BASELINE_CHANGED: '+c.stateId);
      image(c.image,row,c.stateId,'STATE_IMAGE');
      const runtime=JSON.parse(read(c.runtime,'RUNTIME').toString('utf8'));
      demand(obj(runtime) && ['stateId','phase','surfaceId','state','viewport','context','sourceDigest','command','environment','assertion','result'].every(k=>Object.hasOwn(runtime,k) && same(runtime[k],c[k])),'runtime record does not match capture: '+key);
      demand(Array.isArray(c.transitionFrames) && (row.transition ? c.transitionFrames.length>=2 : c.transitionFrames.length===0),'missing or unexpected transition frames: '+key);
      if (c.baselineKind !== undefined) demand(runtime.baselineKind===c.baselineKind,'runtime baseline kind mismatch: '+key);
      const frameHashes=new Set();
      let previousOffset=-1;
      for(const [i,frame] of c.transitionFrames.entries()) {
        demand(keys(frame,['path','sha256','offsetMs']) && Number.isFinite(frame.offsetMs) && frame.offsetMs>=0 && frame.offsetMs>previousOffset,'invalid transition frame offset');
        previousOffset=frame.offsetMs;
        demand(!frameHashes.has(frame.sha256),'duplicate transition frame');
        frameHashes.add(frame.sha256);
        image({path:frame.path,sha256:frame.sha256},row,key+':frame:'+i,'TRANSITION_FRAME');
      }
    }
    for(const id of rows.keys()) for(const phase of phases) demand(seen.has(id+':'+phase),'MISSING_STATE: '+id+':'+phase);
    if(beforeOnly)return {valid:true,status:'PRE_EDIT_BYTES_MATCHED',files:files.sort((a,b)=>a.path.localeCompare(b.path,'en')),decisionHash:check.hashes.decisionHash,preEditCaptureHash:preEditCaptureIdentity(record,bundle.captures),sourceDigest:currentDigest,scope:scope.targets,selectedDirectionId:record.decision.selectedDirectionId,preEditAuthority:'UNVERIFIED',problems};
    const request=buildExperienceReviewRequest(bundle,currentDigest,scopeReconciliation?{packet,scopeSubjectHash:scopeReconciliation.subjectHash}:undefined);
    let experienceReview={status:'MISSING',verdict:'NOT_VERIFIED',authority:'UNVERIFIED',findings:[]};
    if(Object.hasOwn(bundle,'experienceReview')) {
      const review=JSON.parse(read(bundle.experienceReview,'EXPERIENCE_REVIEW').toString('utf8'));
      const validated=validateExperienceReview(review,request);
      demand(validated.valid,'EXPERIENCE_REVIEW_INVALID: '+validated.problems.join('; '));
      experienceReview={status:validated.status,verdict:validated.verdict,authority:validated.authority,mode:validated.mode,reviewerRunId:review.reviewer.runId,channelRef:review.reviewer.channelRef,findings:validated.findings};
      for(const finding of validated.findings) {
        const match=(receipt.findings??[]).find(f=>f.id===finding.id);
        demand(match && match.route===finding.route && ['HIGH','MEDIUM','LOW'].includes(match.priority) &&
          ['HIGH','MEDIUM','LOW'].indexOf(match.priority)<=['HIGH','MEDIUM','LOW'].indexOf(finding.severity) &&
          match.symptom===finding.symptom && match.acceptance===finding.acceptance &&
          (match.evidenceRef===finding.evidenceRef || match.reassessment?.evidenceRef===finding.evidenceRef) &&
          ['UNVERIFIED','PERSISTS','REGRESSED','IMPROVED_BUT_OPEN','DEFERRED'].includes(match.disposition) &&
          receipt.openCarryover?.includes(finding.id),'REVIEW_FINDING_UNACCOUNTED: '+finding.id);
      }
    }
    if(experienceReview.verdict==='REVISE') demand(receipt.gates?.experience==='REVISE','EXPERIENCE_REVISE: current review finding cannot be hidden behind another verdict');
    if(receipt.gates?.experience==='REVISE') demand(experienceReview.verdict==='REVISE','EXPERIENCE_REVISE requires a current review');
    const obligations=record.preEditCheckpoint.conceptReview?.productionObligations??[];
    let productTestEvidence=null;
    if(Object.hasOwn(bundle,'productTestEvidence')){
      const report=JSON.parse(read(bundle.productTestEvidence,'PRODUCT_TEST').toString('utf8'));
      demand(obj(report)&&report.sourceDigest===currentDigest&&text(report.command)&&text(report.environment)&&report.exitCode===0&&report.result==='PASS'&&
        Array.isArray(report.checks)&&report.checks.length===3&&
        ['FUNCTIONAL','ACCESSIBILITY','PERFORMANCE'].every(kind=>report.checks.filter(c=>c?.kind===kind&&c.result==='PASS'&&text(c.evidence)).length===1),'Invalid or incomplete product test report');
      if(obligations.length){
        const reports=report.obligations;
        demand(Array.isArray(reports)&&reports.length===obligations.length&&new Set(reports.map(x=>x.id)).size===reports.length,'PRODUCT_OBLIGATIONS_INCOMPLETE');
        for(const obligation of obligations){
          const row=reports.find(x=>x.id===obligation.id),identity=hashArtifact(obligation);
          demand(keys(row,['id','obligationHash','result','evidence'])&&row.obligationHash===identity&&row.result==='PASS','PRODUCT_OBLIGATION_UNVERIFIED: '+obligation.id);
          const test=JSON.parse(read(row.evidence,'PRODUCT_OBLIGATION').toString('utf8'));
          demand(obj(test)&&test.id===obligation.id&&test.obligationHash===identity&&test.sourceDigest===currentDigest&&test.result==='PASS'&&test.exitCode===0&&text(test.command)&&text(test.environment)&&text(test.assertion),'PRODUCT_OBLIGATION_EVIDENCE_INVALID: '+obligation.id);
        }
      }
      productTestEvidence={status:'MATCHED',sha256:bundle.productTestEvidence.sha256};
    }
    if(obligations.length&&receipt.iterationVerdict==='COMPLETE')demand(productTestEvidence?.status==='MATCHED','PRODUCT_OBLIGATIONS_REQUIRE_FINAL_TESTS');
    if(receipt.gates?.experience==='PASS') demand(experienceReview.verdict==='PASS'&&['HUMAN_REVIEW','INDEPENDENT_REVIEW'].includes(experienceReview.mode)&&productTestEvidence?.status==='MATCHED','EXPERIENCE_PASS_REQUIRES_INDEPENDENT_REVIEW_AND_PRODUCT_TESTS');
    return {valid:true,status:'MATCHED',files:files.sort((a,b)=>a.path.localeCompare(b.path,'en')),decisionHash:check.hashes.decisionHash,
      preEditCaptureHash:preEditCaptureIdentity(record,bundle.captures.filter(c=>c.phase==='BEFORE')),
      preEditAuthority:'UNVERIFIED',...(scopeReconciliation?{scopeReconciliation:{status:scopeReconciliation.status,subjectHash:scopeReconciliation.subjectHash}}:{}),reviewRequest:request,experienceReview,productTestEvidence,problems};
  } catch(error) {
    problems.push('STATE_EVIDENCE_INVALID: '+error.message);
    return {valid:false,status:'INVALID',files:[],decisionHash:null,preEditAuthority:'UNVERIFIED',problems};
  }
}
