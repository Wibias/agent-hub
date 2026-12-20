"""Render a reviewed local BlockReel shot with an isolated Chrome and a measured WebGL backend."""
import argparse
import hashlib
import json
import math
import os
import shutil
import subprocess
import sys
import tempfile
from contextlib import contextmanager
from fractions import Fraction
from pathlib import Path
from urllib.parse import quote, unquote, urlsplit

# The page adapter below targets the render_page contract of 0.7.1.
SOURCES = {
    "render.py": "f2538b322d3841527a45a7ceebcc50043db319272b90d958770240f0941a9abb",
    "audio.py": "87ba4903423d78f0eae7fa51ee024515d50b6197c55717242fefab7b786fa071",
}
ORIGIN = "http://127.0.0.1"


def asset(path, project, runtime):
    """Expose just local visual assets, the renderer and its Three.js dependency."""
    parts = unquote(path).removeprefix("/").split("/")
    if any(not p or p in {".", ".."} or ":" in p or "\\" in p for p in parts):
        return None
    if parts[0] == "project":
        base, parts = project, parts[1:]
        extensions = {".png", ".jpg", ".jpeg", ".webp", ".json"}
    elif parts[0] in ("core", "styles") or parts[:2] == ["node_modules", "three"]:
        base = runtime / parts.pop(0)
        if base.name == "node_modules":
            base /= parts.pop(0)
        extensions = {".png", ".json", ".js", ".html"}
    else:
        return None
    target = base.joinpath(*parts).resolve()
    if target.suffix.lower() in extensions and target.is_relative_to(base) and target.is_file():
        return target
    return None


def check_audio(story, project):
    audio = story.get("audio") or {}
    entries = [*(audio.get("dialogue") or []), *(audio.get("sfx") or [])]
    music = audio.get("music") or story.get("music")
    if music:
        entries.append({"file": music} if isinstance(music, str) else music)
    for entry in entries:
        for field in ("volume", "t", "fadeIn", "fadeOut", "start"):
            value = entry.get(field, 0)
            if type(value) not in (int, float) or not math.isfinite(value):
                raise ValueError(f"Expected a finite numeric {field}.")
        name = entry["file"]
        if name.startswith(("/", "\\")) or ":" in name:
            raise ValueError("Use a relative local audio file inside the shot.")
        path = (project / name).resolve()
        if (not path.is_relative_to(project) or path.suffix.lower() not in {".wav", ".mp3", ".ogg", ".flac", ".m4a"}
                or not path.is_file()):
            raise ValueError(f"Missing or unsupported local audio: {name}")
    return bool(entries)


def check_streams(streams, size, fps, frames, sound):
    video = [s for s in streams if s["codec_type"] == "video"]
    if len(video) != 1 or video[0]["codec_name"] != "h264":
        raise RuntimeError("Expected one H.264 video stream.")
    track = video[0]
    if ((track["width"], track["height"]) != size or track.get("nb_read_frames") != str(frames)
            or not math.isclose(float(Fraction(track["avg_frame_rate"])), fps, rel_tol=1e-5)):
        raise RuntimeError(f"Expected {size} at {fps} fps with {frames} decoded frames. Found {track}")
    if sound and not any(s["codec_type"] == "audio" and s["codec_name"] == "aac" for s in streams):
        raise RuntimeError("The requested AAC mix is missing.")


