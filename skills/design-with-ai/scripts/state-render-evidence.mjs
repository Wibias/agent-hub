// State-matrix and artifact identity checks. No capture, render authenticity,
// source chronology or aesthetic review is inferred from these checks.
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, resolve, relative, isAbsolute, sep } from 'node:path';
import { inflateSync } from 'node:zlib';
import { canonicalStringify, validateAll, validCaptureContext } from './validate-design-decision.mjs';
import { buildExperienceReviewRequest, validateExperienceReview } from './experience-review.mjs';
import { preEditCaptureIdentity } from './structural-authority.mjs';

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
const MAX_FILE = 16*1024*1024, MAX_TOTAL = 256*1024*1024, MAX_PIXELS = 16*1024*1024;
const MAX_ROWS = 128, MAX_FILES = 1024;
const crcTable = Uint32Array.from({length:256},(_,i)=>{
  let c=i;
  for(let n=0;n<8;n++) c=(c>>>1)^((c&1)?0xedb88320:0);
  return c>>>0;
});
function crc32(bytes) {
  let c=0xffffffff;
  for(const byte of bytes) c=(c>>>8)^crcTable[(c^byte)&255];
  return (c^0xffffffff)>>>0;
}

// Bounded, dependency-free PNG profile used by browser/native adapters.
// Unsupported PNG encoding is explicitly unverified, not silently accepted.
function pngDimensions(bytes) {
  demand(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])), 'invalid PNG signature');
  let offset=8, width=0, height=0, channels=0, ended=false, dataEnded=false;
  const data=[];
  while(offset+12<=bytes.length) {
    const length=bytes.readUInt32BE(offset), end=offset+12+length;
    demand(end<=bytes.length, 'truncated PNG chunk');
    const type=bytes.toString('ascii',offset+4,offset+8), body=bytes.subarray(offset+8,end-4);
    demand(/^[A-Za-z]{4}$/.test(type) && crc32(bytes.subarray(offset+4,end-4))===bytes.readUInt32BE(end-4), 'invalid PNG chunk or CRC');
    if(offset===8) demand(type==='IHDR', 'PNG header missing');
    if(type==='IHDR') {
      demand(offset===8 && length===13, 'invalid PNG header');
      width=body.readUInt32BE(0); height=body.readUInt32BE(4);
      channels=body[9]===2?3:body[9]===6?4:0;
      demand(width>0 && height>0 && width*height<=MAX_PIXELS && channels>0 && body[8]===8 && body[10]===0 && body[11]===0 && body[12]===0, 'unsupported PNG dimensions or encoding');
    } else if(type==='IDAT') {
      demand(!dataEnded, 'nonconsecutive PNG data');
      data.push(body);
    } else if(type==='IEND') {
      demand(length===0 && end===bytes.length && data.length>0, 'invalid PNG end');
      ended=true; break;
    } else {
      demand(type[0]===type[0].toLowerCase() || type==='PLTE', 'unsupported PNG critical chunk');
      if(data.length) dataEnded=true;
    }
    offset=end;
  }
  demand(ended, 'truncated PNG or missing end');
  const stride=width*channels+1;
  const decoded=inflateSync(Buffer.concat(data),{maxOutputLength:stride*height});
  demand(decoded.length===stride*height, 'incomplete PNG pixel data');
  // Hash decoded pixels as well as file bytes. Re-encoding a placeholder
  // with different compression or ancillary chunks is not a new screenshot.
  const pixelHash=createHash('sha256');
  pixelHash.update(width+':'+height+':'+channels+':');
  let prior=Buffer.alloc(stride-1), row=Buffer.alloc(stride-1);
  for(let y=0;y<height;y++) {
    const start=y*stride, filter=decoded[start];
    demand(filter<=4,'invalid PNG scanline filter');
    for(let x=0;x<row.length;x++) {
      const left=x>=channels?row[x-channels]:0, up=prior[x], upperLeft=x>=channels?prior[x-channels]:0;
      let predictor=0;
      if(filter===1) predictor=left;
      if(filter===2) predictor=up;
      if(filter===3) predictor=(left+up)>>>1;
      if(filter===4) {
        const p=left+up-upperLeft, a=Math.abs(p-left), b=Math.abs(p-up), c=Math.abs(p-upperLeft);
        predictor=a<=b && a<=c?left:b<=c?up:upperLeft;
      }
      row[x]=(decoded[start+1+x]+predictor)&255;
    }
    pixelHash.update(row);
    [prior,row]=[row,prior];
  }
  return {width,height,pixelSha256:pixelHash.digest('hex')};
}


