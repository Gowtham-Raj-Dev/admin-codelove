/* YouTube (#/youtube): every channel in one place, opened with the YouTube button in the top bar.
 * The numbers come from the codeloveYouTube function (youtube-for-me/functions/src/codelove/youtube.ts), which uses
 * the channel connections of the YouTube app and answers only the owner. While the page is open it asks again every
 * 2 minutes; the function keeps an answer that long too, because the YouTube quota is shared with the uploads.
 * Pages: overview, videos, daily (YouTube Analytics, 1–2 days late), scheduled. */
(() => {
  'use strict';
  const { $, $$, num, compact, dur, durAxis, esc, div, icon, store, pageHead, loading, paint, table, kpiChart, sparkline, iso, addDays, istToday, fmtDate, parseIso } = CL;
  const CFG = window.ADMIN_CONFIG || {};
  const OWNER = CFG.ownerEmail || '';
  const app = $('#app');
  const EVERY = 120000;
  const COLORS = ['#3b82f6', '#f59e0b', '#a855f7', '#10b981', '#ef4444'];
  const PERIODS = [[7, 'Last 7 days'], [28, 'Last 28 days'], [90, 'Last 90 days']];

  let data = null, first = null, timer = 0, asking = null;
  const ui = { ch: store.get('cl_yt_ch') || '', days: +(store.get('cl_yt_days') || 28) };

  // ---------- data ----------
  async function fetchData() {
    const u = OWN.user();
    if (!CFG.youtubeApi || !u) throw new Error('Not signed in.');
    const r = await fetch(CFG.youtubeApi, { cache: 'no-store', headers: { Authorization: `Bearer ${await u.getIdToken()}` } });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || `The YouTube function answered ${r.status}.`);
    j.channels.forEach((c, i) => { c.color = COLORS[i % COLORS.length]; c.list = c.list || []; c.days = c.days || []; });
    data = j;
    first = first || Object.fromEntries(j.channels.map((c) => [c.id, liveSum(c)]));
    return j;
  }
  const load = () => (asking = asking || fetchData().finally(() => { asking = null; }));

  const isPublic = (v) => v.privacy === 'public';
  const isBooked = (v) => v.privacy === 'private' && v.publishAt && Date.parse(v.publishAt) > Date.now();
  const liveSum = (c) => c.list.filter(isPublic).reduce((a, v) => a + v.views, 0);
  const newest = (a, b) => Date.parse(b.published) - Date.parse(a.published);
  const soonest = (a, b) => Date.parse(a.publishAt) - Date.parse(b.publishAt);
  const okChannels = () => data.channels.filter((c) => !c.error);
  const picked = () => { const all = data.channels, one = all.filter((c) => c.id === ui.ch); return one.length ? one : all; };
  const nameOf = (c) => c.title || (CFG.youtubeNames || {})[c.id] || c.id;

  // ---------- small pieces ----------
  const when = (t) => new Date(t).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  const clock = (t) => new Date(t).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' });
  const dayOf = (t) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const plus = (n) => (n == null ? '–' : (n > 0 ? '+' : '') + num(n));
  const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const pic = (c, cls = '') => (c.thumb ? `<img class="yt-av ${cls}" src="${esc(c.thumb)}" alt="" referrerpolicy="no-referrer" width="44" height="44">` : `<span class="yt-av ${cls}">${esc(nameOf(c).charAt(0))}</span>`);
  const watch = (v) => (isPublic(v) ? `https://www.youtube.com/watch?v=${encodeURIComponent(v.id)}` : `https://studio.youtube.com/video/${encodeURIComponent(v.id)}/edit`);
  const videoCell = (v) => `<a class="yt-vid" href="${watch(v)}" target="_blank" rel="noopener"><img src="${esc(v.thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer" width="72" height="41"><span><b>${esc(v.title)}</b><span class="note">${esc(v.chName)} · ${mmss(v.seconds)}</span></span></a>`;
  const chips = () => `<div class="chips yt-chips" role="group" aria-label="Channel"><button type="button" class="chip" data-ch="" aria-pressed="${picked().length > 1}">All channels</button>${data.channels.map((c) => `<button type="button" class="chip" data-ch="${esc(c.id)}" aria-pressed="${ui.ch === c.id}">${esc(nameOf(c))}</button>`).join('')}</div>`;
  const periods = () => `<div class="chips yt-chips" role="group" aria-label="Period">${PERIODS.map(([n, l]) => `<button type="button" class="chip" data-days="${n}" aria-pressed="${ui.days === n}">${l}</button>`).join('')}</div>`;
  const head = (title, sub) => pageHead('YouTube', title, sub, `<span class="yt-live"><i></i>Updated ${esc(clock(data.at))}</span>`);
  const rowsOf = (list) => list.flatMap((c) => c.list.map((v) => ({ ...v, chName: nameOf(c), at: Date.parse(v.published) })));

  // channels whose connection has no analytics permission: their day-wise numbers can't be read yet
  function missingNote(list) {
    const no = list.filter((c) => c.analytics === 'no-permission'), bad = list.filter((c) => c.analytics === 'error');
    return (no.length ? `<p class="note yt-warn">${icon('setup')}<span><b>${esc(no.map(nameOf).join(', '))}</b>: day-wise numbers need one more permission. <a href="${esc(CFG.youtubeApp)}" target="_blank" rel="noopener">Reconnect the channel in the YouTube app</a> and tick “View YouTube Analytics reports”.</span></p>` : '')
      + (bad.length ? `<p class="note yt-warn">${icon('setup')}<span><b>${esc(bad.map(nameOf).join(', '))}</b>: YouTube Analytics did not answer. It is tried again on the next update.</span></p>` : '');
  }

  // ---------- daily numbers ----------
  function dayRows(list) {
    const has = list.filter((c) => c.analytics === 'ok');
    const last = has.flatMap((c) => c.days.map((d) => d.d)).sort().pop();
    if (!last) return [];
    const out = [];
    for (let i = ui.days - 1; i >= 0; i--) {
      const d = iso(addDays(parseIso(last), -i));
      const r = { iso: d, label: fmtDate(d), short: parseIso(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), views: 0, sec: 0, subs: 0 };
      has.forEach((c) => {
        const x = c.days.find((y) => y.d === d);
        r['v_' + c.id] = x ? x.views : 0;
        if (x) { r.views += x.views; r.sec += x.minutes * 60; r.subs += x.gained - x.lost; }
      });
      out.push(r);
    }
    return out;
  }
  const sum = (rows, k) => rows.reduce((a, r) => a + r[k], 0);
  function dayChart(rows) {
    return kpiChart({
      metrics: [
        { k: 'views', label: 'Views', value: num(sum(rows, 'views')), fmt: num, axis: compact },
        { k: 'sec', label: 'Watch time', value: dur(sum(rows, 'sec')), fmt: dur, axis: durAxis },
        { k: 'subs', label: 'New subscribers', value: plus(sum(rows, 'subs')), fmt: num, axis: compact },
      ],
      pts: rows,
      storeKey: 'cl_yt_metric',
      summary: (p) => `${num(p.views)} views · ${plus(p.subs)} subscribers`,
      note: 'From YouTube Analytics, which is 1–2 days late. New subscribers = gained minus lost.',
    });
  }

  // ---------- pages ----------
  function card(c) {
    if (c.error) return `<section class="card yt-card" style="--c:${c.color}"><div class="yt-head">${pic(c)}<div><b>${esc(nameOf(c))}</b><span class="note">Not loaded</span></div></div><p class="note yt-warn">${icon('setup')}<span>${esc(c.error)} <a href="${esc(CFG.youtubeApp)}" target="_blank" rel="noopener">Open the YouTube app</a></span></p></section>`;
    const last = c.list.filter(isPublic).sort(newest)[0], booked = c.list.filter(isBooked).sort(soonest);
    const live = liveSum(c) - ((first || {})[c.id] ?? liveSum(c));
    const days = c.days.slice(-28).map((d) => d.views);
    const has = c.analytics === 'ok', S = (n, f) => c.days.slice(-n).reduce((a, d) => a + f(d), 0);
    const box = (label, value, sub = '') => `<div><dt>${label}</dt><dd>${value}</dd>${sub ? `<span>${sub}</span>` : ''}</div>`;
    const since = (t) => (t ? `${dayOf(t) === dayOf(Date.now()) ? 'since' : 'since yesterday'} ${esc(clock(t))}` : 'views');
    return `<section class="card yt-card" style="--c:${c.color}">
      <div class="yt-head">${pic(c)}<div><b>${esc(nameOf(c))}</b><a class="note" href="https://www.youtube.com/channel/${esc(c.id)}" target="_blank" rel="noopener">${esc(c.handle || 'Open channel')}</a></div>${live > 0 ? `<span class="yt-up" title="New views since you opened this page">+${num(live)} now</span>` : ''}</div>
      <dl class="yt-nums"><div><dt>Subscribers</dt><dd>${num(c.subs)}</dd></div><div><dt>Total views</dt><dd>${num(c.views)}</dd></div><div><dt>Videos</dt><dd>${num(c.videos)}</dd></div></dl>
      <dl class="yt-nums yt-grow">
        <div class="yt-hour"><dt>Last 60 minutes</dt><dd>${plus(c.hour)}</dd><span>${since(c.hourSince)}</span></div>
        ${box('Today', plus(c.today), since(c.todaySince))}${box('Last 24 hours', plus(c.day), since(c.daySince))}
        ${has ? box('Last 7 days', num(S(7, (d) => d.views)), 'views') + box('Last 28 days', num(S(28, (d) => d.views)), 'views')
          + box('Watch time', dur(S(28, (d) => d.minutes) * 60), '28 days') + box('Subscribers', plus(S(28, (d) => d.gained - d.lost)), '28 days') : ''}
      </dl>
      ${c.analytics === 'no-permission' ? `<p class="note yt-warn">${icon('setup')}<span>7 days, 28 days, watch time: <a href="${esc(CFG.youtubeApp)}" target="_blank" rel="noopener">reconnect this channel</a> and tick “View YouTube Analytics reports”.</span></p>` : ''}
      ${days.length > 1 ? `<div class="yt-spark" title="Views per day, last 28 days">${sparkline(days)}</div>` : ''}
      <ul class="yt-lines">
        <li><span>Latest</span>${last ? `<a href="${watch(last)}" target="_blank" rel="noopener">${esc(last.title)}</a><b>${num(last.views)} ${last.views === 1 ? 'view' : 'views'}</b>` : '<em>No public video yet</em>'}</li>
        <li><span>Next</span>${booked.length ? `<a href="${watch(booked[0])}" target="_blank" rel="noopener">${esc(booked[0].title)}</a><b>${esc(when(booked[0].publishAt))}</b>` : '<em>Nothing scheduled</em>'}</li>
      </ul></section>`;
  }

  const VIDEO_COLS = [
    { key: 'title', label: 'Video', html: videoCell, cls: 'yt-c-vid' },
    { key: 'at', label: 'Published', num: true, html: (v) => esc(when(v.published)) },
    { key: 'views', label: 'Views', num: true, fmt: num, bar: true },
    { key: 'hour', label: '60 min', num: true, fmt: plus },
    { key: 'today', label: 'Today', num: true, fmt: plus },
    { key: 'day', label: '24 hours', num: true, fmt: plus },
    { key: 'likes', label: 'Likes', num: true, fmt: num },
    { key: 'comments', label: 'Comments', num: true, fmt: num },
  ];

  const PAGES = {
    overview() {
      const list = picked(), ok = okChannels(), rows = dayRows(list);
      const part = ok.some((c) => c.daySince);
      paint(head('Channels', `${num(ok.reduce((a, c) => a + c.subs, 0))} subscribers · ${num(ok.reduce((a, c) => a + c.views, 0))} views in total`) + chips()
        + `<div class="yt-cards">${list.map(card).join('')}</div>`
        + `<p class="note yt-gap">Last 60 minutes, Today and Last 24 hours are counted here every 10 minutes${part ? '. The counting is new, so until it has run for a day, older videos count only from its start and videos posted in that time count in full' : ''}. 7 and 28 days come from YouTube Analytics, which is 1–2 days late.</p>`
        + periods() + '<div id="ytChart"></div>' + missingNote(list)
        + `<section class="card"><div class="card-head"><h2>Newest videos</h2><a href="#/youtube/videos">All videos</a></div><div class="tbl" id="ytVideos"></div></section>`);
      if (rows.length) $('#ytChart').replaceWith(dayChart(rows));
      table($('#ytVideos'), VIDEO_COLS, rowsOf(list).filter(isPublic).sort(newest).slice(0, 10), { sort: 'at' });
    },
    videos() {
      const list = picked(), rows = rowsOf(list).filter(isPublic);
      paint(head('Videos', `${num(rows.length)} public videos · click a column to sort`) + chips() + '<section class="card"><div class="tbl" id="ytVideos"></div></section>');
      table($('#ytVideos'), VIDEO_COLS, rows, { sort: 'at', search: 'Search videos', pageSize: 100 });
    },
    daily() {
      const list = picked(), rows = dayRows(list), has = list.filter((c) => c.analytics === 'ok');
      paint(head('Day by day', 'Views, watch time and subscribers of each day') + chips() + periods() + '<div id="ytChart"></div>' + missingNote(list)
        + (rows.length ? '<section class="card"><div class="card-head"><h2>Every day</h2></div><div class="tbl" id="ytDays"></div></section>' : ''));
      if (!rows.length) return;
      $('#ytChart').replaceWith(dayChart(rows));
      table($('#ytDays'), [
        { key: 'iso', label: 'Date', html: (r) => esc(r.label) },
        ...(has.length > 1 ? has.map((c) => ({ key: 'v_' + c.id, label: nameOf(c), num: true, fmt: num })) : []),
        { key: 'views', label: has.length > 1 ? 'All views' : 'Views', num: true, fmt: num, bar: true },
        { key: 'sec', label: 'Watch time', num: true, fmt: dur },
        { key: 'subs', label: 'New subscribers', num: true, fmt: plus },
      ], rows, { sort: 'iso', pageSize: 100 });
    },
    scheduled() {
      const rows = rowsOf(picked()).filter(isBooked).map((v) => ({ ...v, go: Date.parse(v.publishAt) }));
      paint(head('Scheduled', `${num(rows.length)} videos go public by themselves · Indian time`) + chips()
        + (rows.length ? '<section class="card"><div class="tbl" id="ytVideos"></div></section>' : '<section class="card"><p class="empty">Nothing is scheduled.</p></section>'));
      if (rows.length) table($('#ytVideos'), [
        { key: 'title', label: 'Video', html: videoCell, cls: 'yt-c-vid' },
        { key: 'go', label: 'Goes public', num: true, lowFirst: true, html: (v) => `<b>${esc(when(v.publishAt))}</b>` },
      ], rows, { sort: 'go', asc: true, pageSize: 100 });
    },
  };

  function draw(tab) {
    PAGES[tab]();
    $$('[data-ch]', app).forEach((b) => { b.onclick = () => { ui.ch = b.dataset.ch; store.set('cl_yt_ch', ui.ch || null); draw(tab); }; });
    $$('[data-days]', app).forEach((b) => { b.onclick = () => { ui.days = +b.dataset.days; store.set('cl_yt_days', String(ui.days)); draw(tab); }; });
  }

  async function route({ alive, tab }) {
    OWN.init();
    const u = await OWN.authReady();
    if (!alive()) return;
    if (!u) return OWN.viewSignIn();
    if (OWNER && u.email !== OWNER) return OWN.viewSignIn(`${u.email} is not allowed. Sign out (top right) and use ${OWNER}.`);
    if (data) draw(tab); else loading('Loading your channels…');
    const tick = async () => {
      // a hidden tab asks for nothing, to save the shared YouTube quota
      if (!alive() || document.hidden) return;
      const old = data;
      try {
        await load();
        // don't pull the page away from under someone who is searching
        const typing = $('.search input', app);
        if (alive() && (data !== old || !app.dataset.filled) && !(typing && (typing.value || document.activeElement === typing))) draw(tab);
      } catch (err) {
        if (!alive() || data) return; // keep the last numbers; the header shows how old they are
        paint(pageHead('YouTube', 'Channels', '') + `<section class="card"><p class="empty">Could not load the channels: ${esc(err.message)}</p><p><button type="button" class="btn" id="ytAgain">Try again</button></p></section>`, false);
        $('#ytAgain').onclick = () => { loading('Loading your channels…'); tick(); };
      }
    };
    stop();
    timer = setInterval(tick, EVERY);
    if (!data || Date.now() - data.at > EVERY) tick();
  }
  function stop() { clearInterval(timer); timer = 0; }
  // back on the tab after a while: bring the numbers up to date at once
  document.addEventListener('visibilitychange', () => { if (!document.hidden && timer && data && Date.now() - data.at > EVERY) CL.rerender(); });

  window.YT = { route, stop, clear: () => { if (data) data.at = 0; } };
})();
