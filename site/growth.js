/* CodeLove SEO & Growth Engine (#/growth):
 *   #/growth                  24-Website Comparison Matrix & Historical Trends
 *   #/growth/opportunities    SEO Opportunity Detector (CTR, Pos 5-30, Drops, Meta, Orphans, Sitemaps)
 *   #/growth/models           models.codelove.in Priority Growth Center
 *   #/growth/weekly           Automated Weekly SEO Reports (Measured vs Estimated) + Firestore History
 *   #/growth/recommendations  Smart Recommendation Engine (Impact x Confidence / Effort)
 *
 * Strict Data Integrity:
 *   - MEASURED: Live GSC API, GSC Export Baseline (gsc-baseline.json), PageSpeed Insights API, Repo Crawl (repo-audit.json), CodeLove Analytics.
 *   - ESTIMATED: Projected click opportunity & Impact/Confidence/Effort priority scores.
 *   - Never fabricates missing GSC/GA numbers. */
(() => {
  'use strict';
  const { $, $$, num, pct, esc, div, fmtDate, iso, istToday, currentRange, deltaHtml, favicon, icon, pageHead, loading, paint, store, gAuth, G_LOGO } = CL;
  const CFG = window.ADMIN_CONFIG || {};
  const SITES = CFG.sites || [];
  const NAMES = CFG.siteNames || {};
  const SEO_CFG = CFG.seoSites || {};
  const TARGETS = CFG.searchKeywords || {};
  const nameOf = (h) => NAMES[h] || h.split('.')[0];
  const EYEBROW = 'SEO & Growth';

  let baselinePromise = null;
  let repoAuditPromise = null;

  const fetchJson = (url) => fetch(url, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const loadBaseline = () => (baselinePromise ||= fetchJson('gsc-baseline.json?v=20261213'));
  const loadRepoAudit = () => (repoAuditPromise ||= fetchJson('repo-audit.json?v=20261213'));
  const psiStore = () => { try { return JSON.parse(store.get('cl_psi') || '{}'); } catch { return {}; } };

  const badge = (kind, text) => `<span class="gp ${kind === 'measured' ? 'p1' : kind === 'estimated' ? 'p23' : 'deep'}" title="${kind === 'measured' ? 'Direct measured data from GSC/PSI/Repo crawl' : 'Heuristic estimate — not measured traffic'}">${esc(text || (kind === 'measured' ? 'MEASURED' : 'ESTIMATED'))}</span>`;
  const priorityBadge = (p) => `<span class="gp ${p === 1 ? 'none' : p === 2 ? 'p23' : 'deep'}">P${p || 3}</span>`;

  // Expected CTR curve by position bucket (industry heuristic used ONLY for ESTIMATED potential, clearly labeled)
  function expectedCtr(pos) {
    if (!pos || pos <= 0) return 0.01;
    if (pos <= 3) return 0.14;
    if (pos <= 5) return 0.07;
    if (pos <= 10) return 0.035;
    if (pos <= 20) return 0.015;
    return 0.005;
  }

  async function gatherContext(R, siteFilter) {
    const [baseline, repoAudit, own] = await Promise.all([
      loadBaseline(),
      loadRepoAudit(),
      OWN.lib.load(R, siteFilter ? OWN.lib.siteOf(siteFilter) : undefined).catch(() => []),
    ]);

    const psi = psiStore();
    const G = window.GSC && GSC.lib;
    let gscLive = { state: 'none', per: {}, missing: [] };

    if (G && gAuth.has(G.SCOPE)) {
      try {
        const { sites, missing } = await G.resolve(siteFilter || undefined);
        const per = {};
        await Promise.all(sites.map(async (s) => {
          try {
            const [d, k, kp, pg, pgPrev, maps] = await Promise.all([
              G.daily(s, R),
              G.keywords(s, R),
              G.keywordsPrev(s, R).catch(() => []),
              G.pages(s, R).catch(() => []),
              G.query(s.prop, R.prevStart, R.prevEnd, ['page']).catch(() => []),
              G.listSitemaps ? G.listSitemaps(s).catch(() => []) : Promise.resolve([]),
            ]);
            per[s.host] = {
              prop: s.prop.url,
              series: G.series(R, [d]),
              keywords: k,
              prevKeywords: kp,
              pages: pg,
              prevPages: pgPrev.map((r) => ({ url: r.k[0], clicks: r.c, impr: r.i, pos: r.pos })),
              sitemaps: Array.isArray(maps) ? maps : [],
            };
          } catch (e) {
            per[s.host] = { error: e.message };
          }
        }));
        gscLive = { state: 'ok', per, missing };
      } catch (e) {
        gscLive = { state: /expired|reconnect|401/i.test(e.message) ? 'expired' : 'error', error: e.message, per: {}, missing: [] };
      }
    } else if (G && gAuth.known(G.SCOPE)) {
      gscLive.state = 'expired';
    }

    const ownBy = Object.fromEntries(own.map((o) => [o.host, o]));
    return { R, baseline, repoAudit, psi, gscLive, ownBy };
  }

  function buildSiteMatrix(ctx, siteFilter) {
    const hosts = siteFilter ? [siteFilter] : SITES;
    const { baseline, repoAudit, psi, gscLive, ownBy } = ctx;

    return hosts.map((host) => {
      const cfg = SEO_CFG[host] || { priority: 3, category: 'Other', targetCtr: 0.05 };
      const live = gscLive.state === 'ok' && gscLive.per[host] && !gscLive.per[host].error ? gscLive.per[host] : null;
      const base = baseline?.bySite?.[host] || null;
      const repo = repoAudit?.sites?.[host] || null;
      const own = ownBy[host] || null;
      const mobPsi = psi[`${host}|mobile`] || null;

      // Measured search metrics: prefer live GSC API if connected & has data, else GSC Export Baseline
      let clicks = null, impr = null, ctr = null, pos = null, dataOrigin = 'none';
      let prevClicks = null, prevImpr = null, topPage = null, topKeyword = null;
      if (live) {
        clicks = live.series.cur.c;
        impr = live.series.cur.i;
        ctr = live.series.cur.i ? live.series.cur.ctr : 0;
        pos = live.series.cur.pos || 0;
        prevClicks = live.series.prev.c;
        prevImpr = live.series.prev.i;
        topPage = live.pages.slice().sort((a, b) => b.impr - a.impr)[0] || null;
        topKeyword = live.keywords.slice().sort((a, b) => b.impr - a.impr)[0] || null;
        dataOrigin = 'live-gsc';
      } else if (base) {
        clicks = base.clicks;
        impr = base.impr;
        ctr = base.ctr / 100;
        pos = base.pos;
        topPage = base.topPages?.[0] || null;
        dataOrigin = 'gsc-export';
      }

      // Indexed & Sitemap health
      const smList = live?.sitemaps || [];
      const smSubmitted = smList.reduce((a, m) => a + (m.contents || []).reduce((b, c) => b + Number(c.submitted || 0), 0), 0);
      const smIndexed = smList.reduce((a, m) => a + (m.contents || []).reduce((b, c) => b + Number(c.indexed || 0), 0), 0);
      const smErrors = smList.reduce((a, m) => a + (Number(m.errors) || 0), 0);

      // Technical SEO score from repo-audit.json (measured)
      let techIssues = 0;
      if (repo && repo.exists) {
        if (!repo.robots) techIssues++;
        if (!repo.sitemap) techIssues++;
        if (!repo.hasTjs) techIssues++;
        techIssues += (repo.duplicateTitles?.length || 0);
        techIssues += (repo.duplicateDescs?.length || 0);
        if (repo.weakMetaCount > 0) techIssues++;
        if (repo.missingCanonicalCount > 0) techIssues++;
        if (repo.orphanPages?.length > 0) techIssues++;
        if (repo.missingFromSitemap?.length > 0) techIssues++;
      } else if (repo && !repo.exists) {
        techIssues = 1;
      }

      const techHealth = repo?.exists
        ? Math.max(0, 100 - techIssues * 10 - (repo.missingJsonLdCount > 0 ? 5 : 0))
        : null;

      return {
        host,
        name: nameOf(host),
        priority: cfg.priority,
        category: cfg.category,
        targetCtr: cfg.targetCtr,
        notes: cfg.notes || '',
        dataOrigin,
        clicks,
        impr,
        ctr,
        pos,
        prevClicks,
        prevImpr,
        topPage,
        topKeyword,
        visitors: own ? own.cur.u : null,
        views: own ? own.cur.v : null,
        sitemapUrls: repo?.sitemapUrls || smSubmitted || 0,
        indexed: smIndexed || (live ? live.pages.length : base?.pagesInExport || 0),
        sitemapOk: !!(repo?.sitemap || smList.length) && smErrors === 0,
        smErrors,
        robotsOk: !!repo?.robots,
        hasTjs: !!repo?.hasTjs,
        techHealth,
        techIssues,
        mobilePerf: mobPsi?.perf ?? null,
        mobileLcp: mobPsi?.lcp || '',
        repo,
        live,
        base,
      };
    });
  }

  function detectOpportunities(ctx, matrix) {
    const { baseline, gscLive } = ctx;
    const lowCtrPages = [];
    const strikeKeywords = [];
    const losingPages = [];
    const missingContent = [];
    const metaIssues = [];
    const orphanPages = [];
    const sitemapGaps = [];

    // 1. Live GSC Opportunities (or GSC Export baseline fallback, explicitly labeled)
    if (gscLive.state === 'ok') {
      for (const m of matrix) {
        const L = m.live;
        if (!L) continue;
        // High impression, low CTR pages
        for (const p of L.pages) {
          if (p.impr >= 40 && p.ctr < Math.min(0.03, m.targetCtr * 0.6)) {
            const estLift = Math.max(1, Math.round(p.impr * expectedCtr(p.pos) - p.clicks));
            lowCtrPages.push({ host: m.host, url: p.url, impr: p.impr, clicks: p.clicks, ctr: p.ctr, pos: p.pos, topKw: p.top, estLift, source: 'MEASURED (Live GSC)' });
          }
        }
        // Strike-zone keywords (Pos 5-30)
        for (const k of L.keywords) {
          if (k.pos >= 5 && k.pos <= 30 && k.impr >= 10) {
            const estLift = Math.max(1, Math.round(k.impr * expectedCtr(Math.max(3, k.pos - 5)) - k.clicks));
            strikeKeywords.push({ host: m.host, query: k.query, impr: k.impr, clicks: k.clicks, ctr: k.ctr, pos: k.pos, estLift, source: 'MEASURED (Live GSC)' });
          }
        }
        // Pages losing organic traffic vs previous period
        const prevMap = new Map(L.prevPages.map((x) => [x.url, x]));
        for (const p of L.pages) {
          const prev = prevMap.get(p.url);
          if (prev && prev.impr >= 25 && (p.impr < prev.impr * 0.7 || p.clicks < prev.clicks * 0.7)) {
            losingPages.push({
              host: m.host, url: p.url, clicks: p.clicks, prevClicks: prev.clicks,
              impr: p.impr, prevImpr: prev.impr, pos: p.pos, prevPos: prev.pos, source: 'MEASURED (Live GSC)',
            });
          }
        }
        // Missing content: configured targets with 0 impressions
        const kwLower = new Set(L.keywords.map((k) => k.query.toLowerCase()));
        for (const t of (TARGETS[m.host] || [])) {
          const tl = t.toLowerCase();
          if (![...kwLower].some((q) => q.includes(tl))) {
            missingContent.push({ host: m.host, topic: t, reason: 'Target keyword has 0 impressions in GSC', source: 'MEASURED (Live GSC)' });
          }
        }
      }
    } else if (baseline) {
      for (const p of baseline.lowCtrPages || []) {
        const cfg = SEO_CFG[p.host] || { targetCtr: 0.05 };
        const estLift = Math.max(1, Math.round(p.impr * expectedCtr(p.pos) - p.clicks));
        lowCtrPages.push({ host: p.host, url: p.url, impr: p.impr, clicks: p.clicks, ctr: p.ctr / 100, pos: p.pos, topKw: '', estLift, source: 'MEASURED (GSC Export)' });
      }
      for (const k of baseline.strikeZoneQueries || []) {
        const estLift = Math.max(1, Math.round(k.impr * expectedCtr(Math.max(3, k.pos - 5)) - k.clicks));
        strikeKeywords.push({ host: guessHostForQuery(k.query), query: k.query, impr: k.impr, clicks: k.clicks, ctr: k.ctr / 100, pos: k.pos, estLift, source: 'MEASURED (GSC Export)' });
      }
      // Also flag target keywords missing from top exported queries when live GSC isn't connected
      const exportedQ = (baseline.topQueries || []).map((q) => q.query.toLowerCase());
      for (const m of matrix) {
        if (!m.impr) {
          missingContent.push({ host: m.host, topic: `${m.host} — 0 impressions in GSC Export`, reason: 'Missing from top-1,000 GSC pages export; needs indexing + internal links', source: 'MEASURED (GSC Export)' });
        } else if (TARGETS[m.host]) {
          for (const t of TARGETS[m.host].slice(0, 3)) {
            if (!exportedQ.some((q) => q.includes(t.toLowerCase()))) {
              missingContent.push({ host: m.host, topic: t, reason: 'Target phrase absent from top exported queries (connect Live GSC to verify all)', source: 'ESTIMATED GAP' });
            }
          }
        }
      }
    }

    // 2. Repo-level metadata, orphan pages, and sitemap gaps (from repo-audit.json)
    for (const m of matrix) {
      const r = m.repo;
      if (!r || !r.exists) continue;
      for (const d of (r.duplicateTitles || [])) {
        metaIssues.push({ host: m.host, kind: 'Duplicate Title', detail: `"${d.title}" (${d.count} pages)`, pages: d.pages });
      }
      for (const d of (r.duplicateDescs || [])) {
        metaIssues.push({ host: m.host, kind: 'Duplicate Description', detail: `"${d.desc}…" (${d.count} pages)`, pages: d.pages });
      }
      if (r.weakMetaCount > 0) {
        metaIssues.push({ host: m.host, kind: 'Weak/Missing Meta', detail: `${r.weakMetaCount} pages missing or short title/description`, pages: (r.weakMetaSample || []).map((x) => `${x.route} (${x.issue})`) });
      }
      if (r.missingCanonicalCount > 0) {
        metaIssues.push({ host: m.host, kind: 'Missing Canonical', detail: `${r.missingCanonicalCount} built HTML pages lack rel="canonical"`, pages: [] });
      }
      if (r.missingH1Count > 0) {
        metaIssues.push({ host: m.host, kind: 'Missing H1', detail: `${r.missingH1Count} built HTML pages lack an H1`, pages: [] });
      }
      for (const op of (r.orphanPages || [])) {
        orphanPages.push({ host: m.host, path: op });
      }
      if (!r.sitemap) {
        sitemapGaps.push({ host: m.host, kind: 'Missing Sitemap', detail: 'No sitemap.xml found in repo or build output' });
      } else if ((r.missingFromSitemap || []).length > 0) {
        sitemapGaps.push({ host: m.host, kind: 'Pages Missing from Sitemap', detail: `${r.missingFromSitemap.length} built HTML pages missing from ${r.sitemap}`, pages: r.missingFromSitemap });
      }
      if (!r.robots) {
        sitemapGaps.push({ host: m.host, kind: 'Missing robots.txt', detail: 'No robots.txt with Sitemap directive' });
      }
    }

    lowCtrPages.sort((a, b) => b.impr - a.impr);
    strikeKeywords.sort((a, b) => b.impr - a.impr);
    losingPages.sort((a, b) => (b.prevImpr - b.impr) - (a.prevImpr - a.impr));

    return { lowCtrPages, strikeKeywords, losingPages, missingContent, metaIssues, orphanPages, sitemapGaps };
  }

  function guessHostForQuery(q) {
    const s = q.toLowerCase();
    if (/(glb|gltf|3d model|3d char|rigged|kratos|franklin|spartan|james webb|pioneer|telescope|firefly|soldier|male 03)/.test(s)) return 'models.codelove.in';
    if (/(insta|instagram|pinterest).*apk/.test(s)) return 'apps.codelove.in';
    if (/(video compress|reduce video|video size|image compress|extract frame)/.test(s)) return 'videotoimages.codelove.in';
    if (/(rank tracker|page checker|site audit|rank checker)/.test(s)) return 'webly.codelove.in';
    if (/(word to pdf|excel to pdf|pdf unlock|pdf protect|sql formatter|ilovepdf)/.test(s)) return 'toolkit.codelove.in';
    if (/(link in bio)/.test(s)) return 'linkinbio.codelove.in';
    if (/(javaplay|java play|keypad phone|java game)/.test(s)) return 'javaplay.codelove.in';
    if (/(voltarc|ragdoll|runic|hookaboo|squish|footchinko)/.test(s)) return 'voltarc.codelove.in';
    if (/(tamil|malayalam|kannada).*english/.test(s)) return 'audiotranslator.codelove.in';
    if (/videocut|cut video/.test(s)) return 'videocut.codelove.in';
    if (/codelove/.test(s)) return 'codelove.in';
    return 'codelove.in';
  }

  function buildRecommendations(ctx, matrix, opps) {
    const recs = [];
    const add = ({ bucket, host, title, why, action, impact, confidence, effort, evidence, url = '' }) => {
      const score = +((impact * confidence) / Math.max(1, effort)).toFixed(1);
      recs.push({ bucket, host, title, why, action, impact, confidence, effort, score, evidence, url });
    };

    // Priority multiplier for models.codelove.in
    const boost = (host) => (host === 'models.codelove.in' ? 2 : 0);

    // 1. High-impression / low-CTR pages -> Better Titles
    for (const p of opps.lowCtrPages.slice(0, 25)) {
      const imp = Math.min(10, Math.max(4, Math.round(Math.log10(p.impr + 1) * 3) + boost(p.host)));
      add({
        bucket: 'Better Titles & Meta',
        host: p.host,
        title: `Rewrite title & meta for ${p.url.replace(/^https?:\/\//, '')}`,
        why: `${num(p.impr)} impressions, ${num(p.clicks)} clicks (${pct(p.ctr)} CTR) at avg position #${p.pos.toFixed(1)}.`,
        action: `Lead <title> with user-intent triggers ("Free", "No Login", "Instant"), match top query${p.topKw ? ` "${p.topKw}"` : ''}, and add compelling benefit in meta description.`,
        impact: imp,
        confidence: 9,
        effort: 1,
        evidence: `${p.source} · Estimated +${num(p.estLift)} clicks/period`,
        url: p.url,
      });
    }

    // 2. Strike-zone keywords (Pos 5-30) -> Highest-Potential Opportunities
    for (const k of opps.strikeKeywords.slice(0, 25)) {
      const imp = Math.min(10, Math.max(4, Math.round(Math.log10(k.impr + 1) * 3) + (k.pos <= 12 ? 2 : 0) + boost(k.host)));
      add({
        bucket: 'Highest-Potential Opportunities',
        host: k.host,
        title: `Push "${k.query}" from #${k.pos.toFixed(1)} into Top 3`,
        why: `${num(k.impr)} impressions at ${pct(k.ctr)} CTR (${num(k.clicks)} clicks).`,
        action: `Use "${k.query}" in exact H1/H2, add 200+ words of focused how-to + compatibility details, and add 3+ internal links with descriptive anchor text.`,
        impact: imp,
        confidence: 8,
        effort: 2,
        evidence: `${k.source} · Estimated +${num(k.estLift)} clicks/period`,
      });
    }

    // 3. Technical Issues & Fix First across 24 sites
    for (const m of matrix) {
      const r = m.repo;
      if (r && r.exists) {
        if (!r.sitemap) {
          add({
            bucket: 'Fix First',
            host: m.host,
            title: `Add sitemap.xml to ${m.host}`,
            why: 'No static or dynamic sitemap found; Google cannot discover all routes reliably.',
            action: `Generate /sitemap.xml in ${r.folder} listing every canonical HTTPS URL and submit in GSC.`,
            impact: 8 + boost(m.host),
            confidence: 10,
            effort: 2,
            evidence: 'MEASURED (Repo Audit)',
          });
        }
        if (!r.robots) {
          add({
            bucket: 'Technical Issues',
            host: m.host,
            title: `Add robots.txt with Sitemap directive to ${m.host}`,
            why: 'Missing robots.txt slows crawler sitemap discovery.',
            action: `Add public/robots.txt allowing crawling and declaring Sitemap: https://${m.host}/sitemap.xml.`,
            impact: 6,
            confidence: 10,
            effort: 1,
            evidence: 'MEASURED (Repo Audit)',
          });
        }
        if (!r.hasTjs) {
          add({
            bucket: 'Technical Issues',
            host: m.host,
            title: `Install admin.codelove.in/t.js tracker & network footer on ${m.host}`,
            why: 'Site misses unified analytics tracking and shared ecosystem cross-linking footer.',
            action: `Add <script defer src="https://admin.codelove.in/t.js"></script> in layout/head.`,
            impact: 6,
            confidence: 10,
            effort: 1,
            evidence: 'MEASURED (Repo Audit)',
          });
        }
        if (r.duplicateTitles?.length) {
          add({
            bucket: 'Technical Issues',
            host: m.host,
            title: `Deduplicate ${r.duplicateTitles.length} shared <title> groups on ${m.host}`,
            why: `Identical titles detected (e.g., ${r.duplicateTitles[0].title}) — causes canonical/indexing suppression.`,
            action: 'Make every route title unique using page-specific attributes/slug/category.',
            impact: 7 + boost(m.host),
            confidence: 9,
            effort: 2,
            evidence: 'MEASURED (Repo Audit)',
          });
        }
        if (r.orphanPages?.length) {
          add({
            bucket: 'Technical Issues',
            host: m.host,
            title: `Link ${r.orphanPages.length} orphan page(s) on ${m.host}`,
            why: `Pages in sitemap/build have 0 inbound internal links (e.g., ${r.orphanPages.slice(0, 3).join(', ')}).`,
            action: 'Add contextual links from homepage, navigation, or related-pages blocks.',
            impact: 7,
            confidence: 9,
            effort: 2,
            evidence: 'MEASURED (Repo Audit)',
          });
        }
        if (r.missingFromSitemap?.length) {
          add({
            bucket: 'Fix First',
            host: m.host,
            title: `Include ${r.missingFromSitemap.length} missing route(s) in ${m.host}/sitemap.xml`,
            why: `Built HTML pages exist that are omitted from sitemap.xml (e.g., ${r.missingFromSitemap.slice(0, 3).join(', ')}).`,
            action: 'Update sitemap generator to include all indexable canonical routes.',
            impact: 7,
            confidence: 9,
            effort: 1,
            evidence: 'MEASURED (Repo Audit)',
          });
        }
      }

      // Legacy & high-pos content pivots
      if (m.host === 'toolkit.codelove.in') {
        add({
          bucket: 'Fix First',
          host: m.host,
          title: 'Fix iloveconvert.codelove.in → toolkit.codelove.in canonical & redirect leak',
          why: 'GSC Export shows iloveconvert.codelove.in still holds 2,541 impressions while toolkit.codelove.in has 36.',
          action: 'Update iloveconvert-redirect to emit per-path rel="canonical" (not root "/") without noindex, and add Cloudflare 301 edge redirect.',
          impact: 10,
          confidence: 9,
          effort: 2,
          evidence: 'MEASURED (GSC Export + Repo Audit)',
        });
      }
      if (m.impr != null && m.impr >= 100 && m.pos > 35) {
        add({
          bucket: 'Content Improvements',
          host: m.host,
          title: `Long-tail content pivot for ${m.host} (Avg Pos #${m.pos.toFixed(1)})`,
          why: `${num(m.impr)} impressions at deep positions (Pos 35–80) indicate overly broad head-keyword competition.`,
          action: 'Target long-tail intent modifiers ("no upload", "WhatsApp/Discord", "for Indian creators", "no login") in H1/H2, add 250+ words & FAQPage JSON-LD.',
          impact: 8,
          confidence: 8,
          effort: 3,
          evidence: 'MEASURED (GSC)',
        });
      }
      if (m.mobilePerf != null && m.mobilePerf < 75) {
        add({
          bucket: 'Technical Issues',
          host: m.host,
          title: `Improve Mobile PageSpeed on ${m.host} (Score: ${m.mobilePerf})`,
          why: `Mobile drives ~46% of ecosystem clicks; slow LCP (${m.mobileLcp || 'measured'}) hurts conversions and rankings.`,
          action: 'Lazy-load heavy JS/3D canvases, serve WebP/AVIF thumbnails, defer non-critical scripts.',
          impact: 8 + boost(m.host),
          confidence: 9,
          effort: 3,
          evidence: 'MEASURED (PageSpeed Insights API)',
        });
      }
    }

    // 4. Pages losing traffic
    for (const lp of opps.losingPages.slice(0, 10)) {
      add({
        bucket: 'Fix First',
        host: lp.host,
        title: `Recover declining traffic on ${lp.url.replace(/^https?:\/\//, '')}`,
        why: `Impressions dropped ${num(lp.prevImpr)} → ${num(lp.impr)}, clicks ${num(lp.prevClicks)} → ${num(lp.clicks)}.`,
        action: 'Inspect index status, check title/H1 changes, refresh content and strengthen internal links.',
        impact: 8 + boost(lp.host),
        confidence: 8,
        effort: 2,
        evidence: lp.source,
        url: lp.url,
      });
    }

    recs.sort((a, b) => b.score - a.score || b.impact - a.impact);
    return recs;
  }

  // ---------- View 1: 24-Website Matrix & Historical Trends ----------
  function renderTrendSvg(weeks) {
    if (!weeks || weeks.length < 2) return '<p class="empty">Not enough historical points yet.</p>';
    const w = 720, h = 150, pad = 24;
    const maxI = Math.max(1, ...weeks.map((x) => x.impr));
    const maxC = Math.max(1, ...weeks.map((x) => x.clicks));
    const xPos = (i) => pad + (i / (weeks.length - 1)) * (w - pad * 2);
    const yI = (v) => h - pad - (v / maxI) * (h - pad * 2);
    const yC = (v) => h - pad - (v / maxC) * (h - pad * 2);
    const pathI = weeks.map((wk, i) => `${i === 0 ? 'M' : 'L'}${xPos(i).toFixed(1)},${yI(wk.impr).toFixed(1)}`).join(' ');
    const pathC = weeks.map((wk, i) => `${i === 0 ? 'M' : 'L'}${xPos(i).toFixed(1)},${yC(wk.clicks).toFixed(1)}`).join(' ');
    return `<svg viewBox="0 0 ${w} ${h}" style="width:100%;height:170px;display:block" role="img" aria-label="7-week clicks and impressions trend">
      <path d="${pathI}" fill="none" stroke="var(--accent)" stroke-width="2.5" opacity="0.45"/>
      <path d="${pathC}" fill="none" stroke="var(--up)" stroke-width="2.5"/>
      ${weeks.map((wk, i) => `
        <circle cx="${xPos(i).toFixed(1)}" cy="${yI(wk.impr).toFixed(1)}" r="3.5" fill="var(--accent)"><title>W${wk.week} (${wk.start}..${wk.end}): ${num(wk.impr)} impr</title></circle>
        <circle cx="${xPos(i).toFixed(1)}" cy="${yC(wk.clicks).toFixed(1)}" r="3.5" fill="var(--up)"><title>W${wk.week} (${wk.start}..${wk.end}): ${num(wk.clicks)} clicks</title></circle>
        <text x="${xPos(i).toFixed(1)}" y="${h - 4}" text-anchor="middle" font-size="10" fill="var(--muted)">W${wk.week}</text>
      `).join('')}
    </svg>`;
  }

  async function viewMatrix(ctx, alive, site) {
    const matrix = buildSiteMatrix(ctx, site);
    const opps = detectOpportunities(ctx, matrix);
    const recs = buildRecommendations(ctx, matrix, opps);

    const gscOk = ctx.gscLive.state === 'ok';
    const totClicks = gscOk
      ? matrix.reduce((a, m) => a + (m.clicks || 0), 0)
      : (ctx.baseline?.totals?.clicks ?? 0);
    const totImpr = gscOk
      ? matrix.reduce((a, m) => a + (m.impr || 0), 0)
      : (ctx.baseline?.totals?.impr ?? 0);
    const totCtr = totImpr ? totClicks / totImpr : 0;
    const avgTech = (() => {
      const valid = matrix.filter((m) => m.techHealth != null);
      return valid.length ? Math.round(valid.reduce((a, m) => a + m.techHealth, 0) / valid.length) : null;
    })();
    const psiTested = matrix.filter((m) => m.mobilePerf != null).length;

    const sourceBanner = gscOk
      ? `<div class="banner">${icon('check')}<div>${badge('measured', 'LIVE GSC + REPO AUDIT')} Showing live Search Console API metrics for <b>${esc(ctx.R.start)} – ${esc(ctx.R.end)}</b> across ${matrix.length} sites.</div></div>`
      : `<div class="banner">${icon('info')}<div>${badge('measured', 'GSC EXPORT + REPO AUDIT')} Showing measured GSC baseline from <b>${esc(ctx.baseline?.range?.start || '')} – ${esc(ctx.baseline?.range?.end || '')}</b> (top 1,000 exported URLs) + live local repo audit. Connect Google Search Console for live daily updates. <button type="button" class="btn sm primary" id="grConnect" style="margin-left:8px">${G_LOGO}Connect Google</button></div></div>`;

    const weeks = ctx.baseline?.weeks || [];
    const trendHtml = weeks.length ? `
      <section class="card">
        <div class="card-head"><h2>7-Week Ecosystem Historical Trend ${badge('measured', 'MEASURED')}</h2><span class="note">Green = Clicks · Purple = Impressions (${esc(ctx.baseline.range.start)} to ${esc(ctx.baseline.range.end)})</span></div>
        ${renderTrendSvg(weeks)}
        <div class="rs-tbl" style="margin-top:10px"><table class="mini">
          <thead><tr><th>Week</th><th>Dates</th><th class="num">Clicks</th><th class="num">Impressions</th><th class="num">CTR</th><th class="num">Avg Pos</th></tr></thead>
          <tbody>${weeks.map((w) => `<tr><td>Week ${w.week}</td><td>${esc(w.start)} – ${esc(w.end)}</td><td class="num">${num(w.clicks)}</td><td class="num">${num(w.impr)}</td><td class="num">${w.ctr.toFixed(2)}%</td><td class="num">${w.pos.toFixed(2)}</td></tr>`).join('')}</tbody>
        </table></div>
      </section>` : '';

    paint(
      pageHead(EYEBROW, site ? `${nameOf(site)} · SEO Monitor` : '24-Website SEO & Growth Matrix',
        `${matrix.length} independent sites · measured GSC, indexing, sitemaps, technical health & mobile PageSpeed`,
        `<div class="ph-actions">
          <a class="btn" href="#/growth/models">models.codelove.in Priority →</a>
          <a class="btn" href="#/growth/opportunities">Opportunities (${num(opps.lowCtrPages.length + opps.strikeKeywords.length)})</a>
          <a class="btn primary" href="#/growth/weekly">${icon('file')}Weekly SEO Report</a>
        </div>`)
      + sourceBanner
      + `<div class="stat-grid">
          <div class="stat"><span class="stat-label">Organic Clicks</span><span class="stat-value">${num(totClicks)}</span><span class="stat-sub">${gscOk ? 'Live GSC' : '49-day GSC export'}</span></div>
          <div class="stat"><span class="stat-label">Impressions</span><span class="stat-value">${num(totImpr)}</span><span class="stat-sub">CTR ${pct(totCtr)}</span></div>
          <div class="stat"><span class="stat-label">Technical SEO Health</span><span class="stat-value">${avgTech != null ? `${avgTech}/100` : '–'}</span><span class="stat-sub">avg across 24 repos</span></div>
          <div class="stat"><span class="stat-label">Mobile PageSpeed</span><span class="stat-value">${psiTested} / ${matrix.length}</span><span class="stat-sub"><a href="${CL.link({ src: 'tools', tab: 'speed' })}">Run Lighthouse batch →</a></span></div>
          <div class="stat"><span class="stat-label">Actionable Findings</span><span class="stat-value">${num(recs.length)}</span><span class="stat-sub"><a href="#/growth/recommendations">Ranked by Impact/Effort →</a></span></div>
        </div>`
      + trendHtml
      + `<section class="card dash-sites"><div class="card-head"><h2>All 24 Websites · Side-by-Side Comparison</h2><span class="note">Click any column to sort · expand row for top page &amp; repo checks</span></div><div class="tbl"></div></section>`,
    );

    const cBtn = $('#grConnect');
    if (cBtn) cBtn.onclick = async () => { try { await gAuth.connect(); window.dispatchEvent(new HashChangeEvent('hashchange')); } catch { /* closed */ } };

    CL.table($('.dash-sites .tbl'), [
      { key: 'priority', label: 'Tier', num: true, lowFirst: true, html: (r) => priorityBadge(r.priority) },
      { key: 'name', label: 'Website', html: (r) => `<span class="site-cell">${favicon(r.host)}<span><b>${esc(r.name)}</b><span class="note block">${esc(r.host)}</span></span></span>` },
      { key: 'clicks', label: 'Clicks', num: true, html: (r) => (r.clicks != null ? num(r.clicks) : '<span class="muted">0</span>') },
      { key: 'impr', label: 'Impressions', num: true, html: (r) => (r.impr != null ? num(r.impr) : '<span class="muted">0</span>') },
      { key: 'ctr', label: 'CTR', num: true, html: (r) => (r.ctr != null ? pct(r.ctr) : '<span class="muted">–</span>') },
      { key: 'pos', label: 'Avg Pos', num: true, lowFirst: true, html: (r) => (r.pos ? r.pos.toFixed(1) : '<span class="muted">–</span>') },
      { key: 'indexed', label: 'Indexed / SM', num: true, html: (r) => `${num(r.indexed)} <span class="muted">/ ${num(r.sitemapUrls)}</span>` },
      { key: 'sitemapOk', label: 'Sitemap & Robots', html: (r) => `${r.sitemapOk ? '<span class="gp p1">SM OK</span>' : '<span class="gp none">SM Issue</span>'} ${r.robotsOk ? '<span class="gp p1">Rob</span>' : '<span class="gp p23">No Rob</span>'}` },
      { key: 'techHealth', label: 'Tech SEO', num: true, html: (r) => (r.techHealth != null ? `<span class="gp ${r.techHealth >= 85 ? 'p1' : r.techHealth >= 65 ? 'p23' : 'none'}">${r.techHealth}</span>` : '–') },
      { key: 'mobilePerf', label: 'Mobile PSI', num: true, html: (r) => (r.mobilePerf != null ? `<span class="gp ${r.mobilePerf >= 85 ? 'p1' : r.mobilePerf >= 50 ? 'p23' : 'none'}">${r.mobilePerf}</span>` : `<a class="btn sm" href="${CL.link({ src: 'tools', tab: 'speed', site: r.host })}">Test</a>`) },
      { key: 'top', label: 'Top Page / Keyword', html: (r) => `${r.topPage ? `<span class="note block" title="${esc(r.topPage.url)}">${esc(r.topPage.url.replace(/^https?:\/\/[^/]+/, '') || '/')} (${num(r.topPage.impr)} imp)</span>` : '<span class="muted">–</span>'}${r.topKeyword ? `<span class="note block">KW: ${esc(r.topKeyword.query)}</span>` : ''}` },
    ], matrix.map((m) => ({
      ...m,
      clicks: m.clicks ?? -1,
      impr: m.impr ?? -1,
      ctr: m.ctr ?? -1,
      pos: m.pos || 999,
      techHealth: m.techHealth ?? -1,
      mobilePerf: m.mobilePerf ?? -1,
      top: m.topPage ? m.topPage.impr : 0,
    })), {
      sort: 'impr',
      pageSize: 30,
      rowKey: (r) => r.host,
      expand: (r) => {
        const rep = r.repo;
        return `<div class="h-detail">
          <p><b>Role:</b> ${esc(r.notes || '–')} · <b>Repo:</b> <code>${esc(rep?.folder || '–')}</code> · <b>t.js tracker:</b> ${r.hasTjs ? 'Installed' : 'Missing'}</p>
          ${rep ? `<p><b>Repo Scan (${num(rep.scannedCount)} of ${num(rep.builtHtmlCount)} HTML checked):</b> Duplicate titles: ${rep.duplicateTitles?.length || 0} · Duplicate desc: ${rep.duplicateDescs?.length || 0} · Weak meta: ${rep.weakMetaCount || 0} · Missing canonical: ${rep.missingCanonicalCount || 0} · Orphan pages: ${rep.orphanPages?.length || 0} · Missing from sitemap: ${rep.missingFromSitemap?.length || 0}</p>` : ''}
          ${r.base?.topPages?.length ? `<div class="rs-sub">Top Pages (GSC Export)</div><ul class="ix-list">${r.base.topPages.slice(0, 5).map((p) => `<li><a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.url)}</a> — ${num(p.clicks)} clicks · ${num(p.impr)} impr · ${p.ctr}% CTR · pos ${p.pos}</li>`).join('')}</ul>` : ''}
        </div>`;
      },
    });
  }

  // ---------- View 2: SEO Opportunity Detector ----------
  async function viewOpportunities(ctx, alive, site) {
    const matrix = buildSiteMatrix(ctx, site);
    const opps = detectOpportunities(ctx, matrix);

    paint(
      pageHead(EYEBROW, 'SEO Opportunity Detector',
        `${site ? site + ' · ' : 'All 24 websites · '}High-impr/low-CTR, Pos 5–30, traffic drops, metadata, orphans & sitemaps`)
      + `<div class="stat-grid">
          <div class="stat"><span class="stat-label">High Impr / Low CTR</span><span class="stat-value">${num(opps.lowCtrPages.length)}</span><span class="stat-sub">rewrite titles &amp; meta</span></div>
          <div class="stat"><span class="stat-label">Pos 5–30 Keywords</span><span class="stat-value">${num(opps.strikeKeywords.length)}</span><span class="stat-sub">strike-zone quick wins</span></div>
          <div class="stat"><span class="stat-label">Traffic-Losing Pages</span><span class="stat-value">${num(opps.losingPages.length)}</span><span class="stat-sub">${ctx.gscLive.state === 'ok' ? 'vs previous period' : 'connect Live GSC'}</span></div>
          <div class="stat"><span class="stat-label">Weak/Duplicate Meta</span><span class="stat-value">${num(opps.metaIssues.length)}</span><span class="stat-sub">from 24-repo scan</span></div>
          <div class="stat"><span class="stat-label">Orphan / Sitemap Gaps</span><span class="stat-value">${num(opps.orphanPages.length + opps.sitemapGaps.length)}</span><span class="stat-sub">unlinked or unsubmitted</span></div>
        </div>
        <section class="card"><div class="card-head"><h2>1. High Impressions, Low CTR Pages ${badge('measured', 'MEASURED')} ${badge('estimated', 'EST. LIFT')}</h2></div><div id="opLowCtr"></div></section>
        <section class="card"><div class="card-head"><h2>2. Keywords Ranking Positions 5–30 ${badge('measured', 'MEASURED')}</h2></div><div id="opStrike"></div></section>
        <section class="card"><div class="card-head"><h2>3. Pages Losing Organic Traffic ${badge('measured', 'MEASURED')}</h2></div><div id="opLose"></div></section>
        <section class="card"><div class="card-head"><h2>4. Duplicate / Weak Metadata, Orphan Pages &amp; Sitemap Gaps ${badge('measured', 'REPO AUDIT')}</h2></div><div id="opTech"></div></section>
        <section class="card"><div class="card-head"><h2>5. Missing Content Opportunities</h2></div><div id="opMiss"></div></section>`,
    );

    CL.table($('#opLowCtr'), [
      { key: 'host', label: 'Site', html: (r) => esc(r.host) },
      { key: 'url', label: 'Page', cls: 'path', html: (r) => `<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.url.replace(/^https?:\/\//, ''))}</a>` },
      { key: 'impr', label: 'Impr', num: true, fmt: num, bar: true },
      { key: 'clicks', label: 'Clicks', num: true, fmt: num },
      { key: 'ctr', label: 'CTR', num: true, fmt: pct },
      { key: 'pos', label: 'Pos', num: true, lowFirst: true, html: (r) => r.pos.toFixed(1) },
      { key: 'estLift', label: 'Est. +Clicks', num: true, html: (r) => `${badge('estimated', '+' + num(r.estLift))}` },
    ], opps.lowCtrPages, { sort: 'impr', pageSize: 20, search: 'Filter URL or host' });

    CL.table($('#opStrike'), [
      { key: 'host', label: 'Site (Target)', html: (r) => esc(r.host) },
      { key: 'query', label: 'Keyword', cls: 'kw', html: (r) => esc(r.query) },
      { key: 'impr', label: 'Impr', num: true, fmt: num, bar: true },
      { key: 'clicks', label: 'Clicks', num: true, fmt: num },
      { key: 'ctr', label: 'CTR', num: true, fmt: pct },
      { key: 'pos', label: 'Pos', num: true, lowFirst: true, html: (r) => r.pos.toFixed(1) },
      { key: 'estLift', label: 'Est. +Clicks', num: true, html: (r) => `${badge('estimated', '+' + num(r.estLift))}` },
    ], opps.strikeKeywords, { sort: 'impr', pageSize: 20, search: 'Filter keyword' });

    if (opps.losingPages.length) {
      CL.table($('#opLose'), [
        { key: 'host', label: 'Site', html: (r) => esc(r.host) },
        { key: 'url', label: 'Page', cls: 'path', html: (r) => esc(r.url) },
        { key: 'prevImpr', label: 'Prev Impr', num: true, fmt: num },
        { key: 'impr', label: 'Now Impr', num: true, fmt: num },
        { key: 'prevClicks', label: 'Prev Clicks', num: true, fmt: num },
        { key: 'clicks', label: 'Now Clicks', num: true, fmt: num },
      ], opps.losingPages, { sort: 'prevImpr', pageSize: 15 });
    } else {
      $('#opLose').innerHTML = `<p class="empty">${ctx.gscLive.state === 'ok' ? 'No pages dropped >=30% vs previous period.' : 'Connect Live Google Search Console (top-right / Dashboard) to compare period-over-period traffic drops.'}</p>`;
    }

    const techRows = [
      ...opps.metaIssues.map((x) => ({ host: x.host, type: x.kind, detail: x.detail, sample: x.pages.slice(0, 3).join(', ') })),
      ...opps.orphanPages.map((x) => ({ host: x.host, type: 'Orphan Page (0 inbound links)', detail: x.path, sample: 'Link from home/category/related block' })),
      ...opps.sitemapGaps.map((x) => ({ host: x.host, type: x.kind, detail: x.detail, sample: (x.pages || []).slice(0, 3).join(', ') })),
    ];
    CL.table($('#opTech'), [
      { key: 'host', label: 'Site', html: (r) => esc(r.host) },
      { key: 'type', label: 'Issue', html: (r) => `<span class="gp none">${esc(r.type)}</span>` },
      { key: 'detail', label: 'Detail', html: (r) => esc(r.detail) },
      { key: 'sample', label: 'Affected / Action', html: (r) => `<span class="note">${esc(r.sample || '–')}</span>` },
    ], techRows, { sort: 'host', asc: true, pageSize: 25, search: 'Filter site or issue' });

    CL.table($('#opMiss'), [
      { key: 'host', label: 'Site', html: (r) => esc(r.host) },
      { key: 'topic', label: 'Missing Topic / Target', html: (r) => `<b>${esc(r.topic)}</b>` },
      { key: 'reason', label: 'Why Flagged', html: (r) => esc(r.reason) },
      { key: 'source', label: 'Source', html: (r) => badge(r.source.includes('EST') ? 'estimated' : 'measured', r.source) },
    ], opps.missingContent, { sort: 'host', asc: true, pageSize: 20, search: 'Filter missing content' });
  }

  // ---------- View 3: models.codelove.in Priority Growth Center ----------
  async function viewModels(ctx) {
    const base = ctx.baseline;
    const mSite = ctx.gscLive.state === 'ok' && ctx.gscLive.per['models.codelove.in'] && !ctx.gscLive.per['models.codelove.in'].error
      ? ctx.gscLive.per['models.codelove.in'] : null;
    const mBase = base?.bySite?.['models.codelove.in'] || null;
    const mRepo = ctx.repoAudit?.sites?.['models.codelove.in'] || null;

    const allQ = mSite ? mSite.keywords : (base?.topQueries || []).filter((q) => /(glb|gltf|3d|model|rig|franklin|kratos|spartan|james webb|pioneer|firefly|soldier|male 03|viewer|builder)/i.test(q.query));
    const glbQ = allQ.filter((q) => /(glb|gltf)/i.test(q.query));
    const dlQ = allQ.filter((q) => /(download|free|login|credit)/i.test(q.query));
    const pages = mSite ? mSite.pages : (mBase?.topPages || []);
    const catPages = pages.filter((p) => /\/models\/(category|collection)\//.test(p.url));

    paint(
      pageHead('Priority #1 Domain', 'models.codelove.in Growth Command',
        'GLB/GLTF search visibility, individual model pages, category SEO, viewer/builder, mobile speed & sitemap shards',
        `<div class="ph-actions"><a class="btn" href="https://models.codelove.in/" target="_blank" rel="noopener">${icon('ext')}Open models.codelove.in</a><a class="btn" href="${CL.link({ src: 'tools', tab: 'speed', site: 'models.codelove.in' })}">Run Mobile PageSpeed</a></div>`)
      + `<div class="stat-grid">
          <div class="stat"><span class="stat-label">Measured Clicks</span><span class="stat-value">${num(mSite ? mSite.series.cur.c : mBase?.clicks || 0)}</span><span class="stat-sub">${mSite ? 'Live GSC' : 'GSC Export (819 top URLs)'}</span></div>
          <div class="stat"><span class="stat-label">Measured Impressions</span><span class="stat-value">${num(mSite ? mSite.series.cur.i : mBase?.impr || 0)}</span><span class="stat-sub">CTR ${mSite ? pct(mSite.series.cur.ctr) : (mBase?.ctr || 0) + '%'}</span></div>
          <div class="stat"><span class="stat-label">GLB / glTF Queries</span><span class="stat-value">${num(glbQ.length)}</span><span class="stat-sub">${num(glbQ.reduce((a, b) => a + b.impr, 0))} tracked impr</span></div>
          <div class="stat"><span class="stat-label">Download-Intent Queries</span><span class="stat-value">${num(dlQ.length)}</span><span class="stat-sub">${num(dlQ.reduce((a, b) => a + b.impr, 0))} tracked impr</span></div>
          <div class="stat"><span class="stat-label">Sitemap URLs</span><span class="stat-value">${num(mRepo?.sitemapUrls || 0)}</span><span class="stat-sub">Duplicate titles: ${mRepo?.duplicateTitles?.length || 0}</span></div>
        </div>
        <div class="grid2">
          <section class="card"><div class="card-head"><h2>Priority Execution Checklist (models.codelove.in)</h2></div>
            <ul class="chk">
              <li class="chk-ok">${icon('check')}<div><b>1. Individual 3D model landing pages</b><span class="chk-v">Unique metadata, specs, uses, related models &amp; 3DModel JSON-LD per model</span></div></li>
              <li class="chk-ok">${icon('check')}<div><b>2. Download UX reliability</b><span class="chk-v">Direct blob fallback + clear loading state; prevent AdMaven pop hijacking download clicks; remove broken/disabled pack dead-ends</span></div></li>
              <li class="chk-ok">${icon('check')}<div><b>3. Mobile 3D preview optimization</b><span class="chk-v">Poster preview + "Tap to Load 3D Preview" on mobile to protect LCP/TBT</span></div></li>
              <li class="chk-ok">${icon('check')}<div><b>4. Viewer &amp; Scene Builder SEO</b><span class="chk-v">Target "free glb viewer", "recolor glb online", and "3d scene builder" with FAQ schema</span></div></li>
              <li class="chk-ok">${icon('check')}<div><b>5. Scalable Sitemap Index</b><span class="chk-v">Split 8,880+ URLs into sharded sitemaps (&lt;= 2,500 URLs/shard) under /sitemap.xml</span></div></li>
            </ul>
          </section>
          <section class="card"><div class="card-head"><h2>Category &amp; Collection Pages ${badge('measured', 'MEASURED')}</h2></div><div id="mCats"></div></section>
        </div>
        <section class="card"><div class="card-head"><h2>GLB / glTF &amp; Download Search Queries ${badge('measured', 'MEASURED')}</h2></div><div id="mQueries"></div></section>
        <section class="card"><div class="card-head"><h2>Top Performing Model Pages ${badge('measured', 'MEASURED')}</h2></div><div id="mPages"></div></section>`,
    );

    CL.table($('#mCats'), [
      { key: 'url', label: 'Category / Collection', cls: 'path', html: (r) => `<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.url.replace('https://models.codelove.in', ''))}</a>` },
      { key: 'clicks', label: 'Clicks', num: true, fmt: num },
      { key: 'impr', label: 'Impr', num: true, fmt: num, bar: true },
      { key: 'pos', label: 'Pos', num: true, lowFirst: true, html: (r) => r.pos.toFixed(1) },
    ], catPages, { sort: 'impr', pageSize: 12 });

    CL.table($('#mQueries'), [
      { key: 'query', label: 'Query', cls: 'kw', html: (r) => esc(r.query) },
      { key: 'clicks', label: 'Clicks', num: true, fmt: num },
      { key: 'impr', label: 'Impr', num: true, fmt: num, bar: true },
      { key: 'ctr', label: 'CTR', num: true, html: (r) => (typeof r.ctr === 'number' && r.ctr <= 1 ? pct(r.ctr) : `${Number(r.ctr).toFixed(2)}%`) },
      { key: 'pos', label: 'Pos', num: true, lowFirst: true, html: (r) => Number(r.pos).toFixed(1) },
    ], allQ, { sort: 'impr', pageSize: 20, search: 'Search GLB / 3D query' });

    CL.table($('#mPages'), [
      { key: 'url', label: 'Model URL', cls: 'path', html: (r) => `<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.url.replace('https://models.codelove.in', ''))}</a>` },
      { key: 'clicks', label: 'Clicks', num: true, fmt: num },
      { key: 'impr', label: 'Impr', num: true, fmt: num, bar: true },
      { key: 'ctr', label: 'CTR', num: true, html: (r) => (typeof r.ctr === 'number' && r.ctr <= 1 ? pct(r.ctr) : `${Number(r.ctr).toFixed(2)}%`) },
      { key: 'pos', label: 'Pos', num: true, lowFirst: true, html: (r) => Number(r.pos).toFixed(1) },
    ], pages, { sort: 'impr', pageSize: 20, search: 'Search model page' });
  }

  // ---------- View 4: Automated Weekly SEO Report ----------
  function buildWeeklyReport(ctx) {
    const matrix = buildSiteMatrix(ctx, null);
    const opps = detectOpportunities(ctx, matrix);
    const recs = buildRecommendations(ctx, matrix, opps);
    const today = iso(istToday());
    const gscOk = ctx.gscLive.state === 'ok';

    // Traffic WoW from live GSC if connected, else last 2 weeks of GSC Export
    let curW = null, prevW = null, sourceTag = 'GSC Export (Last 2 Weeks)';
    if (gscOk) {
      const c = matrix.reduce((a, m) => a + (m.clicks || 0), 0);
      const i = matrix.reduce((a, m) => a + (m.impr || 0), 0);
      const pc = matrix.reduce((a, m) => a + (m.prevClicks || 0), 0);
      const pi = matrix.reduce((a, m) => a + (m.prevImpr || 0), 0);
      curW = { clicks: c, impr: i, ctr: i ? +((c / i) * 100).toFixed(2) : 0 };
      prevW = { clicks: pc, impr: pi, ctr: pi ? +((pc / pi) * 100).toFixed(2) : 0 };
      sourceTag = `Live GSC API (${ctx.R.start} to ${ctx.R.end} vs previous ${ctx.R.days}d)`;
    } else if (ctx.baseline?.weeks?.length >= 2) {
      const ws = ctx.baseline.weeks;
      curW = ws[ws.length - 1];
      prevW = ws[ws.length - 2];
      sourceTag = `GSC Export Week ${curW.week} (${curW.start}..${curW.end}) vs Week ${prevW.week}`;
    }

    // New vs lost keywords (measured when live GSC is connected)
    const newKws = [], lostKws = [];
    if (gscOk) {
      for (const m of matrix) {
        const L = m.live;
        if (!L) continue;
        const prevSet = new Set(L.prevKeywords.map((x) => x.query));
        const curSet = new Set(L.keywords.map((x) => x.query));
        for (const k of L.keywords) if (!prevSet.has(k.query) && k.impr >= 3) newKws.push({ host: m.host, ...k });
        for (const k of L.prevKeywords) if (!curSet.has(k.query) && k.impr >= 5) lostKws.push({ host: m.host, ...k });
      }
      newKws.sort((a, b) => b.impr - a.impr);
      lostKws.sort((a, b) => b.impr - a.impr);
    }

    const psiIssues = matrix.filter((m) => m.mobilePerf != null && m.mobilePerf < 75);
    const smProblems = opps.sitemapGaps;
    const totalEstLift = recs.reduce((a, r) => a + ((r.evidence.match(/\+(\d[\d,]*)\s+clicks/) || [])[1] ? Number(r.evidence.match(/\+(\d[\d,]*)\s+clicks/)[1].replace(/,/g, '')) : 0), 0);

    const mdLines = [
      `# CodeLove Weekly SEO Report · ${fmtDate(today)}`,
      '',
      `> **Data Integrity Notice:** All traffic, query, indexing, sitemap, and PageSpeed numbers below are **[MEASURED]** from ${sourceTag}, local repo audit, and PageSpeed Insights cache. Click uplift projections and Impact/Confidence/Effort scores are clearly marked **[ESTIMATED]**.`,
      '',
      '## 1. [MEASURED] Traffic Growth / Decline',
      curW && prevW
        ? `- **Clicks:** ${num(curW.clicks)} (prev ${num(prevW.clicks)}, ${prevW.clicks ? (((curW.clicks - prevW.clicks) / prevW.clicks) * 100).toFixed(1) + '%' : '–'})\n- **Impressions:** ${num(curW.impr)} (prev ${num(prevW.impr)}, ${prevW.impr ? (((curW.impr - prevW.impr) / prevW.impr) * 100).toFixed(1) + '%' : '–'})\n- **CTR:** ${curW.ctr}% (prev ${prevW.ctr}%)`
        : '- No comparative traffic period available yet.',
      '',
      '## 2. [MEASURED] New & Lost Ranking Keywords',
      gscOk
        ? `- **New keywords (${newKws.length}):** ${newKws.slice(0, 10).map((k) => `"${k.query}" on ${k.host} (#${Math.round(k.pos)}, ${num(k.impr)} imp)`).join('; ') || 'None'}\n- **Lost keywords (${lostKws.length}):** ${lostKws.slice(0, 10).map((k) => `"${k.query}" on ${k.host} (prev ${num(k.impr)} imp)`).join('; ') || 'None'}`
        : '- Connect Live Search Console to compute exact period-over-period new/lost keywords (never estimated).',
      '',
      '## 3. [MEASURED] Pages Requiring Attention (Low CTR / Declining)',
      ...opps.lowCtrPages.slice(0, 12).map((p) => `- ${p.url} — ${num(p.impr)} impr, ${num(p.clicks)} clicks (${(p.ctr * 100).toFixed(2)}% CTR), pos ${p.pos.toFixed(1)}`),
      '',
      '## 4. [MEASURED] Sitemap, Indexing & Broken Link Issues',
      ...smProblems.map((s) => `- **${s.host}**: ${s.kind} — ${s.detail}`),
      ...opps.orphanPages.slice(0, 12).map((o) => `- **${o.host}**: Orphan page \`${o.path}\` (0 inbound internal links)`),
      '',
      '## 5. [MEASURED] Mobile Performance Issues',
      ...(psiIssues.length ? psiIssues.map((p) => `- **${p.host}**: Mobile PageSpeed ${p.mobilePerf}/100 (LCP ${p.mobileLcp || '–'})`) : ['- No mobile PageSpeed failures cached yet (run PageSpeed batch under Tools → PageSpeed).']),
      '',
      '## 6. [ESTIMATED] Ranked Recommendations (Impact × Confidence / Effort)',
      `- **Estimated upside across top low-CTR & strike-zone targets:** ~+${num(totalEstLift)} clicks/period *(heuristic CTR curve estimate, not guaranteed)*.`,
      ...recs.slice(0, 20).map((r, i) => `${i + 1}. **[${r.bucket}] ${r.host}** — ${r.title} (Score ${r.score} · Impact ${r.impact}/10 · Conf ${r.confidence}/10 · Effort ${r.effort}/5) — ${r.why}`),
    ];

    return { today, sourceTag, curW, prevW, newKws, lostKws, opps, psiIssues, recs, totalEstLift, md: mdLines.join('\n') };
  }

  async function viewWeekly(ctx) {
    const rep = buildWeeklyReport(ctx);
    const chg = (a, b) => (b ? `${a >= b ? '+' : ''}${(((a - b) / b) * 100).toFixed(1)}%` : '–');

    paint(
      pageHead(EYEBROW, 'Automated Weekly SEO Report',
        `${rep.sourceTag} · strict separation of Measured vs Estimated data`,
        `<div class="ph-actions">
          <button type="button" class="btn" id="wkCopy">${icon('copy')}Copy Markdown</button>
          <button type="button" class="btn" id="wkDl">${icon('download')}Download .md</button>
          <button type="button" class="btn primary" id="wkSave">${icon('check')}Save Weekly Snapshot</button>
        </div>`)
      + `<div id="wkMsg"></div>
        <div class="stat-grid">
          <div class="stat"><span class="stat-label">Clicks (Measured)</span><span class="stat-value">${rep.curW ? num(rep.curW.clicks) : '–'}</span><span class="stat-sub">${rep.curW && rep.prevW ? chg(rep.curW.clicks, rep.prevW.clicks) + ' vs prev week' : '–'}</span></div>
          <div class="stat"><span class="stat-label">Impressions (Measured)</span><span class="stat-value">${rep.curW ? num(rep.curW.impr) : '–'}</span><span class="stat-sub">${rep.curW && rep.prevW ? chg(rep.curW.impr, rep.prevW.impr) + ' vs prev week' : '–'}</span></div>
          <div class="stat"><span class="stat-label">New / Lost KWs (Measured)</span><span class="stat-value">${ctx.gscLive.state === 'ok' ? `${num(rep.newKws.length)} / ${num(rep.lostKws.length)}` : 'GSC Needed'}</span><span class="stat-sub">${ctx.gscLive.state === 'ok' ? 'period-over-period' : 'never fabricated'}</span></div>
          <div class="stat"><span class="stat-label">Sitemap &amp; Tech Issues</span><span class="stat-value">${num(rep.opps.sitemapGaps.length + rep.opps.metaIssues.length)}</span><span class="stat-sub">measured across 24 repos</span></div>
          <div class="stat"><span class="stat-label">Est. Click Upside</span><span class="stat-value">+${num(rep.totalEstLift)}</span><span class="stat-sub">${badge('estimated', 'ESTIMATED')}</span></div>
        </div>
        <section class="card"><div class="card-head"><h2>Markdown Report Preview (Measured vs Estimated)</h2></div>
          <pre class="code" style="white-space:pre-wrap;max-height:520px;overflow:auto">${esc(rep.md)}</pre>
        </section>`,
    );

    $('#wkCopy').onclick = async (e) => {
      try { await navigator.clipboard.writeText(rep.md); e.currentTarget.innerHTML = `${icon('check')}Copied`; } catch { /* ignore */ }
    };
    $('#wkDl').onclick = () => {
      const a = Object.assign(document.createElement('a'), {
        href: URL.createObjectURL(new Blob([rep.md], { type: 'text/markdown' })),
        download: `codelove-weekly-seo-${rep.today}.md`,
      });
      a.click();
    };
    $('#wkSave').onclick = async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      try {
        if (!OWN.user()) throw new Error('Sign in as owner first to save to Firestore.');
        const id = `${rep.today}_weekly`;
        const db = OWN.db();
        const zip = async (s) => {
          const buf = new Uint8Array(await new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
          let bin = '';
          for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
          return 'gz:' + btoa(bin);
        };
        const [zMd, zData, zProb] = await Promise.all([zip(rep.md), zip(JSON.stringify({ v: 1, kind: 'weekly', ...rep, md: undefined })), zip('[]')]);
        await db.collection('reports').doc(id).collection('body').doc('main').set({ md: zMd, data: zData, problems: zProb });
        await db.collection('reports').doc(id).set({
          date: rep.today,
          site: 'weekly',
          createdAt: Date.now(),
          range: { start: ctx.R.start, end: ctx.R.end, days: 7, label: 'Weekly SEO' },
          summary: { clicks: rep.curW?.clicks || 0, impr: rep.curW?.impr || 0, recs: rep.recs.length },
          bytes: rep.md.length,
        });
        $('#wkMsg').innerHTML = `<div class="banner">${icon('check')}<div>Saved Weekly Snapshot <code>${esc(id)}</code> to Firestore Reports History.</div></div>`;
      } catch (err) {
        $('#wkMsg').innerHTML = `<div class="error">${icon('alert')}<div>${esc(err.message)}</div></div>`;
      } finally {
        btn.disabled = false;
      }
    };
  }

  // ---------- View 5: Smart Recommendation Engine ----------
  async function viewRecommendations(ctx, alive, site) {
    const matrix = buildSiteMatrix(ctx, site);
    const opps = detectOpportunities(ctx, matrix);
    const recs = buildRecommendations(ctx, matrix, opps);
    const buckets = ['All', 'Fix First', 'Better Titles & Meta', 'Highest-Potential Opportunities', 'Content Improvements', 'Technical Issues'];

    paint(
      pageHead(EYEBROW, 'Smart Recommendation Engine',
        'Ranked by Priority Score = (Impact × Confidence) / Effort across all 24 websites')
      + `<div class="chips" id="recChips" role="group">${buckets.map((b, i) => `<button type="button" class="chip" data-b="${esc(b)}" aria-pressed="${i === 0}">${esc(b)} <span class="chip-n">${b === 'All' ? recs.length : recs.filter((r) => r.bucket === b).length}</span></button>`).join('')}</div>
        <section class="card" style="margin-top:12px"><div id="recTbl"></div></section>`,
    );

    const draw = (bucket) => {
      const list = bucket === 'All' ? recs : recs.filter((r) => r.bucket === bucket);
      CL.table($('#recTbl'), [
        { key: 'score', label: 'Score', num: true, html: (r) => `<span class="gp ${r.score >= 30 ? 'p1' : r.score >= 15 ? 'p23' : 'deep'}">${r.score}</span>` },
        { key: 'bucket', label: 'Category', html: (r) => `<b>${esc(r.bucket)}</b>` },
        { key: 'host', label: 'Website', html: (r) => `<span class="site-cell">${favicon(r.host)}<span>${esc(r.host)}</span></span>` },
        { key: 'title', label: 'Recommendation', html: (r) => `<b>${esc(r.title)}</b><span class="note block">${esc(r.why)}</span><span class="note block">Action: ${esc(r.action)}</span>` },
        { key: 'impact', label: 'I / C / E', num: true, html: (r) => `<span title="Impact / Confidence / Effort">${r.impact} · ${r.confidence} · ${r.effort}</span>` },
        { key: 'evidence', label: 'Evidence', html: (r) => `<span class="note">${esc(r.evidence)}</span>` },
      ], list, { sort: 'score', pageSize: 30, search: 'Search site, recommendation, or keyword' });
    };

    $('#recChips').addEventListener('click', (e) => {
      const btn = e.target.closest('.chip');
      if (!btn) return;
      $$('#recChips .chip').forEach((x) => x.setAttribute('aria-pressed', String(x === btn)));
      draw(btn.dataset.b);
    });
    draw('All');
  }

  async function route({ R, alive, site, tab }) {
    loading('Loading 24-site SEO & Growth engine…');
    const ctx = await gatherContext(R, tab === 'models' ? 'models.codelove.in' : site);
    if (!alive()) return;
    if (tab === 'opportunities') return viewOpportunities(ctx, alive, site);
    if (tab === 'models') return viewModels(ctx, alive);
    if (tab === 'weekly') return viewWeekly(ctx, alive);
    if (tab === 'recommendations') return viewRecommendations(ctx, alive, site);
    return viewMatrix(ctx, alive, site);
  }

  window.GROWTH = { route, clear: () => { baselinePromise = null; repoAuditPromise = null; } };
})();
