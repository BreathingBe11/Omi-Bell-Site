/* Omi Toolkit · Business Function Map player (schema version 1).
   Five steps: next-stage objective → Map Today → Design Next → Compare (with
   the operational analysis) → Next Move. A living tool: it autosaves, resumes,
   and stays editable after it's saved. Requires engine.js first.

   OmiToolkit.tools['business-function-map'].mount(el, {
     definition, context, adapter, related: { audit_gaps: [...] }, next, onChange, onComplete })
   adapter: load() · save(answers) · submit(answers)
     Each resolves to { status, answers, submitted_at, results, updated_at }.
     Reject with err.code 'read_only' / 'preview_read_only' when the host can't save. */
(function (root) {
  'use strict';
  const T = (root.OmiToolkit = root.OmiToolkit || {});
  T.tools = T.tools || {};
  const engine = () => (T.engines || {})['business-function-map'];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clone = o => JSON.parse(JSON.stringify(o || {}));
  const isReadOnlyError = e => e && (e.code === 'read_only' || e.code === 'preview_read_only');
  const STEP_IDS = ['objective', 'today', 'next', 'create', 'commit'];
  const reduceMotion = () => { try { return root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
  let seq = 0;

  function mount(el, opts) {
    const E = opts.engine || engine();
    if (!E) throw new Error('Load engine.js before player.js');
    const def = opts.definition;
    const pid = `bfm${++seq}`;
    const related = opts.related || null;
    const st = { step: 'objective', a: E.normalize(def, {}), server: null, readOnly: false, saved: false };
    const save = { inflight: null, dirty: false, attempt: 0, timer: null, debounce: null, status: 'idle' };
    let destroyed = false;
    const stepDef = id => def.steps.find(s => s.id === id);
    const label = (side, id) => (def.ownership[side].find(o => o.id === id) || {}).label || '';

    el.classList.add('bfm');
    el.innerHTML = '<p class="bfm-loading" role="status">Loading your Business Function Map…</p>';

    // ------------------------------------------------------------ saving
    function setSave(status) {
      save.status = status;
      const box = el.querySelector('[data-save]');
      if (!box) return;
      const text = { idle: '', saving: 'Saving…', saved: 'All changes saved.', error: 'Your last change didn’t save. ', readonly: 'Preview: changes aren’t saved.' }[status];
      box.className = `bfm-save bfm-save-${status}`;
      box.innerHTML = esc(text) + (status === 'error' ? '<button type="button" class="bfm-link" data-retry>Retry now</button>' : '');
      const r = box.querySelector('[data-retry]');
      if (r) r.addEventListener('click', () => { save.attempt = 0; flush(); });
    }
    function changed({ wait = 0 } = {}) {
      st.a = E.normalize(def, st.a);
      if (opts.onChange) try { opts.onChange(clone(st.a)); } catch { /* host error */ }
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
      save.inflight = opts.adapter.save(clone(st.a)).then(s => {
        save.attempt = 0;
        st.server = s;
        if (!save.dirty) setSave('saved');
      }, e => {
        if (isReadOnlyError(e)) { st.readOnly = true; setSave('readonly'); return; }
        save.dirty = true; save.attempt++;
        setSave('error');
        save.timer = setTimeout(flush, Math.min(30000, 2000 * 2 ** (save.attempt - 1)));
      }).finally(() => { save.inflight = null; if (save.dirty && save.status !== 'error') flush(); });
    }
    async function settle() { clearTimeout(save.debounce); if (save.dirty) flush(); while (save.inflight) { try { await save.inflight; } catch { /* handled */ } } }

    // ------------------------------------------------------------ frame
    function frame(body, actions) {
      const i = STEP_IDS.indexOf(st.step);
      const s = stepDef(st.step);
      return `<nav class="bfm-steps" aria-label="Business Function Map steps"><p class="bfm-stepcount">Step ${i + 1} of ${STEP_IDS.length}</p>
<ol>${STEP_IDS.map((id, n) => `<li><button type="button" data-go="${id}"${id === st.step ? ' aria-current="step"' : ''} class="${n < i ? 'is-done' : ''}">${esc(stepDef(id).label)}</button></li>`).join('')}</ol>
<div class="bfm-bar" aria-hidden="true"><span style="width:${Math.round(((i + 1) / STEP_IDS.length) * 100)}%"></span></div></nav>
${st.saved ? '<p class="bfm-saved-note" role="status">Your Business Function Map is saved. You can come back and update it anytime.</p>' : ''}
<h2 class="bfm-title" tabindex="-1">${esc(s.title)}</h2>
<div class="bfm-missing" data-missing role="alert" hidden></div>
${body}
<div class="bfm-actions">${actions || ''}<p class="bfm-save" data-save role="status" aria-live="polite"></p></div>
<p class="bfm-error" data-error role="alert" hidden></p>`;
    }
    function wireFrame() {
      el.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => go(b.dataset.go)));
      setSave(st.readOnly ? 'readonly' : save.status === 'error' ? 'error' : save.status === 'saved' ? 'saved' : 'idle');
    }
    function focusTitle() { const h = el.querySelector('.bfm-title'); if (h) h.focus(); }
    function showMissing(missing) {
      const box = el.querySelector('[data-missing]');
      const uniq = [...new Map(missing.map(m => [m.label, m])).values()];
      box.hidden = false;
      box.innerHTML = `<p><strong>${missing.length === 1 ? 'One thing still needs an answer' : 'A few things still need an answer'}:</strong></p><ul>${uniq.map(m => `<li>${esc(m.label)}</li>`).join('')}</ul>`;
      el.querySelectorAll('.bfm-invalid').forEach(x => x.classList.remove('bfm-invalid'));
      for (const m of missing) { const c = el.querySelector(`[data-key="${m.id}"]`); if (c) c.classList.add('bfm-invalid'); }
      const first = el.querySelector(`[data-key="${missing[0].id}"]`);
      if (first) { first.scrollIntoView({ block: 'center' }); first.focus({ preventScroll: true }); } else box.focus && box.focus();
    }

    // Moving between steps. Design Next copies today's owners in on first visit
    // (and for any function added since) without touching saved next-stage choices.
    function go(step) {
      if (step === st.step) return;
      if (['next', 'create'].includes(step)) {
        for (const s of ['objective', 'today']) {
          const v = E.validateStep(def, st.a, s);
          if (!v.complete) { if (st.step !== s) { st.step = s; render(); } showMissing(v.missing); return; }
        }
        const before = JSON.stringify(st.a);
        st.a = E.initNext(def, st.a);
        if (JSON.stringify(st.a) !== before) changed();
      }
      if (step === 'commit' && !st.a.next_initialized) { go('next'); return; }
      st.step = step;
      render();
      focusTitle();
    }

    // ------------------------------------------------------------ step 1
    function renderObjective() {
      const s = stepDef('objective');
      const o = st.a.objective;
      el.innerHTML = `<header class="bfm-head"><p class="bfm-subtitle">${esc(def.subtitle)}</p><p>${esc(def.intro)}</p></header>` + frame(`
<fieldset class="bfm-fieldset" aria-describedby="${pid}-objhint"><legend class="bfm-q">${esc(s.question)}</legend>
<p class="bfm-help" id="${pid}-objhint">${esc(s.hint || '')} <span data-objcount></span></p>
<div class="bfm-choices">${def.objectives.map(x => `<label class="bfm-choice"><input type="checkbox" name="${pid}-objective" value="${esc(x.id)}" data-key="objective"${o.ids.includes(x.id) ? ' checked' : ''}><span>${esc(x.label)}</span></label>`).join('')}</div>
<div class="bfm-field" data-other ${o.ids.includes('other') ? '' : 'hidden'}><label for="${pid}-other">Describe your objective</label><input id="${pid}-other" type="text" maxlength="${def.limits.text}" data-key="objective_other" value="${esc(o.other)}"></div>
</fieldset>`, `<button type="button" class="bfm-btn bfm-btn-primary" data-continue>Continue to Map Today</button>`);
      wireFrame();
      const boxes = [...el.querySelectorAll(`input[name="${pid}-objective"]`)];
      const sync = () => {
        const n = st.a.objective.ids.length;
        boxes.forEach(b => { b.disabled = !b.checked && n >= 2; b.closest('.bfm-choice').classList.toggle('is-disabled', b.disabled); });
        el.querySelector('[data-objcount]').textContent = n >= 2 ? 'You’ve chosen two. Uncheck one to change it.' : '';
        el.querySelector('[data-other]').hidden = !st.a.objective.ids.includes('other');
      };
      boxes.forEach(b => b.addEventListener('change', () => {
        const ids = st.a.objective.ids.filter(x => x !== b.value);
        if (b.checked) ids.push(b.value);
        st.a.objective.ids = ids.slice(0, 2);
        sync();
        changed();
      }));
      sync();
      el.querySelector(`#${pid}-other`).addEventListener('input', e => { st.a.objective.other = e.target.value; changed({ wait: 700 }); });
      el.querySelector('[data-continue]').addEventListener('click', () => {
        const v = E.validateStep(def, st.a, 'objective');
        if (!v.complete) { showMissing(v.missing); return; }
        go('today');
      });
    }

    // ------------------------------------------------------------ step 2
    const ownerSelect = (side, f, key) => `<select id="${pid}-${side}-${f.id}" data-key="${key}" data-side="${side}" data-field="owner">
<option value="">Choose…</option>${def.ownership[side].map(o => `<option value="${esc(o.id)}"${f[side].owner === o.id ? ' selected' : ''}>${esc(o.label)}</option>`).join('')}</select>`;
    function sharedFields(side, f) {
      if (f[side].owner !== 'shared') return '';
      const s = f[side];
      return `<div class="bfm-shared"><div class="bfm-field"><label for="${pid}-${side}-sw-${f.id}">Shared with</label><input id="${pid}-${side}-sw-${f.id}" type="text" data-side="${side}" data-field="shared_with" value="${esc(s.shared_with)}" placeholder="e.g. my partner and our ops lead"></div>
<div class="bfm-field"><label for="${pid}-${side}-pr-${f.id}">Primary accountable person</label><select id="${pid}-${side}-pr-${f.id}" data-side="${side}" data-field="primary">
<option value=""${!s.primary ? ' selected' : ''}>No single primary owner</option><option value="me"${s.primary === 'me' ? ' selected' : ''}>Me</option><option value="other"${s.primary === 'other' ? ' selected' : ''}>Someone else</option></select></div>
${s.primary === 'other' ? `<div class="bfm-field"><label for="${pid}-${side}-pn-${f.id}">Who?</label><input id="${pid}-${side}-pn-${f.id}" type="text" data-side="${side}" data-field="primary_name" value="${esc(s.primary_name)}"></div>` : ''}</div>`;
    }
    function todayRow(f) {
      const na = f.current.owner === 'not_applicable';
      return `<div class="bfm-row${na ? ' is-na' : ''}" data-fn="${esc(f.id)}" role="group" aria-label="${esc(f.name || 'New function')}">
<div class="bfm-cell bfm-cell-name"><label class="bfm-lbl" for="${pid}-name-${f.id}">Business function</label><input id="${pid}-name-${f.id}" type="text" maxlength="${def.limits.name}" data-key="${f.id}.name" data-field="name" value="${esc(f.name)}"></div>
<div class="bfm-cell"><label class="bfm-lbl" for="${pid}-current-${f.id}">Current ownership</label>${ownerSelect('current', f, `${f.id}.current`).replace('<select ', `<select aria-describedby="${pid}-tip" `)}${sharedFields('current', f)}</div>
<div class="bfm-cell">${na || ['me', 'unassigned', ''].includes(f.current.owner) ? '<span class="bfm-none" aria-hidden="true">—</span>' : `<label class="bfm-lbl" for="${pid}-person-${f.id}">Person or role <span class="bfm-muted">(optional)</span></label><input id="${pid}-person-${f.id}" type="text" maxlength="${def.limits.person}" data-side="current" data-field="person" value="${esc(f.current.person)}" placeholder="Name or role (optional)">`}</div>
<div class="bfm-cell bfm-cell-x"><button type="button" class="bfm-icon" data-remove aria-label="Remove ${esc(f.name || 'this function')}" title="Remove">×</button></div></div>`;
    }
    function renderToday() {
      const s = stepDef('today');
      el.innerHTML = frame(`<p class="bfm-instructions">${esc(s.instructions)}</p>
<p class="bfm-tip" id="${pid}-tip"><span aria-hidden="true">ⓘ</span> ${esc(s.ownership_tip)}</p>
<div class="bfm-table bfm-table-today"><div class="bfm-row bfm-row-head" aria-hidden="true"><div>Business function</div><div>Current ownership</div><div>Person or role</div><div></div></div>
<div data-rows>${st.a.functions.map(todayRow).join('')}</div></div>
<button type="button" class="bfm-btn bfm-btn-quiet" data-add>+ Add a function</button>`,
      `<button type="button" class="bfm-btn bfm-btn-secondary" data-go="objective">Back</button><button type="button" class="bfm-btn bfm-btn-primary" data-continue>Design My Next Stage</button>`);
      wireFrame();
      wireRows('current');
      el.querySelector('[data-add]').addEventListener('click', () => {
        const id = `c_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
        st.a.functions.push({ id, name: '', custom: true, current: { owner: '' }, next: { owner: '' }, needs: [], note: '' });
        st.a = E.normalize(def, st.a);
        el.querySelector('[data-rows]').insertAdjacentHTML('beforeend', todayRow(st.a.functions.find(f => f.id === id)));
        wireRows('current');
        el.querySelector(`#${pid}-name-${id}`).focus();
        changed();
      });
      el.querySelector('[data-continue]').addEventListener('click', () => go('next'));
    }

    // One handler set for row inputs on both tables.
    function wireRows(side) {
      el.querySelectorAll('.bfm-row[data-fn]').forEach(row => {
        if (row.dataset.wired) return;
        row.dataset.wired = '1';
        const f = () => st.a.functions.find(x => x.id === row.dataset.fn);
        row.addEventListener('input', e => {
          const t = e.target; const fn = f(); if (!fn) return;
          if (t.dataset.field === 'name') fn.name = t.value;
          else if (t.dataset.field === 'note') fn.note = t.value;
          else if (t.tagName === 'INPUT' && t.type === 'text' && t.dataset.side) fn[t.dataset.side][t.dataset.field] = t.value;
          else return;
          if (t.dataset.field === 'name') row.setAttribute('aria-label', t.value || 'New function');
          changed({ wait: 700 });
        });
        row.addEventListener('change', e => {
          const t = e.target; const fn = f(); if (!fn) return;
          if (t.tagName === 'SELECT') {
            fn[t.dataset.side][t.dataset.field] = t.value;
            changed();
            redrawRow(row, side, t.id);
          } else if (t.type === 'checkbox' && t.dataset.need) {
            let needs = fn.needs.filter(n => n !== t.dataset.need);
            if (t.checked) needs = t.dataset.need === 'no_change' ? ['no_change'] : needs.filter(n => n !== 'no_change').concat(t.dataset.need);
            fn.needs = needs;
            changed();
            redrawRow(row, side, t.id);
          }
        });
        const rm = row.querySelector('[data-remove]');
        if (rm) rm.addEventListener('click', () => {
          const fn = f();
          if (fn && fn.name && !root.confirm(`Remove ${fn.name} from your map?`)) return;
          const next = row.nextElementSibling || row.previousElementSibling;
          st.a.functions = st.a.functions.filter(x => x.id !== row.dataset.fn);
          if (st.a.commitment.function_id === row.dataset.fn) st.a.commitment.function_id = '';
          row.remove();
          changed();
          const target = next && next.querySelector('input,select,button');
          (target || el.querySelector('[data-add]')).focus();
        });
      });
    }
    function redrawRow(row, side, focusId) {
      const fn = st.a.functions.find(x => x.id === row.dataset.fn);
      st.a = E.normalize(def, st.a);
      const fresh = st.a.functions.find(x => x.id === row.dataset.fn) || fn;
      const holder = document.createElement('div');
      holder.innerHTML = side === 'current' ? todayRow(fresh) : nextRow(fresh);
      const open = row.querySelector('details[open]') ? [...row.querySelectorAll('details')].map(d => d.open) : null;
      row.replaceWith(holder.firstElementChild);
      const newRow = el.querySelector(`.bfm-row[data-fn="${fresh.id}"]`);
      if (open) newRow.querySelectorAll('details').forEach((d, i) => { if (open[i]) d.open = true; });
      wireRows(side);
      const c = focusId && document.getElementById(focusId);
      if (c) c.focus();
    }

    // ------------------------------------------------------------ step 3
    function needsPicker(f) {
      const chosen = f.needs.map(n => (def.needs.find(x => x.id === n) || {}).label).filter(Boolean);
      return `<details class="bfm-needs"><summary>${chosen.length ? esc(chosen.join(', ')) : 'Choose what’s needed'}</summary>
<fieldset><legend class="bfm-sr">What’s needed for ${esc(f.name)}</legend>${def.needs.map(n => `<label class="bfm-check"><input type="checkbox" id="${pid}-need-${f.id}-${n.id}" data-need="${esc(n.id)}"${f.needs.includes(n.id) ? ' checked' : ''}><span>${esc(n.label)}</span></label>`).join('')}</fieldset></details>`;
    }
    function nextRow(f) {
      const naNow = f.current.owner === 'not_applicable';
      const ch = f.current.owner !== f.next.owner || (f.current.person || '').toLowerCase() !== (f.next.person || '').toLowerCase();
      const cur = `${label('current', f.current.owner) || '—'}${f.current.person ? ` · ${f.current.person}` : ''}`;
      return `<div class="bfm-row${ch ? ' is-changed' : ''}${naNow ? ' is-na' : ''}" data-fn="${esc(f.id)}" role="group" aria-label="${esc(f.name)}">
<div class="bfm-cell bfm-cell-name"><span class="bfm-lbl">Business function</span><strong>${esc(f.name)}</strong>${ch ? ' <span class="bfm-badge">Changing</span>' : ''}</div>
<div class="bfm-cell"><span class="bfm-lbl">Current owner</span><span class="bfm-current">${esc(cur)}</span></div>
<div class="bfm-cell"><label class="bfm-lbl" for="${pid}-next-${f.id}">Next-stage owner</label>${ownerSelect('next', f, `${f.id}.next`)}
${['me', 'not_applicable', 'unassigned', ''].includes(f.next.owner) ? '' : `<label class="bfm-sr" for="${pid}-nperson-${f.id}">Next-stage person or role for ${esc(f.name)} (optional)</label><input id="${pid}-nperson-${f.id}" class="bfm-gap" type="text" maxlength="${def.limits.person}" data-side="next" data-field="person" value="${esc(f.next.person)}" placeholder="Person or role (optional)">`}${sharedFields('next', f)}</div>
<div class="bfm-cell"><span class="bfm-lbl">What’s needed</span>${needsPicker(f)}
<details class="bfm-note"${f.note ? ' open' : ''}><summary>${f.note ? 'Note' : 'Add a note'}</summary><label class="bfm-sr" for="${pid}-note-${f.id}">Note about ${esc(f.name)}</label><textarea id="${pid}-note-${f.id}" data-field="note" maxlength="${def.limits.note}" rows="2">${esc(f.note)}</textarea></details></div></div>`;
    }
    function readinessHtml() {
      const r = E.readiness(def, st.a, related);
      if (!r.points.length && !r.considerations.length) return '';
      const src = x => x ? ` <a class="bfm-src" href="${esc(x.url)}" target="_blank" rel="noopener">Source: ${esc(x.name)}<span class="bfm-sr"> (opens in a new tab)</span></a>` : '';
      return `<section class="bfm-ready" aria-labelledby="${pid}-ready"><h3 id="${pid}-ready">${esc(r.heading)}</h3><p class="bfm-muted">${esc(r.intro)}</p>
<div class="bfm-ready-points">${r.points.map(p => `<div class="bfm-point"><p class="bfm-point-t">${esc(p.title)}</p><p>${esc(p.text)}${src(p.source)}</p></div>`).join('')}</div>
${r.considerations.length ? `<h4>Consider this for your next stage</h4><ul class="bfm-cons">${r.considerations.map(c => {
        const labels = c.needs.map(n => (def.needs.find(x => x.id === n) || {}).label).filter(Boolean);
        return `<li><div><strong>${esc(c.name)}:</strong> ${esc(c.text)} <span class="bfm-muted">Suggested: ${esc(labels.join(', '))}.</span></div><button type="button" class="bfm-btn bfm-btn-quiet" data-use="${esc(c.function_id)}" data-needs="${esc(c.needs.join(','))}">Use this<span class="bfm-sr"> for ${esc(c.name)}</span></button></li>`;
      }).join('')}</ul>` : ''}</section>`;
    }
    function renderNext() {
      const s = stepDef('next');
      el.innerHTML = frame(`${readinessHtml()}<p class="bfm-instructions">${esc(s.instructions)}</p>
<div class="bfm-table bfm-table-next"><div class="bfm-row bfm-row-head" aria-hidden="true"><div>Business function</div><div>Current owner</div><div>Next-stage owner</div><div>What’s needed</div></div>
<div data-rows>${st.a.functions.map(nextRow).join('')}</div></div>`,
      `<button type="button" class="bfm-btn bfm-btn-secondary" data-go="today">Back to Map Today</button><button type="button" class="bfm-btn bfm-btn-primary" data-continue>Create My Business Function Map</button>`);
      wireFrame();
      wireRows('next');
      // "Use this": add the suggested What's needed to that function and take them to it.
      el.querySelectorAll('[data-use]').forEach(b => b.addEventListener('click', () => {
        const fn = st.a.functions.find(f => f.id === b.dataset.use);
        if (!fn) return;
        const add = b.dataset.needs.split(',').filter(Boolean);
        fn.needs = [...new Set(fn.needs.filter(n => n !== 'no_change').concat(add))];
        changed();
        const row = el.querySelector(`.bfm-row[data-fn="${fn.id}"]`);
        redrawRow(row, 'next');
        const fresh = el.querySelector(`.bfm-row[data-fn="${fn.id}"]`);
        const d = fresh.querySelector('.bfm-needs'); if (d) d.open = true;
        fresh.scrollIntoView({ block: 'center', behavior: reduceMotion() ? 'auto' : 'smooth' });
        const sel = fresh.querySelector('select'); if (sel) sel.focus({ preventScroll: true });
        b.textContent = 'Added'; b.disabled = true;
      }));
      el.querySelector('[data-continue]').addEventListener('click', () => {
        const v = E.validateStep(def, st.a, 'next');
        if (!v.complete) { showMissing(v.missing); return; }
        go('create');
      });
    }

    // ------------------------------------------------------------ step 4
    // The visual map: owner cards fill with their functions, then the functions
    // move to their next-stage owners. Today / Next stage replays the shift.
    function boardHtml(side, { stagger = false } = {}) {
      const groups = E.mapGroups(def, st.a, side);
      let i = 0;
      return groups.map(g => `<section class="bfm-group bfm-group-${esc(g.type)}" data-group="${esc(g.key)}" aria-label="${esc(g.label)}${g.sub ? `, ${esc(g.sub)}` : ''}: ${g.functions.length} function${g.functions.length === 1 ? '' : 's'}">
<header><span class="bfm-avatar" aria-hidden="true">${esc(g.type === 'unassigned' ? '?' : g.type === 'future_hire' ? '+' : g.label.charAt(0).toUpperCase())}</span><div><p class="bfm-group-name">${esc(g.label)}</p><p class="bfm-group-sub">${esc([g.sub, `${g.functions.length} function${g.functions.length === 1 ? '' : 's'}`].filter(Boolean).join(' · '))}</p></div></header>
<ul class="bfm-chips">${g.functions.map(f => `<li class="bfm-chip bfm-kind-${esc(f.kind)}${f.moved ? ' is-moved' : ''}${f.next_move ? ' is-next' : ''}" data-chip="${esc(f.id)}" style="--i:${stagger ? i++ : 0}">${esc(f.name)}${f.shared ? `<small> with ${esc(f.shared)}</small>` : ''}${f.moved ? '<span class="bfm-sr"> (new owner)</span>' : ''}${f.next_move ? '<span class="bfm-tag">Next move</span>' : ''}</li>`).join('')}</ul></section>`).join('');
    }
    // FLIP: remember where each function was, redraw, then glide it to its new card.
    function shiftBoard(board, side) {
      const before = new Map([...board.querySelectorAll('[data-chip]')].map(c => [c.dataset.chip, c.getBoundingClientRect()]));
      board.innerHTML = boardHtml(side);
      if (reduceMotion()) return;
      board.querySelectorAll('[data-chip]').forEach(c => {
        const b = before.get(c.dataset.chip);
        if (!b) { c.classList.add('is-arriving'); return; }
        const a = c.getBoundingClientRect();
        const dx = b.left - a.left, dy = b.top - a.top;
        if (!dx && !dy) return;
        c.style.transition = 'none';
        c.style.transform = `translate(${dx}px, ${dy}px)`;
        c.getBoundingClientRect();
        c.style.transition = '';
        c.classList.add('is-gliding');
        requestAnimationFrame(() => { c.style.transform = ''; });
      });
      board.querySelectorAll('.bfm-group').forEach(g => { if (![...g.querySelectorAll('[data-chip]')].some(c => before.has(c.dataset.chip))) g.classList.add('is-arriving'); });
    }
    function mapToolbar(side) {
      return `<div class="bfm-maptools" role="group" aria-label="Show your map"><button type="button" data-side="current" aria-pressed="${side === 'current'}">Today</button><button type="button" data-side="next" aria-pressed="${side === 'next'}">Next stage</button>
<button type="button" class="bfm-link" data-replay>Replay the shift</button><button type="button" class="bfm-link" data-download>Download my map</button></div>`;
    }
    function wireMap(scope, startSide, auto) {
      const board = scope.querySelector('[data-board]');
      const cap = scope.querySelector('[data-caption]');
      const moved = st.a.functions.filter(f => f.next.owner && f.current.owner && (f.current.owner !== f.next.owner || f.current.person.toLowerCase() !== f.next.person.toLowerCase())).length;
      let side = startSide;
      const set = (s2, animate) => {
        side = s2;
        scope.querySelectorAll('[data-side]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.side === side)));
        if (animate) shiftBoard(board, side); else board.innerHTML = boardHtml(side);
        cap.textContent = side === 'current' ? 'Today: who owns each function now.' : moved ? `Next stage: ${moved} function${moved === 1 ? '' : 's'} change${moved === 1 ? 's' : ''} owner.` : 'Next stage: the same owners as today.';
      };
      scope.querySelectorAll('[data-side]').forEach(b => b.addEventListener('click', () => { if (b.dataset.side !== side) set(b.dataset.side, true); }));
      scope.querySelector('[data-replay]').addEventListener('click', () => { set('current', false); setTimeout(() => set('next', true), reduceMotion() ? 0 : 600); });
      scope.querySelector('[data-download]').addEventListener('click', () => downloadMap(side));
      set(side, false);
      if (auto && moved && side === 'current') setTimeout(() => { if (!destroyed && board.isConnected) set('next', true); }, reduceMotion() ? 0 : 1500 + Math.min(20, st.a.functions.length) * 70);
    }
    // A picture of the map they can keep: drawn as SVG, saved as PNG.
    function downloadMap(side) {
      const groups = E.mapGroups(def, st.a, side);
      const W = 1200, pad = 40, cols = 3, gap = 20, cw = (W - pad * 2 - gap * (cols - 1)) / cols, chipH = 34;
      const x = s2 => String(s2).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
      let y = 150, row = [], out = '', maxH = 0;
      const flush = () => { y += maxH + gap; row = []; maxH = 0; };
      groups.forEach((g, gi) => {
        const col = gi % cols; if (col === 0 && gi) flush();
        const h = 70 + g.functions.length * (chipH + 8) + 10; maxH = Math.max(maxH, h);
        const gx = pad + col * (cw + gap);
        out += `<rect x="${gx}" y="${y}" width="${cw}" height="${h}" rx="10" fill="#FFFEFB" stroke="${g.type === 'unassigned' ? '#A23838' : '#E8E0D4'}" ${g.type === 'future_hire' || g.type === 'unassigned' ? 'stroke-dasharray="6 5"' : ''}/>`;
        out += `<text x="${gx + 18}" y="${y + 32}" font-family="Georgia, serif" font-size="22" fill="#0E2B3A">${x(g.label)}</text><text x="${gx + 18}" y="${y + 54}" font-family="Helvetica, Arial, sans-serif" font-size="13" fill="#5A6872">${x([g.sub, `${g.functions.length} function${g.functions.length === 1 ? '' : 's'}`].filter(Boolean).join(' · '))}</text>`;
        g.functions.forEach((f, fi) => {
          const cy = y + 68 + fi * (chipH + 8);
          out += `<rect x="${gx + 16}" y="${cy}" width="${cw - 32}" height="${chipH}" rx="17" fill="${f.next_move ? '#FBF1DD' : f.moved ? '#E5F2F4' : '#F9F7F4'}" stroke="${f.next_move ? '#D9A13B' : f.moved ? '#007B8F' : '#E8E0D4'}"/><text x="${gx + 32}" y="${cy + 22}" font-family="Helvetica, Arial, sans-serif" font-size="14" fill="#24323B">${x(f.name)}${f.next_move ? ' ★ Next move' : ''}</text>`;
        });
      });
      const H = y + maxH + pad + 40;
      const goals = (st.a.objective.ids || []).map(id => id === 'other' ? st.a.objective.other : (def.objectives.find(o => o.id === id) || {}).label).filter(Boolean).join(' · ');
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="100%" height="100%" fill="#F9F7F4"/>
<text x="${pad}" y="70" font-family="Georgia, serif" font-size="40" fill="#0E2B3A">Business Function Map</text>
<text x="${pad}" y="104" font-family="Helvetica, Arial, sans-serif" font-size="16" fill="#00606F">${x(side === 'next' ? 'Next stage' : 'Today')}${goals ? ` · Designing for: ${x(goals)}` : ''}</text>${out}
${st.a.commitment.statement ? `<text x="${pad}" y="${H - 30}" font-family="Georgia, serif" font-style="italic" font-size="18" fill="#0E2B3A">${x(st.a.commitment.statement.slice(0, 130))}</text>` : ''}</svg>`;
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas'); c.width = W * 2; c.height = H * 2;
        const ctx = c.getContext('2d'); ctx.scale(2, 2); ctx.drawImage(img, 0, 0);
        c.toBlob(blob => {
          if (!blob) return;
          const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `business-function-map-${side === 'next' ? 'next-stage' : 'today'}.png`;
          document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        });
      };
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    }

    function renderCreate() {
      const s = stepDef('create');
      const m = E.metrics(def, st.a);
      const an = E.analysis(def, st.a, opts.context, related).sections;
      const stat = (n, l) => `<div class="bfm-stat"><p class="bfm-stat-n">${n}</p><p class="bfm-stat-l">${esc(l)}</p></div>`;
      const bar = (p, l) => `<div class="bfm-meter"><div class="bfm-meter-top"><span>${esc(l)}</span><strong>${p}%</strong></div><div class="bfm-meter-track" role="img" aria-label="${esc(l)}: ${p}%"><span style="width:${p}%"></span></div></div>`;
      const rows = st.a.functions.filter(f => f.current.owner !== 'not_applicable' || (f.next.owner && f.next.owner !== 'not_applicable')).map(f => {
        const ch = f.current.owner !== f.next.owner || (f.current.person || '').toLowerCase() !== (f.next.person || '').toLowerCase();
        const cell = side => { const o = f[side].owner; const t = `${label(side, o)}${f[side].person ? ` · ${f[side].person}` : ''}`; return o === 'unassigned' ? `<span class="bfm-flag">Unassigned</span>` : esc(t); };
        return `<tr class="${ch ? 'is-changed' : ''}"><th scope="row">${esc(f.name)}</th><td>${cell('current')}</td><td>${cell('next')}${ch ? ' <span class="bfm-badge">Changing</span>' : ''}</td></tr>`;
      }).join('');
      const list = items => items.length ? items.map(t => `<p>${esc(t)}</p>`).join('') : '';
      const first = !st.seenMap;
      st.seenMap = true;
      el.innerHTML = frame(`<div class="bfm-map">${mapToolbar('current')}<p class="bfm-caption" data-caption aria-live="polite"></p>
<div class="bfm-board${first ? ' is-building' : ''}" data-board></div></div>
<div class="bfm-meters">${bar(m.owner_now_pct, 'Functions you own today')}${bar(m.owner_next_pct, 'Functions you plan to own next')}</div>
<div class="bfm-stats">${stat(m.total, 'Applicable functions')}${stat(`${m.unassigned_now}${m.unassigned_next !== m.unassigned_now ? ` → ${m.unassigned_next}` : ''}`, 'Unassigned (today → next)')}${stat(`${m.shared_now}${m.shared_next !== m.shared_now ? ` → ${m.shared_next}` : ''}`, 'Shared ownership')}${stat(m.changes, 'Functions changing')}${stat(m.future_hires, 'Needing a future hire')}${stat(m.more_support, 'Needing more support')}</div>
<p class="bfm-note-text">${esc(s.note)}</p>
<details class="bfm-tablewrap"><summary>See it as a table</summary><div class="bfm-compare-wrap"><table class="bfm-compare"><caption class="bfm-sr">Today and next-stage owners</caption><thead><tr><th scope="col">Business function</th><th scope="col">Today</th><th scope="col">Next stage</th></tr></thead><tbody>${rows}</tbody></table></div></details>
<section class="bfm-intel" aria-labelledby="${pid}-intel"><h3 id="${pid}-intel" class="bfm-sr">Operational analysis</h3>
${an.reveals.length ? `<h3>What Your Structure Reveals</h3>${list(an.reveals)}` : ''}
${an.creating.length ? `<h3>What This Could Be Creating</h3>${list(an.creating)}` : ''}
${an.requires.length ? `<h3>What Your Next Stage Requires</h3>${list(an.requires)}` : ''}
${an.focus.length ? `<h3>Your Recommended Focus</h3><ol class="bfm-focus">${an.focus.map(f => `<li>${esc(f.text)}</li>`).join('')}</ol>` : ''}
${an.strengths.length ? `<h3>Your Strengths</h3>${list(an.strengths)}` : ''}
${related && Array.isArray(related.audit_gaps) ? '<p class="bfm-muted bfm-small">This analysis also uses your Day 1 Operations Audit.</p>' : ''}</section>`,
      `<button type="button" class="bfm-btn bfm-btn-secondary" data-go="next">Back to Design Next</button><button type="button" class="bfm-btn bfm-btn-primary" data-go="commit">Pick My Next Move</button>`);
      wireFrame();
      wireMap(el, 'current', true);
    }

    // ------------------------------------------------------------ step 5
    function renderCommit() {
      const s = stepDef('commit');
      const c = st.a.commitment;
      const fns = st.a.functions.filter(f => f.current.owner && f.current.owner !== 'not_applicable');
      const focus = E.analysis(def, st.a, opts.context, related).sections.focus;
      const savedMap = st.saved ? `<section class="bfm-final" aria-labelledby="${pid}-final"><h3 id="${pid}-final">Your Business Function Map</h3>
<div class="bfm-map">${mapToolbar('next')}<p class="bfm-caption" data-caption aria-live="polite"></p><div class="bfm-board" data-board></div></div>
${c.statement ? `<blockquote class="bfm-commitment">${esc(c.statement)}</blockquote>` : ''}${opts.next ? nextHtml(opts.next) : ''}</section><h3 class="bfm-edit-h">Update your next move</h3>` : '';
      el.innerHTML = frame(`${savedMap}<p class="bfm-q">${esc(s.question)}</p>
${focus.length ? `<p class="bfm-muted">Your recommended focus: ${esc(focus[0].text)}</p>` : ''}
<div class="bfm-field"><label for="${pid}-cf">Which business function will you address first?</label><select id="${pid}-cf" data-key="commit_function"><option value="">Choose a function…</option>${fns.map(f => `<option value="${esc(f.id)}"${c.function_id === f.id ? ' selected' : ''}>${esc(f.name)}</option>`).join('')}</select></div>
<div class="bfm-field"><label for="${pid}-cm">My next move is to…</label><textarea id="${pid}-cm" data-key="commit_move" rows="2" maxlength="${def.limits.text}">${esc(c.move)}</textarea></div>
<div class="bfm-field"><label for="${pid}-cs">So that…</label><textarea id="${pid}-cs" data-key="commit_so_that" rows="2" maxlength="${def.limits.text}">${esc(c.so_that)}</textarea></div>
<div class="bfm-field"><label for="${pid}-st">Your commitment</label><textarea id="${pid}-st" rows="3" maxlength="${def.limits.statement}" class="bfm-statement">${esc(c.statement)}</textarea>
<p class="bfm-help">Written from your answers above. Edit it to sound like you.${c.statement_edited ? ' <button type="button" class="bfm-link" data-regen>Rewrite from my answers</button>' : ''}</p></div>
`,
      `<button type="button" class="bfm-btn bfm-btn-secondary" data-go="create">Back to Your Map</button><button type="button" class="bfm-btn bfm-btn-primary" data-submit>Save My Business Function Map</button>`);
      wireFrame();
      if (st.saved) wireMap(el.querySelector('.bfm-final'), 'next', false);
      const stmt = el.querySelector(`#${pid}-st`);
      const regen = () => { if (!st.a.commitment.statement_edited) { st.a.commitment.statement = E.statementFor(st.a.commitment); stmt.value = st.a.commitment.statement; } };
      el.querySelector(`#${pid}-cf`).addEventListener('change', e => { st.a.commitment.function_id = e.target.value; changed(); });
      el.querySelector(`#${pid}-cm`).addEventListener('input', e => { st.a.commitment.move = e.target.value; regen(); changed({ wait: 700 }); });
      el.querySelector(`#${pid}-cs`).addEventListener('input', e => { st.a.commitment.so_that = e.target.value; regen(); changed({ wait: 700 }); });
      stmt.addEventListener('input', () => { st.a.commitment.statement = stmt.value; st.a.commitment.statement_edited = true; changed({ wait: 700 }); });
      const rg = el.querySelector('[data-regen]');
      if (rg) rg.addEventListener('click', () => { st.a.commitment.statement_edited = false; regen(); changed(); renderCommit(); });
      el.querySelector('[data-submit]').addEventListener('click', submit);
    }
    function nextHtml(n) {
      return `<section class="bfm-next"><h3>${esc(n.heading || 'What’s next')}</h3>${n.body ? `<p>${esc(n.body)}</p>` : ''}
${(n.actions || []).map((a, i) => `<a class="bfm-btn ${i ? 'bfm-btn-secondary' : 'bfm-btn-primary'}" href="${esc(a.href)}">${esc(a.label)}</a>`).join(' ')}</section>`;
    }

    async function submit() {
      const v = E.validateSubmit(def, st.a);
      if (!v.complete) {
        const first = v.missing[0];
        const target = first.step === 'commit' ? 'commit' : first.step;
        if (st.step !== target) { st.step = target; render(); }
        showMissing(v.missing.filter(m => m.step === target));
        return;
      }
      const btn = el.querySelector('[data-submit]');
      const err = el.querySelector('[data-error]');
      btn.disabled = true; btn.textContent = 'Saving…'; err.hidden = true;
      await settle();
      try {
        if (!st.readOnly) st.server = await opts.adapter.submit(clone(st.a));
      } catch (e) {
        if (!isReadOnlyError(e)) {
          btn.disabled = false; btn.textContent = 'Save My Business Function Map';
          err.hidden = false;
          err.innerHTML = `${esc((e && e.message) || 'That didn’t save.')} Your map is still here. <button type="button" class="bfm-link" data-again>Try again</button>`;
          err.querySelector('[data-again]').addEventListener('click', submit);
          return;
        }
        st.readOnly = true;
      }
      st.saved = true;
      render();
      focusTitle();
      if (opts.onComplete) try { opts.onComplete({ answers: clone(st.a), server: st.server }); } catch { /* host error */ }
    }

    function render() {
      if (destroyed) return;
      ({ objective: renderObjective, today: renderToday, next: renderNext, create: renderCreate, commit: renderCommit }[st.step])();
    }

    (async () => {
      try {
        const s = await opts.adapter.load();
        if (destroyed) return;
        st.server = s;
        st.a = E.normalize(def, s && s.answers && Object.keys(s.answers).length ? s.answers : {});
        st.saved = !!(s && s.submitted_at);
        // Resume where they left off.
        if (st.saved) { st.step = 'create'; st.seenMap = true; }
        else if (E.validateStep(def, st.a, 'next').complete && st.a.next_initialized) st.step = 'commit';
        else if (st.a.next_initialized) st.step = 'next';
        else if (E.validateStep(def, st.a, 'objective').complete) st.step = 'today';
        render();
      } catch (e) {
        if (isReadOnlyError(e)) { st.readOnly = true; render(); return; }
        el.innerHTML = `<div class="bfm-error" role="alert"><p>${esc((e && e.message) || 'The Business Function Map couldn’t load.')}</p></div>`;
      }
    })();

    function destroy() { destroyed = true; clearTimeout(save.timer); clearTimeout(save.debounce); }
    return { destroy, getAnswers: () => clone(st.a), flush: settle };
  }

  // ------------------------------------------------------------ read-only view
  function mountReadOnly(el, { definition: def, response, context, related, engine: eng } = {}) {
    const E = eng || engine();
    const resp = response || {};
    const a = E.normalize(def, resp.answers);
    const m = (resp.results && resp.results.metrics) || E.metrics(def, a);
    const an = (resp.results && resp.results.analysis) || E.analysis(def, a, context, related).sections;
    const lab = (side, id) => (def.ownership[side].find(o => o.id === id) || {}).label || 'Not answered';
    const who = (f, side) => {
      const s = f[side];
      let t = lab(side, s.owner) + (s.person ? ` · ${s.person}` : '');
      if (s.owner === 'shared') t += `${s.shared_with ? ` (with ${s.shared_with})` : ''}${s.primary === 'me' ? ', primary: me' : s.primary === 'other' ? `, primary: ${s.primary_name || 'someone else'}` : ', no primary owner'}`;
      return t;
    };
    const objLabels = a.objective.ids.map(id => id === 'other' ? `Other: ${a.objective.other}` : (def.objectives.find(o => o.id === id) || {}).label).filter(Boolean);
    const status = { not_started: 'Not started', in_progress: 'In progress', completed: 'Completed' }[resp.status] || resp.status || '';
    const list = (h, items) => items && items.length ? `<p><strong>${h}</strong></p><ul>${items.map(t => `<li>${esc(typeof t === 'string' ? t : t.text)}</li>`).join('')}</ul>` : '';
    el.classList.add('bfm', 'bfm-readonly');
    el.innerHTML = `<p>${esc(def.title)} · version ${esc(resp.tool_version || def.version)} · <strong>${esc(status)}</strong>${resp.submitted_at ? ` · first saved ${esc(new Date(resp.submitted_at).toLocaleDateString())}` : ''}</p>
<p><strong>Designing for:</strong> ${esc(objLabels.join(' · ') || 'Not answered')}</p>
<table class="bfm-ro-table"><thead><tr><th scope="col">Function</th><th scope="col">Today</th><th scope="col">Next stage</th><th scope="col">What’s needed</th></tr></thead><tbody>
${a.functions.map(f => `<tr><th scope="row">${esc(f.name)}${f.custom ? ' <span class="bfm-muted">(custom)</span>' : ''}</th><td>${esc(who(f, 'current'))}</td><td>${esc(f.next.owner ? who(f, 'next') : '—')}</td><td>${esc(f.needs.map(n => (def.needs.find(x => x.id === n) || {}).label).join(', ') || '—')}${f.note ? `<br><span class="bfm-muted">${esc(f.note)}</span>` : ''}</td></tr>`).join('')}</tbody></table>
<p><strong>Ownership distribution:</strong> owns ${m.owner_now_pct}% today → ${m.owner_next_pct}% next · ${m.unassigned_now} unassigned · ${m.shared_now} shared · ${m.changes} changing · ${m.future_hires} future hires</p>
${list('What their structure reveals', an.reveals)}${list('What their next stage requires', an.requires)}${list('Recommended focus', an.focus)}
<p><strong>Next move:</strong> ${esc(a.commitment.statement || 'Not saved yet')}</p>`;
  }

  T.tools['business-function-map'] = { id: 'business-function-map', schema_version: 1, mount, mountReadOnly };
})(typeof self !== 'undefined' ? self : this);
