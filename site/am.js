/* CodeLove AdMaven loader, served from https://admin.codelove.in/am.js (account 907803).
 *
 * Each site's own small loader (its admaven.ts / admaven.js / layout) sets
 *   window.CL_AM = { zones: [[format, zoneId, defaultOn (1|0), 'w' for the wbbcd host], ...], fallback: fn }
 * and loads this file once the page has finished loading (never in a frame, never with ?ads=off, never on the
 * site's own no-ad pages: those rules stay in the site). If this file can't load, the site calls fallback() and
 * runs its default zones itself, so ads never depend on the admin being up.
 *
 * 1. Switches: the admin's Ads → AdMaven page writes Firestore mt/admaven_switch (public read, owner write):
 *      b = JSON { s: { host: { off: 1, z: { zoneId: 1|0 } } } }
 *    off = no AdMaven at all on that site; z = per-zone override of the site's default. Read once per 5 minutes
 *    per browser (localStorage cl_am_cfg); a slow or failed read uses the last copy, else the site's defaults.
 * 2. The Floater is moved to the bottom of the screen (AdMaven's default is the top right).
 * 3. Pop limit (CAP below, every site except those in CAPS): after n Pop tabs a visitor gets no more until h hours after the last one. It
 *    works without a reload, so nobody loses the work they have open. Kept in localStorage cl_am_cap, shared by tabs.
 * 4. Pop counter: every Pop tab that opens is counted through t.js (window.clAd) as this browser's 1st, 2nd, 3rd …
 *    of the GMT day, so the admin can put our count next to AdMaven's.
 * The Floater's own "X" is left exactly as AdMaven made it (the owner removed our close-button change, 2026-12-17). */
