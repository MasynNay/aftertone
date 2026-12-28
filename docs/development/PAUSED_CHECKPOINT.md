# AFTERTONE paused checkpoint

**Prepared:** December 27, 2026 (America/Denver)  
**Status:** Development is intentionally paused. This file is the resume point.

## Where the project stands

AFTERTONE is a mature, local-first music-discovery app with Discover, Comfort Zone/New Territory/Wild Card, Collection, playlists, Taste Map, Tune Lab, Blind Mode, challenges, backup/restore, Smart Mixes, saved-preview playback, Music Duels, leagues, rivalries, achievements, responsive layouts and 20 themes.

The stable public baseline is `main` at `7f09b5f` and the formal release is still **v0.11.0**. The current development candidate is draft [PR #131](https://github.com/MasynNay/aftertone/pull/131), branch `integration/taste-map-v013`. Its latest pre-checkpoint head was `bb540f0`; that candidate passed the full repository check with **657 Node tests**, static build validation, and the recorded exact-head GitHub Actions run [51401366705](https://github.com/MasynNay/aftertone/actions/runs/51401366705). It has not been treated as a public release yet.

The candidate contains the later Taste Map/Discovery Atlas work, trails and journal drill-down, Sound DNA, Discovery Missions, session recap, bounded Rediscovery, saved-artist shortcuts, catalog indexing, backup-confidence protections, and related accessibility/performance regressions. Do not merge the older overlapping PRs independently; review the consolidated candidate first.

## Verification boundary

Automated checks are strong, but they use controlled/synthetic provider fixtures. They do **not** prove:

- live Deezer availability, regional behavior or real preview playback;
- permission to use Deezer metadata, artwork, previews or lyrics in the public demo;
- physical-phone behavior, screen-reader behavior, 200% zoom or every browser/device combination.

Keep [issue #2](https://github.com/MasynNay/aftertone/issues/2), [issue #3](https://github.com/MasynNay/aftertone/issues/3) and [issue #7](https://github.com/MasynNay/aftertone/issues/7) open until those gates are actually completed. A disclaimer and a green CI run are not a substitute for provider permission or manual acceptance.

## What was finished at this pause

- Ran the candidate's local `npm run check`: **657/657 tests passed**; static build, ESM import graph and CSS asset graph passed.
- Fixed local Node health reporting so `/api/health` reads the version from `package.json` instead of retaining the old `0.10.1` literal.
- Added a regression that keeps local-server and static-site health versions aligned.
- Kept the formal app version/release at v0.11.0; v0.12/v0.13 work remains an unreleased development candidate.

## Resume in this order

1. **Re-open PR #131 and verify its exact head.** Confirm the branch still contains the intended consolidated work and that its latest Actions run is green. Do not restart from an older feature PR.
2. **Decide the release boundary.** Either merge the consolidated candidate as the next unreleased milestone, or split out only a smaller, clearly justified subset. Avoid adding more surface area before this decision.
3. **Run the full gate after any merge:** `npm run check`, the Chromium and Firefox browser smoke suites, and a successful GitHub Pages deployment from the exact merged SHA.
4. **Perform the manual product-proof pass:** Chrome/Firefox, a real phone width, keyboard and screen reader, zoom/touch checks, backup/restore in a second browser profile, and live provider checks only where authorized.
5. **Only then package a release:** reconcile `package.json`, footer/version references, `docs/CHANGELOG.md`, `docs/releases/`, `docs/ROADMAP.md`, README screenshots and the verified deployed SHA before tagging.
6. **After the release decision,** choose at most one evidence-backed product slice from the proposal table at the end of `docs/ROADMAP.md`. Do not resume feature expansion simply to create activity.

## Useful commands

```bash
git switch main
git fetch origin
git switch --detach origin/integration/taste-map-v013
npm run check
```

The local Node app and the GitHub Pages static app are separate modes. Test both when resuming: `npm start` exercises the server; `npm run build` and the browser smoke script exercise the published static adapter.

## Parking rules

- Leave PR #131 draft/open until the release boundary and manual gates are understood.
- Do not merge PRs #121, #122, #126–#130 separately; their work is represented or superseded by the consolidated candidate where applicable.
- Do not claim live playback, licensing, accessibility compliance or a new release from synthetic CI alone.
- Keep future ideas in the proposal section of `docs/ROADMAP.md`; do not turn them into implementation work while this project is paused.
