/* Users section: who uses the sites, how regularly, and what they search.
 *   #/users           Signed-in people: collection u/, one doc per person (e_<email> or u_<uid>), written by t.js
 *                     on every site that has a login (it reads the site's own Firebase sign-in on the same origin).
 *                     u/{id} = { em, nm, ph, pv, f, l, s: { <host_with_underscores>: { f, l, ll, ca, v, s, sec, lp, d: {day: views}, r: {source: visits} } } }
 *   #/users/regular   Regular visitors, signed in or not: fq (on how many days a browser has come) + new/returning (day docs).
 *   #/users/searches  What people search: Google keywords (Search Console), on-site searches (q), entry pages per
 *                     source (en) and search words passed by other engines / utm_term (sq).
 * Everything is read from Firestore / Search Console; nothing here is made up. */
(() => {
  'use strict';
  const { $, store, num, dur, esc, div, iso, addDays, istToday, fmtDate, rangeText, eachDay, columns, table, barList, favicon, icon, pageHead, loading, paint, el } = CL;
  const ADMIN = window.ADMIN_CONFIG || {};
  const OWNER = (ADMIN.ownerEmail || '').toLowerCase();
  const NAMES = ADMIN.siteNames || {};
  const app = $('#app');
  const EYEBROW = 'Users';
  const hostOf = (s) => s.replace(/_/g, '.');
  const siteName = (h) => NAMES[h] || h.split('.')[0];
  const dec = (k) => { try { return decodeURIComponent(k); } catch { return k; } };
  const istDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });
  const dayOf = (ms) => (ms ? istDay.format(new Date(ms)) : '');
  const when = (ms) => (ms ? new Date(ms).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '–');
  function ago(ms) {
    if (!ms) return '–';
    const m = Math.floor((Date.now() - ms) / 60e3);
    if (m < 2) return 'just now';
    if (m < 60) return `${m} min ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h} h ago`;
    const d = Math.floor(h / 24);
    return d === 1 ? 'yesterday' : d < 60 ? `${d} days ago` : fmtDate(dayOf(ms));
  }
  const siteHref = (host) => `https://${host}`;
  const siteChip = (host) => `<span class="u-site" title="${esc(host)}">${favicon(host)}<span>${esc(siteName(host))}</span></span>`;

  // ---------- signed-in people ----------
  let ucache = null;
  function getUsers() {
    if (!ucache) {
      ucache = OWN.db().collection('u').get().then((snap) => {
        const out = [];
        snap.forEach((d) => out.push({ id: d.id, ...d.data() }));
        return out;
      }).catch((e) => { ucache = null; throw e; });
    }
    return ucache;
  }

  // Status from the days a person was active in the last 30 days (IST), across the sites in view.
  const STATUS = {
    regular: ['Regular', 'p1', 'Active on 4 or more of the last 30 days'],
    returning: ['Returning', 'p23', 'Active on 2–3 of the last 30 days'],
    once: ['One-time', 'deep', 'Came on one day only, so far'],
    occasional: ['Occasional', 'deep', 'Came on several days before, but only once in the last 30 days'],
    inactive: ['Stopped coming', 'none', 'No visit in the last 30 days'],
  };
  const statusPill = (k) => `<span class="gp ${STATUS[k][1]}" title="${esc(STATUS[k][2])}">${STATUS[k][0]}</span>`;

  function shape(u, R, host) {
    const today = iso(istToday()), from30 = iso(addDays(istToday(), -29));
    const sites = Object.entries(u.s || {})
      .map(([k, s]) => ({ ...s, site: k, host: hostOf(k), dayMap: s.d || {}, days: Object.keys(s.d || {}).sort() }))
      .filter((s) => !host || s.host === host);
    if (!sites.length) return null;
    const dayViews = {};
    sites.forEach((s) => { for (const d in s.dayMap) dayViews[d] = (dayViews[d] || 0) + (s.dayMap[d] || 0); });
    const days = Object.keys(dayViews).sort();
    const inRange = days.filter((d) => d >= R.start && d <= R.end);
    const d30 = days.filter((d) => d >= from30 && d <= today).length;
    const first = Math.min(...sites.map((s) => s.f || Infinity));
    const last = Math.max(...sites.map((s) => s.l || 0));
    const status = !last || Date.now() - last > 30 * 864e5 ? 'inactive'
      : d30 >= 4 ? 'regular' : d30 >= 2 ? 'returning' : days.length <= 1 ? 'once' : 'occasional';
    const em = String(u.em || '').toLowerCase();
    return {
      id: u.id, em, nm: u.nm || '', ph: u.ph || '', pv: u.pv || '', me: !!OWNER && em === OWNER,
      sites: sites.sort((a, b) => (b.l || 0) - (a.l || 0)),
      siteCount: sites.length, siteNames: sites.map((s) => s.host).join(' '),
      first: isFinite(first) ? first : 0, last, firstDay: dayOf(isFinite(first) ? first : 0),
      days, dayViews, daysAll: days.length, daysRange: inRange.length, d30,
      viewsRange: inRange.reduce((a, d) => a + dayViews[d], 0),
      views: sites.reduce((a, s) => a + (s.v || 0), 0),
      visits: sites.reduce((a, s) => a + (s.s || 0), 0),
      sec: sites.reduce((a, s) => a + (s.sec || 0), 0),
      status, statusSort: ['regular', 'returning', 'occasional', 'once', 'inactive'].indexOf(status),
      name: (u.nm || em || u.id) + ' ' + em,
    };
  }
  function avatar(p) {
    if (p.ph) return `<img src="${esc(p.ph)}" alt="" referrerpolicy="no-referrer" loading="lazy">`;
    return esc((p.nm || p.em || '?').trim().charAt(0).toUpperCase());
  }
  const PROVIDERS = { 'google.com': 'Google', password: 'Email', 'github.com': 'GitHub', 'facebook.com': 'Facebook', phone: 'Phone', 'apple.com': 'Apple', updates: 'Updates form' };
  // the page a person made on a site with pages (au/ pg = username, pt = page title, from codeloveDaily)
  const PAGE_URL = {
    'linkinbio.codelove.in': (u) => `https://linkinbio.codelove.in/u/${encodeURIComponent(u)}`,
    'minisites.codelove.in': (u) => `https://minisites.codelove.in/${encodeURIComponent(u)}`,
  };
  function pageLine(p) {
    if (!p.pages || !p.pages.length) return '';
    return p.pages.map((x) => {
      const url = x.pg && PAGE_URL[x.src] ? PAGE_URL[x.src](x.pg) : '';
      const label = esc(x.pt || x.pg) + (x.pt && x.pg ? ` <span class="u-pg-id">/${esc(x.pg)}</span>` : '');
      return `<span class="note u-pg">Page: ${url ? `<a href="${esc(url)}" target="_blank" rel="noopener">${label}</a>` : label}</span>`;
    }).join('');
  }
  function personCell(p) {
    return `<span class="u-person"><span class="acct-av-sm">${avatar(p)}</span><span class="u-txt"><b>${esc(p.nm || p.em || 'No name')}${p.me ? ' <span class="u-me">You</span>' : ''}</b>`
      + `<span class="note">${esc(p.em || p.id)}${p.pv ? ` · ${esc(PROVIDERS[p.pv] || p.pv)}` : ''}</span>${pageLine(p)}</span></span>`;
  }
  // Last 30 days as small squares: filled = active that day (darker = more page views).
  function strip(p) {
    const out = [];
    for (let i = 29; i >= 0; i--) {
      const d = iso(addDays(istToday(), -i)), v = p.dayViews[d] || 0;
      out.push(`<i class="${v ? (v >= 10 ? 'on3' : v >= 4 ? 'on2' : 'on1') : ''}" title="${esc(fmtDate(d))}: ${v ? num(v) + ' page views' : 'no visit'}"></i>`);
    }
    return `<span class="u-strip" aria-label="Active on ${p.d30} of the last 30 days">${out.join('')}</span>`;
  }
  function personDetail(p) {
    const rows = p.sites.map((s) => {
      const src = Object.entries(s.r || {}).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${esc(dec(k))} (${num(v)})`).join(', ');
      return `<tr><td>${siteChip(s.host)}</td><td>${esc(when(s.f))}</td><td>${esc(ago(s.l))}</td><td>${s.ll ? esc(when(s.ll)) : '<span class="muted">–</span>'}</td>`
        + `<td class="num">${num(s.days.length)}</td><td class="num">${num(s.s || 0)}</td><td class="num">${num(s.v || 0)}</td><td class="num">${dur(s.sec || 0)}</td>`
        + `<td class="path">${s.lp ? `<a href="${esc(siteHref(s.host) + s.lp)}" target="_blank" rel="noopener">${esc(s.lp)}</a>` : '–'}</td><td>${src || '<span class="muted">–</span>'}</td></tr>`;
    }).join('');
    return `<div class="u-detail"><div class="u-detail-head"><span>Last 30 days</span>${strip(p)}<span class="note">${num(p.d30)} active ${p.d30 === 1 ? 'day' : 'days'} · ${num(p.daysAll)} in total since ${esc(p.firstDay ? fmtDate(p.firstDay) : '–')}</span></div>
      <table class="mini"><thead><tr><th>Site</th><th>First seen</th><th>Last seen</th><th>Last login</th><th class="num">Days</th><th class="num">Visits</th><th class="num">Views</th><th class="num">Time</th><th>Last page</th><th>Came from</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }

  const FILTERS = [
    ['all', 'Everyone', () => true],
    ['range', 'Active in range', (p) => p.daysRange > 0],
    ['new', 'New in range', (p, R) => p.firstDay >= R.start && p.firstDay <= R.end],
    ['regular', 'Regular', (p) => p.status === 'regular'],
    ['returning', 'Returning', (p) => p.status === 'returning'],
    ['once', 'One-time', (p) => p.status === 'once' || p.status === 'occasional'],
    ['inactive', 'Stopped coming', (p) => p.status === 'inactive'],
  ];

  async function viewPeople(R, alive, host) {
    const raw = await getUsers();
    if (!alive()) return;
    const hideMe = store.get('cl_users_hide_me') !== '0';
    const everyone = raw.map((u) => shape(u, R, host)).filter(Boolean);
    const people = everyone.filter((p) => !(hideMe && p.me));
    const meCount = everyone.length - people.length;
    const inR = (p) => p.daysRange > 0, isNew = (p) => p.firstDay >= R.start && p.firstDay <= R.end;
    const title = host ? `Signed-in people · ${esc(host)}` : 'Signed-in people';
    paint(pageHead(EYEBROW, title, `${rangeText(R)} · ${num(people.length)} ${people.length === 1 ? 'person has' : 'people have'} signed in${host ? '' : ' on your sites'}`));

    if (!everyone.length) {
      app.insertAdjacentHTML('beforeend', `<section class="card setup-card"><div class="card-head"><h2>No signed-in visits recorded yet</h2></div>
        <p class="note">The tracker (t.js) now notices when someone is signed in on a site with a Firebase login (Link in Bio, UTubeFlow, Minisites, Webly) and saves who they are, which sites they use and on which days.</p>
        <ul class="note"><li>People show up here on their <b>next visit</b> after the new t.js is live. Earlier sign-ins can't be seen from here.</li>
        <li>The database rules must include the <code>u/</code> collection (<code>firebase deploy --only firestore:rules</code> in admin-codelove).</li>
        <li>A site with another kind of login can call <code>window.clUser({ uid, email, name, photo })</code> after sign-in.</li></ul></section>`);
      return;
    }

    const regular = people.filter((p) => p.status === 'regular').length;
    app.insertAdjacentHTML('beforeend', `<div class="stat-grid">
      <div class="stat"><span class="stat-label">Signed-in people</span><span class="stat-value">${num(people.length)}</span><span class="stat-sub">all time${meCount ? ` · you hidden` : ''}</span></div>
      <div class="stat"><span class="stat-label">Active in range</span><span class="stat-value">${num(people.filter(inR).length)}</span><span class="stat-sub">${esc(rangeText(R))}</span></div>
      <div class="stat"><span class="stat-label">New in range</span><span class="stat-value">${num(people.filter(isNew).length)}</span><span class="stat-sub">first seen in range</span></div>
      <div class="stat"><span class="stat-label">Regular</span><span class="stat-value">${num(regular)}</span><span class="stat-sub">4+ days in the last 30</span></div>
      <div class="stat"><span class="stat-label">Stopped coming</span><span class="stat-value">${num(people.filter((p) => p.status === 'inactive').length)}</span><span class="stat-sub">no visit in 30 days</span></div>
    </div>`);

    await newSignupsCard(raw, host, hideMe);
    if (!alive()) return;

    // signed-in people per day in the range
    const perDay = [];
    eachDay(R.start, R.end, (d, dt) => {
      const n = people.filter((p) => p.dayViews[d]).length;
      perDay.push({ label: dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), tip: fmtDate(d), value: n });
    });
    if (perDay.length > 1) {
      const c = el('section', 'card', '<div class="card-head"><h2>Signed-in people per day</h2><span class="note">IST</span></div><div class="chart cols"></div>');
      app.append(c);
      columns($('.chart', c), perDay.length > 92 ? perDay.slice(-92) : perDay, (v) => `${num(v)} ${v === 1 ? 'person' : 'people'}`);
    }

    // people table with filter chips
    let f = store.get('cl_users_filter') || 'all';
    if (!FILTERS.some((x) => x[0] === f)) f = 'all';
    const card = el('section', 'card', `<div class="card-head"><h2>People</h2><label class="u-toggle"><input type="checkbox" id="uHideMe"${hideMe ? ' checked' : ''}> Hide me (${esc(OWNER || 'owner')})</label></div><div class="chips" role="group" aria-label="Filter people"></div><div class="tbl"></div>
      <p class="note">Click a person to see each site they use, their last login, last page and where they came from. <b>Regular</b> = active on 4+ of the last 30 days · <b>Returning</b> = 2–3 days · <b>Stopped coming</b> = no visit in 30 days. Days are in IST.</p>`);
    app.append(card);
    const cols = [
      { key: 'name', label: 'Person', html: personCell },
      { key: 'siteNames', label: 'Sites', html: (p) => `<span class="u-sites">${p.sites.map((s) => siteChip(s.host)).join('')}</span>` },
      { key: 'statusSort', label: 'Status', num: true, lowFirst: true, html: (p) => statusPill(p.status) },
      { key: 'd30', label: 'Last 30 days', num: true, html: (p) => `<span class="u-d30">${strip(p)}<b>${num(p.d30)}</b></span>` },
      { key: 'daysRange', label: 'Days in range', num: true, fmt: num },
      { key: 'last', label: 'Last seen', num: true, html: (p) => `<span title="${esc(when(p.last))}">${esc(ago(p.last))}</span>` },
      { key: 'first', label: 'First seen', num: true, lowFirst: true, html: (p) => `<span title="${esc(when(p.first))}">${esc(p.firstDay ? fmtDate(p.firstDay) : '–')}</span>` },
      { key: 'visits', label: 'Visits', num: true, fmt: num },
      { key: 'views', label: 'Views', num: true, fmt: num, bar: true },
      { key: 'sec', label: 'Time', num: true, fmt: dur },
    ];
    const drawChips = () => {
      $('.chips', card).innerHTML = FILTERS.map(([k, label, fn]) => `<button type="button" class="chip" data-f="${k}" aria-pressed="${k === f}">${esc(label)}<span class="chip-n">${num(people.filter((p) => fn(p, R)).length)}</span></button>`).join('');
      card.querySelectorAll('.chip').forEach((b) => b.addEventListener('click', () => { f = b.dataset.f; store.set('cl_users_filter', f); drawChips(); drawTable(); }));
    };
    const drawTable = () => {
      const fn = FILTERS.find((x) => x[0] === f)[2];
      table($('.tbl', card), cols, people.filter((p) => fn(p, R)), { sort: 'last', search: 'Search name, email or site', expand: personDetail, rowKey: (p) => p.id });
    };
    drawChips(); drawTable();
    $('#uHideMe', card).addEventListener('change', (e) => { store.set('cl_users_hide_me', e.target.checked ? '1' : '0'); window.dispatchEvent(new HashChangeEvent('hashchange')); });

    // per site
    if (!host) {
      const by = {};
      for (const p of people) for (const s of p.sites) {
        const b = (by[s.host] ||= { host: s.host, people: 0, active: 0, fresh: 0, regular: 0, views: 0, sec: 0 });
        const from30 = iso(addDays(istToday(), -29));
        b.people++;
        if (s.days.some((d) => d >= R.start && d <= R.end)) b.active++;
        const fd = dayOf(s.f);
        if (fd >= R.start && fd <= R.end) b.fresh++;
        if (s.days.filter((d) => d >= from30).length >= 4) b.regular++;
        b.views += s.v || 0; b.sec += s.sec || 0;
      }
      const sc = el('section', 'card', '<div class="card-head"><h2>Logins by site</h2><span class="note">Regular = 4+ days on that site in the last 30</span></div><div class="tbl"></div>');
      app.append(sc);
      table($('.tbl', sc), [
        { key: 'host', label: 'Site', html: (r) => `<span class="site-cell">${favicon(r.host)}<a href="${CL.link({ src: 'usr', tab: 'overview', site: r.host })}">${esc(r.host)}</a></span>` },
        { key: 'people', label: 'People', num: true, fmt: num, bar: true },
        { key: 'active', label: 'Active in range', num: true, fmt: num },
        { key: 'fresh', label: 'New in range', num: true, fmt: num },
        { key: 'regular', label: 'Regular', num: true, fmt: num },
        { key: 'views', label: 'Views', num: true, fmt: num },
        { key: 'sec', label: 'Time', num: true, fmt: dur },
      ], Object.values(by), { sort: 'people' });
    }
  }

  // New sign-ups: accounts first seen in the last NEW_DAYS days, newest first. "First seen" is the Firebase account
  // creation time from the imported lists (au/) or, for people the tracker saw, their first signed-in visit (u/).
  const NEW_DAYS = 14;
  async function newSignupsCard(raw, host, hideMe) {
    const [docs, wlog] = await Promise.all([getAuthDocs().catch(() => []), getWelcomeLog()]);
    const wby = {};
    wlog.forEach((x) => { const e = String(x.e || '').toLowerCase(); if (!wby[e] || x.at > wby[e].at) wby[e] = x; });
    const since = Date.now() - NEW_DAYS * 864e5;
    const list = mergeEmails(docs, raw)
      .filter((p) => p.first >= since && !(hideMe && p.me) && (!host || p.srcs.has(host)))
      .map((p) => ({ ...p, welcome: wby[p.em] || null, welcomeAt: (wby[p.em] && wby[p.em].at) || 0 }));
    const card = el('section', 'card', `<div class="card-head"><h2>New sign-ups</h2><span class="note">last ${NEW_DAYS} days · ${num(list.length)} ${list.length === 1 ? 'person' : 'people'} · newest first</span></div><div class="tbl"></div>
      <p class="note">Signed up = when the account was made (from the imported Firebase lists), or the first signed-in visit the tracker saw. Import the users file on <a href="${CL.link({ src: 'usr', tab: 'emails' })}">Emails</a> to catch sign-ups that haven't come back yet.</p>`);
    app.append(card);
    table($('.tbl', card), [
      { key: 'name', label: 'Person', html: (p) => personCell({ ...p, pv: '', id: p.em }) },
      { key: 'sitesText', label: 'Site', html: (p) => `<span class="u-sites">${p.srcList.map(srcChip).join('')}</span>` },
      { key: 'first', label: 'Signed up', num: true, html: (p) => `<span title="${esc(when(p.first))}">${esc(ago(p.first))}</span>` },
      { key: 'provText', label: 'Login with', html: (p) => esc(p.provText || '–') },
      { key: 'welcomeAt', label: 'Welcome mail', num: true, html: (p) => (p.welcome ? `<span class="pill good" title="${esc(p.welcome.s || '')}">Sent ${esc(ago(p.welcome.at))}</span>` : '<span class="muted">Not sent</span>') },
    ], list, { sort: 'first', pageSize: 20 });
  }

  // ---------- regular visitors (everyone, signed in or not) ----------
  const FQ = [['1', 'First day'], ['2-3', '2–3 days'], ['4-7', '4–7 days'], ['8-14', '8–14 days'], ['15-30', '15–30 days'], ['31+', '31+ days']];
  const fqRegular = (m) => (m['4-7'] || 0) + (m['8-14'] || 0) + (m['15-30'] || 0) + (m['31+'] || 0);
  const fqTotal = (m) => FQ.reduce((a, [k]) => a + (m[k] || 0), 0);

  async function viewRegular(R, alive, host) {
    const L = OWN.lib;
    const sites = host ? await L.load(R, L.siteOf(host)) : await L.load(R);
    if (!alive()) return;
    const c = L.sumT(sites, 'cur'), fq = L.sumG(sites, 'fq');
    const ret = Math.max(0, c.u - c.n), fqT = fqTotal(fq);
    paint(pageHead(EYEBROW, host ? `Regular visitors · ${esc(host)}` : 'Regular visitors', `${rangeText(R)} · everyone who visits, signed in or not`));
    const notice = L.botNoticeBar(sites);
    if (notice) app.append(notice);
    app.insertAdjacentHTML('beforeend', `<div class="stat-grid">
      <div class="stat"><span class="stat-label">Visitors</span><span class="stat-value">${num(c.u)}</span><span class="stat-sub">unique per site per day, added up</span></div>
      <div class="stat"><span class="stat-label">New visitors</span><span class="stat-value">${num(c.n)}</span><span class="stat-sub">first time on that site</span></div>
      <div class="stat"><span class="stat-label">Returning</span><span class="stat-value">${num(ret)}</span><span class="stat-sub">${c.u ? Math.round(div(ret, c.u) * 100) + '% of visitors' : '–'}</span></div>
      <div class="stat"><span class="stat-label">Regulars</span><span class="stat-value">${num(fqRegular(fq))}</span><span class="stat-sub">${fqT ? `came on 4+ days · ${Math.round(div(fqRegular(fq), fqT) * 100)}%` : 'counting starts with the new tracker'}</span></div>
    </div>`);
    const g = el('div', 'grid2');
    g.insertAdjacentHTML('beforeend', barList('How many days visitors have come', FQ.map(([k, label]) => ({ name: label, value: fq[k] || 0 })), num, { total: fqT }));
    const perDay = [];
    eachDay(R.start, R.end, (d, dt) => {
      let u = 0, n = 0;
      sites.forEach((s) => { const t = s.daily[d]; if (t) { u += t.u || 0; n += t.n || 0; } });
      perDay.push({ label: dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), tip: `${fmtDate(d)} · ${num(n)} new`, value: Math.max(0, u - n) });
    });
    const ch = el('section', 'card', '<div class="card-head"><h2>Returning visitors per day</h2></div><div class="chart cols"></div>');
    g.append(ch);
    app.append(g);
    columns($('.chart', ch), perDay.length > 92 ? perDay.slice(-92) : perDay, (v) => `${num(v)} returning`);
    app.insertAdjacentHTML('beforeend', `<p class="note" style="margin:-8px 0 20px">Each visitor is counted once per site per day, in the bucket for how many different days that browser has opened the site so far (counting from when the new tracker went live). No cookies; one random id in localStorage.</p>`);
    if (!host) {
      const rows = sites.map((s) => ({
        host: s.host, u: s.cur.u, n: s.cur.n, ret: Math.max(0, s.cur.u - s.cur.n),
        pct: s.cur.u ? div(Math.max(0, s.cur.u - s.cur.n), s.cur.u) : null, reg: fqRegular(s.fq), regPct: fqTotal(s.fq) ? div(fqRegular(s.fq), fqTotal(s.fq)) : null,
      })).filter((r) => r.u);
      const sc = el('section', 'card', '<div class="card-head"><h2>By site</h2><span class="note">Click a site for its numbers</span></div><div class="tbl"></div>');
      app.append(sc);
      const pctF = (v) => (v == null ? '–' : Math.round(v * 100) + '%');
      table($('.tbl', sc), [
        { key: 'host', label: 'Site', html: (r) => `<span class="site-cell">${favicon(r.host)}<a href="${CL.link({ src: 'usr', tab: 'regular', site: r.host })}">${esc(r.host)}</a></span>` },
        { key: 'u', label: 'Visitors', num: true, fmt: num, bar: true },
        { key: 'n', label: 'New', num: true, fmt: num },
        { key: 'ret', label: 'Returning', num: true, fmt: num },
        { key: 'pct', label: 'Returning %', num: true, fmt: pctF },
        { key: 'reg', label: 'Regulars (4+ days)', num: true, fmt: num },
        { key: 'regPct', label: 'Regulars %', num: true, fmt: pctF },
      ], rows, { sort: 'u' });
    }
  }

  // ---------- what people search ----------
  const kwLink = (q) => `<a href="https://www.google.com/search?q=${encodeURIComponent(q)}" target="_blank" rel="noopener" title="Open this search on Google">${esc(q)}</a>`;
  const splitKey = (k) => { const s = dec(k), i = s.indexOf(' :: '); return i >= 0 ? [s.slice(0, i), s.slice(i + 4)] : ['', s]; };

  async function googleCard(R, alive, host) {
    const card = el('section', 'card', '<div class="card-head"><h2>Google searches that brought people</h2></div><div class="tbl"></div>');
    app.append(card);
    const body = $('.tbl', card);
    if (!window.GSC || !GSC.signedIn()) {
      body.innerHTML = `<p class="note" style="margin:0">Google never tells a website the words someone typed, so these come only from <b>Search Console</b>. <a href="${CL.link({ src: 'gsc', tab: 'overview', site: host })}">Connect Google Search</a> once (same Google sign-in as the Google Search section), then come back here.</p>`;
      return;
    }
    body.innerHTML = '<div class="loading"><span class="spinner"></span>Loading Search Console…</div>';
    try {
      const L = GSC.lib, TR = L.targetRange(R);
      const { sites } = await L.resolve(host || undefined);
      const rows = (await Promise.all(sites.map((s) => L.keywords(s, TR).catch(() => [])))).flat();
      if (!alive()) return;
      const head = card.querySelector('.card-head');
      head.insertAdjacentHTML('beforeend', `<span class="note">${esc(rangeText(TR))} · Search Console is 2–3 days late${TR.start !== R.start ? ', so at least 28 days are shown' : ''}</span>`);
      const cols = [];
      if (!host) cols.push({ key: 'host', label: 'Site', html: (r) => `<span class="site-cell">${favicon(r.host)}${esc(r.host)}</span>` });
      cols.push(
        { key: 'query', label: 'What they searched on Google', cls: 'kw', html: (r) => kwLink(r.query) },
        { key: 'clicks', label: 'Came to the site', num: true, fmt: num, bar: true },
        { key: 'impr', label: 'Saw it in Google', num: true, fmt: num },
        { key: 'pos', label: 'Avg position', num: true, lowFirst: true, fmt: (v) => (v ? v.toFixed(1) : '–') },
      );
      table(body, cols, rows, { sort: 'clicks', search: 'Search keyword or site' });
      card.insertAdjacentHTML('beforeend', '<p class="note">"Came to the site" = clicks from Google. Rare searches Google keeps private are left out.</p>');
    } catch (e) {
      if (!alive()) return;
      body.innerHTML = `<p class="note" style="margin:0">Couldn't load Search Console: ${esc(e.message)}. Open <a href="${CL.link({ src: 'gsc', tab: 'overview' })}">Google Search</a> to reconnect.</p>`;
    }
  }

  async function viewSearches(R, alive, host) {
    const L = OWN.lib;
    const sites = host ? await L.load(R, L.siteOf(host)) : await L.load(R);
    if (!alive()) return;
    paint(pageHead(EYEBROW, host ? `What people search · ${esc(host)}` : 'What people search', `${rangeText(R)} · Google keywords, searches on your sites, and the page people land on from each source`));

    // on-site searches
    const q = [];
    sites.forEach((s) => { for (const k in s.q) q.push({ host: s.host, term: dec(k), n: s.q[k] }); });
    // entry pages per source
    const en = [];
    sites.forEach((s) => { for (const k in s.en) { const [src, page] = splitKey(k); en.push({ host: s.host, src, page, n: s.en[k] }); } });
    // other search words (utm_term, engines that pass them)
    const sq = [];
    sites.forEach((s) => { for (const k in s.sq) { const [src, term] = splitKey(k); sq.push({ host: s.host, src, term, n: s.sq[k] }); } });

    if (!q.length && !en.length) {
      app.insertAdjacentHTML('beforeend', `<div class="banner">${icon('info')}<div>Searches on your sites and landing pages are counted from when the new tracker (t.js) went live. If this stays empty after that, check that the database rules allow the new fields (<code>firebase deploy --only firestore:rules</code>).</div></div>`);
    }

    await googleCard(R, alive, host);
    if (!alive()) return;

    const qc = el('section', 'card', '<div class="card-head"><h2>Searched on your sites</h2><span class="note">Typed in a site\'s own search box, or ?q= in its URL</span></div><div class="tbl"></div>');
    app.append(qc);
    const qCols = [];
    if (!host) qCols.push({ key: 'host', label: 'Site', html: (r) => `<span class="site-cell">${favicon(r.host)}${esc(r.host)}</span>` });
    qCols.push({ key: 'term', label: 'Search', cls: 'kw' }, { key: 'n', label: 'Times', num: true, fmt: num, bar: true });
    table($('.tbl', qc), qCols, q, { sort: 'n', search: 'Search words' });

    // landing pages, with a source filter
    const srcTotals = {};
    en.forEach((r) => (srcTotals[r.src] = (srcTotals[r.src] || 0) + r.n));
    const srcs = Object.entries(srcTotals).sort((a, b) => b[1] - a[1]);
    let pick = store.get('cl_users_src') || 'google';
    if (pick !== 'all' && !srcTotals[pick]) pick = 'all';
    const ec = el('section', 'card', '<div class="card-head"><h2>Where people land, by source</h2><span class="note">First page of each visit</span></div><div class="chips" role="group" aria-label="Source"></div><div class="tbl"></div>');
    app.append(ec);
    const eCols = [];
    if (!host) eCols.push({ key: 'host', label: 'Site', html: (r) => `<span class="site-cell">${favicon(r.host)}${esc(r.host)}</span>` });
    eCols.push(
      { key: 'src', label: 'Came from' },
      { key: 'page', label: 'Landing page', cls: 'path', html: (r) => `<a href="https://${esc(r.host)}${esc(r.page)}" target="_blank" rel="noopener">${esc(r.page)}</a>` },
      { key: 'n', label: 'Visits', num: true, fmt: num, bar: true },
    );
    const drawEn = () => {
      $('.chips', ec).innerHTML = [['all', 'All sources', en.reduce((a, r) => a + r.n, 0)], ...srcs.slice(0, 10)].map(([k, a, b]) => {
        const label = typeof a === 'string' ? a : k, n = typeof a === 'string' ? b : a;
        return `<button type="button" class="chip" data-s="${esc(k)}" aria-pressed="${k === pick}">${esc(label)}<span class="chip-n">${num(n)}</span></button>`;
      }).join('');
      ec.querySelectorAll('.chip').forEach((b) => b.addEventListener('click', () => { pick = b.dataset.s; store.set('cl_users_src', pick); drawEn(); }));
      table($('.tbl', ec), eCols, pick === 'all' ? en : en.filter((r) => r.src === pick), { sort: 'n', search: 'Search page or source' });
    };
    drawEn();

    if (sq.length) {
      const sc = el('section', 'card', '<div class="card-head"><h2>Search words passed by other sources</h2><span class="note">utm_term, Bing/Yahoo/other engines when they pass it</span></div><div class="tbl"></div>');
      app.append(sc);
      const sCols = [];
      if (!host) sCols.push({ key: 'host', label: 'Site', html: (r) => `<span class="site-cell">${favicon(r.host)}${esc(r.host)}</span>` });
      sCols.push({ key: 'src', label: 'Source' }, { key: 'term', label: 'Words', cls: 'kw' }, { key: 'n', label: 'Visits', num: true, fmt: num, bar: true });
      table($('.tbl', sc), sCols, sq, { sort: 'n' });
    }
  }

  // ---------- emails: everyone who ever signed in, from Firebase Authentication + the tracker ----------
  // au/{projectId} = { name, at, users: [{ e, n, ph, p, v, c, l, d? }] }, imported from the file that
  // scripts/export-firebase-users.mjs writes (Firebase Auth of every project). u/ (t.js) adds people seen since.
  const AUTH = ADMIN.authProjects || {};
  const isHost = (s) => /\.[a-z]{2,}$/.test(s) && !/\s/.test(s);
  const srcChip = (label) => (isHost(label) ? siteChip(label) : `<span class="u-site"><span>${esc(label)}</span></span>`);
  const srcName = (label) => (isHost(label) ? siteName(label) : label);
  let acache = null;
  function getAuthDocs() {
    if (!acache) {
      acache = OWN.db().collection('au').get().then((snap) => {
        const out = [];
        snap.forEach((d) => out.push({ id: d.id, ...d.data() }));
        return out;
      }).catch((e) => { acache = null; throw e; });
    }
    return acache;
  }
  const HIDDEN = new Set(ADMIN.emailsHidden || []);
  function mergeEmails(docs, tracked) {
    const by = new Map();
    const add = (em, o) => {
      em = String(em || '').trim().toLowerCase();
      if (!em || !em.includes('@') || HIDDEN.has(o.src)) return;
      const p = by.get(em) || { em, nm: '', ph: '', srcs: new Set(), srcLast: {}, prov: new Set(), pages: [], first: 0, last: 0, v: false, off: false };
      if (!p.nm && o.nm) p.nm = o.nm;
      if ((o.pg || o.pt) && !p.pages.some((x) => x.src === o.src && x.pg === o.pg)) p.pages.push({ src: o.src, pg: o.pg || '', pt: o.pt || '' });
      if (!p.ph && o.ph) p.ph = o.ph;
      p.srcs.add(o.src);
      p.srcLast[o.src] = Math.max(p.srcLast[o.src] || 0, o.l || o.c || 0);
      String(o.p || '').split(',').filter(Boolean).forEach((x) => p.prov.add(PROVIDERS[x] || x));
      if (o.c && (!p.first || o.c < p.first)) p.first = o.c;
      if (o.l && o.l > p.last) p.last = o.l;
      if (o.v) p.v = true;
      if (o.d) p.off = true;
      by.set(em, p);
    };
    for (const d of docs) {
      const src = AUTH[d.id];
      if (!src) continue;
      for (const u of d.users || []) add(u.e, { nm: u.n, ph: u.ph, p: u.p, c: u.c, l: u.l, v: u.v, d: u.d, pg: u.pg, pt: u.pt, src });
    }
    for (const u of tracked) {
      for (const [k, s] of Object.entries(u.s || {})) add(u.em, { nm: u.nm, ph: u.ph, p: u.pv, c: s.f, l: s.l, v: u.pv !== 'updates', src: hostOf(k) }); // a typed-in address is not checked
    }
    return [...by.values()].map((p) => ({
      ...p, me: !!OWNER && p.em === OWNER, srcList: [...p.srcs].sort((a, b) => (p.srcLast[b] || 0) - (p.srcLast[a] || 0)), provText: [...p.prov].join(', '),
      sitesText: [...p.srcs].map(srcName).join(' '), name: `${p.nm} ${p.em} ${p.pages.map((x) => `${x.pt} ${x.pg}`).join(' ')}`,
    }));
  }
  const csvCell = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
  function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  async function importFile(file, status) {
    const data = JSON.parse(await file.text());
    if (!data || typeof data.projects !== 'object') throw new Error('This is not the file from scripts/export-firebase-users.mjs.');
    const db = OWN.db(), at = Date.now();
    let n = 0;
    for (const [id, p] of Object.entries(data.projects)) {
      if (!/^[a-z0-9-]{3,40}$/.test(id) || !AUTH[id]) continue;
      const users = (p.users || []).filter((u) => u && (u.e || u.n)).map((u) => {
        const o = { e: String(u.e || '').toLowerCase().slice(0, 120), n: String(u.n || '').slice(0, 80), ph: String(u.ph || '').slice(0, 400), p: String(u.p || '').slice(0, 60), v: !!u.v, c: Number(u.c) || 0, l: Number(u.l) || 0 };
        if (u.d) o.d = true;
        return o;
      });
      status(`Saving ${id} (${users.length})…`);
      await db.collection('au').doc(id).set({ name: String(p.name || id).slice(0, 80), at, users });
      n += users.length;
    }
    acache = null;
    return n;
  }

  // ---------- sending mail (gowtham@codelove.in via Zoho, through the codeloveSendMail function) ----------
  // ml/{key} = { e, at, s, n }: when each person was last mailed (owner-only), so nobody gets the same mail twice by mistake.
  const MAIL_API = ADMIN.mailApi || '';
  const MAIL_FROM = ADMIN.mailFrom || '';
  const mlKey = (em) => 'e_' + em.toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 140);
  let mcache = null;
  function getMailLog() {
    if (!mcache) {
      mcache = OWN.db().collection('ml').get().then((snap) => {
        const out = {};
        snap.forEach((d) => { const x = d.data(); if (x.e) out[x.e] = x; });
        return out;
      }).catch(() => ({}));
    }
    return mcache;
  }
  // One template per site: people who signed in on Link in Bio get the Link in Bio mail, and so on.
  // Edits are kept in this browser (localStorage cl_mail_tpl_<site>); "Reset" brings the default back.
  const LINKS = ADMIN.sourceLinks || {};
  const siteLink = (label) => LINKS[label] || (isHost(label) ? `https://${label}` : 'https://codelove.in');
  // Default mail for a site's people. The signature ends with the site's own link, then codelove.in.
  function defaultTpl(label) {
    const name = label === 'all' ? '{site}' : srcName(label);
    return {
      subject: `New on ${name}: a fresh feature for you 🎉`,
      body: `Hi {name},\n\nThanks for using ${name}! We have just released a new feature on ${name}, and it is live now. 🎉\n\nOpen ${name} and try it:\n{link}\n\nThis is only the start. We can make ${name} even better with your ideas: what should we add or improve next? Just reply to this mail. I read every reply.\n\nThanks,\nGowtham\n{link}\nhttps://codelove.in`,
    };
  }
  // People who only typed their email in a site's "Get updates" box (no account). They get their own mail:
  // "thanks, you're on the list" + one question, instead of the "new feature" mail meant for signed-in people.
  const isUpd = (p) => p.prov.has(PROVIDERS.updates) && p.prov.size === 1;
  // what each site's updates box promised, and the one question to ask them back
  const UPD_WHAT = {
    'codelove.in': ['new free tools', 'what tool were you looking for when you came to CodeLove?'],
    'videomaker.codelove.in': ['new characters, voices and video styles', 'what kind of videos are you making? Shorts, stories, kids videos or something else?'],
    'games.codelove.in': ['new free 3D games', 'which game did you like most, and what kind of game should we make next?'],
    'voltarc.codelove.in': ['the best new games', 'what kind of games do you like to play most?'],
    'javaplay.codelove.in': ['new classic Java games', 'which old Java game do you miss most? We will try to add it.'],
    'apps.codelove.in': ['new free apps and games', 'what app would make your day easier?'],
  };
  function defaultUpdTpl(label) {
    const name = label === 'all' ? '{site}' : srcName(label);
    const [what, ask] = UPD_WHAT[label] || [`new features on ${name}`, `what would you like to see on ${name} next?`];
    const sign = label === 'codelove.in' ? 'Thanks,\nGowtham\nhttps://codelove.in' : 'Thanks,\nGowtham\n{link}\nhttps://codelove.in';
    return {
      subject: `You're on the ${name} updates list ✅`,
      body: `Hi {name},\n\nThanks for leaving your email on ${name}! You're on the list now. When ${what} come out, you'll get a short mail from me. Only real updates, no spam.\n\nYou don't have to wait for it, though. ${name} is right here:\n{link}\n\nOne quick question: ${ask} Just reply to this mail and tell me. I read every reply, and what people ask for gets built first.\n\n${sign}`,
    };
  }
  // Campaigns: one mail for everyone, whatever site they signed in on (e.g. "come try MiniSites").
  // Links carry utm_source=email, so t.js counts those visits as source "email" (Analytics → Sources).
  const utm = (url, c) => `${url}${url.includes('?') ? '&' : '?'}utm_source=email&utm_medium=email&utm_campaign=${c}`;
  const MS = 'https://minisites.codelove.in', MSC = 'minisites_promo';
  // The New Year update mail: what is new, the ads, and every site with one line about it.
  const UPC = 'update_dec2026';
  const ALL_SITES = [
    ['Websites and links', [['minisites.codelove.in', 'MiniSites', 'make your own website'], ['linkinbio.codelove.in', 'Link in Bio', 'one page for all your links'], ['webly.codelove.in', 'Webly', 'visitor numbers for your website']]],
    ['Video', [['videomaker.codelove.in', 'Video Maker', 'make videos in the browser'], ['videocut.codelove.in', 'Video Cut', 'cut and edit videos'], ['utubeflow.codelove.in', 'UTubeFlow', 'schedule your YouTube uploads'], ['videotogif.codelove.in', 'Video to GIF', 'turn a video into a GIF'], ['videotoimages.codelove.in', 'Video to Images', 'save frames of a video as pictures'], ['satisfying-video-maker.codelove.in', 'Satisfying Video Maker', 'make satisfying loop videos'], ['downloader.codelove.in', 'Insta Downloader', 'save Instagram videos']]],
    ['Audio', [['audiototext.codelove.in', 'Audio to Text', 'turn speech into text'], ['audiotranslator.codelove.in', 'Audio Translator', 'translate speech'], ['noiseremover.codelove.in', 'Noise Remover', 'clean background noise']]],
    ['3D and design', [['models.codelove.in', '3D Models', 'free 3D models'], ['3ddesigns.codelove.in', '3D Designs', 'animated 3D designs'], ['pbr-textures.codelove.in', 'PBR Textures', 'free textures for 3D'], ['hdri.codelove.in', 'HDRI Studio', 'free 3D skies'], ['icons.codelove.in', 'VectorIcons', 'free SVG icons']]],
    ['Games and apps', [['games.codelove.in', '3D Games', 'free 3D games'], ['voltarc.codelove.in', 'VOLTARC', 'thousands of browser games'], ['javaplay.codelove.in', 'JavaPlay', 'old Java phone games'], ['apps.codelove.in', 'CodeLove Apps', 'free Android apps']]],
    ['More', [['toolkit.codelove.in', 'Toolkit', 'image, PDF and other daily tools'], ['codelove.in', 'CodeLove', 'everything in one place']]],
  ];
  const siteList = (c) => ALL_SITES.map(([title, list]) => `**${title}**\n${list.map(([h, n, what]) => `• [${n}](${utm(`https://${h}/`, c)}): ${what}`).join('\n')}`).join('\n\n');
  const CAMPAIGNS = {
    update: {
      name: 'Update mail',
      subject: 'New features on all our websites (and a small note about ads)',
      body: `Hi {name},\n\nThanks for using {site}! Here is a short update from me.\n\n**New features**\nWe have added new features across our websites. Open the one you use and take a look.\n\n**Make a website with Claude, free on MiniSites**\nMiniSites now works with Claude. Tell Claude what website you want in your own words, and it builds the pages and puts them online for you:\n1. Sign in on MiniSites and open **Website Builder**, then the **Upload folder** tab.\n2. Under **Connect AI (MCP)**, make your AI address and copy it.\n3. In Claude, add it as a custom connector, then ask for your website.\nKeep that address private: anyone who has it can change your website.\n\n[button: Try it on MiniSites](${utm(MS + '/features', UPC)})\n\n**About the ads**\nYou may see ads on some of our websites. They help us keep the tools free. If one gets in your way, just close it and carry on with your work.\n\n**Something not working?**\nIf a feature doesn't work, or you find a bug or any other problem, please write to us on the contact page. I read every message.\n[codelove.in/contact](${utm('https://codelove.in/contact', UPC)})\n\n**All our websites**\n\n${siteList(UPC)}\n\nThanks,\nGowtham\nhttps://codelove.in`,
    },
    minisites: {
      name: 'MiniSites promo',
      subject: 'Make your own free website in 5 minutes 🌐',
      body: `Hi {name},\n\nThanks for using {site}! I want to show you something new we built: MiniSites, a free website builder. You can make a real website for yourself, your shop or your business in a few minutes, with no code.\n\n[button: Make my free website](${utm(MS + '/', MSC)})\n\nWhat you get, free:\n• **61 ready templates** with real photos: shops, restaurants, salons, freelancers, portfolios and more\n• **Your own link**: minisites.codelove.in/yourname\n• **Products with WhatsApp orders**: customers tap a product and order on WhatsApp\n• **Photo galleries** and 20 ready sections you add in one click\n• **Contact forms**: visitors send you messages, and you see every entry in your dashboard\n• **Google & SEO settings**: your own title, description and favicon, so people find you on Google\n• **Your own HTML/CSS** if you want full control\n• **Visitor numbers and likes**, so you see who comes\n\nSee all the features:\n[minisites.codelove.in/features](${utm(MS + '/features', MSC)})\n\nSee websites people have already made:\n[minisites.codelove.in/websites](${utm(MS + '/websites', MSC)})\n\nNo time to make it yourself? Tell us what you need and we will build your website for you:\n[minisites.codelove.in/help](${utm(MS + '/help', MSC)})\n\nAny question? Just reply to this mail. I read every reply.\n\nThanks,\nGowtham\n[minisites.codelove.in](${utm(MS + '/', MSC)})`,
    },
  };
  const campKey = (c) => 'cl_mail_tpl_camp_' + c;
  function getCampTpl(c) {
    try { const x = JSON.parse(store.get(campKey(c)) || 'null'); if (x && x.subject && x.body) return x; } catch { /* default */ }
    return { subject: CAMPAIGNS[c].subject, body: CAMPAIGNS[c].body };
  }
  const tplKey = (label, upd) => (upd ? 'cl_mail_tpl_upd_' : 'cl_mail_tpl_') + label;
  function getTpl(label, upd) {
    try { const x = JSON.parse(store.get(tplKey(label, upd)) || 'null'); if (x && x.subject && x.body) return x; } catch { /* default */ }
    return upd ? defaultUpdTpl(label) : defaultTpl(label);
  }
  const firstName = (p) => (p.nm || '').trim().split(/\s+/)[0] || 'there';
  const fill = (text, p, label) => text.replace(/\{name\}/g, firstName(p)).replace(/\{site\}/g, srcName(label)).replace(/\{link\}/g, siteLink(label));
  function mailHtml(text, p, label) {
    // **bold**, [text](url), [button: text](url), and bare links
    const body = esc(fill(text, p, label))
      .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>')
      .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<]+)/g, (m, t, u, bare) => {
        if (bare) return `<a href="${bare}">${bare}</a>`;
        const btn = /^button:\s*/i.test(t);
        return btn
          ? `<a href="${u}" style="display:inline-block;background:#4f46e5;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:8px">${t.replace(/^button:\s*/i, '')}</a>`
          : `<a href="${u}">${t}</a>`;
      })
      .split(/\n{2,}/).map((para) => `<p style="margin:0 0 14px">${para.replace(/\n/g, '<br>')}</p>`).join('');
    const why = isUpd(p) ? `you asked for updates on ${esc(srcName(label))}` : `you signed in on ${esc(srcName(label))}`;
    return `<div style="font:15px/1.6 Arial,Helvetica,sans-serif;color:#1f2328;max-width:600px">${body}`
      + `<p style="margin:24px 0 0;font-size:12px;color:#8b929b">You're getting this because ${why}. Don't want these mails? Just reply "stop" and I won't mail you again.</p></div>`;
  }
  // pick(p) → { label, subject, body } for that person.
  async function sendMails(list, pick, onProgress) {
    const user = firebase.auth().currentUser;
    if (!user) throw new Error('Sign in again.');
    const idToken = await user.getIdToken();
    const out = [];
    const CHUNK = 10;
    for (let i = 0; i < list.length; i += CHUNK) {
      const chunk = list.slice(i, i + CHUNK);
      const body = JSON.stringify({ items: chunk.map((p) => { const m = pick(p); return { email: p.em, subject: fill(m.subject, p, m.label), html: mailHtml(m.body, p, m.label) }; }) });
      // a dropped connection is tried again (3 tries). A fetch that fails outright almost always never reached the server.
      let res, lastErr;
      for (let t = 0; t < 3 && !res; t++) {
        if (t) await new Promise((r) => setTimeout(r, 2500 * t));
        try {
          res = await fetch(MAIL_API, { method: 'POST', headers: { Authorization: `Bearer ${idToken}`, 'Content-Type': 'application/json' }, body });
        } catch (e) { lastErr = e; }
      }
      if (!res) {
        const done = out.filter((r) => r.ok).length;
        throw new Error(`Couldn't reach the mail server (${lastErr?.message || 'network error'}), tried 3 times. ${done ? `${done} mails went out before this; they show "Sent". ` : 'Nothing was sent. '}Check the internet connection, or turn off ad-blocker / VPN extensions for admin.codelove.in, then press Send to all again: people who already got this mail are skipped.`);
      }
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || `HTTP ${res.status}`);
      const db = OWN.db(), at = Date.now();
      for (const r of j.results || []) {
        out.push(r);
        if (r.ok) {
          const prev = (await getMailLog())[r.email];
          const person = chunk.find((x) => x.em === r.email), m = person ? pick(person) : { subject: '' };
          const doc = { e: r.email, at, s: (person ? fill(m.subject, person, m.label) : '').slice(0, 200), n: (prev?.n || 0) + 1 };
          if (prev?.b) doc.b = prev.b; // keep the "bounced" mark
          (await getMailLog())[r.email] = doc;
          db.collection('ml').doc(mlKey(r.email)).set(doc).catch(() => {});
        }
      }
      onProgress(out);
    }
    return out;
  }

  // ---------- auto welcome mail (new sign-ups) ----------
  // mt/{host_with_underscores} = { on, s, b, n, l, at }. t.js asks codeloveWelcome when it sees a new account on a site;
  // the function sends this mail once per person per site, only if "on".
  const WELCOME_API = ADMIN.welcomeApi || '';
  // Only sites with a login (config loginSites); without the list, every auth project's site.
  const welcomeSites = () => (ADMIN.loginSites || [...new Set(Object.values(AUTH).map((l) => (isHost(l) ? l : LINKS[l] ? new URL(LINKS[l]).hostname : '')))])
    .filter((h) => h && h.endsWith('codelove.in') && !HIDDEN.has(h));
  const mtKey = (host) => host.replace(/\./g, '_');
  function defaultWelcome(host) {
    const name = siteName(host);
    return {
      s: `Welcome to ${name}, {name} 👋`,
      b: `Hi {name},\n\nWelcome to ${name}! Thanks for signing up. 🎉\n\nYou can start right here:\n{link}\n\nIf anything is unclear, or you have an idea to make ${name} better, just reply to this mail. I read every reply.\n\nThanks,\nGowtham\n{link}\nhttps://codelove.in`,
    };
  }
  async function getWelcomeLog() {
    if (!WELCOME_API) return [];
    try {
      const t = await firebase.auth().currentUser.getIdToken();
      const r = await fetch(WELCOME_API, { headers: { Authorization: `Bearer ${t}` } });
      return r.ok ? ((await r.json()).sent || []).filter((x) => x.ok) : [];
    } catch { return []; }
  }
  async function welcomeCard(wlog, people = []) {
    const sites = welcomeSites();
    const docs = {};
    try { (await OWN.db().collection('mt').get()).forEach((d) => (docs[d.id] = d.data())); } catch { /* rules not deployed yet */ }
    const sentBy = {};
    wlog.forEach((x) => (sentBy[x.site] = (sentBy[x.site] || 0) + 1));
    const tplOf = (h) => { const d = docs[mtKey(h)], def = defaultWelcome(h); return { on: !!d?.on, s: d?.s || def.s, b: d?.b || def.b }; };
    const card = el('section', 'card', `<div class="card-head"><h2>Auto welcome mail</h2><span class="note">New sign-ups get one welcome mail from ${esc(MAIL_FROM)} · free</span></div>
      <p class="note" style="margin-top:0">When someone makes a <b>new account</b> on a site (verified email, in the last 3 days), they get that site's welcome mail <b>once</b>. People who signed up before get nothing. Switch each site on or off and edit its mail. <code>{name}</code> = first name · <code>{site}</code> = site name · <code>{link}</code> = site link.</p>
      <div class="wm-list">${sites.map((h) => { const t = tplOf(h); return `<div class="wm-row" data-h="${esc(h)}">
        <div class="wm-top">${siteChip(h)}<span class="muted wm-n">${sentBy[h] ? `${num(sentBy[h])} sent` : 'none sent yet'}</span>
          <button type="button" class="btn sm wm-edit">Edit mail</button>
          <label class="wm-switch"><input type="checkbox" class="wm-on"${t.on ? ' checked' : ''}><span>${t.on ? 'On' : 'Off'}</span></label></div>
        <div class="wm-body" hidden>
          <label class="em-field"><span>Subject</span><input type="text" class="wm-s" maxlength="200" value="${esc(t.s)}"></label>
          <label class="em-field"><span>Message</span><textarea class="wm-b" rows="10" maxlength="5000">${esc(t.b)}</textarea></label>
          <div class="em-actions"><button type="button" class="btn primary sm wm-save">Save</button><button type="button" class="btn sm wm-reset">Reset to default</button><span class="note wm-st"></span></div>
        </div></div>`; }).join('')}</div>
      <div class="card-head" style="margin-top:18px"><h2>Welcome mails sent</h2><span class="note">${num(wlog.length)} in all · newest first</span></div>
      <div class="tbl wm-sent"></div>`);
    // who got a welcome mail: from the codeloveWelcome log ({ e, site, at, s }), names from the people lists
    const byEm = new Map(people.map((p) => [p.em, p]));
    const sentRows = wlog.map((x) => {
      const p = byEm.get(String(x.e || '').toLowerCase()) || { em: String(x.e || ''), nm: '', ph: '' };
      return { ...p, em: p.em || x.e, site: x.site || '', at: x.at || 0, subj: x.s || '', name: `${p.nm || ''} ${x.e || ''}` };
    });
    table($('.wm-sent', card), [
      { key: 'name', label: 'Person', html: (r) => `<span class="u-person"><span class="acct-av-sm">${avatar(r)}</span><span class="u-txt"><b>${esc(r.nm || r.em)}</b><span class="note">${esc(r.em)}</span></span></span>` },
      { key: 'site', label: 'Site', html: (r) => (r.site ? siteChip(r.site) : '–') },
      { key: 'at', label: 'Sent', num: true, html: (r) => `<span title="${esc(when(r.at))}">${esc(when(r.at))}</span>` },
      { key: 'subj', label: 'Subject', html: (r) => esc(r.subj || '–') },
    ], sentRows, { sort: 'at', search: sentRows.length > 8 ? 'Search name, email or site' : '', pageSize: 25 });
    const save = async (row, st) => {
      const h = row.dataset.h, on = $('.wm-on', row).checked;
      const doc = { on, s: $('.wm-s', row).value.trim().slice(0, 200), b: $('.wm-b', row).value.slice(0, 5000), n: siteName(h), l: siteLink(h), at: Date.now() };
      if (on && (!doc.s || !doc.b.trim())) { alert('Write a subject and a message first.'); $('.wm-on', row).checked = false; return; }
      st.textContent = 'Saving…';
      try { await OWN.db().collection('mt').doc(mtKey(h)).set(doc); st.textContent = 'Saved ✓'; } catch (e) { st.textContent = `Couldn't save: ${e.message}`; }
      $('.wm-switch span', row).textContent = on ? 'On' : 'Off';
    };
    card.querySelectorAll('.wm-row').forEach((row) => {
      const st = $('.wm-st', row);
      $('.wm-edit', row).addEventListener('click', () => { const b = $('.wm-body', row); b.hidden = !b.hidden; });
      $('.wm-on', row).addEventListener('change', () => save(row, st));
      $('.wm-save', row).addEventListener('click', () => save(row, st));
      $('.wm-reset', row).addEventListener('click', () => { const d = defaultWelcome(row.dataset.h); $('.wm-s', row).value = d.s; $('.wm-b', row).value = d.b; st.textContent = 'Default back: press Save to keep it.'; });
    });
    return card;
  }

  const EMAIL_FILTERS = [
    ['all', 'Everyone', () => true],
    ['active30', 'Signed in, last 30 days', (p) => p.last && Date.now() - p.last <= 30 * 864e5],
    ['new30', 'Joined, last 30 days', (p) => p.first && Date.now() - p.first <= 30 * 864e5],
    ['verified', 'Verified email', (p) => p.v],
    // typed their email in a site's "Get new feature updates" box (sites without login, e.g. Video Maker)
    ['updates', 'Asked for updates', (p) => p.prov.has(PROVIDERS.updates)],
    ['bounced', 'Bounced', (p) => p.bounced],
  ];
  // Mark / unmark an address whose mail came back ("could not be delivered"). Kept in ml/{key}.b; bounced people are
  // skipped by "Send to all" / "Send to selected" and can't be ticked.
  async function setBounced(em, on, mlog) {
    const ref = OWN.db().collection('ml').doc(mlKey(em));
    if (on) {
      const b = Date.now();
      await ref.set({ e: em, b }, { merge: true });
      mlog[em] = { ...(mlog[em] || {}), e: em, b };
    } else {
      await ref.update({ b: firebase.firestore.FieldValue.delete() });
      if (mlog[em]) delete mlog[em].b;
    }
  }

  async function viewEmails(alive) {
    let [docs, tracked, mlog, wlog] = await Promise.all([getAuthDocs(), getUsers().catch(() => []), getMailLog(), getWelcomeLog()]);
    const wby = {};
    wlog.forEach((x) => { if (!wby[x.e] || x.at > wby[x.e].at) wby[x.e] = x; });
    if (!alive()) return;
    // lists imported from projects that are no longer in authProjects: delete them (their people go too)
    const stale = docs.filter((d) => !AUTH[d.id]);
    if (stale.length) {
      stale.forEach((d) => OWN.db().collection('au').doc(d.id).delete().catch(() => {}));
      docs = docs.filter((d) => AUTH[d.id]);
      acache = Promise.resolve(docs);
    }
    const hideMe = store.get('cl_users_hide_me') !== '0';
    const all = mergeEmails(docs, tracked);
    // campaign mode (one mail to everyone): you are always in the list, so you get a copy too
    let camp = store.get('cl_emails_camp') || '';
    if (!CAMPAIGNS[camp]) camp = '';
    let people = all.filter((p) => !(hideMe && p.me && !camp));
    all.forEach((p) => (p.bounced = mlog[p.em]?.b || 0));
    const lastImport = Math.max(0, ...docs.map((d) => d.at || 0));
    paint(pageHead(EYEBROW, 'Emails', `${num(people.length)} people who signed in or left their email for updates on your sites and apps · for sending mail`));

    const imp = el('section', 'card', `<div class="card-head"><h2>Firebase sign-ins</h2><span class="note">${lastImport ? `Last import ${esc(when(lastImport))}` : 'Not imported yet'}</span></div>
      <p class="note" style="margin-top:0">Everyone in Firebase Authentication of every project. To bring in new sign-ups, run <code>node scripts/export-firebase-users.mjs</code> in admin-codelove (it writes <code>Downloads/codelove-firebase-users.json</code>), then pick that file here. People seen by the tracker (t.js) since 5 Dec 2026 are added automatically.</p>
      <div class="em-actions"><label class="btn"><input type="file" accept=".json,application/json" hidden id="emFile">Import users file</label><span class="note" id="emStatus"></span></div>`);
    app.append(imp);
    $('#emFile', imp).addEventListener('change', async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const st = $('#emStatus', imp);
      try {
        const n = await importFile(f, (t) => (st.textContent = t));
        st.textContent = `Imported ${num(n)} accounts.`;
        setTimeout(() => window.dispatchEvent(new HashChangeEvent('hashchange')), 600);
      } catch (err) { st.textContent = `Import failed: ${err.message}`; }
    });

    if (WELCOME_API) app.append(await welcomeCard(wlog, all));
    if (!alive() || !people.length) return;

    // by source
    const srcCount = {};
    people.forEach((p) => p.srcList.forEach((s) => (srcCount[s] = (srcCount[s] || 0) + 1)));
    const srcs = Object.entries(srcCount).sort((a, b) => b[1] - a[1]);

    // compose box: one template per site; each person gets their own copy with their name
    let f = store.get('cl_emails_filter') || 'all', src = store.get('cl_emails_src') || 'all', q = '';
    if (!EMAIL_FILTERS.some((x) => x[0] === f)) f = 'all';
    if (src !== 'all' && !srcCount[src]) src = 'all';
    const comp = el('section', 'card', `<div class="card-head"><h2>Write a mail</h2><span class="note">From ${esc(MAIL_FROM || 'your Zoho address')} · each person gets their own copy</span></div>
      <div class="chips em-t" role="group" aria-label="Mail for"></div>
      <label class="em-field"><span>Subject</span><input type="text" id="emSubj" maxlength="200"></label>
      <label class="em-field"><span>Message</span><textarea id="emBody" rows="11"></textarea></label>
      <div class="em-actions"><button type="button" class="btn sm" id="emReset">Reset to default</button><span class="note" id="emWho"></span></div>
      <div class="em-preview" hidden><div class="em-preview-head"></div><div class="em-preview-body"></div></div>
      <p class="note" style="margin:4px 0 0"><code>{name}</code> = first name · <code>{site}</code> = site name · <code>{link}</code> = site link. Each site keeps its own mail. On <b>All sites</b>, everyone gets the mail of the site they signed in on. A short "reply stop to not get these mails" line is added at the bottom.${MAIL_API ? '' : ' <b>Sending is not set up yet</b> (mailApi in config.js).'}</p>`);
    app.append(comp);
    const subjEl = $('#emSubj', comp), bodyEl = $('#emBody', comp);
    // the template being edited: the site picked here (= the People site filter); on "Asked for updates", that site's
    // "you're on the list" mail for people who only left their email
    const updMode = () => f === 'updates';
    const campSubj = (p) => { const t = getCampTpl(camp); return fill(t.subject, p, p.srcList[0] || 'codelove.in').slice(0, 200); };
    const gotCamp = (p) => !!camp && !!mlog[p.em]?.at && mlog[p.em].s === campSubj(p);
    const loadTpl = () => {
      if (camp) {
        const t = getCampTpl(camp), done = people.filter(gotCamp).length;
        $('.card-head h2', comp).textContent = `Write a mail · ${CAMPAIGNS[camp].name} to everyone`;
        subjEl.disabled = bodyEl.disabled = false;
        $('#emReset', comp).hidden = false;
        subjEl.value = t.subject; bodyEl.value = t.body;
        $('#emWho', comp).innerHTML = `Everyone gets this same mail, you included. Links are tracked as source <b>email</b> (Analytics → Sources). <b>${num(done)} of ${num(people.length)}</b> got it.`;
        preview();
        return;
      }
      const all = src === 'all', upd = updMode();
      $('.card-head h2', comp).textContent = upd ? 'Write a mail · people who asked for updates' : 'Write a mail';
      subjEl.disabled = bodyEl.disabled = all;
      $('#emReset', comp).hidden = all;
      if (all) {
        $('.em-preview', comp).hidden = true;
        subjEl.value = '';
        bodyEl.value = '';
        subjEl.placeholder = 'Pick a site above to see and edit its mail';
        const cnt = {};
        people.filter((p) => !upd || isUpd(p)).forEach((p) => { const k = p.srcList[0]; if (k) cnt[k] = (cnt[k] || 0) + 1; });
        bodyEl.placeholder = upd
          ? `People who left their email in a site's "Get updates" box get that site's "You're on the updates list" mail:\n\n${Object.entries(cnt).map(([k, n]) => `• ${srcName(k)} → ${n} ${n === 1 ? 'person' : 'people'}`).join('\n')}\n\nPick a site above to read or change its mail.`
          : `On "All sites", each person gets the mail of the site they signed in on:\n\n${srcs.map(([k, n]) => `• ${srcName(k)} mail → ${n} ${n === 1 ? 'person' : 'people'}`).join('\n')}\n\nPeople who only asked for updates get their own "You're on the list" mail (pick "Asked for updates" to see it).\n\nPick a site above to change its mail.`;
        $('#emWho', comp).textContent = '';
        return;
      }
      const t = getTpl(src, upd);
      subjEl.value = t.subject; bodyEl.value = t.body;
      $('#emWho', comp).textContent = upd ? `Editing the "updates list" mail for ${srcName(src)}` : `Editing the mail for ${srcName(src)} people who signed in${people.some((x) => x.srcs.has(src) && isUpd(x)) ? ' (people who only asked for updates get their own mail: pick "Asked for updates")' : ''}`;
      preview();
    };
    // what the first person of that site will get
    function preview() {
      const upd = updMode();
      const box = $('.em-preview', comp);
      const p = camp ? (people.find((x) => x.me) || people[0]) : src === 'all' ? null : people.find((x) => x.srcs.has(src) && isUpd(x) === upd);
      box.hidden = !p;
      if (!p) return;
      const label = camp ? (p.srcList[0] || 'codelove.in') : src;
      $('.em-preview-head', box).innerHTML = `<b>Preview</b> · to ${esc(p.nm || p.em)} &lt;${esc(p.em)}&gt; · <b>${esc(fill(subjEl.value, p, label))}</b>`;
      $('.em-preview-body', box).innerHTML = mailHtml(bodyEl.value, p, label);
    }
    const saveTpl = () => {
      if (camp) { store.set(campKey(camp), JSON.stringify({ subject: subjEl.value, body: bodyEl.value })); preview(); return; }
      if (src !== 'all') { store.set(tplKey(src, updMode()), JSON.stringify({ subject: subjEl.value, body: bodyEl.value })); preview(); }
    };
    subjEl.addEventListener('input', saveTpl);
    bodyEl.addEventListener('input', saveTpl);
    $('#emReset', comp).addEventListener('click', () => { store.set(camp ? campKey(camp) : tplKey(src, updMode()), ''); loadTpl(); });
    // which template a person gets: in a campaign the same mail for all (the footer still names their own site);
    // else the picked site's, or on All sites their own site's (own edits first, then the general mail).
    // People who only asked for updates always get that site's "updates list" mail.
    const pickFor = (p) => {
      if (camp) return { label: p.srcList[0] || 'codelove.in', ...getCampTpl(camp) };
      const label = src !== 'all' ? src : (p.srcList[0] || 'all');
      return { label, ...getTpl(label, isUpd(p)) };
    };
    loadTpl();
    const sentCell = (p) => {
      const m = mlog[p.em], w = wby[p.em];
      if (m?.at && !m.b && gotCamp(p)) return `<span class="em-sent" title="${esc(`${CAMPAIGNS[camp].name} sent ${when(m.at)} · ${m.n} mail${m.n === 1 ? '' : 's'} in all`)}">✓ ${esc(CAMPAIGNS[camp].name)} sent ${esc(ago(m.at))}</span>`;
      if (m?.b) return `<span class="em-bounced" title="${esc(`Marked bounced ${when(m.b)}: mails to this address come back. Skipped in group sends.`)}">Bounced</span> <button type="button" class="btn sm em-unbounce" data-em="${esc(p.em)}" title="Remove the bounced mark">Undo</button>`;
      if (m?.at) return `<span class="em-sent" title="${esc(`${m.n} mail${m.n === 1 ? '' : 's'} · last: ${m.s}${w ? ` · welcome mail ${when(w.at)}` : ''}`)}">Sent ${esc(ago(m.at))}</span>`;
      return w ? `<span class="em-sent" title="${esc(`Welcome mail (${srcName(w.site)}): ${w.s || ''}`)}">Welcome ${esc(ago(w.at))}</span>` : '<span class="muted">–</span>';
    };
    const sendOne = async (p, btn) => {
      if ((camp || src !== 'all') && (!subjEl.value.trim() || !bodyEl.value.trim())) { alert('Write a subject and a message first.'); return; }
      if (mlog[p.em]?.b && !confirm(`Mails to ${p.em} bounced before (the address doesn't receive mail). Send anyway?`)) return;
      if (mlog[p.em]?.at && !confirm(`${p.em} was already mailed ${ago(mlog[p.em].at)} ("${mlog[p.em].s}"). Send again?`)) return;
      btn.disabled = true; btn.textContent = 'Sending…';
      try {
        const [r] = await sendMails([p], pickFor, () => {});
        if (r?.ok) { btn.textContent = 'Sent ✓'; btn.classList.add('ok'); } else { btn.textContent = 'Failed'; btn.title = r?.error || ''; alert(`Couldn't send to ${p.em}: ${r?.error || 'unknown error'}`); }
      } catch (e) { btn.textContent = 'Send'; alert(`Couldn't send: ${e.message}`); }
      btn.disabled = false;
      setTimeout(() => { if (camp) loadTpl(); draw(); }, 1200);
    };

    const card = el('section', 'card', `<div class="card-head"><h2>People</h2><label class="u-toggle"><input type="checkbox" id="emHideMe"${hideMe ? ' checked' : ''}> Hide me (${esc(OWNER || 'owner')})</label></div>
      <div class="chips em-f" role="group" aria-label="Filter"></div>
      <div class="chips em-s" role="group" aria-label="Site"></div>
      <div class="table-tools"><label class="search">${icon('search')}<input type="search" placeholder="Search name, email or site" aria-label="Search"></label><span class="muted count"></span></div>
      ${MAIL_API ? '<div class="em-actions em-pickbar"><button type="button" class="btn sm" id="emPickAll">Select all shown</button><button type="button" class="btn sm" id="emPickNone" hidden>Clear selection</button><span class="note" id="emPickN">Tick people in the list to send to only them</span><button type="button" class="btn primary" id="emSendPicked" hidden>Send to selected</button></div>' : ''}
      <div class="em-actions">${MAIL_API ? '<button type="button" class="btn primary" id="emSendAll">Send to all</button>' : ''}<button type="button" class="btn" id="emCopy">Copy emails</button><button type="button" class="btn" id="emCsv">Download CSV</button><span class="em-gmail"></span></div>
      <div class="tbl"></div>
      <p class="note">The buttons use the people shown (after filters and search). "Write in Gmail" puts them in <b>BCC</b>, so nobody sees the others' addresses; 40 per mail. Send only useful updates and tell people how to stop getting them.</p>`);
    app.append(card);
    const picked = new Set();
    const cols = [
      ...(MAIL_API ? [{ key: 'pick', label: '✓', num: true, html: (p) => `<input type="checkbox" class="em-pick" data-em="${esc(p.em)}" aria-label="Select ${esc(p.em)}"${picked.has(p.em) ? ' checked' : ''}${p.off || p.bounced ? ' disabled' : ''}>` }] : []),
      { key: 'name', label: 'Person', html: (p) => personCell({ ...p, pv: '' }) },
      { key: 'sitesText', label: 'From site', html: (p) => `<span class="u-sites">${p.srcList.map(srcChip).join('')}</span>` },
      { key: 'provText', label: 'How', html: (p) => `${esc(p.provText || '–')}${p.v ? '' : ' <span class="muted" title="Email not verified">·&nbsp;not verified</span>'}${p.off ? ' <span class="muted">· disabled</span>' : ''}` },
      { key: 'first', label: 'Joined', num: true, lowFirst: true, html: (p) => `<span title="${esc(when(p.first))}">${esc(p.first ? fmtDate(dayOf(p.first)) : '–')}</span>` },
      { key: 'last', label: 'Last sign-in', num: true, html: (p) => `<span title="${esc(when(p.last))}">${esc(ago(p.last))}</span>` },
      { key: 'mailed', label: 'Mailed', num: true, html: sentCell },
    ];
    if (MAIL_API) cols.push({ key: 'em', label: '', html: (p) => `<span class="em-row-btns"><button type="button" class="btn sm em-send" data-em="${esc(p.em)}">Send</button>${p.bounced ? '' : `<button type="button" class="btn sm em-bounce" data-em="${esc(p.em)}" title="Got a &quot;could not be delivered&quot; mail for this address? Mark it so group sends skip it.">Bounced</button>`}</span>` });
    people.forEach((p) => (p.mailed = mlog[p.em]?.at || wby[p.em]?.at || 0));
    // selection bar: how many are ticked, and the buttons that go with it
    const pickBar = () => {
      if (!MAIL_API) return;
      people.forEach((p) => (p.pick = picked.has(p.em) ? 1 : 0));
      const n = picked.size, sp = $('#emSendPicked', card);
      $('#emPickN', card).textContent = n ? `${num(n)} selected` : 'Tick people in the list to send to only them';
      $('#emPickNone', card).hidden = !n;
      sp.hidden = !n;
      if (!sp.disabled) sp.textContent = `Send to ${num(n)} selected`;
    };
    const shown = () => {
      const fn = EMAIL_FILTERS.find((x) => x[0] === f)[2];
      return people.filter((p) => fn(p) && (src === 'all' || p.srcs.has(src)) && (!q || `${p.name} ${p.sitesText} ${p.srcList.join(' ')}`.toLowerCase().includes(q)));
    };
    const drawChips = () => {
      $('.em-f', card).innerHTML = EMAIL_FILTERS.map(([k, label, fn]) => `<button type="button" class="chip" data-f="${k}" aria-pressed="${k === f}">${esc(label)}<span class="chip-n">${num(people.filter(fn).length)}</span></button>`).join('');
      const siteChips = [['all', people.length], ...srcs].map(([k, n]) => `<button type="button" class="chip" data-s="${esc(k)}" aria-pressed="${k === src}">${esc(k === 'all' ? 'All sites' : srcName(k))}<span class="chip-n">${num(n)}</span></button>`).join('');
      $('.em-s', card).innerHTML = siteChips;
      const campChips = Object.entries(CAMPAIGNS).map(([k, c]) => `<button type="button" class="chip em-camp" data-c="${esc(k)}" aria-pressed="${k === camp}" title="One mail to everyone, you included">${esc(c.name)} · everyone</button>`).join('');
      $('.em-t', comp).innerHTML = `<span class="em-t-label">Mail for</span>${campChips}${camp ? siteChips.replace(/aria-pressed="true"/g, 'aria-pressed="false"') : siteChips}`;
      // switching campaign on/off changes who is listed (you are always in a campaign), so the page is drawn again
      const setCamp = (c) => { store.set('cl_emails_camp', c); if (c) { store.set('cl_emails_src', 'all'); store.set('cl_emails_filter', 'all'); } window.dispatchEvent(new HashChangeEvent('hashchange')); };
      comp.querySelectorAll('.em-camp').forEach((b) => b.addEventListener('click', () => setCamp(b.dataset.c === camp ? '' : b.dataset.c)));
      card.querySelectorAll('.em-f .chip').forEach((b) => b.addEventListener('click', () => { f = b.dataset.f; store.set('cl_emails_filter', f); loadTpl(); drawChips(); draw(); }));
      card.querySelectorAll('.em-s .chip').forEach((b) => b.addEventListener('click', () => { src = b.dataset.s; store.set('cl_emails_src', src); loadTpl(); drawChips(); draw(); }));
      comp.querySelectorAll('.em-t .chip:not(.em-camp)').forEach((b) => b.addEventListener('click', () => {
        src = b.dataset.s; store.set('cl_emails_src', src);
        if (camp) { setCamp(''); return; }
        loadTpl(); drawChips(); draw();
      }));
    };
    const draw = () => {
      people.forEach((p) => (p.mailed = mlog[p.em]?.at || wby[p.em]?.at || 0));
      const rows = shown();
      $('.count', card).textContent = `${num(rows.length)} ${rows.length === 1 ? 'person' : 'people'}`;
      const sa = $('#emSendAll', card);
      if (sa && !sa.disabled) sa.textContent = `Send to all ${num(rows.length)}`;
      $('#emCopy', card).textContent = `Copy ${num(rows.length)} emails`;
      const list = rows.map((p) => p.em), batches = [];
      for (let i = 0; i < list.length; i += 40) batches.push(list.slice(i, i + 40));
      $('.em-gmail', card).innerHTML = batches.map((b, i) => `<a class="btn" target="_blank" rel="noopener" href="https://mail.google.com/mail/?view=cm&fs=1&bcc=${encodeURIComponent(b.join(','))}">Write in Gmail${batches.length > 1 ? ` ${i + 1}/${batches.length}` : ''}</a>`).join('');
      pickBar();
      table($('.tbl', card), cols, rows, { sort: 'last', pageSize: 500 });
    };
    $('input[type=search]', card).addEventListener('input', (e) => { q = e.target.value.trim().toLowerCase(); draw(); });
    $('.tbl', card).addEventListener('click', async (e) => {
      const bb = e.target.closest('.em-bounce, .em-unbounce');
      if (bb && !bb.disabled) {
        const em = bb.dataset.em, on = bb.classList.contains('em-bounce');
        if (on && !confirm(`Mark ${em} as bounced? "Send to all" and "Send to selected" will skip this address.`)) return;
        bb.disabled = true;
        try {
          await setBounced(em, on, mlog);
          const p = people.find((x) => x.em === em);
          if (p) p.bounced = on ? mlog[em].b : 0;
          if (on) picked.delete(em);
          drawChips(); draw();
        } catch (err) { bb.disabled = false; alert(`Couldn't save: ${err.message}`); }
        return;
      }
      const b = e.target.closest('.em-send');
      if (!b || b.disabled) return;
      const p = people.find((x) => x.em === b.dataset.em);
      if (p) sendOne(p, b);
    });
    $('.tbl', card).addEventListener('change', (e) => {
      const c = e.target.closest('.em-pick');
      if (!c) return;
      if (c.checked) picked.add(c.dataset.em); else picked.delete(c.dataset.em);
      pickBar();
    });
    const pa = $('#emPickAll', card);
    if (pa) {
      pa.addEventListener('click', () => { shown().filter((p) => !p.off && !p.bounced).forEach((p) => picked.add(p.em)); draw(); });
      $('#emPickNone', card).addEventListener('click', () => { picked.clear(); draw(); });
    }
    // send to a group (everyone shown, or the ticked people); skips people who already got the same subject
    const sendGroup = async (list, btn) => {
      if ((camp || src !== 'all') && (!subjEl.value.trim() || !bodyEl.value.trim())) { alert('Write a subject and a message first.'); return; }
      const nBounced = list.filter((p) => p.bounced && !p.off).length;
      list = list.filter((p) => !p.off && !p.bounced);
      if (!list.length) { alert(nBounced ? 'Everyone here is marked bounced.' : 'Nobody to send to.'); return; }
      const sa = btn;
      const subjOf = (p) => { const m = pickFor(p); return fill(m.subject, p, m.label).slice(0, 200); };
      const subject = (camp || src !== 'all') ? subjEl.value.trim() : 'each site\'s own mail';
      const already = list.filter((p) => mlog[p.em]?.s === subjOf(p));
      let go = list;
      if (already.length) {
        const skip = confirm(`${already.length} of them already got a mail with this subject. OK = skip them, Cancel = choose again.`);
        if (!skip) return;
        go = list.filter((p) => !already.includes(p));
      }
      if (!go.length) { alert('Nobody left to send to.'); return; }
      if (!confirm(`Send "${subject}" from ${MAIL_FROM} to ${go.length} ${go.length === 1 ? 'person' : 'people'}? Each gets their own copy.${nBounced ? `\n\n${nBounced} bounced ${nBounced === 1 ? 'address is' : 'addresses are'} skipped.` : ''}`)) return;
      sa.disabled = true;
      try {
        const res = await sendMails(go, pickFor, (done) => { sa.textContent = `Sending… ${done.length}/${go.length}`; });
        const bad = res.filter((r) => !r.ok);
        res.filter((r) => r.ok).forEach((r) => picked.delete(r.email));
        alert(`Sent ${res.length - bad.length} of ${go.length}.${bad.length ? `\n\nFailed:\n${bad.slice(0, 10).map((r) => `${r.email}: ${r.error}`).join('\n')}` : ''}`);
      } catch (e) { alert(`Sending stopped: ${e.message}`); }
      sa.disabled = false;
      if (camp) loadTpl();
      draw();
    };
    const sa = $('#emSendAll', card);
    if (sa) sa.addEventListener('click', () => sendGroup(shown(), sa));
    const sp = $('#emSendPicked', card);
    if (sp) sp.addEventListener('click', () => sendGroup(people.filter((p) => picked.has(p.em)), sp));
    $('#emCopy', card).addEventListener('click', async (e) => {
      const list = shown().map((p) => p.em).join(', ');
      try { await navigator.clipboard.writeText(list); e.target.textContent = 'Copied!'; } catch { prompt('Copy these emails:', list); }
      setTimeout(draw, 1500);
    });
    $('#emCsv', card).addEventListener('click', () => {
      const rows = shown();
      const csv = ['Email,Name,Signed in on,Login,Verified,Joined,Last sign-in'].concat(rows.map((p) => [p.em, p.nm, p.srcList.map(srcName).join(' / '), p.provText, p.v ? 'yes' : 'no', p.first ? new Date(p.first).toISOString().slice(0, 10) : '', p.last ? new Date(p.last).toISOString().slice(0, 10) : ''].map(csvCell).join(','))).join('\r\n');
      download(`codelove-emails-${iso(istToday())}.csv`, '﻿' + csv, 'text/csv;charset=utf-8');
    });
    $('#emHideMe', card).addEventListener('change', (e) => { store.set('cl_users_hide_me', e.target.checked ? '1' : '0'); window.dispatchEvent(new HashChangeEvent('hashchange')); });
    drawChips(); draw();
  }

  // ---------- route ----------
  async function route({ R, alive, site, tab }) {
    OWN.init();
    if (!OWN.db()) { paint(`<div class="error">${icon('alert')}<div>Firebase config missing in config.js.</div></div>`, false); return; }
    const user = await OWN.authReady();
    if (!alive()) return;
    if (!user) return OWN.viewSignIn();
    if (OWNER && String(user.email || '').toLowerCase() !== OWNER) return OWN.viewSignIn(`${user.email} is not allowed. Sign out (top right) and use ${ADMIN.ownerEmail}.`);
    loading('Loading users…');
    try {
      if (tab === 'emails') await viewEmails(alive);
      else if (tab === 'regular') await viewRegular(R, alive, site);
      else if (tab === 'searches') await viewSearches(R, alive, site);
      else await viewPeople(R, alive, site);
    } catch (e) {
      if (!alive()) return;
      const denied = /permission|denied/i.test(e.message);
      paint(`<div class="error">${icon('alert')}<div><b>Couldn't load users.</b><br>${esc(e.message)}${denied ? '<div class="note">Either this account is not the owner, or the database rules for <code>u/</code> are not deployed yet: run <code>firebase deploy --only firestore:rules</code> in admin-codelove.</div>' : ''}</div></div><button class="btn" id="retry">Try again</button>`, false);
      $('#retry').onclick = () => window.dispatchEvent(new HashChangeEvent('hashchange'));
    }
  }

  window.USERS = { route, clear: () => { ucache = null; acache = null; mcache = null; }, stop: () => {} };
})();
