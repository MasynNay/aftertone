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

