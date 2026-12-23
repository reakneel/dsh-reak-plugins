# Music Jockey 4.0

A NetEase-inspired, light-theme desktop music player for Cordis/DSH. Version 4.0 uses one responsive content canvas, compact top navigation and an integrated bottom player. Discover, Listen, Library and Queue are separate pages rather than competing side columns.

## Experience

- NetEase-inspired light visual system with restrained red accents, clear hierarchy and balanced information density.
- Search songs across NetEase Cloud Music, JOOX and Bilibili through the existing GD Studio Host adapter.
- Dedicated Discover, Listen, Your Library and Play Queue pages selected from compact top navigation; no permanent sidebar or always-visible queue column.
- Library page exposes saved tracks, offline status, sequential download-all, playlist creation, play, add-to-playlist and removal actions.
- Integrated Listen page places album artwork and synchronized lyrics together; the optional fullscreen experience retains vinyl, ambient visualizer and lyric modes.
- Line-synchronized LRC lyrics; enhanced LRC word highlighting when the provider supplies word timestamps.
- Live frequency spectrum and time-domain waveform from the actual media signal when browser capture is supported.
- Persistent page-level audio player: navigating away from the panel does not create another audio element or stop playback.
- Fixed bottom playback controls with seek, volume, track details and lyric access.
- Settings remain available from the navigation and configure listening mode, dynamic lighting, lyric scrolling, queue visibility and custom fullscreen background.

## Local music library

The browser-side library uses IndexedDB stores for:

- `tracks`: track metadata and local-library state.
- `audio`: audio Blobs saved for offline playback.
- `playlists`: locally persisted playlists and their track references.
- `history`: play history.

Use the download icon beside a search result to save a track and its audio locally. Playing a track only writes play history; it no longer silently inserts a streaming-only item into the saved library. Playback checks the local audio store before resolving a new provider URL. Cached audio is played from a local Blob URL; otherwise the player streams from the provider. Saving is explicit so first playback does not trigger a second full network download. Existing saved metadata without audio can be downloaded from the Library page.

The Library distinguishes **OFFLINE** tracks from **NOT DOWNLOADED** tracks and provides per-track plus batch offline download. The queue page uses native drag-and-drop reordering; numeric up/down controls are intentionally removed. Removing a library item deletes its local audio and metadata. Playlist creation and adding saved tracks to a playlist are supported; playlist renaming, reordering and import/export remain future work.

### Provider and browser constraints

Offline downloads are fetched by the DSH Host through a same-origin route, avoiding browser CORS restrictions. Downloads are limited to 128 MiB per track. A provider may still reject Host-side requests, expire signed URLs, return a non-audio response, apply DRM, or prohibit local retention; those cases are reported as download failures and the track remains marked NOT DOWNLOADED. Music Jockey does not bypass DRM or provider access controls. Music Jockey does not bypass DRM or provider access controls. Only cache audio where the provider's terms and applicable rights permit it.

IndexedDB quota is browser-managed. Users can remove saved tracks from the library or clear the DSH webview's site data to reclaim storage.

## Cordis / DSH integration

The existing plugin entrypoints remain:

- `index.js`: Host adapter and same-origin API routes.
- `client.js`: DSH client module and persistent player UI.
- `cordis.patch.yml`: plugin patch registration.
- `icon.svg`: sidebar identity.

The Host queue remains persisted in the DSH profile directory. Browser IndexedDB stores personal library data separately; the Host queue and browser library intentionally have different lifecycles.

## Development validation

Run:

```sh
node --check index.js
node --check client.js
npm pack --dry-run
```

GitHub Actions runs syntax and package checks on pushes to the development branch and pull requests.

## Validation still required

- Confirm that selecting a different queue item immediately pauses and detaches the previous audio source before resolving the next URL.
- Confirm drag-and-drop reordering on mouse and touch-capable DSH layouts.
- Test batch offline downloads; providers that deny CORS cannot be made offline by the client.

- Validate playback, queue mutations, audio cache, lyric timing, fullscreen, keyboard shortcuts and DSH navigation in the actual desktop runtime.
- Enhanced karaoke highlighting depends on provider timestamps; ordinary LRC remains line-synchronized.
- Audio cache availability depends on provider CORS and permissions.
- The analyser uses captured media where available. Unsupported cross-origin paths are reported unavailable rather than risking muted playback.
- Test the layout at narrow DSH panel widths and with long song / artist names before release.
