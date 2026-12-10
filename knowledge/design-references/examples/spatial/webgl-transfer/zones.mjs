import { preserveOpaqueTransfer } from "./lighting.mjs";

// Optional production helpers. The caller owns zone layout, assets and lifetime.
function ancestry(object, stop) {
  const chain = [];
  for (let node = object; node; node = node.parent) {
    chain.push(node);
    if (node === stop) return chain;
  }
  return [];
}

function instanceAllowed(THREE, mesh, chain, animatedObjects) {
  const material = mesh.material;
  const defaultHooks = ["onBeforeRender", "onAfterRender", "onBeforeShadow", "onAfterShadow"];
  return Object.getPrototypeOf(mesh) === THREE.Mesh.prototype && mesh.userData.dwa_instance === true &&
    !mesh.children.length && mesh.frustumCulled && !mesh.customDepthMaterial && !mesh.customDistanceMaterial &&
    defaultHooks.every(key => mesh[key] === THREE.Mesh.prototype[key]) &&
    !Object.keys(mesh.geometry.morphAttributes).length &&
    !Array.isArray(material) && material?.isMeshStandardMaterial &&
    !material.transparent && material.opacity === 1 && !(material.transmission > 0) &&
    !material.alphaTest && !material.alphaHash && !material.lightMap && !material.stencilWrite &&
    chain.every(node => node.visible && !animatedObjects.has(node) &&
      node.userData.dwa_role !== "dynamic" && !node.userData.dwa_semantic &&
      !node.userData.dwa_lightmap) &&
    !Object.keys(mesh.userData).some(key => ![
      "name", "dwa_instance", "dwa_role", "dwa_cast_shadow", "dwa_receive_shadow", "dwa_zone",
    ].includes(key));
}

function usableMatrix(matrix) {
  if (!matrix.elements.every(Number.isFinite) || matrix.determinant() <= 0) return false;
  // InstancedMesh normals assume non-mirrored orthogonal bases, including nonuniform scales.
  const e = matrix.elements;
  for (const [a, b] of [[0, 4], [0, 8], [4, 8]]) {
    const dot = e[a] * e[b] + e[a + 1] * e[b + 1] + e[a + 2] * e[b + 2];
    if (Math.abs(dot) > 1e-6 * Math.hypot(e[a], e[a + 1], e[a + 2]) *
      Math.hypot(e[b], e[b + 1], e[b + 2])) return false;
  }
  return true;
}

/**
 * Instance deliberately replaceable props, not the semantic graph.
 * Opt in with dwa_instance=true and a nearest ancestor marked dwa_batch_zone=true.
 * Call after binding materials/probes/shadows. Supply bound animation target Objects;
 * mark authored motion as dynamic even when its clip is not currently playing.
 */
export function instanceStaticZones(THREE, root, { minimum = 3, animatedObjects = new Set() } = {}) {
  if (!Number.isInteger(minimum) || minimum < 2) throw new RangeError("minimum must be at least 2");
  root.updateWorldMatrix(true, true);
  const groups = new Map(), batches = [];
  root.traverse(mesh => {
    if (!mesh.isMesh || mesh === root) return;
    const chain = ancestry(mesh, root);
    const zone = chain.slice(1).find(node => node.userData.dwa_batch_zone === true);
    if (!zone || !instanceAllowed(THREE, mesh, chain, animatedObjects)) return;
    const binding = chain.find(node => node.userData.dwa_zone)?.userData.dwa_zone ?? "";
    if (zone.userData.dwa_zone && zone.userData.dwa_zone !== binding) return;
    const matrix = new THREE.Matrix4().copy(zone.matrixWorld).invert().multiply(mesh.matrixWorld);
    if (!usableMatrix(matrix) || !usableMatrix(mesh.matrixWorld)) return;
    const flags = [mesh.layers.mask, mesh.renderOrder, mesh.castShadow, mesh.receiveShadow];
    const key = JSON.stringify([zone.uuid, binding, mesh.geometry.uuid, mesh.material.uuid, ...flags]);
    const group = groups.get(key) ?? { zone, mesh, members: [] };
    group.members.push({ mesh, parent: mesh.parent, index: mesh.parent.children.indexOf(mesh), matrix });
    groups.set(key, group);
  });
  let replaced = 0;
  for (const { zone, mesh, members } of groups.values()) {
    if (members.length < minimum) continue;
    const batch = new THREE.InstancedMesh(mesh.geometry, mesh.material, members.length);
    batch.name = "Static instances / " + zone.name + " / " + mesh.name;
    batch.layers.mask = mesh.layers.mask;
    batch.renderOrder = mesh.renderOrder;
    batch.castShadow = mesh.castShadow;
    batch.receiveShadow = mesh.receiveShadow;
    members.forEach(({ matrix }, i) => batch.setMatrixAt(i, matrix));
    batch.instanceMatrix.needsUpdate = true;
    batch.computeBoundingBox();
    batch.computeBoundingSphere();
    zone.add(batch);
    for (const { mesh: original } of members) original.removeFromParent();
    batches.push({ batch, members });
    replaced += members.length;
  }
  return {
    batches: batches.map(({ batch }) => batch), replaced,
    restore() {
      const byParent = new Map();
      for (const { batch, members } of batches.splice(0)) {
        batch.removeFromParent();
        batch.dispose();
        for (const member of members) {
          const bucket = byParent.get(member.parent) ?? [];
          bucket.push(member);
          byParent.set(member.parent, bucket);
        }
      }
      for (const [parent, members] of byParent) {
        for (const { mesh, index } of members.sort((a, b) => a.index - b.index)) {
          parent.add(mesh);
          parent.children.pop();
          parent.children.splice(index, 0, mesh);
        }
      }
    },
  };
}

