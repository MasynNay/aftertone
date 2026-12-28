## Paused checkpoint — December 27, 2026

Development is intentionally paused. The stable public baseline remains `main` at `7f09b5f` with formal release **v0.11.0**. Draft [PR #131](https://github.com/MasynNay/aftertone/pull/131) (`integration/taste-map-v013`) is the consolidated candidate for the later Taste Map, Discovery Atlas, recap, Rediscovery, backup-confidence, indexing and accessibility/performance work. Its exact pre-checkpoint head `bb540f0` passed [Actions 51401366705](https://github.com/MasynNay/aftertone/actions/runs/51401366705) and local `npm run check` passed 657 tests; it is not a release and has not been manually or rights verified. Use [`docs/development/PAUSED_CHECKPOINT.md`](development/PAUSED_CHECKPOINT.md) as the resume plan. Keep issues [#2](https://github.com/MasynNay/aftertone/issues/2), [#3](https://github.com/MasynNay/aftertone/issues/3), and [#7](https://github.com/MasynNay/aftertone/issues/7) open.

## December 11 release focus correction

- Exact head `b0fb641` passed 621/621 Node tests and static build in [48842660312](https://github.com/MasynNay/aftertone/actions/runs/48842660312), but Chromium stopped at the invalid restore focus assertion before Firefox. The prior test navigated away and back, leaving focus on the named main landmark; the backup completion only handled body/action focus.
- Shared focus recovery now recognizes neutral landmarks, the corresponding picker and the original action, guards against stale Collection visits and modals, and does not displace another active control. Existing failure assertion retained; real native file chooser and deliberate focus-change scenarios added. Fresh exact-head CI required.
- Separate feature development: pursue Discovery Atlas as an isolated, local-only evidence view after release fixes, not as another change in the integrated release candidate. Use actual retained Keep/Pass choices, honest metadata coverage, accessible evidence and bounded results. Later extensions: genre-to-artist trails, date-window comparison, local saved-artist exploration drafts, and a privacy-preserving export of aggregate evidence. No invented artist similarity or audio rights claims.

## Release stabilization: navigation and backup lifecycle — December 10, 2026

- Exact head `4ade8d3`: [48664648123](https://github.com/MasynNay/aftertone/actions/runs/48664648123) passed all 619 Node tests, static build, Chromium and Firefox backup checks; Firefox failed a later Discovery Missions return-to-discovery focus test. Deployment skipped. Do not mark this head verified.
- Candidate follow-up: make view navigation and focused mission heading jumps immediate rather than competing smooth scrolls; selecting an already-selected mission is idempotent, with explicit No goal/Clear goal actions. Retain the failing pointer-navigation regression and add repeat keyboard activation and explicit destination assertions. Root cause is a hypothesis until fresh browser CI confirms behavior.
- Protect the asynchronous Check/Restore Backup lifecycle: invalidate pending file reads when leaving Collection, including leave-and-return; never open a stale restore confirmation, write storage or surface an abandoned report. Shared busy controls and status survive same-view redraws, and focus returns only within the original active context. Added browser scenarios for delayed reads, both file pickers and unchanged storage, plus source-level regressions. Fresh exact-head CI required.
- Next product roadmap (post-release, proposed only): **Discovery Atlas evidence explorer** (artist/genre paths with inspectable retained decisions and an accessible list); **Listening Passport route builder** (optional sequences of existing missions with local evidence and no mandatory daily streaks); **Duels replay comparison** (compare actual saved tournament snapshots and explain changed outcomes); **Recovery sandbox** (simulate restore comparisons against a selected local file without writes or network requests); **Session continuity audit** (test asynchronous navigation, background updates, modal focus and multiple viewport/input methods, including physical iOS and Android). Prioritize verified release readiness over additional feature accumulation.

Provider authorization, physical device testing and final release review remain outstanding. No production deployment.

## Backup Confidence Check — December 10, 2026

- Previous exact integrated head `6a0dc98` passed [48646738623](https://github.com/MasynNay/aftertone/actions/runs/48646738623): Node/build, Chromium, Firefox and screenshots; deployment skipped.
- Collection now offers **Check Backup** separately from Restore Backup. It validates a user-selected JSON file locally, summarizes saved songs, decisions, tournaments, playlists and other supported records, reports missing metadata and legacy coverage, and compares current counts and identity-level changes. A damaged current profile is reported as unavailable rather than empty. The check never restores, uploads, opens a confirmation, or calls a provider. Restore still requires a separate explicit action and fresh validation. Added three Node regressions and actual Chromium/Firefox file-picker scenarios for count/identity warnings, unchanged storage, invalid-file retry and focus. Fresh exact-head CI required; physical-device testing pending.
- Next larger product ideas, planned after release stabilization:

| Concept | Differentiator and first acceptance slice |
| --- | --- |
| Discovery Atlas: artist bridges | Explain connections using actual saved artists and genre overlap; bounded local graph, equivalent accessible table, no invented similarity. |
| Blind Listening Passport | Optional local challenges across diverse known genres and eras, with evidence coverage and reversible choices; no forced autoplay or rewards based on invented listening time. |
| Duels Replay Studio | Scrub actual match decisions and bracket advancement, compare real tournament snapshots, accessible list alternative; no fabricated or replayed audio. |
| Collection Rescue Guide | Explicit backup-first, read-only diagnosis of missing or ambiguous data, followed by user-approved recovery through existing controls. |
| Personal listening yearbook | On-demand retained-decision recap with clearly stated coverage, opt-in metadata-only export; no telemetry, invented duration or mandatory accounts. |

Do not expand public provider access without applicable permissions. The current release candidate remains the priority; these are proposed follow-up milestones, not shipped capabilities.

## Backup identity integrity — December 10, 2026

- Previous exact integrated head `ad39709` passed [48452035987](https://github.com/MasynNay/aftertone/actions/runs/48452035987): Node/build, Chromium, Firefox and screenshot artifact; deployment skipped.
- Candidate changes `d69da86` and `28ce115`: reject ambiguous duplicate decision IDs, saved track IDs and tournament IDs during both import and export. Restore comparison now warns when retained favorites change title/artist or retained tournaments lose or change recorded votes, even with identical category totals. Two Node regressions exercise malformed imports, corrupted local exports, no-write guarantees, lost/replaced votes and legitimate tournament advancement. No backup format change. Fresh exact-head CI required; physical cross-device restore and live-provider rights remain open.
- Future roadmap refinements (post-release, proposals only):

| Proposal | First acceptance slice |
| --- | --- |
| Collection repair workshop | Read-only local audit with duplicate/missing-record explanations and explicit backup-first repair; no automatic deletion or provider requests. |
| Tournament timeline | Revisit actual recorded bracket or league decisions, compare snapshots locally, disclose incomplete history and never invent votes. |
| Backup confidence center | Inspect supported file version, counts, identity conflicts and potential losses before opening a restore confirmation; no writes or uploads. |
| Listening discovery atlas | Connect actual retained artist/genre evidence across trails and Taste Map; label sparse samples, support keyboard traversal, never fabricate recommendations or listening duration. |
| Release evidence dashboard | Link exact commit, synthetic browser results, physical device checklist and provider-permission status separately; no automatic claim of public readiness. |

Keep the current candidate focused on regression correction and release acceptance. The new proposals do not imply permission to use third-party recordings, lyrics or artwork.

## Data protection stabilization — December 9, 2026

- Exact candidate head `8d75392` passed [48367711257](https://github.com/MasynNay/aftertone/actions/runs/48367711257), including Node/build, Chromium, Firefox and outage retry. Deployment skipped.
- Continued [PR #131](https://github.com/MasynNay/aftertone/pull/131) with backup restore safeguards: snapshot only the keys the validated backup would replace before confirmation; reject stale confirmations before any write; verify the entire restored profile and original snapshot after rollback; skip rewriting untouched keys during rollback. Legacy v1 restores preserve optional newer keys. Five Node regressions plus real-browser localStorage quota rejection/retry assertions. Fresh CI required. Browser storage is not a cross-tab transactional database; no claim of atomicity under concurrent writes or guaranteed recovery after storage failure.
- Post-candidate roadmap refinements: **Backup confidence check** (user-selected local file, read-only version/coverage/size validation and restore comparison without writes); **Portable collection audit** (show missing metadata and duplicate identities before opt-in recovery; no destructive automated cleanup); **Cross-tab protection** (detect storage revisions and require reload or explicit conflict resolution before overwriting; test two tabs and stale changes; avoid silently merging votes); **Accessibility test expansion** (representative theme contrast, reduced motion, mobile keyboard and WebKit synthetic coverage; distinguish physical device acceptance); **Provider health dashboard** (redacted local status, retry only by explicit action, no API credentials or track history in exported diagnostics). These are proposals, not implemented features. Stabilize current candidate before broader expansion; provider permissions and real-device verification remain unresolved.

## December 9 — catalog recovery regression

Exact head `6ac131c` passed [48357585057](https://github.com/MasynNay/aftertone/actions/runs/48357585057): Node/build, Chromium and Firefox; deployment skipped. New regression `115a374` asserts catalog outage retry leaves audio paused, Play available and continuous listening stopped; fresh CI required. Synthetic provider only; #2 remains open pending authorized live checks.

## Candidate stabilization — December 9, 2026

- Exact integrated head `6fc179d` passed [48218755401](https://github.com/MasynNay/aftertone/actions/runs/48218755401) including Node/build, Chromium and Firefox; deployment skipped. Saved artist search compatibility corrections verified.
- Continued [PR #131](https://github.com/MasynNay/aftertone/pull/131): maintain keyboard focus on exact visible recap/mission controls when automatic playback or catalog redraw replaces the card; preserve Sound DNA explanation disclosure within the same Taste Map view. Never restore focus into shared challenge, modal, mobile drawer or hidden control. Suppress initial preview prewarm when entering Discovery via an editable saved-artist draft, independently of normal navigation. Two Node source regressions and additional actual auto-advance/mission-period browser assertions added. Fresh exact-head CI required.
- Candidate scope freeze: prioritize regression corrections and release acceptance on #131. Keep older overlapping #121/#122/#127–#130 open as review references until consolidated change is accepted; #122 currently reports a merge conflict, so do not merge individually. #126 is a separate permissions documentation/outreach PR, not approval.
- Post-candidate proposals, ranked by benefit and implementation dependencies:

| Milestone | Acceptance slice |
| --- | --- |
| Collection Health Center | Local counts for saved IDs, recoverable metadata and missing records; explicit recovery via existing controls; no automatic provider calls, deletion, or secret-bearing exports. |
| Taste Comparison Studio | Two validated nonoverlapping UTC periods, coverage and sample warnings, bounded output, accessible table, no additional stored listening history. |
| Session report export | Explicit preview and opt-in copy of aggregate counters; no recording IDs, names, timestamps or claimed listening duration. |
| Exploration pathways | User-chosen sequence of existing missions, reversible evidence, no forced source/genre switches or streak penalties. |
| Artist workspace | Group normalized known saved artists, show counts and bounded search/filter, use existing editable search draft; no automatic provider traffic. |

These are post-candidate proposals, not promises or completed features. Complete physical-device, backup transfer, provider and media rights gates before public expansion. See [release acceptance](development/RELEASE_ACCEPTANCE.md).

## Collection artist discovery — December 8, 2026

- Prior integrated head `46336b4` passed [48216595676](https://github.com/MasynNay/aftertone/actions/runs/48216595676) (Node/build, Chromium and Firefox, recap regressions; deployment skipped).
- Continued [PR #131](https://github.com/MasynNay/aftertone/pull/131): saved-song cards offer an Explore artist shortcut for identified artist metadata that fits the existing search limit. Opens an editable search draft with keyboard focus, defers navigation's automatic top-up, leaves existing query/preferences/collection filters intact, does not start audio or submit a new search. Explicit search submission uses the original provider path. Unknown, malformed, overlong and no-longer-saved records cannot initiate the shortcut; shared challenges exclude it. Two Node regressions and browser flow added; fresh combined CI required.
- Next proposals: **Artist discovery workspace** (group saved artists with local counts and explicit search drafts); **Compare two taste periods** (validated UTC ranges and missing-data disclosure); **Session review export** (aggregate opt-in text preview only); **Collection health check** (local metadata/backup diagnostics without uploading history); **Exploration pathways** (user-selected goals, no automatic reranking). Proposals only. Freeze the candidate after current validation for separate release review, physical mobile/backup testing and provider permission assessment. Keep #2/#3/#126 unresolved until evidence exists.

## Optional listening session recap — December 8, 2026

- Prior integrated head `f8737e7` passed [48214763587](https://github.com/MasynNay/aftertone/actions/runs/48214763587) including Node/build, Chromium and Firefox; deployment skipped.
- Continued [PR #131](https://github.com/MasynNay/aftertone/pull/131) with opt-in tab-only Discovery recap: automatic preview completions, explicit Next, unavailable skips, retained Keeps and Passes since Start/Reset. No single-preview/video listening-time estimates, unique-song claims, shared challenge counters, additional provider calls or persisted telemetry. Search choices count here (unlike ordinary Discovery Missions); Undo and history replacement remove nonretained votes. Clear stops and discards counters without stopping audio. Existing preview budget remains independent. Three new Node regressions and expanded browser assertions require fresh CI.
- Next product proposals: **Discovery session review** (explicitly opt-in aggregate report; no track IDs or claimed duration), **guided exploration pathways** (voluntary steps and reversible evidence), **collection artist jump** (user-triggered existing search, no auto-play), **taste comparison studio** (two validated periods and metadata coverage), **offline-safe progress center** (local backup and quota recovery; no provider simulation). These are proposed, not shipped. Prioritize review and release stabilization before adding more overlapping changes. [Release acceptance matrix](development/RELEASE_ACCEPTANCE.md) lists automated versus manual gates, including outstanding provider/rights issues #2/#3. No development deployment.

## Discovery mission context — December 8, 2026

- Prior integrated head `2c67248` passed [48209852189](https://github.com/MasynNay/aftertone/actions/runs/48209852189), including Node/build, Chromium and Firefox, mission selection and Undo. Deployment skipped.
- Continued [PR #131](https://github.com/MasynNay/aftertone/pull/131): optional selected goal appears in ordinary Discovery above the listening/swipe surface; progress is derived from the same retained history as Taste Map. Manual search and non-Wild Card paths disclose when choices cannot count. Shared challenges omit the panel; blind mode exposes only aggregate progress, never track metadata. Change goal navigates to the accessible heading; Clear goal restores focus without changing saved data. New Node and cross-browser tests for selection, focus, evidence, search/challenge boundaries and Undo. Fresh combined CI required.
- Next proposed slices: **Session recap** (tab-only actual completed previews, neutral skips and deliberate choices with clear reset); **Exploration pathways** (voluntary sequence of distinct goals without permanent rewards or forced mode changes); **Taste Map quick comparison** (accessible selection of two UTC date ranges and data coverage); **Collection discovery links** (explicitly revisit a saved artist or genre via existing search, no provider requests until selected); **Release acceptance matrix** (one integrated head, physical mobile browsers, storage failure recovery, live-provider authorization and documented media rights). These are proposals, not shipped commitments. Favor release stabilization over further overlapping PRs; #126 and issues #2/#3 remain independent. No development deployment.

## Discovery Missions — December 8, 2026

- Previous integrated head `a43b21f` passed [48107194159](https://github.com/MasynNay/aftertone/actions/runs/48107194159) including Node/build, Chromium and Firefox, Rediscovery and corrected Collection pagination. Deployment skipped.
- Continued [PR #131](https://github.com/MasynNay/aftertone/pull/131): optional tab-only missions for five decisions, three identified artists, three identified genres and three Wild Card choices. Today's or seven UTC calendar days' retained ordinary-discovery choices count, including those preceding selection; search, challenge, unspecified context and unreliable timestamps excluded. Metadata coverage and incomplete current day disclosed. No timer, votes, currency, permanent unlock, new persistence, or provider requests. Added four model/view tests and browser assertions for focus, opt-in/out, period switching, and Undo reversal. Fresh combined CI required.
- Future proposals: **Mission pathways** (voluntary sequences of goals, clear opt-out and reversible evidence); **Mission context chip** (show selected goal inside Discovery without changing ranking or autoplay); **Session recap** (distinguish completed previews, neutral skips and deliberate choices; tab-only); **Collection time capsule** (explicit local versioned snapshot, delete and backup checks); **Taste comparison studio** (user-selected periods, transparent coverage and bounded output); **Release readiness matrix** (real device, browser storage, provider outage and rights acceptance, no fabricated checks). These are proposals, not shipped commitments. Before expanding further, review #131 scope and #126 rights outreach, verify real devices and resolve #2/#3 gates. No development deployment.

## Rediscovery sessions — December 8, 2026

- Previous integrated head `ff7c4f5` passed [48102991364](https://github.com/MasynNay/aftertone/actions/runs/48102991364), including Node/build, Chromium and Firefox, five-preview limit and swipe regressions; deployment skipped.
- Continued [PR #131](https://github.com/MasynNay/aftertone/pull/131) with Rediscovery in Collection: First Keeps (current saved order, not last-played history), Artist Variety (one per normalized identified artist) and Unfamiliar Keeps (latest explicit Keep and unfamiliar recognition). Up to ten eligible loaded audio-preview candidates per queue; no video-only or unavailable catalog entries, no new tracking, votes, persistence or provider integration. Existing player starts only on explicit action; repeat initially off; Stop restores origin focus. Four Node regressions and expanded browser scenario require fresh CI.
- Future proposals with acceptance boundaries: **Discovery Missions** (opt-in goals calculated from retained explicit choices; Undo and incomplete metadata covered), **Rediscovery session recap** (completed previews versus deliberate ratings, session-only, no claim of full listening time), **Collection time capsule** (explicit local snapshot/export, versioned data and delete controls), **Artist rotation challenge** (one identified artist per round, neutral skip and bounded queue), **Personal listening rituals** (user-configured short saved queues, no timers or auto-start), **Music discovery notebook** (user-authored notes, backup migration and accessible editing; no external sharing by default). These are proposals, not release commitments. Keep #2/#3 provider/rights gates open and verify physical devices before release; #126 remains separate.

## Integrated performance and listening-session controls — December 8, 2026

- Prior integrated head `7086143` passed [48082039325](https://github.com/MasynNay/aftertone/actions/runs/48082039325) including Node/build and both browsers (navigator, 320px reflow, date drilldown). Older #121 and #122 also passed their standalone [46191823986](https://github.com/MasynNay/aftertone/actions/runs/46191823986) and [46297146564](https://github.com/MasynNay/aftertone/actions/runs/46297146564) runs. Ported both sets into [#131](https://github.com/MasynNay/aftertone/pull/131), reconciling shared controller/view/style/test changes instead of overwriting the current app. Catalog index, shared feed context, cached challenge eligibility, lazy/shared view lookup, idempotent player/lyric updates, mobile sizing, optional completed-preview limit and temporary swipe selection guard retained. New browser regression exercises five actual controller completions via mocked media, final card retained, manual reset and default unlimited with unchanged votes. Fresh combined CI required.
- Next: **Rediscovery queue** with explicit opt-in and neutral skip, **Discovery Missions** with reversible progress, **large-library performance report** with deterministic operation counts plus real-device measurements, **session summary** with completed previews distinguished from deliberate choices, and **accessible quick actions** for returning to saved songs or recent trails. These are proposals, not shipped features. No automatic playback without user initiation, no tracking expansion, no fabricated activity. Before release, review integrated browser results, #126 provider outreach, real-device acceptance and open #2/#3. Do not merge or deploy from development.

## Integrated Taste Map navigation and journal drilldown — December 8, 2026

- Prior integrated [PR #131](https://github.com/MasynNay/aftertone/pull/131) head `246e2af` passed [47990227378](https://github.com/MasynNay/aftertone/actions/runs/47990227378) including Node/build, Chromium and Firefox. Sound DNA's corrected standalone [47989903434](https://github.com/MasynNay/aftertone/actions/runs/47989903434) also passed.
- Continued on #131 instead of another branch. Seven-target Taste Map section navigator and return controls move focus without resetting filters or replaying discovery. Discovery Trails now opens the full journal scoped to the recorded UTC date and path (including other trails in that scope); date-only clear preserves remaining filters. Missing/future dates use an explicit undated scope. The journal and trail model share date classification; no persistence or provider changes. Three Node regression tests and combined keyboard/320px browser assertions added. Expanded CI pending.
- Next acceptance slices: **Journal date-range explorer** (inclusive UTC bounds, validated input, visible reset and pagination); **Sound DNA export preview** (aggregate-only, explicitly opt-in, no track IDs or media); **Listening dashboard shortcuts** (optional local layout preference only after migration review); **Discovery rewind** (compare an earlier recorded period to a current period without replaying votes); **Personal exploration plan** (user-selected artist/genre goals with neutral skip and honest metadata coverage). These are proposals, not shipped functionality. Review #121/#122/#126 separately, then verify real devices and authorized provider access. Do not publish via development PR.

## Integrated Taste Map release candidate — December 7, 2026

- Draft [PR #131](https://github.com/MasynNay/aftertone/pull/131), branch `integration/taste-map-v013`, combines #127 API reliability and #128 Taste Evolution, #129 Discovery Trails and #130 Sound DNA. No merge to main or deployment. Original PRs remain intact; review integrated CI before selecting the consolidated release path.
- #128 and #129 passed individual Node/Chromium/Firefox checks. #130 run [47989225698](https://github.com/MasynNay/aftertone/actions/runs/47989225698) passed Node/build but Chromium failed because a generic recap table selector counted Sound DNA rows. Corrected selector on #130 at `5a302f5` and integrated branch; same seven-day count assertion retained. Full combined CI pending. Cross-feature Node regressions verify agreement, unique headings, empty states and storage neutrality.
- Next proposed milestone: a **Taste Map section navigator** with keyboard focus and mobile anchors; **Trail-to-Journal drilldown** with exact date/path filters; **Sound DNA aggregate export preview** with explicit metadata coverage; **Rediscovery sessions** using the existing saved queue. Acceptance: no data loss, no automatic provider traffic, 320px layout, keyboard navigation, full combined browser tests. Prioritize completing integration rather than piling up overlapping branches. #121/#122/#126 remain separate; real-device checks and #2/#3 provider/rights gates remain open.

## Sound DNA — proposed v0.13 evidence snapshot (December 7, 2026)

- Draft [PR #130](https://github.com/MasynNay/aftertone/pull/130) adds Sound DNA to Taste Map: distinct retained Keep/Pass counts, artist/genre/mood breadth, repeated Keeps, leading-label share, metadata coverage and separate path breakdown. Descriptive raw counts are not adaptive recommendation scores, personality judgments, inferred listening time or audio analysis. Missing data and small samples are disclosed; no new tracking or provider calls. Seven Node tests and browser assertions added; CI pending.
- Verified related feature branches: Taste Evolution [#128](https://github.com/MasynNay/aftertone/pull/128) [CI 47977483707](https://github.com/MasynNay/aftertone/actions/runs/47977483707); Discovery Trails [#129](https://github.com/MasynNay/aftertone/pull/129) [CI 47979900874](https://github.com/MasynNay/aftertone/actions/runs/47979900874); static API reliability [#127](https://github.com/MasynNay/aftertone/pull/127) [CI 47975037396](https://github.com/MasynNay/aftertone/actions/runs/47975037396). Independent green PRs are not a tested integrated release. Reconcile shared views, styles, smoke tests and docs on a dedicated integration branch; require full combined CI and no loss of either feature before the separate release workflow. Keep #121/#122/#126 under independent review.

### Future product proposals — next acceptance slices

| Concept | First implementation and proof |
| --- | --- |
| Sound DNA export | Opt-in local text/JSON aggregate only; explicit preview and metadata coverage; no track IDs, audio, private history or auto-sharing. Test bounded output, safe text and empty history. |
| Discovery time capsule | Locally saved user-created aggregate snapshot with date and schema version; compare to current state without rewriting past choices; explicit delete/export and migration tests. |
| Taste Map navigation | Add keyboard-accessible section navigation and collapse long panels without changing preference data; test 320px, zoom, focus order and return. |
| Rediscovery queue | Opt-in saved-track preview queue selected from existing favorites; use existing player and neutral skip; no extra votes or invented last-played history. Test failures, cancellation and queue integrity. |
| Discovery Missions | Explicit local goals using actual distinct Keep/Pass and available metadata, not playback time or streak penalties. Test Undo/restore and missing metadata. |
| Provider readiness dashboard | Local, redacted status and retry diagnostics; no live probe without user action/authorization; no secrets, URLs containing tokens or listening history in exports. |

These are proposed slices, not release promises. Consolidate and test existing work first. Preserve free access, current visuals, local privacy, existing save formats and original app. Public media/share expansion remains gated on rights review (#3); live playback and physical-device acceptance remain open.

## Discovery Trails — proposed v0.13 first slice (December 7, 2026)

- Draft [PR #129](https://github.com/MasynNay/aftertone/pull/129) adds expandable trails in Taste Map: consecutive retained Keep/Pass decisions grouped by recorded route and UTC date. Manual search, shared challenge and earlier unspecified paths remain distinct. Unknown dates are shown independently. No implied recommendation causality, session duration or lifetime completeness. Latest eight trails and five recent entries per trail are bounded; the existing full journal remains intact. New Node and browser regressions; CI pending.
- [PR #128](https://github.com/MasynNay/aftertone/pull/128) head `5f1d87e` passed [47977483707](https://github.com/MasynNay/aftertone/actions/runs/47977483707) including Node/build, Chromium and Firefox. These branches are independent; reconcile overlapping views, tests and docs during review. Neither is published.

### Additional proposed product milestones

| Idea | Acceptance slice and boundary |
| --- | --- |
| Trail Explorer | Filter and page through all retained trails by route/date; explicit journal drilldown; no new tracking. |
| Discovery Missions | Optional personal goals based on actual distinct recorded choices; no streak pressure, fabricated activity, or penalties for skipping. |
| Rediscovery Mode | Revisit saved favorites with a neutral, opt-in queue; no changes to Keep/Pass history without a deliberate choice. |
| Sound DNA | Summarize observed artist, genre and mood signals with evidence coverage and clear small-sample warnings; never infer personality. |
| Taste Twins | Compare two voluntarily exported, locally processed aggregate profiles; no accounts, track history upload or automatic sharing; review privacy and provider rights before any public exchange. |
| Hidden Gems | Explore lower-popularity recordings only where provider metadata supports that description; explain missing popularity data and respect request limits. |

Ideas are proposals, not release promises. Prioritize current PR review and physical-device acceptance, then Trail Explorer/Rediscovery and Sound DNA. Any sharing/media expansion requires authorization review. Every implementation needs bounded rendering, accessibility, storage-neutrality or migration tests, and Chromium/Firefox checks.

## Taste Evolution — artist and genre exploration follow-up (December 7, 2026)

- Initial PR [#128](https://github.com/MasynNay/aftertone/pull/128) head `27ed152` passed [47976527551](https://github.com/MasynNay/aftertone/actions/runs/47976527551), including Node/build and Chromium/Firefox. Expanded implementation compares artist-name overlap and up to six genres across adjacent windows, with explicit metadata coverage and missing-evidence states. New regressions and browser assertions require fresh CI.
- Proposed next slices: **Sound DNA** — transparent preference dimensions, coverage and evidence, no personality inference; **Discovery Trails** — chronological recorded choices grouped by route and context, not fabricated recommendation causality; **Music Time Machine** — opt-in decade sessions using existing filters, with unavailable catalog recovery; **Personal Festivals** — local lineup from saved artists, editable and exportable as text; **Annual Recap** — local calendar-year summary with incomplete-history disclosure and optional privacy-safe export. These are exploration proposals, not committed release promises. Keep all read-only prototypes independent of provider approval; any new media or public sharing requires rights review. Acceptance: bounded rendering, accessible controls, no new telemetry, no destructive changes, synthetic cross-browser checks and manual device review.

## Taste Evolution — proposed v0.13 first slice (December 7, 2026)

- Draft PR [#128](https://github.com/MasynNay/aftertone/pull/128) adds a read-only adjacent 7/30-day comparison inside Taste Map, based on retained Keep/Pass choices. No new persistence, media or provider calls. UTC windows, partial day, missing date/artist data and low samples are disclosed. Node and browser regressions added; CI pending.
- Next candidate slices: show newly explored versus returning identified artists; compare genre signals with explicit coverage; add optional decision-history drilldown by exact date range; prototype local Discovery Trails based on recorded route and context rather than invented recommendation causality. Keep comparisons descriptive, preserve exports, and require mobile/keyboard tests. Proposed work is not shipped or a release promise.
- Separate [PR #127](https://github.com/MasynNay/aftertone/pull/127) passed [47975037396](https://github.com/MasynNay/aftertone/actions/runs/47975037396) with Node/build, Chromium and Firefox; its broader proposed roadmap remains on that branch. Neither PR establishes media rights or live playback.

## v0.12 static API cancellation follow-up (December 7, 2026)

- PR #127 now also rejects pre-aborted requests before routing, including metadata-only endpoints that previously returned successful responses. Tests cover inherited/overridden signals, no provider work, explicit cancellation reasons and subsequent healthy requests. The health version test compares against package.json to catch future version drift. Earlier health-only head passed Actions run [47885953933](https://github.com/MasynNay/aftertone/actions/runs/47885953933); expanded head awaits CI. No live-provider or rights validation.

## v0.12 reliability — static health version alignment (December 7, 2026)

- Corrected the GitHub Pages `/api/health` response, which still advertised `0.10.1` after the repository's published package/release had advanced to `0.11.0`. The endpoint now reports `0.11.0`; a focused adapter regression asserts the health payload's status, app name, version and static mode.
- This is metadata consistency only: no provider behavior, playback, credentials, persistence or release artifacts changed. CI fixtures do not establish live Deezer availability or rights.

**v0.12 deployment and reliability verification (December 5, 2026):** The latest `main` commit `fcd879a` passed the full `Verify and deploy AFTERTONE` workflow [47611614631](https://github.com/MasynNay/aftertone/actions/runs/47611614631), including Node checks, static build/site validation, Chromium and Firefox smoke tests, Pages artifact upload and deployment. The follow-on verified-release workflow [47612056970](https://github.com/MasynNay/aftertone/actions/runs/47612056970) also completed successfully; the repository still has only the existing public `v0.11.0` release, so no new version was published. P0 issue [#2](https://github.com/MasynNay/aftertone/issues/2) already has extensive synthetic coverage for JSONP/provider failures, HTTP-200 quota envelopes, timeout and abort cleanup, fresh preview retry, neutral skip, mixed-provider batch recovery and bounded autoplay/discovery backoff. It remains open only for authorized real-provider/device/region verification; fixtures do not establish live playback. Provider permission and public-demo rights remain a separate blocker in [#3](https://github.com/MasynNay/aftertone/issues/3). No runtime code changed in this checkpoint.**v0.12 static API origin isolation (December 3, 2026):** The GitHub Pages adapter now intercepts `/api/` only when the resolved URL is same-origin. Absolute `URL` and `Request` inputs targeting another origin retain native `fetch` routing, preventing unrelated APIs with the same path from being silently redirected into AFTERTONE's Deezer adapter. Added Node regression coverage for both input types. PR validation passed on Node, Chromium and Firefox (Actions run [47168362085](https://github.com/MasynNay/aftertone/actions/runs/47168362085)); merged to `main` as `5ba926c` on December 5. Main-branch workflow [47610674057](https://github.com/MasynNay/aftertone/actions/runs/47610674057) passed Node checks, static build, Chromium and Firefox browser smoke, and the GitHub Pages deploy job. The Collection quick-filter toggle/reset assertion that failed in an earlier run passed in this deployment run. A targeted test-and-build rerun is underway to check repeatability. This does not change live provider access or permissions.

**v0.12 browser API request compatibility (December 1, 2026):** The GitHub Pages adapter now accepts standard `URL` and `Request` inputs, inherits a Request's abort signal unless an explicit init signal is supplied, and rejects non-GET API calls instead of silently treating them as GET. Synthetic regressions cover JSONP cancellation and successful retry. This is adapter-contract coverage only; live Deezer availability and media permissions remain open (#2/#3).

**v0.12 personalized discovery profile (November 28, 2026):** Transparent adaptive preference evidence, coverage, direction filters, path counts and navigation; prepared candidate-scoring context and artist-level sampling. No new tracking or persistence. Full CI and real-device performance checks required.

**v0.12 Duels rivalries and rematches (November 28, 2026):** Rematch completed events without overwriting history, track completed recording-level head-to-head records, show previous meetings in ordinary matchups, and export repeated rivalries. No new storage schema. Full CI and live-device checks required.

**v0.12 Achievement Cabinet (November 28, 2026):** 19 dynamic milestones, category progress, accessible filters, next steps and Discovery Passport link. Derived from current retained local evidence; no separate persistence or synthetic listening scores. CI and physical-device checks remain required.

**v0.12 Music Duels League (November 28, 2026):** Added round-robin competitions, matchday schedules, standings, tie rules, and archive/backup integration alongside unchanged knockout and Champions Cup formats. Full CI and live-device/provider checks remain required.

**v0.12 Smart Mixes (November 28, 2026):** Dynamic, local saved-song groupings by recent order, recognition, genre and mood with shared saved-preview playback. No new persistence schema or inferred listening signals. Integrated CI and actual provider/device testing remain required.

**v0.12 saved preview playback (November 28, 2026):** Collection and personal playlist preview queues, shuffle, repeat, transport controls and explicit failure recovery. Integrated with the existing shared audio element, not a full-song service. Physical-device and live-provider verification remain open.

**v0.12 Listening Recap (November 28, 2026):** Expanded Taste Map with local-only date ranges, activity visualization and accessible data table, ranked artists/genres, and artist-to-journal drilldown. Scoped discovery-path click handling to actual discovery controls. Node and synthetic browser regression coverage added; physical-device and real-provider verification remain open.

**v0.12 personal playlists (November 28, 2026):** Named ordered saved-song playlists, membership management, bounded editing and existing progress backup integration. No autoplay or new provider contracts. Playlist playback queues remain a separate future milestone. Full verification and physical-device acceptance remain open.

**v0.12 discovery fairness (November 28, 2026):** Lane-specific request rotation prevents systematic artist starvation. Wild Card prioritizes unfamiliar genre cursors, falls back to remaining eligible genres, and never requests related artists in its fallback. Comfort honors its broad quota. No new provider or persistence schema; live-provider validation remains open.

**v0.12 journal browsing (November 27, 2026):** Combined full-history title/artist search, path and Keep/Pass filters; corrected genre coverage display. Browsing remains read-only and does not change backups or decisions. Manual device and provider checks remain open.

**v0.12 discovery queue (November 27, 2026):** Accurate upcoming count, live provider/refill state, manual recovery, no interval candidate work outside active discovery. Preserve existing playback behavior and the soft background queue bound.

**v0.12 taste accuracy (November 27, 2026):** Metadata-independent decision totals and durable saved-track moods, including no-history favorites. Preserve the current session/backup schema. Test reload and backup transfer without manufactured choices.

**v0.12 Collection recovery (November 27, 2026):** Explicit bounded recovery for legacy favorite IDs, using local catalog or exact Deezer lookup, with cancellation and verified persistence. Unsupported identities remain intact; no claim of universal provider recovery.

**v0.12 Collection capacity protection (November 27, 2026):** Shared existing session/backup limits, atomic additions, no silent favorite metadata eviction, and provenance-aware Undo. Preserve legacy favorites and test backup round trips. Physical-device storage limits still vary by browser.

**v0.12 Taste Map listening journal (November 27, 2026):** Added read-only decision history, path breakdown, Keep/Pass filtering and bounded 20-row paging. Optional title metadata survives future reload/backup; older events remain readable without invented titles. Tune Lab score presentation uses verified quiz counters. Automated verification covers browsing, escaping and persistence; physical-device review remains open.

**v0.12 verified personalization milestone (November 27, 2026):** Playlist imports, deletion and chosen artist preferences require storage read-back. Oversized unique playlists are rejected with a visible explanation rather than truncated; file/link operations share a dialog-level exclusion guard. Backup limits and keys share a module. The playlist dialog distinguishes saved versus active tailoring and does not disable an unrelated active artist profile on deletion. Automated tests cover failure and retry; manual device/provider checks remain open.

**v0.12 transition and persistence hardening (November 27, 2026):** Pending Keep/Pass animation callbacks are canceled when their listening context ends, and automatic playback cannot advance during a decision. Tune Lab answer scores require read-back before revealing the result; failure leaves the question retryable. Static packaging now discovers all public modules and handles nested imports. Automated verification covers these changes; manual device and real-provider checks remain open.

**v0.12 non-destructive restore comparison (November 27, 2026):** Restore confirmation now previews current → incoming counts across listening, tournaments, quizzes, artists, imported playlists and lyric offsets. Any reduction gets an explicit warning; legacy v1 settings omitted from the file are identified as unchanged. Corrupt current data yields a comparison-unavailable warning, not fabricated zeroes. Node and simulated Chromium/Firefox confirmation/cancel checks cover this UI; real cross-device restore verification remains open (#5/#7).

**v0.12 Collection overview milestone (November 27, 2026):** Added full-library saved-song, artist, genre and mood insight totals, transparent missing-metadata disclosure, and top genre/mood quick chips that toggle the existing browse-only facet filters. UI caps remain 40 song cards per page; no persistence changes. Node plus fictional Chromium/Firefox mobile checks cover focus, toggling, counts, and escaping. Manual screen-reader and real mobile acceptance stay open (#7).

**v0.12 saved Collection matching hardening (November 27, 2026):** Genre/mood filters now combine labels that differ only by case, spacing or accent marks and retain selected facets when a representative label changes. Search matches common accent variants in song and artist names. Blank/default saved moods correctly fall back to meaningful provider metadata, while explicit Tune Lab moods win. Node and synthetic Chromium/Firefox fixtures cover saved-data neutrality, filtering and search; physical-device checks (#7) and provider permission review (#3) remain open.

**v0.12 Collection genre/mood faceted browsing (November 23, 2026):** Saved Collection now supports combined global genre and mood filtering, full-library facet counts, Tune Lab mood overrides, 40-card paging, existing search/sort, accessible match counts and Clear Filters recovery. Filtering is browse-only; full CSV/JSON/progress backups still contain all saved tracks. Added 123-song Node and fictional 390px Chromium/Firefox regressions for keyboard focus, escaping and data neutrality. Manual accessibility and real-device checks remain open (#7); rights review remains open (#3).

**v0.12 verified session mutations (November 23, 2026):** A browser can silently discard session writes without throwing; listening progress now confirms read-back. Keep/Pass (including shared challenges), decision Undo, Collection Remove/Undo, Music Duels Save Podium/Champions, Tune Lab mood, and destructive history reset only update state or report success after confirmed storage. Node regressions cover no-ops, throws, blocked reads and recovery; fictional 390px Chromium/Firefox regressions exercise safe retries. Real browser storage restrictions and device accessibility acceptance remain open (#5/#7).

**v0.12 bounded Collection paging (November 23, 2026):** Large saved libraries now mount at most 40 cards per page, with touch-sized Previous/Next controls, a page selector, visible ranges and accessible focus after navigation. Searches/sorts operate over all saved songs; CSV/JSON/backup exports and Undo retain all data. An indexed catalog lookup and saved-order sort avoid quadratic work on large libraries. Node and fictional 390px Chromium/Firefox 123-song tests cover navigation, full export and unchanged votes. Manual real-device screen-reader/performance verification remains open (#5/#7).

**v0.12 Collection player accessibility and mobile efficiency (November 23, 2026):** Saved-song preview controls now announce the correct Listen/Pause/Cancel loading action for the visible title, while repeated media timeupdates skip full-grid control scans until playback state actually changes. Rendered Collection grids invalidate the cached state so active buttons remain correct after sorting. Node plus synthetic 390px Chromium/Firefox coverage verifies labels and no unnecessary button traversals. Real phone and assistive-technology verification remain open (#7).

**v0.12 Music Duels accessible preview recovery (November 23, 2026):** A failed or browser-blocked contender preview now retains a persistent error and keyboard-identified Retry A/B action instead of looking like an ordinary paused recording. A separate polite status announces the failure without flooding the listener with progress updates, and Mystery Matchups exposes only contender A/B. Fictional provider/browser-policy regressions in Chromium and Firefox verify recovery and unchanged votes; manual assistive-technology checks remain open (#2, #7).

**v0.12 Music Duels durability follow-up (November 23, 2026):** Active tournament archives cannot end on an entirely decided nonfinal round without the next round generated by the normal voting engine; such data would be impossible to resume and is rejected during load and backup inspection. Tournament and selection writes now verify read-back, preventing silently dropped browser storage updates from reporting saved success. Node regressions cover incomplete 8/16-song progress, untrusted backups and storage failures. Real-device migration verification remains open (#5/#7).

**v0.12 autoplay quota recovery milestone (November 23, 2026):** When Deezer temporarily rate-limits a preview (HTTP/JSONP 429), continuous listening now stops on the same unheard song rather than skipping multiple recordings and multiplying provider traffic. The track stays eligible for an explicit retry, and a failed signed-preview refresh follows the same quota classification. Chromium and Firefox smoke checks at 390px verify one intentional Pass, no additional votes, no automatic request chain and manual recovery with fictional metadata. Real provider and license checks remain open (#2/#3).

**v0.12 Music Duels archive-integrity milestone (November 23, 2026):** Saved tournaments and backup imports now reject inconsistent round advancement, premature future rounds, mismatched bronze contestants, and podiums that disagree with recorded votes. Node tests verify valid mid-round and complete brackets at 2/4/8/16 entrants alongside forged winner rejection. This guards Hall of Fame results but does not replace real-device or provider licensing checks (#3, #5, #7).

**v0.12 verified restore milestone (November 22, 2026):** Browser-data restores now verify each persisted write or removal and all rollback writes. Silent storage failures no longer report a false success; incomplete recovery is explicitly flagged. Node regressions cover silent `setItem`/`removeItem` failures and malformed Music Duels entries. Physical-device/cross-browser restore validation remains open (#5).

**v0.12 mobile Filters keyboard milestone (November 22, 2026):** The fixed discovery Filters drawer now contains Tab/Shift+Tab focus, preserves Done focus across live rerenders, prevents background rating shortcuts, and clears dialog semantics on close/desktop resize. Chromium and Firefox smoke tests cover 320px/390px dialog behavior. Real mobile-device and assistive-technology verification remain open (#7).

**v0.12 manual media-permission milestone (November 22, 2026):** Manual Play permission denial uses neutral recovery, never a broken-source classification. A persistent keyboard-friendly retry message and same-song single-preview recovery have controlled Chromium/Firefox regression coverage; real device media policies, screen readers and provider usage rights still need review (#2, #7).

**v0.12 Blind Mode accessibility milestone (November 22, 2026):** Discovery's Blind toggle preserves keyboard focus after the card rerenders. Shared blind challenges show a noninteractive Locked indicator instead of a misleading switch; their B shortcut cannot silently change the user's saved preference. Node and synthetic Chromium/Firefox tests at 320px cover these interactions without modifying votes. Manual screen-reader/physical-device verification remains open (#7).

**v0.12 challenge-library usability milestone (November 21, 2026):** Pass the Aux can now browse all eligible unselected saved Deezer songs in 40-row pages, not just the first 40. Search, counts, selected-track exclusion, keyboard focus, 320px mobile controls and page changes have Node and synthetic Chromium/Firefox coverage. Manual screen-reader/mobile-device verification remains open (#7); permissions and real provider playback remain open (#2/#3).

**v0.12 data migration milestone (November 21, 2026):** Authentic early v1 backups with no `savedTracks` property now restore favorite IDs without fabricated track details; malformed v1 and v2 data remains rejected. Export and restore explicitly disclose incomplete favorite metadata, while later playlist/lyric settings are retained on v1 imports. Node and simulated Chromium/Firefox coverage added. Manual cross-device/cross-browser transfer verification remains open (#5).

**v0.12 first-run milestone (November 21, 2026):** New visitors can start their first preview directly from the inline guide, see a loading state, or use the existing single retry action when discovery is unavailable. The action delegates to existing Play, with keyboard focus, no speculative audio request, and no false Keep/Pass. Browser tests use fictional Deezer data; manual licensed playback and assistive-technology checks remain open (#2, #3, #4 and #7).

**v0.12 reliability follow-up (November 21, 2026):** Discovery now uses bounded progressive cooldowns for repeated Deezer failures, while explicit **Retry Discovery** remains available. Node and simulated browser evidence covers rapid-repeat protection and automatic recovery. This does not resolve issue #2's real-provider/manual-availability criteria or issue #3's public-use permission requirements.

**v0.12 development note (November 20, 2026):** Shared blind-challenge reliability and customization advanced through [PR #74](https://github.com/MasynNay/aftertone/pull/74) (valid fresh-browser Deezer links), [PR #75](https://github.com/MasynNay/aftertone/pull/75) (provider-outage retry and honest partial continuation), and [PR #76](https://github.com/MasynNay/aftertone/pull/76) (skip broken audio without false votes). [PR #77](https://github.com/MasynNay/aftertone/pull/77) now ships a searchable, ordered five-song challenge editor. Follow-up work preserves an edited ID-only draft across reloads of the same browser tab when session storage is available. Mocked Node/Chromium/Firefox evidence is not evidence of licensed or reliably available real playback. Leave provider permissions and real-device accessibility issues open.

# AFTERTONE — Product & Engineering Roadmap

**Project:** [AFTERTONE](https://aftertone.masynnay.com/) · **Full-screen app:** [Launch the app](https://aftertone.masynnay.com/demo/) · **Backlog:** [Open issues](https://github.com/MasynNay/aftertone/issues) · **Releases:** [Changelog](CHANGELOG.md)

**Last reviewed:** December 1, 2026  
**Current release:** v0.11.0  
**Approach:** Ship small, verified improvements. Version targets indicate order of work, **not promised release dates**.

AFTERTONE is an independent, free and open-source music-discovery product: real catalog search where available, personalized discovery modes, short previews, Keep/Pass, collection, autoplay, themes, and six Music Duels arenas. The public version runs on GitHub Pages with a browser-side provider adapter; the local Node server remains in `app/server.mjs`.

## Release plan

| Target | Priority | Focus | Status |
| --- | --- | --- | --- |
| **v0.10.2 — Trust & stability** | P0 | Prevent blank pages, recover from provider failures, confirm media permissions | In progress · browser, preview and CSS asset guards shipped |
| **v0.11.0 — More rewarding discovery** | P1 | First-run UX, safe save-data backup/restore, Music Duels hardening | **Released** · [v0.11.0](https://github.com/MasynNay/aftertone/releases/tag/v0.11.0); independent manual checks remain open |
| **v0.12 — Experience & presentation** | P2 | Accessibility/mobile QA, actual app screenshots, better release communication | In progress · keyboard, phone tap targets and contrast improved |
| **v1.0 — Responsible public readiness** | Gate | Only after cross-browser reliability, provider rights, privacy, and licensing are resolved | Conditional |

### v0.10.2 — Trust & stability (next up)

- [ ] [#1: Automated real-browser smoke tests for landing and full app](https://github.com/MasynNay/aftertone/issues/1). Catch broken CSS, import paths and blank app views before deployment.
  - **Automated portion shipped:** [PR #10](https://github.com/MasynNay/aftertone/pull/10) gates deployment on desktop/mobile Chromium. [PR #24](https://github.com/MasynNay/aftertone/pull/24) additionally validates built CSS `url()` references against published files. Manual Firefox/Chrome provider verification remains a separate check.
- [ ] [#2: Recover gracefully from Deezer catalog/preview failures](https://github.com/MasynNay/aftertone/issues/2). **Partial implementations shipped:** [PR #11](https://github.com/MasynNay/aftertone/pull/11) adds Retry Preview, Skip Without Voting, Retry Discovery, and isolated JSONP cancellation; [PR #24](https://github.com/MasynNay/aftertone/pull/24) cleans blocked script insertion; [PR #31](https://github.com/MasynNay/aftertone/pull/31) distinguishes Deezer error envelopes from missing previews; and [PR #34](https://github.com/MasynNay/aftertone/pull/34) verifies an outage and no-reload recovery in Chromium and Firefox. The empty outage state now presents one accessible error and Retry Discovery action. The older mixed-source loader no longer permanently exhausts sources after a temporary error; this path remains disabled in the current Deezer-only startup pending provider authorization and product review. Deezer throttling (HTTP 429 or error envelope) now produces actionable retry guidance and stops additional fallback artist requests; public JSONP responses retain the 429 status. Real-provider availability, regional behavior and usage permissions remain open.
- [ ] [#3: Review third-party music and artwork permissions](https://github.com/MasynNay/aftertone/issues/3). Document authorization or provide a rights-cleared public fallback; a portfolio disclaimer alone does not establish usage rights.

**Exit criteria:** `npm run check` passes; both public routes pass a real-browser smoke test; at least one actual preview is manually tested where permitted; provider failures yield a useful state; required media permissions are addressed.

### v0.11 — More rewarding discovery

- [ ] [#4: First-run guidance and useful empty states](https://github.com/MasynNay/aftertone/issues/4). **First milestone shipped:** [PR #14](https://github.com/MasynNay/aftertone/pull/14) adds inline first-listen steps, non-destructive empty-search recovery, broaden filters and route switching. A subsequent v0.12 development milestone preserves keyboard focus through repeated provider retries, Clear Search, Broaden Filters and route changes, with simulated Chromium/Firefox outage regression coverage. Manual screen-reader, real-device and live-provider checks remain open.
- [ ] [#5: Safe browser-data backup/restore and migration checks](https://github.com/MasynNay/aftertone/issues/5). **Core shipped:** [PR #12](https://github.com/MasynNay/aftertone/pull/12). **Extension shipped:** [PR #13](https://github.com/MasynNay/aftertone/pull/13) adds imported playlist metadata, lyric timing adjustments, backward-compatible v1 restore and late-write rollback to format v2. Current work also prevents silent export of corrupted local progress instead of substituting empty defaults. Manual Firefox/Chrome restoration and future schema migrations remain open.
- [x] [#6: Music Duels reliability across arenas and refreshes](https://github.com/MasynNay/aftertone/issues/6). **Shipped:** [PR #15](https://github.com/MasynNay/aftertone/pull/15) tests all six arenas at 4/8/16 entrants, provides honest size-aware eligibility and empty-pool help, resumes brackets after reload, protects votes on storage failure, and exercises the podium and Hall CSV in Chromium. [Walkthrough](MUSIC_DUELS.md).

**Exit criteria:** New listeners understand the first run; saved data survives upgrades; tournament states are tested and recoverable.

### v0.12 — Experience & product proof

- [ ] [#7: Accessibility and responsive interface audit](https://github.com/MasynNay/aftertone/issues/7). **Partial milestones merged:** [PR #23](https://github.com/MasynNay/aftertone/pull/23) added skip navigation, modal focus management, native Space shortcuts, reduced motion, narrow-screen overflow fixes and representative theme contrast tests. [PR #25](https://github.com/MasynNay/aftertone/pull/25) verified 44px touch targets for primary phone controls. [PR #26](https://github.com/MasynNay/aftertone/pull/26) now names focused app sections and removes whole-screen live announcements; [PR #27](https://github.com/MasynNay/aftertone/pull/27) provides concise, deduplicated preview status announcements. Node/build and Chromium 1440/390/320px checks passed before merging. Manual Firefox, screen-reader, real-device touch, zoom and wider component contrast audits remain; [verification record](ACCESSIBILITY.md).
- [x] [#8: Real application screenshots and consistent release notes](https://github.com/MasynNay/aftertone/issues/8). **Completed:** the product README now shows verified browser captures of Discover, Collection, Music Duels setup, an in-progress four-song bracket, and the completed podium. The [screenshot provenance](SCREENSHOT_PROVENANCE.md) explains fictional test tracks, the real browser workflow and non-claims about external playback; the changelog and [release checklist](RELEASE_CHECKLIST.md) keep releases accountable. Refresh screenshots whenever the UI changes materially.

**Exit criteria:** Representative mobile/desktop checks pass; the README shows the working application; each release explains visible changes.

### v1.0 — Only if the project is ready

A 1.0 label is **not** a deadline or a promise of unrestricted Deezer access. Public distribution of third-party music experiences may require provider or rights-holder authorization. If those rights cannot be obtained, switch to authorized media/sources or restrict affected features. Don't describe browser-accessible previews as inherently licensed.

Before considering 1.0: verified real-browser playback and fallback states, accessibility baseline, privacy review, no known critical regressions, accurate legal/provider guidance, and clear setup documentation.

## What counts as real progress?

Use a simple trail for each improvement:

1. **Issue:** Describe the problem, how to reproduce it, and what “done” means.
2. **Change:** Work on a focused branch or commit referencing the issue (for example, `Fixes #1` when finished).
3. **Evidence:** Run `npm run check`; add a browser screenshot or regression test when the issue affects UI or playback.
4. **Release:** Verify GitHub Pages, update [CHANGELOG.md](CHANGELOG.md), and close the issue once the acceptance criteria are met.
5. **Portfolio:** Update the README only when there's something concrete to show. Don't make cosmetic commits merely to fill an activity calendar.

## Sustainable maintenance rhythm

| When | Checklist |
| --- | --- |
| **On every meaningful code change** | Review affected issue → `npm run check` → verify relevant UI/behavior → commit with a clear message |
| **About once a month (15–30 minutes)** | Open the live site and direct app; test real catalog search, preview, autoplay and a Duels round; review failed Actions runs; confirm links/screenshots work; triage open issues |
| **After each release** | Update changelog, roadmap status, version references, and add any new regression tests |
| **Every quarter** | Review external provider behavior/terms, browser changes, accessibility debt, and whether roadmap priorities still matter |

If capacity is limited, **one well-tested fix per month is better than frequent low-value commits**. Keep incomplete items open rather than marking them shipped for appearances.

## Known boundaries and risk register

- **External music provider:** Deezer API and preview behavior can change or vary by region. Automated mocked tests don't prove live playback. Track live failures explicitly.
- **Usage rights:** Copyrighted audio, lyrics, and artwork require appropriate permissions. The MIT source license covers AFTERTONE code, not third-party media.
- **Static hosting:** GitHub Pages cannot execute the local Node server. The browser adapter and the local app should each have appropriate regression coverage.
- **Local storage:** Browser clearing removes saved progress unless the user has an export/backup. Treat safe recovery as a planned feature, not a current guarantee.
- **Deployment regressions:** Previous stylesheet and ESM import path issues caused blank or unstyled screens. Browser-level smoke tests are the top engineering priority.

## Keeping this roadmap honest

**Planned** = issue exists and acceptance criteria are defined. **In progress** = an implementation branch/PR or documented work exists. **Shipped** = code merged, checks passed, deployed if appropriate, and issue closed. **Blocked** = dependency or provider policy prevents safe completion. Update status as work happens; do not imply a feature is complete solely because CI is green.

The older [NEXT_STEPS.md](NEXT_STEPS.md) records ideas from the early prototype and is retained for historical context. This document is the current source of truth.


**v0.12 preview navigation milestone (November 27, 2026):** Added session-only Auto-advance toggle and neutral Next/Previous controls. Default autoplay remains unchanged, unrated history is bounded and scoped to active feed, and shared challenges remain isolated. Browser/provider rights and physical-device validation remain open.

**v0.12 adaptive discovery ranking (November 28, 2026):** Local recency and confidence weighted artist, genre and mood signals, mode-aware scoring, distinct-artist candidate cohorts, and same-size graph refresh. No external analytics, new provider contracts or persistence changes. Synthetic checks do not establish real-world recommendation quality.

**v0.12 advanced playlist tools (November 28, 2026):** Full-filter bulk additions, unique playlist duplication, reorder by title/artist/reverse, metadata CSV and backup order comparison. Existing collection, playlist schema and preview behavior preserved. Full CI and physical-device review required.


## Post-v0.12 product exploration — proposed December 7, 2026

These are proposed milestones, not shipped features or release commitments. Complete the v1.0 reliability, accessibility and rights gates first; prototype only with authorized media and synthetic test fixtures. Preserve the current free, local-first experience and original app.

| Candidate | Product value | First acceptance slice |
| --- | --- | --- |
| Discovery trails | Explain and revisit a sequence of recommendations rather than just individual songs | Local trail of existing listening decisions with actual recommendation evidence, resume/clear controls and no fabricated similarity |
| Personal listening quests | Turn discovery into a repeatable personal challenge | Opt-in genre/era/artist-diversity quests computed from verified existing decisions, no autoplay farming, no separate account |
| Collection lab | Make a large library genuinely useful | Duplicate recording review with preview before changes, reversible actions, complete backup/export and accessible keyboard navigation |
| Duels seasons | Extend existing leagues and rivalries into repeat play | Local season organizer and archived standings, deterministic scoring/tie rules, resumable rounds, no fake opponents or votes |
| Taste evolution | Show how preferences change over time | Compare two date ranges using retained evidence, disclose missing metadata and small samples, no invented listening time |
| Privacy-first diagnostics | Help listeners diagnose provider/preview failures without exposing their history | Explicit copyable redacted support report; classify timeout, quota, blocked playback and empty results, no track IDs, credentials or telemetry by default |
| Portable challenge packs | Share curated discovery goals beyond an individual duel | Versioned metadata/ID-only import with bounded validation and clear missing-provider behavior; no audio, lyrics or artwork bundled; authorization review before public sharing expansion |

Suggested sequencing: (1) finish current open PR review and physical-device acceptance; (2) diagnostics and collection lab; (3) trails and taste evolution; (4) quests and seasons; (5) sharing only after provider rights review. Each approved slice requires unit regressions, Chromium/Firefox mobile and keyboard checks, backup/migration validation where relevant, and a documented no-release-until-verified checkpoint.
