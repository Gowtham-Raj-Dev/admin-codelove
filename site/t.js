/* CodeLove Analytics tracker. Add to every site:  <script defer src="https://admin.codelove.in/t.js"></script>
 * Counts visitors, visits, page views, time on page (visible + active), clicks, sources and live
 * visitors into Cloud Firestore (project codelove-analytics). No cookies; one random id in localStorage.
 * Everything is pre-aggregated into ONE document per site per day (IST): d/{YYYY-MM-DD}_{host_with_underscores},
 * so every flush is a single Firestore write.
 * Also counted in the day doc: q (searches typed in the site's own search boxes), sq (search words passed by a
 * search engine or utm_term), en (entry page per source: "google :: /page"), fq (how many days a visitor has come).
 * Signed-in people: if the page has a Firebase Auth login (read from the site's own Firebase storage on the same
 * origin) or calls window.clUser({uid,email,name,photo,provider}), their visits also go to u/{e_email | u_uid},
 * one doc per person across all sites, so the admin can see who logs in where and how regularly. */
(function () {
  'use strict';
  var PROJECT = 'codelove-analytics';
  var API_KEY = 'AIzaSyDxvgBOnJBPpUNgoYk_8Dpk85ahxMrqv5I';
  var COMMIT = 'https://firestore.googleapis.com/v1/projects/' + PROJECT + '/databases/(default)/documents:commit?key=' + API_KEY;
  var DOC = 'projects/' + PROJECT + '/databases/(default)/documents/d/';
  var UDOC = 'projects/' + PROJECT + '/databases/(default)/documents/u/';
  // Maps added later than the first rules. If the deployed rules don't know them yet, a write with them is refused,
  // so the tracker drops them for the rest of the session (LITE) instead of losing every count.
  var NEW_MAPS = { q: 1, sq: 1, en: 1, fq: 1 };
  var FLUSH_MS = 60000, IDLE_MS = 5 * 60 * 1000, SESSION_MS = 30 * 60 * 1000;
  if (window.__clTracker) return;
  window.__clTracker = 1;
  try {
    var ua = navigator.userAgent || '';
    if (
      navigator.webdriver ||
      !ua ||
      /bot|crawl|spider|slurp|mediapartners|adsbot|inspectiontool|lighthouse|pagespeed|gtmetrix|pingdom|uptime|headless|phantom|selenium|playwright|puppeteer|preview|facebookexternalhit|twitterbot|whatsapp|telegram|discord|bytespider|petalbot|semrush|ahrefs|mj12bot|dotbot|yandex|baidu|applebot|bingpreview|duckduck|python|curl|wget|axios|node-fetch/i.test(ua) ||
      window.__playwright ||
      window.__pw_manual ||
      window.__nightmare ||
      window._phantom ||
      window.callPhantom ||
      document.__selenium_unwrapped ||
      (Array.isArray(navigator.languages) && navigator.languages.length === 0) ||
      (window.innerWidth === 0 && window.innerHeight === 0)
    ) return;
  } catch (e) { return; }
  try { if (window.top !== window.self) return; } catch (e) { return; }

  var host = location.hostname.replace(/^www\./, '').toLowerCase();
  if (!/(^|\.)codelove\.in$/.test(host) && host !== 'localhost') return;
  var site = host.replace(/\./g, '_');

  function lg(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function ls(k, v) { try { localStorage.setItem(k, v); } catch (e) { } }
  function sg(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function ss(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { } }
  var LITE = sg('cl_lite') === '1';

  var fmtDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });
  var fmtHour = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hourCycle: 'h23' });
  function day() { return fmtDay.format(new Date()); }
  function hour() { return fmtHour.format(new Date()).slice(0, 2); }
  // Map keys: URL-encoded, dots encoded too, so they are safe Firestore field names.
  function key(s) { return encodeURIComponent(String(s)).replace(/\./g, '%2E').replace(/[*'()!~]/g, function (c) { return '%' + c.charCodeAt(0).toString(16).toUpperCase(); }).slice(0, 300); }
  function fp(parts) { return parts.map(function (p) { return '`' + String(p).replace(/\\/g, '\\\\').replace(/`/g, '\\`') + '`'; }).join('.'); }

  var vid = lg('cl_vid');
  var isNew = !vid;
  if (!vid) { vid = (Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/[^a-z0-9]/g, '').slice(0, 20); ls('cl_vid', vid); }

  // pending: { day: { 'a\u0001b\u0001c': n } }, titles: { day: { pageKey: title } }
  var pend = {}, titles = {}, titleSent = {}, curPath = '', liveDay = '', dirty = false;
  function inc(parts, n) {
    var d = day(), k = parts.join('\u0001');
    var m = pend[d] || (pend[d] = {});
    m[k] = (m[k] || 0) + (n || 1);
    dirty = true;
  }

  function device() {
    var ua = navigator.userAgent;
    if (/iPad|Tablet|PlayBook|Silk|(Android(?!.*Mobile))/i.test(ua)) return 'Tablet';
    if (/Mobi|iPhone|iPod|Android.*Mobile|Opera Mini|IEMobile/i.test(ua)) return 'Mobile';
    return 'Desktop';
  }
  function browser() {
    var ua = navigator.userAgent;
    if (/Edg\//.test(ua)) return 'Edge';
    if (/OPR\/|Opera/.test(ua)) return 'Opera';
    if (/SamsungBrowser/.test(ua)) return 'Samsung';
    if (/Firefox\//.test(ua)) return 'Firefox';
    if (/Chrome\//.test(ua)) return /; wv\)/.test(ua) ? 'Android WebView' : 'Chrome';
    if (/Safari\//.test(ua)) return 'Safari';
    return 'Other';
  }
  function source() {
    var q = new URLSearchParams(location.search);
    var utm = q.get('utm_source') || q.get('ref') || q.get('source');
    if (utm) return utm.toLowerCase().slice(0, 60);
    var r = document.referrer;
    if (!r) return 'direct';
    try {
      var h = new URL(r).hostname.replace(/^www\./, '').toLowerCase();
      if (h === host) return null;
      if (/(^|\.)google\./.test(h)) return 'google';
      if (/(^|\.)bing\.com$/.test(h)) return 'bing';
      if (/youtube\.com$|youtu\.be$/.test(h)) return 'youtube';
      if (/facebook\.com$|fb\.com$/.test(h)) return 'facebook';
      if (/instagram\.com$/.test(h)) return 'instagram';
      if (/t\.co$|twitter\.com$|x\.com$/.test(h)) return 'x/twitter';
      if (/whatsapp/.test(h)) return 'whatsapp';
      if (/duckduckgo/.test(h)) return 'duckduckgo';
      if (/yahoo\./.test(h)) return 'yahoo';
      return h;
    } catch (e) { return 'direct'; }
  }
  // Search words: Google never passes them (Search Console shows those), but utm_term and some engines do.
  function cleanTerm(v) {
    v = String(v || '').replace(/\s+/g, ' ').trim().toLowerCase();
    if (v.length < 2 || v.length > 80 || /@|https?:|www\.|\.(com|in|net|org)\b|\d{6,}/.test(v)) return '';
    return v;
  }
  function refTerm() {
    var t = new URLSearchParams(location.search).get('utm_term');
    if (t) return cleanTerm(t);
    try {
      var u = new URL(document.referrer);
      if (u.hostname.replace(/^www\./, '').toLowerCase() === host) return '';
      var p = u.searchParams;
      return cleanTerm(p.get('q') || p.get('p') || p.get('query') || p.get('text') || p.get('wd') || '');
    } catch (e) { return ''; }
  }
  // On-site search: ?q= / ?search= … in the page URL, or what is typed in a search box (Enter, change, or a pause).
  var SEARCH_PARAMS = ['q', 'query', 'search', 'keyword', 'keywords', 'term', 's'];
  var searchedHere = {};
  function searched(v) {
    var t = cleanTerm(v);
    if (!t) return;
    var k = curPath + '\u0001' + t;
    if (searchedHere[k]) return;
    // typing "mine", pause, then "minecraft": if "mine" on this page is not sent yet, count only "minecraft"
    var m = pend[day()];
    for (var o in searchedHere) {
      var ot = o.split('\u0001')[1], pk = 'q\u0001' + key(ot);
      if (o.indexOf(curPath + '\u0001') === 0 && t.indexOf(ot) === 0 && m && m[pk]) { if (!--m[pk]) delete m[pk]; }
    }
    searchedHere[k] = 1;
    inc(['q', key(t)]);
    flushSoon();
  }
  function urlSearch() {
    var q = new URLSearchParams(location.search);
    for (var i = 0; i < SEARCH_PARAMS.length; i++) { var v = q.get(SEARCH_PARAMS[i]); if (v) { searched(v); return; } }
  }
  function isSearchBox(el) {
    if (!el || el.tagName !== 'INPUT') return false;
    var ty = (el.getAttribute('type') || 'text').toLowerCase();
    if (ty === 'search' || el.getAttribute('role') === 'searchbox') return true;
    if (ty !== 'text') return false;
    var s = [el.name, el.id, el.placeholder, el.getAttribute('aria-label'), el.className].join(' ').toLowerCase();
    return /search|find|filter|query|^q\b|lookup|தேடு/.test(s);
  }
  var typeTimer = null;
  addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && isSearchBox(e.target)) { clearTimeout(typeTimer); searched(e.target.value); }
  }, true);
  addEventListener('change', function (e) { if (isSearchBox(e.target)) searched(e.target.value); }, true);
  addEventListener('input', function (e) {
    if (!isSearchBox(e.target)) return;
    var el = e.target;
    clearTimeout(typeTimer);
    typeTimer = setTimeout(function () { searched(el.value); }, 2500);
  }, true);

  function visit(first) {
    var d = day();
    var path = (location.pathname || '/').replace(/\/{2,}/g, '/');
    if (path.length > 1 && /\/index\.html?$/.test(path)) path = path.replace(/index\.html?$/, '');
    if (path === curPath && !first) return;
    curPath = path;
    var pk = key(path);

    if (lg('cl_day_' + site) !== d) {
      ls('cl_day_' + site, d);
      inc(['t', 'u']);
      inc(['dev', device()]);
      inc(['br', key(browser())]);
      var tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { }
      inc(['tz', key(tz || 'unknown')]);
      if (isNew) inc(['t', 'n']);
      ls('cl_pages_' + site, '{}');
      // regular visitors: on how many different days this browser has opened this site (visitors from before
      // this counter existed start at 2, since they are returning anyway)
      var dn = Number(lg('cl_dn_' + site) || (isNew ? 0 : 1)) + 1;
      ls('cl_dn_' + site, String(dn));
      inc(['fq', dn === 1 ? '1' : dn <= 3 ? '2-3' : dn <= 7 ? '4-7' : dn <= 14 ? '8-14' : dn <= 30 ? '15-30' : '31+']);
    }
    var last = Number(sg('cl_last_' + site) || 0);
    var newSession = !last || Date.now() - last > SESSION_MS;
    if (newSession) {
      inc(['t', 's']);
      var src = source();
      if (src) {
        inc(['r', key(src)]);
        inc(['en', key(src + ' :: ' + path.slice(0, 120))]);
        var term = refTerm();
        if (term) inc(['sq', key(src + ' :: ' + term)]);
      }
      sessSrc = src || sessSrc || 'direct';
      ss('cl_src_' + site, sessSrc);
    }
    ss('cl_last_' + site, String(Date.now()));
    urlSearch();
    if (user) userView(newSession);

    inc(['t', 'v']);
    inc(['p', pk, 'v']);
    inc(['h', hour()]);
    var seen = {}; try { seen = JSON.parse(lg('cl_pages_' + site) || '{}') || {}; } catch (e) { }
    if (!seen[pk]) {
      inc(['p', pk, 'u']);
      seen[pk] = 1;
      if (Object.keys(seen).length < 400) ls('cl_pages_' + site, JSON.stringify(seen));
    }
    flushSoon();
  }

  var timer = null;
  var verified = !!lg('cl_hv2_' + site);
  var mouseOrigin = null;
  function flushSoon() {
    if (!verified) return;
    clearTimeout(timer);
    timer = setTimeout(function () { flush(false); }, 2000);
  }
  function verifyHuman() {
    if (verified) return;
    verified = true;
    ls('cl_hv2_' + site, '1');
    flushSoon();
  }

  // time on page: seconds while visible and active (or media playing)
  var lastActive = Date.now(), lastTick = Date.now(), secAcc = 0;
  ['pointerdown', 'keydown', 'touchstart', 'wheel'].forEach(function (ev) {
    addEventListener(ev, function () { lastActive = Date.now(); verifyHuman(); }, { passive: true, capture: true });
  });
  addEventListener('scroll', function () {
    lastActive = Date.now();
    if ((window.scrollY || document.documentElement.scrollTop || 0) > 10) verifyHuman();
  }, { passive: true, capture: true });
  addEventListener('mousemove', function (e) {
    lastActive = Date.now();
    if (!mouseOrigin) { mouseOrigin = { x: e.clientX, y: e.clientY }; return; }
    if (Math.abs(e.clientX - mouseOrigin.x) + Math.abs(e.clientY - mouseOrigin.y) > 14) verifyHuman();
  }, { passive: true, capture: true });
  function tick() {
    var now = Date.now(), dt = Math.min(now - lastTick, 5000);
    lastTick = now;
    var playing = false;
    try { playing = Array.prototype.some.call(document.querySelectorAll('video,audio'), function (m) { return !m.paused && !m.ended; }); } catch (e) { }
    if (document.visibilityState === 'visible' && (now - lastActive < IDLE_MS || playing)) secAcc += dt;
    if (!verified && document.visibilityState === 'visible' && document.hasFocus() && secAcc >= 4500) verifyHuman();
  }
  setInterval(tick, 1000);
  function takeSeconds() {
    tick();
    var s = Math.floor(secAcc / 1000);
    if (s > 0) {
      secAcc -= s * 1000;
      inc(['t', 'sec'], s);
      inc(['p', key(curPath), 'sec'], s);
      if (user) uInc(['sec'], s);
    }
  }

  addEventListener('click', function (e) {
    verifyHuman();
    var el = e.target && e.target.closest && e.target.closest('a,button,[role=button],input[type=submit],input[type=button],summary,select,label');
    if (!el) return;
    // data-cl lets a site give a button a fixed label for the dashboard (e.g. VOLTARC's "Play · gm" per game source).
    var label = (el.getAttribute('data-cl') || el.getAttribute('aria-label') || el.innerText || el.value || el.title || el.getAttribute('alt') || '').replace(/\s+/g, ' ').trim().slice(0, 50);
    if (!label) { var img = el.querySelector && el.querySelector('img[alt]'); label = img ? img.alt.slice(0, 50) : el.tagName.toLowerCase(); }
    if (el.tagName === 'A' && el.href) {
      try { var u = new URL(el.href); if (u.hostname && u.hostname.replace(/^www\./, '') !== host) label += ' → ' + u.hostname.replace(/^www\./, ''); } catch (err) { }
    }
    inc(['t', 'c']);
    inc(['p', key(curPath), 'c']);
    inc(['clk', key(curPath.slice(0, 80) + ' :: ' + label)]);
    if (label.indexOf('Play · ') === 0) { clearTimeout(timer); timer = setTimeout(function () { flush(false); }, 350); }
    else flushSoon();
  }, { capture: true, passive: true });

  // ---- signed-in people ----
  // Firebase Auth keeps the signed-in user in the page's own storage (IndexedDB "firebaseLocalStorageDb", or
  // localStorage with local persistence). The tracker runs on the same origin, so it can read it without any
  // change to the site. Sites with another login can call window.clUser({...}) (and clUser(null) on sign-out).
  var sessSrc = sg('cl_src_' + site) || '';
  var user = null, manual, uinc = {}, uFirst = false, uOff = false, uSending = false;
  function readFirebaseUser(cb) {
    var found = null;
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var lk = localStorage.key(i);
        if (lk && lk.indexOf('firebase:authUser:') === 0) { found = JSON.parse(localStorage.getItem(lk)); if (found && found.email) break; }
      }
    } catch (e) { }
    if ((found && found.email) || !window.indexedDB) return cb(found);
    var done = false;
    function fin(v) { if (!done) { done = true; cb(v || found); } }
    try {
      var rq = indexedDB.open('firebaseLocalStorageDb');
      // the site has no Firebase login: don't create an empty database for it
      rq.onupgradeneeded = function () { try { rq.transaction.abort(); } catch (e) { } };
      rq.onerror = rq.onblocked = function () { fin(null); };
      rq.onsuccess = function () {
        var db = rq.result;
        try {
          if (!db.objectStoreNames.contains('firebaseLocalStorage')) { db.close(); return fin(null); }
          var g = db.transaction('firebaseLocalStorage', 'readonly').objectStore('firebaseLocalStorage').getAll();
          g.onsuccess = function () {
            var v = null;
            (g.result || []).forEach(function (r) {
              if (r && String(r.fbase_key || '').indexOf('firebase:authUser:') === 0 && r.value && (!v || (!v.email && r.value.email))) v = r.value;
            });
            db.close(); fin(v);
          };
          g.onerror = function () { db.close(); fin(null); };
        } catch (e) { try { db.close(); } catch (x) { } fin(null); }
      };
    } catch (e) { fin(null); }
  }
  function toUser(v) {
    if (!v || !(v.uid || v.email) || v.isAnonymous) return null;
    var em = String(v.email || '').toLowerCase().trim().slice(0, 120);
    var k = (em ? 'e_' + em : 'u_' + String(v.uid)).toLowerCase().replace(/[^a-z0-9_]/g, '_').slice(0, 140);
    var pd = v.providerData && v.providerData[0];
    var ph = String(v.photoURL || v.photo || '');
    return {
      k: k, em: em,
      nm: String(v.displayName || v.name || '').trim().slice(0, 80),
      ph: /^https:\/\//.test(ph) ? ph.slice(0, 400) : '',
      pv: String((pd && pd.providerId) || v.provider || 'password').slice(0, 30),
      ll: Number(v.lastLoginAt) || 0,
      ca: Number(v.createdAt) || 0,
    };
  }
  function uInc(parts, n) { var k = parts.join('\u0001'); uinc[k] = (uinc[k] || 0) + (n || 1); }
  function userView(newSession) {
    uInc(['v']);
    uInc(['d', day()]);
    if (newSession || sg('cl_us_' + site) !== user.k) {
      ss('cl_us_' + site, user.k);
      uInc(['s']);
      uInc(['r', key(sessSrc || 'direct')]);
    }
  }
  function setUser(u) {
    if ((u && u.k) === (user && user.k)) { if (u) user = u; return; }
    if (user) flushUser(true); // someone else signed in / signed out: save the old person's last numbers first
    user = u;
    if (!u) return;
    uFirst = true;
    userView(false); // the page they are on now counts for them
    verifyHuman();
    flushSoon();
  }
  function checkUser() {
    if (uOff) return;
    if (manual !== undefined) return setUser(manual);
    readFirebaseUser(function (v) {
      if (manual !== undefined) return;
      var u = toUser(v);
      // no login on this site: the email they left in the "updates" box (see askSetup) stands for them
      if (!u) { var s = savedAsk(); if (s) u = toUser({ email: s.email, name: s.name, provider: 'updates' }); }
      setUser(u);
      welcome(v);
    });
  }
  // Welcome mail: a NEW account (made in the last 3 days, verified address) → ask the codeloveWelcome function once.
  // It checks the person's own ID token, sends that site's welcome mail if it is switched on, and never sends twice.
  var WELCOME = 'https://asia-south1-fir-4b5dc.cloudfunctions.net/codeloveWelcome';
  function welcome(v) {
    try {
      if (!v || !v.email || !v.emailVerified || !v.uid || host === 'localhost') return;
      var ca = Number(v.createdAt) || 0, st = v.stsTokenManager || {};
      if (!ca || Date.now() - ca > 3 * 864e5) return;
      var wk = 'cl_wm_' + site + '_' + v.uid;
      if (lg(wk) || sg(wk)) return;
      if (!st.accessToken || (Number(st.expirationTime) || 0) < Date.now() + 60000) return; // the site refreshes it soon
      ss(wk, '1');
      fetch(WELCOME, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + st.accessToken }, body: JSON.stringify({ createdAt: ca }) })
        .then(function (r) { return r.json(); })
        .then(function (j) { if (j && (j.ok || /^(already|old account|unverified|owner)$/.test(j.why))) ls(wk, '1'); })
        .catch(function () { });
    } catch (e) { }
  }
  window.clUser = function (u) { manual = u ? toUser(u) : null; setUser(manual); };
  function userWrites() {
    if (!user || uOff) return [];
    var keys = Object.keys(uinc);
    if (!keys.length && !uFirst) return [];
    var now = String(Date.now()), S = ['s', site], fields = {}, mask = [], tr = [];
    keys.forEach(function (k) { tr.push({ fieldPath: fp(S.concat(k.split('\u0001'))), increment: { integerValue: String(uinc[k]) } }); });
    tr.push({ fieldPath: fp(['f']), minimum: { integerValue: now } });
    tr.push({ fieldPath: fp(['l']), maximum: { integerValue: now } });
    tr.push({ fieldPath: fp(S.concat('f')), minimum: { integerValue: now } });
    tr.push({ fieldPath: fp(S.concat('l')), maximum: { integerValue: now } });
    if (user.ll) tr.push({ fieldPath: fp(S.concat('ll')), maximum: { integerValue: String(user.ll) } });
    if (user.ca) tr.push({ fieldPath: fp(S.concat('ca')), minimum: { integerValue: String(user.ca) } });
    ['em', 'nm', 'ph', 'pv'].forEach(function (f) { if (user[f]) { fields[f] = { stringValue: user[f] }; mask.push(f); } });
    nest(fields, S.concat('lp'), { stringValue: curPath.slice(0, 200) });
    mask.push(fp(S.concat('lp')));
    return [{ update: { name: UDOC + user.k, fields: fields }, updateMask: { fieldPaths: mask }, updateTransforms: tr }];
  }
  function flushUser(final) {
    if (!verified || (uSending && !final)) return;
    var sent = uinc, writes = userWrites();
    uinc = {};
    if (!writes.length) return;
    uFirst = false;
    uSending = true;
    fetch(COMMIT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ writes: writes }), keepalive: !!final })
      .then(function (r) {
        uSending = false;
        if (r.status === 400 || r.status === 403) uOff = true; // rules for u/ not deployed yet
        else if (!r.ok && r.status >= 500) for (var k in sent) uinc[k] = (uinc[k] || 0) + sent[k];
      })
      .catch(function () { uSending = false; if (!final) for (var k in sent) uinc[k] = (uinc[k] || 0) + sent[k]; });
  }

  // ---- build one Firestore write per day document ----
  function nest(fields, parts, value) {
    var f = fields;
    for (var i = 0; i < parts.length - 1; i++) {
      var p = parts[i];
      if (!f[p]) f[p] = { mapValue: { fields: {} } };
      f = f[p].mapValue.fields;
    }
    f[parts[parts.length - 1]] = value;
  }
  function buildWrites(final) {
    takeSeconds();
    var today = day(), cpk = key(curPath), ct = (document.title || '').trim().slice(0, 200);
    if (ct && titleSent[cpk] !== ct) { (titles[today] || (titles[today] = {}))[cpk] = ct; titleSent[cpk] = ct; }
    var visible = document.visibilityState === 'visible';
    var days = {};
    for (var d in pend) days[d] = 1;
    for (var t in titles) days[t] = 1;
    if (final || visible) days[today] = 1;
    if (liveDay && liveDay !== today) days[liveDay] = 1;
    var writes = [];
    for (var dd in days) {
      var fields = {}, mask = [], transforms = [];
      var m = pend[dd] || {};
      for (var k in m) {
        var parts = k.split('\u0001');
        if (LITE && NEW_MAPS[parts[0]]) continue;
        transforms.push({ fieldPath: fp(parts), increment: { integerValue: String(m[k]) } });
      }
      var tt = titles[dd] || {};
      for (var pk in tt) { nest(fields, ['p', pk, 'ti'], { stringValue: tt[pk] }); mask.push(fp(['p', pk, 'ti'])); }
      // live presence: live.{vid} = {p, t}; removed when the tab is hidden or closed
      if (dd === today && !final && visible) {
        nest(fields, ['live', vid, 'p'], { stringValue: curPath.slice(0, 300) });
        mask.push(fp(['live', vid, 'p']));
        transforms.push({ fieldPath: fp(['live', vid, 't']), setToServerValue: 'REQUEST_TIME' });
        liveDay = today;
      } else if (liveDay === dd) {
        mask.push(fp(['live', vid])); // in mask without a value = delete
        liveDay = '';
      }
      if (!mask.length && !transforms.length) continue;
      var w = { update: { name: DOC + dd + '_' + site, fields: fields }, updateMask: { fieldPaths: mask } };
      if (transforms.length) w.updateTransforms = transforms;
      writes.push(w);
    }
    return writes;
  }

  var sending = false;
  function flush(final) {
    if (!verified) return;
    if (sending && !final) return;
    var sentPend = pend, sentTitles = titles;
    var writes = buildWrites(final);
    pend = {}; titles = {}; dirty = false;
    flushUser(final); // after buildWrites, which moved the seconds into the user's counts too
    if (!writes.length) return;
    sending = true;
    var hadNew = !LITE && /"`(q|sq|en|fq)`\./.test(JSON.stringify(writes));
    fetch(COMMIT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ writes: writes }), keepalive: !!final })
      .then(function (r) {
        sending = false;
        if ((r.status === 400 || r.status === 403) && hadNew) {
          // the database rules don't know the newer maps yet: send the same counts without them
          LITE = true; ss('cl_lite', '1');
          restore(sentPend, sentTitles);
          flushSoon();
        } else if (!r.ok && r.status >= 500) restore(sentPend, sentTitles);
      })
      .catch(function () { sending = false; if (!final) restore(sentPend, sentTitles); });
  }
  function restore(p, t) {
    for (var d in p) { var m = pend[d] || (pend[d] = {}); for (var k in p[d]) m[k] = (m[k] || 0) + p[d][k]; }
    for (var x in t) { var tm = titles[x] || (titles[x] = {}); for (var y in t[x]) if (!tm[y]) tm[y] = t[x][y]; }
    dirty = true;
  }
  // heartbeat: keeps "live" fresh and saves time spent; skipped while idle with nothing new
  setInterval(function () {
    if (document.visibilityState !== 'visible') return;
    if (!dirty && secAcc < 1000 && Date.now() - lastActive > IDLE_MS) return;
    flush(false);
  }, FLUSH_MS);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') flush(true);
    else { lastActive = lastTick = Date.now(); checkUser(); flushSoon(); }
  });
  addEventListener('pagehide', function () { flush(true); });
  // sign-in / sign-out happen without a page load: look again every 15 s while the tab is open
  setInterval(function () { if (document.visibilityState === 'visible') checkUser(); }, 15000);

  // SPA navigation (search pages often only change ?q=, so read it again once the URL stops changing)
  var urlTimer = null;
  function onNav() {
    setTimeout(function () { takeSeconds(); visit(false); }, 50);
    clearTimeout(urlTimer);
    urlTimer = setTimeout(urlSearch, 1500);
  }
  ['pushState', 'replaceState'].forEach(function (m) {
    var orig = history[m];
    history[m] = function () { var r = orig.apply(this, arguments); onNav(); return r; };
  });
  addEventListener('popstate', onNav);

  // ---- "Get updates by email" box (sites without a login) ----
  // Sites with no sign-in can't tell us who their people are, so after 30 s of real use a small card asks for an
  // email "for updates". It goes to u/ like a sign-in (provider "updates"), and admin → Users → Emails lists it with
  // the site. Not on: models (asked not to), videomaker (has its own box), sites with a login (linkinbio, utubeflow,
  // minisites, webly), the portfolio and the admin. Once a visit, "Not now" = 5 days, never again after an answer.
  // ?cl_ask=1 shows it after 3 s on any page (testing).
  // host: [site name, title, text, path regex where it must wait (game play pages)]
  var ASK = {
    'codelove.in': ['CodeLove', 'Get new tool updates', 'We keep adding free tools to CodeLove. Leave your email and we’ll tell you when new ones are out.'],
    'games.codelove.in': ['CodeLove Games', 'Want more games?', 'We’re making more free 3D games. Leave your email and we’ll tell you when the next one is out.', /\/play\/?$/],
    'voltarc.codelove.in': ['VOLTARC', 'Want new games first?', 'New games land on VOLTARC every week. Leave your email and we’ll send you the best new ones.', /^\/(game|play)\//],
    'javaplay.codelove.in': ['JavaPlay', 'Want more Java games?', 'We keep adding classic Java games to JavaPlay. Leave your email and we’ll tell you when new ones are in.', /\/play/],
    'apps.codelove.in': ['CodeLove Apps', 'Get new app updates', 'We’re making more free apps and games. Leave your email and we’ll tell you when new ones are out.'],
    'downloader.codelove.in': ['Insta Downloader'],
    'videotogif.codelove.in': ['Video to GIF'],
    'videotoimages.codelove.in': ['Video to Images'],
    'videocut.codelove.in': ['VideoCut'],
    'satisfying-video-maker.codelove.in': ['Satisfying Video Maker'],
    'toolkit.codelove.in': ['Toolkit'],
    'noiseremover.codelove.in': ['Noise Remover'],
    'audiototext.codelove.in': ['Audio to Text'],
    'audiotranslator.codelove.in': ['Audio Translator'],
    'icons.codelove.in': ['VectorIcons'],
    'hdri.codelove.in': ['HDRI Studio'],
    'pbr-textures.codelove.in': ['PBR Textures'],
  };
  var ASK_KEY = 'cl_upd', ASK_LATER = 'cl_upd_later', ASK_SEEN = 'cl_upd_s';
  var EMAIL_OK = /^[^\s@<>",;]{1,64}@[^\s@<>",;]{1,190}\.[a-z]{2,}$/i;
  function savedAsk() {
    try { var v = JSON.parse(lg(ASK_KEY) || 'null'); return v && EMAIL_OK.test(v.email || '') ? v : null; } catch (e) { return null; }
  }
  // a game or player filling most of the screen: never interrupt it
  function bigCanvas() {
    try {
      var cs = document.querySelectorAll('canvas,iframe,video'), area = innerWidth * innerHeight;
      for (var i = 0; i < cs.length; i++) { var r = cs[i].getBoundingClientRect(); if (r.width * r.height > area * 0.45 && r.bottom > 0 && r.top < innerHeight) return true; }
    } catch (e) { }
    return false;
  }
  function askSetup() {
    var force = /[?&]cl_ask=1/.test(location.search), cfg = ASK[host] || (force ? [document.title.split(/[|–—-]/)[0].trim() || host] : null);
    if (!cfg || savedAsk() || /; wv\)/.test(ua)) return;
    if (!force && (sg(ASK_SEEN) || Date.now() - Number(lg(ASK_LATER) || 0) < 5 * 864e5)) return;
    var shown = 0, need = force ? 3 : 30;
    var iv = setInterval(function () {
      if (document.visibilityState !== 'visible' || !document.hasFocus()) return;
      if (++shown < need || !verified) return;
      if (cfg[3] && cfg[3].test(location.pathname)) return;
      if (document.fullscreenElement || document.querySelector('[aria-modal="true"],dialog[open]') || bigCanvas()) return;
      clearInterval(iv);
      showAsk(cfg);
    }, 1000);
  }
  function showAsk(cfg) {
    ss(ASK_SEEN, '1');
    var name = cfg[0], title = cfg[1] || 'Get new feature updates';
    var text = cfg[2] || (name + ' gets new features often. Leave your email and we’ll tell you when they’re out.');
    var box = document.createElement('div');
    box.setAttribute('data-cl-ask', '');
    box.style.cssText = 'position:fixed;z-index:2147483000;right:16px;bottom:' + askBottom(88, 16) + 'px;left:auto;';
    var root = box.attachShadow ? box.attachShadow({ mode: 'open' }) : box;
    function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    root.innerHTML = '<style>'
      + ':host{all:initial}*{box-sizing:border-box;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}'
      + '.c{width:340px;max-width:calc(100vw - 32px);background:#fff;color:#16151a;border:1px solid #e6e3dc;border-radius:16px;box-shadow:0 12px 40px rgba(0,0,0,.22);padding:18px 18px 14px;position:relative;animation:in .25s ease}'
      + '@keyframes in{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}'
      + '.x{position:absolute;top:8px;right:8px;width:30px;height:30px;border:0;background:none;border-radius:8px;cursor:pointer;color:#77757d;font-size:20px;line-height:1}.x:hover{background:#f2f0eb;color:#16151a}'
      + 'h2{margin:0 26px 6px 0;font-size:17px;font-weight:700;letter-spacing:-.01em}p{margin:0 0 12px;font-size:13.5px;line-height:1.45;color:#57555e}'
      + 'input{display:block;width:100%;margin:0 0 8px;padding:10px 12px;font-size:14px;color:#16151a;background:#fff;border:1px solid #d9d5cc;border-radius:10px;outline:none}input:focus{border-color:#16151a}'
      + '.go{width:100%;padding:11px;border:0;border-radius:10px;background:#16151a;color:#fff;font-size:14px;font-weight:600;cursor:pointer}.go:hover{background:#000}'
      + '.err{display:block;margin:-2px 0 8px;color:#c4321b;font-size:12.5px}.n{margin:10px 0 0;font-size:11.5px;color:#8b8991;text-align:center}'
      + '.later{display:block;margin:6px auto 0;border:0;background:none;color:#8b8991;font-size:12.5px;cursor:pointer;padding:4px 8px}.later:hover{color:#16151a}'
      + '@media (max-width:480px){.c{width:auto}}'
      + '</style><div class="c" role="dialog" aria-label="' + esc(title) + '"><button class="x" type="button" aria-label="Close">×</button>'
      + '<div class="b"><h2>' + esc(title) + '</h2><p>' + esc(text) + '</p>'
      + '<form novalidate><input type="email" name="e" placeholder="you@example.com" autocomplete="email" inputmode="email" maxlength="120" aria-label="Your email">'
      + '<input type="text" name="n" placeholder="Your name (optional)" autocomplete="given-name" maxlength="80" aria-label="Your name (optional)">'
      + '<span class="err" hidden></span><button class="go" type="submit">Send me updates</button></form>'
      + '<div class="n">Only ' + esc(name) + ' news, no spam. Reply “stop” to any mail to stop them.</div>'
      + '<button class="later" type="button">Not now</button></div></div>';
    if (innerWidth <= 480) box.style.cssText = 'position:fixed;z-index:2147483000;left:12px;right:12px;bottom:' + askBottom(80, 12) + 'px;';
    document.body.appendChild(box);
    var q = function (s) { return root.querySelector(s); };
    var close = function (snooze) { if (snooze) ls(ASK_LATER, String(Date.now())); box.remove(); };
    q('.x').onclick = function () { close(true); };
    q('.later').onclick = function () { close(true); };
    q('form').onsubmit = function (e) {
      e.preventDefault();
      var em = String(q('[name=e]').value || '').trim().toLowerCase(), nm = String(q('[name=n]').value || '').trim().slice(0, 80);
      if (!EMAIL_OK.test(em) || em.length > 120) { var er = q('.err'); er.textContent = 'Please type a valid email address.'; er.hidden = false; return; }
      ls(ASK_KEY, JSON.stringify({ email: em, name: nm, at: Date.now() }));
      verifyHuman();
      window.clUser({ email: em, name: nm, provider: 'updates' });
      q('.b').innerHTML = '<h2>Thanks' + (nm ? ', ' + esc(nm.split(/\s+/)[0]) : '') + '!</h2><p style="margin:0">We’ll mail you when there’s something new on ' + esc(name) + '.</p>';
      setTimeout(function () { close(false); }, 2800);
    };
    addEventListener('keydown', function onKey(e) { if (e.key === 'Escape' && box.isConnected) { close(true); removeEventListener('keydown', onKey); } });
  }

  // ---------- CodeLove Floating Icon + Community Websites Drawer + Footer Sync ----------
  var NET_DOC_URL = 'https://firestore.googleapis.com/v1/projects/' + PROJECT + '/databases/(default)/documents/mt/codelove_network?key=' + API_KEY;
  var NET_CACHE_KEY = 'cl_net_cfg_v3';
  var DEFAULT_NET_SITES = [
    ['codelove.in', 'CodeLove', 'Hub', 'Main hub · all free creator & dev tools'],
    ['icons.codelove.in', 'VectorIcons', 'Design', '4,100+ SVG icons, CSS loaders & UI blocks'],
    ['hdri.codelove.in', 'HDRI Studio', '3D', '640+ free CC0 3D skies & lighting rigs'],
    ['pbr-textures.codelove.in', 'PBR Textures', '3D', '1,080+ seamless PBR textures & 3D studio'],
    ['models.codelove.in', '3D Models', '3D', 'Free .GLB / .GLTF 3D models for Blender & web'],
    ['3ddesigns.codelove.in', '3D Designs', '3D', '620+ free animated 3D models, GLB download'],
    ['audiototext.codelove.in', 'Audio to Text', 'Audio & AI', 'Transcribe audio & video with timestamps'],
    ['audiotranslator.codelove.in', 'Audio Translator', 'Audio & AI', 'Translate voice, audio & video to English'],
    ['noiseremover.codelove.in', 'Noise Remover', 'Audio & AI', 'Remove background noise from voice & video'],
    ['videocut.codelove.in', 'Video Cut', 'Video', 'Trim clips & convert landscape to Shorts'],
    ['videomaker.codelove.in', 'AI Video Maker', 'Video', 'Create cartoon & AI story videos free'],
    ['videotogif.codelove.in', 'Video to GIF', 'Video', 'Convert & compress MP4 to crisp GIFs'],
    ['videotoimages.codelove.in', 'Video to Images', 'Video', 'Extract HD frames & convert media'],
    ['satisfying-video-maker.codelove.in', 'Satisfying Maker', 'Video', 'Browser physics ASMR simulation studio'],
    ['toolkit.codelove.in', 'Toolkit', 'Dev & Tools', 'Free image, PDF, JSON & file converters'],
    ['webly.codelove.in', 'Webly', 'Dev & Tools', 'Website analytics tracker & deep SEO audit'],
    ['linkinbio.codelove.in', 'Link in Bio', 'Creators', 'Free creator bio page & link builder'],
    ['minisites.codelove.in', 'Minisites', 'Creators', 'Launch instant landing pages in seconds'],
    ['utubeflow.codelove.in', 'UTubeFlow', 'Creators', 'YouTube scheduling & workflow tools'],
    ['games.codelove.in', '3D Games', 'Games', 'Free 3D browser games without download'],
    ['voltarc.codelove.in', 'VOLTARC', 'Games', '3,000+ instant HTML5 & WebGL arcade games'],
    ['javaplay.codelove.in', 'JavaPlay', 'Games', 'Classic J2ME mobile Java games emulator'],
    ['apps.codelove.in', 'CodeLove Apps', 'Mobile', 'Free Android games & utility APKs'],
    ['downloader.codelove.in', 'Downloader', 'Media', 'Save reels, shorts & social clips'],
    ['gowtham.codelove.in', 'Gowtham', 'Profile', 'Creator portfolio & 3D experiments']
  ];
  function allowNetItem(x) {
    return !(host === 'codelove.in' && x.h === 'downloader.codelove.in');
  }
  function defaultHostMode(h) {
    return (h === 'linkinbio.codelove.in' || h === 'minisites.codelove.in') ? 'user' : 'on';
  }
  function defaultNetCfg() {
    return {
      fl: true, ft: true, pos: 'bottom-right',
      title: 'CodeLove Community', sub: 'All free 3D assets, AI tools, video utilities & games',
      s: DEFAULT_NET_SITES.map(function (r) {
        var on = r[0] !== 'downloader.codelove.in';
        return { h: r[0], n: r[1], c: r[2], d: r[3], fl: on, ft: on, fm: defaultHostMode(r[0]) };
      }).filter(allowNetItem)
    };
  }
  function parseNetDoc(j) {
    var def = defaultNetCfg();
    try {
      var f = j && j.fields;
      if (!f) return def;
      var raw = f.b && f.b.stringValue ? JSON.parse(f.b.stringValue) : {};
      var arr = Array.isArray(raw.s) ? raw.s.map(function (it) {
        var h = String(it.h || '').toLowerCase();
        var fm = (it.fm === 'off' || it.fm === 'user' || it.fm === 'on') ? it.fm : defaultHostMode(h);
        return { h: h, n: String(it.n || it.h || ''), c: String(it.c || 'Tools'), d: String(it.d || ''), fl: it.fl !== false, ft: it.ft !== false, fm: fm };
      }).filter(function (x) { return x.h && allowNetItem(x); }) : def.s;
      // a site that is newer than the last Save in admin → Network: shown next to its neighbour of the default list
      var known = {};
      arr.forEach(function (x) { known[x.h] = true; });
      if (arr.length) def.s.forEach(function (d, i) {
        if (known[d.h]) return;
        var prev = i ? def.s[i - 1].h : '', at = arr.length;
        for (var k = 0; k < arr.length; k++) if (arr[k].h === prev) at = k + 1;
        arr.splice(at, 0, d);
      });
      return {
        fl: !(f.on && f.on.booleanValue === false) && raw.fl !== false,
        ft: !(f.on && f.on.booleanValue === false) && raw.ft !== false,
        pos: raw.pos === 'middle-right' ? 'middle-right' : 'bottom-right',
        title: (f.s && f.s.stringValue) || def.title,
        sub: raw.sub || def.sub,
        s: arr.length ? arr : def.s
      };
    } catch (e) { return def; }
  }
  function hostFromHref(href) {
    try { return new URL(href, location.origin).hostname.replace(/^www\./, '').toLowerCase(); } catch (e) { return ''; }
  }
  function syncFooter(netCfg) {
    try {
      var footers = document.querySelectorAll('footer');
      if (!footers.length) return;
      var byHost = {};
      (netCfg.s || []).forEach(function (item) { byHost[item.h] = item; });

      footers.forEach(function (ftEl) {
        var box = ftEl.querySelector('[data-cl-network-footer], nav[aria-label*="CodeLove" i]');
        if (!box) {
          var heads = ftEl.querySelectorAll('h2, h3, h4, p, div');
          for (var i = 0; i < heads.length; i++) {
            var txt = (heads[i].textContent || '').trim();
            if (/^CodeLove\s*(network|platforms|tools|apps|sites|ecosystem)$/i.test(txt)) { box = heads[i].parentElement; break; }
          }
        }
        if (!box) return;
        if (box.__clOrigDisp == null) box.__clOrigDisp = box.style.display || '';

        if (!netCfg.ft) {
          box.style.display = 'none';
          return;
        }
        box.style.display = box.__clOrigDisp;

        // Clean any previous dynamic insertions before re-syncing
        var oldDyn = box.querySelectorAll('[data-cl-dyn-foot]');
        for (var j = 0; j < oldDyn.length; j++) oldDyn[j].remove();

        var links = box.querySelectorAll('a[href*="codelove.in"]');
        var present = {};
        var refAnchor = null;
        for (var k = 0; k < links.length; k++) {
          var a = links[k];
          if (a.closest('[data-cl-keep]')) continue;
          var ah = hostFromHref(a.getAttribute('href'));
          if (!ah) continue;
          present[ah] = true;
          if (!refAnchor) refAnchor = a;
          var wrap = a.closest('li') || a;
          var rec = byHost[ah];
          wrap.style.display = rec && rec.ft === false ? 'none' : '';
        }

        if (refAnchor) {
          var refLi = refAnchor.closest('li');
          var listParent = refLi ? refLi.parentElement : refAnchor.parentElement;
          (netCfg.s || []).forEach(function (item) {
            if (!item.ft || present[item.h]) return;
            var node = (refLi || refAnchor).cloneNode(true);
            node.setAttribute('data-cl-dyn-foot', item.h);
            node.style.display = '';
            var lnk = refLi ? node.querySelector('a') : node;
            if (lnk) {
              lnk.href = 'https://' + item.h;
              lnk.title = item.n + (item.d ? ' — ' + item.d : '');
              lnk.target = '_blank';
              lnk.rel = 'noopener noreferrer';
              lnk.textContent = item.n;
            }
            if (listParent) listParent.appendChild(node);
          });
        }
      });
    } catch (e) { }
  }
  // Sites that show the floater as a slim tab on the right edge (logo, CodeLove, arrow) that pulls out a full-height
  // drawer, instead of the round button. Add a host here to switch it over; ?cl_tab=1 previews it on any site.
  var TAB_HOSTS = { 'videocut.codelove.in': 1 };
  function edgeTab() { return !!TAB_HOSTS[host] || /[?&]cl_tab=1/.test(location.search); }
  // how far the "get updates" card stays off the bottom, so it does not cover the round button
  function askBottom(withButton, without) { return document.querySelector('[data-cl-floater]') && !edgeTab() ? withButton : without; }
  // Tab and drawer both move with "right", so the tab stays attached to the drawer while it slides.
  // --ty is the height of the tab on the screen (the visitor can drag it; kept in localStorage).
  var TAB_Y = 'cl_tab_y';
  var TAB_CSS = '.w{--dw:min(400px,calc(100% - 40px));--ty:50%}'
    // tab
    + '.w .fab{position:absolute;top:clamp(84px,var(--ty),calc(100% - 84px));right:0;bottom:auto;margin:0;transform:translateY(-50%);width:28px;height:auto;padding:7px 0 6px;border-radius:10px 0 0 10px;background:#0c0d12;color:#fff;display:flex;flex-direction:column;align-items:center;gap:6px;z-index:5;'
    + 'touch-action:none;user-select:none;-webkit-user-select:none;box-shadow:inset 1px 0 0 rgba(255,255,255,.14),-4px 6px 18px -8px rgba(0,0,0,.45);transition:right .32s cubic-bezier(.2,.8,.2,1),background .18s}'
    + '.w .fab:hover{transform:translateY(-50%);background:#1b1e27}.w .fab:active{transform:translateY(-50%)}.w .fab.drag{cursor:grabbing;background:#1b1e27}'
    + '.w .fab:focus-visible{outline-offset:-3px}'
    + '.w .fab img,.w.open .fab img{width:18px;height:18px;border-radius:5px;opacity:1;transform:none;pointer-events:none}'
    + '.nm{display:flex;flex-direction:column;align-items:center}.nm b{font-size:10px;line-height:11px;font-weight:600}'
    + '.ar{width:13px;height:13px;color:#93c5fd;transition:transform .3s}.open .ar{transform:rotate(180deg)}'
    + '.w.open .fab,.w.open .fab:hover{right:var(--dw)}'
    // page dimmed behind the drawer
    + '.w .scrim{display:block;position:absolute;inset:0;z-index:3;background:rgba(15,23,42,.32);opacity:0;visibility:hidden;transition:opacity .25s,visibility 0s linear .25s}'
    + '.w.open .scrim{opacity:1;visibility:visible;pointer-events:auto;transition:opacity .25s,visibility 0s}'
    // drawer
    + '.w .box{position:absolute;top:0;bottom:0;left:auto;right:calc(var(--dw) * -1);width:var(--dw);max-height:none;border-radius:0;transform:none;opacity:1;background:#f4f5f7;color:#0f172a;box-shadow:-18px 0 50px -20px rgba(15,23,42,.35);padding-bottom:env(safe-area-inset-bottom);z-index:4;transition:right .32s cubic-bezier(.2,.8,.2,1),visibility 0s linear .32s}'
    + '.w.open .box{right:0;transform:none;transition:right .32s cubic-bezier(.2,.8,.2,1),visibility 0s}'
    + '.w .grab{display:none}'
    + '.w .hd{padding:18px 16px 14px;background:#fff}.w .hd img{width:40px;height:40px;border-radius:12px;box-shadow:none}'
    + '.w .hd-t b{font-size:16px;color:#0f172a}.w .hd-t span{color:#64748b}'
    + '.w .x{background:#f1f3f6;color:#475569}.w .x:hover{background:#e4e8ee;color:#0f172a}'
    + '.w .tools{padding:0 16px 14px;background:#fff;border-bottom:1px solid #e6e9ee}'
    + '.w .srch{background:#f4f5f7;border-color:transparent;color:#0f172a}.w .srch:focus{background:#fff;border-color:#3b82f6;box-shadow:0 0 0 3px rgba(59,130,246,.16)}'
    + '.w .cats{flex-wrap:wrap;margin:12px 0 0;padding:0;overflow:visible;-webkit-mask-image:none;mask-image:none}'
    + '.w .cat{height:28px;padding:0 10px;border-color:#e2e6ec;color:#475569}.w .cat:hover{background:#f4f5f7;color:#0f172a}.w .cat em{color:#64748b}'
    + '.w .cat.on{background:#0f172a;border-color:#0f172a;color:#fff}.w .cat.on em{color:#cbd5e1}'
    + '.w .grid{display:block;padding:4px 12px 16px;border-top:0;scrollbar-color:#cbd5e1 transparent}.w .grid::-webkit-scrollbar-thumb{background:#cbd5e1}'
    + '.sec h3{margin:14px 6px 7px;font-size:12.5px;font-weight:600;color:#64748b}'
    + '.card{background:#fff;border-radius:16px;padding:4px;box-shadow:0 1px 2px rgba(15,23,42,.06)}'
    + '.w .tile{align-items:center;gap:12px;padding:9px 10px;border:0;border-radius:12px}.w .tile:hover{background:#f4f6f9}'
    + '.w .tile.cur{background:#eff5ff}'
    + '.w .ic{width:40px;height:40px;background:#f4f5f7;box-shadow:none}.w .ic img{width:28px;height:28px}.w .ic.b{background:#0f172a}'
    + '.w .tb{padding:0}.w .tb-name{font-size:14px;color:#0f172a}.w .tb-desc{margin-top:1px;font-size:12px;color:#64748b;-webkit-line-clamp:2}'
    + '.w .here{position:static;order:3;flex-shrink:0;font-size:11px;font-weight:600;letter-spacing:0;text-transform:none;padding:3px 8px;background:#dbe8ff;color:#1d4ed8;border:0;box-shadow:none}'
    + '.w .go{position:static;flex-shrink:0;margin:0;width:15px;height:15px;color:#94a3b8;opacity:1;transform:none}.w .tile:hover .go{color:#2563eb}'
    + '.w .empty{color:#64748b}'
    + '.w .ft{background:#fff;border-top-color:#e6e9ee;color:#64748b}.w .ft b{color:#0f172a}.w .ft a{background:#0f172a;color:#fff}.w .ft a:hover{background:#1e293b}'
    + '@media (max-width:600px){.w .hd{padding:14px 14px 12px}.w .tools{padding:0 14px 12px}.w .srch{font-size:16px}.w .grid{padding:2px 8px 12px}}';
  function renderFloater(netCfg) {
    var prev = document.querySelector('[data-cl-floater]');
    var items = (netCfg.s || []).filter(function (x) { return x.fl !== false; });
    var hostCfg = null;
    for (var hi = 0; hi < (netCfg.s || []).length; hi++) { if (netCfg.s[hi].h === host) { hostCfg = netCfg.s[hi]; break; } }
    var hostMode = (hostCfg && hostCfg.fm) || defaultHostMode(host);
    var userHid = hostMode === 'user' && window.__clPageFloater === false;
    if (prev && prev.__clOff) prev.__clOff();
    if (!netCfg.fl || !items.length || host === 'admin.codelove.in' || hostMode === 'off' || userHid) {
      if (prev) prev.remove();
      return;
    }
    if (!document.body) return;
    if (!prev) {
      prev = document.createElement('div');
      prev.setAttribute('data-cl-floater', '');
      document.body.appendChild(prev);
    }
    prev.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483600;' + (edgeTab() ? 'overflow:hidden;overflow:clip;' : '');
    var root = prev.shadowRoot || (prev.attachShadow ? prev.attachShadow({ mode: 'open' }) : prev);
    function esc(s) { return String(s || '').replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    var tab = edgeTab(), mid = !tab && netCfg.pos === 'middle-right';
    var LOGO = 'https://admin.codelove.in/img/codelove.png';
    var ICO = {
      search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="m20 20-3.5-3.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
      x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
      arrow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14.5 6-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
      go: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 16 16 8M9 8h7v7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    };

    // current site first, then the saved order
    items = items.filter(function (x) { return x.h === host; }).concat(items.filter(function (x) { return x.h !== host; }));
    if (tab) {
      var per = {};
      items.forEach(function (x) { per[x.c] = (per[x.c] || 0) + 1; });
      items = items.map(function (x) { return { h: x.h, n: x.n, d: x.d, c: per[x.c] > 1 ? x.c : 'More' }; });
      items = items.filter(function (x) { return x.c !== 'More'; }).concat(items.filter(function (x) { return x.c === 'More'; }));
    }
    var cats = ['All'], count = { All: items.length };
    items.forEach(function (x) { if (x.c) { if (cats.indexOf(x.c) === -1) { cats.push(x.c); count[x.c] = 0; } count[x.c]++; } });

    root.innerHTML = '<style>'
      + ':host{all:initial}'
      + '*{box-sizing:border-box;margin:0;font-family:Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-tap-highlight-color:transparent}'
      + 'svg{width:100%;height:100%;display:block}'
      // floating button
      + '.fab{position:fixed;z-index:2;pointer-events:auto;right:18px;' + (mid ? 'top:50%;margin-top:-27px;' : 'bottom:20px;') + 'width:54px;height:54px;padding:0;border:0;border-radius:18px;background:#0a0a0c;cursor:pointer;display:grid;place-items:center;'
      + 'box-shadow:0 0 0 1px rgba(255,255,255,.14) inset,0 12px 30px -6px rgba(0,0,0,.45),0 2px 6px rgba(0,0,0,.2);transition:transform .2s cubic-bezier(.2,.8,.2,1),box-shadow .2s}'
      + '.fab:hover{transform:translateY(-3px);box-shadow:0 0 0 1px rgba(96,165,250,.55) inset,0 16px 36px -6px rgba(37,99,235,.5)}'
      + '.fab:active{transform:scale(.95)}'
      + '.fab:focus-visible{outline:3px solid #60a5fa;outline-offset:3px}'
      + '.fab img{width:40px;height:40px;border-radius:12px;display:block;transition:transform .25s,opacity .2s}'
      + '.fab .fx{position:absolute;inset:0;margin:auto;width:22px;height:22px;color:#fff;opacity:0;transform:rotate(-90deg) scale(.6);transition:transform .25s,opacity .2s}'
      + '.open .fab img{opacity:0;transform:rotate(90deg) scale(.6)}.open .fab .fx{opacity:1;transform:none}'
      + '.cnt{position:absolute;top:-6px;right:-6px;min-width:22px;height:22px;padding:0 6px;border-radius:999px;background:linear-gradient(135deg,#3b82f6,#2563eb);color:#fff;font-size:11px;font-weight:700;display:grid;place-items:center;box-shadow:0 0 0 2.5px #fff,0 4px 10px rgba(37,99,235,.45);transition:opacity .2s,transform .2s}'
      + '.open .cnt{opacity:0;transform:scale(.5)}'
      // backdrop (phones only)
      + '.scrim{display:none;pointer-events:none}'
      // panel
      + '.box{position:fixed;z-index:3;right:18px;' + (mid ? 'top:50%;right:84px;transform:translateY(-50%) translateX(12px) scale(.98);' : 'bottom:86px;transform:translateY(12px) scale(.98);') + 'transform-origin:' + (mid ? 'right center' : 'bottom right') + ';'
      + 'width:420px;max-height:min(620px,calc(100vh - 116px));display:flex;flex-direction:column;'
      + 'background:#0c0d12;color:#f1f5f9;border-radius:24px;overflow:hidden;overscroll-behavior:contain;'
      + 'box-shadow:0 0 0 1px rgba(255,255,255,.09) inset,0 30px 80px -12px rgba(0,0,0,.6),0 10px 24px -8px rgba(0,0,0,.4);'
      + 'opacity:0;visibility:hidden;pointer-events:none;transition:opacity .2s ease,transform .25s cubic-bezier(.2,.8,.2,1),visibility 0s linear .25s}'
      + '.open .box{opacity:1;visibility:visible;pointer-events:auto;transform:' + (mid ? 'translateY(-50%)' : 'none') + ';transition:opacity .2s ease,transform .25s cubic-bezier(.2,.8,.2,1),visibility 0s}'
      + '.grab{display:none}'
      // header
      + '.hd{position:relative;display:flex;align-items:center;gap:12px;padding:18px 18px 14px;background:radial-gradient(120% 140% at 0% 0%,rgba(59,130,246,.22),transparent 55%),radial-gradient(90% 120% at 100% 0%,rgba(168,85,247,.16),transparent 60%)}'
      + '.hd img{width:42px;height:42px;border-radius:13px;flex-shrink:0;box-shadow:0 0 0 1px rgba(255,255,255,.12),0 6px 16px rgba(0,0,0,.35)}'
      + '.hd-t{min-width:0;flex:1}'
      + '.hd-t b{display:block;font-size:16px;font-weight:700;letter-spacing:-.015em;color:#fff;line-height:1.25}'
      + '.hd-t span{display:block;margin-top:2px;font-size:12px;line-height:1.4;color:#94a3b8}'
      + '.x{width:34px;height:34px;padding:9px;flex-shrink:0;border:0;border-radius:11px;background:rgba(255,255,255,.07);color:#cbd5e1;cursor:pointer;transition:background .15s,color .15s}'
      + '.x:hover{background:rgba(255,255,255,.14);color:#fff}.x:focus-visible{outline:2px solid #60a5fa;outline-offset:2px}'
      // search + categories
      + '.tools{padding:2px 18px 12px}'
      + '.sw{position:relative}'
      + '.sw i{position:absolute;left:13px;top:50%;width:17px;height:17px;margin-top:-8.5px;color:#64748b;pointer-events:none}'
      + '.srch{width:100%;height:42px;padding:0 14px 0 39px;border-radius:13px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.045);color:#f8fafc;font-size:13.5px;outline:none;transition:border-color .15s,box-shadow .15s,background .15s;-webkit-appearance:none;appearance:none}'
      + '.srch::-webkit-search-cancel-button{-webkit-appearance:none}'
      + '.srch:focus{border-color:rgba(96,165,250,.7);background:rgba(255,255,255,.06);box-shadow:0 0 0 4px rgba(59,130,246,.18)}'
      + '.srch::placeholder{color:#64748b}'
      + '.cats{display:flex;gap:6px;overflow-x:auto;margin:10px -18px 0;padding:0 18px 2px;scrollbar-width:none;-webkit-mask-image:linear-gradient(90deg,transparent 0,#000 14px,#000 calc(100% - 22px),transparent);mask-image:linear-gradient(90deg,transparent 0,#000 14px,#000 calc(100% - 22px),transparent)}'
      + '.cats::-webkit-scrollbar{display:none}'
      + '.cat{flex-shrink:0;display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 11px;border:1px solid rgba(255,255,255,.09);background:transparent;color:#cbd5e1;border-radius:999px;font-size:12px;font-weight:600;cursor:pointer;transition:background .15s,color .15s,border-color .15s}'
      + '.cat:hover{background:rgba(255,255,255,.06);color:#fff}'
      + '.cat em{font-style:normal;font-size:10.5px;font-weight:700;color:#64748b}'
      + '.cat.on{background:#fff;border-color:#fff;color:#0c0d12}.cat.on em{color:#64748b}'
      + '.cat:focus-visible{outline:2px solid #60a5fa;outline-offset:2px}'
      // list
      + '.grid{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;touch-action:pan-y;padding:16px 12px 14px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 6px;align-content:start;border-top:1px solid rgba(255,255,255,.06);scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.18) transparent}'
      + '.grid::-webkit-scrollbar{width:6px}.grid::-webkit-scrollbar-thumb{background:rgba(255,255,255,.18);border-radius:9px}'
      + '.tile{position:relative;display:flex;align-items:flex-start;gap:11px;min-width:0;padding:12px;border-radius:16px;border:1px solid transparent;text-decoration:none;color:inherit;transition:background .15s,border-color .15s}'
      + '.tile:hover{background:rgba(255,255,255,.055);border-color:rgba(255,255,255,.08)}'
      + '.tile:focus-visible{outline:2px solid #60a5fa;outline-offset:-2px}'
      + '.tile.cur{background:rgba(59,130,246,.12);border-color:rgba(96,165,250,.48);overflow:visible}'
      + '.ic{width:38px;height:38px;flex-shrink:0;border-radius:11px;background:#fff;display:grid;place-items:center;overflow:hidden;box-shadow:0 0 0 1px rgba(255,255,255,.08)}'
      + '.ic img{width:26px;height:26px;object-fit:contain;display:block}'
      + '.ic.b{background:linear-gradient(135deg,#3b82f6,#7c3aed);color:#fff;font-size:15px;font-weight:800}'
      + '.tb{min-width:0;flex:1;padding-right:10px}'
      + '.tile.cur .tb{padding-right:0}'
      + '.tb-top{display:flex;align-items:center;gap:6px;min-width:0}'
      + '.tb-name{font-size:13.5px;font-weight:600;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;letter-spacing:-.005em}'
      + '.here{position:absolute;top:-8px;right:10px;z-index:2;font-size:9px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;padding:2px 8px;border-radius:999px;background:linear-gradient(135deg,#2563eb,#3b82f6);color:#fff;border:1px solid rgba(147,197,253,.45);box-shadow:0 3px 10px rgba(37,99,235,.45);white-space:nowrap;pointer-events:none}'
      + '.tb-desc{display:-webkit-box;margin-top:3px;font-size:11.5px;line-height:1.4;color:#94a3b8;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}'
      + '.go{position:absolute;top:11px;right:10px;width:15px;height:15px;color:#60a5fa;opacity:0;transform:translate(-3px,3px);transition:opacity .15s,transform .15s}'
      + '.tile:hover .go{opacity:1;transform:none}'
      + '.empty{grid-column:1/-1;text-align:center;padding:36px 12px;color:#94a3b8;font-size:13px}'
      // footer
      + '.ft{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 18px;border-top:1px solid rgba(255,255,255,.07);font-size:12px;color:#94a3b8}'
      + '.ft b{color:#e2e8f0;font-weight:600}'
      + '.ft a{display:inline-flex;align-items:center;gap:5px;color:#fff;font-weight:600;text-decoration:none;padding:7px 12px;border-radius:10px;background:rgba(255,255,255,.08);transition:background .15s}'
      + '.ft a:hover{background:rgba(255,255,255,.15)}.ft a i{width:14px;height:14px}'
      // phones: bottom sheet
      + '@media (max-width:600px){'
      + '.fab{right:14px;' + (mid ? '' : 'bottom:calc(16px + env(safe-area-inset-bottom));') + 'width:50px;height:50px;border-radius:16px}.fab img{width:37px;height:37px;border-radius:11px}'
      + '.scrim{display:block;position:fixed;inset:0;z-index:3;background:rgba(2,6,23,.55);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);opacity:0;visibility:hidden;transition:opacity .25s,visibility 0s linear .25s}'
      + '.open .scrim{opacity:1;visibility:visible;pointer-events:auto;transition:opacity .25s,visibility 0s}'
      + '.box{left:0;right:0;top:auto;bottom:0;width:auto;max-height:86vh;max-height:86dvh;border-radius:24px 24px 0 0;transform:translateY(100%);transform-origin:bottom center;z-index:4;padding-bottom:env(safe-area-inset-bottom);transition:opacity .2s,transform .32s cubic-bezier(.2,.8,.2,1),visibility 0s linear .32s}'
      + '.open .box{transform:none}'
      + '.grab{display:block;width:40px;height:5px;margin:8px auto 0;border-radius:9px;background:rgba(255,255,255,.22)}'
      + '.hd{padding:12px 16px 12px}.hd img{width:38px;height:38px}.hd-t b{font-size:15.5px}'
      + '.tools{padding:2px 16px 12px}.cats{margin:10px -16px 0;padding:0 16px 2px}'
      + '.grid{grid-template-columns:1fr;gap:2px;padding:10px 8px 12px}'
      + '.tile{align-items:center;padding:10px 12px}.tb-desc{-webkit-line-clamp:1}.go{top:50%;margin-top:-7.5px;opacity:.5;transform:none}'
      + '.ft{padding:10px 16px 12px}'
      + '}'
      + (tab ? TAB_CSS : '')
      + '@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}'
      + '</style>'
      + '<div class="w">'
      + '<button type="button" class="fab" aria-haspopup="dialog" aria-expanded="false" aria-label="Open ' + esc(netCfg.title) + ' (' + items.length + ' sites)" title="' + esc(netCfg.title) + '">'
      + '<img src="' + LOGO + '" alt="">' + (tab ? '<span class="nm" aria-hidden="true">' + 'CodeLove'.split('').map(function (c) { return '<b>' + c + '</b>'; }).join('') + '</span><i class="ar">' + ICO.arrow + '</i>' : '<i class="fx">' + ICO.x + '</i><span class="cnt">' + items.length + '</span>') + '</button>'
      + '<div class="scrim"></div>'
      + '<section class="box" role="dialog" aria-modal="false" aria-label="' + esc(netCfg.title) + '">'
      + '<span class="grab" aria-hidden="true"></span>'
      + '<div class="hd"><img src="' + LOGO + '" alt=""><div class="hd-t"><b>' + esc(netCfg.title) + '</b><span>' + esc(netCfg.sub) + '</span></div><button type="button" class="x" aria-label="Close">' + ICO.x + '</button></div>'
      + '<div class="tools"><div class="sw"><i>' + ICO.search + '</i><input type="search" class="srch" placeholder="Search ' + items.length + ' free sites & tools" aria-label="Search CodeLove sites" autocomplete="off" spellcheck="false"></div>'
      + (cats.length > 2 ? '<div class="cats" role="group" aria-label="Categories">' + cats.map(function (c, i) { return '<button type="button" class="cat' + (i === 0 ? ' on' : '') + '" data-c="' + esc(c) + '" aria-pressed="' + (i === 0) + '">' + esc(c) + '<em>' + count[c] + '</em></button>'; }).join('') + '</div>' : '')
      + '</div>'
      + '<div class="grid"></div>'
      + '<div class="ft"><span><b>' + items.length + '</b> free tools &amp; apps</span><a href="https://codelove.in" target="_blank" rel="noopener noreferrer">codelove.in<i>' + ICO.go + '</i></a></div>'
      + '</section></div>';

    var q = function (s) { return root.querySelector(s); };
    var w = q('.w'), box = q('.box'), fab = q('.fab'), grid = q('.grid'), srch = q('.srch');
    var activeCat = 'All', query = '', isOpen = false, oldOverflow = '';
    if ('inert' in box) box.inert = true;

    function drawGrid() {
      var ql = query.trim().toLowerCase();
      var list = items.filter(function (x) {
        if (activeCat !== 'All' && x.c !== activeCat) return false;
        return !ql || (x.n + ' ' + x.h + ' ' + x.d + ' ' + x.c).toLowerCase().indexOf(ql) !== -1;
      });
      var row = function (it) {
        var cur = it.h === host;
        return '<a class="tile' + (cur ? ' cur' : '') + '" href="https://' + esc(it.h) + '/"' + (cur ? ' aria-current="page"' : ' target="_blank" rel="noopener"') + '>'
          + (cur ? '<span class="here">You are here</span>' : '')
          + '<span class="ic"><img src="https://' + esc(it.h) + '/favicon.ico" alt="" loading="lazy" data-h="' + esc(it.h) + '" data-t="0"></span>'
          + '<span class="tb"><span class="tb-top"><span class="tb-name">' + esc(it.n) + '</span></span>'
          + '<span class="tb-desc">' + esc(it.d || it.h) + '</span></span>'
          + (cur ? '' : '<i class="go">' + ICO.go + '</i>') + '</a>';
      };
      var html = !tab ? list.map(row).join('') : cats.slice(1).map(function (c) {
        var rows = list.filter(function (x) { return x.c === c; });
        return rows.length ? '<div class="sec"><h3>' + esc(c) + '</h3><div class="card">' + rows.map(row).join('') + '</div></div>' : '';
      }).join('');
      grid.innerHTML = list.length ? html : '<div class="empty">No site matches “' + esc(query.trim()) + '”</div>';
      var imgs = grid.querySelectorAll('img[data-h]');
      for (var i = 0; i < imgs.length; i++) {
        imgs[i].onerror = function () {
          var im = this, tr = Number(im.getAttribute('data-t') || 0), h = im.getAttribute('data-h');
          if (tr === 0) { im.setAttribute('data-t', '1'); im.src = 'https://' + h + '/icon.svg'; }
          else if (tr === 1) { im.setAttribute('data-t', '2'); im.src = 'https://' + h + '/apple-icon.png'; }
          else { var p = im.parentNode; p.className = 'ic b'; p.textContent = (h || 'C').charAt(0).toUpperCase(); }
        };
      }
    }
    drawGrid();

    var phone = function () { return innerWidth <= 600; };
    function setOpen(open) {
      if (open === isOpen) return;
      isOpen = open;
      w.classList.toggle('open', open);
      fab.setAttribute('aria-expanded', String(open));
      fab.setAttribute('aria-label', (open ? 'Close ' : 'Open ') + netCfg.title);
      if ('inert' in box) box.inert = !open;
      var de = document.documentElement;
      if (open && phone()) { oldOverflow = de.style.overflow; de.style.overflow = 'hidden'; }
      else if (!open) de.style.overflow = oldOverflow;
      if (open && !phone()) setTimeout(function () { srch.focus({ preventScroll: true }); }, 60);
      if (!open && root.activeElement && root.activeElement !== fab) fab.focus({ preventScroll: true });
    }
    var dragged = false;
    fab.onclick = function (e) { e.stopPropagation(); if (dragged) { dragged = false; return; } setOpen(!isOpen); };
    if (tab) {
      var startY = null, grabAt = 0, ty = parseFloat(lg(TAB_Y));
      var place = function (v) { ty = Math.max(0, Math.min(100, v)); w.style.setProperty('--ty', ty.toFixed(2) + '%'); };
      if (ty >= 0 && ty <= 100) place(ty);
      fab.addEventListener('pointerdown', function (e) {
        if (e.button) return;
        var r = fab.getBoundingClientRect();
        startY = e.clientY; grabAt = e.clientY - (r.top + r.height / 2); dragged = false;
        try { fab.setPointerCapture(e.pointerId); } catch (er) { }
      });
      fab.addEventListener('pointermove', function (e) {
        if (startY === null || (!dragged && Math.abs(e.clientY - startY) < 6)) return;
        dragged = true;
        fab.classList.add('drag');
        // same limits as the css clamp, so the tab follows the pointer at once when it turns back
        place(Math.max(84, Math.min(innerHeight - 84, e.clientY - grabAt)) / innerHeight * 100);
      });
      var drop = function () {
        if (startY === null) return;
        startY = null;
        fab.classList.remove('drag');
        if (dragged) { ls(TAB_Y, ty.toFixed(2)); setTimeout(function () { dragged = false; }, 0); }
      };
      fab.addEventListener('pointerup', drop);
      fab.addEventListener('pointercancel', drop);
      fab.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
        e.preventDefault();
        place((ty >= 0 ? ty : 50) + (e.key === 'ArrowUp' ? -4 : 4));
        ls(TAB_Y, ty.toFixed(2));
      });
    }
    q('.x').onclick = function () { setOpen(false); };
    q('.scrim').onclick = function () { setOpen(false); };
    srch.oninput = function (e) { query = e.target.value; drawGrid(); };
    root.querySelectorAll('.cat').forEach(function (b) {
      b.onclick = function () {
        activeCat = b.getAttribute('data-c');
        root.querySelectorAll('.cat').forEach(function (x) { var on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); });
        grid.scrollTop = 0;
        drawGrid();
      };
    });
    // Ensure mouse-wheel anywhere inside the popup scrolls smoothly without host smooth-scroll hijacking or scrolling the background page.
    var catsEl = q('.cats');
    var onWheel = function (e) {
      if (!isOpen) return;
      e.stopPropagation();
      var path = e.composedPath ? e.composedPath() : [];
      var inCats = catsEl && (path.indexOf(catsEl) !== -1 || catsEl.contains(e.target));
      if (inCats && Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      if (!grid) return;
      var max = grid.scrollHeight - grid.clientHeight;
      if (max > 0) {
        var next = Math.max(0, Math.min(max, grid.scrollTop + e.deltaY));
        if (next !== grid.scrollTop || (path.indexOf(grid) === -1)) {
          grid.scrollTop = next;
          e.preventDefault();
        }
      } else {
        e.preventDefault();
      }
    };
    box.addEventListener('wheel', onWheel, { passive: false });
    // clicks inside the shadow root are retargeted to the host element, so "outside" = not the host
    var onDown = function (e) { if (isOpen && e.target !== prev && !prev.contains(e.target)) setOpen(false); };
    var onKey = function (e) { if (e.key === 'Escape' && isOpen) setOpen(false); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    prev.__clOff = function () {
      box.removeEventListener('wheel', onWheel);
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
      if (isOpen) document.documentElement.style.overflow = oldOverflow;
    };
  }
  function networkSetup() {
    var force = /[?&]cl_net=1/.test(location.search);
    var lastJson = '';
    var lastCfg = null;
    window.__clSyncFloater = function () { if (lastCfg) renderFloater(lastCfg); };
    function ensureFloater() {
      if (!lastCfg || !lastCfg.fl || document.querySelector('[data-cl-floater]')) return;
      renderFloater(lastCfg);
    }
    function apply(cfg) {
      lastCfg = cfg;
      var s = JSON.stringify(cfg);
      if (s === lastJson && document.querySelector('[data-cl-floater]')) return;
      lastJson = s;
      renderFloater(cfg);
      // Footer links are edited only after the page has loaded, so a React site has finished hydrating first.
      afterLoad(function () { syncFooter(lastCfg); });
    }
    function afterLoad(fn) {
      var run = function () { setTimeout(fn, 1200); };
      if (document.readyState === 'complete') run();
      else addEventListener('load', run, { once: true });
    }
    // Re-check after initial Next.js / React hydration passes so framework reconciliation never drops the floater.
    [600, 1800, 4000].forEach(function (ms) { setTimeout(ensureFloater, ms); });
    addEventListener('load', ensureFloater);
    var cached = null;
    try { cached = JSON.parse(sg(NET_CACHE_KEY) || 'null'); } catch (e) { }
    if (!force && cached && cached.cfg) {
      apply(cached.cfg);
      if (Date.now() - (cached.at || 0) < 15000) return;
    } else {
      apply(defaultNetCfg());
    }
    fetch(NET_DOC_URL).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || !j.fields) return;
      var cfg = parseNetDoc(j);
      ss(NET_CACHE_KEY, JSON.stringify({ at: Date.now(), cfg: cfg }));
      apply(cfg);
    }).catch(function () { });
  }

  function start() { visit(true); checkUser(); askSetup(); networkSetup(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
