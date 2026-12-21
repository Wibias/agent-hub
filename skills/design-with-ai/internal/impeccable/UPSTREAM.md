## Selective upstream adoption (2026-12-21)

Two `skill/` changes from upstream `main` at
`ba1ff6f68a9f5ac8b0ef3275214765a0ec41a83f` are adopted on their own:

- Windows launcher: upstream commit `4290013a3cadc2a1b865b2405cd7fa987e7d4c49`
  (pbakaus/impeccable#2236) calls `%SystemRoot%\System32\certutil.exe` by its
  full path, because an MSYS2 NSS `certutil` earlier on PATH hashes nothing.
  The local CMD blob `fea2b372dcf88300c2b251219ec4157f0fde1325` becomes
  `111c8ba18e4e69c9dbd0382ca4564669c0ab653e`. The Windows workflow now puts a
  fake `certutil.cmd` first on PATH during the pinned probe.
- `reference/harden.md`: the Turkish and Azerbaijani casing paragraph from
  upstream commit `5e9cf9db` (PR #2264).

The engine pin stays at 0.1.36 and the registry's `reviewedCommit` is
unchanged: this is not a review of the whole repository. Not adopted: the
`design-sidecar stamp` step in `reference/document.md` (needs a newer engine),
the Pi and DSH plugin bundles and their `reference/hooks.md` lines, the
`live-browser.js` wording changes, and Loop, Pro, login and upload work.

## Local JavaScript security changes (2026-12-20)

The Live server includes the installed detector and screenshot library in the
token-protected script. It initializes both on demand and keeps the standalone
routes for older clients. It accepts poll and lease durations from 1 through
600000 milliseconds. The local `scripts/live-browser.js` Git blob changed from
`4ab37e343e4f330106f101a2143f4f8d219110e1` to
`dc6844b092d419938fc05b1f5ddb916ea5e1cecd`. The native engine pin stays at 0.1.36.

The local source readers preserve boundaries between markup fragments, decode
one layer of entities and compare variant IDs literally. The browser detector
has local differences elsewhere in its generated rules. To refresh just the
shared HTML check, copy the section from `function checkHtmlPatterns(` through
the end of `stripHtmlToText` in `scripts/detector/rules/checks.mjs` into the
matching section of `scripts/detector/detect-antipatterns-browser.js` before the
Section 4 heading. The provider test `impeccable-source-boundaries.test.mjs`
checks this section byte for byte.

## Impeccable 4.13.16 / engine 0.1.51 qualification candidate (2026-12-15)

**Disposition: `BLOCKED_PENDING` for adoption; `NOT_VERIFIED` for native DWA Live.** The current AgentHub engine pin stays at 0.1.36. This review records candidate evidence; there is no binary, launcher, hook, route, scanner, or registry change.

### Provenance

- [Skill tag `skill-v4.13.16`](https://github.com/pbakaus/impeccable/releases/tag/skill-v4.13.16) points to `df119e726bdb4cb2d3a86a9c45b91eaaaabb5135`. The npm `latest` tag resolved to 4.13.16 during the review although the GitHub release title still says beta. Its tagged `scripts/VERSION` is 0.1.51; do not combine this skill tag with 0.1.52 just because the engine is newer.
- [Engine tag `engine-v0.1.51`](https://github.com/pbakaus/impeccable/releases/tag/engine-v0.1.51) points to `e81dfa807df36b00ac5f10a8a66f2c8d8eefa623`. All five hashes in the skill-tag manifest matched the official binary asset digest fields and published checksum sidecars. The Windows x64 download matched `3a1faf4a05ad96092cc7cbe3c3799cf044802f0d2fd743fc2de14f85c8fe6b1a`; Linux x64 matched `0354725e3ddf16801514decb27d0a21d41c2451b524608065f07689cfa57c3d8`.

### Evidence and integration decisions

| Scope | Candidate result | Disposition |
| --- | --- | --- |
| Optional engine and release manifest | Windows x64 and Linux x64 (Ubuntu under WSL) reported `impeccable-engine 0.1.51` through copies of the unchanged Hub launchers using an isolated cache. Main, doctor and Live help ran on both hosts. A deliberately wrong Windows manifest digest was rejected with exit 127 before an executable was published to the fixture cache. | `BLOCKED_PENDING`: keep reproducible candidate evidence; do not advance the installed or registered pin in this review. |
| Native source detector | On a synthetic local HTML fixture, `detect --json` reported the expected WCAG contrast warning and returned the findings exit code without changing the source. | `NOT_RELEVANT` to an engine-only replacement of the bundled JS detector. This is not detector parity or calibration. |
| Native browser startup | Isolated headless Chromium loaded the native Live script on a loopback fixture. The DESIGN.md panel initialized and rendered its missing-context state; the fixture heading and action remained present. No external browser requests were observed, and no existing profile was used. | `BLOCKED_PENDING`: panel startup did not demonstrate end-to-end DWA command ownership or editing. Keep the existing Live gate. |
| Tagged launchers and host integration | The tagged launchers add upstream OpenAI plugin hook discovery, opt-out and uninstall paths. AgentHub already owns its explicit hook migration and verification. The tests used the local launchers, not those tagged launchers. | `ALREADY_COVERED` for AgentHub-owned hook handling. Do not copy upstream installer, trust or account behavior into DWA. |

Before adopting, finish relevant runtime and independent Skill Ratchet evidence for the actual candidate revision and handle upstream registry freshness separately. Native Live, generate, authenticated migration, account/upload paths and other platform binaries remain outside the verified scope. Do not infer this candidate is unsafe because it is unqualified, or qualified just because it boots.

---

# Impeccable engine 0.1.36 candidate (2026-12-05)

Windows launcher follow-up (2026-12-17): the local CMD blob
`61db5af5fee082bdcf3cea34b17000a02dcf144a` was replaced by
`fea2b372dcf88300c2b251219ec4157f0fde1325`. File attributes now distinguish an executable
under a directory junction from a directory itself. A local Windows test
reproduced exit 127 before the change and passed afterward; missing paths and
directories still fail closed. No change to the POSIX launcher, engine pin,
release manifest, or Native Live qualification.



Local launcher adaptation (2026-12-11): selectively adopt the explicit
`IMPECCABLE_BIN` fail-closed behavior from upstream `skill-v4.13.8`
(`246123e2cff965b81ae1faafcacd793fb3fea470`) without importing plugin hook
installation, trust, or removal logic. The original 0.1.36 launcher blobs
`5e6217e90ecf4ebabd2ec69c80a80493a863c9fa` (POSIX) and
`ad1f899f693e794909297096bfde39b68e9fc9ff` (Windows) now have explicitly adapted
local blobs `067a49de046187f08b7827154525262cc84894c8` and
`61db5af5fee082bdcf3cea34b17000a02dcf144a` respectively. The release manifest
and active engine pin remain unchanged. This is not qualification of 0.1.42
or a new hook authority. Linux launcher regression tests reproduce the prior
failure and pass after adaptation; Windows runtime evidence remains required.

Active engine version: `0.1.36`. Official `engine-v0.1.36` resolves to
`a0be9b89757255af91a8fdde409fff14c8f60c9c`. The matched stable
`skill-v4.13.2` resolves to `179c3919db60d1b097268e241c96cd198698a929`.
Copy only VERSION, the checksum manifest and both launchers from that skill
tag. All five hashes match both the engine release asset metadata and its
published checksum sidecars. The inspected Windows x64 download hashes to
`c6165ba071f56b5c622b00b8d7c59a60945fe6933e69cf882d26cf6942b9e2d1`.
Engine 0.1.37 pairs with CLI 4.13.3 beta and is not adopted here.

The Windows launcher excludes the working directory when resolving executables
and skips the unversioned home engine if it does not match the pinned version.
The POSIX launcher also rejects the stale home version. Native Windows tests
confirmed the new pinned engine with a verified 0.1.33 home binary present,
ignored working-directory command shims, and rejected a changed checksum with
exit 127. Native loopback token checks, traversal rejection and shutdown passed.
A clean Chromium profile initialized the Rust overlay without changing the app
fixture, but it still shows `/impeccable document`. Native Live remains gated;
no upstream browser script, new Loop commands or account/upload actions are
adopted. This does not qualify signed-in consent migration or a production rollout.

The separate [upstream drift review](../../../../docs/upstream-reviews/2026-12-05-pr493-drift.md) records the current source checkout without changing the historical vendor pin or qualifying Native Live.

---

# Impeccable engine 0.1.33 privacy-fix candidate (2026-11-30)

Historical engine version: `0.1.33`. The earlier 0.1.32 and 0.1.31 records are historical. Engine tag engine-v0.1.33 resolves to 96898ff7d76c9705e79e066f80a12853450b4f18; skill tag skill-v4.12.1 resolves to 4192acd317acc338a5e2a931eec6ba483af81698. All five official asset SHA-256 values match the tagged skill manifest; the Windows x64 artifact c65f668ed800d3aca6dc9a443aa1c84c6d6d3d2e5fa86a73795ec8ec01304366 was downloaded and verified. Both launcher blobs remain unchanged. Native Windows launcher, token/source confinement and clean shutdown with failed post-stop request passed; real isolated Chrome initialized the overlay and preserved the product DOM. The panel still advertises /impeccable document, so native Live remains NOT_VERIFIED. All seven upload switches were off in an isolated unsigned-in profile. This does not establish signed-in consent migration or Linux qualification.

Upstream #1706 removes the repository parent-folder field from uploads, rechecks applicable upload consent immediately before sending, clears switches on sign-out under their lock, and checks the prototypes switch for prototype uploads. These are source-reviewed upstream changes, not local signed-in account migration evidence. DWA does not enable cloud/account/upload/MCP registration or native Live/generate routes. Retain the existing command ownership gate and independently qualify any permitted executable path.

---

# Impeccable engine 0.1.32 candidate (2026-11-30)

Historical engine 0.1.32 candidate, superseded by 0.1.33; the 0.1.31 record below is also historical. Engine tag `engine-v0.1.32` resolves to `4238c08186485be8fe1a98582078322b7392fe92`; skill tag `skill-v4.12.0` resolves to `e8bb44356318379e054dc61c46b1340060945d4f`. The tagged skill manifest matches all five official release asset digests. Windows x64 SHA-256: `97f56fc57d14fee25af6f0656703a0471292ce2319a482c680c71afec06ce0cb`. Existing POSIX and Windows launcher blobs match the new skill tag unchanged.

The upstream skill prose differs only in the version field. Keep DWA as the single owner. The native engine adds local MCP Loop Connect and per-kind upload consent controls; no new sign-in, upload, MCP registration, hook grant, agent installation or cloud route is authorized by this pin. Native Live and generate remain gated; loopback tests do not prove DWA command ownership.

Candidate evidence: Windows release binary hash, launcher probe, read-only CLI help and native Live HTTP token/source-confinement test passed in isolation. A real isolated Windows Chrome smoke also passed: native Live initialized and preserved product DOM, but its panel still advertises /impeccable document instead of the canonical DWA command. The tampered manifest was rejected with exit 127. Linux, complete runtime/consent qualification and independent Skill Ratchet receipts remain pending. Issue #450 is closed, but its closure does not establish qualification of this new candidate. The registry retains its previous reviewed upstream HEAD until the broader source review is finished.

---

> **AgentHub integration overlay (2026-11-27):** This internal provider
> belongs only to `skills/design-with-ai/`, never a separately discoverable
> Impeccable skill. Original skill 4.9.1, engine 0.1.24 and prior engine
> 0.1.28 provenance remain below as historical records. The **optional**
> runtime is now pinned to engine **0.1.31** from the official release.
> Generic DWA workflows do not auto-launch, download, or install it.
> The engine update is **not** a wholesale upstream skill 4.11.1 import
> or proof of full Rust Live/browser/host parity.
>
# Impeccable upstream

AgentHub selectively vendors the explicit Impeccable specialist from
[pbakaus/impeccable](https://github.com/pbakaus/impeccable). Runtime binaries
are **not** included in this repository. The local `SKILL.md` is an intentional
AgentsHub overlay, not a source-byte-identical upstream copy.

## Engine 0.1.31 release sync candidate (2026-11-27)

Active engine version: `0.1.31`. The prior `0.1.28` entry below
remains a **historical** merge/release record, not the active engine pin.
The upstream skill's 4.11.1 methods are still selectively adapted
under canonical DWA ownership, **not** a second discoverable skill.

- Official annotated tag `engine-v0.1.31` object
  `c0340e9edc92cd1130597d9cdf600802217c735b`
  points to commit `ce0733287403d77e1017612ec0bc9f5a9251b52a`.
  Official release was published 2026-11-26:
  <https://github.com/pbakaus/impeccable/releases/tag/engine-v0.1.31>.
- The engine tag's `scripts/VERSION` is `0.1.31`, but its
  **stale source manifest** `scripts/engine-checksums.txt` still lists
  five **0.1.30** binaries. The later `skill-v4.11.1` tag commit
  `2fc5e1459efbbf06d92c7306517c286bf12490cf`
  has the coherent `0.1.31` manifest. Each of its five SHA-256 values
  was compared against the **official 0.1.31 Release asset digest field**.
  Windows x64 SHA-256:
  `f6606bbf6bd8993e2b0dab98261c27659a865e7dcbc775986d40e8808527ff47`.
  Never import the stale `engine-v0.1.31` source manifest.
- The internal `scripts/VERSION`, `engine-checksums.txt`,
  `impeccable` POSIX launcher and `impeccable.cmd` Windows launcher
  are **byte-identical Git blobs** to the exact `skill-v4.11.1` tag.
  The Windows/POSIX launchers now carry upstream download-error
  reporting and stale-staging cleanup. The POSIX launcher also handles
  Windows backslash-delimited hook invocations. Review deletion
  boundaries and verify failure/negative paths before release.
- Rust binaries are downloaded only through an **explicit** internal
  engine invocation with pinned hash verification, never committed to
  AgentHub. Internal DWA-owned JS detection, hooks and Live/browser code
  are separate from the Rust binary and do **not** prove full parity.
- Required qualification: real Windows x64 and Linux x64 pinned launch
  and read-only CLI probes, forged-checksum cache refusal and staging
  boundaries, Windows hooks, JS Live loopback and actual Chrome browser
  coverage for the final combined revision, followed by two independent
  strong/weaker Skill Ratchet reviews. The existing DWA permission and
  source-integrity gates cannot be bypassed by an upstream release.
  External uploads, sign-in, Loop hook trust grants and background
  refresh behavior are **not enabled** by this engine sync.

State: **pinned source and hashes; full runtime and model qualification
pending**. Do not equate a successful binary probe with product acceptance.

## Engine 0.1.28 upgrade candidate (2026-11-23)

Active engine version: `0.1.28`. The previous engine `0.1.24` pin remains
documented below as historical provenance. The original selectively vendored
skill contract remains `4.9.1` plus reviewed, explicitly adapted 4.10 methods;
this is an **engine release sync**, not an upstream 4.10.0 skill replacement.

- Official upstream tag `engine-v0.1.28`: annotated tag
  `020bfd2fff5ae3be247a506b1e528e522149046d` points to source commit
  `80f576894c6157cd895f749565e8755f8406bce2`. Asset publication:
  2026-11-19. <https://github.com/pbakaus/impeccable/releases/tag/engine-v0.1.28>
- At that source commit `scripts/VERSION` says 0.1.28, but the **stale upstream
  source manifest** `scripts/engine-checksums.txt` still lists 0.1.27 hashes.
  The tagged `skill-v4.10.0` snapshot also embedded 0.1.27. Therefore
  blindly copying that source manifest would reject the 0.1.28 release.
- AgentHub's 0.1.28 checksum manifest is reconstructed from the five **official
  GitHub Release asset SHA-256 digest fields**, one per supported asset, then
  locked by `tests/impeccable-engine-release-pin.test.mjs`. The Windows x64
  release checksum is
  `2fd0b53e8d9554f3f028a258fd958d39bd712b3eb4f1725363966ca2380f8c3e`.
- The Windows `impeccable.cmd` and POSIX `impeccable` release launcher blobs
  are unchanged between this AgentHub internal copy and the exact upstream
  `engine-v0.1.28` tag. Keep their checksum refusal and opt-in boundaries;
  no binary is committed to AgentHub.
- Standalone source-only JS detection remains independent from the Rust
  engine binary. Existing internal JS hook/Live helpers remain AgentHub-owned
  overlays, **not** byte-identical runtime-parity guarantees. The upstream
  `live-browser.js` changed after the prior skill release, but it also changed
  its protocol references to the upstream Rust server: do not overwrite the
  internal JS Live implementation without its own host/protocol compatibility
  tests.
- Release validation: Windows x64 pinned-engine launch/probe, a tampered
  checksum manifest refusal, Windows hook migration and Live loopback tests,
  a real Chrome Live smoke, and source/digest checks all must run for the
  **current PR revision**. A passing binary launch does **not** imply full
  product/Live/browser parity. Skill Ratchet's independent strong and weaker
  review receipts are still mandatory for complete DWA skill qualification.

Status: **binary source/digest pinned, full runtime qualification still
pending**. No new top-level `impeccable/SKILL.md` entrypoint is created.

## Release candidate (2026-11-14)

- Pinned `skill-v4.9.1` and `cli-v4.9.1`: commit `acb4cfe14470b1fdf51e855431af618d936b7db8` (same release commit).
- Source skill version: `4.9.1`; source `scripts/VERSION`: `0.1.24`.
- Engine release `engine-v0.1.24`: commit `6418f185eeceddda2cdb6ea93c5c58c7f319416e`.
- The `scripts/engine-checksums.txt` asset digests match the official
  `engine-v0.1.24` release metadata. Windows x64 binary SHA-256:
  `c4e71217677f53beaabec1cd4823a9bb2587355615f1170cf5508e69be4587bc`.
- Shared files that differ from the prior vendor snapshot are copied **verbatim**
  from the pinned skill release. `reference/foundations.md` was added; the
  Windows and POSIX launchers, runtime-browser helper, release manifest, and
  changed craft reference files are synchronized. Unchanged shared files
  retain their existing Git blobs.
- The local `SKILL.md` advances metadata to `4.9.1` and preserves
  **explicit-only** routing, `design-with-ai` ownership of generic UI work,
  repository instruction-injection handling, correct launcher failure evidence,
  conditional craft-floor loading, and Skill Ratchet qualification.
- New engine capabilities include opt-in `world`, `walkthrough`, and
  `foundations`. They do **not** authorize starting remote/binary processes
  without the selected host's permissions.

**Status: update-pending until test evidence.** Source integrity, a pinned
manifest and structurally valid text are not proof that the Windows binary
launches, that a downloaded artifact is trusted, or that the changed live
browser path behaves correctly. The Windows workflow tests a positive
engine-probe and a tampered-manifest rejection. Skill Ratchet model reviews
and any user-specific native/browser E2E still need their own receipts.

## Verification state and source-file parity

Skill version: `4.9.1`. Engine version: `0.1.24`. Exact runtime verification
is required before declaring the Windows launcher ready. The prior
`cssAuthoring.styleClose` and `ignore_runtime_output` behavior contracts
remain part of the imported engine history and require executable evidence.

Files shared with upstream are copied verbatim from the tagged release, except
for the intentional local `SKILL.md` overlay and the two orchestration
invariants in `reference/critique.md`, restated in plain register
with their reason (2026-12-10 prompt audit); re-apply that wording after a sync. AgentHub-only integration files
have no upstream counterpart and remain under their existing local owners.

## Boundaries and prior history

- Prior candidate: `engine-v0.1.22`, commit
  `90b3072f0f7c9a7a85f64d6dd3db9cd94d364eff`, skill `4.8.2`.
- Earlier complete source pin: `9fadc41729c38fd47d7ae622b501558653f9d2e9`.
- Earlier independent browser patch: `5af4319c4e7a7ee3e2b9fe899bcfb21c6190cb`.
- `skills/design-with-ai/scripts/providers/scan.mjs` still invokes AgentHub's
  independently vendored JS detector, **not** this Rust release binary.
  Do not claim detector parity between these paths.
- `skills/impeccable/scripts/` also contains independent AgentHub integration
  and test helpers, retained unchanged by this release sync.
- Upstream `main` after the pinned release is outside this update. Avoid
  mixing unreviewed post-release commits with the selected source set.
- Regenerate `knowledge/index.json` and `knowledge/INDEX.md` after a
  `SKILL.md` change. Do not declare installation or runtime parity solely
  from a passing source-byte test.
