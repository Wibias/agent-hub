import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {EXRLoader} from 'three/addons/loaders/EXRLoader.js';
import {createDetentedAction,frameContains} from './detented-action.mjs';
import {measureProjectedFootprint} from './projection.mjs';

const $ = id => document.getElementById(id);
const view = $('view'), flat = $('flat'), shield = $('shield');
const labels = ['A','B','C'];
const options = $('destinations').querySelector('.receivers');
const status = $('route'), hint = $('hint'), modeText = $('mode');
const fallback = $('fallback');
const params = new URLSearchParams(location.search);
const compare = params.get('compare') === '1';
const mode = params.get('lighting') === 'pbr' ? 'pbr' : 'baked';
let runtime = null;
let model;
let detents=[-.65,0,.65];
const radios=labels.map((label,i)=>{
  const l=document.createElement('label');
  const input=document.createElement('input');
  input.type='radio';input.name='receiver';input.value=label;
  input.addEventListener('change',()=>{model.select(i,'native');refresh();});
  l.append(input,document.createTextNode('Receiver '+label));options.append(l);
  return input;
});
function makeModel(positions,initial=1){
  return createDetentedAction(positions,{initial,publish:({input})=>{
    document.documentElement.dataset.lastInput=input;
    document.documentElement.dataset.commits=String(Number(document.documentElement.dataset.commits??0)+1);
  }});
}
model=makeModel(detents);
function refresh(){
  radios.forEach((radio,i)=>radio.checked=i===model.selected);
  document.documentElement.dataset.receiver=labels[model.selected];
  const text='Beam routed to receiver '+labels[model.selected];
  if(status.textContent!==text)status.textContent=text;
  const rect=view.getBoundingClientRect();
  const narrow=window.innerWidth<590||(!flat.checked&&rect.width>0&&rect.width<550);
  const next=flat.checked||narrow?'flat':'spatial';
  if(next==='flat'&&model.dragging)runtime?.cancel();
  document.documentElement.dataset.representation=next;
  view.dataset.dragging=String(model.dragging);view.dataset.covered=String(shield.checked);
  hint.textContent=next==='flat'||!runtime?'Choose a receiver with the controls below.':
    shield.checked?'Inspection lid lowered. Use the receiver controls below.':'Drag the copper grip between its stops, or use the receiver controls.';
  modeText.textContent=next==='flat'?'Flat controls · same routing state':runtime?
    (mode==='baked'?'3D · baked + live lighting':'3D · live PBR comparison'):'Static preview · keyboard and pointer controls available';
  runtime?.schedule();
}
flat.addEventListener('change',refresh);
shield.addEventListener('change',()=>{if(model.dragging)runtime?.cancel();refresh();});
window.addEventListener('resize',refresh);
refresh();

function makeBeam(color){
  const o=new THREE.Mesh(new THREE.CylinderGeometry(.025,.025,1,16),new THREE.MeshBasicMaterial({color,toneMapped:false}));
  o.visible=false;return o;
}
function aim(o,a,b){
  const axis=new THREE.Vector3().subVectors(b,a);
  o.position.copy(a).addScaledVector(axis,.5);
  o.scale.y=axis.length();
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize());
}

