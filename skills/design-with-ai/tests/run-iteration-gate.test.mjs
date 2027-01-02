import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { runGate, checkProof } from "../scripts/run-iteration-gate.mjs";

const cli = resolve(dirname(fileURLToPath(import.meta.url)), "../scripts/run-iteration-gate.mjs");
const copy = (x) => JSON.parse(JSON.stringify(x));

function fixture(fn) {
  const root = mkdtempSync(join(tmpdir(), "design-gate-proof-"));
  try {
    const receipt = join(root, "receipt.json");
    const baseline = join(root, "prior.json");
    const proof = join(root, "proof.json");
    const data = {
      schemaVersion: 1,
      requiresPriorBaseline: true,
      iterationVerdict: "COMPLETE",
      gates: { render: "PASS", functional: "PASS" },
      changeSummary: { kind: "NO_CHANGE", addressedFindingIds: [], rationale: "Previously reviewed UI intentionally kept" },
      scope: [{
        route: "/settings", task: "Inspect existing settings",
        coverage: "INSPECTED",
        semantics: { applicable: false, reason: "No guarded publishing actions in this view" },
      }],
      findings: [{
        id: "UX-01", route: "/settings", symptom: "Existing grouped settings",
        acceptance: "Grouping remains legible", decision: "KEEP",
        disposition: "KEEP_JUSTIFIED", justification: "Verified as currently useful",
        after: { ref: "artifacts/settings-current.png" },
      }],
      openCarryover: [],
    };
    const prior = { schemaVersion: 1, intent: "IMPROVE", scope: ["/settings"], findings: [] };
    const save = () => { writeFileSync(receipt, JSON.stringify(data)); writeFileSync(baseline, JSON.stringify(prior)); };
    save();
    return fn({ root, receipt, baseline, proof, data, prior, save });
  } finally { rmSync(root, { recursive: true, force: true }); }
}

test("runs real validator with frozen baseline and generates input-bound process evidence", () => fixture((f) => {
  const result = runGate(f);
  assert.equal(result.exitCode, 0);
  assert.equal(result.proof.processExitCode, 0);
  assert.equal(result.proof.result.verdict, "COMPLETE");
  assert.equal(result.proof.result.baselineChecked, true);
  assert.match(result.proof.receipt.sha256, /^[0-9a-f]{64}$/);
  assert.match(result.proof.validator.sha256, /^[0-9a-f]{64}$/);
  const checked = checkProof({ receipt: f.receipt, baseline: f.baseline, checkProof: f.proof });
  assert.equal(checked.valid, true, checked.issues.join("\n"));
  assert.equal(checked.completionEligible, true);
}));

test("a failed validator still writes accurate nonzero evidence, never a passing completion", () => fixture((f) => {
  f.data.findings[0].disposition = "PERSISTS";
  f.data.findings[0].reason = "Still needs review";
  f.data.openCarryover = ["UX-01"];
  f.save();
  const ran = runGate(f);
  assert.equal(ran.exitCode, 1);
  assert.equal(ran.proof.result.valid, false);
  const checked = checkProof({ receipt: f.receipt, baseline: f.baseline, checkProof: f.proof });
  assert.equal(checked.completionEligible, false);
}));

test("a valid PARTIAL receipt is not promoted into a complete UI iteration", () => fixture((f) => {
  f.data.iterationVerdict = "PARTIAL";
  f.data.verdictReason = "Publish handler not inspected";
  f.save();
  assert.equal(runGate(f).exitCode, 0);
  const checked = checkProof({ receipt: f.receipt, baseline: f.baseline, checkProof: f.proof });
  assert.equal(checked.valid, true);
  assert.equal(checked.completionEligible, false);
}));

test("a receipt mutated after validation is rejected as stale", () => fixture((f) => {
  runGate(f);
  const changed = copy(f.data);
  changed.findings[0].acceptance = "Renamed acceptance";
  writeFileSync(f.receipt, JSON.stringify(changed));
  const checked = checkProof({ receipt: f.receipt, baseline: f.baseline, checkProof: f.proof });
  assert.equal(checked.valid, false);
  assert.match(checked.issues.join("\n"), /receipt changed after/);
}));

