/**
 * @local/tech-theme — Host half (Node).
 *
 * Upgraded to a theme + wallpaper engine that surfaces in the DSH desktop
 * client's Settings → Wallpaper page (registered by the Client half via the
 * `settings.section` slot).
 *
 * Responsibilities:
 *   1. Persist every user choice (active preset, image-derived theme, wallpaper
 *      image bytes, opacity/blur/scrim, decoration, rotation) through
 *      `ctx.settings` → `$DSH_HOME/settings.yaml` under the `tech-theme` section.
 *      This is the *authoritative* store and is the only thing that survives
 *      the DSH Desktop's per-launch random loopback port (localStorage loses
 *      memory when the origin changes every boot).
 *   2. Expose a small same-origin `webServer` route (`/tech-theme/*`) so the
 *      browser half can read/write that store and ask for AI image analysis.
 *   3. Optionally analyze an image's aesthetic with a vision model via
 *      `ctx.llm.stream()`; when no vision model exists, the Client falls back
 *      to local Canvas color sampling.
 *
 * Everything degrades gracefully: no settings service / web server / LLM → the
 * Client still works with in-memory + localStorage fallbacks.
 */

import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { join } from 'node:path'

export const name = 'tech-theme'
export const inject = ['settings', 'webServer', 'loader']

const NS = 'tech-theme'

/**
 * The plugin is loaded from a folder outside the harness profile, so a bare
 * `import('@deepseek-ai/schemastery')` resolves against THIS directory's
 * node_modules chain and fails (ERR_MODULE_NOT_FOUND) — which silently left
 * `ctx.settings` unregistered and every write in memory only (config lost on
 * restart, `scope.get()` unvalidated). Resolve it from several anchors that do
 * sit inside the harness installation.
 */
let schemaLib = null
let schemaLibError = ''

async function loadSchemaLib(ctx) {
  if (schemaLib) return schemaLib
  const errors = []
  const attempts = []
  if (ctx && ctx.loader && typeof ctx.loader.import === 'function') {
    attempts.push(['loader.import', () => ctx.loader.import('@deepseek-ai/schemastery')])
  }
  const home = process.env.DSH_HOME && process.env.DSH_HOME.trim()
    ? process.env.DSH_HOME
    : join(homedir(), '.dsh')
  for (const anchor of [
    join(home, 'profiles', 'desktop', 'index.js'),
    join(home, 'profiles', 'web', 'index.js'),
    join(home, 'profiles', 'node_modules', 'index.js'),
    join(process.cwd(), 'index.js'),
  ]) {
    attempts.push([`require@${anchor}`, () => createRequire(anchor)('@deepseek-ai/schemastery')])
  }
  for (const [label, attempt] of attempts) {
    try {
      const mod = await attempt()
      const z = (mod && mod.default) ? mod.default : mod
      if (typeof z === 'function' && typeof z.object === 'function') {
        schemaLib = z
        return z
      }
      errors.push(`${label}: no z.object export`)
    } catch (e) {
      errors.push(`${label}: ${String((e && e.message) || e).split('\n')[0]}`)
    }
  }
  schemaLibError = errors.join(' | ')
  throw new Error(schemaLibError)
}

/** Schema-validated defaults. Merged over these at read time. */
const DEFAULTS = {
  // bump when a stored config needs a client-side fix-up (see client migrateConfig)
  configVersion: 1,
  // theme selection
  theme: 'deep-space', // preset id, or 'image'
  rotate: false, // auto-rotate presets
  rotateMinutes: 30,
  // decoration (over the theme, or as wallpaper ambience)
  decoration: 'aurora-grid', // 'aurora-grid' | 'particles' | 'waves' | 'minimal' | 'none'
  intensity: 1, // 0.25 .. 2
  // image-derived theme (serialized palette object → stored as JSON string)
  imageTheme: '',
  // typography: 'system' leaves the shell stack untouched
  fontFamily: 'system', // system | sans | serif | mono | rounded
  // wallpaper (real background image)
  wallpaperEnabled: false,
  wallpaperData: '', // data URL (base64) of the wallpaper image
  wallpaperOpacity: 0.88, // 0 .. 1 image strength (element opacity)
  wallpaperBlur: 0, // px blur applied to the wallpaper image
  wallpaperScrim: 0.24, // 0 .. 1 tint layer over the image for text legibility
  wallpaperFit: 'cover', // cover | contain | tile | center
  surfaceOpacity: 0.7, // 0 .. 1 base/sidebar surface alpha when wallpaper is on
}

