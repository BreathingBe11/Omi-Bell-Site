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

    // "Build an AI prompt" for the next move: the member's map so far, then the question.
    const AI = T.aiPrompt || null;
    const detachAi = AI ? AI.attach(el, key => {
      if (key !== 'commit') return null;
      const c = st.a.commitment;
      const who = (side, f) => `${label(side, f[side].owner) || 'not set'}${f[side].person ? ` (${f[side].person})` : ''}`;
      const fns = st.a.functions.filter(f => f.current.owner && f.current.owner !== 'not_applicable');
      const chosen = fns.find(f => f.id === c.function_id);
      let focus = []; try { focus = E.analysis(def, st.a, opts.context, related).sections.focus.map(f => f.text); } catch { /* analysis is optional context */ }
      return { title: 'My next move', prompt: AI.compose({ tool: 'Business Function Map', task: 'choosing my next move',
        business: related && related.business_name,
        context: [['My business functions (who owns each today → next stage)', fns.map(f => `${f.name}: ${who('current', f)} → ${who('next', f)}`).join('\n')],
          ['Recommended focus', focus.join('\n')], ['Function I’ll address first', chosen && chosen.name], ['My next move is to… (my draft)', c.move], ['So that… (my draft)', c.so_that]],
        ask: 'Help me choose one realistic next move for the business function I should address first, and say what it will make possible for my business.',
        format: 'Answer with “Function:”, “My next move is to…” (one small, doable action) and “So that…” (the result it creates). If my map suggests a different function would matter more, say so in one sentence.' }) };
    }) : () => {};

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
    // ---- Mind map: "Your business" in the middle, owners branch off as circles,
    // their functions sit at the ends of the branches. On phones it becomes a vertical tree.
    const PILL_H = 34, PILL_GAP = 8;
    function layoutMind(groups, W) {
      const wide = W >= 720;
      const hubR = g => (wide ? 28 : 22) + Math.min(g.functions.length, 8) * (wide ? 3 : 2);
      const blockH = g => Math.max(hubR(g) * 2 + 30, g.functions.length * PILL_H + (g.functions.length - 1) * PILL_GAP) + 26;
      const hubs = [], pills = [], lines = [];
      if (wide) {
        const sides = { left: [], right: [] }, tot = { left: 0, right: 0 };
        groups.forEach((g, i) => { const sd = i === 0 ? 'left' : tot.left <= tot.right ? 'left' : 'right'; sides[sd].push(g); tot[sd] += blockH(g); });
        const H = Math.max(tot.left, tot.right, 380) + 40;
        const cx = W / 2, cy = H / 2, off = Math.min(270, W * 0.23);
        for (const sd of ['left', 'right']) {
          let y = (H - tot[sd]) / 2;
          for (const g of sides[sd]) {
            const r = hubR(g), bh = blockH(g), hy = y + bh / 2, hx = sd === 'left' ? cx - off : cx + off;
            hubs.push({ g, x: hx, y: hy, r, side: sd });
            lines.push({ x1: cx, y1: cy, x2: hx, y2: hy, w: 2 });
            const n = g.functions.length, top = hy - (n * PILL_H + (n - 1) * PILL_GAP) / 2 + PILL_H / 2;
            const ax = sd === 'left' ? hx - r - 26 : hx + r + 26;
            const max = sd === 'left' ? ax - 12 : W - ax - 12;
            g.functions.forEach((f, i) => { const py = top + i * (PILL_H + PILL_GAP); pills.push({ f, x: ax, y: py, align: sd, max }); lines.push({ x1: hx, y1: hy, x2: ax, y2: py, w: 1 }); });
            y += bh;
          }
        }
        return { W, H, wide, center: { x: cx, y: cy, r: 58 }, hubs, pills, lines };
      }
      const cx = 46, cr = 38;
      let y = cr * 2 + 34;
      for (const g of groups) {
        const r = hubR(g), bh = blockH(g), hy = y + bh / 2;
        hubs.push({ g, x: cx, y: hy, r, side: 'right' });
        const n = g.functions.length, top = hy - (n * PILL_H + (n - 1) * PILL_GAP) / 2 + PILL_H / 2;
        const ax = cx + r + 18;
        g.functions.forEach((f, i) => { const py = top + i * (PILL_H + PILL_GAP); pills.push({ f, x: ax, y: py, align: 'right', max: W - ax - 4 }); lines.push({ x1: cx, y1: hy, x2: ax, y2: py, w: 1 }); });
        y += bh;
      }
      const H = y + 10;
      if (hubs.length) lines.unshift({ x1: cx, y1: cr + 18, x2: cx, y2: hubs[hubs.length - 1].y, w: 2, straight: true });
      return { W, H, wide, center: { x: cx, y: cr + 16, r: cr }, hubs, pills, lines };
    }
    const curve = l => l.straight ? `M${l.x1},${l.y1} L${l.x2},${l.y2}` : `M${l.x1},${l.y1} C${(l.x1 + l.x2) / 2},${l.y1} ${(l.x1 + l.x2) / 2},${l.y2} ${l.x2},${l.y2}`;
    const pillTransform = p => `translate(${p.x}px, ${p.y}px) translate(${p.align === 'left' ? '-100%' : '0'}, -50%)`;
    const hubInitial = g => g.type === 'unassigned' ? '?' : g.type === 'future_hire' ? '+' : g.label.charAt(0).toUpperCase();
    function drawMind(stage, side, { animate = false, build = false } = {}) {
      const W = Math.max(280, stage.clientWidth);
      const L = layoutMind(E.mapGroups(def, st.a, side), W);
      stage.style.height = `${L.H}px`;
      const svg = stage.querySelector('svg');
      svg.setAttribute('viewBox', `0 0 ${W} ${L.H}`);
      svg.innerHTML = L.lines.map(l => `<path d="${curve(l)}" class="bfm-line bfm-line-${l.w}"/>`).join('');
      if (animate && !reduceMotion()) { svg.classList.remove('is-in'); void svg.getBoundingClientRect(); svg.classList.add('is-in'); }
      const c = stage.querySelector('.bfm-hub-center');
      c.style.transform = `translate(${L.center.x - L.center.r}px, ${L.center.y - L.center.r}px)`;
      c.style.width = c.style.height = `${L.center.r * 2}px`;
      // Owners: keep existing circles (they glide), add new ones, fade out the rest.
      const seenHubs = new Set();
      for (const h of L.hubs) {
        seenHubs.add(h.g.key);
        let node = stage.querySelector(`[data-hub="${CSS.escape(h.g.key)}"]`);
        const fresh = !node;
        if (fresh) { node = document.createElement('div'); node.dataset.hub = h.g.key; stage.appendChild(node); }
        node.className = `bfm-hub bfm-hub-${h.g.type}${fresh && (animate || build) && !reduceMotion() ? ' is-arriving' : ''}`;
        node.innerHTML = `<span class="bfm-hub-dot" style="width:${h.r * 2}px;height:${h.r * 2}px">${esc(hubInitial(h.g))}</span><span class="bfm-hub-label ${L.wide ? '' : 'is-narrow'}">${esc(h.g.label)}<small>${esc([h.g.sub, `${h.g.functions.length}`].filter(Boolean).join(' · '))}</small></span>`;
        node.style.transform = `translate(${h.x - h.r}px, ${h.y - h.r}px)`;
      }
      stage.querySelectorAll('[data-hub]').forEach(n => { if (!seenHubs.has(n.dataset.hub)) { n.classList.add('is-leaving'); setTimeout(() => n.remove(), reduceMotion() ? 0 : 500); } });
      // Functions: each bubble moves to its owner's branch.
      L.pills.forEach((p, i) => {
        let node = stage.querySelector(`[data-pill="${CSS.escape(p.f.id)}"]`);
        if (!node) { node = document.createElement('div'); node.dataset.pill = p.f.id; stage.appendChild(node); }
        node.className = `bfm-pill bfm-kind-${p.f.kind}${p.f.moved ? ' is-moved' : ''}${p.f.next_move ? ' is-next' : ''}`;
        node.style.maxWidth = `${Math.max(120, p.max)}px`;
        node.innerHTML = `${esc(p.f.name)}${p.f.next_move ? '<span class="bfm-tag">Next move</span>' : ''}`;
        node.title = p.f.name;
        if (build && !reduceMotion()) {
          node.style.transition = 'none';
          node.style.opacity = '0';
          node.style.transform = `translate(${L.center.x}px, ${L.center.y}px) translate(-50%, -50%) scale(.4)`;
          node.getBoundingClientRect();
          node.style.transition = '';
          node.style.transitionDelay = `${150 + i * 60}ms`;
          requestAnimationFrame(() => { node.style.opacity = ''; node.style.transform = pillTransform(p); });
          setTimeout(() => { node.style.transitionDelay = ''; }, 1200 + i * 60);
        } else node.style.transform = pillTransform(p);
      });
      const live = new Set(L.pills.map(p => p.f.id));
      stage.querySelectorAll('[data-pill]').forEach(n => { if (!live.has(n.dataset.pill)) n.remove(); });
      // Text version for screen readers.
      stage.parentElement.querySelector('[data-mind-text]').innerHTML = `<ul>${L.hubs.map(h => `<li>${esc(h.g.label)}${h.g.sub ? ` (${esc(h.g.sub)})` : ''}: ${esc(h.g.functions.map(f => f.name + (f.next_move ? ' (next move)' : '')).join(', '))}</li>`).join('')}</ul>`;
      return L;
    }
    function mapToolbar(side) {
      return `<div class="bfm-maptools" role="group" aria-label="Show your map"><button type="button" data-side="current" aria-pressed="${side === 'current'}">Today</button><button type="button" data-side="next" aria-pressed="${side === 'next'}">Next stage</button>
<button type="button" class="bfm-link" data-replay>Replay the shift</button><button type="button" class="bfm-link" data-download>Download my map</button></div>`;
    }
    function mindHtml() {
      return `<div class="bfm-mindwrap"><div class="bfm-mind" data-board aria-hidden="true"><svg class="bfm-lines" xmlns="http://www.w3.org/2000/svg"></svg><div class="bfm-hub-center"><span>Your<br>business</span></div></div><div class="bfm-sr" data-mind-text></div></div>`;
    }
    function wireMap(scope, startSide, auto) {
      const stage = scope.querySelector('[data-board]');
      const cap = scope.querySelector('[data-caption]');
      const moved = st.a.functions.filter(f => f.next.owner && f.current.owner && f.current.owner !== 'not_applicable' && (f.current.owner !== f.next.owner || f.current.person.toLowerCase() !== f.next.person.toLowerCase())).length;
      let side = startSide;
      const set = (s2, opts2) => {
        side = s2;
        scope.querySelectorAll('[data-side]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.side === side)));
        drawMind(stage, side, opts2 || {});
        cap.textContent = side === 'current' ? 'Today: who owns each function now.' : moved ? `Next stage: ${moved} function${moved === 1 ? '' : 's'} change${moved === 1 ? 's' : ''} owner.` : 'Next stage: the same owners as today.';
      };
      scope.querySelectorAll('[data-side]').forEach(b => b.addEventListener('click', () => { if (b.dataset.side !== side) set(b.dataset.side, { animate: true }); }));
      scope.querySelector('[data-replay]').addEventListener('click', () => { set('current', { animate: true }); setTimeout(() => set('next', { animate: true }), reduceMotion() ? 0 : 1100); });
      scope.querySelector('[data-download]').addEventListener('click', () => downloadMap(side));
      let rt = null;
      const onResize = () => { clearTimeout(rt); rt = setTimeout(() => { if (stage.isConnected) drawMind(stage, side); else root.removeEventListener('resize', onResize); }, 150); };
      root.addEventListener('resize', onResize);
      set(side, { build: auto });
      if (auto && moved && side === 'current') setTimeout(() => { if (!destroyed && stage.isConnected) set('next', { animate: true }); }, reduceMotion() ? 0 : 1800 + Math.min(20, st.a.functions.length) * 60);
    }
    // A picture of the mind map they can keep: drawn as SVG, saved as PNG.
    function downloadMap(side) {
      const L = layoutMind(E.mapGroups(def, st.a, side), 1200);
      const x = s2 => String(s2).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
      const top = 120, H = L.H + top + 70;
      const goals = (st.a.objective.ids || []).map(id => id === 'other' ? st.a.objective.other : (def.objectives.find(o => o.id === id) || {}).label).filter(Boolean).join(' · ');
      let g = L.lines.map(l => `<path d="${curve(l)}" fill="none" stroke="#C9BDB0" stroke-width="${l.w * 1.5}"/>`).join('');
      g += `<circle cx="${L.center.x}" cy="${L.center.y}" r="${L.center.r}" fill="#0E2B3A"/><text x="${L.center.x}" y="${L.center.y - 4}" text-anchor="middle" font-family="Georgia, serif" font-size="17" fill="#fff">Your</text><text x="${L.center.x}" y="${L.center.y + 16}" text-anchor="middle" font-family="Georgia, serif" font-size="17" fill="#fff">business</text>`;
      for (const h of L.hubs) {
        const fill = h.g.type === 'me' ? '#0E2B3A' : h.g.type === 'unassigned' ? '#F8E5E3' : '#E5F2F4';
        g += `<circle cx="${h.x}" cy="${h.y}" r="${h.r}" fill="${fill}" stroke="${h.g.type === 'unassigned' ? '#A23838' : '#007B8F'}" ${['future_hire', 'unassigned'].includes(h.g.type) ? 'stroke-dasharray="5 4"' : ''}/><text x="${h.x}" y="${h.y + 7}" text-anchor="middle" font-family="Georgia, serif" font-size="22" fill="${h.g.type === 'me' ? '#fff' : '#0E2B3A'}">${x(hubInitial(h.g))}</text>`;
        g += `<text x="${h.x}" y="${h.y + h.r + 18}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="14" font-weight="bold" fill="#0E2B3A">${x(h.g.label)}</text>`;
      }
      for (const p of L.pills) {
        const label = p.f.name + (p.f.next_move ? '  ★ Next move' : '');
        const w = Math.min(p.max, label.length * 7.4 + 28), px = p.align === 'left' ? p.x - w : p.x;
        g += `<rect x="${px}" y="${p.y - PILL_H / 2}" width="${w}" height="${PILL_H}" rx="17" fill="${p.f.next_move ? '#FBF1DD' : p.f.moved ? '#E5F2F4' : '#FFFEFB'}" stroke="${p.f.next_move ? '#D9A13B' : p.f.moved ? '#007B8F' : '#E8E0D4'}"/><text x="${px + 14}" y="${p.y + 5}" font-family="Helvetica, Arial, sans-serif" font-size="13.5" fill="#24323B">${x(label)}</text>`;
      }
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="${H}" viewBox="0 0 1200 ${H}"><rect width="100%" height="100%" fill="#F9F7F4"/>
<text x="40" y="62" font-family="Georgia, serif" font-size="38" fill="#0E2B3A">Business Function Map</text>
<text x="40" y="94" font-family="Helvetica, Arial, sans-serif" font-size="16" fill="#00606F">${x(side === 'next' ? 'Next stage' : 'Today')}${goals ? ` · Designing for: ${x(goals)}` : ''}</text>
<g transform="translate(0 ${top})">${g}</g>
${st.a.commitment.statement ? `<text x="40" y="${H - 30}" font-family="Georgia, serif" font-style="italic" font-size="18" fill="#0E2B3A">${x(st.a.commitment.statement.slice(0, 130))}</text>` : ''}</svg>`;
      const img = new Image();
      img.onload = () => {
        const cv = document.createElement('canvas'); cv.width = 2400; cv.height = H * 2;
        const ctx = cv.getContext('2d'); ctx.scale(2, 2); ctx.drawImage(img, 0, 0);
        cv.toBlob(blob => {
          if (!blob) return;
          const a2 = document.createElement('a'); a2.href = URL.createObjectURL(blob); a2.download = `business-function-map-${side === 'next' ? 'next-stage' : 'today'}.png`;
          document.body.appendChild(a2); a2.click(); a2.remove(); setTimeout(() => URL.revokeObjectURL(a2.href), 2000);
        });
      };
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    }

    // What Your Structure Reveals (observations, how decisions flow, what the next stage asks),
    // then the SWOT of the team structure, then the recommended focus it points to.
    function intelHtml(an) {
      const src = x => x ? ` <a class="bfm-src" href="${esc(x.url)}" target="_blank" rel="noopener">Source: ${esc(x.name)}<span class="bfm-sr"> (opens in a new tab)</span></a>` : '';
      const reqs = an.requires.filter(t => !/^You’re designing for/.test(t));
      const quad = (key, title, hint) => `<div class="bfm-swot-q bfm-swot-${key}"><h4>${title}</h4><p class="bfm-swot-hint">${hint}</p><ul>${an.swot[key].map(i => `<li>${esc(i.text)}</li>`).join('')}</ul></div>`;
      return `<h3>What Your Structure Reveals</h3>${an.reveals.map(t => `<p>${esc(t)}</p>`).join('')}
${an.decisions.length ? `<h4 class="bfm-subh">How decisions flow</h4>${an.decisions.map(d => `<p>${esc(d.text)}${src(d.source)}</p>`).join('')}` : ''}
${an.stage.length || reqs.length ? `<h4 class="bfm-subh">For your next stage</h4>${an.stage.map(x => `<p><strong>${esc(x.title)}:</strong> ${esc(x.text)}${src(x.source)}</p>`).join('')}${reqs.map(t => `<p>${esc(t)}</p>`).join('')}` : ''}
<h3>SWOT: Your Team Structure</h3><p class="bfm-muted">Based only on your functions and who covers them today. Opportunities also use the goals you chose.</p>
<div class="bfm-swot">${quad('strengths', 'Strengths', 'What’s covered well')}${quad('weaknesses', 'Weaknesses', 'Gaps inside the structure')}${quad('opportunities', 'Opportunities', 'Moves within reach')}${quad('threats', 'Threats', 'What could slow you down')}</div>
${an.focus.length ? `<h3>Your Recommended Focus</h3><ol class="bfm-focus">${an.focus.map(f => `<li>${esc(f.text)}</li>`).join('')}</ol>` : ''}`;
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
${mindHtml()}</div>
<div class="bfm-meters">${bar(m.owner_now_pct, 'Functions you own today')}${bar(m.owner_next_pct, 'Functions you plan to own next')}</div>
<div class="bfm-stats">${stat(m.total, 'Applicable functions')}${stat(`${m.unassigned_now}${m.unassigned_next !== m.unassigned_now ? ` → ${m.unassigned_next}` : ''}`, 'Unassigned (today → next)')}${stat(`${m.shared_now}${m.shared_next !== m.shared_now ? ` → ${m.shared_next}` : ''}`, 'Shared ownership')}${stat(m.changes, 'Functions changing')}${stat(m.future_hires, 'Needing a future hire')}${stat(m.more_support, 'Needing more support')}</div>
<p class="bfm-note-text">${esc(s.note)}</p>
<details class="bfm-tablewrap"><summary>See it as a table</summary><div class="bfm-compare-wrap"><table class="bfm-compare"><caption class="bfm-sr">Today and next-stage owners</caption><thead><tr><th scope="col">Business function</th><th scope="col">Today</th><th scope="col">Next stage</th></tr></thead><tbody>${rows}</tbody></table></div></details>
<section class="bfm-intel" aria-labelledby="${pid}-intel"><h3 id="${pid}-intel" class="bfm-sr">Operational analysis</h3>
${intelHtml(an)}
${related && Array.isArray(related.audit_gaps) ? '<p class="bfm-muted bfm-small">This analysis also uses your Day 1 Operations Audit.</p>' : ''}</section>`,
      `<button type="button" class="bfm-btn bfm-btn-secondary" data-go="next">Back to Design Next</button><button type="button" class="bfm-btn bfm-btn-primary" data-go="commit">Pick My Next Move</button>`);
      wireFrame();
      wireMap(el, 'current', first);
    }

    // ------------------------------------------------------------ step 5
    function renderCommit() {
      const s = stepDef('commit');
      const c = st.a.commitment;
      const fns = st.a.functions.filter(f => f.current.owner && f.current.owner !== 'not_applicable');
      const focus = E.analysis(def, st.a, opts.context, related).sections.focus;
      const savedMap = st.saved ? `<section class="bfm-final" aria-labelledby="${pid}-final"><h3 id="${pid}-final">Your Business Function Map</h3>
<div class="bfm-map">${mapToolbar('next')}<p class="bfm-caption" data-caption aria-live="polite"></p>${mindHtml()}</div>
${c.statement ? `<blockquote class="bfm-commitment">${esc(c.statement)}</blockquote>` : ''}${opts.next ? nextHtml(opts.next) : ''}</section><h3 class="bfm-edit-h">Update your next move</h3>` : '';
      el.innerHTML = frame(`${savedMap}<p class="bfm-q">${esc(s.question)}</p>${AI ? AI.button('commit') : ''}
${focus.length ? `<div class="bfm-starts"><p class="bfm-point-t">Start from your recommended focus</p><ul class="bfm-cons">${focus.map((f, i) => `<li><div>${esc(f.text)}</div>${f.move ? `<button type="button" class="bfm-btn bfm-btn-quiet" data-start="${i}">Use this<span class="bfm-sr">: ${esc(f.text)}</span></button>` : ''}</li>`).join('')}</ul></div>` : ''}
<div class="bfm-field"><label for="${pid}-cf">Which business function will you address first?</label><select id="${pid}-cf" data-key="commit_function"><option value="">Choose a function…</option>${fns.map(f => `<option value="${esc(f.id)}"${c.function_id === f.id ? ' selected' : ''}>${esc(f.name)}</option>`).join('')}</select></div>
<div class="bfm-field"><label for="${pid}-cm">My next move is to…</label><textarea id="${pid}-cm" data-key="commit_move" rows="2" maxlength="${def.limits.text}">${esc(c.move)}</textarea></div>
<div class="bfm-field"><label for="${pid}-cs">So that…</label><textarea id="${pid}-cs" data-key="commit_so_that" rows="2" maxlength="${def.limits.text}">${esc(c.so_that)}</textarea></div>
<div class="bfm-field"><label for="${pid}-st">Your commitment</label><textarea id="${pid}-st" rows="3" maxlength="${def.limits.statement}" class="bfm-statement">${esc(c.statement)}</textarea>
<p class="bfm-help">Written from your answers above. Edit it to sound like you.${c.statement_edited ? ' <button type="button" class="bfm-link" data-regen>Rewrite from my answers</button>' : ''}</p></div>
`,
      `<button type="button" class="bfm-btn bfm-btn-secondary" data-go="create">Back to Your Map</button><button type="button" class="bfm-btn bfm-btn-primary" data-submit>Save My Business Function Map</button>`);
      wireFrame();
      if (st.saved) { wireMap(el.querySelector('.bfm-final'), 'next', false); wireComplete(el.querySelector('.bfm-final')); }
      const stmt = el.querySelector(`#${pid}-st`);
      const regen = () => { if (!st.a.commitment.statement_edited) { st.a.commitment.statement = E.statementFor(st.a.commitment); stmt.value = st.a.commitment.statement; } };
      el.querySelector(`#${pid}-cf`).addEventListener('change', e => { st.a.commitment.function_id = e.target.value; changed(); });
      el.querySelector(`#${pid}-cm`).addEventListener('input', e => { st.a.commitment.move = e.target.value; regen(); changed({ wait: 700 }); });
      el.querySelector(`#${pid}-cs`).addEventListener('input', e => { st.a.commitment.so_that = e.target.value; regen(); changed({ wait: 700 }); });
      stmt.addEventListener('input', () => { st.a.commitment.statement = stmt.value; st.a.commitment.statement_edited = true; changed({ wait: 700 }); });
      const rg = el.querySelector('[data-regen]');
      if (rg) rg.addEventListener('click', () => { st.a.commitment.statement_edited = false; regen(); changed(); renderCommit(); });
      el.querySelector('[data-submit]').addEventListener('click', submit);
      el.querySelectorAll('[data-start]').forEach(b => b.addEventListener('click', () => {
        const f = focus[Number(b.dataset.start)];
        if (f.function_id && fns.some(x => x.id === f.function_id)) st.a.commitment.function_id = f.function_id;
        st.a.commitment.move = f.move;
        if (!st.a.commitment.statement_edited) st.a.commitment.statement = E.statementFor(st.a.commitment);
        changed();
        renderCommit();
        const t = el.querySelector(`#${pid}-cs`); if (t) t.focus();
      }));
    }
    // After saving: what's next, with an optional "Complete Day N" button from the host
    // (opts.next.complete = { label, done_text, completed, run: () => Promise }).
    function nextHtml(n) {
      const c = n.complete;
      const done = `<p class="bfm-done" role="status"><span aria-hidden="true">✓</span> ${esc((c && c.done_text) || 'Done.')}</p>`;
      return `<section class="bfm-next"><h3>${esc(n.heading || 'What’s next')}</h3>${n.body ? `<p>${esc(n.body)}</p>` : ''}
<div class="bfm-next-actions">${c ? `<span data-complete-box>${c.completed ? done : `<button type="button" class="bfm-btn bfm-btn-primary" data-complete>${esc(c.label)}</button>`}</span>` : ''}
${(n.actions || []).map((a, i) => `<a class="bfm-btn ${i || c ? 'bfm-btn-secondary' : 'bfm-btn-primary'}" href="${esc(a.href)}">${esc(a.label)}</a>`).join(' ')}</div>
<p class="bfm-error" data-complete-error role="alert" hidden></p></section>`;
    }
    function wireComplete(scope) {
      const c = opts.next && opts.next.complete;
      const btn = scope.querySelector('[data-complete]');
      if (!c || !btn) return;
      const err = scope.querySelector('[data-complete-error]');
      btn.addEventListener('click', async () => {
        btn.disabled = true; btn.textContent = 'Saving…'; err.hidden = true;
        try {
          await c.run();
          c.completed = true;
          scope.querySelector('[data-complete-box]').innerHTML = `<p class="bfm-done" role="status"><span aria-hidden="true">✓</span> ${esc(c.done_text || 'Done.')}</p>`;
        } catch (e) {
          btn.disabled = false; btn.textContent = c.label;
          err.hidden = false;
          err.textContent = isReadOnlyError(e) ? 'Preview: days aren’t marked complete here.' : `${(e && e.message) || 'That didn’t save.'} Try again.`;
        }
      });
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

    function destroy() { destroyed = true; detachAi(); clearTimeout(save.timer); clearTimeout(save.debounce); }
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
