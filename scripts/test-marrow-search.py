"""Run with python scripts/test-marrow-search.py on the configured Windows pilot."""
from pathlib import Path
import json
import runpy
import tempfile
import unittest
import uuid

api = runpy.run_path(str(Path(__file__).with_name("marrow-search.py")))


def approve(base, project):
    pilot = base / "pilot"
    pilot.mkdir(parents=True)
    (pilot / "allowed").write_text("")
    (pilot / "projects.json").write_text(json.dumps({
        "demo": {"roots": [str(project)], "since": "2027-01-01T00:00:00Z"}
    }))


class SearchTest(unittest.TestCase):
    def test_reference_mode_rejects_growing_or_partial_transcripts(self):
        with tempfile.TemporaryDirectory(dir=api["BASE"]) as folder:
            path = Path(folder) / "rollout.jsonl"
            path.write_text('{"type":"event_msg","payload":{"type":"task_complete"}}\n')
            self.assertTrue(api["finished_transcript"](path))
            with path.open("a") as out:
                out.write('{"type":"event_msg","payload":{"type":"task_started"}}\n')
            self.assertFalse(api["finished_transcript"](path))
            with path.open("a") as out:
                out.write('{"type":"event_msg"')
            self.assertFalse(api["finished_transcript"](path))

    def test_requires_explicit_scope(self):
        with tempfile.TemporaryDirectory(dir=api["BASE"]) as folder:
            base = Path(folder)
            with self.assertRaises(RuntimeError):
                api["project_scope"](base, "demo")
            approve(base, base)
            with self.assertRaises(RuntimeError):
                api["project_scope"](base, "other")
            for roots, since in [([], "2027-01-01T00:00:00Z"), (["relative"], "2027-01-01T00:00:00Z"),
                                 ([str(base)], "2027-01-01")]:
                (base / "pilot/projects.json").write_text(json.dumps({"demo": dict(roots=roots, since=since)}))
                with self.assertRaises(RuntimeError):
                    api["project_scope"](base, "demo")

    def test_live(self):
        from compression import zstd
        with tempfile.TemporaryDirectory(dir=api["BASE"]) as folder:
            base = Path(folder)
            project = base / "B"
            approve(base, project)
            sessions = base / "sessions"
            day = sessions / "2027/01/02"
            day.mkdir(parents=True)
            stamp = "2027-01-02T12:00:00Z"

            def message(text, role="user"):
                return json.dumps(dict(type="response_item", timestamp=stamp,
                                       payload=dict(type="message", role=role,
                                                    content=[dict(type="input_text", text=text)]))) + "\n"

            def create(cwd, token, when=stamp, compressed=False):
                sid = str(uuid.uuid4())
                meta = dict(id=sid, cwd=str(cwd), source="cli")
                content = json.dumps(dict(type="session_meta", timestamp=when, payload=meta)) + "\n"
                content += message(token) + message("privatedeveloper", "developer")
                content += json.dumps(dict(type="response_item", timestamp=stamp, payload=dict(
                    type="function_call", name="exec_command",
                    arguments=json.dumps({"cmd": "git diff -- private-path-777"})))) + "\n"
                content += json.dumps(dict(type="response_item", timestamp=stamp, payload=dict(
                    type="function_call_output", output="tool-output-777"))) + "\n"
                path = day / f"rollout-2027-01-02T12-00-00-{sid}.jsonl"
                if compressed:
                    path = path.with_suffix(".jsonl.zst")
                    path.write_bytes(zstd.compress(content.encode()))
                else:
                    path.write_text(content)
                return path, sid

            create(base / "B-private", "privateparent")
            _, historical = create(project, "unapproved", "2026-01-01T00:00:00Z")
            with api["live"](base, sessions, "demo") as (refresh, _):
                self.assertEqual(refresh()[1], 0)
                allowed = base / "pilot/allowed"
                allowed.write_text(historical)
                self.assertEqual(refresh()[1], 1)
                allowed.write_text("")
                self.assertEqual(refresh()[1], 0)
                path, sid = create(project, "publicchild")
                run, count = refresh()
                self.assertEqual(count, 1)
                self.assertTrue(api["search"](run, "publicchild"))
                requests = [("--json", "publicchild"), ("show", sid, "2", "--around", "0"),
                            ("--json", "privatedeveloper"), ("--json", "privateparent")]
                replies = api["native_batch"](run, requests)
                self.assertEqual(replies, [run(*request) for request in requests])
                self.assertIn(b"publicchild", replies[1])
                self.assertFalse(json.loads(replies[2]))
                self.assertFalse(json.loads(replies[3]))
                self.assertEqual(run.labels, {sid: {"git diff"}})
                _, _, labels = api["enrich"](run, "git diff", [], [])
                self.assertEqual(labels, [dict(source="tool", command="git diff", session=sid)])
                for file in base.glob("search-*/sessions/*.jsonl"):
                    self.assertNotIn("777", file.read_text())
                for token in ("privateparent", "privatedeveloper", "unapproved"):
                    self.assertFalse(api["search"](run, token))
                with path.open("a") as out:
                    out.write(message("appendedrecord"))
                self.assertIs(refresh()[0], run)
                self.assertTrue(api["search"](run, "appendedrecord"))
                create(project, "compressedrecord", compressed=True)
                self.assertEqual(refresh(), (run, 2))
                self.assertTrue(api["search"](run, "compressedrecord"))
                path.write_text(path.read_text().replace("publicchild", "editedchild"))
                run, count = refresh()
                self.assertFalse(api["search"](run, "publicchild"))
                self.assertTrue(api["search"](run, "editedchild"))
                path.unlink()
                run, count = refresh()
                self.assertEqual(count, 1)
                self.assertFalse(api["search"](run, "editedchild"))
                _, sid = create(project, "revokedrecord")
                self.assertEqual(refresh()[1], 2)
                (base / "forgotten").write_text(sid)
                run, count = refresh()
                self.assertEqual(count, 1)
                self.assertFalse(api["search"](run, "revokedrecord"))
                replies = api["native_batch"](run, [("--json", "revokedrecord"), ("--json", "editedchild")])
                self.assertEqual([json.loads(reply) for reply in replies], [[], []])
                (base / "pilot/projects.json").write_text("{}")
                with self.assertRaises(RuntimeError):
                    refresh()
            self.assertFalse(list(base.glob("search-*")))

    def test_interactive_parallel_export_with_open_stdin(self):
        import queue
        import subprocess
        import sys
        import threading

        bootstrap = """
import runpy, sys
from pathlib import Path
script, folder = sys.argv[1:]
home = Path(folder)
main = runpy.run_path(script)["main"]
main.__globals__.update(HOME=home, BASE=home / ".marrow", SESSIONS=home / "sessions",
                        PARALLEL_BYTES=0)
sys.argv = [script, "demo", "--interactive"]
main()
"""
        with tempfile.TemporaryDirectory(dir=api["BASE"]) as folder:
            home = Path(folder)
            base = home / ".marrow"
            approve(base, home / ".agents")
            sessions = home / "sessions"
            sessions.mkdir()
            for n in range(65):
                sid = str(uuid.uuid4())
                path = sessions / f"rollout-2027-01-02T12-00-00-{sid}.jsonl"
                rows = [
                    dict(type="session_meta", payload=dict(id=sid, cwd=str(home / ".agents"), source="cli")),
                    dict(type="response_item", payload=dict(type="message", role="assistant", content=[
                        dict(type="output_text", text="revocablecanary" if n == 64 else "other")])),
                ]
                path.write_text("".join(json.dumps(dict(row, timestamp="2027-01-02T12:00:00Z")) + "\n"
                                        for row in rows))

            script = Path(__file__).with_name("marrow-search.py").resolve()
            with subprocess.Popen([sys.executable, "-I", "-B", "-c", bootstrap, str(script), folder],
                                  stdin=subprocess.PIPE, stdout=subprocess.PIPE) as child:
                replies = queue.Queue()

                def receive():
                    for line in child.stdout:
                        replies.put(line)

                reader = threading.Thread(target=receive, daemon=True)
                reader.start()
                try:
                    for count in (65, 64):
                        child.stdin.write(b'["revocablecanary"]\n')
                        child.stdin.flush()
                        try:
                            reply = replies.get(timeout=10)
                        except queue.Empty:
                            self.fail("No reply while interactive stdin remained open")
                        self.assertEqual(json.loads(reply)["transcripts"], count)
                        self.assertEqual(b"revocablecanary" in reply, count == 65)
                        (base / "forgotten").write_text(sid)
                finally:
                    child.stdin.close()
                    try:
                        child.wait(timeout=10)
                    except subprocess.TimeoutExpired:
                        child.kill()
                        child.wait()
                        raise
                    reader.join(timeout=2)
                self.assertEqual(child.returncode, 0)
            self.assertFalse(list(base.glob("search-*")))


    def test_cached_batch_revocation(self):
        import io
        from contextlib import redirect_stdout
        from unittest.mock import patch

        with tempfile.TemporaryDirectory(dir=api["BASE"]) as folder:
            home = Path(folder)
            base = home / ".marrow"
            sessions = home / "sessions"
            sessions.mkdir()
            approve(base, home / ".agents")
            sid = str(uuid.uuid4())
            path = sessions / f"rollout-2027-01-02T12-00-00-{sid}.jsonl"
            def write(token):
                rows = [dict(type="session_meta", payload=dict(id=sid, cwd=str(home / ".agents"), source="cli")),
                        dict(type="response_item", payload=dict(type="message", role="assistant",
                            content=[dict(type="output_text", text="samplekey " + token)]))]
                path.write_text("".join(json.dumps(dict(row, timestamp="2027-01-02T12:00:00Z")) + "\n"
                                        for row in rows))
            def queries(args):
                write("originalcanary")
                yield ["samplekey"]
                yield ["samplekey"]
                write("replacementcanary")
                yield ["samplekey"]
                (base / "forgotten").write_text(sid)
                yield ["samplekey"]
            output = io.StringIO()
            with patch.dict(api["main"].__globals__, HOME=home, BASE=base, SESSIONS=sessions,
                            batches=queries), patch("sys.argv", ["search", "demo", "--interactive"]), redirect_stdout(output):
                api["main"]()
            first, repeated, changed, revoked = output.getvalue().splitlines()
            self.assertIn("originalcanary", first)
            self.assertEqual(first, repeated)
            self.assertNotIn("originalcanary", changed)
            self.assertIn("replacementcanary", changed)
            self.assertNotIn("canary", revoked)
            self.assertEqual(json.loads(revoked)["transcripts"], 0)
            self.assertFalse(list(base.glob("search-*")))

    def test_partitioned_export(self):
        from compression import zstd
        from concurrent import interpreters
        from unittest.mock import patch

        self.enterContext(patch.dict(api["export_new"].__globals__, PARALLEL_BYTES=0))

        with tempfile.TemporaryDirectory(dir=api["BASE"]) as folder:
            base = Path(folder)
            project = base / "approved"
            roots = {str(project)}
            stamp = "2027-01-02T12:00:00Z"
            current = {}
            for i in reversed(range(64)):
                sid = str(uuid.uuid4())
                path = base / f"rollout-2027-01-02T12-{i // 60:02}-{i % 60:02}-{sid}.jsonl"
                rows = [
                    ("session_meta", dict(id=sid, cwd=str(project))),
                    ("response_item", dict(type="function_call_output", output="excluded")),
                    ("response_item", dict(type="function_call", name="exec_command",
                                           arguments=json.dumps({"cmd": "git diff -- excluded"}))),
                    ("response_item", dict(type="message", role="assistant", content=[
                        dict(type="output_text", text=f"shared evidence {i} " * 85)])),
                ]
                raw = "".join(json.dumps(dict(timestamp=stamp, type=k, payload=v)) + "\n"
                              for k, v in rows).encode()
                if i % 2:
                    path = path.with_suffix(".jsonl.zst")
                    raw = zstd.compress(raw)
                path.write_bytes(raw)
                current[path] = ((0, len(raw), 0), sid)

            with api["storage"](base) as (dest, run):
                terms = api["export_new"](current, {}, dest, project, roots, run.labels)
                self.assertEqual(terms, api["answer_terms"](dest))
                self.assertEqual(list(run.labels), [current[p][1] for p in sorted(current)])
                self.assertTrue(all(v == {"git diff"} for v in run.labels.values()))
                for path in dest.iterdir():
                    api["encrypted"](path)
                    self.assertNotIn(b"excluded", path.read_bytes())

            # A change in project ownership after inventory must abort the whole view.
            with self.assertRaises(interpreters.ExecutionFailed):
                with api["storage"](base) as (dest, run):
                    api["export_new"](current, {}, dest, project, {"other"}, run.labels)
            self.assertFalse(list(base.glob("search-*")))


    def test_parallel_first_open(self):
        import threading
        from unittest.mock import patch

        with tempfile.TemporaryDirectory(dir=api["BASE"]) as folder:
            base = Path(folder)
            approve(base, base / "approved")
            sessions = base / "sessions"
            sessions.mkdir()
            project = base / "approved"
            for cwd in [project, project, base / "excluded"]:
                sid = str(uuid.uuid4())
                path = sessions / f"rollout-2027-01-02T12-00-00-{sid}.jsonl"
                meta = dict(id=sid, cwd=str(cwd), source="cli")
                path.write_text(json.dumps(dict(type="session_meta", timestamp="2027-01-02T12:00:00Z",
                                                payload=meta)) + "\n")

            opened = []
            rendezvous = threading.Barrier(2, timeout=5)

            def probe(path):
                self.assertEqual(path.parent.parent.parent, base)
                self.assertNotEqual(path.parent, sessions)
                api["encrypted"](path)
                self.assertEqual(json.loads(path.read_text())["payload"]["cwd"], str(project))
                opened.append(path)
                rendezvous.wait()
                raise PermissionError("test open failure")

            with patch.dict(api["live"].__wrapped__.__globals__, first_open=probe):
                with self.assertRaisesRegex(PermissionError, "test open failure"):
                    with api["live"](base, sessions, "demo") as (refresh, _):
                        refresh()
            self.assertEqual(len(set(opened)), 2)
            self.assertFalse(list(base.glob("search-*")))

    def test_one_lookup_per_passage_per_batch(self):
        from concurrent.futures import ThreadPoolExecutor
        import threading
        calls = []
        start = threading.Barrier(4, timeout=5)

        def fetch(*args, payload):
            calls.append(args)
            return json.dumps(dict(id="0", status=0, out="filtered", err="")).encode()

        read = api["batch_reader"](fetch)

        def lookup(_):
            start.wait()
            return read([("session", 7)])[0]

        with ThreadPoolExecutor(max_workers=4) as pool:
            self.assertEqual(list(pool.map(lookup, range(4))), [b"filtered"] * 4)
        self.assertEqual(len(calls), 1)
        read([("other", 7)])
        read([("session", 8)])
        api["batch_reader"](fetch)([("session", 7)])
        self.assertEqual(len(calls), 4)

    def test_inline_terms_match_filtered_view(self):
        with tempfile.TemporaryDirectory(dir=api["BASE"]) as folder:
            dest = Path(folder)
            sid = str(uuid.uuid4())
            data = [dict(type="session_meta", payload=dict(id=sid, cwd=str(dest)))]
            for role, value in [("developer", "excluded"), ("user", "question"),
                                ("assistant", "alpha " * 480 + "omega"), ("assistant", "übung")]:
                data.append(dict(type="response_item", payload=dict(type="message", role=role,
                    content=[dict(type="output_text" if role == "assistant" else "input_text", text=value)])))
            with tempfile.TemporaryDirectory(dir=dest) as source:
                src = Path(source) / "rollout.jsonl"
                src.write_text("".join(json.dumps(dict(row, timestamp="2027-01-02T12:00:00Z")) + "\n"
                                       for row in data))
                terms = api["export_new"]({src: (None, sid)}, {}, dest, dest, {str(dest)}, {})
            self.assertEqual(terms, api["answer_terms"](dest))
            self.assertNotIn(hash("excluded"), terms[0])
            self.assertIn(hash("omega"), terms[0])
            self.assertEqual(terms[1][-1], (sid, 4))

    def test_worker_scope_and_lifetime(self):
        import os
        import threading
        import time
        from types import SimpleNamespace
        from unittest.mock import patch

        def echo(args, requests):
            for batch, conn in requests:
                yield conn, json.dumps(batch)

        with tempfile.TemporaryDirectory(dir=api["BASE"]) as folder, patch.dict(
                api["serve"].__globals__, BASE=Path(folder), process=echo, IDLE=1
        ), patch.dict(os.environ, CODEX_THREAD_ID="fixture-one"):
            args = SimpleNamespace(project="demo", queries=["fixture"])
            path = api["channel"](args.project)
            self.assertNotEqual(path, api["channel"]("other"))
            with patch.dict(os.environ, CODEX_THREAD_ID="fixture-two"):
                self.assertNotEqual(path, api["channel"](args.project))
            with patch.dict(os.environ, CODEX_THREAD_ID=""):
                self.assertIsNone(api["channel"](args.project))
            worker = threading.Thread(target=api["serve"], args=(args, path), daemon=True)
            worker.start()
            for _ in range(100):
                if path.exists() and path.stat().st_size == 48:
                    break
                time.sleep(0.01)
            self.assertTrue(path.exists())
            api["encrypted"](path)
            with patch("subprocess.Popen", side_effect=AssertionError("unexpected second worker")):
                for q in ["first", "zweite Frage", "third"]:
                    args.queries = [q]
                    self.assertEqual(json.loads(api["shared"](args, path)), [q])
            worker.join(timeout=4)
            self.assertFalse(worker.is_alive())
            self.assertFalse(path.exists())

    def test_memory_scope(self):
        with tempfile.TemporaryDirectory(dir=api["BASE"]) as folder:
            p = Path(folder) / "MEMORY.md"
            sid = str(uuid.uuid4())
            text = (f"# Task Group: Demo\napplies_to: cwd=A; reuse\n## Task 1: Release\n"
                    f"- rollout_summaries/a.md (cwd=A, rollout_path=x, thread_id={sid})\n"
                    "- deployment privacycanary [Task 1]\n")
            p.write_text(text)
            notes = api["memory_lines"](p, {"A"}, {sid})
            self.assertEqual(len(notes), 1)
            self.assertFalse(api["memory_lines"](p, {"B"}, {sid}))
            self.assertFalse(api["memory_lines"](p, {"A"}, set()))
            def fake(*args):
                self.fail("No passage should be read")
            fake.labels, fake.terms = {}, []
            result = api["enrich"](fake, "deployment", [], notes)
            self.assertEqual(result[1], [dict(source="MEMORY.md", line=5, session=sid)])
            self.assertNotIn("privacycanary", json.dumps(result))
            p.write_text(text.replace("(cwd=A", "(cwd=B"))
            self.assertFalse(api["memory_lines"](p, {"A"}, {sid}))

    def test_command_and_language(self):
        command = dict(type="custom_tool_call", name="exec",
                       input='const r = await tools.exec_command({cmd: "blood test -- private"})')
        self.assertEqual(api["command_family"](command), "blood test")
        command["input"] = 'await tools.exec_command({cmd: "echo blood test"})'
        self.assertIsNone(api["command_family"](command))
        self.assertTrue(any("weights" in group for group in api["concepts"]("Modellgewichte")))
        self.assertTrue(any("modellgewichte" in group for group in api["concepts"]("weights")))

    def test_intent(self):
        for question, evidence, weak in [
                ("Which revision covered two samples?", "Commit abc1234 deckt zwei Beispiele ab", "revision"),
                ("How much memory does rendering need?", "Rendering: 256 MiB", "rendering"),
                ("Warum stürzte der Editor ab?", "Editor-Absturz: Ursache im Parser", "Editor Absturz")]:
            groups = api["concepts"](question)
            def score(text):
                return sum(bool(g & api["evidence_words"](text)) for g in groups)
            self.assertGreater(score(evidence), score(weak))

    def test_native_batch_validation(self):
        requests = [("--json", "one"), ("show", "demo", "2")]
        good = dict(id="0", status=0, out="first", err="")
        second = dict(good, id="1", out="second")

        def fake(*args, payload):
            self.assertEqual(args, ("batch",))
            self.assertEqual([json.loads(line) for line in payload.splitlines()],
                             [dict(id=str(i), args=list(req)) for i, req in enumerate(requests)])
            return b"".join(json.dumps(row).encode() + b"\n" for row in replies)

        self.assertEqual(api["native_batch"](fake, []), [])
        replies = [good, second]
        self.assertEqual(api["native_batch"](fake, requests), [b"first", b"second"])
        for replies in ([good], [second, good], [good, good], [good, second, second],
                        [good, dict(second, status=1)], [good, dict(second, err="private")],
                        [good, dict(second, out=None)], [good, dict(second, status=False)]):
            with self.assertRaisesRegex(RuntimeError, "^Invalid Marrow batch response$"):
                api["native_batch"](fake, requests)
        for invalid in [[("raw", "demo")], [("show", "x")] * 201, [("--json", "x" * 1000000)]]:
            with self.assertRaises(ValueError):
                api["native_batch"](fake, invalid)

    def test_batched_retries_preserve_first_source(self):
        def fetch(*args, payload=None):
            if args[0] == "--json":
                return "[]"
            self.assertEqual(args, ("batch",))
            requests = [json.loads(line) for line in payload.splitlines()]
            self.assertEqual(len(requests), 3)
            replies = []
            for req in requests:
                text = "x " * 900 + "alpha_beta gamma delta"
                rows = [dict(session="".join(req["args"][3:]), passages=[dict(text=text, line=4)])]
                replies.append(json.dumps(dict(id=req["id"], status=0, out=json.dumps(rows), err="")))
            return "\n".join(replies).encode()

        result = api["search"](fetch, "alpha beta gamma delta")
        self.assertEqual(len(result), 1)
        self.assertEqual(result[0]["session"], "alphabeta")
        self.assertEqual(result[0]["matched"], ["alpha", "beta", "delta", "gamma"])

    def test_batch_failure_reaches_all_waiters(self):
        calls = []
        def fail(*args, payload):
            calls.append(args)
            raise RuntimeError("failed passage")

        read = api["batch_reader"](fail)
        for keys in [[("a", 1), ("b", 2)], [("b", 2)], [("a", 1)]]:
            with self.assertRaisesRegex(RuntimeError, "failed passage"):
                read(keys)
        self.assertEqual(calls, [("batch",)])

    def test_rank_and_deduplicate(self):
        def fake(*args):
            return json.dumps([dict(session="x", passages=[
                dict(text=t, line=i) for i, t in enumerate(["cache", "cache eviction", "cache eviction"])])])
        hits = api["search"](fake, "cache eviction")
        self.assertEqual([x["text"] for x in hits], ["cache eviction", "cache"])


if __name__ == "__main__":
    unittest.main()
