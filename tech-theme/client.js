/**
 * @local/tech-theme — Browser half.
 *
 * Theme definitions are registered with DSH's ThemeRuntime. The host remains
 * responsible for rendering tokens and the native light/dark appearance mode.
 * This plugin owns a small theme catalogue and a settings page for choosing it.
 */
window.__ModuleLoader__.load({
  id: '@local/tech-theme',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'tech-theme'
    const API = '/tech-theme/config'
    const STORAGE_KEY = 'dsh.tech-theme.active'
    const DEFAULT_THEME = 'deep-space-dark'

    const PALETTES = {
      'deep-space': {
        name: '深空蓝 / Deep Space',
        description: '冷色科技感，适合长时间工作',
        dark: {
          background: '#0b0f17', surface: '#111827', surface2: '#1b2839',
          accent: '#22d3ee', accent2: '#3b82f6', link: '#38bdf8',
          text: '#e6edf7', muted: '#9aa8bd', border: '#64748b',
        },
        light: {
          background: '#f3f6fb', surface: '#ffffff', surface2: '#eef2f8',
          accent: '#0891b2', accent2: '#2563eb', link: '#0369a1',
          text: '#0f1a2b', muted: '#46566e', border: '#94a3b8',
        },
      },
      'cyber-neon': {
        name: '赛博霓虹 / Cyber Neon',
        description: '高对比霓虹色与深色背景',
        dark: {
          background: '#0a0512', surface: '#150a24', surface2: '#22103a',
          accent: '#e879f9', accent2: '#22d3ee', link: '#67e8f9',
          text: '#f5e9ff', muted: '#c4b5fd', border: '#7c3aed',
        },
        light: {
          background: '#fbf7ff', surface: '#ffffff', surface2: '#f3e8ff',
          accent: '#a21caf', accent2: '#0891b2', link: '#7c3aed',
          text: '#2e1065', muted: '#6b21a8', border: '#c084fc',
        },
      },
      'aurora-violet': {
        name: '极光紫 / Aurora',
        description: '柔和紫色与翡翠绿的平衡',
        dark: {
          background: '#0c0a1f', surface: '#151233', surface2: '#1e1a44',
          accent: '#a78bfa', accent2: '#34d399', link: '#c4b5fd',
          text: '#eceafb', muted: '#b4addf', border: '#6d28d9',
        },
        light: {
          background: '#f7f6ff', surface: '#ffffff', surface2: '#ede9fe',
          accent: '#7c3aed', accent2: '#059669', link: '#6d28d9',
          text: '#1e1b4b', muted: '#5b4b88', border: '#a78bfa',
        },
      },
      emerald: {
        name: '翡翠绿 / Emerald',
        description: '低刺激自然绿色系',
        dark: {
          background: '#04120d', surface: '#0a1f16', surface2: '#0f2c20',
          accent: '#34d399', accent2: '#2dd4bf', link: '#5eead4',
          text: '#e8f5ef', muted: '#86c8b0', border: '#10b981',
        },
        light: {
          background: '#f2faf6', surface: '#ffffff', surface2: '#e6f4ec',
          accent: '#059669', accent2: '#0d9488', link: '#047857',
          text: '#052e1f', muted: '#28765a', border: '#34d399',
        },
      },
      graphite: {
        name: '石墨灰 / Graphite',
        description: '克制的中性色与清晰层级',
        dark: {
          background: '#0a0a0b', surface: '#141416', surface2: '#1d1d20',
          accent: '#e4e4e7', accent2: '#a1a1aa', link: '#d4d4d8',
          text: '#f4f4f5', muted: '#a1a1aa', border: '#52525b',
        },
        light: {
          background: '#fafafa', surface: '#ffffff', surface2: '#f4f4f5',
          accent: '#18181b', accent2: '#52525b', link: '#27272a',
          text: '#18181b', muted: '#52525b', border: '#a1a1aa',
        },
      },
      'sunset-pink': {
        name: '日落粉 / Sunset',
        description: '温暖粉橙色调',
        dark: {
          background: '#160710', surface: '#251018', surface2: '#341620',
          accent: '#f472b6', accent2: '#fb923c', link: '#f9a8d4',
          text: '#fdeef5', muted: '#d69ab8', border: '#db2777',
        },
        light: {
          background: '#fff5fa', surface: '#ffffff', surface2: '#fdeaf3',
          accent: '#db2777', accent2: '#ea580c', link: '#be185d',
          text: '#500724', muted: '#831843', border: '#f472b6',
        },
      },
    }

    function tokenSet(palette) {
      const p = palette
      const alpha = (hex, value) => {
        const n = hex.replace('#', '')
        const full = n.length === 3 ? n.split('').map((c) => c + c).join('') : n
        const r = parseInt(full.slice(0, 2), 16)
        const g = parseInt(full.slice(2, 4), 16)
        const b = parseInt(full.slice(4, 6), 16)
        return 'rgba(' + r + ', ' + g + ', ' + b + ', ' + value + ')'
      }
      return {
        '--dsw-alias-bg-base': p.background,
        '--dsw-alias-bg-layer-1': p.surface,
        '--dsw-alias-bg-layer-2': p.surface2,
        '--dsw-alias-bg-layer-3': p.surface2,
        '--dsw-alias-bg-overlay': p.surface,
        '--dsw-alias-bg-module-platform': p.background,
        '--dsw-alias-border-l1': alpha(p.border, 0.16),
        '--dsw-alias-border-l2': alpha(p.border, 0.24),
        '--dsw-alias-border-l3': alpha(p.border, 0.38),
        '--dsw-alias-border-l4': alpha(p.border, 0.52),
        '--dsw-alias-border-selected': p.accent,
        '--dsw-alias-brand-primary': p.accent,
        '--dsw-alias-brand-primary-new-colorprimary-new-color': p.accent,
        '--dsw-alias-brand-text': p.accent,
        '--dsw-alias-brand-primary-invert': p.background,
        '--dsw-alias-button-primary-hover': p.accent2,
        '--dsw-alias-button-contrast-fill': p.accent,
        '--dsw-alias-button-info-fill': p.link,
        '--dsw-alias-button-info-hover': p.accent2,
        '--dsw-alias-label-primary': p.text,
        '--dsw-alias-label-secondary': p.muted,
        '--dsw-alias-label-tertiary': p.muted,
        '--dsw-alias-label-on-color': p.background,
        '--dsw-alias-link': p.link,
        '--dsw-alias-icon-primary': p.text,
        '--dsw-alias-icon-secondary': p.muted,
        '--dsw-alias-control-fill': p.surface2,
        '--dsw-alias-control-border': alpha(p.border, 0.5),
        '--dsw-alias-state-success': '#22c55e',
        '--dsw-alias-state-warning': '#f59e0b',
        '--dsw-alias-state-error': '#ef4444',
      }
    }

    const definitions = []
    for (const [family, palette] of Object.entries(PALETTES)) {
      definitions.push({
        id: family + '-dark',
        colorScheme: 'dark',
        tokens: tokenSet(palette.dark),
      })
      definitions.push({
        id: family + '-light',
        colorScheme: 'light',
        tokens: tokenSet(palette.light),
      })
    }

    function readLocalSelection() {
      try {
        const value = window.localStorage.getItem(STORAGE_KEY)
        return typeof value === 'string' && definitions.some((item) => item.id === value)
          ? value
          : DEFAULT_THEME
      } catch {
        return DEFAULT_THEME
      }
    }

    function writeLocalSelection(id) {
      try { window.localStorage.setItem(STORAGE_KEY, id) } catch { /* storage may be unavailable */ }
    }

    async function loadSelection() {
      try {
        const response = await fetch(API, { headers: { accept: 'application/json' } })
        if (!response.ok) throw new Error('config unavailable')
        const value = await response.json()
        if (definitions.some((item) => item.id === value?.activeTheme)) return value.activeTheme
      } catch { /* local fallback keeps the client usable */ }
      return readLocalSelection()
    }

    async function persistSelection(id) {
      writeLocalSelection(id)
      try {
        const response = await fetch(API, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ activeTheme: id }),
        })
        if (!response.ok) throw new Error('Host rejected theme selection')
      } catch (error) {
        console.warn('[tech-theme] durable selection save failed; local fallback retained:', error)
      }
    }

    function ThemePicker({ theme, onSelect, busy }) {
      const language = (navigator.language || 'zh').toLowerCase()
      const english = language.startsWith('en')
      const activeId = theme
      return h('div', { className: 'tt-root' },
        h('div', { className: 'tt-intro' },
          h('div', { className: 'tt-heading' }, english ? 'Theme library' : '主题库'),
          h('div', { className: 'tt-subtitle' }, english
            ? 'Choose a native DSH theme. Appearance mode remains controlled by DSH.'
            : '选择一套原生 DSH 主题；浅色 / 深色外观由 DSH 主题运行时管理。')),
        ...Object.entries(PALETTES).map(([family, palette]) => {
          const darkId = family + '-dark'
          const lightId = family + '-light'
          const active = activeId === darkId || activeId === lightId
          const swatches = [palette.dark.background, palette.dark.surface, palette.dark.accent, palette.light.background, palette.light.accent]
          return h('section', { className: 'tt-card', key: family, 'data-active': active ? 'true' : 'false' },
            h('div', { className: 'tt-card-main' },
              h('div', { className: 'tt-card-title' }, palette.name),
              h('div', { className: 'tt-card-description' }, palette.description),
              h('div', { className: 'tt-swatches' },
                ...swatches.map((color, index) => h('span', { key: index, style: { background: color } }))),
              h('div', { className: 'tt-card-actions' },
                h('button', {
                  type: 'button', disabled: busy,
                  'aria-pressed': activeId === darkId,
                  onClick: () => onSelect(darkId),
                }, english ? 'Dark' : '深色'),
                h('button', {
                  type: 'button', disabled: busy,
                  'aria-pressed': activeId === lightId,
                  onClick: () => onSelect(lightId),
                }, english ? 'Light' : '浅色'),
                active ? h('span', { className: 'tt-active' }, english ? 'Active' : '正在使用') : null
              )
            )
          )
        }),
        h('div', { className: 'tt-footnote' }, (english
          ? 'Theme selection is stored by the Host and restored on startup. Wallpaper and decorative effects are intentionally separate.'
          : '主题选择由 Host 持久化并在启动时恢复。壁纸和装饰效果不属于主题核心，已从本插件中拆分。'))
      )
    }

    function registerPicker(ctx, state) {
      const react = React
      function Section() {
        const [active, setActive] = react.useState(state.active)
        const [busy, setBusy] = react.useState(false)
        react.useEffect(() => {
          const sync = () => setActive(state.active)
          state.listeners.add(sync)
          return () => state.listeners.delete(sync)
        }, [])
        const choose = async (id) => {
          if (busy || !definitions.some((item) => item.id === id)) return
          setBusy(true)
          try {
            await persistSelection(id)
            state.active = id
            ctx.theme.setTheme(id)
            for (const listener of state.listeners) listener()
          } finally {
            setBusy(false)
          }
        }
        return h(ThemePicker, { theme: active, onSelect: choose, busy })
      }

      ctx.slots.inject('settings.section', () => ctx.slots.register({
        name: 'settings.section',
        id: NS,
        order: 45,
        label: () => '主题 / Themes',
      }, Section))
    }

    const CSS = `
.tt-root{display:flex;flex-direction:column;gap:12px;padding:4px 0;color:var(--dsw-alias-label-primary)}
.tt-intro{display:flex;flex-direction:column;gap:4px;margin-bottom:2px}
.tt-heading{font-size:16px;font-weight:650}
.tt-subtitle,.tt-card-description,.tt-footnote{font-size:12px;color:var(--dsw-alias-label-secondary);line-height:1.55}
.tt-card{border:1px solid var(--dsw-alias-border-l2);border-radius:12px;padding:12px;background:var(--dsw-alias-bg-layer-1)}
.tt-card[data-active=true]{border-color:var(--dsw-alias-border-selected);box-shadow:0 0 0 1px var(--dsw-alias-border-selected)}
.tt-card-main{display:flex;flex-direction:column;gap:7px}
.tt-card-title{font-size:13px;font-weight:600}
.tt-swatches{display:flex;gap:6px}
.tt-swatches span{width:28px;height:20px;border-radius:6px;border:1px solid var(--dsw-alias-border-l2)}
.tt-card-actions{display:flex;align-items:center;gap:8px}
.tt-card-actions button{border:1px solid var(--dsw-alias-border-l2);border-radius:7px;padding:6px 12px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font-size:12px;cursor:pointer}
.tt-card-actions button[aria-pressed=true]{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-on-color)}
.tt-card-actions button:disabled{opacity:.55;cursor:wait}
.tt-active{font-size:11px;color:var(--dsw-alias-label-secondary);margin-left:auto}
.tt-footnote{padding:8px 2px}
`

    return {
      inject: ['slots', 'theme'],
      async apply(ctx) {
        const state = { active: DEFAULT_THEME, listeners: new Set() }
        const disposers = []
        let reconcileTimer = null

        for (const definition of definitions) {
          try {
            const dispose = ctx.theme.register(definition)
            if (typeof dispose === 'function') disposers.push(dispose)
          } catch (error) {
            console.warn('[tech-theme] theme registration failed:', definition.id, error)
          }
        }

        const style = document.createElement('style')
        style.id = 'dsh-tech-theme-settings'
        style.textContent = CSS
        document.head.appendChild(style)

        registerPicker(ctx, state)
        const selected = await loadSelection()
        state.active = selected
        try {
          ctx.theme.setTheme(selected)
        } catch (error) {
          console.warn('[tech-theme] could not activate saved theme; using default:', error)
          state.active = DEFAULT_THEME
          try { ctx.theme.setTheme(DEFAULT_THEME) } catch { /* host theme remains active */ }
        }
        for (const listener of state.listeners) listener()

        // The built-in ui-theme settings scope can finish hydrating after this
        // plugin starts and briefly adopt its persisted light/dark/system value.
        // Re-assert our separately persisted theme during that startup window.
        let reconcileAttempts = 0
        reconcileTimer = window.setInterval(() => {
          reconcileAttempts += 1
          let activeId = ''
          try { activeId = ctx.theme.getTheme()?.active?.id || '' } catch { /* older runtime */ }
          if (activeId === state.active || reconcileAttempts >= 30) {
            window.clearInterval(reconcileTimer)
            reconcileTimer = null
            return
          }
          try { ctx.theme.setTheme(state.active) } catch { /* registration/runtime may still be settling */ }
        }, 200)

        ctx.effect(() => () => {
          if (reconcileTimer !== null) window.clearInterval(reconcileTimer)
          for (const dispose of disposers.reverse()) {
            try { dispose() } catch { /* continue disposing remaining themes */ }
          }
          style.remove()
        }, 'tech-theme: runtime cleanup')
      },
    }
  },
})
