// Country + device report for ad networks (downloader + models).
// How to run: open https://admin.codelove.in, sign in, press F12 → Console, paste this whole file, Enter.
// It reads (1) your own tracker (Firestore d/ docs) and (2) GA4 (country × device) if Google is connected
// in the admin. The text summary is copied to the clipboard at the end.
(async () => {
  const HOSTS = ['downloader.codelove.in', 'models.codelove.in'];
  const DAYS = 30; // period to report

  const ist = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });
  const today = ist.format(new Date());
  const start = ist.format(new Date(Date.now() - (DAYS - 1) * 864e5));
  const dec = (k) => { try { return decodeURIComponent(k); } catch { return k; } };
  const add = (a, m) => { if (m) for (const k in m) a[k] = (a[k] || 0) + (m[k] || 0); };
  const pct = (n, t) => (t ? (100 * n / t).toFixed(1) + '%' : '–');

  // time zone → country (own tracker stores the browser time zone, not the country)
  const US = /^America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage|Detroit|Boise|Juneau|Sitka|Nome|Adak|Menominee|Indiana\/.*|Kentucky\/.*|North_Dakota\/.*)$|^Pacific\/Honolulu$/;
  const TZ = {
    'Asia/Kolkata': 'India', 'Asia/Calcutta': 'India', 'Europe/London': 'United Kingdom', 'America/Toronto': 'Canada',
    'America/Vancouver': 'Canada', 'America/Edmonton': 'Canada', 'America/Winnipeg': 'Canada', 'America/Halifax': 'Canada',
    'Australia/Sydney': 'Australia', 'Australia/Melbourne': 'Australia', 'Australia/Brisbane': 'Australia', 'Australia/Perth': 'Australia', 'Australia/Adelaide': 'Australia',
    'Europe/Berlin': 'Germany', 'Europe/Paris': 'France', 'Europe/Madrid': 'Spain', 'Europe/Rome': 'Italy', 'Europe/Amsterdam': 'Netherlands',
    'Europe/Brussels': 'Belgium', 'Europe/Zurich': 'Switzerland', 'Europe/Vienna': 'Austria', 'Europe/Stockholm': 'Sweden', 'Europe/Oslo': 'Norway',
    'Europe/Copenhagen': 'Denmark', 'Europe/Helsinki': 'Finland', 'Europe/Dublin': 'Ireland', 'Europe/Lisbon': 'Portugal', 'Europe/Warsaw': 'Poland',
    'Europe/Prague': 'Czechia', 'Europe/Bucharest': 'Romania', 'Europe/Athens': 'Greece', 'Europe/Istanbul': 'Turkey', 'Europe/Moscow': 'Russia', 'Europe/Kiev': 'Ukraine', 'Europe/Kyiv': 'Ukraine',
    'Asia/Dubai': 'UAE', 'Asia/Riyadh': 'Saudi Arabia', 'Asia/Qatar': 'Qatar', 'Asia/Kuwait': 'Kuwait', 'Asia/Muscat': 'Oman', 'Asia/Bahrain': 'Bahrain',
    'Asia/Karachi': 'Pakistan', 'Asia/Dhaka': 'Bangladesh', 'Asia/Colombo': 'Sri Lanka', 'Asia/Kathmandu': 'Nepal', 'Asia/Katmandu': 'Nepal',
    'Asia/Singapore': 'Singapore', 'Asia/Kuala_Lumpur': 'Malaysia', 'Asia/Jakarta': 'Indonesia', 'Asia/Manila': 'Philippines', 'Asia/Bangkok': 'Thailand',
    'Asia/Ho_Chi_Minh': 'Vietnam', 'Asia/Saigon': 'Vietnam', 'Asia/Tokyo': 'Japan', 'Asia/Seoul': 'South Korea', 'Asia/Shanghai': 'China', 'Asia/Hong_Kong': 'Hong Kong', 'Asia/Taipei': 'Taiwan',
    'Africa/Lagos': 'Nigeria', 'Africa/Nairobi': 'Kenya', 'Africa/Cairo': 'Egypt', 'Africa/Johannesburg': 'South Africa', 'Africa/Casablanca': 'Morocco',
    'America/Sao_Paulo': 'Brazil', 'America/Mexico_City': 'Mexico', 'America/Bogota': 'Colombia', 'America/Lima': 'Peru', 'America/Argentina/Buenos_Aires': 'Argentina', 'America/Buenos_Aires': 'Argentina', 'America/Santiago': 'Chile',
    'Pacific/Auckland': 'New Zealand',
  };
  const country = (tz) => (US.test(tz) ? 'United States' : TZ[tz] || (tz === 'unknown' ? 'Unknown' : tz + ' (time zone)'));

  const out = [`Period: ${start} to ${today} (${DAYS} days)`, ''];

  // ---------- 1) own tracker ----------
  try {
    const db = firebase.firestore(), id = firebase.firestore.FieldPath.documentId();
    const snap = await db.collection('d').where(id, '>=', start).where(id, '<=', today + '_').get();
    const S = {};
    for (const h of HOSTS) S[h] = { v: 0, u: 0, s: 0, dev: {}, tz: {} };
    snap.forEach((doc) => {
      const host = HOSTS.find((h) => doc.id.endsWith('_' + h.replace(/\./g, '_')));
      if (!host) return;
      const d = doc.data(), s = S[host];
      s.v += (d.t && d.t.v) || 0; s.u += (d.t && d.t.u) || 0; s.s += (d.t && d.t.s) || 0;
      add(s.dev, d.dev); add(s.tz, d.tz);
    });
    out.push('=== Own tracker (daily unique visitors) ===');
    for (const h of HOSTS) {
      const s = S[h], c = {};
      for (const k in s.tz) { const n = country(dec(k)); c[n] = (c[n] || 0) + s.tz[k]; }
      const tz = Object.values(s.tz).reduce((a, b) => a + b, 0);
      const devT = Object.values(s.dev).reduce((a, b) => a + b, 0);
      out.push('', `${h}: ${s.u} visitors · ${s.s} visits · ${s.v} page views`);
      out.push('  Devices: ' + Object.entries(s.dev).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n} (${pct(n, devT)})`).join(' · '));
      out.push('  Countries:');
      const rows = Object.entries(c).sort((a, b) => b[1] - a[1]);
      rows.slice(0, 15).forEach(([k, n]) => out.push(`    ${k.padEnd(26)} ${String(n).padStart(6)}  ${pct(n, tz)}`));
      console.log('%c' + h + ' · own tracker', 'font-weight:bold');
      console.table(rows.map(([Country, Visitors]) => ({ Country, Visitors, Share: pct(Visitors, tz) })));
    }
  } catch (e) { out.push('Own tracker: failed (' + e.message + '). Are you signed in on admin.codelove.in?'); }

  // ---------- 2) GA4: country × device ----------
  out.push('', '=== Google Analytics 4 (active users, country × device) ===');
  try {
    const g = JSON.parse(localStorage.getItem('cl_google') || '{}');
    if (!g.access || g.exp < Date.now()) throw new Error('Google token missing/expired: open the Google Analytics section once, then run again');
    const api = async (url, body) => {
      const r = await fetch(url, { method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + g.access, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
      const j = await r.json(); if (!r.ok) throw new Error((j.error && j.error.message) || r.status); return j;
    };
    const props = [];
    let pt = '';
    do {
      const j = await api('https://analyticsadmin.googleapis.com/v1beta/accountSummaries?pageSize=200' + (pt ? '&pageToken=' + pt : ''));
      for (const a of j.accountSummaries || []) for (const p of a.propertySummaries || []) props.push(p.property);
      pt = j.nextPageToken || '';
    } while (pt);
    const G = {};
    for (const h of HOSTS) G[h] = {};
    await Promise.all(props.map(async (p) => {
      try {
        const j = await api(`https://analyticsdata.googleapis.com/v1beta/${p}:runReport`, {
          dateRanges: [{ startDate: start, endDate: today }],
          dimensions: [{ name: 'hostName' }, { name: 'country' }, { name: 'deviceCategory' }],
          metrics: [{ name: 'activeUsers' }, { name: 'screenPageViews' }],
          dimensionFilter: { filter: { fieldName: 'hostName', inListFilter: { values: HOSTS } } },
          limit: 10000,
        });
        for (const r of j.rows || []) {
          const [host, ctry, dev] = r.dimensionValues.map((x) => x.value);
          const u = +r.metricValues[0].value, v = +r.metricValues[1].value;
          const row = (G[host][ctry] ||= { users: 0, views: 0, desktop: 0, mobile: 0, tablet: 0 });
          row.users += u; row.views += v; row[dev] = (row[dev] || 0) + u;
        }
      } catch { /* property without access */ }
    }));
    for (const h of HOSTS) {
      const rows = Object.entries(G[h]).sort((a, b) => b[1].users - a[1].users);
      const tot = rows.reduce((a, [, r]) => a + r.users, 0), totV = rows.reduce((a, [, r]) => a + r.views, 0);
      out.push('', `${h}: ${tot} users · ${totV} page views`);
      if (!rows.length) { out.push('  (no GA4 data for this host)'); continue; }
      out.push('  ' + 'Country'.padEnd(22) + 'Users'.padStart(7) + '  Share  ' + 'Views'.padStart(7) + '  Mobile  Desktop  Tablet');
      rows.slice(0, 15).forEach(([k, r]) => out.push('  ' + k.padEnd(22) + String(r.users).padStart(7) + '  ' + pct(r.users, tot).padStart(5) + '  ' + String(r.views).padStart(7) + '  ' + String(r.mobile).padStart(6) + '  ' + String(r.desktop).padStart(7) + '  ' + String(r.tablet).padStart(6)));
      console.log('%c' + h + ' · GA4', 'font-weight:bold');
      console.table(rows.map(([Country, r]) => ({ Country, Users: r.users, Share: pct(r.users, tot), Views: r.views, Mobile: r.mobile, Desktop: r.desktop, Tablet: r.tablet })));
    }
  } catch (e) { out.push('GA4: skipped (' + e.message + ')'); }

  const text = out.join('\n');
  console.log(text);
  try { copy(text); console.log('%cCopied to clipboard. Paste it back to Claude.', 'color:green;font-weight:bold'); } catch { /* copy() only in DevTools */ }
})();
