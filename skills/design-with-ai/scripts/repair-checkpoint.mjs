import {createHash} from 'node:crypto';
import {readFileSync,realpathSync,writeFileSync,lstatSync} from 'node:fs';
import {relative,isAbsolute,resolve,dirname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const hash = data => createHash('sha256').update(data).digest('hex');
const inside = path => path && !isAbsolute(path) && path !== '..' && !path.startsWith('..'+sep);

// Only explicitly selected source files. Never execute a receipt-provided path
// or restore a tree. The caller reviews the proposed diff before applying it.
export function saveCheckpoint(root, output, files) {
  root = realpathSync(root);
  const parent = realpathSync(dirname(output));
  if (parent === root || inside(relative(root,parent)) || !files.length)
    throw Error('Use an external destination and explicit source files');
  const entries = files.map(file => {
    const path = resolve(root,file);
    const name = relative(root,realpathSync(path));
    if (!inside(name) || !lstatSync(path).isFile() || name.split(sep).includes('.git'))
      throw Error('Invalid source path');
    const data = readFileSync(path);
    return {name,sha256:hash(data),content:data.toString('base64')};
  });
  const json = JSON.stringify({root,entries});
  writeFileSync(output,json,{flag:'wx',mode:0o600});
  return hash(json);
}

export function previewRestore(root, file, best, last) {
  root = realpathSync(root);
  const path = resolve(root,file);
  const name = relative(root,realpathSync(path));
  if (!inside(name) || !lstatSync(path).isFile()) throw Error('Invalid source path');
  function load(checkpoint) {
    const record = JSON.parse(readFileSync(checkpoint,'utf8'));
    const entry = record.entries.find(x=>x.name===name);
    if (record.root !== root || !entry || hash(Buffer.from(entry.content,'base64'))!==entry.sha256)
      throw Error('Checkpoint mismatch');
    return entry;
  }
  const current = load(last);
  if (hash(readFileSync(path)) !== current.sha256) throw Error('Intervening changes, merge manually');
  return Buffer.from(load(best).content,'base64');
}

if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const [, , mode,root,output,...args]=process.argv;
  if (mode==='save') console.log(saveCheckpoint(root,output,args));
  else if (mode==='preview' && args.length===3)
    writeFileSync(output,previewRestore(root,...args),{flag:'wx',mode:0o600});
  else throw Error('save ROOT EXTERNAL_FILE SOURCE... or preview ROOT NEW_FILE SOURCE BEST LAST');
}
