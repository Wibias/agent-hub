/** Install the Blender export without replacing PBR materials or introducing a Three dependency. */

const opaqueTransferShaders=new WeakMap();
// Only the engine default or one of our position/alpha-preserving edits qualify.
export function transferPreservesOpaque(THREE, material) {
  return material?.onBeforeCompile===THREE.Material.prototype.onBeforeCompile||
    (opaqueTransferShaders.has(material)&&opaqueTransferShaders.get(material)===material.onBeforeCompile);
}
export function preserveOpaqueTransfer(THREE, source, copy) {
  if(transferPreservesOpaque(THREE,source))opaqueTransferShaders.set(copy,copy.onBeforeCompile);
}

const uvAttributes = [ "uv", "uv1", "uv2", "uv3" ];

function validated(manifest) {
  if (![1, 2].includes(manifest?.version) || !Array.isArray(manifest.maps) ||
      !Array.isArray(manifest.lights) || !manifest.camera ||
      !Number.isFinite(manifest.render?.exposure) || manifest.render.exposure <= 0 ||
      !Number.isFinite(manifest.camera.aspect) || manifest.camera.aspect <= 0) {
    throw new Error("Unsupported Blender transfer manifest.");
  }
  const ids = new Set();
  for (const row of manifest.maps) {
    if (typeof row.id !== "string" || ids.has(row.id) || ![1, 2, 3].includes(row.channel)) {
      throw new Error("Duplicate lightmap identity or unsupported UV channel.");
    }
    ids.add(row.id);
    validatePath(row.path);
  }
  if (manifest.version === 2) for (const lamp of manifest.lights) {
    if (!["baked", "live"].includes(lamp.contribution) ||
        (lamp.shadowRange !== undefined && (lamp.contribution !== "live" || lamp.type !== "SPOT" ||
          !Number.isFinite(lamp.shadowRange) || lamp.shadowRange <= .1)) ||
        (lamp.distance !== undefined && (lamp.type !== "SPOT" || !Number.isFinite(lamp.distance) || lamp.distance <= 0))) {
      throw new Error("Invalid live lighting partition or shadow volume.");
    }
  }
  if (manifest.environment) validatePath(manifest.environment);
  return manifest;
}

function validatePath(path) {
  if (typeof path !== "string" || !/^[\w.-]+(?:\/[\w.-]+)*$/.test(path) ||
      path.split("/").some(part => part === "." || part === "..")) {
    throw new Error("Assets must resolve inside the export directory.");
  }
}

export function configureRenderer(THREE, renderer, manifest) {
  validated(manifest);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = manifest.render.exposure;
  renderer.shadowMap.enabled = manifest.version === 2;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  return renderer;
}

export function createWorkCamera(THREE, manifest) {
  const d = validated(manifest).camera;
  let camera;
  if (d.type === "PERSP") {
    camera = new THREE.PerspectiveCamera(d.verticalFovDegrees, d.aspect, d.near, d.far);
  } else if (d.type === "ORTHO") {
    const y = d.verticalSize / 2, x = y * d.aspect;
    camera = new THREE.OrthographicCamera(-x, x, y, -y, d.near, d.far);
  } else {
    throw new Error("Unsupported work camera.");
  }
  camera.name = d.name;
  camera.position.fromArray(d.position);
  camera.up.fromArray(d.up);
  camera.lookAt(new THREE.Vector3().fromArray(d.target));
  camera.updateMatrixWorld(true);
  return camera;
}

