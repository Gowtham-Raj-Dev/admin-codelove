/* Network & Floater manager (#/network): controls the floating CodeLove icon,
 * community websites box, and footer network links across all *.codelove.in sites.
 * Stored in Firestore mt/codelove_network (owner-write, public single-doc get for t.js). */
(() => {
  'use strict';
  const { $, esc, icon, favicon, pageHead, loading, paint, el } = CL;
  const CFG = window.ADMIN_CONFIG || {};
  const NAMES = CFG.siteNames || {};
  const SITES = CFG.sites || [];
  const DOC_ID = 'codelove_network';
  const EYEBROW = 'Ecosystem Control';

  const DEFAULT_META = {
    'codelove.in': ['CodeLove', 'Hub', 'Main hub · all free creator & dev tools'],
    'icons.codelove.in': ['VectorIcons', 'Design', '4,100+ SVG icons, CSS loaders & UI blocks'],
    'hdri.codelove.in': ['HDRI Studio', '3D', '640+ free CC0 3D skies & lighting rigs'],
    'pbr-textures.codelove.in': ['PBR Textures', '3D', '1,080+ seamless PBR textures & 3D studio'],
    'models.codelove.in': ['3D Models', '3D', 'Free .GLB / .GLTF 3D models for Blender & web'],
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
      const mapped = rawSites.map((it) => ({
        h: String(it.h || '').trim().toLowerCase(),
        n: String(it.n || '').trim() || String(it.h || '').split('.')[0],
        c: String(it.c || 'Tools').trim(),
        d: String(it.d || '').trim(),
        fl: it.fl !== false,
        ft: it.ft !== false,
      })).filter((x) => x.h);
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
      s: st.s.map((x) => ({
        h: x.h,
        n: String(x.n || x.h).slice(0, 40),
        c: String(x.c || 'Tools').slice(0, 20),
        d: String(x.d || '').slice(0, 75),
        fl: !!x.fl,
        ft: !!x.ft,
      })),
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

  async function route({ alive, tab }) {
    OWN.init();
    const db = OWN.db();
    if (!db) { paint(`<div class="error">${icon('alert')}<div>Firebase config missing.</div></div>`, false); return; }
    const user = await OWN.authReady();
    if (!alive()) return;
    if (!user) return OWN.viewSignIn();
    if ((CFG.ownerEmail || '') && user.email !== CFG.ownerEmail) {
      return OWN.viewSignIn(`${user.email} is not allowed. Sign in with ${CFG.ownerEmail}.`);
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
    // Merge any newly configured sites from config.js automatically in UI (pending Save)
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
      const headWrap = el('div', '', pageHead(EYEBROW, 'CodeLove Ecosystem · Floater & Footer', `Live control across all ${st.s.length} websites · updates take effect without rebuilding sites`)
        + (missingFromSaved.length && !savedDoc ? `<div class="banner">${icon('info')}<div>Showing default list of ${st.s.length} CodeLove websites. Press <b>Save &amp; Publish Live</b> once to write live controls to Firestore.</div></div>` : ''));
      while (headWrap.firstChild) frag.appendChild(headWrap.firstChild);

      // Master Controls Card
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

      // Live Preview Card + Add Website Card side by side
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

      // All Websites Table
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
                <th class="num">Floater</th>
                <th class="num">Footer</th>
                <th class="num">Order</th>
              </tr>
            </thead>
            <tbody>
              ${filtered.map((item) => {
                const realIdx = st.s.indexOf(item);
                const isCustom = !SITES.includes(item.h);
                return `<tr data-i="${realIdx}">
                  <td data-label="Website">
                    <span class="site-cell">${favicon(item.h)}
                      <span class="net-site-fields">
                        <input type="text" class="net-mini-inp net-name" value="${esc(item.n)}" aria-label="Name">
                        <a href="https://${esc(item.h)}" target="_blank" rel="noopener" class="note block">${esc(item.h)}</a>
                      </span>
                    </span>
                  </td>
                  <td data-label="Category"><input type="text" class="net-mini-inp net-cat" value="${esc(item.c)}" aria-label="Category"></td>
                  <td data-label="Description"><input type="text" class="net-mini-inp net-desc" value="${esc(item.d)}" maxlength="75" aria-label="Description"></td>
                  <td class="num" data-label="Floater"><button type="button" class="btn sm net-tog-fl ${item.fl ? 'primary' : ''}">${item.fl ? 'ON' : 'OFF'}</button></td>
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

      // Events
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
          st.s.unshift({ h, n, c, d, fl: true, ft: true });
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

  window.NET = { route, clear: () => {}, stop: () => {} };
})();