// Cube PMREM uses six half-float faces at every authored mip, not one RGBA plane.
export function probeTargetBytes(target) {
  const levels = target.texture.mipmaps ?? [];
  if (target.texture.isCubeTexture)
    return 6 * 8 * (levels.length ? levels.reduce((n, m) => n + m.width * m.height, 0) : target.width * target.height);
  return target.width * target.height * 8;
}

const axisNames = ["x", "y", "z"];
const boxSource = /* glsl */ `
varying vec3 dwaProbeWorld;
vec3 dwaProjectReflection( vec3 direction, vec3 minimum, vec3 maximum, vec3 capture ) {
  // Project from a point inside the volume and soften the projected lobe just outside it.
  // An unprojected branch exactly at the boundary creates a hard reflection seam.
  vec3 start = clamp(dwaProbeWorld, minimum, maximum);
  vec3 safeDirection = mix(vec3(-1.0), vec3(1.0), step(vec3(0.0), direction))
    * max(abs(direction), vec3(0.00001));
  vec3 boundary = mix(minimum, maximum, step(vec3(0.0), direction));
  vec3 edges = (boundary - start) / safeDirection;
  // A parallel direction cannot leave through that face, even when starting on it.
  edges = mix(edges, vec3(1.0e8), lessThan(abs(direction), vec3(0.00001)));
  vec3 projected = start + min(edges.x, min(edges.y, edges.z)) * direction - capture;
  vec3 extents = maximum - minimum;
  float fade = smoothstep(0.0, 0.1 * min(extents.x, min(extents.y, extents.z)), distance(start, dwaProbeWorld));
  vec3 mixed = mix(normalize(projected), direction, fade);
  return dot(mixed, mixed) > 0.000001 ? normalize(mixed) : direction;
}
`;

function boxOf({ position, halfExtents }) {
  return halfExtents ? {
    capture: position,
    min: position.map((n, i) => n - halfExtents[i]),
    max: position.map((n, i) => n + halfExtents[i]),
  } : undefined;
}

function triple(value) { return Array.isArray(value) && value.length === 3 && value.every(Number.isFinite); }

function boxUniforms(THREE, bounds, prefix) {
  if (!bounds) return {};
  const { min, max, capture } = bounds;
  if (![min, max, capture].every(triple) ||
      min.some((lo, i) => lo >= max[i] || capture[i] <= lo || capture[i] >= max[i])) {
    throw new RangeError("Box reflection needs a nonempty three-axis box and a capture point strictly inside.");
  }
  return {
    [prefix + "Minimum"]: { value: new THREE.Vector3().fromArray(min) },
    [prefix + "Maximum"]: { value: new THREE.Vector3().fromArray(max) },
    [prefix + "Capture"]: { value: new THREE.Vector3().fromArray(capture) },
  };
}

