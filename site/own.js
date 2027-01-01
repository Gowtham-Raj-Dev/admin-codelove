/* CodeLove Analytics section: our own tracker data (t.js) from Cloud Firestore.
 * Collection d, one document per site per IST day: d/{YYYY-MM-DD}_{host_with_underscores}
 *   t: {v,u,n,s,sec,c}  p: {pageKey: {v,u,sec,c,ti}}  h/r/dev/tz/br/clk: {key: count}  live: {vid: {p, t}}
 * Every number shown here is read from those documents — nothing is sampled or made up. */
(() => {
  'use strict';
  const { $, $$, store, num, compact, dur, durAxis, esc, div, iso, parseIso, addDays, istToday, fmtDate, rangeText, eachDay, kpiChart, columns, sparkline, deltaHtml, table, barList, favicon, icon, pageHead, loading, paint, el } = CL;
  const hideBots = () => store.get('cl_own_hide_bots') !== '0';
  const ADMIN = window.ADMIN_CONFIG || {};
  const CFG = ADMIN.firebase || {};
  const OWNER = ADMIN.ownerEmail || '';
  const SINCE = ADMIN.trackingSince || '';
  const app = $('#app');
  const LIVE_WINDOW = 90e3; // tracker heartbeat is 60 s

  let db = null, auth = null, user = null, authReady = false;
  const onAuthChange = [];
  function init() {
    if (db || !window.firebase || !CFG.apiKey) return;
    firebase.initializeApp(CFG);
    auth = firebase.auth();
    // stay signed in across reloads and browser restarts (the default in browsers, set explicitly)
    try { const P = firebase.auth.Auth && firebase.auth.Auth.Persistence; if (P) auth.setPersistence(P.LOCAL).catch(() => {}); } catch { /* ignore */ }
    db = firebase.firestore();
    auth.onAuthStateChanged((u) => { user = u; authReady = true; onAuthChange.slice().forEach((f) => f(u)); if (u) watchLive(); else unwatchLive(); });
  }
  const now = () => Date.now();
  const docId = () => firebase.firestore.FieldPath.documentId();

  // ---------- data ----------
  const cache = new Map();
  function getDays(start, end) {
    const k = start + '|' + end;
    if (!cache.has(k)) {
      cache.set(k, db.collection('d').where(docId(), '>=', start).where(docId(), '<=', end + '_').get().then((snap) => {
        const raw = {};
        snap.forEach((doc) => {
          const i = doc.id.indexOf('_');
          const day = doc.id.slice(0, i), site = doc.id.slice(i + 1);
          (raw[day] ||= {})[site] = doc.data();
        });
        return raw;
      }).catch((e) => { cache.delete(k); throw e; }));
    }
    return cache.get(k);
  }
  const hostOf = (site) => site.replace(/_/g, '.');
  const siteOf = (host) => host.replace(/\./g, '_');
  const dec = (k) => { try { return decodeURIComponent(k); } catch { return k; } };
  const T0 = () => ({ v: 0, u: 0, n: 0, s: 0, sec: 0, c: 0 });
  function addT(a, t) { if (t) for (const k in a) a[k] += t[k] || 0; }
  function addMap(a, m) { if (m) for (const k in m) a[k] = (a[k] || 0) + (m[k] || 0); }

  // A day document without its crawler visits (bots.js), unless the admin chose "Show raw".
  const shown = (d) => (hideBots() ? BOTS.clean(d).doc : d) || {};

  // Aggregate a date range into per-site stats (+ previous period totals).
  async function load(R, onlySite) {
    const raw = await getDays(R.prevStart, R.end);
    const sites = {};
    const get = (site) => (sites[site] ||= { site, host: hostOf(site), cur: T0(), prev: T0(), daily: {}, pages: {}, h: {}, r: {}, dev: {}, tz: {}, clk: {}, br: {}, q: {}, sq: {}, en: {}, fq: {}, botDays: [] });
    // Every listed site gets a card, even with no data yet.
    if (onlySite) get(onlySite); else (ADMIN.sites || []).forEach((h) => get(siteOf(h)));
    for (const day in raw) {
      const inCur = day >= R.start && day <= R.end;
      for (const site in raw[day]) {
        // All-sites views: only *.codelove.in (localhost = test data, only on its own page).
        if (onlySite ? site !== onlySite : !/(^|_)codelove_in$/.test(site)) continue;
        const S = get(site), d = shown(raw[day][site]);
        if (inCur) {
          const { u, v, sec, c, whole } = BOTS.clean(raw[day][site]);
          if (u) S.botDays.push({ day, site, host: hostOf(site), u, v, sec, c, whole });
        }
        if (!d.t) continue;
        if (!inCur) { addT(S.prev, d.t); continue; }
        addT(S.cur, d.t);
        S.daily[day] = { ...T0(), ...(d.t || {}) };
        for (const pk in d.p || {}) {
          const src = d.p[pk] || {}, p = (S.pages[pk] ||= { v: 0, u: 0, sec: 0, c: 0, ti: '' });
          p.v += src.v || 0; p.u += src.u || 0; p.sec += src.sec || 0; p.c += src.c || 0;
          if (src.ti) p.ti = src.ti;
        }
        for (const g of ['h', 'r', 'dev', 'tz', 'clk', 'br', 'q', 'sq', 'en', 'fq']) addMap(S[g], d[g]);
      }
    }
    return Object.values(sites);
  }
  // Days before the tracker existed are "no data", not "zero visitors" — leave them off the chart.
  const chartStart = (R) => (SINCE && R.start < SINCE && R.end >= SINCE ? SINCE : R.start);
  function series(R, sites) {
    const pts = [];
    eachDay(chartStart(R), R.end, (day, d) => {
      const t = T0();
      for (const s of sites) addT(t, s.daily[day]);
      pts.push({
        iso: day,
        label: d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }),
        short: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
        u: t.u, n: t.n, s: t.s, v: t.v, sec: t.sec, avg: div(t.sec, t.u), c: t.c,
      });
    });
    return pts;
  }
  const sumT = (sites, which) => { const t = T0(); sites.forEach((s) => addT(t, s[which])); return t; };
  const sumG = (sites, g) => { const m = {}; sites.forEach((s) => addMap(m, s[g])); return m; };
  const top = (m, n = 10, map = (k) => ({ name: dec(k) })) => Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => ({ ...map(k), value: v }));
  function pageRows(sites) {
    const rows = [];
    for (const s of sites) for (const pk in s.pages) {
      const p = s.pages[pk];
      if (!p.v && !p.sec) continue;
      rows.push({ host: s.host, site: s.site, path: dec(pk), title: p.ti || '', views: p.v, users: p.u, time: p.sec, clicks: p.c, perUser: div(p.sec, p.u), perView: div(p.sec, p.v) });
    }
    return rows;
  }

  // ---------- live: listen to today's documents (live.{vid} = {p, t}) ----------
  let liveUnsub = null, liveDayKey = '', liveData = {}, liveTitles = {};
  const liveListeners = new Set();
  function watchLive() {
    const today = iso(istToday());
    if (liveUnsub && liveDayKey === today) return;
    if (liveUnsub) liveUnsub();
    liveDayKey = today;
    liveUnsub = db.collection('d').where(docId(), '>=', today).where(docId(), '<=', today + '_').onSnapshot((snap) => {
      liveData = {}; liveTitles = {};
      snap.forEach((doc) => {
        const site = doc.id.slice(doc.id.indexOf('_') + 1), d = doc.data();
        liveData[site] = d.live || {};
        liveTitles[site] = {};
        for (const pk in d.p || {}) if (d.p[pk] && d.p[pk].ti) liveTitles[site][pk] = d.p[pk].ti;
      });
      liveListeners.forEach((f) => f()); updateBadge();
    }, () => {});
  }
  function unwatchLive() { if (liveUnsub) liveUnsub(); liveUnsub = null; liveData = {}; updateBadge(); }
  const ms = (t) => (t && typeof t.toMillis === 'function' ? t.toMillis() : Number(t) || 0);
  function liveNow() {
    const cut = now() - LIVE_WINDOW, out = [];
    for (const site in liveData) {
      if (!/(^|_)codelove_in$/.test(site)) continue;
      for (const vid in liveData[site]) { const e = liveData[site][vid]; if (e && ms(e.t) > cut) out.push({ site, host: hostOf(site), path: e.p || '/', vid }); }
    }
    return out;
  }
  const pulse = (n) => `<span class="pulse${n ? '' : ' idle'}"></span>`;
  function updateBadge() {
    const n = user ? liveNow().length : 0;
    const b = $('#liveBadge');
    if (b) { b.hidden = !user; b.innerHTML = `${pulse(n)}${num(n)} live`; }
    document.querySelectorAll('[data-live-count]').forEach((c) => { c.hidden = !user || !n; c.textContent = num(n); });
    document.querySelectorAll('.chip-live[data-site]').forEach((h) => {
      const s = h.dataset.site, c = s ? liveNow().filter((x) => x.site === s).length : n;
      h.innerHTML = `${pulse(c)}<b>${num(c)}</b> on site now`;
    });
  }
  setInterval(() => { if (user) watchLive(); updateBadge(); liveListeners.forEach((f) => f()); }, 10e3);
  // Visitors whose tab closed without the final "bye" stay in live.{vid}; the owner removes them after 30 min.
  function cleanupLive() {
    const cut = now() - 30 * 60e3;
    for (const site in liveData) {
      const upd = {};
      for (const vid in liveData[site]) if (!liveData[site][vid] || ms(liveData[site][vid].t) < cut) upd['live.' + vid] = firebase.firestore.FieldValue.delete();
      if (Object.keys(upd).length) db.collection('d').doc(liveDayKey + '_' + site).update(upd).catch(() => {});
    }
  }

  // ---------- building blocks ----------
  const EYEBROW = 'CodeLove Analytics';
  const liveChip = (n, site = '') => `<a class="chip-live" data-site="${esc(site)}" href="${CL.link({ src: 'own', tab: 'live', site: site ? hostOf(site) : null })}">${pulse(n)}<b>${num(n)}</b> on site now</a>`;
  const siteHref = (host) => CL.link({ src: 'own', tab: 'overview', site: host });
  const siteLink = (host) => `<a href="${siteHref(host)}">${esc(host)}</a>`;
  const SNIPPET = '<script defer src="https://admin.codelove.in/t.js"></script>';
  const summary = (p) => `${num(p.u)} visitors · ${num(p.s)} visits · ${num(p.v)} views · ${dur(p.sec)} · ${num(p.c)} clicks`;
  function rangeSub(R, extra = '') {
    let s = rangeText(R) + extra;
    if (SINCE && R.start < SINCE) s += ` · tracking started ${fmtDate(SINCE)}`;
    return s;
  }

  function metricChart(R, c, p, pts) {
    const none = SINCE && R.prevEnd < SINCE ? 'no earlier data' : '';
    const d = (a, b) => deltaHtml(a, b, { none });
    return kpiChart({
      storeKey: 'cl_own_metric2', summary, unit: 'day', pts,
      metrics: [
        { k: 'u', label: 'Visitors', value: num(c.u), delta: d(c.u, p.u), fmt: num, axis: compact },
        { k: 'n', label: 'New visitors', value: num(c.n), delta: d(c.n, p.n), fmt: num, axis: compact },
        { k: 's', label: 'Visits', value: num(c.s), delta: d(c.s, p.s), fmt: num, axis: compact },
        { k: 'v', label: 'Page views', value: num(c.v), delta: d(c.v, p.v), fmt: num, axis: compact },
        { k: 'sec', label: 'Time spent', value: dur(c.sec), delta: d(c.sec, p.sec), fmt: dur, axis: durAxis },
        { k: 'avg', label: 'Avg time / visitor', value: dur(div(c.sec, c.u)), delta: d(div(c.sec, c.u), div(p.sec, p.u)), fmt: dur, axis: durAxis },
        { k: 'c', label: 'Clicks', value: num(c.c), delta: d(c.c, p.c), fmt: num, axis: compact },
      ],
    });
  }
  function hoursCard(sites, title = 'Busy hours · IST · page views') {
    const h = sumG(sites, 'h');
    const items = Array.from({ length: 24 }, (_, i) => { const k = String(i).padStart(2, '0'); return { label: k, tip: `${k}:00 – ${k}:59 IST`, value: h[k] || 0 }; });
    const card = el('section', 'card', `<div class="card-head"><h2>${esc(title)}</h2></div><div class="chart cols"></div>`);
    columns($('.chart', card), items, (v) => num(v) + ' views');
    return card;
  }
  function clickItems(m, n = 10, withPage = true) {
    // "ad …" keys are the Pop counter (Ads → AdMaven), not clicks
    return top(Object.fromEntries(Object.entries(m || {}).filter(([k]) => !k.startsWith('ad%20'))), n, (k) => {
      const s = dec(k), i = s.indexOf(' :: ');
      const page = i >= 0 ? s.slice(0, i) : '', label = i >= 0 ? s.slice(i + 4) : s;
      return { name: s, html: `${esc(label)}${withPage && page ? `<span class="note">on ${esc(page)}</span>` : ''}` };
    });
  }
  const tzName = (k) => dec(k).replace(/_/g, ' ');
  function pageCols(withHost) {
    const cols = [];
    if (withHost) cols.push({ key: 'host', label: 'Site', html: (r) => `<span class="site-cell">${favicon(r.host)}${siteLink(r.host)}</span>` });
    cols.push(
      { key: 'path', label: 'Page', cls: 'path', html: (r) => `<a href="https://${esc(r.host)}${esc(r.path)}" target="_blank" rel="noopener" title="${esc(r.path)}">${esc(r.path)}</a>${r.title ? `<span class="title" title="${esc(r.title)}">${esc(r.title)}</span>` : ''}` },
      { key: 'views', label: 'Views', num: true, fmt: num, bar: true },
      { key: 'users', label: 'Visitors', num: true, fmt: num },
      { key: 'time', label: 'Total time', num: true, fmt: dur, bar: true },
      { key: 'perUser', label: 'Avg / visitor', num: true, fmt: dur },
      { key: 'perView', label: 'Avg / view', num: true, fmt: dur },
      { key: 'clicks', label: 'Clicks', num: true, fmt: num },
    );
    return cols;
  }
  function emptyState(R) {
    return `<section class="card setup-card"><div class="card-head"><h2>No visits recorded in ${esc(rangeText(R))}</h2></div>
      <p class="note">Visits appear here within seconds of someone opening a page that has the tracker. Check the <a href="#/tracker">Tracker</a> page to see which sites are sending data.</p></section>`;
  }
  const aboutCard = `<section class="card"><div class="card-head"><h2>How these numbers are counted</h2></div><ul class="note" style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:4px">
    <li>Everything comes from the tracker (t.js) on the live sites. Nothing is sample or demo data.</li>
    <li><b>Visitors</b> = unique visitors per site per day, added up over the range (someone who comes back on 3 days counts 3).</li>
    <li><b>Visit</b> = a new session after 30 min of no activity.</li>
    <li><b>Time spent</b> counts only while the tab is visible and the person was active in the last 5 min (or a video is playing).</li>
    <li>Bots, headless browsers, iframes and localhost are skipped. Days are in IST.</li></ul></section>`;

  function botNoticeBar(sites) {
    const bots = sites.flatMap((s) => s.botDays || []);
    const filtering = hideBots(), purgeable = bots.filter((b) => b.whole); // never delete a day that also has real visitors
    if (!bots.length && filtering) return null;
    const totalBotsU = bots.reduce((a, b) => a + b.u, 0);
    const bar = el('section', 'card', `<div class="card-head" style="gap:10px;flex-wrap:wrap">
      <div>
        <h2>${filtering ? 'Crawler spikes filtered automatically' : 'Showing raw data (including crawler spikes)'}</h2>
        <span class="note">${bots.length ? `${num(bots.length)} day${bots.length > 1 ? 's' : ''} (${num(totalBotsU)} crawler visitors: a few seconds each, no clicks) ${filtering ? 'hidden from totals' : 'included in totals'}.` : 'No crawler spike days in this range.'}</span>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" class="btn" id="toggleBotsBtn">${filtering ? 'Show raw' : 'Hide bot spikes'}</button>
        ${purgeable.length ? `<button type="button" class="btn" id="purgeBotsBtn">Purge ${purgeable.length} bot day${purgeable.length > 1 ? 's' : ''} from DB</button>` : ''}
      </div>
    </div>`);
    const tog = $('#toggleBotsBtn', bar);
    if (tog) {
      tog.onclick = () => {
        store.set('cl_own_hide_bots', filtering ? '0' : '1');
        cache.clear();
        window.dispatchEvent(new HashChangeEvent('hashchange'));
      };
    }
    const purge = $('#purgeBotsBtn', bar);
    if (purge) {
      purge.onclick = async () => {
        if (!confirm(`Delete ${purgeable.length} bot-spike day document(s) from Firestore?`)) return;
        purge.disabled = true;
        purge.textContent = 'Purging…';
        try {
          await Promise.all(purgeable.map((b) => db.collection('d').doc(`${b.day}_${b.site}`).delete()));
          cache.clear();
          window.dispatchEvent(new HashChangeEvent('hashchange'));
        } catch (err) {
          alert('Failed to delete: ' + (err && err.message || err));
          purge.disabled = false;
          purge.textContent = `Purge ${purgeable.length} bot day${purgeable.length > 1 ? 's' : ''} from DB`;
        }
      };
    }
    return bar;
  }

  // ---------- Sources: where visitors came from, month by month (#/sources) ----------
  // Each day doc's r map counts visits per source: utm_source / ref / from in the link, else the referrer's host
  // (t.js source()). ChatGPT adds utm_source=chatgpt.com itself; our mails use utm_source=email.
  const SRC_NAMES = {
    'chatgpt.com': 'ChatGPT', 'chat.openai.com': 'ChatGPT', google: 'Google', direct: 'Direct (typed, bookmark, apps)', email: 'Email',
    bing: 'Bing', youtube: 'YouTube', 'search.brave.com': 'Brave Search', duckduckgo: 'DuckDuckGo', yahoo: 'Yahoo',
    'l.meta.ai': 'Meta AI', 'meta.ai': 'Meta AI', 'perplexity.ai': 'Perplexity', 'www.perplexity.ai': 'Perplexity', 'gemini.google.com': 'Gemini',
    'copilot.microsoft.com': 'Copilot', 'claude.ai': 'Claude', facebook: 'Facebook', instagram: 'Instagram', 'x/twitter': 'X (Twitter)', whatsapp: 'WhatsApp',
  };
  const srcName = (k) => SRC_NAMES[k] || k;
  const HIGHLIGHT_SRC = ['chatgpt.com', 'google', 'email', 'direct'];
  const monthStart = (mk) => mk + '-01';
  const monthEnd = (mk) => { const d = parseIso(monthStart(mk)); return iso(new Date(d.getFullYear(), d.getMonth() + 1, 0)); };
  const prevMonth = (mk) => { const d = parseIso(monthStart(mk)); return iso(new Date(d.getFullYear(), d.getMonth() - 1, 1)).slice(0, 7); };
  const monthName = (mk) => parseIso(monthStart(mk)).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });

  async function viewSources(alive, host) {
    const today = iso(istToday()), thisM = today.slice(0, 7);
    const firstM = (SINCE || today).slice(0, 7);
    const months = []; // newest first, at most 12
    for (let m = thisM; m >= firstM && months.length < 12; m = prevMonth(m)) months.push(m);
    let pick = store.get('cl_src_month') || thisM;
    if (!months.includes(pick)) pick = thisM;
    const raw = await getDays(monthStart(months[months.length - 1]), today);
    if (!alive()) return;

    // agg[month][source] = { v, sites: { host: visits } }
    const only = host ? siteOf(host) : null, agg = {};
    for (const day in raw) {
      for (const site in raw[day]) {
        if (only ? site !== only : !/(^|_)codelove_in$/.test(site)) continue;
        const d = shown(raw[day][site]);
        const M = (agg[day.slice(0, 7)] ||= {});
        for (const k in d.r || {}) {
          const n = d.r[k] || 0;
          if (!n) continue;
          let key = dec(k).toLowerCase();
          if (key === 'chat.openai.com') key = 'chatgpt.com';
          const s = (M[key] ||= { v: 0, sites: {} });
          s.v += n;
          s.sites[hostOf(site)] = (s.sites[hostOf(site)] || 0) + n;
        }
      }
    }
    const visits = (mk, key) => agg[mk]?.[key]?.v || 0;
    const total = (mk) => Object.values(agg[mk] || {}).reduce((a, s) => a + s.v, 0);

    const sub = `Where visitors came from, month by month · ${host ? esc(host) : 'all sites'}${SINCE ? ` · tracking started ${fmtDate(SINCE)}` : ''}`;
    paint(pageHead(EYEBROW, 'Sources', sub));

    const picker = el('section', 'card', `<div class="card-head"><h2>Month</h2><span class="note">Pick a month to see only that month</span></div><div class="chips" role="group" aria-label="Month">${months.map((m) => `<button type="button" class="chip" data-m="${m}" aria-pressed="${m === pick}">${m === thisM ? `This month · ${monthName(m)}` : monthName(m)}<span class="chip-n">${num(total(m))}</span></button>`).join('')}</div>`);
    app.append(picker);
    picker.querySelectorAll('.chip').forEach((b) => b.addEventListener('click', () => { store.set('cl_src_month', b.dataset.m); viewSources(alive, host); }));

    const prev = prevMonth(pick), hasPrev = months.includes(prev);
    const ongoing = pick === thisM ? ` (1–${Number(today.slice(8))} ${monthName(pick).split(' ')[0]})` : '';
    const tile = (label, cur, before, extra = '') => `<div class="site-card"><div class="sc-head"><span class="sc-host">${esc(label)}</span></div>
      <div class="sc-main"><div><div class="sc-num">${num(cur)}</div><div class="note">visits ${hasPrev ? deltaHtml(cur, before) : ''}</div></div></div>
      <div class="sc-stats"><span>${hasPrev ? `<b>${num(before)}</b> in ${esc(monthName(prev))}` : 'first month tracked'}</span>${extra}</div></div>`;
    app.append(el('div', 'section-title', `<h2>${esc(monthName(pick))}${esc(ongoing)}</h2><span class="note">${hasPrev ? `Compared with all of ${esc(monthName(prev))}` : ''}</span>`));
    const tiles = el('div', 'site-grid');
    tiles.innerHTML = tile('All sources', total(pick), total(prev))
      + HIGHLIGHT_SRC.map((k) => tile(srcName(k), visits(pick, k), visits(prev, k), k === 'email' ? '<span>links in our mails</span>' : '')).join('');
    app.append(tiles);

    // every source in the picked month
    const rows = Object.entries(agg[pick] || {}).map(([key, s]) => ({
      key, name: srcName(key), visits: s.v, share: div(s.v, total(pick)), before: visits(prev, key),
      sitesText: Object.entries(s.sites).sort((a, b) => b[1] - a[1]).map(([h, n]) => `${h} ${n}`).join(' '),
      sites: s.sites,
    }));
    const card = el('section', 'card', `<div class="card-head"><h2>All sources · ${esc(monthName(pick))}</h2><span class="note">${num(rows.length)} sources · ${num(total(pick))} visits</span></div><div class="tbl"></div>`);
    app.append(card);
    if (!rows.length) $('.tbl', card).innerHTML = '<p class="empty">No visits recorded this month yet.</p>';
    else {
      table($('.tbl', card), [
        { key: 'name', label: 'Source', html: (r) => `<b>${esc(r.name)}</b>${r.name !== r.key ? ` <span class="muted">${esc(r.key)}</span>` : ''}` },
        { key: 'visits', label: 'Visits', num: true, html: (r) => num(r.visits) },
        { key: 'share', label: 'Share', num: true, html: (r) => `${(r.share * 100).toFixed(1)}%` },
        { key: 'before', label: hasPrev ? monthName(prev) : 'Month before', num: true, html: (r) => (hasPrev ? num(r.before) : '–') },
        { key: 'change', label: 'Change', num: true, html: (r) => (hasPrev ? deltaHtml(r.visits, r.before) : '–') },
        { key: 'sitesText', label: 'Sites they landed on', html: (r) => `<span style="display:flex;flex-wrap:wrap;gap:4px 14px;white-space:normal;min-width:180px">${Object.entries(r.sites).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([h, n]) => `<span class="site-cell" style="white-space:nowrap">${favicon(h)}${esc(h.replace(/\.codelove\.in$/, ''))} <b>${num(n)}</b></span>`).join('')}</span>` },
      ], rows.map((r) => ({ ...r, change: r.visits - r.before })), { sort: 'visits', pageSize: 100 });
    }

    // the main sources across every month, to see a source grow (e.g. ChatGPT month by month)
    const order = months.slice().reverse();
    const allKeys = {};
    order.forEach((m) => Object.entries(agg[m] || {}).forEach(([k, s]) => (allKeys[k] = (allKeys[k] || 0) + s.v)));
    const topKeys = Object.entries(allKeys).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k]) => k);
    HIGHLIGHT_SRC.forEach((k) => { if (!topKeys.includes(k)) topKeys.push(k); });
    const trend = el('section', 'card', `<div class="card-head"><h2>Month by month</h2><span class="note">Visits per source in each month</span></div><div class="tbl"></div>`);
    app.append(trend);
    table($('.tbl', trend), [
      { key: 'name', label: 'Source', html: (r) => `<b>${esc(r.name)}</b>` },
      ...order.map((m) => ({ key: 'm' + m, label: monthName(m), num: true, html: (r) => (r['m' + m] ? num(r['m' + m]) : '<span class="muted">0</span>') })),
      { key: 'all', label: 'All months', num: true, html: (r) => `<b>${num(r.all)}</b>` },
    ], topKeys.map((k) => {
      const r = { key: k, name: srcName(k), all: allKeys[k] || 0 };
      order.forEach((m) => (r['m' + m] = visits(m, k)));
      return r;
    }), { sort: 'all', pageSize: 50 });
  }

  // ---------- views ----------
  async function viewOverview(R, alive) {
    const all = await load(R);
    if (!alive()) return;
    const sites = all.sort((a, b) => b.cur.u - a.cur.u || b.cur.v - a.cur.v || a.host.localeCompare(b.host));
    const c = sumT(sites, 'cur'), p = sumT(sites, 'prev');
    const live = liveNow();
    paint(pageHead(EYEBROW, 'All sites', rangeSub(R, ` · ${sites.length} sites`), liveChip(live.length)));
    if (window.REP) REP.banner(app, alive);
    const notice = botNoticeBar(sites);
    if (notice) app.append(notice);
    if (!sites.some((s) => s.cur.v || s.cur.sec)) app.insertAdjacentHTML('beforeend', emptyState(R));
    app.append(metricChart(R, c, p, series(R, sites)));

    const liveBy = {}; live.forEach((x) => (liveBy[x.site] = (liveBy[x.site] || 0) + 1));
    const noPrev = SINCE && R.prevEnd < SINCE;
    const head = el('div', 'section-title', `<h2>Sites</h2><span class="note">Sorted by visitors · click a site for details</span>`);
    const grid = el('div', 'site-grid');
    grid.innerHTML = sites.map((s) => {
      const vals = []; eachDay(chartStart(R), R.end, (d) => vals.push(s.daily[d]?.u || 0));
      const ch = !noPrev && s.prev.u ? (s.cur.u - s.prev.u) / s.prev.u : null;
      return `<a class="site-card${s.cur.u || s.cur.v ? '' : ' zero'}" href="${siteHref(s.host)}">
        <div class="sc-head">${favicon(s.host)}<span class="sc-host">${esc(s.host)}</span>${liveBy[s.site] ? `<span class="sc-live"><span class="pulse"></span>${liveBy[s.site]}</span>` : ''}</div>
        <div class="sc-main"><div><div class="sc-num">${num(s.cur.u)}</div><div class="note">visitors ${ch == null ? '' : `<span class="delta ${ch >= 0 ? 'up' : 'down'}">${ch >= 0 ? '▲' : '▼'}${Math.abs(ch * 100).toFixed(0)}%</span>`}</div></div>${sparkline(vals)}</div>
        <div class="sc-stats"><span><b>${num(s.cur.v)}</b> views</span><span><b>${dur(s.cur.sec)}</b> time</span><span><b>${dur(div(s.cur.sec, s.cur.u))}</b> / visitor</span><span><b>${num(s.cur.c)}</b> clicks</span></div>
      </a>`;
    }).join('');
    app.append(head, grid);

    const g = el('div', 'grid2');
    g.append(hoursCard(sites));
    g.insertAdjacentHTML('beforeend', barList('Where visitors come from · visits', top(sumG(sites, 'r'), 10), num, { total: c.s }));
    app.append(g);
    app.insertAdjacentHTML('beforeend', `<div class="grid3">${barList('Devices · visitors', top(sumG(sites, 'dev')))}${barList('Browsers · visitors', top(sumG(sites, 'br')))}${barList('Regions (time zone) · visitors', top(sumG(sites, 'tz'), 10, (k) => ({ name: tzName(k) })))}</div>`);

    const pages = pageRows(sites).sort((a, b) => b.views - a.views).slice(0, 10);
    const card = el('section', 'card', `<div class="card-head"><h2>Top pages</h2><a href="${CL.link({ src: 'own', tab: 'pages' })}">All pages →</a></div><div class="tbl"></div>`);
    app.append(card);
    table($('.tbl', card), pageCols(true), pages, { sort: 'views' });
    app.insertAdjacentHTML('beforeend', `<div class="grid2">${barList('Most clicked · all sites', clickItems(sumG(sites, 'clk'), 12), num, { noPct: true })}${aboutCard}</div>`);
  }

  async function viewSite(R, alive, host) {
    const site = siteOf(host);
    const s = (await load(R, site))[0];
    if (!alive()) return;
    const liveHere = liveNow().filter((x) => x.site === site);
    const title = `${favicon(host)}<a href="https://${esc(host)}" target="_blank" rel="noopener" title="Open ${esc(host)}">${esc(host)}${icon('ext')}</a>`;
    paint(`<a class="crumb" href="${CL.link({ src: 'own' })}">← All sites</a>` + pageHead(EYEBROW, title, rangeSub(R), liveChip(liveHere.length, site)));
    const notice = botNoticeBar([s]);
    if (notice) app.append(notice);
    if (!(s.cur.v || s.cur.sec)) app.insertAdjacentHTML('beforeend', emptyState(R));
    app.append(metricChart(R, s.cur, s.prev, series(R, [s])));
    const card = el('section', 'card', `<div class="card-head"><h2>Pages</h2><span class="note">Visitors per page are unique per day, added up over the range</span></div><div class="tbl"></div>`);
    app.append(card);
    table($('.tbl', card), pageCols(false), pageRows([s]), { sort: 'views', search: 'Search path or title' });
    const g = el('div', 'grid2');
    g.append(hoursCard([s]));
    g.insertAdjacentHTML('beforeend', barList('Most clicked', clickItems(s.clk, 12), num, { noPct: true }));
    app.append(g);
    app.insertAdjacentHTML('beforeend', `<div class="grid2">${barList('Sources · visits', top(s.r), num, { total: s.cur.s })}${barList('Devices · visitors', top(s.dev))}${barList('Browsers · visitors', top(s.br))}${barList('Regions (time zone) · visitors', top(s.tz, 10, (k) => ({ name: tzName(k) })))}</div>`);
    const daysList = Object.entries(s.daily).sort((a, b) => b[0].localeCompare(a[0]));
    if (daysList.length) {
      const dailyCard = el('section', 'card', `<div class="card-head"><h2>Daily breakdown</h2><span class="note">Delete any bot-polluted day document</span></div>
        <div class="table-wrap"><table><thead><tr><th>Day</th><th class="num">Visitors</th><th class="num">Views</th><th class="num">Avg / visitor</th><th class="num">Clicks</th><th></th></tr></thead>
        <tbody>${daysList.map(([d, t]) => `<tr><td>${esc(fmtDate(d))}</td><td class="num">${num(t.u)}</td><td class="num">${num(t.v)}</td><td class="num">${dur(div(t.sec, t.u))}</td><td class="num">${num(t.c)}</td><td class="num"><button type="button" class="btn sm del-day" data-day="${esc(d)}">Delete</button></td></tr>`).join('')}</tbody></table></div>`);
      dailyCard.querySelectorAll('.del-day').forEach((btn) => {
        btn.onclick = async () => {
          const dayKey = btn.dataset.day;
          if (!dayKey || !confirm(`Delete analytics data for ${host} on ${dayKey}?`)) return;
          btn.disabled = true;
          btn.textContent = '…';
          try {
            await db.collection('d').doc(`${dayKey}_${site}`).delete();
            cache.clear();
            window.dispatchEvent(new HashChangeEvent('hashchange'));
          } catch (err) {
            alert('Failed to delete: ' + (err && err.message || err));
            btn.disabled = false;
            btn.textContent = 'Delete';
          }
        };
      });
      app.append(dailyCard);
    }
  }

  const DAILY_KEY = 'cl_own_daily_range';
  function dailyHref(host, date = '') {
    const p = new URLSearchParams();
    if (host) p.set('site', host);
    if (date) p.set('date', date);
    const qs = p.toString();
    return `#/daily${qs ? '?' + qs : ''}`;
  }
  function dailyRangeBounds() {
    const today = iso(istToday()), min = SINCE || iso(addDays(istToday(), -27));
    let s = {};
    try { s = JSON.parse(store.get(DAILY_KEY) || '{}') || {}; } catch {}
    let from = /^\d{4}-\d{2}-\d{2}$/.test(s.from || '') ? s.from : min;
    let to = /^\d{4}-\d{2}-\d{2}$/.test(s.to || '') ? s.to : today;
    const preset = s.preset || 'since';
    if (preset === 'since') { from = min; to = today; }
    else if (preset === '7') { to = today; from = iso(addDays(istToday(), -6)); }
    else if (preset === '28') { to = today; from = iso(addDays(istToday(), -27)); }
    else if (preset === 'month') { to = today; from = today.slice(0, 8) + '01'; }
    if (to > today) to = today;
    if (min && from < min) from = min;
    if (to < from) to = from;
    if (from > to) from = to;
    return { from, to, preset, min, today };
  }
  async function viewDailyDetail(alive, host, day) {
    const onlySite = host ? siteOf(host) : '';
    const today = iso(istToday()), min = SINCE || '2026-01-01';
    const dt = parseIso(day);
    const prevDay = iso(addDays(dt, -1)), nextDay = iso(addDays(dt, 1));
    const sites = await load({ start: day, end: day, prevStart: prevDay }, onlySite);
    if (!alive()) return;
    const c = sumT(sites, 'cur'), p = sumT(sites, 'prev');
    const activeSites = sites.filter((s) => s.cur.v || s.cur.u || s.cur.sec || s.cur.c).sort((a, b) => b.cur.v - a.cur.v || b.cur.u - a.cur.u);
    const pages = pageRows(sites);
    const prevLabel = prevDay >= min ? fmtDate(prevDay) : '';
    const dHtml = (a, b, opts = {}) => (prevDay < min ? '<span class="delta">first tracked day</span>' : deltaHtml(a, b, opts));
    const fullDate = dt.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const navBtns = `<div class="daily-nav">
      ${prevDay >= min ? `<a class="btn sm" href="${dailyHref(host, prevDay)}" title="${esc(prevLabel)}">◀ Prev</a>` : `<span class="btn sm" aria-disabled="true" style="opacity:.4;pointer-events:none">◀ Prev</span>`}
      ${nextDay <= today ? `<a class="btn sm" href="${dailyHref(host, nextDay)}" title="${esc(fmtDate(nextDay))}">Next ▶</a>` : `<span class="btn sm" aria-disabled="true" style="opacity:.4;pointer-events:none">Next ▶</span>`}
      ${day === today ? liveChip(onlySite ? liveNow().filter((x) => x.site === onlySite).length : liveNow().length, onlySite) : ''}
    </div>`;
    const sub = host
      ? `${esc(host)} · ${num(pages.length)} page${pages.length === 1 ? '' : 's'} viewed`
      : `${num(activeSites.length)} of ${num(sites.length)} sites active · ${num(pages.length)} pages viewed`;

    delete app.dataset.filled;
    paint(`<a class="crumb" href="${dailyHref(host)}">← All days</a>`
      + pageHead(EYEBROW + ' · Daily report', fullDate, sub, navBtns));
    window.scrollTo({ top: 0 });
    const notice = botNoticeBar(sites);
    if (notice) app.append(notice);

    if (!(c.v || c.u || c.sec)) {
      app.insertAdjacentHTML('beforeend', `<section class="card setup-card"><div class="card-head"><h2>No visits recorded on ${esc(fmtDate(day))}</h2></div>
        <p class="note">No tracked human visits landed on this date${host ? ` for ${esc(host)}` : ''}. Try another date or click <b>Show raw</b> if crawler spikes were filtered.</p></section>`);
      return;
    }

    const tile = (label, value, subHtml = '') => `<div class="stat"><span class="stat-label">${label}</span><span class="stat-value">${value}</span><span class="stat-sub">${subHtml}</span></div>`;
    app.insertAdjacentHTML('beforeend', `<div class="stat-grid daily-kpis">
      ${tile('Page views', num(c.v), dHtml(c.v, p.v))}
      ${tile('Visitors', num(c.u), dHtml(c.u, p.u))}
      ${tile('New visitors', num(c.n), `${Math.round(div(c.n, c.u) * 100)}% of visitors · ${dHtml(c.n, p.n)}`)}
      ${tile('Visits', num(c.s), `${div(c.v, c.s).toFixed(1)} views / visit · ${dHtml(c.s, p.s)}`)}
      ${tile('Time spent', dur(c.sec), `${dur(div(c.sec, c.u))} / visitor · ${dHtml(c.sec, p.sec)}`)}
      ${tile('Clicks', num(c.c), `${div(c.c, c.v).toFixed(2)} / view · ${dHtml(c.c, p.c)}`)}
    </div>`);

    if (!host) {
      const siteCard = el('section', 'card', `<div class="card-head"><h2>Sites on ${esc(fmtDate(day))}</h2><span class="note">Click a site to filter the daily report to it</span></div><div class="tbl"></div>`);
      app.append(siteCard);
      const siteRows = activeSites.map((s) => ({
        host: s.host,
        v: s.cur.v,
        u: s.cur.u,
        n: s.cur.n,
        s: s.cur.s,
        sec: s.cur.sec,
        avg: div(s.cur.sec, s.cur.u),
        c: s.cur.c,
        share: div(s.cur.v, c.v),
      }));
      table($('.tbl', siteCard), [
        { key: 'host', label: 'Site', html: (r) => `<span class="site-cell">${favicon(r.host)}<a href="${dailyHref(r.host, day)}">${esc(r.host)}</a></span>` },
        { key: 'v', label: 'Views', num: true, fmt: num, bar: true },
        { key: 'share', label: 'Share', num: true, fmt: (v) => (v * 100).toFixed(1) + '%' },
        { key: 'u', label: 'Visitors', num: true, fmt: num },
        { key: 'n', label: 'New', num: true, fmt: num },
        { key: 's', label: 'Visits', num: true, fmt: num },
        { key: 'sec', label: 'Total time', num: true, fmt: dur },
        { key: 'avg', label: 'Avg / visitor', num: true, fmt: dur },
        { key: 'c', label: 'Clicks', num: true, fmt: num },
      ], siteRows, { sort: 'v', search: 'Filter sites', pageSize: 30 });
    }

    const g1 = el('div', 'grid2');
    g1.append(hoursCard(sites, `Hourly views (IST) · ${fmtDate(day)}`));
    g1.insertAdjacentHTML('beforeend', barList('Where visitors came from · visits', top(sumG(sites, 'r'), 12), num, { total: c.s }));
    app.append(g1);

    const pagesCard = el('section', 'card', `<div class="card-head"><h2>Pages viewed on ${esc(fmtDate(day))}</h2><span class="note">${num(pages.length)} pages</span></div><div class="tbl"></div>`);
    app.append(pagesCard);
    table($('.tbl', pagesCard), pageCols(!host), pages, { sort: 'views', search: host ? 'Search path or title' : 'Search site, path or title', pageSize: 25 });

    const enItems = top(sumG(sites, 'en'), 12, (k) => {
      const s = dec(k), i = s.indexOf(' :: ');
      const src = i >= 0 ? s.slice(0, i) : '', path = i >= 0 ? s.slice(i + 4) : s;
      return { name: s, html: `${esc(path)}<span class="note">from ${esc(src)}</span>` };
    });
    app.insertAdjacentHTML('beforeend', `<div class="grid2">${barList('Top entry pages · visits', enItems, num, { total: c.s })}${barList('Most clicked · ' + fmtDate(day), clickItems(sumG(sites, 'clk'), 12), num, { noPct: true })}</div>`);

    const fqMap = sumG(sites, 'fq');
    const fqOrder = ['1', '2-3', '4-7', '8-14', '15-30', '31+'];
    const fqLabels = { '1': 'First day', '2-3': '2–3 days', '4-7': '4–7 days', '8-14': '8–14 days', '15-30': '15–30 days', '31+': '31+ days' };
    const fqItems = fqOrder.filter((k) => fqMap[k]).map((k) => ({ name: fqLabels[k] || k, value: fqMap[k] }));
    app.insertAdjacentHTML('beforeend', `<div class="grid2">${barList('Devices · visitors', top(sumG(sites, 'dev')))}${barList('Browsers · visitors', top(sumG(sites, 'br')))}${barList('Regions (time zone) · visitors', top(sumG(sites, 'tz'), 12, (k) => ({ name: tzName(k) })))}${barList('Returning visitors (loyalty)', fqItems)}</div>`);

    const qItems = top(sumG(sites, 'q'), 12);
    const sqItems = top(sumG(sites, 'sq'), 12, (k) => {
      const s = dec(k), i = s.indexOf(' :: ');
      return { name: s, html: `${esc(i >= 0 ? s.slice(i + 4) : s)}${i >= 0 ? `<span class="note">from ${esc(s.slice(0, i))}</span>` : ''}` };
    });
    if (qItems.length || sqItems.length) {
      app.insertAdjacentHTML('beforeend', `<div class="grid2">${barList('On-site searches', qItems, num, { noPct: true })}${barList('Search terms from referrers', sqItems, num, { noPct: true })}</div>`);
    }
  }

  async function viewDaily(alive, host, params) {
    const pick = params && params.get('date');
    if (pick && /^\d{4}-\d{2}-\d{2}$/.test(pick)) {
      return viewDailyDetail(alive, host, pick);
    }
    const F = dailyRangeBounds();
    const onlySite = host ? siteOf(host) : '';
    const sites = await load({ start: F.from, end: F.to, prevStart: F.from }, onlySite);
    if (!alive()) return;

    const rows = [];
    eachDay(F.from, F.to, (day, dt) => {
      const t = T0();
      let activeSites = 0, topHost = '', topViews = 0;
      for (const s of sites) {
        const d = s.daily[day];
        if (!d) continue;
        addT(t, d);
        if (d.v || d.u || d.sec) {
          activeSites++;
          if (d.v > topViews || (!topHost && d.u)) { topViews = d.v; topHost = s.host; }
        }
      }
      rows.push({
        date: day,
        dateLabel: fmtDate(day),
        weekday: dt.toLocaleDateString('en-IN', { weekday: 'short' }),
        short: dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
        ...t,
        avg: div(t.sec, t.u),
        activeSites,
        topHost,
        topViews,
      });
    });

    const tot = rows.reduce((a, r) => ({ v: a.v + r.v, u: a.u + r.u, n: a.n + r.n, s: a.s + r.s, sec: a.sec + r.sec, c: a.c + r.c }), T0());
    const activeDays = rows.filter((r) => r.v || r.u || r.sec).length;
    const chip = (v, label) => `<button type="button" class="chip" data-p="${v}" aria-pressed="${F.preset === v}">${label}</button>`;
    const tile = (label, value, sub = '') => `<div class="stat"><span class="stat-label">${label}</span><span class="stat-value">${value}</span><span class="stat-sub">${sub}</span></div>`;

    paint(pageHead(EYEBROW, host ? `Daily report · ${esc(host)}` : 'Daily report · All sites',
      `${esc(fmtDate(F.from))} – ${esc(fmtDate(F.to))} · ${num(rows.length)} days (${num(activeDays)} with traffic) · click any date for full breakdown`,
      host ? `<a class="btn sm" href="${dailyHref(null)}">All sites</a>` : '')
      + `<form class="rev-filter" novalidate>
          <label>From<input type="date" name="from" min="${esc(F.min)}" max="${esc(F.today)}" value="${esc(F.from)}"></label>
          <label>To<input type="date" name="to" min="${esc(F.min)}" max="${esc(F.today)}" value="${esc(F.to)}"></label>
          <div class="chips">${chip('since', 'Since ' + esc(fmtDate(F.min)))}${chip('28', 'Last 28 days')}${chip('7', 'Last 7 days')}${chip('month', 'This month')}</div>
          <button class="btn" type="button" data-act="csv">${icon('download')}CSV</button>
        </form>`);

    const notice = botNoticeBar(sites);
    if (notice) app.append(notice);

    app.insertAdjacentHTML('beforeend', `<div class="stat-grid">
      ${tile('Total page views', num(tot.v), `${num(div(tot.v, activeDays || 1))} / active day avg`)}
      ${tile('Visitors (daily sum)', num(tot.u), `${num(tot.n)} new (${Math.round(div(tot.n, tot.u) * 100)}%)`)}
      ${tile('Visits', num(tot.s), `${div(tot.v, tot.s).toFixed(1)} views / visit`)}
      ${tile('Time & clicks', dur(tot.sec), `${dur(div(tot.sec, tot.u))} / visitor · ${num(tot.c)} clicks`)}
    </div>`);

    const pts = rows.map((r) => ({
      iso: r.date,
      label: `${r.weekday}, ${r.dateLabel}`,
      short: r.short,
      u: r.u, n: r.n, s: r.s, v: r.v, sec: r.sec, avg: r.avg, c: r.c,
    }));
    app.append(kpiChart({
      storeKey: 'cl_own_daily_metric',
      unit: 'day',
      pts,
      summary: (x) => `${num(x.v)} views · ${num(x.u)} visitors · ${num(x.s)} visits · ${dur(x.sec)}`,
      metrics: [
        { k: 'v', label: 'Page views', value: num(tot.v), fmt: num, axis: compact },
        { k: 'u', label: 'Visitors', value: num(tot.u), fmt: num, axis: compact },
        { k: 'n', label: 'New visitors', value: num(tot.n), fmt: num, axis: compact },
        { k: 's', label: 'Visits', value: num(tot.s), fmt: num, axis: compact },
        { k: 'sec', label: 'Time spent', value: dur(tot.sec), fmt: dur, axis: durAxis },
        { k: 'avg', label: 'Avg time / visitor', value: dur(div(tot.sec, tot.u)), fmt: dur, axis: durAxis },
        { k: 'c', label: 'Clicks', value: num(tot.c), fmt: num, axis: compact },
      ],
    }));

    const tblCard = el('section', 'card', `<div class="card-head"><h2>Day-by-day breakdown</h2><span class="note">Click any date row to open its full hourly, site &amp; page breakdown</span></div><div class="tbl daily-tbl"></div>`);
    app.append(tblCard);

    const cols = [
      { key: 'date', label: 'Date', html: (r) => `<a class="daily-date-link" href="${dailyHref(host, r.date)}"><b>${esc(r.dateLabel)}</b> <span class="muted">${esc(r.weekday)}</span></a>` },
      { key: 'v', label: 'Views', num: true, fmt: num, bar: true },
      { key: 'u', label: 'Visitors', num: true, fmt: num, bar: true },
      { key: 'n', label: 'New', num: true, fmt: num },
      { key: 's', label: 'Visits', num: true, fmt: num },
      ...(!host ? [{ key: 'activeSites', label: 'Sites', num: true, fmt: (v) => `${v}/${sites.length}` }, { key: 'topHost', label: 'Top site', html: (r) => (r.topHost ? `<span class="site-cell">${favicon(r.topHost)}<span>${esc(r.topHost)}</span> <span class="muted">(${num(r.topViews)})</span></span>` : '<span class="muted">–</span>') }] : []),
      { key: 'sec', label: 'Time', num: true, fmt: dur },
      { key: 'avg', label: 'Avg / visitor', num: true, fmt: dur },
      { key: 'c', label: 'Clicks', num: true, fmt: num },
      { key: 'act', label: '', html: (r) => `<a class="btn sm" href="${dailyHref(host, r.date)}">Details →</a>` },
    ];
    table($('.daily-tbl', tblCard), cols, rows, { sort: 'date', search: host ? 'Filter date' : 'Filter date or top site', pageSize: 60 });

    $('.daily-tbl', tblCard).addEventListener('click', (e) => {
      const tr = e.target.closest('tbody tr');
      if (!tr || e.target.closest('a, button')) return;
      const a = tr.querySelector('a.daily-date-link');
      if (a) location.hash = a.getAttribute('href');
    });

    const form = $('.rev-filter', app);
    const reload = (s) => { store.set(DAILY_KEY, JSON.stringify(s)); loading('Loading daily report…'); viewDaily(alive, host, null).catch((e) => { if (alive()) paint(`<div class="error">${icon('alert')}<div>${esc(e.message)}</div></div>`, false); }); };
    form.addEventListener('change', (e) => {
      if (e.target.type !== 'date') return;
      let f = form.from.value || F.min, t = form.to.value || F.today;
      if (f > t) [f, t] = [t, f];
      reload({ preset: 'custom', from: f, to: t });
    });
    $$('.chip[data-p]', form).forEach((c) => c.addEventListener('click', () => reload({ preset: c.dataset.p })));
    $('[data-act=csv]', form).addEventListener('click', () => {
      const head = ['Date', 'Weekday', 'Views', 'Visitors', 'New visitors', 'Visits', ...(host ? [] : ['Active sites', 'Top site']), 'Time (sec)', 'Avg time / visitor (sec)', 'Clicks'].join(',');
      const sorted = rows.slice().sort((a, b) => b.date.localeCompare(a.date));
      const csvRows = sorted.map((r) => [r.date, r.weekday, r.v, r.u, r.n, r.s, ...(host ? [] : [r.activeSites, r.topHost]), r.sec, Math.round(r.avg), r.c].join(','));
      const totRow = ['Total', '', tot.v, tot.u, tot.n, tot.s, ...(host ? [] : ['', '']), tot.sec, Math.round(div(tot.sec, tot.u)), tot.c].join(',');
      const csv = [head, ...csvRows, totRow].join('\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
      a.download = `codelove-daily-analytics_${host || 'all-sites'}_${F.from}_${F.to}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
  }

  async function viewPages(R, alive, host) {
    const sites = host ? await load(R, siteOf(host)) : await load(R);
    if (!alive()) return;
    const rows = pageRows(sites);
    const t = rows.reduce((a, p) => ((a.views += p.views), (a.time += p.time), (a.clicks += p.clicks), a), { views: 0, time: 0, clicks: 0 });
    paint(pageHead(EYEBROW, host ? `Pages · ${esc(host)}` : 'All pages', rangeSub(R, ` · ${num(rows.length)} pages · ${num(t.views)} views · ${dur(t.time)} total time · ${num(t.clicks)} clicks`)));
    const card = el('section', 'card', '<div class="tbl"></div>');
    app.append(card);
    table($('.tbl', card), pageCols(!host), rows, { sort: 'views', search: host ? 'Search path or title' : 'Search site, path or title' });
  }

  let liveRender = null;
  async function viewLive(alive, host) {
    cleanupLive();
    const only = host ? siteOf(host) : '';
    const pk = (p) => encodeURIComponent(p).replace(/\./g, '%2E').replace(/[*'()!~]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
    const render = () => {
      if (!alive()) { liveListeners.delete(render); return; }
      const titles = liveTitles;
      const live = liveNow().filter((x) => !only || x.site === only);
      const bySite = {}, byPage = {};
      live.forEach((x) => { bySite[x.host] = (bySite[x.host] || 0) + 1; const k = x.host + x.path; (byPage[k] ||= { host: x.host, site: x.site, path: x.path, n: 0 }).n++; });
      const pages = Object.values(byPage).sort((a, b) => b.n - a.n).slice(0, 30);
      paint(pageHead(EYEBROW + ' · live', host ? `Right now · ${esc(host)}` : 'Right now', `People with a page open in the last ${LIVE_WINDOW / 1000} s · updates by itself`, `<div class="chip-live big">${pulse(live.length)}<b>${num(live.length)}</b> online</div>`)
        + `<div class="grid2">${host ? '' : barList('Sites', Object.entries(bySite).sort((a, b) => b[1] - a[1]).map(([h, n]) => ({ name: h, html: `<span class="site-cell">${favicon(h)}${siteLink(h)}</span>`, value: n })), (v) => num(v) + ' online')}`
        + barList('Pages being viewed', pages.map((p) => ({ name: p.host + p.path, html: `<a href="https://${esc(p.host)}${esc(p.path)}" target="_blank" rel="noopener">${esc((titles[p.site] && titles[p.site][pk(p.path)]) || p.path)}</a><span class="note">${host ? '' : esc(p.host)}${esc(p.path)}</span>`, value: p.n })), (v) => num(v) + ' online') + '</div>'
        + (live.length ? '' : '<p class="empty" style="text-align:center">Nobody online right now. This page updates by itself.</p>'));
    };
    liveRender = render;
    liveListeners.add(render);
    render();
  }

  // Tracker page: the snippet + a health check of which sites actually sent data (proof the numbers are real).
  async function viewTracker(alive) {
    const today = istToday(), start = iso(addDays(today, -6)), end = iso(today);
    const raw = await getDays(start, end);
    if (!alive()) return;
    const rows = (ADMIN.sites || []).map((host) => {
      const site = siteOf(host);
      let last = '', views = 0, users = 0;
      for (const day of Object.keys(raw).sort()) { const t = shown(raw[day][site]).t; if (t && (t.v || t.sec)) { last = day; views += t.v || 0; users += t.u || 0; } }
      return { host, last, views, users };
    });
    const ok = rows.filter((r) => r.last).length;
    paint(pageHead(EYEBROW, 'Tracker', `${ok} of ${rows.length} sites sent data in the last 7 days`) + `
      <section class="card setup-card"><div class="card-head"><h2>Add to a new site</h2></div>
        <div class="code-row"><pre class="code">${esc(SNIPPET)}</pre><button type="button" class="btn" id="copySnippet">${icon('copy')}Copy</button></div>
        <ul><li>Put it in <code>&lt;head&gt;</code> (Next.js: <code>app/layout.tsx</code>; Vite/static: <code>index.html</code>).</li>
        <li>Also add the host to <code>sites</code> in <code>config.js</code> so it gets a card even at 0 visitors.</li>
        <li>Only *.codelove.in hosts and localhost are accepted by the database rules. Single-page apps are handled automatically.</li>
        <li>Bots, headless browsers and iframes are skipped. No cookies; one random id in localStorage.</li></ul></section>
      <section class="card health"><div class="card-head"><h2>Sites sending data · last 7 days</h2><span class="note">${esc(fmtDate(start))} – ${esc(fmtDate(end))}</span></div><div class="tbl"></div></section>`);
    table($('.health .tbl', app), [
      { key: 'host', label: 'Site', html: (r) => `<span class="site-cell">${favicon(r.host)}${siteLink(r.host)}</span>` },
      { key: 'last', label: 'Status', html: (r) => (r.last ? `<span class="status on">Receiving</span>` : '<span class="status" title="No human visit counted in the last 7 days. t.js only counts a visit after a touch, click, key, wheel or mouse move, so bots are not counted.">No visits in 7 days</span>') },
      { key: 'last2', label: 'Last data', html: (r) => (r.last ? esc(r.last === end ? 'Today' : fmtDate(r.last)) : '<span class="muted">–</span>') },
      { key: 'users', label: 'Visitors (7d)', num: true, fmt: num },
      { key: 'views', label: 'Views (7d)', num: true, fmt: num, bar: true },
    ], rows, { sort: 'views' });
    const cp = $('#copySnippet');
    cp.onclick = () => { if (navigator.clipboard) navigator.clipboard.writeText(SNIPPET).then(() => { cp.lastChild.textContent = 'Copied'; }, () => {}); };
  }

  const G_LOGO = CL.G_LOGO;
  function viewSignIn(msg) {
    paint(`<section class="card signin"><span class="logo" aria-hidden="true"></span><div class="eyebrow">CodeLove Analytics</div><h1>Welcome back</h1>
      <p>Private dashboard. Sign in with ${OWNER ? `<b>${esc(OWNER)}</b>` : 'the owner Google account'}.</p>
      ${msg ? `<div class="error">${icon('alert')}<div>${esc(msg)}</div></div>` : ''}
      <button class="btn lg primary-g" id="ownSignin">${G_LOGO}Sign in with Google</button><p class="signin-note">You stay signed in on this browser.</p></section>`, false);
    $('#ownSignin').onclick = async () => {
      try {
        const provider = new firebase.auth.GoogleAuthProvider();
        if (OWNER) provider.setCustomParameters({ login_hint: OWNER });
        await auth.signInWithPopup(provider);
      } catch (e) {
        const m = {
          'auth/popup-closed-by-user': '', 'auth/cancelled-popup-request': '',
          'auth/popup-blocked': 'The browser blocked the sign-in popup. Allow popups for admin.codelove.in and try again.',
          'auth/unauthorized-domain': `${location.hostname} is not in Firebase → Authentication → Settings → Authorized domains.`,
        }[e.code];
        viewSignIn(m ?? e.message);
      }
    };
  }

  async function route({ R, alive, site, tab, params }) {
    init();
    if (!db) { paint(`<div class="error">${icon('alert')}<div>Firebase config missing in config.js.</div></div>`, false); return; }
    if (!authReady) { loading(); await new Promise((r) => onAuthChange.push(r)); if (!alive()) return; }
    if (!user) return viewSignIn();
    if (OWNER && user.email !== OWNER) return viewSignIn(`${user.email} is not allowed. Sign out (top right) and use ${OWNER}.`);
    loading('Loading analytics…');
    try {
      if (tab === 'daily') await viewDaily(alive, site, params);
      else if (tab === 'sources') await viewSources(alive, site);
      else if (tab === 'pages') await viewPages(R, alive, site);
      else if (tab === 'live') await viewLive(alive, site);
      else if (tab === 'tracker') await viewTracker(alive);
      else if (site) await viewSite(R, alive, site);
      else await viewOverview(R, alive);
    } catch (e) {
      if (!alive()) return;
      const denied = /permission|denied/i.test(e.message);
      paint(`<div class="error">${icon('alert')}<div><b>Couldn't load analytics.</b><br>${esc(e.message)}${denied ? '<div class="note">The database only lets the owner account read. Sign out and sign in with the owner Gmail.</div>' : ''}</div></div><button class="btn" id="retry">Try again</button>`, false);
      $('#retry').onclick = () => window.dispatchEvent(new HashChangeEvent('hashchange'));
    }
  }

  window.OWN = {
    route,
    init,
    viewSignIn,
    signOut: () => auth && auth.signOut(),
    clear: () => cache.clear(),
    stop: () => { if (liveRender) liveListeners.delete(liveRender); liveRender = null; },
    user: () => user,
    db: () => (init(), db),
    authReady: () => (authReady ? Promise.resolve(user) : new Promise((r) => onAuthChange.push(r))),
    lib: {
      load, pageRows, siteOf, hostOf, SINCE, LIVE_WINDOW, sumT, sumG, dec, botNoticeBar,
      // live visitors for the Dashboard: [{site, host, path, vid}], page titles, and a change listener (returns unsubscribe)
      liveNow,
      liveTitle: (site, path) => { const k = encodeURIComponent(path).replace(/\./g, '%2E').replace(/[*'()!~]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase()); return (liveTitles[site] || {})[k] || ''; },
      onLive: (f) => { liveListeners.add(f); return () => liveListeners.delete(f); },
    },
    onAuth: (f) => onAuthChange.push(f),
    updateBadge,
  };
})();
