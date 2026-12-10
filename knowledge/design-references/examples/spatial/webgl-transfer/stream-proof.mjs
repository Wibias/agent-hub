/** Opt-in browser proof for the multi-zone Observatory; no synthetic measurements. */
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs, promisify } from "node:util";
import { execFile } from "node:child_process";
import { serve } from "./serve.mjs";

const { positionals, values: options } = parseArgs({
  allowPositionals: true,
  options: {
    order: { type: "string", default: "both" },
    backend: { type: "string", default: "gpu" },
    profiles: { type: "string", default: "desktop,desktop-all,mobile,mobile-all" },
    frames: { type: "string", default: "32" },
    "latency-ms": { type: "string", default: "0" },
    "download-kbps": { type: "string", default: "0" },
    wddm: { type: "boolean", default: false },
  },
});
const [bundle, three, entry, chrome, evidence] = positionals;
const frames = Number(options.frames), latency = Number(options["latency-ms"]);
const kbps = Number(options["download-kbps"]), timeout = 90_000;
const profiles = Object.freeze({
  desktop: { budget: "desktop" },
  "desktop-all": { budget: "desktop", all: true },
  mobile: { budget: "mobile" },
  "mobile-all": { budget: "mobile", all: true },
  "desktop-cache": {budget:"desktop",cache:true},
  "mobile-cache": {budget:"mobile",cache:true},
  "desktop-occlusion-on": {budget:"desktop",occlusion:true},
  "mobile-occlusion-on": {budget:"mobile",occlusion:true},
  "desktop-unoptimized": { budget: "desktop", ablate: "all" },
  "mobile-unoptimized": { budget: "mobile", ablate: "all" },
  ...Object.fromEntries(["desktop", "mobile"].flatMap(budget =>
    ["lod", "occlusion", "batch", "probes"].map(ablate => [budget + "-" + ablate + "-off", { budget, ablate }]))),
});
const selected = options.profiles.split(",");
if (positionals.length !== 5 || !["forward", "reverse", "both"].includes(options.order) ||
    !["gpu", "software"].includes(options.backend) || new Set(selected).size !== selected.length ||
    !selected.every(name => Object.hasOwn(profiles, name)) || !Number.isInteger(frames) || frames < 4 || frames > 120 ||
    ![latency, kbps].every(x => Number.isFinite(x) && x >= 0)) {
  throw new Error("Usage: node stream-proof.mjs STREAM_BUNDLE THREE_DIR PLAYWRIGHT_ENTRY CHROME_EXE NEW_EVIDENCE_DIR [--order=forward|reverse|both] [--backend=gpu|software] [--profiles=desktop,desktop-all,mobile,mobile-all] [--frames=32] [--latency-ms=0] [--download-kbps=0]");
}
for(const [name,profile] of Object.entries(profiles)){
  if(profile.occlusion&&selected.includes(profile.budget+"-occlusion-off")&&!selected.includes(name))
    selected.splice(selected.indexOf(profile.budget+"-occlusion-off"),0,name);
}
const manifest = JSON.parse((await readFile(resolve(bundle, "lighting.json"), "utf8")).replace(/^\uFEFF/, ""));
const { chromium } = await import(pathToFileURL(resolve(entry)).href);
const software = options.backend === "software";
const browser = await chromium.launch({ executablePath: chrome, headless: true,
  args: software ? ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] :
    ["--use-gl=angle", "--use-angle=d3d11"] });
