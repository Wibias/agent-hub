import test from 'node:test';
import assert from 'node:assert/strict';
import { selectDesignDecisions, validateDecisionEntries } from '../scripts/decision-selection.mjs';

const now=new Date('2026-12-02T00:00:00Z');
const entry=(id,polarity='POSITIVE',overrides={})=>({id,topic:'containment',polarity,state:'browse',contextPlatform:'web-responsive',observation:'Related content is grouped',mechanism:'Meaningful boundary',appliesWhen:['Mixed content'],avoidWhen:['Comparison requires aligned rows'],evidenceSection:'Grouping example',...overrides});
const record=(id,entries,overrides={})=>({id,title:id,canonicalUrl:'https://example.com/'+id,sourceKind:'underlying-product',surfaceFamily:'library-launcher',platform:'web-responsive',flowStates:['browse'],evidenceClass:'OBSERVED',accessStatus:'AVAILABLE',reviewStatus:'reviewed',researchedBy:'researcher',reviewedBy:'reviewer',reviewedAt:'2026-11-30',lastVerifiedAt:'2026-11-30',ttlDays:90,decisionEntries:entries,...overrides});
const request={topic:'containment',state:'browse',surface:'library-launcher',platform:'web-responsive',constraints:'Mixed content',limit:4};
test('typed positive and negative decisions are independently retrieved and not treated as identical recommendations',()=>{
 const rows=[record('ref-positive',[entry('group')]),record('ref-negative',[entry('clutter','NEGATIVE')])];
 const result=selectDesignDecisions(rows,[],request,{now});
 assert.equal(result.coverageGaps.length,0);
 assert.equal(result.decisions.length,2);
 assert.equal(result.decisions.find(x=>x.polarity==='NEGATIVE').use,'COUNTEREXAMPLE_ONLY');
});
test('candidate, stale, unavailable, self-reviewed, marketing or inspiration cannot satisfy decision coverage',()=>{
 const rows=[record('ref-positive',[entry('group')]),...[
 {reviewStatus:'candidate'},{lastVerifiedAt:'2025-01-01'},{accessStatus:'PAYWALLED'},{accessStatus:'BLOCKED'},{reviewedBy:'researcher'},{evidenceClass:'MARKETING_CLAIM'},{evidenceClass:'INSPIRATION'},{lastVerifiedAt:'2027-01-01'}
 ].map((o,i)=>record('ref-bad-'+i,[entry('bad','NEGATIVE')],o))];
 const result=selectDesignDecisions(rows,[],request,{now});
 assert.equal(result.decisions.length,1);assert.ok(result.coverageGaps.some(g=>g.kind==='counterexample'));
});
test('wrong topic, state and platform cannot silently fill missing coverage',()=>{
 const rows=[record('ref-positive',[entry('group')]),record('ref-wrong',[entry('bad','NEGATIVE',{topic:'motion',state:'result',contextPlatform:'spatial-xr'})])];
 assert.ok(selectDesignDecisions(rows,[],request,{now}).coverageGaps.length);
});
test('cross-platform guidance is explicitly labeled, not counted as same-platform evidence',()=>{
 const rows=[record('ref-xr',[entry('comfort','MIXED',{contextPlatform:'spatial-xr'})])];
 const result=selectDesignDecisions(rows,[],{...request,platform:'native-desktop'},{now});
 assert.equal(result.decisions.length,0);assert.ok(result.coverageGaps.length);
});
test('legacy patterns preserve conditional advice and only live reviewed linked examples count',()=>{
 const a=record('ref-a',undefined), b=record('ref-b',undefined); delete a.decisionEntries; delete b.decisionEntries;
 const p={id:'pattern-card-grid-heterogeneous-telemetry',name:'Card grid',problem:'Heterogeneous signals',reviewStatus:'reviewed',synthesizedBy:'synth',reviewedBy:'reviewer',worksWhen:['Signals differ'],failsWhen:['All equal weight'],examples:['ref-a'],counterexamples:['ref-b']};
 const r=selectDesignDecisions([a,b],[p],request,{now});
 assert.equal(r.patterns.length,1);assert.equal(r.patterns[0].counterexamples[0].id,'ref-b');
 assert.equal(r.patterns[0].interpretation,'CONTEXTUAL_ALTERNATIVE_NOT_PROVEN_DEFECT');
 b.reviewStatus='stale';
 assert.ok(selectDesignDecisions([a,b],[p],request,{now}).coverageGaps.some(g=>g.kind==='counterexample'));
});
test('decision schema rejects invalid polarity, duplicate ids, unknown state and fabricated visual evidence',()=>{
 const good=record('ref-a',[entry('one')]);assert.deepEqual(validateDecisionEntries(good),[]);
 for(const entries of [[entry('one','BAD')],[entry('one'),entry('one')],[entry('one','POSITIVE',{state:'missing'})],[entry('one','POSITIVE',{visualVerified:true})]]) assert.ok(validateDecisionEntries({...good,decisionEntries:entries}).length);
});