function installShader(THREE, clone, source, values, declarations, signature, specular, irradiance, functions = "") {
  clone.customProgramCacheKey = () => source.customProgramCacheKey() + "/dwa-probes-v3/" + signature;
  clone.onBeforeCompile = function(shader, renderer) {
    source.onBeforeCompile.call(this, shader, renderer);
    const block = "#include <envmap_physical_pars_fragment>", world = "#include <worldpos_vertex>";
    const environment = THREE.ShaderChunk.envmap_physical_pars_fragment;
    const spec = "return envMapColor.rgb * envMapIntensity;";
    const diffuse = "return PI * envMapColor.rgb * envMapIntensity;";
    if (!shader.fragmentShader.includes(block) || !shader.vertexShader.includes(world) ||
      !environment?.includes(spec) || !environment.includes(diffuse) || !environment.includes("roughnessToMip( roughness )"))
      throw new Error("Cannot attach local reflections: expected Three.js cubemap PMREM shader.");
    Object.assign(shader.uniforms, values);
    shader.vertexShader = "varying vec3 dwaProbeWorld;\n" + shader.vertexShader.replace(world,
      world + "\n#ifdef USE_ENVMAP\n dwaProbeWorld = worldPosition.xyz;\n#endif");
    shader.fragmentShader = shader.fragmentShader.replace(block, boxSource + declarations + functions +
      environment.replace(spec, specular).replace(diffuse, irradiance));
  };
}

function probeClone(THREE, source, texture, intensity) {
  if (!source?.isMeshStandardMaterial || !texture?.isPMREMTexture)
    throw new TypeError("Zone reflection needs a standard/physical material and a generated cube PMREM texture.");
  if (intensity !== undefined && (!Number.isFinite(intensity) || intensity < 0))
    throw new RangeError("Invalid zone reflection intensity.");
  const clone = source.clone();
  preserveOpaqueTransfer(THREE,source,clone);
  clone.envMap = texture;
  if (intensity !== undefined) clone.envMapIntensity = intensity;
  clone.onBeforeCompile = function(shader, renderer) { source.onBeforeCompile.call(this, shader, renderer); };
  clone.customProgramCacheKey = () => source.customProgramCacheKey();
  return clone;
}

export function createZoneProbeMaterial(THREE, source, { texture, box, intensity } = {}) {
  const clone = probeClone(THREE, source, texture, intensity);
  if (!box) return clone;
  installShader(THREE, clone, source, boxUniforms(THREE, box, "dwaProbe"),
    "uniform vec3 dwaProbeMinimum, dwaProbeMaximum, dwaProbeCapture;\n", "single",
    "return textureLod(envMap, envMapRotation * dwaProjectReflection( reflectVec, dwaProbeMinimum, dwaProbeMaximum, dwaProbeCapture ), roughnessToMip(roughness)).rgb * envMapIntensity;",
    "return PI * envMapColor.rgb * envMapIntensity;");
  return clone;
}

