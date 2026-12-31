# Codex Stop enforcement for design-with-ai

Codex supports a synchronous `Stop` lifecycle event. A command hook may
reply `{"decision":"block","reason":"..."}` to ask Codex for an automatic
continuation. It cannot edit an already sent user response, cannot enforce
future behavior if disabled/not trusted, and cannot override another Stop hook
that returns `continue:false`.

This is an optional **host-level enforcement companion** for
`design-with-ai`, not a universal default that runs merely because the
skill is installed. Do not register it automatically as part of a repo clone.

**Compact route:** a LOW or MEDIUM edit can finish with a change receipt instead
of a `run-iteration-gate.mjs` proof. The receipt must have `"workflow": "compact"`,
be recorded in the current turn and match the current content of all changed UI
files; the receipt and its evidence files must be unchanged. A `PARTIAL` receipt
also needs the word PARTIAL in the final message.

The full proof stays required for HIGH risk, structural requests, explicit full
commands, requests that name a new surface, a bound design scope, and a turn that
already ran the iteration gate. The prompt check recognises common wording only;
otherwise the declared risk decides, and a new surface is always HIGH there.

An edit without a receipt still gets its one continuation, because the hook
cannot tell a checked edit from an unchecked one. That continuation asks for the
receipt, not for a full workflow. With the hook active, record the receipt before
finishing, even without a push. If that is not possible, report NOT_VERIFIED; do
not invent a baseline. Without a Git repository, an `origin` branch or native
turn events, only the full proof counts.

The receipt remains a declaration. Its digest reveals later changes, but not a
false statement or a process of the same user that recalculates it. UI files are
recognised by type and folder, as in the push check.

## Protected consumer CI and structural authority (explicit opt-in only)

Ordinary DWA uses local evidence-based acceptance and does not need this
section, enrollment, signing services or native write isolation. Do not deploy
these experimental components as part of routine design work. Existing actual
repository requirements must still be honored. The optional host hook is not
a protected merge check. For a consumer
repository, an independently controlled required workflow or external trusted
check publisher must supply the actual base and head commit IDs from the PR
event, and execute base-approved code. Do not execute a PR-modifiable gate
or take base/head/impact, reviewer identity, public keys or success from
candidate-written claims. Never run candidate code with signing credentials,
write tokens or trusted reviewer authority.

The read-only `scripts/protected-consumer-gate.mjs` derives impact from actual
Git objects (merge-base-to-head and base-to-head; renames are add/delete).
It reads `.design-with-ai/consumer-policy.json` from the exact base commit,
not the candidate's working tree. Start with
`presets/consumer-policy.example.json`: no exemptions. Each optional
nonvisualPaths entry is an exact existing regular base file plus a
substantive owner-reviewed reason. Do not exempt files that affect product
presentation, interactions, data contracts, build or UI behavior. Wildcards,
new paths, hidden/governance paths and mode changes cannot be exempted.
Unknown impact, missing policy, malformed diff, ambiguity and Git failure
are blocked. Only a wholly base-approved nonvisual diff earns explicit
NOT_APPLICABLE. This is a conservative owner policy, not semantic proof
that arbitrary file edits have no visual effect.

```shell
node scripts/protected-consumer-gate.mjs --repo <trusted-git-object-store> --base <immutable-base-sha> --head <immutable-head-sha>
```

See `presets/consumer-required-check.example.yml` for the always-emitted
base-only check with a stable name, read-only repository access, exact
commit checks and no candidate checkout/execution. Keep the approved gate
scripts in the base tree at the example's explicit path. This example is
**not ready for mandatory UI merge enforcement** until a real evidence
runner is integrated. It deliberately fails any structural/unknown change
without current evidence. A normal PR-modifiable workflow, even one that
checks out the base branch, is not a trusted required workflow. Use a
repository-governance-approved required workflow from an independent source
or a trusted publisher tied to the exact PR head, and separately configure
the required status/merge policy and base freshness. A workflow file alone
does not establish any branch protection. Pin action revisions under the
consumer's normal policy before deployment.

### Enrolled independent acceptance (protected host API)

Only the protected host path can establish cryptographically authenticated
protected COMPLETE. Ordinary structural COMPLETE is available locally with
actual independent review and matched evidence; the default CLI and optional
Stop hook do not assume or select enrolled keys. The approved base policy may contain
`structuralAuthority` with exactly projectId, collectorPublicKey and
reviewerPublicKey. Project ID must match the independent trusted event
context. The keys are distinct Ed25519 public keys in SPKI PEM form.
The owner must explicitly enroll real separate actors/services under
existing repository governance. Never share private keys with an
implementer, candidate build, CI artifact or agent. This implementation
creates no keys, grants no authority, and installs no signing service.
Use `references/post-edit-acceptance.md` for the public-key-only policy draft
and immutable base enrollment check; do not use either as proof of deployment,
independence, chronology or protected acceptance. For the opt-in central
GitHub consumer registry and host integration API and separate operator signing core, use
`references/authority-coordinator.md`; the local Codex guard remains unsigned.

