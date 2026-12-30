"""Read-only search of approved Codex pilot transcripts. Python 3.14 on Windows."""
import argparse
from compression import zstd
from contextlib import contextmanager, ExitStack
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
import uuid
from collections import Counter, OrderedDict
from datetime import datetime, timezone
import queue
import threading
import time
from concurrent.futures import Future, ThreadPoolExecutor

HOME = Path.home()
BASE = HOME / ".marrow"
EXE = HOME / ".local/bin/marrow.exe"
SESSIONS = HOME / ".codex/sessions"
IDLE = 30
PARALLEL_BYTES = 32 * 1024**2
REFERENCE_DEADLINE = None


def encrypted(path):
    flags = path.lstat().st_file_attributes
    if flags & 0x400 or not flags & 0x4000:
        raise RuntimeError("EFS required")


def project_scope(base, name):
    config = base / "pilot/projects.json"
    try:
        for path in (base, config.parent, config):
            encrypted(path)
        spec = json.loads(config.read_text(encoding="utf-8-sig"))[name]
        roots = spec["roots"]
        since = datetime.fromisoformat(spec["since"])
        if (since.tzinfo is None or not isinstance(roots, list) or not roots
                or not all(isinstance(r, str) and Path(r).is_absolute()
                           and not any(c in r for c in "\r\n\t") for r in roots)):
            raise ValueError
        return Path(roots[0]), frozenset(roots), since.astimezone(timezone.utc)
    except (OSError, KeyError, ValueError, TypeError):
        raise RuntimeError("Missing or invalid local project approval") from None


def export(path, dest, project, expected_id, roots, labels, terms=None):
    with (zstd.open if path.suffix == ".zst" else open)(path, "rb") as src:
        head = json.loads(src.readline())
        meta = head["payload"]
        sid = meta["id"]
        if (head["type"] != "session_meta" or sid != expected_id
                or meta["cwd"] not in roots or str(uuid.UUID(sid)) != sid):
            return False
        labels[sid] = set()
        target = dest / path.name.removesuffix(".zst")
        with target.open("x", encoding="utf-8") as out:
            encrypted(target)

            number = 0

            def emit(kind, data, stamp):
                nonlocal number
                number += 1
                if terms is not None and data.get("role") == "assistant":
                    add_answer(terms, sid, number, data["content"])
                print(json.dumps(dict(timestamp=stamp, type=kind, payload=data),
                                 ensure_ascii=False, separators=(",", ":")), file=out)

            emit("session_meta", dict(id=sid, cwd=str(project), source="cli"), head["timestamp"])
            for line in src:
                if b'"response_item"' not in line or not (
                        b'"message"' in line or b'"function_call"' in line or b'"custom_tool_call"' in line):
                    continue
                try:
                    row = json.loads(line)
                except json.JSONDecodeError:
                    if not line.endswith(b"\n"):
                        break  # Writer has not finished this record.
                    raise
                msg = row["payload"]
                if row["type"] == "response_item" and msg.get("type") in ("function_call", "custom_tool_call"):
                    label = command_family(msg)
                    if label:
                        labels[sid].add(label)
                    continue
                role = msg.get("role")
                if (row["type"] != "response_item" or msg.get("type") != "message"
                        or role not in ("user", "assistant")):
                    continue
                kind = "input_text" if role == "user" else "output_text"
                parts = [dict(type=kind, text=x["text"]) for x in msg["content"]
                         if x.get("type") == kind and not x["text"].lstrip().startswith(
                             ("# AGENTS.md", "<environment_context>", "<permissions instructions>"))]
                if parts:
                    emit("response_item", dict(type="message", role=role, content=parts), row["timestamp"])
        return True


