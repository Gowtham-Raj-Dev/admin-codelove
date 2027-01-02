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
 *    off = no AdMaven at all on that site; z = per-zone override of the site's default. Read once per minute
 *    per browser (localStorage cl_am_cfg); a slow or failed read uses the last copy. A first visit has no copy, so it
 *    waits longer (WAIT1) before it falls back to the site's defaults, which can be the wrong zones.
 *    An open page reads it again every minute while it is on screen, so a new ad limit shows without a reload.
 * 2. The Floater is moved to the bottom of the screen (AdMaven's default is the top right).
 * 3. Pop limit (CAP below, every site except those in CAPS): after n Pop tabs a visitor gets no more until h hours after the last one. It
 *    works without a reload, so nobody loses the work they have open. Kept in localStorage cl_am_cap, shared by tabs.
 * 4. Pop counter: every Pop tab that opens is counted through t.js (window.clAd) as this browser's 1st, 2nd, 3rd …
 *    of the GMT day, so the admin can put our count next to AdMaven's.
 * 5. "Ads policy" tab, fixed at the bottom of the left edge (POLICY below): it shows this browser's ad
 *    count or the running break timer, and opens a drawer that explains the limit. Clicks on it never open an ad.
 * The Floater's own "X" is left exactly as AdMaven made it (the owner removed our close-button change, 2026-12-17). */
(function () {
  'use strict';
  if (window.__clAm) return;
  window.__clAm = 1;
  var site = window.CL_AM && Array.isArray(window.CL_AM.zones) ? window.CL_AM : null;
  if (!site) return; // old "watch" mode callers: nothing to do any more
  var DOC = 'https://firestore.googleapis.com/v1/projects/codelove-analytics/databases/(default)/documents/mt/admaven_switch?key=AIzaSyDxvgBOnJBPpUNgoYk_8Dpk85ahxMrqv5I';
  var CK = 'cl_am_cfg', TTL = 60e3, WAIT = 2500, WAIT1 = 15000;
  var CSS = 'html>iframe[style*="position: fixed"][style*="Top;"]{translate:0 calc(100vh - 100% - 30px);translate:0 calc(100dvh - 100% - 30px)}';
  // CAP, CAPS and POLICY are the defaults until the admin saves its own (Ads → AdMaven → Ad limit), kept in the
  // switch doc as lim: { on, n: ads, h: hours, x: [hosts with no limit], t: { host: name } = sites with the tab }.
  // Pop limit on every site: n ad tabs, then a break of h hours. CAPS = other rules per site (null = no limit).
  var CAP = { n: 3, h: 2 }, CAPS = {};
  // Sites with the "Ads policy" tab: host -> the site's name in its text.
  var POLICY = {
    'models.codelove.in': '3D Models',
    '3ddesigns.codelove.in': '3D Designs',
    'videocut.codelove.in': 'VideoCut',
    'downloader.codelove.in': 'Insta Downloader',
    'linkinbio.codelove.in': 'Link in Bio',
    'videomaker.codelove.in': 'Video Maker',
    'minisites.codelove.in': 'Minisites',
    'apps.codelove.in': 'CodeLove Apps',
    'toolkit.codelove.in': 'Toolkit',
    'videotogif.codelove.in': 'Video to GIF',
    'videotoimages.codelove.in': 'Video to Images',
    'satisfying-video-maker.codelove.in': 'Satisfying Video Maker',
    'utubeflow.codelove.in': 'UTubeFlow',
    'noiseremover.codelove.in': 'Noise Remover',
    'audiototext.codelove.in': 'Audio to Text',
    'audiotranslator.codelove.in': 'Audio Translator',
    'webly.codelove.in': 'Webly',
    'icons.codelove.in': 'VectorIcons',
    'hdri.codelove.in': 'HDRI Studio',
    'pbr-textures.codelove.in': 'PBR Textures',
    'games.codelove.in': 'CodeLove Games',
    'voltarc.codelove.in': 'VOLTARC',
    'javaplay.codelove.in': 'JavaPlay'
  };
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
    var t = setTimeout(function () { finish(c ? c.v : null); }, c && c.v ? WAIT : WAIT1);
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

  /** Keeps cap = this site's limit up to date while the page is open. A limit switched on or off needs a reload. */
  function follow(cap) {
    setInterval(function () {
      if (document.hidden) return;
      config(function (v) {
        var c = v && limits(v).cap;
        if (c) { cap.n = c.n; cap.h = c.h; }
      });
    }, TTL + 1000);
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
  /** This browser's Pop count now: { n, at: time of the last one }. n goes back to 0 when the break is over. */
  var CAP_KEY = 'cl_am_cap', capMem = null;
  function capNow(cap) {
    var c = capMem;
    try { c = JSON.parse(ls(CAP_KEY) || 'null') || capMem; } catch (e) { /* use the copy in memory */ }
    return c && c.n > 0 && c.at <= Date.now() && Date.now() - c.at < cap.h * 3600e3 ? c : { n: 0, at: 0 };
  }
  /** Counts the Pop tabs of these zones. With a cap (CAPS) it also stops them at the limit.
   *  False = the limit is already reached: don't load Pop. */
  function watchPops(ids, cap) {
    var heard = [], stopped = false;
    var count = function () { return capNow(cap).n; };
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
    // They get a wrapper that skips clicks on our own "Ads policy" tab.
    var add = document.addEventListener, remove = document.removeEventListener;
    if (cap) {
      document.addEventListener = function (type, fn, opt) {
        if (!fn || !/^(click|mouse|touch|pointer)/.test(type) || !byPop()) return add.apply(document, arguments);
        if (stopped) return;
        var skip = function (e) {
          if (e.target && e.target.hasAttribute && e.target.hasAttribute('data-cl-ads')) return;
          return typeof fn === 'function' ? fn.call(this, e) : fn.handleEvent(e);
        };
        heard.push([type, skip, opt, fn]);
        return add.call(document, type, skip, opt);
      };
      document.removeEventListener = function (type, fn, opt) {
        heard = heard.filter(function (l) {
          if (l[0] !== type || l[3] !== fn) return true;
          remove.call(document, type, l[1], opt);
          return false;
        });
        return remove.apply(document, arguments);
      };
    }
    var stop = function () {
      if (!stopped) {
        // AdMaven keeps laying see-through boxes over the page's buttons, links, sliders and canvases; with no ad left to open they only
        // swallow the clicks, so the site's buttons look dead. Hide them for as long as this page is open.
        var css = document.createElement('style');
        css.textContent = 'div[style*="z-index: 2147483647"][style*="position: fixed"]:empty:not([id]):not([class]):not([data-cl-ads]){display:none!important}';
        document.head.appendChild(css);
      }
      stopped = true;
      heard.splice(0).forEach(function (l) { remove.call(document, l[0], l[1], l[2]); });
    };
    var open = window.open;
    window.open = function (url, name) {
      if (!isAd(name) && !byPop()) return open.apply(window, arguments);
      if (cap && (stopped || count() >= cap.n)) { stop(); return null; }
      var w = open.apply(window, arguments);
      if (w) tally(); // a tab the browser blocked is not counted
      if (w && cap) {
        capMem = { n: count() + 1, at: Date.now() };
        ls(CAP_KEY, JSON.stringify(capMem));
        if (capMem.n >= cap.n) setTimeout(stop, 0);
      }
      return w;
    };
    // the limit was reached in another tab
    if (cap) window.addEventListener('storage', function (e) { if (e.key === CAP_KEY && count() >= cap.n) stop(); });
    return true;
  }

  /** The limit and the tab's site name for this site: the admin's settings, else the defaults above. */
  function limits(v) {
    var l = v && v.lim, cap = host in CAPS ? CAPS[host] : CAP, name = POLICY[host];
    if (l && typeof l === 'object') {
      cap = l.on && !(Array.isArray(l.x) && l.x.indexOf(host) > -1)
        ? { n: Math.min(20, Math.max(1, Math.round(l.n) || CAP.n)), h: Math.min(72, Math.max(1, Math.round(l.h) || CAP.h)) } : null;
      name = l.t && l.t[host];
    }
    return { cap: cap, name: cap && name ? String(name).replace(/[<>&"]/g, '') : '' };
  }
  /** "Ads policy": a slim tab fixed at the bottom left (it can't be dragged) with the ad count or break timer on it, and a drawer. */
  function policyTab(name, cap) {
    var el = document.createElement('div');
    el.setAttribute('data-cl-ads', '');
    // one below the CodeLove floater, so its open drawer covers this tab
    el.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483599;overflow:hidden;overflow:clip;';
    var root = el.attachShadow({ mode: 'open' });

    var RING = 2 * Math.PI * 88; // length of the ring around the timer
    var row = function (path, title, text) {
      return '<li><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + path + '</svg><div><h3>' + title + '</h3><p>' + text + '</p></div></li>';
    };
    root.innerHTML = '<style>:host{all:initial}'
      + '*{box-sizing:border-box;margin:0;font-family:Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-tap-highlight-color:transparent}'
      + '.w{--dw:min(360px,calc(100% - 40px))}button{font:inherit;color:inherit;cursor:pointer;border:0}svg{display:block;width:100%;height:100%}'
      + ':focus-visible{outline:2px solid #3b82f6;outline-offset:2px}'
      + '.fab{position:absolute;bottom:calc(8px + env(safe-area-inset-bottom));left:0;width:28px;padding:9px 0 7px;border-radius:0 10px 10px 0;background:#0c0d12;color:#fff;display:flex;flex-direction:column;align-items:center;gap:6px;z-index:3;pointer-events:auto;box-shadow:4px 6px 18px -8px rgba(0,0,0,.45);transition:left .32s cubic-bezier(.2,.8,.2,1),background .18s}'
      + '.fab:hover{background:#1b1e27}.fab:focus-visible{outline-offset:-3px}.nm{writing-mode:vertical-rl;transform:rotate(180deg);font-size:11.5px;font-weight:600;letter-spacing:.02em;line-height:1;white-space:nowrap}'
      + '.tm{color:#93c5fd;font-variant-numeric:tabular-nums}.ar{width:13px;height:13px;color:#93c5fd;transition:transform .3s}.open .ar{transform:rotate(180deg)}.open .fab{left:var(--dw)}'
      + '.scrim{position:absolute;inset:0;z-index:1;background:rgba(15,23,42,.32);opacity:0;visibility:hidden;transition:opacity .25s,visibility 0s linear .25s}.open .scrim{opacity:1;visibility:visible;pointer-events:auto;transition:opacity .25s,visibility 0s}'
      + '.box{position:absolute;top:0;bottom:0;left:calc(var(--dw) * -1);width:var(--dw);overflow-y:auto;scrollbar-width:none;overscroll-behavior:contain;display:flex;flex-direction:column;background:#fff;color:#0f172a;padding-bottom:env(safe-area-inset-bottom);box-shadow:18px 0 50px -20px rgba(0,0,0,.4);z-index:2;visibility:hidden;transition:left .32s cubic-bezier(.2,.8,.2,1),visibility 0s linear .32s}'
      + '.open .box{left:0;visibility:visible;pointer-events:auto;transition:left .32s cubic-bezier(.2,.8,.2,1),visibility 0s}'
      + '.box::-webkit-scrollbar{display:none}.top{flex:none;background:#0f172a;color:#fff;padding:clamp(10px,2vh,18px) 20px clamp(12px,2.6vh,26px)}.hd{display:flex;align-items:center;justify-content:space-between;gap:12px}h2{font-size:18px;font-weight:700;letter-spacing:-.015em}'
      + '.x{width:36px;height:36px;padding:10px;border-radius:12px;background:rgba(255,255,255,.1);color:#cbd5e1}.x:hover{background:rgba(255,255,255,.18);color:#fff}'
      + '.dial{position:relative;width:clamp(116px,23vh,200px);height:clamp(116px,23vh,200px);margin:clamp(2px,1.4vh,18px) auto 0}.dial svg{transform:rotate(-90deg)}.dial circle{fill:none;stroke-width:8;stroke:rgba(255,255,255,.12)}.dial .p{stroke:#93c5fd;stroke-linecap:round;transition:stroke-dashoffset .6s}'
      + '.in{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}.v{font-size:clamp(23px,4.4vh,36px);font-weight:700;letter-spacing:-.03em;line-height:1.1;font-variant-numeric:tabular-nums}.l{margin-top:3px;font-size:clamp(10.5px,1.7vh,13px);color:#cbd5e1}'
      + '.when{margin-top:clamp(8px,1.6vh,18px);text-align:center;font-size:14px;line-height:1.5;color:#e2e8f0}'
      + 'ul{list-style:none;padding:clamp(2px,.8vh,8px) 20px 0}li{display:flex;gap:14px;padding:clamp(6px,1.4vh,16px) 0;border-bottom:1px solid #e8ebf0}li:last-child{border:0}li svg{flex:none;width:22px;height:22px;margin-top:1px;color:#1d4ed8}'
      + 'h3{font-size:14.5px;font-weight:650;letter-spacing:-.01em}li p{margin-top:3px;font-size:13.5px;line-height:1.5;color:#526077}'
      + '.ft{margin-top:auto;padding:clamp(4px,1.2vh,14px) 20px clamp(8px,1.8vh,18px);font-size:13px}a{color:#1d4ed8;font-weight:600;text-underline-offset:3px}'
      + '@media (prefers-reduced-motion:reduce){*{transition:none!important}}</style>'
      + '<div class="w"><button type="button" class="fab" aria-haspopup="dialog" aria-expanded="false" aria-label="Ads policy" title="Ads policy"><span class="nm tm"></span><span class="nm">Ads policy</span><i class="ar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 6 6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></i></button>'
      + '<div class="scrim"></div><section class="box" role="dialog" aria-label="Ads policy"><div class="top"><div class="hd"><h2>Ads policy</h2><button type="button" class="x" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button></div>'
      + '<div class="dial"><svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="88"/><circle class="p" cx="100" cy="100" r="88" stroke-dasharray="' + RING + '"/></svg><div class="in"><b class="v"></b><span class="l"></span></div></div><p class="when"></p></div>'
      + '<ul>' + row('<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.2 4.3 4.3 0 0 1 19.500 10c0 5.400-7.500 10-7.500 10z"/>', 'Ads keep ' + name + ' free', 'A click on the page can open an ad in a new tab.')
      + row('<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>', '<span class="rule"></span>', 'After the break, ads can start again when you open or refresh the page.')
      + row('<rect x="3.500" y="5" width="17" height="14" rx="2.500"/><path d="M3.500 9.500h17"/>', 'Your work stays open', 'Close the ad tab and carry on where you were.')
      + row('<rect x="5" y="10.500" width="14" height="9.500" rx="2.500"/><path d="M8 10.500V8a4 4 0 0 1 8 0v2.500"/>', 'Counted in this browser only', 'Another browser or device has its own count.') + '</ul>'
      + '<div class="ft"></div></section></div>';
    var priv = document.querySelector('a[href*="privacy"]'); // the site's own link, wherever its privacy page is
    if (priv) {
      var pl = document.createElement('a');
      pl.href = priv.href;
      pl.textContent = 'Privacy policy';
      root.querySelector('.ft').appendChild(pl);
    }
    var q = function (s) { return root.querySelector(s); };
    var w = q('.w'), fab = q('.fab'), box = q('.box'), isOpen = false, last = '';
    box.inert = true;
    var two = function (n) { return (n < 10 ? '0' : '') + n; };
    var draw = function () {
      var c = capNow(cap), rest = c.n >= cap.n;
      var left = rest ? Math.max(0, Math.ceil((c.at + cap.h * 3600e3 - Date.now()) / 1000)) : 0;
      var text = rest ? Math.floor(left / 3600) + ':' + two(Math.floor(left / 60) % 60) + ':' + two(left % 60) : c.n + ' of ' + cap.n;
      var key = text + '|' + cap.n + '|' + cap.h;
      if (key === last) return;
      last = key;
      q('.rule').textContent = cap.n + (cap.n === 1 ? ' ad' : ' ads') + ', then a ' + cap.h + '-hour break';
      w.classList.toggle('rest', rest);
      q('.l').textContent = rest ? 'left with no ad tabs' : 'ads opened';
      q('.p').style.strokeDashoffset = RING * (1 - (rest ? left / (cap.h * 3600) : c.n / cap.n));
      q('.p').style.opacity = rest || c.n ? 1 : 0;
      q('.when').textContent = rest ? 'Break ends at ' + new Date(c.at + cap.h * 3600e3).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : c.n && c.n === cap.n - 1 ? 'One more, then a ' + cap.h + '-hour break' : 'After ' + cap.n + (cap.n === 1 ? ' ad' : ' ads') + ' you get a ' + cap.h + '-hour break';
      q('.v').textContent = text;
      q('.tm').textContent = rest ? text : c.n + '/' + cap.n;
    };
    var setOpen = function (v) {
      if (v === isOpen) return;
      isOpen = v;
      draw();
      w.classList.toggle('open', v);
      box.inert = !v;
      fab.setAttribute('aria-expanded', String(v));
      if (!v && root.activeElement && root.activeElement !== fab) fab.focus({ preventScroll: true });
    };
    fab.onclick = function () { setOpen(!isOpen); };
    q('.x').onclick = q('.scrim').onclick = function () { setOpen(false); };
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setOpen(false); });
    draw();
    document.body.appendChild(el);
    setInterval(function () {
      if (!el.isConnected) document.body.appendChild(el); // a framework redraw of the page removed it
      draw();
    }, 1000);
  }

  function start(v) {
    var sc = (v && v.s && v.s[host]) || {};
    var on = site.zones.filter(function (z) {
      if (sc.off) return false;
      return sc.z && (sc.z[z[1]] === 1 || sc.z[z[1]] === 0 || typeof sc.z[z[1]] === 'boolean') ? !!sc.z[z[1]] : !!z[2];
    });
    var pops = on.filter(function (z) { return z[0] === 'pop'; }).map(function (z) { return z[1]; });
    var lim = limits(v), cap = lim.cap;
    if (pops.length && cap) follow(cap);
    if (pops.length && lim.name) policyTab(lim.name, cap);
    if (pops.length && !watchPops(pops, cap)) on = on.filter(function (z) { return z[0] !== 'pop'; });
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
