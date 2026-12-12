/**
 * @local/tech-theme — Client half (browser).
 *
 * v3: a theme + wallpaper engine surfaced in the DSH desktop client's
 * Settings → Wallpaper page.
 *
 * Key architectural changes vs v2:
 *   - Theme colors are applied through `ctx.theme.overrideTokens(scope, pair)`
 *     (the official theme service) instead of a hand-written <style> block.
 *     Every token value is a `{ light, dark }` pair, so both color schemes
 *     stay correct and the layer is disposed cleanly on unload.
 *   - The settings UI is a dedicated `settings.section` page ("壁纸 / Wallpaper")
 *     rather than a plugin card.
 *   - A real wallpaper: `body` background image + the base/sidebar surface
 *     tokens made translucent, so the image shows through the whole window.
 *   - Config is persisted via the Host's `/tech-theme/config` route (survives
 *     the desktop app's per-boot port change); localStorage is only a fallback.
 *
 * Decorations (aurora / particles / waves / minimal) are not theme tokens, so
 * they are injected as a separate <style> element (the official convention for
 * non-token styling).
 */

window.__ModuleLoader__.load({
  id: '@local/tech-theme',
  factory(require) {
    // The shell hands each materialized factory a `require` over the shared
    // module table (React, Cordis, static UI libs). Settings sections are React
    // components, so the page half needs it.
    const shellRequire = typeof require === 'function' ? require : null
    const NS = 'tech-theme'
    const THEME_SCOPE = 'tech-theme'
    const STYLE_ID = 'dsh-tech-theme-decor'
    const PAGE_CSS_ID = 'dsh-tech-theme-page-css'
    const FONT_ID = 'dsh-tech-theme-font'
    const WALL_LAYER_ID = 'dsh-tech-theme-wallpaper'

    /** Font presets. `system` injects nothing (the shell keeps its own stack). */
    const FONT_STACKS = {
      system: '',
      sans: '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif',
      serif: 'Georgia, "Songti SC", "Noto Serif SC", "SimSun", "Times New Roman", serif',
      mono: '"JetBrains Mono", "Cascadia Code", "SF Mono", Consolas, "Sarasa Mono SC", "Courier New", monospace',
      rounded: '"Nunito", "Quicksand", "PingFang SC", "Microsoft YaHei", "Segoe UI", sans-serif',
    }
    const FONT_LABELS = [
      ['system', '跟随系统（默认）'],
      ['sans', '无衬线 Sans'],
      ['serif', '衬线 Serif'],
      ['mono', '等宽 Mono'],
      ['rounded', '圆润 Rounded'],
    ]
    const LS_KEY = 'dsh-tech-theme-config'

    /* ======================================================================
     * 1. Color utilities
     * ==================================================================== */

    function hexToRgb(hex) {
      const h = String(hex || '').replace('#', '')
      const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h
      const n = parseInt(full, 16)
      if (Number.isNaN(n) || full.length !== 6) return null
      return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }
    }
    function rgbToHex(r, g, b) {
      const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')
      return `#${c(r)}${c(g)}${c(b)}`
    }
    function mix(hexA, hexB, t) {
      const a = hexToRgb(hexA); const b = hexToRgb(hexB)
      if (!a || !b) return hexA
      return rgbToHex(a.r + (b.r - a.r) * t, a.g + (b.g - a.g) * t, a.b + (b.b - a.b) * t)
    }
    function lighten(hex, t) { return mix(hex, '#ffffff', t) }
    function darken(hex, t) { return mix(hex, '#000000', t) }
    function rgba(hex, alpha) {
      const c = hexToRgb(hex); if (!c) return `rgba(0,0,0,${alpha})`
      return `rgba(${c.r}, ${c.g}, ${c.b}, ${alpha})`
    }
    function relativeLuminance(hex) {
      const c = hexToRgb(hex); if (!c) return 0
      const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4) }
      return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b)
    }
    function contrast(a, b) {
      const la = relativeLuminance(a); const lb = relativeLuminance(b)
      return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
    }
    function isDark(hex) { return relativeLuminance(hex) < 0.5 }

    /* ======================================================================
     * 2. Preset themes — each a full { dark, light } palette
     * ==================================================================== */

    const PRESETS = {
      'deep-space': {
        name: '深空蓝 · Deep Space', pattern: 'aurora-grid', motion: 'slow',
        dark: { background: '#0b0f17', surface: '#111827', surface2: '#1b2839', accent: '#22d3ee', accent2: '#3b82f6', link: '#38bdf8', text: '#e6edf7', textDim: '#9aa8bd', border: '#94a3b8', success: '#34d399', warning: '#fbbf24', error: '#fb7185' },
        light: { background: '#f3f6fb', surface: '#ffffff', surface2: '#eef2f8', accent: '#0891b2', accent2: '#2563eb', link: '#0369a1', text: '#0f1a2b', textDim: '#46566e', border: '#64748b', success: '#059669', warning: '#d97706', error: '#dc2626' },
      },
      'cyber-neon': {
        name: '赛博霓虹 · Cyberpunk', pattern: 'particles', motion: 'medium',
        dark: { background: '#0a0512', surface: '#150a24', surface2: '#22103a', accent: '#e879f9', accent2: '#22d3ee', link: '#67e8f9', text: '#f5e9ff', textDim: '#a78bfa', border: '#7c3aed', success: '#4ade80', warning: '#fbbf24', error: '#fb7185' },
        light: { background: '#fbf7ff', surface: '#ffffff', surface2: '#f3e8ff', accent: '#a21caf', accent2: '#0891b2', link: '#7c3aed', text: '#2e1065', textDim: '#6b21a8', border: '#c084fc', success: '#16a34a', warning: '#d97706', error: '#dc2626' },
      },
      'aurora-violet': {
        name: '极光紫 · Aurora', pattern: 'aurora-grid', motion: 'slow',
        dark: { background: '#0c0a1f', surface: '#151233', surface2: '#1e1a44', accent: '#a78bfa', accent2: '#34d399', link: '#c4b5fd', text: '#eceafb', textDim: '#9a93d6', border: '#6d28d9', success: '#34d399', warning: '#fbbf24', error: '#fb7185' },
        light: { background: '#f7f6ff', surface: '#ffffff', surface2: '#ede9fe', accent: '#7c3aed', accent2: '#059669', link: '#6d28d9', text: '#1e1b4b', textDim: '#4c1d95', border: '#a78bfa', success: '#059669', warning: '#d97706', error: '#dc2626' },
      },
      'emerald': {
        name: '翡翠绿 · Emerald', pattern: 'waves', motion: 'subtle',
        dark: { background: '#04120d', surface: '#0a1f16', surface2: '#0f2c20', accent: '#34d399', accent2: '#2dd4bf', link: '#5eead4', text: '#e8f5ef', textDim: '#86c8b0', border: '#10b981', success: '#4ade80', warning: '#fbbf24', error: '#fb7185' },
        light: { background: '#f2faf6', surface: '#ffffff', surface2: '#e6f4ec', accent: '#059669', accent2: '#0d9488', link: '#047857', text: '#052e1f', textDim: '#065f46', border: '#34d399', success: '#16a34a', warning: '#d97706', error: '#dc2626' },
      },
      'lava': {
        name: '熔岩橙 · Lava', pattern: 'waves', motion: 'medium',
        dark: { background: '#160704', surface: '#241008', surface2: '#34150b', accent: '#fb923c', accent2: '#f43f5e', link: '#fdba74', text: '#fdf0e7', textDim: '#d6a084', border: '#ea580c', success: '#4ade80', warning: '#fbbf24', error: '#f87171' },
        light: { background: '#fff8f3', surface: '#ffffff', surface2: '#ffede0', accent: '#ea580c', accent2: '#e11d48', link: '#c2410c', text: '#431407', textDim: '#7c2d12', border: '#fb923c', success: '#16a34a', warning: '#d97706', error: '#dc2626' },
      },
      'sunset-pink': {
        name: '日落粉 · Sunset', pattern: 'aurora-grid', motion: 'slow',
        dark: { background: '#160710', surface: '#251018', surface2: '#341620', accent: '#f472b6', accent2: '#fb923c', link: '#f9a8d4', text: '#fdeef5', textDim: '#d69ab8', border: '#db2777', success: '#34d399', warning: '#fbbf24', error: '#fb7185' },
        light: { background: '#fff5fa', surface: '#ffffff', surface2: '#fdeaf3', accent: '#db2777', accent2: '#ea580c', link: '#be185d', text: '#500724', textDim: '#831843', border: '#f472b6', success: '#059669', warning: '#d97706', error: '#dc2626' },
      },
      'mint': {
        name: '薄荷青 · Mint', pattern: 'minimal', motion: 'subtle',
        dark: { background: '#04140f', surface: '#0a2018', surface2: '#0f2e22', accent: '#2dd4bf', accent2: '#22d3ee', link: '#5eead4', text: '#e6faf5', textDim: '#7fc9b8', border: '#14b8a6', success: '#4ade80', warning: '#fbbf24', error: '#fb7185' },
        light: { background: '#f2fbf8', surface: '#ffffff', surface2: '#e2f5ee', accent: '#0d9488', accent2: '#0891b2', link: '#0f766e', text: '#042f27', textDim: '#0f766e', border: '#2dd4bf', success: '#16a34a', warning: '#d97706', error: '#dc2626' },
      },
      'graphite': {
        name: '石墨 · Monochrome', pattern: 'minimal', motion: 'subtle',
        dark: { background: '#0a0a0b', surface: '#141416', surface2: '#1d1d20', accent: '#e4e4e7', accent2: '#a1a1aa', link: '#d4d4d8', text: '#f4f4f5', textDim: '#a1a1aa', border: '#3f3f46', success: '#34d399', warning: '#fbbf24', error: '#fb7185' },
        light: { background: '#fafafa', surface: '#ffffff', surface2: '#f4f4f5', accent: '#18181b', accent2: '#52525b', link: '#27272a', text: '#18181b', textDim: '#52525b', border: '#a1a1aa', success: '#059669', warning: '#d97706', error: '#dc2626' },
      },
    }

    /* ======================================================================
     * 3. Palette → DSH design-token override map ({ light, dark } pairs)
     * ==================================================================== */

    function buildTokenOverrides(palette) {
      const d = palette.dark
      const l = palette.light
      const accent = d.accent
      const accent2 = d.accent2 || d.accent
      const aurora = (hex, a) => rgba(hex, a)

      // Helper: build a token value as a { light, dark } pair.
      const pair = (lightVal, darkVal) => ({ light: lightVal, dark: darkVal })

      const overrides = {}

      // ---- background / surfaces ----
      overrides['--dsw-alias-bg-base'] = pair(l.background, d.background)
      overrides['--dsw-alias-bg-layer-1'] = pair(l.surface, d.surface)
      overrides['--dsw-alias-bg-layer-2'] = pair(mix(l.surface, l.surface2, 0.5), mix(d.surface, d.surface2, 0.5))
      overrides['--dsw-alias-bg-layer-3'] = pair(mix(l.surface2, l.accent, 0.06), d.surface2)
      overrides['--dsw-alias-bg-overlay'] = pair(l.surface, mix(d.surface, '#000000', 0.1))
      overrides['--dsw-alias-bg-module-platform'] = pair(mix(l.surface2, l.accent, 0.06), d.background)

      // ---- borders ----
      overrides['--dsw-alias-border-l1'] = pair(rgba(l.border, 0.18), rgba(d.border, 0.14))
      overrides['--dsw-alias-border-l2'] = pair(rgba(l.border, 0.18), rgba(d.border, 0.14))
      overrides['--dsw-alias-border-l3'] = pair(rgba(l.border, 0.28), rgba(d.border, 0.26))
      overrides['--dsw-alias-border-l4'] = pair(rgba(l.border, 0.42), rgba(d.border, 0.42))
      overrides['--dsw-alias-border-selected'] = pair(l.accent, d.accent)

      // ---- brand / accent ----
      overrides['--dsw-alias-brand-primary-new-colorprimary-new-color'] = pair(l.accent, d.accent)
      overrides['--dsw-alias-brand-primary'] = pair(l.text, d.text)
      overrides['--dsw-alias-brand-text'] = pair(l.text, d.text)
      overrides['--dsw-alias-brand-primary-invert'] = pair(l.surface, d.background)
      overrides['--dsw-alias-button-primary-hover'] = pair(mix(l.text, l.accent, 0.18), lighten(d.text, 0.08))
      overrides['--dsw-alias-button-contrast-fill'] = pair(l.text, d.text)
      overrides['--dsw-alias-button-info-fill'] = pair(l.link, d.link)
      overrides['--dsw-alias-button-info-hover'] = pair(l.accent, d.accent)
      overrides['--dsw-alias-label-on-color'] = pair(l.surface, d.background)
      overrides['--dsw-alias-link'] = pair(l.link, d.link)
      overrides['--dsw-alias-state-business-primary'] = pair(l.link, d.link)
      overrides['--dsw-alias-trajectory-accent'] = pair(l.accent, d.accent)

      // ---- text ladder ----
      overrides['--dsw-alias-label-primary'] = pair(l.text, d.text)
      overrides['--dsw-alias-label-secondary'] = pair(mix(l.text, l.background, 0.42), mix(d.text, d.background, 0.34))
      overrides['--dsw-alias-label-tertiary'] = pair(mix(l.text, l.background, 0.58), mix(d.text, d.background, 0.5))
      overrides['--dsw-alias-label-caption'] = pair(mix(l.text, l.background, 0.72), mix(d.text, d.background, 0.64))
      overrides['--dsw-alias-label-dimmed'] = pair(rgba(l.text, 0.24), rgba(d.text, 0.2))
      overrides['--dsw-alias-menu-icon'] = pair(mix(l.text, l.background, 0.42), mix(d.text, d.background, 0.34))

      // ---- states ----
      overrides['--dsw-alias-state-success-primary'] = pair(l.success, d.success)
      overrides['--dsw-alias-state-warn-primary'] = pair(l.warning, d.warning)
      overrides['--dsw-alias-state-error-primary'] = pair(l.error, d.error)
      overrides['--dsw-alias-state-idle-primary'] = pair(mix(l.text, l.background, 0.72), mix(d.text, d.background, 0.64))

      // ---- interactive ----
      overrides['--dsw-alias-interactive-bg-hover'] = pair(rgba(l.accent, 0.08), rgba(d.accent, 0.1))
      overrides['--dsw-alias-interactive-bg-hover-accent'] = pair(rgba(l.accent, 0.14), rgba(d.accent, 0.18))
      overrides['--dsw-alias-interactive-bg-active'] = pair(rgba(l.accent, 0.14), rgba(d.accent, 0.16))

      // ---- component surfaces ----
      overrides['--dsw-specific-sidebar-fill'] = pair(mix(l.background, l.accent, 0.05), mix(d.background, '#000000', 0.1))
      overrides['--dsw-specific-sidebar-nav-item-active'] = pair(mix(l.background, l.accent, 0.12), mix(d.background, d.accent, 0.1))
      overrides['--dsw-specific-sidebar-nav-item-active-accent'] = pair(rgba(l.accent, 0.14), rgba(d.accent, 0.16))
      overrides['--dsw-specific-bubble'] = pair(mix(l.surface, l.accent, 0.06), mix(d.background, d.accent, 0.07))
      overrides['--dsw-specific-bubble-highlight'] = pair(mix(l.surface, l.accent, 0.12), mix(d.background, d.accent, 0.14))
      overrides['--dsw-alias-markdown-code-block'] = pair(l.background, mix(d.background, '#000000', 0.3))
      overrides['--dsw-alias-markdown-code-block-banner'] = pair(l.surface2, mix(d.surface, '#000000', 0.15))
      overrides['--dsw-alias-markdown-inline-code'] = pair(mix(l.surface, l.accent, 0.08), mix(d.surface, d.accent, 0.12))
      overrides['--dsw-alias-card-fill'] = pair(l.surface2, mix(d.surface, '#000000', 0.08))
      overrides['--dsw-alias-card-fill-hover'] = pair(mix(l.surface2, l.accent, 0.07), mix(d.surface, d.accent, 0.08))

      // ---- scrollbars ----
      overrides['--dsw-alias-scrollbar-bg-l1'] = pair(rgba(l.text, 0.16), rgba(d.text, 0.12))
      overrides['--dsw-alias-scrollbar-bg-l2'] = pair(rgba(l.text, 0.24), rgba(d.text, 0.2))
      overrides['--dsw-alias-scrollbar-hover-l1'] = pair(rgba(l.text, 0.34), rgba(d.text, 0.3))
      overrides['--dsw-alias-scrollbar-hover-l2'] = pair(rgba(l.text, 0.44), rgba(d.text, 0.4))

      // ---- menus / glass ----
      overrides['--dsw-specific-menu'] = pair(rgba(l.surface, 0.86), rgba(d.surface, 0.86))
      overrides['--dsw-alias-menu-group-header-fill'] = pair(rgba(l.surface, 0.86), rgba(d.surface, 0.86))

      // ---- decorative gradient hooks (aurora colors for the decor layer) ----
      overrides['--tt-aurora-1'] = pair(aurora(l.accent, 0.12), aurora(accent, 0.14))
      overrides['--tt-aurora-2'] = pair(aurora(l.accent2, 0.10), aurora(accent2, 0.12))
      overrides['--tt-aurora-3'] = pair(aurora(mix(l.accent, l.accent2, 0.5), 0.06), aurora(mix(accent, accent2, 0.5), 0.08))
      overrides['--tt-accent-soft'] = pair(rgba(l.accent, 0.14), rgba(d.accent, 0.16))
      overrides['--tt-accent'] = pair(l.accent, d.accent)
      overrides['--tt-accent-2'] = pair(l.accent2, d.accent2)
      overrides['--tt-grid-line'] = pair(rgba(l.text, 0.06), rgba(d.text, 0.05))
      overrides['--tt-selection'] = pair(rgba(l.accent, 0.2), rgba(d.accent, 0.28))
      overrides['--tt-focus'] = pair(l.accent, rgba(d.accent, 0.7))

      return overrides
    }

    /* ======================================================================
     * 4. Decorative layer (pattern + motion) — injected as <style>
     * ==================================================================== */

    function buildDecoration(pattern, motion, intensity) {
      const k = Math.max(0.25, Math.min(2, Number(intensity) || 1))
      const duration = motion === 'slow' ? '44s' : motion === 'medium' ? '28s' : '60s'

      const grain = `
body::before {
  content: ""; position: fixed; inset: 0; z-index: -1; pointer-events: none;
  opacity: ${(0.05 * k).toFixed(3)};
  mix-blend-mode: overlay;
  background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix type='saturate' values='0'/></filter><rect width='180' height='180' filter='url(%23n)'/></svg>");
  background-size: 180px 180px;
}`

      let bg = ''
      if (pattern === 'particles') {
        bg = `
body::after {
  content: ""; position: fixed; inset: 0; z-index: -1; pointer-events: none;
  background-image:
    radial-gradient(1.5px 1.5px at 20% 30%, var(--tt-accent-2), transparent 100%),
    radial-gradient(1px 1px at 60% 70%, var(--tt-accent), transparent 100%),
    radial-gradient(2px 2px at 80% 20%, var(--tt-accent-2), transparent 100%),
    radial-gradient(1px 1px at 40% 90%, var(--tt-accent), transparent 100%),
    radial-gradient(640px 440px at 12% -10%, var(--tt-aurora-1), transparent 70%),
    radial-gradient(760px 540px at 90% 0%, var(--tt-aurora-2), transparent 70%);
  animation: tt-drift ${duration} ease-in-out infinite alternate;
  will-change: transform;
}`
      } else if (pattern === 'waves') {
        bg = `
body::after {
  content: ""; position: fixed; inset: 0; z-index: -1; pointer-events: none;
  background-image:
    radial-gradient(640px 440px at 12% -10%, var(--tt-aurora-1), transparent 70%),
    radial-gradient(760px 540px at 90% 0%, var(--tt-aurora-2), transparent 70%),
    radial-gradient(620px 520px at 50% 115%, var(--tt-aurora-3), transparent 72%);
  animation: tt-wave ${duration} ease-in-out infinite alternate;
  will-change: transform;
}
@keyframes tt-wave {
  0% { transform: translate3d(0,0,0) scale(1); filter: hue-rotate(0deg); }
  100% { transform: translate3d(0,-12px,0) scale(1.03); filter: hue-rotate(12deg); }
}`
      } else if (pattern === 'minimal') {
        bg = `
body::after {
  content: ""; position: fixed; inset: 0; z-index: -1; pointer-events: none;
  background-image: linear-gradient(180deg, var(--tt-accent-soft), transparent ${120 * k}px);
  animation: tt-fade ${duration} ease-in-out infinite alternate;
  will-change: transform;
}
@keyframes tt-fade { 0% { opacity: 0.7; } 100% { opacity: 1; } }`
      } else if (pattern === 'none') {
        bg = `body::after { display: none; }`
      } else {
        bg = `
body::after {
  content: ""; position: fixed; inset: 0; z-index: -1; pointer-events: none;
  background-image:
    radial-gradient(640px 440px at 12% -10%, var(--tt-aurora-1), transparent 70%),
    radial-gradient(760px 540px at 90% 0%, var(--tt-aurora-2), transparent 70%),
    radial-gradient(620px 520px at 50% 115%, var(--tt-aurora-3), transparent 72%),
    linear-gradient(180deg, var(--tt-accent-soft), transparent ${140 * k}px),
    repeating-linear-gradient(0deg, var(--tt-grid-line) 0 1px, transparent 1px 48px),
    repeating-linear-gradient(90deg, var(--tt-grid-line) 0 1px, transparent 1px 48px);
  animation: tt-drift ${duration} ease-in-out infinite alternate;
  will-change: transform;
}`
      }

      return grain + bg + `
@keyframes tt-drift {
  0% { transform: translate3d(0,0,0) scale(1); }
  50% { transform: translate3d(0,-16px,0) scale(1.015); }
  100% { transform: translate3d(0,10px,0) scale(1.005); }
}
@media (prefers-reduced-motion: reduce) {
  body::after { animation: none; will-change: auto; }
}
body ::selection { background: var(--tt-selection); }
:focus-visible { outline: 2px solid var(--tt-focus); outline-offset: 2px; }
body code, body pre, body kbd { font-family: var(--ds-font-family-code); }
`
    }

    /* ======================================================================
     * 5. Wallpaper application
     * ==================================================================== */

    /** The shell's presenter marks the dark palette on `body`. */
    function isDarkScheme() {
      return !!(document.body && document.body.hasAttribute('data-ds-dark-theme'))
    }

    function applyWallpaper(cfg, ctx, schemeOverride) {
      const enabled = !!(cfg.wallpaperEnabled && cfg.wallpaperData)
      const pal = activePalette()
      const dark = schemeOverride ? schemeOverride === 'dark' : isDarkScheme()
      const a = Math.max(0.3, Math.min(1, Number(cfg.surfaceOpacity)))
      const aCard = Math.min(1, a + 0.22)

      // 1) Surfaces go translucent so the image shows through the whole window
      //    (main column + sidebar), not just the gutters. Cards/inputs stay
      //    more opaque than the page so text keeps its contrast.
      if (ctx && typeof ctx.theme?.overrideTokens === 'function') {
        if (enabled) {
          ctx.theme.overrideTokens(`${THEME_SCOPE}-wallpaper`, {
            '--dsw-alias-bg-base': {
              light: rgba(pal.light.background, a),
              dark: rgba(pal.dark.background, a),
            },
            '--dsw-specific-sidebar-fill': {
              light: rgba(mix(pal.light.background, pal.light.accent, 0.05), a),
              dark: rgba(mix(pal.dark.background, '#000000', 0.12), a),
            },
            '--dsw-alias-bg-layer-1': {
              light: rgba(mix(pal.light.background, '#ffffff', 0.62), aCard),
              dark: rgba(mix(pal.dark.background, '#ffffff', 0.06), aCard),
            },
          })
        } else {
          // Drop the whole layer: surfaces return to the plain theme colors.
          ctx.theme.overrideTokens(`${THEME_SCOPE}-wallpaper`, {})
        }
      }

      // 2) The image itself lives in its own fixed layer instead of a `body`
      //    background-image: that way "visibility" is a plain element opacity
      //    (nothing in the app can reset it) and blur/scale stay independent
      //    of the decorative pseudo-elements that also paint on `body`.
      let host = document.getElementById(WALL_LAYER_ID)
      if (!enabled) {
        if (host) host.remove()
        return
      }
      if (!host) {
        host = document.createElement('div')
        host.id = WALL_LAYER_ID
        host.setAttribute('aria-hidden', 'true')
        host.setAttribute('data-plugin-owned', '@local/tech-theme')
        Object.assign(host.style, {
          position: 'fixed', inset: '0', zIndex: '-1', pointerEvents: 'none',
          overflow: 'hidden',
        })
        const img = document.createElement('div')
        img.className = 'tt-wall-img'
        Object.assign(img.style, { position: 'absolute', inset: '0' })
        const scrim = document.createElement('div')
        scrim.className = 'tt-wall-scrim'
        Object.assign(scrim.style, { position: 'absolute', inset: '0' })
        host.appendChild(img)
        host.appendChild(scrim)
        if (document.body) document.body.insertBefore(host, document.body.firstChild)
      }

      const img = host.querySelector('.tt-wall-img')
      const scrim = host.querySelector('.tt-wall-scrim')
      const fit = cfg.wallpaperFit || 'cover'
      // cover / contain map to background-size keywords; tile repeats at
      // natural size; center keeps the natural size and centers it.
      const size = fit === 'tile' || fit === 'center' ? 'auto' : fit
      const repeat = fit === 'tile' ? 'repeat' : 'no-repeat'
      const strength = Math.max(0.05, Math.min(1, Number(cfg.wallpaperOpacity)))
      const blur = Math.max(0, Math.min(80, Number(cfg.wallpaperBlur) || 0))
      const scrimAlpha = Math.max(0, Math.min(1, Number(cfg.wallpaperScrim) || 0))
      const tint = dark ? '0,0,0' : '255,255,255'

      Object.assign(img.style, {
        backgroundImage: `url("${cfg.wallpaperData}")`,
        backgroundSize: size,
        backgroundRepeat: repeat,
        backgroundPosition: 'center',
        opacity: String(strength),
        filter: blur > 0 ? `blur(${blur}px)` : 'none',
        transform: blur > 0 ? 'scale(1.05)' : 'none',
      })
      Object.assign(scrim.style, {
        background: `linear-gradient(rgba(${tint},${scrimAlpha}), rgba(${tint},${scrimAlpha}))`,
      })
    }

    /* ======================================================================
     * 6. Local image color extraction (Canvas — always available)
     * ==================================================================== */

    async function sampleImageColors(dataUrl) {
      const img = await loadImage(dataUrl)
      const w = 80
      const h = Math.max(1, Math.round((img.height / img.width) * w))
      const canvas = document.createElement('canvas')
      canvas.width = w; canvas.height = h
      const c = canvas.getContext('2d', { willReadFrequently: true })
      c.drawImage(img, 0, 0, w, h)
      const { data } = c.getImageData(0, 0, w, h)

      const buckets = new Map()
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3]
        if (a < 128) continue
        const key = `${r >> 4},${g >> 4},${b >> 4}`
        const max = Math.max(r, g, b), min = Math.min(r, g, b)
        const sat = max === 0 ? 0 : (max - min) / max
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255
        const weight = 1 + sat * 3 + (1 - Math.abs(lum - 0.5))
        buckets.set(key, (buckets.get(key) || 0) + weight)
      }

      const top = [...buckets.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([key]) => {
          const [r, g, b] = key.split(',').map((n) => (Number(n) << 4) | 15)
          return { r, g, b, hex: rgbToHex(r, g, b), lum: (0.299 * r + 0.587 * g + 0.114 * b) / 255 }
        })

      const bgRaw = top[0] || { r: 11, g: 15, b: 23 }
      const accentRaw = top.slice().sort((a, b) => satOf(b) - satOf(a))[0] || top[1] || bgRaw

      const bgHex = rgbToHex(bgRaw.r, bgRaw.g, bgRaw.b)
      const darkBg = isDark(bgHex) ? bgHex : darken(bgHex, 0.85)
      const accentHex = rgbToHex(accentRaw.r, accentRaw.g, accentRaw.b)
      const accentDark = isDark(darkBg) ? ensureSaturated(accentHex, darkBg) : accentHex
      const textColor = isDark(darkBg) ? '#e6edf7' : '#0f1a2b'

      return {
        name: '图片取色 · Image',
        pattern: 'aurora-grid', motion: 'slow',
        dark: {
          background: darkBg,
          surface: mix(darkBg, '#ffffff', 0.05),
          surface2: mix(darkBg, '#ffffff', 0.1),
          accent: accentDark,
          accent2: mix(accentDark, '#ffffff', 0.25),
          link: mix(accentDark, '#ffffff', 0.2),
          text: textColor,
          textDim: mix(textColor, darkBg, 0.4),
          border: mix(darkBg, '#ffffff', 0.35),
          success: '#34d399', warning: '#fbbf24', error: '#fb7185',
        },
        light: {
          background: mix(bgHex, '#ffffff', 0.88),
          surface: '#ffffff',
          surface2: mix(bgHex, '#ffffff', 0.94),
          accent: darken(accentDark, 0.28),
          accent2: darken(mix(accentDark, '#ffffff', 0.25), 0.2),
          link: darken(accentDark, 0.38),
          text: '#0f1a2b',
          textDim: '#46566e',
          border: mix(bgHex, '#000000', 0.2),
          success: '#059669', warning: '#d97706', error: '#dc2626',
        },
      }
    }

    function satOf(c) {
      const max = Math.max(c.r, c.g, c.b), min = Math.min(c.r, c.g, c.b)
      return max === 0 ? 0 : (max - min) / max
    }
    function ensureSaturated(accentHex, bgHex) {
      if (contrast(accentHex, bgHex) < 2.2) {
        const c = hexToRgb(accentHex)
        const max = Math.max(c.r, c.g, c.b)
        const f = max === 0 ? 1 : Math.min(255, 240) / max
        const boosted = rgbToHex(Math.min(255, c.r * f + 20), Math.min(255, c.g * f + 20), Math.min(255, c.b * f + 20))
        if (contrast(boosted, bgHex) >= contrast(accentHex, bgHex)) return boosted
      }
      return accentHex
    }
    function loadImage(src) {
      return new Promise((resolve, reject) => {
        const img = new Image()
        img.onload = () => resolve(img)
        img.onerror = (e) => reject(e)
        img.src = src
      })
    }

    /* ======================================================================
     * 7. Config store (Host route first, localStorage fallback)
     * ==================================================================== */

    const CONFIG_VERSION = 2

    const DEFAULTS = {
      // v1 stored 0.86 surfaces + 0.35 "opacity" that was really a 65% white
      // wash, so the wallpaper came out at ~3% visibility. v2 makes the image
      // strength literal and opens the surfaces up.
      configVersion: 1,
      theme: 'deep-space', rotate: false, rotateMinutes: 30,
      decoration: 'aurora-grid', intensity: 1, imageTheme: null,
      fontFamily: 'system',
      wallpaperEnabled: false, wallpaperData: '', wallpaperOpacity: 0.88,
      wallpaperBlur: 0, wallpaperScrim: 0.24, wallpaperFit: 'cover',
      surfaceOpacity: 0.7,
    }

    /**
     * One-shot migration off the v1 look. Only fields still sitting on a v1
     * default are rewritten, so an explicit user choice survives.
     */
    function migrateConfig(cfg) {
      if ((Number(cfg.configVersion) || 1) >= CONFIG_VERSION) return null
      const patch = { configVersion: CONFIG_VERSION }
      if (Number(cfg.surfaceOpacity) >= 0.8) patch.surfaceOpacity = DEFAULTS.surfaceOpacity
      if (Number(cfg.wallpaperOpacity) <= 0.4) patch.wallpaperOpacity = DEFAULTS.wallpaperOpacity
      if (Number(cfg.wallpaperScrim) >= 0.35) patch.wallpaperScrim = DEFAULTS.wallpaperScrim
      if (!cfg.fontFamily) patch.fontFamily = DEFAULTS.fontFamily
      return patch
    }

    async function fetchConfig() {
      try {
        const r = await fetch('/tech-theme/config')
        if (r.ok) { const d = await r.json(); return { ...DEFAULTS, ...d } }
      } catch { /* fall through */ }
      try { const raw = localStorage.getItem(LS_KEY); if (raw) return { ...DEFAULTS, ...JSON.parse(raw) } } catch { /* ignore */ }
      return { ...DEFAULTS }
    }
    async function saveConfig(patch) {
      const merged = { ...currentConfig, ...patch }
      try {
        const r = await fetch('/tech-theme/config', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify(patch),
        })
        if (r.ok) { const d = await r.json(); currentConfig = { ...DEFAULTS, ...d.config }; return }
      } catch { /* fall through */ }
      currentConfig = merged
      try { localStorage.setItem(LS_KEY, JSON.stringify(currentConfig)) } catch { /* ignore */ }
    }
    async function analyzeImageAI(dataUrl) {
      try {
        const r = await fetch('/tech-theme/analyze-image', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ image: dataUrl }),
        })
        if (!r.ok) return null
        const d = await r.json()
        return d.ok ? d.theme : null
      } catch { return null }
    }

    /* ======================================================================
     * 8. Settings → Wallpaper page (settings.section, React component)
     *
     * The shell renders a settings section through `renderSlot`, so the
     * contribution MUST be a React component. A plain DOM builder (v3.0.0)
     * registered fine — the nav row appeared — but React could not render the
     * returned DOM node, so the page stayed blank. React is part of the shell's
     * implicit module baseline, so `require('react')` resolves without a
     * `dsh.client.external` entry.
     * ==================================================================== */

    /** Re-render hook shared with rotation: the page mirrors `currentConfig`. */
    const pageListeners = new Set()
    function notifyPage() {
      for (const fn of pageListeners) { try { fn() } catch { /* ignore */ } }
    }

    function debounce(fn, ms) {
      let t = null
      return (...args) => {
        if (t) clearTimeout(t)
        t = setTimeout(() => { t = null; fn(...args) }, ms)
      }
    }

    /** Palette that the given config resolves to (preset or image-derived). */
    function paletteOf(cfg) {
      if (cfg && cfg.theme === 'image' && cfg.imageTheme && cfg.imageTheme.dark && cfg.imageTheme.light) {
        return cfg.imageTheme
      }
      return PRESETS[cfg && cfg.theme] || PRESETS['deep-space']
    }

    let ReactLib = null
    function getReact() {
      if (ReactLib) return ReactLib
      if (typeof shellRequire !== 'function') return null
      try { ReactLib = shellRequire('react') } catch (e) {
        console.warn('[tech-theme] react is unavailable in this shell:', e)
      }
      return ReactLib
    }

    function fileToDataUrl(file) {
      return new Promise((resolve, reject) => {
        const fr = new FileReader()
        fr.onload = () => resolve(fr.result)
        fr.onerror = reject
        fr.readAsDataURL(file)
      })
    }

    function WallpaperSection() {
      const R = getReact()
      if (!R) return null
      const h = R.createElement

      const [cfg, setCfg] = R.useState(() => ({ ...currentConfig }))
      const [status, setStatus] = R.useState('')
      const [busy, setBusy] = R.useState(false)
      const themeInput = R.useRef(null)
      const wallInput = R.useRef(null)

      // Mirror the shared config and re-read it when the page mounts (the shell
      // unmounts a section when the user switches pages, so a stale first render
      // is not a concern — but the host copy is the source of truth).
      R.useEffect(() => {
        const sync = () => setCfg({ ...currentConfig })
        pageListeners.add(sync)
        let alive = true
        fetchConfig().then((c) => {
          if (!alive) return
          currentConfig = c
          setCfg({ ...c })
          applyAll()
        })
        return () => { alive = false; pageListeners.delete(sync) }
      }, [])

      const patch = async (p) => {
        setCfg((prev) => ({ ...prev, ...p }))
        await saveConfig(p)
        setCfg({ ...currentConfig })
        applyAll()
      }
      // Stable across renders: a slider drag must not spawn a timer per frame.
      const patchRef = R.useRef(patch)
      patchRef.current = patch
      const saveSoonRef = R.useRef(null)
      if (!saveSoonRef.current) {
        saveSoonRef.current = debounce((p) => { patchRef.current(p) }, 160)
      }
      const saveSoon = saveSoonRef.current

      async function onThemeFile(e) {
        const file = e.target.files && e.target.files[0]
        e.target.value = ''
        if (!file || busy) return
        setBusy(true)
        setStatus('正在分析图片…')
        try {
          const dataUrl = await fileToDataUrl(file)
          const local = await sampleImageColors(dataUrl)
          const ai = await analyzeImageAI(dataUrl)
          const theme = ai || local
          if (!theme) { setStatus('图片分析失败，请换一张试试'); return }
          await saveConfig({
            theme: 'image',
            imageTheme: theme,
            decoration: theme.pattern || currentConfig.decoration,
          })
          setCfg({ ...currentConfig })
          applyAll()
          notifyPage()
          setStatus(ai ? `已生成主题「${theme.name}」（AI 分析）` : '已按图片主色生成主题（本地取色）')
        } catch (err) {
          console.warn('[tech-theme] theme from image failed:', err)
          setStatus('图片分析失败，请换一张试试')
        } finally {
          setBusy(false)
        }
      }

      async function onWallFile(e) {
        const file = e.target.files && e.target.files[0]
        e.target.value = ''
        if (!file) return
        setStatus('正在加载壁纸…')
        try {
          const dataUrl = await fileToDataUrl(file)
          await saveConfig({ wallpaperData: dataUrl, wallpaperEnabled: true })
          setCfg({ ...currentConfig })
          applyAll()
          setStatus('壁纸已应用')
        } catch (err) {
          console.warn('[tech-theme] wallpaper load failed:', err)
          setStatus('壁纸加载失败，请换一张试试')
        }
      }

      const pal = paletteOf(cfg)
      const presetOptions = Object.entries(PRESETS).map(([id, p]) => [id, p.name])
      if (cfg.theme === 'image' && cfg.imageTheme) {
        presetOptions.unshift(['image', cfg.imageTheme.name || '图片取色'])
      }

      const title = (text) => h('div', { className: 'tt-section-title' }, text)
      const row = (text, control) => h('div', { className: 'tt-block' },
        h('span', { className: 'tt-label' }, text), control)
      const selectEl = (options, value, onChange) => h('select', {
        className: 'tt-select',
        value: options.some(([v]) => v === value) ? value : options[0][0],
        onChange: (ev) => onChange(ev.target.value),
      }, options.map(([v, text]) => h('option', { value: v, key: v }, text)))
      const rangeEl = (min, max, step, value, onChange) => h('input', {
        type: 'range', className: 'tt-range', min, max, step,
        defaultValue: String(value),
        onChange: (ev) => onChange(Number(ev.target.value)),
      })
      const btn = (text, onClick, disabled) => h('button', {
        className: 'tt-btn', type: 'button', disabled: !!disabled, onClick,
      }, text)
      const check = (checked, text, onChange) => h('label', { className: 'tt-check' },
        h('input', { type: 'checkbox', checked: !!checked, onChange: (ev) => onChange(ev.target.checked) }),
        h('span', null, text))

      const swatchColors = [pal.dark.background, pal.dark.surface, pal.dark.accent, pal.dark.accent2, pal.light.accent, pal.light.background]

      return h('div', { className: 'tt-page' },

        title('主题配色'),
        row('预设主题', selectEl(presetOptions, cfg.theme, (v) => {
          if (v === 'image') return
          patch({ theme: v, imageTheme: null })
        })),
        h('div', { className: 'tt-swatches' },
          swatchColors.map((c, i) => h('span', { key: i, className: 'tt-swatch', style: { background: c } }))),
        row('界面字体', selectEl(FONT_LABELS, cfg.fontFamily, (v) => patch({ fontFamily: v }))),

        h('input', {
          ref: themeInput, type: 'file', accept: 'image/*',
          style: { display: 'none' }, onChange: onThemeFile,
        }),
        h('div', { className: 'tt-actions' },
          btn(busy ? '正在分析…' : '上传图片生成配色',
            () => themeInput.current && themeInput.current.click(), busy)),
        status ? h('div', { className: 'tt-status' }, status) : null,

        title('装饰与动效'),
        row('装饰图案', selectEl([
          ['aurora-grid', '极光 + 网格'],
          ['particles', '粒子星尘'],
          ['waves', '光波流动'],
          ['minimal', '极简渐变'],
          ['none', '无装饰'],
        ], cfg.decoration, (v) => patch({ decoration: v }))),
        row('装饰强度', rangeEl(0.25, 2, 0.05, cfg.intensity, (v) => saveSoon({ intensity: v }))),
        check(cfg.rotate, '自动轮换预设主题', (v) => patch({ rotate: v }).then(scheduleRotation)),

        title('壁纸背景'),
        h('input', {
          ref: wallInput, type: 'file', accept: 'image/*',
          style: { display: 'none' }, onChange: onWallFile,
        }),
        cfg.wallpaperData
          ? h('img', { className: 'tt-thumb', src: cfg.wallpaperData, alt: '' })
          : h('div', { className: 'tt-hint' }, '尚未选择壁纸图片'),
        check(cfg.wallpaperEnabled, '启用壁纸背景', (v) => patch({ wallpaperEnabled: v })),
        h('div', { className: 'tt-actions' },
          btn('选择壁纸图片', () => wallInput.current && wallInput.current.click()),
          btn('移除壁纸', () => patch({ wallpaperEnabled: false, wallpaperData: '' }))),
        row('图片适配', selectEl([
          ['cover', '铺满 cover'],
          ['contain', '完整 contain'],
          ['tile', '平铺 tile'],
          ['center', '居中 center'],
        ], cfg.wallpaperFit, (v) => patch({ wallpaperFit: v }))),
        row('壁纸可见度', rangeEl(0, 1, 0.05, cfg.wallpaperOpacity, (v) => saveSoon({ wallpaperOpacity: v }))),
        row('表面透明度（让壁纸透出）', rangeEl(0, 1, 0.05, cfg.surfaceOpacity, (v) => saveSoon({ surfaceOpacity: v }))),
        row('文字遮罩', rangeEl(0, 1, 0.05, cfg.wallpaperScrim, (v) => saveSoon({ wallpaperScrim: v }))),
        row('磨砂模糊', rangeEl(0, 80, 1, cfg.wallpaperBlur, (v) => saveSoon({ wallpaperBlur: v }))),
      )
    }

    /* ======================================================================
     * 9. Theme application + rotation
     * ==================================================================== */

    let currentConfig = { ...DEFAULTS }
    let rotateTimer = null

    function activePalette() {
      return paletteOf(currentConfig)
    }

    function applyTheme() {
      const pal = activePalette()
      const ctx = appCtx
      if (ctx && typeof ctx.theme?.overrideTokens === 'function') {
        ctx.theme.overrideTokens(THEME_SCOPE, buildTokenOverrides(pal))
      }
      // Decor layer (non-token styling)
      const pattern = (currentConfig.theme !== 'image' && currentConfig.decoration)
        ? currentConfig.decoration
        : (pal.pattern || 'aurora-grid')
      const motion = pal.motion || 'slow'
      applyDecorStyle(pattern, motion, currentConfig.intensity)
    }

    function applyDecorStyle(pattern, motion, intensity) {
      let style = document.getElementById(STYLE_ID)
      if (!style) {
        style = document.createElement('style')
        style.id = STYLE_ID
        style.setAttribute('data-plugin-css', '@local/tech-theme')
        document.head.appendChild(style)
      }
      style.textContent = buildDecoration(pattern, motion, intensity)
    }

    /**
     * Typography: the shell reads `var(--dsw-font-family)` (and the code stack
     * off `--ds-font-family-code`), so redefining those two custom properties
     * on `body` re-fonts the whole UI through normal inheritance. `system`
     * removes the layer entirely.
     */
    function applyFont(cfg) {
      const stack = FONT_STACKS[(cfg && cfg.fontFamily) || 'system']
      let style = document.getElementById(FONT_ID)
      if (!stack) {
        if (style) style.remove()
        return
      }
      if (!style) {
        style = document.createElement('style')
        style.id = FONT_ID
        style.setAttribute('data-plugin-css', '@local/tech-theme')
        document.head.appendChild(style)
      }
      style.textContent = `
html body, html body *:not(code):not(pre):not(kbd):not(samp) {
  font-family: ${stack} !important;
}
html body {
  --dsw-font-family: ${stack} !important;
  --ds-font-family-code: ${FONT_STACKS.mono} !important;
}
html body code, html body code *, html body pre, html body pre *,
html body kbd, html body kbd *, html body samp, html body samp * {
  font-family: ${FONT_STACKS.mono} !important;
}
`
    }

    function applyAll() {
      applyTheme()
      applyWallpaper(currentConfig, appCtx)
      applyFont(currentConfig)
    }

    function scheduleRotation() {
      if (rotateTimer) { clearInterval(rotateTimer); rotateTimer = null }
      if (!currentConfig.rotate) return
      const ids = Object.keys(PRESETS)
      let idx = 0
      rotateTimer = setInterval(async () => {
        idx = (idx + 1) % ids.length
        await saveConfig({ theme: ids[idx], imageTheme: null })
        applyTheme()
        notifyPage()
      }, Math.max(5, currentConfig.rotateMinutes || 30) * 60 * 1000)
    }

    /* ======================================================================
     * 10. Slot registration + bootstrap
     * ==================================================================== */

    let appCtx = null

    function registerSection(ctx) {
      if (!ctx || !ctx.slots || typeof ctx.slots.inject !== 'function') return
      if (!getReact()) {
        console.warn('[tech-theme] React is not reachable from the shell module table; the Wallpaper page stays unregistered.')
        return
      }
      try {
        // Self-contained stylesheet for the wallpaper page (one tag, id-guarded
        // so an HMR re-apply does not stack copies).
        if (!document.getElementById(PAGE_CSS_ID)) {
          const pageCss = document.createElement('style')
          pageCss.id = PAGE_CSS_ID
          pageCss.setAttribute('data-plugin-css', '@local/tech-theme')
          pageCss.textContent = `
.tt-page{display:flex;flex-direction:column;gap:8px;padding:2px 0}
.tt-section-title{font-weight:600;color:var(--dsw-alias-label-primary);margin:12px 0 2px;font-size:13px}
.tt-block{display:flex;flex-direction:column;gap:6px}
.tt-label{font-size:12px;color:var(--dsw-alias-label-secondary)}
.tt-select,.tt-btn{box-sizing:border-box;width:100%;padding:8px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-size:13px;cursor:pointer}
.tt-btn{background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-on-color);border:none;font-weight:500}
.tt-btn:hover:not(:disabled){filter:brightness(1.05)}
.tt-btn:disabled{opacity:.6;cursor:default}
.tt-actions{display:flex;gap:8px}
.tt-actions>.tt-btn{flex:1}
.tt-swatches{display:flex;gap:6px;flex-wrap:wrap;margin:2px 0 4px}
.tt-swatch{width:34px;height:34px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2)}
.tt-range{width:100%;accent-color:var(--dsw-alias-brand-primary)}
.tt-check{display:flex;gap:8px;align-items:center;font-size:12px;color:var(--dsw-alias-label-secondary);cursor:pointer}
.tt-status{font-size:12px;min-height:16px;color:var(--dsw-alias-label-tertiary)}
.tt-hint{font-size:12px;color:var(--dsw-alias-label-tertiary);padding:10px;border:1px dashed var(--dsw-alias-border-l2);border-radius:8px;text-align:center}
.tt-thumb{display:block;width:100%;max-height:140px;object-fit:cover;border-radius:8px;border:1px solid var(--dsw-alias-border-l2)}
`
          document.head.appendChild(pageCss)
        }

        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: NS,
          order: 46,
          label: () => '壁纸 / Wallpaper',
        }, WallpaperSection))
      } catch (e) {
        console.warn('[tech-theme] failed to register settings section:', e)
      }
    }

    return {
      inject: ['slots', 'theme'],
      async apply(ctx) {
        if (typeof document === 'undefined') return
        appCtx = ctx
        currentConfig = await fetchConfig()

        // One-shot fix-up for configs saved by v1 (invisible wallpaper).
        const migration = migrateConfig(currentConfig)
        if (migration) await saveConfig(migration)
        applyAll()

        scheduleRotation()
        registerSection(ctx)

        // The theme service re-picks token values per scheme automatically, but
        // the wallpaper layer's scrim tint does not — re-tint on a scheme flip.
        // The emitted snapshot carries the incoming scheme, so there is no
        // dependency on presenter ordering.
        let scheme = isDarkScheme() ? 'dark' : 'light'
        const off = typeof ctx.on === 'function'
          ? ctx.on('theme/change', (snap) => {
            const next = (snap && snap.active && snap.active.colorScheme) || scheme
            if (next === scheme) return
            scheme = next
            applyWallpaper(currentConfig, appCtx, next)
          })
          : null
        if (typeof ctx.effect === 'function') {
          ctx.effect(() => () => {
            if (off) off()
            const host = document.getElementById(WALL_LAYER_ID)
            if (host) host.remove()
          })
        }
      },
    }
  },
})
