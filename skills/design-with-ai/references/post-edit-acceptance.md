# Post-edit scope reconciliation and acceptance

Use only for an already implemented, same-target structural PARTIAL with
historical approved direction and frozen product/ledger evidence. This route
does not authorize an edit, reopen the design choice or replace protected
pre-edit authority. Load the complete applicable verification contract before
any new completion claim.

## Use the documented tool interface first

For this route, both the parent and independent reviewer use the documented
CLI arguments and structured results of the installed helpers directly.
Do not read their implementation source or reconstruct their internal checks
as routine context. Use --help only for a missing invocation detail. Inspect
only the relevant source when a concrete execution error, undocumented
result, contract ambiguity, integrity concern or explicit code-review task
requires it. Mandatory reference reads, evidence inspection and existing
verification requirements remain unchanged. The reviewer independently
checks the actual images and semantic mapping, not the helper implementation.

## Read-only triage

Use the known receipt, proof, baseline and canonical ledger. Run:

    node SKILL/scripts/reconcile-design-scope.mjs status --receipt RECEIPT --baseline BASELINE --ledger LEDGER --proof PROOF --project-root PRODUCT

Pass the original --source-root and --render-evidence when the proof used
them. The helper calls the existing proof checker; it does not rerun product
tests or capture screenshots. It reports LOCAL_FINDINGS_CLOSED or
LOCAL_FINDINGS_OPEN only for a valid current source-bound PARTIAL, with
the actual recorded render, functional and experience gates. Closed findings
are not a full product PASS. EVIDENCE_INVALID_OR_STALE means repair the
specific evidence failure before relying on that proof. A successful status
command is diagnostic, not completion.

If the scope mismatch is purely a canonical identifier correction, proceed
below. A missing historical protected pre-edit observation cannot be repaired
retroactively. A genuinely changed scope, content, design, baseline binding
or selection needs a new authorized iteration under the ordinary route.

## Mechanical reconciliation (no new browser tests)

Use the original decision record containing the packet, decision and existing
checkpoint, not a reconstructed record. Freeze the exact existing canonical
findings baseline and original receipt. Supply an explicit JSON array
of {from,to} surface ID pairs. Map every original target one-to-one to its
canonical ledger route, even unchanged IDs; at least one must differ.
No fuzzy aliasing, merge, split, omission or widening.

For a new package use the helper's prepare mode:

    node SKILL/scripts/reconcile-design-scope.mjs prepare --original ORIGINAL --mapping MAP --baseline BASELINE --ledger LEDGER --receipt RECEIPT --artifact-id NEW_ID --historical-root ARCHIVE --output-dir NEW_DIRECTORY

The output directory must be new, outside the historical archive, in private
task-owned evidence storage. Only verified referenced bytes are copied.
The helper writes direction-set.json after mechanical checks. A failed
preparation may leave partial files in that new directory; do not treat them
as a prepared packet or overwrite/reuse the directory.

For an existing candidate use inspect:

    node SKILL/scripts/reconcile-design-scope.mjs inspect --original ORIGINAL --candidate CANDIDATE --mapping MAP --baseline BASELINE --ledger LEDGER --receipt RECEIPT

The exact allowed changes are a fresh artifact ID, affectedScope.targets,
stateMatrix.surfaceId, contextProofs.surfaceId, and adding the exact
previously missing findingsBaseline binding. A different existing frozen
binding is rejected. All candidate, brief, state, inventory, scene, recipe,
consistency, image, source and historical capture identities must be unchanged.
The existing concept verifier checks transitive artifact bytes, paths and
PNG dimensions; canonical ledger prefix and current receipt coverage are
checked using existing ledger functions. Unbound extra images are not promoted
to historical proof. No source or runtime record is relabeled.

## Independent review and exact owner confirmation

Use the same arguments with brief instead of inspect. Give the independent
read-only reviewer only the subject hash, packet hash, required actual image
paths, artifact count and the bounded question: is this exactly the same
product surface and design, with only canonical IDs corrected? Open the actual
required images before reading rationale. Then inspect the exact mapping and
original/candidate packet, relevant scene/recipe and mechanical report. Focus
on semantic equivalence, scope completeness and any concrete residual visual
weakness. Do not redo the mechanical hash/ledger code or rerun product tests.
Prior review observations can be reused when the actual reviewed artifact
identity is corroborated; request only missing observations and confirmation
of the exact new subject. Do not manufacture a reviewer result.

A scope PASS is not a craft, accessibility or experience PASS. Preserve
concrete residual quality observations from the reviewer in the durable
review reason or linked review transcript and carry them into the next
applicable current-state experience assessment. Distinguish historical
concept weaknesses from observed current product defects. If current
inspection confirms a new defect, use the existing findings-ledger workflow;
otherwise retain it as an unverified lead, not a resolved finding. Do not
reopen closed findings or invent repair work merely to finish a scope-only
correction. Do not omit a residual observation from the handoff or upgrade
any gate because the scope review passed.

Record the actual independent review as a separate JSON:
{schemaVersion:1,kind:"POST_EDIT_SCOPE_REVIEW",subjectHash,reviewerRunId,
implementerRunId,channelRef,inspectedImages,verdict,reason}.
Distinct actual actors and read-only review are required; verdict is PASS
or REVISE. inspectedImages records the actual required images inspected, not
a copy of a desired list. The checker verifies shape and coverage, not actor
authenticity. Retain the genuine transcript/channel. Use inspect with
--review REVIEW. If PASS, present the exact new subject, corrected route,
unchanged selected direction and historical limitations to the owner.