1. Before production edits, the trusted collector observes the actual
   baseline, concept alternatives, independent concept review and genuine
   owner/delegation approval. Preserve actual before captures and the
   frozen ledger baseline. Use `preEditCaptureIdentity(record,beforeCaptures)`
   and `preEditAuthoritySubject(context,baselineSha256,preEditCaptureHash)`
   from structural-authority.mjs to construct the pre-edit subject then,
   not after implementation. The trusted mutation boundary can call
   verifyPreEditAuthority(context,baselineSha256,preEditCaptureHash) before
   allowing production edits, after independently inspecting the source and
   concept files. This API checks the existing enrolled collector signature,
   not local hook installation or reviewer authenticity by itself.
   Sign the canonical subject plus issuedAt and
   expiresAt (exact UTC ISO milliseconds). The collector must attest actual
   capture chronology; a timestamp or signature alone is not historical
   proof of when an action occurred.
2. Run product-native builds, functional tests, accessibility checks,
   performance checks and runtime captures in an isolated candidate
   execution environment with no signing secrets. The trusted collector
   independently checks actual source origin, full affected scope and
   actual results, not author declarations. Add the source-bound
   `productTestEvidence` file reference to the state bundle. Its JSON
   contains sourceDigest, command, environment, numeric exitCode 0, result
   PASS, and exactly three checks with kind FUNCTIONAL/ACCESSIBILITY/
   PERFORMANCE, result PASS and substantive evidence. Preserve actual
   logs/measurements; the parser alone cannot prove they are true.
3. Obtain a genuine independent human review on the current captures and
   concepts using critique-protocol.md (HUMAN_REVIEW). Automated SHADOW
   reviews cannot authorize completion. Reconcile all findings in the
   existing ledger. Sync an honest PARTIAL receipt with the same findings
   before proposing the final COMPLETE receipt with experience PASS;
   ledger reconciliation is not acceptance. Any open finding or failed
   technical gate prevents COMPLETE even with valid signatures.
4. The trusted collector computes the exact current state evidence via
   inspectStateEvidence and the existing input hashes (receipt, baseline,
   ledger, optional desktop render manifest and capture files). Use
   structuralAuthoritySubjects(context,inputs,state) to derive final
   subject; inputs are receiptSha256, baselineSha256, ledgerSha256,
   renderEvidenceSha256 and renderScreens (null where absent). Sign the
   FINAL_RUNTIME subject with the collector key and the prior pre-edit
   attestation hash. The independent reviewer signs FINAL_EXPERIENCE
   with the reviewer key and runtime attestation hash after actual
   inspection. Exact payload assertions are defined in
   structural-authority.mjs. Use canonicalStringify(payload) bytes and
   Ed25519 base64 signature in each envelope {payload,signature}.
   Store {preEdit,runtime,experience} separately from the receipt/bundle
   to avoid circular hashes. Bind policy hash, base, candidate head,
   project ID, exact subject and evidence. Maximum pre-edit validity is
   30 days, final validity 7 days; shorter lifetimes may be used. Time
   ordering, expiry and distinct keys are checked. Actual independence
   and observations remain the enrolled actors' responsibility.
5. The trusted consumer verifier uses the same canonical gate and current
   source in an isolated trusted checkout. All artifact paths are absolute,
   under its canonical .design-with-ai directory; the ledger path is
   findings-ledger.json. The actual checkout must be clean and at the
   event head. Place non-tracked evidence in the excluded local evidence
   directory without changing the product tree. Existing source digests
   are host/root-bound: do not copy a proof from a different machine and
   pretend it is portable. The trusted adapter must create/recheck proof
   against the actual candidate/source and preserve the original signed
   evidence. A new review is required for a changed subject.

Example API for a separately controlled host (paths and context must come
from that host, not untrusted PR data):

```js
import { evaluateConsumerGate } from './protected-consumer-gate.mjs';
const result = evaluateConsumerGate({
  repo: actualCandidateCheckout,
  base: trustedEventBaseCommit,
  head: trustedEventHeadCommit,
  projectId: trustedEventProjectId,
  createProof: true,
  proofOptions: {
    receipt: absoluteReceiptPath,
    baseline: absoluteFrozenLedgerBaselinePath,
    ledger: absoluteCanonicalLedgerPath,
    proof: newAbsoluteProofPath,
    renderEvidence: absoluteDesktopManifestPathOrNull,
    authority: absoluteSignedAttestationsPath
  }
});
process.exitCode = result.success === true ? 0 : 1;
```

The trusted verifier uses the approved base policy again and the same
receipt/ledger validator in-process (the proof records that mode, not a
fictitious child process). It verifies actual artifact hashes and signature
subjects before issuing and rechecking the proof. Only current COMPLETE
with authenticated authority or verified nonvisual NOT_APPLICABLE can pass.
Valid PARTIAL, shadow PASS, missing reviewer, stale signatures and tool
failures cannot pass. Ordinary CLI check-proof deliberately rejects an
authority-bearing COMPLETE without the trusted context; do not pass
author-selected keys to bypass this. The in-process API is not itself a
security boundary: caller/runner isolation and protected policy supply
authority. Do not deploy it without actual independent producers and a
required check controlled by the owner.

Owner-approved operational exceptions must record attributable owner,
exact affected scope/checks, reason, next action, issue time and expiry.
They can document a blocker or authorize limited work, never waive
non-negotiable functionality/accessibility, fake observations or convert
PARTIAL to COMPLETE. No automatic exception bypass is implemented.
Governance changes require separate owner review; DWA does not certify
them. For recovery, revoke the compromised key under base governance,
invalidate old proofs via the changed policy/subject, repeat real capture
or review and keep the result incomplete until independently verified.
Do not reset or rewrite the findings ledger. For rollback, revert the
approved gate/policy through the existing owner-controlled process; do not
silently disable the check or change hook trust. The fixture tests use
synthetic keys and captures; actual consumer enrollment, isolated evidence
production, required-check publishing and protected branch settings still
require an authorized pilot.

