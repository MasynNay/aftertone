## December 23 — provider recovery preservation

- Exact head `0b517c6` passed [50863642957](https://github.com/MasynNay/aftertone/actions/runs/50863642957): Node/build, Chromium, Firefox and screenshots; deployment skipped. PR #131 currently reports mergeable.
- Regression `54e9bb9` extends synthetic outage/retry comparison to saved track metadata, volume, discovery mix and source as well as votes and favorites. Fresh exact-head CI required. No runtime change, live provider verification or release. #2/#3 remain open.

## December 21 — provider retry regression

- Atlas #132 is merged; integrated exact head `0ee7752` passed [50167917302](https://github.com/MasynNay/aftertone/actions/runs/50167917302) (Node/build, Chromium, Firefox; deployment skipped).
- Strengthened synthetic catalog outage test to observe a fresh provider rejection after keyboard Retry before checking focus and recovery. Previously the old focused button could satisfy the wait before the request completed. Fresh CI required; if retry is intentionally deferred by backoff, inspect the timing rather than weakening the assertion. No runtime or provider changes; #2/#3 remain open. No live playback or physical-device verification.

## December 11 — navigation CI repair

- Exact head `f1d7d41` failed [48718703206](https://github.com/MasynNay/aftertone/actions/runs/48718703206): 620/621 Node tests passed; browser steps skipped. The navigation test expected an inline reduced-motion query after navigation was changed to use the centralized immediate-scroll helper. Updated the assertion to require immediate navigation and retain the helper's reduced-motion check in `1210219`. No runtime change. Fresh exact-head CI required; prior Firefox mission focus failure is not yet verified resolved. No deployment or live-provider testing.

## December 9 — backup protection checkpoint

- Prior exact #131 head `8d75392d9420cedb781f0b9139523a19a0390207` passed [48367711257](https://github.com/MasynNay/aftertone/actions/runs/48367711257) (Node/build, Chromium, Firefox; deploy skipped).
- Continued `integration/taste-map-v013`: backup module `921e832`, controller `e38e28a`, Node tests `3433cc4`, browser regression `a9017c6`. Snapshot affected storage keys before confirmation; reject stale snapshot without writes; verify whole profile after writes and rollback; avoid untouched-key rollback writes. Five Node regressions and browser Storage quota injection verify unchanged keys, visible feedback, focus and retry. No backup format change. Fresh CI required; local full checkout/testing not performed.
- Future proposals: backup confidence check, portable collection audit, cross-tab protection, accessibility expansion and redacted provider health dashboard. Native localStorage does not supply atomic cross-tab transactions; stale preflight reduces but cannot eliminate race risk. Physical-device checks, live provider and permissions #2/#3/#126 remain unresolved. No release, main or Keystoria changes.

## December 9 — catalog recovery regression

Exact head `6ac131c` passed [48357585057](https://github.com/MasynNay/aftertone/actions/runs/48357585057): Node/build, Chromium and Firefox; deployment skipped. New regression `115a374` asserts catalog outage retry leaves audio paused, Play available and continuous listening stopped; fresh CI required. Synthetic provider only; #2 remains open pending authorized live checks.

## December 9 — candidate stabilization checkpoint

- Prior #131 head `6fc179dc6934e8af796543cf5084be677cbd752f` passed [48218755401](https://github.com/MasynNay/aftertone/actions/runs/48218755401) (Node/build, Chromium, Firefox; deploy skipped). 
- Continued `integration/taste-map-v013` with runtime `bc2d8d8`, browser `30ee205` and Node regression `ee46dde`: preserve exact visible recap/mission focus during automatic track change, keep Sound DNA explanation open on same-view redraw, suppress initial preview prewarm during editable artist shortcut navigation. Fresh [48357354514](https://github.com/MasynNay/aftertone/actions/runs/48357354514) started; check latest head CI before review. Local full checkout not performed.
- All older PRs #121/#122/#126/#127–#130 remain open; #122 reports mergeable false, #131 reports mergeable true. #126 is separate rights documentation/outreach, not authorization. Main remains `7f09b5f`. Review matrix maps the consolidation and pending manual gates. Freeze candidate scope except fixes/tests; five ranked post-candidate proposals recorded. No release, physical device or live provider permission verification, or Keystoria changes.

## December 8 — saved artist shortcut regression follow-up

- [48218546507](https://github.com/MasynNay/aftertone/actions/runs/48218546507) on `c0b1def` reported 595/606 Node tests passing. The shortcut introduced a Collection render dependency on optional challenge context in existing fixtures, and accessibility tests matched the old navigation signature literally. Added empty defaults to the view in `f336643`, preserved navigation focus and drawer assertions with the new optional settings in `617c6fd`/`e14f422`, and added a missing-context regression in `36de455`. Fresh exact-head CI required. Do not consider the corrected candidate verified until the entire suite and both browsers pass.

## December 8 — artist discovery shortcut checkpoint

- Prior #131 head `46336b4c96635685b3f027dd735920bc4698ce6c` passed [48216595676](https://github.com/MasynNay/aftertone/actions/runs/48216595676), including Node/build and Chromium/Firefox. Deployment skipped.
- Continued `integration/taste-map-v013`: model/test/controller/view/style/browser commits `beb3729`–`c0b1def`. Collection artist shortcut validates saved identity and known metadata, opens editable search draft, suppresses navigation top-up, reuses normal form and focus handling. No new preference seed or autoplay; collection filters/sort preserved. Two Node tests and browser scenario; fresh CI required. Local full checkout/test not performed.
- Release acceptance matrix updated with verified recap baseline and current candidate gates. Future proposals: artist workspace, period comparison, session aggregate export, collection health, pathways. Stop expanding the candidate until fresh validation and review. #126 rights outreach, live provider and physical devices unresolved. No release/main/Keystoria changes.

## December 8 — session recap validation follow-up

- [48216388356](https://github.com/MasynNay/aftertone/actions/runs/48216388356) on `c47b20d` failed two existing structural Node assertions: the ordinary skip branch now uses braces and records the optional recap event, and verified storage now reconciles recap choices before returning. Corrected assertions in `3cd42ce` and `c688887` to explicitly enforce shared-challenge isolation and successful storage before recap changes. Added memoized DOM/state identity check in `a75f4d5` to avoid repeatedly recalculating counters on unchanged playback timeupdates. Fresh CI required; no browser evidence from failed run.

## December 8 — session recap checkpoint

- Prior #131 head `f8737e777e2a42a160553ab0e043d11c6e6aa392` passed [48214763587](https://github.com/MasynNay/aftertone/actions/runs/48214763587) (Node/build, Chromium and Firefox; deployment skipped).
- Continued `integration/taste-map-v013`: recap model/test/controller/view/style/browser commits `8de8d9c`–`c47b20d`. Explicit Start/Reset, in-memory counters, independent automatic preview budget, committed Keep/Pass reconciliation, no shared challenge counting or audio duration inference. Three Node tests and actual browser scenario for five completed automatic clips, neutral Next, Pass, Undo, reset and opt-out. Fresh CI required. Local full checkout/testing not performed.
- Release acceptance matrix documents outstanding gates. Future proposals: aggregate session review, exploration pathways, artist jump, period comparison and offline-safe progress center. #126 rights outreach remains separate; live-provider permission and real-device checks unresolved. No release, main or Keystoria changes.

## December 8 — mission context checkpoint

- Prior #131 head `2c67248e11bae19b0fe5b124a709bdc8bb75211f` passed [48209852189](https://github.com/MasynNay/aftertone/actions/runs/48209852189) (Node/build, Chromium and Firefox; deploy skipped), verifying Discovery Missions and existing consolidated features.
- Continued `integration/taste-map-v013`: commits `4866188`–`c044b3f` connect optional goal selection to ordinary Discovery, outside the swipe surface, with explicit context eligibility, blind-safe aggregate counts, hidden shared-challenge panel and accessible Change/Clear controls. Added one Node view regression and browser assertions for focus, opt-out, unchanged storage and live Undo progress. Fresh combined CI required; local full checkout/tests not performed.
- Future proposals: session recap, voluntary exploration pathways, quick period comparisons, saved artist/genre discovery links and explicit release acceptance matrix. #126 rights outreach remains separate; real-device and live-provider permission checks unresolved. No release, main or Keystoria changes.

## December 8 — Discovery Missions checkpoint

- Prior #131 head `a43b21f6e11427265ed8eccee0863bbe9c9475b2` passed [48107194159](https://github.com/MasynNay/aftertone/actions/runs/48107194159) (Node/build, Chromium and Firefox; deploy skipped). Rediscovery and its scoped pagination correction are verified together.
- Continued `integration/taste-map-v013`: model/test/controller/view/style/browser/integration commits `c0f2548`–`b0d2ba3`; actual Undo browser regression `5a9a6e5`. Four optional goals, UTC today/7-day period, distinct latest ordinary-discovery evidence, context and metadata disclosure, tab-only selection, focus preservation and progress reversal. No storage schema changes, new provider traffic or playback automation. Fresh CI required. No local full checkout/test performed.
- Future roadmap slices: mission pathways, context chip, session recap, time capsule, comparison studio and release acceptance matrix. #126 rights outreach remains separate; physical-device/live provider/permission checks remain unresolved. No release, main or Keystoria changes.

## December 8 — Rediscovery validation follow-up

- [48106894795](https://github.com/MasynNay/aftertone/actions/runs/48106894795) on `fdb5a4a`: 595 of 596 Node tests passed; one existing pagination assertion searched all rendered HTML for an early song title, now intentionally shown by Rediscovery. Scoped that assertion to actual `track-tile` articles in `fce8ebc`, retaining the original counts and page membership checks. Fresh CI required; no browser result for the failed run.

## December 8 — Rediscovery checkpoint

- Prior #131 head `ff7c4f528ca85400500ee0e73e0d18a93e9fe7f4` passed [48102991364](https://github.com/MasynNay/aftertone/actions/runs/48102991364) (Node/build, Chromium, Firefox; deployment skipped). This verifies performance, preview limits, swipe changes and existing Taste Map together.
- Continued `integration/taste-map-v013`: Rediscovery model, tests, controller, view, CSS, browser and copy commits `d2fa0ee`–`fdb5a4a`. Three bounded plans reuse existing saved audio-preview queue. No new persistence or tracking; explicitly not a last-played model. Stop returns focus to the initiating Rediscovery button; repeat defaults off for that queue. Four Node tests plus browser assertions for keyboard start, saved order, bound, neutral next, stop focus and byte-for-byte unchanged stored progress. Fresh CI required. Local full-repository execution not performed.
- Roadmap now includes missions, session recap, time capsule, artist rotation, listening rituals and notes as proposals only. #126 rights outreach remains separate; no live provider/device/permission verification, release, main or Keystoria changes.

## December 8 — performance/session integration checkpoint

- Prior #131 head `70861434bd6c6289c7179e979bb4ce4653146c07` passed [48082039325](https://github.com/MasynNay/aftertone/actions/runs/48082039325) (Node/build, Chromium and Firefox; deploy skipped), including navigation, UTC drilldown and narrow viewport assertions. Original #121/#122 standalone CI also passed [46191823986](https://github.com/MasynNay/aftertone/actions/runs/46191823986) and [46297146564](https://github.com/MasynNay/aftertone/actions/runs/46297146564).
- Continued `integration/taste-map-v013` / [#131](https://github.com/MasynNay/aftertone/pull/131). Ported #121 runtime/tests (commits `070ee3c`–`db9f9a1`), #122 runtime/tests (`0b3d866`–`11cb523`) using exact matching hunks plus manual reconciliation of imports/render arguments; preserved journalDate, section focus and all newer panels. Added real-controller synthetic five-preview browser assertion `d108895`. Fresh combined CI required. Original independent PRs remain open; do not merge duplicate changes separately. #126 is still independent. Local full-repo execution not performed.
- Future ideas: rediscovery queue, discovery missions, operation-count/device benchmark report, session summary and accessible quick actions. Live Deezer playback, written permissions and physical-device review remain unresolved; no release, main or Keystoria changes.

## December 8 — integrated navigation and drilldown checkpoint

- Prior #131 head `246e2af` passed [47990227378](https://github.com/MasynNay/aftertone/actions/runs/47990227378) including Node/build, Chromium, Firefox; deploy skipped. Standalone #130 corrected run [47989903434](https://github.com/MasynNay/aftertone/actions/runs/47989903434) also passed.
- Continued branch `integration/taste-map-v013` with implementation `6b92470`, `fbc481a`, `8be8e46`, `28dacba`, `f154eaa`; regression commits `8dd594e`, `bee6382`, `cce0f8b`. Seven-target navigator moves focus/scroll without rerendering; trail drilldown applies UTC date/path to the full journal, labels scope honestly and supports clearing date only. Shared date key, no persistence changes. Added Node date/filter/paging and markup tests plus keyboard/320px browser assertions; current CI pending. No local full-repository testing performed.
- Next: confirm expanded CI, fix failures, review #131 as consolidated candidate (not a published v0.13 release), then consider date-range explorer/aggregate export. Other PRs #121/#122/#126 remain independent. #2/#3 live provider and rights verification and physical-device checks remain open. No main/release/Keystoria changes.

## December 7 — Integrated Taste Map checkpoint

- Draft [PR #131](https://github.com/MasynNay/aftertone/pull/131), branch `integration/taste-map-v013`, based on #127 verified head `842d9ae` with models/tests/views from #128, #129 and #130. Runtime/test head `e9ccbe69e64f28a2a26b3adb16b84cfdc8996918`. Reconciled shared views, CSS and browser assertions, preserved each independent regression suite and added two combined tests. No main changes or release.
- #130 full CI [47989225698](https://github.com/MasynNay/aftertone/actions/runs/47989225698) failed Chromium because `.recap-data tbody tr` counted both recap and Sound DNA tables. Node/build passed. Scoped selector to `.listening-recap .recap-data tbody tr` on #130 at `5a302f5` and integration branch; fresh CI required. #128 and #129 had passed independently; integration is not verified until current full combined CI passes.
- Retained the individual roadmap notes below as historical checkpoints. Next: combined CI, fix failures, choose consolidated review path, then improve Taste Map navigation and journal drilldown. #121/#122/#126 remain separate; no live-provider, rights or real-device acceptance established. Local full-repository testing not performed. Keystoria untouched.

## December 7 — Sound DNA checkpoint

- Independent branch `feature/sound-dna-evidence`, draft [PR #130](https://github.com/MasynNay/aftertone/pull/130), main base `7f09b5f`. Implementation/test head `258cd4c64f6f8b7bd1dd4608fd799234a3e040b4`. Model uses distinct deliberate choices, normalized historical/catalog labels, bounded top-five lists, explicit coverage, route/context separation and no fabricated data. Responsive cards and native calculation disclosure. Seven Node regression tests plus browser assertions; check current CI before marking ready. Local full-repository testing not performed.
- Prior PR #129 head `b15aa8f` passed [47979900874](https://github.com/MasynNay/aftertone/actions/runs/47979900874), including Node/build and Chromium/Firefox; PR #128 head `5f1d87e` passed [47977483707](https://github.com/MasynNay/aftertone/actions/runs/47977483707). PR descriptions record the evidence. All are independent unmerged branches; plan a dedicated integration review, preserving each feature and reconciling views/CSS/browser smoke/docs, then run combined full CI. No release or changes to main/Keystoria.
- New roadmap proposals: privacy-safe Sound DNA export, time capsule, Taste Map navigation, rediscovery queue, missions and redacted provider diagnostics. No provider permissions or physical-device/live playback verification; keep #2/#3 open.

## December 7 — Discovery Trails feature checkpoint

- Independent branch `feature/discovery-trails`, draft [PR #129](https://github.com/MasynNay/aftertone/pull/129), base `7f09b5f`. Code/test head `5381c5cae3c344cdbc5a6a0ee241ac15904e178f`. Derives consecutive recorded-choice groups from the existing journal path classification and UTC dates; unknown dates never imply continuity. Latest eight groups/five recent entries bounded, accurate omitted counts, escaped metadata, native details keyboard interaction. No persistence/provider changes.
- Five new Node tests and Chromium/Firefox smoke assertions cover route/date boundaries, unknown timestamps, metadata precedence, bounded rendering, HTML escaping, native keyboard expansion and unchanged local progress. Check fresh CI before marking ready. Local full-repository npm execution not performed during this session.
- Prior Taste Evolution head `5f1d87e` in PR #128 passed [47977483707](https://github.com/MasynNay/aftertone/actions/runs/47977483707), including Node/build and both browser suites. PR #128 and #129 remain separate; resolve overlapping view/browser/docs edits when integrating. Future Trail Explorer, Discovery Missions, Rediscovery, Sound DNA, Taste Twins and Hidden Gems documented as proposals. Real-provider/device and permission gates remain open. No release or Keystoria changes.

## December 7 — Taste Evolution expansion checkpoint

- Initial PR #128 head `27ed152f4d300d649cb9517a9bcb4739dc2c0605` passed [47976527551](https://github.com/MasynNay/aftertone/actions/runs/47976527551) (Node/build, Chromium, Firefox; deployment skipped). Continued same branch. Commits `2c415f1`, `588f860`, `4a212e1`, `1030a3e` extend the comparison with artist overlap, current/previous-only artists, genre Keep/choice counts and metadata coverage; bounded six genre rows, escaped labels and no invented lifetime discovery. New Node/browser regressions require fresh CI. No persistence/network/provider changes.
- Future Sound DNA, Discovery Trails, Music Time Machine, Personal Festivals and Annual Recap proposals recorded in roadmap. Actual live-provider access, permissions and physical-device acceptance remain open. Keep draft pending current-head tests; no release or Keystoria changes.

## December 7 — Taste Evolution feature checkpoint

- Branch `feature/taste-evolution-comparison`, draft [PR #128](https://github.com/MasynNay/aftertone/pull/128), base `7f09b5f`. Implementation/test commits `eb26a1b`, `f706636`, `af874b1`, `4c7709f`. Compare adjacent UTC calendar windows; 7-day selection compares two weeks, 30-day/All history compares two 30-day windows. Current day partial, no invented activity, explicit missing/low evidence. Existing session schema unchanged.
- Browser smoke asserts selected recap period updates comparison and one-sided evidence is disclosed; existing storage-neutrality assertion remains. Node regressions cover boundaries, normalization and accessible markup. Local git ls-remote failed DNS; Node 22.16.0/npm 10.9.2 available but full checkout unavailable. Check latest PR workflow before marking ready; real device/provider checks and rights issues #2/#3 remain open.
- PR #127 final previous head passed [47975037396](https://github.com/MasynNay/aftertone/actions/runs/47975037396), including Node/build and both browser suites. Leave separate PRs unmerged; reconcile overlapping docs and browser-test edits during review. No release, no Keystoria modifications.

## December 7 follow-up — static API contract and future product exploration

- Earlier PR #127 head `4ca488e` passed Actions [47885953933](https://github.com/MasynNay/aftertone/actions/runs/47885953933). Continued on the existing branch instead of opening an overlapping adapter PR: implementation `45bd213`, tests `80ea56f`. Pre-aborted static requests now reject before routing; explicit signal overrides and cancellation reasons are covered, and the health test reads the package version. Expanded CI must be checked separately.
- Added proposed post-v0.12 product exploration to the roadmap (diagnostics, collection lab, discovery trails, taste evolution, quests, Duels seasons and portable challenge packs). These are proposals, not implemented milestones. Rights and real-device acceptance remain gates.
- Local Node v22.16.0/npm 10.9.2 available, but git ls-remote failed to resolve github.com. Full local checkout/npm checks unavailable. No release or Keystoria changes.

## Latest engineering checkpoint — December 7, 2026

- Current `main` before this focused fix: `7f09b5fbfa2dff2e272aff14ad0de93ec9bb48bf`. The public static adapter's `/api/health` payload still returned `version: 0.10.1` although `package.json` and the only published release identify v0.11.0. Updated the health response to `0.11.0` and added a Node regression checking status, application name, version and `static-deezer` mode.
- Work is on `fix/static-health-version-20261207`; CI evidence is pending until the PR workflow runs. Local npm/Node and browser validation were not available through the GitHub connector; do not claim them. This metadata correction does not test live Deezer playback or provider/media permissions. Keep issues #2 and #3 open.
- Existing PR #126 documents the Deezer permission question and product-specific outreach packet; its PR workflow [47617807534](https://github.com/MasynNay/aftertone/actions/runs/47617807534) passed Node/build plus Chromium and Firefox smoke. It does not obtain approval. Existing PRs #121/#122 remain open and should be reviewed independently.
- No release was initiated. Keystoria was not accessed or modified.

## Latest verified state — December 5, 2026

- Current `main` is `fcd879acc89273fe1b49ec0a94c8a80267ded08e` (`docs: record successful Aftertone deployment verification`).
- Main workflow [47611614631](https://github.com/MasynNay/aftertone/actions/runs/47611614631) completed successfully on this exact commit. Both `test-and-build` and `deploy` succeeded; the run includes `npm run check`, static build/site validation, Chromium smoke, Firefox smoke and GitHub Pages deployment. This supersedes the older note below that a repeat run was still underway.
- Verified-release workflow [47612056970](https://github.com/MasynNay/aftertone/actions/runs/47612056970) also completed successfully. The repository currently lists only the existing [v0.11.0 release](https://github.com/MasynNay/aftertone/releases/tag/v0.11.0); no new release was published by this run.
- P0 issue [#2](https://github.com/MasynNay/aftertone/issues/2) is substantially covered by merged implementation and synthetic tests: catalog/JSONP failure states, timeout/network/script-insertion cleanup, HTTP-200 quota error envelopes, fresh preview-link retry, skip-without-voting, provider-specific recovery messages, mixed-source batch isolation, and bounded discovery retry backoff. The issue remains open because CI uses fixtures and does not prove live Deezer availability, regional playback, or real-device behavior. Do not close it based on CI alone.
- Issue [#3](https://github.com/MasynNay/aftertone/issues/3) remains a separate permission/rights gate for the public demo. Do not perform or advertise public music-preview use as authorized without provider guidance/approval. No new live-provider test was performed in this checkpoint.
- This is a documentation-only reconciliation; no runtime code or licensing claims changed.

## Static API origin isolation — December 5, 2026

- PR [#125](https://github.com/MasynNay/aftertone/pull/125) was reviewed, marked ready and squash-merged into `main` as commit [5ba926c](https://github.com/MasynNay/aftertone/commit/5ba926c48341c8fb05178feac2ab9d96be59e7f4).
- The GitHub Pages adapter now intercepts `/api/` only when the resolved URL origin matches the current page. External absolute URLs and Request objects whose path happens to start with `/api/` pass unchanged to native `fetch`.
- PR-head Actions run [47168362085](https://github.com/MasynNay/aftertone/actions/runs/47168362085) passed Node syntax/checks, static build/site validation, Chromium smoke, and Firefox navigation/keyboard smoke. The PR deploy job was correctly skipped.
- Main-branch workflow [47610674057](https://github.com/MasynNay/aftertone/actions/runs/47610674057) completed successfully: Node checks, static build/site validation, Chromium smoke, Firefox smoke, Pages artifact upload, and deploy job all passed. The Collection quick-filter toggle/reset assertion that failed in earlier run [47157210924](https://github.com/MasynNay/aftertone/actions/runs/47157210924) passed in this deployment run. A targeted rerun of `test-and-build` (job `145962179358`) is underway to check repeatability; its final result should be appended here.
- Local npm execution was not performed in this environment. CI uses controlled fixtures; it does **not** verify live Deezer availability/playback or provider/music/lyrics/artwork permissions. Keep issues #2 and #3 open.
- No release was published. Publishing remains a separate, permission- and readiness-gated workflow.
# AFTERTONE development checkpoint — maintained through 2026-12-01


## Current working state — December 1, 2026

- Main base for this work: `65802d9c3f90bc998a543e9e4260e832cc400028` (PR #120). Keystoria was not accessed or modified.
- Existing open PRs #121, #122 and #123 are separate from main. Their latest recorded GitHub Actions runs were successful: [#121 run 46191823986](https://github.com/MasynNay/aftertone/actions/runs/46191823986), [#122 run 46297146564](https://github.com/MasynNay/aftertone/actions/runs/46297146564), and [#123 run 46294621890](https://github.com/MasynNay/aftertone/actions/runs/46294621890). Do not assume their changes are merged.
- [PR #124](https://github.com/MasynNay/aftertone/pull/124), branch `fix/static-api-request-input-20261201`, adds fetch-compatible `URL`/ `Request` input handling to the GitHub Pages API adapter. It inherits `Request.signal`, honors an explicit init signal (including the undefined-vs-null distinction), and returns 405 for non-GET static API calls. Regression tests cover URL routing, abort cleanup, fresh retry, signal precedence and method rejection.
- PR #124 implementation commits: `b585f3cba1d1456c504e35ce0169ab208e693a47` (adapter, tests and roadmap/changelog entry), `b66078bf653f34b10d3d76f9a330141541f15511` (correct Request signal inheritance when init.signal is undefined), and `5024615a51626909041916084cf282c18d64b332` (regression for that edge case).
- GitHub Actions run [46712461564](https://github.com/MasynNay/aftertone/actions/runs/46712461564) passed the Node syntax suite, `npm run check` (automated tests plus static build/site validation), and the full Chromium and Firefox smoke suites. These use synthetic provider fixtures and do not verify live Deezer playback or media rights. The run validated implementation/test commit `5633ea1416ed0f8d2fbb6c4a9036c9387377eb72`. A later checkpoint-only commit `c104747e3cf9b6789099dae260f4a7cfcb2d4ca3` records the result and changes no runtime or test files; it has not had a separate workflow run.
- Local Node.js v22.16.0 and npm 10.9.2 are installed, but a shallow clone failed because this execution environment cannot resolve `github.com`; local `npm run check` was therefore not run. GitHub Actions is the available full-repository validation path.
- This change does not test live Deezer availability/playback or grant music, lyrics or artwork permissions. Keep issues #2 and #3 open. No release was published.

## Why this recovery exists

The first GitHub Pages version called "v1.0.1" was an independent, 12-track fictional static showcase. It **did not** retain the original app or Deezer features. The user explicitly rejected this replacement. Do not ever re-label that showcase as the complete app.

## Restored / built

- Source: genuine AFTERTONE v0.10.0 from preserved `AFTERTONE_FULL_LOCAL_v0.10.0_MAC.tar.gz`.
- Version set to 0.10.1. Preserved original server, user state keys, CSS/themes, player, autoplay, Duels, Collections and discovery modules.
- Added `src/static-adapter.mjs` and `public/api-browser.js`, which mirror the server's important `/api/*` endpoints in the browser using Deezer's public JSONP API. Browser code directly uses signed Deezer preview CDN URLs on demand.
- Original main UI now uses `apiFetch` for its seven API routes. In the local server on port 4173, this delegates to original Node routes; on public static hosting, it uses the browser adapter.
- Static build publishes original UI and shared modules, rewrites absolute module paths to relative paths for GitHub Pages and installs a CNAME.
- Browser adapter contract tests use mocked Deezer JSONP. `npm run check` should pass **217 automated tests**. E2E Chromium and external Deezer were not possible in current sandbox (browser navigation blocked by administrator, outbound DNS unavailable). DO NOT claim real live Deezer playback is verified.

## Deployment plan

1. Replace the *repository source files* with this recovery package (not the `dist/` output only). Keep `.github/workflows/pages.yml` GitHub Pages Actions workflow.
2. Run checks and deploy. Verify Actions success and check `https://aftertone.masynnay.com` with browser developer tools.
3. Confirm actual Deezer tracks, artwork, preview play, autoplay, search and at least one Duels matchup on the deployed domain.
4. Obtain provider approval for long-term public discovery-game use.

## Known boundaries

- GitHub Pages has no backend; this adapter uses trusted-domain JSONP so it can query Deezer without an open public CORS proxy. Deezer could remove JSONP in the future.
- Live Deezer availability and audio playback have **not** been network verified in this sandbox. Do not misrepresent simulated tests as live validation.
- Optional lyrics may require an authorized lyrics integration and a CORS-permitting endpoint.
- User should not need to redo Cloudflare CNAME (`aftertone` → `masynnay.github.io`), since this preserves the existing GitHub Pages domain.

## VERIFIED PUBLISHED MILESTONE — 2026-11-07

- Restoration commit `38a6d4660f542d6661cb5085151f00c136ef812a` was pushed to `main`, with GitHub Pages workflow run `42407689597` completed **successfully**.
- This replaces the 12-song fictional site with the original v0.10 UI and the browser-side Deezer adapter.
- Local `npm run check` reported **235/235 passing** on Node.js v22.16.0.
- Static dependency scan: **41 JavaScript modules, 0 missing static imports, 0 Node-only module imports**.
- Local Node `/api/health` and `/` smoke checks passed. Version labels updated to v0.10.1.
- The sandbox blocks all Chromium navigation with `net::ERR_BLOCKED_BY_ADMINISTRATOR` and cannot DNS-resolve `api.deezer.com`; therefore **LIVE Deezer playback is not yet browser-verified**. The provider's JSONP pattern was supported in external testing as of October 2026, but this does not replace a direct verification of this site.
- Next manual validation on a normal device: open `https://aftertone.masynnay.com`, hard-refresh, search an artist, play a real Deezer preview, change volume, let autoplay advance, Keep a track, and open Music Duels. Check browser console/network for errors.
- Deezer API accessibility does NOT grant legal permission for public music games. Consult provider terms and obtain approval where required. The local Node app is preserved.

## Portfolio landing and embedded original demo — November 7, 2026

- `site/` contains the restored informational landing page adapted from the previous portfolio experience, a once-per-session disclaimer dialog, and an iframe of the **original** `/demo/` application. No mock music demo or commercial media has been copied into the page.
- `scripts/build-static.mjs` now publishes `site/index.html` at the domain root and the untouched `public/` app with `src/` modules under `/demo/`. The original Node server continues to serve its existing `public/` paths locally.
- `site/splash.js` stores dismissal only under `sessionStorage` key `aftertone:portfolio-intro:v1`; original app state is untouched in localStorage. The `allow="autoplay"` iframe attribute supports playback after a user gesture, not unprompted audio.
- The portfolio disclaimer makes the site's independent, experimental nature and third-party media limitations clear; a disclaimer does not grant music usage rights. Deezer live browser access cannot be tested from the restricted browser sandbox.
- Browser rendering of the marketing shell and modal was checked with Playwright `set_content` (network navigation was blocked by administrator); DOM + static build checks run locally.
- Next check after deployment: browse the root, dismiss splash, scroll to live demo, confirm real Deezer search, artwork and preview, and click Open full screen; verify both views use the same saved collection.

## Portfolio splash and repository cleanup checkpoint — 2026-11-07

- Added first-visit modal disclaimer and product/engineering portfolio landing, with the real application embedded at `/demo/` and a full-screen link.
- Consolidated original app files under `app/` and moved launchers under `scripts/launch/`; moved this checkpoint under `docs/development/`.
- Preserved local `npm start`, build, GitHub Pages workflow, and original app behavior.
- Before publishing: `npm run check` and browser smoke-test landing, modal, iframe, Deezer-shaped data, and direct app route.
- Do not confuse GitHub Pages build success with real Deezer preview approval or live provider playback.

## Live-site CSS and app boot repair — November 7, 2026

Root cause identified from user screenshots:
1. `site/index.html` referenced `./assets/styles.css`, but the build publishes `site/styles.css` to `dist/styles.css`. Portfolio landing and welcome modal therefore rendered as unstyled HTML.
2. The static build moved `app/public` into `dist/demo/`, but only adjusted root imports in `main.js` and `api-browser.js`. `views.js` and `duels-view.js` continued importing `../src/...`, which resolves outside `/demo/` and breaks the browser module graph, leaving an empty app content area.

Repair:
- Update portfolio stylesheet to `./styles.css`.
- Rewrite browser module imports from both `/src/...` and `../src/...` to `./src/...` in every published public module.
- Make the introductory portfolio disclaimer a genuine edge-to-edge full-screen modal with a clear primary **Enter AFTERTONE** link to the real `/demo/` app, and a secondary portfolio-info option.
- Upgrade `scripts/check-site.mjs` to validate emitted CSS/HTML paths and **every locally imported ES module** (including indirect imports), not just string snippets.
- Local Node checks after repair: 217/217 pass; static build passes; import graph validates 40 modules and 67 local imports. Chromium `page.set_content()` visual rendering verifies 1440x900 full-screen modal and styled landing; complete live navigation and Deezer playback are blocked from sandbox network access and must not be represented as verified.

Upon committing, confirm GitHub Actions succeeds and have user hard-refresh `https://aftertone.masynnay.com/` and `https://aftertone.masynnay.com/demo/`. The real provider's Deezer access still depends on Deezer JSONP/CDN availability.


## Keystoria-style portfolio homepage redesign — November 7, 2026

- User requested no mandatory portfolio disclaimer popup and an introductory showcase like `keystoria.masynnay.com`, with **Explore the Experience** directly launching the original app.
- Rebuilt `site/index.html` and `site/styles.css` as a standalone portfolio experience: Keystoria-inspired hero, four experience cards, listening-interaction spotlight, engineering cards, inline third-party rights notice and direct-launch CTA. AFTERTONE's original lime/charcoal visual identity retained.
- The homepage's illustrative UI preview is labeled as an illustration, not a real screenshot or live player. The actual unchanged application remains at `/demo/`.
- Removed the obsolete `site/splash.js` and build copy; no HTML dialog, iframe, or JavaScript remains on the portfolio homepage.
- Added `test/portfolio-navigation.test.mjs` and updated `scripts/check-site.mjs` to check direct routes, published CSS, no dialog/iframe, app ESM imports and Deezer adapter.
- **Do not roll back to a modal or embedded player**. User prefers the direct-launch portfolio flow used by Keystoria.
- Verify `npm run check` and GitHub Actions deploy. Live Deezer playback still needs verification in a real browser and rights review; do not overclaim.

## README application gallery — November 7, 2026

- Rendered the actual `dist/demo/` application UI in Chromium using the published ES module graph, with a **screenshot-only mocked provider** because local/live page navigation was restricted in this environment.
- Captured actual views for Discover, Collection (five Keep actions), and Music Duels arena selection, with synthetic sample titles and locally authored placeholder album art. Screenshot captures do **not** imply successful Deezer playback or media permission.
- Gallery assets: `docs/screenshots/app-discover.webp`, `app-collection.webp`, and `app-music-duels.webp`. README now displays the app gallery ahead of the portfolio screenshot and includes a clear fixture disclosure.
- Verified `npm run check`: **221/221 tests passing**, build and 67-import ESM graph checks passing. No files in `app/` changed.
- Follow-up: when permitted, manually capture genuine Deezer music screens with authorization and replace sample-data screenshots. Keep rights and provenance honest.


## Editorial consistency pass — November 7, 2026

- Revised visible presentation copy: navigation, title case for discovery paths and section headings, capitalization of tournament actions, Runners-up pluralization, punctuation, and app metadata.
- Updated three existing snapshot-like text assertions, and added three focused editorial consistency tests. Full local `npm run check` passed **224/224 tests**, with static build and **67/67 local ESM import links** validated.
- Scope is intentionally copy-only; preserve routes, controls, source IDs, data keys, Deezer adapter and business logic. README section casing and changelog aligned.
- Check GitHub Pages build after publishing. Live provider playback is not exercised by CI and must never be described as verified merely because CI passes.


## v0.10.2 automated browser gate shipped — November 11, 2026

- PR #10 (https://github.com/MasynNay/aftertone/pull/10), squash commit `2a76b48023ae34795c7a71f2a6255be6352f1df7`, was merged into main. Main workflow run `43136162194` passed both browser and deployment jobs.
- New `scripts/browser-smoke.py` serves actual `dist/` locally in CI with Playwright Chromium on Ubuntu 24.04: desktop (1440×900) and mobile (390×844). It tests homepage styling, direct app launch, discovery screen, Collection, Music Duels, local HTTP errors and uncaught JS exceptions.
- CI always runs `npm run check` (224/224 tests on this head) before browser testing. If the browser check fails, Pages is not uploaded/deployed. PR checks do not deploy.
- Deezer JSONP is mocked with fictional track fixtures and all other external network is blocked. **Do not claim this verifies live provider playback, data rights, or availability.** Issue #1 remains open for manual Firefox/Chrome/Deezer checks.
- Another PR (#9, JSONP cancellation isolation) remains open and was intentionally not modified/merged here. Check its workflow changes for conflicts before a later merge.
- Continue next with #2 provider outage behavior and #3 rights review; never swap the full app back to a synthetic showcase.


## Provider recovery PR — November 11, 2026

- Started a v0.10.2 provider-recovery patch from the current main branch. Incorporated the tested JSONP per-request isolation from prior PR #9 without overwriting the newer Chromium deployment workflow.
- Added user-facing Retry Preview and Skip Without Voting controls after failed audio. Retry invalidates cached resolved preview and clears failed-track status before fetching again; Skip advances neutrally and preserves favorites/history.
- Added Retry Discovery when catalog failures are visible; prevented repeated media error callbacks from incrementing autoplay failures repeatedly.
- Chromium smoke test now forces a blocked fixture CDN and checks recovery controls appear and Skip leaves journey count unchanged. All simulated results are test-only and do not establish real Deezer playback or media rights.
- Do not merge if GitHub Actions browser or Node tests fail. Track provider licensing separately in issue #3.


## Deezer recovery implementation shipped — November 11, 2026

- PR #11 `https://github.com/MasynNay/aftertone/pull/11` merged as `b5db11e089fce10638a3e23a5494e0c3d5ded9a5`, incorporating prior PR #9's JSONP abort isolation. PR #9 was closed as superseded, not merged, to preserve the newer Chromium workflow.
- Main UI offers Retry Preview and Skip Without Voting after a failed recording; retry invalidates cached previews and skip does not record a decision or change favorites/history. Catalog failures include Retry Discovery.
- Node regression tests cover per-request cancellation isolation and script timeout/network cleanup. Chromium PR run `43138292719` passed, including deliberately blocked audio and neutral-skip validation.
- Issue #2 remains open for actual provider/region validation. Issue #3 remains open for required third-party media permissions. CI success is not proof of live Deezer playback.


## v0.11 data durability milestone — November 11, 2026

- Merged PR #12 as `4f3af6775aee17ecabbc531010249967b6592090`: backup/restore from Collection in the original full AFTERTONE app.
- New `app/src/progress-backup.mjs` exports versioned JSON for sanitized local session, duel archives, Tune Lab results and artist seed choices. No audio, Deezer tokens, or copyrighted recordings are bundled. Size cap: 4 MB.
- Restore validates input fully first, confirms destructive replacement, backs up prior storage keys, performs writes, and attempts rollback on failure; full app reload rehydrates imported data.
- Node tests cover valid round trips, corrupted/oversized/unsupported backups, transactional rollback, and Collection UI. Browser smoke test downloads and imports the real file with a deliberately damaged test session and verifies recovery. PR #12 CI passed.
- Not yet included: optional imported playlist files, lyric timing offsets, additional migration formats. Keep roadmap issue #5 open until those omissions are addressed and cross-browser manual restore is checked.
- Never conflate mocked Deezer browser tests with proof of live provider authorization or playback.


## Optional playlist and lyric preferences backup extension — November 11, 2026

- Work staged on branch `feature/complete-progress-backups-v011`, extending PR #12 data durability without altering Deezer, app navigation or playback logic.
- New backup format v2 contains sanitized imported playlist `artist/title` pairs (up to 3000) and manual per-track lyric offsets (up to 200); original v1 backups are accepted, preserving destination playlist/offset settings because v1 had no such keys.
- Validate complete file before writes, include optional keys in the transaction, and delete old playlist on v2 import when backup playlist is null. Rollback includes removal/overwrite of optional keys.
- Added unit tests for old-file import compatibility, malicious/oversized entries, optional-key roundtrips, and rollback after later writes. Browser smoke test now verifies both fields survive real file download/upload.
- Need green PR test/build, merge, and successful live Pages run before calling shipped; manual browser/provider verification remains separate.


## Progress backup format v2 merged — November 11, 2026

- PR #13 `https://github.com/MasynNay/aftertone/pull/13` merged as `3c7a85fac9c162409c287c49adde873da1df6c36`.
- Local backup exports now include imported playlist song/artist pairs and lyric timing adjustments, with v1 backup compatibility preserving optional destination keys.
- Untrusted playlist/offset values are bounded and validated before the six-key restore transaction; late-write rollback is tested and v2 can intentionally clear an absent playlist.
- PR GitHub Actions run `43141248271`: **240/240** Node tests and desktop/mobile Chromium browser check passed, including actual backup export/import of optional fields with a test fixture.
- Monitor the final main-branch Pages workflow after merging. Issue #5 remains open for manual Firefox/Chrome restore checks and future state-schema migrations. Rights/provider playback verification is independent.


## v0.11 first-listen guidance candidate — November 11, 2026

- Branch `feature/v011-first-run-discovery-guidance` adds a compact inline three-step discovery guide only when history is empty. No extra modal, no portfolio homepage changes.
- Empty search/error views offer Retry Search, Clear Search, Broaden Filters, an alternate listening path, and Search for an Artist as appropriate. Broadening resets genre/language/era but preserves decisions, favorites, and seeded artists; the destructive Replay Heard Songs option was removed from the empty card.
- Added targeted Node UI tests and a real Chromium assertion that the first-session steps render on desktop and mobile. Do not merge if CI fails.
- Real Deezer playback and rights remain unverified. Check PR and Pages deployment before describing as shipped.


## First-listen guidance and empty-state recovery merged — November 11, 2026

- PR #14 `https://github.com/MasynNay/aftertone/pull/14` merged as `c3073b862f03bb49d6dc9312de1d5ba07db53977`. PR GitHub Actions run `43142580900` passed **245/245** Node tests plus desktop and mobile Chromium smoke checks.
- First-session guide now appears inline for listeners with zero decisions: choose path, press play, Keep/Pass. No extra homepage popup or change to the original app's onboarding flow.
- Empty catalog/search UI provides retry, clear search, broaden genre/language/era filters, another path and artist search without resetting history/favorites. Deleted the destructive Replay Heard Songs option from this recovery area (the separately confirmed reset function remains available elsewhere).
- Added `docs/FIRST_LISTEN.md`, deterministic regression tests, and Chromium first-run guide checks. Keep issue #4 open for manual keyboard and Firefox UX checks.
- Deezer API and real preview availability/permissions are not established by mocked test fixtures. Monitor the public GitHub Pages run before describing deployment as finished.


## Music Duels reliability complete — November 11, 2026

- PR #15 (https://github.com/MasynNay/aftertone/pull/15) squash merged as `014c1bfbdd1cd542421a1407844ff8e0a4210a6d`; PR Actions run `43143996090` passed **251/251 automated tests** and desktop/mobile Chromium browser checks.
- Every arena readiness indicator follows selected 4/8/16 contestant count and Discovery/Favorites pool; missing verified genre/year metadata remains ineligible. The **Find More Songs** action returns to Discover for honest unavailable pools.
- New localStorage `aftertone:duels:selection:v1` restores an opened bracket on refresh and preserves explicit Close; the existing archive key remains unchanged. Creation, deletion and voting update UI state only after save succeeds.
- `test/duels-reliability.test.mjs`: 6 arenas x 3 sizes, reload after every vote, bronze before final, podium and Hall CSV, mystery reveal, poor/unknown metadata, unavailable pools and selection behavior. Chromium test follows a real UI create/vote/reload/resume/complete/export/close/reopen path using fictional fixture tracks.
- Added updated `docs/MUSIC_DUELS.md` practical verification walkthrough and kept README screenshot. Mark issue #6 done after confirming the main deployment. Manual live Deezer playback and provider rights still require separate verification (#2/#3).


## Verified v0.11.0 release stopping point — November 11, 2026 (America/Denver)

- User requested to stop for the night and publish a genuine recent GitHub release, rather than begin more feature work.
- Main was `05b673b05f46f20e3626583b4c636ecc7d159875` at release preparation, with a successful Pages workflow `43144676750`, zero open pull requests, and no existing GitHub Releases.
- Prepared v0.11.0 source-only release: package version, README, roadmap, changelog and `docs/releases/v0.11.0.md`; includes first-listen guidance, Deezer recovery, full progress backup formats, Music Duels six-arena reliability, and 251 passing Node tests plus Chromium end-to-end evidence.
- Added a GitHub Actions release publisher triggered **only by a successful main-branch Pages workflow**; it verifies the deployed SHA is still current, requires matching versioned release notes, and uses `gh release create` once. GitHub tag and release should point to the verified deployed commit. If it fails, inspect Actions before claiming a formal release was published.
- No runtime application behavior changed for versioning. No new feature branches. This is a deliberate evening checkpoint.
- NEXT: validate GitHub Releases shows `v0.11.0`, verify the release tag SHA and successful Pages + release workflow, then leave stable; later prioritize v0.12 accessibility/mobile polish and unresolved real Deezer/media rights review (roadmap #1–#3).


## v0.12 keyboard and narrow-mobile baseline merged — November 16, 2026

- Implemented [PR #23](https://github.com/MasynNay/aftertone/pull/23) on `feature/v012-keyboard-modal-mobile-a11y`, squash commit `24f4022459e2a86c7f9a8dc32b6aa4b6c9c8b065` on main.
- App: keyboard skip link, labelled nav and `aria-current`, trap/return focus in modal dialogs, respect native Space/arrow behavior for focused controls, visible theme-token focus rings, and reduced-motion rules. App footer corrected to existing formal release v0.11.0; **v0.12 has not been tagged**.
- Browser regression caught real 390px topbar and 320px listening-card overflow; both fixed. All six bottom navigation sections visible. Corrected Sandstone/Solarized contrast tokens and their generated CSS; new automated test covers four common text-contrast pairings across 20 themes.
- **PR GitHub Actions run 43982300690** passed **265 Node tests**, Chromium portfolio/application smoke at **1440×900, 390×844, 320×740**, keyboard dialog cycling, Escape return focus, native Space navigation, and mobile overflow checks.
- The older open PRs #21 (static CSS asset check) and #22 (Deezer JSONP append-failure recovery) were deliberately left untouched. The real provider and rights review remain unresolved.
- Update roadmap issue #7 with evidence but leave open for manual Firefox/assistive-tech, 200%-zoom, complete component color/contrast and touch-target verification. [Test record](../ACCESSIBILITY.md). Follow up on Pages deployment of main before claiming live shipping.


## Safe static assets and Deezer JSONP cleanup merged — November 16, 2026

- Built on top of current v0.12 keyboard/mobile checkpoint without overwriting either the app or newer documentation. Older PRs #21 and draft #22 conflicted on the historical `CONTINUE_HERE.md` appendix despite green earlier branch checks. Ported **functional code and tests only** to [PR #24](https://github.com/MasynNay/aftertone/pull/24).
- Branch: `feature/v012-static-asset-and-jsonp-hardening`; tested SHA `dd80ad4b41c1f56d46c64c5b65c4fb13dcb6fda1`; squash merged SHA `e15ea0185d25974046ffd24e62a72de05b63835c`.
- CSS checker `scripts/check-css-assets.mjs`, tests `test/css-assets.test.mjs`, and `scripts/check-site.mjs` integration reject missing local assets and escaping relative CSS file paths. Current Pages build has 0 local CSS `url()` references; artificial fixtures exercise success/failure.
- Deezer JSONP adapter `app/src/static-adapter.mjs` catches synchronous `document.head.append(script)` failure and passes the error into the existing cleanup, avoiding leaked globals and timers. `test/jsonp-failure-recovery.test.mjs` verifies cleanup and subsequent request reuse.
- PR Actions run `43998075871` passed **268/268 Node tests** and Chromium smoke at desktop 1440×900, phones 390×844 and 320×740.
- Superseded PRs #21 and #22 were commented on and closed, with links to #24. No new formal release tag was created. Real live Deezer playback/authorization remains unresolved (#2, #3). Next: check final Pages deployment, then continue issue #7 manual accessibility/zoom/touch and issue #8 portfolio proof, without claiming unverified browser or music rights tests.


## v0.12 phone touch targets merged — November 16, 2026

- After the CSS asset/Deezer cleanup milestone, worked on [PR #25](https://github.com/MasynNay/aftertone/pull/25) (`feature/v012-phone-touch-targets`). Squash merged as `f8849816ffa5f9682b0760178b35406e0efaf988`.
- Ensured **44px min rendered width/height** for mobile header appearance, sound, help and Filters controls, and all six bottom navigation buttons. Recovery actions, Collection backup and Duels recovery received 44px min height on phones. Redundant breadcrumb hidden under 360px rather than squeezing controls.
- Extended `scripts/browser-smoke.py` to measure ten actual phone touch rectangles at 390px and 320px, in addition to existing keyboard focus, no-overflow and full app smoke.
- [Run 43998680847](https://github.com/MasynNay/aftertone/actions/runs/43998680847) passed **269 Node tests** and Chromium at **1440×900, 390×844, 320×740**. Desktop app and Deezer code unchanged from prior milestone. Existing v0.11.0 GitHub Release not modified.
- Continue issue #7 manual hardware/Firefox/screen-reader/200%-zoom and broader per-component contrast review. Do not claim full WCAG compliance or media rights approval. Check latest Pages Actions success before describing new touch layout as live.


## CSS asset symlink boundary — November 17, 2026

- [PR #49](https://github.com/MasynNay/aftertone/pull/49) tightens `scripts/check-css-assets.mjs` so an asset path cannot pass the published-root check by resolving through a symlink outside `dist/`.
- Added regression tests rejecting escaped symlinks while allowing valid in-tree aliases. This is a static build-integrity guard, not a provider or listening UI change.
- [GitHub Actions run 44142411284](https://github.com/MasynNay/aftertone/actions/runs/44142411284) completed successfully with automated checks and both browser engines. The originating local environment could not clone the repository; the CI run provides the verification evidence.
- No live Deezer playback or media permissions were tested. Merge only with successful current-branch checks; do not claim rights clearance or a formal release.