export function installPracticalLights(THREE, scene, manifest, { rectArea = false, mode = "baked", shadowSize = 1024 } = {}) {
  if (![256,512,1024,2048].includes(shadowSize)) throw Error("Invalid shadow budget");
  if (!["pbr", "baked"].includes(mode)) throw new Error("Expected pbr or baked lighting mode.");
  const rows=validated(manifest).lights.filter(d =>
    manifest.version === 1 || mode === "pbr" || d.contribution === "live");
  const vector=value=>Array.isArray(value)&&value.length===3&&value.every(Number.isFinite);
  for(const d of rows) {
    if(!vector(d.position)||!vector(d.color)||!vector(d.target)||!Number.isFinite(d.intensity))
      throw Error("Invalid authored light: "+d.name);
  }
  const lights = rows.map(d => {
    const color = new THREE.Color().fromArray(d.color);
    let lamp;
    if (d.type === "SUN") lamp = new THREE.DirectionalLight(color, d.intensity);
    else if (d.type === "SPOT") lamp = new THREE.SpotLight(color, d.intensity, d.distance ?? d.shadowRange ?? 0, d.angle, d.softness, 2);
    else if (d.type === "AREA" && rectArea) {
      // The caller must initialize RectAreaLightUniformsLib and calibrate intensity.
      lamp = new THREE.RectAreaLight(color, d.intensity, d.width, d.height);
    } else lamp = new THREE.PointLight(color, d.intensity, 0, 2);
    lamp.name = d.name;
    lamp.position.fromArray(d.position);
    if (lamp.target) {
      lamp.target.position.fromArray(d.target);
    }
    if (lamp.isRectAreaLight) lamp.lookAt(new THREE.Vector3().fromArray(d.target));
    if (d.shadowRange !== undefined) {
      lamp.castShadow = true;
      lamp.shadow.mapSize.set(shadowSize, shadowSize);
      lamp.shadow.camera.near = .1;
      lamp.shadow.camera.far = d.shadowRange;
      if(d.distance!==undefined&&d.distance!==d.shadowRange){
        const {shadow}=lamp;
        // Three otherwise uses the light cutoff as the shadow camera's far plane.
        const shadowLight=Object.create(lamp,{distance:{value:d.shadowRange}});
        const update=shadow.updateMatrices.bind(shadow);
        shadow.updateMatrices=()=>update(shadowLight);
      }
      lamp.shadow.normalBias = .008;
      lamp.shadow.bias = -.00012;
    }
    return lamp;
  });
  const dispose=()=>{ for(const lamp of lights){lamp.target?.removeFromParent();lamp.removeFromParent();lamp.dispose?.();} };
  try {
    for(const lamp of lights){if(lamp.target)scene.add(lamp.target);scene.add(lamp);}
  } catch(error){dispose();throw error;}
  return {lights,dispose};
}

function attachStaticShader(THREE, material, legacy) {
  material.customProgramCacheKey = () => "dwa-transfer-static-diffuse/" + (legacy ? "v1" : "v2");
  material.onBeforeCompile = shader => {
    const start = "#include <lights_fragment_maps>";
    const end = "#include <lights_fragment_end>";
    if (!shader.fragmentShader.includes(start) || !shader.fragmentShader.includes(end)) {
      throw new Error("Three.js PBR lighting chunks changed; review baked light routing.");
    }
    shader.fragmentShader = shader.fragmentShader
      // Ambient/IBL diffuse is already in the bake. Preserve live direct light,
      // including its shadow factor, and environment specular.
      .replace(start, "irradiance = vec3(0.0);\n" + start);
    const endChunk=THREE.ShaderChunk.lights_fragment_end;
    const indirect=/^\s*RE_IndirectSpecular\(.*\);/m;
    if(!indirect.test(endChunk))throw Error("Three.js indirect specular routing changed.");
    shader.fragmentShader=shader.fragmentShader.replace(end,endChunk.replace(indirect,call=>
      "\nvec3 dwaBakedDiffuse = reflectedLight.indirectDiffuse;\n"+call+
      "\nreflectedLight.indirectDiffuse = dwaBakedDiffuse;\n"));
    if (legacy) shader.fragmentShader = shader.fragmentShader.replace(end, end + "\nreflectedLight.directDiffuse = vec3(0.0);");
  };
}

function inherited(object, name) {
  for (let o = object; o; o = o.parent) {
    if (o.userData?.[name] !== undefined) return o.userData[name];
  }
}

// Moving opaque meshes cast by default; override per branch for a tighter pass.
export function bindLiveShadows(root) {
  root.traverse(object => {
    if (!object.isMesh) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    const opaque = materials.every(m => !m.transparent && !(m.transmission > 0) && !m.isMeshBasicMaterial);
    object.castShadow = Boolean(inherited(object, "dwa_cast_shadow") ?? (opaque && inherited(object, "dwa_role") === "dynamic"));
    object.receiveShadow = Boolean(inherited(object, "dwa_receive_shadow") ?? opaque);
  });
}

