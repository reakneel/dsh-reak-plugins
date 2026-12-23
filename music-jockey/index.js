/**
 * Host half of the Music Jockey plugin (点歌板).
 *
 * The browser cannot call music-api.gdstudio.xyz directly (CORS), and the
 * upstream is rate limited (50 requests / 5 minutes), so this Host half owns
 * every upstream call: it fetches, caches, and serves same-origin JSON routes
 * that the 点歌板 panel consumes. The request queue (点歌队列) lives here and
 * is persisted under the profile directory, so it survives restarts.
 *
 * Upstream terms: study use only; credit GD音乐台 (music.gdstudio.xyz).
 */
import { Buffer } from 'node:buffer';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const DEFAULTS = {
  apiBase: 'https://music-api.gdstudio.xyz/api.php',
  searchCount: 20,
  defaultSource: 'netease',
  defaultBr: '999',
};

const SOURCES = ['netease', 'joox', 'bilibili'];
const BITS = ['128', '192', '320', '740', '999'];
const CSRF_HEADER = 'x-dsh-music-jockey';

/** Plugin-scoped singletons: one Host process loads this module once. */
const cache = new Map();
let settings = { ...DEFAULTS };
let state = { queue: [], current: -1 };
let stateFile = '';
let saveTimer = null;

// ------------------------------------------------------------------ plumbing

function sendJson(res, status, value) {
  const body = Buffer.from(JSON.stringify(value), 'utf8');
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': body.length,
    'cache-control': 'no-store',
  });
  res.end(body);
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  if (chunks.length === 0) return {};
  const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  return parsed && typeof parsed === 'object' ? parsed : {};
}

function num(value, fallback) {
  const n = Math.trunc(Number(value));
  return Number.isFinite(n) ? n : fallback;
}

function pick(values, value, fallback) {
  const v = String(value ?? '');
  return values.includes(v) ? v : fallback;
}

function normalizeTrack(raw) {
  if (raw === null || typeof raw !== 'object') return undefined;
  if (typeof raw.name !== 'string' || raw.id === undefined || raw.id === null) return undefined;
  const artist = Array.isArray(raw.artist)
    ? raw.artist.map((a) => String(a)).filter(Boolean)
    : typeof raw.artist === 'string'
      ? [raw.artist]
      : [];
  return {
    id: String(raw.id),
    name: raw.name,
    artist,
    album: typeof raw.album === 'string' ? raw.album : '',
    pic_id: raw.pic_id === undefined || raw.pic_id === null ? '' : String(raw.pic_id),
    lyric_id: raw.lyric_id === undefined || raw.lyric_id === null ? String(raw.id) : String(raw.lyric_id),
    source: pick(SOURCES, raw.source, settings.defaultSource),
  };
}

// ----------------------------------------------------------------- upstream

/** Upstream call with a TTL cache; cache hits never count against the rate limit. */
async function api(types, params, ttlMs, signal) {
  const merged = { types, ...params };
  const key = JSON.stringify(merged);
  const now = Date.now();
  const hit = cache.get(key);
  if (hit !== undefined && hit.expires > now) return hit.value;
  const url = `${settings.apiBase}?${new URLSearchParams(merged)}`;
  const res = await fetch(url, {
    signal,
    headers: { accept: 'application/json', 'user-agent': 'DeepSeek-Harness music-jockey/1.1' },
  });
  if (!res.ok) throw new Error(`GD Studio API HTTP ${res.status}`);
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('GD Studio API returned non-JSON data');
  }
  if (data !== null && typeof data === 'object' && !Array.isArray(data) && typeof data.error === 'string') {
    throw new Error(`GD Studio API: ${data.error}`);
  }
  cache.set(key, { value: data, expires: now + ttlMs });
  if (cache.size > 256) {
    for (const [k, entry] of cache) if (entry.expires <= now) cache.delete(k);
  }
  return data;
}

async function searchTracks(keyword, source, count, pages, signal) {
  const name = String(keyword ?? '').trim();
  if (name === '') throw new Error('keyword is required');
  const items = await api(
    'search',
    {
      source: pick(SOURCES, source, settings.defaultSource),
      name,
      count: Math.min(Math.max(num(count, settings.searchCount), 1), 50),
      pages: Math.min(Math.max(num(pages, 1), 1), 20),
    },
    5 * 60_000,
    signal,
  );
  return Array.isArray(items) ? items.map(normalizeTrack).filter(Boolean) : [];
}

async function trackUrl(source, id, br, signal) {
  if (id === undefined || id === null || String(id) === '') throw new Error('track id is required');
  const quality = pick(BITS, br, settings.defaultBr);
  const data = await api('url', { source: pick(SOURCES, source, settings.defaultSource), id: String(id), br: quality }, 10 * 60_000, signal);
  const url = data && typeof data.url === 'string' ? data.url : '';
  if (url === '') throw new Error('upstream returned no playable url');
  return { url, br: data.br ?? quality, size: data.size ?? 0 };
}

