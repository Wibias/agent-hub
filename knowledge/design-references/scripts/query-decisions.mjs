#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { loadDecisionRecords,loadPatterns,parseArgs } from './lib.mjs';
import { selectAuthoringResources,selectDesignDecisions,validateDecisionRequest } from './decision-selection.mjs';

function authoringResources(request,{localOnly=false}={}) {
 const catalog=JSON.parse(readFileSync(new URL('../patterns/spatial-resources.json',import.meta.url),'utf8'));
 return selectAuthoringResources(localOnly?catalog.filter(lead=>lead.resource.startsWith('examples/')):catalog,request);
}

try {
 const argv=process.argv.slice(2);
 if(argv.filter(token=>token==='--evidence-only').length>1)throw new Error('--evidence-only may only be supplied once');
 const args=parseArgs(argv);
 const allowed=['topic','state','surface','platform','constraints','limit','resources','resources-only','evidence-only'];
 if(args._.length||Object.keys(args).some(k=>k!=='_'&&!allowed.includes(k)))throw new Error('Unsupported decision query option');
 for(const flag of ['resources','resources-only','evidence-only']){
  if(flag in args&&args[flag]!==true)throw new Error('--'+flag+' takes no value');
 }
 if(['resources','resources-only','evidence-only'].filter(flag=>args[flag]).length>1)throw new Error('Choose only one of --resources, --resources-only or --evidence-only');
 const only=args['resources-only'];
 const request={topic:args.topic,state:args.state??(only?'any':undefined),surface:args.surface,platform:args.platform,constraints:args.constraints,limit:Number(args.limit??(only?2:6))};
 if(only){
  validateDecisionRequest(request,{allowOpenTopic:true});
  console.log(JSON.stringify({scope:'AUTHORING_LEADS_NOT_EVIDENCE',
   authoringResources:authoringResources(request).map(lead=>({...lead,
    kind:lead.resource.startsWith('examples/')?'LOCAL_STUDY':'UPSTREAM_REFERENCE'}))},null,2));
 }else{
  const result=selectDesignDecisions(loadDecisionRecords(),loadPatterns(),request);
  if(args.resources)result.authoringResources=authoringResources(request);
  else if(!args['evidence-only']&&result.coverageGaps.length&&['spatial-camera','asset-identity'].includes(request.topic)){
   const leads=authoringResources({...request,limit:2},{localOnly:true});
   if(leads.length)result.authoringResources=leads;
  }
  console.log(JSON.stringify(result,null,2));
  process.exitCode=result.coverageGaps.length?2:0;
 }
} catch(error){console.error(error.message);process.exitCode=1;}
