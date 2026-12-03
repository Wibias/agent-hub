import {createPrivateKey,createPublicKey,generateKeyPairSync,sign,verify,createHash} from 'node:crypto';
import {lstatSync,readFileSync,openSync,closeSync,writeFileSync,fsyncSync,existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const domain='AgentHub:DWA:CustodyLab:v1\n';
const kind='DWA_CUSTODY_LAB_ONLY';
const roles=['collector','reviewer'];
const demand=(v,m)=>{if(!v)throw Error(m);};
const keys=(v,k)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const nonce=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
function readRegular(path,max=4096){
 const st=lstatSync(path);
 demand(st.isFile()&&!st.isSymbolicLink()&&st.nlink===1&&st.size>0&&st.size<=max,'Invalid lab file');
 const bytes=readFileSync(path);demand(bytes.length===st.size,'Lab file changed');
 return bytes;
}
function writeNew(path,bytes){
 const fd=openSync(path,'wx',0o600);
 try{writeFileSync(fd,bytes);fsyncSync(fd);}finally{closeSync(fd);}
}
function parseChallenge(c){
 demand(keys(c,['schemaVersion','kind','nonce','peerKeyRequired'])&&c.schemaVersion===1&&c.kind===kind&&nonce(c.nonce)&&typeof c.peerKeyRequired==='boolean','Invalid custody lab challenge');
 return c;
}
function keyIdentity(state){
 const privatePath=join(state,'custody-lab-private.pk8'),publicPath=join(state,'custody-lab-public.pem');
 const hasPrivate=existsSync(privatePath),hasPublic=existsSync(publicPath);
 demand(hasPrivate===hasPublic,'Incomplete custody identity; no automatic replacement');
 let privateKey,publicKey;
 if(hasPrivate){
  const bytes=readRegular(privatePath);
  try{privateKey=createPrivateKey({key:bytes,type:'pkcs8',format:'der'});}
  finally{bytes.fill(0);}
  publicKey=createPublicKey(privateKey);
  demand(readRegular(publicPath).toString('utf8')===publicKey.export({type:'spki',format:'pem'}),'Custody public pin changed');
 }else{
  ({privateKey,publicKey}=generateKeyPairSync('ed25519'));
  const bytes=privateKey.export({type:'pkcs8',format:'der'});
  try{writeNew(privatePath,bytes);}finally{bytes.fill(0);}
  writeNew(publicPath,publicKey.export({type:'spki',format:'pem'}));
 }
 demand(privateKey.asymmetricKeyType==='ed25519','Expected Ed25519 custody key');
 return {privateKey,publicKey};
}
function payload(role,c){
 demand(roles.includes(role),'Unknown custody lab role');
 parseChallenge(c);
 return {schemaVersion:1,kind,role,nonce:c.nonce,peerKeyRequired:c.peerKeyRequired,productionAuthority:false};
}
function bytes(p){return Buffer.from(domain+JSON.stringify(p),'utf8');}
export function createLabWitness(state,role,challenge){
 const p=payload(role,challenge);
 const {privateKey,publicKey}=keyIdentity(state);
 return {payload:p,publicKey:publicKey.export({type:'spki',format:'pem'}),signature:sign(null,bytes(p),privateKey).toString('base64')};
}
export function verifyLabWitness(witness,role,challenge){
 demand(keys(witness,['payload','publicKey','signature']),'Invalid custody witness');
 const p=payload(role,challenge);
 demand(JSON.stringify(witness.payload)===JSON.stringify(p),'Custody witness subject mismatch');
 demand(typeof witness.publicKey==='string'&&witness.publicKey.length<=4096,'Invalid public pin');
 const key=createPublicKey(witness.publicKey);
 demand(key.asymmetricKeyType==='ed25519'&&key.export({type:'spki',format:'pem'})===witness.publicKey,'Invalid custody public key');
 demand(typeof witness.signature==='string'&&/^[A-Za-z0-9+/]{86}==$/.test(witness.signature),'Invalid custody signature');
 const signature=Buffer.from(witness.signature,'base64');
 demand(signature.toString('base64')===witness.signature&&verify(null,bytes(p),key,signature),'Custody signature mismatch');
 return createHash('sha256').update(key.export({type:'spki',format:'der'})).digest('hex');
}
function expectDenied(path,flag){
 let fd;
 try{fd=openSync(path,flag);}
 catch(error){demand(['EACCES','EPERM'].includes(error.code),'Expected OS access denial, not '+error.code);return;}
 finally{if(fd!==undefined)closeSync(fd);}
 throw Error('Forbidden lab file access was permitted');
}
function run(role,root){
 demand(process.platform==='win32'&&roles.includes(role),'Windows custody lab role required');
 const state=join(root,role),peer=join(root,role==='collector'?'reviewer':'collector'),runtime=join(root,'runtime');
 const c=parseChallenge(JSON.parse(readRegular(join(runtime,role+'-challenge.json')).toString('utf8')));
 for(const flag of ['r','r+'])expectDenied(join(peer,'peer-guard.txt'),flag);
 if(c.peerKeyRequired)for(const flag of ['r','r+'])expectDenied(join(peer,'custody-lab-private.pk8'),flag);
 for(const name of ['custody-lab.mjs','node.exe',role+'-challenge.json'])expectDenied(join(runtime,name),'r+');
 const witness=createLabWitness(state,role,c);
 writeNew(join(state,'witness-'+c.nonce+'.json'),JSON.stringify(witness)+'\n');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  demand(process.argv.length===4,'Expected fixed custody lab role and root');
  run(process.argv[2],process.argv[3]);
 }catch(error){console.error(error.message);process.exitCode=1;}
}
