#!/usr/bin/env node
// Run from a base-approved trusted host, not candidate-controlled tooling.
// The base/head arguments MUST come from the trusted PR event/coordinator.
// A local caller can choose arbitrary commits; that is not merge authority.
// Evidence-bearing API requires a trusted isolated checkout and event project ID.
// The CLI is the base-only applicability check; it does not run candidate code.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, realpathSync, readFileSync, existsSync } from 'node:fs';
import { resolve, relative, isAbsolute, sep, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkProof, runGate } from './run-iteration-gate.mjs';
import { validateAuthorityPolicy } from './structural-authority.mjs';

const POLICY_PATH='.design-with-ai/consumer-policy.json';
const MAX_DIFF=4*1024*1024, MAX_POLICY=64*1024, MAX_PATHS=4096, MAX_EXEMPTIONS=128, MAX_AUTHORITY=128*1024;
const fullSha=v=>typeof v==='string' && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(v);
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const text=v=>typeof v==='string'&&v.trim().length>0;
const demand=(ok,message)=>{if(!ok)throw new Error(message);};
const keys=(v,required)=>object(v)&&required.every(k=>Object.hasOwn(v,k))&&Object.keys(v).every(k=>required.includes(k));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const safePath=p=>typeof p==='string'&&p.length<=1024&&p.split('/').every(x=>/^[A-Za-z0-9_.-]+$/.test(x)&&x!=='.'&&x!=='..'&&!x.endsWith('.')&&!/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(x));
const governance=p=>p.split('/').some(s=>s.startsWith('.')) || /(?:^|\/)(?:AGENTS\.md|CODEOWNERS|package\.json|package-lock\.json|pnpm-lock\.yaml|yarn\.lock)$/i.test(p);
function git(repo,args,maxBuffer=MAX_DIFF){
 const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^GIT_/i.test(k)));
 Object.assign(env,{GIT_OPTIONAL_LOCKS:'0',GIT_TERMINAL_PROMPT:'0',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:process.platform==='win32'?'NUL':'/dev/null'});
 const result=spawnSync('git',['--no-replace-objects','-c','core.fsmonitor=false','-C',repo,...args],{encoding:'buffer',shell:false,windowsHide:true,timeout:15000,maxBuffer,env});
 demand(!result.error&&result.status===0,'Git '+args[0]+' failed or timed out');
 return result.stdout;
}
function decode(bytes){
 const s=bytes.toString('utf8');
 demand(Buffer.from(s,'utf8').equals(bytes),'Unrepresentable Git output');
 return s;
}
function commit(repo,sha){
 demand(fullSha(sha),'Expected immutable full commit ID');
 demand(decode(git(repo,['cat-file','-t',sha],4096)).trim()==='commit','Expected commit object');
}
function treeEntry(repo,sha,path){
 const s=decode(git(repo,['ls-tree','-z',sha,'--',path],4096));
 const match=/^(100644|100755) blob [a-f0-9]+\t([^\0]+)\0$/.exec(s);
 return match&&match[2]===path?match[1]:null;
}
function readPolicy(repo,base){
 demand(treeEntry(repo,base,POLICY_PATH)==='100644','Missing regular base-approved consumer policy');
 const bytes=git(repo,['show',base+':'+POLICY_PATH],MAX_POLICY);
 const p=JSON.parse(decode(bytes));
 demand((keys(p,['schemaVersion','nonvisualPaths'])||keys(p,['schemaVersion','nonvisualPaths','structuralAuthority']))&&p.schemaVersion===1&&Array.isArray(p.nonvisualPaths)&&p.nonvisualPaths.length<=MAX_EXEMPTIONS,'Invalid base policy');
 if(Object.hasOwn(p,'structuralAuthority'))validateAuthorityPolicy(p.structuralAuthority);
 const allowed=new Map(), lower=new Set();
 for(const entry of p.nonvisualPaths){
  demand(keys(entry,['path','reason'])&&safePath(entry.path)&&!governance(entry.path)&&text(entry.reason)&&entry.reason.length>=12&&entry.reason.length<=2000,'Unsafe or invalid nonvisual exemption');
  demand(!lower.has(entry.path.toLowerCase()),'Duplicate or case-aliased nonvisual exemption');
  demand(treeEntry(repo,base,entry.path)==='100644','Nonvisual exemption must name an existing regular base file');
  lower.add(entry.path.toLowerCase());allowed.set(entry.path,entry.reason);
 }
 return {allowed,policySha256:hash(bytes),structuralAuthority:p.structuralAuthority??null};
}
function readDiff(repo,base,head){
 const bytes=git(repo,['diff','--raw','-z','--no-renames','--no-ext-diff','--no-textconv','--no-abbrev','--no-relative','--ignore-submodules=none',base,head,'--']);
 const raw=decode(bytes);
 if(!raw)return [];
 const fields=raw.split('\0');
 demand(fields.pop()===''&&fields.length%2===0&&fields.length/2<=MAX_PATHS,'Malformed or oversized Git diff');
 const changes=[];
 for(let i=0;i<fields.length;i+=2){
  const m=/^:([0-7]{6}) ([0-7]{6}) [a-f0-9]+ [a-f0-9]+ ([AMDTU])$/.exec(fields[i]);
  demand(m&&safePath(fields[i+1]),'Unknown or unsafe Git diff path/status');
  changes.push({path:fields[i+1],oldMode:m[1],newMode:m[2],status:m[3]});
 }
 return changes;
}
export function inspectConsumerImpact({repo,base,head}){
 demand(text(repo),'Repository object store required');
 const root=resolve(repo);
 commit(root,base);commit(root,head);
 const {allowed,policySha256,structuralAuthority}=readPolicy(root,base);
 // Compare the actual PR merge-base diff AND base-to-head. Divergence
 // cannot silently exempt paths touched on one side of the comparison.
 const mergeBases=decode(git(root,['merge-base','--all',base,head],4096)).trim().split(/\s+/);
 demand(mergeBases.length===1&&fullSha(mergeBases[0]),'Ambiguous PR merge base');
 const changes=[...readDiff(root,mergeBases[0],head),...readDiff(root,base,head)];
 const byPath=new Map(), lower=new Map();
 for(const change of changes){
  const previous=lower.get(change.path.toLowerCase());
  demand(previous===undefined||previous===change.path,'Case-aliased changed paths');
  lower.set(change.path.toLowerCase(),change.path);
  const exempt=allowed.has(change.path)&&change.oldMode==='100644'&&
    ((change.status==='M'&&change.newMode==='100644')||(change.status==='D'&&change.newMode==='000000'));
  const current=byPath.get(change.path);
  byPath.set(change.path,{path:change.path,nonvisual:(current?.nonvisual??true)&&exempt,...(exempt?{reason:allowed.get(change.path)}:{})});
 }
 const changedPaths=[...byPath.values()].sort((a,b)=>a.path.localeCompare(b.path,'en'));
 const requiredPaths=changedPaths.filter(x=>!x.nonvisual).map(x=>x.path);
 return {status:requiredPaths.length?'STRUCTURAL_EVIDENCE_REQUIRED':'NOT_APPLICABLE',base,head,mergeBase:mergeBases[0],policySha256,structuralAuthorityConfigured:structuralAuthority!==null,changedPaths,requiredPaths};
}
export function consumerArtifactPath(root,path,{newFile=false}={}){
 demand(text(path)&&isAbsolute(path),'Expected absolute proof input path from trusted caller');
 const base=realpathSync(root), candidate=resolve(path), rel=relative(base,candidate);
 demand(rel&&!rel.startsWith('..'+sep)&&rel!=='..'&&!isAbsolute(rel),'Proof input outside evidence root');
 let current=base;
 for(const [i,part] of rel.split(sep).entries()){
  demand(safePath(part),'Unsafe artifact path segment');
  current=join(current,part);
  if(newFile && i===rel.split(sep).length-1){demand(!existsSync(current),'Proof output already exists');return candidate;}
  const stat=lstatSync(current);
  demand(!stat.isSymbolicLink()&&(i===rel.split(sep).length-1?stat.isFile()&&stat.nlink===1&&stat.size>0&&stat.size<=16*1024*1024:stat.isDirectory()),'Unsafe proof input');
 }
 demand(realpathSync(candidate)===current,'Aliased proof input');
 return candidate;
}
// Git for Windows can report a junction/short-name spelling while Node
// resolves the same directory to its physical long-name path. Resolve BOTH
// via the filesystem. Do not equate unrelated roots by suffix or basename.
export function sameRepositoryRoot(expected,reported){
 try{
  if(!isAbsolute(expected)||!isAbsolute(reported))return false;
  const a=realpathSync.native(expected),b=realpathSync.native(reported);
  return process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b;
 }catch{return false;}
}
// The protected caller uses this exact repository check before collecting
// or signing evidence. It does not authenticate the supplied event.
export function assertConsumerCheckout(repo,head){
 const sourceRoot=realpathSync(resolve(repo));
 demand(fullSha(head),'Expected immutable head commit');
 demand(sameRepositoryRoot(sourceRoot,decode(git(sourceRoot,['rev-parse','--show-toplevel'],4096)).trim()),'Candidate must be the full repository root');
 demand(decode(git(sourceRoot,['rev-parse','HEAD'],4096)).trim()===head,'Candidate checkout differs from PR head');
 demand(decode(git(sourceRoot,['status','--porcelain=v1','-z','--untracked-files=all','--ignore-submodules=none']))==='','Candidate checkout is not clean');
 return sourceRoot;
}