async function trackPic(source, id, signal) {
  if (!id) return { url: '' };
  const data = await api('pic', { source: pick(SOURCES, source, settings.defaultSource), id: String(id), size: '300' }, 60 * 60_000, signal);
  return { url: data && typeof data.url === 'string' ? data.url : '' };
}

async function trackLyric(source, id, signal) {
  if (!id) return { lyric: '', tlyric: '' };
  const data = await api('lyric', { source: pick(SOURCES, source, settings.defaultSource), id: String(id) }, 60 * 60_000, signal);
  return {
    lyric: data && typeof data.lyric === 'string' ? data.lyric : '',
    tlyric: data && typeof data.tlyric === 'string' ? data.tlyric : '',
  };
}

// -------------------------------------------------------------------- queue

function snapshot() {
  return { queue: state.queue.map((track) => ({ ...track })), current: state.current };
}

function clampIndex(value, length) {
  const index = Math.trunc(Number(value));
  if (!Number.isFinite(index) || index < 0 || index >= length) return -1;
  return index;
}

function enqueue(track) {
  const clean = normalizeTrack(track);
  if (clean === undefined) throw new Error('invalid track');
  const at = state.queue.findIndex((item) => item.source === clean.source && item.id === clean.id);
  if (at !== -1) return { snapshot: snapshot(), added: false, index: at };
  state.queue.push(clean);
  if (state.current === -1 && state.queue.length === 1) state.current = 0;
  save();
  return { snapshot: snapshot(), added: true, index: state.queue.length - 1 };
}

function removeAt(index) {
  const at = clampIndex(index, state.queue.length);
  if (at === -1) throw new Error('queue index out of range');
  const currentTrack = state.current >= 0 ? state.queue[state.current] : null;
  state.queue.splice(at, 1);
  if (currentTrack !== null && state.queue.includes(currentTrack)) state.current = state.queue.indexOf(currentTrack);
  else state.current = state.queue.length === 0 ? -1 : Math.min(at, state.queue.length - 1);
  save();
  return snapshot();
}

function moveTrack(index, to) {
  const from = clampIndex(index, state.queue.length);
  const target = clampIndex(to, state.queue.length);
  if (from === -1 || target === -1) throw new Error('queue index out of range');
  if (from === target) return snapshot();
  const currentTrack = state.current >= 0 ? state.queue[state.current] : null;
  const [item] = state.queue.splice(from, 1);
  state.queue.splice(target, 0, item);
  if (currentTrack !== null) state.current = state.queue.indexOf(currentTrack);
  save();
  return snapshot();
}

function playAt(index) {
  const at = clampIndex(index, state.queue.length);
  state.current = at;
  save();
  return snapshot();
}

function playNext() {
  if (state.queue.length === 0) return snapshot();
  state.current = Math.min(state.current + 1, state.queue.length - 1);
  save();
  return snapshot();
}

function clearQueue() {
  state = { queue: [], current: -1 };
  save();
  return snapshot();
}

function loadState() {
  try {
    const data = JSON.parse(readFileSync(stateFile, 'utf8'));
    if (data !== null && typeof data === 'object' && Array.isArray(data.queue)) {
      state = { queue: data.queue.map(normalizeTrack).filter(Boolean), current: num(data.current, -1) };
      if (state.current >= state.queue.length) state.current = state.queue.length === 0 ? -1 : state.queue.length - 1;
    }
  } catch {
    // first run or corrupt file: start with an empty board
  }
}

function flush() {
  if (saveTimer !== null) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  try {
    mkdirSync(join(stateFile, '..'), { recursive: true });
    writeFileSync(stateFile, JSON.stringify(state, null, 2));
  } catch {
    // persistence is best effort; the in-memory queue still works
  }
}

function save() {
  if (saveTimer !== null) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    flush();
  }, 500);
}

// -------------------------------------------------------------------- routes

/** Download provider audio on the Host side so browser CORS does not block offline caching. */
async function downloadTrackAudio(source, id, br, res) {
  const resolved = await trackUrl(source, id, br);
  const upstream = await fetch(resolved.url, {
    headers: { accept: 'audio/*,application/octet-stream;q=0.9,*/*;q=0.5', 'user-agent': 'DeepSeek-Harness music-jockey/1.1' },
  });
  if (!upstream.ok) throw new Error(`Audio provider HTTP ${upstream.status}`);
  const contentType = upstream.headers.get('content-type') || 'audio/mpeg';
  if (/text\/html|application\/json/i.test(contentType)) throw new Error('Audio provider returned a non-audio response');
  const maxBytes = 128 * 1024 * 1024;
  const declaredLength = Number(upstream.headers.get('content-length') || 0);
  if (declaredLength > maxBytes) {
    await upstream.body?.cancel().catch(() => {});
    sendJson(res, 413, { error: 'Audio file exceeds the 128 MiB offline-cache limit' });
    return;
  }
  if (!upstream.body) throw new Error('Audio provider returned an empty response');
  const chunks = [];
  let total = 0;
  for await (const chunk of upstream.body) {
    const part = Buffer.from(chunk);
    total += part.length;
    if (total > maxBytes) {
      if (upstream.body) await upstream.body.cancel().catch(() => {});
      sendJson(res, 413, { error: 'Audio file exceeds the 128 MiB offline-cache limit' });
      return;
    }
    chunks.push(part);
  }
  if (total === 0) throw new Error('Audio provider returned an empty audio file');
  const body = Buffer.concat(chunks, total);
  res.writeHead(200, {
    'content-type': contentType,
    'content-length': body.length,
    'cache-control': 'no-store',
    'x-music-quality': String(resolved.br || br || ''),
  });
  res.end(body);
}

