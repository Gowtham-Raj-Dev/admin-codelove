/* Game revenue section (#/games, #/games/top, #/games/entry): VOLTARC (voltarc.codelove.in) plays and earnings,
 * Playgama vs GameMonetize side by side.
 *
 * Plays come from our own tracker: VOLTARC's Play button has data-cl="Play · pg" (Playgama game) or "Play · gm"
 * (GameMonetize game), so each play lands in the day doc's clk map as "/game/<slug>/ :: Play · gm".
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
    pg: { name: 'Playgama', color: '#22c55e', dash: 'https://playgama.com/partners', games: 'Playgama catalog' },
    gm: { name: 'GameMonetize', color: '#8b5cf6', dash: 'https://gamemonetize.com/account/', games: 'GameMonetize games' },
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
        if (!/^Play · (pg|gm)$/.test(label)) continue;
        const src = label.endsWith('gm') ? 'gm' : 'pg', n = clk[k] || 0;
        day[src] += n;
        if (src === 'gm') gm += n; else pg += n;
        const m = s.slice(0, i).match(/\/game\/([^/]+)/);
        const slug = m ? m[1] : s.slice(0, i);
        const g = (games[src + ':' + slug] ||= { slug, src, plays: 0 });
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

  // ---------- views ----------
  const tile = (label, value, sub = '', cls = '') => `<div class="stat${cls ? ' ' + cls : ''}"><span class="stat-label">${label}</span><span class="stat-value">${value}</span><span class="stat-sub">${sub}</span></div>`;
  const dotName = (src) => `<span class="gm-src"><i style="background:${P[src].color}"></i>${P[src].name}</span>`;
  const sinceNote = (R) => (R.start < SINCE ? `<div class="banner">${icon('info')}<div>Play counts start on <b>${CL.fmtDate(SINCE)}</b>, the day VOLTARC's Play buttons began reporting which platform each game is from. Days before that show 0.</div></div>` : '');

  async function viewOverview(R, alive) {
    await Promise.all([loadDays(R.prevStart, R.end), loadRevenue()]);
    if (!alive()) return;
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
      { key: 'slug', label: 'Game', html: (r) => `<a href="https://${HOST}/game/${encodeURIComponent(r.slug)}/" target="_blank" rel="noopener">${esc(r.slug.replace(/-/g, ' '))}</a>` },
      { key: 'src', label: 'Platform', html: (r) => dotName(r.src) },
      { key: 'plays', label: 'Plays', num: true, fmt: num, bar: true },
    ], c.games, { sort: 'plays', search: 'Search games', pageSize: 50 });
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
          <div class="card-head"><h2>Where to find the numbers</h2></div>
          <ol class="gm-steps">
            <li><b>Playgama:</b> partner dashboard → statistics / earnings for the day. <a href="${P.pg.dash}" target="_blank" rel="noopener">Open ${icon('ext')}</a></li>
            <li><b>GameMonetize:</b> Publisher → <b>Reports</b> → that day's revenue for voltarc.codelove.in. <a href="${P.gm.dash}" target="_blank" rel="noopener">Open ${icon('ext')}</a></li>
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
      else await viewOverview(R, alive);
    } catch (e) {
      if (!alive()) return;
      const denied = /permission|denied/i.test(e.message);
      paint(`<div class="error">${icon('alert')}<div><b>Couldn't load game revenue.</b><br>${esc(e.message)}${denied ? '<div class="note">The database rules for <code>gr/</code> may not be deployed yet: run <code>firebase deploy --only firestore:rules</code> in admin-codelove.</div>' : ''}</div></div><button class="btn" id="retry">Try again</button>`, false);
      $('#retry').onclick = () => window.dispatchEvent(new HashChangeEvent('hashchange'));
    }
  }

  window.GAMES = { route, clear: () => { dayCache.clear(); revCache = null; }, stop: () => {} };
})();