## Install once (Windows PowerShell)

First update the actual local skill installation to include these scripts.
Then inspect the proposed change before applying it:

```powershell
$skill = Join-Path $HOME ".agents/skills/design-with-ai"
node (Join-Path $skill "scripts/install-codex-stop-gate.mjs")
node (Join-Path $skill "scripts/install-codex-stop-gate.mjs") --apply
```

The Stop hook has a 90-second limit for two source snapshots and independent
validation. UserPromptSubmit and PostToolUse retain their 15-second limits.

If the older standalone Impeccable Stop hook is still registered, and
**you explicitly want to remove that older lifecycle integration** because
`design-with-ai` now owns the design workflow, update the local skill first
and run this opt-in, backup-safe migration:

```powershell
$skill = Join-Path $HOME ".agents/skills/design-with-ai"
node (Join-Path $skill "scripts/install-codex-stop-gate.mjs") --remove-impeccable-hooks
node (Join-Path $skill "scripts/install-codex-stop-gate.mjs") --apply --remove-impeccable-hooks
```

The migration removes only hooks executing legacy
`impeccable/scripts/*hook*.mjs|js|cjs`, across Codex events. It retains
GitHub-delivery, memory, other hooks, DWA's own hooks, and all embedded
Impeccable design knowledge. It creates a timestamped backup of
`~/.codex/hooks.json` before changing anything and is idempotent. It
does **not** delete the Impeccable skill directory or edit other active
Codex configuration layers.

The installer adds three cooperating command handlers to `~/.codex/hooks.json`:
`UserPromptSubmit`, `PostToolUse` (matcher for `Bash`, `exec_command`, `functions.exec`, and `apply_patch`), and `Stop`. It preserves
existing handlers and makes a timestamped backup before changes. It is dry-run by default and idempotent. It does not
edit `config.toml`, disable other hooks or bypass Codex trust decisions.
If you already manage the same Stop event in another active configuration
layer, inspect `/hooks` to avoid redundant registrations.

Restart Codex if it does not discover the changed hook. Run `/hooks` and
review/trust **all three commands**, not only the existing Stop hook. Codex
will not execute newly added unmanaged hooks until you explicitly approve them. Never use the broad
`--dangerously-bypass-hook-trust` option just to enable this integration.

## Optional enforced local concept phase (Windows Git projects)

The ordinary Stop hook is retrospective. The opt-in PreToolUse companion
adds a real local phase boundary to an explicitly armed Git workspace.
Do not enable it globally for all design requests or silently change the
user's sandbox defaults. It is not a security boundary against arbitrary
same-user processes, unsupported host tool paths, or disabled hooks.

Install additively, after reviewing the dry-run plan:

```powershell
$skill = Join-Path $HOME ".agents/skills/design-with-ai"
node (Join-Path $skill "scripts/install-codex-stop-gate.mjs") --pre-edit-guard
node (Join-Path $skill "scripts/install-codex-stop-gate.mjs") --pre-edit-guard --apply
```

Restart Codex if necessary and review/trust the additional PreToolUse hook
using /hooks. Do not bypass hook trust. Only a trusted external operator
arms a project; do this before opening a fresh exploration session at its
actual Git root, with no pre-existing writable shell sessions:

```powershell
$guard = Join-Path $skill "scripts/codex-preedit-guard.mjs"
$project = "C:\path\to\actual\git-project"
$parent = Join-Path $env:LOCALAPPDATA "DWA-PreEdit"
New-Item -ItemType Directory -Force $parent | Out-Null
$scratch = Join-Path $parent ([guid]::NewGuid().ToString("N"))
node $guard arm --project $project --scratch $scratch --codex (Get-Command codex.exe).Source --shell (Get-Command pwsh.exe).Source
```

Arming freezes the full source digest, creates a new scratch directory
outside the product/control root and tests the actual installed Windows
sandbox: scratch writes must succeed, a real source file must be readable
but not openable for writing, and the control file must not be writable.
Do not proceed if this probe fails. The local adapter is Windows-only;
other platforms need separately qualified permission adapters.

The guard does not require a fixed Codex version. Resolve the current
installed Codex with (Get-Command codex.exe).Source; the actual executable
is resolved to a real path and tested at arm time. That resolved runtime
remains fixed for the individual qualified phase; do not silently substitute
an updated executable mid-turn. A version number alone is neither a pass
nor a failure. Qualify new host releases using actual scratch writes,
denied product/control writes, a real host hook smoke test and applicable
renderer checks. The desktop app and standalone CLI are separate hosts
and need separate evidence.

For an armed but not yet bound EXPLORING phase, the external operator can
requalify the current runtime without a disarm gap:

```powershell
$scratch = Join-Path $parent ([guid]::NewGuid().ToString("N"))
node $guard requalify --project $project --scratch $scratch --codex (Get-Command codex.exe).Source --shell (Get-Command pwsh.exe).Source
```

