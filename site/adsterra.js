/* Adsterra part of the Ads section (#/admaven/adsterra; also used by "All ads", Countries and Setup in admaven.js).
 *
 * Data: Adsterra Publisher API v3, through our codeloveAdsterra proxy (Adsterra sends no CORS headers):
 *   GET https://api3.adsterratools.com/publisher/stats.json?domain=<id>&start_date=YYYY-MM-DD&finish_date=YYYY-MM-DD&group_by=date|placement|country
 *   header X-API-Key: <token>     (token: Adsterra → Settings → API tab → Generate new token; valid 1 year)
 * Limits: 1,200 requests a minute, at most 5 stats requests at the same time; answers are cached 60 s on their side.
 * The token never goes into this public repo: it is pasted on Setup and kept in this browser's localStorage.
 * The API only reads: ad units are made in the Adsterra dashboard (Websites → GET CODE). */
/* ADKEYS: the AdMaven key and the Adsterra token, kept in Firestore keys/ads (owner-only rules) so every device
 * the owner signs in on has them — the repo is public, so they can't go there. localStorage is the local copy. */
(() => {
  'use strict';
  const FIELD = { cl_am_key: 'am', cl_at_key: 'at' };
  const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k) || ''; if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { return ''; } };
  const signedIn = () => (window.OWN && OWN.user && OWN.user()) || null;
  const ref = () => OWN.db().collection('keys').doc('ads');
  let pulled = null;
  /** Once per page load, after sign-in: copy the saved keys into this browser. Never throws. */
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
  /** Save (or with '' remove) one key here and in Firestore. Resolves to true when it reached Firestore. */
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
  const { $, num, compact, esc, icon, table, kpiChart, deltaHtml, eachDay, rangeText } = CL;
  const AT = (window.ADMIN_CONFIG || {}).adsterra || {};
  const DOMAINS = AT.domains || [];
  const UNITS = AT.units || {};
  const SINCE = AT.since || '2026-12-08';
  const DASH = AT.dash || 'https://beta.publishers.adsterra.com/';
  const PROXY = (window.ADMIN_CONFIG || {}).adsterraProxy || 'https://asia-south1-fir-4b5dc.cloudfunctions.net/codeloveAdsterra';
  const KEY = 'cl_at_key';

  const getKey = () => ADKEYS.get(KEY);
  const setKey = (k) => ADKEYS.push(KEY, k);
  const usd = (v) => '$' + (Number(v) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: v && Math.abs(v) < 1 ? 3 : 2 });
  const cpm = (rev, imp) => (imp ? (rev / imp) * 1000 : 0);

  // ---------- API ----------
  const cache = new Map();
  /** Rows of a stats answer: [{date, country, placement, imp, clk, rev}]. Field names are read loosely. */
  function normalize(j) {
    const list = Array.isArray(j) ? j : j.items || j.data || j.rows || j.results || [];
    return list.map((o) => {
      const pick = (...ks) => { for (const k of ks) if (o[k] != null && o[k] !== '') return o[k]; return null; };
      return {
        date: String(pick('date', 'day', 'report_date') || '').slice(0, 10),
        country: String(pick('country', 'country_code', 'geo') || '').toUpperCase(),
        placement: String(pick('placement', 'placement_id', 'placementId') || ''),
        placementName: String(pick('placement_name', 'placementName', 'title', 'alias') || ''),
        imp: Number(pick('impression', 'impressions')) || 0,
        clk: Number(pick('clicks', 'click')) || 0,
        rev: Number(pick('revenue', 'income', 'earnings')) || 0,
      };
    });
  }
  // at most 5 stats requests at once (Adsterra answers 429 above that)
  let running = 0;
  const waiting = [];
  const slot = () => (running < 4 ? (running++, Promise.resolve()) : new Promise((r) => waiting.push(r)).then(() => { running++; }));
  const release = () => { running--; const n = waiting.shift(); if (n) n(); };

  async function stats(params, key = getKey()) {
    const qs = new URLSearchParams(params).toString();
    if (cache.has(qs)) return cache.get(qs);
    // Adsterra sends no CORS headers, so the browser goes through the codeloveAdsterra Cloud Function
    // (youtube-for-me/functions/src/codelove/adsterra.ts), signed in as the owner. The token rides along per call.
    OWN.init();
    const user = await OWN.authReady();
    if (!user) throw new Error('Sign in to the admin first (Analytics → Sign in): Adsterra stats go through our own server, owner only.');
    await slot();
    let res;
    try {
      res = await fetch(`${PROXY}?p=stats&${qs}`, { headers: { Authorization: `Bearer ${await user.getIdToken()}`, 'X-Adsterra-Key': key }, cache: 'no-store' });
    } catch (e) {
      throw new Error('Could not reach the Adsterra proxy (network or ad blocker). ' + e.message);
    } finally { release(); }
    if (res.status === 404) throw new Error('The codeloveAdsterra function is not deployed yet.');
    if (res.status === 401) throw new Error('Only the owner can see Adsterra stats: sign in with your own Google account.');
    if (res.status === 400) throw Object.assign(new Error('That does not look like an Adsterra API token.'), { badKey: true });
    if (res.status === 403) throw Object.assign(new Error('Adsterra did not accept the API token (wrong or expired). Make a new one on Setup.'), { badKey: true });
    if (res.status === 429) throw new Error('Adsterra says too many requests at once. Try again in a minute.');
    if (!res.ok) throw new Error(`Adsterra answered HTTP ${res.status}. Try again in a few minutes.`);
    const rows = normalize(await res.json());
    cache.set(qs, rows);
    return rows;
  }
  const domainParams = (d, group, from, to) => ({ ...(d.id ? { domain: d.id } : {}), start_date: from, finish_date: to, group_by: group });

  /** Daily totals per site: { host: { 'YYYY-MM-DD': {imp, clk, rev} } } */
  async function daily(from, to) {
    const out = {};
    await Promise.all(DOMAINS.map(async (d) => {
      const rows = await stats(domainParams(d, 'date', from, to));
      const m = (out[d.host] = {});
      for (const r of rows) { const x = (m[r.date] ||= { imp: 0, clk: 0, rev: 0 }); x.imp += r.imp; x.clk += r.clk; x.rev += r.rev; }
    }));
    return out;
  }
  function sum(byDay, from, to) {
    const t = { imp: 0, clk: 0, rev: 0 };
    eachDay(from, to, (d) => { const x = byDay && byDay[d]; if (x) { t.imp += x.imp; t.clk += x.clk; t.rev += x.rev; } });
    return t;
  }
  /** Totals by country for a range (all sites): [{code, imp, clk, rev, sites:{host:imp}}] */
  async function countries(from, to) {
    const lists = await Promise.all(DOMAINS.map((d) => stats(domainParams(d, 'country', from, to)).then((rows) => rows.map((r) => ({ ...r, host: d.host })))));
    const by = {};
    for (const r of lists.flat()) {
      const k = r.country || '--';
      const x = (by[k] ||= { code: k, imp: 0, clk: 0, rev: 0, sites: {} });
      x.imp += r.imp; x.clk += r.clk; x.rev += r.rev;
      x.sites[r.host] = (x.sites[r.host] || 0) + r.imp;
    }
    return Object.values(by);
  }

  // ---------- views ----------
  const tile = (label, value, sub = '') => `<div class="stat"><span class="stat-label">${label}</span><span class="stat-value">${value}</span><span class="stat-sub">${sub}</span></div>`;
  const dashBtn = `<a class="btn" href="${DASH}" target="_blank" rel="noopener">${icon('ext')}Adsterra dashboard</a>`;
  const sinceNote = (R) => (R.start < SINCE ? `<div class="banner">${icon('info')}<div>Adsterra ads started on <b>${CL.fmtDate(SINCE)}</b>. Days before that are empty.</div></div>` : '');

  function viewNoKey(eyebrow, title) {
    CL.paint(CL.pageHead(eyebrow, title, 'Connect your Adsterra API token to see earnings here.', dashBtn)
      + `<div class="banner warn">${icon('key')}<div><b>No Adsterra token yet.</b> In Adsterra open Settings → <b>API</b> tab → <b>Generate new token</b>, copy it and paste it on <a href="${CL.link({ src: 'am', tab: 'setup' })}">Setup</a>. Saved once, it works on every device you sign in on.</div></div>`, false);
  }

  async function viewEarnings(eyebrow, R, alive) {
    const all = await daily(R.prevStart, R.end);
    // ad units (placements) in the picked range, per site
    const units = (await Promise.all(DOMAINS.map((d) => stats(domainParams(d, 'placement', R.start, R.end)).then((rows) => rows.map((r) => ({ ...r, host: d.host })))))).flat();
    if (!alive()) return;
    const per = DOMAINS.map((d) => ({ d, c: sum(all[d.host], R.start, R.end), p: sum(all[d.host], R.prevStart, R.prevEnd) }));
    const add = (a, x) => ({ imp: a.imp + x.imp, clk: a.clk + x.clk, rev: a.rev + x.rev });
    const c = per.reduce((a, x) => add(a, x.c), { imp: 0, clk: 0, rev: 0 });
    const p = per.reduce((a, x) => add(a, x.p), { imp: 0, clk: 0, rev: 0 });
    const card = ({ d, c: s, p: q }) => `<section class="card">
        <div class="card-head"><h2>${CL.favicon(d.host)} ${esc(d.host)}</h2><span class="pill">Banners</span></div>
        <div class="gm-big"><span class="gm-big-v">${usd(s.rev)}</span><span class="gm-big-l">earned · ${deltaHtml(s.rev, q.rev)}</span></div>
        <dl class="gm-dl">
          <div><dt>Impressions</dt><dd>${num(s.imp)} ${deltaHtml(s.imp, q.imp)}</dd></div>
          <div><dt>CPM (per 1,000)</dt><dd>${s.imp ? usd(cpm(s.rev, s.imp)) : '–'}</dd></div>
          <div><dt>Clicks</dt><dd>${num(s.clk)} <span class="muted">· ${s.imp ? ((s.clk / s.imp) * 100).toFixed(2) + '% CTR' : '–'}</span></dd></div>
          <div><dt>Website id</dt><dd><code>${esc(d.id || '–')}</code></dd></div>
        </dl>
        <a class="link-btn" href="https://${esc(d.host)}/" target="_blank" rel="noopener">${icon('ext')}Open site</a>
      </section>`;
    const empty = !c.imp && !c.rev;
    CL.paint(CL.pageHead(eyebrow, 'Adsterra', `${esc(rangeText(R))} · ${DOMAINS.length} ${DOMAINS.length === 1 ? 'site' : 'sites'} · account ${esc(AT.account || '')}`, dashBtn)
      + sinceNote(R)
      + (empty ? `<div class="banner">${icon('info')}<div><b>No impressions in this range yet.</b> Ads count only on the live site (not localhost), after the Adsterra code is pushed.</div></div>` : '')
      + `<div class="stat-grid">
          ${tile('Revenue', usd(c.rev), deltaHtml(c.rev, p.rev))}
          ${tile('Impressions', num(c.imp), deltaHtml(c.imp, p.imp))}
          ${tile('CPM', c.imp ? usd(cpm(c.rev, c.imp)) : '–', 'revenue per 1,000 impressions')}
          ${tile('Clicks', num(c.clk), c.imp ? `${((c.clk / c.imp) * 100).toFixed(2)}% CTR` : 'clicks on the ads')}
        </div>
        <div class="grid2">${per.map(card).join('')}</div>
        <section class="card"><div class="card-head"><h2>Ad units</h2><span class="note">${esc(rangeText(R))}</span></div><div class="tbl at-units"></div>
          <p class="note">Unit names come from <code>adsterra.units</code> in config.js. Adsterra days can lag a few hours.</p></section>`);
    table($('.at-units', CL.$('#app')), [
      { key: 'name', label: 'Unit', html: (r) => `<b>${esc(r.name)}</b> <span class="muted">${esc(r.placement)}</span>` },
      { key: 'host', label: 'Site', html: (r) => esc(r.host.split('.')[0]) },
      { key: 'imp', label: 'Impressions', num: true, fmt: num, bar: true },
      { key: 'clk', label: 'Clicks', num: true, fmt: num },
      { key: 'rev', label: 'Revenue', num: true, fmt: usd },
      { key: 'cpm', label: 'CPM', num: true, fmt: (v, r) => (r.imp ? usd(v) : '–') },
    ], units.map((u) => ({ ...u, name: UNITS[u.placement] || u.placementName || 'Ad unit', cpm: cpm(u.rev, u.imp) })), { sort: 'rev', pageSize: 50 });

    const pts = [];
    eachDay(R.start, R.end, (d, dt) => {
      let imp = 0, rev = 0, clk = 0;
      for (const x of DOMAINS) { const v = (all[x.host] || {})[d]; if (v) { imp += v.imp; rev += v.rev; clk += v.clk; } }
      pts.push({ iso: d, label: dt.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }), short: dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), rev, imp, clk, cpm: cpm(rev, imp) });
    });
    CL.$('#app').append(kpiChart({
      storeKey: 'cl_at_metric', unit: 'day', pts,
      summary: (x) => `${usd(x.rev)} · ${num(x.imp)} impressions${x.imp ? ` · CPM ${usd(x.cpm)}` : ''}`,
      note: 'All Adsterra sites together.',
      metrics: [
        { k: 'rev', label: 'Revenue', value: usd(c.rev), delta: deltaHtml(c.rev, p.rev), fmt: usd, axis: usd },
        { k: 'imp', label: 'Impressions', value: num(c.imp), delta: deltaHtml(c.imp, p.imp), fmt: num, axis: compact },
        { k: 'clk', label: 'Clicks', value: num(c.clk), delta: deltaHtml(c.clk, p.clk), fmt: num, axis: compact },
        { k: 'cpm', label: 'CPM', value: c.imp ? usd(cpm(c.rev, c.imp)) : '–', fmt: usd, axis: usd },
      ],
    }));
  }

  /** The Adsterra card on Setup; onChange re-renders the page after the token is saved or removed. */
  function setupCard() {
    const k = getKey();
    return `<section class="card">
        <div class="card-head"><h2>Adsterra API token</h2>${k ? '<span class="pill good">Saved</span>' : '<span class="pill">Not set</span>'}</div>
        <form class="gm-form at-form" novalidate autocomplete="off">
          <label>Adsterra API token<input type="password" name="key" placeholder="${k ? '•••• ' + esc(k.slice(-4)) + ' (saved)' : 'Paste the token'}" spellcheck="false"></label>
          <div class="gm-form-foot">
            <button class="btn primary" type="submit">${icon('check')}Save &amp; test</button>
            ${k ? `<button class="btn" type="button" data-act="test">${icon('refresh')}Test saved token</button><button class="btn" type="button" data-act="forget">${icon('x')}Remove</button>` : ''}
            <span class="note at-msg" role="status"></span>
          </div>
        </form>
        <p class="note">Adsterra → Settings → <b>API</b> tab → <b>Generate new token</b>. It is shown only once and is valid for 1 year. Saved in your private Firestore (owner only), so it works on every device you sign in on. Never in the public admin repo.</p>
        <p class="note">Sites: ${DOMAINS.map((d) => `${esc(d.host)} <code>${esc(d.id)}</code>`).join(', ') || 'none'} · units: ${Object.entries(UNITS).map(([id, n]) => `${esc(n)} <code>${esc(id)}</code>`).join(', ') || 'none'} (config.js <code>adsterra</code>).</p>
      </section>`;
  }
  function bindSetup(root, onChange) {
    const form = $('.at-form', root);
    if (!form) return;
    const msg = $('.at-msg', root);
    const test = async (key) => {
      msg.textContent = 'Testing…';
      try {
        const d = CL.iso(CL.istToday());
        await stats({ start_date: d, finish_date: d, group_by: 'date' }, key);
        return true;
      } catch (e) { msg.textContent = e.message; return false; }
    };
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const v = form.key.value.trim();
      if (!/^[A-Za-z0-9_-]{16,80}$/.test(v)) { msg.textContent = 'That does not look like an Adsterra token.'; form.key.focus(); return; }
      cache.clear();
      if (await test(v)) { const all = await setKey(v); onChange(all ? 'Adsterra token works and is saved for all your devices.' : 'Adsterra token works and is saved in this browser. Sign in to keep it on all your devices.'); window.dispatchEvent(new Event('cl-am-key')); }
    });
    form.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      if (b.dataset.act === 'forget') { await setKey(''); cache.clear(); onChange(''); window.dispatchEvent(new Event('cl-am-key')); return; }
      cache.clear();
      if (await test(getKey())) msg.textContent = 'Saved token works.';
    });
  }

  window.ADSTERRA = { hasKey: () => !!getKey(), daily, sum, countries, viewEarnings, viewNoKey, setupCard, bindSetup, clear: () => cache.clear(), domains: DOMAINS, since: SINCE, started: AT.started || {} };
})();
