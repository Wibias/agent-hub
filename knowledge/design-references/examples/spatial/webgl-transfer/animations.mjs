/** State for authored glTF clips. A package can be staged without advancing
 * its mixer. Only the visible binding may write a package's pose. */
export function createAnimationState(THREE) {
  const packages = new Map();
  const finite = value => typeof value === "number" && Number.isFinite(value);
  function checkedName(id, label) {
    if (typeof id !== "string" || !id.trim()) throw new TypeError(label + " must be a non-empty name");
  }
  function record(id, name) {
    const pkg = packages.get(id), state = pkg?.states.get(name);
    if (!state) throw new RangeError("Unknown authored clip " + id + "/" + name);
    return {pkg, state};
  }
  function publicState(id, name, state, pkg) {
    const duration = pkg.binding?.entries.get(name)?.clip.duration ?? pkg.catalog.get(name).duration;
    return { packageId:id, name, phase:state.phase, time:state.phase*duration, duration,
      playing:state.playing, loop:state.loop, rate:state.rate, applied:state.applied, mounted:pkg.binding !== null };
  }
  function channel(THREE, root, track) {
    const key = THREE.PropertyBinding.parseTrackName(track.name);
    const object = THREE.PropertyBinding.findNode(root,key.nodeName);
    if (!object) throw Error("Authored clip cannot bind track " + track.name);
    const path = [];
    for (let node=object;node!==root;node=node.parent) {
      if (!node.parent) throw Error("Authored clip target outside package: " + track.name);
      path.unshift(node.name || "_" + node.parent.children.indexOf(node));
    }
    const identity = typeof object.userData?.dwa_id === "string"
      ? ["authored",object.userData.dwa_id] : ["path",...path];
    // Whole properties are intentional conflict units: two separately indexed
    // tracks cannot safely be combined if one also writes the entire channel.
    return {object,key:key.propertyName,id:JSON.stringify([identity,key.objectName,key.objectIndex,key.propertyName])};
  }
  function claim(pkg,name) {
    const wanted = pkg.binding?.entries.get(name)?.channels ?? pkg.catalog.get(name).channels;
    for (const [other,state] of pkg.states) {
      if(other===name||!state.applied)continue;
      const used=pkg.binding?.entries.get(other)?.channels ?? pkg.catalog.get(other).channels;
      if([...wanted].some(key=>used.has(key))) {
        state.applied=false;
        state.playing=false;
      }
    }
  }
  function bind(id, root, clips = []) {
    checkedName(id,"Animation package");
    if (!root?.isObject3D || !Array.isArray(clips)) throw new TypeError("Expected a glTF root and its animation clips");
    const entries = new Map(), targets = new Set();
    for (const clip of clips) {
      checkedName(clip?.name,"Animation clip");
      if (entries.has(clip.name)) throw Error("Duplicate authored clip name in package " + id + ": " + clip.name);
      if (!finite(clip.duration) || clip.duration<=0 || !Array.isArray(clip.tracks) || !clip.tracks.length)
        throw Error("Animation clip has no finite positive-duration tracks: " + clip.name);
      const objectProperties = new Map(), channels = new Set();
      for (const track of clip.tracks) {
        const {object,key,id:channelId}=channel(THREE,root,track);
        channels.add(channelId);targets.add(object);
        const properties=objectProperties.get(object)??new Set();
        properties.add(key);objectProperties.set(object,properties);
      }
      entries.set(clip.name,{clip,channels,objectProperties,action:null});
    }
    let pkg=packages.get(id);
    if (!pkg) {
      pkg={catalog:new Map([...entries].map(([name,value])=>[name,{duration:value.clip.duration,channels:value.channels}])),
        states:new Map([...entries.keys()].map(name=>[name,{phase:0,rate:1,loop:false,playing:false,applied:false}])),
        binding:null, mounted:false, pending:0};
      packages.set(id,pkg);
    } else {
      if (entries.size!==pkg.catalog.size || [...entries].some(([name,{channels}])=>{
        const prior=pkg.catalog.get(name);
        return !prior||prior.channels.size!==channels.size||[...channels].some(key=>!prior.channels.has(key));
      })) throw Error("Animation variants must preserve authored clip names and target channels: " + id);
    }
    pkg.pending++;
    let mixer=null, disposed=false;
    const binding={
      entries,targets,
      mount(){
        if(disposed)throw Error("Disposed animation binding");
        if(pkg.binding===binding)return;
        pkg.binding?.unmount();
        pkg.binding=binding;pkg.mounted=true;
        for(const [name,entry] of entries)pkg.catalog.get(name).duration=entry.clip.duration;
        binding.pose();
      },
      unmount(){
        if(pkg.binding!==binding)return;
        pkg.binding=null;
        mixer?.stopAllAction();
        for(const entry of entries.values())entry.action=null;
        mixer?.uncacheRoot(root);mixer=null;
      },
      dispose(){
        if(disposed)return;
        binding.unmount();disposed=true;
        if(--pkg.pending===0&&!pkg.mounted)packages.delete(id);
        entries.clear();targets.clear();
      },
      owns(object, property){
        if(pkg.binding!==binding)return false;
        return [...entries].some(([name,entry])=>pkg.states.get(name).applied&&
          entry.objectProperties.has(object)&&(property===undefined||entry.objectProperties.get(object).has(property)));
      },
      stopTarget(object, property){
        if(pkg.binding!==binding)return false;
        let found=false;
        for(const [name,entry] of entries) {
          if(entry.objectProperties.has(object)&&(property===undefined||entry.objectProperties.get(object).has(property))){
            const state=pkg.states.get(name);
            if(state.applied){state.applied=false;state.playing=false;found=true;}
          }
        }
        if(found)binding.pose();
        return found;
      },
      pose(){
        if(pkg.binding!==binding)return;
        // Deactivate losing writers first; Three restores their original
        // binding values before the selected clips write this frame.
        for(const [name,entry] of entries)if(!pkg.states.get(name).applied&&entry.action) {
          entry.action.stop();entry.action=null;
        }
        for(const [name,entry] of entries) {
          const state=pkg.states.get(name);
          if(!state.applied)continue;
          mixer??=new THREE.AnimationMixer(root);
          if(!entry.action) {
            entry.action=mixer.clipAction(entry.clip,root).reset().play();
            entry.action.paused=true; // time belongs to stable semantic state, not the resident mixer
          }
          entry.action.time=state.phase*entry.clip.duration;
        }
        mixer?.update(0);
      },
    };
    return binding;
  }
  const api={
    bind,
    play(id,name,{loop,rate,restart=false}={}){
      const {pkg,state}=record(id,name);
      if(rate!==undefined&&(!finite(rate)||rate<=0))throw new RangeError("Clip rate must be finite and positive");
      if(loop!==undefined&&typeof loop!=="boolean")throw new TypeError("Expected Boolean clip loop");
      if(restart||state.phase===1)state.phase=0;
      if(loop!==undefined)state.loop=loop;
      if(rate!==undefined)state.rate=rate;
      claim(pkg,name);state.applied=true;state.playing=true;pkg.binding?.pose();
      return publicState(id,name,state,pkg);
    },
    pause(id,name){
      const {pkg,state}=record(id,name);
      state.playing=false;
      return publicState(id,name,state,pkg);
    },
    seek(id,name,seconds){
      if(!finite(seconds)||seconds<0)throw new RangeError("Clip time must be finite and nonnegative");
      const {pkg,state}=record(id,name);
      const duration=pkg.binding?.entries.get(name)?.clip.duration??pkg.catalog.get(name).duration;
      claim(pkg,name);state.phase=Math.min(seconds/duration,1);state.applied=true;
      pkg.binding?.pose();
      return publicState(id,name,state,pkg);
    },
    stop(id,name){
      const {pkg,state}=record(id,name);
      state.applied=false;state.playing=false;pkg.binding?.pose();
      return publicState(id,name,state,pkg);
    },
    controls(){
      return [...packages].flatMap(([id,pkg])=>pkg.binding?
        [...pkg.states].map(([name,state])=>publicState(id,name,state,pkg)):[]);
    },
    snapshot(){
      return [...packages].flatMap(([id,pkg])=>[...pkg.states].map(([name,state])=>publicState(id,name,state,pkg)));
    },
    update(delta){
      if(!finite(delta)||delta<0)throw new RangeError("Animation delta must be finite and nonnegative");
      let changed=false;
      for(const pkg of packages.values()){
        if(!pkg.binding)continue;
        let repaint=false;
        for(const [name,state] of pkg.states) {
          if(!state.playing||!state.applied)continue;
          const duration=pkg.binding.entries.get(name).clip.duration;
          const period=duration/state.rate;
          const increment=state.loop&&period>0?(delta%period)/period:delta/duration*state.rate;
          const next=state.phase+increment;
          if(state.loop)state.phase=Number.isFinite(next)?next%1:state.phase;
          else {state.phase=Math.min(next,1);if(next>=1)state.playing=false;}
          repaint=true;
        }
        if(repaint) {changed=true;pkg.binding.pose();}
      }
      return changed;
    },
  };
  return api;
}