// Each receiver in an overlap set uses the same weighted field. An author tag
// identifies the connected set, NOT a material-local winner selected by camera.
function createOverlapMaterial(THREE, source, probes, transitions, projected) {
  const primary = probes[0];
  const clone = probeClone(THREE, source, primary.texture, primary.definition.intensity);
  const values = {}, geometry = [], bands = [], factors = [], samplers = [];
  let declarations = "";
  probes.forEach(({ definition, texture }, i) => {
    const prefix = "dwaProbe" + i;
    const box = projected ? boxOf(definition) : undefined;
    if (box) {
      Object.assign(values, boxUniforms(THREE, box, prefix));
      declarations += `uniform vec3 ${prefix}Minimum, ${prefix}Maximum, ${prefix}Capture;\n`;
    } else {
      values[prefix + "Capture"] = { value: new THREE.Vector3().fromArray(definition.position) };
      declarations += `uniform vec3 ${prefix}Capture;\n`;
    }
    const direction = box ? `dwaProjectReflection(reflectVec, ${prefix}Minimum, ${prefix}Maximum, ${prefix}Capture)` : "reflectVec";
    geometry.push({ direction, box });
    if (i === 0) {
      samplers.push({ name: "envMap", level: "float(ENVMAP_MAX_LOD)", gain: "envMapIntensity", lodScale: "" });
    } else {
      values[prefix + "Env"] = { value: texture };
      values[prefix + "Gain"] = { value: definition.intensity ?? source.envMapIntensity };
      values[prefix + "MaxLod"] = { value: Math.max(0, texture.mipmaps.length - 1) };
      declarations += `uniform highp samplerCube ${prefix}Env;\nuniform float ${prefix}Gain, ${prefix}MaxLod;\n`;
      samplers.push({ name: prefix + "Env", level: prefix + "MaxLod", gain: prefix + "Gain",
        lodScale: ` * ${prefix}MaxLod / max(1.0, float(ENVMAP_MAX_LOD))` });
    }
    factors.push([]);
  });
  const indices = new Map(probes.map((p, i) => [p.definition.zone, i]));
  for (const {from,to,axis,min,max} of transitions) {
    const a=indices.get(from), b=indices.get(to), k=bands.length;
    if (a === undefined && b === undefined) continue;
    const uniform="dwaBand"+k;
    values[uniform]={value:new THREE.Vector2(min,max)};
    declarations+=`uniform vec2 ${uniform};\n`;
    bands.push(`float band${k} = smoothstep(${uniform}.x, ${uniform}.y, dwaProbeWorld.${axis});`);
    if(a !== undefined) factors[a].push(`(1.0-band${k})`);
    if(b !== undefined) factors[b].push(`band${k}`);
  }
  const weight = `
#ifdef ENVMAP_TYPE_PMREM
vec4 dwaOverlapWeights() {
  ${bands.join("\n  ")}
  vec4 weights = vec4(${Array.from({ length: 4 }, (_, i) =>
      i >= probes.length ? "0.0" : (factors[i].join(" * ") || "1.0")).join(", ")});
  float sum = dot(weights, vec4(1.0));
  // Corner/mixed-axis authoring can put a point outside every band half-space.
  // Fade into a continuous spatial fallback instead of choosing a hard winner.
  if(sum < 0.03) {
    vec4 fallback = vec4(${Array.from({ length: 4 }, (_, i) =>
      i >= probes.length ? "0.0" :
      `1.0 / pow(0.25 + distance(dwaProbeWorld, dwaProbe${i}Capture), 4.0)`).join(", ")});
    weights = mix(fallback / dot(fallback, vec4(1.0)), weights / max(sum, 0.000001),
                  smoothstep(0.0, 0.03, sum));
  }
  return weights / dot(weights, vec4(1.0));
}
#endif
`;
  function weightedSample(specular) {
    return `
vec4 dwaWeights = dwaOverlapWeights();
vec3 dwaSum = vec3(0.0);
${samplers.map(({name,level,gain,lodScale},i) => {
  const direction=specular?geometry[i].direction:"worldNormal";
  const lod=specular?`(roughnessToMip(roughness)${lodScale})`:level;
  return `if(dwaWeights[${i}] > 0.0) dwaSum += dwaWeights[${i}] * ${gain} *
  textureLod(${name}, envMapRotation * ${direction}, ${lod}).rgb;`;
}).join("\n")}
return ${specular?"":"PI * "}dwaSum;`;
  }
  const signature=JSON.stringify([geometry.map(g=>Boolean(g.box)),
    transitions.map(({from,to,axis})=>[indices.get(from),indices.get(to),axis])]);
  installShader(THREE, clone, source, values, declarations, signature, weightedSample(true), weightedSample(false), weight);
  return clone;
}

/** Shared authoring graph used by reflection installation and streaming budget forecasts. */
export function probeGroupIndex(manifest) {
  const rows = manifest.probes ?? [];
  if (!Array.isArray(rows)) throw new TypeError("Expected a list of zone reflection probes.");
  const definitions = new Map(), adjacent = new Map();
  for (const row of rows) {
    if (typeof row.zone !== "string" || !row.zone || definitions.has(row.zone) ||
      typeof row.path !== "string" || !/^probe-[\w-]+\.exr$/i.test(row.path) || !triple(row.position) ||
      (row.halfExtents !== undefined && (!triple(row.halfExtents) || row.halfExtents.some(x => x <= 0))) ||
      (row.intensity !== undefined && (!Number.isFinite(row.intensity) || row.intensity < 0))) {
      throw new TypeError("Invalid zone reflection probe definition.");
    }
    definitions.set(row.zone, row);
    adjacent.set(row.zone, new Set());
  }
  const transitions = manifest.probeTransitions ?? [];
  if (!Array.isArray(transitions)) throw new TypeError("Expected a list of authored probe transitions.");
  for (const { from, to, axis, min, max } of transitions) {
    if (!definitions.has(from) || !definitions.has(to) || from === to ||
      adjacent.get(from).has(to) || !axisNames.includes(axis) ||
      !Number.isFinite(min) || !Number.isFinite(max) || min >= max) {
      throw new TypeError("A reflection transition needs two existing zones, a unique edge and an increasing world-axis band.");
    }
    adjacent.get(from).add(to);
    adjacent.get(to).add(from);
  }
  const groups = new Map();
  for (const zone of definitions.keys()) {
    if (groups.has(zone)) continue;
    const found = new Set([zone]);
    for (const id of found) for (const other of adjacent.get(id)) found.add(other);
    if (found.size > 4)
      throw new RangeError("A connected probe blend set supports up to four captures; author a separate set for another room group.");
    const group = {members:[...found].sort(), edges:transitions.filter(t=>found.has(t.from))};
    for (const id of found) groups.set(id, group);
  }
  return { definitions, groups };
}

