# Integrated candidate release acceptance

Scope: [PR #131](https://github.com/MasynNay/aftertone/pull/131). This is a review checklist, not an authorization to deploy. The previous exact head `6fc179d` passed [48218755401](https://github.com/MasynNay/aftertone/actions/runs/48218755401), including saved artist shortcut corrections. Exact head `6ac131c` passed [48357585057](https://github.com/MasynNay/aftertone/actions/runs/48357585057): Node/build, Chromium and Firefox; deployment skipped. New regression `115a374` asserts catalog outage retry leaves audio paused, Play available and continuous listening stopped; fresh CI required. Synthetic provider only; #2 remains open pending authorized live checks.

| Gate | Evidence required | Current status |
| --- | --- | --- |
| Node and static build | Current exact-head green workflow | Prior outage regression passed; backup protection pending |
| Chromium and Firefox | Current exact-head synthetic provider/browser smoke | Prior outage regression passed; backup protection pending |
| Mobile and keyboard | Automated narrow-screen/keyboard tests plus physical iOS Safari and Android/desktop acceptance | Prior synthetic CI passed; physical devices pending |
| Backup and recovery | Restore, quota rejection, cancel, Undo, malformed input; real cross-device round trip | Automated baseline exists; manual acceptance pending (#5) |
| Provider outage | Throttle, timeout, unavailable preview, cancel and retry; authorized real-provider check | Automated baseline exists; live verification pending (#2) |
| Media permissions | Written permission or applicable terms review for public use of recordings, metadata, artwork and lyrics | Unresolved (#3, #126); do not infer permission from technical access |
| Candidate review | Reconcile PR #121/#122/#127–#130 with consolidated #131; avoid duplicate merges | Review pending |
| Release | Separate scheduled release workflow; confirm exact reviewed head and deploy smoke | Not authorized or performed here |

Physical acceptance: use a clean browser profile and existing profile with backup; verify first-listen guidance, playback blocked recovery, keyboard/voiceover, 320px and portrait layout, reduced motion, all Taste Map sections, collection and missions. For recap, verify Start, automatic completion, manual Next, actual vote and Undo, Reset, Clear, and that the saved state and preview budget stay independent. Use synthetic media for automated checks; perform live provider checks only where authorized. Record the device, browser version, date, exact commit and observed results; leave unavailable checks pending.

No public release is implied by a green synthetic workflow.

Additional acceptance: from Collection, prepare a saved artist search, edit or cancel it, then submit deliberately. Verify no playback or saved-state change on draft creation, keyboard focus, collection filter/sort preservation, and challenge isolation.

## Consolidation review (December 9)

| Original PR | Candidate treatment | Review action |
| --- | --- | --- |
| #121 | Indexed catalog/cache and mobile sizing ported | Compare to consolidated #131; no duplicate merge |
| #122 | Preview budget and swipe guard ported | Original reports merge conflict; review consolidated implementation |
| #127 | Static API fixes included in candidate base | No duplicate merge |
| #128 | Taste Evolution integrated | Verify same-view and comparison regressions |
| #129 | Discovery Trails integrated | Verify drilldown and date filtering |
| #130 | Sound DNA integrated | Verify disclosure and accessibility regression |
| #126 | Rights documentation/outreach remains separate | Review actual permissions; never infer authorization |

All seven original PRs remain open; #131 is a draft and currently reports mergeable. Do not treat this as approval. During physical acceptance, focus recap Reset and mission Change while a preview advances, verify keyboard activation cannot rate a song accidentally, and ensure Sound DNA disclosure stays open during a same-view redraw. Verify editable artist shortcut does not trigger initial top-up or preview prewarm. Record actual observations with exact commit and browser version.

## Backup protection follow-up (December 9)

Exact head `8d75392` passed [48367711257](https://github.com/MasynNay/aftertone/actions/runs/48367711257). New stale-confirmation and full-profile readback safeguards require fresh CI. Verify rejected writes restore all affected keys, visible feedback and focus, same-file retry, and v1 preservation of newer optional keys. Physical cross-device transfer remains pending. Native localStorage is not atomic across tabs; do not claim complete concurrent-write protection.

## Backup confidence review (December 10)

Exact head `6a0dc98` passed [48646738623](https://github.com/MasynNay/aftertone/actions/runs/48646738623), including duplicate identity and vote-loss regressions. Deployment skipped. New Check Backup is read-only, separate from Restore Backup; verify valid/invalid/legacy files, comparison warnings, current damaged-profile disclosure, no dialog, no storage mutation, no provider traffic, focus return and narrow viewport wrapping. Three Node regressions and shared Chromium/Firefox browser scenarios added. Fresh exact-head CI and physical-device acceptance required. No claim of cross-tab atomicity or provider authorization.

## Navigation and backup lifecycle (December 10)

Exact head `4ade8d3` failed [48664648123](https://github.com/MasynNay/aftertone/actions/runs/48664648123) at Firefox mission return focus after 619/619 Node tests, static build, Chromium and Firefox backup checks passed. New changes make view navigation/mission jumps immediate and mission selection idempotent, and invalidate delayed backup operations across navigation. Require fresh exact-head CI including the original mission pointer return, repeated keyboard selection, delayed check/restore reads, unchanged storage and recovery focus. Physical-device testing and authorized live-provider checks remain pending; do not deploy on partial success.
