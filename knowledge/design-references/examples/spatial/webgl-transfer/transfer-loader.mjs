export const BASIS_PATH = "/three/examples/jsm/libs/basis/";
export const DRACO_PATH = "/three/examples/jsm/libs/draco/gltf/";

export function configureTransferLoader(loader, renderer, {
  KTX2Loader, DRACOLoader, texture = false, geometry = false, workers,
} = {}) {
  const wantsKtx = texture === true || texture === "etc1s" || texture === "uastc" || texture === "ktx2";
  const wantsDraco = geometry === true || geometry === "draco";
  if (!wantsKtx && ![false, "off", null].includes(texture)) throw new TypeError("Unknown texture compression");
  if (!wantsDraco && ![false, "off", null].includes(geometry)) throw new TypeError("Unknown geometry compression");
  if (workers !== undefined && (!Number.isInteger(workers) || workers < 1 || workers > 4))
    throw new RangeError("Invalid decode worker limit");
  let ktx, draco;
  const dispose = () => {
    ktx?.dispose();
    draco?.dispose();
    ktx = undefined;
    draco = undefined;
  };
  try {
    if (wantsKtx) {
      if (!renderer || typeof KTX2Loader !== "function") throw new TypeError("KTX2 requires a renderer and local Three loader");
      ktx = new KTX2Loader();
      ktx.setTranscoderPath(BASIS_PATH);
      ktx.detectSupport(renderer);
      if (workers !== undefined) ktx.setWorkerLimit(workers);
      loader.setKTX2Loader(ktx);
    }
    if (wantsDraco) {
      if (typeof DRACOLoader !== "function") throw new TypeError("Draco requires the local Three decoder");
      draco = new DRACOLoader();
      draco.setDecoderPath(DRACO_PATH);
      draco.setDecoderConfig({ type: "wasm" });
      if (workers !== undefined) draco.setWorkerLimit(workers);
      loader.setDRACOLoader(draco);
    }
    return { dispose, loadKtx2: ktx ? bytes => new Promise((ok,no)=>ktx.parse(bytes,ok,no)) : undefined };
  } catch (error) {
    dispose();
    throw error;
  }
}

const rgbaFormat = 1023;
const channelCounts = new Map([[1022, 3], [rgbaFormat, 4], [1028, 1], [1030, 2]]);
const scalarBytes = new Map([[1009, 1], [1010, 1], [1011, 2], [1012, 2], [1013, 4], [1014, 4], [1015, 4], [1016, 2]]);

function imageBytes(texture, width, height) {
  const levels = texture.mipmaps ?? [];
  if (levels.length && levels.every(level => Number.isSafeInteger(level.data?.byteLength))) {
    return levels.reduce((bytes, level) => bytes + level.data.byteLength, 0);
  }
  if (Number.isSafeInteger(texture.image?.data?.byteLength) && !texture.generateMipmaps) {
    return texture.image.data.byteLength;
  }
  const channels = channelCounts.get(texture.format);
  const bytes = scalarBytes.get(texture.type);
  if (!channels || !bytes || !width || !height) return null;
  let pixels = width * height;
  if (texture.generateMipmaps) {
    for (let w = width, h = height; w > 1 || h > 1;) {
      w = Math.max(1, Math.floor(w / 2));
      h = Math.max(1, Math.floor(h / 2));
      pixels += w * h;
    }
  }
  return pixels * channels * bytes;
}

export function inspectTransferTextures(scene, THREE = {}) {
  const formats = new Map(Object.entries(THREE)
    .filter(([name, value]) => name.endsWith("_Format") && typeof value === "number")
    .map(([name, value]) => [value, name]));
  const textures = new Map();
  scene.traverse(object => {
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      if (!material) continue;
      for (const [slot, texture] of Object.entries(material)) {
        if (!texture?.isTexture) continue;
        const roles = textures.get(texture) ?? new Set();
        roles.add(slot);
        textures.set(texture, roles);
      }
    }
  });
  const result = Array.from(textures, ([texture, slots]) => {
    const { width = 0, height = 0 } = texture.image ?? {};
    const basisContainer = texture.isCompressedTexture === true;
    const gpuCompressed = basisContainer && !channelCounts.has(texture.format);
    return {
      name: texture.name ?? "", slots: [...slots].sort(), width, height,
      colorSpace: texture.colorSpace, format: texture.format,
      formatName: formats.get(texture.format) ?? (texture.format === rgbaFormat ? "RGBAFormat" : null),
      basisContainer, gpuCompressed, mipCount: texture.mipmaps?.length || 1,
      generatedMipmaps: texture.generateMipmaps === true, nominalBytes: imageBytes(texture, width, height),
    };
  });
  return {
    textures: result, compressedCount: result.filter(row => row.gpuCompressed).length,
    nominalBytes: result.reduce((sum, row) => sum + (row.nominalBytes ?? 0), 0),
    unknownSizeCount: result.filter(row => row.nominalBytes === null).length,
  };
}
