/* Inbox (#/inbox): private messages sent from the contact form of the sites.
 * contact/{id} = { site, name, email, topic, message, status: 'new' | 'done', createdAt }
 * Visitors can only add one; only the owner can read, mark or delete them. Replies go out by email. */
(() => {
  'use strict';
  const { $, $$, num, esc, favicon, icon, pageHead, loading, paint } = CL;
  const CFG = window.ADMIN_CONFIG || {};
  const NAMES = CFG.siteNames || {};
  const nameOf = (h) => NAMES[h] || h;
  const OWNER = CFG.ownerEmail || '';
  const app = $('#app');

  let unsub = null, items = [], loaded = false, loadErr = null, redraw = null;
  const ui = { status: 'new', q: '', confirmDel: null };

  function changed() {
    updateBadge();
    if (redraw) redraw();
  }
  // called by app.js whenever the sign-in changes
  function watch() {
    const db = OWN.db(), u = OWN.user();
    if (!db || !u || (OWNER && u.email !== OWNER)) { unwatch(); return; }
    if (unsub) return;
    loadErr = null;
    unsub = db.collection('contact').orderBy('createdAt', 'desc').limit(500).onSnapshot((snap) => {
      items = snap.docs.map((doc) => {
        const d = doc.data({ serverTimestamps: 'estimate' }) || {};
        return {
          id: doc.id,
          site: String(d.site || '').toLowerCase(),
          name: String(d.name || ''),
          email: String(d.email || ''),
          topic: String(d.topic || ''),
          message: String(d.message || ''),
          done: d.status === 'done',
          at: d.createdAt && d.createdAt.toDate ? d.createdAt.toDate() : null,
        };
      });
      loaded = true;
      loadErr = null;
      changed();
    }, (err) => {
      // the listener is dead after an error, so opening the page again starts a new one
      unsub = null;
      loaded = true;
      loadErr = err;
      changed();
    });
  }
  function unwatch() {
    if (unsub) unsub();
    unsub = null;
    items = [];
    loaded = false;
    updateBadge();
  }
  function updateBadge() {
    const u = OWN.user(), n = u && (!OWNER || u.email === OWNER) ? items.filter((m) => !m.done).length : 0;
    document.querySelectorAll('[data-inbox-open]').forEach((b) => { b.hidden = !n; b.textContent = num(n); });
  }

  const when = (d) => (d ? d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
  function replyLink(m) {
    const quoted = m.message.slice(0, 1000).split('\n').map((l) => '> ' + l).join('\n');
    return `mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent(`Re: your message to ${nameOf(m.site)}`)}&body=${encodeURIComponent(`Hi ${m.name},\n\n\n\n${quoted}`)}`;
  }

  function card(m) {
    return `<article class="card comm-card" data-id="${esc(m.id)}">
      <div class="comm-head">
        <div class="comm-meta">
          <a class="comm-site-tag" href="${CL.link({ src: 'comm', tab: 'contact', site: m.site })}">${favicon(m.site)}<span>${esc(nameOf(m.site))}</span></a>
          ${m.topic ? `<span class="comm-badge comm-topic">${esc(m.topic)}</span>` : ''}
          <span class="comm-badge ${m.done ? 'st-done' : 'st-open'}">${m.done ? 'Done' : 'New'}</span>
        </div>
        <span class="note">${esc(when(m.at))}</span>
      </div>
      <div class="comm-author"><b>${esc(m.name)}</b><a href="mailto:${esc(encodeURIComponent(m.email))}">${esc(m.email)}</a></div>
      <div class="comm-body">${esc(m.message)}</div>
      <div class="comm-actions">
        <a class="btn sm primary" href="${esc(replyLink(m))}">${icon('mail')}Reply by email</a>
        <button type="button" class="btn sm" data-act="copy">Copy email</button>
        <button type="button" class="btn sm" data-act="done">${m.done ? 'Mark as new' : 'Mark as done'}</button>
        ${ui.confirmDel === m.id
          ? '<button type="button" class="btn sm danger-btn" data-act="del-yes">Confirm delete</button><button type="button" class="btn sm" data-act="del-no">Cancel</button>'
          : '<button type="button" class="btn sm" data-act="del">Delete</button>'}
      </div>
    </article>`;
  }

  function draw(site) {
    const scoped = site ? items.filter((m) => m.site === site) : items;
    const count = { new: scoped.filter((m) => !m.done).length, done: scoped.filter((m) => m.done).length, all: scoped.length };
    const q = ui.q.trim().toLowerCase();
    const list = scoped.filter((m) => (ui.status === 'all' || m.done === (ui.status === 'done'))
      && (!q || `${m.site} ${nameOf(m.site)} ${m.name} ${m.email} ${m.topic} ${m.message}`.toLowerCase().includes(q)));
    const empty = loadErr ? `Could not load the messages: ${esc(loadErr.message)}`
      : q ? 'No message matches your search.'
        : ui.status === 'new' ? 'No new messages.' : 'No messages here yet.';
    const old = $('#ctSearch', app), pos = old && document.activeElement === old ? old.selectionStart : -1;

    paint((site ? `<a class="crumb" href="${CL.link({ src: 'comm', tab: 'contact' })}">← All sites</a>` : '')
      + pageHead('Inbox', site ? `${favicon(site)}<span>${esc(nameOf(site))}</span>` : 'Contact messages', `${num(count.new)} new · ${num(count.all)} in total · sent from the contact form, only you can see them`)
      + `<section class="card comm-toolbar"><div class="comm-filter-row">
          <div class="comm-tabs">${[['new', 'New'], ['done', 'Done'], ['all', 'All']].map(([k, l]) => `<button type="button" class="chip" data-st="${k}" aria-pressed="${ui.status === k}">${l}<span class="chip-n">${num(count[k])}</span></button>`).join('')}</div>
          <label class="pop-search comm-search">${icon('search')}<input type="search" id="ctSearch" placeholder="Search name, email or message" aria-label="Search contact messages" value="${esc(ui.q)}" autocomplete="off"></label>
        </div></section>`
      + (list.length ? `<div class="comm-list" id="ctList">${list.map(card).join('')}</div>` : `<section class="card"><p class="empty">${empty}</p></section>`));

    $$('[data-st]', app).forEach((b) => { b.onclick = () => { ui.status = b.dataset.st; draw(site); }; });
    const srch = $('#ctSearch', app);
    srch.oninput = () => { ui.q = srch.value; draw(site); };
    if (pos >= 0) { srch.focus({ preventScroll: true }); srch.setSelectionRange(pos, pos); }

    const box = $('#ctList', app);
    if (box) box.onclick = async (e) => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const id = btn.closest('[data-id]').dataset.id, act = btn.dataset.act;
      const m = items.find((x) => x.id === id);
      if (!m) return;
      const ref = OWN.db().collection('contact').doc(id);
      try {
        if (act === 'copy') { await navigator.clipboard.writeText(m.email); btn.textContent = 'Copied'; }
        else if (act === 'done') await ref.update({ status: m.done ? 'new' : 'done' });
        else if (act === 'del-yes') { ui.confirmDel = null; await ref.delete(); }
        else { ui.confirmDel = act === 'del' ? id : null; draw(site); }
      } catch (err) { alert('That did not work: ' + err.message); }
    };
  }

  function render(alive, site) {
    redraw = () => {
      if (!alive()) { redraw = null; return; }
      if (loaded) draw(site);
    };
    watch();
    if (!loaded) loading('Loading contact messages…');
    redraw();
  }

  async function route({ alive, site }) {
    OWN.init();
    const u = await OWN.authReady();
    if (!alive()) return;
    if (!u) return OWN.viewSignIn();
    if (OWNER && u.email !== OWNER) return OWN.viewSignIn(`${u.email} is not allowed. Sign out (top right) and use ${OWNER}.`);
    render(alive, site);
  }

  window.INBOX = { route, watch, unwatch, updateBadge, stop: () => { redraw = null; }, clear: () => {} };
})();
