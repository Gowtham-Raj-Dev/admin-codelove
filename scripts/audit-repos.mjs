#!/usr/bin/env node
/**
 * CodeLove 24-Site SEO Auditor & GSC Baseline Extractor
 *
 * 1. Parses real exported GSC data from D:\Gowtham\My-Live-Websites\z-codelove.in-Performance
 *    into site/gsc-baseline.json (strictly MEASURED data, never fabricated).
 * 2. Audits all 24 site repositories for:
 *    - Duplicate or weak <title> / <meta description> / H1 / canonical / JSON-LD
 *    - Missing robots.txt, sitemap.xml, and t.js tracker
 *    - Orphan pages (0 inbound internal links in built HTML)
 *    - Built pages missing from sitemap.xml
 *    Outputs site/repo-audit.json.
 *
 * Usage: node scripts/audit-repos.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ADMIN_ROOT = path.resolve(__dirname, '..');
const WORKSPACE = path.resolve(ADMIN_ROOT, '..');
const PERF_DIR = path.join(WORKSPACE, 'z-codelove.in-Performance');
const SITE_DIR = path.join(ADMIN_ROOT, 'site');

const SITES_24 = {
  'codelove.in': 'codelove-parent-domain',
  'models.codelove.in': 'three-d-models',
  '3ddesigns.codelove.in': 'three-d-designs',
  'games.codelove.in': 'games.codelove.in',
  'downloader.codelove.in': 'downloader',
  'linkinbio.codelove.in': 'link-in-bio',
  'videotogif.codelove.in': 'video-to-gif',
  'videotoimages.codelove.in': 'video-to-images',
  'utubeflow.codelove.in': 'youtube-for-all',
  'javaplay.codelove.in': 'java-game-emu',
  'videocut.codelove.in': 'video-cut',
  'videomaker.codelove.in': 'video-maker',
  'apps.codelove.in': 'apps-codelove',
  'gowtham.codelove.in': 'gowtham-portfolio',
  'webly.codelove.in': 'webly-codelove',
  'satisfying-video-maker.codelove.in': 'satisfying-video-maker',
  'voltarc.codelove.in': 'playgama.codelove',
  'toolkit.codelove.in': 'i-love-convert',
  'minisites.codelove.in': 'minisites-codelove',
  'noiseremover.codelove.in': 'noise-remover',
  'audiototext.codelove.in': 'audiototext-codelove',
  'audiotranslator.codelove.in': 'audiotranslator-codelove',
  'icons.codelove.in': 'icons-codelove',
  'hdri.codelove.in': 'hdri-codelove',
  'pbr-textures.codelove.in': 'pbr-textures',
};

function decodeEntities(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseSheetTable(filePath) {
  if (!fs.existsSync(filePath)) return [];
  const html = fs.readFileSync(filePath, 'utf8');
  const rows = [];
  const trRe = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  const tdRe = /<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi;
  let m;
  while ((m = trRe.exec(html))) {
    const cells = [];
    let cm;
    while ((cm = tdRe.exec(m[1]))) {
      cells.push(decodeEntities(cm[1].replace(/<[^>]+>/g, '')));
    }
    if (cells.some(Boolean)) rows.push(cells);
  }
  // Row 0 = column letters, Row 1 = header labels
  return rows.slice(2);
}

function buildGscBaseline() {
  if (!fs.existsSync(PERF_DIR)) return null;
  const chartRows = parseSheetTable(path.join(PERF_DIR, 'Chart.html')).map((r) => ({
    date: r[1],
    clicks: Number(r[2]) || 0,
    impr: Number(r[3]) || 0,
    ctr: parseFloat(r[4]) || 0,
    pos: parseFloat(r[5]) || 0,
  }));
  const devices = parseSheetTable(path.join(PERF_DIR, 'Devices.html')).map((r) => ({
    device: r[1],
    clicks: Number(r[2]) || 0,
    impr: Number(r[3]) || 0,
    ctr: parseFloat(r[4]) || 0,
    pos: parseFloat(r[5]) || 0,
  }));
  const countries = parseSheetTable(path.join(PERF_DIR, 'Countries.html')).slice(0, 30).map((r) => ({
    country: r[1],
    clicks: Number(r[2]) || 0,
    impr: Number(r[3]) || 0,
    ctr: parseFloat(r[4]) || 0,
    pos: parseFloat(r[5]) || 0,
  }));
  const queries = parseSheetTable(path.join(PERF_DIR, 'Queries.html')).map((r) => ({
    query: r[1],
    clicks: Number(r[2]) || 0,
    impr: Number(r[3]) || 0,
    ctr: parseFloat(r[4]) || 0,
    pos: parseFloat(r[5]) || 0,
  }));
  const pages = parseSheetTable(path.join(PERF_DIR, 'Pages.html')).map((r) => {
    let host = '';
    try { host = new URL(r[1]).hostname.replace(/^www\./, ''); } catch { /* ignore */ }
    return {
      url: r[1],
      host,
      clicks: Number(r[2]) || 0,
      impr: Number(r[3]) || 0,
      ctr: parseFloat(r[4]) || 0,
      pos: parseFloat(r[5]) || 0,
    };
  });

  const weeks = [];
  for (let i = 0; i < chartRows.length; i += 7) {
    const wk = chartRows.slice(i, i + 7);
    const clicks = wk.reduce((a, b) => a + b.clicks, 0);
    const impr = wk.reduce((a, b) => a + b.impr, 0);
    const pos = impr ? +(wk.reduce((a, b) => a + b.pos * b.impr, 0) / impr).toFixed(2) : 0;
    weeks.push({
      week: Math.floor(i / 7) + 1,
      start: wk[0]?.date || '',
      end: wk[wk.length - 1]?.date || '',
      clicks,
      impr,
      ctr: impr ? +((clicks / impr) * 100).toFixed(2) : 0,
      pos,
    });
  }

  const bySite = {};
  for (const host of Object.keys(SITES_24)) {
    bySite[host] = {
      host,
      pagesInExport: 0,
      clicks: 0,
      impr: 0,
      ctr: 0,
      pos: 0,
      topPages: [],
    };
  }
  const extraHosts = {};
  for (const p of pages) {
    const bucket = bySite[p.host] || (extraHosts[p.host] ||= { host: p.host, pagesInExport: 0, clicks: 0, impr: 0, posI: 0, topPages: [] });
    bucket.pagesInExport++;
    bucket.clicks += p.clicks;
    bucket.impr += p.impr;
    bucket.posI = (bucket.posI || 0) + p.pos * p.impr;
    if (bucket.topPages.length < 15) bucket.topPages.push({ url: p.url, clicks: p.clicks, impr: p.impr, ctr: p.ctr, pos: p.pos });
  }
  for (const h of [...Object.values(bySite), ...Object.values(extraHosts)]) {
    h.ctr = h.impr ? +((h.clicks / h.impr) * 100).toFixed(2) : 0;
    h.pos = h.impr ? +(h.posI / h.impr).toFixed(2) : 0;
    delete h.posI;
  }

  const totalClicks = chartRows.reduce((a, b) => a + b.clicks, 0);
  const totalImpr = chartRows.reduce((a, b) => a + b.impr, 0);

  return {
    dataSource: 'MEASURED_GSC_EXPORT',
    exportedFrom: 'z-codelove.in-Performance',
    generatedAt: new Date().toISOString(),
    range: {
      start: chartRows[0]?.date || '',
      end: chartRows[chartRows.length - 1]?.date || '',
      days: chartRows.length,
    },
    totals: {
      clicks: totalClicks,
      impr: totalImpr,
      ctr: totalImpr ? +((totalClicks / totalImpr) * 100).toFixed(2) : 0,
      queriesExported: queries.length,
      pagesExported: pages.length,
    },
    weeks,
    daily: chartRows,
    devices,
    countries,
    bySite,
    extraHosts,
    strikeZoneQueries: queries.filter((q) => q.pos >= 5 && q.pos <= 30 && q.impr >= 10).slice(0, 120),
    lowCtrPages: pages.filter((p) => p.impr >= 40 && p.ctr <= 3.0).sort((a, b) => b.impr - a.impr).slice(0, 80),
    topQueries: queries.slice(0, 150),
  };
}