export function inspectStateEvidence(receiptPath, receipt, currentDigest) {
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
    demand(keys(bundle,['schemaVersion','decisionRecord','captures'],['experienceReview','productTestEvidence']) && bundle.schemaVersion===1,'invalid state evidence bundle');
    const record=bundle.decisionRecord;
    demand(keys(record,['packet','decision','preEditCheckpoint'],['slice','revisedSlice','refinement','designContract','implementationBinding','requireStructural']),'invalid decision record');
    const check=validateAll({...record,requireStructural:true});
    demand(check.ok && check.structuralIdentity==='MATCHED','MISSING_PRE_EDIT: '+check.errors.join('; '));
    const s=record.packet.structuralEvidence;
    demand(Array.isArray(s.stateMatrix) && s.stateMatrix.length<=MAX_ROWS,'state matrix exceeds budget');
    const scope=new Set((Array.isArray(receipt.scope)?receipt.scope:[]).map(x=>x?.route));
    const targets=new Set(s.riskInput.affectedScope.targets);
    demand(scope.size===targets.size && [...targets].every(t=>scope.has(t)),'state matrix scope differs from receipt scope');
    read({path:s.baseline.evidenceRef,sha256:s.baseline.evidenceHash},'BASELINE_INSPECTION');
    const conceptHashes=new Set(), conceptPixels=new Set();
    for(const direction of record.packet.directions) for(const artifact of direction.comparison.evidence) {
      const bytes=read({path:artifact.ref,sha256:artifact.sha256},'CONCEPT');
      if(check.riskLevel==='HIGH') {
        const pixels=pngDimensions(bytes).pixelSha256;
        demand(!conceptPixels.has(pixels),'duplicate decoded concept image');
        conceptPixels.add(pixels);
      }
      conceptHashes.add(artifact.sha256);
    }
    const rows=new Map();
    for(const row of s.stateMatrix) {
      demand(validCaptureContext(row.captureContext) && typeof row.transition==='boolean','MISSING_STATE: frozen capture context/transition flag missing: '+row.id);
      rows.set(row.id,row);
    }
    demand(Array.isArray(bundle.captures) && bundle.captures.length===rows.size*2,'MISSING_STATE: expected before and final capture for every row');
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
      demand(row && ['BEFORE','FINAL'].includes(c.phase),'unexpected capture state or phase');
      const key=c.stateId+':'+c.phase;
      demand(!seen.has(key),'duplicate state capture: '+key); seen.add(key);
      demand(c.surfaceId===row.surfaceId && c.state===row.state && c.viewport===row.viewport && same(c.context,row.captureContext),'capture context mismatch: '+key);
      demand(c.sourceDigest===(c.phase==='BEFORE'?s.baseline.sourceDigest:currentDigest),'STATE_SOURCE_STALE: '+key);
      demand(c.phase==='BEFORE' && absent ? c.baselineKind==='ADJACENT' : c.baselineKind===undefined || c.baselineKind==='MATCHED','baseline kind mismatch: '+key);
      demand(['command','environment','assertion'].every(k=>text(c[k])) && c.result==='PASS','runtime assertion missing or not passing: '+key);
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
    for(const id of rows.keys()) for(const phase of ['BEFORE','FINAL']) demand(seen.has(id+':'+phase),'MISSING_STATE: '+id+':'+phase);
    const request=buildExperienceReviewRequest(bundle,currentDigest);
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
    let productTestEvidence=null;
    if(Object.hasOwn(bundle,'productTestEvidence')){
      const report=JSON.parse(read(bundle.productTestEvidence,'PRODUCT_TEST').toString('utf8'));
      demand(obj(report)&&report.sourceDigest===currentDigest&&text(report.command)&&text(report.environment)&&report.exitCode===0&&report.result==='PASS'&&
        Array.isArray(report.checks)&&report.checks.length===3&&
        ['FUNCTIONAL','ACCESSIBILITY','PERFORMANCE'].every(kind=>report.checks.filter(c=>c?.kind===kind&&c.result==='PASS'&&text(c.evidence)).length===1),'Invalid or incomplete product test report');
      productTestEvidence={status:'MATCHED',sha256:bundle.productTestEvidence.sha256};
    }
    if(receipt.gates?.experience==='PASS') demand(experienceReview.verdict==='PASS'&&experienceReview.mode==='HUMAN_REVIEW'&&productTestEvidence?.status==='MATCHED','EXPERIENCE_PASS_REQUIRES_HUMAN_REVIEW_AND_PRODUCT_TESTS');
    return {valid:true,status:'MATCHED',files:files.sort((a,b)=>a.path.localeCompare(b.path,'en')),decisionHash:check.hashes.decisionHash,
      preEditCaptureHash:preEditCaptureIdentity(record,bundle.captures.filter(c=>c.phase==='BEFORE')),
      preEditAuthority:'UNVERIFIED',reviewRequest:request,experienceReview,productTestEvidence,problems};
  } catch(error) {
    problems.push('STATE_EVIDENCE_INVALID: '+error.message);
    return {valid:false,status:'INVALID',files:[],decisionHash:null,preEditAuthority:'UNVERIFIED',problems};
  }
}