After an actual attributable explicit confirmation, record a separate JSON:
{schemaVersion:1,kind:"POST_EDIT_SCOPE_CONFIRMATION",subjectHash,reviewHash,
selectedDirectionId,ownerResponseRef}. Use the exact returned reviewHash.
Run inspect with --review REVIEW --owner OWNER. Never infer confirmation
from a previous decision on different bytes or write a new
DESIGN_PRE_EDIT_CHECKPOINT. The result POST_EDIT_SCOPE_RECONCILED records
the post-edit reconciliation only. The record is mechanically validated,
not authenticated; retain and corroborate the real owner response.

Exit 0 is a valid diagnostic (including REVIEW_REQUIRED or
OWNER_CONFIRMATION_REQUIRED); exit 1 is rejected review or stale proof;
exit 2 is invalid input/evidence or technical failure. None is COMPLETE.

## Use confirmed reconciliation in ordinary assembly

Do not re-request a confirmed owner choice, rebuild concepts or rewrite the
original decision/capture metadata. Pass the original record, exact frozen
baseline and the existing corrected packet to the ordinary assembler:

    node SKILL/scripts/assemble-state-evidence.mjs --preflight --receipt RECEIPT --record ORIGINAL --baseline BASELINE --reconciled-scope CANDIDATE --ledger LEDGER

The helper reads scope-map.json, post-edit-scope-review.json and
post-edit-scope-confirmation.json beside CANDIDATE and rechecks the exact
confirmed subject. If the receipt has subsequently changed, add
--historical-receipt ORIGINAL_PARTIAL. A successful preflight reports
POST_EDIT_SCOPE_RECONCILED and READY_FOR_CAPTURE, not completion.

For assembly, place a new draft receipt and capture manifest alongside
the corrected packet; reuse original artifact bytes. Use the same options
(without --preflight), --historical-receipt ORIGINAL_PARTIAL,
--captures MANIFEST --bundle FRESH_FILENAME --project-root PRODUCT.
The original decision record, historical receipt and runtime observations
remain unchanged. The review request uses the canonical route and exact
reconciliation subject. Reuse an actual review only when its reviewed
subject and observations are corroborated; ask the independent reviewer
only for missing material observations. Use the ordinary final gate with
the exact baseline and canonical ledger. This route cannot qualify signed
protected acceptance.

Finish all mechanical corrections and available product checks in the
current authorized task. Do not stop merely because a validator initially
returns PARTIAL or a receipt needs assembly. If actual evidence remains
unavailable, identify the exact missing observation or incompatible source
identity and explain its effect on product confidence. Report completed
product work separately from incomplete evidence. Never ask the owner to
repeat a continuation prompt for unchanged inputs.

## Closure and optional protected acceptance

Report these independent facts without upgrading any gate:

- Local evidence: current source-bound proof, open findings, actual gates.
- Scope reconciliation: exact subject, review and owner confirmation status.
- Historical pre-edit authority: UNVERIFIED if missing; never backdate it.
- Protected acceptance: NOT_VERIFIED until the existing protected gate passes.

A scope-only correction may close its administrative issue while the original
structural iteration remains PARTIAL. For ordinary local completion, retain
that historical record and use the reconciled scope, exact current evidence,
actual independent review and ordinary gate. Do not invent missing historical
captures or approvals. Signer enrollment is not needed. If protected COMPLETE
is explicitly required,
start a fresh genuinely authorized iteration with the actual current baseline,
base-approved authority and real pre-edit observation before any future
production edits. Preserve the earlier PARTIAL and its history. Do not invent
a cosmetic edit solely to launder the historical acceptance. Do not use the
new record as a DIRECTION_DECISION or pre-edit checkpoint or feed it to the
protected gate as an alternative authority.

## Consumer authority setup (explicit opt-in, owner-controlled)

Do not enter this section for ordinary DWA work or as an automatic next step
following a local PARTIAL.

For central AgentHub GitHub consumer registration and trusted host integration,
use the documented workflow in `references/authority-coordinator.md` instead
of inventing a project ID or signer setup. For an independently managed
consumer outside that coordinator, retain the setup below.

Read the enrolled independent acceptance section of
references/codex-stop-enforcement.md for the existing protected host contract.
The helper prepares only the conservative zero-exemption public-key policy:

    node SKILL/scripts/consumer-authority-setup.mjs draft --project-id PROJECT_ID --collector-public-key COLLECTOR_PEM --reviewer-public-key REVIEWER_PEM

Use separately controlled Ed25519 SPKI public keys supplied by real enrolled
actors. The collector observes actual chronology/runtime; the independent
human reviewer performs final visual/functional inspection. Verify identities,
custody and both fingerprints with the owner out of band. Do not create two
keys under the implementer's control or request/share private keys. The output
DRAFT_NOT_ENROLLED contains exact policyText and policySha256. Present the
policy and fingerprints for explicit approval; only then persist the exact
text in .design-with-ai/consumer-policy.json through a separate governance
change on the protected base. Do not overwrite an existing approved policy
or remove exemptions without a separately approved policy change.

The existing base-only consumer check must be wired by a trusted coordinator
using exact event base/head, approved verifier code and required branch rules.
Enrollment alone is not deployment or a functioning signing service.
After the separate policy change is accepted, check the exact immutable base:

    node SKILL/scripts/consumer-authority-setup.mjs inspect --repo PRODUCT --base BASE_SHA --head HEAD_SHA --policy-sha256 APPROVED_HASH

BASE_POLICY_MATCHED means only the expected bytes and distinct enrolled
public keys are present in the base policy. Candidate-only enrollment,
missing policy, changed bytes and invalid keys do not pass. Provision and
verify the actual independent services and required check separately, on
a disposable authorized pilot. This setup cannot repair a historic pre-edit
gap or grant completion. No private-key generation, signing, trust changes,
commits or publishing are performed by the helper.
