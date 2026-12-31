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
 * 3. Pop limit (CAPS below, per site): after n Pop tabs a visitor gets no more until h hours after the last one. It
 *    works without a reload, so nobody loses the work they have open. Kept in localStorage cl_am_cap, shared by tabs.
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
  // Pop limit per site: n ad tabs, then a break of h hours. A site that is not listed has no limit.
  var CAPS = { 'videocut.codelove.in': { n: 3, h: 5 } };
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

  /** Counts the Pop tabs of these zones and stops them at the limit. False = the limit is reached: don't load Pop. */
  function capPops(ids, cap) {
    var KEY = 'cl_am_cap', mem = null, heard = [], stopped = false;
    var count = function () {
      var c = mem;
      try { c = JSON.parse(ls(KEY) || 'null') || mem; } catch (e) { /* use the copy in memory */ }
      return c && c.n > 0 && c.at <= Date.now() && Date.now() - c.at < cap.h * 3600e3 ? c.n : 0;
    };
    if (count() >= cap.n) return false;
    var isAd = function (name) {
      return ids.some(function (id) { return String(name || '').indexOf('zigi_tag_id_' + id + '_') === 0; }); // AdMaven's tab names
    };
    // AdMaven's click listeners sit on document: remember them, so they can be taken off again
    var add = document.addEventListener;
    document.addEventListener = function (type, fn, opt) {
      if (/^(click|mouse|touch|pointer)/.test(type)) {
        var st = String(new Error().stack || '');
        if (ids.some(function (id) { return st.indexOf('lzcod=' + id) > -1 || st.indexOf('wbbcd=' + id) > -1; })) {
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
      if (!isAd(name)) return open.apply(window, arguments);
      if (stopped || count() >= cap.n) { stop(); return null; }
      var w = open.apply(window, arguments);
      if (w) { // a tab the browser blocked is not counted
        mem = { n: count() + 1, at: Date.now() };
        ls(KEY, JSON.stringify(mem));
        if (mem.n >= cap.n) setTimeout(stop, 0);
      }
      return w;
    };
    // the limit was reached in another tab
    window.addEventListener('storage', function (e) { if (e.key === KEY && count() >= cap.n) stop(); });
    return true;
  }

  function start(v) {
    var sc = (v && v.s && v.s[host]) || {};
    var on = site.zones.filter(function (z) {
      if (sc.off) return false;
      return sc.z && (sc.z[z[1]] === 1 || sc.z[z[1]] === 0 || typeof sc.z[z[1]] === 'boolean') ? !!sc.z[z[1]] : !!z[2];
    });
    var pops = on.filter(function (z) { return z[0] === 'pop'; }).map(function (z) { return z[1]; });
    if (CAPS[host] && pops.length && !capPops(pops, CAPS[host])) on = on.filter(function (z) { return z[0] !== 'pop'; });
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