/** GET endpoints: plain reads. POST endpoints: queue mutations with a CSRF guard. */
const READS = {
  '/music-jockey/state': async (req, res) => sendJson(res, 200, snapshot()),
  '/music-jockey/search': async (req, res, query) => {
    const items = await searchTracks(query.get('name'), query.get('source'), query.get('count'), query.get('pages'));
    sendJson(res, 200, { items });
  },
  '/music-jockey/url': async (req, res, query) => sendJson(res, 200, await trackUrl(query.get('source'), query.get('id'), query.get('br'))),
  '/music-jockey/audio': async (req, res, query) => downloadTrackAudio(query.get('source'), query.get('id'), query.get('br'), res),
  '/music-jockey/pic': async (req, res, query) => sendJson(res, 200, await trackPic(query.get('source'), query.get('id'))),
  '/music-jockey/lyric': async (req, res, query) => sendJson(res, 200, await trackLyric(query.get('source'), query.get('id'))),
};

const WRITES = {
  '/music-jockey/queue/add': async (req, res) => sendJson(res, 200, enqueue((await readBody(req)).track)),
  '/music-jockey/queue/remove': async (req, res) => sendJson(res, 200, removeAt((await readBody(req)).index)),
  '/music-jockey/queue/move': async (req, res) => {
    const body = await readBody(req);
    sendJson(res, 200, moveTrack(body.index, body.to));
  },
  '/music-jockey/queue/play': async (req, res) => sendJson(res, 200, playAt((await readBody(req)).index)),
  '/music-jockey/queue/next': async (req, res) => sendJson(res, 200, playNext()),
  '/music-jockey/queue/clear': async (req, res) => sendJson(res, 200, clearQueue()),
};

/**
 * Where the queue is persisted. The Host process launched by the desktop app
 * does not inherit the shell-only DSH_PROFILE_DIR, so fall back to the stable
 * ~/.dsh/profiles/<name> location instead of a temp directory.
 */
function stateDirectory() {
  const fromEnv = process.env.DSH_PROFILE_DIR;
  if (typeof fromEnv === 'string' && fromEnv.trim() !== '') return fromEnv.trim();
  const profile = process.env.DSH_PROFILE;
  return join(homedir(), '.dsh', 'profiles', typeof profile === 'string' && profile.trim() !== '' ? profile.trim() : 'desktop');
}

export const inject = ['webServer'];

export function apply(ctx, config) {
  settings = { ...DEFAULTS, ...(config && typeof config === 'object' ? config : {}) };
  stateFile = join(stateDirectory(), 'music-jockey-state.json');
  loadState();

  const register = (path, handler, label) =>
    ctx.effect(
      () =>
        ctx.webServer.register({
          kind: 'exact',
          path,
          handler: async (req, res) => {
            try {
              await handler(req, res);
            } catch (error) {
              const message = error instanceof Error ? error.message : String(error);
              ctx.logger.warn(`music-jockey: ${path} failed: ${message}`);
              sendJson(res, 502, { error: message });
            }
          },
        }),
      label,
    );

  for (const [path, handler] of Object.entries(READS)) {
    register(
      path,
      async (req, res) => {
        if (req.method !== 'GET') {
          sendJson(res, 405, { error: 'GET only' });
          return;
        }
        const query = new URL(req.url ?? '/', 'http://localhost').searchParams;
        await handler(req, res, query);
      },
      `music-jockey: ${path}`,
    );
  }

  for (const [path, handler] of Object.entries(WRITES)) {
    register(
      path,
      async (req, res) => {
        if (req.method !== 'POST') {
          sendJson(res, 405, { error: 'POST only' });
          return;
        }
        // custom header: cross-site form posts cannot set it, so this blocks CSRF
        if (req.headers[CSRF_HEADER] !== '1') {
          sendJson(res, 403, { error: 'missing client header' });
          return;
        }
        await handler(req, res);
      },
      `music-jockey: ${path}`,
    );
  }

  ctx.effect(() => flush, 'music-jockey: state flush on unload');
  return;
}
