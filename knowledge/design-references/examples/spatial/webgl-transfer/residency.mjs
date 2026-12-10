/** Zone/component residency. Application state deliberately does not live here. */
// Tiny optional session-local transport cache; never holds GPU resources or unfinished requests.
export function createByteCache(maxBytes) {
  if(!Number.isSafeInteger(maxBytes)||maxBytes<0)throw Error("Invalid transport cache budget");
  const entries=new Map();
  let bytes=0,hits=0;
  return {
    get(key){
      const entry=entries.get(key);
      if(!entry)return;
      hits++;entries.delete(key);entries.set(key,entry);
      return entry.slice(0);
    },
    set(key,bytesIn){
      if(!(bytesIn instanceof ArrayBuffer)||bytesIn.byteLength===0||bytesIn.byteLength>maxBytes)return;
      if(entries.has(key)){bytes-=entries.get(key).byteLength;entries.delete(key);}
      while(bytes+bytesIn.byteLength>maxBytes){
        const id=entries.keys().next().value;
        bytes-=entries.get(id).byteLength;entries.delete(id);
      }
      entries.set(key,bytesIn.slice(0));bytes+=bytesIn.byteLength;
    },
    stats:()=>({entries:entries.size,bytes,hits,budget:maxBytes}),
    clear(){entries.clear();bytes=0;},
  };
}

const idPattern = /^[a-z0-9][a-z0-9-]{0,40}$/;
const pathPattern = /^((?:scene|mobile)-[a-z0-9][a-z0-9-]{0,40}\.glb|lightmaps\/(?:irradiance|page)-\d+\.exr|probe-[a-z0-9][a-z0-9-]{0,40}\.exr|environment\.exr)$/;
export const partitionPath = path => typeof path === "string" && pathPattern.test(path);
export const budgets = Object.freeze({
  desktop:Object.freeze({bytes:96*2**20, prefetch:2, pixelRatio:2}),
  mobile:Object.freeze({bytes:24*2**20, prefetch:0, pixelRatio:1}),
});
function validId(id) { return typeof id==="string" && idPattern.test(id); }
export function packageIndex(partition) {
  if (partition?.version!==1 || !Array.isArray(partition.packages) || !partition.packages.length ||
      !Array.isArray(partition.views) || !partition.views.length) throw Error("Invalid partition");
  const index=new Map(), views=new Map(), paths=new Set();
  for(const p of partition.packages) {
    if(!validId(p.id)||index.has(p.id)||!partitionPath(p.path)||!p.path.endsWith(".glb")||
       (p.mobilePath!==undefined && (!partitionPath(p.mobilePath)||!p.mobilePath.endsWith(".glb")))||
       !Number.isSafeInteger(p.estimatedBytes)||p.estimatedBytes<0||
       !Array.isArray(p.depends)||!Array.isArray(p.maps)||
       p.maps.some(m=>!validId(m))) throw Error("Invalid package");
    for (const path of [p.path,p.mobilePath].filter(Boolean)) {
      if(paths.has(path))throw Error('Duplicate package path: '+path);
      paths.add(path);
    }
    index.set(p.id,p);
  }
  function closure(ids) {
    const all=new Set(), active=new Set();
    function visit(id) {
      if(active.has(id)) throw Error("Cyclic package dependency");
      if(all.has(id)) return;
      if(!index.has(id)) throw Error("Unknown package: "+id);
      active.add(id);
      for(const dependency of index.get(id).depends) visit(dependency);
      active.delete(id); all.add(id);
    }
    for(const id of ids) visit(id);
    return all;
  }
  closure(index.keys());
  for(const view of partition.views) {
    if(!validId(view.id)||views.has(view.id)||!Array.isArray(view.required)||!view.required.length||
       !Array.isArray(view.prefetch)||!view.camera) throw Error("Invalid view");
    closure([...view.required,...view.prefetch]);
    views.set(view.id,view);
  }
  if(!views.has(partition.initial)) throw Error("Invalid starting view");
  return {index,views,closure};
}

