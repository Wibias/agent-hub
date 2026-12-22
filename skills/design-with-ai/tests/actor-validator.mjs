import {readFileSync} from 'node:fs';
import {validateGLB} from '../scripts/actor-validator.mjs';
import assert from 'node:assert/strict';
const bytes = readFileSync(process.argv[2]);
const issues = await validateGLB(bytes);
console.log(issues.numErrors, issues.numWarnings);
await assert.rejects(validateGLB(bytes.subarray(0, bytes.length-32)), /GLB_/);
console.log("truncation rejected");
