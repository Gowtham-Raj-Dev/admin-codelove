/* Ads section: AdMaven (the only ad network we use; Adsterra was removed on 2026-12-15).
 *   #/admaven            AdMaven earnings per zone (old #/admaven/admaven and #/admaven/adsterra links land here too)
 *   #/admaven/status     Ads status: every site's ads, why, live check (adstatus.js)
 *   #/admaven/daily      Daily revenue table (own From/To filter, default since ads started) with totals + CSV;
 *                        By day (a day opens to its sites + impressions) or By site (matrix), from one call per site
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

(() => {
  'use strict';
  const { $, $$, num, compact, esc, icon, pageHead, loading, paint, table, kpiChart, deltaHtml, eachDay, rangeText } = CL;
  const AM = (window.ADMIN_CONFIG || {}).admaven || {};
  const ZONES = AM.zones || [];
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
  async function daily(from, to) {
    const out = {};
    await Promise.all(ZONES.map(async (z) => {
      const rows = await report(z.id, 'report_date', from, to);
      const d = (out[z.id] = {});
      for (const r of rows) { const x = (d[r.date] ||= { imp: 0, rev: 0, nreq: 0, greq: 0 }); x.imp += r.imp; x.rev += r.rev; x.nreq += r.nreq; x.greq += r.greq; }
    }));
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
    for (const z of ZONES) add(z.host, z.id, true);
    return Object.values(by).filter((x) => x.used);
  })();
  const SKEY = 'cl_am_bysite', STTL = 10 * 60e3; // sessionStorage, 10 minutes: switching views or pages doesn't ask again
  const ssAll = () => { try { return JSON.parse(sessionStorage.getItem(SKEY) || '{}') || {}; } catch { return {}; } };
  const byDate = (rows) => { const d = {}; for (const r of rows) { const x = (d[r.date] ||= { imp: 0, rev: 0 }); x.imp += r.imp; x.rev += r.rev; } return d; };
  /** { sites: { host: { date: {rev, imp} } }, total: { date: {rev, imp} } | null, errs: [host] } */
  async function bySite(from, to) {
    const ck = `${from}|${to}`, all = ssAll();
    if (all[ck] && Date.now() - all[ck].t < STTL) return all[ck].v;
    const sites = {}, errs = [], q = [{ host: '', zones: [] }, ...AD_SITES];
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

  async function viewOverview(R, alive) {
    const all = await daily(R.prevStart, R.end);
    if (!alive()) return;
    const per = ZONES.map((z) => ({ z, c: sum(all[z.id] || {}, R.start, R.end), p: sum(all[z.id] || {}, R.prevStart, R.prevEnd) }));
    const c = per.reduce((a, x) => ({ imp: a.imp + x.c.imp, rev: a.rev + x.c.rev, nreq: a.nreq + x.c.nreq, greq: a.greq + x.c.greq }), { imp: 0, rev: 0, nreq: 0, greq: 0 });
    const p = per.reduce((a, x) => ({ imp: a.imp + x.p.imp, rev: a.rev + x.p.rev, nreq: a.nreq + x.p.nreq, greq: a.greq + x.p.greq }), { imp: 0, rev: 0, nreq: 0, greq: 0 });
    const empty = !c.imp && !c.rev && !c.greq;

    const card = ({ z, c: s, p: q }) => `<section class="card">
        <div class="card-head"><h2>${CL.favicon(z.host)} ${esc(z.host)}</h2><span class="pill">${esc(z.format || '')}</span></div>
        <div class="gm-big"><span class="gm-big-v">${usd(s.rev)}</span><span class="gm-big-l">earned · ${deltaHtml(s.rev, q.rev)}</span></div>
        <dl class="gm-dl">
          <div><dt>Impressions</dt><dd>${num(s.imp)} ${deltaHtml(s.imp, q.imp)}</dd></div>
          <div><dt>CPM (per 1,000)</dt><dd>${s.imp ? usd(cpm(s.rev, s.imp)) : '–'}</dd></div>
          <div><dt>Requests</dt><dd>${num(s.greq)} <span class="muted">· ${num(s.nreq)} net</span></dd></div>
          <div><dt>Zone</dt><dd><code>${esc(z.id)}</code></dd></div>
        </dl>
        <a class="link-btn" href="https://${esc(z.host)}/" target="_blank" rel="noopener">${icon('ext')}Open site</a>
      </section>`;

    paint(pageHead(EYEBROW, 'AdMaven', `${esc(rangeText(R))} · ${ZONES.length} zones · account ${esc(AM.account || '')}`, dashBtn)
      + sinceNote(R)
      + (empty ? `<div class="banner">${icon('info')}<div><b>No impressions in this range yet.</b> Ads count only on the live sites (not localhost), after the AdMaven script is pushed. Zones: ${ZONES.map((z) => `${esc(z.host.split('.')[0])} ${esc(z.format || '')} <code>${esc(z.id)}</code>`).join(', ')}.</div></div>` : '')
      + `<div class="stat-grid">
          ${tile('Revenue', usd(c.rev), deltaHtml(c.rev, p.rev))}
          ${tile('Impressions', num(c.imp), deltaHtml(c.imp, p.imp))}
          ${tile('CPM', c.imp ? usd(cpm(c.rev, c.imp)) : '–', 'revenue per 1,000 impressions')}
          ${tile('Requests', num(c.greq), c.greq ? `${num(c.nreq)} net · ${Math.round((c.imp / c.greq) * 100)}% shown` : 'ad calls from the pages')}
        </div>
        <div class="grid2">${per.map(card).join('')}</div>`);

    const pts = [];
    eachDay(R.start, R.end, (d, dt) => {
      let imp = 0, rev = 0;
      for (const z of ZONES) { const x = (all[z.id] || {})[d]; if (x) { imp += x.imp; rev += x.rev; } }
      pts.push({ iso: d, label: dt.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }), short: dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), rev, imp, cpm: cpm(rev, imp) });
    });
    app.append(kpiChart({
      storeKey: 'cl_am_metric', unit: 'day', pts,
      summary: (x) => `${usd(x.rev)} · ${num(x.imp)} impressions${x.imp ? ` · CPM ${usd(x.cpm)}` : ''}`,
      note: 'All AdMaven zones together. AdMaven days are GMT.',
      metrics: [
        { k: 'rev', label: 'Revenue', value: usd(c.rev), delta: deltaHtml(c.rev, p.rev), fmt: usd, axis: usd },
        { k: 'imp', label: 'Impressions', value: num(c.imp), delta: deltaHtml(c.imp, p.imp), fmt: num, axis: compact },
        { k: 'cpm', label: 'CPM', value: c.imp ? usd(cpm(c.rev, c.imp)) : '–', fmt: usd, axis: usd },
      ],
    }));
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
    const F = revRange(), today = CL.iso(CL.istToday());
    const soft = (p) => p.catch((e) => ({ __err: e.message, badKey: e.badKey }));
    const [am, gr] = await Promise.all([
      amOn ? soft(bySite(F.from, F.to)) : null,
      loadGameRev(),
      loadRate(),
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
        for (const [h, days] of Object.entries(am.sites)) { const x = days[d]; if (x && (x.rev || x.imp)) { r.sites[h] = x; s.rev += x.rev; s.imp += x.imp; } }
        r.am = s.rev; r.imp = s.imp;
        // the account total (no tags) wins when it is above what the sites add up to: the gap is "Other / unassigned"
        const t = am.total && am.total[d];
        if (t && t.rev >= s.rev - 0.005 && (t.rev - s.rev > 0.005 || t.imp > s.imp)) {
          r.other = { rev: Math.max(0, t.rev - s.rev), imp: Math.max(0, t.imp - s.imp) };
          r.am = Math.max(t.rev, s.rev); r.imp = Math.max(t.imp, s.imp);
        }
      }
      r.rev = r.am + r.pg + r.gm;
      if (r.rev || r.imp) rows.push(r);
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
    const siteCols = Object.keys(siteTot).sort((a, b) => siteTot[b].rev - siteTot[a].rev || siteTot[b].imp - siteTot[a].imp);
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

    const errs = [am && am.__err ? `AdMaven: ${am.__err}` : '', amOk && am.errs.length ? `AdMaven could not send ${am.errs.length === 1 ? 'one site' : am.errs.length + ' sites'} (${am.errs.map(siteShort).join(', ')}): their money is counted in "Other / unassigned". Reload to try again.` : ''].filter(Boolean);
    const chip = (v, label) => `<button type="button" class="chip" data-p="${v}" aria-pressed="${F.preset === v}">${label}</button>`;
    const vchip = (v, label) => `<button type="button" class="chip" data-view="${v}" aria-pressed="${mode === v}">${label}</button>`;
    const subParts = activeSources.map(([, l]) => l);
    const subText = `Revenue for each day${amOk ? ' and each site' : ''} · ${subParts.length ? subParts.join(' + ') : 'AdMaven'} · ads started ${esc(CL.fmtDate(SINCE))}`;

    paint(pageHead(EYEBROW, 'Daily revenue', subText, `${dashBtn} <a class="btn" href="${CL.link({ src: 'gm', tab: 'entry' })}">${icon('coin')}Games entry</a>`)
      + (!amOn && !pgActive && !gmActive ? `<div class="banner warn">${icon('key')}<div><b>AdMaven is not connected yet.</b> Add the AdMaven API key on <a href="${CL.link({ src: 'am', tab: 'setup' })}">Setup</a>.</div></div>` : '')
      + errs.map((e) => `<div class="banner warn">${icon('alert')}<div>${esc(e)}</div></div>`).join('')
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
        .map(([h, x]) => [`<span class="site-cell" title="${esc(h)}">${CL.favicon(h)}<span>${esc(phone ? siteShort(h) : h)}</span></span>`, x.rev, x.imp]);
      if (r.other) list.push(['<span title="Zones that are not in config.js">Other / unassigned</span>', r.other.rev, r.other.imp]);
      if (r.pg) list.push(['Playgama (games)', r.pg, null]);
      if (r.gm) list.push(['GameMonetize (games)', r.gm, null]);
      return `<table class="rev-sites"><thead><tr><th>Site</th><th class="num">Revenue</th><th class="num">Impressions</th><th class="num">CPM</th></tr></thead><tbody>
        ${list.map(([n, rev, imp]) => `<tr><td>${n}</td><td class="num">${money(rev)}</td><td class="num">${imp == null ? '–' : num(imp)}</td><td class="num">${imp ? usd(cpm(rev, imp)) : '–'}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">No AdMaven numbers for this day</td></tr>'}
        <tr class="tot"><td>Day total</td><td class="num">${money(r.rev)}</td><td class="num">${num(r.imp)}</td><td class="num">${r.imp ? usd(cpm(r.am, r.imp)) : ''}</td></tr></tbody></table>`;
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
    const lists = amOn ? await Promise.all(ZONES.map((z) => report(z.id, 'country_code', R.start, R.end).then((rows) => rows.map((r) => ({ ...r, host: z.host }))))) : [];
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
        <p class="note">A zone is the <code>lzcod</code> number in the site's AdMaven script. A new placement gets a new zone: add it to <code>admaven.zones</code> in config.js.</p></section>`);
    table($('.tbl', app), [
      { key: 'host', label: 'Site', html: (r) => `${CL.favicon(r.host)} <a href="https://${esc(r.host)}/" target="_blank" rel="noopener">${esc(r.host)}</a>` },
      { key: 'id', label: 'Zone', html: (r) => `<code>${esc(r.id)}</code>` },
      { key: 'format', label: 'Format' },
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
    await Promise.all(want.map((d) => db.collection('d').doc(`${d}_${key}`).get().then((s) => dayCache.set(d + key, s.exists ? (s.data().t || {}) : null))));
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
    const isOverview = tab !== 'daily' && tab !== 'countries';
    if (isOverview && !getKey()) return viewNoKey('AdMaven');
    const who = tab === 'daily' ? 'revenue' : 'AdMaven';
    loading(`Loading ${who}…`);
    try {
      if (tab === 'daily') await viewDaily(alive);
      else if (tab === 'countries') await viewCountries(R, alive);
      else await viewOverview(R, alive);
    } catch (e) {
      if (!alive()) return;
      paint(`<div class="error">${icon('alert')}<div><b>Couldn't load ${who}.</b><br>${esc(e.message)}${e.badKey ? ` <a href="${CL.link({ src: 'am', tab: 'setup' })}">Open Setup →</a>` : ''}</div></div><button class="btn" id="retry">Try again</button>`, false);
      $('#retry').onclick = () => { cache.clear(); window.dispatchEvent(new HashChangeEvent('hashchange')); };
    }
  }

  ADKEYS.pull(); // so the sidebar's connection dot is right on a new device
  window.ADMAVEN = { route, clear: () => { cache.clear(); try { sessionStorage.removeItem(SKEY); } catch { /* ignore */ } }, hasKey: () => !!getKey() };
})();
