/* Omi Toolkit · Standards Builder player (schema version 1).
   Frustrations → Categories (recommended from frustrations and Day 1) → build standards (adopt, customize
   or write from scratch, with a live five-criteria check and suggested improvements) → Your Standards
   (filters) → Results (dashboard, organization-level analysis, Company Working Standards document).
   Autosaves, resumes, stays editable. Requires engine.js first.

   OmiToolkit.tools['working-standards'].mount(el, { definition, context, adapter, related, next, onComplete })
   adapter: load() · save(answers) · submit(answers) · assist(request)? · synthesize()? */
(function (root) {
  'use strict';
  const T = (root.OmiToolkit = root.OmiToolkit || {});
  T.tools = T.tools || {};
  const engine = () => (T.engines || {})['working-standards'];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clone = o => JSON.parse(JSON.stringify(o || {}));
  const isReadOnlyError = e => e && (e.code === 'read_only' || e.code === 'preview_read_only');
  const STATUS = { needs_definition: 'Needs Definition', developing: 'Developing', well_defined: 'Well Defined' };
  let seq = 0;

  function mount(el, opts) {
    const E = opts.engine || engine();
    if (!E) throw new Error('Load engine.js before player.js');
    const def = opts.definition;
    const related = opts.related || null;
    const pid = `wsb${++seq}`;
    const st = { view: 'friction', cat: null, editId: null, a: E.normalize(def, {}), server: null, readOnly: false, submitted: false,
      filters: { category: '', role: '', value: '', status: '' }, aiSug: null, aiBusy: false, confirmDel: null, justSaved: null, synthBusy: false, synthTried: null };
    const save = { inflight: null, dirty: false, attempt: 0, timer: null, debounce: null, status: 'idle' };
    let destroyed = false;
    el.classList.add('wsb');
    el.innerHTML = '<p class="wsb-muted" role="status">Loading…</p>';
    const catLabel = id => (def.categories.find(c => c.id === id) || {}).label || '';
    const values = () => ((related && related.leadership && related.leadership.values) || []);
    const roles = () => E.roleList(related);

    // "Build an AI prompt": the standard (or the whole set) so far, then the question.
    const AI = T.aiPrompt || null;
    function aiPromptFor(key) {
      const base = { tool: 'Working Standards Builder', business: (st.a.doc && st.a.doc.company_name) || (related && related.business_name) };
      const roleNames = x => x.roles.map(id => (id === 'all' ? 'Everyone' : id === 'owner' ? 'Business owner' : (roles().find(r => r.id === id) || {}).title)).concat(x.role_other ? [x.role_other] : []).filter(Boolean).join(', ');
      if (key === 'std') {
        const x = cur(); if (!x) return null;
        return { title: x.name || 'This standard', prompt: AI.compose({ ...base, task: 'one working standard (what exactly is expected of my team)',
          context: [['Standard name', x.name], ['Category', catLabel(x.category)], ['The value behind it', x.value], ['My values', values().join(', ')], ['The behavior I want', x.behavior],
            ['The standard (my draft)', x.standard], ['Who it applies to', roleNames(x)], ['When it applies (my draft)', x.trigger], ['How I’ll know it’s met (my draft)', x.success], ['Exceptions (my draft)', x.exception]],
          ask: 'Help me write this standard so anyone on my team would read it the same way: exactly what is expected, who it applies to, when, how we’ll know it’s met, and any exceptions.',
          format: 'Label the parts “Standard:” (one or two sentences, specific and observable), “Applies to:”, “When:”, “How we’ll know:” and “Exceptions:”.' }) };
      }
      if (key === 'priorities') return { title: 'Implementation priorities', prompt: AI.compose({ ...base, task: 'which working standards to put in place first',
        context: [['My working standards', st.a.standards.filter(x => !x.archived).map(x => `${x.name || 'Untitled'}${x.standard ? `: ${x.standard}` : ''}`).join('\n')], ['My priorities (draft)', st.a.doc.priorities]],
        ask: 'Help me choose the order to put these standards in place, starting with the ones that will remove the most friction for my team, and one small, doable first step for each.',
        format: 'A numbered list of 3 to 5 priorities, one per line.' }) };
      return null;
    }
    const detachAi = AI ? AI.attach(el, aiPromptFor) : () => {};
    const cur = () => st.a.standards.find(s => s.id === st.editId) || null;
    const saved = () => st.a.standards.filter(s => s.status === 'saved' && E.complete(s));

    // ------------------------------------------------------------ saving
    function setSave(status) {
      save.status = status;
      const box = el.querySelector('[data-save]');
      if (!box) return;
      box.className = `wsb-save wsb-save-${status}`;
      box.innerHTML = esc({ idle: '', saving: 'Saving…', saved: 'All changes saved.', error: 'Your last change didn’t save. ', readonly: 'Preview: changes aren’t saved.' }[status])
        + (status === 'error' ? '<button type="button" class="wsb-link" data-retry>Retry now</button>' : '');
      const b = box.querySelector('[data-retry]');
      if (b) b.addEventListener('click', () => { save.attempt = 0; flush(); });
    }
    function changed({ wait = 0, s = null } = {}) {
      if (s) s.updated_at = new Date().toISOString();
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
    // The first saved standard completes the daily action (submit); later saves keep it editable.
    async function commit() {
      await settle();
      if (st.readOnly) return;
      if (!st.submitted && E.validateSubmit(def, st.a).complete) {
        try { st.server = await opts.adapter.submit(clone(E.normalize(def, st.a))); st.submitted = true; if (opts.onComplete) try { opts.onComplete({ answers: clone(st.a), server: st.server }); } catch { /* host */ } }
        catch (e) { if (isReadOnlyError(e)) st.readOnly = true; else throw e; }
      }
    }

    // ------------------------------------------------------------ frame
    const STEPS = [{ id: 'friction', label: 'Frustrations' }, { id: 'categories', label: 'Categories' }, { id: 'standards', label: 'Your Standards' }, { id: 'results', label: 'Results' }];
    const stepOf = v => (v === 'library' ? 'categories' : v === 'edit' ? 'standards' : v);
    function frame(kicker, title, guide, body, actions) {
      const i = STEPS.findIndex(s => s.id === stepOf(st.view));
      const n = saved().length;
      el.innerHTML = `<nav class="wsb-steps" aria-label="Standards Builder steps"><ol>${STEPS.map((s, k) => `<li><button type="button" data-go="${s.id}"${s.id === stepOf(st.view) ? ' aria-current="step"' : ''}><span class="wsb-step-n" aria-hidden="true">${k + 1}</span>${esc(s.label)}</button></li>`).join('')}</ol>
<div class="wsb-bar" aria-hidden="true"><span style="width:${Math.round(((i + 1) / STEPS.length) * 100)}%"></span></div></nav>
<p class="wsb-progress" role="status">${n ? `<span class="wsb-tag wsb-tag-ok">Daily action complete</span> ${n} working standard${n === 1 ? '' : 's'} saved` : st.a.standards.length || st.a.friction.ids.length ? '<span class="wsb-tag">In progress</span> Save one working standard to complete today’s action.' : '<span class="wsb-tag">Not started</span>'}</p>
${kicker ? `<p class="wsb-kicker">${esc(kicker)}</p>` : ''}<h2 class="wsb-title" tabindex="-1">${esc(title)}</h2>${guide ? `<p class="wsb-guide wsb-measure">${esc(guide)}</p>` : ''}
<div class="wsb-missing" data-missing role="alert" hidden></div>${body}<div class="wsb-actions">${actions || ''}<p class="wsb-save" data-save role="status" aria-live="polite"></p></div>
<p class="wsb-error" data-error role="alert" hidden></p>`;
      el.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => go(b.dataset.go)));
      setSave(st.readOnly ? 'readonly' : save.status === 'error' ? 'error' : save.status === 'saved' ? 'saved' : 'idle');
    }
    function go(view, extra) { Object.assign(st, { view, aiSug: null, confirmDel: null }, extra || {}); st.a.step = stepOf(view); changed({ wait: 400 }); render(); focusTitle(); }
    function focusTitle() { const h = el.querySelector('.wsb-title'); if (h) { h.focus(); h.scrollIntoView({ block: 'start' }); } }

    // ------------------------------------------------------------ 1. frustrations
    function renderFriction() {
      const ids = st.a.friction.ids;
      const fromDay3 = values().length;
      frame('Standards Builder', 'Where are you experiencing recurring frustration, inconsistency or unnecessary intervention in your business?', 'Choose all that apply. We’ll use them to recommend standards.',
        `<p class="wsb-note wsb-measure">${fromDay3 ? 'On Day 3 you named your values and what they look like in action. Today you turn them into specific expectations people can follow without checking with you.' : 'Your values say what matters. Working standards turn that into specific expectations people can follow without checking with you.'}</p>
<details class="wsb-framework"><summary>How a working standard is built</summary><div class="wsb-fw">${def.framework.map(f => `<div class="wsb-fw-step"><p class="wsb-kicker">${esc(f.label)}</p><p class="wsb-small wsb-muted">${esc(f.help)}</p><p class="wsb-fw-ex">${esc(f.example)}</p></div>`).join('<span class="wsb-fw-arrow" aria-hidden="true">→</span>')}</div>
<p class="wsb-small">The goal is to move from expectations people interpret differently to standards they can follow the same way, without checking with you.</p></details>
<fieldset class="wsb-group"><legend class="wsb-sr">Frustrations</legend><div class="wsb-choices">${def.friction.map(f => `<label class="wsb-choice"><input type="checkbox" value="${esc(f.id)}" data-fr${ids.includes(f.id) ? ' checked' : ''}><span>${esc(f.label)}</span></label>`).join('')}
<label class="wsb-choice"><input type="checkbox" value="other" data-fr${ids.includes('other') ? ' checked' : ''}><span>Other</span></label></div>
<div class="wsb-field" data-other ${ids.includes('other') ? '' : 'hidden'}><label for="${pid}-fo">Describe it</label><input id="${pid}-fo" type="text" maxlength="${def.limits.other}" value="${esc(st.a.friction.other)}" data-fo></div></fieldset>`,
        `<button type="button" class="wsb-btn wsb-btn-primary" data-go="categories">See recommended categories</button>`);
      el.querySelectorAll('[data-fr]').forEach(c => c.addEventListener('change', () => {
        st.a.friction.ids = [...el.querySelectorAll('[data-fr]:checked')].map(x => x.value);
        el.querySelector('[data-other]').hidden = !st.a.friction.ids.includes('other');
        changed();
      }));
      el.querySelector('[data-fo]').addEventListener('input', e => { st.a.friction.other = e.target.value; changed({ wait: 800 }); });
    }

    // ------------------------------------------------------------ 2. categories and library
    function renderCategories() {
      const rec = E.recommendations(def, st.a, related);
      const order = rec.categories.slice().sort((x, y) => Number(y.recommended) - Number(x.recommended));
      frame('Standards Builder', 'Choose where to start', 'Start from your values, or from a category. Recommended categories are based on the frustrations you chose and your Day 1 Operations Audit. Work in any order; one standard completes today.',
        `${valuesSection()}<h3 class="wsb-h3">Start from a category</h3><ul class="wsb-cats">${order.map(c => `<li class="wsb-cat${c.recommended ? ' is-rec' : ''}"><div class="wsb-cat-head"><h3>${esc(c.label)}</h3>${c.recommended ? '<span class="wsb-tag wsb-tag-rec">Recommended</span>' : ''}</div>
<p class="wsb-small wsb-muted">${esc(c.focus)}</p>${c.reasons.length ? `<p class="wsb-small">Because: ${esc(c.reasons.slice(0, 2).join(' · '))}</p>` : ''}
<p class="wsb-small">${c.count ? `${c.count} standard${c.count === 1 ? '' : 's'} so far` : 'No standards yet'}</p>
<button type="button" class="wsb-btn wsb-btn-sm ${c.recommended ? 'wsb-btn-primary' : 'wsb-btn-secondary'}" data-cat="${esc(c.id)}">Open ${esc(c.label)}</button></li>`).join('')}</ul>`,
        `<button type="button" class="wsb-btn wsb-btn-secondary" data-go="friction">Back</button><button type="button" class="wsb-btn wsb-btn-secondary" data-scratch>Write a standard from scratch</button><button type="button" class="wsb-btn wsb-btn-primary" data-go="standards">Next: Your Standards</button>`);
      el.querySelectorAll('[data-cat]').forEach(b => b.addEventListener('click', () => go('library', { cat: b.dataset.cat })));
      el.querySelector('[data-scratch]').addEventListener('click', () => newStandard(E.blankStandard(def)));
      wireValues();
    }
    // Values in Action: Day 3 values and their behaviors, shown here to turn into working standards.
    // Members can add another behavior to a value, or another value, when something else comes to mind.
    function valuesSection() {
      const vals = E.valuesInAction(def, st.a, related);
      const day3 = vals.some(v => v.from_day3);
      const beh = (v, b, i) => `<li><span>${esc(b.text)}</span>${b.standard_id ? ` <button type="button" class="wsb-link wsb-small" data-edit="${esc(b.standard_id)}">Open its standard<span class="wsb-sr">: ${esc(b.text)}</span></button>`
        : ` <button type="button" class="wsb-btn wsb-btn-sm wsb-btn-secondary" data-frombeh="${esc(v.name)}" data-beh="${esc(b.text)}">Turn this into a working standard<span class="wsb-sr">: ${esc(b.text)}</span></button>`}</li>`;
      return `<section class="wsb-values" aria-labelledby="${pid}-vh"><h3 class="wsb-h3" id="${pid}-vh">${day3 ? 'Start from your Day 3 values' : 'Start from a value'}</h3>
<p class="wsb-small wsb-muted wsb-measure">${day3 ? 'These are the values and “what this looks like” behaviors you wrote on Day 3 (Values in Action). Turn any behavior into a working standard, or add more as they come to you.' : 'Name something that matters in your business and how it shows up. You can turn it into a working standard right away.'}</p>
${vals.length ? `<ul class="wsb-vcards">${vals.map((v, n) => `<li class="wsb-vcard"><h4>${esc(v.name)}${v.from_day3 ? '' : ' <span class="wsb-small wsb-muted">(added today)</span>'}</h4>${v.definition ? `<p class="wsb-small wsb-muted">${esc(v.definition)}</p>` : ''}
${v.behaviors.length ? `<ul class="wsb-behs">${v.behaviors.map((b, i) => beh(v, b, i)).join('')}</ul>` : '<p class="wsb-small wsb-muted">No behaviors yet.</p>'}
<div class="wsb-row wsb-addbeh"><label class="wsb-sr" for="${pid}-ab-${n}">Another behavior for ${esc(v.name)}</label><input id="${pid}-ab-${n}" type="text" maxlength="${def.limits.text}" placeholder="Add another behavior for ${esc(v.name)}" data-newbeh="${esc(v.name)}"><button type="button" class="wsb-btn wsb-btn-sm wsb-btn-secondary" data-addbeh="${esc(v.name)}">Add<span class="wsb-sr"> behavior for ${esc(v.name)}</span></button></div></li>`).join('')}</ul>` : ''}
<details class="wsb-addval"${vals.length ? '' : ' open'}><summary>${vals.length ? 'Add another value' : 'Add a value'}</summary><div class="wsb-two">
<div class="wsb-field"><label for="${pid}-nv">Value</label><input id="${pid}-nv" type="text" maxlength="${def.limits.name}" placeholder="e.g. Reliability" data-nv></div>
<div class="wsb-field"><label for="${pid}-nb">What it looks like in action</label><input id="${pid}-nb" type="text" maxlength="${def.limits.text}" placeholder="e.g. We do what we said we’d do, when we said we’d do it." data-nb></div></div>
<button type="button" class="wsb-btn wsb-btn-sm wsb-btn-secondary" data-addval>Add and turn into a working standard</button></details></section>`;
    }
    function wireValues() {
      const start = (value, behavior) => newStandard(E.fromBehavior(def, value, behavior, related));
      el.querySelectorAll('[data-frombeh]').forEach(b => b.addEventListener('click', () => start(b.dataset.frombeh, b.dataset.beh)));
      el.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => go('edit', { editId: b.dataset.edit })));
      el.querySelectorAll('[data-addbeh]').forEach(b => b.addEventListener('click', () => {
        const inp = [...el.querySelectorAll('[data-newbeh]')].find(i => i.dataset.newbeh === b.dataset.addbeh);
        if (!inp.value.trim()) { inp.focus(); return; }
        start(b.dataset.addbeh, inp.value.trim());
      }));
      el.querySelectorAll('[data-newbeh]').forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); if (i.value.trim()) start(i.dataset.newbeh, i.value.trim()); } }));
      const av = el.querySelector('[data-addval]');
      if (av) av.addEventListener('click', () => {
        const v = el.querySelector('[data-nv]'), b = el.querySelector('[data-nb]');
        if (!v.value.trim()) { v.focus(); return; }
        if (!b.value.trim()) { b.focus(); return; }
        start(v.value.trim(), b.value.trim());
      });
    }
    function renderLibrary() {
      const rec = E.recommendations(def, st.a, related);
      const list = rec.standards.filter(x => x.category === st.cat);
      const mine = st.a.standards.filter(s => s.category === st.cat);
      const c = def.categories.find(x => x.id === st.cat);
      frame(c.label, `${c.label} standards`, `${c.focus}. These are starting points, not universal rules. Adopt one as written, customize it, or write your own.`,
        `${mine.length ? `<h3 class="wsb-h3">Yours</h3><ul class="wsb-mine">${mine.map(s => `<li><button type="button" class="wsb-link" data-edit="${esc(s.id)}">${esc(s.name || 'Untitled standard')}</button> <span class="wsb-small wsb-muted">${s.status === 'saved' ? 'Saved' : 'Draft'}</span></li>`).join('')}</ul>` : ''}
<h3 class="wsb-h3">Recommended</h3>${list.length ? `<ul class="wsb-lib">${list.map(x => `<li class="wsb-libitem"><h4>${esc(x.name)}</h4><p>${esc(x.standard)}</p>${x.matches.length ? `<p class="wsb-small wsb-rec">For: ${esc(x.matches.join(' · '))}</p>` : ''}<p class="wsb-small wsb-muted">Value: ${esc(x.value)}</p>
<div class="wsb-row"><button type="button" class="wsb-btn wsb-btn-sm wsb-btn-primary" data-adopt="${esc(x.key)}">Adopt<span class="wsb-sr">: ${esc(x.name)}</span></button><button type="button" class="wsb-btn wsb-btn-sm wsb-btn-secondary" data-custom="${esc(x.key)}">Customize<span class="wsb-sr">: ${esc(x.name)}</span></button></div></li>`).join('')}</ul>`
  : '<p class="wsb-muted">You’ve used every suggestion in this category. Write your own below.</p>'}
<p class="wsb-justsaved" role="status">${st.justSaved ? esc(st.justSaved) : ''}</p>`,
        `<button type="button" class="wsb-btn wsb-btn-secondary" data-go="categories">All categories</button><button type="button" class="wsb-btn wsb-btn-secondary" data-scratchcat>Write my own ${esc(c.label)} standard</button><button type="button" class="wsb-btn wsb-btn-primary" data-go="standards">Next: Your Standards</button>`);
      st.justSaved = null;
      el.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => go('edit', { editId: b.dataset.edit })));
      el.querySelectorAll('[data-adopt]').forEach(b => b.addEventListener('click', async () => {
        if (st.a.standards.length >= def.limits.standards) return;
        const s = E.fromLibrary(def, b.dataset.adopt, related); s.status = 'saved';
        st.a.standards.push(s); changed({ s });
        st.justSaved = `Adopted “${s.name}”. You can edit it anytime from Your Standards.`;
        try { await commit(); } catch (e) { showErr(e); }
        render(); const n = el.querySelector('[data-adopt]') || el.querySelector('.wsb-title'); if (n) n.focus();
      }));
      el.querySelectorAll('[data-custom]').forEach(b => b.addEventListener('click', () => { const s = E.fromLibrary(def, b.dataset.custom, related); newStandard(s); }));
      el.querySelector('[data-scratchcat]').addEventListener('click', () => newStandard(E.blankStandard(def, { category: st.cat })));
    }
    function newStandard(s) {
      if (st.a.standards.length >= def.limits.standards) return;
      st.a.standards.push(s); changed({ s }); go('edit', { editId: s.id });
    }
    function showErr(e) { const err = el.querySelector('[data-error]'); if (err) { err.hidden = false; err.textContent = `${(e && e.message) || 'That didn’t save.'} Your work is still here; try again.`; } }

    // ------------------------------------------------------------ 3. build one standard
    function evalHtml(s) {
      const e = E.evaluate(def, s, related);
      const sug = st.aiSug && st.aiSug.id === s.id ? st.aiSug.s : (e.suggestion && !s.dismissed.includes(e.suggestion.id) ? e.suggestion : null);
      return `<p class="wsb-kicker">How this standard reads</p><p><span class="wsb-tag wsb-tag-${esc(e.status)}">${esc(STATUS[e.status])}</span></p><p class="wsb-small">${esc(e.explanation)}</p>
<ul class="wsb-crit">${def.criteria.map(c => `<li><span class="wsb-crit-l">${esc(c.label)}</span> <span class="wsb-dim wsb-dim-${esc(e.criteria[c.id].status)}">${esc(STATUS[e.criteria[c.id].status])}</span><span class="wsb-small wsb-muted wsb-block">${esc(e.criteria[c.id].note)}</span></li>`).join('')}</ul>
${sug && sug.text ? `<div class="wsb-sug"><p class="wsb-kicker">${esc(sug.label || 'Suggested improvement')}${sug.from === 'ai' ? ' · AI' : ''}</p><p>${esc(sug.text)}</p>${sug.fills && Object.keys(sug.fills).length ? `<p class="wsb-small wsb-muted">Accepting also fills any empty ${esc(Object.keys(sug.fills).map(k => def.fields[k].label.toLowerCase()).join(', '))}.</p>` : ''}${sug.placeholder ? '<p class="wsb-small wsb-muted">Fill in anything in [brackets].</p>' : ''}
<div class="wsb-row"><button type="button" class="wsb-btn wsb-btn-sm wsb-btn-primary" data-sacc>Accept</button><button type="button" class="wsb-btn wsb-btn-sm wsb-btn-secondary" data-sedit>Edit</button><button type="button" class="wsb-link" data-sdis>Dismiss</button></div></div>` : ''}
${opts.adapter.assist && !st.readOnly ? `<button type="button" class="wsb-chipbtn" data-ai${st.aiBusy ? ' disabled' : ''}>${st.aiBusy ? 'Thinking…' : 'Suggest a stronger version'}</button>` : ''}`;
    }
    function renderEdit() {
      const s = cur();
      if (!s) { go('standards'); return; }
      const F = def.fields;
      const field = (k, rows) => `<div class="wsb-field"><label for="${pid}-${k}">${esc(F[k].label)} ${k === 'standard' ? '<span class="wsb-req">(required)</span>' : '<span class="wsb-opt">(optional)</span>'}</label><p class="wsb-small wsb-muted" id="${pid}-${k}-h">${esc(F[k].help)}</p>
${rows ? `<textarea id="${pid}-${k}" rows="${rows}" maxlength="${def.limits.text}" data-f="${k}" aria-describedby="${pid}-${k}-h" placeholder="${esc(F[k].example ? `e.g. ${F[k].example}` : '')}">${esc(s[k])}</textarea>` : `<input id="${pid}-${k}" type="text" maxlength="${def.limits.text}" data-f="${k}" aria-describedby="${pid}-${k}-h" value="${esc(s[k])}" placeholder="${esc(F[k].example ? `e.g. ${F[k].example}` : '')}">`}</div>`;
      const decs = (related && related.decisions) || [];
      const detailsOpen = s.roles.length || s.trigger || s.success || s.exception || s.role_other;
      const confirming = st.confirmDel === s.id;
      const fromValue = s.value && s.behavior && !s.standard && !s.key;
      frame(catLabel(s.category) || 'New standard', s.name || 'Build a working standard', fromValue ? `You’re starting from ${s.value}: “${s.behavior}”. Now write what exactly is expected, who it applies to, when, and how you’d know.` : 'Start with the value and the behavior, then write the standard so two different people would do the same thing.',
        `<div class="wsb-editor"><div class="wsb-form">
<div class="wsb-field"><label for="${pid}-name">${esc(F.name.label)} <span class="wsb-req">(required)</span></label><input id="${pid}-name" type="text" maxlength="${def.limits.name}" data-f="name" data-key="name" value="${esc(s.name)}" placeholder="e.g. ${esc(F.name.example)}"></div>
<div class="wsb-field"><label for="${pid}-cat">Category <span class="wsb-req">(required)</span></label><select id="${pid}-cat" data-cat data-key="category"><option value="">Choose…</option>${def.categories.map(c => `<option value="${esc(c.id)}"${c.id === s.category ? ' selected' : ''}>${esc(c.label)}</option>`).join('')}</select></div>
<div class="wsb-field"><label for="${pid}-value">${esc(F.value.label)} <span class="wsb-opt">(optional)</span></label><input id="${pid}-value" type="text" list="${pid}-values" maxlength="${def.limits.name}" data-f="value" value="${esc(s.value)}" placeholder="${values().length ? `Your values: ${esc(values().join(', '))}` : 'e.g. Accountability'}">
<datalist id="${pid}-values">${values().map(v => `<option value="${esc(v)}"></option>`).join('')}</datalist>${values().length ? `<div class="wsb-chips">${values().map(v => `<button type="button" class="wsb-ex" data-val="${esc(v)}">${esc(v)}</button>`).join('')}</div>` : ''}</div>
${field('behavior')}${AI ? AI.button('std', { compact: true }) : ''}${field('standard', 3)}
<details class="wsb-details"${detailsOpen ? ' open' : ''}><summary>Who, when, how you’ll know, and exceptions</summary>
<fieldset class="wsb-group wsb-roles"><legend>${esc(F.roles.label)} <span class="wsb-opt">(${esc(F.roles.help)})</span></legend><div class="wsb-chips">
${[{ id: 'all', title: 'Everyone' }, ...(roles().some(r => r.arrangement === 'owner') ? [] : [{ id: 'owner', title: 'Business owner' }]), ...roles()].map(r => `<label class="wsb-mini"><input type="checkbox" value="${esc(r.id)}" data-role${s.roles.includes(r.id) ? ' checked' : ''}><span>${esc(r.title)}${r.status === 'future' ? ' (future)' : ''}</span></label>`).join('')}</div>
<div class="wsb-field"><label for="${pid}-ro">Another role or person</label><input id="${pid}-ro" type="text" maxlength="${def.limits.name}" data-f="role_other" value="${esc(s.role_other)}"></div>
${roles().length ? '' : '<p class="wsb-small wsb-muted">Roles you define in the Role Architect (Day 4) appear here.</p>'}</fieldset>
${field('trigger')}${field('success', 2)}${field('exception', 2)}
${decs.length ? `<div class="wsb-field"><label for="${pid}-dec">Related decision right <span class="wsb-opt">(from Day 5, optional)</span></label><select id="${pid}-dec" data-dec><option value="">None</option>${decs.map(d => `<option value="${esc(d.id)}"${d.id === s.decision_id ? ' selected' : ''}>${esc(d.name)}</option>`).join('')}</select>${s.decision_id && decs.find(d => d.id === s.decision_id) && decs.find(d => d.id === s.decision_id).standard ? `<p class="wsb-small wsb-muted">${esc(decs.find(d => d.id === s.decision_id).standard)}</p>` : ''}</div>` : ''}
</details></div>
<aside class="wsb-eval" aria-labelledby="${pid}-ev" aria-live="polite"><h3 id="${pid}-ev" class="wsb-sr">Evaluation</h3><div data-eval>${evalHtml(s)}</div></aside></div>
${confirming ? `<p class="wsb-confirm" role="group" aria-label="Confirm delete">Delete this standard? <button type="button" class="wsb-link" data-delyes>Delete</button> <button type="button" class="wsb-link" data-delno>Keep</button></p>` : ''}`,
        `<button type="button" class="wsb-btn wsb-btn-secondary" data-draft>Save draft</button><button type="button" class="wsb-btn wsb-btn-primary" data-savestd>Save standard</button>${confirming ? '' : '<button type="button" class="wsb-link" data-del>Delete</button>'}`);
      const refresh = () => { const box = el.querySelector('[data-eval]'); box.innerHTML = evalHtml(s); wireEval(s); const t = el.querySelector('.wsb-title'); if (t) t.textContent = s.name || 'Build a working standard'; };
      el.querySelectorAll('[data-f]').forEach(i => i.addEventListener('input', () => { s[i.dataset.f] = i.value; if (st.aiSug && st.aiSug.id === s.id && i.dataset.f === 'standard') st.aiSug = null; changed({ wait: 800, s }); refresh(); }));
      el.querySelector('[data-cat]').addEventListener('change', e => { s.category = e.target.value; changed({ s }); refresh(); });
      el.querySelectorAll('[data-val]').forEach(b => b.addEventListener('click', () => { s.value = b.dataset.val; el.querySelector(`#${pid}-value`).value = s.value; changed({ s }); refresh(); }));
      el.querySelectorAll('[data-role]').forEach(c => c.addEventListener('change', () => { s.roles = [...el.querySelectorAll('[data-role]:checked')].map(x => x.value); changed({ s }); refresh(); }));
      const dec = el.querySelector('[data-dec]');
      if (dec) dec.addEventListener('change', () => { s.decision_id = dec.value || null; changed({ s }); refresh(); });
      wireEval(s);
      el.querySelector('[data-draft]').addEventListener('click', () => { s.status = 'draft'; changed({ s }); go('standards'); });
      el.querySelector('[data-savestd]').addEventListener('click', async () => {
        const v = E.validateStandard(def, s);
        if (!v.complete) { const box = el.querySelector('[data-missing]'); box.hidden = false; box.innerHTML = `<p><strong>Before saving:</strong></p><ul>${v.missing.map(m => `<li>${esc(m.label)}</li>`).join('')}</ul>`; const f = el.querySelector(`[data-key="${v.missing[0].id}"]`) || el.querySelector(`[data-f="${v.missing[0].id}"]`); if (f) f.focus(); return; }
        const btn = el.querySelector('[data-savestd]'); btn.disabled = true; btn.textContent = 'Saving…';
        s.status = 'saved'; changed({ s });
        try { await commit(); } catch (e) { btn.disabled = false; btn.textContent = 'Save standard'; showErr(e); return; }
        st.justSaved = `Saved “${s.name}”.`;
        go('standards');
      });
      const del = el.querySelector('[data-del]');
      if (del) del.addEventListener('click', () => { st.confirmDel = s.id; render(); el.querySelector('[data-delyes]').focus(); });
      const dy = el.querySelector('[data-delyes]');
      if (dy) {
        dy.addEventListener('click', () => { st.a.standards = st.a.standards.filter(x => x.id !== s.id); changed(); go('standards'); });
        el.querySelector('[data-delno]').addEventListener('click', () => { st.confirmDel = null; render(); el.querySelector('[data-del]').focus(); });
      }
    }
    function wireEval(s) {
      const e = E.evaluate(def, s, related);
      const sug = st.aiSug && st.aiSug.id === s.id ? st.aiSug.s : (e.suggestion && !s.dismissed.includes(e.suggestion.id) ? e.suggestion : null);
      const setField = (k, v) => { s[k] = v; const n = el.querySelector(`[data-f="${k}"]`); if (n) n.value = v; };
      const acc = el.querySelector('[data-sacc]');
      if (acc) acc.addEventListener('click', () => {
        setField(sug.field, sug.text);
        for (const [k, v] of Object.entries(sug.fills || {})) if (!s[k] && v) setField(k, v);
        if (sug.fills && Object.keys(sug.fills).length) { const d = el.querySelector('.wsb-details'); if (d) d.open = true; }
        st.aiSug = null; changed({ s }); el.querySelector('[data-eval]').innerHTML = evalHtml(s); wireEval(s); el.querySelector(`[data-f="${sug.field}"]`).focus();
      });
      const ed = el.querySelector('[data-sedit]');
      if (ed) ed.addEventListener('click', () => { setField(sug.field, sug.text); st.aiSug = null; changed({ s }); const n = el.querySelector(`[data-f="${sug.field}"]`); n.focus(); el.querySelector('[data-eval]').innerHTML = evalHtml(s); wireEval(s); });
      const dis = el.querySelector('[data-sdis]');
      if (dis) dis.addEventListener('click', () => { if (st.aiSug && st.aiSug.id === s.id) st.aiSug = null; else s.dismissed.push(sug.id); changed({ s }); el.querySelector('[data-eval]').innerHTML = evalHtml(s); wireEval(s); const b = el.querySelector('[data-ai]') || el.querySelector('[data-f="standard"]'); if (b) b.focus(); });
      const ai = el.querySelector('[data-ai]');
      if (ai) ai.addEventListener('click', async () => {
        st.aiBusy = true; el.querySelector('[data-eval]').innerHTML = evalHtml(s); wireEval(s);
        let out = null;
        try { await settle(); out = await opts.adapter.assist({ action: 'improve', step: 'standard', target_id: s.id }); } catch { out = null; }
        if (!out || !out.suggestions || !out.suggestions.length) out = E.assistLocal(def, st.a, { target_id: s.id }, related);
        st.aiBusy = false;
        if (destroyed) return;
        st.aiSug = out.suggestions[0] ? { id: s.id, s: out.suggestions[0] } : null;
        const box = el.querySelector('[data-eval]');
        if (!box) return;
        box.innerHTML = evalHtml(s) + (!st.aiSug && out.note ? `<p class="wsb-small">${esc(out.note)}</p>` : ''); wireEval(s);
        const f = el.querySelector('[data-sacc]') || el.querySelector('[data-ai]'); if (f) f.focus();
      });
    }

    // ------------------------------------------------------------ 3b. all standards
    function standardCard(s) {
      const e = E.evaluate(def, s, related);
      return `<li class="wsb-card"><div class="wsb-card-head"><h3>${esc(s.name || 'Untitled standard')}</h3><span class="wsb-tag wsb-tag-${s.status === 'saved' ? esc(e.status) : 'draft'}">${s.status === 'saved' ? esc(STATUS[e.status]) : 'Draft'}</span></div>
<p class="wsb-small wsb-muted">${esc([catLabel(s.category), s.value, E.rolesText(s, related).join(', ')].filter(Boolean).join(' · '))}</p><p>${esc(s.standard || 'No standard written yet.')}</p>
<button type="button" class="wsb-btn wsb-btn-sm wsb-btn-secondary" data-edit="${esc(s.id)}">Edit<span class="wsb-sr">: ${esc(s.name)}</span></button></li>`;
    }
    function filtered() {
      const f = st.filters;
      return st.a.standards.filter(s => (!f.category || s.category === f.category) && (!f.role || s.roles.includes(f.role)) && (!f.value || s.value.toLowerCase() === f.value.toLowerCase())
        && (!f.status || (f.status === 'draft' ? s.status === 'draft' : s.status === 'saved' && E.evaluate(def, s, related).status === f.status)));
    }
    function filterBar() {
      const vals = [...new Set(st.a.standards.map(s => s.value).filter(Boolean))];
      const rs = [{ id: 'all', title: 'Everyone' }, { id: 'owner', title: 'Business owner' }, ...roles()].filter(r => st.a.standards.some(s => s.roles.includes(r.id)));
      const sel = (k, label, opts2) => `<div class="wsb-field wsb-filter"><label for="${pid}-f-${k}">${esc(label)}</label><select id="${pid}-f-${k}" data-filter="${k}"><option value="">All</option>${opts2.map(([v, l]) => `<option value="${esc(v)}"${st.filters[k] === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`;
      return `<div class="wsb-filters" role="group" aria-label="Filter standards">${sel('category', 'Category', def.categories.map(c => [c.id, c.label]))}${sel('role', 'Responsible role', rs.map(r => [r.id, r.title]))}${sel('value', 'Core value', vals.map(v => [v, v]))}${sel('status', 'Definition status', [...def.statuses.map(x => [x.id, x.label]), ['draft', 'Draft']])}</div>`;
    }
    function renderStandards() {
      const list = filtered();
      frame('Standards Builder', 'Your working standards', 'Every standard you’ve saved or drafted. Statuses describe how clearly each expectation is written, not how anyone is performing.',
        `${st.justSaved ? `<p class="wsb-saved-note" role="status">${esc(st.justSaved)}</p>` : ''}${st.a.standards.length ? `${filterBar()}<p class="wsb-small" role="status">Showing ${list.length} of ${st.a.standards.length}</p>${list.length ? `<ul class="wsb-cards">${list.map(standardCard).join('')}</ul>` : '<p class="wsb-muted">No standards match these filters.</p>'}` : '<p class="wsb-muted">No standards yet. Choose a category to adopt or write your first one.</p>'}`,
        `<button type="button" class="wsb-btn wsb-btn-secondary" data-go="categories">Add a standard</button><button type="button" class="wsb-btn wsb-btn-primary" data-go="results">See my results</button>`);
      st.justSaved = null;
      el.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => go('edit', { editId: b.dataset.edit })));
      el.querySelectorAll('[data-filter]').forEach(s => s.addEventListener('change', () => { st.filters[s.dataset.filter] = s.value; const k = s.dataset.filter; render(); el.querySelector(`[data-filter="${k}"]`).focus(); }));
    }

    // ------------------------------------------------------------ 4. results
    async function synthesize(sig) {
      if (!opts.adapter.synthesize || st.readOnly || st.synthBusy || st.synthTried === sig) return;
      st.synthBusy = true; st.synthTried = sig;
      try { await settle(); const out = await opts.adapter.synthesize(); if (out && out.sig === sig) st.ai = out; } catch { /* written analysis stands */ }
      st.synthBusy = false;
      if (!destroyed && st.view === 'results') render();
    }
    function analysisHtml(an, ai) {
      const d = an.dashboard;
      const tile = (n, l) => `<div class="wsb-stat"><span class="wsb-stat-n">${n}</span><span class="wsb-stat-l">${esc(l)}</span></div>`;
      return `<div class="wsb-stats" role="group" aria-label="At a glance">${tile(d.total, 'Working standards')}${tile(d.drafts, 'Drafts')}${tile(d.all_values.length ? `${d.all_values.filter(v => d.values.some(x => x.toLowerCase() === v.toLowerCase())).length} of ${d.all_values.length}` : d.values.length, d.all_values.length ? 'Core values connected' : 'Values connected')}${tile(an.findings.length, 'Patterns to review')}</div>
<div class="wsb-two"><div><h4 class="wsb-h4">By category</h4><ul class="wsb-bars">${def.categories.map(c => `<li><span>${esc(c.label)}</span><span class="wsb-barline" aria-hidden="true"><span style="width:${d.total ? Math.round((d.by_category[c.id] / d.total) * 100) : 0}%"></span></span><span>${d.by_category[c.id]}</span></li>`).join('')}</ul></div>
<div><h4 class="wsb-h4">By definition status</h4><ul class="wsb-bars">${def.statuses.map(x => `<li><span>${esc(x.label)}</span><span class="wsb-barline wsb-barline-${esc(x.id)}" aria-hidden="true"><span style="width:${d.total ? Math.round((d.by_status[x.id] / d.total) * 100) : 0}%"></span></span><span>${d.by_status[x.id]}</span></li>`).join('')}</ul></div></div>
<p class="wsb-small wsb-muted">These show how clearly your expectations are documented, not how anyone is performing.</p>
${ai && ai.summary ? `<h4 class="wsb-h4">Summary</h4><p class="wsb-measure">${esc(ai.summary)}</p><p class="wsb-small wsb-muted">Written with AI from the findings below. The findings come from fixed rules.</p>` : ''}
<h4 class="wsb-h4">Organizational Insights</h4>${an.findings.length ? an.findings.map(f => `<div class="wsb-insight"><h5>${esc(f.title)} <span class="wsb-tag ${f.kind === 'confirmed' ? 'wsb-tag-conf' : ''}">${f.kind === 'confirmed' ? 'Confirmed from your answers' : 'Potential risk'}</span></h5>
<p>${esc(f.what)}</p><p class="wsb-small"><strong>Based on:</strong> ${f.evidence.map(x => `<span class="wsb-evid">${esc(x.label)}</span>`).join(' ')}</p>
<p><strong>Potential impact:</strong> ${esc((ai && ai.implications[f.id]) || f.impact)}</p><p><strong>Recommended action:</strong> ${esc((ai && ai.recommendations[f.id]) || f.action)}</p></div>`).join('') : '<p>No patterns stand out in what you’ve saved so far.</p>'}
<h4 class="wsb-h4">Recommended Next Actions</h4><ol class="wsb-ul">${an.next_actions.map(x => `<li>${esc(x)}</li>`).join('')}</ol>`;
    }
    function renderResults() {
      const an = E.analysis(def, st.a, related);
      const sig = E.findingsSig(an);
      const ai = st.ai && st.ai.sig === sig ? st.ai : null;
      if (!ai && an.findings.length) synthesize(sig);
      const doc = E.documentData(def, st.a, related);
      frame('Standards Builder', 'Your results', '', `${saved().length ? '' : '<p class="wsb-note">Save one working standard to complete today’s action and see your analysis.</p>'}
<section class="wsb-private" aria-labelledby="${pid}-an"><h3 id="${pid}-an">Your Working Standards Analysis</h3>${st.synthBusy && !ai ? '<p class="wsb-small wsb-muted" role="status">Writing your summary…</p>' : ''}${analysisHtml(an, ai)}</section>
<section class="wsb-docwrap" aria-labelledby="${pid}-doc"><h3 id="${pid}-doc">Your ${esc(doc.title)}</h3><p class="wsb-muted wsb-measure">Your values, standards by category, insights and priorities, ready to share. Update it anytime; it changes as your standards do.</p>
<div class="wsb-two"><div class="wsb-field"><label for="${pid}-cn">Company name on the document</label><input id="${pid}-cn" type="text" maxlength="${def.limits.name}" value="${esc(st.a.doc.company_name || (related && related.business_name) || '')}" data-cn></div></div>
${AI ? AI.button('priorities', { compact: true }) : ''}<div class="wsb-field"><label for="${pid}-pr">Implementation priorities <span class="wsb-opt">(one per line; leave blank to use your recommended next actions)</span></label><textarea id="${pid}-pr" rows="3" data-pr>${esc(st.a.doc.priorities)}</textarea></div>
<div class="wsb-doctools"><button type="button" class="wsb-btn wsb-btn-quiet" data-print>Print or save as PDF</button><button type="button" class="wsb-btn wsb-btn-quiet" data-download>Download document</button><button type="button" class="wsb-btn wsb-btn-quiet" data-copy>Copy text</button><span class="wsb-muted" data-copy-msg aria-live="polite"></span></div>
<div class="wsb-doc" data-doc>${docHtml(doc)}</div></section>
${st.submitted && opts.next ? nextHtml(opts.next) : ''}`,
        `<button type="button" class="wsb-btn wsb-btn-secondary" data-go="standards">Back to my standards</button><button type="button" class="wsb-btn wsb-btn-secondary" data-go="categories">Add another standard</button>`);
      const refreshDoc = () => { el.querySelector('[data-doc]').innerHTML = docHtml(E.documentData(def, st.a, related)); };
      el.querySelector('[data-cn]').addEventListener('input', e => { st.a.doc.company_name = e.target.value; refreshDoc(); changed({ wait: 800 }); });
      el.querySelector('[data-pr]').addEventListener('input', e => { st.a.doc.priorities = e.target.value; refreshDoc(); changed({ wait: 800 }); });
      el.querySelector('[data-print]').addEventListener('click', () => printDoc(E.documentData(def, st.a, related)));
      el.querySelector('[data-download]').addEventListener('click', () => downloadDoc(E.documentData(def, st.a, related)));
      el.querySelector('[data-copy]').addEventListener('click', async () => {
        const msg = el.querySelector('[data-copy-msg]');
        try { await navigator.clipboard.writeText(E.documentText(E.documentData(def, st.a, related))); msg.textContent = 'Copied.'; } catch { msg.textContent = 'Copy didn’t work here. Select the document text and copy it.'; }
      });
      wireComplete();
    }
    function nextHtml(n) {
      const c = n.complete;
      const done = `<p class="wsb-done" role="status"><span aria-hidden="true">✓</span> ${esc((c && c.done_text) || 'Done.')}</p>`;
      return `<section class="wsb-next"><h3>${esc(n.heading || 'What’s next')}</h3>${n.body ? `<p>${esc(n.body)}</p>` : ''}
<div class="wsb-row">${c ? `<span data-complete-box>${c.completed ? done : `<button type="button" class="wsb-btn wsb-btn-primary" data-complete>${esc(c.label)}</button>`}</span>` : ''}
${(n.actions || []).map((a2, i) => `<a class="wsb-btn ${i || c ? 'wsb-btn-secondary' : 'wsb-btn-primary'}" href="${esc(a2.href)}">${esc(a2.label)}</a>`).join(' ')}</div>
<p class="wsb-error" data-complete-error role="alert" hidden></p></section>`;
    }
    function wireComplete() {
      const c = opts.next && opts.next.complete;
      const btn = el.querySelector('[data-complete]');
      if (!c || !btn) return;
      const err = el.querySelector('[data-complete-error]');
      btn.addEventListener('click', async () => {
        btn.disabled = true; btn.textContent = 'Saving…'; err.hidden = true;
        try { await c.run(); c.completed = true; el.querySelector('[data-complete-box]').innerHTML = `<p class="wsb-done" role="status"><span aria-hidden="true">✓</span> ${esc(c.done_text || 'Done.')}</p>`; }
        catch (e) { btn.disabled = false; btn.textContent = c.label; err.hidden = false; err.textContent = isReadOnlyError(e) ? 'Preview: days aren’t marked complete here.' : `${(e && e.message) || 'That didn’t save.'} Try again.`; }
      });
    }

    function render() {
      if (destroyed) return;
      ({ friction: renderFriction, categories: renderCategories, library: renderLibrary, edit: renderEdit, standards: renderStandards, results: renderResults }[st.view] || renderFriction)();
    }
    (async () => {
      try {
        const s = await opts.adapter.load();
        if (destroyed) return;
        st.server = s;
        st.a = E.normalize(def, s && s.answers ? s.answers : {});
        st.submitted = !!(s && s.submitted_at);
        st.view = st.submitted ? 'results' : st.a.standards.length ? 'standards' : st.a.step === 'categories' ? 'categories' : 'friction';
        render();
      } catch (e) {
        if (isReadOnlyError(e)) { st.readOnly = true; render(); return; }
        el.innerHTML = `<div class="wsb-error" role="alert"><p>${esc((e && e.message) || 'This tool couldn’t load.')}</p></div>`;
      }
    })();
    function destroy() { destroyed = true; detachAi(); clearTimeout(save.timer); clearTimeout(save.debounce); }
    return { destroy, getAnswers: () => clone(st.a), flush: settle };
  }

  // ------------------------------------------------------------ the Company Working Standards document
  function docHtml(doc) {
    if (!doc) return '';
    const date = (() => { try { return new Date(doc.date).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }); } catch { return ''; } })();
    return `<header class="wsb-doc-head">${doc.company ? `<p class="wsb-doc-biz">${esc(doc.company)}</p>` : ''}<h4 class="wsb-doc-title">${esc(doc.title)}</h4><p class="wsb-doc-date">${esc(date)}</p></header>
${doc.values.length ? `<h5>Core Values and Observable Behaviors</h5>${doc.values.map(v => `<div class="wsb-doc-value"><h6>${esc(v.name)}</h6>${v.definition ? `<p class="wsb-doc-def">${esc(v.definition)}</p>` : ''}${v.behaviors.length ? `<ul>${v.behaviors.map(b => `<li>${esc(b)}</li>`).join('')}</ul>` : ''}</div>`).join('')}` : ''}
<h5>Working Standards</h5>${doc.categories.length ? doc.categories.map(c => `<h6 class="wsb-doc-cat">${esc(c.label)}</h6>${c.standards.map(s => `<div class="wsb-doc-std"><p class="wsb-doc-name">${esc(s.name)}</p><p>${esc(s.standard)}</p><dl>
${s.roles.length ? `<div><dt>Responsible</dt><dd>${esc(s.roles.join(', '))}</dd></div>` : ''}${s.trigger ? `<div><dt>When</dt><dd>${esc(s.trigger)}</dd></div>` : ''}${s.success ? `<div><dt>Success criteria</dt><dd>${esc(s.success)}</dd></div>` : ''}${s.exception ? `<div><dt>Exceptions and escalation</dt><dd>${esc(s.exception)}</dd></div>` : ''}</dl></div>`).join('')}`).join('') : '<p class="wsb-doc-empty">No saved standards yet.</p>'}
${doc.insights.length ? `<h5>Organizational Insights</h5><ul>${doc.insights.map(i => `<li><strong>${esc(i.title)}${i.kind === 'potential' ? ' (potential)' : ''}.</strong> ${esc(i.what)}</li>`).join('')}</ul>` : ''}
${doc.priorities.length ? `<h5>Implementation Priorities</h5><ol>${doc.priorities.map(p => `<li>${esc(p)}</li>`).join('')}</ol>` : ''}`;
  }
  const DOC_CSS = `body{font-family:Georgia,'Times New Roman',serif;color:#0E2B3A;max-width:46rem;margin:2rem auto;padding:0 1rem;line-height:1.55}
.wsb-doc-biz{font-family:Helvetica,Arial,sans-serif;letter-spacing:.14em;text-transform:uppercase;font-size:.8rem;color:#00606F;margin:0}.wsb-doc-title{font-size:2rem;font-weight:400;margin:.2rem 0 0}.wsb-doc-date{font-family:Helvetica,Arial,sans-serif;font-size:.85rem;color:#5b6670;margin:0 0 1rem}
h5{font-family:Helvetica,Arial,sans-serif;font-size:.85rem;letter-spacing:.12em;text-transform:uppercase;color:#00606F;margin:1.6rem 0 .4rem;border-bottom:1px solid #E8E0D4;padding-bottom:.3rem}
h6{font-size:1.2rem;font-weight:400;margin:1rem 0 .2rem}p,li,dd,dt{font-family:Helvetica,Arial,sans-serif;font-size:.95rem;color:#24323B}.wsb-doc-def{font-style:italic}.wsb-doc-name{font-weight:700;margin-bottom:.1rem}
.wsb-doc-std{break-inside:avoid;margin:.6rem 0 1rem}dl{margin:.3rem 0;display:grid;gap:.2rem}dt{font-weight:700;font-size:.8rem}dd{margin:0 0 .2rem}`;
  function printDoc(doc) {
    const prev = document.querySelector('.wsb-print-root'); if (prev) prev.remove();
    const holder = document.createElement('div');
    holder.className = 'wsb-print-root wsb';
    holder.innerHTML = `<div class="wsb-print wsb-doc">${docHtml(doc)}</div>`;
    document.body.appendChild(holder);
    document.documentElement.classList.add('wsb-printing');
    const done = () => { document.documentElement.classList.remove('wsb-printing'); holder.remove(); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    window.print();
  }
  function downloadDoc(doc) {
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(doc.title)}${doc.company ? ` · ${esc(doc.company)}` : ''}</title><style>${DOC_CSS}</style></head><body>${docHtml(doc)}</body></html>`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
    a.download = `${(doc.company || 'company').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'company'}-working-standards.html`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // Admin: read-only view of a member's standards.
  function mountReadOnly(el, { definition: def, response, related, engine: eng } = {}) {
    const E = eng || engine();
    const resp = response || {};
    const status = { not_started: 'Not started', in_progress: 'In progress', completed: 'Daily action complete' }[resp.status] || resp.status || '';
    el.classList.add('wsb', 'wsb-readonly');
    el.innerHTML = `<p>${esc(def.title)} · version ${esc(resp.tool_version || def.version)} · <strong>${esc(status)}</strong></p><div class="wsb-doc">${docHtml(E.documentData(def, resp.answers || {}, related))}</div>`;
  }

  T.tools['working-standards'] = { id: 'working-standards', schema_version: 1, mount, mountReadOnly, docHtml };
})(typeof self !== 'undefined' ? self : this);
