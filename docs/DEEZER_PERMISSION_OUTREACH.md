# Deezer permission outreach packet for AFTERTONE

**Purpose:** Request written guidance for the existing AFTERTONE project and its current Deezer integration. This is a request for review, not a claim of authorization.

## Project

- Product: AFTERTONE, an independent music-discovery web application and portfolio project.
- Public site: https://aftertone.masynnay.com/
- Public application: https://aftertone.masynnay.com/demo/
- Source: https://github.com/MasynNay/aftertone
- Operator/developer: Masyn Nay
- Business/monetization status: **confirm and fill this in before sending**. Do not assume that a free-to-access portfolio demo automatically qualifies as non-commercial.
- Existing integration: public GitHub Pages build uses Deezer catalog search, artist relationships, album/track metadata, cover artwork, and remote short preview URLs. Audio is played from provider-hosted preview URLs; AFTERTONE does not download or bundle Deezer recordings. The product uses short clips in Keep/Pass discovery, blind challenges and Music Duels. Optional LRCLIB lyrics are a separate integration and are not part of this Deezer permission request.

## Request for written clarification

Suggested official route: [Deezer for Business](https://business.deezer.com/) (use its contact form and explain that this is a request about an existing developer App ID and a public discovery-game use case, not a request to embed Deezer for an office or venue).

Please confirm whether Deezer can review and authorize AFTERTONE's **existing API application/App ID** for this public, non-commercial portfolio use case, given the current pause on new API registrations. If individual App IDs cannot be approved, please identify the appropriate Deezer for Business, partnership, or licensing contact and whether an existing integration can be considered.

Please answer each point explicitly:

1. Is the existing App ID permitted to access Deezer catalog metadata from the public domain and GitHub Pages deployment?
2. Is displaying Deezer-provided artist, album and track metadata, including cover artwork, permitted in this product? What attribution, logo, linking, caching, refresh, and display requirements apply?
3. Is playing Deezer-hosted short preview URLs permitted inside a public music-discovery game?
4. Does permission cover the Keep/Pass flow, blind challenges, head-to-head Music Duels, autoplay/queue behavior, and public visitors who may not have Deezer accounts?
5. Is there a limit on preview duration, number of requests, users, or geography? Are there regional restrictions?
6. Does Deezer's permission cover only API access and metadata, or also the underlying master recording, composition, and artwork rights needed for this specific use? If separate permissions are required, who must grant them?
7. Are there restrictions on a free portfolio/demo site, screenshots, project videos, or future monetization?
8. What current developer terms, approval process, and written agreement govern the integration? Please provide the current version and effective date.
9. If this use case cannot be approved, please confirm which public surfaces must be removed or disabled and whether metadata-only use is separately permitted.

## Product safeguards already in place

- No Deezer audio is bundled, downloaded, or rehosted by the public build.
- Preview URLs remain provider-hosted and temporary.
- The app has explicit recovery for missing/failed previews and catalog errors.
- The README states that AFTERTONE is independent and not endorsed by Deezer.
- The project does not treat API reachability, attribution, a disclaimer, or the MIT source-code license as a media license.

## What to attach when submitting

- The public site and direct app URLs above.
- Existing Deezer App ID, supplied privately through Deezer's requested secure channel only (never commit it to Git).
- A short screen recording showing the discovery and game flows, if requested.
- Expected monthly active users and request volume, if available. Do not invent projections.
- The exact deployment domain and hosting model (static GitHub Pages; no public Node API server).
- This repository's rights inventory: [docs/CREDITS_AND_LICENSING.md](CREDITS_AND_LICENSING.md).

## Decision record

Do not enable additional Deezer-dependent public features or describe the integration as approved until a written response identifies the exact permitted use. Save the response, date, contact, conditions, and any agreement in a private project record; publish only a non-confidential summary and applicable restrictions.
