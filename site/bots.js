/* Takes crawler visits out of a tracker day document (d/{day}_{host}) before the admin shows it.
 * A crawl looks like this: many "new" desktop visitors, all direct, all landing on the same page from one time zone,
 * one page view each, a few seconds, no clicks. Only that page's numbers are subtracted, so real visitors of the same
 * day stay. Nothing is changed in the database; "Show raw" in the admin still shows the stored numbers.
 * BOTS.clean(doc) → { doc, u, v, sec, c, whole } (u/v/sec/c = removed; whole = the full day was a crawl). */
(function (root) {
  'use strict';
  const MIN = 30; // visitors on one page before it can be called a crawl
  const sum = (m) => Object.values(m || {}).reduce((a, b) => a + (b || 0), 0);
  const best = (m) => Object.entries(m || {}).sort((a, b) => b[1] - a[1])[0] || ['', 0];
  const dec = (k) => { try { return decodeURIComponent(k); } catch { return k; } };
  const section = (pk) => dec(pk).split('/').slice(0, 3).join('/'); // "/products/icons/view/" → "/products/icons"
  const entryKey = (pk) => 'direct%20%3A%3A%20' + pk;

  // the older rule: a whole day of visitors who stay 5 s or less and never click
  const wholeDay = (t) => !!(t && (t.u || 0) >= 10 && (t.sec || 0) / t.u <= 5 && ((t.c || 0) <= 1 || (t.c || 0) / t.u < 0.02));

  // one view per visitor, a few seconds, no clicks, always the entry page
  function robotic(d, pk) {
    const p = d.p[pk] || {}, u = p.u || 0;
    if (!u) return false;
    const en = d.en && d.en[entryKey(pk)];
    return (p.v || 0) <= u * 1.05 && (p.c || 0) < u * 0.02 && (p.sec || 0) <= u * 12 && (en || 0) >= u * 0.9;
  }

  function crawlPages(d) {
    const t = d.t || {}, pages = Object.keys(d.p || {});
    const main = pages.filter((pk) => (d.p[pk].u || 0) >= MIN && robotic(d, pk));
    const u = main.reduce((a, pk) => a + d.p[pk].u, 0);
    if (!u) return [];
    const enough = (n) => (n || 0) >= u * 0.9;
    if (!enough(t.n) || !enough((d.r || {}).direct) || !enough((d.dev || {}).Desktop) || !enough(best(d.tz)[1]) || !enough(best(d.br)[1])) return [];
    // the same crawler's few hits on neighbouring pages
    const sections = new Set(main.map(section).filter((s) => s.split('/').length > 2 && s.split('/')[2]));
    return pages.filter((pk) => main.includes(pk) || (sections.has(section(pk)) && robotic(d, pk)));
  }

  function clean(raw) {
    const gone = { u: 0, v: 0, sec: 0, c: 0, whole: false };
    if (!raw || !raw.t) return { doc: raw, ...gone };
    let doc = raw;
    const pages = crawlPages(raw);
    if (pages.length) {
      doc = { ...raw, t: { ...raw.t } };
      for (const g of ['p', 'r', 'en', 'dev', 'br', 'tz', 'fq', 'h']) doc[g] = { ...(raw[g] || {}) };
      const take = (m, k, n) => { if (!(k in m)) return; m[k] = Math.max(0, m[k] - n); if (!m[k]) delete m[k]; };
      const tz = best(raw.tz)[0], br = best(raw.br)[0];
      for (const pk of pages) {
        const p = raw.p[pk], u = p.u || 0;
        for (const k of ['u', 'v', 'sec', 'c']) { gone[k] += p[k] || 0; doc.t[k] = Math.max(0, (doc.t[k] || 0) - (p[k] || 0)); }
        for (const k of ['n', 's']) doc.t[k] = Math.max(0, (doc.t[k] || 0) - u);
        take(doc.r, 'direct', u); take(doc.en, entryKey(pk), u); take(doc.dev, 'Desktop', u);
        take(doc.br, br, u); take(doc.tz, tz, u); take(doc.fq, '1', u);
        delete doc.p[pk];
      }
      // hours are not stored per page: scale them down to the views that are left
      const views = sum(raw.h), keep = views ? (doc.t.v || 0) / views : 0;
      for (const k in doc.h) { doc.h[k] = Math.round(doc.h[k] * keep); if (!doc.h[k]) delete doc.h[k]; }
    }
    if (wholeDay(doc.t)) {
      for (const k of ['u', 'v', 'sec', 'c']) gone[k] += doc.t[k] || 0;
      return { doc: { live: raw.live }, ...gone, whole: true };
    }
    return { doc, ...gone };
  }

  root.BOTS = { clean };
  if (typeof module !== 'undefined') module.exports = root.BOTS;
})(typeof window !== 'undefined' ? window : globalThis);