test("baseline edits after validation invalidate the gate evidence", () => fixture((f) => {
  runGate(f);
  const changed = copy(f.prior);
  changed.intent = "RESTYLE";
  writeFileSync(f.baseline, JSON.stringify(changed));
  const checked = checkProof({ receipt: f.receipt, baseline: f.baseline, checkProof: f.proof });
  assert.equal(checked.valid, false);
  assert.match(checked.issues.join("\n"), /baseline changed after/);
}));

test("missing proof never qualifies as execution evidence", () => fixture((f) => {
  const checked = checkProof({ receipt: f.receipt, baseline: f.baseline, checkProof: f.proof });
  assert.equal(checked.valid, false);
  assert.match(checked.issues.join("\n"), /Proof is missing/);
}));

test("the evidence writer refuses overwriting old proof or input files", () => fixture((f) => {
  runGate(f);
  assert.throws(() => runGate(f), /already exists/);
  assert.throws(() => runGate({ ...f, proof: f.receipt }), /must not overwrite/);
}));

test("tampering with claimed child exit is flagged", () => fixture((f) => {
  runGate(f);
  const evidence = JSON.parse(readFileSync(f.proof, "utf8"));
  evidence.processExitCode = 1;
  writeFileSync(f.proof, JSON.stringify(evidence));
  const checked = checkProof({ receipt: f.receipt, baseline: f.baseline, checkProof: f.proof });
  assert.equal(checked.valid, false);
  assert.match(checked.issues.join("\n"), /contradicts passing result/);
}));

test("CLI run and check emit machine-readable summary with exit codes", () => fixture((f) => {
  const call = (args) => spawnSync(process.execPath, [cli, "--receipt", f.receipt, "--baseline", f.baseline, ...args], { encoding: "utf8" });
  const ran = call(["--proof", f.proof]);
  assert.equal(ran.status, 0, ran.stderr);
  assert.equal(JSON.parse(ran.stdout).valid, true);
  const checked = call(["--check-proof", f.proof]);
  assert.equal(checked.status, 0, checked.stderr);
  assert.equal(JSON.parse(checked.stdout).completionEligible, true);
  const invalid = call(["--check-proof", join(f.root, "missing.json")]);
  assert.equal(invalid.status, 1);
}));

test("CLI exits nonzero for missing baseline required by receipt", () => fixture((f) => {
  const ran = spawnSync(process.execPath, [cli, "--receipt", f.receipt, "--proof", f.proof], { encoding: "utf8" });
  assert.equal(ran.status, 2);
  const proof = JSON.parse(readFileSync(f.proof, "utf8"));
  assert.equal(proof.processExitCode, 2);
  assert.equal(proof.result, null);
}));

test("CLI help is safe and leaves project files unchanged", () => {
  const ran = spawnSync(process.execPath, [cli, "--help"], { encoding: "utf8" });
  assert.equal(ran.status, 0);
  assert.match(ran.stdout, /--check-proof/);
});

import { createHash } from 'node:crypto';

test("rehashed invalid receipt and forged success cannot pass independent proof recheck", () => fixture(f => {
  runGate(f);
  f.data.gates.functional = "NOT_VERIFIED";
  f.save();
  const evidence = JSON.parse(readFileSync(f.proof,"utf8"));
  evidence.receipt.sha256 = createHash("sha256").update(readFileSync(f.receipt)).digest("hex");
  writeFileSync(f.proof, JSON.stringify(evidence));
  const checked=checkProof({receipt:f.receipt,baseline:f.baseline,checkProof:f.proof});
  assert.equal(checked.completionEligible,false);
  assert.match(checked.issues.join("; "),/independent receipt validation/i);
}));
test("explicit structural requirement rejects otherwise valid legacy receipt and proof", () => fixture(f => {
  runGate(f);
  const checked=checkProof({receipt:f.receipt,baseline:f.baseline,checkProof:f.proof,requireStructural:true});
  assert.equal(checked.valid,false);
  assert.equal(checked.completionEligible,false);
  assert.ok(checked.issueCodes.includes("STRUCTURAL_RECEIPT_REQUIRED"));
  assert.throws(()=>runGate({...f,proof:join(f.root,"other.json"),requireStructural:true}),/structural receipt/i);
}));

import { mkdirSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';
import { decideRepairLoop } from '../scripts/repair-loop-controller.mjs';
import { scanRows } from '../scripts/surface-review.mjs';

// Synthetic dense-row and footer geometry. No product data or screenshots.
function render({rows=7, gap=3, padding=1, light=false}={}) {
  const width=800, height=540;
  const pixels=Buffer.alloc(height*(1+width*3));
  function rect(x,y,w,h,value) {
    for(let i=y;i<y+h;i++) {
      const offset=i*(1+width*3)+1+x*3;
      pixels.fill(light ? 255-value : value,offset,offset+w*3);
    }
  }
  rect(0,0,width,height,30);
  for(let i=0;i<rows;i++) rect(80,40+i*(35+gap),264,35,15);
  rect(540,370,240,110,60);
  for(let i=0;i<10;i++) rect(550+6*i,470-padding,3,10,215);
  rect(250,480,550,60,45);
  function word(value) { const buf=Buffer.alloc(4); buf.writeUInt32BE(value); return buf; }
  function chunk(name,data) {
    const body=Buffer.concat([Buffer.from(name),data]);
    return Buffer.concat([word(data.length),body,word(crc32(body))]);
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',Buffer.concat([word(width),word(height),Buffer.from([8,2,0,0,0])])),
    chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))]);
}

test('dense rows and footer ink are flagged in both palettes while quiet controls stay clear',()=>{
  for (const light of [true,false]) {
    const result=scanRows(render({light}));
    assert.equal(result.band.count,7);
    assert.equal(result.edge.bottom,480);
    const fixed=scanRows(render({light,gap:12,padding:8}));
    assert.equal(fixed.band,null);
    assert.equal(fixed.edge,null);
    assert.equal(scanRows(render({light,rows:4})).band,null);
  }
});

test('surface review blocks COMPLETE, drives partial repair, invalidates stale exceptions',()=>fixture(f=>{
  f.sourceRoot=f.root;
  writeFileSync(join(f.root,'view.js'),'export const title = 1;');
  const ref='.design-with-ai/example.png';
  mkdirSync(join(f.root,'.design-with-ai'));
  const png=join(f.root,ref);
  writeFileSync(png,render({padding:8}));
  f.data.findings[0].after.ref=ref;
  const check=()=>checkProof({...f,checkProof:f.proof});
  f.save();
  assert.equal(runGate(f).exitCode,1);
  assert.ok(check().issueCodes.includes('SURFACE_REVIEW_REQUIRED'));
  f.proof=join(f.root,'partial.json');
  f.data.iterationVerdict='PARTIAL';
  f.data.verdictReason='Review needed';
  f.save();
  assert.equal(runGate(f).exitCode,0);
  const proof=check();
  assert.equal(proof.valid,true);
  const baseline=JSON.parse(readFileSync(f.baseline));
  const decide=checkedProof=>decideRepairLoop(f.data,baseline,{checkedProof});
  assert.equal(decide(proof).action,'VERIFY_CURRENT');
  const lead=proof.surfaceReview.leads[0];
  const review={code:lead.code,ref,pixelSha256:lead.pixelSha256};
  f.data.surfaceReviews=[{...review,findingId:'UX-01'}];
  f.data.findings[0].disposition='PERSISTS';
  f.data.findings[0].reason='Rows obscure action hierarchy';
  f.data.openCarryover=['UX-01'];
  f.proof=join(f.root,'confirmed.json');
  f.save();
  assert.equal(runGate(f).exitCode,0);
  assert.equal(decide(check()).action,'REPAIR_SOURCE');
  f.data.findings[0].disposition='KEEP_JUSTIFIED';
  f.data.openCarryover=[];
  f.data.iterationVerdict='COMPLETE';
  f.data.surfaceReviews=[{...review,decision:'INTENTIONAL',
    observation:'Seven equivalent selectable options have the same weight.',
    taskReason:'The operator compares peer entries in an ordered list.'}];
  f.proof=join(f.root,'accepted.json');
  f.save();
  assert.equal(runGate(f).exitCode,0);
  assert.equal(check().completionEligible,true);
  writeFileSync(png,render({rows:8,padding:8}));
  assert.equal(check().valid,false);
  f.proof=join(f.root,'stale.json');
  assert.equal(runGate(f).exitCode,1);
  writeFileSync(png,render({gap:12,padding:8}));
  f.proof=join(f.root,'fixed.json');
  f.save();
  assert.equal(runGate(f).exitCode,0);
  assert.equal(check().completionEligible,true);
}));
