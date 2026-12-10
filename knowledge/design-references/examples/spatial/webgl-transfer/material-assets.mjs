import { leasePool } from "./residency.mjs";

const assetPath=/^assets\/([a-f0-9]{64})\.(png|jpg|webp|ktx2)$/;
const mime={png:"image/png",jpg:"image/jpeg",webp:"image/webp",ktx2:"image/ktx2"};
const cancelled=signal=>{if(signal?.aborted)throw new DOMException("Aborted","AbortError");};

/** Content-addressed material sources; each glTF retains its own transformed sampler view. */
export function createMaterialAssetPool({THREE,fetchAsset,loadKtx2,baseUrl,assets=[],bitmap=globalThis.createImageBitmap}={}){
  if(!Array.isArray(assets))throw new TypeError("Invalid shared material catalog");
  const index=new Map(), managed=new WeakSet();
  for(const row of assets){
    if(!assetPath.test(row?.path??"")||index.has(row.path)||
       !Number.isSafeInteger(row.bytes)||row.bytes<1||!Number.isSafeInteger(row.decodedBytes)||row.decodedBytes<1)
      throw new TypeError("Invalid shared material asset");
    index.set(row.path,row);
  }
  const pool=leasePool(async(path,signal)=>{
    const data=await fetchAsset(new URL(path,baseUrl),signal);cancelled(signal);
    const [,digest,kind]=assetPath.exec(path);
    if(!(data instanceof ArrayBuffer)||data.byteLength!==index.get(path).bytes)throw Error("Material asset size mismatch");
    const sha=[...new Uint8Array(await crypto.subtle.digest("SHA-256",data))]
      .map(x=>x.toString(16).padStart(2,"0")).join("");
    if(sha!==digest)throw Error("Material asset digest mismatch");
    cancelled(signal);
    let tex;
    if(kind==="ktx2"){
      if(typeof loadKtx2!=="function")throw Error("Shared KTX2 requires the configured local transcoder");
      tex=await loadKtx2(data);
    }else{
      if(typeof bitmap!=="function")throw Error("Shared material images require an ImageBitmap decoder");
      const image=await bitmap(new Blob([data],{type:mime[kind]}),
        {premultiplyAlpha:"none",colorSpaceConversion:"none"});
      tex=new THREE.Texture(image);
      tex.needsUpdate=true;
    }
    const value={tex,estimatedBytes:index.get(path).decodedBytes};
    managed.add(tex.source);
    return value;
  },({tex})=>{tex.dispose();tex.image?.close?.();},v=>v.estimatedBytes,{waitForRetire:true});

  async function parse(loader,bytes,signal,allowedPaths=[]){
    cancelled(signal);
    if(!Array.isArray(allowedPaths)||allowedPaths.some(path=>!index.has(path)))throw Error("Unknown shared material dependency");
    const allowed=new Set(allowedPaths), leases=new Map(), failures=[];
    const parseController=new AbortController();
    const parseSignal=signal?AbortSignal.any([signal,parseController.signal]):parseController.signal;
    function release(){
      const entries=[...leases.values()];leases.clear();
      // Complete leases release in the same frame as the departing package.
      // An in-flight decode still owns its reservation until it settles.
      for(const entry of entries){
        if(entry.lease)entry.lease.release();
        else entry.pending.then(lease=>lease.release(),()=>{});
      }
    }
    const plugin=parser=>({
      name:"DWA_material_asset_scope",
      beforeRoot(){
        // Partition output has one embedded GLB buffer and no arbitrary URL images.
        if(parser.json.buffers?.some(row=>row.uri!==undefined)||
           parser.json.images?.some(row=>row.uri!==undefined&&!allowed.has(row.uri)))
          throw Error("GLB referenced an undeclared package asset");
        if(!allowed.size)return;
        if(typeof parser.loadImageSource!=="function")throw Error("Shared material loader unsupported by this Three.js version");
        const original=parser.loadImageSource.bind(parser);
        parser.loadImageSource=(sourceIndex,decoder)=>{
          const image=parser.json.images[sourceIndex], path=image?.uri;
          if(!allowed.has(path))return original(sourceIndex,decoder);
          cancelled(parseSignal);
          if(!leases.has(path)){
            const entry={lease:null,pending:null};
            entry.pending=pool.acquire(path,parseSignal).then(lease=>{entry.lease=lease;return lease;});
            leases.set(path,entry);
          }
          // Never mutate canonical sampler/color state from another package.
          return leases.get(path).pending.then(({value})=>{
            const view=value.tex.clone();
            view.userData={...(image.extras??{}),mimeType:mime[assetPath.exec(path)[2]]};
            return view;
          }).catch(error=>{failures.push(error);throw error;});
        };
      },
    });
    loader.register(plugin);
    try {
      let pending;
      // Registration is scoped to the synchronous parser construction.
      try {pending=loader.parseAsync(bytes,new URL("./",baseUrl).href);}
      finally {loader.unregister(plugin);}
      const gltf=await pending;
      // Three normally substitutes null on decoder errors. Asset failure must
      // not advance the spatial planner into a visibly incomplete new room.
      if(failures.length||signal?.aborted) {
        const materials=new Set(), geometries=new Set(), textures=new Set();
        gltf.scene.traverse(obj=>{
          if(obj.geometry)geometries.add(obj.geometry);
          for(const mat of Array.isArray(obj.material)?obj.material:[obj.material])if(mat)materials.add(mat);
          obj.skeleton?.dispose();
        });
        for(const mat of materials){
          for(const t of Object.values(mat))if(t?.isTexture)textures.add(t);
          mat.dispose();
        }
        const images=new Set();
        for(const t of textures){
          if(!managed.has(t.source)&&t.image?.close)images.add(t.image);
          t.dispose();
        }
        for(const i of images)i.close();
        for(const g of geometries)g.dispose();
        if(failures.length)throw failures[0];
        cancelled(signal);
      }
      return {gltf,release};
    } catch(error){
      parseController.abort();
      const retiring=[...leases.values()].map(entry=>entry.pending);
      release();
      await Promise.allSettled(retiring);
      throw error;
    }
  }
  return {parse,isManaged:texture=>managed.has(texture?.source),stats:pool.stats};
}