const ps=promisify(execFile);
async function wddmMemory() {
  if(!options.wddm||process.platform!=="win32")return null;
  let cdp;
  try {
    cdp=await browser.newBrowserCDPSession();
    const row=(await cdp.send("SystemInfo.getProcessInfo")).processInfo.find(x=>x.type.toLowerCase()==="gpu");
    if(!Number.isSafeInteger(row?.id)||row.id<=0)return null;
    const cmd="$rows=Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUProcessMemory | Where-Object Name -Like 'pid_"+row.id+"_*'; @($rows|Select-Object Name,DedicatedUsage,SharedUsage)|ConvertTo-Json -Compress";
    const {stdout}=await ps("powershell.exe",["-NoProfile","-NonInteractive","-Command",cmd],{timeout:8000,windowsHide:true});
    const rows=[JSON.parse(stdout)].flat();
    return {gpuProcessId:row.id,rows,dedicatedBytes:rows.reduce((n,x)=>n+(x.DedicatedUsage??0),0),
      sharedBytes:rows.reduce((n,x)=>n+(x.SharedUsage??0),0)};
  } catch{return null;} finally {await cdp?.detach().catch(()=>{});}
}
const report = { backend: options.backend, order: options.order, framesPerSample: frames,
  throttle: latency || kbps ? { latencyMs: latency, downloadKbps: kbps || null } : null,
  conditions: {
    cold: "New browser context and first traversal of the route.",
    warm: "Same document; second traversal of the identical route. Includes any reloading after eviction; not an HTTP-cache claim.",
    assetBytes: "Cumulative completed /data/ resource encoded bodies and transfer sizes from Resource Timing; canceled transfers can be absent.",
    estimatedBytes: "Viewer-reported package residency estimate, not measured GPU memory.",
    gpuElapsedMs: "GPU query samples only; null means none observed.",
    wddm: "Optional Windows GPU-process counters at checkpoints; whole browser GPU process, not scene-only allocation or per-texture data.",
    mobile: "390x844 viewport and viewer mobile budget at DPR 1 on the same desktop GPU; not a physical mobile GPU measurement.",
    pixelDelta: "Mean absolute RGB-channel delta and percentage above 8/255 in matched canvas PNGs. Descriptive only.",
    codecs: {
      texture: manifest.partition?.codecs?.texture ?? "off",
      geometry: manifest.partition?.codecs?.geometry ?? "off",
      usage: "Declared partition codec configuration; actual native compressed texture counts/bytes, if exposed by the viewer, are in per-room resources.",
    },
  },
  runs: {}, failures: [],
};
function stats(arr) {
  const x = Array.isArray(arr) ? arr.filter(v => Number.isFinite(v) && v >= 0).sort((a, b) => a - b) : [];
  const at = p => +x[Math.floor(p * (x.length - 1))].toFixed(3);
  return x.length ? { n: x.length, p50: at(.5), p95: at(.95), max: at(1) } : null;
}
function queryFor(profile) {
  const p = new URLSearchParams({ budget: profile.budget });
  if (profile.noPrefetch) p.set("prefetch", "off");
  if (profile.cache) p.set("cache","on");
  if (profile.occlusion) p.set("occlusion","hierarchy");
  if (profile.all) p.set("all", "1");
  if (profile.ablate) for (const [k,v] of Object.entries({ lod: "off", occlusion: "off", batch: "off", probes: "global" })) {
    if (profile.ablate === "all" || profile.ablate === k) p.set(k,v);
  }
  return "?" + p;
}
async function configure(page) {
  await page.addInitScript(() => performance.setResourceTimingBufferSize(5000));
  await page.route("**/favicon.ico", route => route.fulfill({ status: 204 }));
  if (latency || kbps) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false, latency, downloadThroughput: kbps ? kbps * 125 : -1, uploadThroughput: -1,
    });
  }
}
async function ready(page, url, profile) {
  const begin = performance.now();
  await page.goto(url + queryFor(profile), { timeout, waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.dwaStream?.rooms().length > 1, null, { timeout });
  return performance.now() - begin;
}
async function travel(page, id) {
  return page.evaluate(async ({ room, limit }) => {
    const then = performance.now();
    let timer;
    try {
      await Promise.race([window.dwaStream.travel(room), new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("Travel timed out: " + room)), limit);
      })]);
      return performance.now() - then;
    } finally { clearTimeout(timer); }
  }, { room: id, limit: timeout });
}
async function getState(page) {
  return page.evaluate(() => window.dwaStream.state());
}
async function snapshot(page) {
  return page.evaluate(() => {
    const assets = performance.getEntriesByType("resource").filter(r => new URL(r.name).pathname.startsWith("/data/"));
    return { state: window.dwaStream.state(), resources: window.dwaStream.resources(), network: {
      completedAssets: assets.length,
      encodedBodyBytes: assets.reduce((n,r) => n + r.encodedBodySize, 0),
      transferBytes: assets.reduce((n,r) => n + r.transferSize, 0),
      paths: [...new Set(assets.map(r => new URL(r.name).pathname))].sort(),
    }};
  });
}
async function sample(page) {
  const { raf, submit, gpu, renderer, calls, triangles } = await page.evaluate(n => window.dwaStream.sample(n), frames);
  const a = { renderer, calls, triangles, frameIntervalMs: stats(raf), submissionMs: stats(submit), gpuElapsedMs: stats(gpu) };
  assert.ok(a.frameIntervalMs && a.submissionMs && calls > 0 && triangles > 0, "Empty frame/scene sample");
  assert.ok(typeof renderer === "string" && renderer.length, "Missing renderer identity");
  if (!software) assert.doesNotMatch(renderer, /swiftshader|llvmpipe|software renderer|basic render driver/i);
  return a;
}
function resourceClaims(run, profile) {
  const rows = [run.initial, ...run.cold, ...run.warm], end = rows.at(-1).resources;
  for (const row of rows) {
    const r = row.resources;
    assert.ok(Array.isArray(r.active) && r.active.length, "Expected active zone list");
    assert.ok(Number.isFinite(r.estimatedBytes) && r.estimatedBytes > 0, "Expected positive active byte estimate");
  }
  const checks = rows.flatMap(x => [x.resources, ...(x.postSampleResources ? [x.postSampleResources] : [])]);
  run.residency = {
    peakActiveZones: Math.max(...checks.map(x => x.active.length)),
    peakResidentZonesAtCheckpoint: Math.max(...checks.map(x => (x.resident ?? x.active).length)),
    peakEstimatedBytesAtCheckpoint: Math.max(...checks.map(x => x.estimatedBytes)),
  };
  if (profile.all) {
    assert.ok(rows.every(x => x.resources.active.length === run.initial.resources.active.length),
      "Whole reference must keep the same resident zone count");
  } else {
    assert.ok(end.evictions > run.initial.resources.evictions, "Streaming route must release a previously resident zone");
    assert.ok(rows.slice(1).some((x, i) => x.resources.active.some(id => !rows[i].resources.active.includes(id))),
      "Streaming travel must attach new zones across adjacent checkpoints");
    assert.ok(end.loads > run.initial.resources.loads, "Streaming route must issue new loads after startup");
  }
}
async function interaction(page, home, route, evidencePath) {
  const owner = await (async () => {
    for (const room of route) {
      await travel(page, room);
      const before = await getState(page);
      for (const id of before.controls) {
        const point = await page.evaluate(id => window.dwaStream.controlPixel(id), id);
        if (point) return { room, id, point, before };
      }
    }
    return null;
  })();
  assert.ok(owner, "No authored ray-hit control in route");
  const { room, id, point, before } = owner;
  assert.ok(typeof id === "string" && id.length, "Invalid native control id");
  const button = page.locator("[data-control=" + JSON.stringify(id) + "]");
  assert.equal(await button.count(), 1, "Expected one native semantic button for " + id);
  const canvas = page.locator("canvas");
  const x = Array.isArray(point) ? point[0] : point.x, y = Array.isArray(point) ? point[1] : point.y;
  assert.ok([x,y].every(Number.isFinite), "Invalid canvas hit position");
  await canvas.click({ position: { x, y } });
  const pointer = await getState(page);
  const changed = Object.keys(pointer.values).filter(k => before.values[k] !== pointer.values[k]);
  assert.equal(changed.length, 1, "Ray hit should change exactly one semantic state");
  const key = changed[0];
  assert.equal(key, id, "Ray should hit the specified control, not a neighbor");
  assert.equal(pointer.values[key], ((before.values[key] ?? 0) + 1) % 3, "Ray hit should advance control detent");
  await button.focus();
  assert.equal(await button.evaluate(el => el === document.activeElement && el.tagName === "BUTTON"), true);
  await page.keyboard.press("Enter");
  const keyboard = await getState(page);
  assert.deepEqual(keyboard.values, { ...pointer.values, [key]: (pointer.values[key] + 1) % 3 },
    "Keyboard and ray must increment the same semantic state");
  await page.screenshot({ path: resolve(evidencePath, "interaction.png") });
  const beforeDeparture = await snapshot(page);
  const sweep = [...new Set([home, ...route])].filter(next => next !== room);
  let absence, released;
  for (const next of sweep) {
    await travel(page, next);
    const status = await snapshot(page);
    if (!status.state.controls.includes(id)) {
      absence ??= status;
      if (!(status.resources.resident ?? status.resources.active).includes(room)) released ??= status;
    }
  }
  assert.ok(absence, "Control should no longer be present in another room");
  assert.ok(released, "Interaction test must leave the owner zone far enough for eviction");
  await travel(page, room);
  const returned = await snapshot(page);
  assert.equal(returned.state.room, room);
  assert.ok(returned.state.controls.includes(id), "Same semantic ID must reappear");
  assert.equal(returned.state.values[key], keyboard.values[key], "State must survive leaving/re-entering the room");
  await travel(page, home);
  return { id, key, room, canvasPoint: { x, y }, pointer: pointer.values[key], keyboard: keyboard.values[key],
    beforeDeparture: beforeDeparture.resources, absentRoom: absence.state.room,
    releasedDuringRoom: released.state.room, afterRelease: released.resources, returned };
}

