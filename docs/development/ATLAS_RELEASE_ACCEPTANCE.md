# AFTERTONE Atlas release acceptance

This is an operator checklist, not a claim of completed certification. Keep the verified integrated branch and Atlas feature branch separate until all applicable release gates are accepted.

## CI and deployment
- [ ] Exact final candidate SHA passes syntax, all Node tests, static build and full Chromium/Firefox smoke suites.
- [ ] Review six synthetic-data Atlas visual artifacts: network, journey and retrospective at 390px and 1440px.
- [ ] Confirm that both Pages artifact upload and deployment require refs/heads/main and a non-PR event. Feature branch workflow_dispatch must run verification only.
- [ ] Verify the production deploy environment and Pages configuration. No public deploy before approval.
- [ ] Keep the previous production commit and verified candidate refs for rollback; record the actual deployed SHA after release.

## Real-device acceptance
Use a fresh browser profile with fictional/test data; never clear a real user profile. Test iOS Safari, Android Chrome and at least one desktop browser. Record OS/browser versions, viewport, outcome and any blocking defect.
- [ ] At 320–390px portrait and landscape: open Taste Map, navigate all Atlas sections, use selected network connection and evidence disclosure, check no sideways scrolling.
- [ ] Change all/7/30-day and Keep/Pass filters; verify honest empty state and date scope.
- [ ] Add, reorder, mark/unmark, clear and undo journey stops. Begin a replacement route and confirm stale undo disappears; reload discards tab-only plans.
- [ ] Prepare artist search; verify editable field, no request/preview until explicit action, and existing autoplay behavior is preserved.
- [ ] Open export preview and download journey and retrospective JSON. Compare content, confirm names/milestones are opt-in for retrospective and no raw events or IDs are present. Check local download handling on iOS.
- [ ] Verify browser history/navigation, rotation and background/foreground transitions; check retained session data and audio controls.
- [ ] Test 1k and 5k fictional histories and report responsiveness on actual devices; compare against the CI baseline without treating it as a latency guarantee.

## Accessibility acceptance
- [ ] Keyboard only: Tab/Shift+Tab, Enter/Space, focus visible, no traps, clear/undo focus and return from search.
- [ ] VoiceOver on iOS/macOS and/or NVDA on Windows: confirm section headings, pressed filters, expanded disclosures, announced journey count and evidence; verify graph has usable native controls with no duplicate SVG announcements.
- [ ] Check actual 200% browser zoom and system enlarged text; verify content and controls remain reachable. CI root-text enlargement is not equivalent to browser zoom.
- [ ] Review light/dark themes and forced-colors/high-contrast mode. Automated sampled ratios do not establish site-wide WCAG conformance.

## Provider and rights acceptance
- [ ] Verify the current supported providers on the actual intended deployment, without requiring listener API keys. Record observed availability and graceful fallback behavior.
- [ ] Review current terms and authorization for catalog metadata, artwork, preview streaming, attribution, caching and public distribution. Mocked browser fixtures do not establish these rights.
- [ ] Verify rate-limit/outage handling and explicit user playback; no automatic query or audio on preparation of a journey search.
- [ ] Confirm release notes accurately identify provider limitations, local-only reports, tab-only journey and lack of report import.
- [ ] Do not represent a provider as available or authorized without evidence. Resolve unresolved rights questions or disable affected integrations before public release.

## Release decision
Record reviewer, date, candidate SHA, CI URL, manual-device results, provider decision, remaining known issues and explicit approval. Only then integrate the feature and verify the combined exact head; deploy from main after acceptance. Do not merge overlapping historical PRs independently.
