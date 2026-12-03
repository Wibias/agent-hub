# Central DWA authority coordinator (opt-in)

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
The real signer custody, protected registry/event intake, before-first-write
host integration, independently observed runtime tests, human review and
required-check publishing must be implemented and verified in a disposable
authorized pilot before activation. A synthetic signed fixture proves the
contract, not the physical independence or production readiness of operators.
Missing dependencies leave the original structural iteration PARTIAL.
Do not use a newly enrolled policy or signature to repair an old pre-edit
chronology gap; the first eligible iteration starts from the actual current
baseline with authority enrolled before new production edits.