/** Once fetched, shared dependencies stay alive until their last lease releases. */
export function leasePool(load, dispose, bytes=()=>0, {waitForRetire=false}={}) {
  const entries=new Map();
  let loads=0, releases=0;
  const retiring=new Map();
  const abortError=()=>new DOMException("Aborted","AbortError");
  function acquire(key,signal) {
    if(signal?.aborted) return Promise.reject(abortError());
    const previous=retiring.get(key);
    if(previous)return previous.then(()=>acquire(key,signal));
    let current=entries.get(key);
    if(!current) {
      const controller=new AbortController();
      current={refs:0,controller,ready:false};
      entries.set(key,current); loads++;
      const e=current;
      e.promise=Promise.resolve().then(()=>load(key,controller.signal)).then(value=>{
        e.ready=true; e.value=value;
        if(!e.refs) dispose(value);
        return value;
      }).catch(error=>{ if(entries.get(key)===e) entries.delete(key); throw error; });
    }
    const e=current;
    e.refs++;
    let released=false;
    const release=()=>{
      if(released)return;
      released=true;
      if(--e.refs===0) {
        if(entries.get(key)===e)entries.delete(key);
        if(e.ready)dispose(e.value);
        else {
          if(waitForRetire) {
            const retired=e.promise.then(()=>{},()=>{}).finally(()=>retiring.delete(key));
            retiring.set(key,retired);
          }
          e.controller.abort();
        }
        releases++;
      }
    };
    return new Promise((resolve,reject)=>{
      const cancel=()=>{
        // Keep a retiring noncancellable decoder inside the parent package
        // reservation until its allocation has actually been reclaimed.
        const retiring=waitForRetire&&!e.ready&&e.refs===1;
        release();
        if(retiring)e.promise.then(()=>reject(abortError()),()=>reject(abortError()));
        else reject(abortError());
      };
      signal?.addEventListener("abort",cancel,{once:true});
      e.promise.then(value=>{
        signal?.removeEventListener("abort",cancel);
        if(!released)resolve({value,release});
      },error=>{
        signal?.removeEventListener("abort",cancel);release();reject(error);
      });
    });
  }
  return {acquire,stats:()=>({entries:entries.size,loads,releases,bytes:[...entries.values()].reduce((n,e)=>n+(e.ready?bytes(e.value):0),0)})};
}

function checkedBytes(bytes) {
  if(!Number.isSafeInteger(bytes)||bytes<0) throw new RangeError("Invalid memory estimate");
  return bytes;
}

/**
 * Load required coverage before swapping views. A superseded or failed view
 * never tears down the last complete view. Strict mode reserves the outgoing
 * and incoming coverage and serializes decodes, including aborted jobs that
 * haven't returned their temporary allocations yet. Numbers are estimates,
 * never driver telemetry. With no strict budget, required coverage still wins.
 */