export async function applyBakedLighting(THREE, root, manifest, {
  baseUrl, mode = "baked", loadTexture, acquireTexture, gain = Math.PI,
} = {}) {
  validated(manifest);
  if (!["pbr", "baked"].includes(mode)) throw new Error("Expected pbr or baked lighting mode.");
  if (!Number.isFinite(gain) || gain <= 0) throw new Error("Invalid lightmap gain.");
  if (mode === "pbr") return { receivers: 0, dispose() {} };
  if (!baseUrl || (typeof loadTexture !== "function" && typeof acquireTexture !== "function")) {
    throw new Error("Baked mode needs the export directory URL and a linear EXR texture loader.");
  }
  const mapById = new Map(manifest.maps.map(row => [ row.id, row ]));
  const receivers = [], used = new Set();
  root.traverse(object => {
    if (!object.isMesh || inherited(object, "dwa_role") !== "static") return;
    const id = inherited(object, "dwa_lightmap");
    const row = mapById.get(id);
    if (!row) throw new Error("No matching transfer map for " + object.name);
    if (!object.geometry.getAttribute(uvAttributes[row.channel])) {
      throw new Error("Missing mapped UV set on " + object.name);
    }
    const source = Array.isArray(object.material) ? object.material : [object.material];
    if (source.some(mat => !mat.isMeshStandardMaterial)) {
      throw new Error("Lightmap receiver requires a PBR standard material: " + object.name);
    }
    receivers.push({ object, row, source, original: object.material });
    used.add(id);
  });
  if (used.size !== mapById.size) throw new Error("GLB and lighting manifest receiver sets differ.");
  const textures = new Map(), leases = new Map(), applied = [], boundMaterials = new Map();
  const keyOf = row => JSON.stringify([row.path, row.channel]);
  function dispose() {
    for (const { object, original } of applied) {
      object.material = original;
    }
    for (const variants of boundMaterials.values()) {
      for (const material of variants.values()) material.dispose();
    }
    for (const [key,texture] of textures) {
      if (leases.has(key)) leases.get(key)(); else texture.dispose();
    }
    leases.clear();
    applied.length = 0;
    boundMaterials.clear();
    textures.clear();
  }
  try {
    // Sequential handling ensures a failed load cannot leak outstanding textures.
    for (const id of used) {
      const row = mapById.get(id);
      const key = keyOf(row);
      if (textures.has(key)) continue;
      const url = new URL(row.path, baseUrl).href;
      const lease = acquireTexture ? await acquireTexture(url,row.channel) : null;
      const texture = lease ? lease.value : await loadTexture(url);
      if (lease) leases.set(key,lease.release);
      textures.set(key,texture);
      texture.colorSpace = THREE.LinearSRGBColorSpace;
      texture.channel = row.channel;
      // EXRLoader uses bottom-origin data; glTF UVs use top-origin coordinates.
      texture.repeat.y = -1;
      texture.offset.y = 1;
      texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
      texture.needsUpdate = true;
    }
    for (const { object, row, source, original } of receivers) {
      const copies = source.map(material => {
        let variants = boundMaterials.get(material);
        if (!variants) boundMaterials.set(material, variants = new Map());
        const key = keyOf(row);
        if (variants.has(key)) return variants.get(key);
        const bound = material.clone();
        bound.lightMap = textures.get(key);
        bound.lightMapIntensity = gain;
        // The Cycles bake already carries geometry occlusion. Do not apply a second AO.
        bound.aoMap = null;
        attachStaticShader(THREE, bound, manifest.version === 1);
        preserveOpaqueTransfer(THREE,material,bound);
        variants.set(key, bound);
        return bound;
      });
      applied.push({ object, original });
      object.material = Array.isArray(original) ? copies : copies[0];
    }
    const lightmapBytes = [...textures.values()].reduce((bytes, t) => bytes + (t.image?.data?.byteLength ?? 0), 0);
    return { receivers: receivers.length, lightmapTextures: textures.size, lightmapBytes, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}

export async function installReflectionEnvironment(THREE, renderer, scene, manifest, {
  baseUrl, loadTexture, rotation = 0, intensity = 1,
} = {}) {
  validated(manifest);
  if (!manifest.environment) return { dispose() {} };
  if (!baseUrl || typeof loadTexture !== "function") {
    throw new Error("Reflection environment requires an export URL and a linear EXR loader.");
  }
  const previous = {
    environment: scene.environment, angle: scene.environmentRotation.y,
    intensity: scene.environmentIntensity,
  };
  const hdr = await loadTexture(new URL(manifest.environment, baseUrl).href);
  const pmrem = new THREE.PMREMGenerator(renderer);
  let target;
  try {
    hdr.colorSpace = THREE.LinearSRGBColorSpace;
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    target = pmrem.fromEquirectangular(hdr);
  } finally {
    pmrem.dispose();
    hdr.dispose();
  }
  scene.environment = target.texture;
  scene.environmentRotation.y = rotation;
  scene.environmentIntensity = intensity;
  const pmremBytes=probeTargetBytes(target);
  return { pmremBytes, dispose() {
    if (scene.environment === target.texture) {
      scene.environment = previous.environment;
      scene.environmentRotation.y = previous.angle;
      scene.environmentIntensity = previous.intensity;
    }
    target.dispose();
  } };
}

// Cube PMREM uses six half-float faces at every authored mip, not one RGBA plane.
export function probeTargetBytes(target) {
  const levels = target.texture.mipmaps ?? [];
  if (target.texture.isCubeTexture)
    return 6 * 8 * (levels.length ? levels.reduce((n, m) => n + m.width * m.height, 0) : target.width * target.height);
  return target.width * target.height * 8;
}
