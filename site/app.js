/* CodeLove Admin — app shell: router, sidebar, filter dropdowns, account menu, theme.
 *   #/...        CodeLove Analytics (our own tracker, Firestore)  -> own.js
 *   #/ga/...     Google Analytics 4                               -> ga.js
 *   #/search/... Google Search (Search Console keywords)          -> gsc.js
 *   #/reports    Dashboard: every site at a glance + suggestions       -> dash.js
 *   #/reports/…  Daily SEO/indexing/traffic report + History         -> report.js
 * Routes: #/  #/pages  #/live  #/tracker  #/ga  #/ga/pages  #/ga/live  #/search  #/search/pages  #/search/index  #/search/missing
 *         #/reports  #/reports/daily  #/reports/history  #/reports/view?id=…  #/reports/compare?a=…&b=…
 * Site filter: #/site/<host> (overview of one site) or ?site=<host> on the other tabs. */
(() => {
  'use strict';
  const { $, $$, store, esc, icon, favicon, popover, closePop, PRESETS, range, rangeBounds, currentRange, setRange, rangeLabel, shortRange, hideTip, iso, istToday } = CL;
  const CFG = window.ADMIN_CONFIG || {};
  const SITES = CFG.sites || [];
  let renderId = 0;
  let state = { src: 'own', tab: 'overview', site: null };

  const NAV = [
    { src: 'rep', tabLabel: 'Dashboard', title: 'Dashboard', ic: 'grid', items: [['overview', 'Overview', 'overview'], ['daily', 'Daily report', 'report'], ['history', 'History', 'history']] },
    { src: 'growth', tabLabel: 'SEO Growth', title: 'SEO & Growth (25 Sites)', ic: 'trend', items: [['overview', '25-Site Matrix', 'grid'], ['opportunities', 'Opportunities', 'search'], ['models', 'models.codelove.in', 'verified'], ['weekly', 'Weekly Report', 'report'], ['recommendations', 'Recommendations', 'task']] },
    { src: 'comm', tabLabel: 'Inbox', title: 'Inbox', ic: 'chat', items: [['contact', 'Messages', 'mail']] },
    { src: 'usr', tabLabel: 'Users', title: 'Users', ic: 'person', items: [['overview', 'Signed-in people', 'person'], ['emails', 'Emails', 'mail'], ['regular', 'Regular visitors', 'history'], ['searches', 'What they search', 'search']] },
    { src: 'own', tabLabel: 'Analytics', title: 'CodeLove Analytics', ic: 'heart', items: [['overview', 'Overview', 'overview'], ['sources', 'Sources', 'globe'], ['daily', 'Daily report', 'report'], ['pages', 'Pages', 'pages'], ['live', 'Live', 'live'], ['tracker', 'Tracker', 'code']] },
    { src: 'ga', group: 'google', tabLabel: 'Google Analytics', title: 'Google Analytics', ic: 'bars', items: [['overview', 'Overview', 'overview'], ['pages', 'Pages', 'pages'], ['live', 'Live', 'live']] },
    { src: 'gsc', group: 'google', tabLabel: 'Google Search', title: 'Google Search', ic: 'search', items: [['overview', 'Keywords', 'key'], ['pages', 'Pages', 'pages'], ['index', 'Index status', 'task'], ['missing', 'Not showing', 'eyeoff']] },
    { src: 'ads', group: 'google', tabLabel: 'AdSense', title: 'AdSense', ic: 'coin', items: [['overview', 'Overview', 'overview'], ['sites', 'Sites & approval', 'verified'], ['setup', 'Setup', 'setup']] },
    { src: 'am', tabLabel: 'Ads', title: 'Ads', ic: 'trend', items: [['status', 'Ads status', 'verified'], ['overview', 'AdMaven', 'coin'], ['compare', 'Count check', 'fact'], ['daily', 'Daily revenue', 'report'], ['impact', 'Before vs after ads', 'trend'], ['countries', 'Countries', 'globe'], ['setup', 'Setup', 'setup']] },
    { src: 'gm', tabLabel: 'Games', title: 'Game Revenue', ic: 'game', items: [['overview', 'Overview', 'overview'], ['top', 'Most played', 'trend'], ['new', 'New games', 'addlink'], ['entry', 'Enter revenue', 'coin'], ['portals', 'Partner portals', 'ext']] },
    { src: 'tools', tabLabel: 'Tools', title: 'Tools', ic: 'tool', items: [['overview', 'Site health', 'health'], ['uptime', 'Uptime', 'uptime'], ['checker', 'Page checker', 'fact'], ['broken', 'Broken links', 'linkoff'], ['ranks', 'Rank tracker', 'trend'], ['speed', 'PageSpeed', 'gauge'], ['utm', 'UTM link builder', 'addlink'], ['links', 'Quick links', 'bookmarks']] },
    // opened with the YouTube button in the top bar, so it has no icon in the rail
    { src: 'yt', noRail: true, tabLabel: 'YouTube', title: 'YouTube', ic: 'live', items: [['overview', 'Channels', 'overview'], ['videos', 'Videos', 'pages'], ['daily', 'Day by day', 'report'], ['scheduled', 'Scheduled', 'calendar']] },
    { src: 'net', tabLabel: 'Network', title: 'Network & Floater', ic: 'globe', items: [['overview', 'Floater & Footer', 'globe'], ['sites', 'Login Sites', 'person'], ['embed', 'Embed & Guide', 'code']] },
  ];
  // Sections and tools that have a real product logo use it instead of a generic icon.
  const groupIcon = (g) => CL.logo(g.src) || icon(g.ic);
  const itemIcon = (src, tab, ic) => (src === 'tools' && tab === 'speed' ? CL.logo('speed', 'item-logo') : '') || icon(ic);
  // Last sub-page opened in each section, so going back to a tab returns to where you were.
  const lastTab = { comm: 'contact' }; // the Inbox opens on Contact
  const lastGroupSrc = {}; // group -> member section last opened (the "Google" rail item returns there)
  const BASE = { own: '#', ga: '#/ga', gsc: '#/search', rep: '#/reports', growth: '#/growth', ads: '#/adsense', tools: '#/tools', comm: '#/inbox', usr: '#/users', gm: '#/games', am: '#/admaven', net: '#/network', yt: '#/youtube' };
  const SECTION = { own: () => OWN, ga: () => GA, gsc: () => GSC, rep: () => REP, growth: () => GROWTH, ads: () => ADS, tools: () => TOOLS, comm: () => INBOX, usr: () => USERS, gm: () => GAMES, am: () => ADMAVEN, net: () => NET, yt: () => YT };

  function parse() {
    const raw = (location.hash || '#/').slice(1) || '/';
    const qi = raw.indexOf('?');
    let path = qi >= 0 ? raw.slice(0, qi) : raw;
    const params = new URLSearchParams(qi >= 0 ? raw.slice(qi + 1) : '');
    let src = 'own';
    for (const [s, pre] of [['ga', '/ga'], ['gsc', '/search'], ['rep', '/reports'], ['growth', '/growth'], ['ads', '/adsense'], ['tools', '/tools'], ['comm', '/inbox'], ['comm', '/community'], ['usr', '/users'], ['gm', '/games'], ['am', '/admaven'], ['net', '/network'], ['yt', '/youtube']]) if (path === pre || path.startsWith(pre + '/')) { src = s; path = path.slice(pre.length) || '/'; }
    let site = params.get('site') || null, tab = 'overview';
    if (path.startsWith('/site/')) site = decodeURIComponent(path.slice(6));
    else if (path.startsWith('/daily') && src === 'own') tab = 'daily';
    else if (path.startsWith('/sources') && src === 'own') tab = 'sources';
    else if (path.startsWith('/pages')) tab = 'pages';
    else if (path.startsWith('/live') && src !== 'gsc') tab = 'live';
    else if (path.startsWith('/tracker') && src === 'own') tab = 'tracker';
    else if (path.startsWith('/missing') && src === 'gsc') tab = 'missing';
    else if (path.startsWith('/index') && src === 'gsc') tab = 'index';
    else if (src === 'ads' && path.startsWith('/sites')) tab = 'sites';
    else if (src === 'ads' && path.startsWith('/setup')) tab = 'setup';
    // Braces matter: without them the 'rep' branch became the else of the tools loop's inner if,
    // so #/reports/daily and #/reports/history always fell back to the Dashboard.
    else if (src === 'tools') { for (const t of ['checker', 'speed', 'utm', 'links', 'broken', 'uptime', 'ranks']) if (path.startsWith('/' + t)) tab = t; }
    else if (src === 'rep') { for (const t of ['daily', 'history', 'view', 'compare']) if (path.startsWith('/' + t)) tab = t; }
    else if (src === 'growth') { for (const t of ['opportunities', 'models', 'weekly', 'recommendations']) if (path.startsWith('/' + t)) tab = t; }
    else if (src === 'usr') { for (const t of ['emails', 'regular', 'searches']) if (path.startsWith('/' + t)) tab = t; }
    else if (src === 'gm') { for (const t of ['top', 'new', 'entry', 'portals']) if (path.startsWith('/' + t)) tab = t; }
    // #/admaven/admaven and the old #/admaven/adsterra (Adsterra was removed) stay 'overview': the AdMaven page
    else if (src === 'am') { for (const t of ['countries', 'setup', 'impact', 'daily', 'status', 'compare']) if (path.startsWith('/' + t)) tab = t; }
    else if (src === 'net') { for (const t of ['sites', 'embed']) if (path.startsWith('/' + t)) tab = t; }
    else if (src === 'yt') { for (const t of ['videos', 'daily', 'scheduled']) if (path.startsWith('/' + t)) tab = t; }
    if (src === 'comm') tab = 'contact'; // the Inbox has one page
    if (site) site = site.toLowerCase().replace(/[^a-z0-9.-]/g, '') || null;
    return { src, tab, site, params };
  }
  function link({ src = state.src, tab = 'overview', site = null } = {}) {
    const base = BASE[src] || '#';
    if (tab === 'tracker') return '#/tracker';
    if (tab === 'overview') return site ? `${base}/site/${encodeURIComponent(site)}` : base === '#' ? '#/' : base;
    return `${base}/${tab}${site ? '?site=' + encodeURIComponent(site) : ''}`;
  }
  CL.link = link;
  CL.state = () => state;

  // ---------- sidebar ----------
  // connection dot per data source: on = ready, warn = Google token expired (one click to reconnect), off = not connected
  function srcState(src) {
    if (src === 'rep' || src === 'growth' || src === 'tools') return null;
    if (src === 'am') {
      return ADMAVEN.hasKey() ? ['on', 'AdMaven connected'] : ['off', 'No AdMaven API key'];
    }
    if (src === 'own' || src === 'comm' || src === 'usr' || src === 'gm' || src === 'net' || src === 'yt') return OWN.user() ? ['on', 'Signed in'] : ['off', 'Signed out'];
    const sc = src === 'ga' ? CL.GA_SCOPE : src === 'ads' ? CL.ADS_SCOPE : CL.GSC_SCOPE;
    return CL.gAuth.has(sc) ? ['on', 'Connected'] : CL.gAuth.known(sc) ? ['warn', 'Needs reconnect'] : ['off', 'Not connected'];
  }
  const dot = (src) => { const s = srcState(src); return s ? `<span class="nav-dot ${s[0]}" title="${esc(s[1])}"></span>` : ''; };
  // Sidebar, two parts: a slim dark rail with one icon per section (short label under it), and a panel with the
  // current section's title, connection state and its pages. Clicking a rail icon goes to that section
  // (the page you last had open there).
  const SEC_COLOR = { rep: '#6366f1', growth: '#10b981', comm: '#8b5cf6', own: '#ec4899', ga: '#f59e0b', gsc: '#22c55e', ads: '#3b82f6', tools: '#14b8a6', usr: '#0ea5e9', gm: '#ef4444', am: '#a855f7', net: '#2563eb', yt: '#dc2626' };
  const SHORT = { rep: 'Home', growth: 'Growth', comm: 'Inbox', usr: 'Users', own: 'Analytics', ga: 'GA4', gsc: 'Search', ads: 'AdSense', tools: 'Tools', gm: 'Games', am: 'Ads', net: 'Network' };
  const SEC_INFO = { rep: 'Every site at a glance', growth: '25-site SEO matrix & weekly reports', comm: 'Messages from your sites', usr: 'People who signed in', own: 'Our own visitor tracker', ga: 'Google Analytics 4', gsc: 'Search Console', ads: 'Earnings & approval', tools: 'Checks & helpers', gm: 'VOLTARC plays & earnings', am: 'AdMaven earnings', net: 'Floating icon & footer sync', yt: 'All your channels' };
  // GA4, Search Console and AdSense share one rail item, "Google"; its panel lists the pages of all three.
  const GOOGLE_G = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M45.1 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h11.8c-.5 2.8-2.1 5.1-4.4 6.7v5.5h7.1c4.2-3.8 6.6-9.5 6.6-16.2z"/><path fill="#34A853" d="M24 46c5.9 0 10.9-2 14.5-5.3l-7.1-5.5c-2 1.3-4.5 2.1-7.4 2.1-5.7 0-10.5-3.8-12.2-9H4.5v5.7C8.1 41.1 15.5 46 24 46z"/><path fill="#FBBC05" d="M11.8 28.3c-.4-1.3-.7-2.8-.7-4.3s.3-2.9.7-4.3V14H4.5C3 17 2.1 20.4 2.1 24s.9 7 2.4 10l7.3-5.7z"/><path fill="#EA4335" d="M24 10.7c3.2 0 6.1 1.1 8.4 3.3l6.3-6.3C34.9 4.2 29.9 2 24 2 15.5 2 8.1 6.9 4.5 14l7.3 5.7c1.7-5.2 6.5-9 12.2-9z"/></svg>';
  const GROUPS = { google: { title: 'Google', short: 'Google', info: 'GA4 · Search · AdSense', color: '#4285F4' } };
  const navItems = (g) => g.items.map(([tab, label, ic]) => {
    const on = state.src === g.src && (state.tab === tab || (tab === 'history' && (state.tab === 'view' || state.tab === 'compare')));
    const badge = g.src === 'own' && tab === 'live'
      ? '<span class="nav-count" data-live-count hidden></span>'
      : g.src === 'comm'
        ? '<span class="nav-count" data-inbox-open hidden></span>'
        : '';
    return `<a href="${link({ src: g.src, tab, site: tab === 'tracker' ? null : state.site })}" class="nav-item${on ? ' on' : ''}"${on ? ' aria-current="page"' : ''}>${itemIcon(g.src, tab, ic)}<span>${label}</span>${badge}</a>`;
  }).join('');
  function renderNav() {
    const g = NAV.find((x) => x.src === state.src) || NAV[0];
    const grp = g.group ? GROUPS[g.group] : null;
    const st = srcState(g.src);
    const seen = new Set();
    const yb = $('#ytBtn');
    if (g.src === 'yt') yb.setAttribute('aria-current', 'page'); else yb.removeAttribute('aria-current');
    const rail = NAV.filter((x) => !x.noRail).map((x) => {
      if (x.group) {
        if (seen.has(x.group)) return '';
        seen.add(x.group);
        const G = GROUPS[x.group], members = NAV.filter((y) => y.group === x.group), cur = g.group === x.group;
        const bad = members.map((y) => srcState(y.src)).find((s) => s && s[0] !== 'on');
        // the group opens on the member you used last
        const to = members.find((y) => y.src === lastGroupSrc[x.group]) || members[0];
        return `<a href="${link({ src: to.src, tab: lastTab[to.src] || 'overview', site: state.site })}" class="rail-item${cur ? ' on' : ''}" style="--c:${G.color}" title="${esc(G.title)}: ${esc(members.map((y) => y.title).join(', '))}"${cur ? ' aria-current="true"' : ''}>
          <span class="rail-ic has-logo">${GOOGLE_G}${bad ? `<i class="rail-dot ${bad[0]}"></i>` : ''}</span><span class="rail-label">${G.short}</span></a>`;
      }
      const cur = x.src === g.src, s = srcState(x.src);
      const badge = x.src === 'comm' ? '<span class="rail-badge" data-inbox-open hidden></span>' : x.src === 'own' ? '<span class="rail-badge live" data-live-count hidden></span>' : '';
      return `<a href="${link({ src: x.src, tab: lastTab[x.src] && lastTab[x.src] !== 'view' && lastTab[x.src] !== 'compare' ? lastTab[x.src] : 'overview', site: state.site })}" class="rail-item${cur ? ' on' : ''}" style="--c:${SEC_COLOR[x.src]}" title="${esc(x.title)}${s ? ' · ' + esc(s[1]) : ''}"${cur ? ' aria-current="true"' : ''}>
        <span class="rail-ic${CL.logo(x.src) ? ' has-logo' : ''}">${groupIcon(x)}${s && s[0] !== 'on' ? `<i class="rail-dot ${s[0]}"></i>` : ''}</span><span class="rail-label">${SHORT[x.src]}</span>${badge}</a>`;
    }).join('');
    const lists = grp
      ? NAV.filter((y) => y.group === g.group).map((y) => { const s = srcState(y.src); return `<div class="panel-label panel-sub"><span class="panel-sub-ic">${groupIcon(y)}</span>${esc(y.title)}${s ? `<i class="nav-dot ${s[0]}" title="${esc(s[1])}"></i>` : ''}</div>
          <nav class="panel-list" aria-label="${esc(y.title)} pages">${navItems(y)}</nav>`; }).join('')
      : `<div class="panel-label">${g.src === 'tools' ? 'Tools' : 'Pages'}</div>
        <nav class="panel-list" aria-label="${esc(g.title)} pages">${navItems(g)}</nav>`;
    $('#nav').innerHTML = `<div class="rail" role="navigation" aria-label="Sections">${rail}</div>
      <div class="panel" style="--c:${grp ? grp.color : SEC_COLOR[g.src]}">
        ${grp
          ? `<div class="panel-head"><span class="panel-ic has-logo">${GOOGLE_G}</span><div class="panel-t"><b>${esc(grp.title)}</b><span>${esc(grp.info)}</span></div></div>`
          : `<div class="panel-head"><span class="panel-ic${CL.logo(g.src) ? ' has-logo' : ''}">${groupIcon(g)}</span><div class="panel-t"><b>${esc(g.title)}</b><span>${st ? `<i class="nav-dot ${st[0]}"></i>${esc(st[1])}` : esc(SEC_INFO[g.src] || '')}</span></div></div>`}
        ${lists}
        ${state.site ? `<div class="panel-site"><span class="panel-label">Showing</span><a href="${link({ src: g.src, tab: state.tab === 'view' || state.tab === 'compare' ? 'overview' : state.tab, site: null })}" class="panel-site-chip" title="Show all sites">${favicon(state.site)}<span>${esc(siteName(state.site))}</span>${icon('x')}</a></div>` : ''}
      </div>`;
  }
  const openNav = (open) => document.body.classList.toggle('nav-open', open);
  $('#menuBtn').innerHTML = icon('menu');
  $('#sideClose').innerHTML = icon('x');
  $('#menuBtn').addEventListener('click', () => openNav(true));
  $('#sideClose').addEventListener('click', () => openNav(false));
  $('#scrim').addEventListener('click', () => openNav(false));
  $('#nav').addEventListener('click', (e) => { if (e.target.closest('a')) openNav(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.body.classList.contains('nav-open')) openNav(false); });

  // ---------- filters ----------
  function renderFilters() {
    const R = currentRange();
    const rb = $('#rangeBtn'), sb = $('#siteBtn');
    rb.innerHTML = `${icon('calendar')}<span class="dd-text"><b>${esc(rangeLabel())}</b><span class="dd-sub">${esc(shortRange(R.start, R.end))}</span></span>${icon('chev')}`;
    const repOther = state.src === 'rep' && ['history', 'view', 'compare'].includes(state.tab);
    const adsOther = state.src === 'ads' && state.tab !== 'overview';
    const tools = state.src === 'tools', toolsNoSite = tools && !['overview', 'speed', 'checker', 'broken', 'ranks'].includes(state.tab);
    const gmEntry = state.src === 'gm' && (state.tab === 'entry' || state.tab === 'portals');
    const ownDaily = state.src === 'own' && (state.tab === 'daily' || state.tab === 'sources'); // both pick their own days/months on the page
    const amSetup = state.src === 'am' && (state.tab === 'setup' || state.tab === 'impact' || state.tab === 'daily' || state.tab === 'status'); // Daily revenue has its own From/To on the page; Ads status is not date based
    const netSites = state.src === 'net' && state.tab === 'sites';
    rb.disabled = state.tab === 'live' || state.tab === 'tracker' || ownDaily || repOther || adsOther || gmEntry || amSetup || state.src === 'comm' || state.src === 'yt' || (state.src === 'net' && !netSites) || (tools && state.tab !== 'ranks');
    rb.title = rb.disabled ? (repOther ? 'Saved reports keep the range they were made with' : 'This page is not date based') : '';
    sb.innerHTML = `${state.site ? favicon(state.site) : icon('globe')}<span class="dd-text"><b>${esc(state.site || 'All sites')}</b></span>${icon('chev')}`;
    sb.disabled = state.tab === 'tracker' || repOther || adsOther || toolsNoSite || state.src === 'gm' || state.src === 'am' || state.src === 'yt' || (state.src === 'net' && !netSites);
    $('#refresh').innerHTML = icon('refresh');
  }

  $('#rangeBtn').addEventListener('click', () => popover($('#rangeBtn'), (el, close) => {
    const today = iso(istToday());
    const cur = currentRange();
    el.innerHTML = `<div class="pop-title">Date range</div>
      <div class="pop-list" role="listbox" aria-label="Date range">${PRESETS.map((p) => {
        const b = rangeBounds(p.v);
        return `<button type="button" class="mi" role="option" data-v="${p.v}" aria-selected="${range.preset === p.v}">${icon('check', 'mi-check')}<span class="mi-label">${esc(p.label)}</span><span class="mi-hint">${esc(shortRange(b.start, b.end))}</span></button>`;
      }).join('')}</div>
      <form class="pop-foot" novalidate>
        <div class="pop-sub">Custom range${range.preset === 'custom' ? ' <span class="note">(selected)</span>' : ''}</div>
        <div class="custom-row">
          <label>From<input type="date" name="from" max="${today}" value="${esc(range.preset === 'custom' ? range.from : cur.start)}" required></label>
          <label>To<input type="date" name="to" max="${today}" value="${esc(range.preset === 'custom' ? range.to : cur.end)}" required></label>
        </div>
        <button class="btn primary sm" type="submit">Apply custom range</button>
      </form>`;
    el.querySelectorAll('.mi').forEach((b) => b.addEventListener('click', () => { close(); setRange(b.dataset.v); route(); }));
    $('form', el).addEventListener('submit', (e) => {
      e.preventDefault();
      const f = e.target.from.value, t = e.target.to.value;
      if (!f || !t) { (f ? e.target.to : e.target.from).focus(); return; }
      close(); setRange('custom', f < t ? f : t, f < t ? t : f); route();
    });
  }));

  // Site picker: a grid of tiles (3 columns on desktop, fewer on small screens) with search; stays inside the viewport.
  const NAMES = CFG.siteNames || {};
  const siteName = (h) => NAMES[h] || h.split('.')[0];
  $('#siteBtn').addEventListener('click', () => popover($('#siteBtn'), (el, close) => {
    const list = SITES.slice();
    if (state.site && !list.includes(state.site)) list.push(state.site);
    const items = [
      { v: '', name: 'All sites', host: `${SITES.length} sites together`, ic: `<span class="sm-ic">${icon('globe')}</span>` },
      ...list.map((h) => ({ v: h, name: siteName(h), host: h, ic: favicon(h) })),
    ];
    const cur = state.site || '';
    el.innerHTML = `<div class="sm-head"><div class="pop-title">Choose a site</div>
        <label class="pop-search">${icon('search')}<input type="search" data-autofocus placeholder="Search sites" aria-label="Search sites" autocomplete="off"></label></div>
      <div class="sm-grid" role="listbox" aria-label="Sites">${items.map((it, i) => `<button type="button" class="mi sm-tile" role="option" data-i="${i}" aria-selected="${it.v === cur}" title="${esc(it.v || it.name)}">${it.ic}<span class="sm-text"><span class="sm-name">${esc(it.name)}</span><span class="sm-host">${esc(it.host)}</span></span>${icon('check', 'mi-check')}</button>`).join('')}</div>
      <div class="pop-empty" hidden>No site matches</div>`;
    const tiles = [...el.querySelectorAll('.sm-tile')];
    tiles.forEach((b) => b.addEventListener('click', () => { close(); location.hash = link({ src: state.src, tab: state.tab, site: items[+b.dataset.i].v || null }); }));
    const input = $('input', el);
    input.addEventListener('input', () => {
      const q = input.value.trim().toLowerCase();
      let any = false;
      tiles.forEach((b) => { const it = items[+b.dataset.i]; const hit = !q || (it.v + ' ' + it.name).toLowerCase().includes(q); b.hidden = !hit; any ||= hit; });
      $('.pop-empty', el).hidden = any;
    });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const b = tiles.find((x) => !x.hidden); if (b) b.click(); } });
  }, { cls: 'pop-gridmenu' }));

  $('#refresh').addEventListener('click', () => {
    const b = $('#refresh');
    b.classList.add('spin'); setTimeout(() => b.classList.remove('spin'), 700);
    OWN.clear(); GA.clear(); GSC.clear(); REP.clear(); if (window.GROWTH) GROWTH.clear(); ADS.clear(); TOOLS.clear(); INBOX.clear(); USERS.clear(); GAMES.clear(); ADMAVEN.clear(); NET.clear(); YT.clear(); route();
  });

  // ---------- account + theme ----------
  const THEMES = [['system', 'System', 'monitor'], ['light', 'Light', 'sun'], ['dark', 'Dark', 'moon']];
  const theme = () => store.get('cl_theme') || 'system';
  function setTheme(t) {
    store.set('cl_theme', t === 'system' ? null : t);
    if (t === 'system') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
  }
  function avatar(u) {
    if (u && u.photoURL) return `<img src="${esc(u.photoURL)}" alt="" referrerpolicy="no-referrer">`;
    return esc(((u && (u.displayName || u.email)) || '?').trim().charAt(0).toUpperCase());
  }
  // Sidebar footer: avatar + name + email; opens the account / theme menu.
  function renderAccount() {
    const u = OWN.user();
    $('#accountBtn').innerHTML = `<span class="acct-av-sm">${u ? avatar(u) : icon('monitor')}</span><span class="acct-txt"><b>${esc(u ? u.displayName || 'Signed in' : 'Not signed in')}</b><span>${esc(u ? u.email || '' : 'Account & theme')}</span></span>${icon('chev', 'acct-chev')}`;
  }
  $('#accountBtn').addEventListener('click', () => popover($('#accountBtn'), (el, close) => {
    const u = OWN.user(), G = CL.gAuth;
    const gKnown = G.known(CL.GA_SCOPE) || G.known(CL.GSC_SCOPE), gLive = !!G.token();
    const row = (label, src, extra = '') => { const [k, t] = srcState(src); return `<div class="acct-row"><span>${label}</span><span class="status ${k}">${t}${extra}</span></div>`; };
    el.setAttribute('role', 'menu');
    el.innerHTML = `${u ? `<div class="acct"><span class="acct-av">${avatar(u)}</span><div style="min-width:0"><div class="acct-name">${esc(u.displayName || 'Signed in')}</div><div class="note">${esc(u.email || '')}</div></div></div>` : '<div class="pop-title">Not signed in</div>'}
      <div class="pop-title">Data sources</div>
      <div class="acct-rows">
        ${row('CodeLove Analytics', 'own')}
        ${row('Google Analytics', 'ga')}
        ${row('Search Console', 'gsc')}
        ${row('AdSense', 'ads')}
        ${gKnown ? `<div class="acct-g note">${G.email() ? `Google: ${esc(G.email())}` : 'Google account connected'}${gLive ? ` · renews in ${G.minutesLeft()} min` : ''}</div>` : ''}
      </div>
      ${gKnown ? `${gLive ? '' : `<button type="button" class="mi" id="gRecon" role="menuitem">${icon('refresh')}<span class="mi-label">Reconnect Google</span></button>`}
        <button type="button" class="mi" id="gSwitchBtn" role="menuitem">${icon('globe')}<span class="mi-label">Switch Google account</span></button>
        <button type="button" class="mi" id="gForget" role="menuitem">${icon('x')}<span class="mi-label">Disconnect Google</span></button>` : ''}
      <div class="pop-sep"></div>
      <div class="pop-title">Theme</div>
      <div class="theme-seg">${THEMES.map(([v, l, ic]) => `<button type="button" data-t="${v}" aria-pressed="${theme() === v}">${icon(ic)}${l}</button>`).join('')}</div>
      ${u || gKnown ? `<div class="pop-sep"></div><button type="button" class="mi danger" id="signoutBtn" role="menuitem">${icon('logout')}<span class="mi-label">Sign out of everything</span></button>` : ''}`;
    el.querySelectorAll('.theme-seg button').forEach((b) => b.addEventListener('click', () => {
      setTheme(b.dataset.t);
      el.querySelectorAll('.theme-seg button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      window.dispatchEvent(new Event('resize'));
    }));
    const on = (id, fn) => { const b = $('#' + id, el); if (b) b.addEventListener('click', fn); };
    // these open Google's window, so they run straight from the click
    on('gRecon', () => { close(false); G.renew(true).then(route, (e) => { if (e.code !== 'popup_closed') alert(e.message); }); });
    on('gSwitchBtn', () => { close(false); G.switchAccount().then(() => { GA.clear(); GSC.clear(); route(); }, (e) => { if (e.code !== 'popup_closed') alert(e.message); }); });
    on('gForget', () => { close(false); GA.signOut(); GSC.clear(); route(); });
    on('signoutBtn', () => { close(false); GA.signOut(); GSC.clear(); OWN.signOut(); route(); });
  }));
  CL.gAuth.onChange(() => { renderNav(); renderAccount(); });

  // Keep Google connected without asking: Google tokens last 1 hour and the browser only lets the (self-closing,
  // no-consent) renew window open right after a click. So the first click anywhere after expiry renews it quietly.
  let renewing = false;
  document.addEventListener('pointerdown', () => {
    const G = CL.gAuth;
    if (renewing || G.token() || !(G.known(CL.GA_SCOPE) || G.known(CL.GSC_SCOPE))) return;
    if (state.src === 'own' || state.src === 'comm' || state.src === 'usr' || state.src === 'gm' || state.src === 'am' || state.src === 'net' || state.src === 'yt') return; // these sections don't use the Google OAuth token
    renewing = true;
    G.renew(true).then(() => { if (state.src !== 'own' && state.src !== 'comm') route(); }, () => {}).finally(() => { renewing = false; });
  }, true);
  // charts read CSS colours at draw time; redraw them when the OS theme flips
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { if (theme() === 'system') route(); });

  // ---------- router ----------
  function route() {
    const id = ++renderId;
    const alive = () => id === renderId;
    hideTip(); closePop(false);
    OWN.stop(); GA.stop(); INBOX.stop(); YT.stop();
    const prev = state;
    // old Ads links (the separate AdMaven page, and Adsterra which was removed) now show the AdMaven page at #/admaven
    if (/^#\/admaven\/(admaven|adsterra)(?=$|[/?])/.test(location.hash)) history.replaceState(null, '', '#/admaven');
    state = parse();
    lastTab[state.src] = state.tab;
    const navEntry = NAV.find((x) => x.src === state.src);
    if (navEntry && navEntry.group) lastGroupSrc[navEntry.group] = state.src;
    const navChanged = prev.tab !== state.tab || prev.src !== state.src;
    if (navChanged) { delete $('#app').dataset.filled; scrollTo({ top: 0 }); }
    document.body.dataset.src = state.src;
    renderNav(); renderFilters(); renderAccount();
    OWN.updateBadge();
    INBOX.updateBadge();
    const ctx = { R: currentRange(), alive, site: state.site, tab: state.tab, params: state.params };
    SECTION[state.src]().route(ctx);
  }
  addEventListener('hashchange', route);
  addEventListener('cl-am-key', () => renderNav()); // AdMaven key saved/removed: update its connection dot

  OWN.init();
  TOOLS2.startUptime(); // background uptime checks + red alert on every page when a site is down
  OWN.onAuth(() => { renderAccount(); renderNav(); OWN.updateBadge(); INBOX.watch(); INBOX.updateBadge(); if (state.src === 'own' || state.src === 'comm' || state.src === 'usr' || state.src === 'gm' || state.src === 'net' || state.src === 'yt') route(); });
  route();
})();
