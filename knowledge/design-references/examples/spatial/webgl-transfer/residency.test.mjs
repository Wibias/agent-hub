import test from "node:test";
import assert from "node:assert/strict";
import { createResidency, leasePool, packageIndex, partitionPath, createByteCache } from "./residency.mjs";

const p=(id,depends=[])=>({id,depends,maps:[],path:"scene-"+id+".glb",estimatedBytes:10});
const view=(id,prefetch=[])=>({id,required:[id],prefetch,camera:{}});
const manifest=()=>({version:1,initial:"a",
  packages:[p("common"),p("a",["common"]),p("b",["common"]),p("c",["common"])],
  views:[view("a",["b","c"]),view("b"),view("c")]});
const later=()=>new Promise(r=>setImmediate(r));
const abort=()=>new DOMException("Aborted","AbortError");

test("package dependency closure is ordered, URL safe, and rejects cycles",()=>{
  assert.deepEqual([...packageIndex(manifest()).closure(["a","b"])],["common","a","b"]);
  assert.equal(partitionPath("scene-a-mobile.glb"),true);
  assert.equal(partitionPath("mobile-a.glb"),true);
  const collided=manifest();
  collided.packages[1].mobilePath=collided.packages[2].path;
  assert.throws(()=>packageIndex(collided),/Duplicate package path/);
  assert.equal(partitionPath("../scene-a.glb"),false);
  assert.equal(partitionPath("https://example.com/scene-a.glb"),false);
  const c=manifest();c.packages[0].depends=["b"];
  assert.throws(()=>packageIndex(c),/Cyclic/);
});

test("shared dependencies retain one load, one warm room, and release at last use",async()=>{
  const freed=[], histories=[];
  const r=createResidency(manifest(),{load:async p=>{histories.push(p.id);return p.id},
    release:id=>freed.push(id),budget:{bytes:30,prefetch:2}});
  await r.travel("a");await later();
  assert.deepEqual(r.resources().resident,["common","a","b"]);
  await r.travel("b");
  assert.deepEqual(r.resources().active,["common","b"]);
  assert.deepEqual(histories,["common","a","b"]);
  assert.deepEqual(freed,["a"]);
  r.close();assert.deepEqual(freed,["a","common","b"]);
});

test("aborts superseded loads without evicting the current view; cleans late resolution",async()=>{
  let complete;
  let signal;
  const freed=[];
  const r=createResidency(manifest(),{preload:false,load:async(p,s)=>{
    if(p.id!=="b")return p.id;
    signal=s;return new Promise(resolve=>{complete=resolve;});
  },release:id=>freed.push(id)});
  await r.travel("a");
  const pending=r.travel("b");await later();
  assert.deepEqual(r.resources().active,["common","a"]);
  await r.travel("c");
  assert.equal(signal.aborted,true);
  complete("b");assert.equal(await pending,false);
  assert.deepEqual(r.resources().active,["common","c"]);
  assert.deepEqual(freed,["a","b"]);r.close();
});

test("failed required room keeps the complete previous view; over-budget required resources still visible",async()=>{
  const r=createResidency(manifest(),{preload:false,
    load:async p=>{if(p.id==="b")throw Error("bad");return p.id;},
    release(){},budget:{bytes:10,prefetch:0}});
  await r.travel("a");
  assert.equal(r.resources().overBudget,true);
  await assert.rejects(r.travel("b"),/bad/);
  assert.deepEqual(r.resources().active,["common","a"]);
  r.close();
});

test("shared decoded resources reference-count, abort only last requester, then reload",async()=>{
  const loaded=[],freed=[];
  const pool=leasePool(async(key,s)=>{loaded.push(key);await later();if(s.aborted)throw abort();return key;},key=>freed.push(key));
  const stop=new AbortController();
  const a=pool.acquire("atlas",stop.signal), b=pool.acquire("atlas");
  stop.abort();
  await assert.rejects(a,{name:"AbortError"});
  const lease=await b;
  assert.equal(lease.value,"atlas");assert.equal(pool.stats().entries,1);
  lease.release();lease.release();assert.deepEqual(freed,["atlas"]);
  const newLease=await pool.acquire("atlas");newLease.release();
  assert.deepEqual(loaded,["atlas","atlas"]);assert.deepEqual(freed,["atlas","atlas"]);
});