export function evaluateConsumerGate({repo,base,head,projectId=null,proofOptions=null,createProof=false}){
 try{
  const impact=inspectConsumerImpact({repo,base,head});
  if(impact.status==='NOT_APPLICABLE')return {...impact,success:true,verdict:'NOT_APPLICABLE',limitation:'Base policy determines nonvisual applicability; this is not visual acceptance.'};
  if(proofOptions===null)return {...impact,success:false,verdict:'NOT_VERIFIED',reason:impact.structuralAuthorityConfigured?'Current structural proof and authenticated independent authority required':'Missing independently enrolled structural authority in the base-approved consumer policy'};
  // Optional diagnostics on a trusted isolated runner holding the exact
  // candidate checkout and product evidence. Never execute candidate code
  // or use an artifact's declared source root as authority.
  const sourceRoot=assertConsumerCheckout(repo,head);
  const evidenceRoot=join(sourceRoot,'.design-with-ai');
  demand(lstatSync(evidenceRoot).isDirectory()&&!lstatSync(evidenceRoot).isSymbolicLink(),'Invalid evidence root');
  demand(keys(proofOptions,['receipt','baseline','ledger','proof','renderEvidence'])||keys(proofOptions,['receipt','baseline','ledger','proof','renderEvidence','authority']),'Invalid trusted proof inputs');
  const receipt=consumerArtifactPath(evidenceRoot,proofOptions.receipt),baseline=consumerArtifactPath(evidenceRoot,proofOptions.baseline),ledger=consumerArtifactPath(evidenceRoot,proofOptions.ledger),proof=consumerArtifactPath(evidenceRoot,proofOptions.proof,{newFile:createProof===true});
  demand(ledger===join(evidenceRoot,'findings-ledger.json'),'Expected canonical ledger');
  const renderEvidence=proofOptions.renderEvidence===null?null:consumerArtifactPath(evidenceRoot,proofOptions.renderEvidence);
  const approved=readPolicy(sourceRoot,base);
  demand(approved.policySha256===impact.policySha256,'Base policy changed');
  let authorityContext=null, authorityPath=null, authorityBytes=null;
  if(Object.hasOwn(proofOptions,'authority')){
    demand(approved.structuralAuthority && projectId===approved.structuralAuthority.projectId,'No matching independently enrolled base authority');
    authorityPath=consumerArtifactPath(evidenceRoot,proofOptions.authority);
    const st=lstatSync(authorityPath);
    demand(st.size>0&&st.size<=MAX_AUTHORITY,'Authority evidence exceeds bound');
    authorityBytes=readFileSync(authorityPath);
    authorityContext={base,head,policySha256:approved.policySha256,policy:approved.structuralAuthority,attestations:JSON.parse(authorityBytes.toString('utf8'))};
  }
  const opts={receipt,baseline,ledger,renderEvidence,sourceRoot,workspaceCwd:sourceRoot,requireStructural:true,authorityContext};
  if(createProof===true){
    demand(authorityContext!==null,'Protected structural proof creation requires enrolled authority');
    const ran=runGate({...opts,proof});
    if(ran.exitCode!==0)return {...impact,success:false,verdict:'NOT_VERIFIED',reason:'Current gate failed',proofStatus:ran.proof.result};
  }
  const checked=checkProof({...opts,checkProof:proof});
  if(authorityPath!==null)demand(readFileSync(authorityPath).equals(authorityBytes),'Authority artifact changed during protected check');
  demand(decode(git(sourceRoot,['rev-parse','HEAD'],4096)).trim()===head && decode(git(sourceRoot,['status','--porcelain=v1','-z','--untracked-files=all','--ignore-submodules=none']))==='','Candidate changed during protected verification');
  const success=checked.valid===true&&checked.processExitCode===0&&checked.completionEligible===true&&checked.verdict==='COMPLETE'&&checked.preEditAuthority==='VERIFIED_BY_PINNED_SIGNERS'&&authorityContext!==null;
  return {...impact,status:success?'VERIFIED_COMPLETE':impact.status,success,verdict:success?'COMPLETE':'NOT_VERIFIED',
    reason:success?'Current structural proof and enrolled independent authorities matched':checked.valid?'Independent acceptance or full completion not established':'Current structural proof invalid',proofStatus:checked};
 }catch(error){return {status:'BLOCKED',success:false,verdict:'NOT_VERIFIED',reason:error.message};}
}
function main(){
 const argv=process.argv.slice(2), values={};
 try{
  demand(argv.length===6,'Usage: protected-consumer-gate.mjs --repo <trusted Git object store> --base <sha> --head <sha>');
  for(let i=0;i<argv.length;i+=2){
   const key=argv[i].slice(2);
   demand(['--repo','--base','--head'].includes(argv[i])&&!Object.hasOwn(values,key)&&text(argv[i+1]),'Invalid or duplicate option');
   values[key]=argv[i+1];
  }
  const result=evaluateConsumerGate(values);
  console.log(JSON.stringify(result,null,2));
  process.exitCode=result.success===true?0:1;
 }catch(error){console.error(error.message);process.exitCode=2;}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main();
