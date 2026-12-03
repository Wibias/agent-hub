// Disposable hosted-runner fixture only; the fixed native controller owns
// the protected directory, journal, service launch and temporary ACL.
import {readFileSync,realpathSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {reservePreEditRelease} from './dwa/authority-host/pre-edit-reservation.mjs';

try{
 if(process.platform!=='win32'||process.env.GITHUB_ACTIONS!=='true'||process.env.RUNNER_OS!=='Windows'||process.argv.length!==3)throw Error('hosted Windows fixture required');
 const root=realpathSync(process.argv[2]);
 const expected=resolve(process.env.ProgramData,'AgentHubDwaCustodyLab','write-boundary');
 if(root.toLowerCase()!==expected.toLowerCase())throw Error('wrong fixture root');
 const journalRoot=join(root,'journal');
 const input=JSON.parse(readFileSync(join(journalRoot,'reservation-input.json'),'utf8'));
 if(input.options.repo!==join(root,'source')||input.options.event.repository!=='fixture/product'||input.options.event.repositoryId!=='123')throw Error('only the fixed synthetic repository is supported');
 const r=reservePreEditRelease(input.options,input.paths,input.signed,{journalRoot,runId:'windows-custody-boundary-lab'});
 if(r.status!=='PRE_EDIT_RESERVED'||r.mutationAuthorized!==false)throw Error('wrong reservation contract');
 console.log(r.status);
}catch(error){console.error(error.message);process.exitCode=1;}
