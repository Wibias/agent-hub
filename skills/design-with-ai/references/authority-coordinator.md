# Central DWA authority coordinator (opt-in)

**Frozen experimental path.** Ordinary DWA completion does not require this
infrastructure. Do not extend or deploy it during routine design work. Existing
explicit protected requirements remain unchanged.

Use this reference when enrolling a GitHub consumer or connecting an actual
trusted pre-edit/final acceptance host. Routine design work and read-only
PARTIAL triage do not load it. The portable coordinator is a library and
public-metadata CLI, not an installed privileged service or signing endpoint.

## Existing authority boundaries

AgentHub's GitHub Delivery Authority issues narrow, short-lived, redeemable
P-256 mutation grants after its own Windows Hello and policy checks. Memory
Review Authority has separate P-256 service identity, protected state and
review-purpose challenges. Neither signature proves DWA pre-edit observation,
native product tests or a human experience review. Do not reuse their keys,
grants, operator enrollment, ACLs or signature endpoints for DWA. The existing
DWA Ed25519 contract remains unchanged.

For a Windows x64 deployment, use the existing protected-service architecture
as a design reference, not as permission to install or extend another
service. Ordinary same-user agent processes must not control either signer,
the approved registry, trusted event intake or protected output. A separate
collector and reviewer must actually be independently controlled. Two labels,
two keys in one agent-controlled directory, or two processes run by the same
untrusted principal do not establish that independence. Do not broaden the
existing threat model or create extra Windows accounts.

## Register a project once

Obtain the immutable repository ID and owner/name from an authenticated
GitHub event or the owner's trusted API client. Never derive the numeric
ID from a repository name, remote URL, checkout path or agent statement.
Use the documented CLI:

    node SKILL/scripts/dwa-authority-coordinator.mjs identify --repository-id ID --repository OWNER/REPO

The project ID is github:ID; the repository name is canonicalized to lower
case. The name is also bound to the registration: an actual rename/transfer
needs an owner-reviewed registry update, not automatic aliasing. This command
does not authenticate its inputs or enroll a project.

After separate operators have supplied their actual public Ed25519 SPKI keys
and their stable externally verified actor references, prepare:

    node SKILL/scripts/dwa-authority-coordinator.mjs draft --repository-id ID --repository OWNER/REPO --collector-actor COLLECTOR_ID --collector-public-key COLLECTOR_PEM --reviewer-actor REVIEWER_ID --reviewer-public-key REVIEWER_PEM

The draft contains a registration, exact policyText, and both key fingerprints.
The coordinator reuses consumer-authority-setup.mjs. Its initial registry
supports the conservative zero-exemption policy only. Existing approved
exemptions or key changes require a separate reviewed governance change;
do not overwrite an existing policy. A registered project is not thereby
qualified for protected completion.

The owner-controlled coordinator stores an approved registry with
{schemaVersion:1,projects:[registration,...]}. It must be provisioned from
a trusted source outside the candidate repository and ordinary agent write
access. Each project binds exact repository ID/name, stable project ID,
collector/reviewer actor refs and public keys, and exact policy byte hash.
A given actor or key may serve the same role across projects, never opposite
roles. Actor refs are canonical lowercase identifiers; verifying that two
refs represent separate real actors and establishing custody is an operator
responsibility. There is no automatic trust on first use.

After separate explicit approval, merge the exact draft policy into the
protected base. The owner/trusted operator must approve both the registry
and the actual policy change. Check the exact event commits with:

    node SKILL/scripts/dwa-authority-coordinator.mjs inspect --registry REGISTRY --repository-id ID --repository OWNER/REPO --repo TRUSTED_REPO --base BASE_SHA --head HEAD_SHA

REGISTRY_BASE_MATCHED is only a metadata match. The local CLI has no
protected write release, signing or completion command. It accepts a
caller-selected registry only for diagnosis; never use its output as
authentication. The registry cannot approve a candidate-only policy, a
different repository, a different policy hash or a cross-role key.

## Trusted host integration contract

The host imports dwa-authority-coordinator.mjs from approved code, passes a
trusted registry and authenticated repository event
{repositoryId,repository,base,head} and a trusted Git object store or isolated
candidate checkout as repo. Repository IDs are decimal strings, full commit
IDs are mandatory. Never use candidate-provided event identity, registry,
verifier code or signers. The existing base policy validator remains the
authority for the immutable Git object.

