/* Omi Toolkit · Operational Systems Audit player (schema version 1).
   Intro → 1 Inventory (eight business areas; Business Profile suggestions in connected mode) → 2 Sort
   (drag-and-drop board: Missing / Informal / Established / Future need) → 3 Assess (compact cards) →
   4 Operational Systems Profile (animated dashboard, analysis, three priorities, choose one; PDF / print).
   Autosaves and resumes; stays editable. Requires engine.js and the shared components (tiles.js, sortboard.js).

   OmiToolkit.tools['operational-systems-audit'].mount(el, { definition, adapter, related, next, loadPdf, context })
     adapter: load() · save(answers) · submit(answers) · synthesize()?
     related: { profile: <Business Profile> } in connected mode (Smooth Operators); omitted in standalone mode.
   OmiToolkit.tools['operational-systems-audit'].embed(el, explorerData)   the curriculum's Systems Explorer
   OmiToolkit.tools['operational-systems-audit'].mountReadOnly(el, { definition, response }) */
(function (root) {
  'use strict';
  const T = (root.OmiToolkit = root.OmiToolkit || {});
  T.tools = T.tools || {};
  const ID = 'operational-systems-audit';
  const engine = () => (T.engines || {})[ID];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clone = o => JSON.parse(JSON.stringify(o || {}));
  const isReadOnlyError = e => e && (e.code === 'read_only' || e.code === 'preview_read_only');
  const reduced = () => !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const plural = (n, w, p) => `${n} ${n === 1 ? w : p || `${w}s`}`;
  let seq = 0;

  // Line icons for the eight business areas (24×24, stroke = currentColor).
  const ICONS = {
    revenue: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
    customer: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
    delivery: '<path d="M3 7.5L12 3l9 4.5v9L12 21l-9-4.5z"/><path d="M3 7.5l9 4.5 9-4.5M12 12v9"/>',
    inventory: '<path d="M3 21V9l9-5 9 5v12"/><path d="M7 21v-7h10v7M7 17h10"/>',
    finance: '<circle cx="12" cy="12" r="8.5"/><path d="M14.8 9.2c-.5-.9-1.6-1.4-2.8-1.4-1.6 0-2.8.9-2.8 2.1 0 2.9 5.8 1.4 5.8 4.2 0 1.2-1.3 2.1-3 2.1-1.3 0-2.4-.6-2.9-1.5M12 6.3v1.5M12 16.2v1.5"/>',
    people: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 20c.4-3.3 2.6-5.5 5.5-5.5s5.1 2.2 5.5 5.5"/><path d="M15.5 5.2a3.2 3.2 0 0 1 0 5.6M17.5 14.8c1.7.7 2.8 2.6 3 5.2"/>',
    comms: '<path d="M4 5h16v10H9l-5 4z"/><path d="M8 9h8M8 12h5"/>',
    governance: '<path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
  };
  const icon = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[k] || ''}</svg>`;

  // ------------------------------------------------------------ the curriculum's Systems Explorer
  function embed(el, data) {
    if (!T.ui || !T.ui.tiles) { el.innerHTML = ''; return { destroy() {} }; }
    const hid = `osx${++seq}`;
    el.classList.add('osa-explorer');
    el.innerHTML = `<h2 class="osa-x-h" id="${hid}">${esc(data.heading)}</h2><p class="osa-x-intro">${esc(data.instructions)}</p><div data-tiles></div>${data.note ? `<p class="osa-x-note">${esc(data.note)}</p>` : ''}`;
    el.setAttribute('aria-labelledby', hid);
    return T.ui.tiles(el.querySelector('[data-tiles]'), { idPrefix: `${hid}t`, chipsLabel: data.systems_label,
      items: data.areas.map(a => ({ id: a.id, title: a.name, icon: icon(a.icon), summary: a.tagline, body: `<p>${esc(a.description)}</p>`, chips: a.systems })) });
  }

  // ------------------------------------------------------------ the audit
  function mount(el, opts) {
    const E = opts.engine || engine();
    if (!E) throw new Error('Load engine.js before player.js');
    if (!T.ui || !T.ui.sortboard) throw new Error('Load components/tiles.js and components/sortboard.js before player.js');
    const def = opts.definition;
    const related = opts.related || null;
    const connected = !!(related && related.profile);
    const pid = `osa${++seq}`;
    const st = { view: 'intro', a: E.normalize(def, {}), server: null, readOnly: false, submitted: false, open: null, aiBusy: false, aiTried: null, revealed: false, board: null, missing: null };
    const save = { inflight: null, dirty: false, attempt: 0, timer: null, debounce: null, status: 'idle' };
    let destroyed = false;
    el.classList.add('osa');
    el.innerHTML = '<p class="osa-muted" role="status">Loading…</p>';
    const areaOf = id => def.areas.find(a => a.id === id);
    const statusOf = id => def.statuses.find(s => s.id === id);
    const sysName = id => (st.a.systems.find(s => s.id === id) || {}).name || '';

    // ------------------------------------------------------------ saving
    function setSave(status) {
      save.status = status;
      const box = el.querySelector('[data-save]');
      if (!box) return;
      box.className = `osa-save osa-save-${status}`;
      box.innerHTML = esc({ idle: '', saving: 'Saving…', saved: 'All changes saved.', error: 'Your last change didn’t save. ', readonly: 'Preview: changes aren’t saved.' }[status])
        + (status === 'error' ? '<button type="button" class="osa-link" data-retry>Retry now</button>' : '');
      const b = box.querySelector('[data-retry]');
      if (b) b.addEventListener('click', () => { save.attempt = 0; flush(); });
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
      save.inflight = opts.adapter.save(clone(E.normalize(def, st.a))).then(s => { save.attempt = 0; st.server = s; if (!save.dirty) setSave('saved'); }, e => {
        if (isReadOnlyError(e)) { st.readOnly = true; setSave('readonly'); return; }
        save.dirty = true; save.attempt++; setSave('error');
        save.timer = setTimeout(flush, Math.min(30000, 2000 * 2 ** (save.attempt - 1)));
      }).finally(() => { save.inflight = null; if (save.dirty && save.status !== 'error') flush(); });
    }
    async function settle() { clearTimeout(save.debounce); if (save.dirty) flush(); while (save.inflight) { try { await save.inflight; } catch { /* handled */ } } }

    // ------------------------------------------------------------ frame
    const STEPS = [{ id: 'inventory', label: 'Systems Inventory' }, { id: 'sort', label: 'Sort' }, { id: 'assess', label: 'Assess' }, { id: 'profile', label: 'Your Profile' }];
    function frame(kicker, title, guide, body, actions) {
      const i = STEPS.findIndex(s => s.id === st.view);
      const p = E.progress(def, st.a);
      el.innerHTML = `<nav class="osa-steps" aria-label="Operational Systems Audit steps"><ol>${STEPS.map((s, k) => `<li><button type="button" data-go="${s.id}"${s.id === st.view ? ' aria-current="step"' : ''}${s.id === 'profile' && !st.submitted ? ' disabled' : ''}><span class="osa-step-n" aria-hidden="true">${k + 1}</span>${esc(s.label)}</button></li>`).join('')}</ol>
<div class="osa-bar" aria-hidden="true"><span style="width:${Math.max(0, Math.round(((i + 1) / STEPS.length) * 100))}%"></span></div></nav>
<p class="osa-progress" role="status">${st.submitted ? '<span class="osa-tag osa-tag-ok">Profile ready</span> ' : p.answered ? '<span class="osa-tag">In progress</span> ' : ''}${esc(p.label)}</p>
${kicker ? `<p class="osa-kicker">${esc(kicker)}</p>` : ''}<h2 class="osa-title" tabindex="-1">${esc(title)}</h2>${guide ? `<p class="osa-guide osa-measure">${guide}</p>` : ''}
<div class="osa-missing" data-missing role="alert" hidden></div>${body}<div class="osa-actions">${actions || ''}<p class="osa-save" data-save role="status" aria-live="polite"></p></div>
<p class="osa-error" data-error role="alert" hidden></p>`;
      el.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => go(b.dataset.go)));
      setSave(st.readOnly ? 'readonly' : save.status === 'error' ? 'error' : save.status === 'saved' ? 'saved' : 'idle');
    }
    function go(view) {
      if (st.board) { st.board.destroy(); st.board = null; }
      st.view = view; st.a.step = view; st.missing = null;
      changed({ wait: 400 }); render(); focusTitle();
    }
    function focusTitle() { const h = el.querySelector('.osa-title'); if (h) { h.focus({ preventScroll: true }); h.scrollIntoView({ block: 'start', behavior: reduced() ? 'auto' : 'smooth' }); } }
    function showMissing(list) {
      const box = el.querySelector('[data-missing]');
      if (!box) return;
      box.hidden = !list.length;
      box.innerHTML = list.length ? `<p>Before your profile:</p><ul>${list.map(m => `<li>${esc(m.label)}</li>`).join('')}</ul>` : '';
      if (list.length) box.scrollIntoView({ block: 'center' });
    }

    // ------------------------------------------------------------ intro
    function renderIntro() {
      el.innerHTML = `<div class="osa-intro"><p class="osa-kicker">${esc(def.title)}</p><h2 class="osa-title osa-intro-title" tabindex="-1">${esc(def.intro.title)}</h2>
<p class="osa-measure osa-lede">${esc(def.intro.body)}</p>
<ol class="osa-intro-stages">${def.intro.stages.map((s, i) => `<li style="--i:${i}"><span aria-hidden="true">${i + 1}</span>${esc(s)}</li>`).join('')}</ol>
${connected ? '<p class="osa-note osa-measure">Your Business Profile from Week One will suggest systems to start from. You confirm each one; nothing is added without you.</p>' : ''}
<div class="osa-actions"><button type="button" class="osa-btn osa-btn-primary" data-start>${st.a.systems.length ? 'Continue' : 'Start the audit'}</button></div></div>`;
      el.querySelector('[data-start]').addEventListener('click', () => go(st.a.systems.length ? (st.a.step === 'intro' ? 'inventory' : st.a.step) : 'inventory'));
    }

    // ------------------------------------------------------------ 1. inventory
    const has = id => st.a.systems.some(s => s.id === id);
    function addSystem(s) { if (has(s.id) || st.a.systems.length >= def.limits.systems) return false; st.a.systems.push(s); st.a.dismissed = st.a.dismissed.filter(x => x !== s.id); return true; }
    function removeSystem(id) { st.a.systems = st.a.systems.filter(s => s.id !== id); delete st.a.status[id]; delete st.a.assess[id]; if (st.a.priority && st.a.priority.id === id) st.a.priority = null; }
    // Every suggestion the Business Profile makes (added or not), so each area can mark its own.
    function allSuggestions() { return E.suggestions(def, { systems: [], dismissed: [] }, related); }
    function renderInventory() {
      const sugAll = allSuggestions();
      const sugMap = new Map(sugAll.map(x => [x.id, x]));
      const open = st.openAreas || (st.openAreas = new Set(!st.a.systems.length && !sugAll.length ? [def.areas[0].id] : []));
      const lead = 'Every business runs on systems: the repeatable ways work gets done, whether anyone wrote them down or not. ' + (sugAll.length
        ? 'Here you’ll bring together what you built in Week One with the full range of systems a business can have, so you can see what you already have, what’s missing, and what you’ll need next.'
        : 'Here you’ll look across the full range of systems a business can have, so you can see what you already have, what’s missing, and what you’ll need next.')
        + '</p><p class="osa-guide osa-measure"><strong>In this step, you’re making a list of what it would take for your business to run at the level of operational excellence you envision.</strong> Open each area and tick every system that would help your company run well: ones that already run smoothly, ones that happen loosely, and ones you don’t have yet but need. Only what you tick is added. Don’t judge them yet; in the next step you’ll say where each one stands.';
      frame('Stage 1 of 4', 'Build your systems inventory', lead,
        `<ol class="osa-steps-mini"><li>${sugAll.length ? 'Start with the suggestions from your Business Profile.' : 'Open each business area.'}</li><li>${sugAll.length ? 'Open any area to tick what else you have or need.' : 'Tick the systems you have or need.'}</li><li>Add anything that’s missing in your own words.</li></ol>
<div class="osa-inv">
<div class="osa-inv-main">
<div data-sug-card></div>
<div class="osa-areas">${def.areas.map(a => areaBlock(a, open.has(a.id), sugMap)).join('')}</div>
</div>
<aside class="osa-inv-side" aria-labelledby="${pid}-inv"><div data-inventory></div></aside></div>`,
        `<button type="button" class="osa-btn osa-btn-primary" data-next>Next: sort your systems</button>`);
      paintSuggestCard(sugAll);
      paintInventory();
      el.querySelectorAll('details.osa-area').forEach(d => d.addEventListener('toggle', () => { if (d.open) open.add(d.dataset.area); else open.delete(d.dataset.area); }));
      el.querySelectorAll('[data-sys]').forEach(c => c.addEventListener('change', () => {
        const s = E.libSystem(def, c.value);
        if (c.checked) { if (!addSystem({ id: s.id, area: s.area, name: s.name, custom: false, from: sugMap.has(s.id) ? 'profile' : 'library' })) c.checked = has(s.id); }
        else removeSystem(s.id);
        paintInventory(); paintSuggestCard(sugAll); changed({ wait: 500 });
      }));
      el.querySelectorAll('[data-why]').forEach(b => b.addEventListener('click', () => {
        const box = el.querySelector(`[data-why-box="${b.dataset.why}"]`); const on = box.hidden; box.hidden = !on; b.setAttribute('aria-expanded', String(on));
      }));
      el.querySelectorAll('[data-add-custom]').forEach(f => f.addEventListener('submit', e => {
        e.preventDefault();
        const input = f.querySelector('input');
        const name = input.value.replace(/\s+/g, ' ').trim().slice(0, def.limits.name);
        if (!name) { input.focus(); return; }
        if (st.a.systems.some(s => s.name.toLowerCase() === name.toLowerCase())) { input.setCustomValidity('That system is already in your systems inventory.'); input.reportValidity(); return; }
        addSystem({ id: E.newCustomId(), area: f.dataset.addCustom, name, custom: true, from: 'custom' });
        input.value = ''; input.setCustomValidity('');
        paintInventory(); paintArea(f.dataset.addCustom); changed();
        input.focus();
      }));
      el.querySelectorAll('[data-add-custom] input').forEach(i => i.addEventListener('input', () => i.setCustomValidity('')));
      el.querySelector('[data-next]').addEventListener('click', () => {
        if (!st.a.systems.length) { showMissing([{ label: 'Select at least one system.' }]); return; }
        go('sort');
      });
    }
    // The short summary card: how many suggestions, where they fall, one button to add them all.
    function paintSuggestCard(sugAll) {
      const box = el.querySelector('[data-sug-card]');
      if (!box || !sugAll.length) return;
      const left = sugAll.filter(x => !has(x.id));
      const areas = def.areas.map(a => ({ a, n: sugAll.filter(x => x.area === a.id).length, left: left.filter(x => x.area === a.id).length })).filter(r => r.n);
      const done = !left.length;
      box.innerHTML = `<section class="osa-sug${done ? ' is-done' : ''}" aria-labelledby="${pid}-sug">
<div class="osa-sug-top"><div><h3 id="${pid}-sug">${done ? 'All your suggestions are in your systems inventory' : 'Suggested from your Business Profile'}</h3>
<p class="osa-small osa-muted">${done ? 'Untick any that don’t fit inside its area below.' : 'These come from what you mapped in Week One. Each one is marked <span class="osa-star" aria-hidden="true">★</span> inside its area, with the reason. Add them all, or open an area and pick. Nothing is added until you say so.'}</p></div>
${done ? '' : `<button type="button" class="osa-btn osa-btn-sm osa-btn-primary" data-sug-all>${left.length === sugAll.length ? `Add all ${sugAll.length}` : `Add the other ${left.length}`}</button>`}</div>
${done ? '' : `<ul class="osa-sug-areas">${areas.map(r => `<li><button type="button" class="osa-sug-pill" data-jump="${esc(r.a.id)}"><span class="osa-sug-ico" aria-hidden="true">${icon(r.a.icon)}</span>${esc(r.a.short)} <span class="osa-sug-n">${r.n - r.left}/${r.n}</span></button></li>`).join('')}</ul>`}</section>`;
      const all = box.querySelector('[data-sug-all]');
      if (all) all.addEventListener('click', () => {
        for (const x of left) addSystem({ id: x.id, area: x.area, name: x.name, custom: false, from: 'profile' });
        for (const x of left) { const c = el.querySelector(`[data-sys][value="${CSS.escape(x.id)}"]`); if (c) c.checked = true; }
        changed(); paintInventory(); paintSuggestCard(sugAll); announce(`${plural(left.length, 'suggestion')} added. Untick any that don’t fit.`);
        const h = box.querySelector('h3'); if (h) { h.tabIndex = -1; h.focus(); }
      });
      box.querySelectorAll('[data-jump]').forEach(b => b.addEventListener('click', () => {
        const d = el.querySelector(`details.osa-area[data-area="${b.dataset.jump}"]`); if (!d) return;
        d.open = true; d.scrollIntoView({ behavior: T.ui && T.ui.reduced && T.ui.reduced() ? 'auto' : 'smooth', block: 'start' }); d.querySelector('summary').focus({ preventScroll: true });
      }));
    }
    function areaBlock(a, isOpen, sugMap) {
      const mine = st.a.systems.filter(s => s.area === a.id);
      const custom = mine.filter(s => s.custom);
      const sug = a.systems.filter(s => sugMap.has(s.id));
      const rest = a.systems.filter(s => !sugMap.has(s.id));
      const chip = (s, star) => `<label class="osa-chip${star ? ' is-sug' : ''}"><input type="checkbox" value="${esc(s.id)}" data-sys${has(s.id) ? ' checked' : ''}><span>${star ? '<span class="osa-star" aria-hidden="true">★</span> ' : ''}${esc(s.name)}${star ? '<span class="osa-sr"> (suggested)</span>' : ''}</span></label>`;
      return `<details class="osa-area" data-area="${esc(a.id)}"${isOpen ? ' open' : ''}>
<summary><span class="osa-area-icon">${icon(a.icon)}</span><span class="osa-area-name">${esc(a.name)}</span><span class="osa-area-n" data-area-n="${esc(a.id)}"></span></summary>
<div class="osa-area-body"><p class="osa-small osa-muted">${esc(a.tagline)}</p>
${sug.length ? `<fieldset class="osa-fs osa-fs-sug"><legend class="osa-fs-label">Suggested from Week One <button type="button" class="osa-link osa-small" data-why="${esc(a.id)}" aria-expanded="false">Why these?</button></legend>
<ul class="osa-why" data-why-box="${esc(a.id)}" hidden>${sug.map(s => `<li><strong>${esc(s.name)}:</strong> ${esc(sugMap.get(s.id).why.join(' · '))}</li>`).join('')}</ul>
<div class="osa-chips">${sug.map(s => chip(s, true)).join('')}</div></fieldset>` : ''}
<fieldset class="osa-fs"><legend class="${sug.length ? 'osa-fs-label' : 'osa-sr'}">${sug.length ? 'More in this area' : `${esc(a.name)} systems`}</legend><div class="osa-chips">${rest.map(s => chip(s, false)).join('')}</div></fieldset>
<div data-custom-list="${esc(a.id)}">${customList(custom)}</div>
<form class="osa-add" data-add-custom="${esc(a.id)}"><label class="osa-sr" for="${pid}-c-${esc(a.id)}">Add your own ${esc(a.short)} system</label><input id="${pid}-c-${esc(a.id)}" type="text" maxlength="${def.limits.name}" placeholder="Add your own system" autocomplete="off"><button type="submit" class="osa-btn osa-btn-sm osa-btn-secondary">Add</button></form>
</div></details>`;
    }
    function customList(custom) { return custom.length ? `<ul class="osa-custom">${custom.map(s => `<li><span>${esc(s.name)}</span> <span class="osa-tag">Your own</span></li>`).join('')}</ul>` : ''; }
    function paintArea(aid) {
      const box = el.querySelector(`[data-custom-list="${aid}"]`);
      if (box) box.innerHTML = customList(st.a.systems.filter(s => s.area === aid && s.custom));
    }
    function paintInventory() {
      const box = el.querySelector('[data-inventory]');
      if (!box) return;
      const n = st.a.systems.length;
      box.innerHTML = `<h3 id="${pid}-inv"><button type="button" class="osa-inv-toggle" data-inv-toggle aria-expanded="${st.invOpen ? 'true' : 'false'}">Your systems inventory <span class="osa-count">${n}</span><span class="osa-inv-caret" aria-hidden="true"></span></button><span class="osa-inv-title">Your systems inventory <span class="osa-count">${n}</span></span></h3><div class="osa-inv-body${st.invOpen ? ' is-open' : ''}">
${n ? def.areas.filter(a => st.a.systems.some(s => s.area === a.id)).map(a => `<p class="osa-inv-area">${esc(a.short)}</p><ul class="osa-inv-list">${st.a.systems.filter(s => s.area === a.id).map(s => `<li><span>${esc(s.name)}${s.from === 'profile' ? ' <span class="osa-small osa-muted">(suggested)</span>' : ''}</span><button type="button" class="osa-x" data-inv-x="${esc(s.id)}" aria-label="Remove ${esc(s.name)}">×</button></li>`).join('')}</ul>`).join('') : '<p class="osa-small osa-muted">Nothing yet. Tick systems in each area, or add your own.</p>'}
${n >= def.limits.systems ? `<p class="osa-small">That’s the most this audit holds (${def.limits.systems}).</p>` : ''}</div>`;
      box.querySelector('[data-inv-toggle]').addEventListener('click', e => { st.invOpen = !st.invOpen; e.currentTarget.setAttribute('aria-expanded', String(st.invOpen)); box.querySelector('.osa-inv-body').classList.toggle('is-open', st.invOpen); });
      box.querySelectorAll('[data-inv-x]').forEach(b => b.addEventListener('click', () => {
        const s = st.a.systems.find(x => x.id === b.dataset.invX);
        removeSystem(b.dataset.invX);
        const c = el.querySelector(`[data-sys][value="${CSS.escape(b.dataset.invX)}"]`);
        if (c) c.checked = false;
        if (s && s.custom) paintArea(s.area);
        paintInventory(); paintSuggestCard(allSuggestions()); changed(); announce(`${s ? s.name : 'System'} removed.`);
        (el.querySelector('[data-inv-x]') || el.querySelector('[data-next]')).focus();
      }));
      const sugN = {}; for (const x of allSuggestions()) if (!has(x.id)) sugN[x.area] = (sugN[x.area] || 0) + 1;
      def.areas.forEach(a => { const c = el.querySelector(`[data-area-n="${a.id}"]`); if (c) { const m = st.a.systems.filter(s => s.area === a.id).length; c.innerHTML = [sugN[a.id] ? `<span class="osa-area-sug">★ ${sugN[a.id]} suggested</span>` : '', m ? `${m} selected` : ''].filter(Boolean).join('<span aria-hidden="true"> · </span>'); } });
    }
    function listJoin(xs) { return xs.length < 3 ? xs.join(' and ') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`; }
    function announce(msg) { let l = el.querySelector('[data-announce]'); if (!l) { el.insertAdjacentHTML('beforeend', '<p class="osa-sr" role="status" aria-live="polite" data-announce></p>'); l = el.querySelector('[data-announce]'); } l.textContent = ''; setTimeout(() => { if (!destroyed) l.textContent = msg; }, 30); }

    // ------------------------------------------------------------ 2. sort
    function renderSort() {
      const empty = def.areas.filter(a => !st.a.systems.some(s => s.area === a.id));
      frame('Stage 2 of 4', 'Sort your systems', `Each card below is a system from your systems inventory (${plural(st.a.systems.length, 'system')}). Drag each one into the column that describes it today: <strong>Missing</strong> if you need it but don’t have it, <strong>Informal</strong> if it happens but without a set way of doing it, <strong>Established</strong> if there’s a clear, repeatable way, or <strong>Future need</strong> if you’ll need it as you grow. Be honest rather than generous.`,
        `${empty.length ? `<p class="osa-note osa-measure osa-empty-areas">There’s nothing in your systems inventory yet from ${esc(listJoin(empty.map(a => a.name)))}. If your business has systems in ${empty.length === 1 ? 'that area' : 'those areas'}, <button type="button" class="osa-link" data-fill-empty>go back to your systems inventory</button>, expand ${empty.length === 1 ? 'it' : 'each one'}, and tick the systems that will help your company run at the level of operational excellence you envision.</p>` : ''}<div data-board></div>`,
        `<button type="button" class="osa-btn osa-btn-secondary" data-go="inventory">Back to systems inventory</button><button type="button" class="osa-btn osa-btn-primary" data-next>Next: assess your systems</button>`);
      const fill = el.querySelector('[data-fill-empty]');
      if (fill) fill.addEventListener('click', () => { st.openAreas = new Set(empty.map(a => a.id)); go('inventory'); });
      const items = () => st.a.systems.map(s => ({ id: s.id, label: s.name, meta: areaOf(s.area).short }));
      st.board = T.ui.sortboard(el.querySelector('[data-board]'), {
        items: items(), value: st.a.status, trayLabel: 'To sort', removeLabel: 'Remove (doesn’t apply)',
        zones: def.statuses.map(s => ({ id: s.id, label: s.label, help: s.help })),
        onMove: (id, zid) => { if (zid) st.a.status[id] = zid; else delete st.a.status[id]; if (zid === 'future' && st.a.priority && st.a.priority.id === id) st.a.priority = null; changed({ wait: 300 }); paintProgress(); },
        onRemove: id => { removeSystem(id); changed(); paintProgress(); },
        onRestore: (item, zid) => { const lib = E.libSystem(def, item.id); const prev = st.restore && st.restore[item.id]; addSystem(prev || (lib ? { id: lib.id, area: lib.area, name: lib.name, custom: false, from: 'library' } : null)); if (zid) st.a.status[item.id] = zid; changed(); paintProgress(); },
      });
      // Keep removed custom systems so Undo can restore them exactly.
      st.restore = Object.fromEntries(st.a.systems.map(s => [s.id, Object.assign({}, s)]));
      el.querySelector('[data-next]').addEventListener('click', () => {
        const left = st.a.systems.filter(s => !st.a.status[s.id]).length;
        if (left) { showMissing([{ label: `Sort ${plural(left, 'more card')} first, or remove ${left === 1 ? 'it' : 'them'} if ${left === 1 ? 'it doesn’t' : 'they don’t'} apply.` }]); return; }
        if (!st.a.systems.length) { showMissing([{ label: 'Add systems to your systems inventory first.' }]); return; }
        go('assess');
      });
    }
    function paintProgress() {
      const p = el.querySelector('.osa-progress');
      if (p) p.innerHTML = `${st.submitted ? '<span class="osa-tag osa-tag-ok">Profile ready</span> ' : '<span class="osa-tag">In progress</span> '}${esc(E.progress(def, st.a).label)}`;
    }

    // ------------------------------------------------------------ 3. assess
    const ORDER = { informal: 0, established: 1, missing: 2, future: 3 };
    function assessList() { return st.a.systems.filter(s => st.a.status[s.id]).sort((x, y) => ORDER[st.a.status[x.id]] - ORDER[st.a.status[y.id]] || def.areas.findIndex(a => a.id === x.area) - def.areas.findIndex(a => a.id === y.area)); }
    function renderAssess() {
      const list = assessList();
      if (!st.open || !list.some(s => s.id === st.open)) st.open = (list.find(s => E.required(def, st.a.status[s.id]).length && !E.assessState(def, st.a, s.id).complete) || list[0] || {}).id || null;
      frame('Stage 3 of 4', 'Assess your systems', 'For informal and established systems, choose the description that fits best. “Not sure” is a fine answer; your profile will show it as uncertain rather than weak. Missing systems only need their impact. Start with the ones that matter most; you can see your profile once one is done.',
        `<p class="osa-small osa-muted osa-measure">${esc(def.disclaimer)}</p><div class="osa-cards" data-cards>${list.map(card).join('')}</div>`,
        `<button type="button" class="osa-btn osa-btn-secondary" data-go="sort">Back to sorting</button><button type="button" class="osa-btn osa-btn-primary" data-finish>${st.submitted ? 'Update my profile' : 'See my profile'}</button>`);
      wireCards(el.querySelector('[data-cards]'));
      el.querySelector('[data-finish]').addEventListener('click', finish);
    }
    function badge(s) {
      const status = st.a.status[s.id];
      const req = E.required(def, status);
      if (!req.length) return status === 'future' ? '<span class="osa-tag">Recorded separately</span>' : '';
      const a = E.assessState(def, st.a, s.id);
      const m = E.maturity(def, st.a, s.id);
      if (a.complete && m && m.state === 'rated') return `<span class="osa-tag osa-band-${esc(m.band)}">${esc(m.band_label)} · ${m.score}</span>`;
      if (a.complete && m && m.state === 'uncertain') return '<span class="osa-tag">Uncertain</span>';
      if (a.complete) return '<span class="osa-tag osa-tag-ok">Done</span>';
      return `<span class="osa-tag">${a.answered} of ${a.required}</span>`;
    }
    function card(s) {
      const status = st.a.status[s.id];
      const open = st.open === s.id;
      const own = connected && E.ownershipLine(E.ownershipFor(def, related, s.area));
      return `<section class="osa-card osa-card-${esc(status)}${open ? ' is-open' : ''}" data-card="${esc(s.id)}">
<h3 class="osa-card-h"><button type="button" class="osa-card-toggle" aria-expanded="${open}" aria-controls="${pid}-cb-${esc(s.id)}" data-toggle="${esc(s.id)}">
<span class="osa-card-name">${esc(s.name)}</span><span class="osa-card-meta"><span class="osa-pill osa-pill-${esc(status)}">${esc(statusOf(status).label)}</span> ${esc(areaOf(s.area).short)}</span><span data-badge="${esc(s.id)}">${badge(s)}</span></button></h3>
<div class="osa-card-body" id="${pid}-cb-${esc(s.id)}"${open ? '' : ' hidden'}>${open ? cardBody(s, own) : ''}</div></section>`;
    }
    function radios(name, q, levels, val, sid, opt = {}) {
      return `<fieldset class="osa-q"><legend><span class="osa-q-label">${esc(q.label)}</span>${q.question ? `<span class="osa-q-help">${esc(q.question)}</span>` : ''}</legend><div class="osa-seg">
${levels.map(l => `<label class="osa-opt"><input type="radio" name="${pid}-${esc(sid)}-${esc(name)}" value="${esc(l.id)}" data-q="${esc(name)}" data-num="${l.num ? 1 : ''}"${String(val) === String(l.id) ? ' checked' : ''}><span>${esc(l.label)}</span></label>`).join('')}
${opt.unknown === false ? '' : `<label class="osa-opt osa-opt-unknown"><input type="radio" name="${pid}-${esc(sid)}-${esc(name)}" value="unknown" data-q="${esc(name)}"${val === 'unknown' ? ' checked' : ''}><span>${esc(def.unknown_label)}</span></label>`}</div></fieldset>`;
    }
    function cardBody(s, own) {
      const status = st.a.status[s.id];
      const x = st.a.assess[s.id] || {};
      if (status === 'future') return `<p class="osa-small osa-muted">Future needs are kept separate from today’s maturity.</p>${radios('when', { label: def.future_when.label }, def.future_when.levels, x.when, s.id, { unknown: false })}`;
      if (status === 'missing') return `<p class="osa-small osa-muted">Recorded as an infrastructure gap. One question:</p>${radios('impact', def.impact, def.impact.levels, x.impact, s.id)}${nextBtn(s)}`;
      return `${own ? `<p class="osa-own"><span class="osa-own-k">From your Business Profile</span> ${esc(own)}</p>` : ''}
<div class="osa-qgrid">${def.dimensions.map(d => radios(d.id, d, d.levels.map((l, i) => ({ id: i, label: l, num: true })), x[d.id], s.id)).join('')}</div>
<div class="osa-qgrid osa-qgrid-dep">${radios('dependency', def.dependency, def.dependency.levels, x.dependency, s.id)}${radios('frequency', def.frequency, def.frequency.levels, x.frequency, s.id)}</div>
<div class="osa-field osa-hours"><label for="${pid}-h-${esc(s.id)}">${esc(def.hours.label)}</label><input id="${pid}-h-${esc(s.id)}" type="number" inputmode="decimal" min="0" max="${def.hours.max}" step="0.5" value="${typeof x.hours === 'number' ? x.hours : ''}" data-hours aria-describedby="${pid}-hh-${esc(s.id)}"><p class="osa-small osa-muted" id="${pid}-hh-${esc(s.id)}">${esc(def.hours.help)}</p></div>
${radios('impact', def.impact, def.impact.levels, x.impact, s.id)}${nextBtn(s)}`;
    }
    function nextBtn(s) {
      const list = assessList();
      const nxt = list.slice(list.findIndex(x => x.id === s.id) + 1).find(x => E.required(def, st.a.status[x.id]).length && !E.assessState(def, st.a, x.id).complete);
      return `<div class="osa-row"><button type="button" class="osa-btn osa-btn-sm osa-btn-secondary" data-next-card="${esc(nxt ? nxt.id : '')}">${nxt ? `Next: ${esc(nxt.name)}` : 'Done with this one'}</button></div>`;
    }
    function wireCards(box) {
      box.querySelectorAll('[data-toggle]').forEach(b => b.addEventListener('click', () => openCard(b.dataset.toggle === st.open ? null : b.dataset.toggle)));
      const c = st.open && box.querySelector(`[data-card="${CSS.escape(st.open)}"]`);
      if (!c) return;
      const sid = st.open;
      c.querySelectorAll('input[type=radio]').forEach(r => r.addEventListener('change', () => {
        const x = st.a.assess[sid] = st.a.assess[sid] || {};
        x[r.dataset.q] = r.value === 'unknown' ? 'unknown' : r.dataset.num ? Number(r.value) : r.value;
        const b = el.querySelector(`[data-badge="${CSS.escape(sid)}"]`); if (b) b.innerHTML = badge(st.a.systems.find(s => s.id === sid));
        paintProgress(); changed({ wait: 600 });
      }));
      const h = c.querySelector('[data-hours]');
      if (h) h.addEventListener('input', () => {
        const x = st.a.assess[sid] = st.a.assess[sid] || {};
        const v = h.value.trim() === '' ? null : Number(h.value);
        if (v === null || Number.isNaN(v)) delete x.hours; else x.hours = Math.max(0, Math.min(def.hours.max, v));
        changed({ wait: 800 });
      });
      const n = c.querySelector('[data-next-card]');
      if (n) n.addEventListener('click', () => openCard(n.dataset.nextCard || null, true));
    }
    function openCard(id, scroll) {
      const prev = st.open;
      st.open = id;
      const box = el.querySelector('[data-cards]');
      const before = T.ui.rects([...box.querySelectorAll('.osa-card')]);
      [prev, id].filter(Boolean).forEach(cid => { const old = box.querySelector(`[data-card="${CSS.escape(cid)}"]`); const s = st.a.systems.find(x => x.id === cid); if (old && s) old.outerHTML = card(s); });
      T.ui.flip([...box.querySelectorAll('.osa-card')], before, 220);
      wireCards(box);
      const c = id && box.querySelector(`[data-card="${CSS.escape(id)}"]`);
      if (c) { const t = c.querySelector('[data-toggle]'); t.focus({ preventScroll: true }); if (scroll) c.scrollIntoView({ block: 'start', behavior: reduced() ? 'auto' : 'smooth' }); }
      else if (prev) { const t = box.querySelector(`[data-toggle="${CSS.escape(prev)}"]`); if (t) t.focus(); }
    }
    async function finish() {
      const v = E.validateSubmit(def, st.a);
      if (!v.complete) { showMissing(v.missing); return; }
      const btn = el.querySelector('[data-finish]');
      btn.disabled = true; btn.textContent = 'Building your profile…';
      try {
        await settle();
        if (!st.readOnly) { st.server = await opts.adapter.submit(clone(E.normalize(def, st.a))); st.submitted = true; }
        else st.submitted = true;
        st.revealed = false;
        go('profile');
      } catch (e) {
        if (isReadOnlyError(e)) { st.readOnly = true; st.submitted = true; go('profile'); return; }
        btn.disabled = false; btn.textContent = 'See my profile';
        const er = el.querySelector('[data-error]'); er.hidden = false; er.textContent = (e && e.details && e.details.missing ? e.details.missing.map(m => m.label).join(' ') : (e && e.message)) || 'That didn’t save. Try again.';
      }
    }

    // ------------------------------------------------------------ 4. the Operational Systems Profile
    function renderProfile() {
      const x = E.analysis(def, st.a, related);
      const n = E.narrative(def, st.a, related);
      const tot = x.total || 1;
      const chosen = st.a.priority && st.a.priority.id;
      const choices = st.a.systems.filter(s => st.a.status[s.id] && st.a.status[s.id] !== 'future');
      const animate = !st.revealed && !reduced();
      st.revealed = true;
      frame(def.output_title, x.profile.name, null,
        `<div class="osa-dash${animate ? ' is-revealing' : ''}">
<section class="osa-panel osa-hero" style="--d:0"><p class="osa-hero-line">${esc(n.ai ? n.headline : x.profile.summary)}</p>
<p class="osa-measure">${esc(n.summary)}</p><p class="osa-small osa-muted" data-ai-status>${st.aiBusy ? '<span class="osa-dot" aria-hidden="true"></span> Writing your analysis…' : n.ai ? 'Analysis written with AI from your answers, then checked against them.' : ''}</p>
<p class="osa-small osa-muted">${esc(def.disclaimer)}</p></section>

<section class="osa-panel" style="--d:1" aria-labelledby="${pid}-dist"><h3 id="${pid}-dist">Your systems at a glance</h3>
<div class="osa-stats">${[['total', 'Systems', x.total], ...def.statuses.map(s => [s.id, s.label, x.counts[s.id]])].map(([k, l, v]) => `<div class="osa-stat osa-stat-${k}"><p class="osa-stat-n" data-count="${v}">${animate ? 0 : v}</p><p class="osa-stat-l">${esc(l)}</p></div>`).join('')}</div>
<div class="osa-dist" role="img" aria-label="${esc(def.statuses.map(s => `${s.label}: ${x.counts[s.id]}`).join(', '))}">${def.statuses.map(s => x.counts[s.id] ? `<span class="osa-dist-${s.id}" style="--w:${(x.counts[s.id] / tot) * 100}%" title="${esc(`${s.label}: ${x.counts[s.id]}`)}"></span>` : '').join('')}</div>
<div class="osa-areamap">${x.areas.filter(a => a.systems.length).map(a => `<div class="osa-am-row"><p class="osa-am-name">${esc(a.short)}</p><ul class="osa-am-chips">${a.systems.filter(s => s.status).map(s => `<li class="osa-pill osa-pill-${esc(s.status)}">${esc(s.name)}<span class="osa-sr"> (${esc(statusOf(s.status).label)})</span></li>`).join('')}</ul></div>`).join('')}</div></section>

<section class="osa-panel" style="--d:2" aria-labelledby="${pid}-mat"><h3 id="${pid}-mat">System maturity</h3>
${x.maturity.average === null ? '<p class="osa-muted">Not enough answers yet to rate maturity. Assess an informal or established system to see it here.</p>' : `<p><strong class="osa-big">${x.maturity.average}</strong> <span class="osa-muted">/ 100 average across your rated systems · ${esc(x.maturity.average_band)}</span></p>
<ul class="osa-bars" aria-label="Average by dimension">${x.maturity.dimensions.map(d => `<li><span>${esc(d.label)}</span><span class="osa-track"><span style="--w:${d.score || 0}%"></span></span><span>${d.score === null ? '—' : d.score}</span></li>`).join('')}</ul>
<h4 class="osa-h4">By system</h4><ul class="osa-bars osa-bars-sys">${x.maturity.systems.filter(m => m.state === 'rated').map(m => `<li><span>${esc(m.name)}</span><span class="osa-track osa-band-${esc(m.band)}"><span style="--w:${m.score}%"></span></span><span>${m.score}</span></li>`).join('')}</ul>`}
${x.maturity.uncertain.length ? `<p class="osa-small"><strong>Uncertain</strong> (mostly “Not sure”, so not rated): ${esc(x.maturity.uncertain.join(', '))}. Uncertainty is itself a finding: you can’t yet see how these work.</p>` : ''}
${x.maturity.incomplete.length ? `<p class="osa-small"><strong>Not fully assessed:</strong> ${esc(x.maturity.incomplete.join(', '))}. <button type="button" class="osa-link" data-go="assess">Finish assessing</button></p>` : ''}</section>

<section class="osa-panel" style="--d:3" aria-labelledby="${pid}-dep"><h3 id="${pid}-dep">Where the business depends on you</h3>
${x.dependency.rated ? `<div class="osa-stats osa-stats-2"><div class="osa-stat"><p class="osa-stat-n" data-count="${x.dependency.heavy.length}">${animate ? 0 : x.dependency.heavy.length}</p><p class="osa-stat-l">of ${x.dependency.rated} need you at key steps or entirely</p></div>
${x.dependency.hours_known ? `<div class="osa-stat"><p class="osa-stat-n" data-count="${x.dependency.hours}">${animate ? 0 : x.dependency.hours}</p><p class="osa-stat-l">hours a week you estimated, across ${plural(x.dependency.hours_known, 'system')}</p></div>` : ''}</div>
${x.dependency.patterns.length ? `<ul class="osa-list">${x.dependency.patterns.map(p => `<li>${esc(p.text)}</li>`).join('')}</ul>` : '<p class="osa-muted">None of your rated systems need you at key steps.</p>'}` : '<p class="osa-muted">Rate owner dependency on an informal or established system to see this.</p>'}</section>

${x.vulnerabilities.length ? `<section class="osa-panel" style="--d:4" aria-labelledby="${pid}-vul"><h3 id="${pid}-vul">Operational vulnerabilities</h3><ol class="osa-vul">${x.vulnerabilities.map(v => `<li><p class="osa-vul-name">${esc(v.name)} <span class="osa-pill osa-pill-${esc(v.status)}">${esc(statusOf(v.status).label)}</span></p>
<p class="osa-small">${esc(v.why.join(' · '))}</p><p class="osa-small osa-muted"><strong>What could follow:</strong> ${esc(v.consequence)}</p></li>`).join('')}</ol></section>` : ''}

${x.connections.length ? `<section class="osa-panel" style="--d:5" aria-labelledby="${pid}-con"><h3 id="${pid}-con">How these connect</h3><ul class="osa-links">${x.connections.map(c => `<li><span class="osa-link-path">${esc(areaOf(c.from).short)} <span aria-hidden="true">→</span><span class="osa-sr"> affects </span> ${esc(areaOf(c.to).short)}</span><p>${esc(n.connections[c.id])}</p></li>`).join('')}</ul></section>` : ''}

${x.contradictions.length ? `<section class="osa-panel osa-panel-gold" style="--d:6" aria-labelledby="${pid}-ctr"><h3 id="${pid}-ctr">Where your Week One plans and today differ</h3><ul class="osa-list">${x.contradictions.map(c => `<li><p>${esc(c.text)}</p><p class="osa-small osa-muted">${esc(c.meaning)}</p></li>`).join('')}</ul></section>` : ''}

${x.missing.length || x.future.length ? `<section class="osa-panel" style="--d:7"><div class="osa-two">${x.missing.length ? `<div><h3>Infrastructure gaps</h3><ul class="osa-list">${x.missing.map(m => `<li>${esc(m.name)}${m.impact_label ? ` <span class="osa-small osa-muted">· ${esc(m.impact_label)}</span>` : ''}</li>`).join('')}</ul></div>` : ''}
${x.future.length ? `<div><h3>Future needs</h3><p class="osa-small osa-muted">Kept out of today’s maturity.</p><ul class="osa-list">${x.future.map(f => `<li>${esc(f.name)}${f.when_label ? ` <span class="osa-small osa-muted">· ${esc(f.when_label)}</span>` : ''}</li>`).join('')}</ul></div>` : ''}</div></section>` : ''}

<section class="osa-panel osa-panel-accent" style="--d:8" aria-labelledby="${pid}-pri"><h3 id="${pid}-pri">${esc(def.priority.title)}</h3><p class="osa-measure">${esc(x.priorities.length === 3 ? def.priority.help : x.priorities.length ? `Your profile recommends ${x.priorities.length === 1 ? 'one system' : 'two systems'} so far. Pick one to carry into the rest of Week Two, or choose another below. You can change it later.` : '')}</p>
${x.priorities.length ? `<fieldset class="osa-pri"><legend class="osa-sr">Recommended priority systems</legend>${x.priorities.map((p, i) => `<label class="osa-pri-card${chosen === p.id ? ' is-chosen' : ''}"><input type="radio" name="${pid}-pri" value="${esc(p.id)}" data-pri${chosen === p.id ? ' checked' : ''}>
<span class="osa-pri-n" aria-hidden="true">${i + 1}</span><span class="osa-pri-body"><span class="osa-pri-name">${esc(p.name)} <span class="osa-pill osa-pill-${esc(p.status)}">${esc(statusOf(p.status).label)}</span></span><span class="osa-small">${esc(n.priorities[p.id])}</span></span></label>`).join('')}</fieldset>` : '<p class="osa-muted">Assess a few more systems and your top three will appear here.</p>'}
<div class="osa-field osa-other"><label for="${pid}-other">Or choose a different system</label><select id="${pid}-other" data-pri-other><option value="">—</option>${choices.filter(s => !x.priorities.some(p => p.id === s.id)).map(s => `<option value="${esc(s.id)}"${chosen === s.id ? ' selected' : ''}>${esc(s.name)} (${esc(statusOf(st.a.status[s.id]).label)})</option>`).join('')}</select></div>
<p class="osa-chosen" data-chosen role="status">${chosen ? chosenText(chosen) : ''}</p></section>

<section class="osa-panel osa-export" style="--d:9"><h3>Keep your profile</h3><div class="osa-row"><button type="button" class="osa-btn osa-btn-primary" data-pdf>Download PDF</button><button type="button" class="osa-btn osa-btn-secondary" data-print>Print</button><button type="button" class="osa-btn osa-btn-secondary" data-go="assess">Edit my answers</button></div></section>
${opts.next ? nextHtml(opts.next) : ''}</div>`, '');
      el.querySelectorAll('[data-pri]').forEach(r => r.addEventListener('change', () => choose(r.value)));
      el.querySelector('[data-pri-other]').addEventListener('change', e => { if (e.target.value) choose(e.target.value); });
      el.querySelector('[data-pdf]').addEventListener('click', downloadPdf);
      el.querySelector('[data-print]').addEventListener('click', () => printProfile());
      wireComplete();
      if (animate) reveal();
      synthesize();
    }
    function chosenText(id) {
      const s = st.a.systems.find(x => x.id === id);
      return s ? `Your priority: <strong>${esc(s.name)}</strong>. ${connected ? 'Saved to your Business Profile for the rest of Week Two.' : 'Saved with your profile.'}` : '';
    }
    function choose(id) {
      st.a.priority = { id, chosen_at: new Date().toISOString() };
      el.querySelectorAll('.osa-pri-card').forEach(c => c.classList.toggle('is-chosen', c.querySelector('input').value === id));
      el.querySelectorAll('[data-pri]').forEach(r => { r.checked = r.value === id; });
      const sel = el.querySelector('[data-pri-other]'); if (sel) sel.value = [...sel.options].some(o => o.value === id) ? id : '';
      el.querySelector('[data-chosen]').innerHTML = chosenText(id);
      changed();
    }
    // The dashboard reveal: panels rise in, numbers count up, bars grow. Skipped for reduced motion.
    function reveal() {
      el.querySelectorAll('[data-count]').forEach(n => {
        const to = Number(n.dataset.count); const t0 = performance.now(); const dur = 700;
        const step = t => { if (destroyed) return; const k = Math.min(1, (t - t0) / dur); n.textContent = String(Math.round(to * (1 - (1 - k) ** 3))); if (k < 1) requestAnimationFrame(step); };
        requestAnimationFrame(step);
      });
      setTimeout(() => { const d = el.querySelector('.osa-dash'); if (d) d.classList.remove('is-revealing'); }, 1600);
    }
    async function synthesize() {
      const sig = E.signature(def, st.a, related);
      if (!opts.adapter.synthesize || st.readOnly || st.aiBusy || st.aiTried === sig || (st.a.ai && st.a.ai.sig === sig)) return;
      if (!E.analysis(def, st.a, related).priorities.length) return;
      st.aiBusy = true; st.aiTried = sig; paintAi();
      try {
        await settle();
        const out = await opts.adapter.synthesize();
        if (!destroyed && out && out.sig === sig) { st.a.ai = out; changed(); if (st.view === 'profile') { st.aiBusy = false; renderProfile(); return; } }
      } catch { /* the written analysis stands */ }
      st.aiBusy = false; paintAi();
    }
    function paintAi() { const b = el.querySelector('[data-ai-status]'); if (b) b.innerHTML = st.aiBusy ? '<span class="osa-dot" aria-hidden="true"></span> Writing your analysis…' : ''; }

    function nextHtml(nx) {
      const c = nx.complete;
      const done = `<p class="osa-done" role="status"><span aria-hidden="true">✓</span> ${esc((c && c.done_text) || 'Done.')}</p>`;
      return `<section class="osa-next"><h3>${esc(nx.heading || 'What’s next')}</h3>${nx.body ? `<p>${esc(nx.body)}</p>` : ''}
<div class="osa-row">${c ? `<span data-complete-box>${c.completed ? done : `<button type="button" class="osa-btn osa-btn-primary" data-complete>${esc(c.label)}</button>`}</span>` : ''}
${(nx.actions || []).map((a2, i) => `<a class="osa-btn ${i || c ? 'osa-btn-secondary' : 'osa-btn-primary'}" href="${esc(a2.href)}">${esc(a2.label)}</a>`).join(' ')}</div>
<p class="osa-error" data-complete-error role="alert" hidden></p></section>`;
    }
    function wireComplete() {
      const c = opts.next && opts.next.complete;
      const btn = el.querySelector('[data-complete]');
      if (!c || !btn) return;
      const err = el.querySelector('[data-complete-error]');
      btn.addEventListener('click', async () => {
        btn.disabled = true; btn.textContent = 'Saving…'; err.hidden = true;
        try { await settle(); await c.run(); c.completed = true; el.querySelector('[data-complete-box]').innerHTML = `<p class="osa-done" role="status"><span aria-hidden="true">✓</span> ${esc(c.done_text || 'Done.')}</p>`; }
        catch (e) { btn.disabled = false; btn.textContent = c.label; err.hidden = false; err.textContent = isReadOnlyError(e) ? 'Preview: days aren’t marked complete here.' : `${(e && e.message) || 'That didn’t save.'} Try again.`; }
      });
    }

    // ------------------------------------------------------------ export
    function printProfile() {
      const w = root.open('', '_blank');
      if (!w) { root.print(); return; }
      w.document.write(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(def.output_title)}</title><style>body{font:14px/1.5 system-ui,sans-serif;color:#24323b;max-width:46rem;margin:2rem auto;padding:0 16px}h1,h2{font-family:Georgia,serif;font-weight:400;color:#13293d}h2{font-size:1.25rem;margin-top:1.6rem;border-bottom:1px solid #ddd5c8;padding-bottom:.2rem}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ddd5c8;padding:.3rem .5rem;text-align:left;vertical-align:top}.m{color:#5b6670}</style></head><body>${reportHtml()}</body></html>`);
      w.document.close(); w.focus(); setTimeout(() => w.print(), 250);
    }
    function reportHtml() {
      const r = E.reportData(def, st.a, related);
      const x = r.x;
      const biz = connected && related.profile.business && related.profile.business.name;
      return `<p class="m">${biz ? `${esc(biz)} · ` : ''}${esc(new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }))}</p><h1>${esc(r.title)}</h1><p><strong>${esc(r.profile.name)}</strong></p><p>${esc(r.narrative.summary)}</p><p class="m">${esc(r.disclaimer)}</p>
${r.priority ? `<h2>Priority system</h2><p><strong>${esc(r.priority.name)}</strong></p>` : ''}
<h2>Recommended priorities</h2><ol>${x.priorities.map(p => `<li><strong>${esc(p.name)}</strong>: ${esc(r.narrative.priorities[p.id])}</li>`).join('')}</ol>
<h2>Systems inventory</h2><table><thead><tr><th>Area</th><th>System</th><th>Status</th><th>Maturity</th></tr></thead><tbody>${x.areas.flatMap(a => a.systems.filter(s => s.status).map(s => { const m = E.maturity(def, st.a, s.id); return `<tr><td>${esc(a.short)}</td><td>${esc(s.name)}</td><td>${esc(statusOf(s.status).label)}</td><td>${m && m.state === 'rated' ? `${m.score} · ${esc(m.band_label)}` : m ? (m.state === 'uncertain' ? 'Uncertain' : 'Not fully assessed') : '—'}</td></tr>`; })).join('')}</tbody></table>
${x.dependency.patterns.length ? `<h2>Owner dependency</h2><ul>${x.dependency.patterns.map(p => `<li>${esc(p.text)}</li>`).join('')}</ul>` : ''}
${x.vulnerabilities.length ? `<h2>Operational vulnerabilities</h2><ul>${x.vulnerabilities.map(v => `<li><strong>${esc(v.name)}</strong>: ${esc(v.why.join('; '))}. ${esc(v.consequence)}</li>`).join('')}</ul>` : ''}
${x.connections.length ? `<h2>How these connect</h2><ul>${x.connections.map(c => `<li>${esc(r.narrative.connections[c.id])}</li>`).join('')}</ul>` : ''}
${x.contradictions.length ? `<h2>Where your Week One plans and today differ</h2><ul>${x.contradictions.map(c => `<li>${esc(c.text)}</li>`).join('')}</ul>` : ''}
${x.future.length ? `<h2>Future needs</h2><ul>${x.future.map(f => `<li>${esc(f.name)}${f.when_label ? ` (${esc(f.when_label)})` : ''}</li>`).join('')}</ul>` : ''}`;
    }
    async function downloadPdf() {
      const btn = el.querySelector('[data-pdf]');
      if (!opts.loadPdf) { printProfile(); return; }
      btn.disabled = true; btn.textContent = 'Preparing…';
      try {
        const jsPDF = await opts.loadPdf();
        const doc = pdfDocument(jsPDF, E.reportData(def, st.a, related), connected && related.profile.business ? related.profile.business.name : null);
        doc.save('operational-systems-profile.pdf');
      } catch { printProfile(); }
      btn.disabled = false; btn.textContent = 'Download PDF';
    }
    function pdfDocument(jsPDF, r, biz) {
      const doc = new jsPDF({ unit: 'pt', format: 'letter' });
      const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 54;
      let y = M;
      const room = h => { if (y + h > H - M) { doc.addPage(); y = M; } };
      const text = (t, { size = 10.5, bold = false, color = [36, 50, 59], gap = 4, indent = 0 } = {}) => {
        doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size); doc.setTextColor(...color);
        for (const line of doc.splitTextToSize(String(t).replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/→/g, '->').replace(/·/g, '-'), W - M * 2 - indent)) { room(size * 1.35); doc.text(line, M + indent, y); y += size * 1.35; }
        y += gap;
      };
      const head = t => { room(40); y += 8; text(t, { size: 13, bold: true, color: [19, 41, 61], gap: 2 }); doc.setDrawColor(221, 213, 200); doc.line(M, y, W - M, y); y += 10; };
      const x = r.x;
      text(`${biz ? `${biz} - ` : ''}${new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}`, { size: 9, color: [91, 102, 112] });
      text(r.title, { size: 22, color: [19, 41, 61], gap: 2 });
      text(r.profile.name, { size: 13, bold: true, color: [15, 107, 115], gap: 8 });
      text(r.narrative.summary);
      text(r.disclaimer, { size: 9, color: [91, 102, 112] });
      head('At a glance');
      text(`${x.total} systems: ${def.statuses.map(s => `${x.counts[s.id]} ${s.label.toLowerCase()}`).join(', ')}.${x.maturity.average !== null ? ` Average maturity ${x.maturity.average} of 100 (${x.maturity.average_band}).` : ''}`);
      if (r.priority) { head('Priority system'); text(r.priority.name, { bold: true }); }
      if (x.priorities.length) { head('Recommended priorities'); x.priorities.forEach((p, i) => { text(`${i + 1}. ${p.name}`, { bold: true, gap: 1 }); text(r.narrative.priorities[p.id], { indent: 14 }); }); }
      head('Systems inventory');
      for (const a of x.areas.filter(a => a.systems.some(s => s.status))) {
        text(a.name, { bold: true, gap: 1, color: [19, 41, 61] });
        for (const s of a.systems.filter(s => s.status)) { const m = E.maturity(def, st.a, s.id); text(`${s.name} - ${statusOf(s.status).label}${m && m.state === 'rated' ? ` - ${m.score} (${m.band_label})` : m ? ` - ${m.state === 'uncertain' ? 'uncertain' : 'not fully assessed'}` : ''}`, { indent: 12, gap: 0 }); }
        y += 4;
      }
      if (x.dependency.patterns.length) { head('Owner dependency'); x.dependency.patterns.forEach(p => text(`- ${p.text}`)); }
      if (x.vulnerabilities.length) { head('Operational vulnerabilities'); x.vulnerabilities.forEach(v => { text(v.name, { bold: true, gap: 1 }); text(v.why.join('; '), { indent: 12, gap: 1 }); text(`What could follow: ${v.consequence}`, { indent: 12, color: [91, 102, 112] }); }); }
      if (x.connections.length) { head('How these connect'); x.connections.forEach(c => text(`- ${r.narrative.connections[c.id]}`)); }
      if (x.contradictions.length) { head('Where your Week One plans and today differ'); x.contradictions.forEach(c => text(`- ${c.text}`)); }
      if (x.future.length) { head('Future needs'); x.future.forEach(f => text(`- ${f.name}${f.when_label ? ` (${f.when_label})` : ''}`)); }
      return doc;
    }

    function render() {
      if (destroyed) return;
      ({ intro: renderIntro, inventory: renderInventory, sort: renderSort, assess: renderAssess, profile: renderProfile }[st.view] || renderIntro)();
    }
    (async () => {
      try {
        const s = await opts.adapter.load();
        if (destroyed) return;
        st.server = s;
        st.a = E.normalize(def, s && s.answers ? s.answers : {});
        st.submitted = !!(s && s.submitted_at);
        st.revealed = st.submitted && st.a.step !== 'profile' ? false : st.submitted;
        st.view = st.submitted ? 'profile' : st.a.systems.length && st.a.step !== 'intro' ? st.a.step === 'profile' ? 'assess' : st.a.step : 'intro';
        render();
      } catch (e) {
        if (isReadOnlyError(e)) { st.readOnly = true; render(); return; }
        el.innerHTML = `<div class="osa-error" role="alert"><p>${esc((e && e.message) || 'This tool couldn’t load.')}</p></div>`;
      }
    })();
    function destroy() { destroyed = true; clearTimeout(save.timer); clearTimeout(save.debounce); if (st.board) st.board.destroy(); }
    return { destroy, getAnswers: () => clone(st.a), flush: settle, reportHtml };
  }

  // Admin: a member's saved audit, read-only.
  function mountReadOnly(el, { definition: def, response, related, engine: eng } = {}) {
    const E = eng || engine();
    const resp = response || {};
    const a = E.normalize(def, resp.answers || {});
    const x = E.analysis(def, a, related || null);
    const status = { not_started: 'Not started', in_progress: 'In progress', completed: 'Profile ready' }[resp.status] || resp.status || '';
    const lab = id => (def.statuses.find(s => s.id === id) || {}).label || 'Not sorted';
    const pr = a.priority && a.systems.find(s => s.id === a.priority.id);
    el.classList.add('osa', 'osa-readonly');
    el.innerHTML = `<p>${esc(def.title)} · version ${esc(resp.tool_version || def.version)} · <strong>${esc(status)}</strong></p>
<p><strong>${esc(x.profile.name)}</strong> · ${x.total} systems (${def.statuses.map(s => `${x.counts[s.id]} ${s.label.toLowerCase()}`).join(', ')})${x.maturity.average !== null ? ` · average maturity ${x.maturity.average}` : ''}</p>
${pr ? `<p>Priority system: <strong>${esc(pr.name)}</strong></p>` : ''}
<ul>${a.systems.map(s => { const m = E.maturity(def, a, s.id); return `<li>${esc(s.name)} · ${esc(lab(a.status[s.id]))}${m && m.state === 'rated' ? ` · ${m.score} (${esc(m.band_label)})` : ''}</li>`; }).join('')}</ul>`;
  }

  T.tools[ID] = { id: ID, schema_version: 1, mount, mountReadOnly, embed, icon };
})(typeof self !== 'undefined' ? self : this);
