# Music Jockey 3.0

A QQ Music-inspired Cordis/DSH desktop music player focused on synchronized lyrics, real audio visualization and a persistent local music library.

## Experience

- Dark, music-first layout with compact icon controls.
- Large now-playing artwork and an independent right-side lyrics panel.
- Line-synchronized LRC lyrics; enhanced LRC word highlighting when the provider supplies word timestamps.
- Live frequency spectrum and time-domain waveform from the actual media signal when browser capture is supported.
- Persistent page-level audio player: navigating away from the panel does not create another audio element or stop playback.
- Search and request queue backed by the existing GD Studio Host adapter.

## Local music library

The browser-side library uses IndexedDB stores for:

- `tracks`: track metadata and local-library state.
- `audio`: audio Blobs saved for offline playback.
- `playlists`: locally persisted playlists and their track references.
- `history`: play history.

Use the download icon beside a search result to save a track locally. Playback checks the local audio store before resolving a new provider URL. Cached audio is played from a local Blob URL; otherwise the player streams from the provider. Saving is explicit so first playback does not trigger a second full network download.

The library drawer distinguishes **OFFLINE** tracks from **STREAMING ONLY** tracks. Removing a library item deletes its local audio and metadata.

### Provider and browser constraints

Audio caching requires the provider to allow cross-origin audio fetches. Some providers may deny CORS, expire signed URLs, apply DRM, or prohibit local retention. In those cases, the save operation reports failure and normal streaming playback remains available. Music Jockey does not bypass DRM or provider access controls. Only cache audio where the provider's terms and applicable rights permit it.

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

GitHub Actions runs the same syntax and package checks on pushes to the development branch and pull requests.

## Current preview limitations

- Enhanced karaoke highlighting is only as accurate as the source timestamps. Ordinary LRC uses line-level synchronization.
- Browser audio cache availability depends on CORS and provider permissions.
- The analyser uses captured media where available. Same-origin media can use a Web Audio media-element source as a fallback; unsupported cross-origin paths are reported unavailable rather than risking muted playback.
- The playlist object store is initialized, but playlist creation/editing and import/export remain follow-up work.
- Validate playback, audio cache, lyrics timing, fullscreen, and DSH navigation in the actual desktop runtime before release.
