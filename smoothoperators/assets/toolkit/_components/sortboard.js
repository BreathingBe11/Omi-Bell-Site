/* Omi Toolkit · Sorting board (reusable component). Requires tiles.js (for OmiToolkit.ui.flip).
   Cards start in a tray and are sorted into zones. Three ways to move a card, all equivalent:
   - Drag it (mouse, pen, or touch: press and hold, then drag). Zones highlight on hover; the card snaps into place.
   - Tap or click it to select it, then tap a zone's "Move here" button.
   - Keyboard: focus a card, press 1–N for a zone (0 returns it to the tray), Delete to remove, Escape to cancel.
   Undo covers moves and removals. Live progress and a polite live region announce each change.
   No dependencies; the host owns the data and re-renders through set().

   OmiToolkit.ui.sortboard(el, { items: [{ id, label, meta }], zones: [{ id, label, help }], value: { <itemId>: <zoneId> },
     trayLabel, onMove(id, zoneId|null), onRemove(id), onRestore(item, zoneId|null), removeLabel })
   → { set(items, value), destroy() } */
(function (root) {
  'use strict';
  const T = (root.OmiToolkit = root.OmiToolkit || {});
  T.ui = T.ui || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const reduced = () => !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  let seq = 0;

  T.ui.sortboard = function sortboard(el, opts) {
    const id = `otk-sb${++seq}`;
    let items = opts.items.slice();
    let value = Object.assign({}, opts.value);
    let selected = null;
    const history = [];
    let drag = null;
    let destroyed = false;
    el.classList.add('otk-sb');
    const zoneOf = iid => (opts.zones.some(z => z.id === value[iid]) ? value[iid] : null);
    const itemById = iid => items.find(i => i.id === iid);
    const zoneLabel = zid => (zid ? opts.zones.find(z => z.id === zid).label : opts.trayLabel || 'To sort');

    function card(i) {
      const sel = selected === i.id;
      return `<li class="otk-card-li" data-li="${esc(i.id)}"><div class="otk-card${sel ? ' is-selected' : ''}" data-card="${esc(i.id)}">
<button type="button" class="otk-card-btn" data-pick="${esc(i.id)}" aria-pressed="${sel}" aria-describedby="${id}-keys">${esc(i.label)}${i.meta ? `<span class="otk-card-meta">${esc(i.meta)}</span>` : ''}</button>
<button type="button" class="otk-card-x" data-remove="${esc(i.id)}" aria-label="${esc(`${opts.removeLabel || 'Remove'}: ${i.label}`)}"><span aria-hidden="true">×</span></button></div></li>`;
    }
    function render(focusId) {
      const tray = items.filter(i => !zoneOf(i.id));
      const sorted = items.length - tray.length;
      const pct = items.length ? Math.round((sorted / items.length) * 100) : 0;
      const sel = selected && itemById(selected);
      el.innerHTML = `<div class="otk-sb-top">
  <div class="otk-sb-progress"><p class="otk-sb-count"><strong>${sorted} of ${items.length}</strong> sorted</p><div class="otk-sb-bar" role="progressbar" aria-label="Sorted" aria-valuemin="0" aria-valuemax="${items.length}" aria-valuenow="${sorted}"><span style="width:${pct}%"></span></div></div>
  <button type="button" class="otk-sb-undo" data-undo ${history.length ? `aria-label="Undo: ${esc(describe(history[history.length - 1]))}"` : 'disabled'}>Undo</button>
</div>
<p class="otk-sr" id="${id}-keys">Press Enter to select, then choose a column. Or press ${opts.zones.map((z, k) => `${k + 1} for ${z.label}`).join(', ')}, 0 to return it to ${esc(opts.trayLabel || 'To sort')}, Delete to remove.</p>
<p class="otk-sb-hint">${sel ? `<strong>${esc(sel.label)}</strong> selected. Choose where it goes, or press Escape.` : 'Drag each card into a column, or tap a card and then tap where it goes.'}</p>
<section class="otk-sb-tray${sel && zoneOf(sel.id) ? ' is-target' : ''}" data-zone="" aria-labelledby="${id}-tray">
  <div class="otk-zone-head"><h3 id="${id}-tray">${esc(opts.trayLabel || 'To sort')} <span class="otk-zone-n">${tray.length}</span></h3>${sel && zoneOf(sel.id) ? `<button type="button" class="otk-dest" data-dest="" aria-label="Move back here: ${esc(sel.label)}">Move back here</button>` : ''}</div>
  ${tray.length ? `<ul class="otk-cards" role="list">${tray.map(card).join('')}</ul>` : `<p class="otk-sb-empty">${items.length ? 'Everything is sorted.' : 'No cards yet.'}</p>`}
</section>
<div class="otk-zones">${opts.zones.map((z, k) => { const zs = items.filter(i => zoneOf(i.id) === z.id); return `<section class="otk-zone otk-zone-${esc(z.id)}${sel && zoneOf(sel.id) !== z.id ? ' is-target' : ''}" data-zone="${esc(z.id)}" aria-labelledby="${id}-z${k}">
  <div class="otk-zone-head"><h3 id="${id}-z${k}"><span class="otk-zone-key" aria-hidden="true">${k + 1}</span>${esc(z.label)} <span class="otk-zone-n">${zs.length}</span></h3>
  ${sel && zoneOf(sel.id) !== z.id ? `<button type="button" class="otk-dest" data-dest="${esc(z.id)}" aria-label="Move here: ${esc(sel.label)} to ${esc(z.label)}">Move here</button>` : ''}</div>
  ${z.help ? `<p class="otk-zone-help">${esc(z.help)}</p>` : ''}
  <ul class="otk-cards" role="list">${zs.map(card).join('')}</ul></section>`; }).join('')}</div>
<p class="otk-sr" role="status" aria-live="polite" data-live></p>`;
      wire();
      if (focusId) { const b = el.querySelector(`[data-pick="${CSS.escape(focusId)}"]`) || el.querySelector('[data-pick]') || el.querySelector('[data-undo]'); if (b) b.focus({ preventScroll: false }); }
    }
    function describe(h) { return h.type === 'move' ? `move ${h.label} back to ${zoneLabel(h.from)}` : `restore ${h.item.label}`; }
    function say(msg) { const l = el.querySelector('[data-live]'); if (l) { l.textContent = ''; setTimeout(() => { if (!destroyed) l.textContent = msg; }, 30); } }
    function progressText() { const n = items.filter(i => zoneOf(i.id)).length; return `${n} of ${items.length} sorted.`; }

    // Moves a card, re-renders, and snaps the card from where it was (or from the drag ghost) into place.
    function move(iid, zid, { from = null, focus = true, record = true } = {}) {
      const i = itemById(iid);
      if (!i) return;
      const prev = zoneOf(iid);
      if (prev === (zid || null)) { selected = null; render(focus ? iid : null); return; }
      const startRect = from || (el.querySelector(`[data-card="${CSS.escape(iid)}"]`) || {}).getBoundingClientRect?.();
      const nextFocus = focus && !prev ? (items.find(x => x.id !== iid && !zoneOf(x.id)) || i).id : iid;
      if (zid) value[iid] = zid; else delete value[iid];
      if (record) history.push({ type: 'move', id: iid, label: i.label, from: prev, to: zid || null });
      selected = null;
      opts.onMove && opts.onMove(iid, zid || null);
      render(focus ? nextFocus : null);
      const now = el.querySelector(`[data-card="${CSS.escape(iid)}"]`);
      if (now && startRect && !reduced() && now.animate) {
        const r = now.getBoundingClientRect();
        now.animate([{ transform: `translate(${startRect.left - r.left}px, ${startRect.top - r.top}px)` }, { transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.2,.8,.2,1.05)' });
        now.classList.add('is-landed');
        setTimeout(() => now.classList.remove('is-landed'), 500);
      }
      say(`${i.label} moved to ${zoneLabel(zid || null)}. ${progressText()}`);
    }
    function remove(iid) {
      const i = itemById(iid);
      if (!i) return;
      history.push({ type: 'remove', item: i, from: zoneOf(iid) });
      items = items.filter(x => x.id !== iid);
      delete value[iid];
      selected = null;
      opts.onRemove && opts.onRemove(iid);
      render((items.find(x => !zoneOf(x.id)) || items[0] || {}).id);
      say(`${i.label} removed. ${progressText()} Use Undo to bring it back.`);
    }
    function undo() {
      const h = history.pop();
      if (!h) return;
      if (h.type === 'move') { move(h.id, h.from, { record: false }); say(`Undone: ${h.label} is back in ${zoneLabel(h.from)}.`); return; }
      items.push(h.item);
      if (h.from) value[h.item.id] = h.from;
      opts.onRestore && opts.onRestore(h.item, h.from);
      render(h.item.id);
      say(`${h.item.label} restored to ${zoneLabel(h.from)}.`);
    }

    function wire() {
      el.querySelector('[data-undo]').addEventListener('click', undo);
      el.querySelectorAll('[data-remove]').forEach(b => b.addEventListener('click', () => remove(b.dataset.remove)));
      el.querySelectorAll('[data-dest]').forEach(b => b.addEventListener('click', () => selected && move(selected, b.dataset.dest || null)));
      el.querySelectorAll('[data-pick]').forEach(b => {
        b.addEventListener('click', e => {
          if (b._dragged) { b._dragged = false; e.preventDefault(); return; }
          selected = selected === b.dataset.pick ? null : b.dataset.pick;
          render(b.dataset.pick);
          if (selected) say(`${itemById(selected).label} selected. Choose a column.`);
        });
        b.addEventListener('keydown', e => {
          const iid = b.dataset.pick;
          if (/^[0-9]$/.test(e.key)) {
            const n = Number(e.key);
            if (n === 0) { e.preventDefault(); move(iid, null); } else if (opts.zones[n - 1]) { e.preventDefault(); move(iid, opts.zones[n - 1].id); }
          } else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(iid); }
          else if (e.key === 'Escape' && selected) { e.preventDefault(); selected = null; render(iid); }
        });
        b.addEventListener('pointerdown', e => startPress(e, b));
      });
    }

    // ---------------------------------------------------------- dragging (pointer events)
    function startPress(e, b) {
      if (e.button !== 0 || drag) return;
      const iid = b.dataset.pick;
      const touch = e.pointerType === 'touch';
      drag = { iid, b, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, active: false, pid: e.pointerId, timer: null, over: undefined, ghost: null };
      if (touch) drag.timer = setTimeout(() => { if (drag && !drag.active) begin(); }, 280);
      root.addEventListener('pointermove', onMove, { passive: false });
      root.addEventListener('pointerup', onUp);
      root.addEventListener('pointercancel', cancel);
      drag.touch = touch;
    }
    function begin() {
      const d = drag;
      const cardEl = el.querySelector(`[data-card="${CSS.escape(d.iid)}"]`);
      if (!cardEl) { cancel(); return; }
      d.active = true;
      const r = cardEl.getBoundingClientRect();
      d.dx = d.x - r.left; d.dy = d.y - r.top;
      const g = cardEl.cloneNode(true);
      g.classList.add('otk-ghost');
      g.style.width = `${r.width}px`;
      g.style.left = `${r.left}px`; g.style.top = `${r.top}px`;
      g.setAttribute('aria-hidden', 'true');
      document.body.appendChild(g);
      d.ghost = g;
      cardEl.classList.add('is-dragging');
      el.classList.add('is-dragging');
      if (d.touch) { root.addEventListener('touchmove', block, { passive: false }); if (navigator.vibrate) try { navigator.vibrate(8); } catch { /* optional */ } }
      position();
    }
    function block(e) { if (drag && drag.active) e.preventDefault(); }
    function onMove(e) {
      if (!drag || e.pointerId !== drag.pid) return;
      drag.x = e.clientX; drag.y = e.clientY;
      if (!drag.active) {
        const far = Math.hypot(drag.x - drag.x0, drag.y - drag.y0) > 6;
        if (far && drag.touch) { clearTimeout(drag.timer); teardown(); return; } // a scroll, not a drag
        if (far) begin(); else return;
      }
      e.preventDefault();
      position();
    }
    function position() {
      const d = drag;
      if (!d || !d.ghost) return;
      d.ghost.style.transform = `translate(${d.x - d.dx - parseFloat(d.ghost.style.left)}px, ${d.y - d.dy - parseFloat(d.ghost.style.top)}px) rotate(-1.5deg)`;
      const under = document.elementFromPoint(d.x, d.y);
      const z = under && under.closest && under.closest('[data-zone]');
      const zid = z && el.contains(z) ? z.dataset.zone : undefined;
      if (zid !== d.over) {
        el.querySelectorAll('[data-zone].is-over').forEach(n => n.classList.remove('is-over'));
        if (z && el.contains(z)) z.classList.add('is-over');
        d.over = zid;
      }
      // Scroll the page when dragging near the top or bottom edge.
      const h = root.innerHeight || 800;
      if (d.y < 60) root.scrollBy(0, -12); else if (d.y > h - 60) root.scrollBy(0, 12);
    }
    function onUp(e) {
      if (!drag || e.pointerId !== drag.pid) return;
      const d = drag;
      if (!d.active) { teardown(); return; }
      d.b._dragged = true;
      setTimeout(() => { d.b._dragged = false; }, 0);
      const from = d.ghost.getBoundingClientRect();
      const zid = d.over;
      teardown();
      if (zid !== undefined) move(d.iid, zid || null, { from, focus: false });
      else render();
    }
    function cancel() { if (drag && drag.active) { teardown(); render(); } else teardown(); }
    function teardown() {
      if (!drag) return;
      clearTimeout(drag.timer);
      if (drag.ghost) drag.ghost.remove();
      el.classList.remove('is-dragging');
      el.querySelectorAll('.is-dragging, .is-over').forEach(n => n.classList.remove('is-dragging', 'is-over'));
      root.removeEventListener('pointermove', onMove);
      root.removeEventListener('pointerup', onUp);
      root.removeEventListener('pointercancel', cancel);
      root.removeEventListener('touchmove', block);
      drag = null;
    }

    render();
    return {
      set(nextItems, nextValue) { items = nextItems.slice(); value = Object.assign({}, nextValue); if (selected && !itemById(selected)) selected = null; render(); },
      destroy() { destroyed = true; teardown(); },
    };
  };
})(typeof self !== 'undefined' ? self : this);