The old source digest must still match. A failed probe leaves the old
phase unchanged; success creates a new run identity and preserves the
old scratch. Bound sessions and previously approved phases cannot be
requalified through this command. Finish their normal lifecycle first.
No prior approval is carried into a new runtime qualification.

The phase state is written through a flushed temporary file, atomic
replacement and read-back verification. A damaged state fails closed.
After an unexpected shutdown, inspect the complete source against the
previously recorded digest. The external operator may use recover with
--expected-source and --corrupt-sha256, a new scratch and the current
runtime only when the old state is invalid and both independent digests
match. Corrupt bytes are preserved; recovery starts a new EXPLORING
phase with no session or approval. Never edit a corrupt state to grant
access, or infer a new baseline from damaged source. File flushing reduces
but cannot eliminate the risks of storage or power failure.

The guard binds the first supported tool call to the actual session.
During EXPLORING:
- Direct patches, opaque MCP/Code Mode calls and subagent creation are
  denied; ordinary view_image and update_plan are allowed. Supported
  Bash/exec_command shell commands are rewritten to a trusted wrapper.
- The wrapper uses the installed Codex sandbox with a unique explicit
  permission profile, resolved from the separate control directory, not
  the candidate workspace. It grants root read access, scratch write
  access only, and disables external network. Candidate-local config
  cannot change the profile. It uses PowerShell and sets DWA_PROJECT_ROOT,
  DWA_SCRATCH_ROOT, TEMP and TMP. This is write isolation, not a
  confidentiality sandbox. Loopback browser testing is supported where
  the qualified Windows sandbox permits it. Use existing read-only
  dependencies and actual renderer tools; do not install dependencies
  or write build products into the original project.
- Read source from DWA_PROJECT_ROOT, create isolated prototypes in
  DWA_SCRATCH_ROOT. For source-based candidates copy only necessary
  source/dependencies into scratch (no writable links to the product).
  Place direction-set.json, decision.json, checkpoint.json, optional
  slice/refinement files, raw scans, full baseline and concept PNGs in
  scratch/evidence. Use the armed source digest, not a digest of scratch.
  Freeze the applicable canonical findings ledger baseline in scratch
  before production edits. If no ledger exists, prepare the initial
  ledger there; after release initialize/copy it without rewriting prior
  history. Preserve original evidence bytes. Use the exact same scope IDs
  in the ledger baseline, affectedScope.targets, matrix surfaceId and
  iteration receipt. Bind the frozen baseline JSON as
  structuralEvidence.findingsBaseline before review. Newly reviewed packets
  with a canonical or scratch ledger must supply this binding; a mismatch
  is a mechanical preflight finding, not a reason to run the reviewer.
  Existing already-ready legacy phases preserve their original packet.
- Obtain real independent concept criticism in a separately controlled
  read-only reviewer session, not a fictional reviewer ID. The local
  lock does not permit spawning arbitrary write-capable subagents.
  The external reviewer/operator must inspect all actual concepts, raw
  scene scope and constraints. Use PRE_EDIT_AWAITING_APPROVAL when
  evidence is ready, or PRE_EDIT_BLOCKED with the concrete blocker.
  Stop recognizes the unchanged pre-implementation phase and never
  certifies it as COMPLETE.

After actual independent review, a trusted external operator (not the
locked agent) may execute:

```powershell
node $guard status --project $project
node $guard approve --project $project
```

Approval validates the complete record, image bytes, source scan and exact
armed source. The first subsequent non-read-only call in that same session
rechecks the source and concept identity, then releases the implementation
turn. Newly armed Windows Codex phases default to host-prompt owner approval. An
explicit actual UserPromptSubmit selection of the exact accepted packet,
followed by `dwa-continue`, invokes the same external approval checks
and continues the original implementation turn. See concept-resume.md
for supported complete prompt forms, authority binding, and external-only
mode. A finished turn cannot be retroactively resumed by a hook.
An exploration can pause and the same session can continue in a new
turn after approval. Release is restricted to that one implementation
turn; a new task/session requires disarm/re-arm. Changed source or evidence
blocks release. Local approval is explicitly LOCAL_OPERATOR_NOT_SIGNED:
it does not authenticate reviewer claims or satisfy the signed protected
consumer COMPLETE authority. Do not auto-authorize from agent-written
JSON. A separately controlled operator can automate this approval only
after actual independent review; automatic signer enrollment is not
implemented.

### Independent reviewer from the external control plane

For routine same-task continuation, load `concept-resume.md` rather than
this entire setup/troubleshooting guide. The read-only handoff command
reports the verified next action. The armed agent uses the exact shell
command `dwa-handoff`: the trusted hook dispatches only the current
phase/session/turn to a read-only host adapter. It does not expose a
general external shell or change permissions. The external advance command runs a
review only for a new packet; it does not approve or resume the builder.
Explicit review remains the retry/policy-reassessment path. A trusted operator
may also enroll one to three review requests for this phase with
`delegate-review --project $project --max-reviews 2 --blender $blenderExe`.
Only the exact shell command `dwa-review` is rewritten into the fixed
request adapter. The protected budget and session/turn identity are
checked at reservation, outside the long-running hook. Never forward
agent-supplied executable, authority, arbitrary argument or path.
The full opt-in lifecycle and limits are in concept-resume.md.


When the designer stops with a concept set in scratch/evidence, run the
review command as the external operator, not from the locked agent:

