"""Single-use Windows CPU preview of one reviewed, self-contained Cycles scene."""
import argparse
import hashlib
import http.client
import io
import json
import os
from pathlib import Path
import re
import secrets
import socket
import sys
import threading
import time
import zipfile

from PIL import Image
import uvicorn

ARCHIVE = "e854d662078477a4379ea3b420c7e3fb72f68390fccaf85f599bbbf37fccffc0"
SIZE = (160, 90)


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def inspect_frames(paths, job, log):
    saved = re.findall(r"Saved: *'([^']+)'", log)
    require(list(map(Path, saved)) == paths == list(map(Path, job["outputs"])), "save mismatch")
    result = []
    for path in paths:
        require(path.resolve(strict=True) == path and path.stat().st_nlink == 1, "linked output")
        with Image.open(path, formats=["PNG"]) as im:
            require(im.size == SIZE and im.mode == "RGB", "wrong PNG dimensions or mode")
            im.verify()
        with Image.open(path, formats=["PNG"]) as im:
            im.load()
        result.append((digest(path), path.stat().st_mtime_ns))
    return result


def isolate(root):
    root.mkdir()
    os.chdir(root)
    windows = os.environ["SYSTEMROOT"]
    os.environ.clear()
    os.environ.update(SYSTEMROOT=windows, PATH=windows + r"\System32",
                      BLENDQUEUE_DATA=str(root / "state"))
    for name in ("APPDATA", "LOCALAPPDATA", "USERPROFILE", "HOME", "TEMP", "TMP",
                 "BLENDER_USER_RESOURCES", "BLENDER_USER_CONFIG", "BLENDER_USER_SCRIPTS"):
        folder = root / name
        folder.mkdir()
        os.environ[name] = str(folder)


def serve(source):
    sys.path.insert(0, str(source))
    import server
    token = secrets.token_hex(32)

    @server.app.middleware("http")
    async def authorize(request, call_next):
        if request.headers.get("x-queue-key") != token:
            return server.JSONResponse({}, status_code=403)
        return await call_next(request)

    sock = socket.socket()
    sock.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
    sock.bind(("127.0.0.1", 0))
    host, port = sock.getsockname()
    config = uvicorn.Config(server.app, log_level="warning", proxy_headers=False, ws="none")
    service = uvicorn.Server(config)
    thread = threading.Thread(target=service.run, kwargs={"sockets": [sock]}, daemon=True)
    thread.start()
    deadline = time.monotonic() + 30
    while not service.started:
        require(thread.is_alive() and time.monotonic() < deadline, "server startup failed")
        time.sleep(.02)

    def api(route, body=None, key=token):
        conn = http.client.HTTPConnection(host, port, timeout=40)
        try:
            conn.request("GET" if body is None else "POST", "/api/" + route,
                         None if body is None else json.dumps(body),
                         {"Content-Type": "application/json", "X-Queue-Key": key})
            response = conn.getresponse()
            if key != token:
                return response.status
            require(response.status == 200, f"{route} HTTP {response.status}")
            return json.load(response)
        finally:
            conn.close()

    return api, service, thread, server


