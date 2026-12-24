#!/usr/bin/env node
// Records what a visible change was checked against, bound to the Git content
// of the UI files. Committing keeps a receipt valid, editing a file ends it.
// A receipt is a declaration with evidence files, not proof of a good design.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, statSync, writeFileSync } from "node:fs";
import { spawnSync } from "../../../lib/spawn.mjs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { classifyDesignRisk } from "./classify-design-risk.mjs";
import { discoverProjectLedger, readLedger } from "./findings-ledger.mjs";

const MAX_RECEIPTS = 200;
const DELETED = "DELETED";
const OPEN = new Set(["IMPROVED_BUT_OPEN", "PERSISTS", "REGRESSED", "DEFERRED", "UNVERIFIED"]);
const CLOSED = new Set(["RESOLVED", "KEEP_JUSTIFIED"]);

const NOT_PRODUCT = /(^|\/)(node_modules|dist|build|out|coverage|vendor|docs?|tests?|__tests__|fixtures|examples|\.[^/]+)\/|[._](tests?|spec|stories)\.[^/]+$/i;
const UI_FILE = [
  /\.(css|scss|sass|less|html|jsx|tsx|vue|svelte|astro|xaml|axaml|razor|cshtml|qml)$/i,
  /(^|\/)(ui|views|screens|components|widgets)\/.*\.(rs|js|ts|mjs|cs|kt|java|swift|dart|py|go|cpp|h|gd)$/i,
  /(^|\/)themes?\.(rs|js|ts|mjs|cs|kt|swift|dart|py|json)$/i,
  /(^|\/)(assets|icons|images)\/.*\.(svg|png|ico|icns|jpe?g|webp|gif|ttf|otf|woff2?)$/i,
];
export const isUiFile = (path) => !NOT_PRODUCT.test(path) && UI_FILE.some((rule) => rule.test(path));

const text = (value) => typeof value === "string" && value.trim().length > 0;
const need = (condition, message) => {
  if (!condition) throw new Error(message);
};

export function git(dir, args, { input, optional = false } = {}) {
  const result = spawnSync("git", ["-C", dir, ...args], {
    encoding: "utf8", input, maxBuffer: 32 * 1024 * 1024,
  });
  if (!result.error && result.status === 0) return result.stdout;
  if (optional) return null;
  throw new Error(`git ${args[0]} failed: ${(result.error?.message ?? result.stderr).trim()}`);
}
const ref = (dir, name) => git(dir, ["rev-parse", "--verify", "-q", `${name}^{commit}`], { optional: true })?.trim() || null;
const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const digestOf = ({ digest, ...receipt }) => sha256(JSON.stringify(receipt));
const names = (output) => output.split("\0").filter(Boolean);

export const repositoryRoot = (dir) => git(dir, ["rev-parse", "--show-toplevel"], { optional: true })?.trim() || null;

// The branch point from the shared branch: files merged in from there are not
// this change. Without a remote there is nothing to compare with.
function branchPoint(root) {
  for (const name of ["refs/remotes/origin/HEAD", "refs/remotes/origin/main", "refs/remotes/origin/master"]) {
    if (ref(root, name)) return git(root, ["merge-base", name, "HEAD"], { optional: true })?.trim() || null;
  }
  return null;
}

function committedBlobs(root, commit, paths) {
  const blobs = new Map(paths.map((path) => [path, DELETED]));
  if (paths.length === 0) return blobs;
  for (const row of names(git(root, ["ls-tree", "-r", "-z", "--full-tree", commit]))) {
    const [meta, path] = row.split("\t");
    if (blobs.has(path)) blobs.set(path, meta.split(" ")[2]);
  }
  return blobs;
}

function workingBlobs(root, paths) {
  const present = paths.filter((path) => existsSync(join(root, path)));
  const hashes = present.length
    ? git(root, ["hash-object", "--stdin-paths"], { input: present.join("\n") + "\n" }).trim().split("\n")
    : [];
  const blobs = new Map(paths.map((path) => [path, DELETED]));
  present.forEach((path, index) => blobs.set(path, hashes[index].trim()));
  return blobs;
}

/** UI files of this branch, including uncommitted ones, with their content. */
export function changedUiFiles(root) {
  const base = branchPoint(root);
  need(base, "No origin branch to compare with; fetch it first");
  const changed = names(git(root, ["diff", "--name-only", "--no-renames", "-z", base]));
  const fresh = names(git(root, ["ls-files", "--others", "--exclude-standard", "-z"]));
  return workingBlobs(root, [...new Set([...changed, ...fresh])].filter(isUiFile).sort());
}