test("last pending lease aborts underlying fetch and no rejected entry is sticky",async()=>{
  let signal;
  const pool=leasePool(async(_,s)=>{signal=s;await later();if(s.aborted)throw abort();return 5;},()=>{});
  const stop=new AbortController();const p=pool.acquire("texture",stop.signal);
  await Promise.resolve();stop.abort();assert.equal(signal.aborted,true);
  await assert.rejects(p,{name:"AbortError"});
  const next=await pool.acquire("texture");assert.equal(next.value,5);next.release();
});
test("transport cache caps live wire bytes, hits do not reactivate GPU assets, and it owns copies",()=>{
  const cache=createByteCache(8), bytes=new Uint8Array([3,5,7,9]).buffer;
  cache.set("a",bytes);cache.set("b",bytes);
  new Uint8Array(cache.get("a"))[0]=0;
  cache.set("c",bytes);
  assert.equal(cache.get("b"),undefined);
  assert.equal(new Uint8Array(cache.get("a"))[0],3);
  assert.equal(cache.stats().bytes,8);
  cache.set("oversized",new ArrayBuffer(16));assert.equal(cache.stats().entries,2);
  cache.clear();assert.equal(cache.stats().bytes,0);
});
test("strict admission reserves the outgoing view, shared resources and serial decode peak",async()=>{
  const freed=[], loaded=[];
  const r=createResidency(manifest(),{
    enforceBudget:true, estimatePackage:()=>({residentBytes:10,decodeBytes:8,shared:[{key:"hdr",bytes:6}]}),
    fixedBytes:()=>({backbuffer:4,shadowMaps:2}), budget:{bytes:50,prefetch:2},
    load:async p=>{loaded.push(p.id);return p.id}, release:id=>freed.push(id),
  });
  await r.travel("a");await later();
  assert.deepEqual(loaded,["common","a","b"]);
  assert.equal(r.resources().memory.totalBytes,42);
  assert.equal(r.resources().memory.peakBytes,50);
  await r.travel("b");
  assert.deepEqual(freed,["a"]);
  await r.travel("c");
  assert.deepEqual(loaded,["common","a","b","c"]);
  assert.equal(r.resources().memory.sharedBytes,6);
  r.close();
  assert.equal(r.resources().memory.residentBytes,0);
});

test("strict admission refuses an over-budget handoff without hiding the outgoing view",async()=>{
  const shown=new Set(), loaded=[];
  const r=createResidency(manifest(),{
    enforceBudget:true, estimatePackage:()=>({residentBytes:10,decodeBytes:8}),
    budget:{bytes:36,prefetch:2},
    load:async p=>{loaded.push(p.id);return p.id},release(){},
    show(id,on){if(on)shown.add(id);else shown.delete(id)},
  });
  await r.travel("a");
  await assert.rejects(r.travel("b"),{code:"DWA_STREAM_BUDGET"});
  assert.deepEqual(loaded,["common","a"]);
  assert.deepEqual([...shown],["common","a"]);
  assert.equal(r.resources().memory.admissionRefusals,1);
  r.close();
});

test("aborted noncancellable decoder stays reserved and cannot overlap the replacement",async()=>{
  let complete;
  const loaded=[],freed=[];
  const r=createResidency(manifest(),{preload:false,enforceBudget:true,
    budget:{bytes:100,prefetch:0},estimatePackage:()=>({residentBytes:10,decodeBytes:8}),
    load:async p=>{
      loaded.push(p.id);
      if(p.id==="b") return new Promise(resolve=>{complete=resolve});
      return p.id;
    },release:id=>freed.push(id),
  });
  await r.travel("a");
  const old=r.travel("b");await later();
  const next=r.travel("c");await later();
  assert.deepEqual(loaded,["common","a","b"]);
  assert.equal(r.resources().memory.retiringBytes,18);
  complete("b");
  assert.equal(await old,false);
  assert.equal(await next,true);
  assert.deepEqual(loaded,["common","a","b","c"]);
  assert.deepEqual(freed,["b","a"]);
  assert.equal(r.resources().memory.retiringBytes,0);
  r.close();
});