def render(api, blender, blend, pause):
    original = digest(blend)
    require(api("state", key="") == 403, "unprotected listener")
    settings = dict(blender_path=str(blender), notifications=False, preview_video=False)
    require(api("settings", settings)["settings"] == settings, "unsafe settings")
    state = api("state")
    require(state["blender"]["ok"] and not state["files"] and not state["jobs"], "dirty queue")
    fid = api("files/add", {"paths": [str(blend)]})["added"][0]["id"]
    deadline = time.monotonic() + 180

    def poll(group, identity, statuses, trigger=lambda: False):
        while time.monotonic() < deadline:
            item, = api("state")[group]
            require(item["id"] == identity, "foreign entry")
            if item["status"] in statuses or (item["status"] == "running" and trigger()):
                return item
            require(item["status"] in {"pending", "inspecting", "queued", "running"},
                    item.get("error") or item.get("inspect_error") or item["status"])
            time.sleep(.04)
        raise TimeoutError(group)

    report = poll("files", fid, {"ready"})["report"]
    scene, = report["scenes"]
    name = scene["name"]
    count = scene["frame_end"]
    require(scene["engine"] == "CYCLES" and scene["device"] == "CPU" and scene["camera"]
            and not scene["denoise"] and not scene["use_placeholder"]
            and not report["libraries"] and all(
                f["noise"] and not f["missing"] and Path(f["abs"]).resolve().is_relative_to(
                    blender.parent / ".".join(report["blender_version"].split(".")[:2]) / "datafiles/assets")
                for f in report["external_files"])
            and "external_files_error" not in report and re.fullmatch(r"[\w-]+", name)
            and scene["frame_start"] == scene["frame_step"] == 1 and 0 <= pause < count <= 240,
            "unsupported scene or pause")
    out = Path.cwd() / "frames"
    out.mkdir()
    paths = [out / f"{blend.stem}_{name}_{i:04}.png" for i in range(1, count + 1)]
    overrides = dict(device="CPU", format="PNG", color_mode="RGB", color_depth="8",
                     resolution_x=SIZE[0], resolution_y=SIZE[1], samples=96,
                     output_dir=str(out), overwrite=False)
    body = dict(file_id=fid, scene=name, overrides=overrides)
    pre = api("jobs/preflight", body)
    require(not pre["existing"] and not any(out.iterdir()) and Path(pre["folder"]) == out
            and not pre["overwrite"] and digest(blend) == original, "unsafe preflight")
    jid = api("jobs", body)["job"]["id"]
    log = Path("state/logs") / f"job_{jid}.log"
    prefix = []
    if pause:
        poll("jobs", jid, set(), lambda: log.exists() and log.read_bytes().count(b"Saved: '") >= pause)
        require(api(f"jobs/{jid}/pause", {})["mode"] == "stop", "did not interrupt")
        stopped = poll("jobs", jid, {"paused"})
        n = stopped["resume_from"] - 1
        require(pause <= n < count and not stopped["pid"], "missed interruption")
        prefix = inspect_frames(paths[:n], stopped, log.read_text("utf-8"))
        require(digest(blend) == original, "scene changed")
        api(f"jobs/{jid}/resume", {})
    job = poll("jobs", jid, {"done"})
    text = log.read_text("utf-8")
    frames = inspect_frames(paths, job, text)
    require(set(out.iterdir()) == set(paths) and frames[:len(prefix)] == prefix
            and text.splitlines().count("[blendqueue] render: engine=CYCLES samples=96 size=160x90 format=PNG")
            == (2 if pause else 1)
            and not re.search(r"(?m)^(?:Error:|Traceback|\[blendqueue\] could not)|\|\s*ERROR\s", text)
            and digest(blend) == original and not job.get("note")
            and job.get("resumed_from") == (len(prefix) + 1 if pause else None)
            and text.count("CMD: ") == (2 if pause else 1), "inconsistent take")
    return dict(job=jid, blender=report["blender_version"], input_sha256=original, fps=scene["fps"],
                resumed_from=job.get("resumed_from"), render_s=job["render_s"], frames=frames)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ("archive", "blender", "blend", "take"):
        parser.add_argument(key, type=Path)
    parser.add_argument("--pause-after", type=int, default=0)
    args = parser.parse_args()
    require(os.name == "nt" and sys.flags.isolated, "use Windows python -I")
    import ctypes
    inputs = (args.archive, args.blender, args.blend, args.take)
    for path in inputs:
        require(len(path.absolute().drive) == 2 and
                ctypes.windll.kernel32.GetDriveTypeW(path.absolute().anchor) == 3, "use local fixed disks")
        require(not any(p.is_symlink() or p.is_junction() for p in (*reversed(path.absolute().parents), path.absolute())),
                "use direct paths")
    archive, blender, blend, root = (p.resolve() for p in inputs)
    data = archive.read_bytes()
    require(hashlib.sha256(data).hexdigest() == ARCHIVE
            and blender.name.lower() == "blender.exe" and blender.is_file()
            and re.fullmatch(r"[\w-]+\.blend", blend.name) and blend.is_file()
            and not any(c in str(root) for c in "'#"), "check inputs and isolated mode")
    isolate(root)
    with zipfile.ZipFile(io.BytesIO(data)) as source:
        source.extractall(root)
        folder = root / source.namelist()[0]
    api, service, thread, server = serve(folder)
    try:
        receipt = render(api, blender, blend, args.pause_after)
    finally:
        server.worker.stop_for_shutdown()
        service.should_exit = True
        thread.join(10)
        require(not thread.is_alive(), "shutdown failed")
    print(json.dumps(receipt))


if __name__ == "__main__":
    main()