export function createResidency(partition,{
  load,release,show=()=>{},budget=budgets.desktop,all=false,preload=true,enforceBudget=false,
  fixedBytes=()=>({}),estimatePackage=p=>({residentBytes:p.estimatedBytes,decodeBytes:p.estimatedBytes}),
  qualityLevels=["default"],
}) {
  const {index,views,closure}=packageIndex(partition);
  checkedBytes(budget?.bytes);
  if(!Number.isInteger(budget.prefetch)||budget.prefetch<0) throw Error("Invalid budget");
  if(!Array.isArray(qualityLevels)||!qualityLevels.length||qualityLevels.some(q=>!validId(q))||
    new Set(qualityLevels).size!==qualityLevels.length)throw Error("Invalid ordered quality levels");
  const levels=[...qualityLevels], preferred=levels[0];
  const costs=new Map(), sharedCosts=new Map();
  for(const [id,p] of index){
    const choices=new Map();
    for(const quality of levels){
      const c=estimatePackage(p,quality);
      checkedBytes(c.residentBytes);checkedBytes(c.decodeBytes);
      for(const s of c.shared??[]){
        if(typeof s.key!=="string"||!s.key)throw new TypeError("Invalid shared memory identity");
        checkedBytes(s.bytes);checkedBytes(s.decodeBytes??0);
        if(sharedCosts.has(s.key) && (sharedCosts.get(s.key).bytes!==s.bytes ||
          (sharedCosts.get(s.key).decodeBytes??0)!==(s.decodeBytes??0)))throw new Error("Conflicting shared memory estimate: "+s.key);
        sharedCosts.set(s.key,s);
      }
      choices.set(quality,c);
    }
    costs.set(id,choices);
  }
  const entries=new Map(), running=new Set();
  let current=new Set(), target=new Set(), desired=new Set(), generation=0, room=null, closed=false, staging=false;
  let decoderTail=Promise.resolve(), peakBytes=0, admissionRefusals=0, qualityDowngrades=0;
  let planned=new Map();
  const metrics={loads:0,evictions:0,aborted:0,failures:0};
  const sum=ids=>[...ids].reduce((n,id)=>n+index.get(id).estimatedBytes,0);
  const costOf=(id,quality)=>costs.get(id).get(quality);
  const qualityOf=(id,plan=planned)=>plan.get(id)??entries.get(id)?.quality??preferred;
  function sharedOf(ids,plan){
    return new Map([...ids].flatMap(id=>(costOf(id,qualityOf(id,plan)).shared??[]).map(s=>[s.key,s])));
  }
  function parts(ids,plan){
    return {residentBytes:[...ids].reduce((n,id)=>n+costOf(id,qualityOf(id,plan)).residentBytes,0),
      sharedBytes:[...sharedOf(ids,plan).values()].reduce((n,s)=>n+s.bytes,0)};
  }
  function fixed(){
    const detail=fixedBytes();
    return {fixed:detail,fixedBytes:Object.values(detail).reduce((n,c)=>n+checkedBytes(c),0)};
  }
  function decode(c,residentShared){
    // Bake and probe leases load sequentially within this package. glTF image
    // decoders can overlap inside a parse, even with serial package admission.
    let serial=0, concurrent=0;
    for(const s of new Map((c.shared??[]).map(s=>[s.key,s])).values())if(!residentShared.has(s.key)){
      const bytes=s.decodeBytes??0;
      if(c.serialSharedDecode&&!s.concurrentDecode)serial=Math.max(serial,bytes);
      else concurrent+=bytes;
    }
    return c.decodeBytes+serial+concurrent;
  }
  function projection(ids,plan=planned) {
    // All incoming outputs eventually coexist. Reserve a serial decoder peak;
    // overestimates slightly when the heaviest decode finishes before the last room.
    const already=id=>entries.get(id)?.ready&&entries.get(id).quality===qualityOf(id,plan);
    const shared=sharedOf([...ids].filter(already),plan);
    let maxDecode=0;
    for(const id of ids)if(!already(id))maxDecode=Math.max(maxDecode,decode(costOf(id,qualityOf(id,plan)),shared));
    const p=parts(ids,plan);
    return p.residentBytes+p.sharedBytes+maxDecode+fixed().fixedBytes;
  }
  function memory({project=true}={}) {
    const ids=[...entries].filter(([,e])=>e.ready).map(([id])=>id);
    const loaded=new Map(ids.map(id=>[id,entries.get(id).quality]));
    const residentShared=sharedOf(ids,loaded), p=parts(ids,loaded), f=fixed();
    let decodeBytes=0, inFlightOutputBytes=0, retiringBytes=0;
    const pendingShared=new Map();
    for(const item of running){
      const c=costOf(item.id,item.quality);
      const temporary=decode(c,residentShared);
      decodeBytes+=temporary;inFlightOutputBytes+=c.residentBytes;
      for(const s of c.shared??[])if(!residentShared.has(s.key))pendingShared.set(s.key,s);
      if(entries.get(item.id)!==item)retiringBytes+=temporary+c.residentBytes;
    }
    const inFlightSharedBytes=[...pendingShared.values()].reduce((n,s)=>n+s.bytes,0);
    const totalBytes=p.residentBytes+p.sharedBytes+decodeBytes+inFlightOutputBytes+inFlightSharedBytes+f.fixedBytes;
    peakBytes=Math.max(peakBytes,totalBytes);
    const transitionBytes=project?projection(new Set([...current,...target])):undefined;
    return {...p,...f,decodeBytes,inFlightOutputBytes,inFlightSharedBytes,retiringBytes,totalBytes,transitionBytes,peakBytes,
      admissionRefusals,qualityDowngrades,enforced:enforceBudget,overBudget:totalBytes>budget.bytes,kind:"modeled-not-driver-memory"};
  }
  function admit(ids,plan=planned) {
    if(!enforceBudget)return;
    const expected=projection(ids,plan);
    if(expected<=budget.bytes)return;
    admissionRefusals++;
    const error=new Error("Complete transition needs a modeled "+expected+" bytes; budget is "+budget.bytes+".");
    error.code="DWA_STREAM_BUDGET";
    error.estimatedBytes=expected; error.budgetBytes=budget.bytes;
    throw error;
  }
  function chooseQuality(ids) {
    // Keep the visible working set intact even when the new view needs a compact tier.
    const choose=new Map([...ids].map(id=>[id,entries.get(id)?.quality??preferred]));
    if(!enforceBudget||levels.length===1)return choose;
    const normal=projection(ids,choose);
    if(normal<=budget.bytes)return choose;
    const adaptable=[...ids].filter(id=>!current.has(id));
    const compact=new Map(choose);
    for(const id of adaptable)compact.set(id,levels.at(-1));
    let best=projection(ids,compact);
    if(best>budget.bytes){
      // Smaller images can introduce a second shared resource while the
      // outgoing view still holds the original. Test mixed tiers with bounded
      // monotonic improvement rather than assuming "all compact" is cheapest.
      let found=true;
      for(let sweep=0;sweep<2&&found&&best>budget.bytes;sweep++){
        found=false;
        for(const id of adaptable){
          let selected=compact.get(id);
          for(const quality of levels){
            if(quality===selected)continue;
            compact.set(id,quality);
            const bytes=projection(ids,compact);
            if(bytes<best){best=bytes;selected=quality;found=true;}
          }
          compact.set(id,selected);
          if(best<=budget.bytes)break;
        }
      }
      if(best>budget.bytes)return best<normal?compact:choose;
    }
    for(const id of adaptable){
      const fallback=compact.get(id);
      for(const quality of levels){
        if(quality===fallback)break;
        compact.set(id,quality);
        if(projection(ids,compact)<=budget.bytes)break;
        compact.set(id,fallback);
      }
    }
    return compact;
  }
  function evict(id) {
    const item=entries.get(id);
    if(!item) return;
    entries.delete(id);
    if(item.ready) {show(item.value,false);release(item.value);metrics.evictions++;}
    else {item.controller.abort();metrics.aborted++;}
  }
  function retain(ids) {
    for(const id of entries.keys())if(!ids.has(id))evict(id);
  }
  function ensure(id) {
    const still=entries.get(id);
    if(still)return still.promise;
    const controller=new AbortController();
    const item={id,quality:qualityOf(id),controller,ready:false};
    entries.set(id,item);
    const superseded=()=>new DOMException("Superseded","AbortError");
    const execute=async()=>{
      if(controller.signal.aborted)throw superseded();
      // A resize or render-target change can make earlier queued reservations stale.
      admit(new Set([...current,...target,...entries.keys()]));
      running.add(item);metrics.loads++;
      if(item.quality!==preferred)qualityDowngrades++;
      try {
        memory({project:false});
        const value=await load(index.get(id),controller.signal,item.quality);
        if(entries.get(id)!==item||controller.signal.aborted) {release(value);throw superseded();}
        item.ready=true; item.value=value;
        return value;
      } finally { running.delete(item);memory({project:false}); }
    };
    const begun=enforceBudget?decoderTail.then(execute):Promise.resolve().then(execute);
    if(enforceBudget)decoderTail=begun.catch(()=>{});
    item.promise=begun.catch(error=>{
      if(entries.get(id)===item) entries.delete(id);
      if(error.name!=="AbortError")metrics.failures++;
      throw error;
    });
    return item.promise;
  }
  const startup=async id=>{
    if(closed)throw Error("Residency is closed");
    const view=views.get(id);
    if(!view)throw Error("Unknown view "+id);
    const token=++generation;
    staging=true;
    const required=all?closure(index.keys()):closure(view.required);
    const overlap=new Set([...current,...required]);
    target=required; desired=new Set(required);
    retain(overlap);
    try {
      planned=chooseQuality(overlap);
      admit(overlap);
      for(const id of required)if(entries.has(id)&&entries.get(id).quality!==planned.get(id))evict(id);
      await Promise.all([...required].map(ensure));
      if(token!==generation||closed)return false;
      admit(overlap);
    } catch(error) {
      if(token!==generation||closed)return false;
      staging=false;
      target=current; desired=new Set(current);retain(current);
      planned=new Map([...current].map(id=>[id,entries.get(id).quality]));
      throw error;
    }
    if(token!==generation||closed)return false;
    for(const id of current)if(!required.has(id))show(entries.get(id)?.value,false);
    for(const id of required)show(entries.get(id).value,true);
    current=required;room=id;staging=false;
    let warmed=0;
    for(const candidate of preload?view.prefetch:[]) {
      const trial=closure([...desired,candidate]);
      const estimated=enforceBudget?projection(trial):sum(trial);
      if(trial.size>desired.size&&warmed<budget.prefetch&&estimated<=budget.bytes){desired=trial;warmed++;}
    }
    retain(desired);
    planned=new Map([...desired].map(id=>[id,qualityOf(id)]));
    for(const id of desired)if(!required.has(id))void ensure(id).catch(()=>{});
    return true;
  };
  return {
    travel:startup,
    cancelPending(){
      if(closed||(!staging&&![...entries.keys()].some(id=>!current.has(id))))return false;
      generation++;staging=false;target=current;desired=new Set(current);
      retain(current);
      planned=new Map([...current].map(id=>[id,entries.get(id).quality]));
      return true;
    },
    resources(){
      const resident=[...entries].filter(([,e])=>e.ready).map(([id])=>id), working=memory();
      return {room,active:[...current],target:[...target],desired:[...desired],resident,
        pending:[...entries].filter(([,e])=>!e.ready).map(([id])=>id),
        qualities:Object.fromEntries(resident.map(id=>[id,entries.get(id).quality])),
        estimatedBytes:sum(resident),budget:budget.bytes,overBudget:working.overBudget,memory:working,...metrics};
    },
    close(){
      const settling=new Set([decoderTail,...[...running,...entries.values()].map(item=>item.promise)]);
      closed=true;generation++;staging=false;retain(new Set());current=new Set();desired=new Set();target=new Set();planned.clear();room=null;
      return Promise.allSettled(settling);
    },
  };
}
