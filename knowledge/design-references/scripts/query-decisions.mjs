#!/usr/bin/env node
import { loadRecords,loadPatterns,parseArgs } from './lib.mjs';
import { selectDesignDecisions } from './decision-selection.mjs';
try {
 const args=parseArgs(process.argv.slice(2));
 const allowed=['topic','state','surface','platform','constraints','limit'];
 if(args._.length||Object.keys(args).some(k=>k!=='_'&&!allowed.includes(k)))throw new Error('Unsupported decision query option');
 const result=selectDesignDecisions(loadRecords(),loadPatterns(),{topic:args.topic,state:args.state,surface:args.surface,platform:args.platform,constraints:args.constraints,limit:Number(args.limit??6)});
 console.log(JSON.stringify(result,null,2));
 process.exitCode=result.coverageGaps.length?2:0;
} catch(error){console.error(error.message);process.exitCode=1;}
