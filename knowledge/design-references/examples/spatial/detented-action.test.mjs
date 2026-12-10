import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createDetentedAction,detentAt,frameContains} from './detented-action.mjs';

test('asymmetric real detents choose the closest seat without snapping outside the stops',()=>{
  const values=[-.77,-.13,.53];
  assert.equal(detentAt(-.58,values),0);
  assert.equal(detentAt(-.29,values),1);
  assert.equal(detentAt(.37,values),2);
  assert.equal(detentAt(.83,values),-1);
  assert.equal(detentAt(NaN,values),-1);
});
test('pointer preview, cancellation and semantic activation share one committed truth',()=>{
  const observed=[];
  const a=createDetentedAction([-.68,0,.68],{initial:1,canSelect:i=>i!==2,publish:x=>observed.push(x)});
  a.begin();a.move(-.63);
  assert.equal(a.selected,1);assert.equal(a.angle,-.63);
  a.cancel();assert.equal(a.angle,0);
  a.begin();a.move(-.72);assert.equal(a.release(-.66),true);
  assert.equal(a.selected,0);
  a.begin();a.move(.61);assert.equal(a.release(.61),false);
  assert.equal(a.selected,0);
  assert.equal(a.select(1,'keyboard'),true);
  assert.equal(a.select(1,'keyboard'),true);
  assert.deepEqual(observed,[{index:0,angle:-.68,input:'pointer'},{index:1,angle:0,input:'keyboard'}]);
  assert.throws(()=>createDetentedAction([0,0]),RangeError);
});
test('projection rejects clips, out-of-depth and non-finite targets without inventing visibility',()=>{
  assert.equal(frameContains({x:52,y:37,z:.3},14,100,80),true);
  assert.equal(frameContains({x:9,y:37,z:.3},14,100,80),false);
  assert.equal(frameContains({x:52,y:37,z:1.1},14,100,80),false);
  assert.equal(frameContains({x:52,y:37,z:0},Infinity,100,80),false);
});

test('projected footprint reports thin tilted targets and detects clips', async()=>{
  const {measureProjectedFootprint}=await import('./projection.mjs');
  const r=measureProjectedFootprint([[6,5],[38,14],[34,23],[2,14]],43,30);
  assert.ok(r.readingSlopeDeg>10);
  assert.ok(r.lineSeparationPx<10);
  assert.equal(r.clipped,false);
  assert.equal(measureProjectedFootprint([[6,5],[38,14],[34,23],[2,14]],30,30).clipped,true);
});
