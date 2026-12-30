import { createHash, randomUUID } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { designSessionRoot } from "./codex-state-paths.mjs";
import { readLedger, verifyLedgerBaseline } from "./findings-ledger.mjs";

const MAX_AGE = 48 * 60 * 60 * 1000;
const defaultRoot = () => join(designSessionRoot(), "turns");
const token = value => typeof value === "string" && /^[A-Za-z0-9._:-]{1,160}$/.test(value);
const hash = data => createHash("sha256").update(data).digest("hex");
const normalized = path => process.platform === "win32" ? path.toLowerCase() : path;
const equal = (a, b) => normalized(a) === normalized(b);
const canonical = value => realpathSync.native(resolve(value));
const pathKey = path => hash(normalized(path));
const workspaceOf = (state, path) => state.workspace === pathKey(path);
function containsProject(workspace, project) {
  for (let path = project; ; path = resolve(path, "..")) {
    if (pathKey(path) === workspace) return true;
    if (equal(path, resolve(path, ".."))) return false;
  }
}

function stateFile(session, root, turnHash = null) {
  if (!token(session)) throw new Error("Missing native Codex session identity");
  return join(root, "scope-" + hash(turnHash ? session + "\0" + turnHash : session) + ".json");
}
function readState(session, root, now, turnHash = null) {
  try {
    const file = stateFile(session, root, turnHash);
    if (!lstatSync(root).isDirectory()) return null;
    const stat = lstatSync(file);
    if (!stat.isFile() || stat.size > 32768 || now - stat.mtimeMs > MAX_AGE || stat.mtimeMs > now + 60000) return null;
    const state = JSON.parse(readFileSync(file, "utf8"));
    return state.version === 1 && token(state.turn) && typeof state.workspace === "string" ? state : null;
  } catch { return null; }
}
function writeState(session, root, state, turnHash = null) {
  mkdirSync(root, { recursive: true, mode: 0o700 });
  if (!lstatSync(root).isDirectory()) throw new Error("Unsafe design scope directory");
  const file = stateFile(session, root, turnHash);
  if (existsSync(file) && !lstatSync(file).isFile()) throw new Error("Unsafe design scope record");
  const temp = file + "." + randomUUID() + ".tmp";
  const bytes = JSON.stringify(state);
  if (Buffer.byteLength(bytes) > 32768) throw new Error("Design scope record is too large");
  try {
    writeFileSync(temp, bytes, { flag: "wx", mode: 0o600 });
    renameSync(temp, file);
  } finally { if (existsSync(temp)) unlinkSync(temp); }
}
function cleanup(root, now) {
  try {
    for (const name of readdirSync(root).filter(name => /^scope-[a-f0-9]{64}\.json$/.test(name)).slice(0, 100)) {
      const file = join(root, name);
      const stat = lstatSync(file);
      if (stat.isFile() && now - stat.mtimeMs > MAX_AGE) unlinkSync(file);
    }
  } catch { /* best effort; never change a hook response for cleanup */ }
}

function nearestProduct(session, workspace, root, now) {
  for (let path = workspace; ; path = resolve(path, "..")) {
    const key = pathKey(path);
    const task = readState(session, root, now, "project:" + key)?.task;
    if (task?.projectKey === key && now - task.at <= MAX_AGE) return task;
    if (equal(path, resolve(path, ".."))) return null;
  }
}

export function prepareDesignScope(event, { root = defaultRoot(), now = Date.now(), readOnly = false } = {}) {
  if (!token(event.session_id) || !token(event.turn_id) || event.agent_id) return null;
  const workspace = canonical(event.cwd);
  const workspaceKey = pathKey(workspace);
  const previous = readState(event.session_id, root, now, "workspace:" + workspaceKey);
  const turn = hash(event.turn_id);
  const promptHash = hash(typeof event.prompt === "string" ? event.prompt : "");
  const priorTurn = readState(event.session_id, root, now, turn);
  const revised = Boolean(priorTurn && (priorTurn.revised || priorTurn.promptHash !== promptHash));
  const latest = readState(event.session_id, root, now, "project:" + (previous?.task?.projectKey ?? workspaceKey));
  const workspaceTask = latest?.task ?? previous?.task;
  const task = workspaceTask && now - workspaceTask.at <= MAX_AGE &&
    containsProject(workspaceKey, workspaceTask.projectRoot)
    ? workspaceTask : nearestProduct(event.session_id, workspace, root, now);
  const pending = Boolean(task) && !readOnly;
  const state = {
    version: 1, workspace: workspaceKey, turn, openedAt: now, task,
    promptHash, revised, decision: pending ? "pending" : null,
  };
  return state;
}