def inventory(folder, roots, approved, forgotten, known, since):
    """Read only headers for new candidates. Never follow Windows reparse points."""
    found = {}
    if folder.lstat().st_file_attributes & 0x400 or folder.parent.lstat().st_file_attributes & 0x400:
        raise RuntimeError("Unexpected session root")
    for parent, directories, files in os.walk(folder):
        current = Path(parent)
        directories[:] = sorted(d for d in directories if d.isdecimal()
                                 and not (current / d).lstat().st_file_attributes & 0x400)
        for name in sorted(files):
            if not name.startswith("rollout-") or not name.endswith((".jsonl", ".jsonl.zst")):
                continue
            p = current / name
            try:
                # Historical transcripts outside the pilot cannot become eligible by moving.
                if name[8:18] < since.date().isoformat() and not any(
                        part in approved for part in re.findall(r"[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}", name)):
                    continue
                info = p.lstat()
                if info.st_file_attributes & 0x400 or not info.st_size:
                    continue
                stamp = (info.st_ino, info.st_size, info.st_mtime_ns)
                if p in known and known[p][0] == stamp:
                    sid = known[p][1]
                else:
                    with (zstd.open if p.suffix == ".zst" else open)(p, "rb") as stream:
                        header = json.loads(stream.readline())
                    meta = header["payload"]
                    sid = meta["id"]
                    if (header["type"] != "session_meta" or meta["cwd"] not in roots
                            or str(uuid.UUID(sid)) != sid or sid not in name):
                        continue
                    if sid not in approved and datetime.fromisoformat(header["timestamp"]) < since:
                        continue
                if sid not in forgotten:
                    found[p] = (stamp, sid)
            except (FileNotFoundError, ValueError, KeyError, TypeError, zstd.ZstdError):
                continue
    return found


@contextmanager
def storage(base):
    encrypted(base)
    with tempfile.TemporaryDirectory(dir=base, prefix="search-") as directory:
        root = Path(directory)
        encrypted(root)
        dest = root / "sessions"
        dest.mkdir()
        encrypted(dest)
        (root / "roots").write_text(f"pilot\tcodex\t{dest}\n", encoding="utf8")
        (root / "remove-deleted").write_text("yes\n")
        env = dict(os.environ, MARROW_HOME=str(root))

        def run(*args, payload=None):
            timeout = 60 if REFERENCE_DEADLINE is None else REFERENCE_DEADLINE - time.monotonic()
            if timeout <= 0:
                raise TimeoutError("Reference budget exhausted")
            result = subprocess.run([EXE, *args], input=payload, env=env, capture_output=True, timeout=timeout)
            if result.returncode:
                raise RuntimeError("Marrow failed in isolated search")
            return result.stdout

        run.labels = {}
        run.terms = ({}, [])
        run.ids = set()
        yield dest, run


def verify(dest, run, project, expected):
    run("index")
    files = [json.loads(line) for line in run("files").splitlines()]
    if (len(files) != len(expected) or {f["session"] for f in files} != expected
            or any(Path(f["folder"]) != project or Path(f["path"]).parent != dest for f in files)):
        raise RuntimeError("Unexpected search scope")
    for p in dest.parent.rglob("*"):
        if p.is_file() and p.stat().st_size:
            encrypted(p)


def first_open(path):
    # Overlap the first EFS open with export without reading any content.
    with path.open("rb"):
        pass


def export_partition(script, jobs, dest, project, roots, seed):
    # Interpreter.call requires a function without module globals. Load only this
    # adapter and send back command labels and numeric postings, never text.
    import runpy
    if hash("marrow") != seed:
        raise RuntimeError("Incompatible token fingerprints")
    api = runpy.run_path(script)
    labels = {}
    terms = api["export_files"](jobs, dest, project, roots, labels, opens=4, initial=True)
    return labels, terms