function walkHtml(dir, baseDir = dir, out = [], maxFiles = 120) {
  if (!fs.existsSync(dir) || out.length >= maxFiles) return out;
  const entries = fs.readdirSync(dir, { withFileTypes: true }).slice(0, 160);
  // Check HTML files in current folder first, then up to 25 subdirs to avoid scanning 8,700+ leaf folders on Windows
  for (const entry of entries) {
    if (out.length >= maxFiles) break;
    if (!entry.isDirectory() && /\.html$/i.test(entry.name)) {
      const full = path.join(dir, entry.name);
      const rel = '/' + path.relative(baseDir, full).replace(/\\/g, '/');
      if (/^\/(404|_not-found|offline|google[a-f0-9]+)\.html$/i.test(rel)) continue;
      out.push({ file: full, rel });
    }
  }
  let subCount = 0;
  for (const entry of entries) {
    if (out.length >= maxFiles || subCount >= 25) break;
    if (!entry.isDirectory()) continue;
    if (entry.name.startsWith('.') || ['node_modules', '_next', 'models-assets', 'glb', 'og', 'textures', 'assets', 'img', 'images', 'fonts', 'audio', 'thumbs', 'animations', 'licenses', 'decoders', 'video', 'library', 'game', 'games'].includes(entry.name)) continue;
    subCount++;
    walkHtml(path.join(dir, entry.name), baseDir, out, maxFiles);
  }
  return out;
}