async function timedRoute(page, route, evidencePath) {
  const result = [];
  for (const [i, id] of route.entries()) {
    const transitionMs = await travel(page, id);
    const row = { room: id, transitionMs, ...(await snapshot(page)) };
    assert.equal(row.state.room, id);
    row.performance = await sample(page);
    row.postSampleResources = (await snapshot(page)).resources;
    if(options.wddm) row.wddm=await wddmMemory();
    if (evidencePath) {
      const screenshot = "room-" + String(i).padStart(2, "0") + ".png";
      await page.locator("canvas").screenshot({ path: resolve(evidencePath, screenshot) });
      row.screenshot = screenshot;
    }
    result.push(row);
  }
  return result;
}
async function measure(url, profile, order, dir, run) {
  const context = await browser.newContext({ viewport: profile.budget === "mobile" ?
    { width: 390, height: 844 } : { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  try {
    const page = await context.newPage(), requests = [], browserErrors = [];
    run.requestsFailed = requests;
    run.browserErrors = browserErrors;
    page.on("pageerror", e => browserErrors.push(e.message));
    page.on("console", e => {
      if (e.type() === "error" && !(/net::ERR_ABORTED/.test(e.text()) && /\/data\//.test(e.location().url))) {
        browserErrors.push(e.text());
      }
    });
    page.on("requestfailed", r => requests.push({ path: new URL(r.url()).pathname, error: r.failure()?.errorText }));
    await configure(page);
    run.startupWallMs = await ready(page, url, profile);
    run.initial = await snapshot(page);
    await page.screenshot({ path: resolve(dir, "startup.png") });
    const home = run.initial.state.room;
    const rooms = await page.evaluate(() => window.dwaStream.rooms());
    const route = rooms.filter(id => id !== home);
    if (order === "reverse") route.reverse();
    route.push(home);
    assert.ok(rooms.includes(home) && route.length >= 3, "Expected a multi-room Observatory");
    run.route = route;
    run.cold = await timedRoute(page, route, dir);
    run.warm = await timedRoute(page, route);
    resourceClaims(run, profile);
    if (!profile.all && !profile.ablate) run.interaction = await interaction(page, home, route, dir);
    assert.deepEqual(browserErrors, [], "Browser error(s)");
    assert.deepEqual(requests.filter(r => !(r.path.startsWith("/data/") && r.error === "net::ERR_ABORTED")), [],
      "Unexpected failed navigation request(s)");
  } finally { await context.close(); }
}

async function pixelDelta(page, left, right) {
  const sources = await Promise.all([left, right].map(async path =>
    "data:image/png;base64," + (await readFile(path)).toString("base64")));
  return page.evaluate(async urls => {
    const bitmaps = await Promise.all(urls.map(async url => createImageBitmap(await (await fetch(url)).blob())));
    try {
      const [a,b] = bitmaps;
      if (a.width !== b.width || a.height !== b.height) throw new Error("Unmatched canvas dimensions");
      const canvas = new OffscreenCanvas(a.width, a.height);
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      const decode = bitmap => {
        ctx.clearRect(0,0,a.width,a.height);
        ctx.drawImage(bitmap,0,0);
        return ctx.getImageData(0,0,a.width,a.height).data;
      };
      const x = decode(a), y = decode(b);
      let ae = 0, above8 = 0;
      for (let i=0; i<x.length; i+=4) for (let c=0; c<3; c++) {
        const d = Math.abs(x[i+c] - y[i+c]);
        ae += d;
        above8 += Number(d > 8);
      }
      const n = a.width * a.height * 3;
      return { width: a.width, height: a.height, mae: ae/n, pctChannelSamplesDeltaGT8: 100*above8/n };
    } finally { bitmaps.forEach(bitmap => bitmap.close()); }
  }, sources);
}

async function cancelProbe(url, profile, result) {
  const context = await browser.newContext();
  let unblock = () => {};
  try {
    const page = await context.newPage();
    await configure(page);
    await ready(page, url, { ...profile, noPrefetch: true });
    let begin = await snapshot(page);
    const rooms = await page.evaluate(() => window.dwaStream.rooms());
    const destination = () => [...rooms].reverse().find(id => id !== begin.state.room && !begin.resources.desired.includes(id));
    // A wide overview can legitimately need every package. Enter a narrower view first.
    if (!destination()) for (const id of rooms.filter(id => id !== begin.state.room)) {
      await travel(page, id);
      begin = await snapshot(page);
      if (destination()) break;
    }
    const target = destination();
    assert.ok(target, "Expected a nonresident destination");
    let heldRequest;
    const continuationFailures = [];
    const gate = new Promise(resolve => { unblock = resolve; });
    const asset = new RegExp("/data/(?:scene-" + target + "(?:-mobile)?|mobile-" + target + ")\\.glb(?:\\?|$)");
    let resolveStarted;
    const started = new Promise(resolve => { resolveStarted = resolve; });
    const handler = async route => {
      const request = route.request();
      if (!heldRequest) {
        heldRequest = request;
        resolveStarted(new URL(request.url()).pathname);
        await gate;
      }
      try { await route.continue(); }
      catch (error) { continuationFailures.push({ request, error }); }
    };
    await page.route(asset, handler);
    const pending = travel(page, target).then(value => ({ value }), error => ({ error: String(error) }));
    const wait = AbortSignal.timeout(timeout);
    const heldPath = await Promise.race([started, new Promise((_, reject) =>
      wait.addEventListener("abort", () => reject(new Error("No nonresident asset request intercepted")), { once: true }))]);
    // Call while the nonresident request is held, not after its natural completion.
    assert.equal(await page.evaluate(() => window.dwaStream.cancelLoad()), true,
      "The held load must be cancellable");
    unblock();
    const abandoned = await pending;
    await page.unrouteAll({ behavior: "wait" });
    for (const { request, error } of continuationFailures) {
      if (request !== heldRequest || request.failure()?.errorText !== "net::ERR_ABORTED") throw error;
    }
    const end = await snapshot(page);
    Object.assign(result, { startRoom: begin.state.room, target, heldPath, abandoned, before: begin.resources,
      after: end.resources, finalRoom: end.state.room });
    assert.ok(!abandoned.error, "Canceled travel must settle cleanly");
    assert.equal(end.state.room, begin.state.room, "Superseded navigation must not steal the camera");
    assert.ok(!(end.resources.resident ?? end.resources.active).includes(target),
      "Canceled far zone must not attach");
    assert.ok(end.resources.aborted > begin.resources.aborted, "Viewer must record canceled in-flight load");
    const retryMs = await travel(page, target);
    const retriedRoom = (await getState(page)).room;
    assert.equal(retriedRoom, target, "A fresh request must reach the previously canceled room");
    result.recovered = { room: retriedRoom, ms: retryMs };
  } finally { unblock(); await context.close(); }
}

try {
  await mkdir(evidence);
  const server = await serve({ bundle, three });
  try {
    for (const order of options.order === "both" ? ["forward", "reverse"] : [options.order]) {
      const ordered = order === "reverse" ? [...selected].reverse() : selected;
      for (const name of ordered) {
        const key = order + "-" + name, dir = resolve(evidence, key);
        const run = report.runs[key] = { parameters: profiles[name] };
        await mkdir(dir);
        try { await measure(server.url, profiles[name], order, dir, run); }
        catch (error) { report.failures.push({ key, error: String(error.stack ?? error) }); }
      }
    }
    const streamingProfile = selected.map(name => profiles[name]).find(p => !p.all && !p.ablate);
    if (streamingProfile) {
      report.cancellation = {};
      try { await cancelProbe(server.url, streamingProfile, report.cancellation); }
      catch (error) { report.failures.push({ key: "cancellation", error: String(error.stack ?? error) }); }
    }
  } finally { await server.close(); }
  report.comparisons = {};
  const pixelContext = await browser.newContext();
  try {
    const page = await pixelContext.newPage();
    for (const order of ["forward", "reverse"]) for (const budget of ["desktop", "mobile"]) {
      for (const other of selected.filter(name => profiles[name].budget === budget && name !== budget)) {
        const baseline=profiles[other].ablate==="occlusion"?budget+"-occlusion-on":budget;
        const base=order+"-"+baseline;
        const streamed=report.runs[base];
        if(!streamed?.residency)continue;
        const key = order + "-" + other, candidate = report.runs[key];
        if (!candidate?.residency) continue;
        const proof = report.comparisons[key] = { against: base, pixels: [] };
        try {
          assert.deepEqual(streamed.route, candidate.route, "Paired profiles must use the same camera route");
          if (profiles[other].all) {
            proof.residency = {
              startupActiveZonesSaved: candidate.initial.resources.active.length - streamed.initial.resources.active.length,
              startupEstimatedBytesSaved: candidate.initial.resources.estimatedBytes - streamed.initial.resources.estimatedBytes,
              peakCheckpointEstimatedBytesSaved: candidate.residency.peakEstimatedBytesAtCheckpoint - streamed.residency.peakEstimatedBytesAtCheckpoint,
              coldZonesSavedByRoom: streamed.cold.map((row,i) => ({
                room: row.room, activeZonesSaved: candidate.cold[i].resources.active.length - row.resources.active.length,
                estimatedBytesSaved: candidate.cold[i].resources.estimatedBytes - row.resources.estimatedBytes,
              })),
            };
            assert.ok(proof.residency.coldZonesSavedByRoom.some(row => row.estimatedBytesSaved > 0),
              "Streaming should save resident bytes in at least one matched view");
          }
          for (const [i,row] of streamed.cold.entries()) {
            const b = candidate.cold[i];
            if (row.screenshot && b.screenshot) proof.pixels.push({ room: row.room,
              ...(await pixelDelta(page, resolve(evidence, base, row.screenshot), resolve(evidence, key, b.screenshot))) });
          }
        } catch (error) { report.failures.push({ key, error: String(error.stack ?? error) }); }
      }
    }
  } finally { await pixelContext.close(); }
  const json = JSON.stringify(report, null, 2) + "\n";
  await writeFile(resolve(evidence, "metrics.json"), json);
  console.log("Evidence:", resolve(evidence), "| runs:", Object.keys(report.runs).length, "| failures:", report.failures.length);
  if (report.failures.length) process.exitCode = 1;
} finally { await browser.close(); }
