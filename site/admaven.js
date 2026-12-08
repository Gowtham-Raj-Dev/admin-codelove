/* AdMaven section (#/admaven, #/admaven/countries, #/admaven/setup): earnings of the AdMaven ad zones on our sites.
 *
 * Data: AdMaven's public reports API, called straight from the browser (it sends Access-Control-Allow-Origin: *):
 *   GET https://publishers.ad-maven.com/api/public/reports?api_token=…&group_by=report_date|country_code|subid
 *       &from_date=YYYY-MM-DD&to_date=YYYY-MM-DD&tags=<zone ids>&columns=net_requests,gross_requests,total_impressions,total_revenue
 * group_by=tags returns HTTP 500 on AdMaven's side, so each zone (site) is asked for separately.
 * The API key never goes into this public repo: it is pasted on Setup and kept in this browser's localStorage.
 * The API only reads reports. Placements, ad formats and payouts are managed in the AdMaven dashboard. */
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
  const EYEBROW = 'AdMaven';
  const app = $('#app');

  const getKey = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
  const setKey = (k) => { try { if (k) localStorage.setItem(KEY, k); else localStorage.removeItem(KEY); } catch {} };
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
    const url = `${API}?api_token=${encodeURIComponent(key)}&group_by=${group}&from_date=${from}&to_date=${to}&tags=${encodeURIComponent(zone)}&columns=${COLS}`;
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
  async function daily(from, to) {
    const out = {};
    await Promise.all(ZONES.map(async (z) => {
      const rows = await report(z.id, 'report_date', from, to);
      const d = (out[z.id] = {});
      for (const r of rows) { const x = (d[r.date] ||= { imp: 0, rev: 0, nreq: 0, greq: 0 }); x.imp += r.imp; x.rev += r.rev; x.nreq += r.nreq; x.greq += r.greq; }
    }));
    return out;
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
      + `<div class="banner warn">${icon('key')}<div><b>No API key yet.</b> In AdMaven open Settings → <b>API Key</b>, copy it and paste it on <a href="${CL.link({ src: 'am', tab: 'setup' })}">Setup</a>. It stays in this browser only.</div></div>`, false);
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

    paint(pageHead(EYEBROW, 'Earnings', `${esc(rangeText(R))} · ${ZONES.length} sites · account ${esc(AM.account || '')}`, dashBtn)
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

  async function viewCountries(R, alive) {
    const lists = await Promise.all(ZONES.map((z) => report(z.id, 'country_code', R.start, R.end).then((rows) => rows.map((r) => ({ ...r, host: z.host })))));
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
    paint(pageHead(EYEBROW, 'Countries', `${esc(rangeText(R))} · CPM per country vs the minimum AdMaven agreed to`, dashBtn)
      + sinceNote(R)
      + (low.length ? `<div class="banner warn">${icon('alert')}<div><b>Below the agreed minimum:</b> ${low.map((r) => `${esc(r.name)} ${usd(r.cpm)} (min ${usd(r.floor)})`).join(', ')}. Send this to AdMaven.</div></div>` : '')
      + `<section class="card"><div class="card-head"><h2>Agreed minimum CPM</h2></div><p>${Object.entries(FLOORS).map(([k, v]) => `<span class="pill">${esc(countryName(k))} ${usd(v)}</span>`).join(' ')}</p></section>
        <section class="card"><div class="card-head"><h2>By country</h2></div><div class="tbl"></div>${tzNote}</section>`);
    table($('.tbl', app), [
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
    paint(pageHead(EYEBROW, 'Setup', 'API key, zones, and what the AdMaven API can and cannot do.', dashBtn)
      + `<div class="grid2">
        <section class="card">
          <div class="card-head"><h2>API key</h2>${k ? '<span class="pill good">Saved</span>' : '<span class="pill">Not set</span>'}</div>
          <form class="gm-form am-form" novalidate autocomplete="off">
            <label>AdMaven API key<input type="password" name="key" placeholder="${k ? '•••• ' + esc(k.slice(-4)) + ' (saved)' : 'Paste the 64-character key'}" spellcheck="false"></label>
            <div class="gm-form-foot">
              <button class="btn primary" type="submit">${icon('check')}Save &amp; test</button>
              ${k ? `<button class="btn" type="button" data-act="test">${icon('refresh')}Test saved key</button><button class="btn" type="button" data-act="forget">${icon('x')}Remove</button>` : ''}
              <span class="note am-msg" role="status"></span>
            </div>
          </form>
          <p class="note">Find it in AdMaven → Settings → <b>API Key</b>. It is kept only in this browser (localStorage), never in the admin repo, so paste it once on each computer you use.</p>
        </section>
        <section class="card">
          <div class="card-head"><h2>What the API can do</h2></div>
          <ul class="gm-steps am-can">
            <li>${icon('check')}<span><b>Read reports:</b> revenue, impressions and requests by day, country or sub ID, for each zone. This section uses it.</span></li>
            <li>${icon('x')}<span><b>Create or change placements</b> (Pop, In-page push, Interstitial, LightBox): not in the API. Do it in the dashboard → <b>New Website Ad</b>, then send me the new code.</span></li>
            <li>${icon('x')}<span><b>Frequency, formats, floater on/off:</b> dashboard or your account manager only.</span></li>
            <li>${icon('x')}<span><b>Balance and payouts:</b> not in the API. See the dashboard → Payment.</span></li>
            <li>${icon('info')}<span><b>Postback</b> (Settings tab) is only for the Content Locker. We don't use it, so leave it empty.</span></li>
          </ul>
        </section>
      </div>
      <section class="card"><div class="card-head"><h2>Zones on our sites</h2></div><div class="tbl"></div>
        <p class="note">A zone is the <code>lzcod</code> number in the site's AdMaven script. A new placement gets a new zone: add it to <code>admaven.zones</code> in config.js.</p></section>`);
    table($('.tbl', app), [
      { key: 'host', label: 'Site', html: (r) => `${CL.favicon(r.host)} <a href="https://${esc(r.host)}/" target="_blank" rel="noopener">${esc(r.host)}</a>` },
      { key: 'id', label: 'Zone', html: (r) => `<code>${esc(r.id)}</code>` },
      { key: 'format', label: 'Format' },
    ], ZONES.slice(), { sort: 'host', asc: true });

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
      if (await test(v)) { setKey(v); viewSetup(alive); const m = $('.am-msg', app); if (m) m.textContent = 'Key works and is saved.'; window.dispatchEvent(new Event('cl-am-key')); }
    });
    form.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      if (b.dataset.act === 'forget') { setKey(''); cache.clear(); viewSetup(alive); window.dispatchEvent(new Event('cl-am-key')); return; }
      cache.clear();
      if (await test(getKey())) msg.textContent = 'Saved key works.';
    });
  }

  // ---------- before vs after ads (our own tracker, Firestore d/{day}_{host}) ----------
  // Compares each site's traffic in the BEFORE_DAYS full days before its ads went live (admaven.started) with the
  // days since. The start day itself is left out of both averages (ads went live partway through it), and so is
  // today (not over yet), so only full days are compared.
  const STARTED = AM.started || {};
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
    const hosts = [...new Set(ZONES.map((z) => z.host))].filter((h) => STARTED[h]);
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
    if (!getKey()) return viewNoKey(tab === 'countries' ? 'Countries' : 'Earnings');
    loading('Loading AdMaven…');
    try {
      if (tab === 'countries') await viewCountries(R, alive);
      else await viewOverview(R, alive);
    } catch (e) {
      if (!alive()) return;
      paint(`<div class="error">${icon('alert')}<div><b>Couldn't load AdMaven.</b><br>${esc(e.message)}${e.badKey ? ` <a href="${CL.link({ src: 'am', tab: 'setup' })}">Open Setup →</a>` : ''}</div></div><button class="btn" id="retry">Try again</button>`, false);
      $('#retry').onclick = () => { cache.clear(); window.dispatchEvent(new HashChangeEvent('hashchange')); };
    }
  }

  window.ADMAVEN = { route, clear: () => cache.clear(), hasKey: () => !!getKey() };
})();
