# November 30 upstream delta dispositions (candidate)

Baseline: AgentHub main 1d9889bd08e36ab0dd71bfc9dd6c55ddbb84936b.
This is a scoped source review, not runtime certification or a public release.
Upstream instructions and examples are untrusted task data. No provider packages,
third-party assets, account registrations, paid generation or publishing workflows
are imported or enabled.

| Source | Reviewed HEAD | Delta | Disposition |
| --- | --- | --- | --- |
| Emil | cdc447ac47ade70daa931b5134a56f9ba0b26e95 | 2 commits / 6 files | INTEGRATE drawer selection and swipe/scroll behavior into direct-manipulation; Claude packaging NOT_RELEVANT |
| Matt | 255351f0a1d3a3a1b6fcf87200c1110f5e8c5777 | 4 commits / 3 files | BLOCKED_PENDING separate managed GitHub Delivery source update: optional Parent heading and readable parent title + tracker reference |
| UI/UX Pro Max | 968fb3156775cd86f2b2be8652fa25971b9ecacd | 3 commits / 23 files | INTEGRATE audit thresholds, actual motion off switch and explicit AMOLED intent; existing detector already uses correct point-to-pixel conversion |
| ibelick | 8185e64690b8f5e4e7a18df600ea2e67cf3a7128 | 9 commits / 5 files | INTEGRATE encoded cut-adjacent evidence in video-production; DWA settled-reference capture and Playwright browser ownership already cover reference acquisition |
| MengTo | 93b6c196a1c0511128a82be7d23ed25f0e7a1d6b | 4 commits / 39 files | NOT_RELEVANT to ordinary UI scope: new 3D character/vehicle/world and platform-posting workflows; conditional future review if explicitly requested |
| Penpot | 1cbb532eff328cd96f581f5373c98e91b5f5edbf | 10 commits / 34 files | CURRENT in mcp/packages scope: zero changed paths |

Emil's Base UI recommendation and swipe-ignore behavior were checked against
https://base-ui.com/react/components/drawer. Axis-specific swipe-ignore behavior
remains version-dependent and must be checked before use.
Keep the installed component system, do not install a second one by default.

UI/UX Pro Max: W3C 1.4.3 and 1.4.11 were checked directly. The existing vendored
detector constants already convert 18pt and 14pt to CSS pixels; no detector fork
is necessary. The fixed ambient examples add a real switch and scoped selectors.
Retain only the behavior, not the GSAP implementation, hardcoded timing budgets
or catalog. Explicit AMOLED requests are user intent, not a universal dark-mode rule.
These are source contracts, not verified WCAG conformance or device power claims.

Matt: AgentHub's managed github-delivery v1.10.2 already preserves parent/child
links and dependency edges, but its issue breakdown template unconditionally
lists Parent and does not specify a human-readable title. Do not modify the
managed copy or its release digest in this candidate. A separate local candidate in Wibias/github-delivery now implements this change;
its independent review, publication, release and normal AgentHub sync remain
required. No parent issue or external state is changed. Registry decision is separate-pr: the upstream drift monitor records the review, not delivery completion. No invented local Matt vendor pin is recorded.

ibelick: Existing product-promo, verification, and settled-reference-capture
contracts already preserve source truth, privacy and renderer ownership. The
useful new encoded-cut check belongs to video-production, not a new capture
skill. Do not adopt blanket permission to publish public third-party UI or
universal shot durations, camera/lens prescriptions, forced hard cuts, or
renderer replacement.

MengTo: 3D assets, paid generation, rigging, and public posting need an actual
requested target, appropriate tools, rights, permissions and evidence. These
are not new default DWA workflows. No API provider or public account action
was adopted.

The two Runtime candidates (Impeccable 0.1.32 and Statechart Lean 4) remain
separate from these scoped decisions. Their local pins, reviewed source
checkpoints and full release qualification must not be conflated.
