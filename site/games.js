/* Game revenue section (#/games, #/games/top, #/games/entry): VOLTARC (voltarc.codelove.in) plays and earnings,
 * Playgama vs GameMonetize side by side.
 *
 * Plays come from our own tracker: VOLTARC's Play button has data-cl="Play · pg" (Playgama game) or "Play · gm"
 * (GameMonetize game), so each play lands in the day doc's clk map as "/game/<slug>/ :: Play · gm". The shared player
 * for GameMonetize games without a page adds the title: "/play/ :: Play · gm · <title>".
 * Revenue cannot be read automatically (neither Playgama nor GameMonetize has a reporting API), so it is typed in
 * per day on the "Enter revenue" page and saved to Firestore gr/{YYYY-MM-DD} = { pg, gm, at } (owner only).
 * With both, the page shows revenue per 1,000 plays for each platform, which is the fair comparison. */
(() => {
  'use strict';
  const { $, $$, num, compact, esc, icon, pageHead, loading, paint, table, kpiChart, deltaHtml, iso, parseIso, addDays, istToday, eachDay, rangeText } = CL;
  const ADMIN = window.ADMIN_CONFIG || {};
  const OWNER = (ADMIN.ownerEmail || '').toLowerCase();
  const HOST = 'voltarc.codelove.in';
  const SITE = HOST.replace(/\./g, '_');
  const EYEBROW = 'Game revenue · VOLTARC';
  const app = $('#app');
  /** Day the Play buttons started reporting their platform. */
  const SINCE = ADMIN.gameTrackingSince || '2026-12-06';
  const P = {
    pg: { name: 'Playgama', color: '#22c55e', dash: 'https://widgets.playgama.com/account/games', games: 'Playgama catalog' },
    gm: { name: 'GameMonetize', color: '#8b5cf6', dash: 'https://gamemonetize.com/account/reportspublisher.php', games: 'GameMonetize games' },
  };
  const usd = (v) => '$' + (Number(v) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: v && v < 1 ? 3 : 2 });
  const per1k = (rev, plays) => (plays ? (rev / plays) * 1000 : 0);
  const dec = (k) => { try { return decodeURIComponent(k); } catch { return k; } };

  // ---------- data ----------
  const dayCache = new Map(); // day -> clk map (or null)
  async function loadDays(start, end) {
    const db = OWN.db(), want = [];
    eachDay(start, end, (d) => { if (!dayCache.has(d)) want.push(d); });
    await Promise.all(want.map((d) => db.collection('d').doc(`${d}_${SITE}`).get().then((s) => dayCache.set(d, s.exists ? (s.data().clk || {}) : null))));
  }
  /** Plays in a range: per day {pg, gm} and per game {slug, src, plays}. */
  function plays(start, end) {
    const daily = {}, games = {};
    let pg = 0, gm = 0;
    eachDay(start, end, (d) => {
      const day = (daily[d] = { pg: 0, gm: 0 });
      const clk = dayCache.get(d);
      if (!clk) return;
      for (const k in clk) {
        const s = dec(k), i = s.lastIndexOf(' :: ');
        if (i < 0) continue;
        const label = s.slice(i + 4).trim();
        const lm = label.match(/^Play · (pg|gm)(?: · (.+))?$/);
        if (!lm) continue;
        const src = lm[1], n = clk[k] || 0;
        day[src] += n;
        if (src === 'gm') gm += n; else pg += n;
        // /game/<slug>/ pages carry the slug in the path; the shared /play/ page puts the title in the label.
        const m = s.slice(0, i).match(/\/game\/([^/]+)/);
        const slug = lm[2] ? lm[2] : m ? m[1] : s.slice(0, i);
        const g = (games[src + ':' + slug] ||= { slug, src, plays: 0, title: Boolean(lm[2]) });
        g.plays += n;
      }
    });
    return { daily, games: Object.values(games), pg, gm };
  }

  let revCache = null; // { 'YYYY-MM-DD': {pg, gm} }
  async function loadRevenue() {
    if (revCache) return revCache;
    const snap = await OWN.db().collection('gr').get();
    revCache = {};
    snap.forEach((d) => { const x = d.data() || {}; revCache[d.id] = { pg: Number(x.pg) || 0, gm: Number(x.gm) || 0 }; });
    return revCache;
  }
  function revenue(start, end) {
    let pg = 0, gm = 0;
    const daily = {};
    eachDay(start, end, (d) => { const r = revCache[d] || { pg: 0, gm: 0 }; daily[d] = r; pg += r.pg; gm += r.gm; });
    return { daily, pg, gm };
  }

  // Catalog size and new games per day, published by VOLTARC's build (scripts/prepare-catalog.mjs).
  const STATS_URL = `https://${HOST}/data/catalog-stats.json`;
  let statsCache = null;
  async function loadStats() {
    if (statsCache) return statsCache;
    try {
      const r = await fetch(`${STATS_URL}?t=${Date.now()}`, { cache: 'no-store' });
      statsCache = r.ok ? await r.json() : { error: `HTTP ${r.status}` };
    } catch (e) { statsCache = { error: e.message }; }
    return statsCache;
  }
  /** New games in a range from the stats history: [{date, s, t, src}] plus counts per platform. Launch day is not "new". */
  function newGames(st, start, end) {
    const list = [];
    let removed = 0;
    for (const e of st.history || []) {
      if (e.date < start || e.date > end || e.launch) continue;
      for (const a of e.added || []) list.push({ date: e.date, s: a.s, t: a.t, src: a.src });
      removed += e.removed || 0;
    }
    return { list, pg: list.filter((x) => x.src === 'pg').length, gm: list.filter((x) => x.src === 'gm').length, removed };
  }

  // ---------- views ----------
  const tile =(label, value, sub = '', cls = '') => `<div class="stat${cls ? ' ' + cls : ''}"><span class="stat-label">${label}</span><span class="stat-value">${value}</span><span class="stat-sub">${sub}</span></div>`;
  const dotName = (src) => `<span class="gm-src"><i style="background:${P[src].color}"></i>${P[src].name}</span>`;
  const sinceNote = (R) => (R.start < SINCE ? `<div class="banner">${icon('info')}<div>Play counts start on <b>${CL.fmtDate(SINCE)}</b>, the day VOLTARC's Play buttons began reporting which platform each game is from. Days before that show 0.</div></div>` : '');

  async function viewOverview(R, alive) {
    const [, , st] = await Promise.all([loadDays(R.prevStart, R.end), loadRevenue(), loadStats()]);
    if (!alive()) return;
    const ng = st.error ? null : newGames(st, R.start, R.end);
    const c = plays(R.start, R.end), p = plays(R.prevStart, R.prevEnd);
    const rc = revenue(R.start, R.end), rp = revenue(R.prevStart, R.prevEnd);
    const totalPlays = c.pg + c.gm, totalRev = rc.pg + rc.gm;
    const k = { pg: per1k(rc.pg, c.pg), gm: per1k(rc.gm, c.gm) };
    const hasRev = totalRev > 0;
    const best = hasRev && c.pg && c.gm ? (k.pg >= k.gm ? 'pg' : 'gm') : null;
    const noRevDays = []; eachDay(R.start, R.end < iso(istToday()) ? R.end : iso(addDays(istToday(), -1)), (d) => { if (d >= SINCE && !revCache[d]) noRevDays.push(d); });

    const head = pageHead(EYEBROW, 'Playgama vs GameMonetize', `${esc(rangeText(R))} · plays from our tracker, revenue typed in from each dashboard`,
      `<a class="btn" href="${CL.link({ src: 'gm', tab: 'entry' })}">${icon('coin')}Enter revenue</a>`);
    const banners = sinceNote(R)
      + (noRevDays.length ? `<div class="banner warn">${icon('alert')}<div><b>${noRevDays.length} day${noRevDays.length === 1 ? '' : 's'} without revenue entered</b> in this range, so the totals below are short. <a href="${CL.link({ src: 'gm', tab: 'entry' })}">Enter revenue →</a></div></div>` : '');

    const cmp = (src) => {
      const share = totalPlays ? Math.round((c[src] / totalPlays) * 100) : 0;
      return `<section class="card gm-card${best === src ? ' gm-best' : ''}" style="--pc:${P[src].color}">
        <div class="card-head"><h2>${dotName(src)}</h2>${best === src ? '<span class="pill good">Earns more per play</span>' : ''}</div>
        <div class="gm-big"><span class="gm-big-v">${hasRev ? usd(k[src]) : '–'}</span><span class="gm-big-l">per 1,000 plays</span></div>
        <dl class="gm-dl">
          <div><dt>Games on VOLTARC</dt><dd>${st.error ? '–' : num(src === 'pg' ? st.playgama : st.gamemonetize)}${!st.error && src === 'gm' && st.gamemonetizeAll ? ` <span class="muted">pages · ${num(st.gamemonetizeAll)} playable</span>` : ''}${ng && ng[src] ? ` <span class="muted">· +${num(ng[src])} new</span>` : ''}</dd></div>
          <div><dt>Plays</dt><dd>${num(c[src])} <span class="muted">· ${share}% of all</span></dd></div>
          <div><dt>Revenue</dt><dd>${usd(rc[src])}</dd></div>
          <div><dt>vs previous period</dt><dd>${deltaHtml(c[src], p[src])}</dd></div>
        </dl>
        <a class="link-btn" href="${P[src].dash}" target="_blank" rel="noopener">${icon('ext')}Open ${P[src].name} dashboard</a>
      </section>`;
    };

    paint(head + banners
      + `<div class="stat-grid">
          ${tile('Game plays', num(totalPlays), deltaHtml(totalPlays, p.pg + p.gm))}
          ${tile('Revenue', usd(totalRev), hasRev ? deltaHtml(totalRev, rp.pg + rp.gm) : 'nothing entered yet')}
          ${tile('Per 1,000 plays', hasRev && totalPlays ? usd(per1k(totalRev, totalPlays)) : '–', 'both platforms together')}
          ${tile('Better platform', best ? P[best].name : '–', best ? `${usd(k[best])} vs ${usd(k[best === 'pg' ? 'gm' : 'pg'])} per 1,000 plays` : 'needs plays and revenue on both', best ? 'good' : '')}
        </div>
        ${st.error
          ? `<div class="banner">${icon('info')}<div>Game counts come from <code>${esc(STATS_URL)}</code>, which is not live yet (${esc(st.error)}). They show up after the next VOLTARC deploy.</div></div>`
          : `<div class="stat-grid">
          ${tile('Games on VOLTARC', num(st.total), `updated ${esc(new Date(st.updated).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))} IST`)}
          ${tile(dotName('pg'), num(st.playgama), ng.pg ? `+${num(ng.pg)} new in this range` : 'no new games in this range', ng.pg ? 'good' : '')}
          ${tile(dotName('gm'), num(st.gamemonetize), `pages${ng.gm ? ` · +${num(ng.gm)} new` : ''}${st.gamemonetizeAll ? ` · ${num(st.gamemonetizeAll)} playable in all` : ''}`, ng.gm ? 'good' : '')}
          ${tile('New games', num(ng.pg + ng.gm), `${ng.removed ? `${num(ng.removed)} removed · ` : ''}<a href="${CL.link({ src: 'gm', tab: 'new' })}">see the list →</a>`)}
        </div>`}
        <div class="grid2">${cmp('pg')}${cmp('gm')}</div>`);

    const pts = [];
    eachDay(R.start, R.end, (d, dt) => {
      const pl = c.daily[d], rv = rc.daily[d];
      pts.push({ iso: d, label: dt.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }), short: dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), pgp: pl.pg, gmp: pl.gm, pgr: rv.pg, gmr: rv.gm });
    });
    const moneyAxis = (v) => usd(v);
    app.append(kpiChart({
      storeKey: 'cl_gm_metric', unit: 'day', pts,
      summary: (x) => `Playgama ${num(x.pgp)} plays · ${usd(x.pgr)}<br>GameMonetize ${num(x.gmp)} plays · ${usd(x.gmr)}`,
      note: 'A play = one click on PLAY NOW on a VOLTARC game page. Revenue is what you entered for that day.',
      metrics: [
        { k: 'pgp', label: 'Playgama plays', value: num(c.pg), delta: deltaHtml(c.pg, p.pg), fmt: num, axis: compact },
        { k: 'gmp', label: 'GameMonetize plays', value: num(c.gm), delta: deltaHtml(c.gm, p.gm), fmt: num, axis: compact },
        { k: 'pgr', label: 'Playgama revenue', value: usd(rc.pg), delta: deltaHtml(rc.pg, rp.pg), fmt: usd, axis: moneyAxis },
        { k: 'gmr', label: 'GameMonetize revenue', value: usd(rc.gm), delta: deltaHtml(rc.gm, rp.gm), fmt: usd, axis: moneyAxis },
      ],
    }));
  }

  async function viewTop(R, alive) {
    await loadDays(R.start, R.end);
    if (!alive()) return;
    const c = plays(R.start, R.end);
    paint(pageHead(EYEBROW, 'Most played games', `${esc(rangeText(R))} · ${num(c.pg + c.gm)} plays on ${num(c.games.length)} games`) + sinceNote(R)
      + '<section class="card"><div class="card-head"><h2>Games</h2></div><div class="tbl"></div></section>');
    table($('.tbl', app), [
      { key: 'slug', label: 'Game', html: (r) => r.title
        ? `<a href="https://${HOST}/more-games/?q=${encodeURIComponent(r.slug)}" target="_blank" rel="noopener">${esc(r.slug)}</a> <span class="muted">· More Games</span>`
        : `<a href="https://${HOST}/game/${encodeURIComponent(r.slug)}/" target="_blank" rel="noopener">${esc(r.slug.replace(/-/g, ' '))}</a>` },
      { key: 'src', label: 'Platform', html: (r) => dotName(r.src) },
      { key: 'plays', label: 'Plays', num: true, fmt: num, bar: true },
    ], c.games, { sort: 'plays', search: 'Search games', pageSize: 50 });
  }

  async function viewNew(R, alive) {
    const st = await loadStats();
    if (!alive()) return;
    if (st.error) {
      paint(pageHead(EYEBROW, 'New games', '') + `<div class="banner">${icon('info')}<div>Game counts come from <code>${esc(STATS_URL)}</code>, which is not live yet (${esc(st.error)}). They show up after the next VOLTARC deploy.</div></div>`);
      return;
    }
    const ng = newGames(st, R.start, R.end);
    const per = {};
    for (const g of ng.list) per[g.date] = (per[g.date] || 0) + 1;
    paint(pageHead(EYEBROW, 'New games', `${esc(rangeText(R))} · ${num(ng.pg)} Playgama + ${num(ng.gm)} GameMonetize added${ng.removed ? ` · ${num(ng.removed)} removed` : ''} · now ${num(st.playgama)} + ${num(st.gamemonetize)} = ${num(st.total)} games`)
      + `<div class="stat-grid">
          ${tile(dotName('pg'), num(st.playgama), ng.pg ? `+${num(ng.pg)} new in this range` : 'no new games in this range', ng.pg ? 'good' : '')}
          ${tile(dotName('gm'), num(st.gamemonetize), `pages${ng.gm ? ` · +${num(ng.gm)} new` : ''}${st.gamemonetizeAll ? ` · ${num(st.gamemonetizeAll)} playable in all` : ''}`, ng.gm ? 'good' : '')}
          ${tile('Removed', num(ng.removed), 'taken out of the catalog upstream')}
        </div>
        <section class="card"><div class="card-head"><h2>Games added per day</h2></div><div class="chart cols-chart"></div><p class="note">Playgama's catalog syncs every day at 16:30 IST. GameMonetize: the top ${num(st.gamemonetize)} games have their own page (fixed limit, grows only when it is raised); all ${num(st.gamemonetizeAll || 0)} are playable on More Games.</p></section>
        <section class="card"><div class="card-head"><h2>Added games</h2></div><div class="tbl"></div></section>`);
    const items = [];
    eachDay(R.start, R.end, (d, dt) => items.push({ label: dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), tip: CL.fmtDate(d), value: per[d] || 0 }));
    CL.columns($('.cols-chart', app), items, (v) => `${num(v)} game${v === 1 ? '' : 's'} added`);
    table($('.tbl', app), [
      { key: 'date', label: 'Added', html: (r) => esc(CL.fmtDate(r.date)) },
      { key: 't', label: 'Game', html: (r) => `<a href="https://${HOST}/game/${encodeURIComponent(r.s)}/" target="_blank" rel="noopener">${esc(r.t)}</a>` },
      { key: 'src', label: 'Platform', html: (r) => dotName(r.src) },
    ], ng.list, { sort: 'date', search: 'Search games', pageSize: 50 });
  }

  async function viewEntry(alive) {
    await loadRevenue();
    if (!alive()) return;
    const today = iso(istToday()), yday = iso(addDays(istToday(), -1));
    const rows = Object.entries(revCache).map(([d, r]) => ({ d, pg: r.pg, gm: r.gm, total: r.pg + r.gm })).sort((a, b) => (a.d < b.d ? 1 : -1));
    paint(pageHead(EYEBROW, 'Enter revenue', 'Neither Playgama nor GameMonetize has a reporting API, so copy each day\'s earnings (USD) from their dashboards here.')
      + `<div class="grid2">
        <section class="card">
          <div class="card-head"><h2>Add or change a day</h2></div>
          <form class="gm-form" novalidate>
            <label>Date<input type="date" name="d" max="${today}" value="${yday}" required></label>
            <label><span class="gm-lab">${dotName('pg')}<span class="muted">USD</span></span><input type="number" name="pg" min="0" step="0.001" inputmode="decimal" placeholder="0.00"></label>
            <label><span class="gm-lab">${dotName('gm')}<span class="muted">USD</span></span><input type="number" name="gm" min="0" step="0.001" inputmode="decimal" placeholder="0.00"></label>
            <div class="gm-form-foot"><button class="btn primary" type="submit">${icon('check')}Save</button><span class="note gm-msg" role="status"></span></div>
          </form>
        </section>
        <section class="card">
          <div class="card-head"><h2>Where to find the numbers</h2><a class="link-btn" href="#/games/portals">Open Partner Portals</a></div>
          <ol class="gm-steps">
            <li><b>Playgama:</b> <a href="${P.pg.dash}" target="_blank" rel="noopener">widgets.playgama.com/account/games ${icon('ext')}</a> (embedded inside <a href="#/games/portals">Partner Portals</a>).</li>
            <li><b>GameMonetize:</b> <a href="${P.gm.dash}" target="_blank" rel="noopener">Publisher → Reports ${icon('ext')}</a> — check that <code>voltarc.codelove.in</code> is Approved under GameMonetize → Websites.</li>
            <li>Leave a box empty to keep what is saved for that platform. Type 0 for a day with no earnings.</li>
          </ol>
        </section>
      </div>
      <section class="card"><div class="card-head"><h2>Saved days</h2><span class="muted">${num(rows.length)}</span></div><div class="tbl"></div></section>`);

    const form = $('.gm-form', app), msg = $('.gm-msg', app);
    const fill = () => { const r = revCache[form.d.value]; form.pg.value = r ? r.pg : ''; form.gm.value = r ? r.gm : ''; };
    form.d.addEventListener('change', fill); fill();
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = form.d.value;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) { form.d.focus(); return; }
      const data = { at: Date.now() };
      for (const s of ['pg', 'gm']) {
        if (form[s].value === '') continue;
        const v = Math.round(Number(form[s].value) * 1000) / 1000;
        if (!(v >= 0 && v < 100000)) { msg.textContent = `${P[s].name}: enter an amount between 0 and 99,999.`; form[s].focus(); return; }
        data[s] = v;
      }
      if (!('pg' in data) && !('gm' in data)) { msg.textContent = 'Type an amount for at least one platform.'; form.pg.focus(); return; }
      msg.textContent = 'Saving…';
      try {
        await OWN.db().collection('gr').doc(d).set(data, { merge: true });
        revCache = null;
        await viewEntry(alive);
        const m = $('.gm-msg', app); if (m) m.textContent = `Saved ${CL.fmtDate(d)}.`;
      } catch (err) { msg.textContent = 'Could not save: ' + err.message; }
    });

    table($('.tbl', app), [
      { key: 'd', label: 'Date', html: (r) => `<button type="button" class="link-btn" data-d="${r.d}">${esc(CL.fmtDate(r.d))}</button>` },
      { key: 'pg', label: 'Playgama', num: true, fmt: usd },
      { key: 'gm', label: 'GameMonetize', num: true, fmt: usd },
      { key: 'total', label: 'Total', num: true, fmt: usd },
    ], rows, { sort: 'd', pageSize: 60 });
    $('.tbl', app).addEventListener('click', (e) => { const b = e.target.closest('[data-d]'); if (!b) return; form.d.value = b.dataset.d; fill(); form.scrollIntoView({ behavior: 'smooth', block: 'center' }); form.pg.focus(); });
  }

  // ---------- Partner & Analysis Portals (#/games/portals) ----------
  const PORTALS_KEY = 'cl_analysis_portals_v2';
  const BLOCKS_IFRAME_RE = /(gamemonetize\.com|widgets\.playgama\.com|playgama\.com|analytics\.google\.com|search\.google\.com|adsense\.google\.com|dash\.cloudflare\.com|admaven\.com|publishers\.adsterra\.com)/i;
  const DEFAULT_PORTALS = [
    { id: 'pg', name: 'Playgama Partner Games', url: P.pg.dash, color: '#22c55e', mode: 'window', links: [['Games Widget', 'https://widgets.playgama.com/account/games'], ['Partner Portal', 'https://playgama.com/partners']] },
    { id: 'gm', name: 'GameMonetize Reports', url: P.gm.dash, color: '#8b5cf6', mode: 'window', links: [['Publisher Reports', 'https://gamemonetize.com/account/reportspublisher.php'], ['My Websites', 'https://gamemonetize.com/account/sites.php'], ['Account Home', 'https://gamemonetize.com/account/']] },
    { id: 'ga', name: 'Google Analytics', url: 'https://analytics.google.com/', color: '#f59e0b', mode: 'window' },
    { id: 'gsc', name: 'Search Console', url: 'https://search.google.com/search-console', color: '#3b82f6', mode: 'window' },
    { id: 'ads', name: 'Google AdSense', url: 'https://www.google.com/adsense/', color: '#ef4444', mode: 'window' },
  ];
  const PORTAL_PRESETS = [
    { name: 'Looker Studio Embed', url: 'https://lookerstudio.google.com/embed/reporting/', color: '#3b82f6', mode: 'embed' },
    { name: 'Playgama Games', url: 'https://widgets.playgama.com/account/games', color: '#22c55e', mode: 'window' },
    { name: 'GameMonetize Reports', url: 'https://gamemonetize.com/account/reportspublisher.php', color: '#8b5cf6', mode: 'window' },
    { name: 'Google Analytics', url: 'https://analytics.google.com/', color: '#f59e0b', mode: 'window' },
    { name: 'Search Console', url: 'https://search.google.com/search-console', color: '#3b82f6', mode: 'window' },
  ];

  function normalizeEmbedUrl(raw) {
    const s = String(raw || '').trim();
    if (!/^https?:\/\//i.test(s)) return '';
    try {
      const u = new URL(s);
      // Convert Looker Studio share links to /embed/reporting/... automatically.
      if (/lookerstudio\.google\.com|datastudio\.google\.com/i.test(u.hostname) && /^\/reporting\//i.test(u.pathname) && !/^\/embed\//i.test(u.pathname)) {
        u.pathname = '/embed' + u.pathname;
      }
      return u.toString();
    } catch {
      return '';
    }
  }

  function detectPortalMode(url, requested) {
    if (requested === 'embed' || requested === 'window') return requested;
    try {
      const u = new URL(url);
      if (BLOCKS_IFRAME_RE.test(u.hostname)) return 'window';
      return 'embed';
    } catch {
      return 'window';
    }
  }

  async function loadPortalsConfig() {
    let localList = null;
    try {
      const parsed = JSON.parse(localStorage.getItem(PORTALS_KEY) || 'null');
      if (Array.isArray(parsed) && parsed.length) localList = parsed;
    } catch { /* ignore */ }
    try {
      const doc = await OWN.db().collection('au').doc('analysis-portals').get();
      if (doc.exists) {
        const list = doc.data()?.users;
        if (Array.isArray(list) && list.length) {
          const normalized = list.map((it) => ({
            ...it,
            mode: it.mode || detectPortalMode(it.url, 'auto'),
          }));
          try { localStorage.setItem(PORTALS_KEY, JSON.stringify(normalized)); } catch { /* ignore */ }
          return normalized;
        }
      }
    } catch { /* fallback to local */ }
    return localList || DEFAULT_PORTALS.map((x) => ({ ...x }));
  }

  async function savePortalsConfig(list) {
    try { localStorage.setItem(PORTALS_KEY, JSON.stringify(list)); } catch { /* ignore */ }
    try {
      await OWN.db().collection('au').doc('analysis-portals').set({ name: 'portals', at: Date.now(), users: list });
    } catch { /* localStorage already updated */ }
  }

  async function viewPortals(alive) {
    const todayD = istToday();
    const tToday = iso(todayD);
    const weekStart = iso(addDays(todayD, -6));
    const [portals, revMap] = await Promise.all([loadPortalsConfig(), loadRevenue(), loadDays(weekStart, tToday)]);
    if (!alive()) return;
    const p7 = plays(weekStart, tToday);
    const p1 = plays(tToday, tToday);
    const r7 = revenue(weekStart, tToday);
    const rToday = revMap[tToday] || { pg: 0, gm: 0 };

    const topGames = p7.games
      .slice()
      .sort((a, b) => b.plays - a.plays)
      .slice(0, 12);

    let activeId = portals[0]?.id || 'pg';
    let compareId = portals[1]?.id || portals[0]?.id || 'pg';
    let mode = 'single'; // 'single' | 'both'
    let editingId = null;
    const forceFrame = {}; // id -> boolean (when user explicitly tests framing a window-mode portal)

    function portalPanelHtml(pt) {
      const effectiveMode = forceFrame[pt.id] ? 'embed' : detectPortalMode(pt.url, pt.mode);
      const isWindow = effectiveMode === 'window';
      const quickLinks = Array.isArray(pt.links) ? pt.links : [];
      const hostHint = (() => { try { return new URL(pt.url).hostname; } catch { return ''; } })();
      const isIframeSensitive = BLOCKS_IFRAME_RE.test(hostHint);

      return `
        <div class="gm-portal-pane">
          <div class="gm-portal-bar">
            <span class="gm-portal-bar-url"><i class="gm-dot" style="background:${esc(pt.color || '#3b82f6')}"></i><b>${esc(pt.name)}</b> <code>${esc(pt.url)}</code></span>
            <div class="gm-portal-bar-acts">
              <button type="button" class="btn sm" data-portal-toggle-frame="${esc(pt.id)}">${forceFrame[pt.id] ? 'Switch to Launcher' : (isWindow ? 'Try Embed Frame' : 'Switch to Launcher')}</button>
              ${!isWindow ? `<button type="button" class="btn sm" data-portal-reload="${esc(pt.id)}">Reload</button>` : ''}
              <button type="button" class="btn sm primary" data-portal-win="${esc(pt.url)}">Open Console Window ${icon('ext')}</button>
            </div>
          </div>
          ${isWindow ? `
            <div class="gm-portal-launch-body">
              <div class="gm-portal-launch-info">
                <div class="gm-portal-launch-badge"><i class="gm-dot" style="background:${esc(pt.color || '#3b82f6')}"></i><span>${isIframeSensitive ? 'Protected Login Console (X-Frame / Cloudflare Guard)' : 'App Window Portal'}</span></div>
                <h3>${esc(pt.name)}</h3>
                <p class="note">${isIframeSensitive
                  ? `${esc(hostHint)} blocks third-party cookies / iframes inside external dashboards. Launch it in a docked App Window so your logged-in Playgama, GameMonetize, or Google session works reliably without "refused to connect" errors.`
                  : 'Open in a dedicated clean dashboard window, or switch this portal to Live Iframe Embed if your URL allows embedding.'}</p>
                <div class="gm-portal-launch-btns">
                  <button type="button" class="btn primary" data-portal-win="${esc(pt.url)}">Launch ${esc(pt.name)} Window ${icon('ext')}</button>
                  <a class="btn" href="${esc(pt.url)}" target="_blank" rel="noopener">Open in New Tab ${icon('ext')}</a>
                  ${quickLinks.map(([lbl, href]) => `<a class="btn" href="${esc(href)}" target="_blank" rel="noopener">${esc(lbl)} ${icon('ext')}</a>`).join('')}
                </div>
              </div>
              <div class="gm-portal-launch-metrics">
                <div class="gm-portal-mini"><span>VOLTARC 7-day plays</span><b>${num(pt.id === 'gm' ? p7.gm : pt.id === 'pg' ? p7.pg : (p7.pg + p7.gm))}</b></div>
                <div class="gm-portal-mini"><span>Today's tracked plays</span><b>${num(pt.id === 'gm' ? p1.gm : pt.id === 'pg' ? p1.pg : (p1.pg + p1.gm))}</b></div>
                <div class="gm-portal-mini"><span>7-day logged revenue</span><b>${usd(pt.id === 'gm' ? r7.gm : pt.id === 'pg' ? r7.pg : (r7.pg + r7.gm))}</b></div>
              </div>
            </div>
          ` : `
            <iframe class="gm-portal-frame" id="frame_${esc(pt.id)}" src="${esc(pt.url)}" title="${esc(pt.name)}" referrerpolicy="no-referrer-when-downgrade" allow="fullscreen; storage-access; clipboard-read; clipboard-write"></iframe>
            <div class="gm-portal-embed-foot">
              <span>Showing live embed for <code>${esc(hostHint || pt.url)}</code>. If the site blocks framing ("refused to connect"), click <b>Open Console Window</b> above.</span>
            </div>
          `}
        </div>`;
    }

    function renderPortalsView(statusMsg = '') {
      const active = portals.find((x) => x.id === activeId) || portals[0];
      const second = portals.find((x) => x.id === compareId) || portals[1] || active;
      const paneList = mode === 'both' && second && second.id !== active.id ? [active, second] : [active];

      paint(`
        ${pageHead(EYEBROW, 'Partner & analysis portals', `All-in-one partner metrics, quick revenue logging, and unified analysis portals (${rangeText(weekStart, tToday)}).`)}

        <div class="grid two gm-portal-stats">
          <section class="card gm-card" style="--pc:${P.pg.color}">
            <div class="card-head">
              <h2><span class="gm-src"><i style="background:${P.pg.color}"></i>Playgama · VOLTARC</span></h2>
              <span class="muted">${num(p1.pg)} plays today</span>
            </div>
            <div class="gm-big"><span class="gm-big-v">${num(p7.pg)}</span><span class="gm-big-l">7-day plays · ${usd(r7.pg)} rev</span></div>
          </section>
          <section class="card gm-card" style="--pc:${P.gm.color}">
            <div class="card-head">
              <h2><span class="gm-src"><i style="background:${P.gm.color}"></i>GameMonetize · VOLTARC</span></h2>
              <span class="muted">${num(p1.gm)} plays today</span>
            </div>
            <div class="gm-big"><span class="gm-big-v">${num(p7.gm)}</span><span class="gm-big-l">7-day plays · ${usd(r7.gm)} rev</span></div>
          </section>
        </div>

        <section class="card gm-portal-manager">
          <div class="card-head">
            <h2>Quick log today's partner revenue (${esc(CL.fmtDate(tToday))})</h2>
            <span class="note gm-rev-inline-msg" role="status"></span>
          </div>
          <form class="gm-portal-form" id="portalRevForm">
            <label>
              <span>Playgama Today ($)</span>
              <input type="number" step="0.001" min="0" name="pg" value="${rToday.pg || ''}" placeholder="0.00">
            </label>
            <label>
              <span>GameMonetize Today ($)</span>
              <input type="number" step="0.001" min="0" name="gm" value="${rToday.gm || ''}" placeholder="0.00">
            </label>
            <div class="gm-portal-form-btns">
              <button type="submit" class="btn primary">${icon('check')}Save Today's Numbers</button>
              <a class="btn" href="#/games/entry">Full Revenue Log</a>
            </div>
          </form>
        </section>

        <section class="card gm-portal-stage">
          <div class="card-head">
            <div class="gm-portal-tabs" role="tablist">
              ${portals.map((pt) => `
                <button type="button" class="chip${pt.id === active.id ? ' active' : ''}" data-portal-select="${esc(pt.id)}">
                  <i class="gm-dot" style="background:${esc(pt.color || '#3b82f6')}"></i>
                  ${esc(pt.name)}
                </button>`).join('')}
            </div>
            <div class="gm-portal-ext-links">
              <button type="button" class="btn sm${mode === 'both' ? ' primary' : ''}" id="portalModeBtn" ${portals.length < 2 ? 'disabled' : ''}>${mode === 'both' ? 'Single View' : 'Side by Side'}</button>
              <button type="button" class="btn sm" id="portalEditBtn">Edit URL</button>
              ${portals.length > 1 ? '<button type="button" class="btn sm" id="portalDelBtn">Remove</button>' : ''}
              <a class="link-btn" href="https://${HOST}/ads.txt" target="_blank" rel="noopener">ads.txt ${icon('ext')}</a>
            </div>
          </div>

          <div class="gm-portal-frames" data-mode="${mode === 'both' && paneList.length > 1 ? 'both' : 'single'}">
            ${paneList.map(portalPanelHtml).join('')}
          </div>
        </section>

        <section class="card gm-portal-manager">
          <div class="card-head">
            <h2>${editingId ? 'Edit analysis / embed URL' : 'Set embed / analysis portal URL'}</h2>
            ${statusMsg ? `<span class="note gm-portal-status">${esc(statusMsg)}</span>` : '<span class="muted">Add Looker Studio embeds or custom analysis links</span>'}
          </div>
          <div class="gm-portal-presets">
            <span class="note">Quick add:</span>
            ${PORTAL_PRESETS.map((pr, idx) => `<button type="button" class="chip" data-preset="${idx}">+ ${esc(pr.name)}</button>`).join('')}
          </div>
          <form class="gm-portal-form" id="portalForm">
            <label>
              <span>Portal Name</span>
              <input type="text" name="name" maxlength="50" required placeholder="e.g. Looker Studio SEO / GA4 / Custom">
            </label>
            <label class="grow">
              <span>Embed / Dashboard URL (https://...)</span>
              <input type="url" name="url" maxlength="500" required placeholder="https://lookerstudio.google.com/embed/reporting/...">
            </label>
            <label>
              <span>Open Mode</span>
              <select name="mode">
                <option value="auto">Smart Auto</option>
                <option value="embed">Live Iframe Embed</option>
                <option value="window">App Window Launcher</option>
              </select>
            </label>
            <label>
              <span>Color</span>
              <select name="color">
                <option value="#22c55e">Green</option>
                <option value="#8b5cf6">Purple</option>
                <option value="#3b82f6">Blue</option>
                <option value="#f59e0b">Amber</option>
                <option value="#ef4444">Red</option>
              </select>
            </label>
            <div class="gm-portal-form-btns">
              <button type="submit" class="btn primary">${icon('check')}${editingId ? 'Update Portal' : 'Add Portal'}</button>
              ${editingId ? '<button type="button" class="btn" id="portalCancelEdit">Cancel</button>' : ''}
            </div>
          </form>
        </section>

        <section class="card">
          <div class="card-head"><h2>Top played games on VOLTARC (7 days)</h2><a class="link-btn" href="#/games/top">All games →</a></div>
          ${topGames.length ? '<div class="tbl gm-portal-top"></div>' : '<div class="empty">No game plays tracked in the last 7 days yet.</div>'}
        </section>`);

      if (topGames.length) {
        table($('.gm-portal-top', app), [
          { key: 'slug', label: 'Game', html: (r) => `<a href="https://${HOST}/game/${esc(r.slug)}/" target="_blank" rel="noopener">${esc(r.slug)}</a>` },
          { key: 'src', label: 'Platform', html: (r) => `<span class="gm-src"><i style="background:${P[r.src]?.color || '#888'}"></i>${esc(P[r.src]?.name || r.src)}</span>` },
          { key: 'plays', label: 'Plays', num: true, fmt: num },
        ], topGames, { sort: 'plays', pageSize: 12 });
      }

      const revForm = $('#portalRevForm', app);
      revForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const msg = $('.gm-rev-inline-msg', app);
        const payload = { at: Date.now() };
        for (const k of ['pg', 'gm']) {
          if (revForm[k].value === '') continue;
          const v = Math.round(Number(revForm[k].value) * 1000) / 1000;
          if (!(v >= 0 && v < 100000)) { msg.textContent = 'Enter a valid amount (0 - 99,999).'; return; }
          payload[k] = v;
        }
        msg.textContent = 'Saving…';
        try {
          await OWN.db().collection('gr').doc(tToday).set(payload, { merge: true });
          revCache = null;
          msg.textContent = 'Saved today’s earnings!';
        } catch (err) {
          msg.textContent = 'Save failed: ' + err.message;
        }
      });

      const form = $('#portalForm', app);
      const editItem = editingId ? portals.find((x) => x.id === editingId) : null;
      if (editItem) {
        form.name.value = editItem.name;
        form.url.value = editItem.url;
        form.mode.value = editItem.mode || 'auto';
        form.color.value = editItem.color || '#3b82f6';
        form.mode.dispatchEvent(new Event('change'));
        form.color.dispatchEvent(new Event('change'));
      }

      $$('[data-preset]', app).forEach((b) => {
        b.addEventListener('click', () => {
          const pr = PORTAL_PRESETS[Number(b.dataset.preset)];
          if (!pr || !form) return;
          form.name.value = pr.name;
          form.url.value = pr.url;
          form.mode.value = pr.mode;
          form.color.value = pr.color;
          form.mode.dispatchEvent(new Event('change'));
          form.color.dispatchEvent(new Event('change'));
          form.url.focus();
        });
      });

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = form.name.value.trim().slice(0, 50);
        const url = normalizeEmbedUrl(form.url.value);
        const chosenMode = detectPortalMode(url, form.mode.value);
        const color = form.color.value || '#3b82f6';
        if (!name || !url) {
          renderPortalsView('Enter a valid portal name and https:// URL.');
          return;
        }
        if (editingId) {
          const idx = portals.findIndex((x) => x.id === editingId);
          if (idx >= 0) portals[idx] = { ...portals[idx], name, url, color, mode: chosenMode };
          activeId = editingId;
          editingId = null;
        } else {
          const id = 'p_' + Date.now().toString(36);
          portals.push({ id, name, url, color, mode: chosenMode });
          activeId = id;
        }
        await savePortalsConfig(portals);
        if (!alive()) return;
        renderPortalsView('Saved portal URL.');
      });

      $('#portalCancelEdit', app)?.addEventListener('click', () => { editingId = null; renderPortalsView(); });

      $$('[data-portal-select]', app).forEach((b) => {
        b.addEventListener('click', () => {
          const next = b.dataset.portalSelect;
          if (mode === 'both' && next !== activeId) compareId = activeId;
          activeId = next;
          editingId = null;
          renderPortalsView();
        });
      });

      $('#portalModeBtn', app)?.addEventListener('click', () => {
        mode = mode === 'both' ? 'single' : 'both';
        if (mode === 'both' && compareId === activeId) {
          const alt = portals.find((x) => x.id !== activeId);
          if (alt) compareId = alt.id;
        }
        renderPortalsView();
      });

      $('#portalEditBtn', app)?.addEventListener('click', () => {
        editingId = active.id;
        renderPortalsView();
        $('#portalForm', app)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });

      $('#portalDelBtn', app)?.addEventListener('click', async () => {
        if (portals.length <= 1) return;
        const idx = portals.findIndex((x) => x.id === active.id);
        if (idx >= 0) portals.splice(idx, 1);
        activeId = portals[0].id;
        editingId = null;
        await savePortalsConfig(portals);
        if (!alive()) return;
        renderPortalsView('Removed portal.');
      });

      $$('[data-portal-toggle-frame]', app).forEach((b) => {
        b.addEventListener('click', () => {
          const pid = b.dataset.portalToggleFrame;
          forceFrame[pid] = !forceFrame[pid];
          renderPortalsView();
        });
      });

      $$('[data-portal-reload]', app).forEach((b) => {
        b.addEventListener('click', () => {
          const fr = $(`#frame_${CSS.escape(b.dataset.portalReload)}`, app);
          if (fr) fr.src = fr.src;
        });
      });

      $$('[data-portal-win]', app).forEach((b) => {
        b.addEventListener('click', () => {
          window.open(b.dataset.portalWin, 'cl_portal_win', 'width=1320,height=860,noopener,noreferrer');
        });
      });
    }

    renderPortalsView();
  }

  // ---------- Game Ratings, Likes & Public Comments (#/games/reviews) ----------
  async function viewReviews(alive) {
    const snap = await OWN.db().collection('community').where('site', '==', HOST).where('hidden', '==', false).get();
    if (!alive()) return;
    const docs = [];
    snap.forEach((doc) => {
      const d = doc.data() || {};
      const topic = String(d.topic || '');
      const sm = topic.match(/^★([1-5])(?:\s*·\s*(.*))?$/);
      const ms = d.createdAt && typeof d.createdAt.toMillis === 'function' ? d.createdAt.toMillis() : 0;
      docs.push({
        id: doc.id,
        name: String(d.name || 'Player'),
        category: String(d.category || 'feedback'),
        topic,
        rating: sm ? Number(sm[1]) : 0,
        gameTitle: sm && sm[2] ? sm[2] : (d.page || 'General'),
        page: String(d.page || ''),
        message: String(d.message || ''),
        votes: Number(d.votes || 0),
        replyCount: Number(d.replyCount || 0) + (d.reply ? 1 : 0),
        status: String(d.status || 'open'),
        createdMs: ms,
      });
    });
    docs.sort((a, b) => b.createdMs - a.createdMs);

    const ratedDocs = docs.filter((x) => x.rating >= 1);
    const avgStar = ratedDocs.length ? (ratedDocs.reduce((s, x) => s + x.rating, 0) / ratedDocs.length) : 0;
    const totalLikes = docs.reduce((s, x) => s + x.votes + (x.rating >= 4 ? 1 : 0), 0);
    const openCount = docs.filter((x) => x.status === 'open' && x.replyCount === 0).length;

    const byGame = new Map();
    for (const d of docs) {
      const key = d.page || '(General VOLTARC)';
      let g = byGame.get(key);
      if (!g) {
        g = { page: key, title: d.gameTitle, ratings: 0, stars: 0, comments: 0, likes: 0, replies: 0, lastMs: 0 };
        byGame.set(key, g);
      }
      g.comments++;
      g.likes += d.votes + (d.rating >= 4 ? 1 : 0);
      g.replies += d.replyCount;
      if (d.rating >= 1) { g.ratings++; g.stars += d.rating; }
      if (d.createdMs > g.lastMs) g.lastMs = d.createdMs;
    }
    const gameRows = Array.from(byGame.values()).map((g) => ({
      ...g,
      avg: g.ratings ? g.stars / g.ratings : 0,
    }));

    paint(`
      ${pageHead(EYEBROW, 'Ratings, likes & comments', 'Every 1–5★ game rating, like, player comment, and public reply posted on voltarc.codelove.in.')}
      <div class="ph-actions gm-rev-bar">
        <a class="btn primary" href="${CL.link({ src: 'comm', tab: 'overview', site: HOST })}">${icon('chat')}Reply &amp; Moderate in Community</a>
        <a class="btn" href="https://${HOST}/" target="_blank" rel="noopener">Open VOLTARC ${icon('ext')}</a>
      </div>
      <div class="stat-row">
        <div class="stat"><div class="stat-label">Average rating</div><div class="stat-value">${ratedDocs.length ? `★ ${avgStar.toFixed(1)}` : '—'}</div><div class="stat-sub">${num(ratedDocs.length)} star ratings</div></div>
        <div class="stat"><div class="stat-label">Total likes</div><div class="stat-value">${num(totalLikes)}</div><div class="stat-sub">Game &amp; helpful likes</div></div>
        <div class="stat"><div class="stat-label">Comments</div><div class="stat-value">${num(docs.length)}</div><div class="stat-sub">${num(openCount)} awaiting author reply</div></div>
        <div class="stat"><div class="stat-label">Games reviewed</div><div class="stat-value">${num(gameRows.length)}</div><div class="stat-sub">Unique game pages</div></div>
      </div>
      <section class="card">
        <div class="card-head"><h2>Games by ratings &amp; activity</h2><span class="muted">${num(gameRows.length)}</span></div>
        ${gameRows.length ? '<div class="tbl gm-rev-games"></div>' : '<div class="empty">No game ratings or comments yet. Post the first one on any voltarc.codelove.in game page!</div>'}
      </section>
      <section class="card">
        <div class="card-head"><h2>Latest comments &amp; ratings</h2><a class="link-btn" href="${CL.link({ src: 'comm', tab: 'overview', site: HOST })}">Reply as Author →</a></div>
        ${docs.length ? '<div class="tbl gm-rev-recent"></div>' : '<div class="empty">No comments recorded yet.</div>'}
      </section>`);

    if (gameRows.length) {
      table($('.gm-rev-games', app), [
        { key: 'title', label: 'Game', html: (r) => r.page.startsWith('/') ? `<a href="https://${HOST}${esc(r.page)}#game-reviews" target="_blank" rel="noopener">${esc(r.title)} ${icon('ext')}</a><div class="note"><code>${esc(r.page)}</code></div>` : esc(r.title) },
        { key: 'avg', label: 'Avg ★', num: true, fmt: (v) => v ? `★ ${v.toFixed(1)}` : '—' },
        { key: 'ratings', label: 'Ratings', num: true, fmt: num },
        { key: 'likes', label: 'Likes ♥', num: true, fmt: num },
        { key: 'comments', label: 'Comments', num: true, fmt: num },
        { key: 'replies', label: 'Replies', num: true, fmt: num },
      ], gameRows, { sort: 'comments', pageSize: 25 });
    }
    if (docs.length) {
      table($('.gm-rev-recent', app), [
        { key: 'gameTitle', label: 'Game', html: (r) => r.page.startsWith('/') ? `<a href="https://${HOST}${esc(r.page)}#game-reviews" target="_blank" rel="noopener">${esc(r.gameTitle)}</a>` : esc(r.gameTitle) },
        { key: 'name', label: 'Player', fmt: esc },
        { key: 'rating', label: 'Rating', num: true, fmt: (v) => v ? '★'.repeat(v) : '—' },
        { key: 'message', label: 'Comment', html: (r) => `<span>${esc(r.message.slice(0, 140))}${r.message.length > 140 ? '…' : ''}</span>` },
        { key: 'votes', label: 'Likes', num: true, fmt: num },
        { key: 'replyCount', label: 'Replies', num: true, fmt: num },
        { key: 'id', label: 'Action', html: (r) => `<a class="btn sm" href="${CL.link({ src: 'comm', tab: 'overview', site: HOST })}">Reply</a>` },
      ], docs, { sort: 'createdMs', pageSize: 30 });
    }
  }

  // ---------- route ----------
  async function route({ R, alive, tab }) {
    OWN.init();
    if (!OWN.db()) { paint(`<div class="error">${icon('alert')}<div>Firebase config missing in config.js.</div></div>`, false); return; }
    const user = await OWN.authReady();
    if (!alive()) return;
    if (!user) return OWN.viewSignIn();
    if (OWNER && String(user.email || '').toLowerCase() !== OWNER) return OWN.viewSignIn(`${user.email} is not allowed. Sign out (top right) and use ${ADMIN.ownerEmail}.`);
    loading('Loading game revenue…');
    try {
      if (tab === 'entry') await viewEntry(alive);
      else if (tab === 'top') await viewTop(R, alive);
      else if (tab === 'new') await viewNew(R, alive);
      else if (tab === 'reviews') await viewReviews(alive);
      else if (tab === 'portals') await viewPortals(alive);
      else await viewOverview(R, alive);
    } catch (e) {
      if (!alive()) return;
      const denied = /permission|denied/i.test(e.message);
      paint(`<div class="error">${icon('alert')}<div><b>Couldn't load game revenue.</b><br>${esc(e.message)}${denied ? '<div class="note">The database rules for <code>gr/</code> may not be deployed yet: run <code>firebase deploy --only firestore:rules</code> in admin-codelove.</div>' : ''}</div></div><button class="btn" id="retry">Try again</button>`, false);
      $('#retry').onclick = () => window.dispatchEvent(new HashChangeEvent('hashchange'));
    }
  }

  window.GAMES = { route, clear: () => { dayCache.clear(); revCache = null; statsCache = null; }, stop: () => {} };
})();
