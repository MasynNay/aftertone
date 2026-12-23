# Daily Mix in Discover

Choose **Preview mix** under the discovery paths. Review up to 12 picks, then select **Play Daily Mix**. Refresh uses songs already loaded in the browser. Opening the lineup does not fetch previews, start audio, save a playlist or record a vote. If the lineup changes before playback, review the replacement and press Play again.

## How the lineup works

- The planner uses a UTC day to break ties. Equal inputs give the same order. Newly loaded tracks, changed preferences and other paths can produce different results on the same day.
- Each pick comes from the active path's available audio candidates. Manual search and shared challenges have no Daily Mix. The current card stays outside the mix. The planner excludes saved and rated tracks, unknown artists, and artists with more Passes than Keeps. It selects at most one track per normalized artist.
- Artist and genre explanations count the most recent retained Keep or Pass per song. Fresh picks have both a known artist and genre absent from retained choices. Wildcards have inconclusive or missing signals. These categories describe available metadata. A short lineup can reflect limited catalog coverage.
- The order stays fixed after playback starts. The normal player handles preview limits, auto-advance, volume, availability errors, Blind mode and voting. Previous revisits unrated, skipped mix picks. Undo follows the existing last-choice rule. Blind mode hides identities and individual explanations.
- Autoplay stops on the last pick so it can still be rated. Leaving or advancing beyond the last pick restores the original paused card. Navigation ends the mix. No separate mix history is stored.

## Verification and follow-up

Run `npm run check`, then `python scripts/browser-smoke.py` and `python scripts/browser-smoke.py --firefox`. The Daily Mix scenario uses fictional provider responses and simulated media. Manually check mobile touch, screen readers, real preview authorization, and background playback on devices before release.

Future work could add an optional session recap showing the picks kept, passed or skipped and an explicit action to turn selected Keeps into a personal playlist. Reconcile Undo before counting and reuse the existing verified storage path.
