import * as T from 'three';
import System, { Emitter, Position, BoxZone, Life, Rate, VectorVelocity, Vector3D } from 'three-nebula';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, ToneMappingEffect, ToneMappingMode } from 'postprocessing';

// A world-space rain volume over y=0. One tick is 1/60 s, independent of the camera.
export function rainField(scene, {seed=1, rate=8, width=18, height=7, depth=14}={}) {
  if (!Number.isSafeInteger(seed) || !Number.isInteger(rate) || rate<1 || rate>128 ||
      ![width,height,depth].every(x=>Number.isFinite(x) && x>0 && x<=100)) {
    throw new RangeError('Invalid rain volume, seed or drops per tick');
  }
  const system = new System().setSeed(seed);
  const source = new Emitter();
  system.addEmitter(source);
  const lifetime = height/5 + 0.3;
  source.setRate(new Rate(rate, 1/60))
    .setInitializers([new Position(new BoxZone(0,height,0,width,0.2,depth)),
      new Life(lifetime), new VectorVelocity(new Vector3D(1,-8,0),0)])
    .emit();
  const geometry = new T.BufferGeometry();
  const positions = new T.BufferAttribute(new Float32Array(6*rate*(Math.ceil(lifetime*60)+2)),3);
  geometry.setAttribute('position',positions.setUsage(T.DynamicDrawUsage));
  geometry.setDrawRange(0,0);
  const material = new T.LineBasicMaterial({color:0xb5dfff, transparent:true, opacity:0.32, depthWrite:false});
  const lines = new T.LineSegments(geometry,material);
  lines.frustumCulled = false;
  scene.add(lines);
  let disposed = false;
  return {
    lines,
    advance(ticks=1) {
      if (disposed || !Number.isSafeInteger(ticks) || ticks<0) throw new RangeError('Expected live field and nonnegative whole ticks');
      for (let i=0;i<ticks;i++) system.update(1/60);
      let count=0;
      for (const {position:p, velocity:v} of source.particles) {
        if(p.y<0) continue;
        if(count+2>positions.count) throw new Error('Particle capacity exceeded');
        positions.setXYZ(count++,p.x,p.y,p.z);
        positions.setXYZ(count++,p.x-v.x/45,p.y-v.y/45,p.z-v.z/45);
      }
      positions.needsUpdate=true;
      geometry.setDrawRange(0,count);
    },
    dispose() {
      if (disposed) return;
      disposed=true;
      lines.removeFromParent();
      geometry.dispose();
      material.dispose();
      system.destroy();
    }
  };
}

// A single, opaque WebGL output path. The caller owns renderer, scene and camera.
export function filmPasses(renderer, scene, camera, intensity=0.65) {
  if (!renderer.isWebGLRenderer || renderer.toneMapping!==T.NoToneMapping ||
      renderer.outputColorSpace!==T.SRGBColorSpace || !Number.isFinite(intensity) || intensity<0)
    throw new Error('Use an sRGB WebGLRenderer with NoToneMapping and nonnegative bloom');
  const composer = new EffectComposer(renderer, {frameBufferType:T.HalfFloatType});
  const bloom = new BloomEffect({intensity,luminanceThreshold:1,mipmapBlur:true});
  composer.addPass(new RenderPass(scene,camera));
  composer.addPass(new EffectPass(camera,bloom));
  composer.addPass(new EffectPass(camera,new ToneMappingEffect({mode:ToneMappingMode.ACES_FILMIC})));
  return composer;
}