def check_movie(target, story, render, profile, sound):
    preset = render.PRESETS.get(profile, {})
    size = render.REELS_SIZE if profile == "reels" else story.get("size", [1280, 720])
    fps = preset.get("fps", story.get("fps", 30))
    scale = preset["size"] / size[0] if "size" in preset else preset.get("scale", 1.0)
    dimensions = tuple(int(axis * scale) // 2 * 2 for axis in size)
    frames = round(story.get("duration", 10) * fps)
    probe = subprocess.check_output(["ffprobe", "-v", "error", "-count_frames", "-show_entries",
                                     "stream=codec_type,codec_name,width,height,avg_frame_rate,nb_read_frames",
                                     "-of", "json", str(target)])
    check_streams(json.loads(probe)["streams"], dimensions, fps, frames, sound)
    subprocess.run(["ffmpeg", "-v", "error", "-xerror", "-i", str(target), "-f", "null", "-"], check=True)


def check_adapter(adapter, gpu):
    name = (adapter or "").lower()
    if gpu:
        hardware = ("nvidia", "geforce", "radeon", "amd", "intel")
        software = ("swiftshader", "llvmpipe", "software", "basic render", "warp")
        if not any(k in name for k in hardware) or any(k in name for k in software):
            raise RuntimeError(f"No hardware WebGL evidence: {adapter}")
    elif "swiftshader" not in name:
        raise RuntimeError(f"Expected SwiftShader: {adapter}")


def local_page(render, chrome):
    from playwright.sync_api import sync_playwright

    @contextmanager
    def open_shot(path, story, scale, gpu, allow_missing=False):
        errors = []

        def respond(route):
            request = route.request
            url = urlsplit(request.url)
            if (request.method not in ("GET", "HEAD") or f"{url.scheme}://{url.netloc}" != ORIGIN):
                errors.append("Unexpected request outside the local shot")
                return route.abort()
            file = asset(url.path, path.parent, render.ROOT)
            if file is None:  # The engine probes for optional textures with HEAD.
                return route.fulfill(status=404, body="")
            return route.fulfill(path=file, content_type="text/javascript" if file.suffix == ".js" else None)

        # Respond from disk. No listening socket or Windows accept queue.
        width, height = story.get("size", [1280, 720])
        with sync_playwright() as pw:
            with pw.chromium.launch(executable_path=chrome, chromium_sandbox=True,
                                    args=render.launch_args(gpu)) as browser:
                page = browser.new_page(viewport={"width": int(width * scale) // 2 * 2,
                                                  "height": int(height * scale) // 2 * 2},
                                        service_workers="block")
                page.on("pageerror", lambda exc: errors.append(str(exc)))
                page.route("**/*", respond)
                page.goto(f"{ORIGIN}/core/engine/index.html?project=/project/{quote(quote(path.name))}&res={scale}")
                page.wait_for_function("window.__ready === true || window.__error", timeout=120000)
                problem = page.evaluate("window.__error || (window.__missing || []).join(', ')")
                if problem or errors:
                    raise RuntimeError(f"Cannot load scene: {problem or errors}")
                if scale != 1:
                    page.add_style_tag(content=f"#stage{{transform:scale({scale});transform-origin:0 0}}")
                adapter = page.evaluate("""() => {
                    const gl = document.querySelector('#c').getContext('webgl2');
                    const ext = gl.getExtension('WEBGL_debug_renderer_info');
                    return ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
                }""")
                print(json.dumps({"chrome": browser.version, "webgl": adapter}), flush=True)
                check_adapter(adapter, gpu)
                yield page
                if errors:
                    raise RuntimeError(str(errors))

    return open_shot


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("story", type=Path)
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--preset", choices=["preview", "720p30", "1080p60", "reels"])
    parser.add_argument("--gpu", action="store_true")
    args = parser.parse_args()
    if args.out.suffix.lower() != ".mp4" or args.out.exists():
        parser.error("Choose a new .mp4 output.")
    path = args.story.resolve(strict=True)
    story = json.loads(path.read_text(encoding="utf-8-sig"))
    sound = check_audio(story, path.parent)
    root = Path(sys.prefix).parent
    for name, digest in SOURCES.items():
        tool = root / "tools" / name
        if hashlib.sha256(tool.read_bytes().replace(b"\r\n", b"\n")).hexdigest() != digest:
            raise ValueError(f"Unrecognized local renderer: {tool}")
    chrome = Path(os.environ.get("CHROME_PATH") or r"C:\Program Files\Google\Chrome\Application\chrome.exe")
    if not chrome.is_file():
        raise FileNotFoundError(f"Set CHROME_PATH to local Chrome, missing: {chrome}")
    sys.path.insert(0, str(root / "tools"))
    import render

    render.render_page = local_page(render, str(chrome))
    args.out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=args.out.parent) as temp:
        target = Path(temp).resolve() / "shot.mp4"
        flags = [str(path), "--out", str(target)]
        if args.preset:
            flags.extend(["--preset", args.preset])
        if args.gpu:
            flags.append("--gpu")
        code = render.main(flags)
        if code:
            return code
        check_movie(target, story, render, args.preset, sound)
        with target.open("rb") as src, args.out.open("xb") as dst:
            shutil.copyfileobj(src, dst)
    print(f"Decoded {args.out}")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, ValueError, RuntimeError, subprocess.CalledProcessError) as error:
        sys.exit(str(error))