```powershell
node $guard review --project $project
```

This command validates the current packet and captures the actual verified
PNG bytes into a fresh operator-owned directory. Invalid packets stop
before model calls. The standalone runtime resolves as qualified when
the phase was armed; no hardcoded Codex version. The first independent
session receives only the before/candidate/context images and neutral
capture labels, without the designer recommendation. A second fresh
session receives the images, the blind visual observations and the
bounded packet, source scan identities and renderer recipe data. Both
sessions use read-only CLI mode, no user configuration/MCP servers, no
approval escalation, and reject tool or failed-turn events. Actual
session IDs are taken from the host events, not generated by the model.
The two sessions need not use the same model as the designer; the
review context is FRESH_SESSION when the exact model relationship is
not independently known.

The operator-owned operator-result.json contains REWORK_REQUIRED,
REVIEW_UNVERIFIED or REVIEW_READY. REVIEW_READY is an advisory independent
assessment, not approval. Retain the review output outside scratch; the
guard binds its hash, exact packet, source identity, session and selection.
Any earlier verdict is invalidated when a new review starts. Do not copy
an old verdict onto a new packet. If the result is REWORK_REQUIRED or
REVIEW_UNVERIFIED, continue exploration only; do not approve.

When REVIEW_READY, the designer may read the recorded review and assemble
decision.json and checkpoint.json with the exact returned conceptReview
and actual owner/delegation reference. Do not invent authorization.
If the reviewer selects a different viable candidate, use its actual ID,
not a new packet or a stale recommendation. The trusted external operator
corroborates source/scene observations and authority and explicitly runs
approve. The guard checks the protected result against the checkpoint,
and again before the first implementation write. A self-authored review
or rejected external packet cannot release the guard. If no automated
review has been recorded, a real independent human reviewer may instead
be explicitly corroborated by the trusted operator using
approve --project $project --manual-review <actual-channel-ref>;
the exact review channel must match a HUMAN conceptReview. A manual
declaration is not a cryptographic signature.

This adapter does not invoke models automatically from Stop. External
orchestration initiates review, and explicit operator approval is still
required. It is not a signed reviewer authority, independent scene scanner,
runtime execution of the recipe, or guarantee of visual quality. Model
calls send the scoped concept images and evidence text to the configured
default Codex service (the isolated invocation ignores user routing
configuration); respect the project's data authorization. If host
capabilities, image limits or the bounded source evidence budget prevent
review, keep REVIEW_UNVERIFIED and obtain real independent review.
The reviewer must not treat a hash-bound author scan or static screenshot
as verified product interaction. Do not turn a rejected review into a
manual override; revise the candidate packet and run another review.

For a supported Blender source, the operator can supply the actual
installed Blender executable:

```powershell
node $guard review --project $project --blender $blenderExe
```

The external observer reads the tracked original .blend from the
frozen project, checks its byte hash and uses a trusted read-only
observer script with factory startup and autoexec disabled. It checks
the actual original node names referenced by the scan mappings.
It does not run candidate Python/scripts or write the .blend.
Other scene formats need their own adapter or real manual corroboration.
This evidence confirms original source existence and node identity,
not candidate execution, geometry equality, deployed-render lineage,
or product behavior. Source format and engine coverage remain explicit.

Already-bound exploration calls in the same turn use a read-only
decision path and do not acquire the exclusive phase-transition lock.
Shell calls still run through the sandbox wrapper, which re-reads
phase, session and turn identity before execution; stale wrappers fail
closed. Binding a session/new turn and releasing production access
still require the exclusive lock. This reduces conflicts with parallel
image reads and operator checks without loosening write isolation.
Timeouts from other installed hooks must be diagnosed separately.
Use bounded scratch scripts rather than repeatedly submitting oversized
shell commands. Do not repeat full project snapshots or model reviews
when the existing verified evidence still applies; source freshness is
still checked at the external review/approval and first-write boundary.

After release copy the original evidence into the canonical project-local
.design-with-ai evidence directory; preserve the frozen packet and
baseline. Implement only the approved direction and use the normal
structural final receipt, findings ledger, test and render gates.
Disarm explicitly from outside the agent after the task:

```powershell
node $guard disarm --project $project
```

Disarm removes only the phase record and preserves scratch/evidence.
Unarmed workspaces and ordinary tasks are unaffected. This integration
does not override other hooks, change config.toml, install Windows users,
or enable unrestricted access. It cannot cover hosted/unsupported tools,
pre-existing terminal sessions, unrelated workspaces or a compromised
same-user operator. The Codex host must actually run trusted PreToolUse
for every relevant local tool. Do not claim live enforcement from
installation alone; perform a fresh isolated host smoke test after trust.

## Behavior

