"""Release-only GitHub Delivery vendor sync. Never execute downloaded code."""
import argparse
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import stat
import subprocess
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
TARGET = "skills/github-delivery"
REGISTRY = "upstream-managed-releases.json"
REPO = "Wibias/github-delivery"
MINIMUM = "1.10.2"
BASELINE = "cf50a0cb810f9c583830372a22618412533345d4"
MAX_BYTES = 128 * 1024 * 1024

def require(condition, message):
    if not condition:
        raise ValueError(message)

def git(*args, binary=False):
    return subprocess.check_output(["git", "-C", str(ROOT), *args], text=not binary)

def gh(*args):
    return subprocess.check_output(["gh", *args], text=True)

def sha(data):
    return hashlib.sha256(data).hexdigest()

def version(value):
    require(isinstance(value, str) and re.fullmatch(r"(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)", value), "invalid stable version")
    return tuple(map(int, value.split(".")))

def load_registry():
    registry = json.loads((ROOT / REGISTRY).read_text(encoding="utf-8"))
    require(registry["schemaVersion"] == 1, "invalid managed release registry schema")
    entry = registry["managedReleases"]["github-delivery"]
    require(entry["repository"] == REPO and entry["target"] == TARGET
            and entry["minimumVersion"] == MINIMUM, "unexpected release ownership")
    return registry, entry

def archive_files(archive, external_manifest, expected_version):
    """Check every member and manifest digest before returning any payload."""
    manifest = json.loads(external_manifest)
    require(manifest["schemaVersion"] == 1 and manifest["kind"] == "github-delivery/distribution-manifest"
            and manifest["name"] == "github-delivery" and manifest["version"] == expected_version
            and re.fullmatch(r"[0-9a-f]{40}", manifest["sourceCommit"]), "invalid release manifest identity")
    expected = {}
    folded = set()
    for entry in manifest["files"]:
        name = entry["path"]
        parts = name.split("/")
        require(not any(p in ("", ".", "..") for p in parts)
                and not any(c in name for c in ("\\", ":", "\x00"))
                and name != "manifest.json"
                and name.casefold() not in folded
                and entry["mode"] in ("0644", "0755")
                and type(entry["bytes"]) is int and 0 <= entry["bytes"] <= MAX_BYTES
                and re.fullmatch(r"[0-9a-f]{64}", entry["sha256"]), "unsafe or duplicate manifest entry")
        folded.add(name.casefold())
        expected[name] = entry
    require(len(expected) <= 5000 and sum(e["bytes"] for e in expected.values()) <= MAX_BYTES, "manifest budget exceeded")
    result = {}
    with zipfile.ZipFile(archive) as zipped:
        entries = zipped.infolist()
        require(len(entries) == len(expected) + 1 and sum(e.file_size for e in entries) <= MAX_BYTES, "archive budget or entry count mismatch")
        for info in entries:
            require(info.filename.startswith("github-delivery/") and not info.is_dir(), "unexpected archive member")
            name = info.filename.removeprefix("github-delivery/")
            mode = info.external_attr >> 16
            require(stat.S_IFMT(mode) in (0, stat.S_IFREG) and name not in result, "nonregular or duplicate archive member")
            if name == "manifest.json":
                require(info.file_size == len(external_manifest), "embedded manifest size mismatch")
                data = zipped.read(info)
                require(data == external_manifest, "embedded manifest mismatch")
                result[name] = (data, "0644")
                continue
            require(name in expected, "unlisted archive member")
            entry = expected[name]
            require(info.file_size == entry["bytes"] and stat.S_IMODE(mode) == int(entry["mode"], 8), "member size or mode mismatch")
            data = zipped.read(info)
            require(sha(data) == entry["sha256"], "member hash mismatch: " + name)
            result[name] = (data, entry["mode"])
    require(set(result) == set(expected) | {"manifest.json"}, "archive coverage mismatch")
    return manifest, result

def download(tag, folder):
    v = tag.removeprefix("v")
    version(v)
    archive = folder / ("github-delivery-" + tag + ".zip")
    gh("release", "download", tag, "--repo", REPO, "--dir", str(folder),
       "--pattern", archive.name, "--pattern", "manifest.json", "--pattern", "SHA256SUMS")
    external = (folder / "manifest.json").read_bytes()
    checksums = {}
    for line in (folder / "SHA256SUMS").read_text(encoding="utf-8").splitlines():
        match = re.fullmatch(r"([0-9a-f]{64})  ([A-Za-z0-9._-]+)", line)
        require(match is not None and match[2] not in checksums, "invalid checksums")
        checksums[match[2]] = match[1]
    digest = sha(archive.read_bytes())
    require(checksums.get(archive.name) == digest and checksums.get("manifest.json") == sha(external), "release checksums mismatch")
    manifest, files = archive_files(archive, external, v)
    gh("attestation", "verify", str(archive), "--repo", REPO,
       "--signer-workflow", REPO + "/.github/workflows/release.yml",
       "--source-ref", "refs/tags/" + tag, "--source-digest", manifest["sourceCommit"],
       "--deny-self-hosted-runners")
    return manifest, files, digest

