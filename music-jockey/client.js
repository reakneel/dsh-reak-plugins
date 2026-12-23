/**
 * @local/music-jockey — Client half.
 *
 * 点歌板：侧边栏 panel 图标 + `main` 键控全局面板。
 * 播放器是页面级单例（模块级 Audio 元素 + 队列轮询 + 自动切歌），不随面板
 * 卸载而停止：切换到其他页面时音乐继续播放，回到点歌板时状态原样恢复。
 * 数据经同源 /music-jockey/ 路由取自 Host。
 *
 * 1.1 修复：播放器单例升级为 window 级并复用同一音频元素，杜绝重复实例；
 * 音频元素记录当前装载曲目，取链请求按曲目+音质去重，清空/移除当前曲目时
 * 立即停播并清空 src —— 修复同一点歌出现后台播放、点击播放后旧音频重复
 * 播出的问题。歌词：兼容增强型 LRC/卡拉OK时间戳、[offset] 校正、带小时
 * 时间戳，译文按时间就近匹配，原文/译文分行排版并适配中英等多语混排。
 */
window.__ModuleLoader__.load({
  id: '@local/music-jockey',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useState, useEffect, useRef, useMemo, useCallback, useSyncExternalStore } = React;

    const NS = 'music-jockey';
    const API = '/music-jockey/';

    const zh = {
      'panel.label': '点歌板',
      'nav.discover': '发现',
      'nav.play': '播放',
      'nav.library': '音乐库',
      'nav.queue': '播放队列',
      'nav.settings': '设置',
      'library.saved': '已收藏歌曲',
      'library.empty': '音乐库还是空的，先从搜索结果保存歌曲吧。',
      'title': '点歌板',
      'subtitle': 'GD 音乐台 · 仅供学习',
      'search.placeholder': '搜索歌曲、歌手或专辑…',
      'search.button': '搜索',
      'search.results': '搜索结果',
      'search.empty': '输入关键词，点一首歌吧',
      'search.none': '没有找到相关歌曲',
      'search.loading': '搜索中…',
      'result.add': '点歌',
      'result.queued': '已在队列',
      'queue.title': '点歌队列',
      'queue.empty': '队列是空的，去点一首吧',
      'queue.clear': '清空',
      'queue.up': '上移',
      'queue.down': '下移',
      'queue.remove': '移除',
      'queue.now': '正在播放',
      'player.prev': '上一首',
      'player.play': '播放',
      'player.pause': '暂停',
      'player.next': '下一首',
      'player.lyric': '歌词',
      'player.volume': '音量',
      'player.noTrack': '还没有播放的歌曲',
      'player.loading': '正在获取播放链接…',
      'player.failed': '播放失败',
      'player.retry': '重试',
      'player.background': '后台播放中，切回点歌板继续操作',
      'lyric.none': '暂无歌词',
      'notice.network': '网络或服务错误',
      'details.title': '歌曲详情',
      'details.trackInfo': '歌曲信息',
      'details.audio': '音频信息',
      'details.album': '专辑',
      'details.source': '音源',
      'details.requestedQuality': '请求音质',
      'details.resolvedQuality': '音源返回音质档位',
      'details.size': '音源报告大小',
      'details.codec': '编码格式',
      'details.sampleRate': '采样率',
      'details.bitDepth': '位深',
      'details.notProvided': '音源未提供',
      'details.note': '选择的音质是发送给音源的请求。只有音源提供可验证元数据时，才会显示实际编码格式、采样率和位深。',
      'attribution': '数据来源：GD音乐台 (music.gdstudio.xyz)，仅限学习使用',
    };
    const en = {
      'panel.label': 'Music Jockey',
      'nav.discover': 'Discover',
      'nav.play': 'Listen',
      'nav.library': 'Your Library',
      'nav.queue': 'Play Queue',
      'nav.settings': 'Settings',
      'library.saved': 'Saved tracks',
      'library.empty': 'Your library is empty. Save a track from search to keep it here.',
      'title': 'Music Jockey',
      'subtitle': 'GD Studio music · study use only',
      'search.placeholder': 'Search songs, artists or albums…',
      'search.button': 'Search',
      'search.results': 'Results',
      'search.empty': 'Type a keyword to request a song',
      'search.none': 'No songs matched',
      'search.loading': 'Searching…',
      'result.add': 'Request',
      'result.queued': 'In queue',
      'queue.title': 'Request queue',
      'queue.empty': 'Queue is empty — request a song',
      'queue.clear': 'Clear',
      'queue.up': 'Move up',
      'queue.down': 'Move down',
      'queue.remove': 'Remove',
      'queue.now': 'Now playing',
      'player.prev': 'Previous',
      'player.play': 'Play',
      'player.pause': 'Pause',
      'player.next': 'Next',
      'player.lyric': 'Lyrics',
      'player.volume': 'Volume',
      'player.noTrack': 'Nothing is playing',
      'player.loading': 'Resolving playback URL…',
      'player.failed': 'Playback failed',
      'player.retry': 'Retry',
      'player.background': 'Playing in background — return to the board to control it',
      'lyric.none': 'No lyrics',
      'notice.network': 'Network or service error',
      'details.title': 'Track details',
      'details.trackInfo': 'Track information',
      'details.audio': 'Audio delivery',
      'details.album': 'Album',
      'details.source': 'Music source',
      'details.requestedQuality': 'Requested quality',
      'details.resolvedQuality': 'Source-reported tier',
      'details.size': 'Source-reported size',
      'details.codec': 'Codec / format',
      'details.sampleRate': 'Sample rate',
      'details.bitDepth': 'Bit depth',
      'details.notProvided': 'Not supplied by source',
      'details.note': 'The selected quality is a request sent to the music source. Actual codec, sample rate and bit depth are shown only when the source provides verifiable metadata.',
      'attribution': 'Source: GD Studio music (music.gdstudio.xyz), study use only',
    };

    const SOURCES = [
      { id: 'netease', label: '网易云' },
      { id: 'joox', label: 'JOOX' },
      { id: 'bilibili', label: 'B站' },
    ];
    const paletteCache = new Map();

    const BRS = [
      { id: '128', label: '128k' },
      { id: '192', label: '192k' },
      { id: '320', label: '320k' },
      { id: '740', label: 'Hi-Res 16bit' },
      { id: '999', label: 'Hi-Res 24bit' },
    ];

    // ------------------------------------------------------------------ util

    async function api(path, body) {
      const res = await fetch(API + path, body === undefined ? undefined : {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-dsh-music-jockey': '1' },
        body: JSON.stringify(body),
      });
      let data = null;
      try {
        data = await res.json();
      } catch { /* fall through */ }
      const failed = !res.ok || (data !== null && typeof data === 'object' && !Array.isArray(data) && typeof data.error === 'string');
      if (failed) throw new Error((data && data.error) || `HTTP ${res.status}`);
      return data;
    }

    function fmtTime(seconds) {
      const s = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
      return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    }

    function trackKey(track) {
      return track ? `${track.source}:${track.id}` : '';
    }

    // IndexedDB-backed personal library. The browser stores metadata and audio blobs
    // locally so a saved track can be reused after a DSH reload.
    const LIBRARY_DB = 'music-jockey-library';
    let libraryDbPromise = null;
    function openLibraryDb() {
      if (libraryDbPromise) return libraryDbPromise;
      libraryDbPromise = new Promise((resolve, reject) => {
        const request = indexedDB.open(LIBRARY_DB, 1);
        request.onupgradeneeded = () => {
          const db = request.result;
          for (const [name, keyPath] of [['tracks','key'],['audio','key'],['playlists','id'],['history','playedAt']]) {
            if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath });
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error('IndexedDB unavailable'));
      });
      return libraryDbPromise;
    }
    async function libraryRequest(store, mode, action) {
      const db = await openLibraryDb();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(store, mode);
        const request = action(tx.objectStore(store));
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error('Library operation failed'));
        tx.onabort = () => reject(tx.error || new Error('Library transaction aborted'));
      });
    }
    async function librarySaveTrack(track, extra = {}) {
      const key = trackKey(track);
      if (!key) return;
      const old = await libraryRequest('tracks', 'readonly', (store) => store.get(key));
      await libraryRequest('tracks', 'readwrite', (store) => store.put({ ...(old || {}), ...track, ...extra, key, savedAt: old?.savedAt || Date.now(), updatedAt: Date.now() }));
    }
    async function libraryGetTrack(key) {
      return libraryRequest('tracks', 'readonly', (store) => store.get(key));
    }
    async function libraryGetAudio(key) {
      const item = await libraryRequest('audio', 'readonly', (store) => store.get(key));
      return item?.blob instanceof Blob ? item.blob : null;
    }
    async function libraryPutAudio(track, blob, quality) {
      const key = trackKey(track);
      if (!key || !(blob instanceof Blob) || blob.size === 0) return false;
      await libraryRequest('audio', 'readwrite', (store) => store.put({ key, blob, mime: blob.type || 'audio/mpeg', size: blob.size, quality: String(quality || ''), cachedAt: Date.now() }));
      await librarySaveTrack(track, { cachedAudio: true, cachedBytes: blob.size });
      return true;
    }
    async function libraryRecordPlay(track) {
      if (!track) return;
      await libraryRequest('history', 'readwrite', (store) => store.put({ playedAt: Date.now(), key: trackKey(track), name: track.name, artist: track.artist, album: track.album, source: track.source }));
    }
    async function libraryList() {
      const [tracks, audio] = await Promise.all([
        libraryRequest('tracks', 'readonly', (store) => store.getAll()),
        libraryRequest('audio', 'readonly', (store) => store.getAll()),
      ]);
      const cached = new Map(audio.map((item) => [item.key, item]));
      return tracks.map((track) => ({ ...track, cachedAudio: cached.has(track.key), cachedBytes: cached.get(track.key)?.size || 0 }));
    }
    async function libraryDeleteTrack(key) {
      await libraryRequest('audio', 'readwrite', (store) => store.delete(key));
      await libraryRequest('tracks', 'readwrite', (store) => store.delete(key));
    }
    async function libraryGetPlaylists() {
      return libraryRequest('playlists', 'readonly', (store) => store.getAll());
    }
    async function libraryCreatePlaylist(name) {
      const title = String(name || '').trim();
      if (!title) throw new Error('Playlist name is required');
      const playlist = { id: 'playlist-' + Date.now() + '-' + Math.random().toString(36).slice(2), name: title, trackKeys: [], createdAt: Date.now(), updatedAt: Date.now() };
      await libraryRequest('playlists', 'readwrite', (store) => store.add(playlist));
      return playlist;
    }
    async function libraryAddToPlaylist(id, key) {
      const playlist = await libraryRequest('playlists', 'readonly', (store) => store.get(id));
      if (!playlist) throw new Error('Playlist not found');
      const trackKeys = Array.isArray(playlist.trackKeys) ? playlist.trackKeys : [];
      if (!trackKeys.includes(key)) trackKeys.push(key);
      await libraryRequest('playlists', 'readwrite', (store) => store.put({ ...playlist, trackKeys, updatedAt: Date.now() }));
    }
    async function libraryDeletePlaylist(id) {
      await libraryRequest('playlists', 'readwrite', (store) => store.delete(id));
    }


    const LRC_STAMP = /\[(?:(\d{1,3}):)?(\d{1,2}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
    const KARAOKE_STAMP = /<\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?>/g;
    function parseEnhancedWords(raw, offsetMs = 0) {
      return [...String(raw || '').matchAll(/<(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?>([^<]*)/g)]
        .map((m) => ({
          time: Math.max(0, Number(m[1]) * 60 + Number(m[2]) + (m[3] ? Number('0.' + m[3]) : 0) - offsetMs / 1000),
          text: m[4] || '',
        }))
        .filter((word) => word.text !== '');
    }


    /** [offset:±ms] 元标签：正值表示歌词提前出现，按“时间戳-偏移”整体校正。 */
    function lrcOffsetMs(text) {
      const m = String(text ?? '').match(/\[offset:\s*([+-]?\d+)\s*\]/i);
      return m === null ? 0 : Number(m[1]);
    }

    /**
     * 解析 LRC，兼容多语言歌词常见的几种变体：
     * - 增强型/卡拉OK行内字级时间戳 <mm:ss.xx>：剥离，避免混进歌词文本
     * - [offset:±ms] 元标签：整体校正时间轴
     * - [hh:mm:ss.xx] 带小时的时间戳（部分来源的长音频）
     * - 一行多个时间戳；[ti:]/[ar:] 等无内容的元信息行直接跳过
     */
    function parseLrc(text, offsetMs = 0) {
      const out = [];
      for (const raw of String(text ?? '').split(/\r?\n/)) {
        const stamps = [...raw.matchAll(LRC_STAMP)];
        if (stamps.length === 0) continue;
        const enhanced = parseEnhancedWords(raw.replace(LRC_STAMP, ''), offsetMs);
        const content = raw.replace(LRC_STAMP, '').replace(KARAOKE_STAMP, '').replace(/\[[^\]]*\]/g, '').trim();
        if (!content) continue;
        for (const m of stamps) {
          const hours = m[1] ? Number(m[1]) : 0;
          const time = hours * 3600 + Number(m[2]) * 60 + Number(m[3]) + (m[4] ? Number(`0.${m[4]}`) : 0);
          out.push({ time: Math.max(0, time - offsetMs / 1000), text: content, words: enhanced });
        }
      }
      out.sort((a, b) => a.time - b.time);
      return out;
    }

    /**
     * 原文 + 译文合并。译文时间轴常与原文有毫秒级出入（中英/日韩对照尤其
     * 常见），不再要求时间戳完全相等，而是逐行按时间就近匹配（±0.6s 内），
     * 每个译文行至多使用一次。
     */
    function parseLyrics(data) {
      const rawLyric = typeof data?.lyric === 'string' ? data.lyric : '';
      const rawTrans = typeof data?.tlyric === 'string' ? data.tlyric : '';
      const offsetMs = lrcOffsetMs(rawLyric) || lrcOffsetMs(rawTrans);
      const lines = parseLrc(rawLyric, offsetMs);
      const translated = parseLrc(rawTrans, offsetMs);
      if (lines.length === 0) {
        // 个别曲目只返回译文：把译文当主行，避免误报“暂无歌词”
        return translated.length > 0 ? translated.map((line) => ({ ...line, trans: '' })) : null;
      }
      if (translated.length === 0) return lines.map((line) => ({ ...line, trans: '' }));
      const merged = lines.map((line) => ({ ...line, trans: '' }));
      const used = new Array(translated.length).fill(false);
      for (const line of merged) {
        let best = -1;
        let bestDiff = Infinity;
        for (let i = 0; i < translated.length; i++) {
          if (used[i]) continue;
          const diff = Math.abs(translated[i].time - line.time);
          if (diff < bestDiff) {
            bestDiff = diff;
            best = i;
          }
        }
        if (best !== -1 && bestDiff <= 0.6) {
          line.trans = translated[best].text;
          used[best] = true;
        }
      }
      return merged;
    }

    // ----------------------------------------------------------------- icons

    function IconNote({ size = 18 }) {
      return h('svg', { viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': true, style: { display: 'block' } },
        h('path', {
          d: 'M9.6 17.8V6.3l9.8-2.2v9.6',
          fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round',
        }),
        h('ellipse', { cx: 7.1, cy: 17.9, rx: 2.6, ry: 2.05, fill: 'currentColor' }),
        h('ellipse', { cx: 16.9, cy: 15.7, rx: 2.6, ry: 2.05, fill: 'currentColor' }));
    }

    function PanelIcon({ size = 18 }) {
      return h(IconNote, { size });
    }

    function svgIcon(size, paths) {
      return h('svg', {
        viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': true, style: { display: 'block' },
        fill: 'currentColor',
      }, paths);
    }

    const IconPlay = () => svgIcon(16, [h('path', { d: 'M8 5.5v13l10-6.5z' })]);
    const IconPause = () => svgIcon(16, [h('path', { d: 'M7 5h3.4v14H7zM13.6 5H17v14h-3.4z' })]);
    const IconPrev = () => svgIcon(16, [h('path', { d: 'M6 5h2.2v14H6zM19 5.5v13l-9-6.5z' })]);
    const IconNext = () => svgIcon(16, [h('path', { d: 'M15.8 5H18v14h-2.2zM5 5.5v13l9-6.5z' })]);
    const IconUp = () => svgIcon(14, [h('path', { d: 'M12 6l6 7h-12z' })]);
    const IconDown = () => svgIcon(14, [h('path', { d: 'M12 18l-6-7h12z' })]);
    const IconRemove = () => svgIcon(14, [h('path', { d: 'M5 7h14v1.6H5zM7.2 9.8h9.6l-.8 10H8zM9.4 3.6h5.2v2.2H9.4z' })]);
    const IconLyric = () => svgIcon(16, [h('path', { d: 'M4 5h16v1.8H4zM4 9.4h16v1.8H4zM4 13.8h10v1.8H4z' })]);
    const IconLibrary = () => svgIcon(17, [h('path', { d: 'M4 4h16v2H4zM4 9h16v2H4zM4 14h10v2H4zM17 14l3 3-3 3z' })]);
    const IconDownload = () => svgIcon(15, [h('path', { d: 'M11 3h2v9l3-3 1.4 1.4L12 16l-5.4-5.6L8 9l3 3zM4 19h16v2H4z' })]);
    const IconTrash = () => svgIcon(15, [h('path', { d: 'M5 7h14v1.5H5zM9 4h6l1 2H8zM7 10h10l-.8 10H7.8z' })]);
    const IconVolume = () => svgIcon(16, [
      h('path', { d: 'M4 9.2h3.2L11.4 5v14l-4.2-4.2H4z' }),
      h('path', { d: 'M13.6 8.2a5 5 0 0 1 0 7.6v-1.9a3.2 3.2 0 0 0 0-3.8z' }),
    ]);

    // ------------------------------------------------------------------ CSS

    const CSS = [
      '.mjx-panel{position:relative;isolation:isolate;display:flex;flex-direction:column;height:100%;min-height:0;overflow:hidden;background:#14161a;color:#f3efe8;font:14px/1.5 Inter,-apple-system,BlinkMacSystemFont,"Segoe UI","Noto Sans SC",sans-serif}',
      '.mjx-panel:before{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;background:radial-gradient(ellipse at 48% 0%,var(--mjx-glow,rgba(229,173,114,.09)),transparent 42%)}',
      '.mjx-header{flex:none;display:flex;align-items:center;gap:14px;flex-wrap:wrap;padding:16px 20px;border-bottom:1px solid #30343d;background:rgba(20,22,26,.94)}',
      '.mjx-titlewrap{display:flex;flex-direction:column;min-width:142px;gap:1px}',
      '.mjx-title{font-size:17px;font-weight:750;letter-spacing:.16em;color:#f3efe8}',
      '.mjx-sub{font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:#858c98}',
      '.mjx-searchbar{flex:1;min-width:280px;display:flex;gap:8px;align-items:center}',
      '.mjx-input{flex:1;min-width:0;height:38px;padding:0 14px;border-radius:10px;border:1px solid #393e48;background:#20232a;color:#f3efe8;outline:none;font-size:13px;transition:border-color .18s,box-shadow .18s}',
      '.mjx-input::placeholder{color:#737b87}',
      '.mjx-input:focus{border-color:#c99561;box-shadow:0 0 0 3px rgba(229,173,114,.1)}',
      '.mjx-select{height:38px;padding:0 10px;border-radius:9px;border:1px solid #393e48;background:#20232a;color:#e7e3dc;font-size:12px;outline:none}',
      '.mjx-button{height:36px;padding:0 14px;border-radius:9px;border:1px solid #393e48;background:#262a32;color:#e8e4dd;cursor:pointer;white-space:nowrap;font-size:12px;transition:background .18s,border-color .18s,transform .18s}',
      '.mjx-button:hover:not(:disabled){background:#323741;border-color:#555b67}',
      '.mjx-button:active:not(:disabled){transform:scale(.97)}',
      '.mjx-button:disabled{opacity:.45;cursor:default}',
      '.mjx-primary{background:#d49b66;border-color:#d49b66;color:#17191d;font-weight:650}',
      '.mjx-primary:hover:not(:disabled){background:#e5ad72;border-color:#e5ad72}',
      '.mjx-small{height:28px;padding:0 9px;font-size:11px}',
      '.mjx-ghost{border-color:transparent;background:transparent;color:#9299a5}',
      '.mjx-modebar{display:flex;gap:5px;align-items:center;padding:3px;border:1px solid #30343d;border-radius:10px;background:#1b1e24}',
      '.mjx-mode{border:0;background:transparent;color:#858c98;border-radius:7px;padding:6px 9px;font-size:11px;cursor:pointer}',
      '.mjx-mode[aria-pressed="true"]{background:#343039;color:#e5ad72}',
      '.mjx-body{flex:1;min-height:0;display:flex}',
      '.mjx-results{flex:1;min-width:0;display:flex;flex-direction:column;overflow:hidden}',
      '.mjx-queue{flex:none;width:320px;display:flex;flex-direction:column;overflow:hidden;border-left:1px solid #30343d;background:rgba(25,28,33,.72)}',
      '.mjx-hero{position:relative;isolation:isolate;flex:none;min-height:104px;margin:16px 18px 4px;padding:17px 20px;display:flex;align-items:center;gap:18px;overflow:hidden;border:1px solid #39343a;border-radius:15px;background:linear-gradient(110deg,#29252a,#20232a 62%,#1d2026)}',
      '.mjx-hero:before{content:"";position:absolute;inset:0;z-index:-1;background:radial-gradient(ellipse at 80% 50%,var(--mjx-glow,rgba(229,173,114,.16)),transparent 55%)}',
      '.mjx-hero-copy{flex:1;min-width:0}',
      '.mjx-eyebrow{font-size:10px;letter-spacing:.18em;text-transform:uppercase;color:#d5a474}',
      '.mjx-hero-title{margin-top:5px;font-size:20px;font-weight:650;letter-spacing:-.02em;color:#f4efe7}',
      '.mjx-hero-meta{margin-top:3px;font-size:12px;color:#9ca2ad;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.mjx-heroart{width:72px;height:72px;flex:none;position:relative;display:grid;place-items:center}',
      '.mjx-vinyl{width:68px;height:68px;border-radius:50%;display:grid;place-items:center;background:repeating-radial-gradient(circle at center,#111318 0 2px,#292b30 2.5px 3px,#111318 3.5px 5px);box-shadow:0 8px 22px rgba(0,0,0,.35);animation:mjx-spin 8s linear infinite;animation-play-state:paused}',
      '.mjx-mode-vinyl.mjx-playing .mjx-vinyl{animation-play-state:running}',
      '.mjx-vinyl-label{width:27px;height:27px;border-radius:50%;overflow:hidden;border:2px solid #17191d;background:#d49b66;display:grid;place-items:center}',
      '.mjx-vinyl-label img{width:100%;height:100%;object-fit:cover}',
      '@keyframes mjx-spin{to{transform:rotate(360deg)}}',
      '.mjx-ambientviz{position:relative;width:156px;height:68px;flex:none;display:flex;align-items:center;justify-content:center}',
      '.mjx-ambientviz canvas{display:block;width:100%;height:100%;overflow:visible}',
      '.mjx-ambientviz-label{position:absolute;left:0;right:0;bottom:-2px;text-align:center;font-size:8px;letter-spacing:.12em;color:#a2a5ae}',
      '.mjx-ambientbars{display:flex;align-items:center;gap:3px;height:36px}',
      '.mjx-ambientbars i{display:block;width:3px;border-radius:4px;background:linear-gradient(180deg,#f0c18f,#a66e47);animation:mjx-bars 1.15s ease-in-out infinite alternate}',
      '.mjx-ambientbars i:nth-child(3n){animation-delay:-.4s}.mjx-ambientbars i:nth-child(2n){animation-delay:-.75s}',
      '@keyframes mjx-bars{from{height:6px;opacity:.45}to{height:30px;opacity:1}}',
      '.mjx-sectionhead{flex:none;display:flex;align-items:center;gap:8px;padding:12px 18px 8px;font-size:12px;font-weight:650;letter-spacing:.02em;color:#b7bbc3}',
      '.mjx-count{font-weight:450;font-size:11px;color:#858c98}',
      '.mjx-spacer{flex:1}',
      '.mjx-list{flex:1;min-height:0;overflow-y:auto;padding:0 10px 12px;scrollbar-width:thin;scrollbar-color:#454a54 transparent}',
      '.mjx-row{display:flex;align-items:center;gap:11px;padding:9px 10px;border:1px solid transparent;border-radius:10px;transition:background .16s,border-color .16s;min-width:0}',
      '.mjx-row:hover{background:#22262d;border-color:#30343d}',
      '.mjx-currentrow{background:rgba(213,160,105,.08);border-color:rgba(213,160,105,.2)}',
      '.mjx-art{flex:none;width:42px;height:42px;border-radius:7px;background:#30343d;display:flex;align-items:center;justify-content:center;color:#a2a5ae;overflow:hidden}',
      '.mjx-art img{width:100%;height:100%;object-fit:cover;display:block}',
      '.mjx-main{flex:1;min-width:0}',
      '.mjx-name{font-size:13px;font-weight:560;color:#eeeae3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.mjx-currentname{color:#e5ad72;font-weight:650}',
      '.mjx-meta{font-size:11px;color:#858c98;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.mjx-actions{flex:none;display:flex;gap:3px;align-items:center;opacity:.72}',
      '.mjx-row:hover .mjx-actions{opacity:1}',
      '.mjx-index{flex:none;width:20px;text-align:right;font-size:11px;color:#777f8a}',
      '.mjx-empty{padding:42px 16px;text-align:center;color:#858c98;font-size:12px}',
      '.mjx-notice{flex:none;display:flex;align-items:center;gap:8px;padding:8px 20px;font-size:12px;color:#e18b83;border-top:1px solid #39343a;background:#211d20}',
      '.mjx-lyrics{flex:none;max-height:30vh;overflow-y:auto;border-top:1px solid #30343d;padding:13px 24px;text-align:center;scroll-behavior:smooth;background:#191c21;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans CJK SC","Noto Sans SC","Source Han Sans SC",sans-serif}',
      '.mjx-line{padding:4px 0;color:#858c98;font-size:13px;line-height:1.7;overflow-wrap:anywhere;unicode-bidi:plaintext}',
      '.mjx-lyrichead{display:flex;align-items:center;gap:8px;margin-bottom:8px;color:#a2a5ae;font-size:9px;letter-spacing:.16em;text-align:left}',
      '.mjx-lyricrow{cursor:pointer;border-radius:6px;transition:color .16s,background .16s}',
      '.mjx-lyricrow:hover{background:rgba(255,255,255,.035);color:#f3efe8}',
      '.mjx-lyricrow:focus-visible{outline:1px solid #d49b66;outline-offset:2px}',
      '.mjx-lyrics-immersive{width:min(760px,90vw);max-height:52vh;overflow:auto;border:0;background:transparent;padding:12px 22px}',
      '.mjx-lyrics-immersive .mjx-lyrichead{position:sticky;top:0;padding:8px 0;background:linear-gradient(#14161a 75%,transparent)}',
      '.mjx-lyrics-immersive .mjx-line{font-size:18px;line-height:2;padding:8px 0;color:#858c98}',
      '.mjx-lyrics-immersive .mjx-lineactive{font-size:25px;color:#f3efe8}',
      '.mjx-lyrics-immersive .mjx-linetrans{font-size:15px}',
      '.mjx-lineorigin{white-space:pre-wrap}',
      '.mjx-linetrans{font-size:12px;opacity:.78;white-space:pre-wrap}',
      '.mjx-lineactive{color:#f3efe8;font-size:15px;font-weight:650}',
      '.mjx-lineactive .mjx-linetrans{font-weight:400}',
      '.mjx-player{position:relative;z-index:2;flex:none;display:flex;align-items:center;gap:15px;padding:11px 18px;border-top:1px solid #393e48;background:rgba(25,28,33,.98);box-shadow:0 -8px 30px rgba(0,0,0,.16)}',
      '.mjx-cover{flex:none;width:48px;height:48px;border-radius:8px;background:#30343d;display:flex;align-items:center;justify-content:center;color:#a2a5ae;overflow:hidden;box-shadow:0 4px 14px rgba(0,0,0,.22)}',
      '.mjx-cover img{width:100%;height:100%;object-fit:cover;display:block}',
      '.mjx-track{flex:1;min-width:0}',
      '.mjx-controls{flex:none;display:flex;gap:3px;align-items:center}',
      '.mjx-iconbtn{width:34px;height:34px;border-radius:50%;border:0;background:transparent;color:#e6e2dc;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:background .16s,transform .16s}',
      '.mjx-iconbtn:hover:not(:disabled){background:#343943}',
      '.mjx-iconbtn:active:not(:disabled){transform:scale(.94)}',
      '.mjx-iconbtn:disabled{opacity:.35;cursor:default}',
      '.mjx-play{width:40px;height:40px;background:#d49b66;color:#17191d}',
      '.mjx-play:hover:not(:disabled){background:#e5ad72}',
      '.mjx-progress{flex:none;width:min(25vw,260px);display:flex;align-items:center;gap:8px;font-size:11px;color:#858c98;font-variant-numeric:tabular-nums}',
      '.mjx-vol{flex:none;width:100px;display:flex;align-items:center;gap:7px;color:#a2a5ae}',
      '.mjx-range{flex:1;min-width:40px;width:100%;accent-color:#e5ad72;height:4px;cursor:pointer}',
      '.mjx-attribution{flex:none;max-width:165px;font-size:10px;color:#737b87;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.mjx-statuslink{background:none;border:none;padding:0;color:#e5ad72;cursor:pointer;font-size:11px;text-decoration:underline}',
      '.mjx-fullscreen{position:absolute;z-index:10;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:28px;background:radial-gradient(ellipse at 50% 28%,var(--mjx-glow,rgba(180,154,255,.2)),transparent 55%),var(--mjx-bg,#0b0c10);overflow:auto}',
      '.mjx-fullclose{position:absolute;right:20px;top:18px}',
      '.mjx-drawer-backdrop{position:absolute;z-index:12;inset:0;background:rgba(0,0,0,.56);display:flex;justify-content:flex-end}',
      '.mjx-details-drawer{width:min(390px,92vw);height:100%;overflow:auto;padding:20px;background:#1d2026;border-left:1px solid #393e48;box-shadow:-18px 0 55px rgba(0,0,0,.38)}',
      '.mjx-details-head{display:flex;align-items:center;justify-content:space-between;color:#e5ad72;font-size:10px;letter-spacing:.18em;margin-bottom:20px}',
      '.mjx-details-art{width:132px;height:132px;margin:8px auto 18px;border-radius:12px;background:#30343d;display:grid;place-items:center;overflow:hidden;box-shadow:0 12px 30px rgba(0,0,0,.25)}',
      '.mjx-details-art img{width:100%;height:100%;object-fit:cover}',
      '.mjx-details-title{text-align:center;font-size:19px;font-weight:700;color:#f3efe8}',
      '.mjx-details-artist{text-align:center;margin-top:4px;color:#a2a5ae;font-size:12px}',
      '.mjx-details-section{margin:24px 0 8px;padding-bottom:8px;border-bottom:1px solid #393e48;color:#d49b66;font-size:10px;letter-spacing:.14em}',
      '.mjx-details-row{display:flex;justify-content:space-between;gap:14px;padding:9px 0;border-bottom:1px solid rgba(57,62,72,.55);font-size:12px}',
      '.mjx-details-row span{color:#858c98}',
      '.mjx-details-row strong{max-width:60%;text-align:right;color:#e8e4dd;font-weight:550;overflow-wrap:anywhere}',
      '.mjx-details-note{margin-top:18px;padding:12px;border-radius:9px;background:#262a32;color:#9299a5;font-size:11px;line-height:1.7}',
      '.mjx-settings-group{margin-bottom:22px}',
      '.mjx-settings-buttons{display:flex;gap:7px;flex-wrap:wrap;margin-top:10px}',
      '.mjx-setting-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:11px 0;border-bottom:1px solid rgba(57,62,72,.55);font-size:12px;color:#e8e4dd}',
      '.mjx-setting-row input{accent-color:#d49b66;width:16px;height:16px}',
      '.mjx-shortcut-row{display:flex;align-items:center;gap:12px;padding:7px 0;color:#a2a5ae;font-size:11px}',
      '.mjx-shortcut-row kbd{min-width:76px;padding:4px 7px;border:1px solid #454a54;border-radius:5px;background:#262a32;color:#e5ad72;text-align:center;font:10px/1.2 Inter, sans-serif}',
      '.mjx-fullvisualizer{width:min(760px,82vw);height:min(38vh,280px);min-height:150px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:18px;border:1px solid var(--mjx-border);border-radius:var(--mjx-radius-lg);background:rgba(20,22,32,.42);box-shadow:var(--mjx-shadow-panel)}',
      '.mjx-fullvisualizer canvas{display:block;width:100%;height:100%;min-height:110px}',
      '.mjx-fullvisualizer-label{font-size:9px;letter-spacing:.2em;color:var(--mjx-text-muted)}',
      '.mjx-fullvinyl{width:min(34vw,280px);height:min(34vw,280px);min-width:190px;min-height:190px;border-radius:50%;display:grid;place-items:center;background:repeating-radial-gradient(circle at center,#0b0c0f 0 2px,#303239 2.5px 3px,#111318 3.5px 5px);box-shadow:0 18px 70px rgba(0,0,0,.48);animation:mjx-spin 8s linear infinite;animation-play-state:paused}',
      '.mjx-fullscreen.mjx-playing .mjx-fullvinyl{animation-play-state:running}',
      '.mjx-fullvinyl img{width:29%;height:29%;border-radius:50%;object-fit:cover;border:5px solid #17191d}',
      '.mjx-fulltitle{font-size:23px;font-weight:700;color:#f3efe8;text-align:center}',
      '.mjx-fullmeta{font-size:13px;color:#a2a5ae;text-align:center}',
      '.mjx-fullcontrols{display:flex;align-items:center;gap:14px}',
      '.mjx-fullcontrols .mjx-play{width:48px;height:48px}',
      '.mjx-fullprogress{width:min(520px,80vw);display:flex;align-items:center;gap:10px;color:#858c98;font-size:11px}',
      '.mjx-fulllyrics{width:min(760px,90vw);max-height:34vh;overflow:auto;text-align:center}',
      '.mjx-fulllyrics .mjx-lyrics{max-height:34vh;border:0;background:transparent}',
      '.mjx-fullmodes{display:flex;gap:6px;align-items:center}',
      '.mjx-fulllyricstage{width:100%;display:flex;justify-content:center;min-height:0}',
      '@media(max-width:980px){.mjx-ambientviz{width:132px}.mjx-queue{width:280px}.mjx-attribution{display:none}.mjx-progress{width:20vw}}',
      '@media(max-width:720px){.mjx-header{padding:12px;gap:10px}.mjx-titlewrap{min-width:100%;flex-direction:row;align-items:baseline;gap:10px}.mjx-searchbar{min-width:100%;flex-wrap:wrap}.mjx-input{flex-basis:100%}.mjx-body{flex-direction:column}.mjx-queue{width:100%;max-height:34%;border-left:0;border-top:1px solid #30343d}.mjx-hero{margin:10px 10px 2px;min-height:84px;padding:12px}.mjx-heroart{width:58px;height:58px}.mjx-vinyl{width:54px;height:54px}.mjx-progress{width:auto;flex:1}.mjx-vol{width:76px}.mjx-player{gap:8px;padding:9px 10px}.mjx-cover{width:40px;height:40px}.mjx-controls{gap:0}.mjx-attribution{display:none}.mjx-lyrics{max-height:22vh}}',
      '@media(max-width:430px){.mjx-modebar{width:100%;justify-content:stretch}.mjx-mode{flex:1}.mjx-select{flex:1}.mjx-player{flex-wrap:wrap}.mjx-track{min-width:calc(100% - 60px)}.mjx-controls{order:3}.mjx-progress{order:4;flex:1 1 58%}.mjx-vol{order:5;flex:1 1 30%}.mjx-queue{max-height:30%}}',
      '@media(prefers-reduced-motion:reduce){.mjx-panel *{scroll-behavior:auto!important;animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}}',
      /* GROOVE Design System v1.8.0 — scoped tokens and visual foundation */
      '.mjx-panel{--mjx-bg:#0b0c10;--mjx-surface:#141620;--mjx-surface-raised:#1b1e29;--mjx-surface-hover:#242837;--mjx-border:rgba(190,195,215,.13);--mjx-border-strong:rgba(190,195,215,.22);--mjx-text:#f4f2f8;--mjx-text-muted:#a0a3b3;--mjx-text-subtle:#777d90;--mjx-accent:#b49aff;--mjx-accent-strong:#c4adff;--mjx-accent-contrast:#171321;--mjx-danger:#e18b91;--mjx-radius-sm:8px;--mjx-radius-md:13px;--mjx-radius-lg:20px;--mjx-shadow-panel:0 18px 48px rgba(0,0,0,.28);--mjx-shadow-control:0 5px 18px rgba(0,0,0,.2);--mjx-motion-fast:160ms;--mjx-motion-normal:260ms;--mjx-motion-emphasis:420ms;--mjx-ease:cubic-bezier(.2,.75,.25,1);background:var(--mjx-bg);color:var(--mjx-text)}',
      '.mjx-header{background:rgba(11,12,16,.94);border-color:var(--mjx-border);gap:16px}',
      '.mjx-title{color:var(--mjx-text);letter-spacing:.14em}',
      '.mjx-sub,.mjx-meta,.mjx-hero-meta{color:var(--mjx-text-muted)}',
      '.mjx-queue{background:rgba(20,22,32,.78);border-color:var(--mjx-border)}',
      '.mjx-hero{border-color:var(--mjx-border-strong);border-radius:var(--mjx-radius-lg);box-shadow:var(--mjx-shadow-control)}',
      '.mjx-input,.mjx-select{background:var(--mjx-surface-raised);border-color:var(--mjx-border-strong);color:var(--mjx-text);border-radius:var(--mjx-radius-md);transition:border-color var(--mjx-motion-normal) var(--mjx-ease),box-shadow var(--mjx-motion-normal) var(--mjx-ease)}',
      '.mjx-input:focus{border-color:var(--mjx-accent);box-shadow:0 0 0 3px rgba(180,154,255,.14)}',
      '.mjx-button{background:var(--mjx-surface-raised);border-color:var(--mjx-border);color:var(--mjx-text);border-radius:var(--mjx-radius-md);transition:background var(--mjx-motion-fast) var(--mjx-ease),border-color var(--mjx-motion-fast) var(--mjx-ease),transform var(--mjx-motion-fast) var(--mjx-ease)}',
      '.mjx-button:hover:not(:disabled),.mjx-row:hover{background:var(--mjx-surface-hover);border-color:var(--mjx-border-strong)}',
      '.mjx-primary,.mjx-play{background:var(--mjx-accent);border-color:var(--mjx-accent);color:var(--mjx-accent-contrast)}',
      '.mjx-primary:hover:not(:disabled),.mjx-play:hover:not(:disabled){background:var(--mjx-accent-strong);border-color:var(--mjx-accent-strong)}',
      '.mjx-modebar{background:var(--mjx-surface);border-color:var(--mjx-border);border-radius:var(--mjx-radius-md)}',
      '.mjx-mode[aria-pressed="true"]{background:rgba(180,154,255,.15);color:var(--mjx-accent-strong)}',
      '.mjx-row{border-radius:var(--mjx-radius-md);transition:background var(--mjx-motion-normal) var(--mjx-ease),border-color var(--mjx-motion-normal) var(--mjx-ease)}',
      '.mjx-currentrow{background:rgba(180,154,255,.09);border-color:rgba(180,154,255,.22)}',
      '.mjx-currentname,.mjx-eyebrow,.mjx-details-head,.mjx-details-section{color:var(--mjx-accent-strong)}',
      '.mjx-player{background:rgba(20,22,32,.97);border-color:var(--mjx-border);box-shadow:0 -10px 34px rgba(0,0,0,.22)}',
      '.mjx-cover,.mjx-art,.mjx-details-art{border-radius:var(--mjx-radius-md);box-shadow:var(--mjx-shadow-control)}',
      '.mjx-lyrics{background:rgba(20,22,32,.82);border-color:var(--mjx-border)}',
      '.mjx-lineactive{color:var(--mjx-text)}',
      '.mjx-details-drawer{background:var(--mjx-surface);border-color:var(--mjx-border);box-shadow:var(--mjx-shadow-panel)}',
      '.mjx-details-note{background:var(--mjx-surface-raised);color:var(--mjx-text-muted);border:1px solid var(--mjx-border);border-radius:var(--mjx-radius-md)}',
      '.mjx-iconbtn:focus-visible,.mjx-button:focus-visible,.mjx-mode:focus-visible{outline:2px solid var(--mjx-accent);outline-offset:2px}',
      '.mjx-list{scrollbar-color:rgba(180,154,255,.35) transparent}',
      '.mjx-panel :where(button,input,select){font-family:inherit}',
      '.mjx-panel:before,.mjx-hero:before{transition:background 760ms cubic-bezier(.2,.75,.25,1),opacity 760ms ease}',
      '.mjx-panel.mjx-dynamic-theme .mjx-currentname,.mjx-panel.mjx-dynamic-theme .mjx-eyebrow,.mjx-panel.mjx-dynamic-theme .mjx-details-head,.mjx-panel.mjx-dynamic-theme .mjx-details-section{color:var(--mjx-accent-dynamic)}',
      '.mjx-panel.mjx-dynamic-theme .mjx-primary,.mjx-panel.mjx-dynamic-theme .mjx-play{background:var(--mjx-accent-dynamic);border-color:var(--mjx-accent-dynamic)}',
      '@media(prefers-reduced-motion:reduce){.mjx-panel *{scroll-behavior:auto!important;animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}}',
      /* GROOVE Experience 2.0 — finish the adaptive accent across remaining controls */
      '.mjx-panel .mjx-vinyl-label{background:var(--mjx-accent-dynamic,var(--mjx-accent))}',
      '.mjx-panel .mjx-ambientbars i{background:linear-gradient(180deg,var(--mjx-accent-dynamic,var(--mjx-accent-strong)),var(--mjx-accent))}',
      '.mjx-panel .mjx-range{accent-color:var(--mjx-accent-dynamic,var(--mjx-accent))}',
      '.mjx-panel .mjx-statuslink{color:var(--mjx-accent-dynamic,var(--mjx-accent))}',
      '.mjx-panel .mjx-lyricrow:focus-visible{outline-color:var(--mjx-accent-dynamic,var(--mjx-accent))}',
      '.mjx-panel .mjx-iconbtn:hover:not(:disabled){background:var(--mjx-surface-hover)}',
      '.mjx-panel .mjx-fullprogress{font-variant-numeric:tabular-nums}',
      '.mjx-panel .mjx-fulllyrics{width:min(820px,92vw)}',
      /* GROOVE Motion & Responsive System v1.9.1 */
      '.mjx-panel :where(button,[role="button"],input,select):focus-visible{outline:2px solid var(--mjx-accent-dynamic,var(--mjx-accent));outline-offset:3px}',
      '.mjx-fullmodes{display:flex;align-items:center;justify-content:center;gap:6px;padding:4px;border:1px solid var(--mjx-border);border-radius:var(--mjx-radius-lg);background:rgba(20,22,32,.72);backdrop-filter:blur(14px)}',
      '.mjx-fullmodes .mjx-mode{padding:8px 13px;letter-spacing:.1em}',
      '.mjx-fullclose{border-color:var(--mjx-border);background:rgba(20,22,32,.72);backdrop-filter:blur(12px)}',
      '.mjx-fulltitle{max-width:min(88vw,900px);overflow-wrap:anywhere;text-wrap:balance}',
      '.mjx-fullcontrols .mjx-iconbtn{transition:transform var(--mjx-motion-fast) var(--mjx-ease),background var(--mjx-motion-fast) var(--mjx-ease)}',
      '.mjx-fullcontrols .mjx-iconbtn:hover:not(:disabled){transform:translateY(-2px)}',
      '@media(max-width:980px){.mjx-header{gap:10px;padding:13px 14px}.mjx-searchbar{min-width:220px}.mjx-queue{width:280px}.mjx-player{gap:10px;padding:10px 12px}.mjx-attribution{display:none}}',
      '@media(max-width:720px){.mjx-fullscreen{justify-content:flex-start;gap:14px;padding:58px 14px 20px}.mjx-fullvinyl{width:min(56vw,240px);height:min(56vw,240px);min-width:160px;min-height:160px}.mjx-fullvisualizer{width:100%;height:30vh;min-height:130px}.mjx-fulltitle{font-size:clamp(18px,5vw,23px);max-width:92%}.mjx-fulllyricstage{width:100%;max-width:100%}.mjx-lyrics-immersive{width:100%;max-height:40vh;padding:8px}.mjx-lyrics-immersive .mjx-line{font-size:16px}.mjx-lyrics-immersive .mjx-lineactive{font-size:21px}}',
      '@media(max-width:430px){.mjx-fullprogress{width:100%}.mjx-fullcontrols{gap:8px}.mjx-fullclose{right:12px;top:12px}.mjx-fullmodes{max-width:100%;flex-wrap:wrap}.mjx-fullvisualizer{min-height:110px;padding:10px}.mjx-fullvinyl{min-width:140px;min-height:140px}}',
      '@media(prefers-reduced-motion:reduce){.mjx-panel .mjx-fullcontrols .mjx-iconbtn:hover{transform:none}.mjx-panel .mjx-lyrics{scroll-behavior:auto}}'
    ].join('\n') + `
      .mjx-library-trigger{flex:none;border:1px solid rgba(255,255,255,.1);border-radius:12px;background:rgba(255,255,255,.035)}
      .mjx-library-drawer{display:flex;flex-direction:column;min-height:0}
      .mjx-library-summary{display:flex;align-items:baseline;gap:8px;padding:12px 14px;border-radius:12px;background:rgba(49,194,124,.08);color:#aab7b1}
      .mjx-library-summary strong{font-size:28px;color:#54d99a}
      .mjx-library-list{flex:1;min-height:0;overflow:auto;margin-top:14px}
      .mjx-library-status{font-size:9px;letter-spacing:.1em;color:#54d99a;margin-top:3px}
      .mjx-library-drawer .mjx-row{padding:12px 8px}
      .mjx-playlist-create{display:flex;gap:8px;margin-top:16px}.mjx-playlist-create .mjx-input{height:34px}
      .mjx-playlist-list{margin-top:10px}.mjx-playlist-row{display:flex;align-items:center;gap:10px;padding:7px 4px;color:#e7ece9;font-size:12px}.mjx-playlist-row>span:first-child{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}

      /* Music Jockey v2 visual system — purple lounge, queue-first desktop layout */
      '.mjx-panel{--mjx-accent:#9b5cff;--mjx-accent-strong:#bd8cff;--mjx-accent-contrast:#fff;background:#090b18;color:#f7f5ff;font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI","Noto Sans SC",sans-serif}',
      '.mjx-nav{position:absolute;z-index:4;left:0;top:0;bottom:76px;width:184px;padding:20px 13px 14px;border-right:1px solid rgba(166,151,255,.13);background:linear-gradient(180deg,#11132b,#0c0e20);display:flex;flex-direction:column;gap:28px}',
      '.mjx-nav-brand{display:flex;flex-direction:column;padding:3px 9px;gap:3px}.mjx-nav-mark{font-size:27px;color:#bd8cff}.mjx-nav-brand strong{font-size:13px;letter-spacing:.1em;color:#fff}.mjx-nav-brand small{font-size:8px;letter-spacing:.12em;color:#77799c}',
      '.mjx-nav-links{display:flex;flex-direction:column;gap:7px}.mjx-nav-link{display:flex;align-items:center;gap:12px;width:100%;min-height:43px;padding:0 12px;border:1px solid transparent;border-radius:12px;background:transparent;color:#a5a3c5;text-align:left;cursor:pointer;font-size:12px}.mjx-nav-link:hover{background:rgba(151,100,255,.1);color:#eee8ff}.mjx-nav-active{background:linear-gradient(100deg,rgba(139,71,255,.3),rgba(105,74,206,.13));border-color:rgba(175,131,255,.2);color:#fff}.mjx-nav-glyph{width:19px;text-align:center;font-size:18px;color:#b99aff}.mjx-nav-count{margin-left:auto;padding:2px 7px;border-radius:20px;background:#7040c5;color:#fff;font-size:10px}.mjx-nav-bottom{margin-top:auto}',
      '.mjx-header,.mjx-body,.mjx-player{margin-left:184px}.mjx-header{padding-left:16px}.mjx-body{grid-template-columns:minmax(0,1fr) minmax(260px,30%)}',
      '.mjx-body:not(.mjx-view-discover){grid-template-columns:minmax(0,1fr)}',
      '.mjx-pagehead{display:flex;align-items:center;justify-content:space-between;gap:18px;padding:30px 26px 20px}.mjx-pagehead h2{margin:5px 0 4px;font-size:25px;color:#fff}.mjx-pagehead p{margin:0;color:#9290b3;font-size:12px}.mjx-page-count{padding:8px 12px;border:1px solid rgba(166,151,255,.17);border-radius:10px;color:#bca4ff;font-size:10px;letter-spacing:.1em;white-space:nowrap}',
      '.mjx-library-toolbar{display:flex;gap:10px;padding:0 26px 18px}.mjx-library-toolbar .mjx-input{max-width:340px}.mjx-playlist-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:10px;padding:0 26px 18px}.mjx-playlist-card{display:flex;align-items:center;gap:10px;padding:12px;border:1px solid rgba(166,151,255,.14);border-radius:13px;background:rgba(255,255,255,.035)}.mjx-playlist-symbol{display:grid;place-items:center;width:38px;height:38px;border-radius:10px;background:rgba(148,91,255,.18);color:#c69cff;font-size:20px}.mjx-playlist-card>div{display:flex;flex:1;flex-direction:column;min-width:0}.mjx-playlist-card strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#f2edff;font-size:12px}.mjx-playlist-card small{color:#8583a8;font-size:10px}.mjx-library-page-list,.mjx-queue-page-list{padding:0 16px 22px}.mjx-library-empty{margin:24px;padding:50px 20px;border:1px dashed rgba(166,151,255,.2);border-radius:16px}.mjx-queue-toolbar{display:flex;align-items:center;justify-content:space-between;padding:0 26px 10px;color:#8f8cad;font-size:10px;letter-spacing:.14em}.mjx-queue-page-list .mjx-row{padding:13px 14px;border-bottom:1px solid rgba(166,151,255,.08)}.mjx-queue-page-list .mjx-index{width:25px;text-align:center}.mjx-queue-page-list .mjx-art{width:48px;height:48px}
      '.mjx-panel:before{z-index:0;background:radial-gradient(ellipse at 52% -12%,rgba(126,77,255,.28),transparent 48%),radial-gradient(ellipse at 100% 72%,rgba(67,67,194,.12),transparent 42%)}',
      '.mjx-panel>*{position:relative;z-index:1}',
      '.mjx-header{min-height:78px;flex-wrap:nowrap;gap:14px;padding:13px 20px;background:rgba(12,14,31,.96);border-bottom:1px solid rgba(166,145,255,.15);box-shadow:0 8px 28px rgba(0,0,0,.16)}',
      '.mjx-titlewrap{min-width:145px;gap:2px}.mjx-title{font-size:18px;letter-spacing:.13em;color:#fff}.mjx-sub{font-size:9px;letter-spacing:.12em;color:#9291b4}',
      '.mjx-library-trigger{flex:none;width:38px;height:38px;border:1px solid rgba(173,153,255,.15);background:rgba(255,255,255,.035);color:#c8baff}',
      '.mjx-searchbar{min-width:220px;gap:8px}.mjx-input{height:42px;padding:0 16px;border-radius:13px;background:#171a32;border-color:rgba(166,151,255,.16);color:#fff}.mjx-input::placeholder{color:#777b9d}.mjx-input:focus{border-color:#985cff;box-shadow:0 0 0 3px rgba(155,92,255,.15)}',
      '.mjx-select{height:42px;border-radius:12px;background:#171a32;border-color:rgba(166,151,255,.16);color:#e7e1ff}.mjx-button{height:38px;border-radius:12px;background:#191c36;border-color:rgba(166,151,255,.16);color:#e9e5ff}.mjx-primary,.mjx-play{background:linear-gradient(135deg,#a64dff,#7544ef);border-color:#985cff;color:#fff;box-shadow:0 5px 20px rgba(139,74,255,.25)}.mjx-primary:hover:not(:disabled),.mjx-play:hover:not(:disabled){background:linear-gradient(135deg,#bb78ff,#895cff);border-color:#bb78ff}',
      '.mjx-modebar{gap:2px;padding:4px;border-radius:13px;background:#15172d;border-color:rgba(166,151,255,.14)}.mjx-mode{padding:7px 9px;color:#8585a9;font-size:10px}.mjx-mode[aria-pressed=true]{background:rgba(151,83,255,.2);color:#d7c2ff}',
      '.mjx-body{position:relative;display:grid;grid-template-columns:minmax(0,1fr) minmax(270px,31%);gap:0;min-height:0;overflow:hidden;background:transparent}',
      '.mjx-results{min-height:0;overflow:hidden;background:transparent}.mjx-queue{display:flex!important;width:auto;min-width:0;min-height:0;border-left:1px solid rgba(166,151,255,.12);background:linear-gradient(180deg,rgba(21,23,46,.94),rgba(12,14,29,.98))}',
      '.mjx-hero{min-height:210px;margin:18px 20px 10px;padding:24px 28px;border:1px solid rgba(174,148,255,.22);border-radius:20px;background:linear-gradient(112deg,rgba(34,37,91,.96),rgba(35,31,78,.94) 58%,rgba(73,43,112,.92));box-shadow:0 16px 42px rgba(0,0,0,.24),inset 0 1px rgba(255,255,255,.06)}',
      '.mjx-hero:before{background:radial-gradient(ellipse at 82% 50%,rgba(168,104,255,.3),transparent 56%)}.mjx-hero-copy{position:relative;z-index:1}.mjx-eyebrow{color:#b88aff;font-size:10px;font-weight:700;letter-spacing:.2em}.mjx-hero-title{font-size:clamp(21px,2.1vw,30px);font-weight:760;color:#fff}.mjx-hero-meta{color:#c0b9df;font-size:13px}',
      '.mjx-heroart{width:150px;height:150px}.mjx-vinyl{width:142px;height:142px;box-shadow:0 12px 35px rgba(0,0,0,.5),0 0 0 1px rgba(199,173,255,.18)}.mjx-vinyl-label{width:72px;height:72px;border:3px solid #211a3b;background:#36235d}',
      '.mjx-sectionhead{padding:15px 20px 10px;color:#e9e5ff;font-size:13px;font-weight:700}.mjx-count{color:#8889ad}.mjx-list{padding:0 12px 18px;scrollbar-color:#4e3d82 transparent}',
      '.mjx-row{gap:12px;padding:10px 12px;border-radius:13px}.mjx-row:hover{background:rgba(136,105,255,.1);border-color:rgba(173,151,255,.13)}.mjx-currentrow{background:rgba(145,86,255,.14);border-color:rgba(170,131,255,.25)}.mjx-art{width:46px;height:46px;border-radius:10px;background:#242344}.mjx-name{color:#f4f1ff;font-size:13px}.mjx-currentname{color:#c69cff}.mjx-meta{color:#8e90b2}.mjx-index{color:#8585ad}',
      '.mjx-queue .mjx-sectionhead{padding:19px 18px 14px;border-bottom:1px solid rgba(166,151,255,.1)}.mjx-queue .mjx-list{padding:10px 9px 18px}.mjx-queue .mjx-row{padding:10px 9px;gap:9px}.mjx-queue .mjx-art{width:42px;height:42px}.mjx-queue .mjx-actions{opacity:.7}',
      '.mjx-lyrics{position:absolute;z-index:5;right:0;top:0;bottom:0;width:31%;height:auto;max-height:none;overflow:auto;border:0;border-left:1px solid rgba(166,151,255,.16);padding:24px 22px;background:linear-gradient(180deg,rgba(18,20,42,.98),rgba(9,11,25,.99));box-shadow:-18px 0 45px rgba(0,0,0,.32);text-align:left}',
      '.mjx-lyrichead{position:sticky;top:-24px;z-index:2;padding:8px 0 16px;background:linear-gradient(#12142a 72%,transparent);color:#a7a1c8}.mjx-line{padding:10px 0;color:#8585a8;font-size:15px;line-height:1.9}.mjx-lineactive{font-size:19px;color:#fff;text-shadow:0 0 24px rgba(161,99,255,.3)}.mjx-linetrans{font-size:12px;color:#9995b8}.mjx-wordactive{color:#c18aff;text-shadow:0 0 16px rgba(174,105,255,.32)}',
      '.mjx-player{min-height:76px;gap:13px;padding:11px 18px;background:rgba(13,15,32,.98);border-top:1px solid rgba(166,151,255,.16);box-shadow:0 -12px 32px rgba(0,0,0,.28)}.mjx-cover{width:50px;height:50px;border-radius:10px;background:#242344}.mjx-track{max-width:210px}.mjx-controls{gap:5px}.mjx-iconbtn{color:#c7c3e6}.mjx-iconbtn:hover:not(:disabled){background:rgba(155,92,255,.18)}.mjx-play{width:46px;height:46px}.mjx-progress{width:min(24vw,300px);color:#9994ba}.mjx-vol{width:100px;color:#aaa4ca}.mjx-range{accent-color:#a66aff}.mjx-attribution{max-width:145px;color:#777797}',
      '.mjx-drawer-backdrop{background:rgba(3,4,15,.68);backdrop-filter:blur(8px)}.mjx-details-drawer{background:#11142b;border-color:rgba(166,151,255,.18);color:#f4f1ff}.mjx-details-head,.mjx-details-section{color:#bb8cff}.mjx-details-row{border-color:rgba(166,151,255,.12)}.mjx-details-row span{color:#9995b8}.mjx-details-row strong{color:#f1edff}.mjx-details-note{background:#1a1d3b;color:#a9a5c6}.mjx-setting-row{color:#eeeaff;border-color:rgba(166,151,255,.12)}.mjx-setting-row input{accent-color:#a66aff}',
      '.mjx-fullscreen{background:radial-gradient(ellipse at 50% 25%,rgba(115,66,208,.34),transparent 55%),#080a18}.mjx-fullclose{border-radius:12px}.mjx-fullvinyl{box-shadow:0 20px 80px rgba(0,0,0,.55),0 0 80px rgba(150,86,255,.2)}',
      '@media(max-width:1100px){.mjx-header{flex-wrap:wrap}.mjx-titlewrap{min-width:125px}.mjx-modebar{margin-left:auto}.mjx-body{grid-template-columns:minmax(0,1fr) minmax(250px,32%)}.mjx-progress{width:20vw}.mjx-attribution{display:none}}',
      '.mjx-nav{display:none!important}.mjx-header,.mjx-body,.mjx-player{margin-left:0!important;width:100%;box-sizing:border-box}',
      '.mjx-header{display:flex;align-items:center;gap:12px;padding:12px 18px;min-width:0;flex-wrap:wrap;background:rgba(14,16,29,.96);border-bottom:1px solid rgba(177,151,255,.14)}',
      '.mjx-titlewrap{min-width:150px;flex:0 0 auto}.mjx-title{font-size:15px;letter-spacing:.13em}.mjx-sub{font-size:9px}',
      '.mjx-tabs{display:flex;align-items:center;gap:5px;flex:0 0 auto;padding:4px;border:1px solid rgba(177,151,255,.15);border-radius:12px;background:rgba(255,255,255,.035)}.mjx-tab{display:flex;align-items:center;gap:7px;padding:8px 12px;border:0;border-radius:8px;background:transparent;color:#9290b3;font-size:12px;cursor:pointer;white-space:nowrap}.mjx-tab:hover{color:#fff;background:rgba(151,100,255,.1)}.mjx-tab-active{background:linear-gradient(110deg,rgba(139,71,255,.32),rgba(105,74,206,.18));color:#fff}.mjx-tab-count{font-size:10px;color:#c6a8ff}',
      '.mjx-searchbar{flex:1 1 320px;min-width:220px}.mjx-modebar{flex:0 1 auto}.mjx-header>.mjx-button{flex:0 0 auto}',
      '.mjx-body{display:flex!important;min-width:0;min-height:0;overflow:auto!important;flex:1}.mjx-results{width:100%;min-width:0;overflow:auto!important}.mjx-queue{display:none!important}.mjx-hero{display:none!important}.mjx-sectionhead{padding:16px 22px 10px}.mjx-list{padding:0 14px 20px;overflow:visible}',
      '.mjx-row{min-width:0;gap:12px;padding:11px 13px;border-radius:12px}.mjx-drag-handle{flex:0 0 18px;color:#77769a;font-size:18px;cursor:grab;touch-action:none;user-select:none}.mjx-row:active .mjx-drag-handle{cursor:grabbing}.mjx-row[draggable=true]{cursor:grab}.mjx-row[draggable=true]:hover{background:rgba(142,104,225,.09)}',
      '.mjx-pagehead{padding:24px 24px 18px}.mjx-library-toolbar{align-items:center;flex-wrap:wrap}.mjx-library-toolbar .mjx-input{flex:1 1 200px}.mjx-library-page-list,.mjx-queue-page-list{padding:0 14px 24px}.mjx-queue-page-list .mjx-row{cursor:grab}.mjx-player{margin:0!important;flex-wrap:wrap;gap:10px;padding:10px 14px;min-width:0}.mjx-track{min-width:120px;max-width:210px}.mjx-progress{flex:1 1 180px;min-width:110px}.mjx-vol{flex:0 1 120px}.mjx-attribution{display:none}',
      '.mjx-header-view-library .mjx-searchbar,.mjx-header-view-queue .mjx-searchbar{display:none}.mjx-header-view-library .mjx-modebar,.mjx-header-view-queue .mjx-modebar{display:none}',
      '@media(max-width:980px){.mjx-header{gap:8px;padding:10px 12px}.mjx-titlewrap{min-width:130px}.mjx-tabs{order:2}.mjx-searchbar{order:3;flex-basis:100%;min-width:100%}.mjx-modebar{order:4}.mjx-header>.mjx-button{order:5;margin-left:auto}.mjx-pagehead{padding:18px 16px 14px}}',
      '@media(max-width:620px){.mjx-titlewrap{min-width:0;flex:1}.mjx-tabs{order:3;flex-basis:100%;justify-content:stretch}.mjx-tab{flex:1;justify-content:center;padding:8px 6px}.mjx-searchbar{order:4;flex-wrap:wrap;gap:6px}.mjx-searchbar .mjx-input{flex:1 1 100%}.mjx-select{flex:1;min-width:0}.mjx-modebar{order:5;max-width:calc(100% - 90px);overflow:auto}.mjx-header>.mjx-button{order:6}.mjx-player{gap:6px;padding:8px}.mjx-cover{width:38px;height:38px}.mjx-track{flex:1;max-width:none;min-width:0}.mjx-controls{order:3;flex:1;justify-content:center}.mjx-progress{order:4;flex-basis:100%;min-width:0}.mjx-vol{order:5;flex:1}.mjx-library-toolbar{padding:0 14px 14px}.mjx-pagehead{padding:16px 14px}.mjx-pagehead h2{font-size:21px}}',
      '@media(max-width:760px){.mjx-nav{position:relative;inset:auto;width:auto;height:auto;flex:none;flex-direction:row;align-items:center;padding:8px 10px;border-right:0;border-bottom:1px solid rgba(166,151,255,.13)}.mjx-nav-brand{display:none}.mjx-nav-links{flex:1;flex-direction:row;gap:5px}.mjx-nav-link{justify-content:center;min-height:37px;padding:0 9px;gap:6px}.mjx-nav-bottom{margin:0}.mjx-header,.mjx-body,.mjx-player{margin-left:0}.mjx-header{padding:12px;gap:9px}.mjx-titlewrap{min-width:calc(100% - 55px)}.mjx-searchbar{min-width:100%;flex-wrap:wrap}.mjx-input{flex-basis:100%}.mjx-modebar{margin-left:0;max-width:100%;overflow:auto}.mjx-body{display:flex;flex-direction:column}.mjx-results{flex:1;min-height:220px}.mjx-queue{width:100%;max-height:30%;border-left:0;border-top:1px solid rgba(166,151,255,.12)}.mjx-hero{min-height:130px;margin:12px;padding:16px}.mjx-heroart{width:82px;height:82px}.mjx-vinyl{width:78px;height:78px}.mjx-vinyl-label{width:40px;height:40px}.mjx-lyrics{top:0;bottom:0;width:min(100%,420px)}.mjx-player{flex-wrap:wrap;gap:8px;padding:9px 10px}.mjx-track{max-width:none;min-width:calc(100% - 60px)}.mjx-controls{order:3}.mjx-progress{order:4;flex:1 1 55%;width:auto}.mjx-vol{order:5;flex:1 1 25%}}',
      '@media(max-width:430px){.mjx-queue{max-height:26%}.mjx-hero-title{font-size:19px}.mjx-player{gap:5px}.mjx-cover{width:38px;height:38px}.mjx-iconbtn{width:32px;height:32px}}',
      '@media(prefers-reduced-motion:reduce){.mjx-panel *{scroll-behavior:auto!important;animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}}',

      '.mjx-listening-page{display:grid;grid-template-columns:minmax(220px,.85fr) minmax(0,1.15fr);gap:clamp(20px,4vw,64px);align-items:center;min-height:0;height:100%;padding:clamp(18px,4vw,52px);overflow:hidden;background:#fff}',
      '.mjx-listening-artwork{display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:0;text-align:center}',
      '.mjx-listening-artwork>img{display:block;width:min(100%,min(38vh,340px));aspect-ratio:1/1;object-fit:cover;border-radius:8px;box-shadow:0 8px 26px #00000018}',
      '.mjx-listening-artwork>svg{width:min(100%,min(38vh,340px));height:auto;aspect-ratio:1/1;padding:28%;background:#f6f6f6;border-radius:8px;color:#bbb}',
      '.mjx-listening-track{max-width:100%;margin-top:18px;color:#222;font-size:clamp(16px,2vw,22px);font-weight:650;overflow-wrap:anywhere}',
      '.mjx-listening-artist{margin-top:5px;color:#999;font-size:13px}',
      '.mjx-listening-lyrics{display:flex;flex-direction:column;min-width:0;min-height:0;max-height:100%;overflow:hidden}',
      '.mjx-listening-lyrics .mjx-lyrics{width:100%;max-height:min(68vh,620px)!important;border:0!important;padding:12px 18px!important}',
      '.mjx-listening-lyrics .mjx-lyrichead{position:sticky;top:0;background:#fff}',
      '.mjx-header-view-play .mjx-searchbar,.mjx-header-view-play .mjx-modebar{display:none!important}',
      '@media(max-width:680px){.mjx-listening-page{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr);gap:12px;padding:14px;overflow:auto}.mjx-listening-artwork>img,.mjx-listening-artwork>svg{width:min(42vw,170px)}.mjx-listening-track{margin-top:8px;font-size:16px}.mjx-listening-lyrics .mjx-lyrics{max-height:none!important;min-height:0}}',
      "/* Music Jockey 4.0 — NetEase-inspired, balanced, responsive redesign */",
      ".mjx-panel{--mjx-red:#ec4141;--mjx-ink:#242424;--mjx-muted:#858585;--mjx-line:#ededed;--mjx-paper:#fff;--mjx-soft:#f7f7f7;background:var(--mjx-paper)!important;color:var(--mjx-ink)!important;font-family:-apple-system,BlinkMacSystemFont,\"Segoe UI\",\"Noto Sans SC\",sans-serif!important}",
      ".mjx-panel:before{display:none!important}",
      ".mjx-header{flex:none;display:flex;align-items:center;gap:16px;min-height:66px;padding:10px 22px!important;background:#fff!important;border-bottom:1px solid var(--mjx-line)!important;box-shadow:none!important}",
      ".mjx-titlewrap{min-width:112px}.mjx-title{font-size:16px!important;letter-spacing:.02em!important;color:#222!important}.mjx-sub{display:none!important}",
      ".mjx-tabs{background:#f6f6f6!important;border:0!important;border-radius:9px!important;gap:2px!important}",
      ".mjx-tab{padding:8px 13px!important;color:#666!important;font-size:13px!important}",
      ".mjx-tab-active{background:#fff!important;color:var(--mjx-red)!important;box-shadow:0 1px 5px #00000012!important;font-weight:650}",
      ".mjx-searchbar{min-width:180px!important;gap:7px}.mjx-input{height:36px!important;border:1px solid #e6e6e6!important;border-radius:18px!important;background:#f6f6f6!important;color:#222!important}.mjx-input:focus{border-color:#e9a0a0!important;box-shadow:0 0 0 2px #ec414115!important}.mjx-select{height:34px!important;border:1px solid #e6e6e6!important;border-radius:8px!important;background:#fff!important;color:#555!important}",
      ".mjx-button{height:34px!important;border:1px solid #e5e5e5!important;border-radius:8px!important;background:#fff!important;color:#555!important}.mjx-primary,.mjx-play{background:var(--mjx-red)!important;border-color:var(--mjx-red)!important;color:#fff!important;box-shadow:none!important}",
      ".mjx-body{flex:1 1 auto!important;min-height:0!important;overflow:hidden!important;background:#fff!important}",
      ".mjx-results{min-width:0!important;min-height:0!important;overflow:hidden!important;background:#fff!important}",
      ".mjx-sectionhead{padding:18px 24px 12px!important;color:#252525!important;font-size:15px!important;border-bottom:1px solid #f3f3f3}",
      ".mjx-list,.mjx-library-page-list,.mjx-queue-page-list{min-height:0!important;overflow-y:auto!important;overflow-x:hidden!important;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#d2d2d2 transparent}",
      ".mjx-row{gap:13px!important;padding:10px 14px!important;border:0!important;border-bottom:1px solid #f4f4f4!important;border-radius:0!important;min-width:0}",
      ".mjx-row:hover{background:#fafafa!important;border-color:#f0f0f0!important}",
      ".mjx-currentrow{background:#fff5f5!important;border-left:3px solid var(--mjx-red)!important}",
      ".mjx-art{width:44px!important;height:44px!important;border-radius:5px!important;box-shadow:none!important}",
      ".mjx-name{color:#252525!important;font-size:13px!important;font-weight:550!important}.mjx-currentname{color:var(--mjx-red)!important}.mjx-meta,.mjx-index{color:#999!important}",
      ".mjx-actions{opacity:0!important;transition:opacity .15s ease!important}.mjx-row:hover .mjx-actions,.mjx-row:focus-within .mjx-actions{opacity:1!important}",
      ".mjx-iconbtn{color:#777!important;border-radius:7px!important}.mjx-iconbtn:hover:not(:disabled){background:#f3f3f3!important;color:var(--mjx-red)!important}",
      ".mjx-pagehead{padding:24px 24px 16px!important}.mjx-pagehead h2{color:#222!important;font-size:23px!important}.mjx-pagehead p{color:#999!important}.mjx-eyebrow,.mjx-details-head,.mjx-details-section{color:var(--mjx-red)!important}.mjx-page-count{border:0!important;background:#f7f7f7;color:#888!important}",
      ".mjx-library-toolbar{padding:0 24px 14px!important}.mjx-library-toolbar .mjx-input{max-width:300px}.mjx-playlist-card{border:1px solid #eee!important;border-radius:9px!important;background:#fff!important}.mjx-playlist-symbol{background:#fff1f1!important;color:var(--mjx-red)!important}",
      ".mjx-queue-toolbar{color:#999!important}.mjx-queue-page-list .mjx-row{border-bottom:1px solid #f2f2f2!important}.mjx-drag-handle{color:#bbb!important}",
      ".mjx-lyrics{flex:none!important;max-height:min(34vh,300px)!important;overflow-y:auto!important;padding:18px 24px!important;background:#fff!important;border-top:1px solid #f0f0f0!important;color:#333!important;text-align:center!important}",
      ".mjx-line{padding:7px 0!important;color:#aaa!important;font-size:14px!important;line-height:1.8!important}.mjx-lineactive{font-size:18px!important;color:#292929!important;font-weight:650}.mjx-linetrans{font-size:12px!important;color:#aaa!important}.mjx-wordactive{color:var(--mjx-red)!important;text-shadow:none!important}",
      ".mjx-player{flex:none!important;min-height:64px!important;max-height:72px!important;gap:12px!important;padding:7px 18px!important;background:#fff!important;border-top:1px solid #eaeaea!important;box-shadow:0 -2px 10px #00000008!important}",
      ".mjx-cover{width:42px!important;height:42px!important;border-radius:5px!important;box-shadow:none!important}.mjx-track{max-width:190px!important}.mjx-controls{gap:2px!important}.mjx-controls .mjx-iconbtn{width:32px!important;height:32px!important}.mjx-controls .mjx-play{width:38px!important;height:38px!important}",
      ".mjx-progress{width:min(25vw,260px)!important;gap:7px!important;color:#999!important;font-size:10px!important}.mjx-range{accent-color:var(--mjx-red)!important}.mjx-vol{width:82px!important}.mjx-attribution{display:none!important}",
      ".mjx-fullscreen{background:#fff!important;color:#222!important}.mjx-fulltitle{color:#222!important}.mjx-fullmeta{color:#888!important}.mjx-fullclose{display:none!important}.mjx-fullmodes{background:#f7f7f7!important;border-color:#eee!important}",
      ".mjx-details-drawer{background:#fff!important;color:#222!important;border-color:#eee!important}.mjx-details-note{background:#fafafa!important;color:#888!important}",
      ".mjx-library-list{overflow-y:auto!important;min-height:0!important}.mjx-library-status{color:#299c68!important}",
      ".mjx-panel :where(button,input,select){font-family:inherit}",
      "@container (max-width:760px){.mjx-header{gap:8px!important;padding:9px 12px!important}.mjx-titlewrap{min-width:0!important}.mjx-tabs{order:3;flex-basis:100%;justify-content:stretch}.mjx-tab{flex:1;justify-content:center}.mjx-searchbar{order:4;flex-basis:100%;min-width:0!important}.mjx-player{gap:6px!important;padding:6px 9px!important}.mjx-track{min-width:0!important;max-width:none!important;flex:1}.mjx-attribution{display:none!important}}",
      "@media(max-width:680px){.mjx-header{gap:8px!important;padding:9px 12px!important;flex-wrap:wrap!important}.mjx-titlewrap{min-width:0!important;flex:1}.mjx-tabs{order:3;flex-basis:100%;justify-content:stretch}.mjx-tab{flex:1;justify-content:center;padding:7px 5px!important}.mjx-searchbar{order:4;flex-basis:100%;min-width:0!important}.mjx-searchbar .mjx-input{flex:1;min-width:90px}.mjx-body{overflow:hidden!important}.mjx-pagehead{padding:16px 14px 12px!important}.mjx-library-toolbar{padding:0 14px 12px!important;flex-wrap:wrap}.mjx-library-page-list,.mjx-queue-page-list{padding:0 8px 18px!important}.mjx-player{min-height:60px!important;max-height:66px!important;padding:5px 8px!important;gap:5px!important}.mjx-cover{width:36px!important;height:36px!important}.mjx-track{min-width:0!important}.mjx-track .mjx-name,.mjx-track .mjx-meta{max-width:32vw}.mjx-progress{flex:1 1 100px!important;width:auto!important;min-width:80px!important}.mjx-vol{display:none!important}.mjx-controls .mjx-iconbtn{width:28px!important;height:28px!important}.mjx-controls .mjx-play{width:34px!important;height:34px!important}}",
      "@media(hover:none){.mjx-actions{opacity:1!important}}",
      "@media(prefers-reduced-motion:reduce){.mjx-panel *{scroll-behavior:auto!important;transition:none!important;animation:none!important}}",
    ];

    /**
     * 页面级播放器单例：audio 元素、队列轮询、自动切歌都活在这里，
     * 不属于任何 React 组件 —— 面板卸载（切到别的页面）后继续播放。
     */
    const AUDIO_ID = 'dsh-music-jockey-audio';

    function createPlayer() {
      // 复用页面上已有的音频元素：模块被重新执行时也不会出现第二个播放器
      let audio = document.getElementById(AUDIO_ID);
      if (audio === null) {
        audio = new Audio();
        audio.id = AUDIO_ID;
        audio.preload = 'auto';
        // 挂到 DOM（隐藏）：避免游离媒体元素在个别内核版本下的播放怪癖
        audio.style.display = 'none';
        audio.setAttribute('aria-hidden', 'true');
        document.body.appendChild(audio);
      }
      audio.preload = 'auto';
      let state = {
        queue: [],
        current: -1,
        playing: false,
        currentTime: 0,
        duration: 0,
        urlStatus: 'idle', // idle | loading | ready | error
        requestedQuality: '999',
        resolvedQuality: null,
        audioSize: null,
        urlError: null,
        playError: null,
        picUrl: null,
        lyric: null,
        volume: 100,
      };
      let snapshot = { ...state };
      const listeners = new Set();
      let preferredQuality = '999'; // 用户选择
      let activeQuality = '999'; // 实际使用（失败时自动降级）
      let fallbacksTried = 0;
      let loadedKey = '';
      let loadSeq = 0;
      let audioKey = ''; // audio 元素当前装载的曲目键，防止拿旧 src 续播
      let localObjectUrl = '';
      let inflight = null; // { key, quality, seq }：进行中的取链请求，用于去重
      // Read the media element's captured output without altering its playback route.
      let visualContext = null;
      let visualAnalyser = null;
      let visualStream = null;
      let visualFrequency = null;
      let visualWaveform = null;

      function activateVisualizer() {
        try {
          if (visualAnalyser === null) {
            const AudioContextClass = window.AudioContext || window.webkitAudioContext;
            if (!AudioContextClass) return false;
            visualContext = new AudioContextClass();
            visualAnalyser = visualContext.createAnalyser();
            visualAnalyser.fftSize = 512;
            visualAnalyser.minDecibels = -90;
            visualAnalyser.maxDecibels = -18;
            visualAnalyser.smoothingTimeConstant = 0.86;
            const capture = audio.captureStream || audio.mozCaptureStream;
            if (typeof capture === 'function') {
              visualStream = capture.call(audio);
              if (!visualStream || visualStream.getAudioTracks().length === 0) { visualContext.close().catch(() => {}); visualContext = null; visualAnalyser = null; visualStream = null; return false; }
              visualContext.createMediaStreamSource(visualStream).connect(visualAnalyser);
            } else {
              // MediaElementSource can mute cross-origin media without CORS; only use it for same-origin audio.
              const mediaUrl = new URL(audio.currentSrc || audio.src, window.location.href);
              if (mediaUrl.origin !== window.location.origin) { visualContext.close().catch(() => {}); visualContext = null; visualAnalyser = null; return false; }
              visualSource = visualContext.createMediaElementSource(audio);
              visualSource.connect(visualAnalyser);
              visualAnalyser.connect(visualContext.destination);
            }
            visualFrequency = new Uint8Array(visualAnalyser.frequencyBinCount);
            visualWaveform = new Uint8Array(visualAnalyser.fftSize);
          }
          if (visualContext && visualContext.state === 'suspended') visualContext.resume().catch(() => {});
          return visualAnalyser !== null;
        } catch {
          visualAnalyser = null;
          return false;
        }
      }

      function readVisualizerFrame() {
        if (visualAnalyser === null || visualFrequency === null || visualWaveform === null) return null;
        visualAnalyser.getByteFrequencyData(visualFrequency);
        visualAnalyser.getByteTimeDomainData(visualWaveform);
        return { frequency: visualFrequency, waveform: visualWaveform };
      }

      function commit(patch) {
        state = { ...state, ...patch };
        const next = { ...state };
        if (JSON.stringify(next) === JSON.stringify(snapshot)) return;
        snapshot = next;
        for (const listener of listeners) listener();
      }

      function emitPlaying() {
        commit({ playing: !audio.paused });
      }

      audio.addEventListener('play', emitPlaying);
      audio.addEventListener('pause', emitPlaying);
      audio.addEventListener('timeupdate', () => commit({ currentTime: audio.currentTime || 0 }));
      audio.addEventListener('loadedmetadata', () => commit({ duration: audio.duration || 0 }));
      audio.addEventListener('error', () => {
        if (!audio.src) return;
        const code = audio.error !== null ? audio.error.code : 0;
        const label = { 1: 'aborted', 2: 'network', 3: 'decode', 4: 'unsupported' }[code] || `error ${code}`;
        let host = '';
        try {
          host = new URL(audio.currentSrc).host;
        } catch { /* ignore */ }
        handlePlaybackFailure(`media ${label}${host ? ` @${host}` : ''}`);
      });
      audio.addEventListener('ended', () => {
        // Advance and synchronize immediately; never leave the previous source attached.
        const { queue, current } = state;
        if (current >= 0 && current < queue.length - 1) {
          api('queue/play', { index: current + 1 }).then((next) => { applySnapshot(next); syncTrack(); }).catch(() => {});
        }
      });

      function applySnapshot(next) {
        if (next === null || typeof next !== 'object') return;
        const queue = Array.isArray(next.queue) ? next.queue : state.queue;
        const current = Number.isInteger(next.current) ? next.current : state.current;
        commit({ queue, current });
      }

      /** 媒体加载/播放失败：先自动降级音质重试，用尽后如实上报。 */
      function handlePlaybackFailure(reason) {
        const track = state.current >= 0 ? state.queue[state.current] : null;
        if (trackKey(track) !== loadedKey) return;
        const ladder = ['320', '128'].filter((q) => q !== preferredQuality);
        if (fallbacksTried < ladder.length) {
          const nextQuality = ladder[fallbacksTried];
          fallbacksTried += 1;
          commit({ urlStatus: 'loading', urlError: `${reason} → ${nextQuality}`, playError: null });
          loadCurrentUrl(nextQuality);
          return;
        }
        commit({ urlStatus: 'error', urlError: reason, playError: null });
      }

      async function loadCurrentUrl(qualityOverride) {
        const track = state.current >= 0 ? state.queue[state.current] : null;
        const key = trackKey(track);
        if (key === '' || (key === loadedKey && qualityOverride === undefined && state.urlStatus === 'ready')) return;
        const quality = qualityOverride !== undefined ? qualityOverride : preferredQuality;
        // 同一首歌的同一档位已在加载中：直接复用，避免重复请求与重复设置 src
        if (inflight !== null && inflight.key === key && inflight.quality === quality) return;
        const seq = ++loadSeq;
        loadedKey = key;
        inflight = { key, quality, seq };
        if (qualityOverride !== undefined) {
          activeQuality = qualityOverride;
        } else {
          activeQuality = preferredQuality;
          fallbacksTried = 0;
        }
        commit({ urlStatus: 'loading', urlError: null, playError: null, currentTime: 0, duration: 0, requestedQuality: preferredQuality, resolvedQuality: null, audioSize: null });
        try {
          let cachedBlob = null;
          try { cachedBlob = await libraryGetAudio(key); } catch { /* storage unavailable: stream instead */ }
          if (seq !== loadSeq) return;
          if (cachedBlob) {
            if (localObjectUrl) URL.revokeObjectURL(localObjectUrl);
            localObjectUrl = URL.createObjectURL(cachedBlob);
            audio.src = localObjectUrl;
            audioKey = key;
            audio.load();
            audio.play().then(() => { if (seq === loadSeq) commit({ playError: null }); })
              .catch((error) => { if (seq === loadSeq) commit({ playing: false, playError: error?.name || 'play rejected' }); });
            commit({ urlStatus: 'ready', resolvedQuality: activeQuality, audioSize: cachedBlob.size, fromLibrary: true });
            libraryRecordPlay(track).catch(() => {});
            return;
          }
          const data = await api(`url?source=${track.source}&id=${encodeURIComponent(track.id)}&br=${activeQuality}`);
          if (seq !== loadSeq) return;
          if (data.url) {
            if (localObjectUrl) { URL.revokeObjectURL(localObjectUrl); localObjectUrl = ''; }
            audio.src = data.url;
            audioKey = key;
            audio.load();
            // Playback remains streaming-first; users explicitly save tracks from search.
            libraryRecordPlay(track).catch(() => {});
            audio.play().then(() => {
              if (seq === loadSeq) commit({ playError: null });
            }).catch((error) => {
              if (seq !== loadSeq) return;
              const name = error !== null && typeof error === 'object' && typeof error.name === 'string' ? error.name : 'play rejected';
              commit({ playing: false, playError: name });
            });
            commit({ urlStatus: 'ready', resolvedQuality: String(data.br ?? activeQuality), audioSize: data.size ?? null });
          } else {
            handlePlaybackFailure('no playable url');
          }
        } catch (error) {
          if (seq !== loadSeq) return;
          handlePlaybackFailure(error instanceof Error ? error.message : String(error));
        } finally {
          if (inflight !== null && inflight.seq === seq) inflight = null;
        }
      }

      function loadMeta(track) {
        commit({ picUrl: null, lyric: null });
        if (!track) return;
        const key = trackKey(track);
        const stillCurrent = () => trackKey(state.current >= 0 ? state.queue[state.current] : null) === key;
        const fetchPic = () => {
          if (!track.pic_id) return;
          api(`pic?source=${track.source}&id=${encodeURIComponent(track.pic_id)}`)
            .then((data) => {
              if (!stillCurrent() || !data || !data.url) return;
              commit({ picUrl: data.url });
            }).catch(() => {});
        };
        const fetchLyric = () => {
          api(`lyric?source=${track.source}&id=${encodeURIComponent(track.lyric_id || track.id)}`)
            .then((data) => {
              if (!stillCurrent()) return;
              const lyric = parseLyrics(data);
              commit({ lyric });
            }).catch(() => {});
        };
        libraryGetTrack(key).then((cached) => {
          if (!stillCurrent()) return;
          if (cached?.picUrl) commit({ picUrl: cached.picUrl }); else fetchPic();
          if (Array.isArray(cached?.lyric)) commit({ lyric: cached.lyric }); else fetchLyric();
        }).catch(() => { fetchPic(); fetchLyric(); });
      }

      /** 停止并清空音频元素：清空队列/移除当前曲目后不留“幽灵”后台播放。 */
      function stopAudio() {
        // Invalidate any URL request for the previous track before stopping its media.
        loadSeq += 1;
        inflight = null;
        loadedKey = '';
        audio.pause();
        if (localObjectUrl) { URL.revokeObjectURL(localObjectUrl); localObjectUrl = ''; }
        audio.removeAttribute('src');
        audio.load();
        audioKey = '';
        commit({ playing: false, currentTime: 0, duration: 0, urlStatus: 'idle', urlError: null, playError: null });
      }

      // 当前曲目变化时拉取播放链接与元数据
      let lastKey = '';
      function syncTrack() {
        const track = state.current >= 0 ? state.queue[state.current] : null;
        const key = trackKey(track);
        if (key === lastKey) return;
        lastKey = key;
        loadMeta(track);
        // Stop the current song immediately when the queue's current item changes.
        stopAudio();
        if (key !== '') loadCurrentUrl();
      }

      // 队列镜像轮询：页面可见时 5s 一次（随页面存活，无需清理）
      async function poll() {
        try {
          const next = await api('state');
          applySnapshot(next);
          syncTrack();
        } catch { /* Host 暂不可达时静默，下一轮再试 */ }
      }
      poll();
      setInterval(poll, 5000);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') poll();
      });

      return {
        subscribe(listener) {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
        getSnapshot() {
          return snapshot;
        },
        setQuality(br) {
          if (br === preferredQuality) return;
          preferredQuality = br;
          commit({ requestedQuality: br, resolvedQuality: null, audioSize: 0 });
          loadedKey = '';
          loadCurrentUrl();
        },
        retry() {
          loadedKey = '';
          fallbacksTried = 0;
          loadCurrentUrl();
        },
        addTrack(track) {
          return api('queue/add', { track }).then((outcome) => {
            applySnapshot(outcome.snapshot);
            syncTrack();
            return outcome;
          });
        },
        queueAction(action, body) {
          return api(`queue/${action}`, body).then((next) => {
            applySnapshot(next);
            syncTrack();
            return next;
          });
        },
        togglePlay() {
          const track = state.current >= 0 ? state.queue[state.current] : null;
          const key = trackKey(track);
          if (key === '') {
            stopAudio();
            return;
          }
          // 加载失败，或音频元素里还是上一首（新歌仍在取链）：重新取当前曲目
          // 的链接，就绪后由 loadCurrentUrl 统一起播 —— 绝不拿旧 src 播出重复的上一首。
          if (state.urlStatus === 'error' || audioKey !== key) {
            loadedKey = '';
            fallbacksTried = 0;
            loadCurrentUrl();
            return;
          }
          if (audio.paused) audio.play().catch(() => commit({ playing: false }));
          else audio.pause();
        },
        seek(value) {
          const track = state.current >= 0 ? state.queue[state.current] : null;
          if (trackKey(track) !== audioKey) return; // 当前曲目尚未装载，忽略拖动
          if (Number.isFinite(value)) audio.currentTime = value;
        },
        setVolume(value) {
          const volume = Math.min(100, Math.max(0, Math.trunc(value)));
          audio.volume = volume / 100;
          commit({ volume });
        },
        activateVisualizer,
        readVisualizerFrame,
      };
    }

    const PLAYER_KEY = '__dshMusicJockeyPlayer';

    let playerSingleton = null;
    function getPlayer() {
      if (playerSingleton === null) {
        // 单例再挂到 window 上：模块被重新执行（HMR/热更新）时直接复用，
        // 保证整个页面自始至终只有一个播放器、一个音频元素在出声。
        playerSingleton = window[PLAYER_KEY] ?? createPlayer();
        window[PLAYER_KEY] = playerSingleton;
      }
      return playerSingleton;
    }

    // -------------------------------------------------------------- component

    function useTranslate(ctx) {
      const t = useMemo(() => ctx.locale.bind(NS), [ctx]);
      const [, force] = useState(0);
      useEffect(() => ctx.locale.subscribe(() => force((n) => n + 1)), [ctx]);
      return t;
    }

    function MusicPanel({ ctx }) {
      const t = useTranslate(ctx);
      const player = getPlayer();
      const ps = useSyncExternalStore(player.subscribe, player.getSnapshot);

      const [keyword, setKeyword] = useState('');
      const [source, setSource] = useState('netease');
      const [br, setBr] = useState('999');
      const [searching, setSearching] = useState(false);
      const [results, setResults] = useState(null);
      const [activeView, setActiveView] = useState('discover');
      const [libraryOpen, setLibraryOpen] = useState(false);
      const [libraryItems, setLibraryItems] = useState([]);
      const [playlistItems, setPlaylistItems] = useState([]);
      const [playlistDraft, setPlaylistDraft] = useState('');
      const [cachingKeys, setCachingKeys] = useState(() => new Set());
      const [notice, setNotice] = useState(null);
      const [addedKeys, setAddedKeys] = useState(() => new Set());
      const [showLyric, setShowLyric] = useState(false); // Lyrics are opened on demand; keep the queue visible by default.
      const lyricBoxRef = useRef(null);
      const [expanded, setExpanded] = useState(false);
      const [listeningMode, setListeningMode] = useState(() => {
        try {
          const saved = window.localStorage.getItem('music-jockey.listening-mode');
          return ['vinyl', 'ambient', 'lyrics'].includes(saved) ? saved : 'vinyl';
        } catch { return 'vinyl'; }
      });
      const [dragIndex, setDragIndex] = useState(-1);
      const [autoScrollLyrics, setAutoScrollLyrics] = useState(() => {
        try { return window.localStorage.getItem('music-jockey.auto-scroll') !== 'off'; }
        catch { return true; }
      });
      const [detailsOpen, setDetailsOpen] = useState(false);
      const [settingsOpen, setSettingsOpen] = useState(false);
      const [customBackgroundUrl, setCustomBackgroundUrl] = useState(() => {
        try { return window.localStorage.getItem('music-jockey.background-url') || ''; }
        catch { return ''; }
      });
      const [backgroundDraft, setBackgroundDraft] = useState('');
      const searchInputRef = useRef(null);
      const lastVolumeRef = useRef(100);
      const visualCanvasRef = useRef(null);
      const fullscreenCanvasRef = useRef(null);
      const [visualizerStatus, setVisualizerStatus] = useState('idle');
      const [dynamicLighting, setDynamicLighting] = useState(() => {
        try { return window.localStorage.getItem('music-jockey.dynamic-lighting') !== 'off'; }
        catch { return true; }
      });
      const [paletteGlow, setPaletteGlow] = useState('rgba(185,125,78,.16)');
      const [paletteAccent, setPaletteAccent] = useState('#b49aff');
      useEffect(() => {
        try {
          window.localStorage.setItem('music-jockey.dynamic-lighting', dynamicLighting ? 'on' : 'off');
          window.localStorage.setItem('music-jockey.listening-mode', listeningMode);
          window.localStorage.setItem('music-jockey.auto-scroll', autoScrollLyrics ? 'on' : 'off');
          // Queue visibility is now controlled by the dedicated Queue page.
          window.localStorage.setItem('music-jockey.background-url', customBackgroundUrl);
        } catch { /* storage may be unavailable in embedded contexts */ }
      }, [dynamicLighting, listeningMode, autoScrollLyrics, customBackgroundUrl]);

      // Extract and cache a compact ambient palette from the current cover.
      // CORS failures are isolated and always fall back to the neutral GROOVE theme.
      useEffect(() => {
        const fallback = { glow: 'rgba(185,125,78,.16)', accent: '#b49aff' };
        if (!dynamicLighting || !ps.picUrl) {
          setPaletteGlow(fallback.glow);
          setPaletteAccent(fallback.accent);
          return undefined;
        }
        const cached = paletteCache.get(ps.picUrl);
        if (cached) {
          setPaletteGlow(cached.glow);
          setPaletteAccent(cached.accent);
          return undefined;
        }
        let active = true;
        const image = new Image();
        image.crossOrigin = 'anonymous';
        image.onload = () => {
          if (!active) return;
          try {
            const canvas = document.createElement('canvas');
            canvas.width = 24;
            canvas.height = 24;
            const context = canvas.getContext('2d', { willReadFrequently: true });
            if (!context) throw new Error('canvas unavailable');
            context.drawImage(image, 0, 0, 24, 24);
            const pixels = context.getImageData(0, 0, 24, 24).data;
            let red = 0, green = 0, blue = 0, weight = 0;
            for (let i = 0; i < pixels.length; i += 4) {
              const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
              const max = Math.max(r, g, b), min = Math.min(r, g, b);
              const saturation = max === 0 ? 0 : (max - min) / max;
              const luminance = (r * 0.2126 + g * 0.7152 + b * 0.0722) / 255;
              const weightForPixel = 0.2 + saturation * 0.9 + (luminance > 0.12 && luminance < 0.88 ? 0.25 : 0);
              red += r * weightForPixel;
              green += g * weightForPixel;
              blue += b * weightForPixel;
              weight += weightForPixel;
            }
            if (weight <= 0) throw new Error('empty image palette');
            const r = Math.round(red / weight);
            const g = Math.round(green / weight);
            const b = Math.round(blue / weight);
            const palette = {
              glow: 'rgba(' + r + ',' + g + ',' + b + ',.24)',
              accent: 'rgb(' + Math.min(255, Math.round(r * 1.12)) + ',' + Math.min(255, Math.round(g * 1.12)) + ',' + Math.min(255, Math.round(b * 1.12)) + ')',
            };
            if (paletteCache.size >= 48) paletteCache.delete(paletteCache.keys().next().value);
            paletteCache.set(ps.picUrl, palette);
            setPaletteGlow(palette.glow);
            setPaletteAccent(palette.accent);
          } catch {
            setPaletteGlow(fallback.glow);
            setPaletteAccent(fallback.accent);
          }
        };
        image.onerror = () => {
          if (active) {
            setPaletteGlow(fallback.glow);
            setPaletteAccent(fallback.accent);
          }
        };
        image.src = ps.picUrl;
        return () => { active = false; image.onload = null; image.onerror = null; };
      }, [ps.picUrl, dynamicLighting]);

      const activateAmbient = useCallback(() => {
        const available = player.activateVisualizer();
        setVisualizerStatus(available ? 'ready' : 'unavailable');
      }, [player]);

      const currentTrack = ps.current >= 0 ? ps.queue[ps.current] : null;
      const queuedKeys = useMemo(() => new Set(ps.queue.map(trackKey)), [ps.queue]);

      const reportError = useCallback((error) => {
        setNotice(`${t('notice.network')}: ${error instanceof Error ? error.message : String(error)}`);
      }, [t]);

      // 音质选择同步到播放器（会触发当前曲目重新取链接）
      useEffect(() => {
        player.setQuality(br);
      }, [br, player]);

      // --- 搜索
      const doSearch = useCallback(async () => {
        const name = keyword.trim();
        if (!name || searching) return;
        setSearching(true);
        setNotice(null);
        try {
          const data = await api(`search?name=${encodeURIComponent(name)}&source=${source}&count=20&pages=1`);
          setResults(data.items ?? []);
          setAddedKeys(new Set());
        } catch (error) {
          setResults([]);
          reportError(error);
        } finally {
          setSearching(false);
        }
      }, [keyword, source, searching, reportError]);

      const refreshLibrary = useCallback(async () => {
        try {
          const values = await Promise.all([libraryList(), libraryGetPlaylists()]);
          setLibraryItems(values[0]);
          setPlaylistItems(values[1]);
        } catch (error) { reportError(error); }
      }, [reportError]);

      const saveTrackToLibrary = useCallback(async (track) => {
        try {
          await librarySaveTrack(track);
          await refreshLibrary();
          setNotice('Saved to your library. Download audio separately to make it available offline.');
        } catch (error) { reportError(error); }
      }, [refreshLibrary, reportError]);

      const cacheTrack = useCallback(async (track, quiet = false) => {
        const key = trackKey(track);
        if (!key || cachingKeys.has(key)) return;
        setCachingKeys((prev) => new Set(prev).add(key));
        try {
          await librarySaveTrack(track);
          const response = await fetch(API + `audio?source=${track.source}&id=${encodeURIComponent(track.id)}&br=${br}`, { credentials: 'same-origin' });
          if (!response.ok) {
            let reason = 'Audio download HTTP ' + response.status;
            try { const data = await response.json(); if (data?.error) reason = data.error; } catch { /* non-JSON error */ }
            throw new Error(reason);
          }
          const blob = await response.blob();
          await libraryPutAudio(track, blob, response.headers.get('x-music-quality') || br);
          await refreshLibrary();
        } catch (error) {
          if (!quiet) setNotice('Unable to save audio locally. The provider may block browser caching: ' + (error?.message || String(error)));
          throw error;
        } finally {
          setCachingKeys((prev) => { const next = new Set(prev); next.delete(key); return next; });
        }
      }, [br, cachingKeys, refreshLibrary]);

      const cacheAllLibrary = useCallback(async () => {
        const pending = libraryItems.filter((track) => !track.cachedAudio);
        if (pending.length === 0) return;
        let saved = 0;
        let failed = 0;
        for (const track of pending) {
          try { await cacheTrack(track, true); saved += 1; }
          catch { failed += 1; }
        }
        setNotice(`Offline download finished: ${saved} saved, ${failed} unavailable. Providers may block local downloads.`);
        await refreshLibrary();
      }, [libraryItems, cacheTrack, refreshLibrary]);

      const playLibraryTrack = useCallback(async (track) => {
        try {
          const index = ps.queue.findIndex((item) => trackKey(item) === trackKey(track));
          if (index >= 0) await player.queueAction('play', { index });
          else {
            const added = await player.addTrack(track);
            await player.queueAction('play', { index: added.index });
          }
          setLibraryOpen(false);
        } catch (error) { reportError(error); }
      }, [ps.queue, player, reportError]);

      const createPlaylist = useCallback(async () => {
        const name = playlistDraft.trim();
        if (!name) return;
        try { await libraryCreatePlaylist(name); setPlaylistDraft(''); await refreshLibrary(); }
        catch (error) { reportError(error); }
      }, [playlistDraft, refreshLibrary, reportError]);
      const addToPlaylist = useCallback(async (playlistId, key) => {
        try { await libraryAddToPlaylist(playlistId, key); await refreshLibrary(); }
        catch (error) { reportError(error); }
      }, [refreshLibrary, reportError]);
      const removePlaylist = useCallback(async (id) => {
        try { await libraryDeletePlaylist(id); await refreshLibrary(); }
        catch (error) { reportError(error); }
      }, [refreshLibrary, reportError]);
      const removeLibraryTrack = useCallback(async (key) => {
        try { await libraryDeleteTrack(key); await refreshLibrary(); }
        catch (error) { reportError(error); }
      }, [refreshLibrary, reportError]);

      const addTrack = useCallback(async (track) => {
        const key = trackKey(track);
        if (queuedKeys.has(key)) return;
        try {
          if (listeningMode === 'ambient') {
            const available = player.activateVisualizer();
            setVisualizerStatus(available ? 'ready' : 'unavailable');
          }
          await player.addTrack(track);
          setAddedKeys((prev) => new Set(prev).add(key));
          setTimeout(() => setAddedKeys((prev) => {
            const copy = new Set(prev);
            copy.delete(key);
            return copy;
          }), 2000);
        } catch (error) {
          reportError(error);
        }
      }, [queuedKeys, player, reportError, listeningMode]);

      const queueAction = useCallback(async (action, body) => {
        try {
          await player.queueAction(action, body);
        } catch (error) {
          reportError(error);
        }
      }, [player, reportError]);

      const skip = useCallback((delta) => {
        const target = ps.current + delta;
        if (target >= 0 && target < ps.queue.length) queueAction('play', { index: target });
      }, [ps.current, ps.queue.length, queueAction]);

      const applyCustomBackground = useCallback(() => {
        const value = backgroundDraft.trim();
        if (value === '') {
          setCustomBackgroundUrl('');
          setNotice(null);
          return;
        }
        try {
          const parsed = new URL(value);
          if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') throw new Error('protocol');
          setCustomBackgroundUrl(parsed.href);
          setNotice(null);
        } catch {
          setNotice('Enter a valid HTTP or HTTPS image URL.');
        }
      }, [backgroundDraft]);

      // Global shortcuts are disabled while the user is typing or operating controls.
      useEffect(() => {
        const onKeyDown = (event) => {
          const target = event.target;
          const tag = target && target.tagName ? target.tagName.toLowerCase() : '';
          if (tag === 'input' || tag === 'textarea' || tag === 'select' || (target && target.isContentEditable)) return;
          if (event.code === 'Space') {
            if (target && target.closest && target.closest('button,a,[role="button"]')) return;
            event.preventDefault();
            player.togglePlay();
          } else if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey) {
            event.preventDefault();
            if (searchInputRef.current) searchInputRef.current.focus();
          } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault();
            if (event.ctrlKey || event.altKey) skip(event.key === 'ArrowLeft' ? -1 : 1);
            else player.seek(Math.max(0, Math.min(ps.duration || Infinity, ps.currentTime + (event.key === 'ArrowLeft' ? -5 : 5))));
          } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault();
            player.setVolume(ps.volume + (event.key === 'ArrowUp' ? 5 : -5));
          } else if (event.key.toLowerCase() === 'm') {
            event.preventDefault();
            if (ps.volume > 0) {
              lastVolumeRef.current = ps.volume;
              player.setVolume(0);
            } else {
              player.setVolume(lastVolumeRef.current || 100);
            }
          }
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
      }, [player, ps.currentTime, ps.duration, ps.volume, skip]);

      // Draw the same real analyser data in both the compact hero and immersive stage.
      // The animation loop is shared and capped at ~30fps to avoid duplicate RAF work.
      useEffect(() => {
        if (listeningMode !== 'ambient') return undefined;
        const targets = [visualCanvasRef.current, fullscreenCanvasRef.current]
          .filter(Boolean)
          .map((canvas) => ({ canvas, context: canvas.getContext('2d') }))
          .filter((item) => item.context !== null);
        if (targets.length === 0) return undefined;
        let frameId = 0;
        let lastDraw = 0;
        let alive = true;
        const panel = targets[0].canvas.closest('.mjx-panel');
        const accent = panel
          ? getComputedStyle(panel).getPropertyValue('--mjx-accent-dynamic').trim() || '#b49aff'
          : '#b49aff';
        const draw = (now) => {
          if (!alive) return;
          frameId = requestAnimationFrame(draw);
          if (now - lastDraw < 33) return;
          lastDraw = now;
          const data = player.readVisualizerFrame();
          if (data === null) {
            if (visualizerStatus !== 'unavailable') setVisualizerStatus('unavailable');
            for (const target of targets) {
              const { canvas, context } = target;
              const width = canvas.clientWidth || 156;
              const height = canvas.clientHeight || 68;
              context.clearRect(0, 0, width, height);
            }
            return;
          }
          if (visualizerStatus !== 'ready') setVisualizerStatus('ready');
          for (const target of targets) {
            const { canvas, context } = target;
            const width = canvas.clientWidth || 156;
            const height = canvas.clientHeight || 68;
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
              canvas.width = Math.round(width * dpr);
              canvas.height = Math.round(height * dpr);
            }
            context.setTransform(dpr, 0, 0, dpr, 0, 0);
            context.clearRect(0, 0, width, height);
            const bins = data.frequency;
            const count = 32;
            const gap = 2;
            const barWidth = Math.max(2, (width - gap * (count - 1)) / count);
            for (let i = 0; i < count; i++) {
              const start = Math.floor(i * bins.length / count);
              const end = Math.max(start + 1, Math.floor((i + 1) * bins.length / count));
              let total = 0;
              for (let j = start; j < end; j++) total += bins[j];
              const level = total / (end - start) / 255;
              const barHeight = Math.max(2, level * height * 0.7);
              context.fillStyle = accent;
              context.globalAlpha = 0.38 + level * 0.62;
              context.fillRect(i * (barWidth + gap), height * 0.72 - barHeight, barWidth, barHeight);
            }
            context.globalAlpha = 1;
            context.beginPath();
            for (let i = 0; i < data.waveform.length; i++) {
              const x = i / (data.waveform.length - 1) * width;
              const y = height * 0.84 + ((data.waveform[i] - 128) / 128) * height * 0.13;
              if (i === 0) context.moveTo(x, y);
              else context.lineTo(x, y);
            }
            context.strokeStyle = 'rgba(243,239,248,.76)';
            context.lineWidth = 1;
            context.stroke();
          }
        };
        frameId = requestAnimationFrame(draw);
        return () => {
          alive = false;
          cancelAnimationFrame(frameId);
        };
      }, [listeningMode, expanded, player, visualizerStatus, ps.playing, currentTrack && trackKey(currentTrack)]);

      // --- 歌词高亮滚动
      let activeLine = -1;
      if (ps.lyric !== null) {
        for (let i = 0; i < ps.lyric.length; i++) {
          if (ps.lyric[i].time <= ps.currentTime + 0.25) activeLine = i;
        }
      }
      useEffect(() => {
        const box = lyricBoxRef.current;
        if (box === null || activeLine < 0) return;
        if (!autoScrollLyrics) return;
        const line = box.querySelectorAll('.mjx-lyricrow')[activeLine];
        if (line !== undefined) {
          const target = line.offsetTop - box.clientHeight / 2 + line.clientHeight / 2;
          box.scrollTop = Math.max(0, target);
        }
      }, [activeLine, ps.lyric, autoScrollLyrics]);

      useEffect(() => {
        if (!expanded && !detailsOpen && !settingsOpen) return undefined;
        const onKeyDown = (event) => {
          if (event.key === 'Escape') {
            if (settingsOpen) setSettingsOpen(false);
            else if (detailsOpen) setDetailsOpen(false);
            else setExpanded(false);
          }
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
      }, [expanded, detailsOpen, settingsOpen]);

      // ------------------------------------------------------------- render

      const resultList = () => {
        if (searching) return h('div', { className: 'mjx-empty' }, t('search.loading'));
        if (results === null) return h('div', { className: 'mjx-empty' }, t('search.empty'));
        if (results.length === 0) return h('div', { className: 'mjx-empty' }, t('search.none'));
        return results.map((track, index) => {
          const key = trackKey(track);
          const queued = queuedKeys.has(key);
          const justAdded = addedKeys.has(key);
          return h('div', { className: 'mjx-row', key: `${key}:${index}` },
            h('span', { className: 'mjx-art', 'aria-hidden': true }, h(IconNote, { size: 16 })),
            h('div', { className: 'mjx-main' },
              h('div', { className: 'mjx-name' }, track.name),
              h('div', { className: 'mjx-meta' }, `${track.artist.join(' / ')}${track.album ? ` · ${track.album}` : ''}`)),
            h('div', { className: 'mjx-actions' },
              h('button', {
                type: 'button', className: 'mjx-iconbtn',
                title: cachingKeys.has(key) ? 'Saving offline…' : 'Save audio locally',
                'aria-label': 'Save audio locally', disabled: cachingKeys.has(key),
                onClick: () => cacheTrack(track),
              }, h(IconDownload)),
              h('button', {
                type: 'button', className: 'mjx-iconbtn',
                title: justAdded || queued ? t('result.queued') : t('result.add'),
                'aria-label': t('result.add'), disabled: queued || justAdded,
                onClick: () => addTrack(track),
              }, h(IconPlay))));
        });
      };

      const queueList = () => {
        if (ps.queue.length === 0) return h('div', { className: 'mjx-empty' }, t('queue.empty'));
        return ps.queue.map((track, index) => {
          const isCurrent = index === ps.current;
          return h('div', {
            className: `mjx-row${isCurrent ? ' mjx-currentrow' : ''}`,
            key: `${trackKey(track)}:${index}`,
            draggable: true,
            onDragStart: () => setDragIndex(index),
            onDragOver: (event) => event.preventDefault(),
            onDrop: (event) => {
              event.preventDefault();
              if (dragIndex >= 0 && dragIndex !== index) queueAction('move', { index: dragIndex, to: index });
              setDragIndex(-1);
            },
            onDragEnd: () => setDragIndex(-1),
            onPointerUp: (event) => {
              if (event.pointerType !== 'touch' || dragIndex < 0) return;
              if (dragIndex !== index) queueAction('move', { index: dragIndex, to: index });
              setDragIndex(-1);
            },
            onPointerCancel: () => setDragIndex(-1),
          },
            h('span', {
              className: 'mjx-drag-handle', role: 'button', tabIndex: 0,
              title: 'Drag to reorder', 'aria-label': 'Drag to reorder',
              onPointerDown: (event) => {
                if (event.pointerType === 'touch') {
                  event.preventDefault();
                  setDragIndex(index);
                }
              },
            }, '⠿'),
            h('span', { className: 'mjx-index' }, index + 1),
            h('div', { className: 'mjx-main' },
              h('div', { className: `mjx-name${isCurrent ? ' mjx-currentname' : ''}` }, track.name),
              h('div', { className: 'mjx-meta' },
                `${track.artist.join(' / ')}${isCurrent ? ` · ${t('queue.now')}` : ''}`)),
            h('div', { className: 'mjx-actions' },
              h('button', {
                type: 'button', className: 'mjx-iconbtn',
                title: 'Save to library', 'aria-label': 'Save to library',
                onClick: () => saveTrackToLibrary(track),
              }, '♡'),
              !isCurrent && h('button', {
                type: 'button', className: 'mjx-button mjx-small mjx-ghost',
                title: t('player.play'), onClick: () => queueAction('play', { index }),
              }, h(IconPlay)),
              h('button', {
                type: 'button', className: 'mjx-button mjx-small mjx-ghost',
                title: t('queue.remove'), onClick: () => queueAction('remove', { index }),
              }, h(IconRemove))));
        });
      };

      const lyricSection = (immersive = false) => {
        if (!showLyric) return null;
        const className = 'mjx-lyrics' + (immersive ? ' mjx-lyrics-immersive' : '');
        const header = h('div', { className: 'mjx-lyrichead' },
          h('span', null, 'LYRICS'),
          h('span', { className: 'mjx-spacer' }),
          h('button', {
            type: 'button', className: 'mjx-button mjx-small mjx-ghost',
            'aria-pressed': autoScrollLyrics,
            onClick: () => setAutoScrollLyrics((value) => !value),
          }, autoScrollLyrics ? 'AUTO SCROLL ON' : 'AUTO SCROLL OFF'));
        if (ps.lyric === null) return h('div', { className, ref: lyricBoxRef }, header,
          h('div', { className: 'mjx-line' }, currentTrack ? t('lyric.none') : t('player.noTrack')));
        // Timestamped rows are seekable; the source LRC timeline remains authoritative.
        return h('div', {
          className, ref: lyricBoxRef,
          onWheel: () => setAutoScrollLyrics(false),
          onTouchMove: () => setAutoScrollLyrics(false),
        }, header,
          ps.lyric.map((line, index) => h('div', {
            className: `mjx-line mjx-lyricrow${index === activeLine ? ' mjx-lineactive' : ''}`,
            key: `${line.time}:${index}`,
            role: 'button',
            tabIndex: 0,
            title: 'Seek to lyric timestamp',
            onClick: () => player.seek(line.time),
            onKeyDown: (event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                player.seek(line.time);
              }
            },
          },
            h('div', { className: 'mjx-lineorigin' }, line.text),
            line.trans ? h('div', { className: 'mjx-linetrans' }, line.trans) : null)));
      };

      const playerMeta = () => {
        if (!currentTrack) return [t('player.noTrack')];
        const parts = [`${currentTrack.artist.join(' / ')} · ${currentTrack.source}`];
        if (ps.urlStatus === 'loading') parts.push(` · ${t('player.loading')}`);
        else if (ps.urlStatus === 'error') {
          parts.push(` · ${t('player.failed')}${ps.urlError ? ` (${ps.urlError}) ` : ' '}`);
          parts.push(h('button', {
            type: 'button', className: 'mjx-statuslink', onClick: () => player.retry(),
          }, t('player.retry')));
        } else if (ps.playing) {
          parts.push(` · ${t('player.background')}`);
        } else if (ps.playError) {
          parts.push(` · play(): ${ps.playError}`);
        }
        return parts;
      };

      return h('div', {
        className: `mjx-panel mjx-mode-${listeningMode}${ps.playing ? ' mjx-playing' : ''}${dynamicLighting ? ' mjx-dynamic-theme' : ''}`,
        style: {
          '--mjx-glow': dynamicLighting ? paletteGlow : 'rgba(185,125,78,.08)',
          '--mjx-accent-dynamic': paletteAccent,
        },
      },
        h('style', null, CSS),
        h('header', { className: 'mjx-header mjx-header-view-' + activeView },
          h('div', { className: 'mjx-titlewrap' },
            h('div', { className: 'mjx-title' }, 'MUSIC JOCKEY'),
            h('div', { className: 'mjx-sub' }, 'PREMIUM HI-FI MUSIC LOUNGE')),
          h('nav', { className: 'mjx-tabs', 'aria-label': 'Music pages' },
            [['discover', t('nav.discover')], ['play', t('nav.play')], ['library', t('nav.library')], ['queue', t('nav.queue')]].map(([view, label]) => h('button', { key: view, type: 'button', className: 'mjx-tab' + (activeView === view ? ' mjx-tab-active' : ''), 'aria-current': activeView === view ? 'page' : undefined, onClick: () => { setActiveView(view); if (view === 'library') refreshLibrary(); if (view === 'play') setShowLyric(true); } }, label, view === 'queue' ? h('span', { className: 'mjx-tab-count' }, String(ps.queue.length)) : null))),
          h('div', { className: 'mjx-searchbar' },
            h('input', {
              className: 'mjx-input', type: 'text', value: keyword, ref: searchInputRef,
              placeholder: t('search.placeholder'), 'aria-label': t('search.placeholder'),
              onChange: (event) => setKeyword(event.target.value),
              onKeyDown: (event) => { if (event.key === 'Enter') doSearch(); },
            }),
            h('select', {
              className: 'mjx-select', value: source, 'aria-label': 'source',
              onChange: (event) => setSource(event.target.value),
            }, SOURCES.map((item) => h('option', { key: item.id, value: item.id }, item.label))),
            h('select', {
              className: 'mjx-select', value: br, 'aria-label': 'quality',
              onChange: (event) => setBr(event.target.value),
            }, BRS.map((item) => h('option', { key: item.id, value: item.id }, item.label))),
            h('button', {
              type: 'button', className: 'mjx-button mjx-primary',
              disabled: searching || keyword.trim() === '', onClick: doSearch,
            }, searching ? t('search.loading') : t('search.button'))),
          h('div', { className: 'mjx-modebar', role: 'group', 'aria-label': 'Listening experience' },
            h('button', { type: 'button', className: 'mjx-mode', 'aria-pressed': listeningMode === 'vinyl', onClick: () => setListeningMode('vinyl') }, 'VINYL'),
            h('button', { type: 'button', className: 'mjx-mode', 'aria-pressed': listeningMode === 'ambient', onClick: () => { setListeningMode('ambient'); activateAmbient(); } }, 'AMBIENT'),
            h('button', { type: 'button', className: 'mjx-mode', 'aria-pressed': listeningMode === 'lyrics', onClick: () => { setListeningMode('lyrics'); setShowLyric(true); } }, 'LYRICS'),
            h('button', { type: 'button', className: 'mjx-mode', 'aria-pressed': dynamicLighting, onClick: () => setDynamicLighting((value) => !value), title: 'Dynamic album lighting' }, dynamicLighting ? 'LIGHT ON' : 'LIGHT OFF')),
          h('button', { type: 'button', className: 'mjx-button mjx-small', onClick: () => { setBackgroundDraft(customBackgroundUrl); setSettingsOpen(true); } }, 'SETTINGS')),
        h('div', { className: 'mjx-body mjx-view-' + activeView },
          h('section', { className: 'mjx-results', 'aria-label': t('search.results') },
            activeView === 'discover' && h(React.Fragment, null,
              h('div', { className: 'mjx-sectionhead' }, t('search.results'), results !== null && h('span', { className: 'mjx-count' }, String(results.length))),
              h('div', { className: 'mjx-list' }, resultList())),
            activeView === 'library' && h(React.Fragment, null,
              h('div', { className: 'mjx-pagehead' }, h('div', null, h('div', { className: 'mjx-eyebrow' }, 'YOUR COLLECTION'), h('h2', null, t('nav.library')), h('p', null, t('library.saved'))), h('span', { className: 'mjx-page-count' }, String(libraryItems.length) + ' TRACKS')),
              h('div', { className: 'mjx-library-toolbar' },
                h('button', { type: 'button', className: 'mjx-button mjx-primary', disabled: libraryItems.every((track) => track.cachedAudio) || cachingKeys.size > 0, onClick: cacheAllLibrary }, cachingKeys.size > 0 ? 'DOWNLOADING…' : 'DOWNLOAD ALL OFFLINE'),
                h('input', { className: 'mjx-input', value: playlistDraft, placeholder: 'Create a playlist…', 'aria-label': 'New playlist name', onChange: (event) => setPlaylistDraft(event.target.value), onKeyDown: (event) => { if (event.key === 'Enter') createPlaylist(); } }),
                h('button', { type: 'button', className: 'mjx-button mjx-primary', disabled: !playlistDraft.trim(), onClick: createPlaylist }, '+ CREATE PLAYLIST')),
              playlistItems.length > 0 && h('div', { className: 'mjx-playlist-grid' }, playlistItems.map((playlist) => h('div', { className: 'mjx-playlist-card', key: playlist.id }, h('span', { className: 'mjx-playlist-symbol' }, '♫'), h('div', null, h('strong', null, playlist.name), h('small', null, String((playlist.trackKeys || []).length) + ' tracks')), h('button', { type: 'button', className: 'mjx-iconbtn', title: 'Delete playlist', onClick: () => removePlaylist(playlist.id) }, h(IconTrash))))),
              libraryItems.length === 0 ? h('div', { className: 'mjx-empty mjx-library-empty' }, t('library.empty')) : h('div', { className: 'mjx-library-page-list' }, libraryItems.map((track) => h('div', { className: 'mjx-row', key: track.key }, h('span', { className: 'mjx-art' }, h(IconNote)), h('div', { className: 'mjx-main' }, h('div', { className: 'mjx-name' }, track.name), h('div', { className: 'mjx-meta' }, (track.artist || []).join(' / ')), h('div', { className: 'mjx-library-status' }, track.cachedAudio ? 'OFFLINE · ' + (track.cachedBytes / 1048576).toFixed(1) + ' MB' : 'NOT DOWNLOADED')), h('div', { className: 'mjx-actions' }, !track.cachedAudio && h('button', { type: 'button', className: 'mjx-iconbtn', title: 'Download for offline use', disabled: cachingKeys.has(track.key), onClick: () => cacheTrack(track) }, h(IconDownload)), h('button', { type: 'button', className: 'mjx-iconbtn', title: 'Play', onClick: () => playLibraryTrack(track) }, h(IconPlay)), playlistItems[0] && h('button', { type: 'button', className: 'mjx-iconbtn', title: 'Add to playlist', onClick: () => addToPlaylist(playlistItems[0].id, track.key) }, '+'), h('button', { type: 'button', className: 'mjx-iconbtn', title: 'Remove', onClick: () => removeLibraryTrack(track.key) }, h(IconTrash))))))),
            activeView === 'play' && h('div', { className: 'mjx-listening-page' },
              h('div', { className: 'mjx-listening-artwork' },
                ps.picUrl ? h('img', { src: ps.picUrl, alt: currentTrack ? currentTrack.name : 'Album artwork' }) : h(IconNote, { size: 58 }),
                h('div', { className: 'mjx-listening-track' }, currentTrack ? currentTrack.name : t('player.noTrack')),
                h('div', { className: 'mjx-listening-artist' }, currentTrack ? currentTrack.artist.join(' / ') : '')),
              h('div', { className: 'mjx-listening-lyrics' }, lyricSection())),
            activeView === 'queue' && h(React.Fragment, null,
              h('div', { className: 'mjx-pagehead' }, h('div', null, h('div', { className: 'mjx-eyebrow' }, 'UP NEXT'), h('h2', null, t('nav.queue')), h('p', null, 'Drag tracks to reorder your listening session.')), h('span', { className: 'mjx-page-count' }, String(ps.queue.length) + ' TRACKS')),
              h('div', { className: 'mjx-queue-toolbar' }, h('span', null, 'PLAYING ORDER'), h('button', { type: 'button', className: 'mjx-button mjx-small', disabled: ps.queue.length === 0, onClick: () => queueAction('clear', {}) }, t('queue.clear'))),
              h('div', { className: 'mjx-queue-page-list' }, queueList()))),
          !expanded && activeView === 'discover' && lyricSection()),
        notice !== null && h('div', { className: 'mjx-notice' },
          notice,
          h('span', { className: 'mjx-spacer' }),
          h('button', { type: 'button', className: 'mjx-statuslink', onClick: () => setNotice(null) }, '×')),
        h('footer', { className: 'mjx-player' },
          h('span', { className: 'mjx-cover', 'aria-hidden': true },
            ps.picUrl !== null ? h('img', { src: ps.picUrl, alt: '' }) : h(IconNote, { size: 20 })),
          h('div', { className: 'mjx-track' },
            h('div', { className: 'mjx-name' }, currentTrack ? currentTrack.name : t('player.noTrack')),
            h('div', { className: 'mjx-meta' }, playerMeta())),
          h('div', { className: 'mjx-controls' },
            h('button', {
              type: 'button', className: 'mjx-iconbtn',
              disabled: ps.current <= 0, title: t('player.prev'), 'aria-label': t('player.prev'),
              onClick: () => skip(-1),
            }, h(IconPrev)),
            h('button', {
              type: 'button', className: 'mjx-iconbtn mjx-play',
              disabled: !currentTrack, title: ps.playing ? t('player.pause') : t('player.play'),
              'aria-label': ps.playing ? t('player.pause') : t('player.play'),
              onClick: () => player.togglePlay(),
            }, ps.playing ? h(IconPause) : h(IconPlay)),
            h('button', {
              type: 'button', className: 'mjx-iconbtn',
              disabled: ps.current < 0 || ps.current >= ps.queue.length - 1,
              title: t('player.next'), 'aria-label': t('player.next'),
              onClick: () => skip(1),
            }, h(IconNext)),
            h('button', {
              type: 'button', className: 'mjx-iconbtn',
              title: t('player.lyric'), 'aria-label': t('player.lyric'),
              'aria-pressed': showLyric, onClick: () => { setShowLyric((value) => !value); setListeningMode('lyrics'); },
            }, h(IconLyric)),
            h('button', {
              type: 'button', className: 'mjx-iconbtn',
              title: 'Track details', 'aria-label': 'Track details',
              disabled: !currentTrack, onClick: () => setDetailsOpen(true),
            }, 'i'),
            h('button', {
              type: 'button', className: 'mjx-iconbtn',
              title: 'Expand player', 'aria-label': 'Expand player',
              disabled: !currentTrack, onClick: () => setExpanded(true),
            }, '⤢')),
          h('div', { className: 'mjx-progress' },
            h('span', null, fmtTime(ps.currentTime)),
            h('input', {
              className: 'mjx-range', type: 'range', min: 0,
              max: Math.max(ps.duration || 0, 0.1), step: 0.5, value: Math.min(ps.currentTime, ps.duration || 0),
              'aria-label': t('player.play'), onChange: (event) => player.seek(Number(event.target.value)),
            }),
            h('span', null, fmtTime(ps.duration))),
          h('div', { className: 'mjx-vol' },
            h(IconVolume),
            h('input', {
              className: 'mjx-range', type: 'range', min: 0, max: 100, step: 1, value: ps.volume,
              'aria-label': t('player.volume'), onChange: (event) => player.setVolume(Number(event.target.value)),
            })),
          h('span', { className: 'mjx-attribution', title: t('attribution') }, t('attribution'))),
        libraryOpen && h('div', {
          className: 'mjx-drawer-backdrop',
          role: 'presentation',
          onClick: () => setLibraryOpen(false),
        }, h('aside', {
          className: 'mjx-details-drawer mjx-library-drawer',
          role: 'dialog', 'aria-modal': true, 'aria-label': 'Local music library',
          onClick: (event) => event.stopPropagation(),
        },
          h('div', { className: 'mjx-details-head' },
            h('div', null, 'MY MUSIC'),
            h('button', { type: 'button', className: 'mjx-iconbtn', title: 'Close library', 'aria-label': 'Close library', onClick: () => setLibraryOpen(false) }, '×')),
          h('div', { className: 'mjx-library-summary' },
            h('strong', null, String(libraryItems.length)),
            h('span', null, 'Saved tracks')),
          h('div', { className: 'mjx-playlist-create' },
            h('input', { className: 'mjx-input', value: playlistDraft, placeholder: 'New playlist name', 'aria-label': 'New playlist name', onChange: (event) => setPlaylistDraft(event.target.value), onKeyDown: (event) => { if (event.key === 'Enter') createPlaylist(); } }),
            h('button', { type: 'button', className: 'mjx-iconbtn', title: 'Create playlist', 'aria-label': 'Create playlist', disabled: !playlistDraft.trim(), onClick: createPlaylist }, '+')),
          playlistItems.length > 0 && h('div', { className: 'mjx-playlist-list' },
            h('div', { className: 'mjx-details-section' }, 'PLAYLISTS'),
            playlistItems.map((playlist) => h('div', { className: 'mjx-playlist-row', key: playlist.id },
              h('span', null, playlist.name),
              h('span', { className: 'mjx-count' }, String((playlist.trackKeys || []).length)),
              h('button', { type: 'button', className: 'mjx-iconbtn', title: 'Delete playlist', 'aria-label': 'Delete playlist', onClick: () => removePlaylist(playlist.id) }, h(IconTrash))))),
          libraryItems.length === 0
            ? h('div', { className: 'mjx-empty' }, 'Your local library is empty. Save a track from search to keep it here.')
            : h('div', { className: 'mjx-library-list' }, libraryItems.map((track) =>
                h('div', { className: 'mjx-row', key: track.key },
                  h('div', { className: 'mjx-main' },
                    h('div', { className: 'mjx-name' }, track.name),
                    h('div', { className: 'mjx-meta' }, (track.artist || []).join(' / ')),
                    h('div', { className: 'mjx-library-status' }, track.cachedAudio ? 'OFFLINE · ' + (track.cachedBytes / 1048576).toFixed(1) + ' MB' : 'NOT DOWNLOADED')),
                  h('div', { className: 'mjx-actions' },
                    h('button', { type: 'button', className: 'mjx-iconbtn', title: 'Play', 'aria-label': 'Play', onClick: () => playLibraryTrack(track) }, h(IconPlay)),
                    playlistItems[0] && h('button', { type: 'button', className: 'mjx-iconbtn', title: 'Add to ' + playlistItems[0].name, 'aria-label': 'Add to playlist', onClick: () => addToPlaylist(playlistItems[0].id, track.key) }, '+'),
                    h('button', { type: 'button', className: 'mjx-iconbtn', title: 'Remove from library', 'aria-label': 'Remove from library', onClick: () => removeLibraryTrack(track.key) }, h(IconTrash)))))))),
        settingsOpen && h('div', {
          className: 'mjx-drawer-backdrop',
          role: 'presentation',
          onClick: () => setSettingsOpen(false),
        }, h('aside', {
          className: 'mjx-details-drawer',
          role: 'dialog',
          'aria-modal': true,
          'aria-label': 'Listening Room settings',
          onClick: (event) => event.stopPropagation(),
        },
          h('div', { className: 'mjx-details-head' },
            h('div', null, 'LISTENING ROOM'),
            h('button', { type: 'button', className: 'mjx-button mjx-small', onClick: () => setSettingsOpen(false) }, 'Close ×')),
          h('div', { className: 'mjx-settings-group' },
            h('div', { className: 'mjx-details-section' }, 'LISTENING MODE'),
            h('div', { className: 'mjx-settings-buttons' },
              ['vinyl', 'ambient', 'lyrics'].map((mode) => h('button', {
                key: mode, type: 'button', className: 'mjx-mode',
                'aria-pressed': listeningMode === mode,
                onClick: () => {
                  setListeningMode(mode);
                  if (mode === 'lyrics') setShowLyric(true);
                  if (mode === 'ambient') activateAmbient();
                },
              }, mode.toUpperCase())))),
          h('div', { className: 'mjx-settings-group' },
            h('div', { className: 'mjx-details-section' }, 'DISPLAY'),
            h('label', { className: 'mjx-setting-row' },
              h('span', null, 'Dynamic album lighting'),
              h('input', { type: 'checkbox', checked: dynamicLighting, onChange: (event) => setDynamicLighting(event.target.checked) })),
            h('label', { className: 'mjx-setting-row' },
              h('span', null, 'Automatic lyric scrolling'),
              h('input', { type: 'checkbox', checked: autoScrollLyrics, onChange: (event) => setAutoScrollLyrics(event.target.checked) }))),
          h('div', { className: 'mjx-settings-group' },
            h('div', { className: 'mjx-details-section' }, 'CUSTOM FULL PLAYER BACKGROUND'),
            h('input', {
              className: 'mjx-input', type: 'url', value: backgroundDraft,
              placeholder: 'https://example.com/your-image.jpg',
              onChange: (event) => setBackgroundDraft(event.target.value),
              'aria-label': 'Custom background image URL',
            }),
            h('div', { className: 'mjx-settings-buttons' },
              h('button', { type: 'button', className: 'mjx-button mjx-primary', onClick: applyCustomBackground }, 'APPLY BACKGROUND'),
              h('button', { type: 'button', className: 'mjx-button', onClick: () => { setBackgroundDraft(''); setCustomBackgroundUrl(''); } }, 'RESET'))),
          h('div', { className: 'mjx-settings-group' },
            h('div', { className: 'mjx-details-section' }, 'KEYBOARD SHORTCUTS'),
            h('div', { className: 'mjx-shortcut-row' }, h('kbd', null, 'Space'), 'Play / Pause'),
            h('div', { className: 'mjx-shortcut-row' }, h('kbd', null, '← / →'), 'Seek ±5 seconds'),
            h('div', { className: 'mjx-shortcut-row' }, h('kbd', null, 'Ctrl / Alt + ← / →'), 'Previous / Next track'),
            h('div', { className: 'mjx-shortcut-row' }, h('kbd', null, '↑ / ↓'), 'Volume ±5'),
            h('div', { className: 'mjx-shortcut-row' }, h('kbd', null, 'M'), 'Mute / Restore volume'),
            h('div', { className: 'mjx-shortcut-row' }, h('kbd', null, '/'), 'Focus search'),
            h('div', { className: 'mjx-shortcut-row' }, h('kbd', null, 'Esc'), 'Close drawer / full player')))),
        detailsOpen && h('div', {
          className: 'mjx-drawer-backdrop',
          role: 'presentation',
          onClick: () => setDetailsOpen(false),
        }, h('aside', {
          className: 'mjx-details-drawer',
          role: 'dialog',
          'aria-modal': true,
          'aria-label': 'Track and audio details',
          onClick: (event) => event.stopPropagation(),
        },
          h('div', { className: 'mjx-details-head' },
            h('div', null, t('details.title')),
            h('button', { type: 'button', className: 'mjx-button mjx-small', onClick: () => setDetailsOpen(false) }, 'Close ×')),
          h('div', { className: 'mjx-details-art' },
            ps.picUrl ? h('img', { src: ps.picUrl, alt: currentTrack ? currentTrack.name : '' }) : h(IconNote, { size: 34 })),
          h('div', { className: 'mjx-details-title' }, currentTrack ? currentTrack.name : t('player.noTrack')),
          h('div', { className: 'mjx-details-artist' }, currentTrack ? currentTrack.artist.join(' / ') : ''),
          h('div', { className: 'mjx-details-section' }, t('details.trackInfo')),
          h('div', { className: 'mjx-details-row' }, h('span', null, t('details.album')), h('strong', null, currentTrack && currentTrack.album ? currentTrack.album : 'Not provided')),
          h('div', { className: 'mjx-details-row' }, h('span', null, t('details.source')), h('strong', null, currentTrack ? currentTrack.source : '—')),
          h('div', { className: 'mjx-details-section' }, t('details.audio')),
          h('div', { className: 'mjx-details-row' }, h('span', null, t('details.requestedQuality')), h('strong', null, (BRS.find((item) => item.id === ps.requestedQuality) || {}).label || ps.requestedQuality)),
          h('div', { className: 'mjx-details-row' }, h('span', null, t('details.resolvedQuality')), h('strong', null, ps.resolvedQuality === null ? 'Not reported' : ((BRS.find((item) => item.id === String(ps.resolvedQuality)) || {}).label || String(ps.resolvedQuality)))),
          h('div', { className: 'mjx-details-row' }, h('span', null, 'Audio size'), h('strong', null, ps.audioSize !== null && ps.audioSize !== '' ? String(ps.audioSize) : 'Not reported')),
          h('div', { className: 'mjx-details-row' }, h('span', null, t('details.codec')), h('strong', null, t('details.notProvided'))),
          h('div', { className: 'mjx-details-row' }, h('span', null, t('details.sampleRate')), h('strong', null, t('details.notProvided'))),
          h('div', { className: 'mjx-details-row' }, h('span', null, t('details.bitDepth')), h('strong', null, t('details.notProvided'))),
          h('div', { className: 'mjx-details-note' }, 'The selected quality is a request to the music source. Actual codec, sample rate and bit depth are shown only when the source exposes verifiable metadata.'))),
        expanded && h('div', {
          className: 'mjx-fullscreen' + (ps.playing ? ' mjx-playing' : ''),
          role: 'dialog',
          'aria-modal': true,
          'aria-label': 'Full player',
          style: customBackgroundUrl ? {
            backgroundImage: 'linear-gradient(rgba(20,22,26,.78),rgba(20,22,26,.88)), url("' + customBackgroundUrl.replace(/["\\\n\r]/g, '') + '")',
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          } : undefined,
        },
          h('button', { type: 'button', className: 'mjx-button mjx-fullclose', onClick: () => setExpanded(false) }, 'Close ×'),
          h('div', { className: 'mjx-fullmodes' },
            h('button', { type: 'button', className: 'mjx-mode', 'aria-pressed': listeningMode === 'vinyl', onClick: () => setListeningMode('vinyl') }, 'VINYL'),
            h('button', { type: 'button', className: 'mjx-mode', 'aria-pressed': listeningMode === 'ambient', onClick: () => { setListeningMode('ambient'); activateAmbient(); } }, 'AMBIENT'),
            h('button', { type: 'button', className: 'mjx-mode', 'aria-pressed': listeningMode === 'lyrics', onClick: () => { setListeningMode('lyrics'); setShowLyric(true); } }, 'LYRICS')),
          listeningMode === 'lyrics'
            ? h('div', { className: 'mjx-fulllyricstage' }, lyricSection(true))
            : listeningMode === 'ambient'
              ? h('div', { className: 'mjx-fullvisualizer' },
                  h('canvas', { ref: fullscreenCanvasRef, role: 'img', 'aria-label': 'Live audio frequency spectrum and waveform' }),
                  h('span', { className: 'mjx-fullvisualizer-label' }, visualizerStatus === 'ready' ? 'LIVE AUDIO VISUALIZATION' : visualizerStatus === 'unavailable' ? 'LIVE ANALYSIS UNAVAILABLE' : 'AUDIO VISUALIZER'))
              : h('div', { className: 'mjx-fullvinyl', 'aria-hidden': true },
                  ps.picUrl ? h('img', { src: ps.picUrl, alt: '' }) : h(IconNote, { size: 54 })),
          h('div', { className: 'mjx-fulltitle' }, currentTrack ? currentTrack.name : t('player.noTrack')),
          h('div', { className: 'mjx-fullmeta' }, currentTrack ? currentTrack.artist.join(' / ') : ''),
          h('div', { className: 'mjx-fullcontrols' },
            h('button', { type: 'button', className: 'mjx-iconbtn', disabled: ps.current <= 0, onClick: () => skip(-1), title: t('player.prev') }, h(IconPrev)),
            h('button', { type: 'button', className: 'mjx-iconbtn mjx-play', disabled: !currentTrack, onClick: () => player.togglePlay(), title: ps.playing ? t('player.pause') : t('player.play') }, ps.playing ? h(IconPause) : h(IconPlay)),
            h('button', { type: 'button', className: 'mjx-iconbtn', disabled: ps.current < 0 || ps.current >= ps.queue.length - 1, onClick: () => skip(1), title: t('player.next') }, h(IconNext))),
          h('div', { className: 'mjx-fullprogress' },
            h('span', null, fmtTime(ps.currentTime)),
            h('input', { className: 'mjx-range', type: 'range', min: 0, max: Math.max(ps.duration || 0, 0.1), step: .5, value: Math.min(ps.currentTime, ps.duration || 0), onChange: (event) => player.seek(Number(event.target.value)) }),
            h('span', null, fmtTime(ps.duration))),
          listeningMode !== 'lyrics' && h('div', { className: 'mjx-fulllyrics' }, lyricSection(true))));

    }

    // ------------------------------------------------------------------ apply

    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'music-jockey: dictionaries');

      // Register the launcher in DSH's native global-panel list. The sidebar
      // id must exactly match the main slot key so selecting the row opens this panel.
      ctx.effect(() => ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
        name: 'sidebar.panellist',
        id: 'music-jockey',
        order: 10,
        label: () => ctx.locale.bind(NS)('panel.label'),
        locale: NS,
      }, PanelIcon)), 'music-jockey: pinned sidebar entry');

      ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
        name: 'main',
        key: 'music-jockey',
        label: () => ctx.locale.bind(NS)('panel.label'),
        locale: NS,
        inject: () => ({}),
      }, () => h(MusicPanel, { ctx }))), 'music-jockey: main panel');
    }

    return { inject: ['slots', 'locale'], apply };
  },
});