async function start(){
  const gltf=await new GLTFLoader().loadAsync('./scene.glb');
  const root=gltf.scene;
  const manifest=await fetch('./lighting.json').then(r=>{if(!r.ok)throw Error('Missing lighting manifest');return r.json();});
  const light=await import('./webgl-transfer/lighting.mjs');
  const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(1);
  light.configureRenderer(THREE,renderer,manifest);
  renderer.domElement.setAttribute('aria-hidden','true');
  renderer.domElement.setAttribute('data-instrument','prism');

  const scene=new THREE.Scene();
  scene.background=new THREE.Color('#303f3c');scene.add(root);
  const baseUrl=new URL('./',import.meta.url);
  const loadTexture=url=>new EXRLoader().loadAsync(url);
  light.bindLiveShadows(root);
  let lamps,baked,environment;
  function disposeLighting(){
    environment?.dispose();baked?.dispose();lamps?.dispose();renderer.dispose();
  }
  try {
    lamps=light.installPracticalLights(THREE,scene,manifest,{mode});
    baked=await light.applyBakedLighting(THREE,scene,manifest,{baseUrl,mode,loadTexture});
    environment=await light.installReflectionEnvironment(THREE,renderer,scene,manifest,{baseUrl,loadTexture});
  } catch(error) {
    disposeLighting();
    throw error;
  }
  let camera,ctrl,mirror,lid,grip,incoming,junction,ends;
  try {
    camera=params.get('camera')==='side'?root.getObjectByName('Side'):light.createWorkCamera(THREE,manifest);
    if(!camera?.isPerspectiveCamera)throw Error('Missing authored perspective camera');
    const object=name=>{
      const o=root.getObjectByName(name);
      if(!o)throw Error('Missing scene part '+name);
      return o;
    };
    ctrl=object('ControlPivot');mirror=object('MirrorPivot');lid=object('ShieldPivot');
    grip=object('GripTip');
    incoming=object('SourcePoint');junction=object('MirrorPoint');
    ends=labels.map(l=>object('Receiver'+l));
    const readAngles=ctrl.userData.dwa_detents;
    if(!Array.isArray(readAngles)||readAngles.length!==3)throw Error('Expected three authored detents');
    const nextModel=makeModel(readAngles,model.selected);
    detents=readAngles;model=nextModel;
  } catch(error) {
    disposeLighting();
    throw error;
  }
  const pickables=[];
  root.traverse(o=>{if(o.isMesh&&o.visible)pickables.push(o);});
  const signalColor=[0xffa77e,0xffdb8a,0x9fe5c4];
  const inputBeam=makeBeam(0xeed196), outputBeam=makeBeam(signalColor[model.selected]);
  scene.add(inputBeam,outputBeam);
  const receiverBounce=new THREE.PointLight(0xffedb5,0,.46,2);
  scene.add(receiverBounce);
  const rc=new THREE.Raycaster();
  const xy=new THREE.Vector2();
  const point=new THREE.Vector3();
  const plane=new THREE.Plane(new THREE.Vector3(0,1,0));
  const center=ctrl.getWorldPosition(new THREE.Vector3());
  const grabPlane=grip.getWorldPosition(new THREE.Vector3()).y;
  const reduces=matchMedia('(prefers-reduced-motion: reduce)');
  let pointer=null, frame=0, angle=model.angle, last=0;
  let lidAngle=shield.checked?0:-3.1;
  let renderedWidth=0,renderedHeight=0;
  const canvas=renderer.domElement;

  function visibleHit(e){
    const r=canvas.getBoundingClientRect();
    if(!(r.width&&r.height))return null;
    xy.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);
    rc.setFromCamera(xy,camera);
    return rc.intersectObjects(pickables,false).find(h=>h.object.visible)??null;
  }
  function isGrip(hit){
    return Boolean(hit?.object.userData.dwa_hit==='grip'||hit?.object.name.startsWith('Grip_forged_rib'));
  }
  function dragAngle(e){
    const r=canvas.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)return NaN;
    xy.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);
    rc.setFromCamera(xy,camera);
    plane.constant=-grabPlane;
    if(!rc.ray.intersectPlane(plane,point))return NaN;
    const c=ctrl.worldToLocal(point.clone());
    // worldToLocal includes the rendered pivot rotation, so add it back.
    // The test instrument defines its travel in the pivot's parent axes.
    return Math.hypot(c.x,c.z)<.25?NaN:Math.atan2(-c.x,-c.z)+angle;
  }
  function screen(coord){
    const projected=coord.clone().project(camera);
    return {x:(projected.x+1)*renderedWidth/2,y:(1-projected.y)*renderedHeight/2,z:projected.z};
  }
  function cancel(){
    model.cancel();
    const id=pointer;pointer=null;
    if(id!==null&&canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
    schedule();
  }
  function schedule(){if(!frame)frame=requestAnimationFrame(draw);}
  function draw(now){
    frame=0;
    const w=view.clientWidth,h=view.clientHeight;
    if(w<1||h<1)return;
    if(w!==renderedWidth||h!==renderedHeight){renderer.setSize(w,h,false);renderedWidth=w;renderedHeight=h;}
    const elapsed=last?Math.min(50,now-last):16;last=now;
    const target=model.angle, targetLid=shield.checked?0:-3.1;
    const step=(a,b)=>reduces.matches||Math.abs(a-b)<.003?b:THREE.MathUtils.lerp(a,b,1-Math.exp(-elapsed*.032));
    angle=model.dragging?target:step(angle,target);lidAngle=step(lidAngle,targetLid);
    ctrl.rotation.y=angle;mirror.rotation.y=Math.PI/4+angle/2;
    lid.rotation.x=lidAngle;
    scene.updateMatrixWorld(true);
    const gripWorld=grip.getWorldPosition(new THREE.Vector3());
    // A proxy size is only a responsive hint; pointer acquisition uses the nearest mesh.
    const s=screen(gripWorld);
    const near=gripWorld.clone().add(new THREE.Vector3(.08,0,0));
    const dx=Math.abs(screen(near).x-s.x);
    const contained=frameContains(s,Math.max(3,dx),w,h);
    canvas.dataset.grip=JSON.stringify(s);
    canvas.dataset.dragEligible=String(contained&&dx>=6);
    canvas.dataset.detents=JSON.stringify(detents.map((a)=>{
      const v=gripWorld.clone().sub(center).applyAxisAngle(new THREE.Vector3(0,1,0),a-angle).add(center);
      return screen(v);
    }));
    const settled=angle===target&&!model.dragging;
    canvas.dataset.settled=settled?labels[model.selected]:'';
    canvas.dataset.lid=lidAngle===targetLid?(shield.checked?'closed':'open'):'moving';
    const src=incoming.getWorldPosition(new THREE.Vector3()),bend=junction.getWorldPosition(new THREE.Vector3());
    inputBeam.visible=!compare;outputBeam.visible=!compare&&settled;
    aim(inputBeam,src,bend);
    const end=ends[model.selected].getWorldPosition(new THREE.Vector3());
    const active=!compare&&settled;
    receiverBounce.position.copy(end).lerp(bend,.1);
    receiverBounce.color.setHex(signalColor[model.selected]);
    receiverBounce.intensity=active?.22:0;
    if(active){outputBeam.material.color.setHex(signalColor[model.selected]);aim(outputBeam,bend,end);}
    renderer.render(scene,camera);
    if(angle!==target||lidAngle!==targetLid)schedule();
  }
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0||pointer!==null||canvas.dataset.dragEligible!=='true')return;
    const hit=visibleHit(e);
    canvas.dataset.lastRayHit=hit?.object.name??'none';
    canvas.dataset.lastRayOccluder=String(Boolean(hit?.object.userData.dwa_occluder));
    if(!isGrip(hit))return;
    pointer=e.pointerId;canvas.setPointerCapture(pointer);model.begin();refresh();
    e.preventDefault();
  });
  canvas.addEventListener('pointermove',e=>{if(pointer===e.pointerId){model.move(dragAngle(e));schedule();}});
  canvas.addEventListener('pointerup',e=>{
    if(pointer!==e.pointerId)return;
    const value=dragAngle(e);
    if(shield.checked)model.cancel();else model.release(value);
    cancel();refresh();
  });
  for(const name of ['pointercancel','lostpointercapture'])canvas.addEventListener(name,e=>{if(pointer===e.pointerId){cancel();refresh();}});
  window.addEventListener('keydown',e=>{if(e.key==='Escape'&&model.dragging){cancel();refresh();}});
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();cancel();runtime=null;resize.disconnect();
    cancelAnimationFrame(frame);frame=0;disposeLighting();canvas.remove();
    fallback.hidden=false;document.documentElement.dataset.scene='fallback';refresh();
  });
  view.prepend(canvas);
  fallback.hidden=true;
  const resize=new ResizeObserver(()=>{refresh();schedule();});resize.observe(view);
  runtime={schedule,cancel};
  document.documentElement.dataset.scene='ready';
  if(compare){
    document.body.classList.add('comparison');
    [document.querySelector('header'),document.querySelector('.bench-status'),document.querySelector('footer'),document.querySelector('.room-mark')]
      .forEach(el=>{el.hidden=true;});
  }
  refresh();schedule();
}

fallback.addEventListener('error',()=>{fallback.hidden=true;});
start().catch(e=>{
  document.documentElement.dataset.scene='fallback';
  console.error('Prism scene unavailable:',e.message);
  refresh();
});
