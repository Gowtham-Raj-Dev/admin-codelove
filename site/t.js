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
    flushSoon();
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
    box.style.cssText = 'position:fixed;z-index:2147483000;right:16px;bottom:16px;left:auto;';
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
    if (innerWidth <= 480) box.style.cssText = 'position:fixed;z-index:2147483000;left:12px;right:12px;bottom:12px;';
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

  function start() { visit(true); checkUser(); askSetup(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