- Before releasing actual production writes, the independently controlled
  collector observes the actual current source, before images/runtime,
  frozen ledger, independent concept review and genuine owner decision.
  Reuse the existing pre-edit capture identity and authority subject
  contract in structural-authority.mjs. registeredPreEditSubject(options,
  {baselineSha256,preEditCaptureHash}) derives that exact subject using the
  registered base. The collector signs it only after observing those facts
  before the first production edit. verifyRegisteredPreEdit checks the
  registered policy and collector envelope for the same measured hashes.
  PRE_EDIT_SIGNATURE_MATCHED is not a write release; it deliberately returns
  mutationAuthorized:false. The host must enforce its own protected
  mutation boundary and corroborate chronology. The current optional
  Codex pre-edit guard is still local and unsigned; it is not that host.
- At the final gate, use the existing state and product-test inspectors,
  actual human experience review and receipt/ledger/input hashes.
  registeredFinalSubjects(options,inputs,state) derives the canonical
  final subjects. Follow the signed envelope chain, distinct actor roles,
  assertions and validity windows in codex-stop-enforcement.md. The caller
  must independently measure the inputs; author claims are not observations.
  Run product code without any signer access or signing secrets.
- evaluateRegisteredConsumer(options,{proofOptions,createProof}) first
  binds the trusted registry to the exact event/base and then delegates to
  the existing protected-consumer-gate API. It does not introduce another
  completion gate or change the receipt, source, image, test, chronology
  or independent-review requirements. Only the canonical gate's current
  VERIFIED_COMPLETE result can establish protected acceptance. A genuine
  NOT_APPLICABLE is still not visual acceptance. Use a protected, trusted
  check publisher to bind the verdict to the immutable event head.

## Disposable Windows key-custody qualification (not enrollment)

The Windows-x64 lab in authority-host/windows is a separate, default-OFF
build-and-test fixture. It never uses real project keys or policies. Two
restricted LocalService SCM services have distinct service SIDs and fixed
lab-only state roots. The staged executable, Node runtime, worker and
nonce challenge are administrator-controlled. Per-role ACLs and inherited
OWNER RIGHTS limit implicit owner permissions, including where both
services share the LocalService account SID. The worker signs only a
domain-separated synthetic custody witness, not a DWA authority envelope.
There is no network listener, pipe, general signing endpoint or production
installation mode.

The existing decision-lineage CI's Windows Node 24 job runs the disposable
SCM harness. It creates both roles, checks actual peer file and access-control
denials, tests a restricted non-admin token of the same runner account,
restarts both services with fresh nonces, verifies distinct stable public
fingerprints and removes the services/state. The ordinary local test suite
checks the witness contract, role/nonce binding, incomplete key state and
pin tampering. It does not claim operating-system isolation. Never run the
SCM harness on an operator's workstation; a native build or fixture result
does not establish protected service custody. File ACL isolation is not
process-memory isolation, trusted observation, independently controlled
human approval or a protected mutation boundary. Do not enroll lab keys.

A production host needs separate operator-controlled signing custody,
protected process identity/memory/IPC and verified observation and review
channels. A LocalService SID and the custody lab by themselves cannot
establish those properties.

The coordinator has no private-key generation/import, arbitrary sign
endpoint, registry writer, live service installer or permission changes.
The separately hosted operator signing core below provides only the
role-bound observation/signature protocol, not the protected runtime.
The real signer custody, protected registry/event intake, before-first-write
host integration, independently observed runtime tests, human review and
required-check publishing must be implemented and verified in a disposable
authorized pilot before activation. A synthetic signed fixture proves the
contract, not the physical independence or production readiness of operators.
Missing dependencies leave the original structural iteration PARTIAL.
Do not use a newly enrolled policy or signature to repair an old pre-edit
chronology gap; the first eligible iteration starts from the actual current
baseline with authority enrolled before new production edits.

## Operator signing core (separate trusted host)

The operator-side module authority-host/operator-signing.mjs is not an
agent tool or a service endpoint. It implements the existing three-stage
Ed25519 envelope protocol. A separately administered role host imports the
approved module and supplies its own trusted registry, authenticated event,
immutable source/evidence access, role-local key and independently verified
observation channel. Never load a private key into Codex, a product process,
a candidate CI job, or the ordinary user account's agent-accessible runtime.
There is no signing CLI, automatic approval or production installer.