The installed hooks use Codex's documented `turn_id` fields. On
`UserPromptSubmit`, only the modifying/explicit-skill flags are stored. On
`PostToolUse`, recognized skill-file reads and gate-command proof paths are
recorded for commands exposed directly by `Bash`, `exec_command`, or
`functions.exec`. Successful structured `apply_patch` events record only a
project-edit flag, not patch contents; scratch, evidence and outside paths
do not count. Refresh the existing installer to cover this event. An opaque `functions.exec` JavaScript wrapper does not
prove which nested process ran: **never** parse its arbitrary `code` as a
shell command. When `functions.exec` returns a **structured** `proofPath`,
the PostToolUse hook records only that path, not the wrapper or its output.
At Stop, the verifier reconstructs gate inputs from the actual native proof
and independently checks its canonical project ledger, native project marker
(.csproj or package.blood), hashes, prompt/creation time, current source and validator.
Explicit roots with either marker are indexed even without a dense monitor
receipt when the receipt is in the project's .design-with-ai directory.
Blood source files participate in the snapshot. A bounded
fallback also looks for current proof files directly under the current or
ancestor native project's canonical `.design-with-ai` directory when the
host provides no PostToolUse gate event at all. If Codex starts in the
**immediate parent** of a native project, the fallback inspects at most one
bounded level of direct child directories. It accepts this route only when
exactly one child native project has a current, structurally valid proof
for the active turn. Never recursively crawl unrelated projects, follow
directory junctions, accept a prior turn's proof or silently choose
between multiple current child project proofs.

Codex can omit `PostToolUse` events for nested Code Mode / `functions.exec`
execution, even when the hook is installed and trusted. This external
host coverage gap is not repaired by adding tool-name regex variants.
The independent artifact check is the fallback, not a guarantee that
the host always gives sufficient current-turn context.

The native gate now writes its **own local proof-location hint** when it
produces the real proof (not on `--check-proof`). This does not require a
`PostToolUse` event, does not parse `functions.exec` JavaScript, and works
when Codex starts multiple directory levels above the native project.
Stop looks only in a bounded, flat per-user index at
`$CODEX_HOME/design-with-ai/gate-index/` (default: `~/.codex/design-with-ai/gate-index/`); each project has one record with
absolute proof/source paths and gate timestamp. These are local metadata,
not credentials or prompt text. Hints older than 48 hours are ignored and
old records are pruned on the next write; the index has a hard item cap.
Stop must still establish the active user turn, an unambiguous native source
root under the current working tree, the canonical findings ledger and a
real current immutable proof, then independently run `checkProof()`.
An index entry **alone** can never certify a UI or a successful gate.
When two distinct current native projects qualify, no arbitrary choice is
made. If filesystem access or turn identity is absent, Stop fails
conservatively with a truthful incomplete result rather than inventing
execution evidence.

This is **not** permission to accept a guessed path, arbitrary stdout,
an older turn's proof or an unrelated workspace. Non-native workflows still
prefer explicit command events. If neither typed proof nor a current
canonical native artifact is available, `NO_GATE_COMMAND` remains a truthful
observability limitation, not evidence that the gate never ran.
On `Stop`, the hook verifies the current turn's gate proof.

This **does not depend on `transcript_path`**: Codex documents that field as
nullable and warns that transcript JSONL is not a stable hook interface.
The old transcript reader remains a fallback for older or partially installed
configurations.

1. Load the per-turn state keyed by hashed session/turn/project identity.
   Ignore any stale earlier-turn gate commands. When that state is missing,
   try the legacy transcript-based method if available.
2. The skill interprets the original request and determines applicable risk.
   Natural-language heuristics are compatibility signals for older/no-tool
   turns, not a parser for art, asset requests or creative methods. A modifying
   runner call, or a successful project patch after skill activation, activates
   the existing completion check even when prompt wording is unclassified.
   A skill read alone in a read-only turn does not. Explicit structural routes
   and the existing runner's `--require-structural` flag require v2; a later
   ordinary proof does not undo a same-turn structural invocation. An actual
   v2 receipt is always structurally verified. The optional hook does not
   infer edits from shell source, acquire new write authority, or detect edits
   the host never reports. The protected consumer's independent policy and
   actual-diff requirement remain unchanged.
3. Check gate commands in the current turn for an explicit
   `run-iteration-gate.mjs --receipt ... [--baseline ...] --proof ...`
   invocation and inspect the proof with the already-shipped
   `run-iteration-gate.mjs` `checkProof()` validator.
4. Bind a Git project's tracked and untracked source files (including
   HTML/CSS/TS and small UI assets) to a content-derived SHA-256 snapshot at
   gate execution. For Gitless native work, use `--source-root` to bind an
   explicit source directory without repairing an invalid ancestor `.git`.
   Stop compares the current source snapshot, receipt,
   baseline, ledger, optional final native render screenshots and validators
   to the recorded proof. A code change
   **after** a green gate, such as a late font fix in `ui/index.html`,
   invalidates the earlier evidence even if all other gates passed.
   Re-run the full iteration gate with a **new** proof output path after
   the final code/evidence change.
5. Permit `COMPLETE` only for a current, input-bound, valid COMPLETE proof.
   Successful proof checking now reruns the receipt/ledger validator. The
   optional local hook has no enrolled consumer authority by default; it
   cannot authenticate a protected structural COMPLETE or replace a trusted
   CI check. If missing/untrusted, timed out, or unable to observe the turn,
   its status is not an independent acceptance. Keep the one-retry boundary.
   For an IMPROVE receipt with an otherwise valid `PARTIAL` / `NOT_VERIFIED`
   proof, use `repair-loop-controller.mjs` on the current receipt and frozen
   baseline: if it selects `REPAIR_SOURCE`, `VERIFY_CURRENT`, `RERENDER`,
   or `RUN_GATES`, request one *targeted* continuation rather than treating
   PARTIAL as done. A missing final render/manifest is actionable even if
   all known UI findings have been marked resolved.
   An evidence-backed blocked or stalled task may end with explicit PARTIAL.
   This cannot guarantee a full autonomous loop: `stop_hook_active` still
   caps the hook to one request; the agent must perform the bounded loop
   proactively within its own original task.