/** Committed UI files that a push (or a pull request) would publish. */
export function outgoingUiFiles(root, { wholeBranch = false } = {}) {
  const base = branchPoint(root);
  if (!base) return new Map();
  const range = (from) => names(git(root, ["diff", "--name-only", "--no-renames", "-z", from, "HEAD"])).filter(isUiFile);
  let paths = range(base);
  const branch = git(root, ["symbolic-ref", "-q", "--short", "HEAD"], { optional: true })?.trim();
  const pushed = !wholeBranch && branch && ref(root, `refs/remotes/origin/${branch}`);
  if (pushed) {
    const unpublished = new Set(range(pushed));
    paths = paths.filter((path) => unpublished.has(path));
  }
  return committedBlobs(root, "HEAD", paths);
}

function storePath(root) {
  const common = git(root, ["rev-parse", "--git-common-dir"]).trim();
  return join(resolve(root, common), "design-with-ai", "change-receipts.json");
}
function readStore(root) {
  const path = storePath(root);
  if (!existsSync(path)) return [];
  const data = JSON.parse(readFileSync(path, "utf8"));
  need(data?.schemaVersion === 1 && Array.isArray(data.receipts), `Unreadable receipts: ${path}`);
  return data.receipts;
}

function evidence(base, path, newestEdit, label) {
  need(text(path), `${label} needs an evidence file`);
  const file = resolve(base, path);
  need(existsSync(file) && statSync(file).isFile() && statSync(file).size > 0, `${label}: evidence file is missing: ${path}`);
  need(statSync(file).mtimeMs >= newestEdit, `${label}: ${path} is older than the last UI edit; capture it again`);
  return { path, sha256: sha256(readFileSync(file)) };
}

export function recordReceipt(root, input, { base = root, now = new Date() } = {}) {
  need(input && typeof input === "object" && !Array.isArray(input), "Expected a receipt object");
  need(text(input.workflow), "workflow is required, for example improve-existing");
  const files = changedUiFiles(root);
  need(files.size > 0, "This branch changes no UI files; no receipt is needed");

  const risk = classifyDesignRisk(input.risk);
  need(risk.status === "CLASSIFIED", `Risk is blocked: ${risk.blockers.join(", ")}`);
  const visible = risk.level !== "NONE";
  const structural = risk.requirements.conceptComparison;
  const newestEdit = Math.max(0, ...[...files.keys()].map((path) => join(root, path))
    .filter((path) => existsSync(path)).map((path) => statSync(path).mtimeMs));

  const views = input.views ?? [];
  const findings = input.findings ?? [];
  const open = input.open ?? [];
  need(Array.isArray(views) && Array.isArray(findings) && Array.isArray(open) && open.every(text),
    "views, findings and open must be lists");
  if (!visible) need(text(input.reason), "A change without visible impact needs a reason");

  const seen = new Set();
  const checkedViews = views.map((item, index) => {
    const label = `views[${index}]`;
    need(text(item?.view) && text(item.state) && text(item.size), `${label} needs view, state and size`);
    seen.add([item.view, item.state, item.size].join("\n"));
    return { view: item.view, state: item.state, size: item.size, evidence: evidence(base, item.evidence, newestEdit, label) };
  });
  if (visible) need(seen.size >= 2, "A visible change needs at least two different views, states or sizes");

  const ledger = discoverProjectLedger(root);
  const known = new Set(ledger ? readLedger(ledger).events.filter((event) => event.type === "FOUND").map((event) => event.id) : []);
  const checkedFindings = findings.map((item, index) => {
    need(text(item?.id) && text(item.reason) && (OPEN.has(item.disposition) || CLOSED.has(item.disposition)),
      `findings[${index}] needs id, a valid disposition and reason`);
    need(known.has(item.id), `Finding ${item.id} is not in the findings ledger; import it first`);
    return { id: item.id, disposition: item.disposition, reason: item.reason };
  });
  if (visible && checkedFindings.length === 0) need(text(input.noFindings), "List the findings, or explain in noFindings why there are none");

  const review = {};
  const gaps = [];
  if (structural) {
    const compactMedium = input.workflow === "compact" && risk.level === "MEDIUM";
    for (const key of ["decision", "independentReview"]) {
      if (compactMedium && input[key] === undefined) {
        if (key === "independentReview") gaps.push("Independent review not run (MEDIUM risk on the compact route)");
        continue;
      }
      need(text(input[key]), `${risk.level} risk also needs ${key}: the file from the structural workflow`);
      const file = resolve(base, input[key]);
      need(existsSync(file) && statSync(file).isFile(), `${key} file is missing: ${input[key]}`);
      review[key] = { path: input[key], sha256: sha256(readFileSync(file)) };
    }
  }

  const stillOpen = [...gaps, ...open, ...checkedFindings.filter((item) => OPEN.has(item.disposition)).map((item) => `${item.id}: ${item.disposition}`)];
  const receipt = {
    recordedAt: now.toISOString(),
    workflow: input.workflow,
    risk: risk.level,
    verdict: stillOpen.length ? "PARTIAL" : "COMPLETE",
    open: stillOpen,
    ...(visible ? {} : { reason: input.reason }),
    ...(text(input.noFindings) ? { noFindings: input.noFindings } : {}),
    views: checkedViews,
    findings: checkedFindings,
    ...review,
    evidenceRoot: resolve(base),
    files: Object.fromEntries(files),
  };
  receipt.digest = digestOf(receipt);
  const path = storePath(root);
  mkdirSync(dirname(path), { recursive: true });
  const receipts = [...readStore(root), receipt].slice(-MAX_RECEIPTS);
  const temporary = `${path}.${process.pid}.tmp`;
  writeFileSync(temporary, JSON.stringify({ schemaVersion: 1, receipts }, null, 2) + "\n");
  renameSync(temporary, path);
  return { path, receipt };
}

