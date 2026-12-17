## Release engineering: CI resilience and final acceptance — December 15, 2026

Exact prior head `b714ecb` passed 649/649 Node tests and static build in [49642227333](https://github.com/MasynNay/aftertone/actions/runs/49642227333), but Playwright system dependency installation stopped before either browser suite because the runner's preconfigured Microsoft Ubuntu package repository returned HTTP 403. APT refused the repository and exited 100. No application-browser result exists for that attempt. Requested a failed-job retry; subsequent commits may supersede that run under workflow concurrency.

The feature branch workflow now retries dependency installation at most three times, keeps package signature verification and required browser tests intact, and fails closed on persistent installation errors. Both Pages artifact upload and production deployment explicitly require main plus a non-PR event, closing the prior manual-dispatch feature-branch publishing path. Two structural regressions check the workflow guards and required browser steps. Successful PR verification now captures six synthetic Atlas network/journey/retrospective panel screenshots at mobile and desktop widths; Atlas failures capture a diagnostic screenshot. Fresh exact-head CI required. No actual new accessibility results yet.

[Release acceptance checklist](ATLAS_RELEASE_ACCEPTANCE.md) records concrete manual device, assistive-technology, provider rights, visual and deployment gates. The previous complete green checkpoint `ff80dc1` and integrated candidate `bd84437` remain unchanged. No production merge or deployment.

## Release hardening: verified scale baseline and Atlas accessibility — December 15, 2026

Exact prior feature head `ff80dc1` passed [49613028246](https://github.com/MasynNay/aftertone/actions/runs/49613028246): 647/647 Node tests, static build, both complete browser suites and screenshot artifacts. Retrospective preview/download, reversible journey reset, original Collection quick-filter regression, and 1k/5k browser checks passed. Deployment skipped.

Observed synchronous navigation + forced layout on CI at 320px:

| Retained decisions | Chromium | Firefox | Atlas descendants |
| --- | ---: | ---: | ---: |
| 1,000 | 37.3 ms | 64.0 ms | 360 |
| 5,000 | 99.4 ms | 124.0 ms | 360 |

These are individual synthetic-run measurements, not network/paint timings, percentiles, or physical-device benchmarks. Full evidence coverage and unchanged storage verified. No optimization claim beyond the bounded output.

Atlas-only styling improves contrast, rem-based copy and controls, pressed state visibility, focus on native disclosures/headings, forced-colors selected controls, and wrapping of long content. Existing global theme palettes are unchanged. Stale graph selections are rejected; if an exact focused Atlas control disappears during a same-view rebuild, focus falls back to the Atlas heading only when stranded on body. Journey download requires its preview disclosure to be open. Two structural regressions and expanded browser checks sample actual computed colors across all 20 themes (4.5:1 threshold for four text roles), and test 200% root text sizing with expanded Atlas panels and visible disclosure focus at 640px. This is targeted coverage, not full WCAG conformance, actual browser zoom, or assistive-technology certification. Fresh exact-head CI required.

Remaining gates: review new cross-theme and reflow results, actual phone/desktop zoom and screen-reader checks, provider availability/rights, then release acceptance. Feature scope remains frozen. Integrated head `bd84437` stays independently verified and unchanged. No production merge/deployment.

## Release hardening: reversible journey reset and browser scale checks — December 15, 2026

Prior retrospective head `4a8e767` passed 645/645 Node tests and static build, but Chromium halted on an ambiguous shared CSS-class selector in the journey export test ([49608238847](https://github.com/MasynNay/aftertone/actions/runs/49608238847)); Firefox did not execute. Scheduled test repair `84cc9d3` scopes each export preview independently. Its notes were relocated from shared release documentation to this feature-specific file, restoring merge compatibility with the independently verified integrated release candidate. No assertions were removed. Fresh full CI remains necessary.

Implemented deliberate Clear journey / Undo clear journey actions. Undo restores exact stop order and completion marks from a copied, tab-only snapshot, even when a genre label is not exportable. A newly added stop invalidates the old snapshot; reload discards it. Shared challenges block both controls. Saved choices and playlists are unaffected. Two new Node regressions plus browser coverage exercise reset, undo, focus, completion restoration and replacement-route invalidation.

Browser smoke now measures synchronous navigation + forced layout of the actual built Taste view at 1,000 and 5,000 retained fictional choices (5,000 is the current persisted history cap), in Chromium and Firefox at 320px. Logs print elapsed milliseconds and Atlas descendant count. Checks require complete evidence totals, 16 connection disclosures, eight graph edges, six bridge controls, fewer than 500 Atlas descendants, no horizontal overflow, and unchanged session storage. A broad 10-second guard detects gross hangs; this is not a product latency target, network or paint measurement. The 10,000-choice model regression remains separate. Measurements are pending CI and must be reviewed before making performance claims.

Release acceptance:
- [ ] Exact feature-head Node/build and complete Chromium/Firefox suites green, including retrospective preview/download and original Collection filter regression.
- [ ] Record 1k/5k browser measurements, investigate outliers, and measure actual mobile device responsiveness.
- [ ] Verify keyboard-only use, screen reader announcements, 200% text/zoom, narrow displays and theme contrast.
- [ ] Validate live provider availability, playback permissions and redistribution constraints separately from mocked browser tests.
- [ ] Review integrated candidate and Atlas PR together; no independent overlapping merges or deployment until explicitly ready.
- [ ] Publish clear release notes and known limitations after verified acceptance.

Scope freeze: prioritize stability and usability rather than further major feature expansion. Integrated head `bd84437` remains unchanged; no production merge or deployment.

## December 15 — retrospective browser regression repair

- Exact Atlas head `4a8e767` failed [49608238847](https://github.com/MasynNay/aftertone/actions/runs/49608238847) after Node/build and Chromium provider recovery checks passed. Journey JSON preview locator matched both journey and retrospective previews because they share a styling class. Firefox was skipped.
- Test-only correction `84cc9d3` scopes the journey locator to its own export panel and asserts exactly one preview per panel; retains JSON equality and download assertions. Fresh exact-head CI required. No runtime or public deployment changes. Integrated candidate `bd84437` remains verified; live provider, rights and physical-device gates remain open.


## Personal Music Retrospective — December 15, 2026

Exact prior feature head `4a524ed` passed [49601145463](https://github.com/MasynNay/aftertone/actions/runs/49601145463): 642/642 Node tests, static build, Chromium, Firefox and screenshots, including the original Collection quick-facet regression plus repeated pointer/keyboard toggles. Earlier intermittent failure did not recur; its precise root cause remains unconfirmed. The integrated release head `bd84437` remains independently green.

Personal Music Retrospective adds an independent all-retained/7/30-day UTC lens, latest-choice deduplication, Keep/Pass totals, decision-day count, coverage and metadata provenance, distinct identified artists/genres/connections and artists/genres with a Keep. Empty ranges show no rate. Unknown/future timestamps are disclosed and excluded from dated ranges. This is retained evidence, not listening duration or inferred preference scores. The default versioned JSON report contains aggregates only; top five artists/genres by recorded Keeps and separately labeled lifetime milestone group counts are opt-in. No raw events, song titles, track IDs, provider URLs, audio or account data. The local download serializes the exact report snapshot presented in the preview. Options are tab-only; no automatic download or upload, and no import/restore support.

Three new Node regressions cover date boundaries, deduplication, metadata fallback, parity with Atlas totals, privacy defaults, bounded opt-ins, empty windows and escaping. Expanded cross-browser scenarios check keyboard focus, independent filters, preview continuity, privacy toggles, download equality, storage integrity and mobile fit. Fresh exact-head CI required.

Remaining release-focused work: reversible deliberate journey reset, measured browser performance with large histories (bounded-output synthetic regression already passed), accessibility/contrast checks across themes, physical-device checks and provider authorization. Freeze feature expansion after these quality gates; retain an independently verified release candidate. No production merge or deployment.

## Journey completion and portable export — December 15, 2026

Exact previous feature head `f55db14` passed 639/639 Node tests, static build and Chromium; the Firefox Atlas scenario passed but the subsequent Collection quick-facet toggle failed in [49590821875](https://github.com/MasynNay/aftertone/actions/runs/49590821875). Full feature CI was unsuccessful. Discovery-only related-artist callbacks previously could rebuild unrelated views; guard those redraws and preserve exact Collection shortcut focus on necessary redraws. This addresses a plausible race, not a confirmed root cause. Keep original pointer regression and add repeated pointer and keyboard toggles.

Journey stops now support explicit reversible completion marks, retained through reordering and navigation. Search preparation does not complete a stop. The optional portable JSON preview and explicit local download share a minimal versioned projection: ordered artist/genre labels and user completion marks only; no track IDs, profile data, internal keys, timestamps or provider URLs. No import, automatic sharing or persistence. Shared challenges block edits/downloads; the preview remains expanded through same-view redraws.

Three new Node regressions and expanded cross-browser scenarios cover completion, reorder, undo, preview/download equality, challenge isolation, escaping and unchanged saved progress. Fresh exact-head CI required. Integrated head `bd84437` remains independently green and untouched.

Next: retrospective aggregate preview/export, deliberate journey reset with undo, measured browser performance, physical-device and screen-reader acceptance, theme contrast, and release/provider review. Prioritize release quality over indefinite feature expansion. No production merge or deployment.

## Connection History and scale regression — December 15, 2026

Exact previous feature head `e6e0d87` passed [49452266608](https://github.com/MasynNay/aftertone/actions/runs/49452266608): 635/635 Node tests, static build, Chromium, Firefox and screenshot artifacts, including Journey Builder and evidence continuity. Integrated release head `bd84437` remains independently green.

Selecting an observed graph connection now opens an independent seven-/thirty-day comparison of adjacent UTC calendar windows. Both Keep and Pass are included regardless of the browsing lens. Comparison counts the latest retained decision per song using the same identity and metadata resolution rules as the Atlas, never resurrects overwritten choices, and discloses unknown/future dates, older excluded choices, coverage across each window and retained/catalog label provenance. Empty windows show no recorded choices rather than a fabricated percentage. The current day is incomplete. Count differences and shared-scale bars are descriptive evidence, not inferred listening time, causal trends or statistical confidence. The lens remains tab-only and no storage/network writes are added.

Four new model/view regressions cover exact date boundaries, duplicate identities, missing/future timestamps, coverage, metadata fallback, sparse windows, escaping, independent filters and 10,000 synthetic distinct artist–genre pairs. Expanded browser scenarios exercise period changes, keyboard focus, deselection, filter reset, shared graph evidence and narrow layout. The synthetic scale test asserts counts and bounded output, not a latency benchmark. Fresh exact-head CI required.

Next: explicitly mark/unmark journey stops as completed, preserve progress during reorder, review optional local route export and intentional reset, then build retrospective preview/export. Add measured browser performance on large histories, physical-device and screen-reader verification, theme contrast checks and remaining release/provider authorization gates.

No production merge or deployment.

## Journey Builder and evidence continuity — December 14, 2026

Exact prior feature head `9035ad5` passed [49224239922](https://github.com/MasynNay/aftertone/actions/runs/49224239922): 632/632 Node tests, static build, Chromium, Firefox (including graph, filters, bridges and explicit search) and screenshots. Integrated release head `bd84437` remains independently green and unchanged.

Journey Builder adds a reversible, tab-only ordered route of up to five explicitly selected artists from the current displayed genre bridges. Duplicate normalized artist identities are rejected across genres. Each stop captures the artist and source genre at addition; the route survives filter changes and navigation within the tab but deliberately does not persist across reloads. Reordering/removal never mutates saved listening decisions. Prepare search validates the selected stop and opens the existing editable Discover draft with top-up and prewarm deferred; submission and playback remain separate explicit actions. Shared challenges block route edits and search handoff. Keyboard focus follows the edited stop or falls back to the route heading when the last stop is removed. Native evidence disclosures now preserve open state and exact focused controls across same-view redraws using normalized pair identities, without user-derived CSS selectors.

Three new journey model/view regressions and expanded Chromium/Firefox scenarios test caps, duplicates, normalized keys, invalid and forged drafts, immutable editing, ordering, filter isolation, active challenge controls, escaping, narrow layout, focus continuity, explicit search, return navigation and reload reset. Fresh exact-head CI required.

Next planned increments:
- Connection History: adjacent UTC windows for selected artist/genre pairs, actual count differences and provenance; show sparse coverage and excluded timestamps.
- Journey review: optional completed-stop marks explicitly set by the user, without assuming a search or preview is a completed listening session; support undo and intentional reset.
- Route portability: explicit preview and opt-in local export of artist/genre labels only, with separate review for any future import/persistence.
- Large-history performance: measure 1k/10k synthetic retained decisions, bound rendered rows, test theme contrast and enlarged text.
- Personal retrospective: aggregate local export with coverage and inclusion controls, no raw IDs or automatic transmission.

No production merge or deployment. Physical-device testing and provider authorization remain separate release gates.

## Genre Bridge Explorer — December 13, 2026

Exact prior feature head `7012cb4` passed [49004671725](https://github.com/MasynNay/aftertone/actions/runs/49004671725): 629/629 Node tests, static build, Chromium, Firefox and screenshots. Integrated release head `bd84437` remains unchanged and independently green.

Implemented a local, read-only Genre Bridge Explorer over the complete filtered set of observed artist–genre pairs (not just the graph or list display caps). Only genres with two or more identified artists qualify; up to six ranked genres and six artists per genre are displayed with full totals and explicit limits. Native selection controls show Keep/Pass counts, metadata provenance and recent evidence. Prepare search revalidates the selected artist against the current bridge, rejects unsafe/oversized names, and opens the existing editable Discover search draft with initial top-up/prewarm suppressed. No automatic query, audio or persistent change is intended. Search actions are unavailable during active shared challenges. Filters reset stale bridge selection.

Three additional model/view regressions and expanded cross-browser scenarios cover connections beyond display limits, normalization, bounds, invalid/stale drafts, escaped metadata, shared challenge isolation, keyboard selection, narrow layout, no implicit query or playback and explicit submission. Fresh exact-head verification required.

Next proposed milestones:
- Connection History: compare adjacent UTC windows for a selected genre/artist with complete count denominators, no inferred listening time.
- Journey Builder: opt-in ordered list of validated bridge artists, editable draft per stop, explicit search/play and a reversible tab-only plan.
- Evidence continuity: preserve selected native disclosures and keyboard focus across same-view catalog refreshes; test filters that remove selected data.
- Atlas performance: large synthetic histories and multiple theme/zoom checks, bounded DOM output and measured browser performance.
- Retrospective: aggregate local export with coverage, preview and opt-in inclusion, no raw identifiers or automatic uploads.

Physical-device testing and provider authorization remain separate release gates. Do not merge or deploy unverified feature changes.

## Evidence network — December 12, 2026

Exact prior feature head `b06048b` passed [48933444037](https://github.com/MasynNay/aftertone/actions/runs/48933444037), including Node/build, Chromium, Firefox and screenshot artifacts. The previously failing mixed shared-challenge skip/Pass scenario passed in that run; the cause of the earlier timeout remains unconfirmed. The release candidate `bd84437` remains independently verified and unchanged.

Added a bounded bipartite artist–genre network (up to eight ranked observed connections), shared nodes, count-weighted lines and native connection-selection controls. The accessible evidence region reports actual Keep/Pass totals, recent decision titles and whether both labels came from retained history or required catalog fallback. No inferred acoustic similarity, new provider requests or saved-data writes. Date/direction changes reset graph selection; the existing sixteen-connection expandable evidence list remains available. Three additional model/view regressions and expanded shared Chromium/Firefox tests cover graph limits, distinct namespaces, coordinates, metadata provenance, escaping, keyboard/pointer parity, selection reset, empty results and narrow-screen layout. Fresh exact-head CI required.

### Next roadmap increments

1. **Connection history** — compare actual count and provenance changes in adjacent nonoverlapping UTC windows; no claims about unrecorded listening.
2. **Genre bridge explorer** — display artists that share observed genre labels and disclose each pair's evidence; no artist-similarity scores.
3. **Atlas journey builder** — explicit opt-in sequence of editable artist/genre search drafts, with preview playback controlled by the listener and no provider request until submission.
4. **Retrospective export** — preview locally generated aggregate statistics with explicit inclusion controls, no raw track identifiers or automatic upload.
5. **Accessibility and performance gate** — test enlarged text, mobile layout, keyboard traversal, high-contrast themes, and large synthetic histories with bounded rendering. Add genuine screen-reader and physical-device checks before release.

The above increments are proposals, not shipped features. The feature stays on its own draft branch pending fresh CI and release review. Physical-device and music-provider authorization gates remain outstanding.

## Date and decision lenses — December 11, 2026

The independent release candidate `bd84437` passed [48870042228](https://github.com/MasynNay/aftertone/actions/runs/48870042228) (Node/build, Chromium and Firefox). Atlas prototype `999fad5` passed 624 Node tests, build, Chromium and its Firefox Atlas checks in [48870443225](https://github.com/MasynNay/aftertone/actions/runs/48870443225), but the later shared challenge mixed-skip-and-Pass scenario timed out waiting for the finished view. The full feature run failed; the timeout cause is not established. Keep the original shared preview regression intact.

Implemented independent tab-only All time / last 7 / last 30 UTC calendar days and All choices / Keep / Pass filters. Deduplicate retained decisions before filtering, exclude unknown/future dates from dated windows, show coverage and explicit exclusions, and preserve focus on the selected filter. Two additional Node tests plus shared browser scenarios cover boundaries, missing metadata, filter isolation, unchanged storage, keyboard/pointer activation and 320px fit. Fresh exact-head CI required.

### Next product increments

- Evidence graph: accessible artist–genre edges with bounded layout, selection and matching text evidence; never imply similarity or audio analysis.
- Comparison lens: adjacent, nonoverlapping UTC windows with actual count changes and minimum-coverage disclosure; show unknown dates separately.
- Journey planner: let users assemble optional genre/artist paths from observed evidence and explicitly submit a search draft; no automatic playback or provider request.
- Connection confidence: display sample counts and provenance (retained history vs recovered catalog labels), not fabricated statistical confidence.
- Shareable retrospective: explicit local aggregate export with preview, no song IDs, account data or automatic transmission.

These are proposals; do not merge Atlas into the verified release candidate until full feature validation and release review.

## Discovery Atlas prototype — December 11, 2026

Independent draft feature branch, based on the integrated candidate, not part of the release candidate. Taste Map gains an artist–genre evidence explorer built only from retained distinct Keep/Pass decisions. Shows metadata coverage, total observed connections, up to 16 ranked connections and up to three recent choices per connection. Known history labels take precedence over catalog fallback; unknown labels are excluded rather than invented. Native expandable cards, theme-token styling and section navigation; no new data storage, recommendation changes, provider requests or similarity claims.

Three model/view regressions plus expanded navigation and dedicated synthetic Chromium/Firefox coverage test bounded results, normalized labels, escaped metadata, missing data, Undo, keyboard disclosure and 320px layout. Fresh CI required. Next: optional period filter, evidence-backed genre routes, explicit saved-artist search drafts, and an accessible graph paired with the existing textual evidence. These are proposed extensions, not implemented. Merge only after the integrated release candidate and this feature have independently passed their applicable gates.