6. Otherwise request one Codex automatic continuation asking it to run
   the real validator and produce/verify proof. If `stop_hook_active` is
   already true, allow termination to avoid a loop. This is a bounded
   self-correction opportunity, **not** silent success.

Example ordinary prompt:

> Improve the existing UI using design-with-ai. Preserve the current identity.

The operator should not need to specify a gate command each time.

## Local Stop runtime diagnostics

Once this hook is installed and trusted, **the hook process itself** writes
a small, local JSONL entry for each Stop check to:

```text
<active CODEX_HOME>/design-with-ai/stop-events.jsonl
```

On Windows PowerShell, inspect the latest entries after a normal design task:

```powershell
$codexHome = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { Join-Path $HOME ".codex" }
$log = Join-Path $codexHome "design-with-ai/stop-events.jsonl"
Get-Content $log -Tail 15 | ForEach-Object { $_ | ConvertFrom-Json } |
    Format-Table at, decision, cause, proof, nativeIndex, retry, transcript -AutoSize
```

Each record contains only timestamp, decision, an allowlisted cause, retry
flag, transcript scan state, presence of a user-turn boundary and skill file
reference, number of candidate gate commands, a coarse proof outcome, and an
allowlisted `nativeIndex` rejection category.
**No prompts, tool commands, tool outputs, paths, session IDs, tokens, or
full receipt contents** are written. The event timestamp helps correlate
with the local Codex session, but does not authenticate that an event was
triggered by Codex rather than a manual simulation.

When `proof=NO_GATE_COMMAND` but the native gate has already written its
private index, use `nativeIndex` to distinguish the actual rejection point,
without creating another proof or guessing from the missing tool event:

- `INDEX_CWD_DISJOINT`: a fresh index hint is outside the Codex workspace.
  The index is shared across turns; this status alone does not establish a
  mismatch for this task. Stop reports `WORKSPACE_SCOPE_MISMATCH` only when
  this turn's observed gate command or fresh typed proof hint points outside
  its workspace. Use a Codex session rooted in the actual project, rather
  than rerunning the same gate; the existing gate result remains unverified
  by Stop. The one explanatory continuation limit still applies.
- Indexed Git proofs (including legacy receipts) require the same Git
  worktree, the canonical ledger, and project-local proof inputs under
  `.design-with-ai` or `.codex-scratch`. Matching a Git commit in a different
  worktree is not sufficient. For rooted native desktop proofs the existing
  `.design-with-ai` artifact boundary remains unchanged.
- `INDEX_OUTSIDE_TURN_TIME`: the indexed gate ran before the current
  recorded user-turn boundary or outside the allowed freshness window.
- `INDEX_PROOF_METADATA_INVALID`, `INDEX_PROOF_NATIVE_ROOT_INVALID`,
  `INDEX_PROOF_ARTIFACT_PATH_INVALID`, `INDEX_PROOF_FILES_UNSAFE`:
  the candidate was read but rejected by a specific proof/root/filesystem
  guard before `checkProof()`.
- `INDEX_UNAVAILABLE`, `INDEX_EMPTY`, `INDEX_RECORD_INVALID`: the
  index directory or its entry could not be used.
- `INDEX_PROOF_ACCEPTED`: a native artifact candidate passed preliminary
  path, root and turn guards. A later `checkProof()` failure still cannot
  be called a verified gate.
- `INDEX_AMBIGUOUS_PROJECTS`: more than one distinct current native
  project matches. Do not choose a random project.

This field never includes paths, prompt content, session IDs, process IDs,
hashes or tool output. It is evidence about *why the Stop hook rejected*
a proof hint, not evidence that the UI passed visual verification.

Key outcomes:

- `BLOCK` / `MISSING_VERIFIED_GATE_PROOF`: current modifying design turn
  lacks a verified gate proof; Codex should request one continuation.
- `BLOCK` / `ACTIONABLE_PARTIAL_CONTINUATION`: current IMPROVE turn has a
  valid incomplete proof but an existing finding still needs a real repair,
  current verification or matched rerender. The one Codex continuation must
  attempt this action rather than asking the user to restart the task.
- `ALLOW` / `VERIFIED_COMPLETE` or `VERIFIED_INCOMPLETE`: gate proof was
  valid and matched the declared verdict.
- `ALLOW` / `RETRY_LIMIT_NOT_VERIFIED`: the one permitted correction was
  used, but no passing proof was found.
- `ALLOW` / `NO_TURN_BOUNDARY`, `READ_ONLY_OR_OUT_OF_SCOPE`, or
  `SKILL_NOT_OBSERVED`: the hook ran but did not classify this as a
  modifying design-with-ai turn.
- `TRANSCRIPT_UNAVAILABLE` or `TRANSCRIPT_SCAN_ERROR`: inspection
  could not establish the current turn; the hook fails open.
- `proof=RECEIPT_CHANGED`, `BASELINE_CHANGED`, `LEDGER_CHANGED`,
  `WORKTREE_CHANGED`, `VALIDATOR_CHANGED`, or `PROOF_TOO_OLD`:
  precise source of stale gate evidence. `WORKTREE_UNBOUND` means an older
  proof never captured a project source snapshot. Each triggers a final
  gate rerun; the diagnostic journal records only the error code, not paths
  or source content.
