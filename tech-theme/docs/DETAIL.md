# Tech Theme — Detailed Description

Tech Theme is a lightweight appearance plugin for the DSH desktop client. It provides three independent controls in **Settings → Appearance**:

1. **Color palette** — six built-in palettes (Deep Space, Cyber Neon, Aurora Violet, Emerald, Graphite and Sunset Pink), each with light and dark variants.
2. **Wallpaper** — upload a local image, compress it to WebP, choose cover / contain / tile, and adjust image opacity, surface opacity, background scrim and blur.
3. **Typography** — choose system, sans-serif, serif, monospace, rounded or a locally installed custom font; adjust font size, weight and line height.

## How it works

- The client module registers palette tokens with the DSH theme service and exposes an Appearance section through the settings slot.
- Wallpaper and typography preferences are stored in the current browser profile's localStorage.
- The selected palette is also persisted by the Host plugin through `GET /tech-theme/config` and `POST /tech-theme/config`, using the DSH profile directory.
- Wallpaper images are resized to a maximum 1920px edge and encoded as WebP before being stored in browser storage.
- The plugin removes its wallpaper layer and injected settings stylesheet when its effect is disposed.

## Current scope

Tech Theme is an appearance customizer, not a theme marketplace or a remote theme distribution service. It does not currently provide AI image analysis, eight palettes, animated decorative layers, or a theme editor. The documented feature set intentionally matches the shipped client implementation.

## Storage and limitations

Wallpaper and typography settings are browser-local. Clearing the DSH webview's site data or changing browser profiles removes those settings. The active palette is additionally persisted by the Host, so it can be restored when browser-local settings are absent. Local custom fonts must already be installed and available to the operating system.

## Validation

1. Enable the plugin in DSH and open Settings → Appearance.
2. Change palette and light/dark mode; verify the DSH theme updates.
3. Upload a wallpaper and test cover, contain and tile modes.
4. Adjust opacity, surface opacity, scrim and blur independently.
5. Change font family, size, weight and line height.
6. Reload the DSH panel and verify the palette and browser-local settings restore.
7. Disable or unload the plugin and verify its wallpaper layer and injected stylesheet are cleaned up.
