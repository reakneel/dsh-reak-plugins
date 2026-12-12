/**
 * @local/tech-theme — Host half.
 *
 * Owns only the durable selection record. Theme definitions and rendering live
 * in the browser ThemeRuntime; the Host does not implement a second theme
 * engine, inject CSS, or manage wallpaper assets.
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

export const name = '@local/tech-theme'
export const inject = ['webServer']

const DEFAULT_CONFIG = Object.freeze({
  version: 1,
  activeTheme: 'deep-space-dark',
})

const THEME_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*-(?:light|dark)$/

function profileDirectory() {
  const explicit = process.env.DSH_PROFILE_DIR
  if (typeof explicit === 'string' && explicit.trim()) return explicit.trim()

  const profile = typeof process.env.DSH_PROFILE === 'string' && process.env.DSH_PROFILE.trim()
    ? process.env.DSH_PROFILE.trim()
    : 'desktop'
  const home = typeof process.env.DSH_HOME === 'string' && process.env.DSH_HOME.trim()
    ? process.env.DSH_HOME.trim()
    : join(homedir(), '.dsh')
  return join(home, 'profiles', profile)
}

const configPath = () => join(profileDirectory(), 'tech-theme.json')

function sendJson(res, status, value) {
  const body = JSON.stringify(value)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
  })
  res.end(body)
}

async function readConfig() {
  try {
    const parsed = JSON.parse(await readFile(configPath(), 'utf8'))
    const activeTheme = typeof parsed?.activeTheme === 'string' && THEME_ID.test(parsed.activeTheme)
      ? parsed.activeTheme
      : DEFAULT_CONFIG.activeTheme
    return { ...DEFAULT_CONFIG, activeTheme }
  } catch {
    return { ...DEFAULT_CONFIG }
  }
}

async function writeConfig(activeTheme) {
  const file = configPath()
  const temp = file + '.tmp'
  await mkdir(dirname(file), { recursive: true })
  await writeFile(temp, JSON.stringify({ version: 1, activeTheme }, null, 2) + '\n', 'utf8')
  await rename(temp, file)
  return { version: 1, activeTheme }
}

async function readBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 16 * 1024) throw new Error('request body too large')
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
}

export function apply(ctx) {
  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: '/tech-theme',
    handler: async (req, res) => {
      const path = new URL(req.url || '/', 'http://localhost').pathname

      if (path !== '/tech-theme/config') {
        return sendJson(res, 404, { error: 'not found' })
      }

      if (req.method === 'GET') {
        return sendJson(res, 200, await readConfig())
      }

      if (req.method !== 'POST') {
        res.setHeader('allow', 'GET, POST')
        return sendJson(res, 405, { error: 'method not allowed' })
      }

      try {
        const body = await readBody(req)
        const activeTheme = body?.activeTheme
        if (typeof activeTheme !== 'string' || !THEME_ID.test(activeTheme)) {
          return sendJson(res, 400, { error: 'invalid theme id' })
        }
        return sendJson(res, 200, { ok: true, config: await writeConfig(activeTheme) })
      } catch (error) {
        const status = error?.message === 'request body too large' ? 413 : 400
        return sendJson(res, status, { error: error?.message || 'invalid request' })
      }
    },
  }), 'tech-theme: config route')
}
