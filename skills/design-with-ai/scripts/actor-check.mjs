import assert from 'node:assert/strict';

export function checkManifest(s) {
  for (const key of ['id','source','rights','asset','clip','bone','morph','material'])
    assert(typeof s[key] === 'string' && s[key].trim(), key);
  assert(/^[\w-]+\.glb$/.test(s.asset), 'asset filename');
  assert.match(s.sha256,/^[a-f0-9]{64}$/);
  assert(Array.isArray(s.linear) && s.linear.length===6 && s.linear.every(unit),'material');
  assert(Array.isArray(s.samples) && s.samples.length>=2,'samples');
  let last = -1;
  for (const row of s.samples) {
    assert(Array.isArray(row) && row.length===3 && row.every(Number.isFinite),'sample');
    assert(row[0]>=0 && row[0]>last && unit(row[2]),'time or morph');
    last = row[0];
  }
}

function unit(n) {
  return Number.isFinite(n) && n>=0 && n<=1;
}

export function expected(spec) {
  return {linear:spec.linear,samples:spec.samples.map(([t,z,w])=>
    [t,0,0,Math.sin(z/2),Math.cos(z/2),w])};
}

export function compare(a,b) {
  const close = (x,y,label) => assert(Number.isFinite(x) && Number.isFinite(y)
    && Math.abs(x-y)<=0.0001, label+' '+x+' vs '+y);
  assert.equal(a.linear.length,6,'material');
  b.linear.forEach((v,i)=>close(a.linear[i],v,'material '+i));
  assert.equal(a.samples.length,b.samples.length,'count');
  b.samples.forEach(([t,...values],i)=>{
    const row = a.samples[i];
    assert.equal(row.length,6);
    close(row[0],t,'time');
    const sign = values.slice(0,4).reduce((sum,v,j)=>sum+v*row[j+1],0)<0 ? -1 : 1;
    for(let j=0;j<4;j++) close(row[j+1],sign*values[j],'pose at '+t);
    close(row[5],values[4],'morph at '+t);
  });
}
