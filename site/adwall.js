/* Ad Wall section (#/live-ads): displays all bauval.org ad units in a dense zero-gap grid (100+ live ad slots
 * in a single panel). Each slot renders inside an isolated iframe srcdoc so window.atOptions, document.write(),
 * and container-<id> never collide. Viewport slots hydrate first and native iframes auto-fit height. */
(() => {
  'use strict';
  const { $, $$, esc, icon, pageHead, paint } = CL;
  const EYEBROW = 'Live Ads';
  const SCRIPT_14 = 'https://bauval.org/14/54c123614696df1c35714760646897a3';
  const NATIVE_KEY = '0f837bffaf505a6775f40e711a4d9b7b';
  const NATIVE_SRC = `https://bauval.org/21/${NATIVE_KEY}`;
  const NATIVE_DIV = `container-${NATIVE_KEY}`;

  const UNITS = [
    { id: '728x90', label: '728×90', title: 'Leaderboard 728×90', kind: 'iframe', key: '3570db958d17cc0b7443564bed50c09c', width: 728, height: 90, cols: 4, src: 'https://bauval.org/22/3570db958d17cc0b7443564bed50c09c' },
    { id: '160x600', label: '160×600', title: 'Wide Skyscraper 160×600', kind: 'iframe', key: 'd8122786f0627f945d0ecc74b0742414', width: 160, height: 600, cols: 1, src: 'https://bauval.org/22/d8122786f0627f945d0ecc74b0742414' },
    { id: '300x250', label: '300×250', title: 'Medium Rectangle 300×250', kind: 'iframe', key: '5062feae7d1a359dd24b0d1bcd56e7f7', width: 300, height: 250, cols: 2, src: 'https://bauval.org/22/5062feae7d1a359dd24b0d1bcd56e7f7' },
    { id: '320x50', label: '320×50', title: 'Mobile Banner 320×50', kind: 'iframe', key: '0bd44d88fa85468ec77632491cb18b46', width: 320, height: 50, cols: 2, src: 'https://bauval.org/22/0bd44d88fa85468ec77632491cb18b46' },
    { id: '160x300', label: '160×300', title: 'Skyscraper 160×300', kind: 'iframe', key: '41dbb4b3d59d14ab3bf159114e613096', width: 160, height: 300, cols: 1, src: 'https://bauval.org/22/41dbb4b3d59d14ab3bf159114e613096' },
    { id: '468x60', label: '468×60', title: 'Banner 468×60', kind: 'iframe', key: 'ede274d98ee6e4ea8041f26966252908', width: 468, height: 60, cols: 3, src: 'https://bauval.org/22/ede274d98ee6e4ea8041f26966252908' },
    { id: 'native', label: 'Native', title: 'Native Banner', kind: 'native', key: NATIVE_KEY, width: 320, height: 220, cols: 2, src: NATIVE_SRC },
  ];

  // Exact lineup matching the user's sequence (6 banner sizes + 2 native placements = 8 per cycle).
  const LINEUP = [UNITS[0], UNITS[1], UNITS[2], UNITS[3], UNITS[4], UNITS[5], UNITS[6], UNITS[6]];
  const ROUNDS_ALL = 14; // 14 * 8 = 112 ad slots in the same panel
  const COUNT_SINGLE = 104;
  const GRID_GAP = 8;

  let script14Loaded = false;
  let batchTimer = 0;
  let retryTimers = [];
  let gridObserver = null;
  let visObserver = null;

  function ensureScript14() {
    if (script14Loaded || document.querySelector('script[data-aw-s14="1"]')) {
      script14Loaded = true;
      return;
    }
    const s = document.createElement('script');
    s.dataset.awS14 = '1';
    s.setAttribute('data-cfasync', 'false');
    s.src = SCRIPT_14;
    s.async = true;
    document.body.appendChild(s);
    script14Loaded = true;
  }

  function buildSrcdoc(unit) {
    if (unit.kind === 'native') {
      return `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:transparent;font-family:system-ui,-apple-system,sans-serif;overflow:hidden;}</style></head><body>`
        + `<script async fetchpriority="high" data-cfasync="false" src="${unit.src}"><\/script>`
        + `<div id="${NATIVE_DIV}"></div>`
        + `</body></html>`;
    }
    return `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;overflow:hidden;background:transparent;display:flex;align-items:center;justify-content:center;width:100%;height:100%;}</style></head><body>`
      + `<script>atOptions={'key':'${unit.key}','format':'iframe','height':${unit.height},'width':${unit.width},'params':{}};<\/script>`
      + `<script data-cfasync="false" src="${unit.src}"><\/script>`
      + `</body></html>`;
  }

  function buildSlots(tab) {
    if (tab === 'overview') {
      const slots = [];
      for (let r = 0; r < ROUNDS_ALL; r++) {
        for (const u of LINEUP) slots.push(u);
      }
      return slots;
    }
    const unit = UNITS.find((u) => u.id === tab);
    if (!unit) return buildSlots('overview');
    return Array.from({ length: COUNT_SINGLE }, () => unit);
  }

  function stopHydration() {
    if (batchTimer) { clearTimeout(batchTimer); batchTimer = 0; }
    for (const t of retryTimers) clearTimeout(t);
    retryTimers = [];
    if (gridObserver) { gridObserver.disconnect(); gridObserver = null; }
    if (visObserver) { visObserver.disconnect(); visObserver = null; }
  }

  function syncCardSpan(card) {
    const head = card.querySelector('.aw-slot-head');
    const stage = card.querySelector('.aw-stage');
    if (!head || !stage) return;
    // Card border (2px) + vertical padding (12px) + gap between head and stage (6px)
    const contentH = head.offsetHeight + stage.offsetHeight + 20;
    card.style.gridRowEnd = `span ${Math.ceil(contentH + GRID_GAP)}`;
  }

  function layoutGrid(grid, cards, slots) {
    const w = grid.clientWidth;
    if (!w) return;
    // Pick column count so 4 cols can fit 728px on desktop while staying responsive on smaller screens.
    const cols = Math.max(1, Math.min(5, Math.floor((w + GRID_GAP) / 186)));
    grid.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
    cards.forEach((card, i) => {
      const span = Math.min(cols, slots[i].cols);
      card.style.gridColumnEnd = `span ${span}`;
      syncCardSpan(card);
    });
  }

  function isSlotFilled(frame, unit) {
    try {
      const d = frame.contentDocument;
      if (!d || !d.body) return false;
      if (unit.kind === 'native') return Boolean(d.querySelector(`#${NATIVE_DIV} > div`));
      const inner = d.querySelector('iframe');
      if (!inner) return false;
      try {
        return Boolean(inner.contentDocument && inner.contentDocument.body && inner.contentDocument.body.innerHTML.length > 20);
      } catch {
        return true;
      }
    } catch {
      return false;
    }
  }

  function fitNativeHeight(card, frame) {
    try {
      const d = frame.contentDocument;
      if (!d) return;
      const box = d.getElementById(NATIVE_DIV);
      const h = box ? Math.ceil(box.getBoundingClientRect().height) : (d.body ? d.body.scrollHeight : 0);
      if (h > 40) {
        const clamped = Math.min(Math.max(h, 140), 680);
        if (Math.abs(parseInt(frame.style.height || frame.height, 10) - clamped) > 2) {
          frame.style.height = clamped + 'px';
          frame.height = String(clamped);
          const stage = card.querySelector('.aw-stage');
          if (stage) stage.style.minHeight = clamped + 'px';
          syncCardSpan(card);
        }
      }
    } catch { /* ignore */ }
  }

  function hydrateSlots(grid, cards, slots, alive, onProgress) {
    stopHydration();
    layoutGrid(grid, cards, slots);

    gridObserver = new ResizeObserver(() => {
      if (alive()) layoutGrid(grid, cards, slots);
    });
    gridObserver.observe(grid);

    const hydrated = new Uint8Array(cards.length);
    const visibleQueue = [];
    const frames = cards.map((c) => c.querySelector('.aw-frame'));

    const markDot = (card, state) => {
      const dot = card.querySelector('.aw-dot');
      if (dot) dot.className = 'aw-dot ' + state;
    };

    const loadSlot = (idx, isRetry = false) => {
      if (!alive()) return;
      const card = cards[idx], frame = frames[idx], unit = slots[idx];
      markDot(card, 'is-loading');
      frame.onload = () => {
        if (!alive()) return;
        if (unit.kind === 'native') {
          fitNativeHeight(card, frame);
          try {
            const box = frame.contentDocument?.getElementById(NATIVE_DIV);
            if (box && typeof ResizeObserver !== 'undefined') {
              new ResizeObserver(() => alive() && fitNativeHeight(card, frame)).observe(box);
            }
          } catch { /* ignore */ }
          retryTimers.push(setTimeout(() => alive() && fitNativeHeight(card, frame), 800));
          retryTimers.push(setTimeout(() => alive() && fitNativeHeight(card, frame), 2400));
        }
        retryTimers.push(setTimeout(() => {
          if (!alive()) return;
          if (isSlotFilled(frame, unit)) {
            markDot(card, 'ok');
          } else if (!isRetry) {
            loadSlot(idx, true);
          } else {
            markDot(card, 'warn');
          }
        }, 4200));
      };
      frame.srcdoc = buildSrcdoc(unit);
    };

    visObserver = new IntersectionObserver((entries) => {
      let added = false;
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const idx = +e.target.dataset.idx;
        if (!hydrated[idx] && !visibleQueue.includes(idx)) {
          visibleQueue.push(idx);
          added = true;
        }
      }
      if (added) {
        visibleQueue.sort((a, b) => cards[a].getBoundingClientRect().top - cards[b].getBoundingClientRect().top);
      }
    }, { rootMargin: '900px 0px' });
    cards.forEach((c) => visObserver.observe(c));

    let nextBg = 0;
    let doneCount = 0;
    const BATCH = 4;

    const pump = () => {
      if (!alive()) return;
      let fired = 0;
      while (fired < BATCH && visibleQueue.length) {
        const idx = visibleQueue.shift();
        if (hydrated[idx]) continue;
        hydrated[idx] = 1;
        doneCount++;
        fired++;
        loadSlot(idx);
      }
      while (fired < BATCH && nextBg < cards.length) {
        const idx = nextBg++;
        if (hydrated[idx]) continue;
        hydrated[idx] = 1;
        doneCount++;
        fired++;
        loadSlot(idx);
      }
      onProgress(doneCount, cards.length);
      if (doneCount < cards.length) {
        batchTimer = setTimeout(pump, doneCount <= 16 ? 120 : 240);
      }
    };
    pump();
  }

  function renderView(tab, alive) {
    ensureScript14();
    const slots = buildSlots(tab);
    const activeUnit = UNITS.find((u) => u.id === tab);
    const title = activeUnit ? activeUnit.title : `All Ads (${slots.length})`;
    const sub = activeUnit
      ? `${slots.length} live slots · ${activeUnit.key}`
      : `${slots.length} live ad slots packed in one panel · 7 formats + global script active`;

    const summary = UNITS.map((u) => {
      const n = slots.filter((s) => s.id === u.id).length;
      return n ? `<a href="${CL.link({ src: 'adwall', tab: u.id })}" class="chip" aria-pressed="${tab === u.id}">${esc(u.label)} <span class="chip-n">${n}</span></a>` : '';
    }).join('');

    const cardsHtml = slots.map((u, i) => {
      const wAttr = u.kind === 'native' ? '100%' : u.width;
      const hAttr = u.height;
      return `<article class="aw-slot" data-idx="${i}" data-unit="${esc(u.id)}">
        <header class="aw-slot-head">
          <i class="aw-dot" aria-hidden="true"></i>
          <span class="aw-idx">#${i + 1}</span>
          <span class="aw-name">${esc(u.label)}</span>
          <span class="aw-key">${esc(u.key.slice(0, 6))}</span>
        </header>
        <div class="aw-stage" style="min-height:${u.height}px">
          <iframe class="aw-frame" title="${esc(u.title)} #${i + 1}" width="${wAttr}" height="${hAttr}" scrolling="no" frameborder="0"></iframe>
        </div>
      </article>`;
    }).join('');

    paint(
      pageHead(
        EYEBROW,
        title,
        sub,
        `<button type="button" class="btn" id="awReload">${icon('refresh')}Reload all ads</button>`
      )
      + `<div class="aw-bar">
          <div class="chips" role="navigation" aria-label="Ad formats">
            <a href="${CL.link({ src: 'adwall', tab: 'overview' })}" class="chip" aria-pressed="${tab === 'overview'}">All ads <span class="chip-n">${LINEUP.length * ROUNDS_ALL}</span></a>
            ${summary}
          </div>
          <span class="pill good" id="awStatus">Loading 0/${slots.length}…</span>
        </div>
        <div class="aw-grid" id="awGrid">${cardsHtml}</div>`
    );

    const grid = $('#awGrid');
    const cards = $$('.aw-slot', grid);
    const statusEl = $('#awStatus');
    const updateStatus = (done, total) => {
      if (!statusEl) return;
      statusEl.textContent = done >= total ? `${total} ads live` : `Loading ${done}/${total}…`;
    };

    hydrateSlots(grid, cards, slots, alive, updateStatus);

    const reloadBtn = $('#awReload');
    if (reloadBtn) {
      reloadBtn.addEventListener('click', () => {
        cards.forEach((c) => {
          const f = c.querySelector('.aw-frame');
          if (f) f.removeAttribute('srcdoc');
        });
        hydrateSlots(grid, cards, slots, alive, updateStatus);
      });
    }
  }

  function route({ alive, tab }) {
    renderView(tab || 'overview', alive);
  }

  window.ADWALL = { route, clear: stopHydration, units: UNITS };
})();