export function apply(ctx) {
  let scope = null
  let pending = null
  let memConfig = { ...DEFAULTS }

  async function ensureScope() {
    if (scope) return scope
    if (pending) return pending
    // Guard against the eager call racing the first HTTP request: a second
    // `register()` for the same namespace throws.
    pending = (async () => {
      try {
        const z = await loadSchemaLib(ctx)
        scope = ctx.settings.register(NS, z.object({
          configVersion: z.number().step(1).min(1).default(DEFAULTS.configVersion),
          theme: z.string().default(DEFAULTS.theme),
          rotate: z.boolean().default(DEFAULTS.rotate),
          rotateMinutes: z.number().step(1).min(5).default(DEFAULTS.rotateMinutes),
          decoration: z.string().default(DEFAULTS.decoration),
          intensity: z.number().min(0.25).max(2).default(DEFAULTS.intensity),
          imageTheme: z.string().default(''),
          fontFamily: z.string().default(DEFAULTS.fontFamily),
          wallpaperEnabled: z.boolean().default(DEFAULTS.wallpaperEnabled),
          wallpaperData: z.string().default(''),
          wallpaperOpacity: z.number().min(0).max(1).default(DEFAULTS.wallpaperOpacity),
          wallpaperBlur: z.number().min(0).max(80).default(DEFAULTS.wallpaperBlur),
          wallpaperScrim: z.number().min(0).max(1).default(DEFAULTS.wallpaperScrim),
          wallpaperFit: z.string().default(DEFAULTS.wallpaperFit),
          surfaceOpacity: z.number().min(0).max(1).default(DEFAULTS.surfaceOpacity),
        }))
      } catch (e) {
        console.log('[tech-theme] settings store unavailable — config stays in memory and will not survive a restart:', String((e && e.message) || e))
      } finally {
        pending = null
      }
      return scope
    })()
    return pending
  }

  function readConfig() {
    if (scope) {
      try {
        const v = scope.get()
        if (v && typeof v === 'object') {
          const out = { ...DEFAULTS, ...v }
          if (out.imageTheme) {
            try { out.imageTheme = JSON.parse(out.imageTheme) } catch { out.imageTheme = null }
          } else {
            out.imageTheme = null
          }
          return out
        }
      } catch (e) {
        console.log('[tech-theme] settings read failed:', String(e?.message || e))
      }
    }
    return { ...memConfig }
  }

  async function writeConfig(patch) {
    if (scope) {
      // `update()` merges a partial patch, so send only what changed: a slider
      // drag must not re-serialize a multi-megabyte wallpaper data URL.
      const persisted = { ...patch }
      // The schema stores the derived palette as a JSON string; a null (preset
      // selected) must become '' or the schema write is rejected.
      if ('imageTheme' in persisted) {
        if (persisted.imageTheme && typeof persisted.imageTheme !== 'string') {
          persisted.imageTheme = JSON.stringify(persisted.imageTheme)
        } else if (!persisted.imageTheme) {
          persisted.imageTheme = ''
        }
      }
      try { await scope.update(persisted) } catch (e) {
        console.log('[tech-theme] settings write failed:', String(e?.message || e))
      }
    } else {
      Object.assign(memConfig, patch)
    }
    return readConfig()
  }

  const sendJson = (res, data, status = 200) => {
    const body = JSON.stringify(data)
    res.writeHead(status, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    })
    res.end(body)
  }

  // ---- HTTP routes --------------------------------------------------------
  ctx.webServer.register({
    kind: 'prefix',
    path: '/tech-theme',
    handler: async (req, res) => {
      const url = new URL(req.url, 'http://localhost')
      const path = url.pathname

      if (path === '/tech-theme/config' && req.method === 'GET') {
        await ensureScope()
        return sendJson(res, readConfig())
      }

      if (path === '/tech-theme/config' && req.method === 'POST') {
        await ensureScope()
        let patch = {}
        try {
          const chunks = []
          for await (const c of req) chunks.push(c)
          patch = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
        } catch { /* ignore malformed body */ }
        const saved = await writeConfig(patch)
        return sendJson(res, { ok: true, config: saved })
      }

      if (path === '/tech-theme/analyze-image' && req.method === 'POST') {
        return analyzeImage(ctx, req, res, sendJson)
      }

      // Why a write does not survive a restart: `durable: false` means the
      // schema/namespace registration failed and the config lives in memory.
      if (path === '/tech-theme/store-health' && req.method === 'GET') {
        await ensureScope()
        return sendJson(res, {
          durable: !!scope,
          schemaLib: !!schemaLib,
          error: scope ? '' : schemaLibError,
        })
      }

      sendJson(res, { error: 'not found' }, 404)
    },
  })

  // Register the namespace eagerly so a failure lands in the boot log instead
  // of surfacing on the first settings write.
  ensureScope().catch(() => {})
}