test("queued package rechecks render-target growth and leaves the previous view intact",async()=>{
  const partition=manifest();
  partition.views.push({...view("crossing"),required:["a","b","c"]});
  let grow, renderTargets=0;
  const visited=[], shown=new Set();
  const r=createResidency(partition,{enforceBudget:true,preload:false,budget:{bytes:55,prefetch:0},
    estimatePackage:()=>({residentBytes:10,decodeBytes:8}),fixedBytes:()=>({renderTargets}),
    load:async p=>{
      visited.push(p.id);
      if(p.id==="b")await new Promise(r=>{grow=r});
      return p.id;
    },release(){},show(id,on){if(on)shown.add(id);else shown.delete(id)},
  });
  await r.travel("a");
  const crossing=r.travel("crossing");
  await later();
  renderTargets=10;grow();
  await assert.rejects(crossing,{code:"DWA_STREAM_BUDGET"});
  assert.deepEqual(visited,["common","a","b"]);
  assert.deepEqual([...shown],["common","a"]);
  assert.deepEqual(r.resources().resident,["common","a"]);
  assert.equal(r.resources().memory.totalBytes,30);
  r.close();
});

test("admission falls back only for incoming packages, retaining the outgoing high-quality representation",async()=>{
  const freed=[], loaded=[];
  const r=createResidency(manifest(),{enforceBudget:true,preload:false,budget:{bytes:42,prefetch:0},
    qualityLevels:["native","compact"],
    estimatePackage:(p,q)=>({residentBytes:p.id==="common"?2:q==="native"?20:8,decodeBytes:8}),
    load:(p,signal,q)=>{loaded.push([p.id,q]);return p.id+"-"+q;},release:id=>freed.push(id),
  });
  await r.travel("a");
  await r.travel("b");
  assert.deepEqual(loaded,[["common","native"],["a","native"],["b","compact"]]);
  assert.deepEqual(freed,["a-native"]);
  assert.deepEqual(r.resources().qualities,{common:"native",b:"compact"});
  assert.equal(r.resources().memory.peakBytes,38);
  assert.equal(r.resources().memory.admissionRefusals,0);
  r.close();
});

test("persistent sources of pressure report the same budget status on both telemetry surfaces",async()=>{
  const r=createResidency(manifest(),{
    fixedBytes:()=>({backbuffer:20}),budget:{bytes:30,prefetch:0},
    load:p=>p.id,release(){},
  });
  await r.travel("a");
  assert.equal(r.resources().overBudget,true);
  assert.equal(r.resources().overBudget,r.resources().memory.overBudget);
  r.close();
});

test("no quality choice can silently overcommit or tear down visible leases",async()=>{
  const freed=[], loaded=[];
  const r=createResidency(manifest(),{enforceBudget:true,preload:false,budget:{bytes:34,prefetch:0},
    qualityLevels:["native","compact","lean"],
    estimatePackage:(p,q)=>({residentBytes:p.id==="common"?2:({native:20,compact:10,lean:6})[q],decodeBytes:8}),
    load:(p,signal,q)=>{loaded.push([p.id,q]);return p.id+"-"+q;},release:id=>freed.push(id),
  });
  await r.travel("a");
  await assert.rejects(r.travel("b"),{code:"DWA_STREAM_BUDGET",estimatedBytes:36,budgetBytes:34});
  assert.deepEqual(r.resources().qualities,{common:"native",a:"native"});
  assert.deepEqual(loaded,[["common","native"],["a","native"]]);
  assert.deepEqual(freed,[]);
  assert.equal(r.resources().overBudget,false);
  r.close();
});

test("asset decode remains reserved until the last aborted asynchronous lease drains",async()=>{
  let finish, underlying, settled=false;
  const freed=[];
  const pool=leasePool((_,signal)=>{
    underlying=signal;return new Promise(r=>{finish=r;});
  },value=>freed.push(value),()=>0,{waitForRetire:true});
  const stop=new AbortController(), lease=pool.acquire("ktx",stop.signal);
  const completed=assert.rejects(lease,{name:"AbortError"}).finally(()=>{settled=true;});
  await later();
  stop.abort();
  assert.equal(underlying.aborted,true);
  await later();
  assert.equal(settled,false);
  finish(1);await completed;
  assert.deepEqual(freed,[1]);
  assert.equal(pool.stats().entries,0);
});

