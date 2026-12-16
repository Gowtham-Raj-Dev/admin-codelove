/* CodeLove AdMaven loader, served from https://admin.codelove.in/am.js (account 907803).
 *
 * Each site's own small loader (its admaven.ts / admaven.js / layout) sets
 *   window.CL_AM = { zones: [[format, zoneId, defaultOn (1|0), 'w' for the wbbcd host], ...], fallback: fn }
 * and loads this file once the page has finished loading (never in a frame, never with ?ads=off, never on the
 * site's own no-ad pages: those rules stay in the site). If this file can't load, the site calls fallback() and
 * runs its default zones itself, so ads never depend on the admin being up.
 *
 * 1. Switches: the admin's Ads → AdMaven page writes Firestore mt/admaven_switch (public read, owner write):
 *      b = JSON { s: { host: { off: 1, z: { zoneId: 1|0 } } }, cl: { on: 1|0, h: hours } }
 *    off = no AdMaven at all on that site; z = per-zone override of the site's default. Read once per 5 minutes
 *    per browser (localStorage cl_am_cfg); a slow or failed read uses the last copy, else the site's defaults.
 * 2. The Floater is moved to the bottom of the screen (AdMaven's default is the top right).
 * 3. Close button: AdMaven's Floater cards have a small "X" that is really part of the ad link (a tap on it opens
 *    the advertiser). This makes that X close the card instead, whatever size the card is (the X is found in the
 *    ad's own frame, so no fixed coordinates). When the frame can't be read, a real × is put on its top-right
 *    corner. After a close the Floater zones are not loaded again on this site for cl.h hours (default 1).
 *    Nothing is ever closed automatically: an ad is only removed when the visitor taps close.
 * t.js loads this file in "watch" mode (no CL_AM) on pages that load AdMaven another way, for the close button. */
