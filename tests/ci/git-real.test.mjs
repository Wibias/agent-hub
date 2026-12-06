import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync,writeFileSync,rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { resolveGitContext,gitBlobOid } from '../../memory-engine/git-freshness.mjs';
test('real git processes resolve a repository with spaces and shell metacharacters',()=>{
 const dir=mkdtempSync(join(tmpdir(),'git test & '));
 const git=(...args)=>execFileSync('git',['-C',dir,...args],{encoding:'utf8'}).trim();
 try {
  git('init','-b','main'); writeFileSync(join(dir,'a & b.txt'),'data'); git('add','.');git('-c','user.name=Local','-c','user.email=test@example.invalid','commit','-m','test');
  const result=resolveGitContext({cwd:dir}); assert.equal(result.branch,'main'); assert.equal(result.revisionSha,git('rev-parse','HEAD'));
  assert.equal(gitBlobOid({...result,path:'a & b.txt'}),git('rev-parse','HEAD:a & b.txt'));
 } finally {rmSync(dir,{recursive:true,force:true});}
});
