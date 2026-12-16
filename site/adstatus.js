/* Ads → Ads status (#/admaven/status): which ads run on every site, why, where to switch them, and a live check.
 * Data: config.js adsStatus (edit it when you switch ads on a site). No sign-in or API key needed.
 * "Check live" reads each site's home page from this browser (all our hosts send Access-Control-Allow-Origin: *;
 * TOOLS.lib.grab falls back to the codeloveFetch proxy when signed in) plus its own /admaven.js or /site-tags.js,
 * finds the AdMaven zones, the AdSense tag and game ad SDKs, and compares them with the list. Results are kept in
 * localStorage (cl_ads_live) with the time they were checked. */
(() => {
  'use strict';
  const { $, $$, esc, icon, favicon, pageHead, paint, store } = CL;
  const CFG = window.ADMIN_CONFIG || {};
  const NAMES = CFG.siteNames || {};
  const nameOf = (h) => NAMES[h] || (h === 'admin.codelove.in' ? 'Admin' : h.split('.')[0]);
  const app = $('#app');
  const FKEY = 'cl_ads_status_f', LKEY = 'cl_ads_live';

  // every tracked site appears, even one missing from adsStatus (shown as "not in the list yet")
  const LIST = (() => {
    const list = (CFG.adsStatus || []).map((s) => ({ ...s, ads: s.ads || [] }));
    for (const h of CFG.sites || []) if (!list.some((s) => s.host === h)) list.push({ host: h, ads: [], why: 'Not in config.js adsStatus yet: run "Check live" and add it.', switch: '', since: '', missing: true });
    return list;
  })();

  const TYPES = {
    floater: { label: 'Floater', long: 'AdMaven Floater', c: 'am' },
    pop: { label: 'Pop', long: 'AdMaven Pop (popunder)', c: 'am' },
    push: { label: 'In-page push', long: 'AdMaven In-page push', c: 'am' },
    inter: { label: 'Interstitial', long: 'AdMaven Interstitial', c: 'am' },
    lightbox: { label: 'LightBox', long: 'AdMaven LightBox', c: 'am' },
    adsense: { label: 'AdSense', long: 'AdSense tag', c: 'gg' },
    game: { label: 'Playgama / GameMonetize', long: 'Game ads (Playgama / GameMonetize in-game SDKs)', c: 'gm' },
  };
  // filter chips: one ad type at a time ('il' = Interstitial or LightBox, 'none' = no ads at all)
  const TYPE_CHIPS = [['floater', 'AdMaven Floater'], ['pop', 'AdMaven Pop'], ['push', 'AdMaven In-page push'], ['il', 'AdMaven Interstitial / LightBox'], ['adsense', 'AdSense'], ['game', 'Game ads (Playgama / GameMonetize)'], ['none', 'None']];
  // AdMaven zones follow the admin switches (ADSW, admaven.js); everything else (AdSense, game SDKs) is what config says
  const AMT = { floater: 1, pop: 1, push: 1, inter: 1, lightbox: 1 };
  const sw = () => (window.ADSW && ADSW.get() ? ADSW : null);
  const aOn = (s, a) => (a.zone && AMT[a.t] && sw() ? ADSW.zoneOn(s.host, String(a.zone), a.on) : !!a.on);
  const aSet = (s, a) => (a.zone && AMT[a.t] && sw() ? ADSW.override(s.host, String(a.zone)) !== null || ADSW.siteOff(s.host) : false);
  const amZones = (s) => s.ads.filter((a) => a.zone && AMT[a.t]).map((a) => ({ id: String(a.zone), t: a.t, def: !!a.on }));
  const onAds = (s) => s.ads.filter((a) => aOn(s, a));
  const isOn = (s) => onAds(s).length > 0;
  const has = (s, t) => onAds(s).some((a) => (t === 'il' ? a.t === 'inter' || a.t === 'lightbox' : a.t === t));
  const matchType = (s, t) => (t === 'none' ? !isOn(s) : has(s, t));

  // ---------- filters (saved like the other pages) ----------
  function loadF() {
    let f = {};
    try { f = JSON.parse(store.get(FKEY) || '{}') || {}; } catch { /* ignore */ }
    return { q: typeof f.q === 'string' ? f.q : '', status: ['on', 'off'].includes(f.status) ? f.status : 'all', type: TYPE_CHIPS.some(([k]) => k === f.type) ? f.type : 'all', mm: !!f.mm };
  }
  let F = loadF();
  const saveF = () => store.set(FKEY, JSON.stringify(F));

  // ---------- live check ----------
  let live = {};
  try { live = JSON.parse(store.get(LKEY) || '{}') || {}; } catch { live = {}; }
  const saveLive = () => store.set(LKEY, JSON.stringify(live));
  const running = new Set();

  const stripHtmlComments = (t) => String(t || '').replace(/<!--[\s\S]*?-->/g, '');
  const stripJsComments = (t) => String(t || '').replace(/\/\*[\s\S]*?\*\//g, '');
  /** What a page really loads: { zones: Set, adsense: 'ca-pub-…' | '', game: bool, files: [] } */
  function detect(html, loaders, host) {
    const zones = new Set();
    const h = stripHtmlComments(html);
    // the shared loader (admin.codelove.in/am.js): zones are listed as ["floater","1740424",1] (default on/off),
    // and am.js applies the admin switches on top, so "running" = what the switches make of the defaults
    const tuples = [];
    const scan = (t) => { for (const m of t.matchAll(/\[\\*["'](pop|floater|push|inter|lightbox)\\*["']\s*,\s*\\*["'](\d{5,9})\\*["']\s*,\s*([01])/g)) if (!tuples.some((x) => x.id === m[2])) tuples.push({ t: m[1], id: m[2], def: m[3] === '1' }); };
    scan(h);
    for (const { text } of loaders) scan(stripJsComments(text));
    const am = /admin\.codelove\.in\/am\.js/.test(h) || loaders.some(({ text }) => /admin\.codelove\.in\/am\.js/.test(text));
    if (am && tuples.length) {
      for (const z of tuples) if (window.ADSW && ADSW.get() ? ADSW.zoneOn(host, z.id, z.def) : z.def) zones.add(z.id);
      const adsense = (h.match(/adsbygoogle\.js\?client=(ca-pub-\d+)/) || [])[1] || '';
      return { zones, adsense, game: /playgama|gamemonetize/i.test(h), am: true, tuples };
    }
    for (const m of h.matchAll(/(?:lzcod|wbbcd)=(\d{5,9})/g)) zones.add(m[1]);
    // Next.js sites inline the loader: ["1740414"].forEach(function(z){ … ?lzcod="+z … }) (quotes may be escaped in the RSC payload)
    for (const m of h.matchAll(/\[((?:\\*["']\d{5,9}\\*["']\s*,?\s*)+)\]\s*\.forEach/g)) {
      const tail = h.slice(m.index, m.index + 900);
      if (/lzcod|wbbcd|cloudfront/.test(tail)) for (const z of m[1].matchAll(/\d{5,9}/g)) zones.add(z[0]);
    }
    let adsense = (h.match(/adsbygoogle\.js\?client=(ca-pub-\d+)/) || [])[1] || '';
    for (const { path, text } of loaders) {
      const js = stripJsComments(text);
      if (/admaven/i.test(path)) {
        // utubeflow / webly / javaplay: var ENABLED = true; var POP = { on: false, zone: '…' }; var FLOATER = { on: true, zone: '…' };
        const en = js.match(/\bENABLED\s*=\s*(true|false)/);
        const parts = [...js.matchAll(/\b(POP|FLOATER)\s*=\s*\{\s*on\s*:\s*(true|false)\s*,\s*zone\s*:\s*["'](\d+)["']/g)];
        if (parts.length) { if (!en || en[1] === 'true') for (const p of parts) if (p[2] === 'true') zones.add(p[3]); }
        else if (!en || en[1] === 'true') for (const m of js.matchAll(/(?:lzcod|wbbcd)=(\d{5,9})/g)) zones.add(m[1]);
      }
      if (!adsense && /adsbygoogle/.test(js)) {
        // javaplay site-tags.js: var ADSENSE_CLIENT = "ca-pub-…"; ("" = off)
        const v = js.match(/ADSENSE_CLIENT\s*=\s*["']([^"']*)["']/);
        adsense = v ? (v[1].startsWith('ca-pub-') ? v[1] : '') : (js.match(/adsbygoogle\.js\?client=(ca-pub-\d+)/) || [])[1] || '';
      }
    }
    const game = /playgama|gamemonetize/i.test(h);
    return { zones, adsense, game, am, tuples };
  }
  /** Compare what was found with config: list of problems (empty = matches). */
  function compare(s, d) {
    const out = [];
    const known = new Map(s.ads.filter((a) => a.zone).map((a) => [a.zone, a]));
    for (const a of s.ads) {
      if (!a.zone) continue;
      const lbl = `${TYPES[a.t] ? TYPES[a.t].label : a.t} ${a.zone}`;
      const want = aOn(s, a), viaSw = want !== !!a.on;
      if (want && !d.zones.has(a.zone)) out.push(d.am ? `${lbl} should be on but the site doesn't list it` : viaSw ? `${lbl} is switched on here, but the live site still has the old code (no am.js): push its update` : `${lbl} should be on but is not on the page`);
      if (!want && d.zones.has(a.zone)) out.push(a.pending ? `${lbl} is live now: set it to on in config.js` : viaSw ? `${lbl} is switched off here, but the live site still has the old code (no am.js): push its update` : `${lbl} should be off but is on the page`);
      const t = d.am && (d.tuples || []).find((x) => x.id === String(a.zone));
      if (t && t.def !== !!a.on && !a.pending) out.push(`${lbl}: the site's own default is ${t.def ? 'on' : 'off'}, config.js says ${a.on ? 'on' : 'off'}`);
    }
    for (const z of d.zones) if (!known.has(z)) out.push(`Unknown AdMaven zone ${z} on the page`);
    const ads = s.ads.find((a) => a.t === 'adsense');
    const wantAds = !!(ads && ads.on);
    if (wantAds && !d.adsense) out.push('AdSense tag should be on but was not found');
    if (!wantAds && d.adsense) out.push(`AdSense tag found (${d.adsense}) but the list says off`);
    const g = s.ads.find((a) => a.t === 'game');
    if (g && g.on && !d.game) out.push('No Playgama / GameMonetize code found on the home page');
    return out;
  }
  async function checkOne(s) {
    const grab = window.TOOLS && TOOLS.lib && TOOLS.lib.grab;
    if (!grab) return;
    running.add(s.host);
    try {
      const url = `https://${s.host}/`;
      const res = await grab(url, 15e3);
      const r = { t: Date.now(), proxied: !!res.proxied };
      if (!res.ok || !res.text) {
        r.state = res.blocked ? 'blocked' : 'error';
        r.msg = res.blocked ? 'Can\'t check from the browser (the site blocks cross-site reads). Open it and look, or sign in to use the fetch proxy.' : res.timeout ? 'Timed out' : `HTTP ${res.status}`;
      } else {
        const base = new URL(res.url || url);
        const html = stripHtmlComments(res.text);
        const srcs = [...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)].map((m) => { try { return new URL(m[1], base); } catch { return null; } })
          .filter((u) => u && u.hostname === base.hostname && /(^|\/)(admaven|am-boot|site-tags)[^/]*\.js$/i.test(u.pathname)).slice(0, 3);
        const loaders = await Promise.all(srcs.map((u) => grab(u.href, 10e3).then((x) => ({ path: u.pathname, text: x.ok ? x.text : '' }))));
        const d = detect(res.text, loaders, s.host);
        r.zones = [...d.zones]; r.adsense = d.adsense; r.game = d.game; r.am = !!d.am; r.files = srcs.map((u) => u.pathname);
        r.issues = compare(s, d);
        r.state = r.issues.length ? 'mismatch' : 'ok';
      }
      live[s.host] = r;
      saveLive();
    } finally { running.delete(s.host); }
  }

  // ---------- rendering ----------
  const ago = (t) => {
    const s = Math.max(0, Math.round((Date.now() - t) / 1000));
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.round(s / 60)} min ago`;
    if (s < 86400) return `${Math.round(s / 3600)} h ago`;
    return new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  };
  const fmtSince = (d) => (d ? CL.fmtDate(d) : '');
  const swBusy = new Set();
  function adPill(s, a) {
    const T = TYPES[a.t] || { label: a.t, long: a.t, c: '' };
    const on = aOn(s, a), set = aSet(s, a);
    const canSw = !!(a.zone && AMT[a.t] && sw());
    const tip = `${T.long}${a.zone ? ' · zone ' + a.zone : ''}${a.id ? ' · ' + a.id : ''}${on ? ' · ON' : a.pending ? ' · ' + a.pending : ' · switched off'}${set ? ' (switched in the admin)' : ''}${a.t === 'adsense' && on ? ' · the AdSense account is not approved yet, so no AdSense ads show' : ''}${canSw ? ` · click to switch ${on ? 'off' : 'on'}` : ''}`;
    const inner = `${canSw ? `<span class="ap-sw${on ? ' on' : ''}" aria-hidden="true"></span>` : ''}${esc(T.label)}${a.zone ? `<code>${esc(a.zone)}</code>` : ''}${on ? '' : `<i>${a.pending && !set ? 'not live yet' : 'off'}</i>`}${set ? '<i class="ap-set">set here</i>' : ''}`;
    const cls = `ap ${T.c}${on ? '' : ' off'}${a.pending ? ' pend' : ''}${canSw ? ' ap-btn' : ''}`;
    if (!canSw) return `<span class="${cls}" title="${esc(tip)}">${inner}</span>`;
    const k = s.host + '|' + a.zone;
    return `<button type="button" class="${cls}" role="switch" aria-checked="${on}" title="${esc(tip)}" data-sw="zone" data-host="${esc(s.host)}" data-zone="${esc(a.zone)}"${swBusy.has(k) || swBusy.has(s.host) ? ' disabled' : ''}>${inner}</button>`;
  }
  function liveCell(s) {
    const r = live[s.host], busy = running.has(s.host);
    const btn = `<button type="button" class="btn xs as-chk" data-host="${esc(s.host)}"${busy ? ' disabled' : ''}>${busy ? '<span class="spinner"></span>Checking' : `${icon('refresh')}${r ? 'Check again' : 'Check live'}`}</button>`;
    if (!r) return `<div class="as-live">${btn}<span class="lv none">Not checked yet</span></div>`;
    const when = `<span class="note">${esc(ago(r.t))}${r.proxied ? ' · via proxy' : ''}${amZones(s).length ? (r.am ? ' · admin switches work' : r.state === 'ok' || r.state === 'mismatch' ? ' · old code: switches don\'t reach it yet' : '') : ''}</span>`;
    if (r.state === 'ok') {
      const what = [r.zones && r.zones.length ? `zone${r.zones.length > 1 ? 's' : ''} ${r.zones.join(', ')}` : '', r.adsense ? 'AdSense tag' : '', r.game ? 'game SDK' : ''].filter(Boolean).join(' · ') || 'no ad code';
      return `<div class="as-live">${btn}<span class="lv ok">${icon('check')}Matches</span><span class="note">${esc(what)}</span>${when}</div>`;
    }
    if (r.state === 'mismatch') return `<div class="as-live">${btn}<span class="lv bad">${icon('alert')}Mismatch</span><ul class="as-issues">${r.issues.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>${when}</div>`;
    if (r.state === 'blocked') return `<div class="as-live">${btn}<span class="lv grey">${icon('info')}Can't check from browser</span><span class="note">${esc(r.msg || '')}</span>${when}</div>`;
    return `<div class="as-live">${btn}<span class="lv warn">${icon('alert')}Couldn't read the page</span><span class="note">${esc(r.msg || '')}</span>${when}</div>`;
  }
  function row(s) {
    const on = isOn(s);
    const shown = s.ads.slice().sort((a, b) => (aOn(s, b) ? 1 : 0) - (aOn(s, a) ? 1 : 0));
    const host = s.host;
    const zs = amZones(s);
    const amOn = zs.some((z) => (sw() ? ADSW.zoneOn(host, z.id, z.def) : z.def));
    const siteSw = zs.length && sw() ? `<button type="button" class="sw${amOn ? ' on' : ''}" role="switch" aria-checked="${amOn}" aria-label="All AdMaven ads on ${esc(host)}" title="All AdMaven ads on this site" data-sw="site" data-host="${esc(host)}"${swBusy.has(host) ? ' disabled' : ''}><span class="sw-k"></span></button>` : '';
    return `<tr data-host="${esc(host)}" class="${on ? 'is-on' : 'is-off'}">
      <td class="as-site" data-l="Site"><a class="site-cell" href="https://${esc(host)}/" target="_blank" rel="noopener">${favicon(host)}<span><b>${esc(nameOf(host))}</b><span class="note block">${esc(host)}</span></span></a></td>
      <td class="as-st" data-l="Status"><span class="as-st-row"><span class="onoff ${on ? 'on' : 'off'}">${on ? 'ON' : 'OFF'}</span>${siteSw}</span><span class="as-since" title="${s.since ? 'Ads on since ' + esc(fmtSince(s.since)) : 'No start date'}">${s.since ? 'since ' + esc(CL.parseIso(s.since).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })) : ''}</span></td>
      <td class="as-ads" data-l="Ads applied">${shown.length ? `<div class="ap-list">${shown.map((a) => adPill(s, a)).join('')}</div>` : '<span class="muted">No ads</span>'}</td>
      <td class="as-why" data-l="Why">${esc(s.why || '')}${s.note ? `<span class="as-note">${esc(s.note)}</span>` : ''}${s.warn ? `<span class="as-warn">${icon('alert')}${esc(s.warn)}</span>` : ''}</td>
      <td class="as-sw" data-l="Switch in">${s.switch ? `<code>${esc(s.switch)}</code>` : '<span class="muted">–</span>'}</td>
      <td class="as-lv" data-l="Live check">${liveCell(s)}</td>
    </tr>`;
  }

  const isMm = (s) => !!(live[s.host] && live[s.host].state === 'mismatch');
  const passes = (s, f = F) => {
    if (f.q) { const q = f.q.toLowerCase(); if (!(s.host + ' ' + nameOf(s.host) + ' ' + (s.why || '')).toLowerCase().includes(q)) return false; }
    if (f.status !== 'all' && (f.status === 'on') !== isOn(s)) return false;
    if (f.type !== 'all' && !matchType(s, f.type)) return false;
    if (f.mm && !isMm(s)) return false;
    return true;
  };
  // how many sites a chip would show, with the other filters as they are
  const cnt = (k, v) => LIST.filter((s) => passes(s, { ...F, [k]: v })).length;

  function tiles() {
    const n = (fn) => LIST.filter(fn).length;
    const checked = LIST.filter((s) => live[s.host]).length;
    const mm = n(isMm);
    const T = [
      ['Ads ON', n(isOn), 'sites with any ad running', { status: 'on' }, 'good'],
      ['Ads OFF', n((s) => !isOn(s)), 'sites with no ads', { status: 'off' }, ''],
      ['AdMaven Floater', n((s) => has(s, 'floater')), 'bottom-of-screen ad', { type: 'floater' }, ''],
      ['AdMaven Pop', n((s) => has(s, 'pop')), 'popunder (new tab)', { type: 'pop' }, ''],
      ['AdSense tag on', n((s) => has(s, 'adsense')), 'account not approved yet', { type: 'adsense' }, ''],
      ['Game ads', n((s) => has(s, 'game')), 'Playgama / GameMonetize', { type: 'game' }, ''],
      ['Mismatch', mm, checked ? `${checked} of ${LIST.length} checked live` : 'press "Check all"', { mm: true }, mm ? 'bad' : checked ? 'good' : ''],
    ];
    return T.map(([l, v, sub, f, cls], i) => {
      const act = Object.entries(f).every(([k, x]) => F[k] === x);
      return `<button type="button" class="stat as-tile${cls ? ' ' + cls : ''}${act ? ' act' : ''}" data-i="${i}" aria-pressed="${act}" title="Show only these sites"><span class="stat-label">${esc(l)}</span><span class="stat-value">${v}</span><span class="stat-sub">${esc(sub)}</span></button>`;
    }).join('');
  }
  const TILE_F = [{ status: 'on' }, { status: 'off' }, { type: 'floater' }, { type: 'pop' }, { type: 'adsense' }, { type: 'game' }, { mm: true }];

  function bar() {
    const chip = (k, v, label) => `<button type="button" class="chip" data-k="${k}" data-v="${esc(String(v))}" aria-pressed="${F[k] === v}">${esc(label)}<span class="chip-n">${cnt(k, v)}</span></button>`;
    const any = F.q || F.status !== 'all' || F.type !== 'all' || F.mm;
    return `<div class="as-bar" id="asBar">
        <div class="as-bar-row">
          <label class="pop-search as-q">${icon('search')}<input type="search" id="asQ" placeholder="Search sites" aria-label="Search sites" value="${esc(F.q)}" autocomplete="off"></label>
          <div class="chips as-grp" role="group" aria-label="Status">${chip('status', 'all', 'All')}${chip('status', 'on', 'ON')}${chip('status', 'off', 'OFF')}</div>
          <button type="button" class="chip as-mm" data-k="mm" data-v="1" aria-pressed="${F.mm}">${icon('alert')}Mismatch only<span class="chip-n">${cnt('mm', true)}</span></button>
          ${any ? `<button type="button" class="link-btn" id="asReset">Clear filters</button>` : ''}
          <span class="note as-count" id="asCount"></span>
        </div>
        <div class="chips as-types" role="group" aria-label="Ad type">${chip('type', 'all', 'All ad types')}${TYPE_CHIPS.map(([k, l]) => chip('type', k, l)).join('')}</div>
      </div>`;
  }

  function draw() {
    const rows = LIST.filter((s) => passes(s));
    $('#asTiles').innerHTML = tiles();
    const b = $('#asBarWrap');
    const focused = document.activeElement && document.activeElement.id === 'asQ';
    const pos = focused ? document.activeElement.selectionStart : 0;
    b.innerHTML = bar();
    if (focused) { const q = $('#asQ'); q.focus(); try { q.setSelectionRange(pos, pos); } catch { /* ignore */ } }
    $('#asCount').textContent = `Showing ${rows.length} of ${LIST.length} sites`;
    $('#asBody').innerHTML = rows.map(row).join('') || `<tr><td colspan="6" class="empty-row">No site matches these filters. <button type="button" class="link-btn" id="asReset2">Clear filters</button></td></tr>`;
    const ck = LIST.filter((s) => live[s.host]).length;
    const last = Math.max(0, ...LIST.map((s) => (live[s.host] ? live[s.host].t : 0)));
    $('#asLast').textContent = ck ? `Live check: ${ck} of ${LIST.length} sites, last ${ago(last)}` : 'Not checked live yet';
  }
  const setF = (patch) => { F = { ...F, ...patch }; saveF(); draw(); };

  async function checkAll(list) {
    const btn = $('#asAll');
    const todo = list.slice();
    let done = 0;
    const prog = () => { if (btn) btn.innerHTML = `<span class="spinner"></span>Checking ${done} / ${list.length}`; };
    if (btn) btn.disabled = true;
    prog();
    todo.forEach((s) => running.add(s.host));
    draw();
    await Promise.all(Array.from({ length: 4 }, async () => {
      while (todo.length) {
        const s = todo.shift();
        try { await checkOne(s); } catch { /* shown as not checked */ }
        done++; prog();
        if (document.body.contains($('#asBody'))) draw();
      }
    }));
    if (btn && document.body.contains(btn)) { btn.disabled = false; btn.innerHTML = `${icon('refresh')}Check all`; }
  }

  function view() {
    const on = LIST.filter(isOn).length;
    paint(pageHead('Ads', 'Ads status', `Every site: which ads are on, why, and where to switch them · ${on} of ${LIST.length} sites with ads`,
      `<div class="ph-actions"><span class="note" id="asLast"></span><button type="button" class="btn primary" id="asAll">${icon('refresh')}Check all</button></div>`)
      + `<div class="banner">${icon('info')}<div><b>AdSense shows no ads yet.</b> The account was rejected for "low value content" (re-apply pending), so an AdSense tag only waits for approval. Money today comes from AdMaven (and Playgama / GameMonetize on VOLTARC). Click an AdMaven pill (or a site's switch) to turn it on or off: it reaches the site within about 5 minutes, on sites whose live code loads <code>am.js</code> (Check live shows it). AdSense and game ads still change only in the site's <b>Switch in</b> file.</div></div>`
      + `<div class="stat-grid as-tiles" id="asTiles"></div>
        <div id="asBarWrap" class="as-bar-wrap"></div>
        <section class="card as-card"><div class="table-wrap"><table class="as-tbl">
          <thead><tr><th>Site</th><th>Status</th><th>Ads applied</th><th>Why</th><th>Switch in</th><th>Live check</th></tr></thead>
          <tbody id="asBody"></tbody></table></div></section>
        <p class="note">Pills: <span class="ap am">AdMaven</span> <span class="ap gg">AdSense</span> <span class="ap gm">Game ads</span> <span class="ap am off">switched off<i>off</i></span>. The number in a pill is the AdMaven zone. "Check live" reads the home page from this browser and compares it with <code>adsStatus</code> in config.js.</p>`);
    // the filter bar sticks under the top bar, whose height changes with the screen
    const top = () => { const m = $('.mtop'); app.style.setProperty('--as-top', (m && getComputedStyle(m).position === 'sticky' ? m.offsetHeight : 0) + 'px'); };
    top();
    draw();
    // the admin switches (who is switched on or off here) come in after the first draw
    if (window.ADSW) ADSW.load().then(() => { if (document.body.contains($('#asBody'))) draw(); }).catch(() => {});

    $('#asAll').addEventListener('click', () => checkAll(LIST.filter((s) => passes(s))));
    // listeners live until the next render of this page or until you leave it
    if (listen) listen.abort();
    listen = new AbortController();
    const signal = listen.signal;
    app.addEventListener('click', onClick, { signal });
    app.addEventListener('input', onInput, { signal });
    window.addEventListener('resize', top, { signal });
    window.addEventListener('hashchange', () => { if (!/^#\/admaven\/status/.test(location.hash)) listen.abort(); }, { signal });
  }
  let listen = null;
  function onClick(e) {
    const t = e.target;
    const swb = t.closest('[data-sw]');
    if (swb && !swb.disabled) {
      const s = LIST.find((x) => x.host === swb.dataset.host);
      if (!s || !window.ADSW) return;
      const zs = amZones(s);
      const key = swb.dataset.sw === 'site' ? s.host : s.host + '|' + swb.dataset.zone;
      let job;
      if (swb.dataset.sw === 'site') {
        const on = zs.some((z) => ADSW.zoneOn(s.host, z.id, z.def));
        job = () => ADSW.setSite(s.host, !on, zs);
      } else {
        const z = zs.find((x) => x.id === swb.dataset.zone);
        if (!z) return;
        job = () => ADSW.setZone(s.host, z.id, !ADSW.zoneOn(s.host, z.id, z.def), zs);
      }
      swBusy.add(key); draw();
      job().catch((err) => { alert(err.message || String(err)); }).finally(() => { swBusy.delete(key); if (document.body.contains($('#asBody'))) draw(); });
      return;
    }
    const tile = t.closest('.as-tile');
    if (tile) { const f = TILE_F[+tile.dataset.i]; const act = Object.entries(f).every(([k, x]) => F[k] === x); setF(act ? { status: 'all', type: 'all', mm: false } : { status: 'all', type: 'all', mm: false, ...f }); return; }
    const chip = t.closest('.as-bar .chip');
    if (chip) {
      const k = chip.dataset.k;
      if (k === 'mm') setF({ mm: !F.mm });
      else setF({ [k]: F[k] === chip.dataset.v && chip.dataset.v !== 'all' ? 'all' : chip.dataset.v });
      return;
    }
    if (t.closest('#asReset, #asReset2')) { setF({ q: '', status: 'all', type: 'all', mm: false }); return; }
    const b = t.closest('.as-chk');
    if (b) {
      const s = LIST.find((x) => x.host === b.dataset.host);
      if (!s) return;
      running.add(s.host); draw();
      checkOne(s).finally(() => { if (document.body.contains($('#asBody'))) draw(); });
    }
  }
  let qTimer = 0;
  function onInput(e) {
    if (e.target.id !== 'asQ') return;
    clearTimeout(qTimer);
    const v = e.target.value;
    qTimer = setTimeout(() => setF({ q: v }), 120);
  }

  window.ADSTATUS = { route: () => view(), list: LIST, detect, compare, live: (h) => live[h] || null, check: (h) => { const s = LIST.find((x) => x.host === h); return s ? checkOne(s) : Promise.resolve(); } };
})();