test("explicit load cancellation retains active coverage and a fresh request can retry after drain",async()=>{
  const freed=[], shown=new Set(), loads=[];
  let finish, oldSignal;
  const r=createResidency(manifest(),{preload:false,enforceBudget:true,
    load:(p,signal)=>{
      loads.push(p.id);
      if(p.id==="b"&&loads.filter(x=>x==="b").length===1){
        oldSignal=signal;return new Promise(resolve=>{finish=resolve;});
      }
      return p.id;
    },release:id=>freed.push(id),show:(id,on)=>on?shown.add(id):shown.delete(id),
  });
  await r.travel("a");
  const pending=r.travel("b");await later();
  assert.equal(r.cancelPending(),true);
  assert.equal(r.cancelPending(),false);
  assert.equal(oldSignal.aborted,true);
  assert.deepEqual([...shown],["common","a"]);
  assert.deepEqual(r.resources().target,["common","a"]);
  const retry=r.travel("b");await later();
  assert.deepEqual(loads,["common","a","b"]);
  finish("stale-b");
  assert.equal(await pending,false);
  assert.equal(await retry,true);
  assert.deepEqual(loads,["common","a","b","b"]);
  assert.deepEqual([...shown],["common","b"]);
  assert.deepEqual(freed,["stale-b","a"]);
  r.close();
});

test("mixed tiers can avoid duplicate shared assets that would make an all-compact overlap too large",async()=>{
  const partition=manifest();
  partition.views.push({...view("crossing"),required:["b","c"]});
  const shared=(key,bytes)=>[{key,bytes}];
  const r=createResidency(partition,{enforceBudget:true,preload:false,budget:{bytes:58,prefetch:0},
    qualityLevels:["native","compact"],load:(p,signal,q)=>p.id+q,release(){},
    estimatePackage:(p,q)=>{
      if(p.id==="a")return {residentBytes:10,decodeBytes:5,shared:shared("native-image",22)};
      if(p.id==="b")return {residentBytes:q==="native"?12:8,decodeBytes:5,
        shared:q==="native"?shared("native-image",22):shared("other-image",18)};
      return {residentBytes:p.id==="c"?(q==="native"?35:6):3,decodeBytes:5};
    },
  });
  await r.travel("a");
  await r.travel("crossing");
  assert.deepEqual(r.resources().qualities,{common:"native",b:"native",c:"compact"});
  assert.equal(r.resources().memory.peakBytes,58);
  r.close();
});

test("resize during the final decode cannot commit an over-budget handoff",async()=>{
  let fixed=5, complete, entered;
  const started=new Promise(resolve=>entered=resolve);
  const r=createResidency(manifest(),{preload:false,enforceBudget:true,
    budget:{bytes:45,prefetch:0},fixedBytes:()=>({backbuffer:fixed}),
    estimatePackage:p=>({residentBytes:p.id==="b"?24:p.id==="common"?1:9,decodeBytes:5}),
    load:async p=>{if(p.id==="b"){entered();await new Promise(resolve=>complete=resolve);}return p.id;},
    release(){}});
  await r.travel("a");
  const pending=r.travel("b");
  await started;fixed=25;complete();
  await assert.rejects(pending,{code:"DWA_STREAM_BUDGET"});
  assert.deepEqual(r.resources().active,["common","a"]);
  assert.equal(r.resources().overBudget,false);
  fixed=5;
  const retry=r.travel("b");await later();complete();
  assert.equal(await retry,true);
  await r.close();
});

test("failed package parse aborts shared acquisitions and waits for a started image decoder",async()=>{
  const {createMaterialAssetPool}=await import("./material-assets.mjs");
  const bytes=new Uint8Array([1,2,3]).buffer;
  const digest=Buffer.from(await crypto.subtle.digest("SHA-256",bytes)).toString("hex");
  const path="assets/"+digest+".png";
  let plugin,finish,entered,closed=0;
  const decoding=new Promise(resolve=>entered=resolve);
  class Texture {
    constructor(image){this.image=image;this.source={};}
    dispose(){}
  }
  const pool=createMaterialAssetPool({THREE:{Texture},fetchAsset:async()=>bytes,
    baseUrl:"http://127.0.0.1/",assets:[{path,bytes:3,decodedBytes:16}],
    bitmap:()=>new Promise(resolve=>{finish=resolve;entered();})});
  const loader={register(fn){plugin=fn;},unregister(){},
    async parseAsync(){
      const parser={json:{images:[{uri:path}]},loadImageSource(){}};
      plugin(parser).beforeRoot();
      parser.loadImageSource(0).catch(()=>{});
      await decoding;
      throw Error("geometry decode failed");
    }};
  let settled=false;
  const rejection=assert.rejects(pool.parse(loader,bytes,undefined,[path]),/geometry decode failed/)
    .then(()=>{settled=true;});
  await decoding;await later();
  assert.equal(settled,false);
  finish({close(){closed++;}});
  await rejection;
  assert.equal(closed,1);
  assert.equal(pool.stats().entries,0);
});
