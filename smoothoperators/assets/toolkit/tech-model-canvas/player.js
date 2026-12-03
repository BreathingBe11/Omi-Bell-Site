/* Omi Toolkit · Tech Model Canvas player (schema version 1).
   Intro → 1 Build Your Tech Stack → 2 Understand Your Technology → 3 Connect the Dots → 4 Reveal Your Technology
   Ecosystem (interactive canvas: zoom, pan, fit, filters, collapse, detail panel, current / future state) → 5 Discover
   Your Technology Intelligence → 6 Build Your Technology Improvement Plan (accept / edit / defer / dismiss, Now · Next ·
   Later, one immediate action) → completion (summary, download). Autosaves, resumes at the last stage, stays editable.

   OmiToolkit.tools['tech-model-canvas'].mount(el, { definition, adapter, related, next, context })
     adapter: load() · save(answers) · submit(answers) · synthesize()?
     related: { profile: <Business Profile> } in connected mode (Smooth Operators); omitted in standalone mode.
   OmiToolkit.tools['tech-model-canvas'].mountReadOnly(el, { definition, response, related }) */
(function (root) {
  'use strict';
  const T = (root.OmiToolkit = root.OmiToolkit || {});
  T.tools = T.tools || {};
  const ID = 'tech-model-canvas';
  const engine = () => (T.engines || {})[ID];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clone = o => JSON.parse(JSON.stringify(o || {}));
  const isReadOnlyError = e => e && (e.code === 'read_only' || e.code === 'preview_read_only');
  const reduced = () => !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const plural = (n, w, p) => `${n} ${n === 1 ? w : p || `${w}s`}`;
  const SVGNS = 'http://www.w3.org/2000/svg';
  let seq = 0;

  const ICONS = {
    chat: '<path d="M4 5h16v10H9l-5 4z"/><path d="M8 9h8M8 12h5"/>',
    trend: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
    money: '<circle cx="12" cy="12" r="8.5"/><path d="M14.8 9.2c-.5-.9-1.6-1.4-2.8-1.4-1.6 0-2.8.9-2.8 2.1 0 2.9 5.8 1.4 5.8 4.2 0 1.2-1.3 2.1-3 2.1-1.3 0-2.4-.6-2.9-1.5M12 6.3v1.5M12 16.2v1.5"/>',
    board: '<rect x="3.5" y="4" width="17" height="16" rx="2"/><path d="M9 4v16M15 4v10"/>',
    spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6"/>',
    people: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 20c.4-3.3 2.6-5.5 5.5-5.5s5.1 2.2 5.5 5.5"/><path d="M15.5 5.2a3.2 3.2 0 0 1 0 5.6M17.5 14.8c1.7.7 2.8 2.6 3 5.2"/>',
    folder: '<path d="M3.5 6.5h6l2 2h9v10h-17z"/>',
    shield: '<path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
    custom: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 8v8M8 12h8"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
  };
  const icon = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[k] || ICONS.custom}</svg>`;
  const initials = n => esc(String(n).replace(/[^A-Za-z0-9 ]/g, ' ').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?');

  // ------------------------------------------------------------ the canvas (SVG; shared by the stage and the download)
  const EDGE = {
    auto: { label: 'Automatic', dash: '', cls: 'auto' }, manual: { label: 'Manual', dash: '9 6', cls: 'manual' }, partial: { label: 'Partly automated', dash: '14 4 3 4', cls: 'partial' },
    none: { label: 'Missing', dash: '18 10', cls: 'none' }, unknown: { label: 'Unknown', dash: '2 6', cls: 'unknown' }, proposed: { label: 'Proposed', dash: '6 4', cls: 'proposed' },
  };
  function svgMarkup(eco, { idp = 'tmc', interactive = false, highlight = null } = {}) {
    const N = eco.node;
    const byId = new Map(eco.nodes.map(n => [n.id, n]));
    const center = n => ({ x: n.x + (n.kind === 'you' ? 34 : N.w / 2), y: n.y + (n.kind === 'you' ? 34 : N.h / 2) });
    const size = n => (n.kind === 'you' ? { w: 68, h: 68 } : { w: N.w, h: N.h });
    // Leave each box from the side that faces the other one, so neighbours stacked in a column still get a visible line.
    const anchor = (a, b) => {
      const ca = center(a); const cb = center(b); const sa = size(a); const sb = size(b);
      const vert = Math.abs(cb.x - ca.x) < (sa.w + sb.w) / 2;
      if (vert) { const down = cb.y > ca.y; return [{ x: ca.x, y: ca.y + (down ? sa.h / 2 : -sa.h / 2) }, { x: cb.x, y: cb.y + (down ? -sb.h / 2 : sb.h / 2) }, true]; }
      const right = cb.x > ca.x; return [{ x: ca.x + (right ? sa.w / 2 : -sa.w / 2), y: ca.y }, { x: cb.x + (right ? -sb.w / 2 : sb.w / 2), y: cb.y }, false];
    };
    const curve = (p, q, vert) => {
      if (vert) { const dy = (q.y - p.y) * 0.45; const bow = Math.abs(q.x - p.x) < 4 ? 46 : 0; return `M${p.x},${p.y} C${p.x + bow},${p.y + dy} ${q.x + bow},${q.y - dy} ${q.x},${q.y}`; }
      const dx = (q.x - p.x) * 0.45; return `M${p.x},${p.y} C${p.x + dx},${p.y} ${q.x - dx},${q.y} ${q.x},${q.y}`;
    };
    const marker = cls => `url(#${idp}-ar-${cls})`;
    const defs = `<defs>${Object.values(EDGE).map(e => `<marker id="${idp}-ar-${e.cls}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" class="tmc-ar tmc-ar-${e.cls}"/></marker>`).join('')}</defs>`;
    const clusters = eco.clusters.map(c => `<g class="tmc-cl${c.proposed ? ' tmc-cl-proposed' : ''}" data-cl="${esc(c.id)}"><rect x="${c.x}" y="${c.y}" width="${c.w}" height="${c.h}" rx="14"/>
<text x="${c.x + 14}" y="${c.y + 24}" class="tmc-cl-t"><title>${esc(c.name)}</title>${esc(c.name.length > 19 ? `${c.name.slice(0, 17).trim()}…` : c.name)}</text>${interactive && !c.proposed ? `<g class="tmc-cl-btn" data-collapse="${esc(c.id)}" role="button" tabindex="0" aria-label="${c.collapsed ? 'Expand' : 'Collapse'} ${esc(c.name)}"><rect x="${c.x + c.w - 34}" y="${c.y + 8}" width="24" height="22" rx="6"/><text x="${c.x + c.w - 22}" y="${c.y + 24}" text-anchor="middle">${c.collapsed ? '+' : '−'}</text></g>` : ''}</g>`).join('');
    const edges = eco.edges.map((e, i) => {
      const f = byId.get(e.from); const t = byId.get(e.to); const st = EDGE[e.type] || EDGE.unknown;
      const chain = e.via ? [f, byId.get('you'), t] : [f, t];
      const segs = chain.slice(1).map((q, k) => anchor(chain[k], q));
      const pts = [segs[0][0], ...segs.map(g => g[1])];
      const d = segs.map(([p, q, vert]) => curve(p, q, vert)).join(' ');
      const mid = e.via ? center(byId.get('you')) : { x: (pts[0].x + pts[1].x) / 2 + (segs[0][2] && Math.abs(pts[1].x - pts[0].x) < 4 ? 35 : 0), y: (pts[0].y + pts[1].y) / 2 };
      const label = `${f.name} to ${t.name}: ${st.label}${e.who ? `, moved by ${e.who}` : ''}${e.info.length ? ` (${e.info.join(', ')})` : ''}`;
      const hl = highlight && (highlight === e.id) ? ' is-hl' : '';
      return `<g class="tmc-e tmc-e-${st.cls}${hl}" data-edge="${esc(e.id)}" style="--i:${i}"${interactive ? ` role="button" tabindex="0" aria-label="${esc(label)}"` : ''}><title>${esc(label)}</title>
<path class="tmc-e-hit" d="${d}"/><path class="tmc-e-line" d="${d}" ${st.dash ? `stroke-dasharray="${st.dash}"` : ''} marker-end="${marker(st.cls)}"${e.dir === 'both' ? ` marker-start="${marker(st.cls)}"` : ''}/>${e.type === 'auto' ? `<path class="tmc-e-flow" d="${d}"/>` : ''}
${e.type === 'none' ? `<g class="tmc-e-x" transform="translate(${mid.x},${mid.y})"><circle r="9"/><path d="M-4,-4 L4,4 M4,-4 L-4,4"/></g>` : ''}
${e.type === 'partial' ? `<g class="tmc-e-half" transform="translate(${mid.x},${mid.y})"><circle r="7"/><path d="M0,-7 A7,7 0 0 1 0,7 z"/></g>` : ''}
${e.who && !e.via && e.type !== 'proposed' ? `<g class="tmc-e-who" transform="translate(${mid.x},${mid.y + (e.type === 'partial' ? 16 : 0)})"><rect x="${-Math.min(70, e.who.length * 3.4 + 12)}" y="-11" width="${Math.min(140, e.who.length * 6.8 + 24)}" height="22" rx="11"/><text text-anchor="middle" y="4">${esc(e.who.length > 20 ? `${e.who.slice(0, 19)}…` : e.who)}</text></g>` : ''}
${e.type === 'proposed' ? `<text class="tmc-e-prop" x="${mid.x}" y="${mid.y - 8}" text-anchor="middle">Proposed</text>` : ''}</g>`;
    }).join('');
    const nodes = eco.nodes.map((n, i) => {
      if (n.kind === 'you') return `<g class="tmc-n tmc-n-you" data-node="you" style="--i:${i}" transform="translate(${n.x},${n.y})"${interactive ? ` role="button" tabindex="0" aria-label="You: moving information by hand in ${plural(n.count, 'connection')}"` : ''}><circle cx="34" cy="34" r="34"/><text x="34" y="32" text-anchor="middle" class="tmc-you-t">You</text><text x="34" y="48" text-anchor="middle" class="tmc-you-s">${n.count} handoff${n.count === 1 ? '' : 's'}</text></g>`;
      const t = n.tech;
      const extra = t && t.cats.length > 1 ? `+${t.cats.length - 1}` : '';
      const flag = n.future === 'retire' ? 'Retire?' : n.future === 'delegate' ? `→ ${n.future_owner || 'Owner'}` : n.kind === 'proposed' ? 'Proposed' : (t && (t.crit === 'critical') ? 'Critical' : '');
      const label = `${n.name}${t ? `: ${t.cats.length} categor${t.cats.length === 1 ? 'y' : 'ies'}${t.crit ? `, ${t.crit}` : ''}` : ''}${n.future === 'retire' ? ', proposed to retire' : ''}${n.kind === 'proposed' ? ', proposed addition' : ''}`;
      return `<g class="tmc-n tmc-n-${n.kind}${n.future ? ` tmc-n-f-${n.future}` : ''}" data-node="${esc(n.id)}" style="--i:${i}" transform="translate(${n.x},${n.y})"${interactive ? ` role="button" tabindex="0" aria-label="${esc(label)}"` : ''}><title>${esc(label)}</title>
<rect width="${N.w}" height="${N.h}" rx="10"/><g class="tmc-n-badge"><rect x="8" y="9" width="26" height="26" rx="7"/><text x="21" y="26" text-anchor="middle">${n.kind === 'cluster' ? '▦' : initials(n.name)}</text></g>
<text x="42" y="${flag ? 19 : 27}" class="tmc-n-t">${esc(n.name.length > (extra ? 14 : 18) ? `${n.name.slice(0, extra ? 13 : 17).trim()}…` : n.name)}</text>${flag ? `<text x="42" y="34" class="tmc-n-s">${esc(flag)}</text>` : ''}${extra ? `<text x="${N.w - 10}" y="18" text-anchor="end" class="tmc-n-x">${extra}</text>` : ''}</g>`;
    }).join('');
    return { defs, body: `<g class="tmc-layer-cl">${clusters}</g><g class="tmc-layer-e">${edges}</g><g class="tmc-layer-n">${nodes}</g>` };
  }

  // ------------------------------------------------------------ the tool
  function mount(el, opts) {
    const E = opts.engine || engine();
    if (!E) throw new Error('Load engine.js before player.js');
    const def = opts.definition;
    const related = opts.related || null;
    const connected = !!(related && related.profile);
    const pid = `tmc${++seq}`;
    const st = { view: 'intro', a: E.normalize(def, {}), readOnly: false, submitted: false, open: new Set(), pending: null, cursor: null,
      eco: { mode: 'current', k: 1, tx: 0, ty: 0, sel: null, filters: {}, list: false, revealed: false }, editing: null, confirm: null, aiBusy: false, aiTried: null };
    const save = { inflight: null, dirty: false, attempt: 0, timer: null, debounce: null, status: 'idle' };
    let destroyed = false;
    let cleanups = [];
    el.classList.add('tmc');
    el.innerHTML = '<p class="tmc-muted" role="status">Loading…</p>';
    const cats = () => E.categories(def, st.a);
    const catOf = id => cats().find(c => c.id === id);
    const techOf = id => st.a.techs.find(t => t.id === id);
    const live = () => st.a.techs.filter(t => !t.retired);
    const fns = () => E.functionsFor(def, related);
    const roles = () => E.rolesFor(related);
    const stamp = t => { t.updated_at = new Date().toISOString(); };

    // ------------------------------------------------------------ saving
    function setSave(status) {
      save.status = status;
      el.querySelectorAll('[data-save]').forEach(box => {
        box.className = `tmc-save tmc-save-${status}`;
        box.innerHTML = esc({ idle: '', saving: 'Saving…', saved: 'All changes saved.', error: 'Your last change didn’t save. ', readonly: 'Preview: changes aren’t saved.' }[status])
          + (status === 'error' ? '<button type="button" class="tmc-link" data-retry>Retry now</button>' : '');
        const b = box.querySelector('[data-retry]');
        if (b) b.addEventListener('click', () => { save.attempt = 0; flush(); });
      });
    }
    function changed({ wait = 0 } = {}) {
      if (st.readOnly) { setSave('readonly'); return; }
      save.dirty = true;
      clearTimeout(save.debounce);
      if (wait) { setSave('saving'); save.debounce = setTimeout(flush, wait); } else flush();
    }
    function flush() {
      if (destroyed || !save.dirty || save.inflight) return;
      clearTimeout(save.timer);
      save.dirty = false;
      setSave('saving');
      save.inflight = opts.adapter.save(clone(E.normalize(def, st.a))).then(() => { save.attempt = 0; if (!save.dirty) setSave('saved'); }, e => {
        if (isReadOnlyError(e)) { st.readOnly = true; setSave('readonly'); return; }
        save.dirty = true; save.attempt++; setSave('error');
        save.timer = setTimeout(flush, Math.min(30000, 2000 * 2 ** (save.attempt - 1)));
      }).finally(() => { save.inflight = null; if (save.dirty && save.status !== 'error') flush(); });
    }
    async function settle() { clearTimeout(save.debounce); if (save.dirty) flush(); while (save.inflight) { try { await save.inflight; } catch { /* handled */ } } }
    function announce(msg) { const l = el.querySelector('[data-announce]'); if (!l) return; l.textContent = ''; setTimeout(() => { if (!destroyed) l.textContent = msg; }, 30); }

    // ------------------------------------------------------------ frame
    const STAGES = def.stages;
    const exitHref = opts.next && opts.next.actions && opts.next.actions[0] ? opts.next.actions[0].href : null;
    function frame(stageId, body, actions, { title, lead, wide } = {}) {
      cleanups.forEach(f => f()); cleanups = [];
      const i = STAGES.findIndex(s => s.id === stageId);
      const s = STAGES[i];
      const can = id => id === 'stack' || live().length > 0;
      el.innerHTML = `<nav class="tmc-steps" aria-label="Tech Model Canvas stages"><ol>${STAGES.map((x, k) => `<li><button type="button" data-go="${x.id}" aria-label="Stage ${k + 1}: ${esc(x.short)}"${x.id === stageId ? ' aria-current="step"' : ''}${can(x.id) ? '' : ' disabled'}><span class="tmc-step-n" aria-hidden="true">${k + 1}</span><span class="tmc-step-l">${esc(x.short)}</span></button></li>`).join('')}</ol>
<div class="tmc-bar" aria-hidden="true"><span style="width:${i < 0 ? 100 : Math.round(((i + 1) / STAGES.length) * 100)}%"></span></div></nav>
${s ? `<p class="tmc-kicker">Stage ${i + 1} of ${STAGES.length}</p>` : ''}<h2 class="tmc-title" tabindex="-1">${esc(title || (s && s.label) || '')}</h2>${lead !== null && (lead || (s && s.lead)) ? `<p class="tmc-lead">${lead || esc(s.lead)}</p>` : ''}
<div class="tmc-missing" data-missing role="alert" hidden></div><div class="tmc-body${wide ? ' tmc-wide' : ''}">${body}</div>
<div class="tmc-actions">${actions || ''}<span class="tmc-spacer"></span>${exitHref ? '<button type="button" class="tmc-link" data-exit>Save and exit</button>' : ''}<p class="tmc-save" data-save role="status" aria-live="polite"></p></div>
<p class="tmc-sr" role="status" aria-live="polite" data-announce></p>`;
      el.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => go(b.dataset.go)));
      const ex = el.querySelector('[data-exit]');
      if (ex) ex.addEventListener('click', async () => { ex.textContent = 'Saving…'; await settle(); root.location.href = exitHref; });
      setSave(st.readOnly ? 'readonly' : save.status === 'error' ? 'error' : save.status === 'saved' ? 'saved' : 'idle');
    }
    function go(view, { focus = true } = {}) {
      st.view = view;
      if (E.STEPS.indexOf(view) > E.STEPS.indexOf(st.a.step) || view === 'done' || st.a.step === 'intro') { st.a.step = view; changed(); }
      else if (st.a.step !== view && view !== 'intro') { st.a.step = view; changed({ wait: 400 }); }
      render();
      if (focus) { const h = el.querySelector('.tmc-title'); if (h) h.focus({ preventScroll: true }); root.scrollTo && el.scrollIntoView && el.scrollIntoView({ block: 'start', behavior: reduced() ? 'auto' : 'smooth' }); }
    }
    function showMissing(list) {
      const box = el.querySelector('[data-missing]');
      box.hidden = false; box.innerHTML = `<p>${list.map(m => esc(m.label)).join(' ')}</p>`; box.focus && box.setAttribute('tabindex', '-1'); box.focus();
    }
    // Re-render the current view and put focus back on the control that had it.
    function rerender() {
      const k = document.activeElement && el.contains(document.activeElement) && document.activeElement.getAttribute('data-k');
      const y = root.scrollY;
      render();
      if (root.scrollTo) root.scrollTo(0, y);
      if (k) { const n = el.querySelector(`[data-k="${CSS.escape(k)}"]`); if (n) n.focus({ preventScroll: true }); }
    }

    // ------------------------------------------------------------ intro
    function renderIntro() {
      cleanups.forEach(f => f()); cleanups = [];
      const started = live().length > 0;
      el.innerHTML = `<section class="tmc-intro"><p class="tmc-kicker">${esc(def.title)} · ${esc(def.curriculum.minutes)} minutes</p><h2 class="tmc-title tmc-intro-t" tabindex="-1">${esc(def.intro.title)}</h2>
${def.intro.body.map(p => `<p class="tmc-lead">${esc(p)}</p>`).join('')}
<ol class="tmc-intro-stages">${STAGES.map((s, i) => `<li style="--i:${i}"><span class="tmc-step-n" aria-hidden="true">${i + 1}</span>${esc(s.label)}</li>`).join('')}</ol>
${connected ? '<p class="tmc-note">Your Business Profile from Week One and your Day 8 Systems Audit are already here: your business functions, roles and systems. You won’t need to enter them again. If something isn’t finished yet, you can still go ahead.</p>' : ''}
<div class="tmc-row"><button type="button" class="tmc-btn tmc-btn-primary" data-start>${started ? 'Continue my canvas' : esc(def.intro.cta)}</button></div>
<p class="tmc-save" data-save role="status" aria-live="polite"></p></section><p class="tmc-sr" role="status" aria-live="polite" data-announce></p>`;
      el.querySelector('[data-start]').addEventListener('click', () => go(started && st.a.step !== 'intro' ? st.a.step : 'stack'));
    }

    // ------------------------------------------------------------ 1. stack
    function addTechToCat(t, cid) {
      if (!t.cats.includes(cid)) { t.cats.push(cid); stamp(t); }
      delete st.a.cat_state[cid];
    }
    function toggleCatalog(pid2, cid) {
      const id = E.catalogTechId(pid2);
      const t = techOf(id);
      if (t && t.cats.includes(cid)) {
        t.cats = t.cats.filter(c => c !== cid);
        if (t.uses[cid]) delete t.uses[cid];
        if (!t.cats.length) removeTech(id);
        announce(`${t.name} removed from ${catOf(cid).name}.`);
      } else if (t) { addTechToCat(t, cid); announce(`${t.name} added to ${catOf(cid).name}. It’s still one technology.`); }
      else {
        if (live().length >= def.limits.techs) { announce('That’s the most this canvas holds.'); return; }
        const p = E.catalog(def).get(pid2);
        st.a.techs.push({ id, name: p.name, catalog: p.id, cats: [cid], uses: {}, functions: [], owner: {}, access: { roles: [] }, friction: [], cost: {}, updated_at: new Date().toISOString() });
        delete st.a.cat_state[cid];
        announce(`${p.name} added.`);
      }
    }
    function removeTech(id) {
      st.a.techs = st.a.techs.filter(t => t.id !== id);
      st.a.conns = st.a.conns.filter(c => c.from !== id && c.to !== id);
      for (const t of st.a.techs) if (t.cost && t.cost.bundled_with === id) t.cost = { mode: 'unknown' };
      delete st.a.canvas.positions[id];
    }
    function renderStack() {
      st.a = E.normalize(def, st.a);
      const sm = E.summary(def, st.a);
      const cat = E.catalog(def);
      const app = def.applicability;
      const card = c => {
        const mine = live().filter(t => t.cats.includes(c.id));
        const state = E.catState(def, st.a, c.id);
        const plats = c.custom ? [] : def.categories.find(x => x.id === c.id).platforms;
        const reuse = live().filter(t => !t.cats.includes(c.id));
        const customs = mine.filter(t => !plats.some(p => E.catalogTechId(p.id) === t.id));
        const badge = state === 'selected' ? `${mine.length} selected` : state ? app.find(x => x.id === state).label : '';
        const pend = st.pending && st.pending.cat === c.id ? st.pending : null;
        return `<details class="tmc-cat${state === 'selected' ? ' has-tech' : ''}" data-cat="${esc(c.id)}"${st.open.has(c.id) ? ' open' : ''}>
<summary data-k="sum-${esc(c.id)}"><span class="tmc-cat-icon">${icon(c.icon)}</span><span class="tmc-cat-name">${esc(c.name)}${c.custom ? ' <span class="tmc-tag">Your category</span>' : ''}</span><span class="tmc-cat-badge" data-badge="${esc(c.id)}">${esc(badge)}</span></summary>
<div class="tmc-cat-body">
${plats.length ? `<p class="tmc-small tmc-muted">Click what you use. Starter suggestions, not a full list.</p><div class="tmc-plats">${plats.map(p => { const on = !!mine.find(t => t.id === E.catalogTechId(p.id)); return `<button type="button" class="tmc-plat" aria-pressed="${on}" data-plat="${esc(p.id)}" data-pcat="${esc(c.id)}" data-k="plat-${esc(c.id)}-${esc(p.id)}"><span class="tmc-plat-badge" aria-hidden="true">${initials(p.name)}</span><span>${esc(p.name)}</span>${cat.get(p.id).cats.length > 1 && on ? '' : ''}</button>`; }).join('')}</div>` : '<p class="tmc-small tmc-muted">Add the technology you use for this part of your business.</p>'}
${customs.length ? `<p class="tmc-sub">Also in this category</p><ul class="tmc-mine">${customs.map(t => `<li><span>${esc(t.name)}</span>${t.custom ? ' <span class="tmc-tag">Added by you</span>' : ''}${t.cats.length > 1 ? ` <span class="tmc-tag tmc-tag-soft">Also in ${esc(t.cats.filter(x => x !== c.id).map(x => catOf(x).name).join(', '))}</span>` : ''}<button type="button" class="tmc-x" data-unlink="${esc(t.id)}" data-ucat="${esc(c.id)}" aria-label="Remove ${esc(t.name)} from ${esc(c.name)}" data-k="unl-${esc(c.id)}-${esc(t.id)}">×</button></li>`).join('')}</ul>` : ''}
<form class="tmc-add" data-add-tech="${esc(c.id)}"><label for="${pid}-add-${esc(c.id)}" class="tmc-add-l">${icon('plus')} Add technology</label><div class="tmc-add-row"><input id="${pid}-add-${esc(c.id)}" type="text" maxlength="${def.limits.name}" placeholder="Name of the platform you use" autocomplete="off" data-k="add-${esc(c.id)}"><button type="submit" class="tmc-btn tmc-btn-sm tmc-btn-secondary" data-k="addb-${esc(c.id)}">Add</button></div></form>
${pend ? `<div class="tmc-confirm" role="group" aria-label="Possible duplicate"><p>Is <strong>${esc(pend.name)}</strong> the same as ${pend.techs.map(t => `<strong>${esc(t.name)}</strong>`).join(' or ')}, already in your stack?</p><div class="tmc-row">${pend.techs.map(t => `<button type="button" class="tmc-btn tmc-btn-sm tmc-btn-primary" data-same="${esc(t.id)}" data-k="same-${esc(t.id)}">Yes, same as ${esc(t.name)}</button>`).join('')}<button type="button" class="tmc-btn tmc-btn-sm tmc-btn-secondary" data-different data-k="diff">No, it’s a different product</button></div></div>` : ''}
${reuse.length ? `<div class="tmc-reuse"><p class="tmc-sub">Using technology from another category here too?</p><div class="tmc-chips">${reuse.map(t => `<button type="button" class="tmc-chip" data-reuse="${esc(t.id)}" data-rcat="${esc(c.id)}" data-k="re-${esc(c.id)}-${esc(t.id)}">+ ${esc(t.name)}</button>`).join('')}</div></div>` : ''}
${mine.length ? '' : `<fieldset class="tmc-app"><legend>Nothing selected here yet. Is that because…</legend><div class="tmc-radios">${app.filter(x => x.id !== 'selected').map(x => `<label class="tmc-radio"><input type="radio" name="${pid}-app-${esc(c.id)}" value="${x.id}" data-app="${esc(c.id)}"${state === x.id ? ' checked' : ''} data-k="app-${esc(c.id)}-${x.id}"><span>${esc(x.label)}</span></label>`).join('')}</div></fieldset>`}
${c.custom ? `<button type="button" class="tmc-link tmc-small" data-del-cat="${esc(c.id)}" data-k="delc-${esc(c.id)}">Remove this category</button>` : ''}
</div></details>`;
      };
      frame('stack', `<ol class="tmc-steps-mini">${STAGES[0].steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol>
<div class="tmc-stack">
<div class="tmc-cats">${cats().map(card).join('')}
<form class="tmc-add tmc-add-cat" data-add-cat><label for="${pid}-addcat" class="tmc-add-l">${icon('plus')} Add technology category</label><p class="tmc-small tmc-muted">For your industry or business model, e.g. ${esc(def.custom_category_examples.slice(0, 4).join(', '))}.</p><div class="tmc-add-row"><input id="${pid}-addcat" type="text" maxlength="${def.limits.name}" placeholder="Category name" autocomplete="off" data-k="addcat"><button type="submit" class="tmc-btn tmc-btn-sm tmc-btn-secondary" data-k="addcatb">Add category</button></div></form></div>
<aside class="tmc-summary" aria-label="Your tech stack so far"><h3>Your tech stack</h3>
<div class="tmc-sum-stats"><div><p class="tmc-sum-n">${sm.techs}</p><p class="tmc-sum-l">unique ${sm.techs === 1 ? 'technology' : 'technologies'}</p></div><div><p class="tmc-sum-n">${sm.categories}<span class="tmc-sum-of">/${sm.categories_total}</span></p><p class="tmc-sum-l">categories mapped</p></div><div><p class="tmc-sum-n">${sm.custom}</p><p class="tmc-sum-l">added by you</p></div></div>
${live().length ? `<ul class="tmc-sum-list">${live().map(t => `<li><span>${esc(t.name)}</span>${t.cats.length > 1 ? `<span class="tmc-tag tmc-tag-soft" title="${esc(t.cats.map(c => catOf(c).name).join(', '))}">${t.cats.length} categories</span>` : ''}</li>`).join('')}</ul><p class="tmc-small tmc-muted">A tool used in several categories counts once.</p>` : '<p class="tmc-small tmc-muted">Nothing yet. Open a category to start.</p>'}</aside></div>`,
        `<button type="button" class="tmc-btn tmc-btn-primary" data-next data-k="next">${esc(STAGES[0].cta)}</button>`);
      el.querySelectorAll('details.tmc-cat').forEach(d => d.addEventListener('toggle', () => { if (d.open) st.open.add(d.dataset.cat); else st.open.delete(d.dataset.cat); }));
      el.querySelectorAll('[data-plat]').forEach(b => b.addEventListener('click', () => { toggleCatalog(b.dataset.plat, b.dataset.pcat); changed({ wait: 400 }); rerender(); }));
      el.querySelectorAll('[data-reuse]').forEach(b => b.addEventListener('click', () => { const t = techOf(b.dataset.reuse); addTechToCat(t, b.dataset.rcat); changed(); rerender(); announce(`${t.name} now also in ${catOf(b.dataset.rcat).name}.`); }));
      el.querySelectorAll('[data-unlink]').forEach(b => b.addEventListener('click', () => {
        const t = techOf(b.dataset.unlink); const cid = b.dataset.ucat;
        t.cats = t.cats.filter(c => c !== cid); delete t.uses[cid]; if (!t.cats.length) removeTech(t.id);
        changed(); rerender(); announce(`${t.name} removed from ${catOf(cid).name}.`);
      }));
      el.querySelectorAll('[data-app]').forEach(r => r.addEventListener('change', () => { st.a.cat_state[r.dataset.app] = r.value; changed(); rerender(); }));
      el.querySelectorAll('[data-add-tech]').forEach(f => f.addEventListener('submit', e => {
        e.preventDefault();
        const cid = f.dataset.addTech; const input = f.querySelector('input');
        const name = input.value.replace(/\s+/g, ' ').trim().slice(0, def.limits.name);
        if (!name) { input.focus(); return; }
        const m = E.matchName(def, st.a, name);
        if (m.kind === 'existing') { addTechToCat(techOf(m.tech.id), cid); announce(`${m.tech.name} is already in your stack, so it’s now linked to ${catOf(cid).name} too.`); }
        else if (m.kind === 'catalog') { const id = E.catalogTechId(m.platform.id); if (techOf(id)) addTechToCat(techOf(id), cid); else toggleCatalog(m.platform.id, cid); }
        else if (m.kind === 'similar') { st.pending = { cat: cid, name, techs: m.techs }; rerender(); const b = el.querySelector('[data-same]'); if (b) b.focus(); return; }
        else addCustom(name, cid);
        changed(); st.pending = null; rerender();
        const inp = el.querySelector(`[data-k="add-${CSS.escape(cid)}"]`); if (inp) inp.focus();
      }));
      el.querySelectorAll('[data-same]').forEach(b => b.addEventListener('click', () => { const t = techOf(b.dataset.same); const cid = st.pending.cat; addTechToCat(t, cid); st.pending = null; changed(); rerender(); announce(`Linked to ${t.name}. Still one technology.`); }));
      const diff = el.querySelector('[data-different]');
      if (diff) diff.addEventListener('click', () => { const p = st.pending; st.pending = null; addCustom(p.name, p.cat); changed(); rerender(); });
      el.querySelector('[data-add-cat]').addEventListener('submit', e => {
        e.preventDefault();
        const input = e.target.querySelector('input'); const name = input.value.replace(/\s+/g, ' ').trim().slice(0, def.limits.name);
        if (!name) { input.focus(); return; }
        if (cats().some(c => c.name.toLowerCase() === name.toLowerCase())) { input.setCustomValidity('You already have that category.'); input.reportValidity(); return; }
        const id = E.newCustomCatId(); st.a.custom_cats.push({ id, name }); st.open.add(id); changed(); rerender();
        const inp = el.querySelector(`[data-k="add-${CSS.escape(id)}"]`); if (inp) inp.focus();
        announce(`${name} category added.`);
      });
      el.querySelector('[data-add-cat] input').addEventListener('input', e => e.target.setCustomValidity(''));
      el.querySelectorAll('[data-del-cat]').forEach(b => b.addEventListener('click', () => {
        const cid = b.dataset.delCat;
        st.a.custom_cats = st.a.custom_cats.filter(c => c.id !== cid);
        for (const t of [...st.a.techs]) { t.cats = t.cats.filter(c => c !== cid); delete t.uses[cid]; if (!t.cats.length) removeTech(t.id); }
        delete st.a.cat_state[cid]; changed(); rerender();
      }));
      el.querySelector('[data-next]').addEventListener('click', () => {
        if (!live().length) { showMissing([{ label: 'Add at least one technology to continue.' }]); return; }
        st.cursor = st.a.cursor || live()[0].id; go('understand');
      });
    }
    function addCustom(name, cid) {
      if (live().length >= def.limits.techs) return;
      st.a.techs.push({ id: E.newCustomTechId(), name, cats: [cid], uses: {}, functions: [], owner: {}, access: { roles: [] }, friction: [], cost: {}, updated_at: new Date().toISOString() });
      delete st.a.cat_state[cid];
      announce(`${name} added to ${catOf(cid).name}.`);
    }

    // ------------------------------------------------------------ 2. understand (one technology at a time)
    function renderUnderstand() {
      st.a = E.normalize(def, st.a);
      const list = live();
      if (!list.length) { go('stack'); return; }
      const t = techOf(st.cursor) && !techOf(st.cursor).retired ? techOf(st.cursor) : list[0];
      st.cursor = t.id;
      if (st.a.cursor !== t.id) { st.a.cursor = t.id; changed({ wait: 800 }); }
      const i = list.indexOf(t);
      const Q = def.questions;
      const p = t.catalog && E.catalog(def).get(t.catalog);
      const fl = fns();
      const rs = roles();
      const k = id => `${id}-${t.id}`;
      const chips = (name, options, selected, extraAttr) => `<div class="tmc-chips">${options.map(o => `<button type="button" class="tmc-chip" aria-pressed="${selected.includes(o.id)}" data-${name}="${esc(o.id)}"${extraAttr || ''} data-k="${esc(name)}-${esc(o.id)}-${esc(extraAttr || '')}">${esc(o.label)}</button>`).join('')}</div>`;
      const radios = (name, levels, value) => `<div class="tmc-radios">${levels.map(l => `<label class="tmc-radio"><input type="radio" name="${pid}-${name}-${esc(t.id)}" value="${esc(l.id)}" data-r="${name}"${value === l.id ? ' checked' : ''} data-k="r-${name}-${esc(l.id)}"><span>${esc(l.label)}</span></label>`).join('')}</div>`;
      const purposes = t.cats.map(cid => {
        const c = catOf(cid);
        const opts2 = [...new Set([...(p ? p.uses : []), ...(c.uses || [])])];
        const mine = t.uses[cid] || [];
        const all = [...new Set([...opts2, ...mine])];
        return `<div class="tmc-purpose"><p class="tmc-sub">${t.cats.length > 1 ? `In ${esc(c.name)}` : 'Uses'}</p>${chips('use', all.map(u => ({ id: u, label: u })), mine, ` data-ucat="${esc(cid)}"`)}
<form class="tmc-add-inline" data-add-use="${esc(cid)}"><label class="tmc-sr" for="${pid}-use-${esc(cid)}">Add your own use in ${esc(c.name)}</label><input id="${pid}-use-${esc(cid)}" type="text" maxlength="80" placeholder="Add your own use" data-k="${k('use')}-${esc(cid)}"><button type="submit" class="tmc-btn tmc-btn-sm tmc-btn-secondary">Add</button></form></div>`;
      }).join('');
      const c = t.cost;
      const amountField = (label, val, attr) => `<label class="tmc-money"><span>${esc(label)}</span><span class="tmc-money-in"><span aria-hidden="true">$</span><input type="text" inputmode="decimal" value="${val === null || val === undefined ? '' : val}" ${attr} data-k="${attr}"></span></label>`;
      const costMore = c.mode === 'monthly' ? amountField('Amount per month', c.amount, 'data-amount')
        : c.mode === 'annual' ? amountField('Amount per year', c.amount, 'data-amount')
        : c.mode === 'one_time' ? amountField('One-time amount', c.amount, 'data-amount')
        : c.mode === 'usage' ? `${amountField('Typical month (estimate, optional)', c.amount, 'data-amount')}<p class="tmc-small tmc-muted">Usage-based costs are shown as estimates.</p>`
        : c.mode === 'bundled' ? `<label class="tmc-field"><span>Included with</span><select data-bundled data-k="bundled"><option value="">Choose…</option>${list.filter(x => x.id !== t.id).map(x => `<option value="${esc(x.id)}"${c.bundled_with === x.id ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label><p class="tmc-small tmc-muted">Counted once, under that subscription.</p>`
        : c.mode === 'multiple' ? `<div class="tmc-lines">${(c.extra.length ? c.extra : [{ label: '', amount: null, freq: 'monthly' }]).map((x, j) => `<div class="tmc-line"><label class="tmc-field"><span>Account or plan</span><input type="text" maxlength="60" value="${esc(x.label)}" data-line="${j}" data-lf="label" data-k="line-${j}-l"></label>${amountField('Amount', x.amount, `data-line="${j}" data-lf="amount"`)}<label class="tmc-field"><span>Billed</span><select data-line="${j}" data-lf="freq" data-k="line-${j}-f">${[['monthly', 'Monthly'], ['annual', 'Yearly'], ['one_time', 'One time'], ['usage', 'By usage']].map(([v, l]) => `<option value="${v}"${x.freq === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label></div>`).join('')}<button type="button" class="tmc-link" data-add-line data-k="addline">+ Add another subscription</button></div>`
        : '';
      const ownerMore = ['team', 'provider', 'shared'].includes(t.owner.kind) ? `<div class="tmc-two">${rs.length ? `<label class="tmc-field"><span>Role from your Role Architect</span><select data-owner-role data-k="orole"><option value="">—</option>${rs.map(r => `<option value="${esc(r.id)}"${t.owner.role_id === r.id ? ' selected' : ''}>${esc(r.title)}${r.person ? ` (${esc(r.person)})` : ''}</option>`).join('')}</select></label>` : ''}<label class="tmc-field"><span>${rs.length ? 'Or name the person or company' : 'Person, role or company'}</span><input type="text" maxlength="60" value="${esc(t.owner.name || '')}" data-owner-name data-k="oname"></label></div>` : '';
      const accessOpts = [{ id: 'Me', label: 'Me' }, ...rs.map(r => ({ id: r.title, label: r.title })), { id: 'Team members', label: 'Team members' }, { id: 'Contractors or providers', label: 'Contractors or providers' }];
      const ts = E.techState(def, st.a, t);
      frame('understand', `<div class="tmc-und">
<nav class="tmc-rail" aria-label="Your technologies"><ol>${list.map((x, j) => { const s2 = E.techState(def, st.a, x); return `<li><button type="button" data-cursor="${esc(x.id)}"${x.id === t.id ? ' aria-current="true"' : ''} data-k="cur-${esc(x.id)}"><span class="tmc-ring" style="--p:${Math.round((s2.answered / s2.total) * 100)}" aria-hidden="true"></span><span>${esc(x.name)}</span><span class="tmc-sr">, ${s2.answered} of ${s2.total} answered</span></button></li>`; }).join('')}</ol></nav>
<article class="tmc-tcard" aria-labelledby="${pid}-tn">
<header class="tmc-tcard-h"><span class="tmc-tcard-badge" aria-hidden="true">${initials(t.name)}</span><div><h3 id="${pid}-tn">${esc(t.name)} <span class="tmc-muted tmc-small">— Technology ${i + 1} of ${list.length}</span></h3>
<p class="tmc-small">${t.cats.map(cid => `<span class="tmc-tag tmc-tag-soft">${esc(catOf(cid).name)}</span>`).join(' ')}</p></div><p class="tmc-small tmc-muted tmc-tcard-n">${ts.answered} of ${ts.total} answered</p></header>
<section class="tmc-q"><h4>${esc(Q.purpose.label)}</h4><p class="tmc-small tmc-muted">${esc(Q.purpose.help)}</p>${purposes}</section>
<section class="tmc-q"><h4>${esc(Q.functions.label)}</h4><p class="tmc-small tmc-muted">${esc(fl.source === 'profile' ? Q.functions.help : Q.functions.help_fallback)}</p>${chips('fn', fl.list.map(f => ({ id: f.id, label: f.name })), t.functions)}</section>
<section class="tmc-q"><h4>${esc(Q.cost.label)}</h4>${radios('cost', Q.cost.modes, c.mode)}${costMore ? `<div class="tmc-more">${costMore}</div>` : ''}</section>
<section class="tmc-q"><h4>${esc(Q.owner.label)}</h4>${radios('owner', Q.owner.kinds, t.owner.kind)}${ownerMore ? `<div class="tmc-more">${ownerMore}</div>` : ''}</section>
<section class="tmc-q"><h4>${esc(Q.access.label)}</h4>${chips('acc', accessOpts, t.access.roles)}<p class="tmc-sub">${esc(Q.access.sole.label)}</p>${radios('sole', Q.access.sole.levels, t.access.sole)}<p class="tmc-small tmc-muted">${esc(Q.access.note)}</p></section>
<section class="tmc-q"><h4>${esc(Q.util.label)}</h4>${radios('util', Q.util.levels, t.util)}</section>
<section class="tmc-q"><h4>${esc(Q.crit.label)}</h4>${radios('crit', Q.crit.levels, t.crit)}</section>
<section class="tmc-q"><h4>${esc(Q.friction.label)}</h4>${chips('fr', Q.friction.options, t.friction)}${t.friction.includes('other') ? `<label class="tmc-field"><span>What else?</span><input type="text" maxlength="200" value="${esc(t.friction_other || '')}" data-fr-other data-k="frother"></label>` : ''}</section>
<div class="tmc-row tmc-tcard-nav"><button type="button" class="tmc-btn tmc-btn-secondary tmc-btn-sm" data-prev-tech${i === 0 ? ' disabled' : ''} data-k="prevt">Previous technology</button><button type="button" class="tmc-btn tmc-btn-primary tmc-btn-sm" data-next-tech data-k="nextt">${i < list.length - 1 ? `Next: ${esc(list[i + 1].name)}` : 'Done with my technologies'}</button><span class="tmc-small tmc-muted">Not sure? Skip anything and come back later.</span></div>
</article></div>`,
        `<button type="button" class="tmc-btn tmc-btn-secondary" data-go="stack">Back</button><button type="button" class="tmc-btn tmc-btn-primary" data-to-connect data-k="toconn">${esc(STAGES[1].cta)}</button>`, { lead: null });
      const touch = () => { stamp(t); changed({ wait: 600 }); };
      el.querySelectorAll('[data-cursor]').forEach(b => b.addEventListener('click', () => { st.cursor = b.dataset.cursor; render(); const h = el.querySelector(`#${pid}-tn`); if (h) { h.setAttribute('tabindex', '-1'); h.focus(); } }));
      el.querySelectorAll('[data-use]').forEach(b => b.addEventListener('click', () => { const cid = b.dataset.ucat; const u = t.uses[cid] = t.uses[cid] || []; const v = b.dataset.use; t.uses[cid] = u.includes(v) ? u.filter(x => x !== v) : [...u, v]; touch(); rerender(); }));
      el.querySelectorAll('[data-add-use]').forEach(f => f.addEventListener('submit', e => { e.preventDefault(); const v = f.querySelector('input').value.replace(/\s+/g, ' ').trim().slice(0, 80); if (!v) return; const cid = f.dataset.addUse; t.uses[cid] = [...new Set([...(t.uses[cid] || []), v])]; touch(); rerender(); const n = el.querySelector(`[data-k="${CSS.escape(`use-${t.id}-${cid}`)}"]`); if (n) n.focus(); }));
      el.querySelectorAll('[data-fn]').forEach(b => b.addEventListener('click', () => { const v = b.dataset.fn; t.functions = t.functions.includes(v) ? t.functions.filter(x => x !== v) : [...t.functions, v]; touch(); rerender(); }));
      el.querySelectorAll('[data-acc]').forEach(b => b.addEventListener('click', () => { const v = b.dataset.acc; t.access.roles = t.access.roles.includes(v) ? t.access.roles.filter(x => x !== v) : [...t.access.roles, v]; touch(); rerender(); }));
      el.querySelectorAll('[data-fr]').forEach(b => b.addEventListener('click', () => {
        const v = b.dataset.fr; let f = t.friction.includes(v) ? t.friction.filter(x => x !== v) : [...t.friction, v];
        if (v === 'none' && f.includes('none')) f = ['none']; else f = f.filter(x => x !== 'none' || v === 'none');
        t.friction = f; touch(); rerender();
      }));
      el.querySelectorAll('[data-r]').forEach(r => r.addEventListener('change', () => {
        const q = r.dataset.r; const v = r.value;
        if (q === 'cost') t.cost = Object.assign({ amount: null, extra: [], bundled_with: null }, t.cost, { mode: v });
        else if (q === 'owner') t.owner = Object.assign({}, t.owner, { kind: v });
        else if (q === 'sole') t.access.sole = v;
        else t[q] = v;
        touch(); rerender();
      }));
      const amount = el.querySelector('[data-amount]');
      if (amount) amount.addEventListener('input', () => { t.cost.amount = amount.value.trim() === '' ? null : amount.value; touch(); });
      el.querySelectorAll('[data-line]').forEach(n => n.addEventListener(n.tagName === 'SELECT' ? 'change' : 'input', () => {
        const j = Number(n.dataset.line); const lines = t.cost.extra.length ? t.cost.extra : [{ label: '', amount: null, freq: 'monthly' }];
        lines[j] = Object.assign({ label: '', amount: null, freq: 'monthly' }, lines[j], { [n.dataset.lf]: n.value }); t.cost.extra = lines; touch();
      }));
      const addLine = el.querySelector('[data-add-line]');
      if (addLine) addLine.addEventListener('click', () => { t.cost.extra = [...(t.cost.extra.length ? t.cost.extra : [{ label: '', amount: null, freq: 'monthly' }]), { label: '', amount: null, freq: 'monthly' }]; touch(); rerender(); });
      const bun = el.querySelector('[data-bundled]');
      if (bun) bun.addEventListener('change', () => { t.cost.bundled_with = bun.value || null; touch(); });
      const orole = el.querySelector('[data-owner-role]');
      if (orole) orole.addEventListener('change', () => { t.owner.role_id = orole.value || null; touch(); });
      const oname = el.querySelector('[data-owner-name]');
      if (oname) oname.addEventListener('input', () => { t.owner.name = oname.value; touch(); });
      const fro = el.querySelector('[data-fr-other]');
      if (fro) fro.addEventListener('input', () => { t.friction_other = fro.value; touch(); });
      el.querySelector('[data-prev-tech]').addEventListener('click', () => { st.cursor = list[i - 1].id; render(); el.querySelector(`#${pid}-tn`).setAttribute('tabindex', '-1'); el.querySelector(`#${pid}-tn`).focus(); });
      el.querySelector('[data-next-tech]').addEventListener('click', () => { if (i < list.length - 1) { st.cursor = list[i + 1].id; render(); const h = el.querySelector(`#${pid}-tn`); h.setAttribute('tabindex', '-1'); h.focus(); el.scrollIntoView({ block: 'start', behavior: reduced() ? 'auto' : 'smooth' }); } else go('connect'); });
      el.querySelector('[data-to-connect]').addEventListener('click', () => go('connect'));
    }

    // ------------------------------------------------------------ 3. connect
    function pairSvg(c) {
      const type = c ? c.type : null;
      const s = type && EDGE[type] ? EDGE[type] : null;
      const cls = s ? `tmc-e-${s.cls}` : 'tmc-e-open';
      const head = flip => `<svg class="tmc-pair-head" viewBox="0 0 10 12" aria-hidden="true"><path d="${flip ? 'M9,1 L2,6 L9,11' : 'M1,1 L8,6 L1,11'}"/></svg>`;
      return `<span class="tmc-pair-line ${cls}${type === 'not_needed' ? ' is-hidden' : ''}" aria-hidden="true">${c && c.dir === 'both' ? head(true) : ''}<svg class="tmc-pair-track" viewBox="0 0 100 6" preserveAspectRatio="none"><path class="tmc-e-line" d="M0,3 L100,3" ${s && s.dash ? `stroke-dasharray="${s.dash}"` : type ? '' : 'stroke-dasharray="2 5"'}/>${type === 'auto' ? '<path class="tmc-e-flow" d="M0,3 L100,3"/>' : ''}</svg>${head(false)}</span>`;
    }
    function whoBlock(c) {
      const rs = roles();
      return `<fieldset class="tmc-who"><legend>Who is responsible for moving this information?</legend><div class="tmc-radios tmc-radios-row">
<label class="tmc-radio"><input type="radio" name="${pid}-who-${esc(c.id)}" value="me" data-who="${esc(c.id)}"${c.who.kind === 'me' ? ' checked' : ''} data-k="who-${esc(c.id)}-me"><span>You</span></label>
${rs.map(r => `<label class="tmc-radio"><input type="radio" name="${pid}-who-${esc(c.id)}" value="role:${esc(r.id)}" data-who="${esc(c.id)}"${c.who.kind === 'role' && c.who.role_id === r.id ? ' checked' : ''} data-k="who-${esc(c.id)}-${esc(r.id)}"><span>${esc(r.title)}${r.person ? ` (${esc(r.person)})` : ''}</span></label>`).join('')}
<label class="tmc-radio"><input type="radio" name="${pid}-who-${esc(c.id)}" value="person" data-who="${esc(c.id)}"${c.who.kind === 'person' ? ' checked' : ''} data-k="who-${esc(c.id)}-p"><span>Someone else</span></label>
<label class="tmc-radio"><input type="radio" name="${pid}-who-${esc(c.id)}" value="unknown" data-who="${esc(c.id)}"${c.who.kind === 'unknown' ? ' checked' : ''} data-k="who-${esc(c.id)}-u"><span>Not sure</span></label></div>
${c.who.kind === 'person' ? `<label class="tmc-field"><span>Name or role</span><input type="text" maxlength="60" value="${esc(c.who.name || '')}" data-who-name="${esc(c.id)}" data-k="whon-${esc(c.id)}"></label>` : ''}</fieldset>
<details class="tmc-opt"${c.freq || c.minutes !== null || c.issues ? ' open' : ''}><summary>Add details (optional): how often, how long, any problems</summary><div class="tmc-two">
<label class="tmc-field"><span>How often?</span><select data-cfreq="${esc(c.id)}" data-k="cf-${esc(c.id)}"><option value="">—</option>${def.frequencies.map(f => `<option value="${f.id}"${c.freq === f.id ? ' selected' : ''}>${esc(f.label)}</option>`).join('')}</select></label>
<label class="tmc-field"><span>Minutes each time (estimate)</span><input type="number" inputmode="numeric" min="0" max="600" value="${c.minutes === null ? '' : c.minutes}" data-cmin="${esc(c.id)}" data-k="cm-${esc(c.id)}"></label></div>
<label class="tmc-field"><span>Any challenges?</span><input type="text" maxlength="200" value="${esc(c.issues || '')}" data-cissue="${esc(c.id)}" data-k="ci-${esc(c.id)}"></label></details>`;
    }
    function connCard(q, i) {
      const c = q.conn; const from = techOf(q.from); const to = techOf(q.to);
      const types = def.connection_types;
      return `<li class="tmc-pair${c ? ` is-${esc(c.type)}` : ''}" data-pair="${esc(q.key)}" style="--i:${i}">
<div class="tmc-pair-viz"><span class="tmc-pcard"><span class="tmc-plat-badge" aria-hidden="true">${initials(from.name)}</span>${esc(from.name)}</span>${pairSvg(c)}${c && (c.type === 'manual' || c.type === 'partial') && c.who.kind ? `<span class="tmc-pair-who${c.who.kind === 'me' ? ' is-you' : ''}">${esc(E.whoText(related, c.who))}</span>` : ''}<span class="tmc-pcard"><span class="tmc-plat-badge" aria-hidden="true">${initials(to.name)}</span>${esc(to.name)}</span></div>
<fieldset class="tmc-pair-q"><legend>${esc(q.q)}${q.why ? ` <span class="tmc-small tmc-muted">${esc(q.why)}</span>` : ''}</legend><div class="tmc-radios">${types.map(t2 => `<label class="tmc-radio"><input type="radio" name="${pid}-c-${esc(q.key)}" value="${t2.id}" data-ctype="${esc(q.key)}"${c && c.type === t2.id ? ' checked' : ''} data-k="ct-${esc(q.key)}-${t2.id}"><span>${esc(t2.label)}</span></label>`).join('')}</div></fieldset>
${c && c.type !== 'not_needed' ? `<div class="tmc-pair-more"><div class="tmc-row tmc-small"><span>Direction:</span><button type="button" class="tmc-chip" aria-pressed="${c.dir === 'one'}" data-cdir="${esc(c.id)}" data-v="one" data-k="cd1-${esc(c.id)}">${esc(from.name)} → ${esc(to.name)}</button><button type="button" class="tmc-chip" aria-pressed="${c.dir === 'both'}" data-cdir="${esc(c.id)}" data-v="both" data-k="cd2-${esc(c.id)}">Both ways</button><button type="button" class="tmc-link" data-cswap="${esc(c.id)}" data-k="csw-${esc(c.id)}">Swap</button></div>
<p class="tmc-small tmc-muted">Information: ${esc(c.info.join(', ') || q.info)}</p>${c.type === 'manual' || c.type === 'partial' ? whoBlock(c) : ''}</div>` : ''}</li>`;
    }
    function renderConnect() {
      st.a = E.normalize(def, st.a);
      const qs = E.connectionQuestions(def, st.a, related);
      const keys = new Set(qs.map(q => [q.from, q.to].sort().join('|')));
      const added = st.a.conns.filter(c => !keys.has([c.from, c.to].sort().join('|')));
      const answered = qs.filter(q => q.conn).length;
      const list = live();
      frame('connect', `${qs.length ? `<div class="tmc-meter"><p><strong>${answered} of ${qs.length}</strong> answered</p><span class="tmc-meter-bar"><span style="width:${qs.length ? Math.round(answered / qs.length * 100) : 0}%"></span></span></div>
<ol class="tmc-pairs">${qs.map(connCard).join('')}</ol>` : `<p class="tmc-note">${list.length < 2 ? 'With one technology there’s nothing to connect yet. You can add more on Stage 1, or add a connection below.' : 'None of your technologies have an obvious handoff between them. If information does move between any of them, add it below.'}</p>`}
<section class="tmc-addconn" aria-labelledby="${pid}-ac"><h3 id="${pid}-ac">Add a connection we didn’t ask about</h3>
${added.length ? `<ul class="tmc-added">${added.map(c => `<li><span>${esc(techOf(c.from).name)} ${c.dir === 'both' ? '↔' : '→'} ${esc(techOf(c.to).name)}</span> <span class="tmc-tag tmc-tag-${esc(c.type)}">${esc(def.connection_types.find(x => x.id === c.type).short)}</span>${c.info.length ? ` <span class="tmc-small tmc-muted">${esc(c.info.join(', '))}</span>` : ''}${(c.type === 'manual' || c.type === 'partial') && c.who.kind ? ` <span class="tmc-small">· ${esc(E.whoText(related, c.who))}</span>` : ''}<button type="button" class="tmc-x" data-cdel="${esc(c.id)}" aria-label="Remove connection ${esc(techOf(c.from).name)} to ${esc(techOf(c.to).name)}" data-k="cdel-${esc(c.id)}">×</button></li>`).join('')}</ul>` : ''}
${list.length >= 2 ? `<form class="tmc-addconn-f" data-addconn><div class="tmc-three"><label class="tmc-field"><span>From</span><select name="from" required data-k="acf"><option value="">Choose…</option>${list.map(t => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}</select></label>
<label class="tmc-field"><span>To</span><select name="to" required data-k="act"><option value="">Choose…</option>${list.map(t => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}</select></label>
<label class="tmc-field"><span>What information moves?</span><input name="info" type="text" maxlength="80" placeholder="e.g. Orders, client details" data-k="aci"></label></div>
<label class="tmc-field"><span>How does it happen today?</span><select name="type" required data-k="acty">${def.connection_types.filter(t2 => t2.id !== 'not_needed').map(t2 => `<option value="${t2.id}">${esc(t2.label)}</option>`).join('')}</select></label>
<button type="submit" class="tmc-btn tmc-btn-sm tmc-btn-secondary" data-k="acb">Add connection</button></form>` : ''}</section>`,
        `<button type="button" class="tmc-btn tmc-btn-secondary" data-go="understand">Back</button><button type="button" class="tmc-btn tmc-btn-primary" data-go="ecosystem" data-k="toeco">${esc(STAGES[2].cta)}</button>`);
      const findQ = key => qs.find(q => q.key === key);
      el.querySelectorAll('[data-ctype]').forEach(r => r.addEventListener('change', () => {
        const q = findQ(r.dataset.ctype);
        let c = q.conn;
        if (!c) { c = { id: E.connId(q.from, q.to), key: q.key, from: q.from, to: q.to, info: [q.info], dir: 'one', type: r.value, who: {}, freq: null, minutes: null, issues: null, source: 'suggested' }; st.a.conns.push(c); }
        c.type = r.value;
        if (r.value !== 'manual' && r.value !== 'partial') c.who = {};
        changed({ wait: 300 }); rerender();
        announce(`${techOf(q.from).name} to ${techOf(q.to).name}: ${def.connection_types.find(x => x.id === r.value).short}.`);
      }));
      const connOf = id => st.a.conns.find(c => c.id === id);
      el.querySelectorAll('[data-cdir]').forEach(b => b.addEventListener('click', () => { connOf(b.dataset.cdir).dir = b.dataset.v; changed(); rerender(); }));
      el.querySelectorAll('[data-cswap]').forEach(b => b.addEventListener('click', () => { const c = connOf(b.dataset.cswap); [c.from, c.to] = [c.to, c.from]; changed(); rerender(); }));
      el.querySelectorAll('[data-who]').forEach(r => r.addEventListener('change', () => {
        const c = connOf(r.dataset.who); const v = r.value;
        c.who = v.startsWith('role:') ? { kind: 'role', role_id: v.slice(5), name: null } : { kind: v, role_id: null, name: v === 'person' ? c.who.name || null : null };
        changed(); rerender();
        if (v === 'me') announce('You’re now shown on this connection.');
      }));
      el.querySelectorAll('[data-who-name]').forEach(n => n.addEventListener('input', () => { connOf(n.dataset.whoName).who.name = n.value; changed({ wait: 600 }); }));
      el.querySelectorAll('[data-cfreq]').forEach(n => n.addEventListener('change', () => { connOf(n.dataset.cfreq).freq = n.value || null; changed(); }));
      el.querySelectorAll('[data-cmin]').forEach(n => n.addEventListener('input', () => { connOf(n.dataset.cmin).minutes = n.value === '' ? null : Number(n.value); changed({ wait: 600 }); }));
      el.querySelectorAll('[data-cissue]').forEach(n => n.addEventListener('input', () => { connOf(n.dataset.cissue).issues = n.value; changed({ wait: 600 }); }));
      el.querySelectorAll('[data-cdel]').forEach(b => b.addEventListener('click', () => { st.a.conns = st.a.conns.filter(c => c.id !== b.dataset.cdel); changed(); rerender(); announce('Connection removed.'); }));
      const f = el.querySelector('[data-addconn]');
      if (f) f.addEventListener('submit', e => {
        e.preventDefault();
        const from = f.from.value; const to = f.to.value;
        if (!from || !to || from === to) { f.to.setCustomValidity('Choose two different technologies.'); f.to.reportValidity(); return; }
        const id = E.connId(from, to);
        if (st.a.conns.some(c => [c.from, c.to].sort().join('|') === [from, to].sort().join('|'))) { f.to.setCustomValidity('That connection is already on your map.'); f.to.reportValidity(); return; }
        st.a.conns.push({ id, key: null, from, to, info: f.info.value.trim() ? [f.info.value.trim().slice(0, 80)] : [], dir: 'one', type: f.type.value, who: {}, freq: null, minutes: null, issues: null, source: 'added' });
        changed(); rerender(); announce('Connection added.');
      });
      if (f) f.to.addEventListener('change', () => f.to.setCustomValidity(''));
    }

    // ------------------------------------------------------------ 4. ecosystem
    function ecoFilters() {
      const f = st.eco.filters;
      const a = st.a;
      const T = new Map(a.techs.map(t => [t.id, t]));
      const matchT = t => t && (!f.fn || t.functions.includes(f.fn)) && (!f.cat || t.cats.includes(f.cat)) && (!f.owner || (f.owner === 'unset' ? !t.owner.kind : t.owner.kind === f.owner));
      return { nodeOk: n => n.kind === 'you' ? (!f.type || f.type === 'manual' || f.type === 'partial' || f.type === 'you') : n.kind === 'cluster' ? n.members.some(id => matchT(T.get(id))) : n.kind === 'proposed' ? !f.fn && !f.cat && !f.owner : matchT(n.tech),
        edgeOk: e => (!f.type || (f.type === 'you' ? e.via === 'you' : e.type === f.type)) };
    }
    function renderEcosystem() {
      st.a = E.normalize(def, st.a);
      const p = E.plan(def, st.a, related);
      if (st.eco.mode === 'future' && !p.accepted.length) st.eco.mode = 'current';
      const eco = E.ecosystem(def, st.a, related, { future: st.eco.mode === 'future' });
      const x = E.analysis(def, st.a, related);
      const m = x.metrics;
      const animate = !st.eco.revealed && !reduced();
      st.eco.revealed = true;
      const svg = svgMarkup(eco, { idp: pid, interactive: true, highlight: st.eco.sel && st.eco.sel.kind === 'edge' ? st.eco.sel.id : null });
      const fl = fns();
      const stat = (n, l, extra) => `<div class="tmc-stat"><p class="tmc-stat-n">${n}</p><p class="tmc-stat-l">${esc(l)}</p>${extra ? `<p class="tmc-stat-x">${extra}</p>` : ''}</div>`;
      const cst = x.costs;
      const f = st.eco.filters;
      const sel = (name, label, options) => `<label class="tmc-field tmc-filter"><span>${esc(label)}</span><select data-filter="${name}" data-k="flt-${name}"><option value="">All</option>${options.map(([v, l]) => `<option value="${esc(v)}"${f[name] === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
      frame('ecosystem', `<div class="tmc-stats${animate ? ' is-revealing' : ''}">
${stat(m.techs, 'unique technologies')}
${stat(cst.monthly ? E.money(cst.monthly) : '—', 'known monthly spend', `${cst.estimated ? 'includes estimates · ' : ''}${cst.unknown.length ? `${plural(cst.unknown.length, 'cost')} unknown` : 'all costs known'}`)}
${stat(cst.annual ? E.money(cst.annual) : '—', 'known yearly spend', cst.one_time ? `plus ${E.money(cst.one_time)} one-time` : '')}
${stat(m.auto, 'automatic connections')}${stat(m.manual, 'manual connections')}${stat(m.partial, 'partly automated')}
${stat(m.owner_dependent, 'run through you')}${stat(m.no_owner + m.owner_unset, 'without a set owner', m.owner_unset ? `${m.owner_unset} not answered yet` : '')}${stat(m.critical, 'critical technologies')}</div>
<div class="tmc-eco-bar">
<div class="tmc-seg" role="group" aria-label="Map view"><button type="button" aria-pressed="${st.eco.mode === 'current'}" data-mode="current" data-k="mode-c">Current state</button><button type="button" aria-pressed="${st.eco.mode === 'future'}" data-mode="future"${p.accepted.length ? '' : ' disabled'} data-k="mode-f">Future state${p.accepted.length ? '' : ' (after your plan)'}</button></div>
<div class="tmc-seg" role="group" aria-label="Map or list"><button type="button" aria-pressed="${!st.eco.list}" data-list="0" data-k="lv0">Map</button><button type="button" aria-pressed="${st.eco.list}" data-list="1" data-k="lv1">List</button></div>
<details class="tmc-filters"${Object.values(f).some(Boolean) ? ' open' : ''}><summary>Filter${Object.values(f).filter(Boolean).length ? ` (${Object.values(f).filter(Boolean).length})` : ''}</summary><div class="tmc-filter-row">
${sel('fn', 'Business function', fl.list.map(x2 => [x2.id, x2.name]))}${sel('cat', 'Category', cats().map(c => [c.id, c.name]))}
${sel('type', 'Connection', [['auto', 'Automatic'], ['manual', 'Manual'], ['partial', 'Partly automated'], ['none', 'Missing'], ['unknown', 'Unknown'], ['you', 'Through you']])}
${sel('owner', 'Owner', [...def.questions.owner.kinds.map(k => [k.id, k.label]), ['unset', 'Not answered']])}
<button type="button" class="tmc-link" data-clear-filters data-k="clrf">Clear filters</button></div></details></div>
${st.eco.mode === 'future' ? '<p class="tmc-note tmc-note-future">Future state: what your accepted recommendations propose. Nothing here is in place yet. Your current map changes only when you mark an improvement as done and confirm it.</p>' : ''}
<div class="tmc-eco">
<div class="tmc-canvas${animate ? ' is-revealing' : ''}"${st.eco.list ? ' hidden' : ''}>
<div class="tmc-zoom" role="group" aria-label="Zoom"><button type="button" data-zoom="in" aria-label="Zoom in" data-k="zin">+</button><button type="button" data-zoom="out" aria-label="Zoom out" data-k="zout">−</button><button type="button" data-zoom="fit" data-k="zfit">Fit</button>${Object.keys(st.a.canvas.positions).length ? '<button type="button" data-reset-layout data-k="zreset">Reset layout</button>' : ''}</div>
<svg class="tmc-svg" role="group" aria-label="Your technology ecosystem map. Select a technology or connection for details; drag a technology to move it." data-svg>${svg.defs}<g data-vp>${svg.body}</g></svg>
<ul class="tmc-legend" aria-label="Legend">${['auto', 'manual', 'partial', 'none', 'unknown'].concat(st.eco.mode === 'future' ? ['proposed'] : []).map(k => `<li><svg viewBox="0 0 40 10" aria-hidden="true" class="tmc-e-${EDGE[k].cls}"><path class="tmc-e-line" d="M1,5 L39,5" ${EDGE[k].dash ? `stroke-dasharray="${EDGE[k].dash}"` : ''}/></svg>${esc(EDGE[k].label)}</li>`).join('')}<li><span class="tmc-legend-you" aria-hidden="true">You</span>You move it by hand</li></ul></div>
${st.eco.list ? listView(eco) : ''}
<aside class="tmc-detail" data-detail aria-live="polite">${detailHtml(eco)}</aside></div>`,
        `<button type="button" class="tmc-btn tmc-btn-secondary" data-go="connect">Back</button><button type="button" class="tmc-btn tmc-btn-primary" data-go="intel" data-k="tointel">${esc(STAGES[3].cta)}</button>`, { wide: true });
      el.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => { st.eco.mode = b.dataset.mode; st.eco.sel = null; rerender(); }));
      el.querySelectorAll('[data-list]').forEach(b => b.addEventListener('click', () => { st.eco.list = b.dataset.list === '1'; rerender(); }));
      el.querySelectorAll('[data-filter]').forEach(s2 => s2.addEventListener('change', () => { st.eco.filters[s2.dataset.filter] = s2.value || null; rerender(); }));
      el.querySelector('[data-clear-filters]').addEventListener('click', () => { st.eco.filters = {}; rerender(); });
      wireDetail();
      if (!st.eco.list) wireCanvas(eco, animate);
    }
    function listView(eco) {
      const ok = ecoFilters();
      const techs = eco.nodes.filter(n => (n.kind === 'tech' || n.kind === 'proposed') && ok.nodeOk(n));
      return `<div class="tmc-list"><h3>Technologies</h3><ul>${techs.map(n => `<li><button type="button" class="tmc-link" data-pick-node="${esc(n.id)}">${esc(n.name)}</button>${n.tech ? ` <span class="tmc-small tmc-muted">${esc(n.tech.cats.map(c => catOf(c).name).join(', '))}${n.tech.owner.kind ? ` · ${esc(E.ownerText(def, related, n.tech.owner))}` : ''}</span>` : ' <span class="tmc-tag">Proposed</span>'}${n.future === 'retire' ? ' <span class="tmc-tag">Retire?</span>' : ''}</li>`).join('')}</ul>
<h3>Connections</h3>${eco.edges.filter(ok.edgeOk).length ? `<ul>${eco.edges.filter(ok.edgeOk).map(e => `<li><button type="button" class="tmc-link" data-pick-edge="${esc(e.id)}">${esc(techOf(e.conn.from).name)} ${e.dir === 'both' ? '↔' : '→'} ${esc(techOf(e.conn.to).name)}</button> <span class="tmc-tag tmc-tag-${esc(e.type)}">${esc(EDGE[e.type].label)}</span>${e.who ? ` <span class="tmc-small">· ${esc(e.who)}</span>` : ''}</li>`).join('')}</ul>` : '<p class="tmc-muted">No connections match.</p>'}</div>`;
    }
    function detailHtml(eco) {
      const s = st.eco.sel;
      if (!s) return `<p class="tmc-muted tmc-small">Select a technology or a connection to see the details and edit them.${eco.you ? ' The <strong>You</strong> circle shows where you carry information between tools yourself.' : ''}</p>`;
      if (s.kind === 'node' && s.id === 'you') { const ys = eco.edges.filter(e => e.via === 'you'); return `<h3>You</h3><p>You move information by hand between:</p><ul>${ys.map(e => `<li>${esc(techOf(e.conn.from).name)} → ${esc(techOf(e.conn.to).name)}${e.info.length ? ` <span class="tmc-small tmc-muted">(${esc(e.info.join(', '))})</span>` : ''}</li>`).join('')}</ul><p class="tmc-small tmc-muted">This is where you’re acting as the integration layer of your own business.</p>`; }
      if (s.kind === 'node') {
        const t = techOf(s.id);
        if (!t) { const r = E.plan(def, st.a, related).accepted.find(x2 => `x:${x2.id}` === s.id); return r ? `<h3>${esc(r.subject || r.title)}</h3><p class="tmc-tag">Proposed</p><p>${esc(r.title)}</p><p class="tmc-small tmc-muted">Not in place. It joins your current map only once you add it to your stack.</p>` : ''; }
        const Q = def.questions;
        const lab = (list, v) => (list.find(x2 => x2.id === v) || {}).label || '—';
        const cs = st.a.conns.filter(c => c.type !== 'not_needed' && (c.from === t.id || c.to === t.id));
        const subs = E.subscriptions(def, st.a).filter(x2 => x2.techs.includes(t.id));
        const costTxt = t.cost.mode === 'bundled' ? `Included with ${esc((techOf(t.cost.bundled_with) || {}).name || 'another subscription')}` : t.cost.mode === 'free' ? 'Free' : subs.length ? subs.map(x2 => x2.amount === null ? `${esc(x2.label)}: amount unknown` : `${esc(x2.label)}: ${E.money(x2.amount)} ${x2.freq === 'monthly' ? 'a month' : x2.freq === 'annual' ? 'a year' : x2.freq === 'one_time' ? 'one time' : 'a month (estimate)'}`).join('; ') : 'Not answered';
        const fnames = t.functions.map(id => (fns().list.find(f => f.id === id) || def.functions_fallback.find(f => f.id === id) || { name: id }).name);
        return `<h3>${esc(t.name)}</h3><dl class="tmc-dl">
<dt>Categories</dt><dd>${esc(t.cats.map(c => catOf(c).name).join(', '))}</dd>
<dt>Business functions</dt><dd>${esc(fnames.join(', ') || '—')}</dd>
<dt>Purpose</dt><dd>${esc(t.cats.map(c => (t.uses[c] || []).join(', ')).filter(Boolean).join('; ') || '—')}</dd>
<dt>Cost</dt><dd>${costTxt}</dd>
<dt>Responsible</dt><dd>${esc(E.ownerText(def, related, t.owner) || '—')}</dd>
<dt>Access</dt><dd>${esc(t.access.roles.join(', ') || '—')}${t.access.sole ? ` · ${esc(lab(Q.access.sole.levels, t.access.sole))}` : ''}</dd>
<dt>Utilization</dt><dd>${esc(lab(Q.util.levels, t.util))}</dd>
<dt>If it stopped</dt><dd>${esc(lab(Q.crit.levels, t.crit))}</dd>
<dt>Connections</dt><dd>${cs.length ? esc(cs.map(c => `${techOf(c.from).name} ${c.dir === 'both' ? '↔' : '→'} ${techOf(c.to).name} (${def.connection_types.find(x2 => x2.id === c.type).short})`).join('; ')) : '—'}</dd>
<dt>Challenges</dt><dd>${esc(t.friction.map(f2 => f2 === 'other' && t.friction_other ? t.friction_other : lab(Q.friction.options, f2)).join(', ') || '—')}</dd></dl>
<div class="tmc-row"><button type="button" class="tmc-btn tmc-btn-sm tmc-btn-secondary" data-edit-tech="${esc(t.id)}">Edit ${esc(t.name)}</button></div>`;
      }
      const c = st.a.conns.find(x2 => x2.id === s.id);
      if (!c) return '';
      return `<h3>${esc(techOf(c.from).name)} ${c.dir === 'both' ? '↔' : '→'} ${esc(techOf(c.to).name)}</h3><dl class="tmc-dl"><dt>How</dt><dd>${esc(def.connection_types.find(x2 => x2.id === c.type).label)}</dd>
<dt>Information</dt><dd>${esc(c.info.join(', ') || '—')}</dd>${c.type === 'manual' || c.type === 'partial' ? `<dt>Moved by</dt><dd>${esc(E.whoText(related, c.who) || 'Not answered')}</dd>` : ''}
${c.freq ? `<dt>How often</dt><dd>${esc(def.frequencies.find(f => f.id === c.freq).label)}${c.minutes !== null ? `, about ${c.minutes} minutes each time` : ''}</dd>` : ''}${c.issues ? `<dt>Challenges</dt><dd>${esc(c.issues)}</dd>` : ''}</dl>
<label class="tmc-field"><span>Change how it happens</span><select data-edge-type="${esc(c.id)}">${def.connection_types.map(t2 => `<option value="${t2.id}"${c.type === t2.id ? ' selected' : ''}>${esc(t2.short)}</option>`).join('')}</select></label>
<div class="tmc-row"><button type="button" class="tmc-btn tmc-btn-sm tmc-btn-secondary" data-edit-conn>Edit on Connect the Dots</button><button type="button" class="tmc-link" data-del-edge="${esc(c.id)}">Remove</button></div>`;
    }
    function wireDetail() {
      const box = el.querySelector('[data-detail]');
      if (!box) return;
      const et = box.querySelector('[data-edit-tech]');
      if (et) et.addEventListener('click', () => { st.cursor = et.dataset.editTech; go('understand'); });
      const ec = box.querySelector('[data-edit-conn]');
      if (ec) ec.addEventListener('click', () => go('connect'));
      const ty = box.querySelector('[data-edge-type]');
      if (ty) ty.addEventListener('change', () => { const c = st.a.conns.find(x2 => x2.id === ty.dataset.edgeType); c.type = ty.value; if (c.type !== 'manual' && c.type !== 'partial') c.who = {}; changed(); rerender(); });
      const de = box.querySelector('[data-del-edge]');
      if (de) de.addEventListener('click', () => { st.a.conns = st.a.conns.filter(c => c.id !== de.dataset.delEdge); st.eco.sel = null; changed(); rerender(); announce('Connection removed.'); });
      el.querySelectorAll('[data-pick-node]').forEach(b => b.addEventListener('click', () => { st.eco.sel = { kind: 'node', id: b.dataset.pickNode }; paintDetail(); }));
      el.querySelectorAll('[data-pick-edge]').forEach(b => b.addEventListener('click', () => { st.eco.sel = { kind: 'edge', id: b.dataset.pickEdge }; paintDetail(); }));
    }
    function paintDetail() {
      const box = el.querySelector('[data-detail]');
      const eco = E.ecosystem(def, st.a, related, { future: st.eco.mode === 'future' });
      box.innerHTML = detailHtml(eco); wireDetail();
      el.querySelectorAll('.tmc-n, .tmc-e').forEach(n => n.classList.toggle('is-sel', !!st.eco.sel && ((n.dataset.node && st.eco.sel.kind === 'node' && n.dataset.node === st.eco.sel.id) || (n.dataset.edge && st.eco.sel.kind === 'edge' && n.dataset.edge === st.eco.sel.id))));
      if (root.innerWidth < 900) box.scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' });
    }
    function wireCanvas(eco, animate) {
      const svg = el.querySelector('[data-svg]'); const vp = el.querySelector('[data-vp]');
      const ok = ecoFilters();
      el.querySelectorAll('.tmc-n').forEach(n => { const nd = eco.nodes.find(x2 => x2.id === n.dataset.node); n.classList.toggle('is-dim', !!nd && !ok.nodeOk(nd)); });
      el.querySelectorAll('.tmc-e').forEach(n => { const e = eco.edges.find(x2 => x2.id === n.dataset.edge); const f = eco.nodes.find(x2 => x2.id === e.from); const t = eco.nodes.find(x2 => x2.id === e.to); n.classList.toggle('is-dim', !(ok.edgeOk(e) && ok.nodeOk(f) && ok.nodeOk(t))); });
      if (st.eco.sel) el.querySelectorAll('.tmc-n, .tmc-e').forEach(n => n.classList.toggle('is-sel', (n.dataset.node && st.eco.sel.kind === 'node' && n.dataset.node === st.eco.sel.id) || (n.dataset.edge && st.eco.sel.kind === 'edge' && n.dataset.edge === st.eco.sel.id)));
      const apply = () => vp.setAttribute('transform', `translate(${st.eco.tx},${st.eco.ty}) scale(${st.eco.k})`);
      const box = () => svg.getBoundingClientRect();
      function fit() {
        const r = box(); const b = eco.bounds;
        const k = Math.max(0.3, Math.min(1.4, Math.min(r.width / b.w, r.height / b.h)));
        st.eco.k = k; st.eco.tx = (r.width - b.w * k) / 2 - b.x * k; st.eco.ty = (r.height - b.h * k) / 2 - b.y * k; apply();
      }
      const zoomAt = (f, cx, cy) => { const k2 = Math.max(0.3, Math.min(2.5, st.eco.k * f)); st.eco.tx = cx - (cx - st.eco.tx) * (k2 / st.eco.k); st.eco.ty = cy - (cy - st.eco.ty) * (k2 / st.eco.k); st.eco.k = k2; apply(); };
      if (!st.eco.fitted) { fit(); st.eco.fitted = true; } else apply();
      el.querySelectorAll('[data-zoom]').forEach(b => b.addEventListener('click', () => { const r = box(); if (b.dataset.zoom === 'fit') fit(); else zoomAt(b.dataset.zoom === 'in' ? 1.25 : 0.8, r.width / 2, r.height / 2); }));
      const rl = el.querySelector('[data-reset-layout]');
      if (rl) rl.addEventListener('click', () => { st.a.canvas.positions = {}; st.eco.fitted = false; changed(); rerender(); });
      const onWheel = e => { if (!e.ctrlKey && !e.metaKey && Math.abs(e.deltaY) < 40 && !e.deltaMode) { /* let trackpad scroll the page unless pinching */ } e.preventDefault(); const r = box(); zoomAt(e.deltaY < 0 ? 1.1 : 0.9, e.clientX - r.left, e.clientY - r.top); };
      svg.addEventListener('wheel', onWheel, { passive: false });
      // Pointer: drag the background to pan, drag a technology to move it, tap to select.
      let drag = null;
      const pts = new Map();
      svg.addEventListener('pointerdown', e => {
        pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const g = e.target.closest('[data-node], [data-edge], [data-collapse]');
        drag = { id: e.pointerId, x: e.clientX, y: e.clientY, tx: st.eco.tx, ty: st.eco.ty, moved: false, g, node: g && g.dataset.node && g.dataset.node !== 'you' && !g.dataset.node.startsWith('cat:') && !g.dataset.node.startsWith('x:') && st.eco.mode === 'current' ? eco.nodes.find(n => n.id === g.dataset.node) : null, pinch: pts.size === 2 ? { d: dist(), k: st.eco.k } : null };
        if (drag.node) drag.nx = drag.node.x, drag.ny = drag.node.y;
        svg.setPointerCapture(e.pointerId);
      });
      const dist = () => { const [p, q] = [...pts.values()]; return Math.hypot(p.x - q.x, p.y - q.y); };
      svg.addEventListener('pointermove', e => {
        if (!drag) return;
        pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pts.size === 2 && drag.pinch) { const r = box(); const [p, q] = [...pts.values()]; zoomAt((drag.pinch.k * dist() / drag.pinch.d) / st.eco.k, (p.x + q.x) / 2 - r.left, (p.y + q.y) / 2 - r.top); drag.moved = true; return; }
        if (e.pointerId !== drag.id) return;
        const dx = e.clientX - drag.x; const dy = e.clientY - drag.y;
        if (!drag.moved && Math.hypot(dx, dy) < 5) return;
        drag.moved = true;
        if (drag.node) { drag.node.x = Math.round(drag.nx + dx / st.eco.k); drag.node.y = Math.round(drag.ny + dy / st.eco.k); drag.g.setAttribute('transform', `translate(${drag.node.x},${drag.node.y})`); redrawEdges(eco); }
        else { st.eco.tx = drag.tx + dx; st.eco.ty = drag.ty + dy; apply(); }
      });
      const end = e => {
        pts.delete(e.pointerId);
        if (!drag || e.pointerId !== drag.id) return;
        const d = drag; drag = null;
        if (d.moved) { if (d.node) { st.a.canvas.positions[d.node.id] = { x: d.node.x, y: d.node.y }; changed({ wait: 500 }); } return; }
        if (d.g) activate(d.g);
      };
      svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', e => { pts.delete(e.pointerId); drag = null; });
      svg.addEventListener('keydown', e => { const g = e.target.closest('[data-node], [data-edge], [data-collapse]'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); activate(g); } });
      function activate(g) {
        if (g.dataset.collapse) { const id = g.dataset.collapse; const c = st.a.canvas.collapsed; st.a.canvas.collapsed = c.includes(id) ? c.filter(x2 => x2 !== id) : [...c, id]; changed(); rerender(); return; }
        if (g.dataset.node && g.dataset.node.startsWith('cat:')) { const id = g.dataset.node.slice(4); st.a.canvas.collapsed = st.a.canvas.collapsed.filter(x2 => x2 !== id); changed(); rerender(); return; }
        st.eco.sel = g.dataset.node ? { kind: 'node', id: g.dataset.node } : { kind: 'edge', id: g.dataset.edge };
        paintDetail();
      }
      if (animate) setTimeout(() => { const c = el.querySelector('.tmc-canvas'); if (c) c.classList.remove('is-revealing'); const s2 = el.querySelector('.tmc-stats'); if (s2) s2.classList.remove('is-revealing'); }, 2600);
      cleanups.push(() => svg.removeEventListener('wheel', onWheel));
    }
    function redrawEdges(eco) {
      const sv = svgMarkup(eco, { idp: pid, interactive: true });
      const layer = el.querySelector('.tmc-layer-e');
      const tmp = document.createElementNS(SVGNS, 'g');
      tmp.innerHTML = sv.body;
      layer.innerHTML = tmp.querySelector('.tmc-layer-e').innerHTML;
    }

    // ------------------------------------------------------------ 5. intelligence
    function renderIntel() {
      st.a = E.normalize(def, st.a);
      const x = E.analysis(def, st.a, related);
      const ov = E.overview(def, st.a, related);
      const top = x.insights.slice(0, 6); const more = x.insights.slice(6);
      const dims = { coverage: 'Coverage', utilization: 'Utilization', connectivity: 'Connectivity', ownership: 'Ownership and access', cost: 'Cost and redundancy', continuity: 'Continuity', scalability: 'Scalability', standards: 'Standards alignment' };
      const card = (i, k) => `<article class="tmc-ins" style="--i:${k}"><p class="tmc-ins-dim">${esc(dims[i.dim] || i.dim)}</p><h3>${esc(i.headline)}</h3><p>${esc(i.reveals)}</p>
<p class="tmc-ins-src"><span class="tmc-small tmc-muted">Based on:</span> ${i.evidence.map(ev => `<span class="tmc-src" title="${esc(ev.text)}">${esc(ev.source)}</span>`).join(' ')}</p>
<dl class="tmc-ins-dl"><div><dt>Why it matters</dt><dd>${esc(i.why)}</dd></div><div><dt>If it’s left alone</dt><dd>${esc(i.consequence)}</dd></div><div><dt>Recommended next step</dt><dd>${esc(i.next)}</dd></div>${i.assumptions.length ? `<div><dt>Keep in mind</dt><dd>${esc(i.assumptions.join(' '))}</dd></div>` : ''}</dl></article>`;
      const missingCtx = [!connected ? null : !x.day8_available ? 'Your Day 8 Systems Audit isn’t finished, so findings that compare your systems with your technology are left out.' : null,
        connected && x.functions_source !== 'profile' ? 'Your Business Function Map isn’t finished, so business functions use a standard list.' : null,
        x.metrics.unanswered ? `${plural(x.metrics.unanswered, 'technology', 'technologies')} still ${x.metrics.unanswered === 1 ? 'has' : 'have'} most questions unanswered. That’s missing information, not a problem with the tool.` : null].filter(Boolean);
      frame('intel', `<section class="tmc-overview"><p class="tmc-overview-t">${esc(ov.text)}</p><p class="tmc-small tmc-muted" data-ai-status>${st.aiBusy ? 'Writing your overview…' : ov.ai ? 'Overview written with AI from your answers, then checked against them.' : ''}</p></section>
${missingCtx.length ? `<div class="tmc-note">${missingCtx.map(m => `<p>${esc(m)}</p>`).join('')}</div>` : ''}
${top.length ? `<div class="tmc-insights">${top.map(card).join('')}</div>${more.length ? `<details class="tmc-more-ins"><summary>${plural(more.length, 'more finding')}</summary><div class="tmc-insights">${more.map(card).join('')}</div></details>` : ''}`
        : '<p class="tmc-note">No significant findings from what you’ve entered so far. Answer more questions in Stages 2 and 3 for a fuller picture.</p>'}
<p class="tmc-small tmc-muted">${esc(def.disclaimer)}</p>`,
        `<button type="button" class="tmc-btn tmc-btn-secondary" data-go="ecosystem">Back</button><button type="button" class="tmc-btn tmc-btn-primary" data-go="plan" data-k="toplan">${esc(STAGES[4].cta)}</button>`);
      synthesize();
    }
    async function synthesize() {
      const sig = E.signature(def, st.a, related);
      if (!opts.adapter.synthesize || st.readOnly || st.aiBusy || st.aiTried === sig || (st.a.ai && st.a.ai.sig === sig) || !E.synthesisPrompt(def, st.a, related)) return;
      st.aiBusy = true; st.aiTried = sig;
      const b = el.querySelector('[data-ai-status]'); if (b) b.textContent = 'Writing your overview…';
      try {
        await settle();
        const out = await opts.adapter.synthesize();
        if (!destroyed && out && out.sig === sig) { st.a.ai = out; changed(); }
      } catch { /* the written overview stands */ }
      st.aiBusy = false;
      if (st.view === 'intel' && !destroyed) rerender();
    }

    // ------------------------------------------------------------ 6. plan
    function recState(id) { return st.a.recs[id] = st.a.recs[id] || {}; }
    function renderPlan() {
      st.a = E.normalize(def, st.a);
      const p = E.plan(def, st.a, related);
      const typ = id => def.action_types.find(t => t.id === id);
      const hz = id => def.horizons.find(h => h.id === id);
      const lab = (list, id) => (list.find(x2 => x2.id === id) || {}).label || '';
      const techNames = r => r.techs.map(id => (techOf(id) || {}).name).filter(Boolean);
      const recCard = r => {
        const editing = st.editing === r.id;
        return `<li class="tmc-rec is-${esc(r.status || 'open')}" data-rec="${esc(r.id)}"><div class="tmc-rec-h"><span class="tmc-type tmc-type-${esc(r.type)}" title="${esc(typ(r.type).help)}">${esc(typ(r.type).label)}</span>${r.status ? `<span class="tmc-tag">${esc({ accepted: 'Accepted', deferred: 'Deferred', dismissed: 'Dismissed' }[r.status])}</span>` : ''}${r.impl === 'done' ? '<span class="tmc-tag tmc-tag-auto">Done</span>' : ''}</div>
<h4>${esc(r.title)}</h4>
${editing ? `<form class="tmc-rec-edit" data-rec-form="${esc(r.id)}"><label class="tmc-field"><span>Recommendation</span><input name="title" type="text" maxlength="160" value="${esc(r.title)}" required></label><div class="tmc-three">
<label class="tmc-field"><span>Responsible</span><input name="role" type="text" maxlength="60" value="${esc(r.role || '')}" list="${pid}-roles"></label>
<label class="tmc-field"><span>When</span><select name="horizon">${def.horizons.map(h => `<option value="${h.id}"${r.horizon === h.id ? ' selected' : ''}>${esc(h.label)} · ${esc(h.when)}</option>`).join('')}</select></label>
<label class="tmc-field"><span>Priority</span><select name="priority">${def.priorities.map(x2 => `<option value="${x2.id}"${r.priority === x2.id ? ' selected' : ''}>${esc(x2.label)}</option>`).join('')}</select></label></div>
<div class="tmc-row"><button type="submit" class="tmc-btn tmc-btn-sm tmc-btn-primary">Save and accept</button><button type="button" class="tmc-link" data-cancel-edit>Cancel</button></div></form>`
        : `<dl class="tmc-rec-dl">${techNames(r).length ? `<div><dt>Affects</dt><dd>${esc(techNames(r).join(', '))}${r.systems.length ? ` · ${esc(r.systems.join(', '))}` : ''}</dd></div>` : r.systems.length ? `<div><dt>Affects</dt><dd>${esc(r.systems.join(', '))}</dd></div>` : ''}
${r.problem ? `<div><dt>Problem</dt><dd>${esc(r.problem)}</dd></div>` : ''}${r.benefit ? `<div><dt>Benefit</dt><dd>${esc(r.benefit)}</dd></div>` : ''}
<div><dt>Priority</dt><dd>${esc(lab(def.priorities, r.priority))}</dd></div><div><dt>Effort</dt><dd>${esc(lab(def.efforts, r.effort))}</dd></div>
<div><dt>When</dt><dd>${esc(hz(r.horizon).label)} · ${esc(hz(r.horizon).when)}</dd></div><div><dt>Responsible</dt><dd>${esc(r.role || 'You decide')}</dd></div>
${r.deps.length ? `<div class="tmc-span"><dt>First</dt><dd>${esc(r.deps.join(' '))}</dd></div>` : ''}</dl>
<div class="tmc-row tmc-rec-btns">${r.status !== 'accepted' ? `<button type="button" class="tmc-btn tmc-btn-sm tmc-btn-primary" data-rec-set="accepted" data-id="${esc(r.id)}" aria-label="Accept: ${esc(r.title)}" data-k="ra-${esc(r.id)}">Accept</button>` : ''}
<button type="button" class="tmc-btn tmc-btn-sm tmc-btn-secondary" data-rec-edit="${esc(r.id)}" aria-label="Edit: ${esc(r.title)}" data-k="re-${esc(r.id)}">Edit</button>
${r.status !== 'deferred' ? `<button type="button" class="tmc-link" data-rec-set="deferred" data-id="${esc(r.id)}" aria-label="Defer: ${esc(r.title)}" data-k="rd-${esc(r.id)}">Defer</button>` : ''}
${r.status !== 'dismissed' ? `<button type="button" class="tmc-link" data-rec-set="dismissed" data-id="${esc(r.id)}" aria-label="Dismiss: ${esc(r.title)}" data-k="rx-${esc(r.id)}">Dismiss</button>` : ''}
${r.status ? `<button type="button" class="tmc-link" data-rec-set="" data-id="${esc(r.id)}" data-k="ru-${esc(r.id)}">Undo</button>` : ''}</div>`}</li>`;
      };
      const open = p.open; const others = [...p.deferred, ...p.dismissed];
      const act = st.a.action;
      const accepted = p.accepted.filter(r => r.impl !== 'done');
      frame('plan', `<datalist id="${pid}-roles"><option value="You">${roles().map(r => `<option value="${esc(r.title)}">`).join('')}</datalist>
<section aria-labelledby="${pid}-recs"><h3 id="${pid}-recs" class="tmc-h3">Recommendations ${open.length ? `<span class="tmc-count">${open.length} to review</span>` : ''}</h3>
${open.length ? `<ul class="tmc-recs">${open.map(recCard).join('')}</ul>` : '<p class="tmc-muted">You’ve reviewed every recommendation.</p>'}
${others.length ? `<details class="tmc-more-ins"><summary>Deferred and dismissed (${others.length})</summary><ul class="tmc-recs">${others.map(recCard).join('')}</ul></details>` : ''}
<details class="tmc-addrec"><summary>${icon('plus')} Add your own recommendation</summary><form data-add-rec><div class="tmc-three"><label class="tmc-field"><span>Action type</span><select name="type">${def.action_types.map(t => `<option value="${t.id}">${esc(t.label)}</option>`).join('')}</select></label>
<label class="tmc-field tmc-span2"><span>Recommendation</span><input name="title" type="text" maxlength="160" required></label></div><div class="tmc-three">
<label class="tmc-field"><span>Technology</span><select name="tech"><option value="">—</option>${live().map(t => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}</select></label>
<label class="tmc-field"><span>When</span><select name="horizon">${def.horizons.map(h => `<option value="${h.id}">${esc(h.label)} · ${esc(h.when)}</option>`).join('')}</select></label>
<label class="tmc-field"><span>Responsible</span><input name="role" type="text" maxlength="60" list="${pid}-roles"></label></div><button type="submit" class="tmc-btn tmc-btn-sm tmc-btn-secondary">Add to my plan</button></form></details></section>
<section class="tmc-horizons" aria-labelledby="${pid}-hz"><h3 id="${pid}-hz" class="tmc-h3">Your improvement plan</h3>${p.accepted.length ? `<div class="tmc-hz">${p.horizons.map(h => `<div class="tmc-hz-col"><p class="tmc-hz-t">${esc(h.label)} <span>${esc(h.when)}</span></p><p class="tmc-small tmc-muted">${esc(h.help)}</p>
<ul>${h.recs.map(r => `<li class="${r.impl === 'done' ? 'is-done' : ''}"><span class="tmc-type tmc-type-${esc(r.type)}">${esc(typ(r.type).label)}</span> ${esc(r.title)}${r.role ? ` <span class="tmc-small tmc-muted">· ${esc(r.role)}</span>` : ''}
${r.impl === 'done' ? '<p class="tmc-small">Done. Your current map is updated.</p>' : st.confirm === r.id ? `<div class="tmc-confirm"><p class="tmc-small">Has this actually been put in place? Your current-state map will change to match.</p><div class="tmc-row"><button type="button" class="tmc-btn tmc-btn-sm tmc-btn-primary" data-done-yes="${esc(r.id)}" data-k="dy-${esc(r.id)}">Yes, it’s done</button><button type="button" class="tmc-link" data-done-no>Not yet</button></div></div>` : `<button type="button" class="tmc-link tmc-small" data-done="${esc(r.id)}" aria-label="Mark done: ${esc(r.title)}" data-k="dn-${esc(r.id)}">Mark as done</button>`}</li>`).join('') || '<li class="tmc-muted tmc-small">Nothing here yet.</li>'}</ul></div>`).join('')}</div>` : '<p class="tmc-muted">Accept a recommendation and it appears here, in Now, Next or Later.</p>'}</section>
<section class="tmc-action" aria-labelledby="${pid}-act"><h3 id="${pid}-act" class="tmc-h3">${esc(def.action.title)}</h3><p class="tmc-small tmc-muted">${esc(def.action.help)}</p>
<fieldset class="tmc-act-pick"><legend class="tmc-sr">Choose your action</legend><div class="tmc-radios">${accepted.map(r => `<label class="tmc-radio"><input type="radio" name="${pid}-act" value="${esc(r.id)}" data-act${act && act.rec_id === r.id ? ' checked' : ''} data-k="act-${esc(r.id)}"><span>${esc(r.title)}</span></label>`).join('')}
<label class="tmc-radio"><input type="radio" name="${pid}-act" value="" data-act${(act && !act.rec_id) || st.ownAction ? ' checked' : ''} data-k="act-own"><span>Something else (write my own)</span></label></div></fieldset>
<div class="tmc-two"><label class="tmc-field tmc-span2"><span>Action</span><input type="text" maxlength="200" value="${esc(act ? act.text : '')}" data-act-f="text" data-k="actt"></label>
<label class="tmc-field"><span>Responsible person</span><input type="text" maxlength="60" value="${esc(act && act.who ? act.who : '')}" data-act-f="who" list="${pid}-roles" data-k="actw"></label>
<label class="tmc-field"><span>Target completion date</span><input type="date" value="${esc(act && act.date ? act.date : '')}" data-act-f="date" data-k="actd"></label>
<label class="tmc-field tmc-span2"><span>First step</span><input type="text" maxlength="200" value="${esc(act && act.first_step ? act.first_step : '')}" data-act-f="first_step" data-k="acts"></label></div></section>`,
        `<button type="button" class="tmc-btn tmc-btn-secondary" data-go="intel">Back</button><button type="button" class="tmc-btn tmc-btn-primary" data-finish data-k="finish">${esc(STAGES[5].cta)}</button><p class="tmc-error" data-error role="alert" hidden></p>`);
      el.querySelectorAll('[data-rec-set]').forEach(b => b.addEventListener('click', () => {
        const r = p.recs.find(x2 => x2.id === b.dataset.id); const v = b.dataset.recSet || null;
        if (r.custom) { const c = st.a.custom_recs.find(x2 => x2.id === r.id); if (v) c.status = v; else st.a.custom_recs = st.a.custom_recs.filter(x2 => x2.id !== r.id); }
        else { const s = recState(r.id); s.status = v; if (v === 'accepted' && !s.title) s.title = r.title; }
        if (v !== 'accepted' && st.a.action && st.a.action.rec_id === r.id) st.a.action.rec_id = null;
        changed(); rerender(); announce(`${r.title}: ${v || 'back to review'}.`);
        if (!el.contains(document.activeElement) || document.activeElement === document.body) { const n = el.querySelector('[data-rec-set], [data-finish]'); if (n) n.focus(); }
      }));
      el.querySelectorAll('[data-rec-edit]').forEach(b => b.addEventListener('click', () => { st.editing = b.dataset.recEdit; rerender(); const f = el.querySelector('[data-rec-form] input'); if (f) f.focus(); }));
      const cancel = el.querySelector('[data-cancel-edit]');
      if (cancel) cancel.addEventListener('click', () => { st.editing = null; rerender(); });
      el.querySelectorAll('[data-rec-form]').forEach(f => f.addEventListener('submit', e => {
        e.preventDefault(); const id = f.dataset.recForm; const r = p.recs.find(x2 => x2.id === id);
        const vals = { title: f.title.value.trim().slice(0, 160), role: f.role.value.trim().slice(0, 60) || null, horizon: f.horizon.value, priority: f.priority.value, status: 'accepted' };
        if (r.custom) Object.assign(st.a.custom_recs.find(x2 => x2.id === id), vals); else Object.assign(recState(id), vals);
        st.editing = null; changed(); rerender(); announce('Saved and accepted.');
      }));
      el.querySelector('[data-add-rec]').addEventListener('submit', e => {
        e.preventDefault(); const f = e.target;
        st.a.custom_recs.push({ id: `u_${Math.random().toString(36).slice(2, 10)}`, type: f.type.value, title: f.title.value.trim().slice(0, 160), techs: f.tech.value ? [f.tech.value] : [], horizon: f.horizon.value, role: f.role.value.trim() || null, priority: 'medium', status: 'accepted' });
        changed(); rerender(); announce('Added to your plan.');
      });
      el.querySelectorAll('[data-done]').forEach(b => b.addEventListener('click', () => { st.confirm = b.dataset.done; rerender(); const y = el.querySelector('[data-done-yes]'); if (y) y.focus(); }));
      const no = el.querySelector('[data-done-no]'); if (no) no.addEventListener('click', () => { st.confirm = null; rerender(); });
      const yes = el.querySelector('[data-done-yes]');
      if (yes) yes.addEventListener('click', () => {
        const id = yes.dataset.doneYes; const r = p.recs.find(x2 => x2.id === id);
        if (r.custom) st.a.custom_recs.find(x2 => x2.id === id).impl = 'done';
        else st.a = E.normalize(def, E.applyImplemented(def, st.a, related, id));
        st.confirm = null; changed(); rerender(); announce('Marked done. Your current map is updated.');
      });
      el.querySelectorAll('[data-act]').forEach(r => r.addEventListener('change', () => {
        const rec = p.recs.find(x2 => x2.id === r.value);
        st.ownAction = !rec;
        st.a.action = Object.assign({}, st.a.action || {}, { rec_id: rec ? rec.id : null, text: rec ? rec.title : (st.a.action && !st.a.action.rec_id ? st.a.action.text : ''), who: (st.a.action && st.a.action.who) || (rec && rec.role) || null, chosen_at: new Date().toISOString() });
        changed(); rerender();
        if (!rec) { const t = el.querySelector('[data-act-f="text"]'); if (t) t.focus(); }
      }));
      el.querySelectorAll('[data-act-f]').forEach(n => n.addEventListener(n.type === 'date' ? 'change' : 'input', () => {
        st.a.action = Object.assign({ rec_id: null, text: '', chosen_at: new Date().toISOString() }, st.a.action || {}, { [n.dataset.actF]: n.value });
        if (n.dataset.actF === 'text' && st.a.action.rec_id) { const rec = p.recs.find(x2 => x2.id === st.a.action.rec_id); if (rec && rec.title !== n.value) st.a.action.rec_id = null; }
        changed({ wait: 600 });
      }));
      el.querySelector('[data-finish]').addEventListener('click', finish);
    }
    async function finish() {
      const btn = el.querySelector('[data-finish]'); const err = el.querySelector('[data-error]');
      const a = E.normalize(def, st.a);
      const v = E.validateSubmit(def, a);
      if (!v.complete) { showMissing(v.missing); return; }
      btn.disabled = true; btn.textContent = 'Saving…'; err.hidden = true;
      try {
        await settle();
        st.a.step = 'done';
        await opts.adapter.submit(clone(E.normalize(def, st.a)));
        st.submitted = true; st.view = 'done'; render();
        const h = el.querySelector('.tmc-title'); if (h) h.focus();
      } catch (e) {
        if (isReadOnlyError(e)) { st.readOnly = true; st.submitted = true; st.view = 'done'; render(); return; }
        btn.disabled = false; btn.textContent = STAGES[5].cta; err.hidden = false; err.textContent = (e && e.message) || 'That didn’t save. Try again.';
      }
    }

    // ------------------------------------------------------------ completion
    function renderDone() {
      cleanups.forEach(f => f()); cleanups = [];
      st.a = E.normalize(def, st.a);
      const x = E.analysis(def, st.a, related);
      const p = E.plan(def, st.a, related);
      const m = x.metrics; const c = x.costs;
      const animate = !reduced();
      const stat = (n, l) => `<div class="tmc-stat"><p class="tmc-stat-n">${n}</p><p class="tmc-stat-l">${esc(l)}</p></div>`;
      el.innerHTML = `<section class="tmc-done${animate ? ' is-revealing' : ''}"><div class="tmc-done-mark" aria-hidden="true"><svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="24"/><path d="M15 27l7 7 15-16"/></svg></div>
<h2 class="tmc-title" tabindex="-1">${esc(def.completion.title)}</h2>${def.completion.body.map(b => `<p class="tmc-lead">${esc(b)}</p>`).join('')}
<div class="tmc-stats tmc-stats-done">${stat(m.techs, 'technologies mapped')}${stat(m.functions_supported, 'business functions supported')}${stat(c.monthly ? `${E.money(c.monthly)}<span class="tmc-stat-u">/mo</span>` : '—', `known technology spend${c.estimated || c.unknown.length ? ' (incomplete)' : ''}`)}
${stat(m.manual + m.partial, 'manual connections identified')}${stat(p.accepted.length, 'improvements accepted')}</div>
${st.a.action ? `<div class="tmc-done-action"><p class="tmc-kicker">Your Day 9 Small doable action</p><p class="tmc-done-act">${esc(st.a.action.text)}</p><p class="tmc-small">${[st.a.action.who ? `Responsible: ${esc(st.a.action.who)}` : '', st.a.action.date ? `Target: ${esc(st.a.action.date)}` : '', st.a.action.first_step ? `First step: ${esc(st.a.action.first_step)}` : ''].filter(Boolean).join(' · ')}</p></div>` : ''}
<div class="tmc-row tmc-done-btns"><button type="button" class="tmc-btn tmc-btn-secondary" data-go="ecosystem">View My Technology Ecosystem</button><button type="button" class="tmc-btn tmc-btn-secondary" data-go="plan">View My Technology Improvement Plan</button><button type="button" class="tmc-btn tmc-btn-secondary" data-download>Download My Technology Profile</button>${exitHref ? `<a class="tmc-btn tmc-btn-secondary" href="${esc(exitHref)}">Return to Today’s Lesson</a>` : ''}</div>
${connected ? '<p class="tmc-small tmc-muted">Saved to your Business Profile. Day 10 and the rest of Week Two will use your technologies, people and connections, so you won’t need to enter them again.</p>' : ''}
${opts.next ? nextHtml(opts.next) : ''}<p class="tmc-save" data-save role="status" aria-live="polite"></p></section><p class="tmc-sr" role="status" aria-live="polite" data-announce></p>`;
      el.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => go(b.dataset.go)));
      el.querySelector('[data-download]').addEventListener('click', download);
      wireComplete();
      setSave(st.readOnly ? 'readonly' : 'idle');
    }
    function nextHtml(nx) {
      const c = nx.complete;
      if (!c) return '';
      const done = `<p class="tmc-done-ok" role="status"><span aria-hidden="true">✓</span> ${esc(c.done_text || 'Done.')}</p>`;
      return `<section class="tmc-next"><p>${esc('When you’re ready, finish the rest of today’s lesson, then mark the day complete.')}</p><div class="tmc-row"><span data-complete-box>${c.completed ? done : `<button type="button" class="tmc-btn tmc-btn-primary" data-complete>${esc(c.label)}</button>`}</span></div><p class="tmc-error" data-complete-error role="alert" hidden></p></section>`;
    }
    function wireComplete() {
      const c = opts.next && opts.next.complete; const btn = el.querySelector('[data-complete]');
      if (!c || !btn) return;
      const err = el.querySelector('[data-complete-error]');
      btn.addEventListener('click', async () => {
        btn.disabled = true; btn.textContent = 'Saving…'; err.hidden = true;
        try { await settle(); await c.run(); c.completed = true; el.querySelector('[data-complete-box]').innerHTML = `<p class="tmc-done-ok" role="status"><span aria-hidden="true">✓</span> ${esc(c.done_text || 'Done.')}</p>`; }
        catch (e) { btn.disabled = false; btn.textContent = c.label; err.hidden = false; err.textContent = isReadOnlyError(e) ? 'Preview: days aren’t marked complete here.' : `${(e && e.message) || 'That didn’t save.'} Try again.`; }
      });
    }

    // ------------------------------------------------------------ download (one self-contained HTML file, printable)
    function reportHtml() { return report(def, E, st.a, related); }
    function download() {
      const html = reportHtml();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
      const P = related && related.profile; const nm = P && P.business && P.business.name ? P.business.name : 'my';
      a.download = `${String(nm).replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'my'}-technology-profile.html`;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      announce('Your Technology Profile downloaded. Open it to view or print it.');
    }

    function render() {
      if (destroyed) return;
      ({ intro: renderIntro, stack: renderStack, understand: renderUnderstand, connect: renderConnect, ecosystem: renderEcosystem, intel: renderIntel, plan: renderPlan, done: renderDone }[st.view] || renderIntro)();
    }
    (async () => {
      try {
        const s = await opts.adapter.load();
        if (destroyed) return;
        st.a = E.normalize(def, s && s.answers ? s.answers : {});
        st.submitted = !!(s && s.submitted_at);
        st.cursor = st.a.cursor;
        st.view = st.a.step === 'intro' || !st.a.techs.length ? (st.a.techs.length || st.a.custom_cats.length ? 'stack' : 'intro') : st.a.step;
        if (st.view === 'stack' && !st.a.techs.length && st.a.step === 'intro') st.view = 'intro';
        render();
      } catch (e) {
        if (isReadOnlyError(e)) { st.readOnly = true; render(); return; }
        el.innerHTML = `<div class="tmc-error" role="alert"><p>${esc((e && e.message) || 'This tool couldn’t load.')}</p></div>`;
      }
    })();
    function destroy() { destroyed = true; clearTimeout(save.timer); clearTimeout(save.debounce); cleanups.forEach(f => f()); }
    return { destroy, getAnswers: () => clone(st.a), flush: settle, reportHtml };
  }

  // ------------------------------------------------------------ the downloadable Technology Profile
  function report(def, E, answers, related) {
    const r = E.reportData(def, answers, related);
    const { a, x, plan: p, overview: ov, eco } = r;
    const cat = id => (r.categories.find(c => c.id === id) || {}).name || id;
    const nm = id => (a.techs.find(t => t.id === id) || {}).name || '';
    const fnName = id => (E.functionsFor(def, related).list.find(f => f.id === id) || def.functions_fallback.find(f => f.id === id) || { name: id }).name;
    const sv = svgMarkup(eco, { idp: 'rp' });
    const b = eco.bounds;
    const P = related && related.profile;
    const lab = (list, v) => (list.find(i => i.id === v) || {}).label || '—';
    const Q = def.questions;
    const css = `body{font:14px/1.5 system-ui,-apple-system,'Segoe UI',sans-serif;color:#24323b;max-width:60rem;margin:2rem auto;padding:0 16px;background:#fff}h1,h2{font-family:Georgia,serif;font-weight:400;color:#13293d}h1{font-size:2rem;margin:.2rem 0}h2{font-size:1.3rem;margin-top:2rem;border-bottom:1px solid #ddd5c8;padding-bottom:.25rem}table{border-collapse:collapse;width:100%;font-size:13px}td,th{border:1px solid #ddd5c8;padding:.35rem .5rem;text-align:left;vertical-align:top}th{background:#f7f4ee}.m{color:#5b6670}.k{font-size:.75rem;letter-spacing:.14em;text-transform:uppercase;color:#0b5960}.stats{display:flex;flex-wrap:wrap;gap:.6rem}.stats div{border:1px solid #ddd5c8;border-radius:8px;padding:.5rem .8rem}.stats b{display:block;font-size:1.3rem;color:#13293d}.ins{border-left:3px solid #b8862b;padding:.2rem .9rem;margin:.9rem 0}.ins h3{margin:.1rem 0;font-size:1rem}svg{width:100%;height:auto;border:1px solid #ddd5c8;border-radius:10px;background:#fbf9f5}
${CANVAS_CSS}@media print{h2{break-after:avoid}.ins,tr{break-inside:avoid}}`;
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${E.money ? '' : ''}Technology Profile${P && P.business && P.business.name ? ` · ${esc(P.business.name)}` : ''}</title><style>${css}</style></head><body>
<p class="k">Tech Model Canvas · Technology Profile</p><h1>${esc(P && P.business && P.business.name ? P.business.name : 'Your business')}</h1><p class="m">Created ${esc(new Date().toISOString().slice(0, 10))}. ${esc(def.disclaimer)}</p>
<div class="stats"><div><b>${x.metrics.techs}</b>technologies</div><div><b>${x.costs.monthly ? E.money(x.costs.monthly) : '—'}</b>known monthly spend${x.costs.estimated || x.costs.unknown.length ? ' (incomplete)' : ''}</div><div><b>${x.costs.annual ? E.money(x.costs.annual) : '—'}</b>known yearly spend</div><div><b>${x.metrics.auto}</b>automatic connections</div><div><b>${x.metrics.manual + x.metrics.partial}</b>manual or partial</div><div><b>${x.metrics.owner_dependent}</b>run through you</div></div>
<p>${esc(ov.text)}</p>
<h2>Technology ecosystem (current state)</h2><svg class="tmc" viewBox="${b.x} ${b.y} ${b.w} ${b.h}" xmlns="${SVGNS}" role="img" aria-label="Technology ecosystem map">${sv.defs}${sv.body}</svg>
<p class="m">Solid: automatic · dashed: manual · dash-dot: partly automated · long dashes with ×: missing · dotted: unknown. “You” marks handoffs you make yourself.</p>
<h2>Technology inventory</h2><table><tr><th>Technology</th><th>Categories and uses</th><th>Functions</th><th>Cost</th><th>Responsible</th><th>Utilization</th><th>If it stopped</th></tr>
${a.techs.filter(t => !t.retired).map(t => `<tr><td><b>${esc(t.name)}</b>${t.custom ? ' <span class="m">(added)</span>' : ''}</td><td>${t.cats.map(c => `${esc(cat(c))}${(t.uses[c] || []).length ? `: <span class="m">${esc(t.uses[c].join(', '))}</span>` : ''}`).join('<br>')}</td><td>${esc(t.functions.map(fnName).join(', ') || '—')}</td>
<td>${t.cost.mode === 'bundled' ? `Included with ${esc(nm(t.cost.bundled_with))}` : esc(x.costs.subscriptions.filter(s => s.techs[0] === t.id).map(s => s.amount === null ? 'Unknown' : `${E.money(s.amount)} ${s.freq === 'annual' ? '/yr' : s.freq === 'one_time' ? 'one time' : s.freq === 'usage' ? '/mo est.' : '/mo'}`).join(', ') || (t.cost.mode === 'free' ? 'Free' : '—'))}</td>
<td>${esc(E.ownerText(def, related, t.owner) || '—')}${t.access.sole === 'yes' ? '<br><span class="m">Only you administer it</span>' : ''}</td><td>${esc(lab(Q.util.levels, t.util))}</td><td>${esc(lab(Q.crit.levels, t.crit))}</td></tr>`).join('')}</table>
<h2>Connections</h2>${E.activeConns(a).length ? `<table><tr><th>From</th><th>To</th><th>How</th><th>Information</th><th>Moved by</th></tr>${E.activeConns(a).map(c => `<tr><td>${esc(nm(c.from))}</td><td>${esc(nm(c.to))}${c.dir === 'both' ? ' <span class="m">(both ways)</span>' : ''}</td><td>${esc(def.connection_types.find(t => t.id === c.type).short)}</td><td>${esc(c.info.join(', ') || '—')}</td><td>${esc((c.type === 'manual' || c.type === 'partial') ? E.whoText(related, c.who) || '—' : '—')}</td></tr>`).join('')}</table>` : '<p class="m">No connections mapped.</p>'}
<h2>Technology intelligence</h2>${x.insights.map(i => `<div class="ins"><h3>${esc(i.headline)}</h3><p>${esc(i.reveals)}</p><p><b>Why it matters:</b> ${esc(i.why)} <b>If left alone:</b> ${esc(i.consequence)}</p><p><b>Next step:</b> ${esc(i.next)}</p><p class="m">Based on: ${esc(i.evidence.map(e => e.source).join(', '))}${i.assumptions.length ? ` · ${esc(i.assumptions.join(' '))}` : ''}</p></div>`).join('') || '<p class="m">No significant findings yet.</p>'}
<h2>Improvement plan</h2>${p.horizons.map(h => `<h3>${esc(h.label)} · ${esc(h.when)}</h3>${h.recs.length ? `<ul>${h.recs.map(rr => `<li><b>${esc(def.action_types.find(t => t.id === rr.type).label)}:</b> ${esc(rr.title)}${rr.role ? ` <span class="m">· ${esc(rr.role)}</span>` : ''}${rr.impl === 'done' ? ' <span class="m">(done)</span>' : ''}</li>`).join('')}</ul>` : '<p class="m">Nothing planned.</p>'}`).join('')}
${a.action ? `<h2>Immediate action</h2><p><b>${esc(a.action.text)}</b></p><p>${[a.action.who ? `Responsible: ${esc(a.action.who)}` : '', a.action.date ? `Target date: ${esc(a.action.date)}` : '', a.action.first_step ? `First step: ${esc(a.action.first_step)}` : ''].filter(Boolean).join('<br>')}</p>` : ''}
</body></html>`;
  }
  // Canvas colors for the downloaded file (the live page uses player.css).
  const CANVAS_CSS = `.tmc .tmc-cl rect{fill:#f3efe7;stroke:#e3dccf}.tmc .tmc-cl-t{font:600 12px system-ui,sans-serif;fill:#5b6670;letter-spacing:.06em;text-transform:uppercase}.tmc .tmc-n rect{fill:#fff;stroke:#ccc3b4}.tmc .tmc-n-badge rect{fill:#e3f1f1;stroke:none}.tmc .tmc-n-badge text{font:600 11px system-ui,sans-serif;fill:#0b5960}.tmc .tmc-n-t{font:600 13px system-ui,sans-serif;fill:#13293d}.tmc .tmc-n-s,.tmc .tmc-n-x{font:11px system-ui,sans-serif;fill:#85570c}.tmc .tmc-n-you circle{fill:#fbf1dd;stroke:#b8862b;stroke-width:2}.tmc .tmc-you-t{font:600 14px Georgia,serif;fill:#13293d}.tmc .tmc-you-s{font:10px system-ui,sans-serif;fill:#85570c}.tmc .tmc-e-hit,.tmc .tmc-e-flow{display:none}.tmc .tmc-e-line{fill:none;stroke-width:2.4}.tmc .tmc-e-auto .tmc-e-line{stroke:#1f6650}.tmc .tmc-e-manual .tmc-e-line{stroke:#b8862b}.tmc .tmc-e-partial .tmc-e-line{stroke:#2e7d8a}.tmc .tmc-e-none .tmc-e-line{stroke:#a3292c}.tmc .tmc-e-unknown .tmc-e-line{stroke:#8a939b}.tmc .tmc-e-proposed .tmc-e-line{stroke:#3d5fa8}.tmc .tmc-ar{fill:#8a939b}.tmc .tmc-ar-auto{fill:#1f6650}.tmc .tmc-ar-manual{fill:#b8862b}.tmc .tmc-ar-partial{fill:#2e7d8a}.tmc .tmc-ar-none{fill:#a3292c}.tmc .tmc-ar-proposed{fill:#3d5fa8}.tmc .tmc-e-x circle{fill:#fff;stroke:#a3292c}.tmc .tmc-e-x path{stroke:#a3292c;stroke-width:2}.tmc .tmc-e-half circle{fill:#fff;stroke:#2e7d8a}.tmc .tmc-e-half path{fill:#2e7d8a}.tmc .tmc-e-who rect{fill:#fbf1dd;stroke:#b8862b}.tmc .tmc-e-who text{font:11px system-ui,sans-serif;fill:#13293d}`;

  // Admin: a member's canvas, read-only.
  function mountReadOnly(el, { definition: def, response, related, engine: eng } = {}) {
    const E = eng || engine();
    const resp = response || {};
    const a = E.normalize(def, resp.answers || {});
    const x = E.analysis(def, a, related || null);
    const p = E.plan(def, a, related || null);
    const status = { not_started: 'Not started', in_progress: 'In progress', completed: 'Completed' }[resp.status] || resp.status || '';
    el.classList.add('tmc', 'tmc-readonly');
    el.innerHTML = `<p>${esc(def.title)} · version ${esc(resp.tool_version || def.version)} · <strong>${esc(status)}</strong></p>
<p>${plural(x.metrics.techs, 'technology', 'technologies')} · ${x.metrics.auto} automatic, ${x.metrics.manual} manual, ${x.metrics.partial} partly automated connections · ${x.metrics.owner_dependent} through the owner${x.costs.monthly ? ` · ${E.money(x.costs.monthly)}/month known` : ''}</p>
<ul>${a.techs.filter(t => !t.retired).map(t => `<li>${esc(t.name)} <span class="tmc-muted">(${esc(t.cats.map(c => (E.categories(def, a).find(k => k.id === c) || {}).name).join(', '))})</span></li>`).join('')}</ul>
${x.insights.length ? `<p><strong>Top findings</strong></p><ul>${x.insights.slice(0, 4).map(i => `<li>${esc(i.headline)}</li>`).join('')}</ul>` : ''}
${p.accepted.length ? `<p><strong>Accepted plan</strong></p><ul>${p.accepted.map(r => `<li>${esc(r.title)} (${esc(r.horizon)})</li>`).join('')}</ul>` : ''}
${a.action ? `<p>Immediate action: <strong>${esc(a.action.text)}</strong>${a.action.date ? ` by ${esc(a.action.date)}` : ''}</p>` : ''}`;
  }

  T.tools[ID] = { id: ID, schema_version: 1, mount, mountReadOnly, report };
})(typeof self !== 'undefined' ? self : this);
