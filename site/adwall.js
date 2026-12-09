/* Ad Wall section (#/live-ads): displays all bauval.org ad units in line, repeated to 100+ live ad slots
 * in a single panel. Each slot renders inside an isolated iframe srcdoc so global window.atOptions and
 * container-<id> never collide across the 100+ slots and document.write() stays contained per slot. */
(() => {
  'use strict';
  const { $, $$, esc, icon, pageHead, paint } = CL;
  const EYEBROW = 'Live Ads';
  const SCRIPT_14 = 'https://bauval.org/14/54c123614696df1c35714760646897a3';
  const NATIVE_KEY = '0f837bffaf505a6775f40e711a4d9b7b';
  const NATIVE_SRC = `https://bauval.org/21/${NATIVE_KEY}`;
  const NATIVE_DIV = `container-${NATIVE_KEY}`;

  const UNITS = [
    { id: '728x90', label: 'Leaderboard 728×90', kind: 'iframe', key: '3570db958d17cc0b7443564bed50c09c', width: 728, height: 90, src: 'https://bauval.org/22/3570db958d17cc0b7443564bed50c09c' },
    { id: '160x600', label: 'Wide Skyscraper 160×600', kind: 'iframe', key: 'd8122786f0627f945d0ecc74b0742414', width: 160, height: 600, src: 'https://bauval.org/22/d8122786f0627f945d0ecc74b0742414' },
    { id: '300x250', label: 'Medium Rectangle 300×250', kind: 'iframe', key: '5062feae7d1a359dd24b0d1bcd56e7f7', width: 300, height: 250, src: 'https://bauval.org/22/5062feae7d1a359dd24b0d1bcd56e7f7' },
    { id: '320x50', label: 'Mobile Banner 320×50', kind: 'iframe', key: '0bd44d88fa85468ec77632491cb18b46', width: 320, height: 50, src: 'https://bauval.org/22/0bd44d88fa85468ec77632491cb18b46' },
    { id: '160x300', label: 'Skyscraper 160×300', kind: 'iframe', key: '41dbb4b3d59d14ab3bf159114e613096', width: 160, height: 300, src: 'https://bauval.org/22/41dbb4b3d59d14ab3bf159114e613096' },
    { id: '468x60', label: 'Banner 468×60', kind: 'iframe', key: 'ede274d98ee6e4ea8041f26966252908', width: 468, height: 60, src: 'https://bauval.org/22/ede274d98ee6e4ea8041f26966252908' },
    { id: 'native', label: 'Native Banner', kind: 'native', key: NATIVE_KEY, width: 320, height: 260, src: NATIVE_SRC },
  ];

  // Exact lineup matching the user's sequence (6 banner sizes + 2 native placements = 8 per cycle).
  const LINEUP = [UNITS[0], UNITS[1], UNITS[2], UNITS[3], UNITS[4], UNITS[5], UNITS[6], UNITS[6]];
  const ROUNDS_ALL = 14; // 14 * 8 = 112 ad slots in the same panel
  const COUNT_SINGLE = 104;

  let script14Loaded = false;
  let batchTimer = 0;

  function ensureScript14() {
    if (script14Loaded || document.querySelector(`script[data-aw-s14="1"]`)) {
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
      return `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:transparent;font-family:system-ui,-apple-system,sans-serif;overflow:auto;}</style></head><body>`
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
    if (batchTimer) {
      clearTimeout(batchTimer);
      batchTimer = 0;
    }
  }

  function hydrateSlots(frames, slots, alive, onProgress) {
    stopHydration();
    let idx = 0;
    const BATCH = 8;
    const step = () => {
      if (!alive()) return;
      const end = Math.min(idx + BATCH, frames.length);
      for (; idx < end; idx++) {
        frames[idx].srcdoc = buildSrcdoc(slots[idx]);
      }
      onProgress(idx, frames.length);
      if (idx < frames.length) batchTimer = setTimeout(step, 60);
    };
    step();
  }

  function renderView(tab, alive) {
    ensureScript14();
    const slots = buildSlots(tab);
    const activeUnit = UNITS.find((u) => u.id === tab);
    const title = activeUnit ? activeUnit.label : `All Ads (${slots.length})`;
    const sub = activeUnit
      ? `${slots.length} live slots · ${activeUnit.key}`
      : `${slots.length} live ad slots in line · 7 formats + global script active`;

    const summary = UNITS.map((u) => {
      const n = slots.filter((s) => s.id === u.id).length;
      return n ? `<a href="${CL.link({ src: 'adwall', tab: u.id })}" class="chip" aria-pressed="${tab === u.id}">${esc(u.id)} <span class="chip-n">${n}</span></a>` : '';
    }).join('');

    const cards = slots.map((u, i) => {
      const cls = u.kind === 'native' ? 'aw-slot aw-slot-native' : u.width >= 468 ? 'aw-slot aw-slot-wide' : 'aw-slot';
      const wAttr = u.kind === 'native' ? '100%' : u.width;
      const hAttr = u.height;
      return `<article class="${cls}" data-unit="${esc(u.id)}">
        <header class="aw-slot-head">
          <span class="aw-idx">#${i + 1}</span>
          <span class="aw-name">${esc(u.label)}</span>
          <span class="aw-key">${esc(u.key.slice(0, 8))}</span>
        </header>
        <div class="aw-stage" style="min-height:${u.height}px">
          <iframe class="aw-frame" title="${esc(u.label)} #${i + 1}" width="${wAttr}" height="${hAttr}" scrolling="${u.kind === 'native' ? 'auto' : 'no'}" frameborder="0"></iframe>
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
        <div class="aw-grid" id="awGrid">${cards}</div>`
    );

    const frames = $$('.aw-frame', $('#awGrid'));
    const statusEl = $('#awStatus');
    const updateStatus = (done, total) => {
      if (!statusEl) return;
      statusEl.textContent = done >= total ? `${total} ads live` : `Loading ${done}/${total}…`;
    };

    hydrateSlots(frames, slots, alive, updateStatus);

    const reloadBtn = $('#awReload');
    if (reloadBtn) {
      reloadBtn.addEventListener('click', () => {
        frames.forEach((f) => { f.removeAttribute('srcdoc'); });
        hydrateSlots(frames, slots, alive, updateStatus);
      });
    }
  }

  function route({ alive, tab }) {
    renderView(tab || 'overview', alive);
  }

  window.ADWALL = { route, clear: stopHydration, units: UNITS };
})();
