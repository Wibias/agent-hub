/** Loopback-only preview. Exposes named fixture files, not user/home directories. */
import { createReadStream } from "node:fs";
import { realpath, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const mime = { ".html":"text/html; charset=utf-8", ".mjs":"text/javascript; charset=utf-8",
  ".js":"text/javascript; charset=utf-8", ".json":"application/json", ".png":"image/png",
  ".jpg":"image/jpeg", ".webp":"image/webp", ".ktx2":"image/ktx2",
  ".glb":"model/gltf-binary", ".exr":"application/octet-stream", ".wasm":"application/wasm" };

export async function serve({ bundle, three, port = 0 }) {
  const data = await realpath(bundle), vendor = await realpath(three);
  const server = createServer(async (req, res) => {
    try {
      const path = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname);
      let base, file;
      if (req.method !== "GET") throw new Error("unsupported method");
      if (path === "/") { base = here; file = "viewer.html"; }
      else if (/^\/(?:viewer|lighting|zones|stream-viewer|residency|camera-rail|memory|visibility|transfer-loader|material-assets|animations)\.mjs$/.test(path)) { base = here; file = path.slice(1); }
      else if (/^\/data\/(?:lighting\.json|(?:scene(?:-[a-z0-9][a-z0-9-]{0,40})?|mobile-[a-z0-9][a-z0-9-]{0,40})\.glb|reference\.png|environment\.exr|probe-[a-z0-9][a-z0-9-]{0,30}\.exr|lightmaps\/(?:irradiance|page)-\d+\.exr)$/.test(path)) {
        base = data; file = path.slice(6);
      } else if (/^\/data\/assets\/[a-f0-9]{64}\.(?:png|ktx2|webp|jpg)$/.test(path)) {
        base = data; file = path.slice(6);
      } else if (/^\/three\/(?:build|examples\/jsm)\/[\w./-]+\.js$/.test(path) ||
          /^\/three\/examples\/jsm\/libs\/(?:basis\/basis_transcoder|draco\/gltf\/draco_decoder)\.wasm$/.test(path)) {
        base = vendor; file = path.slice(7);
      } else throw new Error("not found");
      const resolved = await realpath(resolve(base, file)), rel = relative(base, resolved);
      if (isAbsolute(rel) || rel === ".." || rel.startsWith(".." + sep)) throw new Error("not found");
      const fs = await stat(resolved);
      if (!fs.isFile()) throw new Error("not a file");
      res.writeHead(200, { "Content-Type": mime[extname(resolved)], "Content-Length": fs.size,
        "Cache-Control":"no-store", "X-Content-Type-Options":"nosniff" });
      const body=createReadStream(resolved);
      res.once("close",()=>body.destroy());
      body.on("error",()=>res.destroy()).pipe(res);
    } catch { res.writeHead(404).end("Not found."); }
  });
  const url = await new Promise((ok, no) => {
    server.once("error", no);
    server.listen(port, "127.0.0.1", () => ok("http://127.0.0.1:" + server.address().port + "/"));
  });
  return { url, close: () => new Promise(ok => server.close(ok)) };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [bundle, three, port] = process.argv.slice(2);
  if (!bundle || !three) throw new Error("Usage: node serve.mjs EXPORT_DIR THREE_PACKAGE_DIR [port]");
  const running = await serve({ bundle, three, port: port ? Number(port) : 0 });
  console.log(running.url);
  process.on("SIGINT", () => running.close());
}
