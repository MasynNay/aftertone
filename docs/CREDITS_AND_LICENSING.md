# Third-party media, licensing and provider inventory

**Reviewed:** December 5, 2026  
**Status:** Rights clearance for public music-game use is **not established**. This is an engineering inventory, not legal advice.

The repository's [MIT license](../LICENSE) covers AFTERTONE's original source code only. It does not license third-party recordings, compositions, lyrics, cover art, thumbnails, artist images, metadata or trademarks.

## Deployment scope

AFTERTONE has two distinct provider surfaces. Do not describe the local Node adapters as part of the public GitHub Pages build.

### Public GitHub Pages app

`app/src/static-adapter.mjs` reports `mode: static-deezer` and `providers: ['deezer']`. The browser-safe adapter exposes Deezer catalog search, artist relationships, playlist metadata and on-demand preview resolution. It also exposes optional on-demand LRCLIB lyrics lookup. It deliberately rejects other discovery sources.

The public site therefore uses **Deezer recordings/artwork and LRCLIB lyric text**. A public URL, a reachable JSONP endpoint, a preview URL, or a no-key API is not proof of permission to use those materials in a public music game.

### Local Node server

`app/server.mjs` has additional adapters that are separate from GitHub Pages:

- **Deezer** — default catalog, artist graph, artwork and short previews.
- **Featured** — a finite list of official-channel YouTube videos, played through the visible YouTube player.
- **Audius** — public catalog and streaming endpoints; the server has a streaming fallback route.
- **Wikimedia Commons** — live search for audio files and file-specific license/attribution metadata.
- **Jamendo** — enabled only when the operator supplies `JAMENDO_CLIENT_ID`; returns track audio and license metadata.
- **YouTube / Charts** — enabled only with `YOUTUBE_API_KEY`; YouTube Data API metadata and visible video embeds, with ListenBrainz chart identities.
- **Jellyfin / Library Hits** — enabled only with the operator's Jellyfin configuration; Library Hits pairs ListenBrainz identities with matching audio in that operator's own Jellyfin library.
- **Mix** — combines configured local independent sources (Audius, Jellyfin, Jamendo and Commons).

The local server can proxy Audius streams and the user's Jellyfin streams/artwork. These are still third-party or user-supplied media; proxying does not grant rights. Optional credentials belong to the local operator and are not a public-site licensing mechanism.

## Provider-by-provider status

### Deezer — public site and local default

**Code:** `app/src/deezer.mjs`, `app/src/static-adapter.mjs`, `app/server.mjs`.

The app requests catalog metadata, artist/album information, artwork, related artists and short-lived preview URLs. Preview audio remains hosted by Deezer; AFTERTONE does not bundle or rehost Deezer preview files. The player intentionally stops before the full recording.

**Terms review:** Deezer's [published developer terms PDF](https://cdn-content.dzcdn.net/pdf/CGU-developers.pdf) says a developed API webpage/application is to be submitted for Deezer approval before being used online, says API access grants no rights in Deezer content, and describes the plugin use case as personal/non-commercial with recordings limited to private/family use (developer section, especially clauses around lines 503–528 in the PDF text). The linked PDF does not expose a clear revision date in its text, so its current applicability must be confirmed with Deezer rather than treated as a definitive current legal opinion.