/** Bind only authored local zones; other geometry retains the scene-level PMREM. */
export async function installZoneProbes(THREE, renderer, root, manifest, { loadTexture, baseUrl, sourceCache, acquireProbe } = {}) {
  const { definitions, groups } = probeGroupIndex(manifest);
  const bindings = [], blendFallbacks = [];
  if (!definitions.size) return { receivers: 0, dispose() {} };
  if ((typeof loadTexture !== "function" && typeof acquireProbe !== "function") || !baseUrl) throw new TypeError("A linear EXR loader and base URL are required.");
  root.traverse(mesh => {
    if (!mesh.isMesh) return;
    const parents = ancestry(mesh, root);
    const tagged = parents.find(node => node.userData.dwa_zone !== undefined);
    if (!tagged || !tagged.userData.dwa_zone) return;
    const zone = tagged.userData.dwa_zone;
    const definition = definitions.get(zone);
    if (!definition) throw new Error("Missing authored probe for zone " + zone);
    const dynamic = parents.some(node => node.userData.dwa_role === "dynamic");
    if (dynamic && tagged !== mesh && groups.get(zone).members.length === 1) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    if (materials.some(material => material?.isMeshStandardMaterial)) {
      bindings.push({ mesh, materials, original: mesh.material, definition, projected: !dynamic || groups.get(zone).members.length > 1 });
    }
  });
  if (!bindings.length) return { receivers: 0, dispose() {} };
  const targets = new Map(), materialCopies = new Map(), applied = [];
  const locallyOwned = new Map(), leases = new Map(), failures = new Map();
  let generator;
  const cache = sourceCache ?? locallyOwned;
  function dispose() {
    for (const { mesh, original } of applied.splice(0)) mesh.material = original;
    for (const copy of materialCopies.values()) copy.dispose();
    for (const target of locallyOwned.values()) target.dispose();
    for (const lease of leases.values()) lease.release();
    leases.clear();
    materialCopies.clear();
    targets.clear();
    locallyOwned.clear();
  }
  async function getTarget({ zone, path }) {
    if (targets.has(zone)) return targets.get(zone);
    if (failures.has(zone)) throw failures.get(zone);
    const url = new URL(path, baseUrl).href;
    try {
      let target = cache.get(url);
      if (!target && acquireProbe) {
        const lease = leases.get(url) ?? await acquireProbe(url);
        leases.set(url, lease);
        target=lease.value;
      }
      if (!target) {
        const source = await loadTexture(url);
        try {
          source.mapping = THREE.EquirectangularReflectionMapping;
          source.colorSpace = THREE.LinearSRGBColorSpace;
          source.needsUpdate = true;
          generator ??= new THREE.PMREMGenerator(renderer);
          target = generator.fromEquirectangular(source);
          cache.set(url, target);
        } finally { source.dispose(); }
      }
      targets.set(zone, target);
      return target;
    } catch (error) {
      failures.set(zone, error);
      throw error;
    }
  }
  try {
    for (const { definition } of bindings) await getTarget(definition);
    const scopes = new Map();
    for (const zone of new Set(bindings.map(binding => binding.definition.zone))) {
      const group = groups.get(zone);
      if (!scopes.has(group)) {
        const available = [];
        for (const id of group.members) {
          const definition = definitions.get(id);
          try { available.push({ definition, texture: (await getTarget(definition)).texture }); }
          catch(error) { if (error?.name === "AbortError") throw error; }
        }
        scopes.set(group, available);
      }
      for (const missing of group.members.filter(id=>!targets.has(id))) blendFallbacks.push({ zone, missing });
    }
    for (const binding of bindings) {
      const { mesh, materials, original, definition, projected } = binding;
      const { zone, intensity } = definition;
      const box = projected ? boxOf(definition) : undefined;
      const group = groups.get(zone), scope = scopes.get(group);
      const copies = materials.map(material => {
        if (!material?.isMeshStandardMaterial) return material;
        const key = JSON.stringify([scope.length > 1 ? group.members : zone, material.uuid, projected]);
        if (!materialCopies.has(key)) materialCopies.set(key, scope.length > 1 ?
          createOverlapMaterial(THREE, material, scope, group.edges, projected) :
          createZoneProbeMaterial(THREE, material, { texture: targets.get(zone).texture, box, intensity }));
        return materialCopies.get(key);
      });
      mesh.material = Array.isArray(original) ? copies : copies[0];
      applied.push(binding);
    }
    const pmremBytes = [...new Set(targets.values())].reduce((bytes, target) => bytes + probeTargetBytes(target), 0);
    return { receivers: bindings.length, pmremBytes, blendFallbacks, dispose };
  } catch (error) {
    dispose();
    throw error;
  } finally { generator?.dispose(); }
}
