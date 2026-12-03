/* Omi Toolkit · Expandable tiles (reusable component).
   A grid of tiles; selecting one expands it to the full row and reveals its description and a list of
   labels that animate in one after another. Tiles move with a FLIP animation; everything respects
   prefers-reduced-motion. Buttons with aria-expanded/aria-controls, so it works by keyboard and screen reader.

   OmiToolkit.ui.tiles(el, { items: [{ id, title, icon, summary, body, chips: [] }], chipsLabel, single = true, idPrefix })
     icon: inline SVG markup (trusted, from the tool) · body: trusted HTML · title/summary/chips: plain text
   → { open(id), close(), destroy() } */
(function (root) {
  'use strict';
  const T = (root.OmiToolkit = root.OmiToolkit || {});
  T.ui = T.ui || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const reduced = () => !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  let seq = 0;

  T.ui.reduced = reduced;
  // FLIP: animate elements from where they were to where they are now.
  T.ui.flip = function flip(els, before, ms = 260) {
    if (reduced()) return;
    els.forEach(n => {
      const a = before.get(n);
      if (!a || !n.animate) return;
      const b = n.getBoundingClientRect();
      const dx = a.left - b.left, dy = a.top - b.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      n.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: ms, easing: 'cubic-bezier(.2,.7,.2,1)' });
    });
  };
  T.ui.rects = els => new Map(els.map(n => [n, n.getBoundingClientRect()]));

  T.ui.tiles = function tiles(el, opts) {
    const id = opts.idPrefix || `otk-t${++seq}`;
    const single = opts.single !== false;
    el.classList.add('otk-tiles-wrap');
    el.innerHTML = `<ul class="otk-tiles" role="list">${opts.items.map((t, i) => `<li class="otk-tile" data-tile="${esc(t.id)}">
<button type="button" class="otk-tile-btn" id="${id}-b${i}" aria-expanded="false" aria-controls="${id}-p${i}">
  <span class="otk-tile-icon" aria-hidden="true">${t.icon || ''}</span>
  <span class="otk-tile-text"><span class="otk-tile-title">${esc(t.title)}</span>${t.summary ? `<span class="otk-tile-sum">${esc(t.summary)}</span>` : ''}</span>
  <span class="otk-tile-chev" aria-hidden="true"></span>
</button>
<div class="otk-tile-panel" id="${id}-p${i}" role="region" aria-labelledby="${id}-b${i}" hidden>
  ${t.body || ''}
  ${t.chips && t.chips.length ? `<p class="otk-tile-chips-label">${esc(opts.chipsLabel || '')}</p><ul class="otk-chips" role="list">${t.chips.map((c, k) => `<li style="--i:${k}">${esc(c)}</li>`).join('')}</ul>` : ''}
</div></li>`).join('')}</ul>`;
    const lis = [...el.querySelectorAll('.otk-tile')];
    const set = (li, open) => {
      const b = li.querySelector('.otk-tile-btn'), p = li.querySelector('.otk-tile-panel');
      b.setAttribute('aria-expanded', String(open));
      li.classList.toggle('is-open', open);
      p.hidden = !open;
      if (open) {
        li.classList.remove('is-in'); void li.offsetWidth; li.classList.add('is-in');
        if (!reduced() && p.animate) {
          const h = p.scrollHeight;
          p.animate([{ height: '0px', opacity: 0 }, { height: `${h}px`, opacity: 1 }], { duration: 280, easing: 'cubic-bezier(.2,.7,.2,1)' });
        }
      }
    };
    function toggle(li, force) {
      const open = force === undefined ? !li.classList.contains('is-open') : force;
      const before = T.ui.rects(lis);
      if (open && single) lis.forEach(o => { if (o !== li && o.classList.contains('is-open')) set(o, false); });
      set(li, open);
      T.ui.flip(lis.filter(o => o !== li || !open), before);
      if (open && !reduced()) {
        const r = li.getBoundingClientRect();
        if (r.top < 0 || r.top > (root.innerHeight || 800) * 0.6) li.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    }
    const handlers = lis.map(li => { const b = li.querySelector('.otk-tile-btn'); const h = () => toggle(li); b.addEventListener('click', h); return [b, h]; });
    return {
      open: tid => { const li = lis.find(l => l.dataset.tile === tid); if (li) toggle(li, true); },
      close: () => lis.forEach(l => l.classList.contains('is-open') && set(l, false)),
      destroy: () => handlers.forEach(([b, h]) => b.removeEventListener('click', h)),
    };
  };
})(typeof self !== 'undefined' ? self : this);