def export_new(current, known, dest, project, roots, labels):
    paths = sorted((p for p in current if p not in known),
                   key=lambda p: p.name.removesuffix(".zst").casefold())
    if known or len(paths) < 64 or sum(current[p][0][1] for p in paths) < PARALLEL_BYTES:
        jobs = [(p, current[p][1]) for p in paths]
        return export_files(jobs, dest, project, roots, labels, opens=8, initial=not known)

    from concurrent import interpreters
    workers = 6
    weights = [500_000 + current[p][0][1] * (5 if p.suffix == ".zst" else 1) for p in paths]
    total = sum(weights)
    groups = [[] for _ in range(workers)]
    done = 0
    for p, weight in zip(paths, weights):
        groups[done * workers // total].append((p, current[p][1]))
        done += weight

    def process(jobs):
        worker = interpreters.create()
        try:
            return worker.call(export_partition, str(Path(__file__).resolve()), jobs,
                               dest, project, roots, hash("marrow"))
        finally:
            worker.close()

    # map preserves input order. Rebase local window numbers before scoring.
    entries, windows = {}, []
    with ThreadPoolExecutor(max_workers=workers) as pool:
        for commands, (tokens, spans) in pool.map(process, filter(bool, groups)):
            labels.update(commands)
            offset = len(windows)
            windows.extend(spans)
            for token, positions in tokens.items():
                entries.setdefault(token, []).extend(pos + offset for pos in positions)
    return entries, windows


def export_files(jobs, dest, project, roots, labels, *, opens, initial):
    terms = ({}, []) if initial else None

    def completed():
        for path, sid in jobs:
            if not export(path, dest, project, sid, roots, labels, terms):
                raise RuntimeError("Session changed during export")
            yield dest / path.name.removesuffix(".zst")

    with ThreadPoolExecutor(max_workers=opens) as pool:
        for _ in pool.map(first_open, completed(), buffersize=16):
            pass
    return terms


def finished_transcript(path):
    # A growing conversation would invalidate the entire search during refresh.
    # Compressed archives still pass the ordinary identity and freshness checks.
    if path.suffix == ".zst":
        return True
    try:
        with path.open("rb") as stream:
            stream.seek(max(0, stream.seek(0, 2) - 65536))
            last = json.loads(stream.read().rstrip().splitlines()[-1])
        return last["type"] == "event_msg" and last["payload"]["type"] == "task_complete"
    except (OSError, ValueError, KeyError, TypeError, IndexError):
        return False


@contextmanager
def live(base, folder, name, finished_only=False):
    scope = project_scope(base, name)
    project, roots, since = scope
    known = {}
    last_approved = None
    with ExitStack() as stack:
        def refresh():
            nonlocal known, dest, run, last_approved
            if project_scope(base, name) != scope:
                raise RuntimeError("Project approval changed, restart search")
            allowed = base / "pilot/allowed"
            encrypted(allowed)
            approved = set(allowed.read_text(encoding="utf-8-sig").splitlines())
            forgotten = base / "forgotten"
            try:
                encrypted(forgotten)
                denied = set(forgotten.read_text(encoding="utf-8-sig").splitlines())
            except FileNotFoundError:
                denied = set()
            valid = known if last_approved == approved else {}
            current = inventory(folder, roots, approved, denied, valid, since)
            if finished_only:
                current = {p: entry for p, entry in current.items()
                           if valid.get(p) == entry or finished_transcript(p)}
            last_approved = approved
            ids = {v[1] for v in current.values()}
            if len(ids) != len(current):
                raise RuntimeError("Duplicate session identity")
            reset = run is None or not known.keys() <= current.keys()
            # A rewrite, reattribution or deletion invalidates the entire index.
            if not reset:
                for p, (stamp, sid) in current.items():
                    if p not in known or stamp == known[p][0]:
                        continue
                    if sid != known[p][1]:
                        reset = True
                        break
                    with tempfile.TemporaryDirectory(dir=dest.parent) as temp:
                        staging = Path(temp)
                        encrypted(staging)
                        if not export(p, staging, project, sid, roots, run.labels):
                            raise RuntimeError("Session changed during refresh")
                        target = dest / p.name.removesuffix(".zst")
                        old = target.read_bytes()
                        new = (staging / target.name).read_bytes()
                        if not new.startswith(old):
                            reset = True
                            break
                        if len(new) > len(old):
                            with target.open("ab") as out:
                                out.write(new[len(old):])
            if reset:
                stack.close()
                dest, run = stack.enter_context(storage(base))
                known = {}
            if current != known:
                terms = export_new(current, known, dest, project, roots, run.labels)
                verify(dest, run, project, ids)
                run.terms = terms if terms is not None else answer_terms(dest)
                run.ids = ids
                known = current
            return run, len(ids)
        dest = run = None
        yield refresh, roots


def words(s):
    return set(re.findall(r"\w+", s.casefold().replace("_", " ")))


def native_batch(run, requests):
    if not requests:
        return []
    if len(requests) > 200 or any(not req or req[0] not in ("--json", "show") for req in requests):
        raise ValueError("Invalid Marrow batch")
    payload = b"".join(
        json.dumps({"id": str(i), "args": req}, ensure_ascii=False, separators=(",", ":")).encode() + b"\n"
        for i, req in enumerate(requests)
    )
    if len(payload) > 1_000_000:
        raise ValueError("Marrow batch too large")
    lines = run("batch", payload=payload).splitlines()
    try:
        outputs = []
        for i, (_, line) in enumerate(zip(requests, lines, strict=True)):
            row = json.loads(line)
            if (not isinstance(row, dict) or row.get("id") != str(i)
                    or type(row.get("status")) is not int or row["status"] != 0
                    or row.get("err") != "" or not isinstance(row.get("out"), str)):
                raise ValueError
            outputs.append(row["out"].encode())
        return outputs
    except ValueError:
        raise RuntimeError("Invalid Marrow batch response") from None


def search(run, query):
    tokens = sorted(t for t in words(query) if len(t) >= 2 and t not in {"with", "and", "the", "und"})
    if not tokens or len(tokens) > 24:
        raise ValueError("Provide 1 to 24 search terms of at least two characters")
    wanted = set(tokens)
    # Anchor options before query data. Avoid interpreting a query as a CLI command.
    prefix = ("--json", "--limit", "50")
    rows = json.loads(run(*prefix, *tokens))
    hits = [wanted & words(p["text"]) for row in rows if len(tokens) > 2 for p in row["passages"]]
    if len(tokens) > 2 and not any(wanted <= hit for hit in hits):
        rare = sorted(tokens, key=lambda t: sum(t in hit for hit in hits))
        ordered = list(dict.fromkeys(t for t in re.findall(r"[^\W_]+", query.casefold()) if t in wanted))
        pairs = dict.fromkeys([tuple(rare[:2]), tuple(ordered[-2:]), (ordered[0], ordered[2])])
        for extra in native_batch(run, [(*prefix, *pair) for pair in pairs]):
            rows.extend(json.loads(extra))
    candidates = {}
    # Later copies always select the same span and lose the first-source tie.
    seen_text = set()
    for row in rows:
        for passage in row["passages"]:
            raw = passage["text"]
            if raw in seen_text:
                continue
            seen_text.add(raw)
            text, matched = "", set()
            for i in range(0, len(raw), 1200):
                span = raw[i:i+1600]
                overlap = wanted & words(span)
                if len(overlap) > len(matched):
                    text, matched = span, overlap
                    if matched == wanted:
                        break
            if not matched:
                continue
            key = " ".join(text.casefold().split())
            score = (len(matched), query.casefold() in key)
            candidates.setdefault(key, (score, dict(session=row["session"], line=passage["line"],
                                                    matched=sorted(matched), text=text)))
    ranked = sorted(candidates.values(), key=lambda x: x[0], reverse=True)
    distinct, repeats = [], []
    seen = set()
    for score, hit in ranked:
        signature = tuple(hit["matched"])
        (repeats if signature in seen else distinct).append((score, hit))
        seen.add(signature)
    ranked = sorted(distinct + repeats, key=lambda x: x[0], reverse=True)
    return [hit for _, hit in ranked[:5]]


# Fixed command families only. Never return command text, arguments, or tool output.
COMMANDS = ("blood check", "blood test", "blood lint", "blood build", "git status",
            "git diff", "git log", "git show", "node", "python", "pytest", "npm test",
            "rg", "Get-Content", "Get-ChildItem", "Select-String")
WRAPPED = re.compile(r"""^\s*(?:(?:const|let|var) \w+\s*=\s*)?await tools\.exec_command\(\{\s*["']?cmd["']?\s*:\s*["'`]([^"'\n`]+)""")


def command_family(message):
    if message.get("type") == "function_call" and message.get("name") == "exec_command":
        try:
            data = json.loads(message.get("arguments", ""))
        except (ValueError, TypeError):
            return None
        cmd = data.get("cmd") if isinstance(data, dict) else None
    elif message.get("type") == "custom_tool_call" and message.get("name") == "exec":
        match = WRAPPED.match(message.get("input") or "")
        cmd = match[1] if match else None
    else:
        return None
    if isinstance(cmd, str):
        for label in COMMANDS:
            if re.match(re.escape(label) + r"(?=\s|$)", cmd.strip(), re.I):
                return label


ALIASES = """
abfrage abfragen abfragesprache abfragemodul suche suchausdruck query search
test tests getestet prüfung geprüft testfälle verification tested
bestanden erfolgreich passed success
fehler fehlerhaft fehlten failed failure findings error
linter lint
werkzeuge werkzeug tools tool
kanäle channels kanal channel
absturz stürzte crash crashed abstürze
initialisierung initialisieren startup initialization
ausgabe videoausgabe export exportiert exportieren output
materialexport export
revision commit revisionsstand commitid
original ursprüngliche ursprünglichen ursprünglich originalen
memory ram arbeitsspeicher speicherverbrauch speicherbedarf prozessbaum
ursache cause causes grund absturzursache fehlerursache because weil
abhängigkeiten abhängigkeit dependencies dependency
kommentare kommentaren kommentar comments comment
entfernen entfernt remove removed removing
bereiche bereichen areas coverage abgedeckt covered
empfehlung empfehlen empfohlen recommendation wahl choice
negieren negation not
operatoren operators
auswertung evaluation
schließen schliessen close shutdown closing
papierkorb recycle bin
verschiebung verschieben move moving
diagramm diagrammgröße chart
größe ändern resize resizing
erhalten preserving preserve preserved
implementierung implementation
modellgewichte gewichte weights model
laufzeit runtime
entpackt dekomprimiert decompression decompressed
prüfen check checked
datei dateien files file
abhängigkeiten packages
protokoll log
unterschiede diff
inhalt content
""".strip().splitlines()
STOP = set("""nach werden wer wie mit was vom welche welcher welchen welches waren wurde wurden bei sich
dem den die der des das und im ein eine einer für von vor auf beim ohne warum trotz
ab am zu zur wird wo wir aus als hatte mussten musste es war lief nutzt nutzen einem
the how are in on which when what is did to with and from for of an a do does all much need""".split())


NUMBERS = [set(row.split()) for row in (
    "0 zero null", "1 one eins", "2 two zwei", "3 three drei", "4 four vier",
    "5 five fünf", "6 six sechs", "7 seven sieben", "8 eight acht", "9 nine neun",
    "10 ten zehn", "11 eleven elf", "12 twelve zwölf")]


def evidence_words(text):
    tokens = words(text)
    if re.search(r"(?i)\b[0-9]+(?:[.,]\d+)?\s*(?:[kmgt]i?b|bytes?)\b", text):
        tokens.add("memory")
    if re.search(r"(?i)\b(?=[a-f]*\d)(?=\d*[a-f])[a-f0-9]{7,40}\b", text):
        tokens.add("revision")
    return tokens


def concepts(query):
    result = []
    tokens = words(query)
    if tokens & {"warum", "why", "weshalb"}:
        tokens.add("ursache")
    for token in sorted(tokens - STOP):
        if len(token) < 2 and not token.isdecimal():
            continue
        choices = {token}
        if not re.search(rf"(?i)\b{re.escape(token)}\.\w", query):
            for group in NUMBERS:
                if token in group:
                    choices.update(group)
        for row in ALIASES:
            if token in row.split():
                choices.update(row.split())
        if choices not in result:
            result.append(choices)
    return result


def memory_lines(path, roots, ids):
    """Only tagged facts with a validated project and live provenance. Expose offsets only."""
    if (not path.is_file() or path.lstat().st_file_attributes & 0x400
            or path.parent.lstat().st_file_attributes & 0x400):
        return []
    entries, tasks = [], {}
    scoped = False
    task = None
    for n, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        if line.startswith("# Task Group:"):
            tasks, scoped, task = {}, False, None
        elif line.startswith("applies_to: cwd="):
            scoped = line.split("cwd=", 1)[1].split(";")[0] in roots
        elif scoped and (match := re.match(r"## Task (\d+):", line)):
            task = match[1]
            tasks[task] = []
        elif scoped and task and line.startswith("- rollout_summaries/"):
            match = re.search(r"\(cwd=(.*?), rollout_path=.*?thread_id=([0-9a-f-]{36})\)", line)
            if match and match[1].removeprefix("\\\\?\\") in roots and match[2] in ids:
                tasks[task].append(match[2])
            else:
                tasks[task].append(None)
        elif scoped and line.startswith("- ") and (match := re.search(r"\[Task (\d+)\]$", line)):
            refs = tasks.get(match[1], [])
            if refs and None not in refs:
                entries.append((n, refs, words(line)))
    return entries


def add_answer(terms, sid, number, parts):
    # Keep only numeric fingerprints. Marrow supplies masked excerpts.
    entries, windows = terms
    text = " ".join(x["text"] for x in parts)
    for offset in range(0, len(text), 1050):
        index = len(windows)
        windows.append((sid, number))
        for token in evidence_words(text[offset:offset+1500]):
            entries.setdefault(hash(token), []).append(index)


def answer_terms(dest):
    # Incremental updates can insert an earlier filename, so restore stable order.
    terms = ({}, [])
    for p in sorted(dest.glob("*.jsonl")):
        with p.open(encoding="utf8") as src:
            sid = json.loads(next(src))["payload"]["id"]
            for line, raw in enumerate(src, 2):
                msg = json.loads(raw)["payload"]
                if msg["role"] == "assistant":
                    add_answer(terms, sid, line, msg["content"])
    return terms


def batch_reader(run):
    pending = {}
    lock = threading.Lock()

    def read(keys):
        missing = {}
        futures = []
        with lock:
            for key in keys:
                if key not in pending:
                    missing[key] = pending[key] = Future()
                futures.append(pending[key])
        # Fulfil our own requests before waiting for any concurrent reader.
        if missing:
            try:
                results = native_batch(run, [("show", sid, str(line), "--around", "0")
                                             for sid, line in missing])
            except BaseException as exc:
                for future in missing.values():
                    future.set_exception(exc)
                raise
            for future, result in zip(missing.values(), results, strict=True):
                future.set_result(result)
        return [future.result() for future in futures]

    return read


def enrich(run, query, hits, notes, read=None):
    groups = concepts(query)
    if not groups:
        return hits, [], []

    def coverage(tokens):
        return sum(not group.isdisjoint(tokens) for group in groups)

    pointers = sorted([(coverage(tokens), n, sid) for n, refs, tokens in notes
                       for sid in refs if coverage(tokens) >= min(2, len(groups))], reverse=True)[:3]
    hints = [dict(source="MEMORY.md", line=n, session=sid) for _, n, sid in pointers]
    favored = {sid for _, _, sid in pointers}
    query_words = words(query)
    labels = []
    for sid, commands in run.labels.items():
        for label in sorted(commands):
            # A common verb alone ("test") cannot imply a particular tool.
            tokens = words(label)
            if tokens <= query_words or (len(tokens) > 1 and coverage(tokens) >= len(tokens)):
                labels.append(dict(source="tool", command=label, session=sid))
    postings, windows = run.terms or ({}, [])
    scores = Counter()
    for group in groups:
        scores.update({i for token in group for i in postings.get(hash(token), ())})
    ranks = {}
    for i in sorted(scores):
        score = scores[i]
        key = windows[i]
        ranks[key] = max(ranks.get(key, 0), score)
    # For revision questions a later status update in the same transcript
    # supersedes earlier equally relevant snapshots. Never compare line
    # numbers across transcripts.
    if any("revision" in group for group in groups):
        ranks = dict(sorted(ranks.items(), key=lambda item: (item[0][0], -item[0][1])))
    keys = sorted(ranks, key=lambda k: (ranks[k], k[0] in favored), reverse=True)
    candidates = []
    read = read or batch_reader(run)
    selected = keys[:5]
    for (sid, line), raw in zip(selected, read(selected), strict=True):
        output = raw.decode("utf8", "replace")
        marker = re.search(rf"(?m)^\s*{line} agent: ", output)
        if not marker:
            continue
        body = output[marker.end():].strip()
        spans = (body[i:i+1600] for i in range(0, len(body), 1050))
        text = max(spans, key=lambda s: coverage(evidence_words(s)), default="")
        if coverage(evidence_words(text)):
            candidates.append(dict(session=sid, line=line, text=text,
                                   matched=sorted(words(text) & query_words)))
    ranked = {}
    for hit in candidates + hits:
        tokens = evidence_words(hit["text"])
        rank = (coverage(tokens), hit["session"] in favored, len(hit["matched"]))
        key = hit["session"], hit["line"]
        if key not in ranked or ranked[key][0] < rank:
            ranked[key] = (rank, hit)
    combined = [dict(x) for _, x in sorted(ranked.values(), key=lambda x: x[0], reverse=True)[:5]]
    for hit in combined:
        hit["memory_lines"] = [ref["line"] for ref in hints if ref["session"] == hit["session"]]
        hit["tool_labels"] = [ref["command"] for ref in labels if ref["session"] == hit["session"]]
    return combined, hints, labels[:5]


def channel(project):
    thread = os.environ.get("CODEX_THREAD_ID")
    if not thread:
        return None
    key = hashlib.sha256(Path(__file__).read_bytes())
    key.update(json.dumps([thread, project, str(HOME)]).encode())
    return BASE / ("worker-" + key.hexdigest() + ".tmp")


def address(nonce):
    return r"\\.\pipe\agenthub-marrow-" + nonce.hex()


def serve(args, path):
    from multiprocessing.connection import Listener
    encrypted(BASE)
    try:
        fd = os.open(path, os.O_CREAT | os.O_EXCL | os.O_RDWR | os.O_BINARY | os.O_TEMPORARY)
    except FileExistsError:
        return
    with os.fdopen(fd, "wb", buffering=0) as lease:
        encrypted(path)
        nonce, secret = os.urandom(16), os.urandom(32)
        with Listener(address(nonce), family="AF_PIPE", authkey=secret) as listener:
            lease.write(nonce + secret)
            stopped = threading.Event()
            pending = queue.Queue(maxsize=8)

            def accept():
                while True:
                    try:
                        connection = listener.accept()
                    except (EOFError, OSError, AuthenticationError):
                        if stopped.is_set():
                            return
                        continue
                    pending.put(connection)

            def requests():
                while True:
                    try:
                        conn = pending.get(timeout=IDLE)
                    except queue.Empty:
                        return
                    with conn:
                        if not conn.poll(2):
                            continue
                        batch = json.loads(conn.recv_bytes(65536))
                        if not isinstance(batch, list) or not batch or not all(isinstance(q, str) for q in batch):
                            return
                        yield batch, conn

            from multiprocessing import AuthenticationError
            threading.Thread(target=accept, daemon=True).start()
            try:
                for conn, output in process(args, requests()):
                    conn.send_bytes(output.encode("utf8"))
            finally:
                stopped.set()


def shared(args, path):
    from multiprocessing.connection import Client
    import sys
    import time
    encrypted(BASE)
    payload = json.dumps(args.queries).encode()
    if len(payload) > 65536:
        raise ValueError("Query batch too large")
    launched = False
    for _ in range(100):
        try:
            if path.lstat().st_file_attributes & 0x400:
                raise RuntimeError("Unsafe worker file")
            encrypted(path)
            # Share deletion with the owner, but only the owner marks the file
            # for deletion. O_TEMPORARY on a reader blocks subsequent opens.
            import _winapi
            import msvcrt
            handle = _winapi.CreateFile(str(path), _winapi.GENERIC_READ, 7, 0,
                                         _winapi.OPEN_EXISTING, 0, 0)
            with os.fdopen(msvcrt.open_osfhandle(handle, os.O_RDONLY | os.O_BINARY), "rb") as lease:
                key = lease.read(49)
            if len(key) == 48:
                with Client(address(key[:16]), family="AF_PIPE", authkey=key[16:]) as conn:
                    conn.send_bytes(payload)
                    if not conn.poll(120):
                        raise RuntimeError("Timed out waiting for the local search")
                    return conn.recv_bytes().decode("utf8")
        except (FileNotFoundError, EOFError, BrokenPipeError):
            if not launched:
                subprocess.Popen([sys.executable, "-I", "-B", str(Path(__file__).resolve()),
                                  args.project, "--serve"], stdin=subprocess.DEVNULL,
                                 stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                                 creationflags=subprocess.CREATE_NO_WINDOW)
                launched = True
        time.sleep(0.05)
    raise RuntimeError("Could not start the local search worker. Use --once for an isolated call.")


def main():
    global REFERENCE_DEADLINE
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--serve", action="store_true", help=argparse.SUPPRESS)
    mode.add_argument("--once", action="store_true", help="Exit and discard the view after this call")
    mode.add_argument("--interactive", action="store_true", help="Read JSON query arrays on stdin")
    parser.add_argument("--reference-root", help="Return only source pointers for an exact approved working directory")
    parser.add_argument("--reference-budget-ms", type=int)
    parser.add_argument("project", help="Approved alias in the local projects.json")
    parser.add_argument("queries", nargs="*", help="Quote each query separately")
    args = parser.parse_args()
    if hashlib.sha256(EXE.read_bytes()).hexdigest() != (
            "08e2a92aa42e2e40bd56668383486534f76475948783da0256f92bc3ce1b46d7"):
        raise RuntimeError("Verify Marrow executable before changing the pin")
    if not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9_.-]{0,63}", args.project):
        parser.error("Invalid project alias")
    if args.reference_root is not None and (not args.interactive or args.queries):
        parser.error("Reference mode requires interactive stdin")
    if args.reference_budget_ms is not None:
        if not args.reference_root or not 1 <= args.reference_budget_ms <= 60000:
            parser.error("Invalid reference budget")
        REFERENCE_DEADLINE = time.monotonic() + args.reference_budget_ms / 1000
    project_scope(BASE, args.project)
    path = channel(args.project)
    if args.serve:
        if path is None:
            parser.error("Worker requires a Codex thread")
        return serve(args, path)
    if not args.queries and not args.interactive:
        parser.error("Provide queries or --interactive")
    if path and not args.interactive and not args.once:
        print(shared(args, path), flush=True)
        return
    for _, output in process(args, ((q, None) for q in batches(args))):
        print(output, flush=True)


