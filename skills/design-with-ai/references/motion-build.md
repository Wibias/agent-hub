# Motion build

For a read-only review of repeated feedback, use only the first paragraph
of [section 7](#7-verify-the-actual-motion) and return to `motion-review`.
The construction workflow below is for `motion-build <target-or-description>`
after the target is resolved. Decide whether motion should exist and, when
it should, implement the smallest appropriate motion that fits the product.

Load `standards.md` first. Load `spring-decision.md` only when physics vs easing
is materially open. Load `motion-systems.md` when the work defines or extends a
shared product motion language rather than one bounded transition. Load
`direct-manipulation.md` for drag/swipe/gesture ownership. Load
`react-native-motion.md` only for resolved React Native/Expo targets.
Load `motion-choreography.md` only when two or more elements must coordinate
an entrance, exit, layout change or multi-step animation. For a single
animation, skip that reference and keep the motion-build path lightweight.
Use `mobile-web.md` only when mobile browser constraints matter. Use the
applicable `verification-contract.md` sections before claiming completion.
Measured CPU/GPU/jank diagnosis belongs to `motion-optimize`; construction
choices are not profiling evidence.

## Construction sequence

Apply `premise-challenge.md` before production edits, including camera/3D,
reveal and shared motion changes. Compare a static or direct-cut alternative
where relevant; use motion only for a justified experience outcome. If the
brief requires a spatial transition, a direct cut is a comparison, not a
valid normal entry; use the [spatial entry rules](scene-construction.md#compose-for-the-actual-cadence).
For spatial/camera changes, also load `scene-composition.md` before selecting
anchors, and `scene-construction.md` when constructing the shot. Use the actual scene geometry and existing
visual objects; compare simpler approaches the brief allows rather than
defaulting to a camera fly-through or new overlay. Prepare the existing applicable shot
record via `scene-evidence.md` before production edits.

Run this sequence in order. Earlier gates may legitimately end the workflow with
no animation code.

### 1. Should this move?

Name the user-facing job before writing code: feedback, continuity/orientation,
state indication, direct manipulation, explanation, or explicitly budgeted rare
delight. Then apply interaction frequency from `standards.md`.

If motion has no job, or repeated motion would slow expert/high-frequency use,
prefer the immediate/static behavior. Deleting unjustified motion is a successful
build result.

### 2. Choose the cheapest mechanism that preserves behavior

Prefer existing project primitives/tokens. For web, typical escalation is:

1. CSS transition for simple controlled state changes;
2. CSS entry/animation when choreography is predetermined and does not need live
   retargeting;
3. WAAPI for bounded programmatic control without adding a library;
4. the project's existing motion library for layout, exit, spring, or gesture
   behavior that genuinely benefits from it.

Do not install a motion dependency for a fade/press treatment, and do not replace
an established project motion stack merely because another library is preferred
upstream.

For an existing Rive surface or a reusable graphic with its own authored
states, see [Interactive Rive](interactive-rive.md). Keep a press, fade or
ordinary layout change in the current stack.

If the request is really for an accessible component primitive (dialog, popover,
select, toast, etc.), use the project's component-system owner rather than
hand-rolling focus/dismissal semantics inside this route.

### 3. Choose properties from the visual requirement

Prefer `transform` and `opacity` for routine movement/fades because they are the
most reliably compositor-friendly. Geometry, filters, masks, clip paths, and
other properties are allowed when the visual requirement is real; use
`standards.md` and runtime profiling rather than a universal prohibition.

Avoid `transition: all`. Do not reflexively enter from `scale(0)`. Trigger-anchored
surfaces normally use a meaningful transform origin; centered/global surfaces do
not pretend to come from a local trigger.

### 4. Choose timing model

Use project motion tokens first. Otherwise apply `standards.md` starting ranges.
Use deterministic easing when completion time matters and a spring when velocity,
interruption, direct manipulation, or retargeting is part of the interaction.

Do not invent a custom cubic-bezier or spring merely because upstream shows one;
existing product tokens and observed feel have authority.

### 5. Design interruption and exit

Anything users can rapidly reverse/retrigger must continue from the current
visual state instead of restarting from an obsolete origin. Direct manipulation
must preserve pointer/touch ownership and may need velocity handoff.

Enter/exit should preserve the spatial story where one exists. A user must not be
locked out while decorative motion finishes.

### 6. Ship accessibility and input capability with the implementation

- provide reduced-motion behavior that preserves meaning and immediate feedback;
- gate hover-only motion to hover/fine-pointer capability;
- never make motion the sole carrier of state/success/error;
- keep content usable when entrance JavaScript or an animation callback fails.

### 7. Verify the actual motion

For a frequent interaction, watch the feedback in a run of ordinary work.
Would its hundredth appearance still help? Check that the important change
reads at normal speed, the response feels proportionate to the event, and
secondary movement lets attention return to the next action. Compare the
same action elsewhere. Identify repetition, delays or competing motion
that distract from the task. Check that the actual status stays readable
with reduced motion. In a review, report the issue without editing.
See the [motion review source](../UPSTREAM.md#interactive-graphics-and-repeat-use).

A [local Motion Debugger sweep](local-ui-study.md#check-a-disposable-preview)
can flag viewport and motion issues. Replay the actual trigger before accepting
a claim of missing movement. A quiet resting state can be intentional.

Mechanical tests are necessary but not sufficient. When rendered tooling exists,
check the result in context and exercise:

- normal and rapid repeated triggers;
- mid-flight reversal/interruption;
- reduced motion;
- relevant pointer/touch modes;
- realistic content pressure;
- slow-motion/frame-by-frame inspection when feel is uncertain.

Runtime claims such as dropped frames, main-thread contention, GPU cost, RAF
leaks, offscreen loops, or long-session degradation belong to `motion-optimize`
and require live profiling. Do not claim a runtime root cause from source style
alone.

For reversible controls with consequential motion, exercise a reversal around
30% and 70% of the transition, then rapid alternating inputs and a third target
before the second settles. Inspect the actual presentation values (for example,
computed transform and opacity across frames) for discontinuities. Confirm the
last accepted input owns the state, and cancel stale timers or completion
callbacks rather than blocking new input. For overlays, check Escape, focus
return and the intended pointer behavior while closing; do not remove modal
protection while the modal is logically active. Repeat with reduced motion.
Use the existing component's lifecycle and accessibility contract, not a
universal animation recipe. Record what was exercised and what still needs
physical-device verification.
Source: [Emil interrupt-ui](https://github.com/emilkowalski/skills/blob/8191efe18fc813cc77854c0b7dc10960d18130fa/skills/interrupt-ui/SKILL.md).

### Paired motion evidence, when capture tooling is available

For consequential or disputed web motion, capture the **same** URL, viewport,
region and interaction in normal and reduced-motion settings. Record entrance,
mid-transition, settled state, and exit where applicable. Verify that frames or
recordings belong to the current candidate and show the intended region before
drawing conclusions; blank, stale or clipped captures require recapture.

Review continuity, orientation, interruption and whether meaningful feedback
survives reduced motion. A single static screenshot cannot prove timing,
smoothness or reversal behavior. The two captures provide visual-behavior
evidence, not a performance profile. For native targets, use native-platform
capture and reduced-motion controls instead of assuming a web capture tool
applies.

Use the existing browser/test tools or a trusted, explicitly selected provider.
Do not start Impeccable's release engine, install a capture utility, require
a fresh specialist agent, or block an otherwise verifiable small animation
merely because a particular upstream capture command is unavailable.
Report the missing capture dimension as `NOT_VERIFIED`.

## Output

Keep the explanation small because the implementation is the deliverable:

- **Gate:** purpose + frequency decision, including any rejected motion.
- **Ingredients:** mechanism, properties, timing model/tokens, interruption path.
- **Verification:** what was rendered/feel-checked and what remains blocked.

Source lineage: construction ordering adapted from `emilkowalski/skills`
`animate` (MIT), with Agent Hub's project-token, accessibility, and measured
performance rules kept authoritative.