function normRoute(rel) {
  let r = rel.replace(/\/index\.html$/i, '/').replace(/\.html$/i, '');
  if (!r.startsWith('/')) r = '/' + r;
  if (r === '') r = '/';
  return r;
}

function getAttr(tag, attr) {
  const m = tag.match(new RegExp(`\\b${attr}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i'));
  return m ? (m[1] ?? m[2] ?? '') : '';
}

function extractMeta(html) {
  const headMatch = html.match(/<head\b[^>]*>([\s\S]{0,120000}?)<\/head>/i);
  const head = headMatch ? headMatch[1] : html.slice(0, 65536);
  const title = decodeEntities((head.match(/<title\b[^>]*>([^<]*)<\/title>/i) || [])[1] || '');
  let desc = '';
  let hasNoindex = false;
  for (const tag of head.match(/<meta\b[^>]*>/gi) || []) {
    const name = getAttr(tag, 'name').toLowerCase();
    const content = getAttr(tag, 'content');
    if (name === 'description' && !desc) desc = decodeEntities(content);
    if (name === 'robots' && /\bnoindex\b/i.test(content)) hasNoindex = true;
  }
  let canonical = '';
  for (const tag of head.match(/<link\b[^>]*>/gi) || []) {
    const rel = getAttr(tag, 'rel').toLowerCase().split(/\s+/);
    if (rel.includes('canonical') && !canonical) canonical = getAttr(tag, 'href').trim();
  }
  const h1 = decodeEntities(((html.match(/<h1\b[^>]*>([\s\S]{0,1000}?)<\/h1>/i) || [])[1] || '').replace(/<[^>]+>/g, ''));
  const hasJsonLd = /application\/ld\+json/i.test(html);
  const hasTjs = /admin\.codelove\.in\/t\.js/i.test(html);
  const links = [];
  for (const tag of html.match(/<a\b[^>]*>/gi) || []) {
    const href = getAttr(tag, 'href').trim();
    if (href && !href.startsWith('#')) links.push(href.split('#')[0]);
  }
  return { title, desc, canonical, h1, hasNoindex, hasJsonLd, hasTjs, links };
}

function findSitemapXml(dir) {
  for (const rel of ['src/data/sitemap.xml', 'out/sitemap.xml', 'dist/sitemap.xml', 'public/sitemap.xml', 'site/sitemap.xml', 'web/sitemap.xml', 'sitemap.xml']) {
    const p = path.join(dir, rel);
    if (fs.existsSync(p) && fs.statSync(p).isFile()) {
      const xml = fs.readFileSync(p, 'utf8');
      if (/<sitemapindex/i.test(xml)) {
        // Sum URLs across sibling shard files in the same directory
        const dirName = path.dirname(p);
        let shardLocs = [];
        for (const loc of [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1].trim())) {
          const baseName = path.basename(loc);
          const sp = path.join(dirName, baseName);
          if (fs.existsSync(sp)) {
            const sxml = fs.readFileSync(sp, 'utf8');
            shardLocs.push(...[...sxml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1].trim()));
          }
        }
        return { rel: rel + ' (index)', xml, locs: shardLocs };
      }
      return { rel, xml, locs: [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1].trim()) };
    }
  }
  return null;
}

function findRobotsTxt(dir) {
  for (const rel of ['out/robots.txt', 'dist/robots.txt', 'public/robots.txt', 'site/robots.txt', 'web/robots.txt', 'robots.txt', 'src/app/robots.ts', 'src/app/robots.js', 'src/app/robots.txt']) {
    const p = path.join(dir, rel);
    if (fs.existsSync(p)) return rel;
  }
  return null;
}

function auditRepo(host, folder) {
  const dir = path.join(WORKSPACE, folder);
  if (!fs.existsSync(dir)) {
    return { host, folder, exists: false, issues: ['Repo folder missing'] };
  }

  const sm = findSitemapXml(dir);
  const hasDynSitemap = ['src/app/sitemap.ts', 'src/app/sitemap.js', 'src/app/sitemap.xml/route.ts'].some((f) => fs.existsSync(path.join(dir, f)));
  const sitemapLocs = sm ? sm.locs : [];
  const sitemapPaths = new Set(sitemapLocs.map((u) => {
    try { return new URL(u).pathname.replace(/\/+$/, '') || '/'; } catch { return ''; }
  }).filter(Boolean));

  const robotsPath = findRobotsTxt(dir);

  // Locate built static HTML output or plain HTML root (fast check before walking)
  let htmlRoot = null;
  for (const cand of ['out', 'dist', 'site', 'web']) {
    const p = path.join(dir, cand);
    if (fs.existsSync(p) && fs.existsSync(path.join(p, 'index.html'))) { htmlRoot = p; break; }
  }
  if (!htmlRoot && fs.existsSync(path.join(dir, 'index.html'))) htmlRoot = dir;

  const htmlFiles = htmlRoot ? walkHtml(htmlRoot, htmlRoot, [], 400) : [];
  const scanned = htmlFiles;

  const titleMap = new Map();
  const descMap = new Map();
  const inbound = new Map();
  const weakMeta = [];
  const missingCanonical = [];
  const missingH1 = [];
  const missingJsonLd = [];
  const noindexPages = [];
  const routeSet = new Set();
  let hasTjsAny = false;

  for (const f of scanned) {
    const route = normRoute(f.rel);
    const normR = route.replace(/\/+$/, '') || '/';
    routeSet.add(normR);
    const html = fs.readFileSync(f.file, 'utf8');
    const meta = extractMeta(html);
    if (meta.hasTjs) hasTjsAny = true;
    if (meta.hasNoindex) { noindexPages.push(route); continue; }

    if (!meta.title || meta.title.length < 20) weakMeta.push({ route, issue: !meta.title ? 'missing title' : `short title (${meta.title.length})` });
    else {
      const k = meta.title.toLowerCase();
      titleMap.set(k, [...(titleMap.get(k) || []), route]);
    }
    if (!meta.desc || meta.desc.length < 60) weakMeta.push({ route, issue: !meta.desc ? 'missing description' : `short description (${meta.desc.length})` });
    else {
      const k = meta.desc.toLowerCase();
      descMap.set(k, [...(descMap.get(k) || []), route]);
    }
    if (!meta.canonical) missingCanonical.push(route);
    if (!meta.h1) missingH1.push(route);
    if (!meta.hasJsonLd) missingJsonLd.push(route);

    for (const href of meta.links) {
      if (/^(mailto:|tel:|javascript:)/i.test(href)) continue;
      try {
        const u = new URL(href, `https://${host}${route}`);
        if (u.hostname.replace(/^www\./, '') !== host) continue;
        const target = u.pathname.replace(/\/+$/, '') || '/';
        if (target !== normR) inbound.set(target, (inbound.get(target) || 0) + 1);
      } catch { /* ignore */ }
    }
  }

  // Fallback check on layout source if no built HTML exists
  if (!hasTjsAny) {
    for (const src of ['src/app/layout.tsx', 'src/app/layout.jsx', 'src/app/layout.js', 'index.html', 'site/index.html', 'web/assets/site-tags.js']) {
      const p = path.join(dir, src);
      if (fs.existsSync(p) && /admin\.codelove\.in\/t\.js/.test(fs.readFileSync(p, 'utf8'))) hasTjsAny = true;
    }
  }

  const duplicateTitles = [...titleMap.entries()].filter(([, list]) => list.length > 1).map(([title, pages]) => ({ title, count: pages.length, pages: pages.slice(0, 6) }));
  const duplicateDescs = [...descMap.entries()].filter(([, list]) => list.length > 1).map(([desc, pages]) => ({ desc: desc.slice(0, 90), count: pages.length, pages: pages.slice(0, 6) }));

  const orphanPages = htmlFiles.length <= 400
    ? [...routeSet].filter((r) => r !== '/' && !inbound.get(r))
    : [];
  const missingFromSitemap = htmlFiles.length <= 400 && sitemapPaths.size > 0
    ? [...routeSet].filter((r) => !sitemapPaths.has(r))
    : [];

  return {
    host,
    folder,
    exists: true,
    builtHtmlCount: htmlFiles.length,
    scannedCount: scanned.length,
    robots: robotsPath || null,
    sitemap: sm ? sm.rel : (hasDynSitemap ? 'dynamic-route' : null),
    sitemapUrls: sitemapLocs.length,
    hasTjs: hasTjsAny,
    duplicateTitles: duplicateTitles.slice(0, 15),
    duplicateDescs: duplicateDescs.slice(0, 15),
    weakMetaCount: weakMeta.length,
    weakMetaSample: weakMeta.slice(0, 15),
    missingCanonicalCount: missingCanonical.length,
    missingH1Count: missingH1.length,
    missingJsonLdCount: missingJsonLd.length,
    orphanPages: orphanPages.slice(0, 25),
    missingFromSitemap: missingFromSitemap.slice(0, 25),
    noindexCount: noindexPages.length,
  };
}

const baseline = buildGscBaseline();
if (baseline) {
  fs.writeFileSync(path.join(SITE_DIR, 'gsc-baseline.json'), JSON.stringify(baseline, null, 2));
  console.log(`Wrote site/gsc-baseline.json (${baseline.totals.clicks} clicks, ${baseline.totals.impr} impr, ${baseline.topQueries.length} top queries)`);
} else {
  console.log('Skipped gsc-baseline.json: z-codelove.in-Performance not found');
}

const repoAudits = {};
for (const [host, folder] of Object.entries(SITES_24)) {
  repoAudits[host] = auditRepo(host, folder);
}
const auditPayload = {
  dataSource: 'MEASURED_LOCAL_REPO_AUDIT',
  generatedAt: new Date().toISOString(),
  siteCount: Object.keys(repoAudits).length,
  sites: repoAudits,
};
fs.writeFileSync(path.join(SITE_DIR, 'repo-audit.json'), JSON.stringify(auditPayload, null, 2));
console.log(`Wrote site/repo-audit.json for ${auditPayload.siteCount} sites.`);
