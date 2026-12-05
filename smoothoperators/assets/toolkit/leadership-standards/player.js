/* Omi Toolkit · Leadership Standards Builder player (schema version 1).
   Leadership Philosophy (10 questions, then a draft to edit and approve) →
   Core Values (bank, custom, paste existing; define and approve) →
   Values in Action (per value: what it looks like, what it doesn’t, the leader’s commitment; edit, regenerate, approve) →
   Your Results (private analysis + the team-facing Leadership & Culture Standards).
   Autosaves, resumes, and stays editable after saving. Requires engine.js first.

   OmiToolkit.tools['leadership-standards'].mount(el, { definition, context, adapter, related, next, onComplete })
   adapter: load() · save(answers) · submit(answers) */
(function (root) {
  'use strict';
  const T = (root.OmiToolkit = root.OmiToolkit || {});
  T.tools = T.tools || {};
  const engine = () => (T.engines || {})['leadership-standards'];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clone = o => JSON.parse(JSON.stringify(o || {}));
  const isReadOnlyError = e => e && (e.code === 'read_only' || e.code === 'preview_read_only');
  let seq = 0;

  function mount(el, opts) {
    const E = opts.engine || engine();
    if (!E) throw new Error('Load engine.js before player.js');
    const def = opts.definition;
    const related = opts.related || null;
    const dayAction = opts.dayAction || null;
    const pid = `lsb${++seq}`;
    const QN = def.questions.length;
    const STEPS = [...def.questions.map((q, i) => `q${i}`), 'philosophy', 'values', 'standards', 'results'];
    const sectionOf = step => (step.startsWith('q') || step === 'philosophy' ? 'philosophy' : step);
    const st = { step: 'q0', a: E.normalize(def, {}), server: null, readOnly: false, saved: false, confirmRegen: false };
    const save = { inflight: null, dirty: false, attempt: 0, timer: null, debounce: null, status: 'idle' };
    let destroyed = false;

    // "Build an AI prompt": how they said they want to lead, plus what they've written, then the question.
    const AI = T.aiPrompt || null;
    function aiPromptFor(key) {
      let an = null, doc = null; try { an = E.analysis(def, st.a, related); doc = E.documentData(def, st.a, related); } catch { /* context is optional */ }
      const rows = an ? an.alignment.filter(r => r.answered) : [];
      const it = st.a.intention;
      const ctx = [['The business I want to build', it.can || it.without ? `People can ${it.can || '…'} without ${it.without || '…'}` : ''],
        ['How I lead today → how I want to lead', rows.map(r => `${r.title}: ${r.current.join(', ')} → ${r.ideal.join(', ')}`).join('\n')],
        ['My core values', st.a.values.map(v => v.name).join(', ')]];
      const base = { tool: 'Leadership Standards Builder', business: doc && doc.business_name };
      if (key === 'philosophy') return { title: 'Leadership philosophy', prompt: AI.compose({ ...base, task: 'my leadership philosophy', context: [...ctx, ['My current draft', st.a.philosophy.text]],
        ask: 'Help me write my leadership philosophy: a short statement my team can read that describes how I lead, how decisions get made, and what people can expect from me. Write it as the standard I’m setting going forward, not a claim that it’s already true.',
        format: '2 to 4 short paragraphs in first person.' }) };
      if (key.startsWith('def:')) {
        const v = st.a.values.find(x => x.id === key.slice(4)); if (!v) return null;
        return { title: `What ${v.name} means`, prompt: AI.compose({ ...base, task: `defining the value “${v.name}”`, context: [...ctx, [`My current definition of ${v.name}`, v.definition]],
          ask: `Help me define what “${v.name}” means in my business, in terms of what people actually do, so someone on my team could tell whether they’re living it.`,
          format: 'One or two sentences, plus 2 or 3 examples of what it looks like in practice.' }) };
      }
      if (key === 'principles') return { title: 'Principles', prompt: AI.compose({ ...base, task: 'my decision-making, communication and accountability principles',
        context: [...ctx, ['My decision-making principles (draft)', st.a.doc.decision_principles || (doc && doc.default_decision_principles)], ['My communication and accountability principles (draft)', st.a.doc.comm_principles || (doc && doc.default_comm_principles)]],
        ask: 'Help me tighten these principles so each one is clear, specific and something my team can act on.',
        format: 'Two lists, “Decision-making principles:” and “Communication and accountability principles:”, one principle per line, each under 25 words.' }) };
      return null;
    }
    const detachAi = AI ? AI.attach(el, aiPromptFor) : () => {};
    el.classList.add('lsb');
    el.innerHTML = '<p class="lsb-muted" role="status">Loading…</p>';

    // ------------------------------------------------------------ saving
    function setSave(status) {
      save.status = status;
      const box = el.querySelector('[data-save]');
      if (!box) return;
      box.className = `lsb-save lsb-save-${status}`;
      box.innerHTML = esc({ idle: '', saving: 'Saving…', saved: 'All changes saved.', error: 'Your last change didn’t save. ', readonly: 'Preview: changes aren’t saved.' }[status])
        + (status === 'error' ? '<button type="button" class="lsb-link" data-retry>Retry now</button>' : '');
      const r = box.querySelector('[data-retry]');
      if (r) r.addEventListener('click', () => { save.attempt = 0; flush(); });
    }
    function changed({ wait = 0 } = {}) {
      st.a = E.normalize(def, st.a);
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
      save.inflight = opts.adapter.save(clone(st.a)).then(s => { save.attempt = 0; st.server = s; if (!save.dirty) setSave('saved'); }, e => {
        if (isReadOnlyError(e)) { st.readOnly = true; setSave('readonly'); return; }
        save.dirty = true; save.attempt++; setSave('error');
        save.timer = setTimeout(flush, Math.min(30000, 2000 * 2 ** (save.attempt - 1)));
      }).finally(() => { save.inflight = null; if (save.dirty && save.status !== 'error') flush(); });
    }
    async function settle() { clearTimeout(save.debounce); if (save.dirty) flush(); while (save.inflight) { try { await save.inflight; } catch { /* handled */ } } }

    // ------------------------------------------------------------ frame
    function frame(title, kicker, body, actions) {
      const sec = sectionOf(st.step);
      const i = STEPS.indexOf(st.step);
      return `<nav class="lsb-sections" aria-label="Leadership Standards Builder sections"><ol>${def.sections.map((s, n) => {
        const cur = s.id === sec;
        const done = def.sections.findIndex(x => x.id === sec) > n;
        return `<li><button type="button" data-section="${esc(s.id)}"${cur ? ' aria-current="step"' : ''} class="${done ? 'is-done' : ''}">${esc(s.label)}</button></li>`;
      }).join('')}</ol><div class="lsb-bar" aria-hidden="true"><span style="width:${Math.round(((i + 1) / STEPS.length) * 100)}%"></span></div></nav>
${st.saved ? '<p class="lsb-saved-note" role="status">Your Leadership & Culture Standards are saved. You can come back and update them anytime.</p>' : ''}
${kicker ? `<p class="lsb-kicker">${esc(kicker)}</p>` : ''}<h2 class="lsb-title" tabindex="-1">${esc(title)}</h2>
<div class="lsb-missing" data-missing role="alert" hidden></div>${body}
<div class="lsb-actions">${actions || ''}<p class="lsb-save" data-save role="status" aria-live="polite"></p></div>
<p class="lsb-error" data-error role="alert" hidden></p>`;
    }
    function wireFrame() {
      el.querySelectorAll('[data-section]').forEach(b => b.addEventListener('click', () => goSection(b.dataset.section)));
      el.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => go(b.dataset.go)));
      setSave(st.readOnly ? 'readonly' : save.status === 'error' ? 'error' : save.status === 'saved' ? 'saved' : 'idle');
    }
    function focusTitle() { const h = el.querySelector('.lsb-title'); if (h) { h.focus(); h.scrollIntoView({ block: 'start' }); } }
    function showMissing(missing) {
      const box = el.querySelector('[data-missing]');
      box.hidden = false;
      box.innerHTML = `<p><strong>${missing.length === 1 ? 'One thing still needs your attention' : 'A few things still need your attention'}:</strong></p><ul>${missing.map(m => `<li>${esc(m.label)}</li>`).join('')}</ul>`;
      const first = el.querySelector(`[data-key="${missing[0].id}"]`) || box;
      if (first !== box) { first.scrollIntoView({ block: 'center' }); first.focus({ preventScroll: true }); } else box.scrollIntoView({ block: 'center' });
    }
    function go(step) { st.step = step; st.confirmRegen = false; render(); focusTitle(); }
    // Section tabs: earlier sections are always open; later ones once the earlier ones are done.
    function goSection(sec) {
      const order = ['philosophy', 'values', 'standards', 'results'];
      for (const s of order.slice(0, order.indexOf(sec))) {
        if (s === 'results') break;
        const v = E.validateSection(def, st.a, s);
        if (!v.complete) { const target = s === 'philosophy' ? firstPhilosophyStep() : s; if (st.step !== target) go(target); showMissing(v.missing); return; }
      }
      go(sec === 'philosophy' ? 'q0' : sec);
    }
    function firstPhilosophyStep() { const i = def.questions.findIndex(Q => !E.questionComplete(def, st.a, Q.id)); return i >= 0 ? `q${i}` : 'philosophy'; }

    // ------------------------------------------------------------ questions
    function choiceGroup(Q, side, multi, legend) {
      const r = st.a.q[Q.id];
      const val = r[side];
      const name = `${pid}-${Q.id}-${side}`;
      const sel = id => (multi ? val.includes(id) : val === id);
      const opts2 = Q.options.concat({ id: 'other', label: 'Other' });
      return `<fieldset class="lsb-group" data-key="${Q.id}"><legend>${esc(legend)}${multi ? ' <span class="lsb-muted">(choose all that apply)</span>' : ''}</legend>
<div class="lsb-choices">${opts2.map(o => `<label class="lsb-choice"><input type="${multi ? 'checkbox' : 'radio'}" name="${name}" value="${esc(o.id)}" data-side="${side}"${sel(o.id) ? ' checked' : ''}><span>${esc(o.label)}</span></label>`).join('')}</div>
<div class="lsb-field" data-other="${side}" ${sel('other') ? '' : 'hidden'}><label for="${name}-other">Describe it in your words</label><input id="${name}-other" type="text" maxlength="${def.limits.text}" data-other-input="${side}" value="${esc(r[`${side}_other`])}"></div></fieldset>`;
    }
    function renderQuestion(i) {
      const Q = def.questions[i];
      const kicker = `Leadership Philosophy · Question ${i + 1} of ${QN}`;
      let body;
      if (Q.type === 'pick') {
        const p = st.a[Q.id];
        body = `<fieldset class="lsb-group" data-key="${Q.id}"><legend>${esc(Q.prompt)} <span class="lsb-muted">Choose up to ${Q.max}.</span> <span class="lsb-count" data-count>${p.ids.length} of ${Q.max}</span></legend>
<div class="lsb-chips">${Q.options.concat({ id: 'other', label: 'Other' }).map(o => `<label class="lsb-chip"><input type="checkbox" value="${esc(o.id)}"${p.ids.includes(o.id) ? ' checked' : ''}><span>${esc(o.label)}</span></label>`).join('')}</div>
<div class="lsb-field" data-other="pick" ${p.ids.includes('other') ? '' : 'hidden'}><label for="${pid}-${Q.id}-other">Describe it in your words</label><input id="${pid}-${Q.id}-other" type="text" maxlength="${def.limits.text}" value="${esc(p.other)}"></div></fieldset>`;
      } else if (Q.type === 'intention') {
        const it = st.a.intention;
        const ex = (k) => Q.examples[k].map(x => `<button type="button" class="lsb-ex" data-ex="${k}" data-text="${esc(x)}">${esc(x)}</button>`).join('');
        body = `<p class="lsb-q">${esc(Q.prompt)}</p>
<p class="lsb-sentence">I want to build a business where people can <span class="lsb-blank">${esc(it.can || '______')}</span> without needing me to <span class="lsb-blank">${esc(it.without || '______')}</span>.</p>
<div class="lsb-field" data-key="intention"><label for="${pid}-can">People can…</label><input id="${pid}-can" type="text" maxlength="${def.limits.text}" value="${esc(it.can)}" data-int="can"><div class="lsb-exs"><span class="lsb-muted">Examples:</span> ${ex('can')}</div></div>
<div class="lsb-field"><label for="${pid}-without">…without needing me to</label><input id="${pid}-without" type="text" maxlength="${def.limits.text}" value="${esc(it.without)}" data-int="without"><div class="lsb-exs"><span class="lsb-muted">Examples:</span> ${ex('without')}</div></div>`;
      } else {
        body = `<div class="lsb-pair">${choiceGroup(Q, 'current', !!Q.multi_current, `Today: ${Q.current}`)}${choiceGroup(Q, 'ideal', !!Q.multi_ideal, `Going forward: ${Q.ideal}`)}</div>`;
      }
      el.innerHTML = (i === 0 ? `<header class="lsb-head"><p class="lsb-subtitle">${esc(def.subtitle)}</p><p>${esc(def.intro)}</p></header>` : '')
        + frame(Q.title, kicker, body, `${i > 0 ? '<button type="button" class="lsb-btn lsb-btn-secondary" data-back>Back</button>' : ''}<button type="button" class="lsb-btn lsb-btn-primary" data-next>${i === QN - 1 ? 'See my leadership philosophy' : 'Continue'}</button>`);
      wireFrame();
      const root2 = el;
      if (Q.type === 'pick') {
        const boxes = [...root2.querySelectorAll('.lsb-chip input')];
        const sync = () => {
          const n = st.a[Q.id].ids.length;
          boxes.forEach(b => { b.disabled = !b.checked && n >= Q.max; b.closest('.lsb-chip').classList.toggle('is-disabled', b.disabled); });
          root2.querySelector('[data-count]').textContent = `${n} of ${Q.max}`;
          root2.querySelector('[data-other="pick"]').hidden = !st.a[Q.id].ids.includes('other');
        };
        boxes.forEach(b => b.addEventListener('change', () => { const ids = st.a[Q.id].ids.filter(x => x !== b.value); if (b.checked) ids.push(b.value); st.a[Q.id].ids = ids.slice(0, Q.max); sync(); changed(); }));
        root2.querySelector(`#${pid}-${Q.id}-other`).addEventListener('input', e => { st.a[Q.id].other = e.target.value; changed({ wait: 700 }); });
        sync();
      } else if (Q.type === 'intention') {
        const upd = () => { const s = root2.querySelectorAll('.lsb-blank'); s[0].textContent = st.a.intention.can || '______'; s[1].textContent = st.a.intention.without || '______'; };
        root2.querySelectorAll('[data-int]').forEach(inp => inp.addEventListener('input', () => { st.a.intention[inp.dataset.int] = inp.value; upd(); changed({ wait: 700 }); }));
        root2.querySelectorAll('[data-ex]').forEach(b => b.addEventListener('click', () => { const k = b.dataset.ex; st.a.intention[k] = b.dataset.text; root2.querySelector(`#${pid}-${k}`).value = b.dataset.text; upd(); changed(); }));
      } else {
        root2.querySelectorAll('input[data-side]').forEach(inp => inp.addEventListener('change', () => {
          const side = inp.dataset.side, multi = inp.type === 'checkbox', r = st.a.q[Q.id];
          if (multi) { const v = r[side].filter(x => x !== inp.value); if (inp.checked) v.push(inp.value); r[side] = v; } else r[side] = inp.value;
          root2.querySelector(`[data-other="${side}"]`).hidden = !(multi ? r[side].includes('other') : r[side] === 'other');
          changed();
        }));
        root2.querySelectorAll('[data-other-input]').forEach(inp => inp.addEventListener('input', () => { st.a.q[Q.id][`${inp.dataset.otherInput}_other`] = inp.value; changed({ wait: 700 }); }));
      }
      const back = root2.querySelector('[data-back]');
      if (back) back.addEventListener('click', () => go(`q${i - 1}`));
      root2.querySelector('[data-next]').addEventListener('click', () => {
        if (!E.questionComplete(def, st.a, Q.id)) { showMissing([{ id: Q.id === 'intention' ? 'intention' : Q.id, label: Q.type === 'intention' ? 'Complete both parts of the statement' : Q.type === 'pick' ? 'Choose at least one (and describe “Other” if you picked it)' : 'Answer both “Today” and “Going forward” (and describe “Other” if you picked it)' }]); return; }
        go(i === QN - 1 ? 'philosophy' : `q${i + 1}`);
      });
    }

    // ------------------------------------------------------------ philosophy
    function renderPhilosophy() {
      const p = st.a.philosophy;
      el.innerHTML = frame('Your leadership philosophy', 'Leadership Philosophy · Your draft', `<p class="lsb-muted lsb-measure">Written from how you want to lead (your “going forward” answers), so it describes the standard you’re setting, not a claim about how things already are. Edit anything that doesn’t sound like you.</p>
${AI ? AI.button('philosophy') : ''}<div class="lsb-field" data-key="philosophy"><label for="${pid}-ph">Leadership philosophy</label><textarea id="${pid}-ph" rows="14" class="lsb-doc-text" maxlength="${def.limits.long}">${esc(p.text)}</textarea></div>
<div class="lsb-row">${st.confirmRegen ? `<span class="lsb-confirm">This replaces your edits. <button type="button" class="lsb-btn lsb-btn-quiet" data-regen-yes>Write a new version</button> <button type="button" class="lsb-btn lsb-btn-quiet" data-regen-no>Keep my edits</button></span>` : `<button type="button" class="lsb-btn lsb-btn-quiet" data-regen>Write a new version</button>`}
${p.approved ? '<span class="lsb-ok" data-key="philosophy_approve">Approved</span>' : `<button type="button" class="lsb-btn lsb-btn-secondary" data-key="philosophy_approve" data-approve>Approve my philosophy</button>`}</div>`,
      `<button type="button" class="lsb-btn lsb-btn-secondary" data-go="q${QN - 1}">Back</button><button type="button" class="lsb-btn lsb-btn-primary" data-next>Continue to Core Values</button>`);
      wireFrame();
      const ta = el.querySelector(`#${pid}-ph`);
      ta.addEventListener('input', () => {
        st.a.philosophy.text = ta.value; st.a.philosophy.edited = true;
        if (st.a.philosophy.approved) { st.a.philosophy.approved = false; const ok = el.querySelector('.lsb-ok'); if (ok) ok.outerHTML = '<button type="button" class="lsb-btn lsb-btn-secondary" data-key="philosophy_approve" data-approve>Approve my philosophy</button>'; wireApprove(); }
        changed({ wait: 800 });
      });
      const regen = () => { st.a.philosophy.variant = (st.a.philosophy.variant + 1) % 2; st.a.philosophy.edited = false; st.a.philosophy.approved = false; st.confirmRegen = false; changed(); renderPhilosophy(); el.querySelector(`#${pid}-ph`).focus(); };
      const r1 = el.querySelector('[data-regen]'); if (r1) r1.addEventListener('click', () => { if (st.a.philosophy.edited) { st.confirmRegen = true; renderPhilosophy(); el.querySelector('[data-regen-yes]').focus(); } else regen(); });
      const ry = el.querySelector('[data-regen-yes]'); if (ry) ry.addEventListener('click', regen);
      const rn = el.querySelector('[data-regen-no]'); if (rn) rn.addEventListener('click', () => { st.confirmRegen = false; renderPhilosophy(); });
      function wireApprove() { const b = el.querySelector('[data-approve]'); if (b) b.addEventListener('click', () => { if (!st.a.philosophy.text.trim()) return; st.a.philosophy.approved = true; changed(); renderPhilosophy(); }); }
      wireApprove();
      el.querySelector('[data-next]').addEventListener('click', () => { const v = E.validateSection(def, st.a, 'philosophy'); if (!v.complete) { showMissing(v.missing); return; } go('values'); });
    }

    // ------------------------------------------------------------ values
    function addValue(nameOrId) {
      if (st.a.values.length >= def.limits.values_max) return false;
      const b = def.values_bank.find(v => v.id === nameOrId || v.name.toLowerCase() === String(nameOrId).trim().toLowerCase());
      if (b) { if (st.a.values.some(v => v.id === b.id)) return false; st.a.values.push({ id: b.id, name: b.name }); return true; }
      const name = String(nameOrId).trim().slice(0, 40);
      if (!name || st.a.values.some(v => (v.name || '').toLowerCase() === name.toLowerCase())) return false;
      st.a.values.push({ id: `c_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, name: name.charAt(0).toUpperCase() + name.slice(1) });
      return true;
    }
    function renderValues() {
      const L = def.limits;
      const n = st.a.values.length;
      const card = v => `<div class="lsb-card" data-value="${esc(v.id)}">
<div class="lsb-card-head"><h3>${esc(v.name)}</h3><button type="button" class="lsb-link" data-remove="${esc(v.id)}">Remove<span class="lsb-sr"> ${esc(v.name)}</span></button></div>
<div class="lsb-field" data-key="${esc(v.id)}.definition"><label for="${pid}-def-${v.id}">What ${esc(v.name)} means in your business</label><textarea id="${pid}-def-${v.id}" rows="3" maxlength="${L.text}" data-def="${esc(v.id)}">${esc(v.definition)}</textarea></div>${AI ? AI.button(`def:${v.id}`, { compact: true }) : ''}
<div class="lsb-row"><button type="button" class="lsb-btn lsb-btn-quiet" data-defregen="${esc(v.id)}">Suggest another definition</button>
<label class="lsb-check" data-key="${esc(v.id)}.approve"><input type="checkbox" data-defok="${esc(v.id)}"${v.definition_approved ? ' checked' : ''}> This definition fits</label></div></div>`;
      el.innerHTML = frame('Your core values', 'Core Values', `<p class="lsb-muted lsb-measure">Choose ${L.values_min} to ${L.values_max} values that describe how your business works at its best. Then make each definition your own.</p>
${related && related.audit_has_values ? '<p class="lsb-note">Your Day 1 Operations Audit says you already have written core values. Paste them below to bring them in.</p>' : ''}
<details class="lsb-import"${related && related.audit_has_values ? ' open' : ''}><summary>Bring in values you already have</summary><div class="lsb-field"><label for="${pid}-imp">Paste your values, one per line or separated by commas</label><textarea id="${pid}-imp" rows="3"></textarea></div><button type="button" class="lsb-btn lsb-btn-quiet" data-import>Add these</button> <span class="lsb-muted" data-import-msg aria-live="polite"></span></details>
<fieldset class="lsb-group" data-key="values"><legend>Values bank <span class="lsb-count">${n} of ${L.values_max} chosen</span></legend><div class="lsb-bank">${def.values_bank.map(v => { const on = st.a.values.some(x => x.id === v.id); return `<button type="button" class="lsb-bankchip" aria-pressed="${on}" data-bank="${esc(v.id)}"${!on && n >= L.values_max ? ' disabled' : ''}>${esc(v.name)}</button>`; }).join('')}</div>
<div class="lsb-add"><label for="${pid}-custom">Add your own value</label><div class="lsb-row"><input id="${pid}-custom" type="text" maxlength="40"${n >= L.values_max ? ' disabled' : ''}><button type="button" class="lsb-btn lsb-btn-quiet" data-custom${n >= L.values_max ? ' disabled' : ''}>Add</button></div></div></fieldset>
<div class="lsb-cards">${st.a.values.map(card).join('')}</div>`,
      `<button type="button" class="lsb-btn lsb-btn-secondary" data-go="philosophy">Back</button><button type="button" class="lsb-btn lsb-btn-primary" data-next>Continue to Values in Action</button>`);
      wireFrame();
      el.querySelectorAll('[data-bank]').forEach(b => b.addEventListener('click', () => {
        const id = b.dataset.bank;
        if (st.a.values.some(v => v.id === id)) st.a.values = st.a.values.filter(v => v.id !== id); else addValue(id);
        changed(); renderValues(); const nb = el.querySelector(`[data-bank="${id}"]`); if (nb) nb.focus();
      }));
      el.querySelector('[data-custom]').addEventListener('click', () => { const inp = el.querySelector(`#${pid}-custom`); if (addValue(inp.value)) { changed(); renderValues(); el.querySelector(`#${pid}-custom`).focus(); } });
      el.querySelector('[data-import]').addEventListener('click', () => {
        const raw = el.querySelector(`#${pid}-imp`).value.split(/[\n,;]+/).map(s => s.replace(/^[-•\d.\s]+/, '').split(/[:–—-]/)[0].trim()).filter(Boolean);
        let added = 0; for (const name of raw) if (addValue(name)) added++;
        changed(); renderValues();
        el.querySelector('[data-import-msg]').textContent = added ? `Added ${added}.` : 'Nothing new to add (you can choose up to 5).';
      });
      el.querySelectorAll('[data-remove]').forEach(b => b.addEventListener('click', () => { st.a.values = st.a.values.filter(v => v.id !== b.dataset.remove); changed(); renderValues(); }));
      el.querySelectorAll('[data-def]').forEach(t => t.addEventListener('input', () => {
        const v = st.a.values.find(x => x.id === t.dataset.def); v.definition = t.value; v.definition_edited = true;
        if (v.definition_approved) { v.definition_approved = false; el.querySelector(`[data-defok="${v.id}"]`).checked = false; }
        changed({ wait: 800 });
      }));
      el.querySelectorAll('[data-defregen]').forEach(b => b.addEventListener('click', () => {
        const v = st.a.values.find(x => x.id === b.dataset.defregen);
        v.standards.variant = (v.standards.variant + 1) % 12; v.definition_edited = false; v.definition_approved = false;
        changed(); renderValues(); el.querySelector(`[data-defregen="${v.id}"]`).focus();
      }));
      el.querySelectorAll('[data-defok]').forEach(c => c.addEventListener('change', () => { st.a.values.find(x => x.id === c.dataset.defok).definition_approved = c.checked; changed(); }));
      el.querySelector('[data-next]').addEventListener('click', () => { const v = E.validateSection(def, st.a, 'values'); if (!v.complete) { showMissing(v.missing); return; } go('standards'); });
    }

    // ------------------------------------------------------------ standards
    function renderStandards() {
      const L = def.limits;
      const list = (v, key, legend) => `<fieldset class="lsb-list"><legend>${esc(legend)}</legend>${v.standards[key].map((t, i) => `<div class="lsb-line"><label class="lsb-sr" for="${pid}-${v.id}-${key}-${i}">${esc(legend)} ${i + 1}</label><input id="${pid}-${v.id}-${key}-${i}" type="text" maxlength="${L.line}" value="${esc(t)}" data-line="${esc(v.id)}" data-list="${key}" data-i="${i}"><button type="button" class="lsb-x" data-del="${esc(v.id)}" data-list="${key}" data-i="${i}" aria-label="Remove: ${esc(t || 'empty line')}">×</button></div>`).join('')}
${v.standards[key].length < L.lines ? `<button type="button" class="lsb-link" data-addline="${esc(v.id)}" data-list="${key}">+ Add another</button>` : ''}</fieldset>`;
      const card = v => `<div class="lsb-card" data-key="${esc(v.id)}.standards" tabindex="-1">
<div class="lsb-card-head"><h3>${esc(v.name)}</h3>${v.standards.approved ? '<span class="lsb-ok">Approved</span>' : ''}</div>
<p class="lsb-def">${esc(v.definition)}</p>
${list(v, 'looks', 'What this looks like')}${list(v, 'not', 'What this does not look like')}
<div class="lsb-field"><label for="${pid}-${v.id}-commit">Leadership commitment</label><input id="${pid}-${v.id}-commit" type="text" maxlength="${L.text}" value="${esc(v.standards.commitment)}" data-commit="${esc(v.id)}"></div>
<div class="lsb-row"><button type="button" class="lsb-btn lsb-btn-quiet" data-sregen="${esc(v.id)}">Suggest new wording</button>
<label class="lsb-check" data-key="${esc(v.id)}.standards_approve"><input type="checkbox" data-sok="${esc(v.id)}"${v.standards.approved ? ' checked' : ''}> This fits</label></div></div>`;
      el.innerHTML = frame('Your values in action', 'Values in Action', `<p class="lsb-muted lsb-measure">For each value, here’s what it looks like in daily work, what it doesn’t look like, and what leadership commits to. Keep each behavior specific enough that someone could see it happen.</p>
<div class="lsb-cards">${st.a.values.map(card).join('')}</div>`,
      `<button type="button" class="lsb-btn lsb-btn-secondary" data-go="values">Back</button><button type="button" class="lsb-btn lsb-btn-primary" data-next>See my results</button>`);
      wireFrame();
      const V = id => st.a.values.find(x => x.id === id);
      const touch = v => { v.standards.edited = true; if (v.standards.approved) { v.standards.approved = false; const c = el.querySelector(`[data-sok="${v.id}"]`); if (c) c.checked = false; } };
      el.querySelectorAll('[data-line]').forEach(inp => inp.addEventListener('input', () => { const v = V(inp.dataset.line); v.standards[inp.dataset.list][Number(inp.dataset.i)] = inp.value; touch(v); changed({ wait: 800 }); }));
      el.querySelectorAll('[data-commit]').forEach(inp => inp.addEventListener('input', () => { const v = V(inp.dataset.commit); v.standards.commitment = inp.value; touch(v); changed({ wait: 800 }); }));
      el.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => { const v = V(b.dataset.del); v.standards[b.dataset.list].splice(Number(b.dataset.i), 1); touch(v); changed(); renderStandards(); }));
      el.querySelectorAll('[data-addline]').forEach(b => b.addEventListener('click', () => { const v = V(b.dataset.addline); v.standards[b.dataset.list].push(''); touch(v); st.a = E.normalize(def, st.a); renderStandards(); const ins = el.querySelectorAll(`[data-line="${v.id}"][data-list="${b.dataset.list}"]`); if (ins.length) ins[ins.length - 1].focus(); }));
      el.querySelectorAll('[data-sregen]').forEach(b => b.addEventListener('click', () => { const v = V(b.dataset.sregen); v.standards.variant = (v.standards.variant + 1) % 12; v.standards.edited = false; v.standards.approved = false; changed(); renderStandards(); el.querySelector(`[data-sregen="${v.id}"]`).focus(); }));
      el.querySelectorAll('[data-sok]').forEach(c => c.addEventListener('change', () => { V(c.dataset.sok).standards.approved = c.checked; changed(); }));
      el.querySelector('[data-next]').addEventListener('click', () => { const v = E.validateSection(def, st.a, 'standards'); if (!v.complete) { showMissing(v.missing); return; } go('results'); });
    }

    // ------------------------------------------------------------ results
    function renderResults() {
      const an = E.analysis(def, st.a, related);
      const doc = E.documentData(def, st.a, related);
      const insight = (x, i) => `<article class="lsb-insight${i === 0 ? ' is-lead' : ''}"><h4>${esc(x.title)}</h4>
<p><strong>What we noticed:</strong> ${esc(x.noticed)}</p><p><strong>Why it matters:</strong> ${esc(x.why)}</p>
<p><strong>What this may be creating in your business:</strong> ${esc(x.creating)}</p><p><strong>What you can do differently:</strong> ${esc(x.todo)}</p></article>`;
      const align = an.alignment.filter(r => r.answered);
      el.innerHTML = frame('Your results', 'Your Results', `
<section class="lsb-private" aria-labelledby="${pid}-priv"><p class="lsb-private-tag">Private to you · not included in your team document</p><h3 id="${pid}-priv">Your Leadership Analysis</h3>
${an.tendencies.length ? `<p class="lsb-measure">${esc(an.tendencies.join(' '))}</p>` : ''}
<h4 class="lsb-h4">Your Leadership Strengths</h4><ul class="lsb-ul">${an.strengths.map(s => `<li>${esc(s)}</li>`).join('')}</ul>
<h4 class="lsb-h4">Your Leadership Alignment</h4><p class="lsb-muted">How you lead today next to how you want to lead. No score, just where the two differ.</p>
<div class="lsb-tablewrap" tabindex="0" role="region" aria-label="Today and going forward, side by side"><table class="lsb-table"><thead><tr><th scope="col">Area</th><th scope="col">Today</th><th scope="col">Going forward</th><th scope="col"><span class="lsb-sr">Status</span></th></tr></thead><tbody>
${align.map(r => `<tr class="${r.aligned ? '' : 'is-gap'}"><th scope="row">${esc(r.title)}</th><td>${esc(r.current.join(' · '))}</td><td>${esc(r.ideal.join(' · '))}</td><td>${r.aligned ? '<span class="lsb-tag lsb-tag-ok">Aligned</span>' : '<span class="lsb-tag">Shifting</span>'}</td></tr>`).join('')}</tbody></table></div>
${an.insights.length ? `<h4 class="lsb-h4">Your Operational Insights</h4>${an.insights.map(insight).join('')}` : ''}
${dayAction && dayAction.body ? `<div class="lsb-nextmove"><p class="lsb-kicker">Today’s Small Doable Action</p>${dayAction.title ? `<p><strong>${esc(dayAction.title)}</strong></p>` : ''}${String(dayAction.body).split(/\n\s*\n/).map(p => `<p>${esc(p.trim())}</p>`).join('')}</div>` : ''}
${related && (related.audit_gaps || related.map) ? `<p class="lsb-muted lsb-small">This analysis also uses your ${[related.audit_gaps ? 'Day 1 Operations Audit' : '', related.map ? 'Day 2 Business Function Map' : ''].filter(Boolean).join(' and ')}.</p>` : ''}
</section>
<section class="lsb-docwrap" aria-labelledby="${pid}-doc"><h3 id="${pid}-doc">Your ${esc(doc.title)}</h3><p class="lsb-muted lsb-measure">This is the team-facing document. Share it with the people who work with you. Your private analysis above isn’t included.</p>
<div class="lsb-field"><label for="${pid}-bn">Business name on the document</label><input id="${pid}-bn" type="text" maxlength="160" value="${esc(doc.business_name)}"></div>
<div class="lsb-doctools"><button type="button" class="lsb-btn lsb-btn-quiet" data-print>Print or save as PDF</button><button type="button" class="lsb-btn lsb-btn-quiet" data-download>Download document</button><button type="button" class="lsb-btn lsb-btn-quiet" data-copy>Copy text</button><span class="lsb-muted" data-copy-msg aria-live="polite"></span></div>
<div class="lsb-doc" data-doc>${docHtml(doc)}</div>
<details class="lsb-edit-principles"><summary>Edit the principles sections</summary>
${AI ? AI.button('principles') : ''}<div class="lsb-field"><label for="${pid}-dp">Decision-making principles (one per line)</label><textarea id="${pid}-dp" rows="4" data-principles="decision_principles">${esc(st.a.doc.decision_principles || doc.default_decision_principles)}</textarea></div>
<div class="lsb-field"><label for="${pid}-cp">Communication and accountability principles (one per line)</label><textarea id="${pid}-cp" rows="5" data-principles="comm_principles">${esc(st.a.doc.comm_principles || doc.default_comm_principles)}</textarea></div>
<button type="button" class="lsb-link" data-principles-reset>Go back to the suggested principles</button></details></section>
${st.saved && opts.next ? nextHtml(opts.next) : ''}`,
      `<button type="button" class="lsb-btn lsb-btn-secondary" data-go="standards">Back</button><button type="button" class="lsb-btn lsb-btn-primary" data-submit>${st.saved ? 'Save changes' : 'Save My Leadership & Culture Standards'}</button>`);
      wireFrame();
      const refreshDoc = () => { el.querySelector('[data-doc]').innerHTML = docHtml(E.documentData(def, st.a, related)); };
      el.querySelector(`#${pid}-bn`).addEventListener('input', e => { st.a.doc.business_name = e.target.value; refreshDoc(); changed({ wait: 800 }); });
      el.querySelectorAll('[data-principles]').forEach(t => t.addEventListener('input', () => { st.a.doc[t.dataset.principles] = t.value; refreshDoc(); changed({ wait: 800 }); }));
      el.querySelector('[data-principles-reset]').addEventListener('click', () => { st.a.doc.decision_principles = ''; st.a.doc.comm_principles = ''; changed(); renderResults(); });
      el.querySelector('[data-print]').addEventListener('click', () => printDoc(E.documentData(def, st.a, related)));
      el.querySelector('[data-download]').addEventListener('click', () => downloadDoc(E.documentData(def, st.a, related)));
      el.querySelector('[data-copy]').addEventListener('click', async () => {
        const msg = el.querySelector('[data-copy-msg]');
        try { await navigator.clipboard.writeText(E.documentText(E.documentData(def, st.a, related))); msg.textContent = 'Copied.'; } catch { msg.textContent = 'Copy didn’t work here. Select the document text and copy it.'; }
      });
      el.querySelector('[data-submit]').addEventListener('click', submit);
      wireComplete();
    }
    function nextHtml(n) {
      const c = n.complete;
      const done = `<p class="lsb-done" role="status"><span aria-hidden="true">✓</span> ${esc((c && c.done_text) || 'Done.')}</p>`;
      return `<section class="lsb-next"><h3>${esc(n.heading || 'What’s next')}</h3>${n.body ? `<p>${esc(n.body)}</p>` : ''}
<div class="lsb-row">${c ? `<span data-complete-box>${c.completed ? done : `<button type="button" class="lsb-btn lsb-btn-primary" data-complete>${esc(c.label)}</button>`}</span>` : ''}
${(n.actions || []).map((a2, i) => `<a class="lsb-btn ${i || c ? 'lsb-btn-secondary' : 'lsb-btn-primary'}" href="${esc(a2.href)}">${esc(a2.label)}</a>`).join(' ')}</div>
<p class="lsb-error" data-complete-error role="alert" hidden></p></section>`;
    }
    function wireComplete() {
      const c = opts.next && opts.next.complete;
      const btn = el.querySelector('[data-complete]');
      if (!c || !btn) return;
      const err = el.querySelector('[data-complete-error]');
      btn.addEventListener('click', async () => {
        btn.disabled = true; btn.textContent = 'Saving…'; err.hidden = true;
        try { await c.run(); c.completed = true; el.querySelector('[data-complete-box]').innerHTML = `<p class="lsb-done" role="status"><span aria-hidden="true">✓</span> ${esc(c.done_text || 'Done.')}</p>`; }
        catch (e) { btn.disabled = false; btn.textContent = c.label; err.hidden = false; err.textContent = isReadOnlyError(e) ? 'Preview: days aren’t marked complete here.' : `${(e && e.message) || 'That didn’t save.'} Try again.`; }
      });
    }
    async function submit() {
      const v = E.validateSubmit(def, st.a);
      if (!v.complete) {
        const s = v.missing[0].step;
        const target = s === 'philosophy' ? firstPhilosophyStep() : s;
        go(target); showMissing(v.missing.filter(m => m.step === s)); return;
      }
      const btn = el.querySelector('[data-submit]'), err = el.querySelector('[data-error]');
      btn.disabled = true; btn.textContent = 'Saving…'; err.hidden = true;
      await settle();
      try { if (!st.readOnly) st.server = await opts.adapter.submit(clone(st.a)); } catch (e) {
        if (!isReadOnlyError(e)) { btn.disabled = false; btn.textContent = 'Save My Leadership & Culture Standards'; err.hidden = false; err.innerHTML = `${esc((e && e.message) || 'That didn’t save.')} Your work is still here. <button type="button" class="lsb-link" data-again>Try again</button>`; err.querySelector('[data-again]').addEventListener('click', submit); return; }
        st.readOnly = true;
      }
      st.saved = true; render(); focusTitle();
      if (opts.onComplete) try { opts.onComplete({ answers: clone(st.a), server: st.server }); } catch { /* host error */ }
    }

    function render() {
      if (destroyed) return;
      if (st.step.startsWith('q')) renderQuestion(Number(st.step.slice(1)));
      else ({ philosophy: renderPhilosophy, values: renderValues, standards: renderStandards, results: renderResults }[st.step])();
    }
    (async () => {
      try {
        const s = await opts.adapter.load();
        if (destroyed) return;
        st.server = s;
        st.a = E.normalize(def, s && s.answers && Object.keys(s.answers).length ? s.answers : {});
        st.saved = !!(s && s.submitted_at);
        // Resume where they left off.
        const fp = firstPhilosophyStep();
        if (st.saved) st.step = 'results';
        else if (!E.hasAnyAnswer(st.a)) st.step = 'q0';
        else if (fp !== 'philosophy') st.step = fp;
        else if (!E.validateSection(def, st.a, 'philosophy').complete) st.step = 'philosophy';
        else if (!E.validateSection(def, st.a, 'values').complete) st.step = 'values';
        else if (!E.validateSection(def, st.a, 'standards').complete) st.step = 'standards';
        else st.step = 'results';
        render();
      } catch (e) {
        if (isReadOnlyError(e)) { st.readOnly = true; render(); return; }
        el.innerHTML = `<div class="lsb-error" role="alert"><p>${esc((e && e.message) || 'This tool couldn’t load.')}</p></div>`;
      }
    })();
    function destroy() { destroyed = true; detachAi(); clearTimeout(save.timer); clearTimeout(save.debounce); }
    return { destroy, getAnswers: () => clone(st.a), flush: settle };
  }

  // ------------------------------------------------------------ the document
  function docHtml(doc) {
    const ul = items => `<ul>${items.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
    return `<header class="lsb-doc-head"><p class="lsb-doc-biz">${esc(doc.business_name || 'Your business')}</p><h4 class="lsb-doc-title">${esc(doc.title)}</h4></header>
<h5>Leadership Philosophy</h5>${String(doc.philosophy || '').split(/\n\s*\n/).map(p => `<p>${esc(p)}</p>`).join('')}
<div class="lsb-doc-two"><div><h5>Leadership Commitments</h5>${ul(doc.commitments)}</div><div><h5>Team Expectations</h5>${ul(doc.expectations)}</div></div>
<h5>Core Values</h5>${doc.values.map(v => `<div class="lsb-doc-value"><h6>${esc(v.name)}</h6><p class="lsb-doc-def">${esc(v.definition)}</p>
<div class="lsb-doc-two"><div><p class="lsb-doc-label">What this looks like</p>${ul(v.looks)}</div><div><p class="lsb-doc-label">What this does not look like</p>${ul(v.not)}</div></div>
<p><span class="lsb-doc-label">Leadership commitment:</span> ${esc(v.commitment)}</p></div>`).join('')}
<h5>Decision-Making Principles</h5>${ul(doc.decision_principles)}
<h5>Communication and Accountability Principles</h5>${ul(doc.comm_principles)}`;
  }
  const DOC_CSS = `body{font-family:Georgia,'Times New Roman',serif;color:#0E2B3A;max-width:46rem;margin:2rem auto;padding:0 1rem;line-height:1.55}
.lsb-doc-biz{font-family:Helvetica,Arial,sans-serif;letter-spacing:.14em;text-transform:uppercase;font-size:.8rem;color:#00606F;margin:0}
.lsb-doc-title{font-size:2rem;font-weight:400;margin:.2rem 0 1.25rem}h5{font-family:Helvetica,Arial,sans-serif;font-size:.85rem;letter-spacing:.12em;text-transform:uppercase;color:#00606F;margin:1.6rem 0 .4rem;border-bottom:1px solid #E8E0D4;padding-bottom:.3rem}
h6{font-size:1.25rem;font-weight:400;margin:1rem 0 .2rem}p,li{font-family:Helvetica,Arial,sans-serif;font-size:.95rem;color:#24323B}.lsb-doc-def{font-style:italic}
.lsb-doc-label{font-weight:700;font-size:.85rem}.lsb-doc-two{display:grid;grid-template-columns:1fr 1fr;gap:1rem}ul{margin:.2rem 0 .6rem;padding-left:1.2rem}
.lsb-doc-value{break-inside:avoid}@media(max-width:600px){.lsb-doc-two{grid-template-columns:1fr}}`;
  function printDoc(doc) {
    const prev = document.querySelector('.lsb-print-root'); if (prev) prev.remove();
    const holder = document.createElement('div');
    holder.className = 'lsb-print-root lsb';
    holder.innerHTML = `<div class="lsb-print lsb-doc">${docHtml(doc)}</div>`;
    document.body.appendChild(holder);
    document.documentElement.classList.add('lsb-printing');
    const done = () => { document.documentElement.classList.remove('lsb-printing'); holder.remove(); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    window.print();
  }
  function downloadDoc(doc) {
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(doc.title)}${doc.business_name ? ` · ${esc(doc.business_name)}` : ''}</title><style>${DOC_CSS}</style></head><body>${docHtml(doc)}</body></html>`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
    a.download = `${(doc.business_name || 'leadership').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'leadership'}-leadership-and-culture-standards.html`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // ------------------------------------------------------------ read-only (admin)
  function mountReadOnly(el, { definition: def, response, related, engine: eng } = {}) {
    const E = eng || engine();
    const resp = response || {};
    const a = E.normalize(def, resp.answers);
    const an = E.analysis(def, a, related);
    const doc = E.documentData(def, a, related);
    const status = { not_started: 'Not started', in_progress: 'In progress', completed: 'Completed' }[resp.status] || resp.status || '';
    el.classList.add('lsb', 'lsb-readonly');
    el.innerHTML = `<p>${esc(def.title)} · version ${esc(resp.tool_version || def.version)} · <strong>${esc(status)}</strong></p>
<p><strong>Approved:</strong> philosophy ${a.philosophy.approved ? 'yes' : 'no'} · values ${a.values.length && a.values.every(v => v.definition_approved) ? 'yes' : 'no'} · standards ${a.values.length && a.values.every(v => v.standards.approved) ? 'yes' : 'no'}</p>
<table class="lsb-table"><thead><tr><th scope="col">Area</th><th scope="col">Today</th><th scope="col">Going forward</th></tr></thead><tbody>
${an.alignment.map(r => `<tr><th scope="row">${esc(r.title)}</th><td>${esc(r.current.join(' · ') || 'Not answered')}</td><td>${esc(r.ideal.join(' · ') || 'Not answered')}</td></tr>`).join('')}</tbody></table>
<p><strong>Insights:</strong> ${esc(an.insights.map(i => i.title).join(' · ') || 'None yet')}</p>
<details><summary>Leadership & Culture Standards document</summary><div class="lsb-doc">${docHtml(doc)}</div></details>`;
  }

  T.tools['leadership-standards'] = { id: 'leadership-standards', schema_version: 1, mount, mountReadOnly, docHtml };
})(typeof self !== 'undefined' ? self : this);