(function () {
  'use strict';
  if (window.__clAm) return;
  window.__clAm = 1;
  var site = window.CL_AM && Array.isArray(window.CL_AM.zones) ? window.CL_AM : null;
  if (!site) return; // old "watch" mode callers: nothing to do any more
  var DOC = 'https://firestore.googleapis.com/v1/projects/codelove-analytics/databases/(default)/documents/mt/admaven_switch?key=AIzaSyDxvgBOnJBPpUNgoYk_8Dpk85ahxMrqv5I';
  var CK = 'cl_am_cfg', TTL = 5 * 60e3, WAIT = 2500;
  var CSS = 'html>iframe[style*="position: fixed"][style*="Top;"]{translate:0 calc(100vh - 100% - 30px);translate:0 calc(100dvh - 100% - 30px)}';
  // Pop limit on every site: n ad tabs, then a break of h hours. CAPS = other rules per site (null = no limit).
  var CAP = { n: 3, h: 5 }, CAPS = { 'models.codelove.in': null };
  var host = location.hostname.replace(/^www\./, '').toLowerCase();
  var siteFallback = typeof site.fallback === 'function' ? site.fallback : null;
  var fallback = function () { try { if (siteFallback) siteFallback(); } catch (e) { /* nothing more to do */ } };

  function ls(k, v) {
    try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* private mode */ }
    return null;
  }
  function parse(j) {
    try { return j && j.fields && j.fields.b ? JSON.parse(j.fields.b.stringValue || '{}') || {} : {}; } catch (e) { return {}; }
  }
  /** cb(config | null). null = never read and can't read now: use the site's defaults. */
  function config(cb) {
    var c = null;
    try { c = JSON.parse(ls(CK) || 'null'); } catch (e) { c = null; }
    if (c && c.v && Date.now() - c.at < TTL && c.at <= Date.now()) return cb(c.v);
    var done = false;
    var finish = function (v) { if (done) return; done = true; cb(v); };
    var t = setTimeout(function () { finish(c ? c.v : null); }, WAIT);
    fetch(DOC, { cache: 'no-store', credentials: 'omit' }).then(function (r) {
      if (r.status === 404) return {};
      return r.ok ? r.json() : null;
    }).then(function (j) {
      if (!j) return finish(c ? c.v : null);
      var v = parse(j);
      ls(CK, JSON.stringify({ at: Date.now(), v: v }));
      clearTimeout(t);
      finish(v);
    }).catch(function () { clearTimeout(t); finish(c ? c.v : null); });
  }

  function inject(z) {
    var s = document.createElement('script');
    s.async = true;
    s.setAttribute('data-cfasync', 'false');
    s.src = z[3] === 'w' ? 'https://dcbbwymp1bhlf.cloudfront.net/?wbbcd=' + z[1] : 'https://d7oc8z3lu6svo.cloudfront.net/?lzcod=' + z[1];
    document.head.appendChild(s);
  }

  /** Tells t.js that a Pop tab opened, and which one of the day (GMT, like AdMaven's days) it is for this browser. */
  var dayMem = null;
  function tally() {
    try {
      var d = new Date().toISOString().slice(0, 10), c = null;
      try { c = JSON.parse(ls('cl_am_day') || 'null'); } catch (e) { /* use the copy in memory */ }
      c = c || dayMem;
      dayMem = { d: d, n: c && c.d === d && c.n > 0 ? c.n + 1 : 1 };
      ls('cl_am_day', JSON.stringify(dayMem));
      if (typeof window.clAd === 'function') window.clAd(d, dayMem.n);
    } catch (e) { /* counting must never break the page */ }
  }
  /** Counts the Pop tabs of these zones. With a cap (CAPS) it also stops them at the limit.
   *  False = the limit is already reached: don't load Pop. */
  function watchPops(ids, cap) {
    var KEY = 'cl_am_cap', mem = null, heard = [], stopped = false;
    var count = function () {
      var c = mem;
      try { c = JSON.parse(ls(KEY) || 'null') || mem; } catch (e) { /* use the copy in memory */ }
      return c && c.n > 0 && c.at <= Date.now() && Date.now() - c.at < cap.h * 3600e3 ? c.n : 0;
    };
    if (cap && count() >= cap.n) return false;
    var isAd = function (name) {
      return ids.some(function (id) { return String(name || '').indexOf('zigi_tag_id_' + id + '_') === 0; }); // AdMaven's tab names
    };
    // called by the Pop script itself? (its popunder method gives the tab another name, so the name isn't enough)
    var byPop = function () {
      var st = String(new Error().stack || '');
      return ids.some(function (id) { return st.indexOf('lzcod=' + id) > -1 || st.indexOf('wbbcd=' + id) > -1; });
    };
    // AdMaven's click listeners sit on document: remember them, so they can be taken off again
    var add = document.addEventListener;
    if (cap) document.addEventListener = function (type, fn, opt) {
      if (/^(click|mouse|touch|pointer)/.test(type)) {
        if (byPop()) {
          if (stopped) return;
          heard.push([type, fn, opt]);
        }
      }
      return add.apply(document, arguments);
    };
    var stop = function () {
      stopped = true;
      heard.splice(0).forEach(function (l) { document.removeEventListener(l[0], l[1], l[2]); });
    };
    var open = window.open;
    window.open = function (url, name) {
      if (!isAd(name) && !byPop()) return open.apply(window, arguments);
      if (cap && (stopped || count() >= cap.n)) { stop(); return null; }
      var w = open.apply(window, arguments);
      if (w) tally(); // a tab the browser blocked is not counted
      if (w && cap) {
        mem = { n: count() + 1, at: Date.now() };
        ls(KEY, JSON.stringify(mem));
        if (mem.n >= cap.n) setTimeout(stop, 0);
      }
      return w;
    };
    // the limit was reached in another tab
    if (cap) window.addEventListener('storage', function (e) { if (e.key === KEY && count() >= cap.n) stop(); });
    return true;
  }

  function start(v) {
    var sc = (v && v.s && v.s[host]) || {};
    var on = site.zones.filter(function (z) {
      if (sc.off) return false;
      return sc.z && (sc.z[z[1]] === 1 || sc.z[z[1]] === 0 || typeof sc.z[z[1]] === 'boolean') ? !!sc.z[z[1]] : !!z[2];
    });
    var pops = on.filter(function (z) { return z[0] === 'pop'; }).map(function (z) { return z[1]; });
    if (pops.length && !watchPops(pops, host in CAPS ? CAPS[host] : CAP)) on = on.filter(function (z) { return z[0] !== 'pop'; });
    window.CL_AM.active = on.map(function (z) { return z[1]; });
    if (!on.length) return;
    var c = document.createElement('style');
    c.textContent = CSS;
    document.head.appendChild(c);
    on.forEach(inject);
  }
  try {
    window.CL_AM.fallback = function () { /* am.js runs the zones now */ };
    try { ls('cl_am_closed', null); } catch (e) { /* old close-button flag */ }
    config(function (v) {
      try { start(v); } catch (e) { fallback(); }
    });
  } catch (e) { fallback(); }
})();
