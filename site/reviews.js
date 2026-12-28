/* Reviews (#/community/reviews): hide, show or delete the star reviews sent from every *.codelove.in site.
 * reviews/{id} is public unless hidden; reviewEmails/{id} is readable by the owner only. */
(() => {
  'use strict';
  const { $, esc, favicon, pageHead, loading, paint } = CL;
  const NAMES = (window.ADMIN_CONFIG || {}).siteNames || {};
  const app = $('#app');

  async function render(alive) {
    if (!alive()) return;
    const db = OWN.db();
    loading('Loading reviews…');
    let rows;
    try {
      const [snap, mails] = await Promise.all([
        db.collection('reviews').orderBy('createdAt', 'desc').limit(500).get(),
        db.collection('reviewEmails').get(),
      ]);
      const mail = new Map(mails.docs.map((d) => [d.id, String((d.data() || {}).email || '')]));
      rows = snap.docs.map((d) => ({ id: d.id, email: mail.get(d.id) || '', ...d.data() }));
    } catch (err) {
      if (alive()) paint(pageHead('Community', 'Reviews', 'Could not load') + `<section class="card"><p class="empty">${esc(err.message)}</p></section>`);
      return;
    }
    if (!alive()) return;
    draw(alive, rows);
  }

  function draw(alive, rows) {
    const waiting = rows.filter((r) => !r.approved).length;
    const sorted = [...rows].sort((a, b) => Number(!!a.approved) - Number(!!b.approved));
    const cards = sorted.map((r) => {
      const stars = Math.min(5, Math.max(0, Number(r.rating) || 0));
      const when = r.createdAt && r.createdAt.toDate ? r.createdAt.toDate().toLocaleString('en-IN') : '';
      return `<section class="card" data-id="${esc(r.id)}" style="margin-bottom:12px">
        <p>${favicon(r.site)} <b>${esc(NAMES[r.site] || r.site)}</b> · <span style="color:#f5a524">${'★'.repeat(stars)}${'☆'.repeat(5 - stars)}</span>
          · <b>${r.approved ? 'Live' : 'Hidden'}</b></p>
        ${r.title ? `<p style="margin-top:8px"><b>${esc(r.title)}</b></p>` : ''}<p style="white-space:pre-wrap;overflow-wrap:anywhere;margin:8px 0">${esc(r.message || '')}</p>
        <p class="muted">${esc(r.name || '')} · ${r.email ? `<a href="mailto:${esc(r.email)}">${esc(r.email)}</a>` : 'no email'} · ${esc(when)}</p>
        <p style="display:flex;gap:8px;margin-top:10px">
          <button type="button" class="btn sm${r.approved ? '' : ' primary'}" data-act="toggle">${r.approved ? 'Hide' : 'Show'}</button>
          <button type="button" class="btn sm" data-act="delete">Delete</button>
        </p>
      </section>`;
    }).join('');
    paint(pageHead('Community', 'Reviews', `${rows.length} reviews · ${waiting} hidden`) +
      `<div id="reviewList">${cards || '<section class="card"><p class="empty">No reviews yet.</p></section>'}</div>`);

    $('#reviewList', app).onclick = async (e) => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const id = btn.closest('[data-id]').dataset.id;
      const row = rows.find((r) => r.id === id);
      const db = OWN.db();
      try {
        if (btn.dataset.act === 'delete') {
          if (!confirm('Delete this review permanently?')) return;
          await Promise.all([db.collection('reviews').doc(id).delete(), db.collection('reviewEmails').doc(id).delete()]);
          rows = rows.filter((r) => r.id !== id);
        } else {
          await db.collection('reviews').doc(id).update({ approved: !row.approved });
          row.approved = !row.approved;
        }
        if (alive()) draw(alive, rows);
      } catch (err) {
        alert('Could not update the review: ' + err.message);
      }
    };
  }

  window.REVIEWS = { render };
})();
