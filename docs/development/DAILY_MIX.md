# Daily Mix — staged implementation

The first slice is a read-only local planning engine in `app/src/discovery/daily-mix.mjs`. This is not yet an available UI feature. It uses the supplied UTC calendar date and existing catalog/retained Keep or Pass data. It does not call a provider, persist a playlist, start playback, or claim that a candidate is currently streamable.

## Current behavior
- Default 12 unique catalog IDs; bounded to 1–24 requested entries.
- Excludes rated IDs, saved IDs, unidentified artists and artists with more retained Passes than Keeps. At most one recording per normalized known artist.
- Familiar: positive artist evidence. Adjacent: positive genre evidence, not artist similarity. Fresh: previously unobserved artist and known genre. Other: insufficient or mixed evidence. No evidence means no invented preference.
- A deterministic date-based tie order and lane pattern provide variety. Different days may still overlap, and inputs can change within the same day. Conflicting duplicate catalog IDs use the first record. No promise of a new song every day.
- Returns honest counts and shortfall if the supplied catalog cannot fill the mix. No speculative metadata or preview traffic.

## Next acceptance slices
1. Add an explicit Daily Mix entry point with a preview of the plan, reasons and catalog coverage; no automatic audio or search.
2. Integrate with existing candidate eligibility and provider adapter only after user action. Validate actual availability at play time; preserve autoplay preferences, unavailable-preview recovery and ordinary Discover behavior.
3. Test keyboard navigation, 320px layout, all themes, empty/sparse input, changed history, UTC day rollover and no accidental rating or localStorage mutation on preview.
4. Consider optional saved mix snapshots only after defining versioning, expiry, privacy and backup behavior. Avoid mandatory streaks, telemetry, accounts or new provider permissions.

Release candidate #131 remains separately verified; this feature branch is post-candidate work. Physical-device acceptance, live provider checks and authorization remain release gates.
