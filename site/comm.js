/* Community section (#/community, #/community/sites, #/community/site/<host>):
 * Real-time inbox for user feedback, suggestions, bug reports and questions from every *.codelove.in site.
 * Supports viewing user-uploaded images, full public/author reply threads, and replying as "Gowtham · Author" with images. */
(() => {
  'use strict';
  const { $, $$, num, esc, favicon, icon, pageHead, loading, paint, table } = CL;
  const CFG = window.ADMIN_CONFIG || {};
  const SITES = CFG.sites || [];
  const NAMES = CFG.siteNames || {};
  const OWNER = CFG.ownerEmail || '';
  const nameOf = (h) => NAMES[h] || (h ? h.split('.')[0] : '');
  const app = $('#app');
  const EYEBROW = 'Community';

  const CATS = {
    feedback: { label: 'Feedback', cls: 'cat-fb' },
    suggestion: { label: 'Suggestion', cls: 'cat-sg' },
    feature: { label: 'New Feature', cls: 'cat-ft' },
    bug: { label: 'Bug', cls: 'cat-bg' },
    question: { label: 'Question', cls: 'cat-qs' },
  };
  const STATUSES = {
    open: { label: 'Needs reply', cls: 'st-open' },
    replied: { label: 'Replied', cls: 'st-replied' },
    planned: { label: 'Planned', cls: 'st-planned' },
    done: { label: 'Done', cls: 'st-done' },
  };

  let unsub = null;
  let items = [];
  let loaded = false;
  let loadErr = null;
  const repliesMap = new Map(); // msgId -> { loading, list, unsub }
  const pendingImgs = new Map(); // msgId -> string[] (compressed data URLs for reply)
  const listeners = new Set();
  const uiState = { status: 'all', cat: 'all', q: '', confirmDel: null, expanded: new Set(), zoomImg: '' };

  const msOf = (v) => (v && typeof v.toMillis === 'function' ? v.toMillis() : Number(v) || 0);
  function relTime(ms) {
    if (!ms) return 'just now';
    const d = Date.now() - ms;
    if (d < 60e3) return 'just now';
    if (d < 3600e3) return Math.floor(d / 60e3) + 'm ago';
    if (d < 86400e3) return Math.floor(d / 3600e3) + 'h ago';
    if (d < 7 * 86400e3) return Math.floor(d / 86400e3) + 'd ago';
    return new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function exactTime(ms) {
    if (!ms) return '';
    return new Date(ms).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' IST';
  }
  function safeImg(src) {
    return typeof src === 'string' && /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(src) ? src : '';
  }

  function compressImage(file) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type || !file.type.startsWith('image/')) return reject(new Error('Please choose an image file.'));
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read image.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Invalid image file.'));
        img.onload = () => {
          const maxDim = 1024;
          let w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
          if (w > maxDim || h > maxDim) {
            if (w >= h) { h = Math.round((h * maxDim) / w); w = maxDim; }
            else { w = Math.round((w * maxDim) / h); h = maxDim; }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w; canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          let out = canvas.toDataURL('image/webp', 0.78);
          if (!out.startsWith('data:image/webp')) out = canvas.toDataURL('image/jpeg', 0.78);
          let q = 0.65;
          while (out.length > 260000 && q >= 0.35) {
            out = canvas.toDataURL('image/jpeg', q);
            q -= 0.1;
          }
          if (out.length > 275000) return reject(new Error('Image is too large even after compression.'));
          resolve(out);
        };
        img.src = String(reader.result || '');
      };
      reader.readAsDataURL(file);
    });
  }

  function watch() {
    const db = OWN.db(), u = OWN.user();
    if (!db || !u || (OWNER && u.email !== OWNER)) { unwatch(); return; }
    CONTACT.watch();
    if (unsub) return;
    loadErr = null;
    unsub = db.collection('community').orderBy('createdAt', 'desc').limit(500).onSnapshot(
      (snap) => {
        items = snap.docs.map((doc) => {
          const d = doc.data() || {};
          return {
            id: doc.id,
            site: String(d.site || '').toLowerCase(),
            name: String(d.name || 'Visitor'),
            category: String(d.category || 'feedback'),
            topic: String(d.topic || ''),
            message: String(d.message || ''),
            images: Array.isArray(d.images) ? d.images.map(safeImg).filter(Boolean) : [],
            page: String(d.page || ''),
            vid: String(d.vid || ''),
            votes: Number(d.votes || 0),
            replyCount: Number(d.replyCount || 0),
            hidden: !!d.hidden,
            deletedByOwner: !!d.deletedByOwner,
            pinned: !!d.pinned,
            status: String(d.status || (d.reply ? 'replied' : 'open')),
            createdMs: msOf(d.createdAt),
            reply: String(d.reply || ''),
            replyBy: String(d.replyBy || ''),
            repliedMs: msOf(d.repliedAt),
          };
        });
        loaded = true;
        loadErr = null;
        updateBadge();
        listeners.forEach((f) => f());
      },
      (err) => {
        loaded = true;
        loadErr = err;
        listeners.forEach((f) => f());
      },
    );
  }
  function unwatch() {
    CONTACT.unwatch();
    if (unsub) unsub();
    unsub = null;
    repliesMap.forEach((r) => { if (r.unsub) r.unsub(); });
    repliesMap.clear();
    items = [];
    loaded = false;
    updateBadge();
  }

  function ensureRepliesWatch(msgId, onUpdate) {
    if (repliesMap.has(msgId)) return;
    const db = OWN.db();
    const entry = { loading: true, list: [], unsub: null };
    repliesMap.set(msgId, entry);
    entry.unsub = db.collection('community').doc(msgId).collection('replies').orderBy('createdAt', 'asc').onSnapshot(
      (snap) => {
        entry.loading = false;
        entry.list = snap.docs.map((d) => {
          const x = d.data() || {};
          return {
            id: d.id,
            name: String(x.name || 'Visitor'),
            isAuthor: !!x.isAuthor,
            message: String(x.message || ''),
            images: Array.isArray(x.images) ? x.images.map(safeImg).filter(Boolean) : [],
            hidden: !!x.hidden,
            createdMs: msOf(x.createdAt),
          };
        });
        onUpdate();
      },
      () => { entry.loading = false; onUpdate(); },
    );
  }

  function openCount(site) {
    return items.filter((m) => !m.hidden && m.status === 'open' && (!site || m.site === site)).length;
  }
  function updateBadge() {
    const u = OWN.user();
    const mine = u && (!OWNER || u.email === OWNER);
    const community = mine ? openCount() : 0, contact = mine ? CONTACT.openCount() : 0;
    // the rail icon counts both, the two pages in the panel count their own
    for (const [sel, n] of [['[data-comm-open]', community], ['[data-contact-open]', contact], ['[data-inbox-open]', community + contact]]) {
      document.querySelectorAll(sel).forEach((b) => {
        b.hidden = !n;
        b.textContent = num(n);
      });
    }
  }

  async function updateDoc(id, patch) {
    await OWN.db().collection('community').doc(id).update(patch);
  }
  async function deleteDoc(id) {
    const db = OWN.db();
    const docRef = db.collection('community').doc(id);
    const snap = await docRef.collection('replies').get();
    if (!snap.empty) {
      const batch = db.batch();
      snap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
    await docRef.delete();
  }
  function siteCommunityUrl(host) {
    return `https://${host}/community`;
  }

  function renderInbox(alive, site) {
    if (!alive()) return;
    const scoped = site ? items.filter((m) => m.site === site) : items;
    const counts = {
      all: scoped.filter((m) => !m.hidden).length,
      open: scoped.filter((m) => !m.hidden && m.status === 'open').length,
      replied: scoped.filter((m) => !m.hidden && m.status === 'replied').length,
      planned: scoped.filter((m) => !m.hidden && m.status === 'planned').length,
      done: scoped.filter((m) => !m.hidden && m.status === 'done').length,
      pinned: scoped.filter((m) => !m.hidden && m.pinned).length,
      hidden: scoped.filter((m) => m.hidden).length,
    };

    const q = uiState.q.trim().toLowerCase();
    const filtered = scoped.filter((m) => {
      if (uiState.status === 'hidden') { if (!m.hidden) return false; }
      else {
        if (m.hidden) return false;
        if (uiState.status === 'pinned' && !m.pinned) return false;
        else if (uiState.status !== 'all' && uiState.status !== 'pinned' && m.status !== uiState.status) return false;
      }
      if (uiState.cat === 'rated') {
        if (!/^★[1-5]\b/.test(m.topic || '')) return false;
      } else if (uiState.cat !== 'all' && m.category !== uiState.cat) return false;
      if (q) {
        const hay = `${m.site} ${nameOf(m.site)} ${m.name} ${m.topic} ${m.page} ${m.message} ${m.reply}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const bySite = {};
    items.forEach((m) => {
      if (m.hidden) return;
      const b = (bySite[m.site] ||= { total: 0, open: 0 });
      b.total++;
      if (m.status === 'open') b.open++;
    });
    const activeSites = [...new Set([...SITES, ...Object.keys(bySite)])].filter((h) => bySite[h] || h === site);

    const titleHtml = site
      ? `${favicon(site)}<span>${esc(nameOf(site))}</span> <a class="comm-ext" href="${esc(siteCommunityUrl(site))}" target="_blank" rel="noopener" title="Open live community page">${esc(site)}${icon('ext')}</a>`
      : 'All websites';
    const sub = site
      ? `${num(counts.all)} messages · ${num(counts.open)} awaiting reply · replies post as Gowtham · Author on ${site}`
      : `${num(counts.all)} messages across ${num(Object.keys(bySite).length)} active sites · ${num(counts.open)} awaiting reply`;

    const headActions = site
      ? `<div class="ph-actions"><a class="btn" href="${esc(siteCommunityUrl(site))}" target="_blank" rel="noopener">${icon('ext')}Open site page</a><a class="btn" href="${CL.link({ src: 'comm', tab: 'overview' })}">All sites</a></div>`
      : `<div class="ph-actions"><a class="btn" href="${CL.link({ src: 'comm', tab: 'sites' })}">${icon('globe')}By site</a></div>`;

    const siteChips = activeSites.length ? `
      <div class="chips comm-site-chips">
        <a class="chip" href="${CL.link({ src: 'comm', tab: 'overview' })}" aria-pressed="${!site}">All sites <span class="chip-n">${num(items.filter((m) => !m.hidden).length)}</span></a>
        ${activeSites.map((h) => {
          const st = bySite[h] || { total: 0, open: 0 };
          return `<a class="chip" href="${CL.link({ src: 'comm', tab: 'overview', site: h })}" aria-pressed="${site === h}">
            ${favicon(h)}<span>${esc(nameOf(h))}</span>
            ${st.open ? `<span class="chip-n warn">${num(st.open)}</span>` : `<span class="chip-n">${num(st.total)}</span>`}
          </a>`;
        }).join('')}
      </div>` : '';

    const kpis = `
      <div class="stat-grid comm-stats">
        <div class="stat"><div class="stat-label">Total visible</div><div class="stat-value">${num(counts.all)}</div></div>
        <div class="stat ${counts.open ? 'comm-stat-warn' : ''}"><div class="stat-label">Needs reply</div><div class="stat-value">${num(counts.open)}</div></div>
        <div class="stat"><div class="stat-label">Replied</div><div class="stat-value">${num(counts.replied)}</div></div>
        <div class="stat"><div class="stat-label">Planned / Done</div><div class="stat-value">${num(counts.planned + counts.done)}</div></div>
        <div class="stat"><div class="stat-label">Hidden</div><div class="stat-value">${num(counts.hidden)}</div></div>
      </div>`;

    const statusTabs = [
      ['all', 'All', counts.all],
      ['open', 'Needs reply', counts.open],
      ['replied', 'Replied', counts.replied],
      ['planned', 'Planned', counts.planned],
      ['done', 'Done', counts.done],
      ['pinned', 'Pinned', counts.pinned],
      ['hidden', 'Hidden', counts.hidden],
    ];
    const catTabs = [['all', 'All types'], ['rated', '★ Rated'], ['feedback', 'Feedback'], ['suggestion', 'Suggestion'], ['bug', 'Bug'], ['question', 'Question']];

    const filtersBar = `
      <section class="card comm-toolbar">
        <div class="comm-tabs" role="tablist" aria-label="Status filter">
          ${statusTabs.map(([k, l, n]) => `<button type="button" class="chip" data-st="${k}" aria-pressed="${uiState.status === k}">${esc(l)}<span class="chip-n">${num(n)}</span></button>`).join('')}
        </div>
        <div class="comm-filter-row">
          <div class="comm-cats">
            ${catTabs.map(([k, l]) => `<button type="button" class="chip" data-cat="${k}" aria-pressed="${uiState.cat === k}">${esc(l)}</button>`).join('')}
          </div>
          <label class="pop-search comm-search">${icon('search')}<input type="search" id="commSearch" placeholder="Search messages, names, replies…" value="${esc(uiState.q)}" autocomplete="off"></label>
        </div>
      </section>`;

    const listHtml = filtered.length ? `<div class="comm-list">${filtered.map(renderCard).join('')}</div>` : `
      <section class="card"><p class="empty">${loadErr ? `Failed to load messages: ${esc(loadErr.message)}` : 'No community messages match these filters yet.'}</p></section>`;

    const zoomHtml = uiState.zoomImg ? `
      <div class="comm-lightbox" id="commZoom" role="dialog" aria-label="Image preview">
        <button type="button" class="comm-lb-close" id="commZoomClose" aria-label="Close">×</button>
        <img src="${esc(uiState.zoomImg)}" alt="Uploaded attachment">
      </div>` : '';

    paint((site ? `<a class="crumb" href="${CL.link({ src: 'comm', tab: 'overview' })}">← All sites</a>` : '') +
      pageHead(EYEBROW, titleHtml, sub, headActions) + siteChips + kpis + filtersBar + listHtml + zoomHtml);

    wireInboxEvents(alive, site);
  }

  function renderCard(m) {
    const cat = CATS[m.category] || { label: m.category, cls: '' };
    const st = STATUSES[m.status] || STATUSES.open;
    const confirming = uiState.confirmDel === m.id;
    const replyStatus = m.status === 'open' ? 'replied' : m.status;
    const imgs = pendingImgs.get(m.id) || [];
    const threadOpen = uiState.expanded.has(m.id);
    const thread = repliesMap.get(m.id);
    const totalReplies = Math.max(m.replyCount || 0, thread ? thread.list.length : 0, m.reply ? 1 : 0);

    const starMatch = (m.topic || '').match(/^★([1-5])(?:\s*·\s*(.*))?$/);
    const topicBadge = starMatch
      ? `<span class="comm-badge comm-star">${'★'.repeat(Number(starMatch[1]))} ${starMatch[1]}/5</span>${starMatch[2] ? `<span class="comm-badge comm-topic">${esc(starMatch[2])}</span>` : ''}`
      : (m.topic ? `<span class="comm-badge comm-topic">${esc(m.topic)}</span>` : '');
    const liveItemUrl = m.page && /^\/(game|play)\//.test(m.page)
      ? `https://${m.site}${m.page}#game-reviews`
      : siteCommunityUrl(m.site);
    const liveItemLabel = m.page && /^\/(game|play)\//.test(m.page) ? 'Open game page ↗' : `View on ${m.site} ↗`;

    return `
      <article class="card comm-card${m.hidden ? ' is-hidden' : ''}${m.pinned ? ' is-pinned' : ''}" data-id="${esc(m.id)}">
        <div class="comm-head">
          <div class="comm-meta">
            <a class="comm-site-tag" href="${CL.link({ src: 'comm', tab: 'overview', site: m.site })}" title="Filter to ${esc(m.site)}">${favicon(m.site)}<span>${esc(nameOf(m.site))}</span></a>
            <span class="comm-badge ${cat.cls}">${esc(cat.label)}</span>
            ${topicBadge}
            <span class="comm-badge ${st.cls}">${esc(st.label)}</span>
            ${m.pinned ? '<span class="comm-badge comm-pin">Pinned</span>' : ''}
            ${m.deletedByOwner ? '<span class="comm-badge comm-hid">Deleted by user</span>' : m.hidden ? '<span class="comm-badge comm-hid">Hidden</span>' : ''}
          </div>
          <div class="comm-actions">
            <span class="comm-votes" title="Upvotes">▲ ${num(m.votes)}</span>
            <button type="button" class="btn sm" data-act="pin">${m.pinned ? 'Unpin' : 'Pin'}</button>
            <button type="button" class="btn sm" data-act="hide">${m.hidden ? 'Unhide' : 'Hide'}</button>
            ${confirming
              ? `<button type="button" class="btn sm danger-btn" data-act="del-yes">Confirm delete</button><button type="button" class="btn sm" data-act="del-no">Cancel</button>`
              : `<button type="button" class="btn sm" data-act="del">Delete</button>`}
          </div>
        </div>

        <div class="comm-author">
          <b>${esc(m.name)}</b>
          <span class="note" title="${esc(exactTime(m.createdMs))}">${esc(relTime(m.createdMs))}</span>
          ${m.page ? `<span class="note">· from <code>${esc(m.page)}</code></span>` : ''}
          <a class="note comm-ext-sm" href="${esc(liveItemUrl)}" target="_blank" rel="noopener">${esc(liveItemLabel)}</a>
        </div>

        <div class="comm-body">${esc(m.message)}</div>

        ${m.images.length ? `<div class="comm-imgs">${m.images.map((src) => `<button type="button" class="comm-img-btn" data-zoom="${esc(src)}"><img src="${esc(src)}" alt="Attachment from ${esc(m.name)}"></button>`).join('')}</div>` : ''}

        <div class="comm-thread-bar">
          <button type="button" class="btn sm" data-act="toggle-thread">
            ${threadOpen ? 'Hide replies' : `Replies (${num(totalReplies)})`}
          </button>
          ${m.reply && !threadOpen ? `<span class="note">Latest Author reply: “${esc(m.reply.slice(0, 70))}${m.reply.length > 70 ? '…' : ''}”</span>` : ''}
        </div>

        ${threadOpen ? `
          <div class="comm-thread">
            ${thread && thread.loading ? '<p class="note">Loading replies…</p>' :
              thread && thread.list.length ? thread.list.map((r) => `
                <div class="comm-t-item${r.isAuthor ? ' is-author' : ''}${r.hidden ? ' is-hidden' : ''}">
                  <div class="comm-t-head">
                    <span class="comm-t-who">
                      <b>${esc(r.isAuthor ? 'Gowtham' : r.name)}</b>
                      ${r.isAuthor ? '<span class="comm-author-pill">Author</span>' : ''}
                      ${r.hidden ? '<span class="comm-badge comm-hid">Hidden</span>' : ''}
                    </span>
                    <span class="note">${esc(relTime(r.createdMs))}</span>
                    <div class="comm-t-acts">
                      <button type="button" class="btn sm" data-ract="hide" data-rid="${esc(r.id)}">${r.hidden ? 'Unhide' : 'Hide'}</button>
                      <button type="button" class="btn sm" data-ract="del" data-rid="${esc(r.id)}">Delete</button>
                    </div>
                  </div>
                  <div class="comm-reply-text">${esc(r.message)}</div>
                  ${r.images.length ? `<div class="comm-imgs">${r.images.map((src) => `<button type="button" class="comm-img-btn" data-zoom="${esc(src)}"><img src="${esc(src)}" alt="Reply image"></button>`).join('')}</div>` : ''}
                </div>`).join('') :
              m.reply ? `
                <div class="comm-t-item is-author">
                  <div class="comm-t-head">
                    <span class="comm-t-who"><b>Gowtham</b><span class="comm-author-pill">Author</span></span>
                    <span class="note">${m.repliedMs ? esc(relTime(m.repliedMs)) : ''}</span>
                  </div>
                  <div class="comm-reply-text">${esc(m.reply)}</div>
                </div>` : '<p class="note">No replies yet.</p>'}
          </div>` : ''}

        <form class="comm-reply-form" data-id="${esc(m.id)}">
          <textarea name="reply" rows="2" maxlength="1500" placeholder="Reply as Gowtham · Author on ${esc(m.site)}…"></textarea>
          ${imgs.length ? `<div class="comm-imgs">${imgs.map((src, idx) => `<div class="comm-img-wrap"><img src="${esc(src)}" alt="Preview"><button type="button" data-rm-img="${idx}" aria-label="Remove image">×</button></div>`).join('')}</div>` : ''}
          <div class="comm-reply-foot">
            <label class="comm-st-pick">Status
              <select name="status">
                <option value="replied"${replyStatus === 'replied' ? ' selected' : ''}>Replied</option>
                <option value="planned"${replyStatus === 'planned' ? ' selected' : ''}>Planned</option>
                <option value="done"${replyStatus === 'done' ? ' selected' : ''}>Done</option>
                <option value="open"${m.status === 'open' ? '' : ''}>Open</option>
              </select>
            </label>
            <label class="btn sm comm-file-btn">
              <input type="file" accept="image/*" multiple data-add-img="${esc(m.id)}" hidden>
              + Attach image (${imgs.length}/2)
            </label>
            <div class="comm-reply-btns">
              <button type="submit" class="btn sm primary">Send as Gowtham · Author</button>
            </div>
          </div>
        </form>
      </article>`;
  }

  function wireInboxEvents(alive, site) {
    $$('.comm-tabs [data-st]', app).forEach((b) => { b.onclick = () => { uiState.status = b.dataset.st; renderInbox(alive, site); }; });
    $$('.comm-cats [data-cat]', app).forEach((b) => { b.onclick = () => { uiState.cat = b.dataset.cat; renderInbox(alive, site); }; });
    const srch = $('#commSearch', app);
    if (srch) {
      srch.oninput = () => {
        const pos = srch.selectionStart;
        uiState.q = srch.value;
        renderInbox(alive, site);
        const next = $('#commSearch', app);
        if (next) { next.focus({ preventScroll: true }); try { next.setSelectionRange(pos, pos); } catch {} }
      };
    }
    const zClose = $('#commZoomClose', app), zBg = $('#commZoom', app);
    if (zClose) zClose.onclick = () => { uiState.zoomImg = ''; renderInbox(alive, site); };
    if (zBg) zBg.onclick = (e) => { if (e.target === zBg) { uiState.zoomImg = ''; renderInbox(alive, site); } };

    $$('.comm-card', app).forEach((card) => {
      const id = card.dataset.id;
      const item = items.find((x) => x.id === id);
      if (!item) return;

      card.addEventListener('click', async (e) => {
        const z = e.target.closest('[data-zoom]');
        if (z) { uiState.zoomImg = z.dataset.zoom; renderInbox(alive, site); return; }

        const rm = e.target.closest('[data-rm-img]');
        if (rm) {
          const list = (pendingImgs.get(id) || []).slice();
          list.splice(+rm.dataset.rmImg, 1);
          pendingImgs.set(id, list);
          renderInbox(alive, site);
          return;
        }

        const rBtn = e.target.closest('[data-ract]');
        if (rBtn) {
          const rid = rBtn.dataset.rid, rAct = rBtn.dataset.ract;
          const ref = OWN.db().collection('community').doc(id).collection('replies').doc(rid);
          if (rAct === 'del') {
            rBtn.disabled = true;
            await ref.delete().catch((err) => alert(err.message));
          } else if (rAct === 'hide') {
            const t = repliesMap.get(id)?.list.find((x) => x.id === rid);
            if (t) { rBtn.disabled = true; await ref.update({ hidden: !t.hidden }).catch((err) => alert(err.message)); }
          }
          return;
        }

        const btn = e.target.closest('[data-act]');
        if (!btn) return;
        const act = btn.dataset.act;
        if (act === 'pin') {
          btn.disabled = true;
          await updateDoc(id, { pinned: !item.pinned }).catch((err) => alert(err.message));
        } else if (act === 'hide') {
          btn.disabled = true;
          await updateDoc(id, { hidden: !item.hidden }).catch((err) => alert(err.message));
        } else if (act === 'del') {
          uiState.confirmDel = id;
          renderInbox(alive, site);
        } else if (act === 'del-no') {
          uiState.confirmDel = null;
          renderInbox(alive, site);
        } else if (act === 'del-yes') {
          btn.disabled = true;
          uiState.confirmDel = null;
          await deleteDoc(id).catch((err) => alert(err.message));
        } else if (act === 'toggle-thread') {
          if (uiState.expanded.has(id)) uiState.expanded.delete(id);
          else {
            uiState.expanded.add(id);
            ensureRepliesWatch(id, () => { if (alive()) renderInbox(alive, site); });
          }
          renderInbox(alive, site);
        }
      });

      const fileIn = card.querySelector('[data-add-img]');
      if (fileIn) {
        fileIn.onchange = async () => {
          const files = [...(fileIn.files || [])].slice(0, 2 - (pendingImgs.get(id) || []).length);
          const cur = (pendingImgs.get(id) || []).slice();
          for (const f of files) {
            try { cur.push(await compressImage(f)); }
            catch (err) { alert(err.message || 'Could not attach image'); }
          }
          pendingImgs.set(id, cur.slice(0, 2));
          renderInbox(alive, site);
        };
      }

      const form = $('.comm-reply-form', card);
      if (form) {
        form.onsubmit = async (e) => {
          e.preventDefault();
          const replyText = form.reply.value.trim();
          const imgs = pendingImgs.get(id) || [];
          const st = form.status.value;
          if (!replyText && !imgs.length) { form.reply.focus(); return; }
          const sub = $('button[type="submit"]', form);
          if (sub) { sub.disabled = true; sub.textContent = 'Sending…'; }
          const db = OWN.db();
          const rid = ('r_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8)).replace(/[^a-zA-Z0-9_-]/g, '');
          try {
            await db.collection('community').doc(id).collection('replies').doc(rid).set({
              site: item.site,
              name: 'Gowtham',
              isAuthor: true,
              message: replyText || 'Shared an image',
              images: imgs,
              vid: 'author',
              hidden: false,
              createdAt: firebase.firestore.FieldValue.serverTimestamp(),
            });
            await db.collection('community').doc(id).update({
              reply: replyText || 'Shared an image',
              replyBy: 'Gowtham · Author',
              repliedAt: firebase.firestore.FieldValue.serverTimestamp(),
              status: st === 'open' ? 'replied' : st,
              replyCount: firebase.firestore.FieldValue.increment(1),
            });
            pendingImgs.delete(id);
            uiState.expanded.add(id);
            ensureRepliesWatch(id, () => { if (alive()) renderInbox(alive, site); });
          } catch (err) {
            alert('Could not send reply: ' + err.message);
            if (sub) { sub.disabled = false; sub.textContent = 'Send as Gowtham · Author'; }
          }
        };
      }
    });
  }

  function renderSites(alive) {
    if (!alive()) return;
    const map = {};
    SITES.forEach((h) => { map[h] = { host: h, name: nameOf(h), total: 0, open: 0, replied: 0, bugs: 0, suggestions: 0, lastMs: 0 }; });
    items.forEach((m) => {
      if (m.hidden) return;
      const r = (map[m.site] ||= { host: m.site, name: nameOf(m.site), total: 0, open: 0, replied: 0, bugs: 0, suggestions: 0, lastMs: 0 });
      r.total++;
      if (m.status === 'open') r.open++;
      else r.replied++;
      if (m.category === 'bug') r.bugs++;
      if (m.category === 'suggestion') r.suggestions++;
      if (m.createdMs > r.lastMs) r.lastMs = m.createdMs;
    });
    const rows = Object.values(map).sort((a, b) => b.open - a.open || b.total - a.total || a.host.localeCompare(b.host));
    paint(pageHead(EYEBROW, 'By website', `${rows.length} sites · separate community boards & replies`, `<div class="ph-actions"><a class="btn" href="${CL.link({ src: 'comm', tab: 'overview' })}">All messages</a></div>`) +
      '<section class="card dash-sites"><div class="tbl"></div></section>');
    table($('.tbl', app), [
      { key: 'host', label: 'Website', html: (r) => `<a class="site-cell" href="${CL.link({ src: 'comm', tab: 'overview', site: r.host })}">${favicon(r.host)}<span><b>${esc(r.name)}</b><span class="note">${esc(r.host)}</span></span></a>` },
      { key: 'open', label: 'Needs reply', num: true, html: (r) => r.open ? `<span class="comm-badge st-open">${num(r.open)}</span>` : '<span class="muted">0</span>' },
      { key: 'total', label: 'Visible', num: true, fmt: num, bar: true },
      { key: 'replied', label: 'Replied / Done', num: true, fmt: num },
      { key: 'suggestions', label: 'Suggestions', num: true, fmt: num },
      { key: 'bugs', label: 'Bugs', num: true, fmt: num },
      { key: 'lastMs', label: 'Latest', html: (r) => r.lastMs ? `<span title="${esc(exactTime(r.lastMs))}">${esc(relTime(r.lastMs))}</span>` : '<span class="muted">–</span>' },
      { key: 'live', label: 'Live page', html: (r) => `<a class="btn sm" href="${esc(siteCommunityUrl(r.host))}" target="_blank" rel="noopener">Open ↗</a>` },
    ], rows, { sort: 'open' });
  }

  let activeRender = null;
  async function route({ alive, site, tab }) {
    OWN.init();
    const u = await OWN.authReady();
    if (!alive()) return;
    if (!u) return OWN.viewSignIn();
    if (OWNER && u.email !== OWNER) return OWN.viewSignIn(`${u.email} is not allowed. Sign out (top right) and use ${OWNER}.`);
    if (tab === 'contact') { activeRender = null; watch(); return CONTACT.render(alive, site); }
    if (tab === 'reviews') { activeRender = null; return REVIEWS.render(alive); }
    watch();
    if (!loaded) loading('Loading community messages…');
    const draw = () => {
      if (!alive()) { listeners.delete(draw); return; }
      if (!loaded) return;
      if (tab === 'sites') renderSites(alive);
      else renderInbox(alive, site);
    };
    activeRender = draw;
    listeners.add(draw);
    draw();
  }

  window.COMM = {
    route,
    watch,
    unwatch,
    stop: () => { if (activeRender) listeners.delete(activeRender); activeRender = null; },
    clear: () => {},
    updateBadge,
    openCount,
  };
})();