export function checkFiles(root, files) {
  const receipts = files.size ? readStore(root).reverse() : [];
  const missing = [];
  const open = new Set();
  for (const [path, blob] of files) {
    const receipt = receipts.find((item) => Object.hasOwn(item.files, path) && item.files[path] === blob);
    if (!receipt) missing.push(path);
    else receipt.open.forEach((entry) => open.add(entry));
  }
  return { checked: files.size, missing, open: [...open] };
}

/**
 * The receipt that lets a compact LOW or MEDIUM edit finish: recorded since
 * `since`, for exactly the current UI files, with unchanged evidence. The
 * digest reveals a later change to the receipt; it does not prove who wrote it.
 */
export function currentCompactReceipt(root, { since, now = Date.now() }) {
  try {
    const recent = readStore(root).filter((item) => {
      const at = Date.parse(item.recordedAt);
      return at >= since && at <= now + 60000;
    });
    if (recent.length === 0) return { status: "MISSING" };
    const files = changedUiFiles(root);
    const receipt = recent.findLast((item) => files.size > 0 && Object.keys(item.files).length === files.size &&
      [...files].every(([path, blob]) => item.files[path] === blob));
    if (!receipt) return { status: "STALE" };
    if (receipt.digest !== digestOf(receipt)) return { status: "INVALID" };
    if (receipt.workflow !== "compact" || !["LOW", "MEDIUM"].includes(receipt.risk)) return { status: "NOT_ELIGIBLE" };
    const proofs = [...receipt.views.map((item) => item.evidence), receipt.decision, receipt.independentReview].filter(Boolean);
    const unchanged = proofs.every((item) => sha256(readFileSync(resolve(receipt.evidenceRoot, item.path))) === item.sha256);
    return unchanged ? { status: "CURRENT", verdict: receipt.verdict } : { status: "INVALID" };
  } catch {
    return { status: "INVALID" };
  }
}

const USAGE = "Usage: change-receipt.mjs files|check|record [--input receipt.json] [--repo DIR]";
function main(argv) {
  const [command, ...rest] = argv;
  const options = {};
  for (let index = 0; index < rest.length; index += 2) {
    need(["--input", "--repo"].includes(rest[index]) && text(rest[index + 1]), USAGE);
    options[rest[index].slice(2)] = rest[index + 1];
  }
  const root = repositoryRoot(resolve(options.repo ?? "."));
  need(root, "Not a Git repository");
  if (command === "files") return { files: [...changedUiFiles(root).keys()] };
  if (command === "check") return checkFiles(root, changedUiFiles(root));
  need(command === "record" && options.input, USAGE);
  const input = resolve(options.input);
  return recordReceipt(root, JSON.parse(readFileSync(input, "utf8")), { base: dirname(input) });
}

// Skill folders are often links; Node reports the real path of a module.
if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  try {
    const result = main(process.argv.slice(2));
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = result.missing?.length ? 1 : 0;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
