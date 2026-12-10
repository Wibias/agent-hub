import assert from "node:assert/strict";
import test from "node:test";
import { BASIS_PATH, DRACO_PATH, configureTransferLoader, inspectTransferTextures } from "./transfer-loader.mjs";

test("decoders are gated, local, and initialized against the actual renderer", () => {
  const renderer = { id: "renderer" }, calls = [];
  class KTX {
    setTranscoderPath(x) { calls.push(["basis", x]); }
    detectSupport(x) { calls.push(["renderer", x]); }
    dispose() { calls.push(["disposed", "ktx"]); }
  }
  class Draco {
    setDecoderPath(x) { calls.push(["draco", x]); }
    setDecoderConfig(x) { calls.push(["config", x]); }
    dispose() { calls.push(["disposed", "draco"]); }
  }
  const loader = {
    setKTX2Loader(x) { calls.push(["ktxLoader", x.constructor]); },
    setDRACOLoader(x) { calls.push(["dracoLoader", x.constructor]); },
  };
  configureTransferLoader(loader, null).dispose();
  assert.deepEqual(calls, []);
  const configured = configureTransferLoader(loader, renderer, {
    KTX2Loader: KTX, DRACOLoader: Draco, texture: "etc1s", geometry: "draco",
  });
  assert.deepEqual(calls, [["basis", BASIS_PATH], ["renderer", renderer], ["ktxLoader", KTX],
    ["draco", DRACO_PATH], ["config", { type: "wasm" }], ["dracoLoader", Draco]]);
  configured.dispose();
  configured.dispose();
  assert.deepEqual(calls.slice(6), [["disposed", "ktx"], ["disposed", "draco"]]);
  assert.throws(() => configureTransferLoader(loader, renderer, { texture: "webp" }), /Unknown/);
  assert.throws(() => configureTransferLoader(loader, renderer, { texture: true }), /KTX2/);
});

test("texture audit deduplicates material textures, counts observed bytes, and distinguishes RGBA fallback", () => {
  const compress = { isTexture: true, isCompressedTexture: true, colorSpace: "srgb", format: 37492,
    image: { width: 8, height: 8 }, mipmaps: [{ data: new Uint8Array(32) }, { data: new Uint8Array(8) }] };
  const rgbaFallback = { isTexture: true, isCompressedTexture: true, format: 1023,
    mipmaps: [{ data: new Uint8Array(64) }], image: { width: 4, height: 4 } };
  const generated = { isTexture: true, format: 1023, type: 1009, generateMipmaps: true,
    image: { width: 4, height: 4 } };
  const unknown = { isTexture: true, image: { width: 4, height: 4 } };
  const scene = { traverse: fn => {
    fn({ material: { map: compress } });
    fn({ material: [{ map: rgbaFallback, bumpMap: compress }, { lightMap: generated, envMap: unknown }] });
  }};
  const stats = inspectTransferTextures(scene, { RGB_ETC2_Format: 37492 });
  assert.equal(stats.textures.length, 4);
  assert.equal(stats.compressedCount, 1);
  assert.equal(stats.nominalBytes, 40 + 64 + 84);
  assert.equal(stats.unknownSizeCount, 1);
  assert.deepEqual(stats.textures[0].slots, ["bumpMap", "map"]);
  assert.equal(stats.textures[0].formatName, "RGB_ETC2_Format");
  assert.equal(stats.textures[0].colorSpace, "srgb");
  assert.equal(stats.textures[0].mipCount, 2);
  assert.equal(stats.textures[1].basisContainer, true);
  assert.equal(stats.textures[1].gpuCompressed, false);
});