The initial supported pre-edit signing path is a clean checkout of the exact
enrolled base in the same physical source root that the collector will
observe through final verification. Do not enroll an already edited legacy
workspace to obtain a retrospective PRE_EDIT_CAPTURE. Freeze the complete
current canonical findings ledger and bind its exact baseline bytes in the
decision packet. Construct a before-only bundle
{schemaVersion:1,decisionRecord,captures} with exactly one real BEFORE capture
per frozen state (including applicable transition frames), approved concept
evidence and the genuine owner and independent review records. Store the
bundle and referenced evidence beneath the consumer evidence directory.

Use inspectSigningStage(options,{stage,paths,prior}) for the exact mechanical
observation brief. options are the same trusted registry, event and repo as
the coordinator. For PRE_EDIT_CAPTURE, event.head must equal event.base,
paths contains absolute bundle, baseline and canonical ledger paths, and
prior is empty. The before-only inspector reuses the actual state/image/
runtime checks, requires the current source digest and current complete
frozen ledger, and returns PRE_EDIT_BYTES_MATCHED, never final MATCHED.
For FINAL_RUNTIME and FINAL_EXPERIENCE, use absolute receipt, baseline,
ledger and renderEvidence (null where absent) paths from the exact clean
candidate checkout. Supply prior={preEdit} or prior={preEdit,runtime}
respectively. The source, native freshness, state matrix, ledger, proposed
COMPLETE receipt, product evidence and human review contract must match.
This is pre-signing eligibility only; not a new acceptance gate.

Call signObservedStage(options,request,{actorRef,privateKey,confirmObservation})
inside the independently controlled role host. The enrolled collector signs
only PRE_EDIT_CAPTURE and FINAL_RUNTIME; the enrolled reviewer signs only
FINAL_EXPERIENCE. The role-local private KeyObject must match the pinned
public key. confirmObservation is an actual trusted host integration, not
an agent-supplied JSON reply. It receives the exact mechanical brief, hash,
fresh random challengeId and required assertion names. The collector must
have independently observed the real facts; the reviewer must have
personally conducted the read-only review of the actual images and
functionality. A rejection or missing observation must not sign.
Use the independently signed operator confirmation protocol described
below. Unsigned callback results are not accepted. A reused response,
changed evidence, changed event, wrong role/key, missing/invalid
predecessor or unconfirmed assertion is rejected.
The challenge is limited to 30 minutes. The host clock issues pre-edit
envelopes valid for at most 7 days, final envelopes at most 24 hours and no
longer than their predecessors. Never refresh a pre-edit signature after
production edits to extend its life. The operator host retains the genuine
observation/approval transcript and exact challenge and envelope hashes in
its protected audit state. The transport callback cannot authenticate a person by itself; the
separate pinned operator credential and genuine review remain required.

Before the first actual production write, the external protected controller
calls verifyCurrentPreEdit(options,paths,attestation) while the workspace is
still locked to the exact base. It independently rechecks source, complete
before evidence, ledger and enrolled signature. CURRENT_PRE_EDIT_MATCHED
does not release any write: mutationAuthorized is always false. Only the
external controller can enforce a race-free mutation boundary and a
single authorized write session, with protected journal and replay handling.
The existing local Codex guard must not convert this result or a local JSON
file into protected authority. A later clean/reset checkout is not proof
that no prior write occurred.

At final acceptance retain the three envelopes, pass them to the existing
registered consumer gate and require its current VERIFIED_COMPLETE result.
SIGNED_OBSERVATION has completionEligible:false, including the final human
signature. It cannot replace that gate. Never sign a receipt simply because
its declared tests or images passed mechanical checks.

The core is exercised end-to-end in temporary Git repositories with
synthetic keys, captures and observation callbacks. This qualifies the
protocol and its negative paths, not real operator identity, protected
service execution, actual capture chronology or product quality. Do not
deploy until the native protected process/IPC, registry and event intake,
operator approval channel, write controller, isolated test execution and
trusted check publisher are independently verified. Real role enrollment and
the host's protected key lifecycle remain separate owner-controlled work.

## Authenticated operator confirmation and single-use pre-edit reservation

