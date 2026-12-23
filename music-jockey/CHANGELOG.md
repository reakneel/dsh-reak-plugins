# Changelog

## 3.3.0 — Single-canvas redesign and playback fixes
- Remove the permanent sidebar, persistent queue column and Now Playing hero; add compact top tabs for Discover, Library and Queue.
- Remove queue up/down controls and use drag handles for reordering.
- Pause and detach the previous audio source immediately on track changes; invalidate stale URL requests and synchronize automatic next-track transitions.
- Separate play history from saved-library entries so normal playback no longer creates streaming-only library items.
- Add per-track and batch offline downloads for existing library entries through a same-origin DSH Host audio proxy (128 MiB per track); only successfully stored audio blobs are marked OFFLINE.
- Improve narrow-width and zoomed-panel layout with responsive header, tabs and player wrapping.


## 3.2.0 — Dedicated music-app pages
- Add persistent Discover, Your Library and Play Queue navigation views.
- Move saved tracks, offline status and playlist actions into a first-class library page.
- Add a full-width queue management page while retaining the compact queue alongside Discover.
- Add responsive sidebar navigation and a Music Jockey GitHub Actions workflow for JavaScript syntax and package checks.
- Preserve the existing Host adapter, player singleton and storage APIs.


## 3.1.0 — Purple Lounge redesign
- Rework the player visual hierarchy with a purple-indigo music-app theme and responsive desktop layout.
- Keep the request queue visible by default; lyrics are opened on demand so they no longer permanently displace discovery and queue content.
- Refresh the header, search controls, now-playing stage, queue rows, fixed player and settings drawers.
- Preserve the page-level audio singleton, Host API contract, queue persistence, IndexedDB library, lyric parser and visualizer behavior.
- Update README with the new layout and accurate library capabilities.


## 3.0.0 — Development preview
- Redesign the player around a QQ Music-inspired dark listening interface with compact icon controls.
- Move synchronized lyrics into a dedicated right-side panel on desktop.
- Add enhanced LRC word-timestamp parsing and active-word highlighting when the source provides word timings.
- Add an IndexedDB-backed local library for track metadata, audio blobs, playlists and play history, with playlist creation and track organization.
- Add explicit offline-save controls and cache-first playback with streaming fallback; avoid duplicate downloads during ordinary first playback.
- Replace the visualizer's captureStream-only path with a Web Audio media-element analyser path.
- Preserve the existing Cordis/DSH panel registration and page-level audio singleton.

## 2.0.0
- GROOVE Experience 2.0 — immersive adaptive music player for DSH with cinematic album atmosphere, live visualizer and responsive playback.

## Known limitations
- Offline downloads use the DSH Host proxy to avoid browser CORS limits, but remain subject to upstream availability, 128 MiB per-track limit, browser storage quota and provider terms.
- Word-level karaoke highlighting requires enhanced LRC timestamps from the lyric provider. Ordinary LRC remains line-synchronized; no word timing is fabricated.
- Offline playback is available only for successfully cached audio blobs. Provider URL expiry, DRM and provider retention terms remain authoritative.
- Codec, sample rate, bit depth and production credits are shown only when the provider exposes verifiable metadata.
- Browser-level playback, CORS and touch interaction tests must be run inside the DSH host environment.
