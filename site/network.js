/* Network & Floater manager (#/network):
 *   #/network          Floater & Footer ecosystem controls (mt/codelove_network)
 *   #/network/sites    Login Websites & Users explorer (Link in Bio, Minisites, UTubeFlow, Webly)
 *   #/network/embed    One-line t.js setup guide */
(() => {
  'use strict';
  const { $, esc, num, dur, icon, favicon, pageHead, loading, paint, el, table, fmtDate, currentRange } = CL;
  const CFG = window.ADMIN_CONFIG || {};
  const NAMES = CFG.siteNames || {};
  const SITES = CFG.sites || [];
  const LOGIN_SITES = CFG.loginSites || ['linkinbio.codelove.in', 'minisites.codelove.in', 'utubeflow.codelove.in', 'webly.codelove.in'];
  const LOGIN_APPS = CFG.loginApps || {};
  const OWNER = String(CFG.ownerEmail || '').toLowerCase();
  const DOC_ID = 'codelove_network';
  const EYEBROW = 'Ecosystem Control';

  const LINKINBIO_THEMES = [
    ['ocean', 'Ocean'], ['neon', 'Neon'], ['sunset', 'Sunset'], ['aurora', 'Aurora'],
    ['forest', 'Botanical'], ['minimal', 'Minimal'], ['pure-white', 'Classic'], ['glass', 'Glass'],
    ['premium-black', 'Premium Black'], ['creator-gold', 'Creator Gold'], ['pop', 'Pop'], ['editorial', 'Editorial'],
    ['terminal', 'Terminal'], ['candy', 'Candy'], ['cyberpunk', 'Cyberpunk'], ['rose-gold', 'Rose Gold'],
    ['cobalt', 'Cobalt'], ['matcha', 'Matcha'], ['crimson', 'Crimson Velvet'], ['vaporwave', 'Vaporwave'],
    ['paper-ink', 'Paper & Ink'], ['lavender', 'Lavender Haze'], ['emerald-pro', 'Emerald Glass'], ['insta-glow', 'Insta Glow'],
    ['saffron', 'Saffron'], ['ivory-luxe', 'Ivory Luxe'], ['teal-lagoon', 'Teal Lagoon'], ['mocha', 'Mocha'],
    ['peach', 'Peach Fuzz'], ['graphite', 'Graphite'], ['bubblegum', 'Bubblegum'], ['retro', 'Retro 70s'],
    ['royal', 'Royal Purple'], ['arctic', 'Arctic'], ['lime-punch', 'Lime Punch'], ['blush', 'Blush'],
  ];

  const MINISITES_THEMES = [
    ['corporate', 'Corporate'], ['consultant', 'Consultant'], ['agency-noir', 'Agency Noir'], ['finance', 'Finance Pro'],
    ['law-firm', 'Law & Legal'], ['bistro', 'Bistro'], ['cafe-cream', 'Café Cream'], ['street-food', 'Street Food'],
    ['bakery', 'Bakery'], ['fine-dining', 'Fine Dining'], ['juice-bar', 'Juice Bar'], ['boutique', 'Boutique'],
    ['drop-store', 'Drop Store'], ['handmade', 'Handmade'], ['gadget-store', 'Gadget Store'], ['organic-market', 'Organic Market'],
    ['photographer', 'Photographer'], ['designer-pop', 'Designer Pop'], ['studio-mono', 'Studio Mono'], ['artist', 'Artist'],
    ['filmmaker', 'Filmmaker'], ['musician', 'Musician'], ['resume', 'Resume'], ['developer', 'Developer'],
    ['writer', 'Writer'], ['creator', 'Creator'], ['minimal-me', 'Minimal Me'], ['salon-luxe', 'Salon Luxe'],
    ['spa-zen', 'Spa Zen'], ['gym-power', 'Gym Power'], ['yoga', 'Yoga Sun'], ['clinic', 'Clinic Care'],
    ['wedding', 'Wedding'], ['party-night', 'Party Night'], ['conference', 'Conference'], ['celebration', 'Celebration'],
    ['saas', 'SaaS Launch'], ['startup-dark', 'Startup Dark'], ['app-landing', 'App Landing'], ['tutor', 'Tutor Chalkboard'],
    ['academy', 'Academy'], ['kids-class', 'Kids Class'], ['home-services', 'Home Services'], ['real-estate', 'Real Estate'],
    ['travel', 'Travel & Tours'], ['auto-garage', 'Auto Garage'], ['ngo', 'NGO & Cause'], ['pet-care', 'Pet Care'],
  ];

  const DEFAULT_META = {
    'codelove.in': ['CodeLove', 'Hub', 'Main hub · all free creator & dev tools'],
    'icons.codelove.in': ['VectorIcons', 'Design', '4,100+ SVG icons, CSS loaders & UI blocks'],
    'hdri.codelove.in': ['HDRI Studio', '3D', '640+ free CC0 3D skies & lighting rigs'],
    'pbr-textures.codelove.in': ['PBR Textures', '3D', '1,080+ seamless PBR textures & 3D studio'],
    'models.codelove.in': ['3D Models', '3D', 'Free .GLB / .GLTF 3D models for Blender & web'],
    '3ddesigns.codelove.in': ['3D Designs', '3D', '620+ free animated 3D models, GLB download'],
    'audiototext.codelove.in': ['Audio to Text', 'Audio & AI', 'Transcribe audio & video with timestamps'],
    'audiotranslator.codelove.in': ['Audio Translator', 'Audio & AI', 'Translate voice, audio & video to English'],
    'noiseremover.codelove.in': ['Noise Remover', 'Audio & AI', 'Remove background noise from voice & video'],
    'videocut.codelove.in': ['Video Cut', 'Video', 'Trim clips & convert landscape to Shorts'],
    'videomaker.codelove.in': ['AI Video Maker', 'Video', 'Create cartoon & AI story videos free'],
    'videotogif.codelove.in': ['Video to GIF', 'Video', 'Convert & compress MP4 to crisp GIFs'],
    'videotoimages.codelove.in': ['Video to Images', 'Video', 'Extract HD frames & convert media'],
    'satisfying-video-maker.codelove.in': ['Satisfying Maker', 'Video', 'Browser physics ASMR simulation studio'],
    'toolkit.codelove.in': ['Toolkit', 'Dev & Tools', 'Free image, PDF, JSON & file converters'],
    'webly.codelove.in': ['Webly', 'Dev & Tools', 'Website analytics tracker & deep SEO audit'],
    'linkinbio.codelove.in': ['Link in Bio', 'Creators', 'Free creator bio page & link builder'],
    'minisites.codelove.in': ['Minisites', 'Creators', 'Launch instant landing pages in seconds'],
    'utubeflow.codelove.in': ['UTubeFlow', 'Creators', 'YouTube scheduling & workflow tools'],
    'games.codelove.in': ['3D Games', 'Games', 'Free 3D browser games without download'],
    'voltarc.codelove.in': ['VOLTARC', 'Games', '3,000+ instant HTML5 & WebGL arcade games'],
    'javaplay.codelove.in': ['JavaPlay', 'Games', 'Classic J2ME mobile Java games emulator'],
    'apps.codelove.in': ['CodeLove Apps', 'Mobile', 'Free Android games & utility APKs'],
    'downloader.codelove.in': ['Downloader', 'Media', 'Save reels, shorts & social clips'],
    'gowtham.codelove.in': ['Gowtham', 'Profile', 'Creator portfolio & 3D experiments'],
  };

  const defaultHostMode = (h) => (h === 'linkinbio.codelove.in' || h === 'minisites.codelove.in' ? 'user' : 'on');
  const normMode = (v, h) => (v === 'on' || v === 'user' || v === 'off' ? v : defaultHostMode(h));
  const siteName = (h) => NAMES[h] || (DEFAULT_META[h] && DEFAULT_META[h][0]) || h.split('.')[0];
  const siteKey = (h) => h.replace(/\./g, '_');
  const hostOf = (k) => k.replace(/_/g, '.');
  const normName = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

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
  const isoMs = (v) => {
    if (!v) return 0;
    if (typeof v === 'number') return v;
    if (typeof v.toMillis === 'function') return v.toMillis();
    const p = Date.parse(String(v));
    return isFinite(p) ? p : 0;
  };

  function defaultItem(host) {
    const m = DEFAULT_META[host];
    const show = host !== 'downloader.codelove.in';
    return {
      h: host,
      n: (m && m[0]) || NAMES[host] || host.split('.')[0],
      c: (m && m[1]) || 'Tools',
      d: (m && m[2]) || `Free online tool on ${host}`,
      fl: show,
      ft: show,
      fm: defaultHostMode(host),
    };
  }

  function defaultState() {
    const list = Object.keys(DEFAULT_META);
    SITES.forEach((h) => { if (!list.includes(h)) list.push(h); });
    return {
      on: true,
      fl: true,
      ft: true,
      pos: 'bottom-right',
      title: 'CodeLove Community',
      sub: 'All free 3D assets, AI tools, video utilities & games',
      s: list.map(defaultItem),
    };
  }

  function parseDoc(docData) {
    const def = defaultState();
    if (!docData) return def;
    try {
      const parsed = JSON.parse(docData.b || '{}');
      const rawSites = Array.isArray(parsed.s) ? parsed.s : [];
      const mapped = rawSites.map((it) => {
        const h = String(it.h || '').trim().toLowerCase();
        return {
          h,
          n: String(it.n || '').trim() || h.split('.')[0],
          c: String(it.c || 'Tools').trim(),
          d: String(it.d || '').trim(),
          fl: it.fl !== false,
          ft: it.ft !== false,
          fm: normMode(it.fm, h),
        };
      }).filter((x) => x.h);
      return {
        on: docData.on !== false,
        fl: parsed.fl !== false,
        ft: parsed.ft !== false,
        pos: parsed.pos === 'middle-right' ? 'middle-right' : 'bottom-right',
        title: String(docData.s || def.title).slice(0, 120),
        sub: String(parsed.sub || def.sub).slice(0, 160),
        s: mapped.length ? mapped : def.s,
      };
    } catch {
      return def;
    }
  }

  function serializeState(st) {
    const payload = {
      v: 1,
      fl: !!st.fl,
      ft: !!st.ft,
      pos: st.pos === 'middle-right' ? 'middle-right' : 'bottom-right',
      sub: String(st.sub || '').slice(0, 160),
      s: st.s.map((x) => {
        const o = {
          h: x.h,
          n: String(x.n || x.h).slice(0, 40),
          c: String(x.c || 'Tools').slice(0, 20),
          d: String(x.d || '').slice(0, 75),
          fl: !!x.fl,
          ft: !!x.ft,
        };
        const fm = normMode(x.fm, x.h);
        if (fm !== defaultHostMode(x.h)) o.fm = fm;
        return o;
      }),
    };
    return {
      on: !!st.on,
      s: String(st.title || 'CodeLove Community').slice(0, 200),
      n: 'CodeLove',
      l: 'https://codelove.in',
      at: Date.now(),
      b: JSON.stringify(payload),
    };
  }

  // ---------- Secondary Firebase apps for Login Sites ----------
  const secApps = new Map();
  function getSiteApp(host) {
    const cfg = LOGIN_APPS[host];
    if (!cfg || !window.firebase) return null;
    if (secApps.has(host)) return secApps.get(host);
    const name = 'net_' + host.replace(/[^a-z0-9]/g, '_');
    const existing = firebase.apps.find((a) => a.name === name);
    const app = existing || firebase.initializeApp(cfg, name);
    const auth = app.auth();
    try { const P = firebase.auth.Auth && firebase.auth.Auth.Persistence; if (P) auth.setPersistence(P.LOCAL).catch(() => {}); } catch { /* ignore */ }
    const ctx = { app, auth, db: app.firestore(), cfg };
    secApps.set(host, ctx);
    return ctx;
  }

  function isOwnerSigned(ctx) {
    const u = ctx && ctx.auth && ctx.auth.currentUser;
    return !!(u && String(u.email || '').toLowerCase() === OWNER);
  }

  async function ensureSiteAuth(host, interactive = true) {
    const ctx = getSiteApp(host);
    if (!ctx) throw new Error(`Missing Firebase config for ${host}`);
    if (isOwnerSigned(ctx)) return ctx;
    // Try silent sign-in with Google OAuth token if available
    const tok = CL.gAuth && CL.gAuth.token && CL.gAuth.token();
    if (tok) {
      try {
        const cred = firebase.auth.GoogleAuthProvider.credential(null, tok);
        const res = await ctx.auth.signInWithCredential(cred);
        if (res.user && String(res.user.email || '').toLowerCase() === OWNER) return ctx;
        await ctx.auth.signOut().catch(() => {});
      } catch {
        // Fallback to popup below
      }
    }
    if (!interactive) return ctx;
    const provider = new firebase.auth.GoogleAuthProvider();
    if (OWNER) provider.setCustomParameters({ login_hint: OWNER });
    try {
      const res = await ctx.auth.signInWithPopup(provider);
      if (OWNER && String(res.user?.email || '').toLowerCase() !== OWNER) {
        await ctx.auth.signOut().catch(() => {});
        throw new Error(`Signed in as ${res.user?.email}, which is not ${OWNER}.`);
      }
      return ctx;
    } catch (err) {
      if (err && err.code === 'auth/unauthorized-domain') {
        throw new Error(`${location.hostname} must be added to Authorized Domains in Firebase (${ctx.cfg.projectId} → Authentication → Settings).`);
      }
      throw err;
    }
  }

  // ---------- Cached Data Loaders for Login Sites ----------
  const cache = new Map();
  function cached(key, fn) {
    if (!cache.has(key)) cache.set(key, fn().catch((e) => { cache.delete(key); throw e; }));
    return cache.get(key);
  }

  function loadCoreUsers() {
    return cached('core_users', async () => {
      const db = OWN.db();
      const [uSnap, auSnap] = await Promise.all([
        db.collection('u').get().catch(() => null),
        db.collection('au').get().catch(() => null),
      ]);
      const tracked = [];
      if (uSnap) uSnap.forEach((d) => tracked.push({ id: d.id, ...d.data() }));
      const authDocs = [];
      if (auSnap) auSnap.forEach((d) => authDocs.push({ id: d.id, ...d.data() }));
      return { tracked, authDocs };
    });
  }

  function buildHostPeople(host, core) {
    const sk = siteKey(host);
    const AUTH = CFG.authProjects || {};
    const byEmail = new Map();
    const touch = (em) => {
      const e = String(em || '').toLowerCase().trim();
      if (!e) return null;
      if (!byEmail.has(e)) {
        byEmail.set(e, {
          em: e, nm: '', ph: '', pv: '',
          first: 0, last: 0, lastLogin: 0, createdAt: 0,
          views: 0, visits: 0, sec: 0, lp: '', days: [], sources: {},
        });
      }
      return byEmail.get(e);
    };

    for (const d of core.authDocs) {
      if (AUTH[d.id] !== host) continue;
      for (const u of d.users || []) {
        const p = touch(u.e);
        if (!p) continue;
        if (!p.nm && u.n) p.nm = u.n;
        if (!p.ph && u.ph) p.ph = u.ph;
        if (!p.pv && u.p) p.pv = u.p;
        if (u.c && (!p.createdAt || u.c < p.createdAt)) p.createdAt = u.c;
        if (u.l && u.l > p.lastLogin) p.lastLogin = u.l;
        p.first = p.createdAt || p.first;
        p.last = Math.max(p.last, u.l || 0);
      }
    }

    for (const u of core.tracked) {
      const s = u.s && u.s[sk];
      if (!s) continue;
      const p = touch(u.em || u.id);
      if (!p) continue;
      if (!p.nm && u.nm) p.nm = u.nm;
      if (!p.ph && u.ph) p.ph = u.ph;
      if (!p.pv && u.pv) p.pv = u.pv;
      if (s.f && (!p.first || s.f < p.first)) p.first = s.f;
      if (s.l && s.l > p.last) p.last = s.l;
      if (s.ll && s.ll > p.lastLogin) p.lastLogin = s.ll;
      if (s.ca && (!p.createdAt || s.ca < p.createdAt)) p.createdAt = s.ca;
      p.views += s.v || 0;
      p.visits += s.s || 0;
      p.sec += s.sec || 0;
      if (s.lp) p.lp = s.lp;
      p.days = Object.keys(s.d || {}).sort();
      p.sources = s.r || {};
    }

    const list = [...byEmail.values()].sort((a, b) => (b.last || b.lastLogin || 0) - (a.last || a.lastLogin || 0));
    const byName = new Map();
    const byPath = new Map();
    list.forEach((p) => {
      const nk = normName(p.nm);
      if (nk && !byName.has(nk)) byName.set(nk, p);
      if (p.lp) {
        const m = p.lp.match(/^\/(?:u\/)?([^/?#]+)/);
        if (m && m[1] && !['dashboard', 'login', 'about', 'blog', 'community', 'contact', 'privacy', 'terms', 'templates', 'demo'].includes(m[1].toLowerCase())) {
          byPath.set(m[1].toLowerCase(), p);
        }
      }
    });
    return { list, byEmail, byName, byPath };
  }

  function matchPerson(people, { displayName, username, email }) {
    if (email && people.byEmail.has(email.toLowerCase())) return people.byEmail.get(email.toLowerCase());
    if (username && people.byPath.has(username.toLowerCase())) return people.byPath.get(username.toLowerCase());
    const nk = normName(displayName);
    if (nk && people.byName.has(nk)) return people.byName.get(nk);
    return null;
  }

  function loadLinkInBio() {
    return cached('site_linkinbio.codelove.in', async () => {
      const ctx = getSiteApp('linkinbio.codelove.in');
      const [uSnap, aSnap] = await Promise.all([
        ctx.db.collection('users').get(),
        ctx.db.collection('analytics').get(),
      ]);
      const analytics = {};
      aSnap.forEach((d) => { analytics[d.id.toLowerCase()] = d.data() || {}; });
      const users = [];
      uSnap.forEach((d) => {
        const x = d.data() || {};
        const p = x.profile || {};
        const uname = String(p.username || '').trim().toLowerCase();
        const an = uname ? (analytics[uname] || {}) : {};
        const links = Array.isArray(x.links) ? x.links : [];
        const socials = x.socials || {};
        const socialCount = Object.values(socials).filter(Boolean).length;
        const settings = x.settings || {};
        users.push({
          uid: d.id,
          username: uname,
          displayName: String(p.displayName || '').trim(),
          avatar: String(p.avatar || ''),
          bio: String(p.bio || ''),
          location: String(p.location || ''),
          website: String(p.website || ''),
          mobileLayout: p.mobileLayout || 'stack',
          desktopLayout: p.desktopLayout || 'split',
          fontFamily: p.fontFamily || '',
          customBg: p.customBg || '',
          customTheme: p.customTheme || null,
          themeId: String(x.themeId || ''),
          floaterOn: settings.showCodeLoveFloater !== false,
          settings,
          links,
          linkCount: links.filter((l) => l && l.type !== 'header').length,
          socials,
          socialCount,
          views: Number(an.views) || 0,
          clicks: Number(an.clicks) || 0,
          dailyViews: an.dailyViews || {},
          dailyClicks: an.dailyClicks || {},
          linkClicks: an.linkClicks || {},
          updatedAt: isoMs(x.updatedAt),
        });
      });
      return { users, analytics };
    });
  }

  function loadMinisites() {
    return cached('site_minisites.codelove.in', async () => {
      const ctx = getSiteApp('minisites.codelove.in');
      const [uSnap, aSnap] = await Promise.all([
        ctx.db.collection('users').get(),
        ctx.db.collection('analytics').get(),
      ]);
      const analytics = {};
      aSnap.forEach((d) => { analytics[d.id.toLowerCase()] = d.data() || {}; });
      const users = [];
      uSnap.forEach((d) => {
        const x = d.data() || {};
        const p = x.profile || {};
        const uname = String(p.username || '').trim().toLowerCase();
        const an = uname ? (analytics[uname] || {}) : {};
        const links = Array.isArray(x.links) ? x.links : [];
        const sections = Array.isArray(x.sections) ? x.sections : [];
        const socials = x.socials || {};
        const socialCount = Object.values(socials).filter(Boolean).length;
        const settings = x.settings || {};
        users.push({
          uid: d.id,
          username: uname,
          displayName: String(p.displayName || '').trim(),
          avatar: String(p.avatar || ''),
          bio: String(p.bio || ''),
          location: String(p.location || ''),
          website: String(p.website || ''),
          themeId: String(x.themeId || 'corporate'),
          floaterOn: settings.showCodeLoveFloater !== false,
          settings,
          links,
          linkCount: links.filter((l) => l && l.type !== 'header').length,
          sections,
          sectionCount: sections.filter((s) => s && s.enabled !== false).length,
          socials,
          socialCount,
          views: Number(an.views) || 0,
          clicks: Number(an.clicks) || 0,
          linkClicks: an.linkClicks || {},
          updatedAt: isoMs(x.updatedAt),
        });
      });
      return { users, analytics };
    });
  }

  function loadUtubeFlow() {
    return cached('site_utubeflow.codelove.in', async () => {
      const ctx = getSiteApp('utubeflow.codelove.in');
      const [chSnap, memSnap] = await Promise.all([
        ctx.db.collection('channels').get().catch(() => null),
        ctx.db.collection('members').get().catch(() => null),
      ]);
      const channels = new Map();
      if (chSnap) chSnap.forEach((d) => channels.set(d.id, d.data() || {}));
      const members = new Map();
      if (memSnap) memSnap.forEach((d) => members.set(d.id, d.data() || {}));

      let users = [];
      let items = [];
      let adminLoaded = false;
      let adminError = '';
      if (isOwnerSigned(ctx)) {
        try {
          const [uSnap, iSnap] = await Promise.all([
            ctx.db.collection('users').get(),
            ctx.db.collectionGroup('items').get(),
          ]);
          uSnap.forEach((d) => users.push({ uid: d.id, ...(d.data() || {}) }));
          iSnap.forEach((d) => {
            const uid = d.ref.parent && d.ref.parent.parent ? d.ref.parent.parent.id : '';
            items.push({ id: d.id, uid, ...(d.data() || {}) });
          });
          adminLoaded = true;
        } catch (e) {
          adminError = e.message;
        }
      }
      return { channels, members, users, items, adminLoaded, adminError };
    });
  }

  function loadWebly() {
    return cached('site_webly.codelove.in', async () => {
      const db = OWN.db();
      const [wSnap, dirSnap] = await Promise.all([
        db.collection('wsites').get().catch((e) => ({ error: e.message })),
        db.collection('directory').get().catch(() => null),
      ]);
      const wsites = [];
      let wError = '';
      if (wSnap && wSnap.error) wError = wSnap.error;
      else if (wSnap && wSnap.forEach) wSnap.forEach((d) => wsites.push({ id: d.id, ...(d.data() || {}) }));
      const dir = [];
      if (dirSnap && dirSnap.forEach) dirSnap.forEach((d) => dir.push({ id: d.id, ...(d.data() || {}) }));
      return { wsites, dir, wError };
    });
  }

  function siteBadge(host, mode) {
    const lbl = mode === 'user' ? 'User decides' : mode === 'off' ? 'Force OFF' : 'Always ON';
    const cls = mode === 'user' ? 'on' : mode === 'off' ? 'warn' : '';
    return `<span class="status ${cls}" title="Floater setting on ${esc(host)}">${lbl}</span>`;
  }

  function personHtml(name, sub, photo, href) {
    const av = photo
      ? `<img class="fav" src="${esc(photo)}" alt="" referrerpolicy="no-referrer" loading="lazy">`
      : `<span class="fav fav-x">${esc((name || sub || '?').charAt(0).toUpperCase())}</span>`;
    return `<span class="u-person"><span class="acct-av-sm">${av}</span><span class="u-txt"><b>${href ? `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(name || 'Untitled')}</a>` : esc(name || 'Untitled')}</b><span class="note">${esc(sub || '–')}</span></span></span>`;
  }

  function trackedTableCard(host, peopleList) {
    const card = el('section', 'card', `<div class="card-head"><h2>Signed-in accounts &amp; tracker sessions · ${esc(siteName(host))}</h2><span class="note">${num(peopleList.length)} accounts (Firebase Auth + t.js live visits)</span></div><div class="tbl"></div>`);
    table($('.tbl', card), [
      { key: 'em', label: 'Person', html: (p) => personHtml(p.nm || p.em, `${p.em}${p.pv ? ' · ' + p.pv : ''}`, p.ph) },
      { key: 'last', label: 'Last seen', num: true, html: (p) => `<span title="${esc(when(p.last || p.lastLogin))}">${esc(ago(p.last || p.lastLogin))}</span>` },
      { key: 'lastLogin', label: 'Last login', num: true, html: (p) => (p.lastLogin ? `<span title="${esc(when(p.lastLogin))}">${esc(ago(p.lastLogin))}</span>` : '<span class="muted">–</span>') },
      { key: 'visits', label: 'Visits', num: true, fmt: num },
      { key: 'views', label: 'Views', num: true, fmt: num, bar: true },
      { key: 'sec', label: 'Time', num: true, fmt: dur },
      { key: 'lp', label: 'Last page', cls: 'path', html: (p) => (p.lp ? `<a href="https://${esc(host)}${esc(p.lp)}" target="_blank" rel="noopener">${esc(p.lp)}</a>` : '<span class="muted">–</span>') },
    ], peopleList, {
      sort: 'last',
      search: 'Search name, email or page',
      pageSize: 25,
      rowKey: (p) => p.em,
      expand: (p) => {
        const srcs = Object.entries(p.sources || {}).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${esc(decodeURIComponent(k))} (${num(v)})`).join(', ');
        return `<div class="idx-detail"><dl class="facts">
          <div><dt>Email</dt><dd>${esc(p.em)}</dd></div>
          <div><dt>Provider</dt><dd>${esc(p.pv || '–')}</dd></div>
          <div><dt>Joined / First seen</dt><dd>${esc(when(p.createdAt || p.first))}</dd></div>
          <div><dt>Active days</dt><dd>${num((p.days || []).length)}</dd></div>
          <div><dt>Traffic sources</dt><dd>${srcs || '–'}</dd></div>
        </dl></div>`;
      },
    });
    return card;
  }

  // ---------- Login Sites Explorer (#/network/sites) ----------
  async function routeSites({ R, alive, site }) {
    loading('Loading login websites & user activity…');
    const db = OWN.db();
    let netDoc = null;
    try { const s = await db.collection('mt').doc(DOC_ID).get(); if (s.exists) netDoc = s.data(); } catch { /* default */ }
    const netCfg = parseDoc(netDoc);
    const modeOf = (h) => {
      const it = netCfg.s.find((x) => x.h === h);
      return normMode(it && it.fm, h);
    };

    const [core, siteStats] = await Promise.all([
      loadCoreUsers(),
      OWN.lib.load(R).catch(() => []),
    ]);
    if (!alive()) return;

    const appEl = $('#app');
    const picked = LOGIN_SITES.includes(site) ? site : null;

    const siteChips = [
      `<a href="${CL.link({ src: 'net', tab: 'sites' })}" class="chip" aria-pressed="${!picked}">All login sites<span class="chip-n">${LOGIN_SITES.length}</span></a>`,
      ...LOGIN_SITES.map((h) => `<a href="${CL.link({ src: 'net', tab: 'sites', site: h })}" class="chip" aria-pressed="${picked === h}">${favicon(h)}${esc(siteName(h))}</a>`),
    ].join('');

    const navBar = `<div class="chips" style="margin-bottom:16px">${siteChips}</div>`;

    if (!picked) {
      const [libData, miniData, utubeData, weblyData] = await Promise.all([
        loadLinkInBio().catch(() => ({ users: [], analytics: {} })),
        loadMinisites().catch(() => ({ users: [], analytics: {} })),
        loadUtubeFlow().catch(() => ({ channels: new Map(), members: new Map(), users: [], items: [] })),
        loadWebly().catch(() => ({ wsites: [], dir: [] })),
      ]);
      if (!alive()) return;

      const peopleByHost = Object.fromEntries(LOGIN_SITES.map((h) => [h, buildHostPeople(h, core)]));
      const statsByHost = Object.fromEntries(siteStats.map((s) => [s.host, s]));

      const cards = [
        {
          h: 'linkinbio.codelove.in',
          created: `${num(libData.users.filter((u) => u.username).length)} bio pages (${num(libData.users.length)} accounts)`,
          visits: libData.users.reduce((a, u) => a + u.views, 0),
          extra: `${num(libData.users.reduce((a, u) => a + u.clicks, 0))} link clicks · theme & floater editor`,
        },
        {
          h: 'minisites.codelove.in',
          created: `${num(miniData.users.filter((u) => u.username).length)} mini sites (${num(miniData.users.length)} accounts)`,
          visits: miniData.users.reduce((a, u) => a + u.views, 0),
          extra: `${num(miniData.users.reduce((a, u) => a + u.sectionCount, 0))} active sections · template & floater editor`,
        },
        {
          h: 'utubeflow.codelove.in',
          created: `${num(utubeData.channels.size)} channels · ${num(utubeData.members.size)} creators`,
          visits: (statsByHost['utubeflow.codelove.in']?.cur.v) || 0,
          extra: `${num(peopleByHost['utubeflow.codelove.in'].list.length)} signed-in accounts tracked`,
        },
        {
          h: 'webly.codelove.in',
          created: `${num(weblyData.wsites.length)} tracked sites · ${num(weblyData.dir.length)} directory`,
          visits: (statsByHost['webly.codelove.in']?.cur.v) || 0,
          extra: `${num(peopleByHost['webly.codelove.in'].list.length)} signed-in accounts tracked`,
        },
      ];

      paint(pageHead(EYEBROW, 'Login Websites & Activity', 'Inspect everyone who logged in, what they created, URL visits, themes & floater controls')
        + navBar
        + `<div class="site-grid">${cards.map((c) => {
          const ppl = peopleByHost[c.h].list;
          const tr = statsByHost[c.h]?.cur || { u: 0, v: 0 };
          return `<a class="site-card" href="${CL.link({ src: 'net', tab: 'sites', site: c.h })}">
            <div class="site-card-head">${favicon(c.h)}<div style="min-width:0;flex:1"><b>${esc(siteName(c.h))}</b><span class="note block">${esc(c.h)}</span></div>${siteBadge(c.h, modeOf(c.h))}</div>
            <div class="mini-stats">
              <div class="stat"><span class="stat-label">Logins</span><span class="stat-value">${num(ppl.length)}</span></div>
              <div class="stat"><span class="stat-label">URL / Site views</span><span class="stat-value">${num(c.visits || tr.v)}</span></div>
              <div class="stat"><span class="stat-label">Visitors (${R.days}d)</span><span class="stat-value">${num(tr.u)}</span></div>
            </div>
            <p class="note" style="margin:6px 0 0"><b>Created:</b> ${esc(c.created)}</p>
            <p class="note" style="margin:2px 0 0">${esc(c.extra)}</p>
          </a>`;
        }).join('')}</div>`);

      // Combined login activity table across all login websites
      const allRows = [];
      for (const h of LOGIN_SITES) {
        for (const p of peopleByHost[h].list) {
          allRows.push({ ...p, host: h, siteName: siteName(h), key: `${h}|${p.em}` });
        }
      }
      const actCard = el('section', 'card', '<div class="card-head"><h2>All signed-in activity across login websites</h2><span class="note">Click a site name to inspect &amp; edit pages</span></div><div class="tbl"></div>');
      appEl.append(actCard);
      table($('.tbl', actCard), [
        { key: 'em', label: 'Person', html: (r) => personHtml(r.nm || r.em, r.em, r.ph) },
        { key: 'siteName', label: 'Website', html: (r) => `<span class="site-cell">${favicon(r.host)}<a href="${CL.link({ src: 'net', tab: 'sites', site: r.host })}">${esc(r.siteName)}</a></span>` },
        { key: 'last', label: 'Last seen', num: true, html: (r) => `<span title="${esc(when(r.last || r.lastLogin))}">${esc(ago(r.last || r.lastLogin))}</span>` },
        { key: 'visits', label: 'Visits', num: true, fmt: num },
        { key: 'views', label: 'Views', num: true, fmt: num, bar: true },
        { key: 'sec', label: 'Time', num: true, fmt: dur },
        { key: 'lp', label: 'Last page', cls: 'path', html: (r) => (r.lp ? `<a href="https://${esc(r.host)}${esc(r.lp)}" target="_blank" rel="noopener">${esc(r.lp)}</a>` : '<span class="muted">–</span>') },
      ], allRows, { sort: 'last', search: 'Search person, email or site', pageSize: 30 });
      return;
    }

    // ---------- Specific Login Website Drilldowns ----------
    const hostPeople = buildHostPeople(picked, core);

    if (picked === 'linkinbio.codelove.in' || picked === 'minisites.codelove.in') {
      const isBio = picked === 'linkinbio.codelove.in';
      const data = isBio ? await loadLinkInBio() : await loadMinisites();
      if (!alive()) return;
      const themes = isBio ? LINKINBIO_THEMES : MINISITES_THEMES;
      const themeMap = Object.fromEntries(themes);
      const ctx = getSiteApp(picked);
      const canEdit = () => isOwnerSigned(ctx);

      const rows = data.users.map((u) => {
        const matched = matchPerson(hostPeople, { displayName: u.displayName, username: u.username });
        const customFlag = u.customTheme?.enabled ? 'Custom Theme' : u.customBg ? 'Custom BG' : '';
        return {
          ...u,
          matched,
          email: matched ? matched.em : '',
          customFlag,
          themeName: themeMap[u.themeId] || u.themeId || (isBio ? 'Random' : 'Corporate'),
          searchText: `${u.displayName} ${u.username} ${u.themeId} ${matched ? matched.em : ''}`,
          url: u.username ? (isBio ? `https://linkinbio.codelove.in/u/${encodeURIComponent(u.username)}` : `https://minisites.codelove.in/${encodeURIComponent(u.username)}`) : '',
          sortTime: Math.max(u.updatedAt || 0, matched ? matched.last || 0 : 0),
        };
      });

      const published = rows.filter((r) => r.username).length;
      const totalViews = rows.reduce((a, r) => a + r.views, 0);
      const totalClicks = rows.reduce((a, r) => a + r.clicks, 0);
      const floaterOnCount = rows.filter((r) => r.floaterOn).length;
      const currentMode = modeOf(picked);

      paint(pageHead(EYEBROW, `${siteName(picked)} · Full Details`, `Everyone who signed in, pages created, URL visits, live theme editor & CodeLove floater control`)
        + navBar
        + `<section class="card" style="padding:14px 18px">
            <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px">
              <div style="display:flex;align-items:center;gap:10px;min-width:0">
                ${favicon(picked)}
                <div>
                  <b id="admEditTitle">${canEdit() ? 'Admin Edit Connected ✓' : 'Admin Edit Ready on Click'}</b>
                  <span class="note block" id="admEditNote">${canEdit() ? `Signed in to ${ctx.cfg.projectId} as ${OWNER} — theme &amp; floater changes save live.` : `Changing a theme or floater connects your ${OWNER} account to ${ctx.cfg.projectId}.`}</span>
                </div>
              </div>
              <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px">
                <label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--muted)">
                  <span>Site Floater:</span>
                  <select id="siteFmSel" class="net-mini-inp">
                    <option value="user" ${currentMode === 'user' ? 'selected' : ''}>User Decides</option>
                    <option value="on" ${currentMode === 'on' ? 'selected' : ''}>Always ON</option>
                    <option value="off" ${currentMode === 'off' ? 'selected' : ''}>Force OFF</option>
                  </select>
                </label>
                ${canEdit() ? '' : `<button type="button" class="btn sm primary" id="admConnectBtn">Connect Admin Edit</button>`}
              </div>
            </div>
          </section>
          <div class="stat-grid">
            <div class="stat"><span class="stat-label">Created Accounts</span><span class="stat-value">${num(rows.length)}</span><span class="stat-sub">${num(published)} published URLs</span></div>
            <div class="stat"><span class="stat-label">Total URL Visits</span><span class="stat-value">${num(totalViews)}</span><span class="stat-sub">all-time page views</span></div>
            <div class="stat"><span class="stat-label">Total Link Clicks</span><span class="stat-value">${num(totalClicks)}</span><span class="stat-sub">${totalViews ? Math.round((totalClicks / totalViews) * 100) + '% CTR' : '–'}</span></div>
            <div class="stat"><span class="stat-label">Floater ON / OFF</span><span class="stat-value">${num(floaterOnCount)} / ${num(rows.length - floaterOnCount)}</span><span class="stat-sub">per-user setting</span></div>
            <div class="stat"><span class="stat-label">Tracked Logins</span><span class="stat-value">${num(hostPeople.list.length)}</span><span class="stat-sub">Firebase Auth + t.js</span></div>
          </div>`);

      const saveHostMode = async (newMode) => {
        const idx = netCfg.s.findIndex((x) => x.h === picked);
        if (idx >= 0) netCfg.s[idx].fm = newMode;
        const doc = serializeState(netCfg);
        await db.collection('mt').doc(DOC_ID).set(doc);
      };

      $('#siteFmSel').onchange = async (e) => {
        const val = e.target.value;
        try {
          await saveHostMode(val);
          $('#admEditNote').textContent = `Site Floater mode updated live to "${val === 'user' ? 'User Decides' : val === 'on' ? 'Always ON' : 'Force OFF'}" ✓`;
        } catch (err) {
          alert(`Failed to update site floater mode: ${err.message}`);
        }
      };

      const connectBtn = $('#admConnectBtn');
      if (connectBtn) {
        connectBtn.onclick = async () => {
          connectBtn.disabled = true;
          connectBtn.textContent = 'Connecting…';
          try {
            await ensureSiteAuth(picked, true);
            $('#admEditTitle').textContent = 'Admin Edit Connected ✓';
            $('#admEditNote').textContent = `Signed in to ${ctx.cfg.projectId} as ${OWNER} — theme & floater changes save live.`;
            connectBtn.remove();
          } catch (err) {
            connectBtn.disabled = false;
            connectBtn.textContent = 'Connect Admin Edit';
            alert(err.message);
          }
        };
      }

      const pagesCard = el('section', 'card', `<div class="card-head"><h2>${isBio ? 'Link in Bio Pages' : 'MiniSites Pages'} (${num(rows.length)})</h2><span class="note">Click any row to inspect links, sections &amp; activity · change theme or floater live</span></div><div class="tbl"></div>`);
      appEl.append(pagesCard);

      const cols = [
        {
          key: 'displayName',
          label: 'Creator & URL',
          html: (r) => {
            const sub = [r.username ? (isBio ? `/u/${r.username}` : `/${r.username}`) : 'No username yet', r.email].filter(Boolean).join(' · ');
            return personHtml(r.displayName || (r.username ? '@' + r.username : r.uid.slice(0, 8)), sub, r.avatar, r.url);
          },
        },
        {
          key: 'themeId',
          label: isBio ? 'Theme (Live Edit)' : 'Template (Live Edit)',
          html: (r) => {
            const opts = themes.map(([id, nm]) => `<option value="${esc(id)}"${r.themeId === id ? ' selected' : ''}>${esc(nm)}</option>`).join('');
            const missingOpt = r.themeId && !themeMap[r.themeId] ? `<option value="${esc(r.themeId)}" selected>${esc(r.themeId)}</option>` : '';
            return `<div style="display:flex;align-items:center;gap:6px">
              <select class="net-mini-inp adm-theme-sel" data-uid="${esc(r.uid)}" aria-label="Theme for ${esc(r.username || r.uid)}">${missingOpt}${opts}</select>
              ${isBio ? `<button type="button" class="btn sm adm-rand-theme" data-uid="${esc(r.uid)}" title="Apply random theme">🎲</button>` : ''}
              ${r.customFlag ? `<span class="pill" title="User enabled ${esc(r.customFlag)}">${esc(r.customFlag)}</span>` : ''}
            </div>`;
          },
        },
        {
          key: 'floaterOn',
          label: 'Floater',
          num: true,
          html: (r) => `<button type="button" class="btn sm adm-fl-tog ${r.floaterOn ? 'primary' : ''}" data-uid="${esc(r.uid)}" data-on="${r.floaterOn ? '1' : '0'}">${r.floaterOn ? 'ON' : 'OFF'}</button>`,
        },
        { key: 'views', label: 'URL Visits', num: true, fmt: num, bar: true },
        { key: 'clicks', label: 'Clicks', num: true, fmt: num },
        { key: 'linkCount', label: isBio ? 'Links' : 'Links / Sec', num: true, html: (r) => (isBio ? `${num(r.linkCount)} <span class="muted">(${num(r.socialCount)} soc)</span>` : `${num(r.linkCount)} / ${num(r.sectionCount)}`) },
        { key: 'sortTime', label: 'Updated / Seen', num: true, html: (r) => `<span title="${esc(when(r.sortTime))}">${esc(ago(r.sortTime))}</span>` },
      ];

      table($('.tbl', pagesCard), cols, rows, {
        sort: 'views',
        search: 'Search name, @username, email or theme',
        pageSize: 50,
        rowKey: (r) => r.uid,
        expand: (r) => {
          const linkRows = r.links.filter((l) => l && l.type !== 'header').map((l) => {
            const c = Number((r.linkClicks && r.linkClicks[l.id]) || 0);
            return `<li><a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.title || l.url)}</a> <span class="muted">(${num(c)} clicks)</span></li>`;
          }).join('');
          const secRows = !isBio && r.sections.length
            ? `<div class="sub-h">Sections (${r.sections.length})</div><ul class="ix-list">${r.sections.map((s) => `<li><b>${esc(s.title || s.type)}</b> <span class="pill">${esc(s.type)}</span> <span class="muted">${s.enabled === false ? 'hidden' : 'visible'}</span></li>`).join('')}</ul>`
            : '';
          const socList = Object.entries(r.socials || {}).filter(([, v]) => v).map(([k, v]) => `<a href="${esc(v)}" target="_blank" rel="noopener" class="pill">${esc(k)}</a>`).join(' ');
          const dailyStr = Object.entries(r.dailyViews || {}).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 7).map(([d, n]) => `${d}: ${num(n)}`).join(' · ');
          const m = r.matched;
          return `<div class="idx-detail">
            <dl class="facts">
              <div><dt>Public URL</dt><dd>${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.url)}</a>` : 'Not claimed'}</dd></div>
              <div><dt>User ID</dt><dd><code>${esc(r.uid)}</code></dd></div>
              <div><dt>Bio</dt><dd>${esc(r.bio || '–')}</dd></div>
              <div><dt>Location / Website</dt><dd>${esc([r.location, r.website].filter(Boolean).join(' · ') || '–')}</dd></div>
              ${isBio ? `<div><dt>Layouts</dt><dd>Mobile: <b>${esc(r.mobileLayout)}</b> · Desktop: <b>${esc(r.desktopLayout)}</b></dd></div>` : ''}
              <div><dt>Matched Account / Tracker</dt><dd>${m ? `${esc(m.em)} · ${num(m.visits)} visits · ${dur(m.sec)} · last seen ${esc(ago(m.last))}` : 'No direct email match (see table below)'}</dd></div>
              ${dailyStr ? `<div><dt>Recent Daily Views</dt><dd>${esc(dailyStr)}</dd></div>` : ''}
            </dl>
            ${socList ? `<div class="sub-h">Socials</div><div style="display:flex;flex-wrap:wrap;gap:6px">${socList}</div>` : ''}
            ${secRows}
            <div class="sub-h">Links (${r.linkCount})</div>
            ${linkRows ? `<ul class="ix-list">${linkRows}</ul>` : '<p class="note" style="margin:0">No links added yet.</p>'}
          </div>`;
        },
      });

      const tblEl = $('.tbl', pagesCard);
      const saveUserPatch = async (uid, patch, rowObj, onDone) => {
        try {
          await ensureSiteAuth(picked, true);
          await ctx.db.collection('users').doc(uid).update({ ...patch, updatedAt: new Date().toISOString() });
          cache.delete('site_' + picked);
          if (onDone) onDone();
          const noteEl = $('#admEditNote');
          if (noteEl) noteEl.textContent = `Saved changes for ${rowObj.username ? '@' + rowObj.username : uid} ✓`;
          const btn = $('#admConnectBtn');
          if (btn) btn.remove();
          const title = $('#admEditTitle');
          if (title) title.textContent = 'Admin Edit Connected ✓';
        } catch (err) {
          alert(`Couldn't save: ${err.message}`);
        }
      };

      tblEl.addEventListener('change', async (e) => {
        const sel = e.target.closest('.adm-theme-sel');
        if (!sel) return;
        const uid = sel.dataset.uid;
        const rowObj = rows.find((x) => x.uid === uid);
        if (!rowObj) return;
        const nextTheme = sel.value;
        sel.disabled = true;
        const patch = { themeId: nextTheme };
        if (isBio && rowObj.customTheme?.enabled) patch['profile.customTheme.enabled'] = false;
        if (isBio && rowObj.customBg) patch['profile.customBg'] = '';
        await saveUserPatch(uid, patch, rowObj, () => {
          rowObj.themeId = nextTheme;
          rowObj.customFlag = '';
        });
        sel.disabled = false;
      });

      tblEl.addEventListener('click', async (e) => {
        const rndBtn = e.target.closest('.adm-rand-theme');
        if (rndBtn) {
          e.stopPropagation();
          const uid = rndBtn.dataset.uid;
          const rowObj = rows.find((x) => x.uid === uid);
          if (!rowObj) return;
          const pool = LINKINBIO_THEMES.filter(([id]) => id !== rowObj.themeId);
          const pick = pool[Math.floor(Math.random() * pool.length)][0];
          const sel = tblEl.querySelector(`.adm-theme-sel[data-uid="${CSS.escape(uid)}"]`);
          rndBtn.disabled = true;
          const patch = { themeId: pick };
          if (rowObj.customTheme?.enabled) patch['profile.customTheme.enabled'] = false;
          if (rowObj.customBg) patch['profile.customBg'] = '';
          await saveUserPatch(uid, patch, rowObj, () => {
            rowObj.themeId = pick;
            if (sel) sel.value = pick;
          });
          rndBtn.disabled = false;
          return;
        }
        const flBtn = e.target.closest('.adm-fl-tog');
        if (flBtn) {
          e.stopPropagation();
          const uid = flBtn.dataset.uid;
          const rowObj = rows.find((x) => x.uid === uid);
          if (!rowObj) return;
          const nextOn = flBtn.dataset.on !== '1';
          flBtn.disabled = true;
          await saveUserPatch(uid, { 'settings.showCodeLoveFloater': nextOn }, rowObj, () => {
            rowObj.floaterOn = nextOn;
            flBtn.dataset.on = nextOn ? '1' : '0';
            flBtn.textContent = nextOn ? 'ON' : 'OFF';
            flBtn.classList.toggle('primary', nextOn);
          });
          flBtn.disabled = false;
        }
      });

      appEl.append(trackedTableCard(picked, hostPeople.list));
      return;
    }

    if (picked === 'utubeflow.codelove.in') {
      const uData = await loadUtubeFlow();
      if (!alive()) return;
      const ctx = getSiteApp(picked);
      const itemsByUid = new Map();
      uData.items.forEach((it) => {
        if (!itemsByUid.has(it.uid)) itemsByUid.set(it.uid, []);
        itemsByUid.get(it.uid).push(it);
      });

      const byUid = new Map();
      for (const u of uData.users) byUid.set(u.uid, { ...u, ch: u.channel || uData.channels.get(u.uid) || null });
      for (const [uid, ch] of uData.channels) {
        if (!byUid.has(uid)) byUid.set(uid, { uid, email: '', name: ch.title || uid, photo: ch.thumbnail || '', ch });
      }
      const rows = [...byUid.values()].map((u) => {
        const list = itemsByUid.get(u.uid) || [];
        const matched = matchPerson(hostPeople, { email: u.email, displayName: u.name });
        return {
          ...u,
          matched,
          totalItems: list.length,
          uploaded: list.filter((i) => i.status === 'uploaded').length,
          scheduled: list.filter((i) => i.status === 'scheduled').length,
          queued: list.filter((i) => i.status === 'queued').length,
          items: list,
          subs: Number(u.ch?.subscribers) || 0,
          autopilot: !!(u.settings?.autopilot && (u.settings.autopilot.scriptId || u.settings.autopilot.folderId)),
          lastAt: Math.max(isoMs(u.lastLogin) || isoMs(u.updatedAt), matched ? matched.last || 0 : 0),
        };
      });

      paint(pageHead(EYEBROW, 'UTubeFlow · Full Details', 'Creators, connected YouTube channels, queued/scheduled videos, autopilot & login activity')
        + navBar
        + `<section class="card" style="padding:14px 18px">
            <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px">
              <div style="display:flex;align-items:center;gap:10px">
                ${favicon(picked)}
                <div>
                  <b>${uData.adminLoaded ? 'UTubeFlow Private Data Connected ✓' : 'Public Channels + Tracker Loaded'}</b>
                  <span class="note block">${uData.adminError ? esc(uData.adminError) : uData.adminLoaded ? `Loaded ${num(uData.users.length)} creator profiles and ${num(uData.items.length)} video items.` : `Connect ${OWNER} to load every user's private scheduled/queued videos and autopilot config.`}</span>
                </div>
              </div>
              ${uData.adminLoaded ? '' : `<button type="button" class="btn sm primary" id="utubeConnectBtn">Load Full Video Activity</button>`}
            </div>
          </section>
          <div class="stat-grid">
            <div class="stat"><span class="stat-label">Tracked Sign-ins</span><span class="stat-value">${num(hostPeople.list.length)}</span><span class="stat-sub">${num(uData.members.size)} joined members</span></div>
            <div class="stat"><span class="stat-label">YouTube Channels</span><span class="stat-value">${num(uData.channels.size)}</span><span class="stat-sub">connected channels</span></div>
            <div class="stat"><span class="stat-label">Videos / Shorts</span><span class="stat-value">${uData.adminLoaded ? num(uData.items.length) : '–'}</span><span class="stat-sub">${uData.adminLoaded ? 'across all creators' : 'connect admin to load'}</span></div>
            <div class="stat"><span class="stat-label">Autopilot Active</span><span class="stat-value">${uData.adminLoaded ? num(rows.filter((r) => r.autopilot).length) : '–'}</span><span class="stat-sub">automated channels</span></div>
          </div>`);

      const ub = $('#utubeConnectBtn');
      if (ub) {
        ub.onclick = async () => {
          ub.disabled = true; ub.textContent = 'Connecting…';
          try {
            await ensureSiteAuth(picked, true);
            cache.delete('site_' + picked);
            routeSites({ R, alive, site: picked });
          } catch (err) {
            ub.disabled = false; ub.textContent = 'Load Full Video Activity';
            alert(err.message);
          }
        };
      }

      const cCard = el('section', 'card', `<div class="card-head"><h2>Creators &amp; Channels (${num(rows.length)})</h2><span class="note">Click any creator to inspect their videos &amp; tracker activity</span></div><div class="tbl"></div>`);
      appEl.append(cCard);
      table($('.tbl', cCard), [
        { key: 'name', label: 'Creator / Channel', html: (r) => personHtml(r.ch?.title || r.name || r.email, [r.ch?.handle, r.email].filter(Boolean).join(' · '), r.ch?.thumbnail || r.photo) },
        { key: 'subs', label: 'Subscribers', num: true, fmt: num, bar: true },
        { key: 'totalItems', label: 'Videos', num: true, html: (r) => (uData.adminLoaded ? `${num(r.totalItems)} <span class="muted">(${num(r.uploaded)} up · ${num(r.scheduled)} sch)</span>` : '<span class="muted">–</span>') },
        { key: 'autopilot', label: 'Autopilot', html: (r) => (uData.adminLoaded ? (r.autopilot ? '<span class="pill good">ON</span>' : '<span class="muted">Off</span>') : '<span class="muted">–</span>') },
        { key: 'lastAt', label: 'Last activity', num: true, html: (r) => `<span title="${esc(when(r.lastAt))}">${esc(ago(r.lastAt))}</span>` },
      ], rows, {
        sort: 'subs',
        search: 'Search creator, channel or email',
        pageSize: 30,
        rowKey: (r) => r.uid,
        expand: (r) => {
          const vList = r.items.slice(0, 15).map((i) => `<li><b>${esc(i.title || 'Untitled')}</b> <span class="pill">${esc(i.kind || 'video')}</span> <span class="pill">${esc(i.status || '–')}</span></li>`).join('');
          const m = r.matched;
          return `<div class="idx-detail">
            <dl class="facts">
              <div><dt>Email</dt><dd>${esc(r.email || (m && m.em) || '–')}</dd></div>
              <div><dt>Channel ID</dt><dd><code>${esc((r.ch && r.ch.id) || '–')}</code></dd></div>
              <div><dt>Tracker Activity</dt><dd>${m ? `${num(m.visits)} visits · ${num(m.views)} views · ${dur(m.sec)} · last page ${esc(m.lp || '/')}` : '–'}</dd></div>
            </dl>
            ${vList ? `<div class="sub-h">Recent Videos (${r.items.length})</div><ul class="ix-list">${vList}</ul>` : ''}
          </div>`;
        },
      });

      appEl.append(trackedTableCard(picked, hostPeople.list));
      return;
    }

    if (picked === 'webly.codelove.in') {
      const wData = await loadWebly();
      if (!alive()) return;
      const sitesByUid = new Map();
      wData.wsites.forEach((s) => {
        if (!sitesByUid.has(s.uid)) sitesByUid.set(s.uid, []);
        sitesByUid.get(s.uid).push(s);
      });

      paint(pageHead(EYEBROW, 'Webly · Full Details', 'Signed-in users, registered analytics sites (wsites) & SEO activity')
        + navBar
        + (wData.wError ? `<div class="banner warn">${icon('alert')}<div>Couldn't read all Webly <code>wsites</code> yet (${esc(wData.wError)}). Deploy updated <code>admin-codelove/firestore.rules</code> so owner can inspect all registered sites.</div></div>` : '')
        + `<div class="stat-grid">
            <div class="stat"><span class="stat-label">Signed-in Users</span><span class="stat-value">${num(hostPeople.list.length)}</span><span class="stat-sub">Firebase Auth + t.js</span></div>
            <div class="stat"><span class="stat-label">Registered Sites</span><span class="stat-value">${num(wData.wsites.length)}</span><span class="stat-sub">in wsites/</span></div>
            <div class="stat"><span class="stat-label">Public Directory</span><span class="stat-value">${num(wData.dir.length)}</span><span class="stat-sub">listed sites</span></div>
          </div>`);

      if (wData.wsites.length) {
        const wCard = el('section', 'card', `<div class="card-head"><h2>Registered Webly Tracked Sites (${num(wData.wsites.length)})</h2></div><div class="tbl"></div>`);
        appEl.append(wCard);
        table($('.tbl', wCard), [
          { key: 'host', label: 'Website', html: (s) => `<span class="site-cell">${favicon(s.host)}<a href="https://${esc(s.host)}" target="_blank" rel="noopener">${esc(s.host)}</a></span>` },
          { key: 'name', label: 'Name', html: (s) => esc(s.name || '–') },
          { key: 'tz', label: 'Timezone', html: (s) => esc(s.tz || 'UTC') },
          { key: 'uid', label: 'Owner UID', html: (s) => `<code>${esc(s.uid || '–')}</code>` },
          { key: 'at', label: 'Added', num: true, html: (s) => esc(ago(s.at)) },
        ], wData.wsites, { sort: 'at', search: 'Search host, name or UID', pageSize: 30 });
      }
      appEl.append(trackedTableCard(picked, hostPeople.list));
    }
  }

  // ---------- Main Network & Floater Route ----------
  async function route({ R, alive, tab, site }) {
    OWN.init();
    const db = OWN.db();
    if (!db) { paint(`<div class="error">${icon('alert')}<div>Firebase config missing.</div></div>`, false); return; }
    const user = await OWN.authReady();
    if (!alive()) return;
    if (!user) return OWN.viewSignIn();
    if (OWNER && String(user.email || '').toLowerCase() !== OWNER) {
      return OWN.viewSignIn(`${user.email} is not allowed. Sign in with ${CFG.ownerEmail}.`);
    }

    if (tab === 'sites') {
      return routeSites({ R, alive, site });
    }

    if (tab === 'embed') {
      paint(pageHead(EYEBROW, 'Embed & Setup', 'Every site with t.js gets the live CodeLove floater and footer sync automatically')
        + `<section class="card"><div class="card-head"><h2>One script powers everything</h2></div>
          <p class="note" style="margin-top:0">Any <code>*.codelove.in</code> site with this single line in <code>&lt;head&gt;</code> or layout gets the right-side floating CodeLove button, Community Sites box, and live Footer toggles automatically with zero rebuilds.</p>
          <div class="code-row"><pre class="code">${esc('<script defer src="https://admin.codelove.in/t.js"></script>')}</pre><button type="button" class="btn sm" id="netCopy">${icon('copy')}Copy</button></div>
          <p class="note" style="margin-top:12px"><b>How footer sync works:</b> Keep your existing footer design (<code>&lt;nav aria-label="CodeLove network"&gt;</code> or heading <code>CodeLove network</code>). When you turn Footer OFF globally or hide a site in Admin, <code>t.js</code> hides/shows it live matching your site's existing footer theme; new websites added here clone your footer link style automatically.</p>
        </section>`);
      $('#netCopy').onclick = () => navigator.clipboard?.writeText('<script defer src="https://admin.codelove.in/t.js"></script>');
      return;
    }

    loading('Loading ecosystem settings…');
    let savedDoc = null;
    try {
      const snap = await db.collection('mt').doc(DOC_ID).get();
      if (snap.exists) savedDoc = snap.data();
    } catch {
      // first run uses defaults cleanly
    }
    if (!alive()) return;

    const st = parseDoc(savedDoc);
    const knownHosts = new Set(st.s.map((x) => x.h));
    const missingFromSaved = SITES.filter((h) => !knownHosts.has(h));
    missingFromSaved.forEach((h) => st.s.push(defaultItem(h)));

    const appEl = $('#app');
    let query = '';
    let saving = false;

    function previewHtml() {
      const flOnCount = st.s.filter((x) => x.fl).length;
      const previewSites = st.s.filter((x) => x.fl).slice(0, 6);
      return `
        <div class="card-head"><h2>Live Floater Preview</h2><span class="status ${st.fl ? 'on' : 'warn'}">${st.fl ? `Active (${flOnCount} boxes)` : 'Hidden globally'}</span></div>
        <div class="net-prev-box">
          <div class="net-prev-head">
            <img src="img/codelove.png" alt="CodeLove" class="net-cl-img">
            <div><b>${esc(st.title)}</b><span>${esc(st.sub)}</span></div>
            <span class="net-prev-cnt">${flOnCount}</span>
          </div>
          <div class="net-prev-grid">
            ${previewSites.length ? previewSites.map((s) => `<div class="net-prev-tile">${favicon(s.h)}<div><b>${esc(s.n)}</b><span>${esc(s.c)}</span></div></div>`).join('') : '<p class="note">All sites are turned OFF in Floater.</p>'}
          </div>
        </div>`;
    }

    function syncInPlace(statusMsg) {
      const flOnCount = st.s.filter((x) => x.fl).length;
      const ftOnCount = st.s.filter((x) => x.ft).length;
      const byteLen = serializeState(st).b.length;
      const flInfo = $('#netFlInfo', appEl);
      if (flInfo) flInfo.textContent = `Shows CodeLove logo button on right side; clicking opens ${flOnCount} website boxes.`;
      const ftInfo = $('#netFtInfo', appEl);
      if (ftInfo) ftInfo.textContent = `Master toggle & per-site filter for footer CodeLove network (${ftOnCount} links active).`;
      const flLbl = $('#netFlLbl', appEl);
      if (flLbl) flLbl.textContent = st.fl ? 'ON' : 'OFF';
      const ftLbl = $('#netFtLbl', appEl);
      if (ftLbl) ftLbl.textContent = st.ft ? 'ON' : 'OFF';
      const stEl = $('#netStatus', appEl);
      if (stEl) stEl.textContent = statusMsg || `${savedDoc ? 'Synced with live sites' : 'Not published yet'} (${byteLen}/5000 B)`;
      const prevEl = $('#netPrevCard', appEl);
      if (prevEl) prevEl.innerHTML = previewHtml();
      appEl.querySelectorAll('.net-tbl tbody tr').forEach((tr) => {
        const item = st.s[Number(tr.dataset.i)];
        if (!item) return;
        const flBtn = $('.net-tog-fl', tr);
        if (flBtn) { flBtn.textContent = item.fl ? 'ON' : 'OFF'; flBtn.classList.toggle('primary', item.fl); }
        const ftBtn = $('.net-tog-ft', tr);
        if (ftBtn) { ftBtn.textContent = item.ft ? 'ON' : 'OFF'; ftBtn.classList.toggle('primary', item.ft); }
      });
    }

    function render() {
      const flOnCount = st.s.filter((x) => x.fl).length;
      const ftOnCount = st.s.filter((x) => x.ft).length;
      const byteLen = serializeState(st).b.length;
      const filtered = query
        ? st.s.filter((x) => (x.h + ' ' + x.n + ' ' + x.c + ' ' + x.d).toLowerCase().includes(query.toLowerCase()))
        : st.s;

      const frag = document.createDocumentFragment();
      const quickLoginLinks = LOGIN_SITES.map((h) => `<a href="${CL.link({ src: 'net', tab: 'sites', site: h })}" class="chip">${favicon(h)}${esc(siteName(h))} users →</a>`).join('');
      const headWrap = el('div', '', pageHead(EYEBROW, 'CodeLove Ecosystem · Floater & Footer', `Live control across all ${st.s.length} websites · updates take effect without rebuilding sites`)
        + `<div class="chips" style="margin-bottom:14px">${quickLoginLinks}</div>`
        + (missingFromSaved.length && !savedDoc ? `<div class="banner">${icon('info')}<div>Showing default list of ${st.s.length} CodeLove websites. Press <b>Save &amp; Publish Live</b> once to write live controls to Firestore.</div></div>` : ''));
      while (headWrap.firstChild) frag.appendChild(headWrap.firstChild);

      const master = el('section', 'card', `
        <div class="card-head">
          <h2>Global Controls</h2>
          <div class="net-save-bar">
            <span class="note" id="netStatus">${savedDoc ? 'Synced with live sites' : 'Not published yet'} (${byteLen}/5000 B)</span>
            <button type="button" class="btn primary" id="netSave">${saving ? 'Publishing…' : 'Save & Publish Live'}</button>
          </div>
        </div>
        <div class="net-masters">
          <div class="net-mbox">
            <div>
              <b>Right-Side Floating Icon</b>
              <p class="note" id="netFlInfo" style="margin:2px 0 0">Shows CodeLove logo button on right side; clicking opens ${flOnCount} website boxes.</p>
            </div>
            <label class="net-sw"><input type="checkbox" id="netFl" ${st.fl ? 'checked' : ''}><span id="netFlLbl">${st.fl ? 'ON' : 'OFF'}</span></label>
          </div>
          <div class="net-mbox">
            <div>
              <b>Footer Network Section</b>
              <p class="note" id="netFtInfo" style="margin:2px 0 0">Master toggle &amp; per-site filter for footer CodeLove network (${ftOnCount} links active).</p>
            </div>
            <label class="net-sw"><input type="checkbox" id="netFt" ${st.ft ? 'checked' : ''}><span id="netFtLbl">${st.ft ? 'ON' : 'OFF'}</span></label>
          </div>
          <div class="net-mbox">
            <div>
              <b>Floater Position</b>
              <p class="note" style="margin:2px 0 0">Where the floating CodeLove badge pins on screen.</p>
            </div>
            <select id="netPos" class="net-inp">
              <option value="bottom-right" ${st.pos === 'bottom-right' ? 'selected' : ''}>Bottom Right</option>
              <option value="middle-right" ${st.pos === 'middle-right' ? 'selected' : ''}>Middle Right</option>
            </select>
          </div>
        </div>
        <div class="net-meta-grid">
          <label><span>Drawer Title</span><input type="text" class="net-inp" id="netTitle" value="${esc(st.title)}" maxlength="80"></label>
          <label><span>Drawer Subtitle</span><input type="text" class="net-inp" id="netSub" value="${esc(st.sub)}" maxlength="140"></label>
        </div>
      `);

      const topSplit = el('div', 'net-split');
      const addCard = el('section', 'card', `
        <div class="card-head"><h2>+ Add New Website</h2><span class="note">Appears in Floater &amp; Footer immediately after Save</span></div>
        <form id="netAddForm" class="net-add">
          <input type="text" id="addHost" class="net-inp" placeholder="Host e.g. pdf.codelove.in" required>
          <input type="text" id="addName" class="net-inp" placeholder="Name e.g. PDF Studio" required>
          <input type="text" id="addCat" class="net-inp" placeholder="Category e.g. Dev & Tools" value="Tools">
          <input type="text" id="addDesc" class="net-inp" placeholder="Short 1-line description" maxlength="75">
          <button type="submit" class="btn primary sm">Add Website</button>
        </form>
        <div class="net-bulk">
          <button type="button" class="btn sm" id="allFlOn">All Floater ON</button>
          <button type="button" class="btn sm" id="allFlOff">All Floater OFF</button>
          <button type="button" class="btn sm" id="allFtOn">All Footer ON</button>
          <button type="button" class="btn sm" id="allFtOff">All Footer OFF</button>
        </div>
      `);

      const prevCard = el('section', 'card', previewHtml());
      prevCard.id = 'netPrevCard';
      topSplit.append(addCard, prevCard);

      const listCard = el('section', 'card', `
        <div class="card-head">
          <h2>All Websites (${st.s.length})</h2>
          <label class="search net-search">${icon('search')}<input type="search" id="netSearch" placeholder="Search host or name" value="${esc(query)}"></label>
        </div>
        <div class="table-wrap net-tbl-wrap">
          <table class="net-tbl">
            <thead>
              <tr>
                <th>Website</th>
                <th>Category</th>
                <th>Description (Floater card)</th>
                <th>On-Site Floater</th>
                <th class="num">In Drawer</th>
                <th class="num">Footer</th>
                <th class="num">Order</th>
              </tr>
            </thead>
            <tbody>
              ${filtered.map((item) => {
                const realIdx = st.s.indexOf(item);
                const isCustom = !SITES.includes(item.h);
                const isLogin = LOGIN_SITES.includes(item.h);
                const fm = normMode(item.fm, item.h);
                return `<tr data-i="${realIdx}">
                  <td data-label="Website">
                    <span class="site-cell">${favicon(item.h)}
                      <span class="net-site-fields">
                        <input type="text" class="net-mini-inp net-name" value="${esc(item.n)}" aria-label="Name">
                        <span style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                          <a href="https://${esc(item.h)}" target="_blank" rel="noopener" class="note">${esc(item.h)}</a>
                          ${isLogin ? `<a href="${CL.link({ src: 'net', tab: 'sites', site: item.h })}" class="note" style="color:var(--accent);font-weight:600">Users →</a>` : ''}
                        </span>
                      </span>
                    </span>
                  </td>
                  <td data-label="Category"><input type="text" class="net-mini-inp net-cat" value="${esc(item.c)}" aria-label="Category"></td>
                  <td data-label="Description"><input type="text" class="net-mini-inp net-desc" value="${esc(item.d)}" maxlength="75" aria-label="Description"></td>
                  <td data-label="On-Site Floater">
                    <select class="net-mini-inp net-fm" aria-label="On-site floater mode">
                      <option value="on" ${fm === 'on' ? 'selected' : ''}>Always ON</option>
                      <option value="user" ${fm === 'user' ? 'selected' : ''}>User Decides</option>
                      <option value="off" ${fm === 'off' ? 'selected' : ''}>Force OFF</option>
                    </select>
                  </td>
                  <td class="num" data-label="In Drawer"><button type="button" class="btn sm net-tog-fl ${item.fl ? 'primary' : ''}">${item.fl ? 'ON' : 'OFF'}</button></td>
                  <td class="num" data-label="Footer"><button type="button" class="btn sm net-tog-ft ${item.ft ? 'primary' : ''}">${item.ft ? 'ON' : 'OFF'}</button></td>
                  <td class="num" data-label="Order">
                    <div class="net-order-btns">
                      <button type="button" class="btn sm net-up" title="Move up" ${realIdx === 0 ? 'disabled' : ''}>↑</button>
                      <button type="button" class="btn sm net-dn" title="Move down" ${realIdx === st.s.length - 1 ? 'disabled' : ''}>↓</button>
                      ${isCustom ? `<button type="button" class="btn sm net-del" title="Remove">×</button>` : ''}
                    </div>
                  </td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      `);

      frag.append(master, topSplit, listCard);
      CL.preserveScroll(() => {
        appEl.classList.remove('busy');
        appEl.dataset.filled = '1';
        appEl.replaceChildren(frag);
      }, appEl);

      $('#netFl', master).onchange = (e) => { st.fl = e.target.checked; syncInPlace(); };
      $('#netFt', master).onchange = (e) => { st.ft = e.target.checked; syncInPlace(); };
      $('#netPos', master).onchange = (e) => { st.pos = e.target.value; };
      $('#netTitle', master).oninput = (e) => { st.title = e.target.value; };
      $('#netSub', master).oninput = (e) => { st.sub = e.target.value; };

      $('#netSave', master).onclick = async () => {
        if (saving) return;
        saving = true;
        const saveBtn = $('#netSave', appEl);
        if (saveBtn) saveBtn.textContent = 'Publishing…';
        try {
          const doc = serializeState(st);
          if (doc.b.length > 4950) throw new Error(`Payload too large (${doc.b.length} / 5000 chars). Shorten descriptions.`);
          await db.collection('mt').doc(DOC_ID).set(doc);
          savedDoc = doc;
          saving = false;
          if (saveBtn) saveBtn.textContent = 'Save & Publish Live';
          syncInPlace('Published live ✓ (active across sites)');
        } catch (err) {
          saving = false;
          if (saveBtn) saveBtn.textContent = 'Save & Publish Live';
          $('#netStatus', appEl).textContent = `Save failed: ${err.message}`;
        }
      };

      $('#netAddForm', addCard).onsubmit = (e) => {
        e.preventDefault();
        const h = $('#addHost', addCard).value.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
        const n = $('#addName', addCard).value.trim();
        const c = $('#addCat', addCard).value.trim() || 'Tools';
        const d = $('#addDesc', addCard).value.trim() || `Free online tool on ${h}`;
        if (!h || !n) return;
        const existing = st.s.find((x) => x.h === h);
        if (existing) {
          existing.n = n; existing.c = c; existing.d = d; existing.fl = true; existing.ft = true;
        } else {
          st.s.unshift({ h, n, c, d, fl: true, ft: true, fm: defaultHostMode(h) });
        }
        render();
      };

      $('#allFlOn', addCard).onclick = () => { st.s.forEach((x) => (x.fl = true)); syncInPlace(); };
      $('#allFlOff', addCard).onclick = () => { st.s.forEach((x) => (x.fl = false)); syncInPlace(); };
      $('#allFtOn', addCard).onclick = () => { st.s.forEach((x) => (x.ft = true)); syncInPlace(); };
      $('#allFtOff', addCard).onclick = () => { st.s.forEach((x) => (x.ft = false)); syncInPlace(); };

      const searchEl = $('#netSearch', listCard);
      searchEl.oninput = (e) => {
        const pos = e.target.selectionStart;
        query = e.target.value;
        render();
        const nextInp = $('#netSearch');
        if (nextInp) { nextInp.focus({ preventScroll: true }); nextInp.setSelectionRange(pos, pos); }
      };

      listCard.querySelectorAll('tbody tr').forEach((tr) => {
        const i = Number(tr.dataset.i);
        const item = st.s[i];
        $('.net-name', tr).oninput = (e) => { item.n = e.target.value; };
        $('.net-cat', tr).oninput = (e) => { item.c = e.target.value; };
        $('.net-desc', tr).oninput = (e) => { item.d = e.target.value; };
        $('.net-fm', tr).onchange = (e) => { item.fm = e.target.value; syncInPlace(); };
        $('.net-tog-fl', tr).onclick = () => { item.fl = !item.fl; syncInPlace(); };
        $('.net-tog-ft', tr).onclick = () => { item.ft = !item.ft; syncInPlace(); };
        $('.net-up', tr).onclick = () => {
          if (i <= 0) return;
          [st.s[i - 1], st.s[i]] = [st.s[i], st.s[i - 1]];
          render();
        };
        $('.net-dn', tr).onclick = () => {
          if (i >= st.s.length - 1) return;
          [st.s[i + 1], st.s[i]] = [st.s[i], st.s[i + 1]];
          render();
        };
        const del = $('.net-del', tr);
        if (del) del.onclick = () => { st.s.splice(i, 1); render(); };
      });
    }

    render();
  }

  window.NET = { route, clear: () => cache.clear(), stop: () => {} };
})();
