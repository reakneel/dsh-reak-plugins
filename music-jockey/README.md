# Music Jockey 3.2

A purple-lounge desktop music player for Cordis/DSH. The 3.1 visual refresh reorganizes the existing player into a music-app layout inspired by familiar desktop streaming services: a compact discovery/search header, a prominent now-playing stage, a persistent request queue and a fixed bottom player.

## Experience

- Purple-indigo dark visual system with responsive cards, clearer hierarchy and consistent controls.
- Search songs across NetEase Cloud Music, JOOX and Bilibili through the existing GD Studio Host adapter.
- Dedicated Discover, Your Library and Play Queue pages with a persistent sidebar; the queue is also visible beside Discover on desktop.
- Library page exposes saved tracks, offline/streaming status, playlist creation, play, add-to-playlist and removal actions.
- Fullscreen listening experience with vinyl, ambient visualizer and synchronized lyric modes.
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

Use the download icon beside a search result to save a track locally. Playback checks the local audio store before resolving a new provider URL. Cached audio is played from a local Blob URL; otherwise the player streams from the provider. Saving is explicit so first playback does not trigger a second full network download.

The library drawer distinguishes **OFFLINE** tracks from **STREAMING ONLY** tracks. Removing a library item deletes its local audio and metadata. Playlist creation and adding saved tracks to a playlist are supported; playlist renaming, reordering and import/export remain future work.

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

GitHub Actions runs syntax and package checks on pushes to the development branch and pull requests.

## Validation still required

- Validate playback, queue mutations, audio cache, lyric timing, fullscreen, keyboard shortcuts and DSH navigation in the actual desktop runtime.
- Enhanced karaoke highlighting depends on provider timestamps; ordinary LRC remains line-synchronized.
- Audio cache availability depends on provider CORS and permissions.
- The analyser uses captured media where available. Unsupported cross-origin paths are reported unavailable rather than risking muted playback.
- Test the layout at narrow DSH panel widths and with long song / artist names before release.
