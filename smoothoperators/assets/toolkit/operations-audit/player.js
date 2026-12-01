/* Omi Toolkit · Operations Audit player (schema version 1).
   One player for every host: the Smooth Operators Tool Player, a standalone
   sales page, or anything else. The host supplies the definition, the context
   ('reset' or 'standalone') and an adapter that saves against the
   participant's assignment. Requires engine.js to be loaded first.

   OmiToolkit.tools['operations-audit'].mount(el, {
     definition, context, adapter, onChange(state), onComplete(state), showPrint, timeZone,
     next: { heading, body, actions: [{ label, href }] },            // optional: after the results
     solutions: { intro_title, intro, map: { 'checklist.mission': { day, also, partial } | { note } } } })  // optional
   adapter: load() · save(answers) · completeSection(id, answers) · submit(answers) · setFocus(focus|null)
     Each returns a Promise of the saved state:
     { status, tool_version, answers, section_completed_at: { checklist, clarity }, submitted_at, results, focus_gap }
     Reject with an Error whose .code is 'read_only' or 'preview_read_only' when the host can't save. */
(function (root) {
  'use strict';
  const T = (root.OmiToolkit = root.OmiToolkit || {});
  T.tools = T.tools || {};
  const engine = () => (T.engines || {})['operations-audit'];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clone = o => JSON.parse(JSON.stringify(o || {}));
  const isReadOnlyError = e => e && (e.code === 'read_only' || e.code === 'preview_read_only');
  let seq = 0;

  function fmtDate(iso, tz) {
    if (!iso) return '';
    try { return new Date(iso).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: tz || undefined }); } catch { return String(iso); }
  }

  // ------------------------------------------------------------------ player
  function mount(el, opts) {
    const E = opts.engine || engine();
    if (!E) throw new Error('Load engine.js before player.js');
    const def = opts.definition;
    const ctxId = E.contextFor(def, opts.context).id;
    const adapter = opts.adapter;
    const pid = `ota${++seq}`;
    const st = { step: 'checklist', answers: E.normalize(def, {}), server: null, readOnly: false, localResults: null };
    const save = { inflight: null, dirty: false, attempt: 0, timer: null, status: 'idle', message: '' };
    let destroyed = false;

    el.classList.add('ota');
    el.innerHTML = `<p class="ota-loading" role="status">Loading your audit…</p>`;

    const publicState = () => {
      const s = st.server || {};
      return { tool_id: def.id, tool_version: def.version, status: s.status || E.deriveStatus(st.answers, null),
        answers: clone(st.answers), section_completed_at: s.section_completed_at || {}, submitted_at: s.submitted_at || null,
        results: s.results || st.localResults || null, focus_gap: s.focus_gap || null, read_only: st.readOnly };
    };
    const changed = () => { if (opts.onChange) try { opts.onChange(publicState()); } catch { /* host error */ } };

    function apply(server, { keepAnswers = false } = {}) {
      if (!server) return;
      st.server = server;
      if (!keepAnswers) st.answers = E.normalize(def, server.answers);
      changed();
    }

    // ------------------------------------------------------------ autosave
    function setSave(status, message) {
      save.status = status; save.message = message || '';
      const box = el.querySelector('[data-save]');
      if (!box) return;
      const text = {
        idle: '', saving: 'Saving…', saved: 'All answers saved.',
        error: 'Your last answer didn’t save. ', readonly: 'Preview: answers aren’t saved.',
      }[status];
      box.className = `ota-save ota-save-${status}`;
      box.innerHTML = esc(text) + (status === 'error' ? `<button type="button" class="ota-link" data-retry>Retry now</button>` : '');
      const r = box.querySelector('[data-retry]');
      if (r) r.addEventListener('click', () => { save.attempt = 0; flush(); });
    }
    function queueSave() {
      if (st.readOnly) { setSave('readonly'); return; }
      save.dirty = true;
      if (!save.inflight) flush();
    }
    function flush() {
      if (destroyed || !save.dirty || save.inflight) return;
      clearTimeout(save.timer);
      save.dirty = false;
      setSave('saving');
      const snapshot = clone(st.answers);
      save.inflight = adapter.save(snapshot).then(s => {
        save.attempt = 0;
        apply(s, { keepAnswers: true });
        if (!save.dirty) setSave('saved');
      }, e => {
        if (isReadOnlyError(e)) { st.readOnly = true; setSave('readonly'); return; }
        save.dirty = true;
        save.attempt++;
        setSave('error', e && e.message);
        save.timer = setTimeout(flush, Math.min(30000, 2000 * 2 ** (save.attempt - 1)));
      }).finally(() => {
        save.inflight = null;
        if (save.dirty && save.status !== 'error') flush();
      });
    }
    async function settle() { while (save.inflight) { try { await save.inflight; } catch { /* handled */ } } }

    // ------------------------------------------------------------- shared bits
    const cl = def.sections.find(s => s.id === 'checklist');
    const cq = def.sections.find(s => s.id === 'clarity');
    const qid = (section, item) => `${pid}-${section}-${item}`;
    const toolbar = () => opts.showPrint === false ? '' : `<div class="ota-toolbar">
<button type="button" class="ota-btn ota-btn-quiet" data-print="checklist">Print Checklist</button>
<button type="button" class="ota-btn ota-btn-quiet" data-print="full">Print Operations Audit</button></div>`;
    const stepHead = (s) => `<p class="ota-step">Step ${esc(s.step)}</p><h2 class="ota-title" tabindex="-1">${esc(s.title)}</h2><p class="ota-instructions">${esc(s.instructions)}</p>`;
    function wireCommon() {
      el.querySelectorAll('[data-print]').forEach(b => b.addEventListener('click', () => print(def, b.dataset.print)));
    }
    function focusTitle() { const h = el.querySelector('.ota-title, .ota-profile-name'); if (h) h.focus({ preventScroll: false }); }

    // Missing-answer summary: names the items and moves focus to the first one.
    function showMissing(sectionId, missing) {
      const box = el.querySelector('[data-missing]');
      const items = sectionId === 'checklist' ? E.checklistItems(def) : E.clarityQuestions(def);
      const named = missing.map(id => items.find(i => i.id === id));
      el.querySelectorAll('.ota-q').forEach(f => markMissing(f, missing.includes(f.dataset.item)));
      box.hidden = false;
      box.innerHTML = `<p><strong>${missing.length === 1 ? 'One question still needs an answer' : `${missing.length} questions still need an answer`}:</strong></p>
<ul>${named.map(i => `<li><a href="#${qid(sectionId, i.id)}" data-jump="${esc(i.id)}">${esc(i.label)}</a></li>`).join('')}</ul>`;
      box.querySelectorAll('[data-jump]').forEach(a => a.addEventListener('click', ev => { ev.preventDefault(); focusItem(sectionId, a.dataset.jump); }));
      focusItem(sectionId, missing[0]);
    }
    function markMissing(fs, on) {
      fs.classList.toggle('ota-invalid', on);
      const err = fs.querySelector('.ota-err');
      if (err) err.hidden = !on;
    }
    function focusItem(sectionId, id) {
      const fs = document.getElementById(qid(sectionId, id));
      if (!fs) return;
      const input = fs.querySelector('input:not([disabled])');
      fs.scrollIntoView({ block: 'center' });
      if (input) input.focus({ preventScroll: true });
    }
    function clearMissingIfDone(sectionId) {
      const box = el.querySelector('[data-missing]');
      if (!box || box.hidden) return;
      const v = E.validateSection(def, st.answers, sectionId);
      el.querySelectorAll('.ota-q').forEach(f => { if (!v.missing.includes(f.dataset.item)) markMissing(f, false); });
      if (v.complete) { box.hidden = true; box.innerHTML = ''; }
    }

    // ------------------------------------------------------------ checklist
    function renderChecklist() {
      const area = a => `<section class="ota-area" aria-labelledby="${pid}-area-${a.id}"><h3 id="${pid}-area-${a.id}">${esc(a.title)}</h3>
${a.items.map(item => checklistItem(item)).join('')}</section>`;
      el.innerHTML = `${toolbar()}${stepHead(cl)}
<p class="ota-progress" data-progress></p>
<div class="ota-missing" data-missing role="alert" hidden></div>
<form class="ota-form" novalidate>${cl.areas.map(area).join('')}
<div class="ota-actions"><button type="submit" class="ota-btn ota-btn-primary">Continue to Clarity Check</button><p class="ota-save" data-save role="status" aria-live="polite"></p></div>
<p class="ota-action-error" data-action-error role="alert" hidden></p></form>`;
      wireCommon();
      el.querySelector('form').addEventListener('change', e => {
        const input = e.target;
        if (!input.matches('input[type=radio]')) return;
        st.answers.checklist[input.dataset.item] = input.value;
        st.answers = E.normalize(def, st.answers);
        refreshChecklist();
        clearMissingIfDone('checklist');
        queueSave();
      });
      el.querySelector('form').addEventListener('submit', async e => {
        e.preventDefault();
        const v = E.validateSection(def, st.answers, 'checklist');
        if (!v.complete) { showMissing('checklist', v.missing); return; }
        await advance(() => adapter.completeSection('checklist', clone(st.answers)), 'clarity', e.submitter || el.querySelector('[type=submit]'));
      });
      refreshChecklist();
      setSave(st.readOnly ? 'readonly' : save.status === 'error' ? 'error' : 'idle');
    }
    function checklistItem(item) {
      const id = qid('checklist', item.id);
      const opts = E.optionsFor(def, item);
      const cur = st.answers.checklist[item.id];
      const hasNa = item.not_applicable && item.not_applicable.allowed;
      return `<fieldset class="ota-q" id="${id}" data-item="${esc(item.id)}">
<legend class="ota-q-text">${esc(item.question)}</legend>
${item.condition ? `<p class="ota-q-note" data-note></p>` : ''}
<div class="ota-seg${hasNa ? ' ota-seg-na' : ''}">${opts.map(o => `<label class="ota-opt"><input type="radio" name="${id}" value="${esc(o.id)}" data-item="${esc(item.id)}"${cur === o.id ? ' checked' : ''}><span class="ota-opt-label">${esc(o.label)}</span>${o.id === 'not_applicable_yet' && hasNa ? ` <span class="ota-opt-hint">${esc(item.not_applicable.hint)}</span>` : ''}</label>`).join('')}</div>
<p class="ota-err" hidden>Choose an answer for ${esc(item.label)}.</p></fieldset>`;
    }
    function refreshChecklist() {
      let answered = 0, open = 0;
      for (const item of E.checklistItems(def)) {
        const fs = document.getElementById(qid('checklist', item.id));
        const state = E.itemState(def, st.answers, item);
        if (state === 'open') { open++; if (st.answers.checklist[item.id]) answered++; }
        if (!fs || !item.condition) continue;
        const note = fs.querySelector('[data-note]');
        fs.hidden = state === 'excluded';
        fs.disabled = state === 'pending';
        fs.classList.toggle('ota-pending', state === 'pending');
        if (note) note.textContent = state === 'pending' ? item.condition.pending_note : '';
        if (state !== 'open') fs.querySelectorAll('input').forEach(i => { i.checked = false; });
        let skipped = fs.nextElementSibling && fs.nextElementSibling.matches('[data-skipped]') ? fs.nextElementSibling : null;
        if (state === 'excluded' && !skipped) fs.insertAdjacentHTML('afterend', `<p class="ota-skipped" data-skipped>${esc(item.condition.excluded_note)}</p>`);
        if (state !== 'excluded' && skipped) skipped.remove();
      }
      const p = el.querySelector('[data-progress]');
      if (p) p.textContent = `${answered} of ${open} answered`;
    }

    // -------------------------------------------------------------- clarity
    function renderClarity() {
      el.innerHTML = `${toolbar()}${stepHead(cq)}
<p class="ota-progress" data-progress></p>
<div class="ota-missing" data-missing role="alert" hidden></div>
<form class="ota-form" novalidate>${cq.questions.map(q => {
        const id = qid('clarity', q.id);
        return `<fieldset class="ota-q ota-cq" id="${id}" data-item="${esc(q.id)}">
<legend class="ota-q-text"><span class="ota-q-area">${esc(q.label)}</span> ${esc(q.question)}</legend>
<div class="ota-cards">${q.options.map(o => `<label class="ota-card"><input type="radio" name="${id}" value="${esc(o.id)}" data-item="${esc(q.id)}"${st.answers.clarity[q.id] === o.id ? ' checked' : ''}><span>${esc(o.text)}</span></label>`).join('')}</div>
<p class="ota-err" hidden>Choose the answer that fits best for ${esc(q.label)}.</p></fieldset>`;
      }).join('')}
<div class="ota-actions"><button type="button" class="ota-btn ota-btn-secondary" data-back>Back to Checklist</button>
<button type="submit" class="ota-btn ota-btn-primary">See My Results</button><p class="ota-save" data-save role="status" aria-live="polite"></p></div>
<p class="ota-action-error" data-action-error role="alert" hidden></p></form>`;
      wireCommon();
      const progress = () => { el.querySelector('[data-progress]').textContent = `${Object.keys(st.answers.clarity).length} of ${cq.questions.length} answered`; };
      progress();
      el.querySelector('form').addEventListener('change', e => {
        if (!e.target.matches('input[type=radio]')) return;
        st.answers.clarity[e.target.dataset.item] = e.target.value;
        progress();
        clearMissingIfDone('clarity');
        queueSave();
      });
      el.querySelector('[data-back]').addEventListener('click', () => { st.step = 'checklist'; renderChecklist(); focusTitle(); });
      el.querySelector('form').addEventListener('submit', async e => {
        e.preventDefault();
        const c = E.validateSection(def, st.answers, 'checklist');
        if (!c.complete) { st.step = 'checklist'; renderChecklist(); showMissing('checklist', c.missing); return; }
        const v = E.validateSection(def, st.answers, 'clarity');
        if (!v.complete) { showMissing('clarity', v.missing); return; }
        await advance(() => adapter.submit(clone(st.answers)), 'results', e.submitter || el.querySelector('[type=submit]'));
      });
      setSave(st.readOnly ? 'readonly' : save.status === 'error' ? 'error' : 'idle');
    }

    // Moves to the next step after the host has saved it. Retrying is safe.
    async function advance(call, next, btn) {
      const errBox = el.querySelector('[data-action-error]');
      const label = btn ? btn.textContent : '';
      if (btn) { btn.disabled = true; btn.textContent = 'Saving…'; }
      errBox.hidden = true;
      await settle();
      try {
        if (!st.readOnly) apply(await call());
      } catch (e) {
        if (!isReadOnlyError(e)) {
          if (btn) { btn.disabled = false; btn.textContent = label; }
          errBox.hidden = false;
          errBox.innerHTML = `${esc((e && e.message) || 'That didn’t save.')} Your answers are still here. <button type="button" class="ota-link" data-again>Try again</button>`;
          errBox.querySelector('[data-again]').addEventListener('click', () => advance(call, next, btn));
          return;
        }
        st.readOnly = true;
      }
      if (next === 'results' && (st.readOnly || !(st.server && st.server.results))) st.localResults = E.computeResults(def, st.answers, ctxId);
      st.step = next;
      render();
      focusTitle();
      if (next === 'results' && opts.onComplete) try { opts.onComplete(publicState()); } catch { /* host error */ }
    }

    // -------------------------------------------------------------- results
    function renderResults() {
      const s = st.server || {};
      const r = s.results || st.localResults || E.computeResults(def, st.answers, ctxId);
      // The saved insights (same as the admin view); computed locally in preview or for older results.
      const insights = (r && r.insights) || (E.insights ? E.insights(def, st.answers, ctxId) : null);
      el.innerHTML = `${toolbar()}${resultsHtml(def, r, { pid, focus: s.focus_gap || null, focusEditable: true, readOnly: st.readOnly, solutions: opts.solutions, insights, dayTitles: opts.dayTitles }).replace('<!--ota-next-->', nextHtml(r, s.focus_gap || null, opts.next, pid, opts.solutions))}`;
      wireCommon();
      const form = el.querySelector('[data-focus]');
      if (!form) return;
      const msg = form.querySelector('[data-focus-status]');
      const refreshNext = focus => { const box = el.querySelector('[data-next-focus]'); if (box) box.innerHTML = focusLine(r, focus, opts.solutions); };
      async function saveFocus(v) {
        const focus = v ? { section: v.split('.')[0], item: v.split('.')[1] } : null;
        refreshNext(focus);
        if (st.readOnly) { msg.textContent = 'Preview: your focus isn’t saved.'; return; }
        msg.textContent = 'Saving…';
        try { apply(await adapter.setFocus(focus), { keepAnswers: true }); msg.textContent = focus ? 'Focus saved. See What’s next below.' : 'Focus cleared.'; }
        catch (x) {
          if (isReadOnlyError(x)) { st.readOnly = true; msg.textContent = 'Preview: your focus isn’t saved.'; return; }
          msg.innerHTML = `${esc((x && x.message) || 'That didn’t save.')} <button type="button" class="ota-link" data-refocus>Try again</button>`;
          msg.querySelector('[data-refocus]').addEventListener('click', () => saveFocus(v));
        }
      }
      form.addEventListener('change', e => { if (e.target.matches('input[type=radio]')) saveFocus(e.target.value); });
    }

    function render() {
      if (destroyed) return;
      if (st.step === 'results') renderResults();
      else if (st.step === 'clarity') renderClarity();
      else renderChecklist();
    }

    // ----------------------------------------------------------------- load
    (async () => {
      try {
        const s = await adapter.load();
        if (destroyed) return;
        apply(s);
        const done = s && (s.status === 'completed' || s.submitted_at);
        st.step = done ? 'results' : (s && s.section_completed_at && s.section_completed_at.checklist ? 'clarity' : 'checklist');
        render();
      } catch (e) {
        if (isReadOnlyError(e)) { st.readOnly = true; render(); return; }
        el.innerHTML = `<div class="ota-action-error" role="alert"><p>${esc((e && e.message) || 'The audit couldn’t load.')}</p><button type="button" class="ota-btn ota-btn-secondary" data-reload>Try again</button></div>`;
        el.querySelector('[data-reload]').addEventListener('click', () => { destroy(); mount(el, opts); });
      }
    })();

    function destroy() { destroyed = true; clearTimeout(save.timer); }
    return { destroy, getState: publicState, flush: settle };
  }

  // ------------------------------------------------------------- results html
  // Profile first, then the six clarity answers, then the full checklist breakdown,
  // then the recommendations and the optional focus choice.
  function resultsHtml(def, r, { pid = `ota${++seq}`, focus = null, focusEditable = false, readOnly = false, solutions = null, insights = null, dayTitles = null } = {}) {
    const focusRef = focus ? `${focus.section}.${focus.item}` : '';
    const flag = sev => sev ? `<span class="ota-flag ota-flag-${sev}">${sev === 'high' ? 'Gap' : 'Partial gap'}</span>` : '';
    const gapFor = (section, item) => r.gaps.find(g => g.section === section && g.item === item);
    const profile = r.profile;
    const clarity = r.clarity.responses.map(c => {
      const g = gapFor('clarity', c.id);
      return `<li class="ota-res-item${g ? ' is-flagged' : ''}"><p class="ota-res-area">${esc(c.label)} ${flag(g && g.severity)}</p>
<p class="ota-res-q">${esc(c.question)}</p><p class="ota-res-a">${c.text ? esc(c.text) : '<em>Unanswered</em>'}</p></li>`;
    }).join('');
    const statusLabel = it => it.status === 'excluded' ? 'Skipped' : it.status === 'unanswered' ? 'Unanswered' : it.answer_label;
    const checklist = r.checklist.areas.map(a => `<div class="ota-res-area-block"><h4>${esc(a.summary)}</h4>
<p class="ota-res-sum ota-muted">${a.earned} of ${a.possible} points</p>
<ul class="ota-res-checks">${a.items.map(it => {
      const g = gapFor('checklist', it.id);
      return `<li class="ota-check ota-check-${esc(it.status)}"><span class="ota-check-label">${esc(it.label)}</span><span class="ota-check-ans">${esc(statusLabel(it))}</span>${flag(g && g.severity)}</li>`;
    }).join('')}</ul></div>`).join('');
    const rec = r.recommendations;
    // A host solutions map puts a short "Day 3" beside each focus choice (full detail in What's next).
    const map = solutions && solutions.map ? solutions.map : null;
    const recs = r.no_gaps ? `<p class="ota-nogaps">No gaps flagged in this audit.</p>`
      : `${rec.intro ? `<p>${esc(rec.intro)}</p>` : ''}<ol class="ota-recs">${rec.groups.map(g => `<li><h4>${esc(g.label)}</h4>
<ul>${g.gaps.map(x => `<li>${esc(x.label)} <span class="ota-muted">· ${x.section === 'checklist' ? esc(x.answer_label) : `Clarity Check, ${x.severity === 'high' ? 'gap' : 'partial gap'}`}</span></li>`).join('')}</ul></li>`).join('')}</ol>
${rec.all_groups.length > rec.groups.length ? `<p class="ota-muted">Every flagged item is listed in the full results above.</p>` : ''}`;
    const dayTag = g => map && map[g.ref] ? `<span class="ota-sol-day">${esc(map[g.ref].short || map[g.ref].day || '')}</span>` : '';
    const intro = map && (solutions.intro_title || solutions.intro)
      ? `<p class="ota-sol-intro">${solutions.intro_title ? `<strong>${esc(solutions.intro_title)}</strong> ` : ''}${esc(solutions.intro || '')}</p>` : '';
    let focusHtml = '';
    if (!r.no_gaps) {
      if (focusEditable) {
        const name = `${pid}-focus`;
        focusHtml = `<form class="ota-focus" data-focus><fieldset><legend><h3 class="ota-h3">Choose one gap to focus on first <span class="ota-muted">(optional)</span></h3></legend>
${intro}
${r.gaps.map(g => `<label class="ota-opt ota-opt-row"><input type="radio" name="${name}" value="${esc(g.ref)}"${focusRef === g.ref ? ' checked' : ''}><span>${esc(g.label)} <span class="ota-muted">· ${esc(g.area)}</span></span>${dayTag(g)}</label>`).join('')}
<label class="ota-opt ota-opt-row"><input type="radio" name="${name}" value=""${focusRef ? '' : ' checked'}><span>No focus for now</span></label>
</fieldset><p class="ota-save" data-focus-status role="status" aria-live="polite">${readOnly ? 'Preview: your focus isn’t saved.' : ''}</p></form>`;
      } else if (focus) {
        const g = r.gaps.find(x => x.ref === focusRef);
        focusHtml = `<h3>Focus gap</h3><p>${esc(g ? `${g.label} · ${g.area}` : focus.label || focusRef)}</p>`;
      }
    }
    return `<section class="ota-results">
<p class="ota-step">Your Operator Profile</p>
<h2 class="ota-profile-name" tabindex="-1">${profile ? esc(profile.name) : 'Not scored yet'}</h2>
${profile ? `<p class="ota-profile-desc">${esc(profile.description)}</p>` : ''}
${insights ? insightsHtml(insights, dayTitles) : ''}
<p class="ota-def">${esc(r.definition_text)}</p>
${insights ? '' : `<h3>${esc(rec.heading)}</h3>${recs}`}
${focusHtml}
<!--ota-next-->
<details class="ota-all"${insights ? '' : ' open'}><summary>See all your answers</summary>
<h3>Clarity Check <span class="ota-muted">· ${r.clarity.total} of ${r.clarity.max}</span></h3>
<ol class="ota-res-list">${clarity}</ol>
<h3>Operations Checklist <span class="ota-muted">· ${r.checklist.total.earned} of ${r.checklist.total.possible} points</span></h3>
<p class="ota-res-sum">${esc(r.checklist.total.summary)}</p>
${checklist}
</details>
</section>`;
  }

  // What Your Answers Reveal: a lead insight and up to two supporting ones.
  // dayTitles ({ 5: 'Decision Authority' }) lets a host name the days it links to.
  function connectsText(it, dayTitles) {
    const n = it.day_numbers || [];
    if (dayTitles && n.length && n.length <= 2 && n.every(d => dayTitles[d])) {
      return `In the Reset, this connects to ${n.map(d => `Day ${d} · ${dayTitles[d]}`).join(' and ')}.`;
    }
    return it.connects || '';
  }
  function insightsHtml(ins, dayTitles) {
    const L = ins.labels || {};
    const card = it => `<article class="ota-insight ota-insight-${esc(it.role)}"><h4>${esc(it.title)}</h4>
<p><strong>${esc(L.saw || 'What we saw')}:</strong> ${esc(it.saw)}</p>
<p><strong>${esc(L.creating || 'What this may be creating')}:</strong> ${esc(it.creating)}</p>
<p><strong>${esc(L.check || 'Check this against your week')}:</strong> ${esc(it.check)}</p>
<p><strong>${esc(L.start || 'Start here')}:</strong> ${esc(it.start)}${connectsText(it, dayTitles) ? ` ${esc(connectsText(it, dayTitles))}` : ''}</p></article>`;
    const [lead, ...rest] = ins.items;
    return `<div class="ota-insights"><h3>${esc(ins.heading)}</h3>${ins.intro ? `<p class="ota-insights-intro">${esc(ins.intro)}</p>` : ''}
${lead ? card(lead) : ''}${rest.length ? `<p class="ota-also">Also worth a look</p>${rest.map(card).join('')}` : ''}</div>`;
  }

  // ------------------------------------------------------------- what's next
  // After the results: confirms the chosen focus and, when the host supplies
  // them (opts.next = { heading, body, actions: [{ label, href }] }), the next steps.
  // Solutions map entries: { day: 'Day 12', also: 'Days 6, 11, 13–14', partial: true } or { note: '…' }.
  function solutionText(m) {
    if (!m) return '';
    if (m.note) return m.note;
    const more = m.also ? `, more on ${m.also}` : '';
    return m.partial ? `We begin this on ${m.day}${more}` : `Solution on ${m.day}${more}`;
  }
  function focusLine(r, focus, solutions) {
    if (r.no_gaps) return '';
    if (!focus) return '<p>Not sure where to begin? Pick one gap above as your starting point. You can change it anytime.</p>';
    const ref = `${focus.section}.${focus.item}`;
    const g = r.gaps.find(x => x.ref === ref);
    const group = (r.recommendations.all_groups || []).find(x => x.gaps.some(y => y.ref === ref));
    const m = solutions && solutions.map ? solutions.map[ref] : null;
    return `<p>Your starting point: <strong>${esc(g ? g.label : focus.label || focus.item)}</strong>${group ? ` <span class="ota-muted">(${esc(group.label)})</span>` : ''}.${m ? ` ${esc(solutionText(m))}.` : ''} Keep it in mind as you work through what comes next.</p>`;
  }
  function nextHtml(r, focus, next, pid, solutions) {
    const line = focusLine(r, focus, solutions);
    if (!next && !line) return '';
    const n = next || {};
    const actions = (n.actions || []).map((a, i) => `<a class="ota-btn ${i === 0 ? 'ota-btn-primary' : 'ota-btn-secondary'}" href="${esc(a.href)}">${esc(a.label)}</a>`).join('');
    return `<section class="ota-next" aria-labelledby="${pid}-next-h"><h3 id="${pid}-next-h">${esc(n.heading || 'What’s next')}</h3>
<div data-next-focus>${line}</div>${n.body ? `<p>${esc(n.body)}</p>` : ''}${actions ? `<div class="ota-actions ota-next-actions">${actions}</div>` : ''}</section>`;
  }

  // ------------------------------------------------------------ read-only view
  // For admin profiles: every response and tally, Unanswered kept apart from No,
  // read against the participant's definition version.
  function mountReadOnly(el, { definition: def, response, context, timeZone, engine: eng } = {}) {
    const E = eng || engine();
    const resp = response || {};
    const answers = E.normalize(def, resp.answers);
    const r = resp.results || E.computeResults(def, answers, context);
    const sum = E.checklistSummary(def, answers);
    const cs = E.clarityScore(def, answers);
    const done = resp.section_completed_at || {};
    const status = resp.status || E.deriveStatus(answers, resp.submitted_at);
    const part = (label, at, started) => `<li><strong>${label}:</strong> ${at ? `Completed ${esc(fmtDate(at, timeZone))}` : started ? 'In progress' : 'Not started'}</li>`;
    const statusText = { not_started: 'Not started', in_progress: 'In progress', completed: 'Completed' }[status] || status;
    const focusRef = resp.focus_gap ? `${resp.focus_gap.section}.${resp.focus_gap.item}` : '';
    const focusGap = focusRef ? (r.gaps || []).find(g => g.ref === focusRef) : null;
    const label = it => it.status === 'excluded' ? 'Skipped (no written SOPs)' : it.status === 'unanswered' ? 'Unanswered' : it.answer_label;
    el.classList.add('ota', 'ota-readonly');
    el.innerHTML = `<div class="ota-ro">
<p class="ota-ro-meta">${esc(def.title)} · version ${esc(resp.tool_version || def.version)} · <strong>${esc(statusText)}</strong>${resp.submitted_at ? ` · submitted ${esc(fmtDate(resp.submitted_at, timeZone))}` : ''}</p>
<ul class="ota-ro-parts">${part('Part 1 · Operations Checklist', done.checklist, Object.keys(answers.checklist).length)}${part('Part 2 · Clarity Check', done.clarity, Object.keys(answers.clarity).length)}</ul>
${resp.submitted_at && r.profile ? `<p class="ota-ro-profile"><strong>${esc(r.profile.name)}</strong> · Clarity Check ${r.clarity.total} of ${r.clarity.max}</p>` : ''}
${(() => { const ins = (resp.results && resp.results.insights) || (E.insights && resp.submitted_at ? E.insights(def, answers, context) : null); return ins && ins.items.length ? `<p><strong>${esc(ins.heading)}${ins.version ? ` (rules v${esc(ins.version)})` : ''}:</strong></p><ul class="ota-ro-insights">${ins.items.map(it => `<li><strong>${esc(it.role === 'lead' ? 'Lead' : 'Also')}:</strong> ${esc(it.title)} <span class="ota-muted">· ${esc(it.id)} · from ${esc(it.triggers.join(', ') || 'no gaps')}</span></li>`).join('')}</ul>` : ''; })()}
${focusRef ? `<p><strong>Focus gap:</strong> ${esc(focusGap ? `${focusGap.label} · ${focusGap.area}` : (resp.focus_gap.label || focusRef))}</p>` : ''}
<h4>Operations Checklist · ${sum.total.earned} of ${sum.total.possible} points</h4>
<p class="ota-muted">${esc(sum.total.summary)}</p>
<table class="ota-table"><thead><tr><th scope="col">Question</th><th scope="col">Response</th><th scope="col">Points</th></tr></thead>
${sum.areas.map(a => `<tbody><tr class="ota-table-area"><th scope="rowgroup" colspan="3">${esc(a.summary)} · ${a.earned} of ${a.possible}</th></tr>
${a.items.map(it => `<tr class="ota-row-${esc(it.status)}"><td>${esc(it.question)}</td><td>${esc(label(it))}</td><td>${it.points === null ? '—' : it.points}</td></tr>`).join('')}</tbody>`).join('')}</table>
<h4>Clarity Check · ${cs.total} of ${cs.max}${cs.complete ? '' : ' (incomplete)'}</h4>
<table class="ota-table"><thead><tr><th scope="col">Question</th><th scope="col">Response</th><th scope="col">Points</th></tr></thead><tbody>
${cs.responses.map(c => `<tr class="${c.option_id ? '' : 'ota-row-unanswered'}"><td><strong>${esc(c.label)}</strong> · ${esc(c.question)}</td><td>${c.text ? esc(c.text) : 'Unanswered'}</td><td>${c.points === null ? '—' : c.points}</td></tr>`).join('')}
</tbody></table></div>`;
  }

  // ------------------------------------------------------------------- print
  // Paper version from the same definition: boxes to mark by hand, the SOP
  // skip rule, tally instructions, and (full audit) the point key and profile bands.
  function printHtml(def, part = 'full') {
    const cl = def.sections.find(s => s.id === 'checklist');
    const cq = def.sections.find(s => s.id === 'clarity');
    const box = '<span class="ota-box" aria-hidden="true"></span>';
    const opts = item => cl.options.filter(o => !o.only_when_allowed || (item.not_applicable && item.not_applicable.allowed))
      .map(o => `<span class="ota-pchoice">${box} ${esc(o.label)}${o.id === 'not_applicable_yet' ? ` <em>(${esc(item.not_applicable.hint)})</em>` : ''}</span>`).join(' ');
    const checklist = `<section class="ota-psec"><h2>${part === 'full' ? `Part ${esc(cl.step.split(' ')[0])} · ` : ''}${esc(cl.title)}</h2><p>${esc(cl.instructions)}</p>
${cl.areas.map(a => `<h3>${esc(a.title)}</h3><ol class="ota-plist">${a.items.map(i => `<li><p>${esc(i.question)}</p>
${i.condition ? `<p class="ota-prule"><strong>${esc(i.condition.print_note)}</strong></p>` : ''}<p>${opts(i)}</p></li>`).join('')}</ol>`).join('')}
<h3>Tally</h3><p>${esc(cl.tally_instructions)}</p>
<table class="ota-ptable"><thead><tr><th>Area</th><th>In place</th><th>Partial</th><th>Missing</th><th>Points earned</th><th>Points possible</th></tr></thead>
<tbody>${cl.areas.map(a => `<tr><td>${esc(a.title)}</td><td></td><td></td><td></td><td></td><td></td></tr>`).join('')}<tr><td><strong>Total</strong></td><td></td><td></td><td></td><td></td><td></td></tr></tbody></table></section>`;
    const letters = ['A', 'B', 'C', 'D', 'E'];
    const clarity = `<section class="ota-psec ota-pbreak"><h2>Part ${esc(cq.step.split(' ')[0])} · ${esc(cq.title)}</h2><p>${esc(cq.instructions)}</p>
<ol class="ota-plist">${cq.questions.map(q => `<li><p><strong>${esc(q.label)}.</strong> ${esc(q.question)}</p>
${q.options.map((o, i) => `<p class="ota-pchoice-row">${box} <strong>${letters[i]}.</strong> ${esc(o.text)}</p>`).join('')}</li>`).join('')}</ol>
<h3>Point key</h3><table class="ota-ptable"><thead><tr><th>Question</th>${cq.questions[0].options.map((o, i) => `<th>${letters[i]}</th>`).join('')}<th>Your points</th></tr></thead>
<tbody>${cq.questions.map(q => `<tr><td>${esc(q.label)}</td>${q.options.map(o => `<td>${o.points}</td>`).join('')}<td></td></tr>`).join('')}
<tr><td colspan="${cq.questions[0].options.length + 1}"><strong>Total</strong></td><td></td></tr></tbody></table>
<h3>Your Operator Profile</h3><table class="ota-ptable"><thead><tr><th>Score</th><th>Operator Profile</th></tr></thead>
<tbody>${def.profiles.map(p => `<tr><td>${p.min}–${p.max}</td><td><strong>${esc(p.name)}</strong></td></tr>`).join('')}</tbody></table>
<p>The Clarity Check score alone sets your Operator Profile. The checklist shows what’s in place.</p>
<p class="ota-def">${esc(def.definition_text)}</p></section>`;
    return `<div class="ota-print"><h1>${esc(part === 'checklist' ? cl.title : def.title)}</h1>
${part === 'checklist' ? '' : `<p>${esc(def.summary || '')}</p>`}
${checklist}${part === 'checklist' ? '' : clarity}</div>`;
  }
  function print(def, part) {
    const prev = document.querySelector('.ota-print-root');
    if (prev) prev.remove();
    const holder = document.createElement('div');
    holder.className = 'ota-print-root';
    holder.dataset.part = part;
    holder.innerHTML = printHtml(def, part);
    document.body.appendChild(holder);
    document.documentElement.classList.add('ota-printing');
    const done = () => { document.documentElement.classList.remove('ota-printing'); holder.remove(); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    window.print();
  }

  T.tools['operations-audit'] = { id: 'operations-audit', schema_version: 1, mount, mountReadOnly, resultsHtml, printHtml, print, solutionText };
})(typeof self !== 'undefined' ? self : this);
