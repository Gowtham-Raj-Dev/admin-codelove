/* Ads section: AdMaven + Adsterra together.
 *   #/admaven            All ads: both networks side by side
 *   #/admaven/daily      Daily revenue table (own From/To filter, default since ads started) with totals + CSV
 *   #/admaven/admaven    AdMaven earnings per zone        #/admaven/adsterra  Adsterra earnings (adsterra.js)
 *   #/admaven/impact     Before vs after ads (our own tracker)
 *   #/admaven/countries  CPM per country                  #/admaven/setup     both API keys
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
  const EYEBROW = 'Ads';
  const AT = window.ADSTERRA;
  const app = $('#app');

  // kept in Firestore keys/ads (owner only) + this browser, so every signed-in device has it (see ADKEYS in adsterra.js)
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

  // ---------- All ads: AdMaven + Adsterra side by side ----------
  async function viewAll(R, alive) {
    const amOn = !!getKey(), atOn = AT.hasKey();
    const soft = (p) => p.catch((e) => ({ __err: e.message }));
    const [am, at] = await Promise.all([amOn ? soft(daily(R.prevStart, R.end)) : null, atOn ? soft(AT.daily(R.prevStart, R.end)) : null]);
    if (!alive()) return;
    const amDay = (d) => { const t = { imp: 0, rev: 0 }; if (am && !am.__err) for (const z of ZONES) { const x = (am[z.id] || {})[d]; if (x) { t.imp += x.imp; t.rev += x.rev; } } return t; };
    const atDay = (d) => { const t = { imp: 0, rev: 0 }; if (at && !at.__err) for (const h in at) { const x = at[h][d]; if (x) { t.imp += x.imp; t.rev += x.rev; } } return t; };
    const tot = (f, from, to) => { const t = { imp: 0, rev: 0 }; eachDay(from, to, (d) => { const x = f(d); t.imp += x.imp; t.rev += x.rev; }); return t; };
    const A = tot(amDay, R.start, R.end), Ap = tot(amDay, R.prevStart, R.prevEnd);
    const S = tot(atDay, R.start, R.end), Sp = tot(atDay, R.prevStart, R.prevEnd);
    const T = { imp: A.imp + S.imp, rev: A.rev + S.rev }, Tp = { imp: Ap.imp + Sp.imp, rev: Ap.rev + Sp.rev };

    const net = (name, tab, on, data, c, q, hosts, what) => {
      const state = !on ? `<span class="pill">Not connected</span>` : data && data.__err ? '<span class="pill bad">Error</span>' : '<span class="pill good">Connected</span>';
      const body = !on
        ? `<p class="note">Add the ${esc(name)} API key on <a href="${CL.link({ src: 'am', tab: 'setup' })}">Setup</a> to see its earnings here.</p>`
        : data && data.__err
          ? `<p class="note">${esc(data.__err)}</p>`
          : `<div class="gm-big"><span class="gm-big-v">${usd(c.rev)}</span><span class="gm-big-l">earned · ${deltaHtml(c.rev, q.rev)}</span></div>
            <dl class="gm-dl">
              <div><dt>Impressions</dt><dd>${num(c.imp)} ${deltaHtml(c.imp, q.imp)}</dd></div>
              <div><dt>CPM (per 1,000)</dt><dd>${c.imp ? usd(cpm(c.rev, c.imp)) : '–'}</dd></div>
            </dl>`;
      return `<section class="card">
          <div class="card-head"><h2>${esc(name)}</h2>${state}</div>
          ${body}
          <p class="note">${esc(what)} · ${hosts.map((h) => `${CL.favicon(h)} ${esc(h.split('.')[0])}`).join(' · ') || 'no sites yet'}</p>
          <a class="link-btn" href="${CL.link({ src: 'am', tab })}">${icon('overview')}Open ${esc(name)}</a>
        </section>`;
    };
    const amHosts = [...new Set(ZONES.map((z) => z.host))], atHosts = AT.domains.map((d) => d.host);
    paint(pageHead(EYEBROW, 'All ads', `${esc(rangeText(R))} · AdMaven + Adsterra together`)
      + (!amOn && !atOn ? `<div class="banner warn">${icon('key')}<div><b>No ad network connected yet.</b> Add the AdMaven key and the Adsterra token on <a href="${CL.link({ src: 'am', tab: 'setup' })}">Setup</a>.</div></div>` : '')
      + `<div class="stat-grid">
          ${tile('Total revenue', usd(T.rev), deltaHtml(T.rev, Tp.rev))}
          ${tile('AdMaven', amOn ? usd(A.rev) : '–', amOn ? deltaHtml(A.rev, Ap.rev) : 'not connected')}
          ${tile('Adsterra', atOn ? usd(S.rev) : '–', atOn ? deltaHtml(S.rev, Sp.rev) : 'not connected')}
          ${tile('Impressions', num(T.imp), T.imp ? `CPM ${usd(cpm(T.rev, T.imp))}` : 'both networks')}
        </div>
        <div class="grid2">
          ${net('AdMaven', 'admaven', amOn, am, A, Ap, amHosts, 'Pop, push, interstitial')}
          ${net('Adsterra', 'adsterra', atOn, at, S, Sp, atHosts, 'Banners')}
        </div>`);

    const pts = [];
    eachDay(R.start, R.end, (d, dt) => {
      const a = amDay(d), s = atDay(d);
      pts.push({ iso: d, label: dt.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }), short: dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), rev: a.rev + s.rev, am: a.rev, at: s.rev, imp: a.imp + s.imp });
    });
    app.append(kpiChart({
      storeKey: 'cl_ads_metric', unit: 'day', pts,
      summary: (x) => `${usd(x.rev)} · AdMaven ${usd(x.am)} · Adsterra ${usd(x.at)}`,
      note: 'AdMaven days are GMT; Adsterra numbers can lag a few hours.',
      metrics: [
        { k: 'rev', label: 'Total revenue', value: usd(T.rev), delta: deltaHtml(T.rev, Tp.rev), fmt: usd, axis: usd },
        { k: 'am', label: 'AdMaven', value: usd(A.rev), delta: deltaHtml(A.rev, Ap.rev), fmt: usd, axis: usd },
        { k: 'at', label: 'Adsterra', value: usd(S.rev), delta: deltaHtml(S.rev, Sp.rev), fmt: usd, axis: usd },
        { k: 'imp', label: 'Impressions', value: num(T.imp), delta: deltaHtml(T.imp, Tp.imp), fmt: num, axis: compact },
      ],
    }));
  }

  // ---------- Daily revenue: one row per day, own From/To filter (defaults to "since ads started") ----------
  const RKEY = 'cl_rev_range';
  const money2 = (v) => '$' + (Number(v) || 0).toFixed(2);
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
  async function viewDaily(alive) {
    const amOn = !!getKey(), atOn = AT.hasKey();
    const F = revRange(), today = CL.iso(CL.istToday());
    const soft = (p) => p.catch((e) => ({ __err: e.message }));
    const [am, at, gr] = await Promise.all([
      amOn ? soft(daily(F.from, F.to)) : null,
      atOn ? soft(AT.daily(F.from, F.to)) : null,
      loadGameRev(),
    ]);
    if (!alive()) return;
    const rows = [];
    eachDay(F.from, F.to, (d) => {
      const g = gr[d] || { pg: 0, gm: 0 };
      const r = { date: d, am: 0, at: 0, pg: g.pg, gm: g.gm, imp: 0 };
      if (am && !am.__err) for (const z of ZONES) { const x = (am[z.id] || {})[d]; if (x) { r.am += x.rev; r.imp += x.imp; } }
      if (at && !at.__err) for (const h in at) { const x = at[h][d]; if (x) { r.at += x.rev; r.imp += x.imp; } }
      r.rev = r.am + r.at + r.pg + r.gm;
      if (r.rev || r.imp) rows.push(r);
    });
    const amActive = amOn && am && !am.__err;
    const atActive = atOn && at && !at.__err;
    const pgActive = rows.some((r) => r.pg > 0);
    const gmActive = rows.some((r) => r.gm > 0);
    const activeSources = [
      ['am', 'AdMaven', amActive],
      ['at', 'Adsterra', atActive],
      ['pg', 'Playgama', pgActive],
      ['gm', 'GameMonetize', gmActive],
    ].filter(([, , on]) => on).map(([k, l]) => [k, l]);
    const showSources = activeSources.length > 1 ? activeSources : [];
    const tot = rows.reduce((a, r) => ({ am: a.am + r.am, at: a.at + r.at, pg: a.pg + r.pg, gm: a.gm + r.gm, rev: a.rev + r.rev }), { am: 0, at: 0, pg: 0, gm: 0, rev: 0 });
    const cols = [['date', 'Report date'], ...showSources, ['rev', 'Total revenue']];
    const errs = [am && am.__err ? `AdMaven: ${am.__err}` : '', at && at.__err ? `Adsterra: ${at.__err}` : ''].filter(Boolean);
    const chip = (v, label) => `<button type="button" class="chip" data-p="${v}" aria-pressed="${F.preset === v}">${label}</button>`;
    const subParts = activeSources.map(([, l]) => l);
    const subText = `Revenue for each day · ${subParts.length ? subParts.join(' + ') : 'AdMaven'} · ads started ${esc(CL.fmtDate(SINCE))}`;

    paint(pageHead(EYEBROW, 'Daily revenue', subText, `${dashBtn} <a class="btn" href="${CL.link({ src: 'gm', tab: 'entry' })}">${icon('coin')}Games entry</a>`)
      + (!amOn && !atOn && !pgActive && !gmActive ? `<div class="banner warn">${icon('key')}<div><b>No ad network connected yet.</b> Add the API keys on <a href="${CL.link({ src: 'am', tab: 'setup' })}">Setup</a>.</div></div>` : '')
      + errs.map((e) => `<div class="banner warn">${icon('alert')}<div>${esc(e)}</div></div>`).join('')
      + `<form class="rev-filter" novalidate>
          <label>From<input type="date" name="from" min="${SINCE}" max="${today}" value="${F.from}"></label>
          <label>To<input type="date" name="to" min="${SINCE}" max="${today}" value="${F.to}"></label>
          <div class="chips">${chip('since', 'Since ' + esc(CL.fmtDate(SINCE)))}${chip('7', 'Last 7 days')}${chip('month', 'This month')}</div>
          <button class="btn" type="button" data-act="csv">${icon('download')}CSV</button>
        </form>
        <section class="card rev-card"><div class="table-wrap"><table class="rev-tbl">
          <thead><tr>${cols.map(([k, l]) => `<th data-k="${k}" class="${k === 'date' ? '' : 'num'}${revSort.k === k ? ' sorted' + (revSort.asc ? ' asc' : '') : ''}" tabindex="0" aria-sort="${revSort.k === k ? (revSort.asc ? 'ascending' : 'descending') : 'none'}">${l}</th>`).join('')}</tr></thead>
          <tbody></tbody>
          <tfoot><tr><td>Total rows ${num(rows.length)}</td>${showSources.map(([k]) => `<td class="num">${money2(tot[k])}</td>`).join('')}<td class="num">${money2(tot.rev)}</td></tr></tfoot>
        </table></div></section>
        ${tzNote}`);

    const tbody = $('.rev-tbl tbody', app);
    const draw = () => {
      const d = rows.slice().sort((a, b) => { const r = revSort.k === 'date' ? a.date.localeCompare(b.date) : a[revSort.k] - b[revSort.k]; return revSort.asc ? r : -r; });
      tbody.innerHTML = d.map((r) => `<tr><td>${ddmmyyyy(r.date)}</td>${showSources.map(([k]) => `<td class="num">${money2(r[k])}</td>`).join('')}<td class="num">${money2(r.rev)}</td></tr>`).join('')
        || `<tr><td colspan="${cols.length}" class="empty-row">No revenue in these dates yet</td></tr>`;
      $$('.rev-tbl th', app).forEach((th) => {
        const on = th.dataset.k === revSort.k;
        th.classList.toggle('sorted', on); th.classList.toggle('asc', on && revSort.asc);
        th.setAttribute('aria-sort', on ? (revSort.asc ? 'ascending' : 'descending') : 'none');
      });
    };
    const sortBy = (k) => { revSort = revSort.k === k ? { k, asc: !revSort.asc } : { k, asc: false }; draw(); };
    $$('.rev-tbl th', app).forEach((th) => {
      th.addEventListener('click', () => sortBy(th.dataset.k));
      th.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sortBy(th.dataset.k); } });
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
    $('[data-act=csv]', form).addEventListener('click', () => {
      const head = cols.map(([, l]) => l).join(',');
      const line = (r) => [ddmmyyyy(r.date), ...showSources.map(([k]) => r[k].toFixed(2)), r.rev.toFixed(2)].join(',');
      const csv = [head, ...rows.map(line), [`Total rows ${rows.length}`, ...showSources.map(([k]) => tot[k].toFixed(2)), tot.rev.toFixed(2)].join(',')].join('\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
      a.download = `ads-revenue_${F.from}_${F.to}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
  }

  async function viewCountries(R, alive) {
    const amOn = !!getKey(), atOn = AT.hasKey();
    const [lists, atRows] = await Promise.all([
      amOn ? Promise.all(ZONES.map((z) => report(z.id, 'country_code', R.start, R.end).then((rows) => rows.map((r) => ({ ...r, host: z.host }))))) : [],
      atOn ? AT.countries(R.start, R.end).catch((e) => ({ __err: e.message })) : null,
    ]);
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
    const atCard = !atOn ? ''
      : atRows && atRows.__err ? `<section class="card"><div class="card-head"><h2>Adsterra by country</h2><span class="pill bad">Error</span></div><p class="note">${esc(atRows.__err)}</p></section>`
        : '<section class="card"><div class="card-head"><h2>Adsterra by country</h2></div><div class="tbl at-tbl"></div><p class="note">Banners on the Adsterra sites.</p></section>';
    paint(pageHead(EYEBROW, 'Countries', `${esc(rangeText(R))} · CPM per country${amOn ? ' · AdMaven vs the minimum it agreed to' : ''}`)
      + (!amOn && !atOn ? `<div class="banner warn">${icon('key')}<div>Add the API keys on <a href="${CL.link({ src: 'am', tab: 'setup' })}">Setup</a> first.</div></div>` : '')
      + (amOn ? sinceNote(R)
        + (low.length ? `<div class="banner warn">${icon('alert')}<div><b>Below the agreed minimum:</b> ${low.map((r) => `${esc(r.name)} ${usd(r.cpm)} (min ${usd(r.floor)})`).join(', ')}. Send this to AdMaven.</div></div>` : '')
        + `<section class="card"><div class="card-head"><h2>AdMaven agreed minimum CPM</h2></div><p>${Object.entries(FLOORS).map(([k, v]) => `<span class="pill">${esc(countryName(k))} ${usd(v)}</span>`).join(' ')}</p></section>
        <section class="card"><div class="card-head"><h2>AdMaven by country</h2></div><div class="tbl am-tbl"></div>${tzNote}</section>` : '')
      + atCard);
    if (atCard && Array.isArray(atRows)) {
      table($('.at-tbl', app), [
        { key: 'name', label: 'Country', html: (r) => `<b>${esc(r.name)}</b> <span class="muted">${esc(r.code)}</span>` },
        { key: 'imp', label: 'Impressions', num: true, fmt: num, bar: true },
        { key: 'clk', label: 'Clicks', num: true, fmt: num },
        { key: 'rev', label: 'Revenue', num: true, fmt: usd },
        { key: 'cpm', label: 'CPM', num: true, fmt: (v, r) => (r.imp ? usd(v) : '–') },
      ], atRows.map((r) => ({ ...r, name: countryName(r.code), cpm: cpm(r.rev, r.imp) })), { sort: 'imp', search: 'Search countries', pageSize: 50 });
    }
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
    paint(pageHead(EYEBROW, 'Setup', 'AdMaven API key, Adsterra API token, zones, and what the APIs can and cannot do.', dashBtn)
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
        ${AT.setupCard()}
      </div>
      <div class="grid2">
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
        <section class="card">
          <div class="card-head"><h2>What the Adsterra API can do</h2></div>
          <ul class="gm-steps am-can">
            <li>${icon('check')}<span><b>Read statistics:</b> impressions, clicks, CPM and revenue by day, ad unit or country, for each website. This section uses it.</span></li>
            <li>${icon('x')}<span><b>Create ad units:</b> not in the API. Do it in Adsterra → Websites → <b>GET CODE</b>, then add the unit to <code>adsterra.units</code> in config.js.</span></li>
            <li>${icon('x')}<span><b>Balance and payouts:</b> see the Adsterra dashboard → Payments.</span></li>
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

    AT.bindSetup(app, (text) => { viewSetup(alive); const m = $('.at-msg', app); if (m && text) m.textContent = text; });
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
  // first day with ads per site, either network (the earlier one wins)
  const STARTED = { ...AM.started };
  for (const [h, d] of Object.entries(AT.started)) if (!STARTED[h] || d < STARTED[h]) STARTED[h] = d;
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
    if (!host) { paint(pageHead(EYEBROW, 'Before vs after ads', 'Set admaven.started / adsterra.started in config.js.'), false); return; }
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
    // keys saved from another device (Firestore keys/ads) come in first
    if (!getKey() || !AT.hasKey()) { loading('Loading ad keys…'); await ADKEYS.pull(); if (!alive()) return; }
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
    if (tab === 'admaven' && !getKey()) return viewNoKey('AdMaven');
    if (tab === 'adsterra' && !AT.hasKey()) return AT.viewNoKey(EYEBROW, 'Adsterra');
    const who = tab === 'admaven' ? 'AdMaven' : tab === 'adsterra' ? 'Adsterra' : tab === 'daily' ? 'revenue' : 'ads';
    loading(`Loading ${who}…`);
    try {
      if (tab === 'daily') await viewDaily(alive);
      else if (tab === 'countries') await viewCountries(R, alive);
      else if (tab === 'admaven') await viewOverview(R, alive);
      else if (tab === 'adsterra') await AT.viewEarnings(EYEBROW, R, alive);
      else await viewAll(R, alive);
    } catch (e) {
      if (!alive()) return;
      paint(`<div class="error">${icon('alert')}<div><b>Couldn't load ${who}.</b><br>${esc(e.message)}${e.badKey ? ` <a href="${CL.link({ src: 'am', tab: 'setup' })}">Open Setup →</a>` : ''}</div></div><button class="btn" id="retry">Try again</button>`, false);
      $('#retry').onclick = () => { cache.clear(); AT.clear(); window.dispatchEvent(new HashChangeEvent('hashchange')); };
    }
  }

  ADKEYS.pull(); // so the sidebar's connection dot is right on a new device
  window.ADMAVEN = { route, clear: () => { cache.clear(); AT.clear(); }, hasKey: () => !!getKey(), hasAdsterra: () => AT.hasKey() };
})();
