import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {verifyLabWitness} from './custody-lab.mjs';

const [root,stage,...previous]=process.argv.slice(2);
if(!root||!['initial','restart'].includes(stage)||previous.length!==(stage==='restart'?2:0))throw Error('Expected custody lab root, stage and prior fingerprints');
const fingerprints=[];
for(const role of ['collector','reviewer']){
 const challenge=JSON.parse(readFileSync(join(root,'runtime',role+'-challenge.json'),'utf8'));
 if(challenge.peerKeyRequired!==(stage==='restart'))throw Error('Wrong challenge phase');
 const witness=JSON.parse(readFileSync(join(root,role,'witness-'+challenge.nonce+'.json'),'utf8'));
 fingerprints.push(verifyLabWitness(witness,role,challenge));
}
if(fingerprints[0]===fingerprints[1])throw Error('Lab roles share a key');
if(stage==='restart'&&fingerprints.some((fp,i)=>fp!==previous[i]))throw Error('Lab key changed after service restart');
console.log(JSON.stringify({status:'LAB_WITNESSES_VERIFIED',stage,collector:fingerprints[0],reviewer:fingerprints[1],productionAuthority:false}));