def tracked_files(tree="HEAD"):
    entries = git("ls-tree", "-rz", tree, "--", TARGET, binary=True).split(b"\0")
    result = {}
    for entry in filter(None, entries):
        meta, pathname = entry.split(b"\t", 1)
        mode, kind, oid = meta.decode("ascii").split()
        require(kind == "blob" and mode in ("100644", "100755"), "nonregular tracked member")
        name = pathname.decode("utf-8").removeprefix(TARGET + "/")
        result[name] = (oid, mode[-4:])
    return result

def release_git_files(files):
    return {name: (hashlib.sha1(b"blob " + str(len(data)).encode("ascii") + b"\0" + data).hexdigest(), mode)
            for name, (data, mode) in files.items()}

def verify(entry):
    tree = git("rev-parse", "HEAD:" + TARGET).strip()
    require(tree == entry["tree"], "vendored tree drift; change upstream, not AgentHub")
    if entry["status"] == "bootstrap":
        require(tree == BASELINE and entry["version"] == "1.10.0", "bootstrap snapshot must remain unchanged")
        return
    require(git("rev-parse", "--show-object-format").strip() == "sha1", "unsupported Git object format")
    require(entry["status"] == "release" and version(entry["version"]) >= version(MINIMUM), "invalid release pin")
    with tempfile.TemporaryDirectory() as temp:
        manifest, files, digest = download("v" + entry["version"], Path(temp))
        require(digest == entry["archiveSha256"] and manifest["sourceCommit"] == entry["sourceCommit"], "release identity changed")
        require(tracked_files() == release_git_files(files), "tracked files differ from verified release")

def sync():
    registry, entry = load_registry()
    require(not git("status", "--porcelain", "--untracked-files=all", "--", TARGET, REGISTRY).strip(), "local changes block sync")
    verify(entry)
    release = json.loads(gh("release", "view", "--repo", REPO, "--json", "tagName,isDraft,isPrerelease"))
    tag = release["tagName"]
    require(not release["isDraft"] and not release["isPrerelease"] and tag.startswith("v"), "not a stable release")
    candidate = tag[1:]
    require(version(candidate) >= version(entry["version"]), "release downgrade refused")
    if version(candidate) < version(MINIMUM) or candidate == entry["version"]:
        print("No eligible newer release:", tag)
        return
    with tempfile.TemporaryDirectory() as temp:
        manifest, files, digest = download(tag, Path(temp))
        target = ROOT / TARGET
        require(target.resolve() == target and target.is_dir(), "unexpected vendor root")
        # Refuse untracked/ignored contents and links, including empty linked directories.
        tracked = set(tracked_files())
        actual = set()
        for p in target.rglob("*"):
            require(not p.is_symlink() and not getattr(p, "is_junction", lambda: False)(), "linked vendor member")
            if p.is_file():
                actual.add(p.relative_to(target).as_posix())
            else:
                require(p.is_dir(), "nonregular vendor member")
        require(actual == tracked, "unexpected local vendor files")
        shutil.rmtree(target)
        for name, (data, mode) in files.items():
            p = target / PurePosixPath(name)
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_bytes(data)
            p.chmod(int(mode, 8))
        git("add", "-A", "--", TARGET)
        for mode in ("0644", "0755"):
            names = [TARGET + "/" + name for name, (_, bits) in files.items() if bits == mode]
            for offset in range(0, len(names), 50):
                git("update-index", "--chmod=" + ("+x" if mode == "0755" else "-x"), "--", *names[offset:offset+50])
        # Verify staged bytes, including Git attributes and executable bits, before recording the pin.
        tree = git("write-tree").strip()
        vendored_tree = git("rev-parse", tree + ":" + TARGET).strip()
        require(tracked_files(tree) == release_git_files(files), "Git normalization changed release bytes or modes")
        entry.update(status="release", version=candidate, tree=vendored_tree,
                     sourceCommit=manifest["sourceCommit"], archiveSha256=digest)
        (ROOT / REGISTRY).write_text(json.dumps(registry, indent=2, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
        git("add", "--", REGISTRY)
        print("Staged verified release", tag, digest)
        if os.environ.get("GITHUB_OUTPUT"):
            with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as output:
                print("version=" + candidate, file=output)
                print("changed=true", file=output)

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=("verify", "sync"))
    parser.add_argument("--base", help="PR base SHA for downgrade protection")
    args = parser.parse_args()
    if args.command == "verify":
        entry = load_registry()[1]
        if args.base:
            require(re.fullmatch(r"[0-9a-f]{40}", args.base), "invalid base SHA")
            if not git("ls-tree", args.base, "--", REGISTRY).strip():
                require(entry["status"] == "bootstrap", "initial registry must preserve bootstrap snapshot")
                base = None
            else:
                base = json.loads(git("show", args.base + ":" + REGISTRY))["managedReleases"]["github-delivery"]
            if base:
                require(version(entry["version"]) >= version(base["version"]), "vendor downgrade refused")
                require(base["status"] != "release" or entry["status"] == "release", "bootstrap rollback refused")
                if base["version"] == entry["version"]:
                    require(base == entry, "same-version release pin changed")
        verify(entry)
        print("Verified GitHub Delivery vendor pin")
    else:
        sync()

if __name__ == "__main__":
    main()
