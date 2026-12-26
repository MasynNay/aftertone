# Daily Mix in Discover

Choose **Preview mix** under the discovery paths. Review up to 12 picks, then select **Play Daily Mix**. Refresh uses songs already loaded in the browser. Opening the lineup does not fetch previews, start audio, save a playlist or record a vote. If the lineup changes before playback, review the replacement and press Play again.

## How the lineup works

- The planner uses a UTC day to break ties. Equal inputs give the same order. Newly loaded tracks, changed preferences and other paths can produce different results on the same day.
- Each pick comes from the active path's available audio candidates. Manual search and shared challenges have no Daily Mix. The current card stays outside the mix. The planner excludes saved and rated tracks, unknown artists, and artists with more Passes than Keeps. It selects at most one track per normalized artist.
- Artist and genre explanations count the most recent retained Keep or Pass per song. Fresh picks have both a known artist and genre absent from retained choices. Wildcards have inconclusive or missing signals. These categories describe available metadata. A short lineup can reflect limited catalog coverage.
- The order stays fixed after playback starts. The normal player handles preview limits, auto-advance, volume, availability errors, Blind mode and voting. Previous revisits unrated, skipped mix picks. Undo follows the existing last-choice rule. Blind mode hides identities and individual explanations.
- Autoplay stops on the last pick so it can still be rated. Leaving or advancing beyond the last pick restores the original paused card. Navigation ends the mix. No separate mix history is stored.

## Review and save

During playback, **Show lineup** identifies the current pick and the outcome of each earlier pick. Finish the mix or use **Leave mix**, then choose **Review mix** above the player. Each pick has one outcome. Replaying a skipped pick replaces its earlier result.

| Outcome | Meaning |
| --- | --- |
| Kept or passed | A decision saved during this run that is still in your history. Undo removes it from that total. |
| Skipped | You advanced without voting or a preview finished and advanced automatically. |
| Unavailable | Playback failed and the player advanced or you skipped the failure. |
| Unrated | You reached the pick and left it undecided, or undid the vote. |
| Not reached | The pick never became the current card. |

These counts describe the lineup. They do not measure listening time. Blind mode uses numbered mystery tracks for both the lineup and recap.

The recap starts with all remaining saved Keeps checked. Select the songs you want, choose a new or existing playlist, then use **Create playlist** or **Add to playlist**. New songs follow the mix order. Existing entries keep their positions. The proposed edit is validated in memory and saved in one verified session write. If saving fails, the selection and name stay available for retry. **View playlist** opens the edited list in Collection. Later Undo can remove a favorite. As with other playlists its reference stays in the saved list and may become unavailable.

Only the latest run is held in memory. Dismissing the recap, starting another mix, changing discovery feeds, navigating away from Discover or reloading clears it. Opening another preview and closing it without starting preserves the prior recap. Saved playlists use the existing Collection format. No separate run history, provider request or audio file is needed to save.

## Verification

Run `npm run check`, then `python scripts/browser-smoke.py` and `python scripts/browser-smoke.py --firefox`. The Daily Mix scenario uses fictional provider responses and simulated media. It exercises an unavailable automatic preview, Undo during and after the run, selective saving, a dropped write and retry, duplicate names, appending to an existing playlist and navigation to Collection. Manually check mobile touch, screen readers, real preview authorization and background playback on devices before release.