A [Deezer Community Manager response on September 30, 2026](https://en.deezercommunity.com/features-feedback-44/non-profit-music-discovery-project-using-deezer-api-previews-compliance-question-83210?postid=268000) directed a non-profit project describing previews, discovery and music games to Deezer for Business. That response is a referral, **not an approval or license**.

**Newer access-policy signal (November 30, 2026):** In a separate public Deezer Community thread about a developer seeking API permission for a free web application, a Deezer Community Manager stated that Deezer was **not accepting new application registrations for API access** ([thread and response](https://en.deezercommunity.com/features-feedback-44/request-for-permission-to-use-the-deezer-api-for-a-commercial-web-application-83619?postid=269448)). This concerns new registrations; it does not determine the status of AFTERTONE's existing App ID or grant/revoke rights for this project. It does mean we should not plan around obtaining a new individual API registration. Ask Deezer for Business whether an existing App ID can be reviewed or whether a partner route exists.

The [published developer terms PDF](https://cdn-content.dzcdn.net/pdf/CGU-developers.pdf) is the source reviewed here. Its extracted text does not show a clear revision/effective date. Treat its approval and use restrictions as a serious published policy signal, but ask Deezer to confirm the current terms and their applicability to this exact product rather than assuming the PDF is the complete current agreement.

**AFTERTONE status:** No written Deezer approval or separate recording/artwork license is recorded in this repository. The public app's preview and game use is not cleared. Obtain written, use-case-specific confirmation before treating it as authorized. Do not infer permission from API access, the 30-second preview field, attribution, a disclaimer, or the fact that the app is free.

### LRCLIB — public and local optional lyrics

**Code:** `app/src/lyrics.mjs`, `app/src/static-adapter.mjs`, `app/server.mjs`.

Lyrics are fetched on demand; the application does not bundle lyric text or save fetched lines in the listener's profile. The [LRCLIB API documentation](https://lrclib.net/docs) describes open, no-key API access and client-identification/rate-limit expectations. It does not establish that every lyric record is licensed for public reproduction or synchronized display.

**AFTERTONE status:** No lyric-display license or rights-holder permission is recorded. API availability is not a lyric license. Public lyric display remains a separate rights blocker; otherwise keep the surface disabled or use a provider that expressly licenses the intended display.

### Audius — local Node only

**Code:** `app/src/audius.mjs`, `app/server.mjs`.

The adapter checks whether a track is streamable and applies provenance heuristics. It does **not** currently inspect or validate a track's Open Music License (OML), Creative Commons grant, visibility settings or other track-level permission. Its generic `license` text is attribution context, not evidence of a grant.

Audius's [July 8, 2025 terms update](https://blog.audius.co/posts/audius-terms-of-service-update) says its API Terms and Open Music License govern third-party use of tracks in apps and games; uploads default to All Rights Reserved, and creators' access/licensing settings carry through to API use.

**AFTERTONE status:** No per-track OML/CC permission is verified or stored by the adapter. Do not call Audius tracks rights-cleared until the adapter enforces the applicable track permission and attribution requirements.

### Jamendo — optional local Node provider

**Code:** `app/src/jamendo.mjs`.

The adapter requests `include=licenses+musicinfo`, returns the `license_ccurl` value and a Jamendo track page, and uses the provider's audio URL. It does not currently filter out license terms that may conflict with a particular use (for example, NonCommercial or NoDerivatives conditions).

Jamendo's [API terms](https://devportal.jamendo.com/api_terms_of_use) say API content is published under Creative Commons licenses and must be used according to the individual content license. They also say API use is free for non-commercial purposes, direct other use to `licensing@jamendo.com`, require creator and Jamendo credit plus a direct backlink, and require the developer to obtain and maintain all necessary permissions. The terms page says it was last modified September 17, 2013; confirm current terms with Jamendo before relying on it. The [tracks API docs](https://developer.jamendo.com/v3.0/tracks) describe the per-track license fields.

**AFTERTONE status:** The code exposes license metadata but does not establish that a specific license permits AFTERTONE's game, audience, distribution or any future commercial use. Verify each track and artwork license, required attribution/backlink and current API terms before enabling it in a public deployment.

### Wikimedia Commons — local Node only

**Code:** `app/src/live-commons.mjs`, `app/src/commons.mjs`.

The adapter searches audio files and returns a source file page, license label and attribution metadata. The [Commons reuse guidance](https://commons.wikimedia.org/wiki/Commons:Reuse) says licenses and attribution requirements differ by file and instructs reusers to verify each file; Wikimedia does not warrant that every file's licensing information is correct.

**AFTERTONE status:** A search result or `LicenseShortName` is not a blanket license for the Commons catalog. Verify each file page, full license, attribution, share-alike/other conditions and any non-copyright restrictions before reuse.

### YouTube — optional local Node provider

**Code:** `app/src/youtube.mjs`, `app/src/featured-hits.mjs`, `app/src/chart-hits.mjs`.

The adapter uses YouTube Data API metadata and the visible official YouTube embedded player; it must not extract audio or replace the player with an audio-only stream. Featured video IDs were checked against official artist/label channels, but an official upload or a visible embed is not a blanket license to copy or redistribute the underlying recording.

The current [YouTube API Developer Policies](https://developers.google.com/youtube/terms/developer-policies) prohibit downloading/caching audiovisual content without prior written approval, separating audio and video, background playback, and modifying/blocking player features or ads; they also require source attribution/branding and preserve the normal player experience. Review the complete current policies against the actual game flow before enabling this source publicly.

**AFTERTONE status:** The code is designed around visible embeds, not audio ripping. No separate music or artwork license is recorded. Keep the standard player, attribution, controls and ads intact; do not use extracted audio or altered thumbnails.

### ListenBrainz — metadata only

**Code:** `app/src/chart-hits.mjs`, `app/src/library-hits.mjs`.

ListenBrainz supplies chart/recording identities and listening statistics. It does not supply the audio in these paths: Charts pair identities with YouTube videos, and Library Hits requires a matching recording from the user's own Jellyfin server. Metadata terms and attribution should still be reviewed; ListenBrainz metadata is not a recording license.

### Jellyfin — user-configured personal library

**Code:** `app/src/jellyfin.mjs`, `app/server.mjs`.

The local server streams audio and artwork from the operator's configured Jellyfin instance. AFTERTONE does not grant the operator rights to that library. The operator is responsible for having the necessary rights to access and play the files and for keeping server credentials private. This local feature is not part of GitHub Pages.

## Artwork and metadata

Album covers, thumbnails and artist imagery are separate assets from audio recordings. A right to stream a preview or use a track does not automatically grant a right to copy, transform, cache, or redistribute its artwork. Apply the originating provider's terms and any asset-specific license to every image:

- Deezer cover images: provider metadata only; no separate artwork grant is recorded.
- Audius artwork: uploader/provider metadata; no track-level image permission is validated by the current adapter.
- Jamendo images: check the individual track/album license and API terms; do not infer that an audio permission covers every image use.
- Commons files: follow the specific file page's license and attribution.
- YouTube thumbnails: preserve provider-supplied attribution and do not alter or republish thumbnails outside the permitted API use.
- Jellyfin artwork: supplied by the operator's personal server.

## Required before closing issue #3

- Obtain written Deezer approval that explicitly covers the public AFTERTONE domain, short-preview playback, Keep/Pass discovery, blind challenges, Music Duels, audience, attribution and any caching/metadata use; confirm whether additional master/composition/artwork permissions are needed.
- Add track-level Audius OML/visibility checks and persist the license/attribution evidence used for each playable track, or keep Audius disabled.
- Enforce Jamendo license conditions, creator/Jamendo attribution and direct backlinks; confirm current API terms and commercial status.
- Verify Commons file licenses and attribution individually.
- Keep YouTube playback inside the unmodified visible player and audit the complete interaction against current developer policies.
- Obtain lyric-display rights for public LRCLIB results or disable public lyric rendering.
- Retain a dated permission record and repeat the review when provider terms or the product's distribution model changes.

**Current blocker:** No written provider approval or complete track/artwork/lyrics clearance is recorded here. The README disclaimer accurately warns users but does not authorize the media. Keep [issue #3](https://github.com/MasynNay/aftertone/issues/3) open. If permission cannot be obtained, remove or restrict the affected public surfaces and use a genuinely rights-cleared catalog rather than treating API accessibility as a license.

*Sources reviewed December 5, 2026. Terms and provider policies can change; confirm the current version and obtain qualified legal advice for the intended deployment.*
