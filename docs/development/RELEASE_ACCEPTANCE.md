# Integrated candidate release acceptance

Scope: [PR #131](https://github.com/MasynNay/aftertone/pull/131). This is a review checklist, not an authorization to deploy. The previous exact head `46336b4` passed [48216595676](https://github.com/MasynNay/aftertone/actions/runs/48216595676), including the corrected recap. New artist shortcut changes require fresh exact-head CI.

| Gate | Evidence required | Current status |
| --- | --- | --- |
| Node and static build | Current exact-head green workflow | Pending on artist shortcut head |
| Chromium and Firefox | Current exact-head synthetic provider/browser smoke | Pending on artist shortcut head |
| Mobile and keyboard | Automated narrow-screen/keyboard tests plus physical iOS Safari and Android/desktop acceptance | Prior synthetic CI passed; physical devices pending |
| Backup and recovery | Restore, quota rejection, cancel, Undo, malformed input; real cross-device round trip | Automated baseline exists; manual acceptance pending (#5) |
| Provider outage | Throttle, timeout, unavailable preview, cancel and retry; authorized real-provider check | Automated baseline exists; live verification pending (#2) |
| Media permissions | Written permission or applicable terms review for public use of recordings, metadata, artwork and lyrics | Unresolved (#3, #126); do not infer permission from technical access |
| Candidate review | Reconcile PR #121/#122/#127–#130 with consolidated #131; avoid duplicate merges | Review pending |
| Release | Separate scheduled release workflow; confirm exact reviewed head and deploy smoke | Not authorized or performed here |

Physical acceptance: use a clean browser profile and existing profile with backup; verify first-listen guidance, playback blocked recovery, keyboard/voiceover, 320px and portrait layout, reduced motion, all Taste Map sections, collection and missions. For recap, verify Start, automatic completion, manual Next, actual vote and Undo, Reset, Clear, and that the saved state and preview budget stay independent. Use synthetic media for automated checks; perform live provider checks only where authorized. Record the device, browser version, date, exact commit and observed results; leave unavailable checks pending.

No public release is implied by a green synthetic workflow.

Additional acceptance: from Collection, prepare a saved artist search, edit or cancel it, then submit deliberately. Verify no playback or saved-state change on draft creation, keyboard focus, collection filter/sort preservation, and challenge isolation.
