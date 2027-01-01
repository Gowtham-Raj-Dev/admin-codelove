/* Ads section: AdMaven (the only ad network we use; Adsterra was removed on 2026-12-15).
 *   #/admaven            AdMaven earnings per zone (old #/admaven/admaven and #/admaven/adsterra links land here too)
 *   #/admaven/status     Ads status: every site's ads, why, live check (adstatus.js)
 *   #/admaven/daily      Daily revenue table (own From/To filter, default since ads started) with totals + CSV;
 *                        By day (a day opens to its sites + impressions) or By site (matrix), from one call per site
 *   #/admaven/compare    Our count of opened Pop ads vs AdMaven's impressions, with a reading
 *   #/admaven/impact     Before vs after ads (our own tracker)
 *   #/admaven/countries  CPM per country                  #/admaven/setup     AdMaven API key
 *
 * Data: AdMaven's public reports API, called straight from the browser (it sends Access-Control-Allow-Origin: *):
 *   GET https://publishers.ad-maven.com/api/public/reports?api_token=…&group_by=report_date|country_code|subid
 *       &from_date=YYYY-MM-DD&to_date=YYYY-MM-DD&tags=<zone ids>&columns=net_requests,gross_requests,total_impressions,total_revenue
 * group_by=tags returns HTTP 500 on AdMaven's side, so each zone (site) is asked for separately.
 * The API key never goes into this public repo: it is pasted on Setup and kept in Firestore keys/ads (see ADKEYS).
 * The API only reads reports. Placements, ad formats and payouts are managed in the AdMaven dashboard. */
/* ADKEYS: the AdMaven key, kept in Firestore keys/ads { am: key, up: when changed (ms) } (owner-only rules) so every
 * device the owner signs in on has it — the repo is public, so it can't go there. localStorage is the local copy. */
(() => {
  'use strict';
  const FIELD = { cl_am_key: 'am' };
  const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k) || ''; if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { return ''; } };
  ls('cl_at_key', ''); // the old Adsterra token, no longer used: drop this browser's copy
  const signedIn = () => (window.OWN && OWN.user && OWN.user()) || null;
  const ref = () => OWN.db().collection('keys').doc('ads');
  let pulled = null;
  /** Once per page load, after sign-in: copy the saved key into this browser. Never throws. */
  function pull() {
    if (!pulled) {
      pulled = (async () => {
        try {
          OWN.init();
          const user = await OWN.authReady();
          if (!user) { pulled = null; return false; }
          const snap = await ref().get();
          const d = snap.exists ? snap.data() : {};
          let changed = false;
          for (const [k, f] of Object.entries(FIELD)) {
            const local = ls(k);
            if (d[f] && d[f] !== local) { ls(k, d[f]); changed = true; }
            else if (!snap.exists && local) ref().set({ [f]: local, up: Date.now() }, { merge: true }).catch(() => {}); // nothing saved yet: upload this browser's key
          }
          if (changed) window.dispatchEvent(new Event('cl-am-key'));
          return true;
        } catch { pulled = null; return false; }
      })();
    }
    return pulled;
  }
  /** Save (or with '' remove) the key here and in Firestore. Resolves to true when it reached Firestore. */
  async function push(k, value) {
    ls(k, value);
    if (!signedIn()) return false;
    try {
      await ref().set({ [FIELD[k]]: value || firebase.firestore.FieldValue.delete(), up: Date.now() }, { merge: true });
      return true;
    } catch { return false; }
  }
  window.ADKEYS = { pull, push, get: (k) => ls(k) };
})();

/* ADSW: the AdMaven on/off switches. One public-read, owner-write Firestore doc mt/admaven_switch
 *   { on: true, s: label, b: JSON { s: { host: { off: 1, z: { zoneId: 1|0 } } }, cl: { on: 1|0, h: hours }, at }, at }
 * that admin.codelove.in/am.js reads on every site (cached 5 minutes per visitor). A zone with no entry keeps the
 * site's own default (config.js adsStatus `on` = what the site's code does). The doc fits the existing mt/ rules. */
(() => {
  'use strict';
  const FB = (window.ADMIN_CONFIG || {}).firebase || {};
  const READ = `https://firestore.googleapis.com/v1/projects/${FB.projectId}/databases/(default)/documents/mt/admaven_switch?key=${FB.apiKey}`;
  // lim = the Pop limit and the "Ads policy" tab (am.js limits()): on, n ads, then a break of h hours,
  // x = hosts with no limit, t = { host: name } with the tab. The defaults here must match am.js.
  const TAB_NAMES = {
    'models.codelove.in': '3D Models',
    'videocut.codelove.in': 'VideoCut',
    'downloader.codelove.in': 'Insta Downloader',
    'linkinbio.codelove.in': 'Link in Bio',
    'videomaker.codelove.in': 'Video Maker',
    'minisites.codelove.in': 'Minisites',
    'apps.codelove.in': 'CodeLove Apps',
    'toolkit.codelove.in': 'Toolkit',
    'videotogif.codelove.in': 'Video to GIF',
    'videotoimages.codelove.in': 'Video to Images',
    'satisfying-video-maker.codelove.in': 'Satisfying Video Maker',
    'utubeflow.codelove.in': 'UTubeFlow',
    'noiseremover.codelove.in': 'Noise Remover',
    'audiototext.codelove.in': 'Audio to Text',
    'audiotranslator.codelove.in': 'Audio Translator',
    'webly.codelove.in': 'Webly',
    'icons.codelove.in': 'VectorIcons',
    'hdri.codelove.in': 'HDRI Studio',
    'pbr-textures.codelove.in': 'PBR Textures',
    'games.codelove.in': 'CodeLove Games',
    'voltarc.codelove.in': 'VOLTARC',
    'javaplay.codelove.in': 'JavaPlay'
  };
  const LIM = () => ({ on: 1, n: 3, h: 2, x: [], t: { ...TAB_NAMES } });
  const blank = () => ({ s: {}, cl: { on: 1, h: 1 }, lim: LIM(), at: 0 });
  const whole = (v, min, max, d) => { const n = Math.round(Number(v)); return n >= min && n <= max ? n : d; };
  function norm(v) {
    const o = blank();
    if (!v || typeof v !== 'object') return o;
    if (v.s && typeof v.s === 'object') o.s = v.s;
    if (v.cl && typeof v.cl === 'object') {
      const h = Number(v.cl.h);
      o.cl = { on: v.cl.on === 0 || v.cl.on === false ? 0 : 1, h: Number.isFinite(h) && h >= 0 && h <= 168 ? h : 1 };
    }
    if (v.lim && typeof v.lim === 'object') {
      const l = v.lim;
      o.lim = { on: l.on ? 1 : 0, n: whole(l.n, 1, 20, 3), h: whole(l.h, 1, 72, 2), x: Array.isArray(l.x) ? l.x.filter((h) => typeof h === 'string') : [], t: l.t && typeof l.t === 'object' ? { ...l.t } : {} };
    }
    o.at = Number(v.at) || 0;
    return o;
  }
  let cur = null, inflight = null;
  /** The switches as saved (public read, no sign-in needed). */
  function load(force) {
    if (cur && !force) return Promise.resolve(cur);
    if (inflight) return inflight;
    inflight = fetch(READ, { cache: 'no-store' }).then(async (r) => {
      if (r.status === 404) return blank();
      if (!r.ok) throw new Error(`Couldn't read the ad switches (HTTP ${r.status}).`);
      const j = await r.json();
      let v = {};
      try { v = JSON.parse((j.fields && j.fields.b && j.fields.b.stringValue) || '{}'); } catch { v = {}; }
      return norm(v);
    }).then((v) => (cur = v)).finally(() => { inflight = null; });
    return inflight;
  }
  const entry = (host) => (cur && cur.s && cur.s[host]) || {};
  const override = (host, zone) => { const z = entry(host).z; return z && (z[zone] === 0 || z[zone] === 1) ? z[zone] : null; };
  const siteOff = (host) => !!entry(host).off;
  /** Is this zone running now: site switch, then the zone's own switch, then the site's default. */
  const zoneOn = (host, zone, def) => { if (siteOff(host)) return false; const o = override(host, zone); return o === null ? !!def : !!o; };
  /** Change the switches (mut gets a copy) and save them. Owner only. */
  async function save(mut) {
    OWN.init();
    const user = await OWN.authReady();
    if (!user) throw new Error('Sign in first (Analytics → Sign in): only the owner can switch ads.');
    await load(true);
    const next = norm(JSON.parse(JSON.stringify(cur || blank())));
    mut(next);
    for (const [h, s] of Object.entries(next.s)) {
      if (!s || typeof s !== 'object') { delete next.s[h]; continue; }
      if (s.z) { for (const k of Object.keys(s.z)) if (s.z[k] !== 0 && s.z[k] !== 1) delete s.z[k]; if (!Object.keys(s.z).length) delete s.z; }
      if (!s.off) delete s.off;
      if (!Object.keys(s).length) delete next.s[h];
    }
    next.at = Date.now();
    const b = JSON.stringify({ s: next.s, cl: next.cl, lim: next.lim, at: next.at });
    if (b.length > 5000) throw new Error('Too many switches to save in one place (5,000 characters).');
    await OWN.db().collection('mt').doc('admaven_switch').set({ on: true, s: 'AdMaven switches (read by admin.codelove.in/am.js)', b, at: next.at });
    cur = next;
    window.dispatchEvent(new Event('cl-adsw'));
    return cur;
  }
  /** One zone on or off. Equal to the site's default = the entry is removed (the site decides again). */
  // zones: [{id, def}] of that site. Turning one zone on while the whole site is off keeps its other zones off.
  const setZone = (host, zone, want, zones) => save((n) => {
    const s = (n.s[host] ||= {});
    s.z ||= {};
    const put = (z, on) => { if (!!on === !!z.def) delete s.z[z.id]; else s.z[z.id] = on ? 1 : 0; };
    if (want && s.off) { for (const z of zones) if (z.id !== zone) put(z, false); delete s.off; }
    const me = zones.find((z) => z.id === zone) || { id: zone, def: false };
    put(me, want);
  });
  /** The whole site. Turning a site on whose zones are all off switches its Floater (or first zone) on. */
  const setSite = (host, want, zones) => save((n) => {
    const s = (n.s[host] ||= {});
    if (!want) { s.off = 1; return; }
    delete s.off;
    const anyOn = zones.some((z) => { const o = s.z && (s.z[z.id] === 0 || s.z[z.id] === 1) ? s.z[z.id] : null; return o === null ? z.def : !!o; });
    if (!anyOn && zones.length) {
      const z = zones.find((x) => x.t === 'floater') || zones[0];
      s.z ||= {};
      if (z.def) delete s.z[z.id]; else s.z[z.id] = 1;
    }
  });
  const setClose = (on, h) => save((n) => { n.cl = { on: on ? 1 : 0, h }; });
  /** Change the Pop limit settings: mut gets { on, n, h, x, t }. */
  const setLim = (mut) => save((n) => mut(n.lim));
  window.ADSW = { TAB_NAMES, setLim, load, get: () => cur, override, siteOff, zoneOn, setZone, setSite, setClose };
})();