(function () {
  'use strict';
  if (window.__clAm) return;
  window.__clAm = 1;
  var DOC = 'https://firestore.googleapis.com/v1/projects/codelove-analytics/databases/(default)/documents/mt/admaven_switch?key=AIzaSyDxvgBOnJBPpUNgoYk_8Dpk85ahxMrqv5I';
  var CK = 'cl_am_cfg', CLOSED = 'cl_am_closed', TTL = 5 * 60e3, WAIT = 2500;
  var FLOATERS = { floater: 1, push: 1 };
  var CSS = 'html>iframe[style*="position: fixed"][style*="Top;"]{translate:0 calc(100vh - 100% - 30px);translate:0 calc(100dvh - 100% - 30px)}';
  var host = location.hostname.replace(/^www\./, '').toLowerCase();
  var site = window.CL_AM && Array.isArray(window.CL_AM.zones) ? window.CL_AM : null;
  var siteFallback = site && typeof site.fallback === 'function' ? site.fallback : null;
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

  function closeCfg(v) {
    var cl = (v && v.cl) || {};
    var h = Number(cl.h);
    return { on: cl.on !== 0 && cl.on !== false, h: isFinite(h) && h >= 0 && h <= 168 ? h : 1 };
  }
  function recentlyClosed(cc) {
    if (!cc.on || !cc.h) return false;
    var t = Number(ls(CLOSED)) || 0;
    return t > 0 && Date.now() - t < cc.h * 3600e3;
  }

  function inject(z) {
    var s = document.createElement('script');
    s.async = true;
    s.setAttribute('data-cfasync', 'false');
    s.src = z[3] === 'w' ? 'https://dcbbwymp1bhlf.cloudfront.net/?wbbcd=' + z[1] : 'https://d7oc8z3lu6svo.cloudfront.net/?lzcod=' + z[1];
    document.head.appendChild(s);
  }

  // ---------- close button ----------
  var closeOn = true, closedHours = 1;
  var X_SEL = '.fb-x, [class*="close" i], [aria-label*="close" i], [title*="close" i]';
  var CARD_SEL = 'a, [role="link"]';
  function isAdFrame(f) {
    if (!f || f.tagName !== 'IFRAME' || f.parentElement !== document.documentElement) return false;
    var st = f.getAttribute('style') || '';
    return /position:\s*fixed/.test(st) && /2147483647/.test(st + (f.style.zIndex || ''));
  }
  function markClosed() { if (closedHours > 0) ls(CLOSED, String(Date.now())); }
  function dropFrame(f) {
    var b = f.__clX;
    if (b) b.remove();
    f.remove();
  }
  /** True when the frame still shows at least one ad card. */
  function hasCards(doc) {
    var xs = doc.querySelectorAll(X_SEL);
    for (var i = 0; i < xs.length; i++) {
      var card = xs[i].closest(CARD_SEL);
      if (card && card.style.display !== 'none' && card.getBoundingClientRect().height > 4) return true;
    }
    return false;
  }
  /** The ad's own X: make it close its card (and the whole frame once no card is left). */
  function hookFrame(f) {
    var doc;
    try { doc = f.contentDocument; } catch (e) { doc = null; }
    if (!doc || !doc.documentElement) return false;
    if (f.__clHooked === doc) return true;
    f.__clHooked = doc;
    var win = f.contentWindow;
    try {
      var st = doc.createElement('style');
      // a bigger, easier tap area around the small X, without moving it
      st.textContent = '.fb-x{cursor:pointer!important;outline:10px solid transparent!important;outline-offset:0!important}';
      (doc.head || doc.documentElement).appendChild(st);
    } catch (e) { /* fine */ }
    var hit = function (e) {
      var t = e.target && e.target.closest ? e.target.closest(X_SEL) : null;
      if (!t) return null;
      e.preventDefault();
      e.stopPropagation();
      if (e.stopImmediatePropagation) e.stopImmediatePropagation();
      return t;
    };
    var block = function (e) { hit(e); };
    var act = function (e) {
      var t = hit(e);
      if (!t) return;
      var card = t.closest(CARD_SEL) || t.parentElement;
      // the card's own box (the wrapper that holds only this card), so the space it took goes too
      var box = card;
      while (box && box.parentElement && box.parentElement !== doc.body && box.parentElement.children.length === 1) box = box.parentElement;
      if (box) box.style.setProperty('display', 'none', 'important');
      markClosed();
      if (!hasCards(doc)) dropFrame(f);
    };
    ['pointerdown', 'mousedown', 'touchstart', 'pointerup', 'mouseup', 'auxclick'].forEach(function (ev) {
      win.addEventListener(ev, block, { capture: true, passive: false });
    });
    win.addEventListener('click', act, true);
    win.addEventListener('touchend', function (e) { if (e.target && e.target.closest && e.target.closest(X_SEL)) act(e); }, { capture: true, passive: false });
    return true;
  }
  /** Fallback when the ad frame can't be read: our own × on its top-right corner. */
  function ownButton(f) {
    if (f.__clX) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('aria-label', 'Close ad');
    b.textContent = '×';
    b.style.cssText = 'position:fixed;z-index:2147483647;width:28px;height:28px;margin:0;padding:0;border:0;border-radius:50%;background:rgba(17,17,20,.86);color:#fff;font:600 19px/28px system-ui,sans-serif;text-align:center;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.35)';
    b.onclick = function (e) { e.preventDefault(); e.stopPropagation(); markClosed(); dropFrame(f); };
    document.documentElement.appendChild(b);
    f.__clX = b;
    var place = function () {
      if (!f.isConnected) { b.remove(); return; }
      var r = f.getBoundingClientRect();
      var visible = r.width > 20 && r.height > 20 && getComputedStyle(f).visibility !== 'hidden';
      b.style.display = visible ? '' : 'none';
      b.style.left = Math.round(Math.min(window.innerWidth - 32, r.right - 32)) + 'px';
      b.style.top = Math.round(Math.max(4, r.top + 4)) + 'px';
      requestAnimationFrame(place);
    };
    place();
  }
  function scan() {
    if (!closeOn) return;
    var fs = document.documentElement.children;
    for (var i = 0; i < fs.length; i++) {
      var f = fs[i];
      if (!isAdFrame(f) || f.__clSeen) continue;
      f.__clSeen = 1;
      watchFrame(f);
    }
  }
  function watchFrame(f) {
    var tries = 0;
    var tick = function () {
      if (!f.isConnected) return;
      var doc = null;
      try { doc = f.contentDocument; } catch (e) { doc = null; }
      if (doc && doc.querySelector(X_SEL)) { hookFrame(f); }
      else if (!doc && tries > 2) { ownButton(f); return; }
      else if (doc && tries > 12 && doc.body && doc.body.children.length) { ownButton(f); }
      // the ad keeps changing cards: keep the hooks on the current document
      if (tries++ < 600) setTimeout(tick, tries < 20 ? 250 : 1000);
    };
    tick();
  }
  function watch() {
    scan();
    try { new MutationObserver(scan).observe(document.documentElement, { childList: true }); } catch (e) { setInterval(scan, 1000); }
  }

  // ---------- start ----------
  function start(v) {
    var cc = closeCfg(v);
    closeOn = cc.on;
    closedHours = cc.h;
    if (site) {
      var sc = (v && v.s && v.s[host]) || {};
      var skipFloater = recentlyClosed(cc);
      var on = site.zones.filter(function (z) {
        if (sc.off) return false;
        var o = sc.z && (sc.z[z[1]] === 1 || sc.z[z[1]] === 0 || typeof sc.z[z[1]] === 'boolean') ? !!sc.z[z[1]] : !!z[2];
        if (o && skipFloater && FLOATERS[z[0]]) return false;
        return o;
      });
      window.CL_AM.active = on.map(function (z) { return z[1]; });
      if (on.length) {
        var c = document.createElement('style');
        c.textContent = CSS;
        document.head.appendChild(c);
        on.forEach(inject);
      }
    }
    watch();
  }
  try {
    if (site) window.CL_AM.fallback = function () { /* am.js runs the zones now */ };
    config(function (v) {
      try { start(v); } catch (e) { fallback(); }
    });
  } catch (e) { fallback(); }
})();
