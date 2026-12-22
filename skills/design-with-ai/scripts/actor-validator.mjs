import {validateBytes} from 'gltf-validator';

export async function validateGLB(bytes) {
  const report = await validateBytes(bytes, {format:'glb', maxIssues:0});
  if (report.issues.numErrors || !report.info || bytes.toString('ascii',0,4)!=='glTF')
    throw Error(JSON.stringify(report.issues.messages.filter(m=>m.severity===0).slice(0,5)));
  return report.issues;
}