/**
 * Ask a host-configured vision model to *understand* an image's aesthetic and
 * return a coordinated theme (not a naive color average). Falls back gracefully
 * when no vision-capable model is configured.
 */
async function analyzeImage(ctx, req, res, sendJson) {
  let payload = {}
  try {
    const chunks = []
    for await (const c of req) chunks.push(c)
    payload = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
  } catch { /* ignore */ }

  const image = payload.image
  if (!image || typeof image !== 'string' || !image.startsWith('data:image/')) {
    return sendJson(res, { ok: false, error: 'missing or invalid image payload' }, 400)
  }

  let modelInfo = null
  try {
    if (typeof ctx.llm?.resolveModelInfo === 'function') {
      modelInfo = ctx.llm.resolveModelInfo('default')
      if (modelInfo && !(modelInfo.input?.includes?.('image'))) modelInfo = null
    }
  } catch { modelInfo = null }

  if (!modelInfo || typeof ctx.llm?.stream !== 'function') {
    return sendJson(res, { ok: false, error: 'no vision-capable model available' }, 422)
  }

  const prompt = `You are a visual design assistant. Analyze the attached image's overall aesthetic and return a STRICT JSON object (no markdown, no prose) describing a cohesive UI theme inspired by it. Use this exact shape:

{
  "name": "short theme name",
  "vibe": "one-line description of the aesthetic mood",
  "dark": {
    "background": "#hex", "surface": "#hex", "surface2": "#hex",
    "accent": "#hex", "accent2": "#hex", "link": "#hex",
    "text": "#hex", "textDim": "#hex", "border": "#hex",
    "success": "#hex", "warning": "#hex", "error": "#hex"
  },
  "light": {
    "background": "#hex", "surface": "#hex", "surface2": "#hex",
    "accent": "#hex", "accent2": "#hex", "link": "#hex",
    "text": "#hex", "textDim": "#hex", "border": "#hex",
    "success": "#hex", "warning": "#hex", "error": "#hex"
  },
  "pattern": "aurora-grid" | "particles" | "waves" | "minimal",
  "motion": "slow" | "medium" | "subtle"
}

Choose colors harmonious with the image (not a literal average). Ensure dark and light variants each have readable text contrast, and the accent pops against the background. Return ONLY the JSON.`

  try {
    const messages = [{
      role: 'user',
      content: [
        { type: 'text', text: prompt },
        { type: 'image_url', image_url: { url: image } },
      ],
    }]

    let text = ''
    await ctx.llm.stream(messages, {
      model: modelInfo,
      onText: (chunk) => { text += chunk },
    })

    const start = text.indexOf('{')
    const end = text.lastIndexOf('}')
    if (start === -1 || end === -1 || end <= start) {
      return sendJson(res, { ok: false, error: 'model did not return JSON' }, 422)
    }
    const parsed = JSON.parse(text.slice(start, end + 1))
    if (!parsed.dark || !parsed.light || !parsed.dark.accent) {
      return sendJson(res, { ok: false, error: 'incomplete theme from model' }, 422)
    }
    return sendJson(res, { ok: true, theme: parsed })
  } catch (e) {
    return sendJson(res, { ok: false, error: String(e?.message || e) }, 502)
  }
}