import { readJsonl,validateRecord,loadRecords,loadPatterns,duplicateKey } from '../scripts/lib.mjs';
import { applyRevalidationDecisions } from '../scripts/revalidation-lib.mjs';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
test('candidate batch validates but cannot enter current reviewed query results or legacy data',()=>{
 const path=fileURLToPath(new URL('../candidates/2026-12-02-experience-decisions.jsonl',import.meta.url));
 const candidates=readJsonl(path),records=loadRecords(),ids=new Set(records.map(r=>r.id)),keys=new Set(records.map(duplicateKey));
 assert.equal(candidates.length,9);
 assert.equal(candidates.reduce((n,r)=>n+r.decisionEntries.length,0),21);
 for(const r of candidates){
  assert.deepEqual(validateRecord(r),[],r.id);
  assert.equal(r.reviewStatus,'candidate');assert.equal(r.reviewedBy,null);
  assert.equal(r.storagePolicy,'text-link-only');assert.ok(!r.tags.includes('visual-verified'));
  assert.ok(!ids.has(r.id));assert.ok(!keys.has(duplicateKey(r)));
 }
 assert.equal(selectDesignDecisions(candidates,[],{...request,state:'any'},{now}).decisions.length,0);
});
test('existing reviewed catalog supplies conditional patterns, not fake typed decision coverage',()=>{
 const result=selectDesignDecisions(loadRecords(),loadPatterns(),{...request,state:'any'},{now});
 assert.ok(result.patterns.some(p=>p.id==='pattern-card-grid-heterogeneous-telemetry'&&p.examples.length&&p.counterexamples.length));
 assert.ok(result.coverageGaps.length);
});
test('revalidation must explicitly inspect typed decisions',()=>{
 const row=record('ref-a',[entry('group')]);
 const d={id:row.id,verdict:'confirm',verifiedAt:'2026-12-02',verifier:'other',sourceChecked:true,analysisChecked:true,rightsChecked:true,accessStatus:'AVAILABLE',notes:'Reviewed source and rights'};
 assert.throws(()=>applyRevalidationDecisions([row],[d]),/decisionsChecked/);
 assert.equal(applyRevalidationDecisions([row],[{...d,decisionsChecked:true}]).summary.confirmed,1);
});
test('CLI reports honest coverage gaps instead of inserting candidate records',()=>{
 const cli=fileURLToPath(new URL('../scripts/query-decisions.mjs',import.meta.url));
 const result=spawnSync(process.execPath,[cli,'--topic','spatial-camera','--state','any','--surface','realtime-multiplayer','--platform','interactive-3d','--constraints','existing board and camera anchors'],{encoding:'utf8'});
 assert.equal(result.status,2,result.stderr);
 const value=JSON.parse(result.stdout);assert.equal(value.decisions.length,0);assert.ok(value.coverageGaps.length);
});

import { mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('review-batch refuses typed approval without explicit decision inspection',()=>{
 const dir=mkdtempSync(join(tmpdir(),'dwa-decision-review-'));
 try{
  const path=fileURLToPath(new URL('../candidates/2026-12-02-experience-decisions.jsonl',import.meta.url));
  const candidate=readJsonl(path)[0];
  const input=join(dir,'input.jsonl'),log=join(dir,'review.jsonl'),output=join(dir,'out.jsonl');
  writeFileSync(input,JSON.stringify(candidate)+'\n');
  const decision={id:candidate.id,verdict:'approve',reviewedAt:'2026-12-02',reviewer:'synthetic-reviewer',sourceChecked:true,rightsChecked:true,duplicateChecked:true,notes:'Synthetic fixture only, not a real source review'};
  writeFileSync(log,JSON.stringify(decision)+'\n');
  const cli=fileURLToPath(new URL('../scripts/review-batch.mjs',import.meta.url));
  const args=[cli,'--input',input,'--review-log',log,'--output',output];
  const bad=spawnSync(process.execPath,args,{encoding:'utf8'});
  assert.notEqual(bad.status,0);assert.match(bad.stderr,/decisionsChecked/);
  writeFileSync(log,JSON.stringify({...decision,decisionsChecked:true})+'\n');
  const good=spawnSync(process.execPath,args,{encoding:'utf8'});
  assert.equal(good.status,0,good.stderr);
  assert.equal(readJsonl(output)[0].reviewStatus,'reviewed');
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('spatial evidence gaps surface bounded local authoring leads without changing evidence', async () => {
  const { execFileSync, spawnSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const p = fileURLToPath(new URL('../scripts/query-decisions.mjs', import.meta.url));
  const args = ['--topic','spatial-camera','--state','any','--surface','operator-control',
    '--platform','web-responsive','--constraints','Blender baked workstation perspective','--limit','2'];
  const run = (extra) => {
    const r = spawnSync(process.execPath,[p,...args,...extra],{encoding:'utf8'});
    assert.ok([0,2].includes(r.status),r.stderr);
    return { exit: r.status, value: JSON.parse(r.stdout) };
  };
  const regular = run([]);
  const optedIn = run(['--resources']);
  const { authoringResources, ...evidence } = optedIn.value;
  assert.equal(regular.exit,optedIn.exit);
  const {authoringResources: fallback, ...regularEvidence} = regular.value;
  assert.deepEqual(evidence,regularEvidence);
  assert.deepEqual(run(['--evidence-only']), { exit: regular.exit, value: regularEvidence });
  const malformed = spawnSync(process.execPath,[p,...args,'--evidence-only','true','--evidence-only'],{encoding:'utf8'});
  assert.equal(malformed.status,1);
  assert.match(malformed.stderr,/--evidence-only/);
  assert.throws(() => execFileSync(process.execPath,[p,...args,'--evidence-only','--resources'],{stdio:'pipe'}));
  assert.equal(regular.exit,2);
  assert.equal(fallback.length,2);
  assert.ok(fallback.every(lead=>lead.resource.startsWith('examples/')));
  assert.equal(authoringResources[0].id,'working-view');
  assert.match(authoringResources[0].resource,/^examples\/spatial\//);
  assert.equal(authoringResources.length,2);
  assert.throws(() => execFileSync(process.execPath,[p,...args,'--resources','true'],{stdio:'pipe'}));
});

test('specific camera and water problems retrieve the runnable study before general leads', () => {
  const script = fileURLToPath(new URL('../scripts/query-decisions.mjs', import.meta.url));
  for (const [topic,surface,constraints,id,anchor] of [
    ['spatial-camera','operator-control','foreshortening line tilt readability clipped camera framing','readable-working-insert','camera-and-control-legibility-study'],
    ['motion','realtime-multiplayer','fishing water ripple near far depth','environmental-feedback','water-cue'],
  ]) {
    const run = spawnSync(process.execPath,[script,'--topic',topic,'--state','any',
      '--surface',surface,'--platform','web-responsive','--constraints',constraints,
      '--limit','2','--resources'],{encoding:'utf8'});
    assert.ok([0,2].includes(run.status),run.stderr);
    const [lead] = JSON.parse(run.stdout).authoringResources;
    assert.equal(lead.id,id);
    assert.equal(lead.resource,'examples/spatial/README.md#'+anchor);
  }
});

test('early authoring lookup provides a runnable lead without evidence coverage', () => {
  const script = fileURLToPath(new URL('../scripts/query-decisions.mjs', import.meta.url));
  const run = (topic, extra=[]) => spawnSync(process.execPath,[script,
    '--topic',topic,'--surface','creation-setup','--platform','web-responsive',
    '--constraints','selection material feedback focus','--resources-only',...extra],{encoding:'utf8'});
  const controls = run('controls');
  assert.equal(controls.status,0,controls.stderr);
  const output = JSON.parse(controls.stdout);
  assert.deepEqual(Object.keys(output),['scope','authoringResources']);
  assert.equal(output.scope,'AUTHORING_LEADS_NOT_EVIDENCE');
  assert.equal(output.authoringResources[0].id,'controls-with-a-physical-job');
  assert.equal(output.authoringResources[0].kind,'LOCAL_STUDY');
  assert.equal(output.authoringResources.length,2);
  const empty=run('containment');
  assert.equal(empty.status,0,empty.stderr);
  assert.deepEqual(JSON.parse(empty.stdout).authoringResources,[]);
  assert.equal(run('controls',['--resources']).status,1);
  assert.equal(run('controls',['--limit','0']).status,1);
});

test('asset craft questions retrieve construction and source-adaptation leads before generic studies', () => {
  const script = fileURLToPath(new URL('../scripts/query-decisions.mjs', import.meta.url));
  for (const [constraints,id,anchor] of [
    ['asset geometry modeling profile lathe sweep furniture hardware','profile-built-prop','build-an-object-from-its-construction'],
    ['source reuse import blend gltf pbr materials wood cc0 license','source-adapt-materials','source-and-adapt-an-asset'],
  ]) {
    const run = spawnSync(process.execPath,[script,'--topic','asset-identity',
      '--surface','operator-control','--platform','web-responsive','--constraints',constraints,
      '--limit','2','--resources-only'],{encoding:'utf8'});
    assert.equal(run.status,0,run.stderr);
    const result = JSON.parse(run.stdout);
    assert.equal(result.scope,'AUTHORING_LEADS_NOT_EVIDENCE');
    assert.equal(result.authoringResources.length,2);
    assert.equal(result.authoringResources[0].id,id);
    assert.equal(result.authoringResources[0].kind,'LOCAL_STUDY');
    assert.equal(result.authoringResources[0].resource,'examples/asset-craft/README.md#'+anchor);
  }
});

test('hinged and sliding scene assemblies retrieve the optional evaluated-mesh study', () => {
  const script = fileURLToPath(new URL('../scripts/query-decisions.mjs', import.meta.url));
  for (const [topic, constraints] of [
    ['asset-identity', 'Blender hinge pivot clearance collision opening jamb mesh'],
    ['spatial-camera', 'Schublade Bewegungsachse Freiraum Anschluss Kollision'],
  ]) {
    const run = spawnSync(process.execPath, [script, '--topic', topic,
      '--surface', 'creation-setup', '--platform', 'interactive-3d',
      '--constraints', constraints, '--limit', '2', '--resources-only'], {encoding: 'utf8'});
    assert.equal(run.status, 0, run.stderr);
    const result = JSON.parse(run.stdout);
    assert.deepEqual(result.authoringResources.slice(0, 1).map(({id, resource, kind}) => [id, resource, kind]), [
      ['scene-assembly-fit', 'examples/spatial/README.md#fit-an-assembly-to-the-room', 'LOCAL_STUDY'],
    ]);
    const readme = readFileSync(new URL('../examples/spatial/README.md', import.meta.url), 'utf8');
    assert.match(readme, /^## Fit an assembly to the room$/m);
    assert.match(readme, /--python scene-fit\.py/);
  }
});

test('the ordinary workplace query finds fit and camera studies even with no decision records', () => {
  const script = fileURLToPath(new URL('../scripts/query-decisions.mjs', import.meta.url));
  const run = (topic,constraints) => spawnSync(process.execPath,[script,
    '--topic',topic,'--state','any','--surface','operator-control','--platform','interactive-3d',
    '--constraints',constraints],{encoding:'utf8'});
  const spatial = run('spatial-camera','drawer clearance, shelf support and camera projection');
  assert.equal(spatial.status,2,spatial.stderr);
  const result = JSON.parse(spatial.stdout);
  assert.deepEqual(result.decisions,[]);
  assert.equal(result.requiresTargetedResearch,true);
  assert.deepEqual(result.authoringResources.map(lead=>lead.id).sort(),[
    'readable-working-insert','scene-assembly-fit',
  ]);
  const asset = run('asset-identity','build asset geometry profile lathe furniture hardware');
  assert.equal(asset.status,2,asset.stderr);
  assert.equal(JSON.parse(asset.stdout).authoringResources[0].id,'profile-built-prop');
  const unrelated = run('containment','ordinary unrelated workflow');
  assert.equal(unrelated.status,2,unrelated.stderr);
  assert.ok(!Object.hasOwn(JSON.parse(unrelated.stdout),'authoringResources'));
});
test('open creative lookup finds authoring material without guessing a topic', () => {
  const script = fileURLToPath(new URL('../scripts/query-decisions.mjs', import.meta.url));
  const run = (constraints, extra=[]) => spawnSync(process.execPath,[script,
    '--surface','operator-control','--platform','interactive-3d',
    '--constraints',constraints,'--limit','2','--resources-only',...extra],{encoding:'utf8'});
  for (const [intent,id] of [
    ['eine zusammenhängende Bildwelt mit Materialfamilien, Lichtstimmung und Silhouette','one-frame-art-direction'],
    ['ein formgebendes Metallprofil mit Rundung und Wandstärke drehen','profile-built-prop'],
    ['benannte Kameras aus bestehender Blender-Datei rendern','authored-camera-views'],
    ['eine Auflage und Baugruppe relativ zum Arbeitsbereich aufbauen','scene-assembly-fit'],
    ['ein externes GLB mit Texturen und Herkunft in die Szene übernehmen','source-adapt-materials'],
  ]) {
    const result = run(intent);
    assert.equal(result.status,0,result.stderr);
    const [lead] = JSON.parse(result.stdout).authoringResources;
    assert.equal(lead.id,id,intent);
    if(id==='authored-camera-views') assert.equal(lead.resource,'examples/spatial/README.md#render-authored-cameras');
  }
  assert.deepEqual(JSON.parse(run('database transaction telemetry').stdout).authoringResources,[]);
});

test('open lookup links workstation and live data questions to the working-view study', () => {
  const script = fileURLToPath(new URL('../scripts/query-decisions.mjs', import.meta.url));
  const run = (constraints) => {
    const result = spawnSync(process.execPath,[script,
      '--surface','operator-control','--platform','interactive-3d',
      '--constraints',constraints,'--limit','2','--resources-only'],{encoding:'utf8'});
    assert.equal(result.status,0,result.stderr);
    return JSON.parse(result.stdout).authoringResources;
  };
  for (const constraints of [
    'An der Workstation bleibt die Bestätigung sichtbar, aber die geänderte Zeile ist aus dem Blick geraten.',
    'The receipt shows the update, but can I still see the change in the live data?',
  ]) {
    const lead = run(constraints).find(candidate => candidate.id === 'working-view');
    assert.equal(lead?.id,'working-view',constraints);
    assert.equal(lead.resource,'examples/spatial/README.md#rework-one-real-working-view');
    assert.equal(lead.kind,'LOCAL_STUDY');
  }
  for (const constraints of ['drawer clearance, shelf support and camera projection', 'view your database',
    'a crowded lobby', 'Buchung stornieren', 'hotel booking receipt', 'Schieber fuer Lautstaerke',
    'Die Arbeitsansicht umbenennen', 'Arbeitsblick als Favorit speichern', 'Change the unit on the temperature readout']) {
    assert.ok(!run(constraints).some(lead => lead.id === 'working-view'),constraints);
  }
});
test('open lookup distinguishes complete authoring cues from accidental words and unsupported requests', () => {
  const script = fileURLToPath(new URL('../scripts/query-decisions.mjs', import.meta.url));
  for (const platform of ['web-responsive', 'interactive-3d']) {
    const lookup = (constraints) => {
      const result = spawnSync(process.execPath, [script, '--resources-only', '--surface',
        'realtime-multiplayer', '--platform', platform, '--constraints', constraints], {encoding:'utf8'});
      assert.equal(result.status, 0, result.stderr);
      const value = JSON.parse(result.stdout);
      assert.equal(value.scope, 'AUTHORING_LEADS_NOT_EVIDENCE');
      return value.authoringResources.map(lead=>lead.id);
    };
    for (const constraints of [
      'Beim Vergrößern der Kameras überdeckt der Knopf den Start',
      'How big should the participant cameras be?',
      'How large should a camera be for the moderator?',
      'Fix a database key collision',
    ]) assert.deepEqual(lookup(constraints), [], constraints);
    const wall = lookup('Is there a real collision between the wall and the handle?');
    assert.ok(!wall.includes('cosmetic-rigid-bodies') && !wall.includes('mengto-rain-on-controls'));
    for (const [constraints,id] of [
      ['Does this hinge fit?', 'scene-assembly-fit'],
      ['Benannte Kameras aus der Blender-Datei rendern', 'authored-camera-views'],
      ['Compare the named cameras in the existing blend', 'authored-camera-views'],
      ['Check camera framing for clipped text', 'readable-working-insert'],
      ['Wie lässt sich die Kollision zwischen Tür und Scharnier prüfen?', 'scene-assembly-fit'],
      ['Check the collision with the drawer stop', 'scene-assembly-fit'],
      ['Rain droplet collision', 'mengto-rain-on-controls'],
      ['Rolling dice collision with cosmetic physics', 'cosmetic-rigid-bodies'],
      ['Projected labels slip during the spatial transition', 'motivated-state-cut'],
    ]) assert.equal(lookup(constraints)[0], id, constraints);
  }
});

test('open lookup distinguishes an authored setup-to-play reveal from other camera jobs', () => {
  const script = fileURLToPath(new URL('../scripts/query-decisions.mjs', import.meta.url));
  const id = 'setup-play-landmark-handoff';
  for (const [constraints, expected] of [
    ['During the play reveal, the outgoing badge should persist until occlusion.', id],
    ['Vom Aufbau in die Spielansicht: Die Bedienfläche bleibt bis zur räumlichen Verdeckung sichtbar.', id],
    ['Capture the first operable destination after the setup reveal hides the outgoing plate.', id],
    ['A deliberate hard cut between lobby and results retains one landmark across the state change.', 'motivated-state-cut'],
    ['Camera rail and swept coverage for room streaming and residency.', 'blender-webgl-light-transfer'],
    ['How large should a camera be for the moderator?', undefined],
  ]) {
    const result = spawnSync(process.execPath, [script, '--resources-only', '--surface',
      'realtime-multiplayer', '--platform', 'interactive-3d', '--constraints', constraints], {encoding:'utf8'});
    assert.equal(result.status, 0, result.stderr);
    const leads = JSON.parse(result.stdout).authoringResources;
    assert.equal(leads[0]?.id, expected, constraints);
    if (expected === id) {
      assert.equal(leads[0].kind, 'LOCAL_STUDY');
      assert.equal(leads[0].resource, 'examples/spatial/README.md#study-a-required-setup-to-play-reveal');
    } else assert.ok(!leads.some(lead => lead.id === id), constraints);
  }
});
