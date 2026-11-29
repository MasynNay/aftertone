# AFTERTONE development checkpoint — 2026-11-07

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


## v0.12 session preview budget browser-validation follow-up — November 29, 2026

- Current main before this follow-up: `65802d9c3f90bc998a543e9e4260e832cc400028` (PR #120, advanced playlist curation). PR #121 (mobile/large-library performance) remains open; its PR workflow `46191823986` completed successfully, including the Node/build and browser job.
- PR #122 (optional completed-preview limits) initially passed `npm run check` and the static build in workflow `46191945648`, but Chromium browser smoke then failed only at `swipe-pointer-chromium-320`: the helper could not find an unobstructed swipe origin at 320px. The failure was in the test's fixed card-top sampling, not a Node/build assertion.
- The first browser-helper follow-up (`70146dd7e1667221989e56cf74ea4a5116e098ea`) scrolled the track-identity paragraph into view; that allowed the 320px origin search to proceed but the next Chromium run failed at 390px because the changed scroll target did not produce a reliable pointer-drag origin. Reworked `scripts/browser-smoke.py` again on PR #122 (commit `46e8f823110b834bf047a54c3c5f6aa9154880d9`) to retain the original card scroll behavior and sample many points across the visible card area, using the identity paragraph only as an additional candidate when already visible. This removes the test's dependence on a single fixed vertical band without moving the scroll target.
- Workflow `46293383215` failed at Chromium 390px after the first text-scroll approach. Workflow `46294526654` also failed at Chromium 390px with `A deliberate horizontal drag did not show feedback` after the dynamic-sampling approach. Commit `ab14bb8` triggered a new CI run; do not call the fix verified until Chromium and Firefox both pass. Local Node/browser execution was not available in this run.
- PR #122 already contains the v0.12 feature, unit coverage, changelog entry and roadmap note. No README screenshot change is warranted for this test-only adjustment. Do not publish a release from this branch.
- Issues #2 (real Deezer outage/preview verification) and #3 (provider/music/artwork permissions) remain open. CI fixtures are mocked; no real Deezer playback, provider authorization, artwork license or lyrics permission was tested. PR #121 and #122 are the only open PRs observed at this checkpoint.


## v0.12 swipe-pointer browser helper follow-up — November 29, 2026

- PR #122's latest workflow run [46295010748](https://github.com/MasynNay/aftertone/actions/runs/46295010748) passed npm run check and the static build, but Chromium failed in the 320px swipe-pointer scenario at the deliberate-drag feedback assertion. The 390px swipe checks and the rest of the 320px application smoke passed.
- The uploaded failure capture showed the track identity text selected during the final drag. The test helper's generic card-area sampling could choose text on the short viewport, so the pointer exercise was not consistently starting on a neutral surface.
- Follow-up changes prefer the non-interactive side margin of .record-visual for the swipe origin, falling back to the existing visible-card sampling for alternate layouts. This changes test targeting only; the production swipe handler and user-facing listening feature are untouched.
- Local clone/npm execution remains blocked by GitHub DNS resolution in this environment. The updated PR must pass its Chromium and Firefox Actions checks before the preview-budget change is considered verified or merge-ready. No release is published.
- Issues #2 and #3 remain open: simulated provider fixtures do not establish live Deezer playback or media permissions.


## v0.12 swipe text-selection regression — November 29, 2026

- Workflow [46296039248](https://github.com/MasynNay/aftertone/actions/runs/46296039248) passed all 557 Node tests and the static build, but Chromium still failed at the 320px deliberate-swipe feedback assertion. The updated failure screenshot continued to show selected track-title text; preferring the record-visual margin alone did not eliminate the browser's selection behavior on the short layout.
- The production swipe handler now marks the card with a temporary `swipe-pending` class at primary pointerdown and removes it in the shared gesture cleanup. CSS disables text selection only while that pointer gesture is active, preserving normal text selection outside a swipe. Controls remain excluded from gesture start, and the existing `touch-action: pan-y` keeps vertical page scrolling available.
- Browser smoke now asserts that the pointerdown guard is active, the deliberate drag receives feedback, pointer cancellation clears the guard, and a below-threshold horizontal drag does not select text or create a vote. The neutral record-visual origin remains as a test reliability improvement.
- Local clone/npm execution remains blocked by GitHub DNS resolution. Require fresh Chromium and Firefox Actions success before merging. No release is published; real Deezer playback and provider/media permissions remain unverified (#2/#3).


## v0.12 preview budget and swipe reliability CI verified — November 29, 2026

- PR #122 head commit `a03057bf99f9902ff6c63917c80d4d4ccadaf483` includes the optional completed-preview budget and the swipe text-selection fix. The swipe card adds `swipe-pending` on eligible primary pointerdown, disables selection only for that active gesture, and clears the guard through the shared cleanup path. Controls remain excluded and vertical page panning remains enabled.
- GitHub Actions run [46296584873](https://github.com/MasynNay/aftertone/actions/runs/46296584873) completed successfully: Node 22 syntax check for 168 modules; `npm run check` with 557/557 tests; static build/site validation; full Chromium and Firefox browser smoke. Both engines passed the pointer-capture, neutral-cancel, and exact Keep/Pass checks at 390px and 320px. Chromium also passed the full desktop/mobile smoke.
- The earlier 320px failure is resolved in CI. This is PR validation only; PR #122 remains open for review and no release was published. Local `git clone`/npm execution in this automation environment remained blocked by DNS resolution for github.com, so Node/browser validation came from GitHub Actions.
- Issue #2 remains open for real Deezer outage/region/preview verification. Issue #3 remains open: PR #123's provider inventory is an engineering review, not authorization; run [46294621890](https://github.com/MasynNay/aftertone/actions/runs/46294621890) passed Node/build plus Chromium and Firefox, but no written provider approval, track/artwork license or lyric-display permission is recorded. Do not claim live Deezer playback or media rights.
- No README screenshot update is warranted for this control-level improvement. Main/public Pages output is unchanged; the separate release workflow remains the only publication path. Keystoria was not modified.