- `proof=PROOF_MISSING`, `PROOF_INVALID`, `WORKTREE_UNAVAILABLE`,
  `RENDER_ARTIFACT_CHANGED`, `RENDER_SOURCE_STALE`, or `RENDER_EVIDENCE_CHANGED`,
  `VALIDATOR_NONZERO`, `INCOMPLETE_NOT_DISCLOSED`, or `PATH_REJECTED`:
  additional reasons a candidate cannot certify completion.

Per-turn checkpoint files are stored separately under
`$CODEX_HOME/design-with-ai/turns/` (default: `~/.codex/design-with-ai/turns/`). Filenames are hashes, and prompts,
credentials and tool output are not stored. Candidate receipt/baseline/proof
paths can appear in these private ephemeral checkpoint files because Stop
must validate their contents. Entries expire after 48 hours. These private
checkpoints are **not** part of the privacy-minimal diagnostic journal.

The diagnostic log includes `transcript=NATIVE_TURN_EVENTS` when the Stop
hook used the more reliable official turn hooks.

Journal size is bounded to 256 KiB plus one 256 KiB predecessor
(`stop-events.previous.jsonl`). Logging failures never change Stop
decisions. To disable local journaling, start Codex with
`DESIGN_WITH_AI_STOP_DIAGNOSTICS=0` in its environment. Removing the
journal files deletes their local history.

A missing journal is **not conclusive**: the hook may be untrusted, disabled,
not invoked, unable to write, or running an outdated installed copy.
Check `/hooks` and the installed script version before drawing a conclusion.

## Verification

Run the deterministic Node regression tests:

```shell
node --test skills/design-with-ai/tests/codex-stop-gate.test.mjs
node --test skills/design-with-ai/tests/install-codex-stop-gate.test.mjs
node --test skills/design-with-ai/tests/stop-diagnostic-journal.test.mjs
node --test skills/design-with-ai/tests/project-source-snapshot.test.mjs
```

In Codex, `/hooks` shows whether the hook is loaded and trusted. A
single-shot task with missing proof should be continued once by Codex; a
read-only audit should not. Check the actual host transcript and the
generated `--proof` output after the run; do not infer activation merely
from a green test in the Hub repository.

## Limitations and failure boundaries

- **Host dependency:** If the user has not installed/trusted this hook,
  nothing is enforced. A shared skill cannot unconditionally install hooks
  in a different workstation.
- **Turn-state dependency:** `UserPromptSubmit` and `PostToolUse` must also
  be trusted and enabled. If neither native checkpoint nor usable transcript
  is available, Stop fails open to avoid blocking unrelated tasks. A missing
  transcript alone is not sufficient to bypass the gate.
- **Limited correction:** Codex marks an automatic Stop continuation with
  `stop_hook_active`. It is honored as a one-retry limit. The agent can
  still end with unresolved findings and a truthful incomplete verdict.
  Continuous repair is the skill-level within-turn loop, not repeated Stop
  blocks. A host without the trusted hook cannot enforce this final guard.
- **Proof scope:** The proof validates receipt structure, current input
  hashes, a bounded Git-workspace source-content fingerprint, and observed
  validator subprocess result. It includes tracked/untracked source code and
  small UI assets, but intentionally excludes ignored files, generated
  screenshot/report directories, untracked ignored files and large video
  assets. An overlarge source file triggers explicit inability to certify
  rather than a guessed pass. It does not authenticate
  screenshots, prove the baseline was recorded before edits, prove real
  TikTok uploads, or prevent a malicious actor from forging local JSON.
- **Hook precedence:** Multiple matching hooks execute. Another Stop hook
  returning `continue:false` takes priority over this hook's block.
- **False positives/negatives:** Prompt and tool-use classification is
  conservative. General UI work where the skill is never loaded may not
  be recognized. Conversely, a prompt mentioning the skill can cause one
  correction even if the project lacks suitable rendering tools.
- **Not release enforcement:** For fully automated delivery, a project CI
  check must independently require fresh gate evidence and real UI tests.
  Do not present this local interactive Stop hook as an organization-wide
  security or release policy.

Official Codex reference: https://developers.openai.com/codex/hooks

Do not combine this hook with an unbounded repeated custom Stop blocker.

### Structural Git workspace discovery

For structural web/Git projects run the gate at the actual repository root,
without --source-root selecting only src. A subtree cannot bind assets,
authoring sources, scripts, or configuration outside it. The full Git
fingerprint hashes tracked and eligible untracked bytes; bounded binary
assets up to 64 MiB use chunked hashing, with a 512 MiB total budget and
the existing 16 MiB text-file cap. Exceeding a budget remains unverified.
Place the receipt, ledger baseline, proof and referenced evidence within
the canonical project-local .design-with-ai directory. A Git-mode structural
gate records a bounded lookup hint in the existing per-project index
(the native index also supports this mode). Stop independently verifies
the actual Git root, canonical ledger, artifact locations, current source,
current turn and proof; it never certifies a different worktree. If the
actual Codex cwd is disjoint, the mismatch still blocks. Do not rewrite
Git metadata or move/recreate old proofs to bypass a scope failure.