export function beginDesignScope(event, { root = defaultRoot(), now = Date.now(), readOnly = false,
    offerStart = false, prepared = prepareDesignScope(event, { root, now, readOnly }) } = {}) {
  const state = prepared;
  if (!state) return null;
  const { task, promptHash, revised, decision } = state;
  writeState(event.session_id, root, state, state.turn);
  writeState(event.session_id, root, state, "workspace:" + state.workspace);
  cleanup(root, now);
  const identity = "Use --session " + event.session_id + " --turn " + event.turn_id +
    (revised ? " --prompt-revision " + promptHash : "") + ".";
  if (decision !== "pending") return !task && !readOnly && offerStart
    ? "For standard/deep Design-with-AI work, freeze the project ledger with findings-ledger.mjs snapshot and register that baseline before editing with codex-design-scope.mjs --mode start. " + identity
    : null;
  return "Design-with-AI is active for this project. Before editing, reconcile the latest user request with the previous scope. " +
    "Read the current verification-contract and classify this turn: same, expanded, new (a distinct project task), or inspect (no design edits). " +
    "Use the existing rendered verification workflow and bind its scope with codex-design-scope.mjs. " +
    "For an expansion, use findings-ledger.mjs snapshot to freeze all prior and added views in a new baseline. Run the rendered verification checklist on each newly in-scope view. " +
    "Record one concrete visible observation per applicable check; a successful build or an overflow check is not a visual pass. " +
    identity + " This restores no edit or release approval.";
}

export function inspectDesignScope(event, { root = defaultRoot(), now = Date.now() } = {}) {
  if (!token(event.turn_id) || event.agent_id) return null;
  const key = hash(event.turn_id);
  const state = readState(event.session_id, root, now, key);
  if (!state || state.turn !== key) return null;
  try { return workspaceOf(state, canonical(event.cwd)) ? state : null; }
  catch { return null; }
}

function readBaseline(file, project) {
  const stat = lstatSync(file);
  if (!stat.isFile() || stat.size > 1024 * 1024) throw new Error("Invalid scope baseline");
  const bytes = readFileSync(file);
  const baseline = JSON.parse(bytes.toString("utf8"));
  const { scope } = baseline;
  if (!Array.isArray(scope) || !scope.length || scope.length > 150 ||
      scope.some(x => typeof x !== "string" || !x.trim() || x !== x.trim() || x.length > 120) ||
      new Set(scope).size !== scope.length) throw new Error("Baseline requires unique, nonempty scope routes");
  if (project) {
    const ledger = readLedger(join(project, ".design-with-ai", "findings-ledger.json"));
    const check = verifyLedgerBaseline(ledger, baseline);
    if (!check.valid) throw new Error(check.problems.join("; ") + ". Run findings-ledger.mjs snapshot before editing.");
  }
  return { routes: scope, digest: hash(bytes) };
}

export function isDuplicateDesignPrompt(event, { root = defaultRoot(), now = Date.now(), journalScope } = {}) {
  const state = inspectDesignScope(event, { root, now });
  if (!state?.decision || state.promptHash !== journalScope?.promptHash ||
      state.openedAt !== journalScope.openedAt ||
      state.promptHash !== hash(typeof event.prompt === "string" ? event.prompt : "")) return false;
  const workspace = readState(event.session_id, root, now, "workspace:" + state.workspace);
  return workspace?.turn === state.turn && workspace.openedAt === state.openedAt;
}

function startState(session, projectRoot, root, now) {
  if (!projectRoot) return null;
  try {
    for (let path = canonical(projectRoot); ; path = resolve(path, "..")) {
      const current = readState(session, root, now, "workspace:" + pathKey(path));
      if (current) return current;
      if (equal(path, resolve(path, ".."))) return null;
    }
  } catch { return null; }
}