def process(args, requests):
    with live(BASE, SESSIONS, args.project, getattr(args, "reference_root", None) is not None) as (refresh, roots):
        # Only masked results, within this short-lived project view. Never persist queries.
        cache = OrderedDict()
        previous = None
        for queries, conn in requests:
            root = getattr(args, "reference_root", None)
            if root is not None and root not in roots:
                raise RuntimeError("Reference root was not approved")
            if root is not None:
                # Hook prompts can include a long response format after the question.
                queries = [" ".join(list(dict.fromkeys(
                    t for t in re.findall(r"[^\W_]+", q.casefold())
                    if len(t) >= 2 and t not in {"with", "and", "the", "und"}
                ))[:24]) for q in queries]
            run, count = refresh()
            memory = HOME / ".codex/memories/MEMORY.md"
            version = run.terms
            notes = memory_lines(memory, roots, run.ids)
            if previous is None or previous[0] is not version or previous[1] != notes:
                cache.clear()
            previous = (version, notes)

            read = batch_reader(run)

            def resolve(q):
                key = hashlib.sha256(q.encode()).digest()
                if key in cache:
                    return key, cache[key]
                hits = search(run, q) if count else []
                return key, (hits, enrich(run, q, hits, notes, read))

            with ThreadPoolExecutor(max_workers=14) as pool:
                resolved = list(pool.map(resolve, queries))
            del read
            for key, value in resolved:
                cache[key] = value
                cache.move_to_end(key)
                if len(cache) > 32:
                    cache.popitem(last=False)
            results, extra = zip(*(value for _, value in resolved))
            # Never emit stale hits after a source disappears or is revoked mid-query.
            if (refresh() != (run, count) or notes != memory_lines(memory, roots, run.ids)
                    or version is not run.terms):
                raise RuntimeError("Search scope changed, retry the batch")
            combined, references, tools = zip(*extra)
            if root is not None:
                if root not in project_scope(BASE, args.project)[1]:
                    raise RuntimeError("Reference root approval changed")
                yield conn, json.dumps([[dict(session=x["session"], line=x["line"]) for x in group]
                                        for group in combined])
                continue
            yield conn, json.dumps(dict(transcripts=count, results=results, combined=combined,
                                  memory=references, tools=tools, source_counts=dict(
                                      memory=len(notes), tool_sessions=sum(bool(x) for x in run.labels.values()))))


def batches(args):
    if args.queries:
        yield args.queries
    if not args.interactive:
        return
    lines = queue.Queue(maxsize=1)
    # Reading ahead on a Windows pipe blocks interpreter creation until the next input or EOF.
    ready = threading.Event()

    def read_lines():
        with os.fdopen(os.dup(0), "rb", buffering=0) as source:
            while True:
                ready.wait()
                ready.clear()
                data = source.readline(65537)
                lines.put(data)
                if not data:
                    return

    threading.Thread(target=read_lines, daemon=True).start()
    while True:
        try:
            ready.set()
            raw = lines.get(timeout=IDLE)
        except queue.Empty:
            return
        if not raw:
            return
        if len(raw) > 65536:
            raise ValueError("Query batch too large")
        batch = json.loads(raw)
        if not isinstance(batch, list) or not batch or not all(isinstance(q, str) for q in batch):
            raise ValueError("Expected a JSON array of queries")
        yield batch


if __name__ == "__main__":
    main()
