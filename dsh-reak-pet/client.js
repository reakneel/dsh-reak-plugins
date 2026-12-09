window.__ModuleLoader__.load({
  id: 'dsh-fat-fish-pet',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useCallback, useEffect, useMemo, useRef, useState } = React;

    const NS = 'fat-fish';
    const API = '/fat-fish/api';

    /** Simplified Chinese dictionary; also the key-set reference. */
    const zh = {
      'pet.aria': '肥鱼桌宠。点一下叫出工作台，拖动可以换位置，右键打开设置。',
      'bubble.working': '干活中…',
      'bubble.waiting': '等你回话哦',
      'bubble.celebrate': '搞定啦！',
      'bubble.sleep': '呼…呼…',
      'bubble.hello.1': '啵啵~',
      'bubble.hello.2': '在呢在呢',
      'bubble.hello.3': '摸摸鱼头',
      'bubble.hello.4': '今天也一起加油',
      'menu.title': '肥鱼设置',
      'menu.size': '大小',
      'menu.size.small': '小',
      'menu.size.medium': '中',
      'menu.size.large': '大',
      'menu.hide': '先躲起来',
      'menu.restore': '叫回肥鱼',
      'state.idle': '发呆',
      'state.working': '干活中',
      'state.waiting': '等你回话',
      'state.celebrate': '庆祝',
      'state.sleep': '打盹',
      'panel.title': '肥鱼工作台',
      'panel.empty': '还没有工单。把活儿丢给肥鱼吧。',
      'panel.placeholder': '交给肥鱼一件事…',
      'panel.send': '派活',
      'panel.busy': '派活中…',
      'panel.close': '收起工作台',
      'panel.pause': '暂停处理',
      'panel.resume': '恢复处理',
      'panel.offline': '宿主还没准备好，稍等一下…',
      'panel.failed': '操作失败：',
      'panel.hint': 'Enter 派活 · Shift+Enter 换行',
      'panel.source.panel': '面板',
      'panel.source.handoff': '巡检移交',
      'tab.open': '进行中',
      'tab.person': '待人工',
      'tab.ended': '已结束',
      'stage.working': '执行中',
      'stage.working/queued': '排队中',
      'stage.person/answer': '等你回答',
      'stage.person/review': '待你看结果',
      'stage.person/blocked': '受阻',
      'stage.person/failed': '失败',
      'stage.idle': '等新消息',
      'stage.ended': '已结束',
      'detail.title': '工单详情',
      'detail.summary': '最近报告',
      'detail.mandate': '授权范围',
      'detail.answerPlaceholder': '回答它的问题…',
      'detail.answer': '回答',
      'detail.stop': '停止',
      'detail.retry': '重试',
      'detail.status': '问进度',
      'detail.none': '选一个工单看看细节。',
      'detail.unread': '未读追问',
      'voice.on': '声音：开',
      'voice.off': '声音：关',
      'voice.mute': '静音，别再念了',
      'voice.unmute': '打开声音，念给我听'
    };

    /** English dictionary, complete against the zh key set. */
    const en = {
      'pet.aria': 'Fat fish pet. Click for its workbench, drag to move, right-click for settings.',
      'bubble.working': 'Working hard…',
      'bubble.waiting': 'Waiting on you',
      'bubble.celebrate': 'All done!',
      'bubble.sleep': 'Zzz…',
      'bubble.hello.1': 'Blub blub~',
      'bubble.hello.2': 'Right here',
      'bubble.hello.3': 'Pat the fish',
      'bubble.hello.4': 'Let us get things done',
      'menu.title': 'Fat fish settings',
      'menu.size': 'Size',
      'menu.size.small': 'S',
      'menu.size.medium': 'M',
      'menu.size.large': 'L',
      'menu.hide': 'Hide for now',
      'menu.restore': 'Bring the fish back',
      'state.idle': 'Idle',
      'state.working': 'Working',
      'state.waiting': 'Waiting',
      'state.celebrate': 'Celebrating',
      'state.sleep': 'Napping',
      'panel.title': 'Fish workbench',
      'panel.empty': 'No tickets yet. Give the fish a job.',
      'panel.placeholder': 'Hand the fish a task…',
      'panel.send': 'Assign',
      'panel.busy': 'Assigning…',
      'panel.close': 'Close workbench',
      'panel.pause': 'Pause processing',
      'panel.resume': 'Resume processing',
      'panel.offline': 'Host is not ready yet…',
      'panel.failed': 'Failed: ',
      'panel.hint': 'Enter assigns · Shift+Enter for a new line',
      'panel.source.panel': 'Panel',
      'panel.source.handoff': 'Handoff',
      'tab.open': 'Active',
      'tab.person': 'Needs you',
      'tab.ended': 'Done',
      'stage.working': 'Working',
      'stage.working/queued': 'Queued',
      'stage.person/answer': 'Needs your answer',
      'stage.person/review': 'Needs your review',
      'stage.person/blocked': 'Blocked',
      'stage.person/failed': 'Failed',
      'stage.idle': 'Waiting for a trigger',
      'stage.ended': 'Ended',
      'detail.title': 'Ticket detail',
      'detail.summary': 'Latest report',
      'detail.mandate': 'Mandate',
      'detail.answerPlaceholder': 'Answer its question…',
      'detail.answer': 'Answer',
      'detail.stop': 'Stop',
      'detail.retry': 'Retry',
      'detail.status': 'Ask status',
      'detail.none': 'Pick a ticket to see its details.',
      'detail.unread': 'Unread follow-ups',
      'voice.on': 'Voice: on',
      'voice.off': 'Voice: off',
      'voice.mute': 'Mute the fish',
      'voice.unmute': 'Let the fish talk'
    };

    const SIZES = [
      { id: 's', width: 66, key: 'menu.size.small' },
      { id: 'm', width: 94, key: 'menu.size.medium' },
      { id: 'l', width: 132, key: 'menu.size.large' }
    ];
    const DEFAULT_SIZE = 'm';
    const ART_RATIO = 100 / 112;

    const STORE_POS = 'dsh.fat-fish.position';
    const STORE_SIZE = 'dsh.fat-fish.size';
    const STORE_HIDDEN = 'dsh.fat-fish.hidden';
    const STORE_VOICE = 'dsh.fat-fish.voice';

    const CELEBRATE_MS = 4200;
    const SPEECH_MS = 2600;
    const SLEEP_AFTER_MS = 75000;
    const TICK_MS = 500;
    const POLL_MS = 2000;

    const CSS = [
      '.ffp-root{position:absolute;inset:0;pointer-events:none;font-family:inherit}',
      '.ffp-pet{position:absolute;left:0;top:0;pointer-events:auto;touch-action:none;',
      '-webkit-user-select:none;user-select:none;cursor:grab;will-change:transform}',
      '.ffp-pet[data-dragging="true"]{cursor:grabbing}',
      '.ffp-stage{display:block;margin:0;padding:0;border:0;background:none;color:inherit;',
      'font:inherit;text-align:inherit;appearance:none}',
      '.ffp-stage:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:6px;border-radius:999px}',
      '.ffp-bob{display:block;transform-origin:50% 72%}',
      '.ffp-flip{animation:ffp-flip .9s cubic-bezier(.34,1.4,.5,1) 1}',
      '.ffp-svg{display:block;width:100%;height:auto;overflow:visible;',
      'filter:drop-shadow(0 8px 12px rgba(24,14,6,.22))}',
      '.ffp-tail{transform-box:view-box;transform-origin:26px 58px;animation:ffp-tail 3.2s ease-in-out infinite}',
      '.ffp-eye-open,.ffp-eye-shut{transition:opacity .18s ease}',
      '.ffp-eye-shut{opacity:0}',
      '[data-state="sleep"] .ffp-eye-open{opacity:0}',
      '[data-state="sleep"] .ffp-eye-shut{opacity:1}',
      '[data-state="idle"] .ffp-bob{animation:ffp-bob 4.8s ease-in-out infinite}',
      '[data-state="working"] .ffp-bob{animation:ffp-swim 2s ease-in-out infinite}',
      '[data-state="working"] .ffp-tail{animation-duration:.66s}',
      '[data-state="waiting"] .ffp-bob{animation:ffp-peer 2.8s ease-in-out infinite}',
      '[data-state="waiting"] .ffp-tail{animation-duration:1.5s}',
      '[data-state="celebrate"] .ffp-bob{animation:ffp-jump .78s ease-in-out infinite}',
      '[data-state="celebrate"] .ffp-tail{animation-duration:.42s}',
      '[data-state="sleep"] .ffp-bob{animation:ffp-breathe 6s ease-in-out infinite}',
      '[data-state="sleep"] .ffp-tail{animation-duration:6s}',
      '.ffp-bubble{position:absolute;left:50%;bottom:calc(100% - 4px);transform:translateX(-50%);',
      'max-width:min(240px,60vw);padding:7px 11px;border-radius:12px;background:var(--dsw-alias-bg-overlay);',
      'color:var(--dsw-alias-label-primary);border:1px solid var(--dsw-alias-border-l1);',
      'box-shadow:0 8px 24px rgba(0,0,0,.18);font-size:12.5px;line-height:1.45;white-space:nowrap;',
      'pointer-events:none;animation:ffp-pop .2s ease-out}',
      '.ffp-badge{position:absolute;right:-2px;top:-6px;min-width:20px;height:20px;padding:0 5px;border-radius:10px;',
      'display:grid;place-items:center;font-size:11px;font-weight:700;line-height:1;',
      'background:var(--dsw-alias-state-warn-primary);color:#fff;box-shadow:0 2px 8px rgba(0,0,0,.22);',
      'animation:ffp-pulse 1.6s ease-in-out infinite;pointer-events:none}',
      '.ffp-zzz{position:absolute;right:-2px;top:-10px;font-size:13px;font-weight:700;letter-spacing:1px;',
      'color:var(--dsw-alias-label-secondary);animation:ffp-zzz 2.6s ease-in-out infinite;pointer-events:none}',
      '.ffp-spark{position:absolute;width:16px;height:16px;border-radius:50%;pointer-events:none;',
      'background:radial-gradient(circle at 50% 50%,#FFE07A 0 26%,rgba(255,224,122,0) 72%);',
      'animation:ffp-spark 1.3s ease-in-out infinite}',
      '.ffp-menu{position:absolute;right:0;bottom:calc(100% + 10px);min-width:178px;padding:8px;',
      'border-radius:12px;background:var(--dsw-alias-bg-overlay);border:1px solid var(--dsw-alias-border-l1);',
      'box-shadow:0 14px 34px rgba(0,0,0,.24);display:flex;flex-direction:column;gap:6px;',
      'pointer-events:auto;animation:ffp-pop .16s ease-out}',
      '.ffp-menu-title{font-size:11px;font-weight:600;color:var(--dsw-alias-label-secondary);padding:2px 4px 0}',
      '.ffp-menu-label{font-size:11px;color:var(--dsw-alias-label-secondary);padding:4px 4px 0}',
      '.ffp-menu-row{display:flex;gap:4px;padding:0 2px 2px}',
      '.ffp-menu-btn{appearance:none;border:1px solid transparent;background:transparent;',
      'color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;padding:5px 9px;border-radius:8px;',
      'cursor:pointer;text-align:left;line-height:1.3}',
      '.ffp-menu-btn:hover{background:var(--dsw-alias-bg-layer-2)}',
      '.ffp-menu-btn[aria-pressed="true"]{border-color:var(--dsw-alias-brand-primary);',
      'color:var(--dsw-alias-brand-primary)}',
      '.ffp-menu-row .ffp-menu-btn{flex:1;text-align:center}',
      '.ffp-restore{position:absolute;right:16px;bottom:16px;pointer-events:auto;display:flex;',
      'align-items:center;gap:7px;padding:6px 12px 6px 8px;border-radius:999px;',
      'border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-overlay);',
      'color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;cursor:pointer;',
      'box-shadow:0 8px 20px rgba(0,0,0,.16)}',
      '.ffp-restore:hover{background:var(--dsw-alias-bg-layer-2)}',
      '@keyframes ffp-bob{0%,100%{transform:translateY(-3px) rotate(-1deg)}50%{transform:translateY(4px) rotate(1deg)}}',
      '@keyframes ffp-swim{0%,100%{transform:translate(0,0) rotate(-2deg)}25%{transform:translate(7px,-3px) rotate(1deg)}',
      '50%{transform:translate(0,2px) rotate(2deg)}75%{transform:translate(-7px,-2px) rotate(-1deg)}}',
      '@keyframes ffp-peer{0%,100%{transform:translateY(0) rotate(0)}50%{transform:translateY(-6px) rotate(4deg)}}',
      '@keyframes ffp-jump{0%,100%{transform:translateY(0) scale(1,1)}30%{transform:translateY(-14px) scale(.97,1.05)}',
      '60%{transform:translateY(0) scale(1.05,.95)}}',
      '@keyframes ffp-breathe{0%,100%{transform:scale(1,1)}50%{transform:scale(1.02,1.05)}}',
      '@keyframes ffp-tail{0%,100%{transform:rotate(-9deg)}50%{transform:rotate(11deg)}}',
      '@keyframes ffp-flip{0%{transform:rotate(0) scale(1)}35%{transform:rotate(-12deg) scale(1.08)}',
      '70%{transform:rotate(10deg) scale(1.04)}100%{transform:rotate(0) scale(1)}}',
      '@keyframes ffp-pop{0%{opacity:0;transform:translateX(-50%) translateY(4px) scale(.94)}',
      '100%{opacity:1;transform:translateX(-50%) translateY(0) scale(1)}}',
      '@keyframes ffp-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.12)}}',
      '@keyframes ffp-zzz{0%{opacity:0;transform:translateY(6px) scale(.8)}40%{opacity:1}',
      '100%{opacity:0;transform:translateY(-14px) scale(1.1)}}',
      '@keyframes ffp-spark{0%,100%{transform:scale(.35);opacity:0}40%{transform:scale(1);opacity:1}',
      '75%{opacity:.55}}',
      '.ffp-panel{position:absolute;right:0;bottom:calc(100% + 12px);width:380px;max-width:82vw;',
      'border-radius:14px;background:var(--dsw-alias-bg-overlay);border:1px solid var(--dsw-alias-border-l1);',
      'box-shadow:0 18px 44px rgba(0,0,0,.28);display:flex;flex-direction:column;overflow:hidden;',
      'pointer-events:auto;cursor:default;user-select:text;animation:ffp-rise .16s ease-out}',
      '.ffp-panel-head{display:flex;align-items:center;gap:8px;padding:9px 10px;',
      'border-bottom:1px solid var(--dsw-alias-border-l1)}',
      '.ffp-panel-title{flex:1;min-width:0;font-size:12px;font-weight:600;color:var(--dsw-alias-label-primary);',
      'overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.ffp-panel-state{font-size:11px;color:var(--dsw-alias-label-secondary);white-space:nowrap}',
      '.ffp-panel-btn{appearance:none;border:1px solid transparent;background:transparent;color:var(--dsw-alias-label-secondary);',
      'font:inherit;font-size:11px;padding:3px 6px;border-radius:7px;cursor:pointer;line-height:1.2}',
      '.ffp-panel-btn:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}',
      '.ffp-tabs{display:flex;gap:4px;padding:7px 8px 0}',
      '.ffp-tab{appearance:none;border:1px solid transparent;background:transparent;color:var(--dsw-alias-label-secondary);',
      'font:inherit;font-size:11px;padding:5px 8px;border-radius:7px;cursor:pointer}',
      '.ffp-tab[aria-selected="true"]{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}',
      '.ffp-list{max-height:180px;overflow:auto;padding:6px 8px;display:flex;flex-direction:column;gap:4px}',
      '.ffp-ticket{appearance:none;border:1px solid transparent;background:transparent;text-align:left;',
      'border-radius:8px;padding:6px 8px;color:var(--dsw-alias-label-primary);font:inherit;cursor:pointer;',
      'display:flex;flex-direction:column;gap:3px}',
      '.ffp-ticket:hover{background:var(--dsw-alias-bg-layer-2)}',
      '.ffp-ticket[data-selected="true"]{border-color:var(--dsw-alias-brand-primary)}',
      '.ffp-ticket-title{font-size:12px;line-height:1.4;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%}',
      '.ffp-meta{display:flex;gap:8px;font-size:10.5px;color:var(--dsw-alias-label-secondary)}',
      '.ffp-detail{padding:8px 10px;border-top:1px solid var(--dsw-alias-border-l1);',
      'font-size:11.5px;line-height:1.55;color:var(--dsw-alias-label-primary);max-height:190px;overflow:auto}',
      '.ffp-detail-label{color:var(--dsw-alias-label-secondary);font-size:10.5px;margin-top:6px}',
      '.ffp-question{padding:8px;border-radius:8px;background:var(--dsw-alias-bg-layer-2);margin-top:6px}',
      '.ffp-actions{display:flex;gap:6px;flex-wrap:wrap;padding:7px 10px 0}',
      '.ffp-btn{appearance:none;border:1px solid var(--dsw-alias-border-l1);background:transparent;',
      'color:var(--dsw-alias-label-primary);font:inherit;font-size:11px;padding:4px 8px;border-radius:7px;cursor:pointer}',
      '.ffp-btn:hover{background:var(--dsw-alias-bg-layer-2)}',
      '.ffp-note{padding:0 10px 8px;font-size:11px;line-height:1.5;color:var(--dsw-alias-state-error-primary)}',
      '.ffp-compose{display:flex;align-items:flex-end;gap:6px;padding:8px;',
      'border-top:1px solid var(--dsw-alias-border-l1)}',
      '.ffp-input{flex:1;min-height:32px;max-height:96px;resize:none;border-radius:9px;',
      'border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base);',
      'color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:1.5;',
      'padding:7px 9px;outline:none}',
      '.ffp-input:focus{border-color:var(--dsw-alias-brand-primary)}',
      '.ffp-select{border-radius:9px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base);',
      'color:var(--dsw-alias-label-primary);font:inherit;font-size:11px;padding:7px 4px;outline:none}',
      '.ffp-send{appearance:none;border:1px solid transparent;border-radius:9px;',
      'background:var(--dsw-alias-brand-primary);color:#fff;font:inherit;font-size:12px;',
      'padding:7px 11px;cursor:pointer;line-height:1.4}',
      '.ffp-send:disabled{opacity:.55;cursor:default}',
      '.ffp-hint{padding:0 10px 8px;font-size:10.5px;color:var(--dsw-alias-label-secondary)}',
      '@keyframes ffp-rise{0%{opacity:0;transform:translateY(6px) scale(.98)}',
      '100%{opacity:1;transform:translateY(0) scale(1)}}'
    ].join('');

    function readStore(key) {
      try { return window.localStorage.getItem(key); } catch { return null; }
    }
    function writeStore(key, value) {
      try { window.localStorage.setItem(key, value); } catch { /* storage disabled */ }
    }
    function readPosition() {
      const raw = readStore(STORE_POS);
      if (!raw) return null;
      try {
        const parsed = JSON.parse(raw);
        if (typeof parsed.x === 'number' && typeof parsed.y === 'number') return { x: parsed.x, y: parsed.y };
      } catch { /* corrupt value */ }
      return null;
    }
    function clampIntoFrame(point, width, height, frame) {
      const maxX = Math.max(8, frame.w - width - 8);
      const maxY = Math.max(8, frame.h - height - 8);
      return {
        x: Math.min(Math.max(8, point.x), maxX),
        y: Math.min(Math.max(8, point.y), maxY)
      };
    }
    function clip(text, max) {
      const flat = String(text).replace(/\s+/g, ' ').trim();
      return flat.length > max ? flat.slice(0, max - 1) + '…' : flat;
    }
    const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);

    async function api(path, method, body) {
      const init = {
        method: method ?? 'GET',
        headers: { 'x-fatfish-request': '1' },
      };
      if (body !== undefined) {
        init.headers['content-type'] = 'application/json';
        init.body = JSON.stringify(body);
      }
      const response = await fetch(API + path, init);
      const text = await response.text();
      let value = {};
      try { value = text ? JSON.parse(text) : {}; } catch { /* keep empty */ }
      if (!response.ok) throw new Error(value.error || `请求失败（${response.status}）`);
      return value;
    }

    /** Flatten one reply into something worth hearing: drop code, links and marks. */
    function speechBody(text) {
      return String(text)
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/`([^`]*)`/g, '$1')
        .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
        .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/^\s{0,3}#{1,6}\s+/gm, '')
        .replace(/^\s{0,3}[-*+]\s+/gm, '')
        .replace(/[*_~>|]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    }

    function createVoice() {
      const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
      if (!synth || typeof window.SpeechSynthesisUtterance !== 'function') return null;
      let voices = [];
      const refresh = () => {
        try { voices = synth.getVoices ? Array.from(synth.getVoices()) : []; } catch { voices = []; }
      };
      refresh();
      if (typeof synth.addEventListener === 'function') synth.addEventListener('voiceschanged', refresh);
      const pick = (body) => {
        const cjk = /[\u3400-\u9fff]/.test(body);
        const wanted = cjk ? 'zh' : 'en';
        const matching = voices.filter((voice) => String(voice.lang || '').toLowerCase().startsWith(wanted));
        return matching.find((voice) => voice.localService) || matching[0] || voices[0] || null;
      };
      return {
        speak(text) {
          const body = speechBody(text);
          if (!body) return;
          try {
            synth.cancel();
            const utterance = new window.SpeechSynthesisUtterance(body.length > 260 ? body.slice(0, 260) + '…' : body);
            const voice = pick(body);
            if (voice) { utterance.voice = voice; utterance.lang = voice.lang; }
            else utterance.lang = /[\u3400-\u9fff]/.test(body) ? 'zh-CN' : 'en-US';
            utterance.rate = 1.04;
            utterance.pitch = 1.1;
            window.setTimeout(() => { try { synth.speak(utterance); } catch { /* no engine */ } }, 60);
          } catch { /* synthesis is optional */ }
        },
        cancel() { try { synth.cancel(); } catch { /* nothing to cancel */ } }
      };
    }

    function speakThrough(text, fallback) {
      const external = typeof window !== 'undefined' ? window.__DSH_TTS__ : undefined;
      if (external && typeof external.speak === 'function') return external.speak(text);
      if (fallback) return fallback.speak(text);
      return false;
    }

    function FishArt(state) {
      const sleeping = state === 'sleep';
      const happy = state === 'celebrate' || state === 'idle';
      return h(
        'svg',
        {
          className: 'ffp-svg',
          viewBox: '0 0 112 100',
          role: 'presentation',
          'aria-hidden': 'true',
          focusable: 'false'
        },
        h(
          'defs',
          null,
          h(
            'linearGradient',
            { id: 'ffp-body', x1: '0', y1: '0', x2: '0', y2: '1' },
            h('stop', { offset: '0', stopColor: '#FFCE86' }),
            h('stop', { offset: '1', stopColor: '#FF9A5B' })
          ),
          h(
            'linearGradient',
            { id: 'ffp-fin', x1: '0', y1: '0', x2: '1', y2: '1' },
            h('stop', { offset: '0', stopColor: '#FFC182' }),
            h('stop', { offset: '1', stopColor: '#FFA968' })
          )
        ),
        h('path', {
          className: 'ffp-tail',
          d: 'M27 58 C15 43 6 35 9 58 C6 81 15 73 27 58 Z',
          fill: 'url(#ffp-fin)',
          stroke: '#D9743A',
          strokeWidth: 2.6,
          strokeLinejoin: 'round'
        }),
        h('path', {
          d: 'M47 29 C50 13 69 11 78 29 Z',
          fill: 'url(#ffp-fin)',
          stroke: '#D9743A',
          strokeWidth: 2.6,
          strokeLinejoin: 'round'
        }),
        h('ellipse', {
          cx: 66, cy: 58, rx: 40, ry: 33,
          fill: 'url(#ffp-body)', stroke: '#D9743A', strokeWidth: 2.8
        }),
        h('ellipse', { cx: 70, cy: 71, rx: 29, ry: 16.5, fill: '#FFF3DC', opacity: 0.96 }),
        h('ellipse', {
          cx: 56, cy: 76, rx: 17, ry: 10, transform: 'rotate(16 56 76)',
          fill: '#FFC98F', stroke: '#D9743A', strokeWidth: 2.4
        }),
        h('path', {
          d: 'M46 48 q7 5 14 0', fill: 'none', stroke: '#E88A4E',
          strokeWidth: 2.2, strokeLinecap: 'round', opacity: 0.55
        }),
        h('path', {
          d: 'M41 61 q6 4 12 0', fill: 'none', stroke: '#E88A4E',
          strokeWidth: 2.2, strokeLinecap: 'round', opacity: 0.45
        }),
        h('ellipse', { cx: 77, cy: 68, rx: 8.5, ry: 5.4, fill: '#FF9E8E', opacity: 0.55 }),
        h(
          'g',
          { className: 'ffp-eye-open' },
          h('ellipse', {
            cx: 88, cy: 49, rx: 9, ry: 10, fill: '#fff', stroke: '#D9743A', strokeWidth: 2.2
          }),
          h('circle', { cx: 90, cy: 50.5, r: 4.7, fill: '#3B2A22' }),
          h('circle', { cx: 88.3, cy: 48.3, r: 1.8, fill: '#fff' })
        ),
        h('path', {
          className: 'ffp-eye-shut',
          d: 'M80 50 q8 7 16 0', fill: 'none', stroke: '#5B3A22', strokeWidth: 3, strokeLinecap: 'round'
        }),
        h('path', {
          d: happy ? 'M86 68 q7 6 14 0' : 'M87 69 q6 3 11 0',
          fill: 'none', stroke: '#B85E2C', strokeWidth: 3, strokeLinecap: 'round'
        }),
        h('circle', { cx: 96, cy: 40, r: 2.4, fill: '#FFE9C9', opacity: 0.85 })
      );
    }

    function FatFish(props) {
      const t = typeof props.t === 'function' ? props.t : (key) => key;
      const [frame, setFrame] = useState({ w: 0, h: 0 });
      const [position, setPosition] = useState(readPosition);
      const [size, setSize] = useState(() => {
        const stored = readStore(STORE_SIZE);
        return SIZES.some((entry) => entry.id === stored) ? stored : DEFAULT_SIZE;
      });
      const [hidden, setHidden] = useState(() => readStore(STORE_HIDDEN) === '1');
      const [menuOpen, setMenuOpen] = useState(false);
      const [dragging, setDragging] = useState(false);
      const [panelOpen, setPanelOpen] = useState(false);
      const [speech, setSpeech] = useState(null);
      const [greetTick, setGreetTick] = useState(0);
      const [now, setNow] = useState(() => Date.now());
      const [celebrateUntil, setCelebrateUntil] = useState(0);
      const [data, setData] = useState(null);
      const [detail, setDetail] = useState(null);
      const [selectedId, setSelectedId] = useState(null);
      const [filter, setFilter] = useState('open');
      const [draft, setDraft] = useState('');
      const [answerDraft, setAnswerDraft] = useState('');
      const [source, setSource] = useState('panel');
      const [sending, setSending] = useState(false);
      const [failure, setFailure] = useState(null);
      const [voiceOn, setVoiceOn] = useState(() => readStore(STORE_VOICE) !== '0');
      const [voiceReady, setVoiceReady] = useState(false);

      const wrapRef = useRef(null);
      const dragRef = useRef(null);
      const positionRef = useRef(position);
      const lastActiveRef = useRef(Date.now());
      const previousEnded = useRef(null);
      const spokenRef = useRef(null);
      const voiceRef = useRef(null);
      const logRef = useRef(null);

      const sizeDef = SIZES.find((entry) => entry.id === size) ?? SIZES[1];
      const width = sizeDef.width;
      const height = Math.round(width * ART_RATIO);

      useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), TICK_MS);
        return () => window.clearInterval(timer);
      }, []);

      useEffect(() => {
        const node = wrapRef.current;
        if (!node) return undefined;
        const measure = () => setFrame({ w: node.clientWidth, h: node.clientHeight });
        measure();
        if (typeof ResizeObserver === 'undefined') {
          window.addEventListener('resize', measure);
          return () => window.removeEventListener('resize', measure);
        }
        const observer = new ResizeObserver(measure);
        observer.observe(node);
        return () => observer.disconnect();
      }, []);

      useEffect(() => {
        let active = true;
        let timer;
        const load = async () => {
          try {
            const next = await api('/state');
            if (active) setData((previous) => same(previous, next) ? previous : next);
          } catch (error) {
            if (active) setFailure(String(error && error.message ? error.message : error));
          } finally {
            if (active) timer = window.setTimeout(load, document.hidden ? POLL_MS * 5 : POLL_MS);
          }
        };
        void load();
        return () => { active = false; window.clearTimeout(timer); };
      }, []);

      useEffect(() => {
        if (!selectedId) { setDetail(null); return; }
        let active = true;
        const load = async () => {
          try {
            const next = await api(`/tickets/${encodeURIComponent(selectedId)}`);
            if (active) setDetail((previous) => same(previous, next) ? previous : next);
          } catch { /* the ticket list will drop it on the next poll */ }
        };
        void load();
        const timer = window.setInterval(load, POLL_MS);
        return () => { active = false; window.clearInterval(timer); };
      }, [selectedId]);

      const tickets = useMemo(() => data?.tickets ?? [], [data]);
      const visible = useMemo(() => tickets.filter((ticket) => {
        if (filter === 'open') return ticket.status === 'open' && !ticket.stage.startsWith('person/');
        if (filter === 'person') return ticket.status === 'open' && ticket.stage.startsWith('person/');
        return ticket.status === 'ended';
      }), [tickets, filter]);

      useEffect(() => {
        const ended = new Set(tickets.filter((ticket) => ticket.status === 'ended').map((ticket) => ticket.id));
        const previous = previousEnded.current;
        previousEnded.current = ended;
        if (!previous) return;
        let finished = false;
        previous.forEach((id) => { if (!ended.has(id)) finished = true; });
        if (!finished) return;
        setCelebrateUntil(Date.now() + CELEBRATE_MS);
        lastActiveRef.current = Date.now();
      }, [tickets]);

      useEffect(() => {
        if ((data?.waiting ?? 0) > 0 || (data?.working ?? 0) > 0) lastActiveRef.current = Date.now();
      }, [data?.waiting, data?.working]);

      useEffect(() => {
        const voice = createVoice();
        voiceRef.current = voice;
        setVoiceReady(Boolean(voice));
        return () => { if (voice) voice.cancel(); };
      }, []);

      const spoken = useMemo(() => {
        const candidates = tickets.filter((ticket) => ticket.summary || ticket.attention);
        const newest = candidates.reduce((latest, item) => {
          const at = Date.parse(item.updatedAt || item.createdAt || '') || 0;
          const latestAt = Date.parse(latest?.updatedAt || latest?.createdAt || '') || 0;
          return !latest || at > latestAt ? item : latest;
        }, null);
        if (!newest) return null;
        return {
          key: newest.id + ':' + newest.updatedAt,
          text: newest.attention ? `有人等你回答：${newest.attention}` : newest.summary,
        };
      }, [tickets]);

      useEffect(() => {
        if (!spoken || spokenRef.current === spoken.key) return;
        spokenRef.current = spoken.key;
        setSpeech({ text: clip(spoken.text, 34), until: Date.now() + 5200 });
        setCelebrateUntil(Date.now() + CELEBRATE_MS);
        if (voiceOn) speakThrough(spoken.text, voiceRef.current);
      }, [spoken, voiceOn]);

      useEffect(() => {
        if (voiceOn) {
          if (spoken) speakThrough(spoken.text, voiceRef.current);
          return;
        }
        try { voiceRef.current?.cancel(); } catch { /* no engine */ }
      }, [voiceOn]);

      useEffect(() => {
        const onSession = (event) => {
          const id = event && event.detail ? event.detail.id : null;
          if (typeof id === 'string' && id !== '') {
            setSelectedId(id);
            setPanelOpen(true);
          }
        };
        window.addEventListener('dsh-fat-fish:session', onSession);
        return () => window.removeEventListener('dsh-fat-fish:session', onSession);
      }, []);

      useEffect(() => {
        const node = logRef.current;
        if (!node) return;
        node.scrollTop = node.scrollHeight;
      }, [detail, panelOpen]);

      const state = (data?.waiting ?? 0) > 0
        ? 'waiting'
        : (data?.working ?? 0) > 0
          ? 'working'
          : now < celebrateUntil
            ? 'celebrate'
            : now - lastActiveRef.current > SLEEP_AFTER_MS
              ? 'sleep'
              : 'idle';

      useEffect(() => {
        if (state !== 'working' && state !== 'waiting' && state !== 'celebrate') return;
        const text = state === 'working' ? t('bubble.working')
          : state === 'waiting' ? t('bubble.waiting') : t('bubble.celebrate');
        setSpeech({ text, until: Date.now() + SPEECH_MS });
      }, [state]);

      useEffect(() => {
        if (!menuOpen) return undefined;
        const close = (event) => {
          if (wrapRef.current && !wrapRef.current.contains(event.target)) setMenuOpen(false);
        };
        const escape = (event) => { if (event.key === 'Escape') setMenuOpen(false); };
        document.addEventListener('pointerdown', close, true);
        document.addEventListener('keydown', escape);
        return () => {
          document.removeEventListener('pointerdown', close, true);
          document.removeEventListener('keydown', escape);
        };
      }, [menuOpen]);

      useEffect(() => {
        if (!panelOpen) return undefined;
        const escape = (event) => { if (event.key === 'Escape') setPanelOpen(false); };
        document.addEventListener('keydown', escape);
        return () => document.removeEventListener('keydown', escape);
      }, [panelOpen]);

      const defaultPosition = useMemo(() => ({
        x: Math.max(8, frame.w - width - 28),
        y: Math.max(8, frame.h - height - 26)
      }), [frame.w, frame.h, width, height]);
      const placed = position ?? defaultPosition;
      const effective = useMemo(
        () => clampIntoFrame(placed, width, height, frame.w > 0 ? frame : { w: 4096, h: 4096 }),
        [placed, width, height, frame]
      );
      positionRef.current = effective;

      useEffect(() => {
        if (!frame.w || !position) return;
        const next = clampIntoFrame(position, width, height, frame);
        if (next.x !== position.x || next.y !== position.y) setPosition(next);
      }, [frame, width, height, position]);

      const localPoint = useCallback((event) => {
        const rect = wrapRef.current ? wrapRef.current.getBoundingClientRect() : { left: 0, top: 0 };
        return { x: event.clientX - rect.left, y: event.clientY - rect.top };
      }, []);

      const onPointerDown = useCallback((event) => {
        if (event.button !== 0 || hidden) return;
        const point = localPoint(event);
        const current = positionRef.current;
        dragRef.current = {
          grabX: point.x - current.x, grabY: point.y - current.y,
          startX: event.clientX, startY: event.clientY, moved: false
        };
        if (event.currentTarget.setPointerCapture) event.currentTarget.setPointerCapture(event.pointerId);
        setDragging(true);
      }, [hidden, localPoint]);

      const onPointerMove = useCallback((event) => {
        const drag = dragRef.current;
        if (!drag) return;
        if (!drag.moved) {
          const dx = event.clientX - drag.startX;
          const dy = event.clientY - drag.startY;
          if (Math.sqrt(dx * dx + dy * dy) < 5) return;
          drag.moved = true;
        }
        const point = localPoint(event);
        setPosition(clampIntoFrame({ x: point.x - drag.grabX, y: point.y - drag.grabY }, width, height, frame));
      }, [localPoint, width, height, frame]);

      const onPointerUp = useCallback(() => {
        const drag = dragRef.current;
        dragRef.current = null;
        setDragging(false);
        if (!drag) return;
        if (!drag.moved) {
          setPanelOpen((open) => {
            if (!open) { setMenuOpen(false); setGreetTick((value) => value + 1); }
            return !open;
          });
          lastActiveRef.current = Date.now();
          return;
        }
        writeStore(STORE_POS, JSON.stringify(positionRef.current));
      }, []);

      const onContextMenu = useCallback((event) => { event.preventDefault(); setMenuOpen((open) => !open); }, []);
      const onKeyDown = useCallback((event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        setPanelOpen((open) => !open);
      }, []);

      const act = useCallback(async (path, body) => {
        setSending(true);
        setFailure(null);
        try {
          const value = await api(path, 'POST', body ?? {});
          lastActiveRef.current = Date.now();
          return value;
        } catch (error) {
          setFailure(String(error && error.message ? error.message : error));
          return null;
        } finally { setSending(false); }
      }, []);

      const submit = useCallback(async () => {
        const text = draft.trim();
        if (!text || sending) return;
        const value = await act('/tickets', { text, source, actor: 'fish-panel' });
        if (value?.ticketId) {
          setSelectedId(value.ticketId);
          setFilter('open');
          setDraft('');
        }
      }, [draft, sending, source, act]);

      const onDraftKeyDown = useCallback((event) => {
        if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
        event.preventDefault();
        void submit();
      }, [submit]);

      const answer = useCallback(async () => {
        const text = answerDraft.trim();
        if (!text || !selectedId || sending) return;
        const value = await act(`/tickets/${encodeURIComponent(selectedId)}/answer`, { text });
        if (value) setAnswerDraft('');
      }, [answerDraft, selectedId, sending, act]);

      const stop = useCallback(async () => {
        if (!selectedId || sending) return;
        await act(`/tickets/${encodeURIComponent(selectedId)}/stop`, { reason: '面板停止' });
      }, [selectedId, sending, act]);

      const retry = useCallback(async () => {
        if (!selectedId || sending) return;
        await act(`/tickets/${encodeURIComponent(selectedId)}/retry`);
      }, [selectedId, sending, act]);

      const askStatus = useCallback(async () => {
        if (!selectedId || sending) return;
        await act(`/tickets/${encodeURIComponent(selectedId)}/status`);
      }, [selectedId, sending, act]);

      const togglePause = useCallback(async () => {
        await act('/pause', { paused: !data?.paused });
      }, [data?.paused, act]);

      const chooseSize = useCallback((id) => { setSize(id); writeStore(STORE_SIZE, id); }, []);
      const toggleVoice = useCallback(() => {
        setVoiceOn((on) => {
          const next = !on;
          writeStore(STORE_VOICE, next ? '1' : '0');
          return next;
        });
      }, []);
      const hide = useCallback(() => {
        setHidden(true); setMenuOpen(false); setPanelOpen(false);
        try { voiceRef.current?.cancel(); } catch { /* no engine */ }
        writeStore(STORE_HIDDEN, '1');
      }, []);
      const restore = useCallback(() => {
        setHidden(false); setPosition(null);
        writeStore(STORE_HIDDEN, '0'); writeStore(STORE_POS, '');
        lastActiveRef.current = Date.now();
      }, []);

      const speechText = speech && now < speech.until ? speech.text : null;
      const stateLabel = t('state.' + state);
      const stageLabel = (stage) => t('stage.' + stage) || stage;

      const fish = h(
        'div',
        {
          className: 'ffp-pet',
          style: { transform: 'translate3d(' + effective.x + 'px,' + effective.y + 'px,0)', width: width + 'px' },
          'data-state': state,
          'data-dragging': dragging ? 'true' : undefined,
          onContextMenu
        },
        panelOpen
          ? h(
            'div',
            { className: 'ffp-panel', role: 'dialog', 'aria-label': t('panel.title') },
            h(
              'div',
              { className: 'ffp-panel-head' },
              h('span', { className: 'ffp-panel-title' }, t('panel.title')),
              data ? h('span', { className: 'ffp-panel-state' },
                `${data.waiting ?? 0} / ${data.working ?? 0}`) : null,
              h(
                'button',
                { type: 'button', className: 'ffp-panel-btn', title: data?.paused ? t('panel.resume') : t('panel.pause'),
                  onClick: (event) => { event.stopPropagation(); void togglePause(); } },
                data?.paused ? '▶' : 'Ⅱ'
              ),
              voiceReady
                ? h(
                  'button',
                  { type: 'button', className: 'ffp-panel-btn', 'aria-pressed': voiceOn ? 'true' : 'false',
                    title: voiceOn ? t('voice.mute') : t('voice.unmute'),
                    onClick: (event) => { event.stopPropagation(); toggleVoice(); } },
                  voiceOn ? '🔊' : '🔈'
                )
                : null,
              h('button', { type: 'button', className: 'ffp-panel-btn', title: t('panel.close'),
                'aria-label': t('panel.close'),
                onClick: (event) => { event.stopPropagation(); setPanelOpen(false); } }, '×')
            ),
            h(
              'div',
              { className: 'ffp-tabs', role: 'tablist' },
              ['open', 'person', 'ended'].map((name) => h(
                'button',
                { key: name, type: 'button', className: 'ffp-tab', role: 'tab',
                  'aria-selected': filter === name ? 'true' : 'false',
                  onClick: (event) => { event.stopPropagation(); setFilter(name); } },
                t('tab.' + name)
              ))
            ),
            h(
              'div',
              { className: 'ffp-list', ref: logRef },
              visible.length === 0
                ? h('div', { className: 'ffp-empty' }, t('panel.empty'))
                : visible.map((ticket) => h(
                  'button',
                  { key: ticket.id, type: 'button', className: 'ffp-ticket',
                    'data-selected': ticket.id === selectedId ? 'true' : 'false',
                    onClick: (event) => { event.stopPropagation(); setSelectedId(ticket.id); } },
                  h('span', { className: 'ffp-ticket-title' }, ticket.title),
                  h(
                    'span',
                    { className: 'ffp-meta' },
                    h('span', null, stageLabel(ticket.stage)),
                    h('span', null, t('panel.source.' + ticket.source) || ticket.source),
                    ticket.unread ? h('span', null, `${t('detail.unread')} ${ticket.unread}`) : null
                  )
                ))
            ),
            h(
              'div',
              { className: 'ffp-detail' },
              detail
                ? h(
                  'div',
                  null,
                  h('div', { className: 'ffp-detail-label' }, `${t('detail.title')} · ${detail.id}`),
                  h('div', { className: 'ffp-detail-label' }, t('detail.mandate')),
                  h('div', null, detail.mandate?.scope ?? ''),
                  detail.summary
                    ? h('div', null, h('div', { className: 'ffp-detail-label' }, t('detail.summary')), h('div', null, detail.summary))
                    : null,
                  detail.attention
                    ? h('div', { className: 'ffp-question' }, detail.attention)
                    : null,
                  h(
                    'div',
                    { className: 'ffp-actions' },
                    detail.attention
                      ? h('button', { type: 'button', className: 'ffp-btn', disabled: sending,
                          onClick: (event) => { event.stopPropagation(); void answer(); } }, t('detail.answer'))
                      : null,
                    detail.status === 'open'
                      ? h('button', { type: 'button', className: 'ffp-btn', disabled: sending,
                          onClick: (event) => { event.stopPropagation(); void askStatus(); } }, t('detail.status'))
                      : null,
                    detail.status === 'open'
                      ? h('button', { type: 'button', className: 'ffp-btn', disabled: sending,
                          onClick: (event) => { event.stopPropagation(); void stop(); } }, t('detail.stop'))
                      : h('button', { type: 'button', className: 'ffp-btn', disabled: sending,
                          onClick: (event) => { event.stopPropagation(); void retry(); } }, t('detail.retry'))
                  )
                )
                : h('div', null, t('detail.none'))
            ),
            detail?.attention
              ? h('input', {
                className: 'ffp-input', value: answerDraft, placeholder: t('detail.answerPlaceholder'),
                'aria-label': t('detail.answerPlaceholder'),
                onKeyDown: (event) => {
                  if (event.key !== 'Enter' || event.isComposing) return;
                  event.preventDefault();
                  void answer();
                },
                onChange: (event) => setAnswerDraft(event.target.value)
              })
              : null,
            failure ? h('div', { className: 'ffp-note' }, t('panel.failed') + failure) : null,
            h(
              'div',
              { className: 'ffp-compose' },
              h('textarea', {
                className: 'ffp-input', rows: 1, value: draft,
                placeholder: data ? t('panel.placeholder') : t('panel.offline'),
                'aria-label': t('panel.placeholder'),
                onKeyDown: onDraftKeyDown,
                onChange: (event) => setDraft(event.target.value)
              }),
              h(
                'select',
                { className: 'ffp-select', value: source, 'aria-label': t('panel.title'),
                  onChange: (event) => setSource(event.target.value) },
                h('option', { value: 'panel' }, t('panel.source.panel')),
                h('option', { value: 'handoff' }, t('panel.source.handoff'))
              ),
              h(
                'button',
                { type: 'button', className: 'ffp-send', disabled: sending || !data || draft.trim().length === 0,
                  onClick: (event) => { event.stopPropagation(); void submit(); } },
                sending ? t('panel.busy') : t('panel.send')
              )
            ),
            h('div', { className: 'ffp-hint' }, t('panel.hint'))
          )
          : null,
        speechText !== null && !panelOpen
          ? h('div', { className: 'ffp-bubble', role: 'status' }, speechText)
          : null,
        (data?.waiting ?? 0) > 0
          ? h('span', { className: 'ffp-badge', 'aria-hidden': 'true' }, String(data.waiting))
          : null,
        state === 'sleep'
          ? h('span', { className: 'ffp-zzz', 'aria-hidden': 'true' }, 'z z')
          : null,
        state === 'celebrate'
          ? h(
            'span',
            { 'aria-hidden': 'true' },
            h('span', { className: 'ffp-spark', style: { left: '-10px', top: '6px', animationDelay: '0s' } }),
            h('span', { className: 'ffp-spark', style: { right: '-12px', top: '18px', animationDelay: '.35s' } }),
            h('span', { className: 'ffp-spark', style: { right: '4px', top: '-12px', animationDelay: '.7s' } })
          )
          : null,
        menuOpen
          ? h(
            'div',
            { className: 'ffp-menu', role: 'group', 'aria-label': t('menu.title') },
            h('div', { className: 'ffp-menu-title' }, t('menu.title')),
            h('div', { className: 'ffp-menu-label' }, t('menu.size')),
            h(
              'div',
              { className: 'ffp-menu-row' },
              SIZES.map((entry) => h(
                'button',
                { key: entry.id, type: 'button', className: 'ffp-menu-btn',
                  'aria-pressed': entry.id === size ? 'true' : 'false',
                  onClick: (event) => { event.stopPropagation(); chooseSize(entry.id); } },
                t(entry.key)
              ))
            ),
            voiceReady
              ? h('button', { type: 'button', className: 'ffp-menu-btn',
                  'aria-pressed': voiceOn ? 'true' : 'false',
                  onClick: (event) => { event.stopPropagation(); toggleVoice(); } },
                voiceOn ? t('voice.on') : t('voice.off'))
              : null,
            h('button', { type: 'button', className: 'ffp-menu-btn',
              onClick: (event) => { event.stopPropagation(); hide(); } }, t('menu.hide'))
          )
          : null,
        h(
          'div',
          {
            className: 'ffp-stage',
            role: 'button',
            tabIndex: 0,
            'aria-label': t('pet.aria') + ' (' + stateLabel + ')',
            title: t('pet.aria') + ' · ' + stateLabel,
            onPointerDown, onPointerMove, onPointerUp,
            onPointerCancel: onPointerUp,
            onDoubleClick: onContextMenu,
            onKeyDown
          },
          h('div', { key: greetTick, className: 'ffp-bob ffp-flip' }, FishArt(state))
        )
      );

      const restoreChip = h(
        'button',
        { type: 'button', className: 'ffp-restore', onClick: restore, title: t('menu.restore') },
        h(
          'svg',
          { viewBox: '0 0 24 24', width: 18, height: 18, 'aria-hidden': 'true', focusable: 'false' },
          h('path', {
            d: 'M7 12 C3 7 1 6 2 12 C1 18 3 17 7 12 Z',
            fill: '#FFB072', stroke: '#D9743A', strokeWidth: 1.6, strokeLinejoin: 'round'
          }),
          h('ellipse', {
            cx: 14, cy: 12, rx: 7, ry: 6,
            fill: '#FFB06B', stroke: '#D9743A', strokeWidth: 1.6
          }),
          h('circle', { cx: 17, cy: 11, r: 1.3, fill: '#3B2A22' })
        ),
        h('span', null, t('menu.restore'))
      );

      return h(
        'div',
        { className: 'ffp-root', ref: wrapRef },
        h('style', null, CSS),
        hidden ? restoreChip : frame.w > 0 ? fish : null
      );
    }

    const zhDict = zh;
    const enDict = en;

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        // Backward-compatible handoff handle: other UI plugins keep calling `ask`,
        // but it now creates a durable Ticket instead of prompting one Session.
        try {
          window.__DSH_FISH__ = {
            version: 1,
            superagent: true,
            ask: async (text, options) => {
              const value = await api('/tickets', 'POST', {
                text,
                source: 'handoff',
                scope: options?.scope ?? 'bilibili-patrol',
                actor: options?.actor ?? 'bilibili-patrol',
                idempotencyKey: options?.idempotencyKey,
              });
              const id = value?.ticketId;
              if (id) window.dispatchEvent(new CustomEvent('dsh-fat-fish:session', { detail: { id } }));
              return id;
            },
          };
        } catch { /* a frozen window is not worth failing the plugin for */ }
        ctx.effect(
          () => ctx.locale.register(NS, { zh: zhDict, en: enDict }),
          'fat-fish-pet: dictionaries'
        );
        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'fat-fish-pet',
          order: 60,
          locale: NS
        }, FatFish));
        ctx.effect(() => () => {
          try {
            if (window.__DSH_FISH__ && window.__DSH_FISH__.superagent) delete window.__DSH_FISH__;
          } catch { /* nothing to clean up */ }
        }, 'fat-fish-pet: fish handle');
      }
    };
  }
});
