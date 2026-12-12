# Tech Theme

A native DSH theme pack. It registers curated themes with the DSH ThemeRuntime and provides a small theme library page under Settings.

## What it does

- Registers six theme families: Deep Space, Cyber Neon, Aurora, Emerald, Graphite and Sunset.
- Provides a light and dark variant for each family (12 registered theme IDs).
- Uses the public `ctx.theme.register()` and `ctx.theme.setTheme()` APIs.
- Lets the DSH theme presenter render design tokens; this plugin does not paint the application with a parallel CSS theme engine.
- Persists the selected theme in the active DSH profile at `tech-theme.json` through the Host half.
- Removes registered themes and plugin-owned settings CSS on unload.

## What it deliberately does not do

Wallpaper storage/rendering, AI image analysis, decorative animations, font replacement and arbitrary CSS injection are not theme responsibilities. Those features should live in separate plugins that can optionally complement a theme.

The native DSH Appearance preference still owns the built-in light/dark/system modes. A selected Tech Theme variant is explicitly light or dark; choose the matching variant in the theme library.

## Architecture

| File | Responsibility |
|---|---|
| `index.js` | Host-owned durable selection route and profile persistence |
| `client.js` | Theme definitions, ThemeRuntime registration, picker UI and lifecycle cleanup |
| `cordis.patch.yml` | Registers the Host bundle |
| `package.json` | Declares the DSH web client and module exports |

The Host owns only the selected theme ID. Theme colors are registered in the browser with the official ThemeRuntime. The official presenter remains responsible for projecting tokens onto the UI.

## Install / local development

Install this package into the DSH web profile and restart the web process:

```sh
dsh plugin --profile web add /path/to/dsh-reak-plugins/tech-theme
dsh web
```

For a linked local development install, use the package manager's link workflow supported by your DSH profile.

## Validation checklist

1. Start DSH with the plugin enabled.
2. Open Settings → Themes.
3. Apply a dark and a light variant from at least two different families.
4. Reload the web UI and restart DSH; the selected variant should be restored.
5. Switch back to a built-in DSH appearance and confirm the host still controls its native appearance.
6. Disable/unload the plugin and confirm its theme registrations and settings CSS are removed.

## Compatibility notes

This plugin targets the DSH web client ThemeRuntime API (`register`, `setTheme`) and the `settings.section` slot. It does not modify DSH core packages. The selected third-party theme ID is persisted by this plugin because the built-in appearance preference schema only owns `light`, `dark` and `system`.

Runtime compatibility should be verified against the exact DSH version used by the target profile.