(() => {
  'use strict';
  const { $, $$, num, compact, esc, icon, pageHead, loading, paint, table, kpiChart, deltaHtml, eachDay, rangeText } = CL;
  const AM = (window.ADMIN_CONFIG || {}).admaven || {};
  // Every AdMaven zone on every site, from config.js adsStatus (the single list; `def` = what the site's code does)
  // plus anything only in admaven.zones. FMT names the formats.
  const FMT = { pop: 'Pop', floater: 'Floater', push: 'In-page push', inter: 'Interstitial', lightbox: 'LightBox' };
  const AM_SITES = (() => {
    const by = new Map();
    for (const s of (window.ADMIN_CONFIG || {}).adsStatus || []) {
      const zs = (s.ads || []).filter((a) => a.zone);
      if (!zs.length) continue;
      by.set(s.host, { host: s.host, since: s.since || '', note: s.note || '', zones: zs.map((a) => ({ id: String(a.zone), t: a.t, format: FMT[a.t] || a.t, def: !!a.on, pending: a.pending || '' })) });
    }
    for (const z of AM.zones || []) {
      const x = by.get(z.host) || { host: z.host, since: '', note: '', zones: [] };
      if (!x.zones.some((y) => y.id === String(z.id))) x.zones.push({ id: String(z.id), t: z.t || '', format: z.format || '', def: true, pending: '' });
      by.set(z.host, x);
    }
    return [...by.values()];
  })();
  const ZONES = AM_SITES.flatMap((s) => s.zones.map((z) => ({ ...z, host: s.host })));
  /** Run fn over items, n at a time. */
  async function pool(items, n, fn) {
    const q = items.slice();
    await Promise.all(Array.from({ length: Math.min(n, q.length) }, async () => { while (q.length) { const x = q.shift(); await fn(x); } }));
  }
  const FLOORS = AM.floors || {};
  const SINCE = AM.since || '2026-12-08';
  const DASH = AM.dash || 'https://publishers.ad-maven.com/statistics';
  const API = 'https://publishers.ad-maven.com/api/public/reports';
  const COLS = 'net_requests,gross_requests,total_impressions,total_revenue';
  const KEY = 'cl_am_key';
  const EYEBROW = 'Ads';
  const app = $('#app');

  // kept in Firestore keys/ads (owner only) + this browser, so every signed-in device has it (see ADKEYS above)
  const getKey = () => ADKEYS.get(KEY);
  const setKey = (k) => ADKEYS.push(KEY, k);
  const usd = (v) => '$' + (Number(v) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: v && Math.abs(v) < 1 ? 3 : 2 });
  const cpm = (rev, imp) => (imp ? (rev / imp) * 1000 : 0);
  let regionNames = null;
  try { regionNames = new Intl.DisplayNames(['en'], { type: 'region' }); } catch {}
  const countryName = (c) => { if (!c || c === '--') return 'Unknown'; try { return (regionNames && regionNames.of(c.toUpperCase())) || c; } catch { return c; } };

  // ---------- API ----------
  const cache = new Map();
  /** Rows of one report: [{date, country, subid, imp, rev, nreq, greq}]. Accepts rows as objects or as arrays + columns. */
  function normalize(msg) {
    const names = (msg.columns || []).map((c) => (typeof c === 'string' ? c : c && (c.name || c.key || c.id)) || '');
    return (msg.results || []).map((r) => {
      const o = Array.isArray(r) ? Object.fromEntries(names.map((n, i) => [n, r[i]])) : r || {};
      const pick = (...ks) => { for (const k of ks) if (o[k] != null && o[k] !== '') return o[k]; return null; };
      return {
        date: String(pick('report_date', 'date', 'day') || '').slice(0, 10),
        country: String(pick('country_code', 'country', 'geo') || '').toUpperCase(),
        subid: String(pick('subid', 'sub_id') || ''),
        imp: Number(pick('total_impressions', 'impressions')) || 0,
        rev: Number(pick('total_revenue', 'revenue')) || 0,
        nreq: Number(pick('net_requests')) || 0,
        greq: Number(pick('gross_requests')) || 0,
      };
    });
  }
  async function report(zone, group, from, to, key = getKey()) {
    const ck = [zone, group, from, to].join('|');
    if (cache.has(ck)) return cache.get(ck);
    // zone: one id, several ids comma-separated (one site), or '' for the whole account (no tags filter)
    const tags = zone ? `&tags=${encodeURIComponent(zone).replace(/%2C/gi, ',')}` : '';
    const url = `${API}?api_token=${encodeURIComponent(key)}&group_by=${group}&from_date=${from}&to_date=${to}${tags}&columns=${COLS}`;
    let res;
    try { res = await fetch(url, { cache: 'no-store' }); } catch (e) { throw new Error('Could not reach AdMaven (network or ad blocker): ' + e.message); }
    if (res.status === 401 || res.status === 403) throw Object.assign(new Error('AdMaven did not accept the API key. Check it on Setup.'), { badKey: true });
    if (!res.ok) throw new Error(`AdMaven answered HTTP ${res.status}. Try again in a few minutes.`);
    const j = await res.json();
    if (j.type === 'error') throw new Error('AdMaven: ' + (typeof j.message === 'string' ? j.message : JSON.stringify(j.message)));
    const rows = normalize(j.message || {});
    cache.set(ck, rows);
    return rows;
  }
  /** Daily totals per zone for a range: { zoneId: { 'YYYY-MM-DD': {imp, rev, nreq, greq} } } */
  async function loadGameRev() {
    try {
      if (!window.OWN || !OWN.db) return {};
      OWN.init();
      const user = await OWN.authReady();
      if (!user || !OWN.db()) return {};
      const snap = await OWN.db().collection('gr').get();
      const out = {};
      snap.forEach((d) => {
        const x = d.data() || {};
        out[d.id] = { pg: Number(x.pg) || 0, gm: Number(x.gm) || 0 };
      });
      return out;
    } catch {
      return {};
    }
  }
  /** Daily totals per zone: { zoneId: { 'YYYY-MM-DD': {imp, rev, nreq, greq} } }. Only zones that run now or by
   *  default are asked (a zone that is off and was never on has nothing to report); 6 calls at a time. */
  async function daily(from, to, zones = ZONES) {
    const out = {};
    let bad = null;
    await pool(zones, 6, async (z) => {
      if (bad) return;
      try {
        const rows = await report(z.id, 'report_date', from, to);
        const d = (out[z.id] = {});
        for (const r of rows) { const x = (d[r.date] ||= { imp: 0, rev: 0, nreq: 0, greq: 0 }); x.imp += r.imp; x.rev += r.rev; x.nreq += r.nreq; x.greq += r.greq; }
      } catch (e) { if (e.badKey) bad = e; else out[z.id] = { __err: true }; }
    });
    if (bad) throw bad;
    return out;
  }
  // ---------- AdMaven revenue per site (Daily revenue page) ----------
  // group_by=tags is a 500 on AdMaven's side, so: one report_date call per site with tags = all that site's zones
  // (from config adsStatus + admaven.zones), 4 at a time, plus one call without tags for the whole account.
  // Whatever the account total has beyond the sites' sum shows as "Other / unassigned" (a zone not in config).
  // Sites whose zones are all switched off (games sites) are skipped: anything they earned lands in Other.
  const AD_SITES = (() => {
    const by = {};
    const add = (host, zone, used) => { const x = (by[host] ||= { host, zones: [], used: false }); if (!x.zones.includes(zone)) x.zones.push(zone); if (used) x.used = true; };
    for (const s of (window.ADMIN_CONFIG || {}).adsStatus || []) for (const a of s.ads || []) if (a.zone) add(s.host, a.zone, !!(a.on || a.pending));
    for (const z of AM.zones || []) add(z.host, String(z.id), true);
    return Object.values(by);
  })();
  // sites to ask AdMaven about: any zone on by default, or switched on from the admin
  const usedSites = () => AD_SITES.filter((x) => x.used || x.zones.some((id) => window.ADSW && ADSW.get() && ADSW.override(x.host, id) === 1));
  const SKEY = 'cl_am_bysite2', STTL = 10 * 60e3; // sessionStorage, 10 minutes: switching views or pages doesn't ask again
  const ssAll = () => { try { return JSON.parse(sessionStorage.getItem(SKEY) || '{}') || {}; } catch { return {}; } };
  const byDate = (rows) => { const d = {}; for (const r of rows) { const x = (d[r.date] ||= { imp: 0, rev: 0, req: 0 }); x.imp += r.imp; x.rev += r.rev; x.req += r.greq || 0; } return d; };
  /** { sites: { host: { date: {rev, imp} } }, total: { date: {rev, imp} } | null, errs: [host] } */
  async function bySite(from, to) {
    const ck = `${from}|${to}`, all = ssAll();
    if (all[ck] && Date.now() - all[ck].t < STTL) return all[ck].v;
    await ADSW.load().catch(() => null);
    const sites = {}, errs = [], q = [{ host: '', zones: [] }, ...usedSites()];
    let total = null, bad = null;
    await Promise.all(Array.from({ length: 4 }, async () => {
      while (q.length && !bad) {
        const s = q.shift();
        try {
          const rows = await report(s.zones.join(','), 'report_date', from, to);
          if (s.host) sites[s.host] = byDate(rows); else total = byDate(rows);
        } catch (e) { if (e.badKey) bad = e; else if (s.host) errs.push(s.host); }
      }
    }));
    if (bad) throw bad;
    const v = { sites, total, errs };
    if (!errs.length) { for (const k of Object.keys(all)) if (Date.now() - all[k].t >= STTL) delete all[k]; all[ck] = { t: Date.now(), v }; try { sessionStorage.setItem(SKEY, JSON.stringify(all)); } catch { /* full */ } }
    return v;
  }

  function sum(byDay, from, to) {
    const t = { imp: 0, rev: 0, nreq: 0, greq: 0 };
    eachDay(from, to, (d) => { const x = byDay[d]; if (x) { t.imp += x.imp; t.rev += x.rev; t.nreq += x.nreq; t.greq += x.greq; } });
    return t;
  }

  // ---------- views ----------
  const tile = (label, value, sub = '', cls = '') => `<div class="stat${cls ? ' ' + cls : ''}"><span class="stat-label">${label}</span><span class="stat-value">${value}</span><span class="stat-sub">${sub}</span></div>`;
  const dashBtn = `<a class="btn" href="${DASH}" target="_blank" rel="noopener">${icon('ext')}AdMaven dashboard</a>`;
  const sinceNote = (R) => (R.start < SINCE ? `<div class="banner">${icon('info')}<div>AdMaven ads started on <b>${CL.fmtDate(SINCE)}</b>. Days before that are empty.</div></div>` : '');
  const tzNote = '<p class="note">AdMaven counts days in GMT (5:30 behind IST). Its numbers can lag a few hours behind.</p>';

  function viewNoKey(title) {
    paint(pageHead(EYEBROW, title, 'Connect your AdMaven API key to see earnings here.', dashBtn)
      + `<div class="banner warn">${icon('key')}<div><b>No API key yet.</b> In AdMaven open Settings → <b>API Key</b>, copy it and paste it on <a href="${CL.link({ src: 'am', tab: 'setup' })}">Setup</a>. Saved once, it works on every device you sign in on.</div></div>`, false);
  }

  // ---------- Ad limit: how many Pop ads a visitor gets before the break, and the "Ads policy" tab ----------
  let limOpen = false; // the site list stays open while its switches redraw the page
  function limitCard(sites) {
    const L = (ADSW.get() || {}).lim;
    if (!L) return '';
    const list = sites.filter((s) => s.zs.some((z) => z.t === 'pop')).sort((a, b) => siteName(a.host).localeCompare(siteName(b.host)));
    const lim = (h) => !L.x.includes(h), tab = (h) => !!L.t[h];
    const nLim = list.filter((s) => lim(s.host)).length, nTab = list.filter((s) => lim(s.host) && tab(s.host)).length;
    const wait = busy.has('lim');
    const field = (id, label, v, max, picks) => `<div class="lim-f"><label for="${id}">${label}</label><input id="${id}" type="number" inputmode="numeric" min="1" max="${max}" step="1" value="${v}"${wait ? ' disabled' : ''}>
        <div class="lim-p" role="group" aria-label="${label}">${picks.map((p) => `<button type="button" class="chip" data-lim="pick" data-for="${id}" data-v="${p}">${p}</button>`).join('')}</div></div>`;
    return `<section class="card lim-card${L.on ? '' : ' is-off'}">
      <div class="card-head"><div><h2>Ad limit</h2><p class="note">${L.on ? `A visitor gets <b>${L.n} Pop ${L.n === 1 ? 'ad' : 'ads'}</b>, then a <b>${L.h}-hour break</b>, on each site.` : 'Off: no site has a limit, and the "Ads policy" tab is hidden.'}</p></div>${swBtn(!!L.on, 'data-lim="on"', 'Ad limit on all sites', wait)}</div>
      ${L.on ? `<form class="lim-form" novalidate>${field('limN', 'Ads before the break', L.n, 20, [1, 2, 3, 5])}${field('limH', 'Break, in hours', L.h, 72, [1, 2, 3, 5, 12, 24])}
        <div class="lim-go"><button class="btn primary" type="submit"${wait ? ' disabled' : ''}>${icon('check')}Save</button><span class="note" id="limMsg" role="status"></span></div></form>
      <details class="lim-sites"${limOpen ? ' open' : ''}><summary>Choose per site <span class="note">limit on ${nLim} of ${list.length} · Ads policy tab on ${nTab}</span></summary>
        <div class="lim-tbl"><div class="lim-row lim-hd"><span>Site</span><span>Limit</span><span>Ads policy tab</span></div>
        ${list.map((s) => `<div class="lim-row"><span class="site-cell">${CL.favicon(s.host)}<span>${esc(siteName(s.host))}</span></span>${swBtn(lim(s.host), `data-lim="site" data-host="${esc(s.host)}"`, `Limit on ${s.host}`, wait)}${swBtn(lim(s.host) && tab(s.host), `data-lim="tab" data-host="${esc(s.host)}"`, `Ads policy tab on ${s.host}`, wait || !lim(s.host))}</div>`).join('')}</div>
        <p class="note">No limit = AdMaven decides how many Pop ads open. The tab needs the limit, and shows only while Pop runs on that site.</p></details>` : ''}
      <p class="note">This only limits ads. To stop ads on a site completely, use its switch in the list below. Changes reach the sites within about 5 minutes, on the next page load.</p>
    </section>`;
  }

  // ---------- Pops opened (our own count) vs counted by AdMaven ----------
  // am.js + t.js write clk "ad {GMT day} :: Pop 1|2|3|4+" into d/{IST day}_{host}. A GMT day runs 05:30–05:30 IST, so
  // it is spread over two IST docs. Counting started partway through POPS_FROM: that day is not complete.
  const POPS_FROM = '2026-12-31';
  const popDocs = new Map();
  async function loadPops(hosts, from, to) {
    const want = [];
    const a = from < POPS_FROM ? POPS_FROM : from, today = CL.iso(CL.istToday());
    if (to < a) return {};
    const b = CL.iso(CL.addDays(CL.parseIso(to), 1));
    eachDay(a, b > today ? today : b, (d) => hosts.forEach((h) => want.push([d, h])));
    await pool(want, 12, async ([d, h]) => {
      const id = `${d}_${h.replace(/\./g, '_')}`;
      if (!popDocs.has(id)) { const s = await OWN.db().collection('d').doc(id).get(); popDocs.set(id, s.exists ? s.data().clk || {} : {}); }
    });
    const out = {};
    for (const [d, h] of want) {
      const m = popDocs.get(`${d}_${h.replace(/\./g, '_')}`);
      for (const k in m) {
        const x = /^ad%20(\d{4}-\d\d-\d\d)%20%3A%3A%20Pop%20(1|2|3|4)/.exec(k);
        if (!x || x[1] < a || x[1] > to) continue;
        const o = ((out[h] ||= {})[x[1]] ||= { 1: 0, 2: 0, 3: 0, 4: 0 }); // per site, per GMT day
        o[x[2]] += Number(m[k]) || 0;
      }
    }
    return out;
  }
  // ---------- Our count vs AdMaven (#/admaven/compare) ----------
  const P0 = () => ({ p1: 0, p2: 0, p3: 0, p4: 0, open: 0, am: 0, rev: 0 });
  const padd = (a, b) => { for (const k in a) a[k] += b[k] || 0; return a; };
  const share = (r) => (r.open ? `${Math.round((r.am / r.open) * 100)}%` : '–');
  /** What the two counts say together. x = totals of full days only. min = ads needed before it says anything. */
  function reading(x, min) {
    if (x.open < min) return { k: 'wait', pill: 'Not enough yet', cls: '', title: 'Not enough data yet', text: `This needs at least ${min} opened ads on full days (now ${num(x.open)}). Check again in a day or two.` };
    const ofAll = x.am / x.open, ofFirst = x.p1 ? x.am / x.p1 : 0;
    if (ofAll > 1.15) return { k: 'more', pill: 'More than opened', cls: '', title: 'AdMaven counts more than the ad tabs we opened', text: 'Its number probably includes other ads of the same zone (on 3D Models the Pop zone also shows small cards), or visitors our tracker missed.' };
    if (ofAll >= 0.8) return { k: 'all', pill: 'Counts most', cls: 'good', title: 'AdMaven counts most of the ads that open', text: 'The 2nd and 3rd ads seem to count too, so the current limit looks fine.' };
    if (ofFirst < 0.6) return { k: 'low', pill: 'Counts too few', cls: 'bad', title: 'AdMaven counts far fewer ads than we open', text: `Even the first ad per visitor is not fully counted (${num(x.am)} counted, ${num(x.p1)} first ads). Copy the numbers and ask AdMaven why.` };
    if (ofFirst <= 1.2) return { k: 'first', pill: 'About 1 per visitor', cls: 'warn', title: 'AdMaven seems to count only the first ad per visitor', text: `Its number (${num(x.am)}) is close to our first ads (${num(x.p1)}), so the 2nd and 3rd ads probably earn nothing. You could try a limit of 1 ad for a few days and compare the revenue.` };
    return { k: 'part', pill: 'Counts some', cls: 'warn', title: 'AdMaven counts the first ad and some of the others', text: `${num(x.am)} counted: more than the first ads (${num(x.p1)}), fewer than all opened (${num(x.open)}).` };
  }
  async function viewCompare(R, alive) {
    const TITLE = 'Our count vs AdMaven';
    if (R.end < POPS_FROM) { paint(pageHead(EYEBROW, TITLE, esc(rangeText(R)), dashBtn) + `<div class="banner">${icon('info')}<div>We started counting opened ads on <b>${esc(CL.fmtDate(POPS_FROM))}</b>. Pick a later date.</div></div>`); return; }
    const from = R.start < POPS_FROM ? POPS_FROM : R.start, to = R.end;
    await ADSW.load().catch(() => null);
    const zones = ZONES.filter((z) => z.t === 'pop' && (z.def || ADSW.zoneOn(z.host, z.id, z.def) || ADSW.override(z.host, z.id) !== null));
    const hosts = [...new Set(zones.map((z) => z.host))];
    for (const k of popDocs.keys()) if (k >= CL.iso(CL.addDays(CL.istToday(), -1))) popDocs.delete(k); // still growing: read again
    const [pops, all] = await Promise.all([loadPops(hosts, from, to), daily(from, to, zones)]);
    if (!alive()) return;
    // a full day = after the day counting started and before today (GMT)
    const gmtToday = new Date().toISOString().slice(0, 10), full = (d) => d > POPS_FROM && d < gmtToday;
    const days = {}, tot = P0(), fullTot = P0();
    let nFull = 0;
    eachDay(from, to, (d) => { if (d <= gmtToday) { days[d] = P0(); if (full(d)) nFull++; } });
    // totals use full days only, so both counts cover the same hours; with no full day yet, everything there is
    const used = (d) => !nFull || full(d);
    const errs = zones.filter((z) => all[z.id] && all[z.id].__err).map((z) => z.host);
    const rows = hosts.map((h) => {
      const r = { host: h, name: siteName(h), ...P0() }, f = P0(), byDay = {};
      for (const d of Object.keys(days)) {
        const p = (pops[h] || {})[d] || {}, x = P0();
        x.p1 = p[1] || 0; x.p2 = p[2] || 0; x.p3 = p[3] || 0; x.p4 = p[4] || 0; x.open = x.p1 + x.p2 + x.p3 + x.p4;
        for (const z of zones) if (z.host === h) { const a = (all[z.id] || {})[d]; if (a) { x.am += a.imp; x.rev += a.rev; } }
        byDay[d] = x;
        padd(days[d], x);
        if (used(d)) { for (const k in x) r[k] += x[k]; padd(tot, x); }
        if (full(d)) { padd(f, x); padd(fullTot, x); }
      }
      return { ...r, share: r.open ? r.am / r.open : -1, byDay, read: errs.includes(h) ? { pill: 'AdMaven didn\'t answer', cls: '', title: '' } : reading(f, 50) };
    }).filter((r) => r.open || r.am);
    const V = reading(fullTot, 100);
    const max = Math.max(1, tot.open, tot.am);
    const bar = (label, n, cls = '') => `<div class="cmp-b ${cls}"><span>${label}</span><i><u style="width:${n ? Math.max(1, (n / max) * 100) : 0}%"></u></i><b>${num(n)}</b></div>`;
    const dayNote = (d) => (d === POPS_FROM ? 'counting started partway' : d === gmtToday ? 'today, not over yet' : '');
    const L = (ADSW.get() || {}).lim;

    paint(pageHead(EYEBROW, TITLE, `${esc(from === to ? CL.fmtDate(from) : `${CL.fmtDate(from)} – ${CL.fmtDate(to)}`)} · Pop ads on ${rows.length} sites${L ? ` · limit now: ${L.on ? `${L.n} ads, ${L.h}-hour break` : 'off'}` : ''}`,
      `<div class="ph-actions"><button type="button" class="btn" id="cmpCopy">${icon('report')}Copy for AdMaven</button>${dashBtn}</div>`)
      + (errs.length ? `<div class="banner warn">${icon('alert')}<div>AdMaven didn't answer for ${errs.map((h) => esc(siteName(h))).join(', ')}, so its count is too low here. Reload to try again.</div></div>` : '')
      + `<section class="card cmp-top"><div class="cmp-v cmp-${V.k}"><h2>${V.title}</h2><p>${V.text}</p><p class="note">${nFull ? `Based on ${nFull} full ${nFull === 1 ? 'day' : 'days'}; days that are not complete are left out of the totals.` : 'No full day in this range yet, so these totals are only a first look.'} This is a strong hint, not proof: only AdMaven knows its rule.</p></div>
        <div class="cmp-bars">${bar('1st ad per visitor', tot.p1)}${bar('2nd ad', tot.p2)}${bar('3rd ad', tot.p3)}${tot.p4 ? bar('4th and later', tot.p4) : ''}${bar('All opened by us', tot.open, 'sum')}${bar('Counted by AdMaven', tot.am, 'am')}</div></section>
      <div class="stat-grid">
        ${tile('Opened by us', num(tot.open), `${num(tot.p1)} first ads`)}
        ${tile('Counted by AdMaven', num(tot.am), `${share(tot)} of opened`)}
        ${tile('Not counted', num(Math.max(0, tot.open - tot.am)), 'opened, no impression')}
        ${tile('Pop revenue', usd(tot.rev), tot.open ? `${usd((tot.rev / tot.open) * 1000)} per 1,000 opened` : '')}
      </div>
      <section class="card"><div class="card-head"><h2>By site</h2><span class="note">Click a site for its days</span></div><div class="tbl" id="cmpSites"></div></section>
      <section class="card"><div class="card-head"><h2>By day</h2><span class="note">All sites together</span></div><div class="tbl" id="cmpDays"></div></section>
      <p class="note">"1st ad" = the first ad a browser opened on that site that day. "Opened" = the ad tab opened; the visitor may close it before it loads. Our count needs the tracker, so an ad blocker can hide some. Days are GMT (5:30 AM to 5:30 AM IST), like AdMaven's, and its numbers can lag a few hours.</p>`);

    const cols = [
      { key: 'p1', label: '1st ad', num: true, fmt: num }, { key: 'p2', label: '2nd', num: true, fmt: num }, { key: 'p3', label: '3rd', num: true, fmt: num }, ...(Object.values(days).some((d) => d.p4) ? [{ key: 'p4', label: '4th +', num: true, fmt: num }] : []),
      { key: 'open', label: 'Opened', num: true, html: (r) => `<b>${num(r.open)}</b>` }, { key: 'am', label: 'AdMaven', num: true, html: (r) => `<b>${num(r.am)}</b>` },
      { key: 'share', label: 'Counted', num: true, html: (r) => share(r) }, { key: 'rev', label: 'Revenue', num: true, fmt: usd },
    ];
    const dayRows = (m) => Object.keys(m).sort().reverse().map((d) => ({ date: d, ...m[d], share: m[d].open ? m[d].am / m[d].open : -1 }));
    table($('#cmpSites', app), [
      { key: 'name', label: 'Site', html: (r) => `<span class="site-cell">${CL.favicon(r.host)}<span>${esc(r.name)}</span></span>` },
      { key: 'read', label: 'Reading', html: (r) => `<span class="pill ${r.read.cls}" title="${esc(r.read.title)}">${esc(r.read.pill)}</span>` },
      ...cols,
    ], rows, { sort: 'open', rowKey: (r) => r.host, expand: (r) => `<table class="cmp-sub"><thead><tr><th>Day</th>${cols.map((c) => `<th class="num">${c.label}</th>`).join('')}</tr></thead><tbody>${dayRows(r.byDay).map((x) => `<tr><td>${esc(CL.fmtDate(x.date))}</td>${cols.map((c) => `<td class="num">${c.html ? c.html(x) : c.fmt(x[c.key])}</td>`).join('')}</tr>`).join('')}</tbody></table>` });
    table($('#cmpDays', app), [{ key: 'date', label: 'Day', html: (r) => `${esc(CL.fmtDate(r.date))}${dayNote(r.date) ? ` <span class="note">${dayNote(r.date)}</span>` : ''}` }, ...cols], dayRows(days), { sort: 'date' });

    $('#cmpCopy', app).onclick = async (e) => {
      const b = e.currentTarget, id = (h) => zones.filter((z) => z.host === h).map((z) => z.id).join(', ');
      const ds = Object.keys(days).filter(used).sort();
      const text = [`Pop ads opened on our sites vs impressions in your report, ${ds[0]} to ${ds[ds.length - 1]} (GMT), account ${AM.account || ''}`,
        '"First" = the first Pop a browser opened on that site that day.', '',
        ...rows.slice().sort((x, y) => y.open - x.open).map((r) => `${r.host} (zone ${id(r.host)}): opened ${r.open}, first ${r.p1}, second ${r.p2}, third ${r.p3}${r.p4 ? `, later ${r.p4}` : ''}; your impressions ${r.am}`), '',
        `Total: opened ${tot.open}, first ${tot.p1}; your impressions ${tot.am} (${share(tot)} of opened)`,
        ...(nFull ? [] : ['Note: these days are not complete yet.'])].join('\n');
      try { await navigator.clipboard.writeText(text); b.innerHTML = `${icon('check')}Copied`; } catch { toast('Couldn\'t copy. Allow clipboard access and try again.'); }
    };
  }

  // ---------- AdMaven: every site, its zones, money and on/off switches ----------
  const OKEY = 'cl_am_ov_f';
  let OF = (() => { try { const f = JSON.parse(CL.store.get(OKEY) || '{}') || {}; return { q: typeof f.q === 'string' ? f.q : '', st: ['on', 'off'].includes(f.st) ? f.st : 'all' }; } catch { return { q: '', st: 'all' }; } })();
  const NAMES = (window.ADMIN_CONFIG || {}).siteNames || {};
  const siteName = (h) => NAMES[h] || h.split('.')[0];
  const busy = new Set(); // switches being saved: 'host' or 'host|zone' or 'close'
  const swBtn = (on, attrs, label, dis) => `<button type="button" class="sw${on ? ' on' : ''}" role="switch" aria-checked="${on}" aria-label="${esc(label)}"${dis ? ' disabled' : ''} ${attrs}><span class="sw-k"></span></button>`;
  let ovListen = null;
  const liveOf = (h) => (window.ADSTATUS && ADSTATUS.live ? ADSTATUS.live(h) : null);

  async function viewOverview(R, alive) {
    const sw = await ADSW.load().catch(() => null);
    if (!alive()) return;
    const isOn = (s, z) => ADSW.zoneOn(s.host, z.id, z.def);
    // ask AdMaven only for zones that run now, run by default, or were switched from here
    const ask = ZONES.filter((z) => z.def || z.pending || isOn({ host: z.host }, z) || (sw && ADSW.override(z.host, z.id) !== null));
    const all = await daily(R.prevStart, R.end, ask);
    if (!alive()) return;
    const zsum = (id, a, b) => sum(all[id] || {}, a, b);
    const sites = AM_SITES.map((s) => {
      const zs = s.zones.map((z) => ({ ...z, on: isOn(s, z), ov: ADSW.override(s.host, z.id), c: zsum(z.id, R.start, R.end), p: zsum(z.id, R.prevStart, R.prevEnd), asked: !!all[z.id], err: !!(all[z.id] && all[z.id].__err) }));
      const add = (k) => zs.reduce((a, z) => ({ imp: a.imp + z[k].imp, rev: a.rev + z[k].rev, nreq: a.nreq + z[k].nreq, greq: a.greq + z[k].greq }), { imp: 0, rev: 0, nreq: 0, greq: 0 });
      return { ...s, zs, on: zs.some((z) => z.on), off: ADSW.siteOff(s.host), c: add('c'), p: add('p') };
    }).sort((a, b) => (b.on - a.on) || (b.c.rev - a.c.rev) || (b.c.imp - a.c.imp) || siteName(a.host).localeCompare(siteName(b.host)));
    const tot = (k) => sites.reduce((a, s) => ({ imp: a.imp + s[k].imp, rev: a.rev + s[k].rev, nreq: a.nreq + s[k].nreq, greq: a.greq + s[k].greq }), { imp: 0, rev: 0, nreq: 0, greq: 0 });
    const c = tot('c'), p = tot('p');
    const empty = !c.imp && !c.rev && !c.greq;
    const nOn = sites.filter((s) => s.on).length, zOn = sites.reduce((a, s) => a + s.zs.filter((z) => z.on).length, 0);
    const signed = !!(OWN.user && OWN.user());
    const errs = ZONES.filter((z) => all[z.id] && all[z.id].__err).length;

    const zoneRow = (s, z) => {
      const k = s.host + '|' + z.id;
      const nums = z.c.imp || z.c.rev ? `<b>${usd(z.c.rev)}</b><span>${num(z.c.imp)} imp · ${num(z.c.greq)} req${z.c.imp ? ` · CPM ${usd(cpm(z.c.rev, z.c.imp))}` : ''}</span>` : z.err ? '<span class="warn-t">couldn\'t load</span>' : z.c.greq ? `<span class="warn-t" title="The page asked AdMaven for ads, but no impression was counted.">${num(z.c.greq)} requests · 0 shown</span>` : `<span>${z.on ? 'no impressions yet' : z.asked ? 'nothing in this range' : 'off'}</span>`;
      const tag = z.ov !== null ? '<span class="amz-tag" title="Switched here in the admin. Switch it back to the site\'s default to remove this.">set here</span>' : z.pending ? `<span class="amz-tag warn" title="${esc(z.pending)}">not live yet</span>` : '';
      return `<li class="amz${z.on ? ' on' : ''}">
          <span class="amz-f"><span class="amz-dot" aria-hidden="true"></span><b>${esc(z.format || z.t)}</b><code>${esc(z.id)}</code>${tag}</span>
          <span class="amz-n">${nums}</span>
          ${swBtn(z.on, `data-act="zone" data-host="${esc(s.host)}" data-zone="${esc(z.id)}"`, `${z.format} ${z.id} on ${s.host}`, busy.has(k) || busy.has(s.host))}
        </li>`;
    };
    const support = (s) => {
      const r = liveOf(s.host);
      if (!r) return `<span class="amc-rs" title="Ads status → Check live tells whether this site reads these switches.">${icon('info')}Switch support not checked</span>`;
      if (r.am) return `<span class="amc-rs ok" title="The live site loads admin.codelove.in/am.js, so these switches work there (within 5 minutes).">${icon('check')}Switches work on the live site</span>`;
      if (r.state === 'ok' || r.state === 'mismatch') return `<span class="amc-rs warn" title="The live site still has the old AdMaven code. Push its update to make these switches work there.">${icon('alert')}Old code live: push the site update</span>`;
      return `<span class="amc-rs" title="${esc(r.msg || '')}">${icon('info')}Couldn't check the live site</span>`;
    };
    const card = (s) => {
      const name = siteName(s.host);
      return `<section class="card amc${s.on ? '' : ' is-off'}" data-host="${esc(s.host)}">
        <div class="amc-head">
          <a class="site-cell" href="https://${esc(s.host)}/" target="_blank" rel="noopener">${CL.favicon(s.host)}<span><b>${esc(name)}</b><span class="note block">${esc(s.host)}</span></span></a>
          <span class="amc-st">${s.off ? 'All off' : s.on ? 'On' : 'Off'}</span>
          ${swBtn(s.on, `data-act="site" data-host="${esc(s.host)}"`, `All AdMaven ads on ${s.host}`, busy.has(s.host))}
        </div>
        <div class="amc-money"><span class="amc-v">${usd(s.c.rev)}</span><span class="amc-l">earned · ${deltaHtml(s.c.rev, s.p.rev)}</span></div>
        <dl class="amc-kpis">
          <div><dt>Impressions</dt><dd>${num(s.c.imp)}</dd></div>
          <div><dt>CPM</dt><dd>${s.c.imp ? usd(cpm(s.c.rev, s.c.imp)) : '–'}</dd></div>
          <div><dt>Requests</dt><dd>${num(s.c.greq)}</dd></div>
        </dl>
        <ul class="amc-zones">${s.zs.map((z) => zoneRow(s, z)).join('')}</ul>
        <div class="amc-foot">${support(s)}${s.since ? `<span class="note">ads since ${esc(CL.fmtDate(s.since))}</span>` : ''}</div>
        ${s.note ? `<p class="note amc-note">${esc(s.note)}</p>` : ''}
      </section>`;
    };
    const passes = (s) => (OF.st === 'all' || (OF.st === 'on') === s.on) && (!OF.q || (s.host + ' ' + siteName(s.host)).toLowerCase().includes(OF.q.toLowerCase()));
    const chip = (v, label, n) => `<button type="button" class="chip" data-st="${v}" aria-pressed="${OF.st === v}">${label}<span class="chip-n">${n}</span></button>`;
    paint(pageHead(EYEBROW, 'AdMaven', `${esc(rangeText(R))} · ${nOn} of ${sites.length} sites on · ${zOn} zones running · account ${esc(AM.account || '')}`,
      `<div class="ph-actions"><button type="button" class="btn" id="amCheck">${icon('refresh')}Check sites</button>${dashBtn}</div>`)
      + sinceNote(R)
      + (sw ? '' : `<div class="banner warn">${icon('alert')}<div><b>Couldn't read the switches.</b> The list below shows each site's default. Reload to try again.</div></div>`)
      + (signed ? '' : `<div class="banner">${icon('key')}<div><b>Sign in to use the switches</b> (Analytics → Sign in). Only the owner can change them.</div></div>`)
      + (errs ? `<div class="banner warn">${icon('alert')}<div>AdMaven didn't answer for ${errs} ${errs === 1 ? 'zone' : 'zones'}: their numbers show as "couldn't load". Reload to try again.</div></div>` : '')
      + (empty ? `<div class="banner">${icon('info')}<div><b>No impressions in this range yet.</b> Ads count only on the live sites, not on localhost.</div></div>` : '')
      + `<div id="amChart"></div>${sw ? limitCard(sites) : ''}
        <div class="amc-bar">
          <label class="pop-search amc-q">${icon('search')}<input type="search" id="amQ" placeholder="Search sites" aria-label="Search sites" value="${esc(OF.q)}" autocomplete="off"></label>
          <div class="chips" role="group" aria-label="Show">${chip('all', 'All', sites.length)}${chip('on', 'Ads on', nOn)}${chip('off', 'Ads off', sites.length - nOn)}</div>
        </div>
        <div class="amc-grid" id="amGrid"></div>
        <p class="note">A switch takes effect on the site within about 5 minutes (visitors keep the last copy that long). It works only where the site's live code loads <code>admin.codelove.in/am.js</code>: <b>Check sites</b> shows which ones do. "set here" = changed in the admin; switching it back to the site's default removes the mark. AdMaven counts days in GMT and can lag a few hours.</p>`);

    const grid = $('#amGrid', app);
    const drawGrid = () => { const list = sites.filter(passes); grid.innerHTML = list.map(card).join('') || `<p class="empty">No site matches. <button type="button" class="link-btn" data-st="all">Show all</button></p>`; };
    drawGrid();

    const pts = [];
    eachDay(R.start, R.end, (d, dt) => {
      let imp = 0, rev = 0;
      for (const z of ask) { const x = (all[z.id] || {})[d]; if (x) { imp += x.imp; rev += x.rev; } }
      pts.push({ iso: d, label: dt.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }), short: dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), rev, imp, cpm: cpm(rev, imp) });
    });
    $('#amChart', app).replaceWith(kpiChart({
      storeKey: 'cl_am_metric', unit: 'day', pts,
      summary: (x) => `${usd(x.rev)} · ${num(x.imp)} impressions${x.imp ? ` · CPM ${usd(x.cpm)}` : ''}`,
      note: `All AdMaven zones together · ${num(c.greq)} ad requests (${num(c.nreq)} net${c.greq ? ` · ${Math.round((c.imp / c.greq) * 100)}% shown` : ''}). AdMaven days are GMT.`,
      metrics: [
        { k: 'rev', label: 'Revenue', value: usd(c.rev), delta: deltaHtml(c.rev, p.rev), fmt: usd, axis: usd },
        { k: 'imp', label: 'Impressions', value: num(c.imp), delta: deltaHtml(c.imp, p.imp), fmt: num, axis: compact },
        { k: 'cpm', label: 'CPM', value: c.imp ? usd(cpm(c.rev, c.imp)) : '–', fmt: usd, axis: usd },
      ],
    }));

    // ---- events (live until the next render of this page) ----
    const again = () => { if (alive()) viewOverview(R, alive).catch((e) => toast(e.message)); };
    const run = async (key, fn) => {
      if (busy.has(key)) return;
      busy.add(key);
      again();
      try { await fn(); } catch (e) { toast(e.message || String(e)); } finally { busy.delete(key); again(); }
    };
    if (ovListen) ovListen.abort();
    ovListen = new AbortController();
    const signal = ovListen.signal;
    window.addEventListener('hashchange', () => ovListen && ovListen.abort(), { signal, once: true });
    const saveLim = (mut) => run('lim', () => ADSW.setLim(mut));
    app.addEventListener('submit', (e) => {
      if (!e.target.closest('.lim-form')) return;
      e.preventDefault();
      const n = Number($('#limN', app).value), h = Number($('#limH', app).value);
      const bad = !(Number.isInteger(n) && n >= 1 && n <= 20) ? 'Ads: a whole number from 1 to 20.' : !(Number.isInteger(h) && h >= 1 && h <= 72) ? 'Break: whole hours from 1 to 72.' : '';
      if (bad) { $('#limMsg', app).textContent = bad; return; }
      saveLim((l) => { l.n = n; l.h = h; });
    }, { signal });
    app.addEventListener('toggle', (e) => { if (e.target.matches && e.target.matches('.lim-sites')) limOpen = e.target.open; }, { signal, capture: true });
    app.addEventListener('click', (e) => {
      const lb = e.target.closest('[data-lim]');
      if (lb && !lb.disabled) {
        const h = lb.dataset.host;
        if (lb.dataset.lim === 'pick') { $('#' + lb.dataset.for, app).value = lb.dataset.v; $('#limMsg', app).textContent = 'Not saved yet'; }
        else if (lb.dataset.lim === 'on') saveLim((l) => { l.on = l.on ? 0 : 1; });
        else if (lb.dataset.lim === 'site') saveLim((l) => { l.x = l.x.includes(h) ? l.x.filter((x) => x !== h) : [...l.x, h]; });
        else if (lb.dataset.lim === 'tab') saveLim((l) => { if (l.t[h]) delete l.t[h]; else l.t[h] = ADSW.TAB_NAMES[h] || siteName(h); });
        return;
      }
      const b = e.target.closest('[data-act]');
      if (b && !b.disabled && b.closest('.amc')) {
        const host = b.dataset.host;
        const s = sites.find((x) => x.host === host);
        if (b.dataset.act === 'zone' && s) {
          const z = s.zs.find((x) => x.id === b.dataset.zone);
          run(host + '|' + z.id, () => ADSW.setZone(host, z.id, !z.on, s.zones));
        } else if (b.dataset.act === 'site' && s) {
          run(host, () => ADSW.setSite(host, !s.on, s.zones));
        }
        return;
      }
      const ch = e.target.closest('.amc-bar [data-st], #amGrid [data-st]');
      if (ch) { OF.st = ch.dataset.st; CL.store.set(OKEY, JSON.stringify(OF)); $$('.amc-bar .chip', app).forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.st === OF.st))); drawGrid(); return; }
      if (e.target.closest('#amCheck')) checkSites(e.target.closest('#amCheck'));
    }, { signal });
    app.addEventListener('input', (e) => { if (e.target.id === 'amQ') { OF.q = e.target.value.trim(); CL.store.set(OKEY, JSON.stringify(OF)); drawGrid(); } }, { signal });
    // one live check per AdMaven site: does it load am.js (so the switches reach it)?
    async function checkSites(btn) {
      if (!window.ADSTATUS || !ADSTATUS.check) return;
      btn.disabled = true;
      let done = 0;
      const set = () => { btn.innerHTML = `<span class="spinner"></span>Checking ${done} / ${sites.length}`; };
      set();
      await pool(sites, 4, async (s) => { try { await ADSTATUS.check(s.host); } catch { /* shown as not checked */ } done++; set(); });
      again();
    }
  }
  function toast(msg) {
    let t = $('#amToast');
    if (!t) { t = document.createElement('div'); t.id = 'amToast'; t.className = 'am-toast'; t.setAttribute('role', 'status'); document.body.append(t); }
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toast.t);
    toast.t = setTimeout(() => { t.hidden = true; }, 5000);
  }

  // ---------- Daily revenue: one row per day, own From/To filter (defaults to "since ads started") ----------
  const RKEY = 'cl_rev_range';
  const money2 = (v) => '$' + (Number(v) || 0).toFixed(2);

  // ---------- USD → INR (Daily revenue shows ₹ under every $) ----------
  // Live rate from open.er-api.com (free, CORS *), fetched at most once a day and kept in localStorage cl_usd_inr
  // { rate, day, at }. Ads → Setup can set your own rate (cl_usd_inr_override, this browser). Last resort: config usdInr.
  const RATE_KEY = 'cl_usd_inr', RATE_OVR = 'cl_usd_inr_override', RATE_API = 'https://open.er-api.com/v6/latest/USD';
  const RATE_CFG = Number(AM.usdInr) || 92.27;
  const okRate = (n) => Number.isFinite(n) && n > 10 && n < 1000;
  function rateNow() {
    const o = Number(CL.store.get(RATE_OVR));
    if (okRate(o)) return { rate: o, src: 'override' };
    let c = null; try { c = JSON.parse(CL.store.get(RATE_KEY) || 'null'); } catch { /* ignore */ }
    if (c && okRate(c.rate)) return { rate: c.rate, src: c.day === CL.iso(CL.istToday()) ? 'live' : 'saved', day: c.day };
    return { rate: RATE_CFG, src: 'config' };
  }
  async function loadRate() {
    const now = rateNow();
    if (now.src === 'live' || now.src === 'override') return;
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 8000);
    try {
      const j = await (await fetch(RATE_API, { cache: 'no-store', signal: ctl.signal })).json();
      const r = Number(j && j.rates && j.rates.INR);
      if (okRate(r)) CL.store.set(RATE_KEY, JSON.stringify({ rate: r, day: CL.iso(CL.istToday()), at: Date.now() }));
    } catch { /* keep the saved or config rate */ } finally { clearTimeout(t); }
  }
  const inr = (v, rate) => '₹' + ((Number(v) || 0) * rate).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const rateNote = (R) => `1 USD = ₹${R.rate.toFixed(2)} · ${R.src === 'override' ? `your own rate (set on <a href="${CL.link({ src: 'am', tab: 'setup' })}">Setup</a>)` : R.src === 'live' ? `updated ${esc(CL.fmtDate(R.day))}` : R.src === 'saved' ? `saved ${esc(CL.fmtDate(R.day))} (couldn't refresh today)` : 'default from config.js (the live rate could not be loaded)'}`;
  const ddmmyyyy = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
  function revRange() {
    const today = CL.iso(CL.istToday());
    let s = {};
    try { s = JSON.parse(CL.store.get(RKEY) || '{}') || {}; } catch {}
    let from = /^\d{4}-\d{2}-\d{2}$/.test(s.from || '') ? s.from : SINCE, to = /^\d{4}-\d{2}-\d{2}$/.test(s.to || '') ? s.to : today;
    if (s.preset === 'since' || !s.preset) { from = SINCE; to = today; }
    else if (s.preset === '7') { to = today; from = CL.iso(CL.addDays(CL.istToday(), -6)); }
    else if (s.preset === 'month') { to = today; from = today.slice(0, 8) + '01'; }
    if (to > today) to = today;
    if (from < SINCE) from = SINCE; // no ads before this day
    if (to < from) to = from;
    if (from > to) from = to;
    return { from, to, preset: s.preset || 'since' };
  }
  let revSort = { k: 'date', asc: false };
  const VKEY = 'cl_rev_view'; // 'day' (rows open to a per-site list) or 'site' (matrix); phones always use 'day'
  const openDays = new Set();
  const siteShort = (h) => h.split('.')[0] === 'codelove' ? 'codelove.in' : h.split('.')[0];
  async function viewDaily(alive) {
    const amOn = !!getKey();
    const F = revRange(), today = CL.iso(CL.istToday()), yday = CL.iso(CL.addDays(CL.istToday(), -1));
    const soft = (p) => p.catch((e) => ({ __err: e.message, badKey: e.badKey }));
    // the Today / Yesterday boxes always show those two days: when the chosen dates leave them out, ask for them too
    const inRange = F.from <= yday && F.to >= today;
    const [am, gr, , am2] = await Promise.all([
      amOn ? soft(bySite(F.from, F.to)) : null,
      loadGameRev(),
      loadRate(),
      amOn && !inRange ? soft(bySite(yday, today)) : null,
    ]);
    if (!alive()) return;
    const amOk = !!(am && !am.__err);
    const RATE = rateNow();
    // $ on top, ₹ under it
    const money = (v) => `<span class="m-usd">${money2(v)}</span><span class="m-inr">${inr(v, RATE.rate)}</span>`;
    const rows = [];
    eachDay(F.from, F.to, (d) => {
      const g = gr[d] || { pg: 0, gm: 0 };
      const r = { date: d, am: 0, imp: 0, pg: g.pg, gm: g.gm, sites: {}, other: null };
      if (amOk) {
        const s = { rev: 0, imp: 0 };
        for (const [h, days] of Object.entries(am.sites)) { const x = days[d] || { rev: 0, imp: 0, req: 0 }; r.sites[h] = x; s.rev += x.rev; s.imp += x.imp; }
        r.am = s.rev; r.imp = s.imp;
        // the account total (no tags) wins when it is above what the sites add up to: the gap is "Other / unassigned"
        const t = am.total && am.total[d];
        if (t && t.rev >= s.rev - 0.005 && (t.rev - s.rev > 0.005 || t.imp > s.imp)) {
          r.other = { rev: Math.max(0, t.rev - s.rev), imp: Math.max(0, t.imp - s.imp) };
          r.am = Math.max(t.rev, s.rev); r.imp = Math.max(t.imp, s.imp);
        }
      }
      r.rev = r.am + r.pg + r.gm;
      if (r.rev || r.imp || Object.values(r.sites).some((x) => x.req)) rows.push(r);
    });
    const pgActive = rows.some((r) => r.pg > 0);
    const gmActive = rows.some((r) => r.gm > 0);
    const activeSources = [
      ['am', 'AdMaven', amOk],
      ['pg', 'Playgama', pgActive],
      ['gm', 'GameMonetize', gmActive],
    ].filter(([, , on]) => on).map(([k, l]) => [k, l]);
    const showSources = activeSources.length > 1 ? activeSources : [];
    // sites that earned in this range, biggest first
    const siteTot = {};
    for (const r of rows) for (const [h, x] of Object.entries(r.sites)) { const t = (siteTot[h] ||= { rev: 0, imp: 0 }); t.rev += x.rev; t.imp += x.imp; }
    // every site with AdMaven on gets a column, also at $0, so a connected site that earns nothing is visible
    if (amOk) for (const h of Object.keys(am.sites)) siteTot[h] ||= { rev: 0, imp: 0, req: 0 };
    for (const r of rows) for (const [h, x] of Object.entries(r.sites)) siteTot[h].req = (siteTot[h].req || 0) + (x.req || 0);
    const siteCols = Object.keys(siteTot).sort((a, b) => siteTot[b].rev - siteTot[a].rev || siteTot[b].imp - siteTot[a].imp || siteTot[b].req - siteTot[a].req || a.localeCompare(b));
    const otherTot = rows.reduce((a, r) => (r.other ? { rev: a.rev + r.other.rev, imp: a.imp + r.other.imp } : a), { rev: 0, imp: 0 });
    const hasOther = rows.some((r) => r.other);
    const tot = rows.reduce((a, r) => ({ am: a.am + r.am, pg: a.pg + r.pg, gm: a.gm + r.gm, rev: a.rev + r.rev, imp: a.imp + r.imp }), { am: 0, pg: 0, gm: 0, rev: 0, imp: 0 });
    const phone = matchMedia('(max-width: 680px)').matches;
    const mode = !phone && CL.store.get(VKEY) === 'site' && (siteCols.length || hasOther) ? 'site' : 'day';
    const otherCol = hasOther ? [['other', 'Other', otherTot.rev, 'Other / unassigned: money AdMaven counted for zones that are not in config.js']] : [];
    // Playgama / GameMonetize columns: as before, only when more than one money source is active
    const gameCols = showSources.filter(([k]) => k !== 'am').map(([k, l]) => [k, l, tot[k]]);
    // By day on a computer: one icon column per site that earned (biggest first) between the date and the total;
    // on a phone only date + total (a day opens to its sites)
    const wide = mode === 'day' && !phone && (siteCols.length > 0 || hasOther);
    // columns: [key, label, total, title]
    const cols = mode === 'site'
      // Day total second, so it stays in view when many sites make the table scroll sideways
      ? [['date', 'Report date'], ['rev', 'Day total', tot.rev], ...siteCols.map((h) => ['s:' + h, siteShort(h), siteTot[h].rev, h]), ...otherCol.map(([k, , t, ti]) => [k, 'Other / unassigned', t, ti]),
        ...(pgActive ? [['pg', 'Playgama', tot.pg]] : []), ...(gmActive ? [['gm', 'GameMonetize', tot.gm]] : [])]
      : wide
        ? [['date', 'Report date'], ...siteCols.map((h) => ['s:' + h, '', siteTot[h].rev, h]), ...otherCol, ...gameCols, ['rev', 'Total revenue', tot.rev]]
        : [['date', 'Report date'], ...(phone ? gameCols : showSources.map(([k, l]) => [k, l, tot[k]])), ['rev', 'Total revenue', tot.rev]];
    if (!cols.some(([k]) => k === revSort.k)) revSort = { k: 'date', asc: false };
    const val = (r, k) => (k === 'date' ? r.date : k.startsWith('s:') ? (r.sites[k.slice(2)] || { rev: 0 }).rev : k === 'other' ? (r.other ? r.other.rev : 0) : r[k] || 0);

    // three small boxes on top: Total revenue (the chosen dates), Today, Yesterday; $ with ₹ under it
    const dayTot = (src, d) => {
      let rev = 0, imp = 0;
      if (src && !src.__err) {
        for (const days of Object.values(src.sites)) { const x = days[d]; if (x) { rev += x.rev; imp += x.imp; } }
        const t = src.total && src.total[d];
        if (t) { rev = Math.max(rev, t.rev); imp = Math.max(imp, t.imp); }
      }
      const g = gr[d] || {};
      return { rev: rev + (Number(g.pg) || 0) + (Number(g.gm) || 0), imp };
    };
    const tdSrc = inRange ? am : am2;
    const dToday = dayTot(tdSrc, today), dYday = dayTot(tdSrc, yday);
    const shortDate = (d) => esc(CL.fmtDate(d)).replace(/,? \d{4}$/, '');
    const box = (label, v, sub, cls = '') => `<div class="stat${cls}"><div class="stat-label">${label}</div><div class="stat-value">${money2(v)}</div><div class="stat-inr">${inr(v, RATE.rate)}</div><div class="stat-sub">${sub}</div></div>`;
    const impTxt = (n) => (n ? ` · ${num(n)} imp` : '');
    const kpis = amOn || pgActive || gmActive ? `<div class="stat-grid rev-kpis">
        ${box('Total revenue', tot.rev, `${F.from === F.to ? shortDate(F.from) : `${shortDate(F.from)} – ${shortDate(F.to)}`}${impTxt(tot.imp)}`)}
        ${box('Today', dToday.rev, `${shortDate(today)} · so far${impTxt(dToday.imp)}`)}
        ${box('Yesterday', dYday.rev, `${shortDate(yday)}${impTxt(dYday.imp)}`)}
      </div>` : '';

    const errs = [am && am.__err ? `AdMaven: ${am.__err}` : '', amOk && am.errs.length ? `AdMaven could not send ${am.errs.length === 1 ? 'one site' : am.errs.length + ' sites'} (${am.errs.map(siteShort).join(', ')}): their money is counted in "Other / unassigned". Reload to try again.` : ''].filter(Boolean);
    const chip = (v, label) => `<button type="button" class="chip" data-p="${v}" aria-pressed="${F.preset === v}">${label}</button>`;
    const vchip = (v, label) => `<button type="button" class="chip" data-view="${v}" aria-pressed="${mode === v}">${label}</button>`;
    const subParts = activeSources.map(([, l]) => l);
    const subText = `Revenue for each day${amOk ? ' and each site' : ''} · ${subParts.length ? subParts.join(' + ') : 'AdMaven'} · ads started ${esc(CL.fmtDate(SINCE))}`;

    paint(pageHead(EYEBROW, 'Daily revenue', subText, `${dashBtn} <a class="btn" href="${CL.link({ src: 'gm', tab: 'entry' })}">${icon('coin')}Games entry</a>`)
      + (!amOn && !pgActive && !gmActive ? `<div class="banner warn">${icon('key')}<div><b>AdMaven is not connected yet.</b> Add the AdMaven API key on <a href="${CL.link({ src: 'am', tab: 'setup' })}">Setup</a>.</div></div>` : '')
      + errs.map((e) => `<div class="banner warn">${icon('alert')}<div>${esc(e)}</div></div>`).join('')
      + kpis
      + `<form class="rev-filter" novalidate>
          <label>From<input type="date" name="from" min="${SINCE}" max="${today}" value="${F.from}"></label>
          <label>To<input type="date" name="to" min="${SINCE}" max="${today}" value="${F.to}"></label>
          <div class="chips">${chip('since', 'Since ' + esc(CL.fmtDate(SINCE)))}${chip('7', 'Last 7 days')}${chip('month', 'This month')}</div>
          ${amOk ? `<div class="chips rev-view" role="group" aria-label="View">${vchip('day', 'By day')}${vchip('site', 'By site')}</div>` : ''}
          <button class="btn" type="button" data-act="csv">${icon('download')}CSV</button>
        </form>
        <section class="card rev-card"><div class="table-wrap"><table class="rev-tbl${mode === 'site' ? ' rev-mx' : wide ? ' rev-wide' : ''}"></table></div></section>
        <p class="note rev-rate">${rateNote(RATE)}</p>
        ${amOk && mode === 'day' && rows.length ? `<p class="note">${wide ? 'Each icon is a site (point at it for the name). ' : ''}Click a day to see its sites with impressions and CPM.</p>` : ''}
        ${tzNote}`);

    const tbl = $('.rev-tbl', app);
    const subList = (r) => {
      const list = Object.entries(r.sites).sort((a, b) => b[1].rev - a[1].rev || b[1].imp - a[1].imp)
        .map(([h, x]) => [`<span class="site-cell" title="${esc(h)}">${CL.favicon(h)}<span>${esc(phone ? siteShort(h) : h)}</span></span>`, x.rev, x.imp, x.req || 0]);
      if (r.other) list.push(['<span title="Zones that are not in config.js">Other / unassigned</span>', r.other.rev, r.other.imp]);
      if (r.pg) list.push(['Playgama (games)', r.pg, null]);
      if (r.gm) list.push(['GameMonetize (games)', r.gm, null]);
      return `<table class="rev-sites"><thead><tr><th>Site</th><th class="num">Revenue</th><th class="num">Impressions</th><th class="num" title="Ad requests the site's pages sent to AdMaven. Requests with 0 impressions = the ad code runs but AdMaven showed or counted no ad.">Requests</th><th class="num">CPM</th></tr></thead><tbody>
        ${list.map(([n, rev, imp, req]) => `<tr><td>${n}</td><td class="num">${money(rev)}</td><td class="num">${imp == null ? '–' : num(imp)}</td><td class="num">${req == null ? '–' : num(req)}</td><td class="num">${imp ? usd(cpm(rev, imp)) : '–'}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">No AdMaven numbers for this day</td></tr>'}
        <tr class="tot"><td>Day total</td><td class="num">${money(r.rev)}</td><td class="num">${num(r.imp)}</td><td class="num">${num(Object.values(r.sites).reduce((a, x) => a + (x.req || 0), 0))}</td><td class="num">${r.imp ? usd(cpm(r.am, r.imp)) : ''}</td></tr></tbody></table>`;
    };
    const NAMES = (window.ADMIN_CONFIG || {}).siteNames || {};
    const headCell = (k, l, title) => {
      // By day: the site's icon only (name as tooltip + aria-label); CL.favicon tries /favicon.ico, /icon.svg… then a letter tile
      if (wide && k.startsWith('s:')) { const h = k.slice(2), nm = `${NAMES[h] || siteShort(h)} (${h})`; return `<span class="rev-ic" aria-label="${esc(nm)}">${CL.favicon(h)}</span>`; }
      return esc(l);
    };
    const wrap = $('.rev-card .table-wrap', app);
    const draw = () => {
      const d = rows.slice().sort((a, b) => { const x = val(a, revSort.k), y = val(b, revSort.k); const c = revSort.k === 'date' ? x.localeCompare(y) : x - y; return revSort.asc ? c : -c; });
      const head = `<thead><tr>${cols.map(([k, l, , title]) => `<th data-k="${esc(k)}" class="${k === 'date' ? '' : 'num'}${k.startsWith('s:') ? ' site-col' : ''}${revSort.k === k ? ' sorted' + (revSort.asc ? ' asc' : '') : ''}" tabindex="0" aria-sort="${revSort.k === k ? (revSort.asc ? 'ascending' : 'descending') : 'none'}"${title ? ` title="${esc(wide && k.startsWith('s:') ? `${NAMES[title] || siteShort(title)} (${title})` : title)}"` : ''}>${headCell(k, l, title)}</th>`).join('')}</tr></thead>`;
      const cell = (r, k) => {
        if (k === 'date') return `<td>${mode === 'day' && amOk ? `<button type="button" class="rev-tog" aria-expanded="${openDays.has(r.date)}">${ddmmyyyy(r.date)}${icon('chev')}</button>` : ddmmyyyy(r.date)}</td>`;
        const v = val(r, k);
        const imp = k.startsWith('s:') ? (r.sites[k.slice(2)] || {}).imp : k === 'other' && r.other ? r.other.imp : null;
        return `<td class="num${(mode === 'site' || wide) && !v && k !== 'rev' ? ' zero' : ''}${k === 'rev' && (mode === 'site' || wide) ? ' day-tot' : ''}"${imp ? ` title="${num(imp)} impressions"` : ''}>${money(v)}</td>`;
      };
      const body = d.map((r) => {
        const open = mode === 'day' && amOk && openDays.has(r.date);
        return `<tr class="${mode === 'day' && amOk ? 'rev-day' : ''}${open ? ' open' : ''}" data-d="${r.date}">${cols.map(([k]) => cell(r, k)).join('')}</tr>`
          + (open ? `<tr class="rev-sub"><td colspan="${cols.length}"><div class="rev-sub-in">${subList(r)}</div></td></tr>` : '');
      }).join('') || `<tr><td colspan="${cols.length}" class="empty-row">No revenue in these dates yet</td></tr>`;
      const foot = `<tfoot><tr><td>Total rows ${num(rows.length)}</td>${cols.slice(1).map(([k, , t]) => `<td class="num${k === 'rev' && (mode === 'site' || wide) ? ' day-tot' : ''}">${money(t)}</td>`).join('')}</tr></tfoot>`;
      tbl.innerHTML = head + `<tbody>${body}</tbody>` + foot;
      // an open day's list stays in view while the site columns scroll sideways
      wrap.style.setProperty('--rev-vw', wrap.clientWidth + 'px');
    };
    const sortBy = (k) => { revSort = revSort.k === k ? { k, asc: !revSort.asc } : { k, asc: false }; draw(); };
    tbl.addEventListener('click', (e) => {
      const th = e.target.closest('th[data-k]');
      if (th && th.closest('.rev-tbl') === tbl) { sortBy(th.dataset.k); return; }
      const tr = e.target.closest('tr.rev-day');
      if (tr) { const k = tr.dataset.d; if (openDays.has(k)) openDays.delete(k); else openDays.add(k); draw(); }
    });
    tbl.addEventListener('keydown', (e) => {
      const th = e.target.closest('th[data-k]');
      if (th && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); sortBy(th.dataset.k); }
    });
    draw();

    const form = $('.rev-filter', app);
    const reload = (s) => { CL.store.set(RKEY, JSON.stringify(s)); loading('Loading revenue…'); viewDaily(alive).catch((e) => { if (alive()) paint(`<div class="error">${icon('alert')}<div>${esc(e.message)}</div></div>`, false); }); };
    form.addEventListener('change', (e) => {
      if (e.target.type !== 'date') return;
      let f = form.from.value || SINCE, t = form.to.value || today;
      if (f > t) [f, t] = [t, f];
      reload({ preset: 'custom', from: f, to: t });
    });
    $$('.chip[data-p]', form).forEach((c) => c.addEventListener('click', () => reload({ preset: c.dataset.p })));
    // switching the view uses the numbers already loaded (and cached in sessionStorage): no new AdMaven calls
    $$('.chip[data-view]', form).forEach((c) => c.addEventListener('click', () => { if (c.dataset.view === mode) return; CL.store.set(VKEY, c.dataset.view); viewDaily(alive); }));
    $('[data-act=csv]', form).addEventListener('click', () => {
      const q = (s) => (/[",\n]/.test(s) ? `"${String(s).replace(/"/g, '""')}"` : s);
      // every money column twice: USD, then INR at the rate shown under the table
      const csvCols = cols.map(([k, l, t, title]) => [k, k.startsWith('s:') ? title : k === 'other' ? 'Other / unassigned' : l, t]);
      const head = [q(csvCols[0][1]), ...csvCols.slice(1).flatMap(([, l]) => [q(`${l} (USD)`), q(`${l} (INR)`)])].join(',');
      const two = (v) => [Number(v || 0).toFixed(2), (Number(v || 0) * RATE.rate).toFixed(2)];
      const sorted = rows.slice().sort((a, b) => b.date.localeCompare(a.date));
      const line = (r) => [ddmmyyyy(r.date), ...csvCols.slice(1).flatMap(([k]) => two(val(r, k)))].join(',');
      const csv = [head, ...sorted.map(line), [`Total rows ${rows.length}`, ...csvCols.slice(1).flatMap(([, , t]) => two(t))].join(','), q(`Rate: 1 USD = ${RATE.rate.toFixed(4)} INR`)].join('\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
      a.download = `ads-revenue_${mode === 'site' ? 'by-site_' : ''}${F.from}_${F.to}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
  }

  async function viewCountries(R, alive) {
    const amOn = !!getKey();
    // one call per site (all its zones together), 4 at a time
    const lists = [];
    if (amOn) {
      await ADSW.load().catch(() => null);
      let bad = null;
      await pool(usedSites(), 4, async (s) => {
        if (bad) return;
        try { lists.push((await report(s.zones.join(','), 'country_code', R.start, R.end)).map((r) => ({ ...r, host: s.host }))); } catch (e) { if (e.badKey) bad = e; }
      });
      if (bad) throw bad;
    }
    if (!alive()) return;
    const by = {};
    for (const r of lists.flat()) {
      const k = r.country || '--';
      const x = (by[k] ||= { code: k, imp: 0, rev: 0, greq: 0, sites: {} });
      x.imp += r.imp; x.rev += r.rev; x.greq += r.greq;
      x.sites[r.host] = (x.sites[r.host] || 0) + r.imp;
    }
    const rows = Object.values(by).map((x) => {
      const floor = FLOORS[x.code], c = cpm(x.rev, x.imp);
      // Judge a floor only after 1,000 impressions: below that one ad moves the CPM too much.
      const status = floor == null ? '' : x.imp < 1000 ? 'few' : c + 1e-9 >= floor ? 'ok' : 'low';
      return { ...x, name: countryName(x.code), cpm: c, floor: floor ?? null, status };
    });
    const low = rows.filter((r) => r.status === 'low');
    paint(pageHead(EYEBROW, 'Countries', `${esc(rangeText(R))} · CPM per country${amOn ? ' · AdMaven vs the minimum it agreed to' : ''}`)
      + (!amOn ? `<div class="banner warn">${icon('key')}<div>Add the AdMaven API key on <a href="${CL.link({ src: 'am', tab: 'setup' })}">Setup</a> first.</div></div>` : '')
      + (amOn ? sinceNote(R)
        + (low.length ? `<div class="banner warn">${icon('alert')}<div><b>Below the agreed minimum:</b> ${low.map((r) => `${esc(r.name)} ${usd(r.cpm)} (min ${usd(r.floor)})`).join(', ')}. Send this to AdMaven.</div></div>` : '')
        + `<section class="card"><div class="card-head"><h2>AdMaven agreed minimum CPM</h2></div><p>${Object.entries(FLOORS).map(([k, v]) => `<span class="pill">${esc(countryName(k))} ${usd(v)}</span>`).join(' ')}</p></section>
        <section class="card"><div class="card-head"><h2>AdMaven by country</h2></div><div class="tbl am-tbl"></div>${tzNote}</section>` : ''));
    if (!amOn) return;
    table($('.am-tbl', app), [
      { key: 'name', label: 'Country', html: (r) => `<b>${esc(r.name)}</b> <span class="muted">${esc(r.code)}</span>` },
      { key: 'imp', label: 'Impressions', num: true, fmt: num, bar: true },
      { key: 'rev', label: 'Revenue', num: true, fmt: usd },
      { key: 'cpm', label: 'CPM', num: true, fmt: (v, r) => (r.imp ? usd(v) : '–') },
      { key: 'floor', label: 'Minimum', num: true, fmt: (v) => (v == null ? '–' : usd(v)) },
      { key: 'status', label: 'Status', html: (r) => (r.status === 'ok' ? '<span class="pill good">OK</span>' : r.status === 'low' ? '<span class="pill bad">Below minimum</span>' : r.status === 'few' ? '<span class="muted">under 1,000 impressions</span>' : '') },
      { key: 'sites', label: 'Sites', html: (r) => Object.entries(r.sites).filter(([, n]) => n).map(([h, n]) => `${esc(h.split('.')[0])} ${num(n)}`).join(' · ') || '–' },
    ], rows, { sort: 'imp', search: 'Search countries', pageSize: 50 });
  }

  function viewSetup(alive) {
    const k = getKey();
    paint(pageHead(EYEBROW, 'Setup', 'AdMaven API key, zones, and what the API can and cannot do.', dashBtn)
      + (OWN.user() ? '' : `<div class="banner warn">${icon('key')}<div><b>Not signed in.</b> Keys you save now stay in this browser only. Sign in (Analytics → Sign in) first, and they are saved for every device, your phone too.</div></div>`)
      + `<div class="grid2">
        <section class="card">
          <div class="card-head"><h2>AdMaven API key</h2>${k ? '<span class="pill good">Saved</span>' : '<span class="pill">Not set</span>'}</div>
          <form class="gm-form am-form" novalidate autocomplete="off">
            <label>AdMaven API key<input type="password" name="key" placeholder="${k ? '•••• ' + esc(k.slice(-4)) + ' (saved)' : 'Paste the 64-character key'}" spellcheck="false"></label>
            <div class="gm-form-foot">
              <button class="btn primary" type="submit">${icon('check')}Save &amp; test</button>
              ${k ? `<button class="btn" type="button" data-act="test">${icon('refresh')}Test saved key</button><button class="btn" type="button" data-act="forget">${icon('x')}Remove</button>` : ''}
              <span class="note am-msg" role="status"></span>
            </div>
          </form>
          <p class="note">Find it in AdMaven → Settings → <b>API Key</b>. Saved in your private Firestore (owner only), so it works on every device you sign in on. Never in the public admin repo.</p>
        </section>
        <section class="card">
          <div class="card-head"><h2>What the AdMaven API can do</h2></div>
          <ul class="gm-steps am-can">
            <li>${icon('check')}<span><b>Read reports:</b> revenue, impressions and requests by day, country or sub ID, for each zone. This section uses it.</span></li>
            <li>${icon('x')}<span><b>Create or change placements</b> (Pop, In-page push, Interstitial, LightBox): not in the API. Do it in the dashboard → <b>New Website Ad</b>, then send me the new code.</span></li>
            <li>${icon('x')}<span><b>Frequency, formats, floater on/off:</b> dashboard or your account manager only.</span></li>
            <li>${icon('x')}<span><b>Balance and payouts:</b> not in the API. See the dashboard → Payment.</span></li>
            <li>${icon('info')}<span><b>Postback</b> (Settings tab) is only for the Content Locker. We don't use it, so leave it empty.</span></li>
          </ul>
        </section>
      </div>
      ${(() => {
        const R = rateNow();
        let live = null; try { live = JSON.parse(CL.store.get(RATE_KEY) || 'null'); } catch { /* ignore */ }
        return `<section class="card">
          <div class="card-head"><h2>USD → INR rate (Daily revenue ₹)</h2><span class="pill${R.src === 'override' ? ' good' : ''}">${R.src === 'override' ? 'Your rate' : R.src === 'config' ? 'Default' : 'Live'}</span></div>
          <form class="gm-form rate-form" novalidate autocomplete="off">
            <label>Your own rate (₹ for 1 USD)<input type="number" name="rate" step="0.01" min="10" max="999" inputmode="decimal" placeholder="${live && okRate(live.rate) ? live.rate.toFixed(2) : RATE_CFG.toFixed(2)}" value="${R.src === 'override' ? R.rate : ''}"></label>
            <div class="gm-form-foot">
              <button class="btn primary" type="submit">${icon('check')}Use this rate</button>
              ${R.src === 'override' ? `<button class="btn" type="button" data-act="auto">${icon('refresh')}Use the live rate</button>` : ''}
              <span class="note rate-msg" role="status"></span>
            </div>
          </form>
          <p class="note">Now: ${rateNote(R)}.${live && okRate(live.rate) ? ` Live rate last fetched: ₹${live.rate.toFixed(2)} on ${esc(CL.fmtDate(live.day))}.` : ''} The live rate comes from open.er-api.com once a day. Your own rate is kept in this browser only.</p>
        </section>`;
      })()}
      <section class="card"><div class="card-head"><h2>Zones on our sites</h2></div><div class="tbl"></div>
        <p class="note">A zone is the <code>lzcod</code> / <code>wbbcd</code> number in the site's AdMaven code. A new placement gets a new zone: add it to the site's <code>adsStatus</code> entry in config.js (and to the site's admaven file). Switch zones on or off on the <a href="${CL.link({ src: 'am', tab: 'overview' })}">AdMaven</a> page.</p></section>`);
    table($('.tbl', app), [
      { key: 'host', label: 'Site', html: (r) => `${CL.favicon(r.host)} <a href="https://${esc(r.host)}/" target="_blank" rel="noopener">${esc(r.host)}</a>` },
      { key: 'id', label: 'Zone', html: (r) => `<code>${esc(r.id)}</code>` },
      { key: 'format', label: 'Format' },
      { key: 'def', label: 'Site default', html: (r) => (r.def ? '<span class="pill good">On</span>' : '<span class="pill">Off</span>') },
    ], ZONES.slice(), { sort: 'host', asc: true });

    const rf = $('.rate-form', app);
    rf.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = Number(String(rf.rate.value).replace(',', '.'));
      if (!okRate(v)) { $('.rate-msg', app).textContent = 'Enter the rupees for 1 USD, e.g. 92.27.'; rf.rate.focus(); return; }
      CL.store.set(RATE_OVR, String(v)); viewSetup(alive); $('.rate-msg', app).textContent = `Saved: 1 USD = ₹${v.toFixed(2)}.`;
    });
    rf.addEventListener('click', async (e) => {
      if (!e.target.closest('[data-act=auto]')) return;
      CL.store.set(RATE_OVR, null); await loadRate(); viewSetup(alive); $('.rate-msg', app).textContent = 'Using the live rate again.';
    });
    const form = $('.am-form', app), msg = $('.am-msg', app);
    const test = async (key) => {
      msg.textContent = 'Testing…';
      try {
        const d = CL.iso(CL.istToday());
        await report(ZONES[0] ? ZONES[0].id : '0', 'report_date', d, d, key);
        return true;
      } catch (e) { msg.textContent = e.message; return false; }
    };
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const v = form.key.value.trim();
      if (!/^[a-f0-9]{32,128}$/i.test(v)) { msg.textContent = 'That does not look like an AdMaven key (a long hex string).'; form.key.focus(); return; }
      cache.clear();
      if (await test(v)) { const all = await setKey(v); viewSetup(alive); const m = $('.am-msg', app); if (m) m.textContent = all ? 'Key works and is saved for all your devices.' : 'Key works and is saved in this browser. Sign in to keep it on all your devices.'; window.dispatchEvent(new Event('cl-am-key')); }
    });
    form.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      if (b.dataset.act === 'forget') { await setKey(''); cache.clear(); viewSetup(alive); window.dispatchEvent(new Event('cl-am-key')); return; }
      cache.clear();
      if (await test(getKey())) msg.textContent = 'Saved key works.';
    });
  }

  // ---------- before vs after ads (our own tracker, Firestore d/{day}_{host}) ----------
  // Compares each site's traffic in the BEFORE_DAYS full days before its ads went live (admaven.started) with the
  // days since. The start day itself is left out of both averages (ads went live partway through it), and so is
  // today (not over yet), so only full days are compared.
  // first day with AdMaven ads per site
  const STARTED = { ...AM.started };
  const BEFORE_DAYS = 28;
  const dayCache = new Map();
  async function loadDays(host, from, to) {
    const key = host.replace(/\./g, '_'), db = OWN.db(), want = [];
    eachDay(from, to, (d) => { if (!dayCache.has(d + key)) want.push(d); });
    await Promise.all(want.map((d) => db.collection('d').doc(`${d}_${key}`).get().then((s) => dayCache.set(d + key, s.exists ? (BOTS.clean(s.data()).doc.t || {}) : null))));
    const out = {};
    eachDay(from, to, (d) => { out[d] = dayCache.get(d + key) || null; });
    return out;
  }
  const IMPACT = [
    { k: 'u', label: 'Visitors', fmt: (v) => num(v), better: 'up' },
    { k: 'v', label: 'Page views', fmt: (v) => num(v), better: 'up' },
    { k: 's', label: 'Visits', fmt: (v) => num(v), better: 'up' },
    { k: 'n', label: 'New visitors', fmt: (v) => num(v), better: 'up' },
    { k: 'ppv', label: 'Pages per visit', fmt: (v) => (v ? v.toFixed(2) : '–'), better: 'up', ratio: ['v', 's'] },
    { k: 'tpv', label: 'Time per visit', fmt: (v) => (v ? CL.dur(v) : '–'), better: 'up', ratio: ['sec', 's'] },
  ];
  function avg(days, map) {
    const t = { u: 0, v: 0, s: 0, n: 0, sec: 0 };
    let n = 0;
    for (const d of days) { const x = map[d]; n++; if (x) for (const k in t) t[k] += Number(x[k]) || 0; }
    const out = {};
    for (const m of IMPACT) out[m.k] = m.ratio ? (t[m.ratio[1]] ? t[m.ratio[0]] / t[m.ratio[1]] : 0) : n ? t[m.k] / n : 0;
    return { ...out, days: n };
  }
  async function viewImpact(alive) {
    const hosts = Object.keys(STARTED).sort();
    let host = CL.store.get('cl_am_impact') || 'models.codelove.in';
    if (!hosts.includes(host)) host = hosts[0];
    if (!host) { paint(pageHead(EYEBROW, 'Before vs after ads', 'Set admaven.started in config.js.'), false); return; }
    const start = STARTED[host];
    const today = CL.iso(CL.istToday());
    const from = CL.iso(CL.addDays(CL.parseIso(start), -BEFORE_DAYS));
    const map = await loadDays(host, from, today);
    if (!alive()) return;
    const before = [], after = [];
    eachDay(from, today, (d) => { if (d < start) before.push(d); else if (d > start && d < today) after.push(d); });
    const b = avg(before, map), a = avg(after, map), t = avg([today], map), s = avg([start], map);
    const change = (m, x, y) => {
      if (!y || !x) return '<span class="muted">–</span>';
      const ch = (x - y) / y, good = m.better === 'up' ? ch >= 0 : ch <= 0;
      return `<span class="delta ${Math.abs(ch) < 0.005 ? '' : good ? 'up' : 'down'}">${ch > 0 ? '▲' : ch < 0 ? '▼' : ''} ${Math.abs(ch * 100).toFixed(1)}%</span>`;
    };
    const firstFull = CL.iso(CL.addDays(CL.parseIso(start), 1));
    paint(pageHead(EYEBROW, 'Before vs after ads', `${esc(host)} · ads live since ${esc(CL.fmtDate(start))} · from our own tracker`)
      + `<div class="chips" role="group" aria-label="Site">${hosts.map((h) => `<button type="button" class="chip" data-h="${esc(h)}" aria-pressed="${h === host}">${CL.favicon(h)} ${esc(h)}</button>`).join('')}</div>`
      + (after.length ? '' : `<div class="banner">${icon('info')}<div>No full day with ads yet. The first full day is <b>${esc(CL.fmtDate(firstFull))}</b>; until then the table shows the start day and today so far next to the average day before.</div></div>`)
      + `<section class="card"><div class="card-head"><h2>Average day</h2><span class="note">before: ${num(b.days)} days (${esc(CL.fmtDate(before[0]))} – ${esc(CL.fmtDate(before[before.length - 1]))}) · after: ${num(a.days)} full ${a.days === 1 ? 'day' : 'days'}</span></div>
        <div class="table-wrap"><table><thead><tr><th>Metric</th><th class="num">Before ads</th><th class="num">After ads</th><th class="num">Change</th><th class="num">Start day ${esc(CL.fmtDate(start))}</th><th class="num">Today so far</th></tr></thead><tbody>
        ${IMPACT.map((m) => `<tr><td>${esc(m.label)}</td><td class="num">${m.fmt(b[m.k])}</td><td class="num">${a.days ? m.fmt(a[m.k]) : '–'}</td><td class="num">${a.days ? change(m, a[m.k], b[m.k]) : '–'}</td><td class="num">${m.fmt(s[m.k])}</td><td class="num">${m.fmt(t[m.k])}</td></tr>`).join('')}
        </tbody></table></div>
        <p class="note">Visitors, page views, visits and new visitors are per day. Pages and time per visit are for the whole period. Watch these after the ads: fewer visitors, fewer pages per visit or less time per visit means the ads are pushing people away.</p></section>`);
    $$('.chip[data-h]', app).forEach((c) => c.addEventListener('click', () => { CL.store.set('cl_am_impact', c.dataset.h); viewImpact(alive); }));

    const pts = [];
    eachDay(from, today, (d, dt) => {
      const x = map[d] || {};
      const sv = Number(x.s) || 0;
      pts.push({ iso: d, label: `${dt.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}${d === start ? ' · ads start' : d > start ? ' · with ads' : ''}`, short: dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
        u: Number(x.u) || 0, v: Number(x.v) || 0, ppv: sv ? (Number(x.v) || 0) / sv : 0, tpv: sv ? (Number(x.sec) || 0) / sv : 0 });
    });
    app.append(kpiChart({
      storeKey: 'cl_am_impact_metric', unit: 'day', pts,
      summary: (x) => `${num(x.u)} visitors · ${num(x.v)} views${x.tpv ? ` · ${CL.dur(x.tpv)} per visit` : ''}`,
      note: `Ads went live on ${esc(CL.fmtDate(start))}. Days after it are marked "with ads" in the tooltip.`,
      metrics: [
        { k: 'u', label: a.days ? 'Visitors with ads' : 'Visitors before ads', value: num(a.days ? a.u : b.u) + '/day', delta: a.days ? change(IMPACT[0], a.u, b.u) : '', fmt: num, axis: compact },
        { k: 'v', label: a.days ? 'Page views with ads' : 'Page views before ads', value: num(a.days ? a.v : b.v) + '/day', delta: a.days ? change(IMPACT[1], a.v, b.v) : '', fmt: num, axis: compact },
        { k: 'ppv', label: 'Pages per visit', value: (a.days ? a.ppv : b.ppv).toFixed(2), fmt: (v) => v.toFixed(2), axis: (v) => v.toFixed(1) },
        { k: 'tpv', label: 'Time per visit', value: CL.dur(a.days ? a.tpv : b.tpv), fmt: (v) => CL.dur(v), axis: (v) => CL.dur(v) },
      ],
    }));
  }

  // ---------- route ----------
  async function route({ R, alive, tab }) {
    // Ads status (adstatus.js) needs no key and no sign-in
    if (tab === 'status' && window.ADSTATUS) return ADSTATUS.route();
    // keys saved from another device (Firestore keys/ads) come in first
    if (!getKey()) { loading('Loading ad keys…'); await ADKEYS.pull(); if (!alive()) return; }
    if (tab === 'setup') return viewSetup(alive);
    if (tab === 'impact') {
      OWN.init();
      const user = await OWN.authReady();
      if (!alive()) return;
      if (!user) return OWN.viewSignIn();
      loading('Loading traffic…');
      try { await viewImpact(alive); } catch (e) { if (alive()) paint(`<div class="error">${icon('alert')}<div><b>Couldn't load traffic.</b><br>${esc(e.message)}</div></div>`, false); }
      return;
    }
    // any other tab (overview, and the old 'admaven' / 'adsterra' links) is the AdMaven page
    const isOverview = tab !== 'daily' && tab !== 'countries' && tab !== 'compare';
    if (isOverview && !getKey()) return viewNoKey('AdMaven');
    const who = tab === 'daily' ? 'revenue' : 'AdMaven';
    loading(`Loading ${who}…`);
    try {
      if (tab === 'daily') await viewDaily(alive);
      else if (tab === 'countries') await viewCountries(R, alive);
      else if (tab === 'compare') {
        OWN.init();
        const user = await OWN.authReady();
        if (!alive()) return;
        if (!user) return OWN.viewSignIn();
        if (!getKey()) return viewNoKey('Our count vs AdMaven');
        await viewCompare(R, alive);
      }
      else await viewOverview(R, alive);
    } catch (e) {
      if (!alive()) return;
      paint(`<div class="error">${icon('alert')}<div><b>Couldn't load ${who}.</b><br>${esc(e.message)}${e.badKey ? ` <a href="${CL.link({ src: 'am', tab: 'setup' })}">Open Setup →</a>` : ''}</div></div><button class="btn" id="retry">Try again</button>`, false);
      $('#retry').onclick = () => { cache.clear(); window.dispatchEvent(new HashChangeEvent('hashchange')); };
    }
  }

  ADKEYS.pull(); // so the sidebar's connection dot is right on a new device
  window.ADMAVEN = { route, clear: () => { cache.clear(); popDocs.clear(); try { sessionStorage.removeItem(SKEY); } catch { /* ignore */ } }, hasKey: () => !!getKey() };
})();