The operator signing core requires options.operatorCredentials, a separate
protected enrollment {schemaVersion:1,operators:[{actorRef,publicKey},...]}.
Its actor set must exactly cover the trusted coordinator registry. Operator
credentials are canonical Ed25519 SPKI public keys, distinct from all
service keys and from every other operator's credentials. Provision these
public pins from independently identified actors out of band. Do not
generate real operator private keys in the collector, reviewer service, agent
runtime or candidate CI. A key pin cannot by itself establish the real
person's independence.

The role host calls signObservedStage with its own service key as before.
The observation callback transports the exact brief and challenge to the
separately controlled operator application, which reviews the real evidence
and returns {payload:{challenge,decision:"APPROVE",channelRef},signature}.
The challenge binds the canonical review hash, fresh nonce, registry
credential digest, project/event commits, policy, actor, role, stage,
assertions and exact 30-minute UTC validity window. Sign the domain-separated
bytes from operator-confirmation.mjs operatorApprovalBytes(payload) using
the separately held operator key. A plain JSON assertion, unrelated service
key, other actor's credential, different subject, rejection, expired
challenge or previous approval cannot authorize signing. The service
rechecks the evidence and operator pins after receiving the response.
It retains the signed operator approval and hash with the resulting
authority envelope in protected audit state. This is cryptographic
credential authentication, not an installed interactive operator client
or proof that an authenticated actor actually performed a human review.

For the initial one-session-per-base protected controller policy, call
authority-host/pre-edit-reservation.mjs reservePreEditRelease(options,paths,
{envelope,operatorApproval},{journalRoot,runId}) at the actual write
boundary. journalRoot is the one persistent, preprovisioned, protected
journal directory shared by all controller instances, outside the
candidate workspace; never choose it from agent arguments. Hold the
exclusive OS-enforced workspace lock throughout. The reservation rechecks
the complete current before-only bundle, canonical ledger, enrolled
pre-edit signature and matching independently signed operator approval
at its original signing time. It publishes an exclusive, flushed record
keyed by immutable repository ID and base commit, and rechecks the
current evidence. Any existing marker, including a corrupt/incomplete
one, blocks a second reservation even after process restart, re-signing
or checkout reset. Do not remove markers or retry against a fresh journal.
A failure after publishing is consumed and requires explicit trusted
recovery. The initial policy intentionally disallows parallel or
subsequent write sessions from the same project/base.

PRE_EDIT_RESERVED still returns mutationAuthorized:false. The host must
actually keep the product and journal inaccessible to agent writes before
authorization, control the transition and entire write session, and
validate the protected launch and recovery protocol before deployment.
File flush/restart tests do not establish power-loss rollback resistance
or protection against an administrator; do not claim those properties.
The local Codex hook must never interpret this record as an authorization
to bypass the OS boundary.

## Native write-boundary pilot (hosted Windows CI only)

The disposable SCM harness also qualifies the connection between the
canonical pre-edit reservation and a narrowly scoped operating-system
write. It creates a third restricted LocalService service SID with an
administrator/SYSTEM-only service control DACL. The writer is a fixed
native test operation, not a Codex process or general command executor.
The controller, staged verifier, journal and synthetic source root are
under administrator-controlled ACLs. The controller consumes the real
reservePreEditRelease result while holding a file lock in the protected
journal. It then temporarily grants only the writer SID content-write
rights to the fixed app.js fixture, invokes the service, and restores the
original file DACL in a finally block.

The test exercises an invalid signed approval, the successful one-shot
reservation, actual writer access before/during/after release, ordinary
same-account nonadministrator denial (including SCM control), denial of
writes outside the single file and denial of access to the private key
files/journal. After restoring the synthetic source to its base bytes,
a new controller process must reject the already consumed reservation.
The hosted harness removes all temporary SCM services and files.

This is synthetic qualification only: the fixture is not a real product
iteration; neither its signatures nor its chronology can be enrolled.
Native builds and local denial of direct controller activation do not
prove the positive SCM path. A passing hosted test would establish the
specific fixed-file ACL transition, not arbitrary Codex execution,
descendant process isolation, protected production signer execution,
an authenticated interactive operator client, real human independence,
or crash-safe revocation. A controller failure after granting the ACL
can leave that fixture grant present; the fixed demand-start writer
has no ordinary-user SCM control, and subsequent controllers refuse
preexisting write access. Production recovery, process-lifetime control
and fail-closed revocation after crashes remain required. Do not run
this CI harness on an operator's workstation or deploy it as a service.