export function bindDesignScope({ session, turn, promptRevision, mode, baseline, projectRoot }, { root = defaultRoot(), now = Date.now() } = {}) {
  const state = turn
    ? token(turn) && readState(session, root, now, hash(turn))
    : mode === "start" && startState(session, projectRoot, root, now);
  const currentTurn = state && readState(session, root, now, "workspace:" + state.workspace);
  if (!state || currentTurn?.turn !== state.turn || currentTurn.openedAt !== state.openedAt) {
    throw new Error("No matching current native Codex turn");
  }
  if (state.revised && promptRevision !== state.promptHash) throw new Error("Use the current prompt revision for this turn");
  if (state.decision === "bound" || state.decision === "inspect") throw new Error("Design scope was already decided for this turn");
  if (mode === "inspect") {
    if (!state.task || state.decision !== "pending" || baseline || projectRoot) throw new Error("Inspect requires a pending scope with no edit inputs");
    const inspected = { ...state, decision: "inspect" };
    writeState(session, root, inspected, inspected.turn);
    writeState(session, root, inspected, "workspace:" + state.workspace);
    return { status: "DESIGN_SCOPE_INSPECT" };
  }
  if (!["start", "same", "expanded", "new"].includes(mode) ||
      ((mode === "start") === Boolean(state.task))) throw new Error("Choose start for a new session or explicitly reconcile the active scope");
  if (!baseline || !projectRoot) throw new Error("Both --project-root and --baseline are required");
  const project = canonical(projectRoot);
  const latestTask = readState(session, root, now, "project:" + pathKey(project))?.task;
  if (state.task && latestTask?.at > state.task.at && state.task.projectKey === latestTask.projectKey) {
    throw new Error("Project scope changed since this turn began; requalify before binding");
  }
  const continuingAncestor = ["same", "expanded"].includes(mode) && state.task?.projectKey === pathKey(project);
  if (!lstatSync(project).isDirectory() || (!continuingAncestor && !containsProject(state.workspace, project))) {
    throw new Error("Project is outside the native workspace");
  }
  const file = canonical(baseline);
  const current = readBaseline(file, project);
  if (["same", "expanded"].includes(mode)) {
    if (state.task.projectKey !== pathKey(project)) throw new Error("Scope continuation must use the same product");
    if (state.task.routes.some(route => !current.routes.includes(route))) throw new Error("A prior route is missing from the continued scope");
    if (mode === "expanded") {
      if (current.routes.length <= state.task.routes.length) throw new Error("Expanded scope needs an additional route");
      if (pathKey(file) === state.task.baselineKey || lstatSync(file).mtimeMs < state.openedAt - 1000) throw new Error("Expanded scope needs a fresh baseline file");
    }
    if (mode === "same" && current.routes.length !== state.task.routes.length) throw new Error("Declare expanded scope for additional routes");
  }
  const task = { projectRoot: project, projectKey: pathKey(project), baselineKey: pathKey(file), ...current, at: now };
  const bound = { ...state, decision: "bound", task };
  writeState(session, root, bound, bound.turn);
  writeState(session, root, bound, "workspace:" + state.workspace);
  writeState(session, root, bound, "project:" + task.projectKey);
  return { status: "DESIGN_SCOPE_BOUND", mode, routeCount: task.routes.length };
}

export function matchDesignScopeProof(scope, { baseline, sourceRoot }) {
  if (scope?.decision !== "bound" || !baseline || !sourceRoot) return false;
  try {
    return scope.task.projectKey === pathKey(canonical(sourceRoot)) &&
      scope.task.baselineKey === pathKey(canonical(baseline)) &&
      readBaseline(baseline).digest === scope.task.digest;
  } catch { return false; }
}

function main() {
  const args = process.argv.slice(2);
  const opts = {};
  for (let i = 0; i < args.length; i += 2) {
    if (!["--session", "--turn", "--prompt-revision", "--mode", "--baseline", "--project-root"].includes(args[i]) ||
        !args[i + 1] || args[i + 1].startsWith("--") || opts[args[i]]) throw new Error("Invalid scope registration arguments");
    opts[args[i]] = args[i + 1];
  }
  const candidates = [...new Set([process.env.CODEX_THREAD_ID, process.env.CODEX_SESSION_ID].filter(token))]
    .filter(session => opts["--turn"] && token(opts["--turn"])
      ? readState(session, defaultRoot(), Date.now(), hash(opts["--turn"]))
      : startState(session, opts["--project-root"], defaultRoot(), Date.now()));
  const session = opts["--session"] || (candidates.length === 1 ? candidates[0] : null);
  const result = bindDesignScope({
    session, turn: opts["--turn"], promptRevision: opts["--prompt-revision"], mode: opts["--mode"],
    baseline: opts["--baseline"], projectRoot: opts["--project-root"],
  });
  process.stdout.write(JSON.stringify(result) + "\n");
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(); }
  catch (error) {
    process.stderr.write("Design scope registration failed: " + error.message + "\n");
    process.exitCode = 1;
  }
}
