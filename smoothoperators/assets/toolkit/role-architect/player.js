/* Omi Toolkit · Role Architect player (schema version 1).
   Dashboard (Business Roles · Role Blueprints) → the Role Blueprint builder
   (Role · Purpose · Outcomes · Responsibilities · Success Standards · Collaboration)
   → the role's private analysis and its shareable Role Blueprint.
   Autosaves, resumes, stays editable. Requires engine.js first.

   OmiToolkit.tools['role-architect'].mount(el, { definition, context, adapter, related, next, onComplete })
   adapter: load() · save(answers) · submit(answers) · assist(request)?   (assist may reject with code 'ai_unavailable') */
(function (root) {
  'use strict';
  const T = (root.OmiToolkit = root.OmiToolkit || {});
  T.tools = T.tools || {};
  const engine = () => (T.engines || {})['role-architect'];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clone = o => JSON.parse(JSON.stringify(o || {}));
  const isReadOnlyError = e => e && (e.code === 'read_only' || e.code === 'preview_read_only');
  const fmtDate = iso => { try { return iso ? new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : ''; } catch { return ''; } };
  const CLASS_LABEL = { needs_definition: 'Needs Definition', taking_shape: 'Taking Shape', clearly_defined: 'Clearly Defined', not_assessed: 'Not yet assessed' };
  const DIM_LABEL = { purpose: 'Purpose Clarity', outcomes: 'Outcome Ownership', alignment: 'Responsibility Alignment', performance: 'Performance Clarity', collaboration: 'Collaboration Clarity', owner: 'Owner Dependency' };
  const STATUS_LABEL = { strong: 'Clear', partial: 'Partly clear', weak: 'Unclear', not_assessed: 'Not yet assessed', intentional: 'Held by you, documented', owner_held: 'Held by you', possible: 'Possible dependency', low: 'Low' };
  let seq = 0;

  function mount(el, opts) {
    const E = opts.engine || engine();
    if (!E) throw new Error('Load engine.js before player.js');
    const def = opts.definition;
    const related = opts.related || null;
    const pid = `ra${++seq}`;
    const STEPS = def.steps;
    const st = { view: 'dashboard', tab: 'blueprints', roleId: null, step: 'identify', a: E.normalize(def, {}), server: null, readOnly: false, submitted: false,
      assist: null, assistBusy: false, confirm: null, justSaved: false, showArchived: false };
    const save = { inflight: null, dirty: false, attempt: 0, timer: null, debounce: null, status: 'idle' };
    let destroyed = false;
    el.classList.add('ra');
    el.innerHTML = '<p class="ra-muted" role="status">Loading…</p>';
    const fnNames = E.functionNames(def, related);
    const allFunctions = () => ((related && related.map_functions && related.map_functions.length) ? related.map_functions.map(f => ({ id: f.id, name: f.name })) : def.functions);
    const role = () => st.a.roles.find(r => r.id === st.roleId) || null;
    const roleTitle = r => (r && r.title) || 'Untitled role';
    const others = r => st.a.roles.filter(x => !x.archived && x.id !== r.id);

    // ------------------------------------------------------------ saving
    function setSave(status) {
      save.status = status;
      const box = el.querySelector('[data-save]');
      if (!box) return;
      box.className = `ra-save ra-save-${status}`;
      box.innerHTML = esc({ idle: '', saving: 'Saving…', saved: 'All changes saved.', error: 'Your last change didn’t save. ', readonly: 'Preview: changes aren’t saved.' }[status])
        + (status === 'error' ? '<button type="button" class="ra-link" data-retry>Retry now</button>' : '');
      const b = box.querySelector('[data-retry]');
      if (b) b.addEventListener('click', () => { save.attempt = 0; flush(); });
    }
    function touch(r) { if (r) r.updated_at = new Date().toISOString(); }
    function changed({ wait = 0, r = role() } = {}) {
      touch(r);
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

    // ------------------------------------------------------------ shell
    function tabs() {
      return `<nav class="ra-tabs" aria-label="Role Architect sections"><ul>${def.sections.map(s => s.active
        ? `<li><button type="button" data-tab="${esc(s.id)}"${st.view === 'dashboard' && st.tab === s.id ? ' aria-current="page"' : ''}>${esc(s.label)}</button></li>`
        : `<li><span class="ra-tab-soon" aria-disabled="true">${esc(s.label)} <small>${esc(s.note || 'Coming soon')}</small></span></li>`).join('')}</ul></nav>`;
    }
    function shell(body) {
      el.innerHTML = `${tabs()}${body}<p class="ra-save" data-save role="status" aria-live="polite"></p>`;
      el.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { st.view = 'dashboard'; st.tab = b.dataset.tab; st.assist = null; render(); focusTitle(); }));
      setSave(st.readOnly ? 'readonly' : save.status === 'error' ? 'error' : save.status === 'saved' ? 'saved' : 'idle');
    }
    function focusTitle() { const h = el.querySelector('.ra-title'); if (h) { h.focus(); h.scrollIntoView({ block: 'start' }); } }

    // ------------------------------------------------------------ dashboard
    function summaryHtml() {
      const s = E.summary(def, st.a, related);
      const tile = (n, label) => `<div class="ra-stat"><span class="ra-stat-n">${n}</span><span class="ra-stat-l">${esc(label)}</span></div>`;
      return `<div class="ra-stats" role="group" aria-label="Your roles at a glance">${tile(s.total, 'Total roles')}${tile(s.completed, 'Completed Role Blueprints')}${tile(s.owner_roles, 'Roles held by you')}${tile(s.unassigned, 'Unassigned roles')}${tile(s.future, 'Future roles')}${tile(s.needs_clarity, 'Roles needing more clarity')}</div>`;
    }
    function card(r) {
      const x = E.assessRole(def, st.a, r.id, related);
      const done = E.isComplete(def, r);
      const stepN = STEPS.findIndex(s => s.id === r.step) + 1;
      const fns = r.function_ids.map(id => fnNames.get(id) || id).concat(r.function_other ? [r.function_other] : []).join(', ');
      const owner = r.owner_name || (r.arrangement === 'owner' ? 'You' : r.arrangement === 'unassigned' || !r.arrangement ? 'Unassigned' : '');
      const canDel = E.canDelete(st.a, r.id);
      const confirming = st.confirm && st.confirm.id === r.id;
      return `<li class="ra-card${r.archived ? ' is-archived' : ''}" data-role="${esc(r.id)}">
<div class="ra-card-head"><h3>${esc(roleTitle(r))}</h3><span class="ra-tag ra-tag-${esc(x.classification)}">${esc(CLASS_LABEL[x.classification])}</span></div>
<dl class="ra-meta"><div><dt>Business function</dt><dd>${esc(fns || 'Not chosen yet')}</dd></div><div><dt>Current owner</dt><dd>${esc(owner || '—')}</dd></div>
<div><dt>Role</dt><dd>${r.status === 'future' ? 'Future' : r.status === 'current' ? 'Current' : '—'}</dd></div>
<div><dt>Blueprint</dt><dd>${r.archived ? 'Archived' : done ? 'Complete' : `In progress · step ${stepN} of ${STEPS.length}`}</dd></div>
<div><dt>Last updated</dt><dd>${esc(fmtDate(r.updated_at) || '—')}</dd></div></dl>
<div class="ra-card-actions">${r.archived ? `<button type="button" class="ra-btn ra-btn-secondary ra-btn-sm" data-restore="${esc(r.id)}">Restore<span class="ra-sr">: ${esc(roleTitle(r))}</span></button>`
  : `<button type="button" class="ra-btn ra-btn-primary ra-btn-sm" data-open="${esc(r.id)}">${done ? 'View' : 'Continue'}<span class="ra-sr">: ${esc(roleTitle(r))}</span></button>
<button type="button" class="ra-btn ra-btn-secondary ra-btn-sm" data-dup="${esc(r.id)}">Duplicate<span class="ra-sr">: ${esc(roleTitle(r))}</span></button>
${confirming ? `<span class="ra-confirm" role="group" aria-label="Confirm">${canDel ? 'Delete this role?' : 'Archive this role?'} <button type="button" class="ra-link" data-yes="${esc(r.id)}">${canDel ? 'Delete' : 'Archive'}</button> <button type="button" class="ra-link" data-no>Keep</button></span>`
    : `<button type="button" class="ra-link" data-remove="${esc(r.id)}">${canDel ? 'Delete' : 'Archive'}<span class="ra-sr">: ${esc(roleTitle(r))}</span></button>`}`}</div></li>`;
    }
    function startBox() {
      const sug = E.startSuggestion(def, st.a, related);
      return `<section class="ra-start" aria-labelledby="${pid}-start"><h3 id="${pid}-start">Where to start</h3><p>You only need one Role Blueprint today. Start with a role that:</p>
<ul>${def.start_with.map(s => `<li>${esc(s)}</li>`).join('')}</ul>${sug ? `<p class="ra-note">${esc(sug.reason)} <button type="button" class="ra-link" data-from-fn="${esc(sug.function_id)}">Create a ${esc(sug.name)} role</button></p>` : ''}</section>`;
    }
    function renderDashboard() {
      const act = st.a.roles.filter(r => !r.archived);
      const arch = st.a.roles.filter(r => r.archived);
      let body;
      if (st.tab === 'roles') {
        const fns = allFunctions();
        const fromMap = !!(related && related.map_functions && related.map_functions.length);
        const unfiled = act.filter(r => !r.function_ids.some(id => fns.some(f => f.id === id)));
        body = `<p class="ra-kicker">Business Roles</p><h2 class="ra-title" tabindex="-1">Your business functions and the roles in them</h2>
<p class="ra-measure ra-muted">${fromMap ? 'These are the functions from your Business Function Map, with who owns them today.' : 'You haven’t finished a Business Function Map, so these are the common business functions. You can still create any role.'} A function can hold several roles, and one person can hold several roles.</p>
<ul class="ra-fns">${fns.map(f => {
          const m = fromMap ? related.map_functions.find(x => x.id === f.id) : null;
          const inFn = act.filter(r => r.function_ids.includes(f.id));
          return `<li class="ra-fn"><div class="ra-fn-head"><h3>${esc(f.name)}</h3>${m && m.current && m.current.owner_label ? `<span class="ra-muted ra-small">Today: ${esc(m.current.owner_label)}${m.current.person ? ` (${esc(m.current.person)})` : ''}${m.next && m.next.owner_label && m.next.owner !== m.current.owner ? ` · Next stage: ${esc(m.next.owner_label)}` : ''}</span>` : ''}</div>
${inFn.length ? `<ul class="ra-fn-roles">${inFn.map(r => `<li><button type="button" class="ra-link" data-open="${esc(r.id)}">${esc(roleTitle(r))}</button> <span class="ra-muted ra-small">${esc(r.owner_name || (r.arrangement === 'owner' ? 'You' : 'Unassigned'))}${r.status === 'future' ? ' · future' : ''}</span></li>`).join('')}</ul>` : '<p class="ra-muted ra-small">No roles yet.</p>'}
<button type="button" class="ra-btn ra-btn-quiet ra-btn-sm" data-from-fn="${esc(f.id)}">Create a role in ${esc(f.name)}</button></li>`;
        }).join('')}</ul>
${unfiled.length ? `<h3 class="ra-h3">Other roles</h3><ul class="ra-fn-roles">${unfiled.map(r => `<li><button type="button" class="ra-link" data-open="${esc(r.id)}">${esc(roleTitle(r))}</button></li>`).join('')}</ul>` : ''}
<p><button type="button" class="ra-btn ra-btn-primary" data-new>Add a role manually</button></p>`;
      } else {
        body = `<p class="ra-kicker">Role Blueprints</p><h2 class="ra-title" tabindex="-1">${esc(def.title)}</h2><p class="ra-measure">${esc(def.intro)}</p>
${act.length ? summaryHtml() : ''}${act.filter(r => E.isComplete(def, r)).length ? '' : startBox()}
<div class="ra-row ra-add"><button type="button" class="ra-btn ra-btn-primary" data-new>Add a role</button>${related && related.map_functions && related.map_functions.length ? '<button type="button" class="ra-btn ra-btn-secondary" data-tab-go="roles">Start from my business functions</button>' : ''}</div>
${act.length ? `<ul class="ra-cards">${act.map(card).join('')}</ul>` : '<p class="ra-muted">No roles yet. Add one, or start from one of your business functions.</p>'}
${arch.length ? `<details class="ra-archived"${st.showArchived ? ' open' : ''}><summary>Archived roles (${arch.length})</summary><ul class="ra-cards">${arch.map(card).join('')}</ul></details>` : ''}
${st.submitted && opts.next ? nextHtml(opts.next) : ''}`;
      }
      shell(body);
      el.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => openRole(b.dataset.open)));
      el.querySelectorAll('[data-new]').forEach(b => b.addEventListener('click', () => newRole(E.blankRole(def))));
      el.querySelectorAll('[data-from-fn]').forEach(b => b.addEventListener('click', () => {
        const id = b.dataset.fromFn;
        const m = related && related.map_functions ? related.map_functions.find(f => f.id === id) : null;
        newRole(E.roleFromFunction(def, m || { id, name: fnNames.get(id) || id }));
      }));
      el.querySelectorAll('[data-tab-go]').forEach(b => b.addEventListener('click', () => { st.tab = b.dataset.tabGo; render(); focusTitle(); }));
      el.querySelectorAll('[data-dup]').forEach(b => b.addEventListener('click', () => {
        const r = st.a.roles.find(x => x.id === b.dataset.dup);
        if (!r || st.a.roles.length >= def.limits.roles) return;
        const c = E.duplicateRole(def, r);
        st.a.roles.push(c); changed({ r: c }); openRole(c.id);
      }));
      el.querySelectorAll('[data-remove]').forEach(b => b.addEventListener('click', () => { st.confirm = { id: b.dataset.remove }; render(); const y = el.querySelector('[data-yes]'); if (y) y.focus(); }));
      el.querySelectorAll('[data-no]').forEach(b => b.addEventListener('click', () => { const id = st.confirm && st.confirm.id; st.confirm = null; render(); const r = el.querySelector(`[data-remove="${id}"]`); if (r) r.focus(); }));
      el.querySelectorAll('[data-yes]').forEach(b => b.addEventListener('click', () => {
        const id = b.dataset.yes;
        if (E.canDelete(st.a, id)) st.a.roles = st.a.roles.filter(r => r.id !== id);
        else { const r = st.a.roles.find(x => x.id === id); r.archived = true; touch(r); st.showArchived = false; }
        st.confirm = null; changed({ r: null }); render(); focusTitle();
      }));
      el.querySelectorAll('[data-restore]').forEach(b => b.addEventListener('click', () => { const r = st.a.roles.find(x => x.id === b.dataset.restore); r.archived = false; changed({ r }); st.showArchived = true; render(); }));
      el.querySelector('.ra-archived') && el.querySelector('.ra-archived').addEventListener('toggle', e => { st.showArchived = e.target.open; });
      wireComplete();
    }
    function newRole(r) {
      if (st.a.roles.filter(x => !x.archived).length >= def.limits.roles) return;
      st.a.roles.push(r); changed({ r }); openRole(r.id);
    }
    function openRole(id) {
      const r = st.a.roles.find(x => x.id === id);
      if (!r) return;
      st.view = 'role'; st.roleId = id; st.assist = null; st.justSaved = false;
      st.step = E.isComplete(def, r) ? 'review' : r.step || 'identify';
      render(); focusTitle();
    }

    // ------------------------------------------------------------ builder frame
    function stepper(r) {
      const items = STEPS.map(s => ({ id: s.id, label: s.label })).concat({ id: 'review', label: 'Your Blueprint' });
      const i = items.findIndex(x => x.id === st.step);
      return `<nav class="ra-steps" aria-label="Role Blueprint steps"><ol>${items.map((s, n) => {
        const ok = s.id === 'review' ? E.roleValidation(def, r).complete : E.validateStep(def, r, s.id).complete;
        return `<li><button type="button" data-step="${esc(s.id)}"${s.id === st.step ? ' aria-current="step"' : ''} class="${ok && s.id !== st.step ? 'is-done' : ''}"><span class="ra-step-n" aria-hidden="true">${n + 1}</span>${esc(s.label)}${ok && s.id !== 'review' ? '<span class="ra-sr"> (done)</span>' : ''}</button></li>`;
      }).join('')}</ol><div class="ra-bar" aria-hidden="true"><span style="width:${Math.round(((i + 1) / items.length) * 100)}%"></span></div></nav>`;
    }
    function frame(r, S, body, actions) {
      shell(`<p class="ra-back"><button type="button" class="ra-link" data-home>← All roles</button></p>
<p class="ra-kicker">Role Blueprint · ${esc(roleTitle(r))}</p>${stepper(r)}
<h2 class="ra-title" tabindex="-1">${esc(S.question || S.title)}</h2>${S.guidance ? `<p class="ra-guide ra-measure">${esc(S.guidance)}</p>` : ''}
<div class="ra-missing" data-missing role="alert" hidden></div>${body}
<div class="ra-actions">${actions}</div><p class="ra-error" data-error role="alert" hidden></p>`);
      el.querySelector('[data-home]').addEventListener('click', () => { st.view = 'dashboard'; st.tab = 'blueprints'; st.assist = null; render(); focusTitle(); });
      el.querySelectorAll('[data-step]').forEach(b => b.addEventListener('click', () => goStep(b.dataset.step)));
      el.querySelectorAll('[data-next]').forEach(b => b.addEventListener('click', () => next()));
      el.querySelectorAll('[data-prev]').forEach(b => b.addEventListener('click', () => goStep(prevOf(st.step))));
    }
    const order = () => STEPS.map(s => s.id).concat('review');
    const prevOf = s => order()[Math.max(0, order().indexOf(s) - 1)];
    function goStep(step) {
      const r = role();
      st.step = step; st.assist = null;
      if (step !== 'review') { r.step = step; changed({ wait: 400 }); }
      render(); focusTitle();
    }
    function showMissing(missing) {
      const box = el.querySelector('[data-missing]');
      box.hidden = false;
      box.innerHTML = `<p><strong>${missing.length === 1 ? 'One thing still needs your attention' : 'A few things still need your attention'}:</strong></p><ul>${missing.map(m => `<li>${esc(m.label)}</li>`).join('')}</ul>`;
      const first = el.querySelector(`[data-key="${missing[0].id}"]`);
      if (first) { first.scrollIntoView({ block: 'center' }); first.focus({ preventScroll: true }); } else box.scrollIntoView({ block: 'center' });
    }
    function next() {
      const r = role();
      const v = E.validateStep(def, r, st.step);
      if (!v.complete) { showMissing(v.missing); return; }
      goStep(order()[order().indexOf(st.step) + 1]);
    }
    const navButtons = (first, label) => `${first ? '' : '<button type="button" class="ra-btn ra-btn-secondary" data-prev>Back</button>'}<button type="button" class="ra-btn ra-btn-primary" data-next>${esc(label || 'Continue')}</button>`;

    // ------------------------------------------------------------ assistance
    const ACTION_LABEL = { write: 'Help me write this', example: 'Give me an example', specific: 'Make this more specific', outcome: 'Turn this into an outcome', missing: 'Suggest what’s missing' };
    const STEP_ACTIONS = { purpose: ['write', 'example', 'specific'], outcomes: ['write', 'outcome', 'example', 'missing'], responsibilities: ['write', 'missing', 'specific', 'example'],
      standards: ['write', 'missing', 'specific', 'example'], collaboration: ['write'] };
    function assistBar(step) {
      const acts = STEP_ACTIONS[step] || [];
      const a = st.assist;
      return `<section class="ra-assist" aria-labelledby="${pid}-as"><h3 id="${pid}-as" class="ra-sr">Suggestions</h3><div class="ra-assist-bar">${acts.map(x => `<button type="button" class="ra-chipbtn" data-assist="${x}"${st.assistBusy ? ' disabled' : ''}>${esc(ACTION_LABEL[x])}</button>`).join('')}</div>
<div class="ra-assist-out" aria-live="polite">${st.assistBusy ? '<p class="ra-muted" role="status">Thinking about your role…</p>' : a ? `${a.note ? `<p class="ra-muted ra-small">${esc(a.note)}</p>` : ''}
${a.suggestions.length ? `<p class="ra-small ra-assist-src">${a.source === 'ai' ? 'AI suggestions. Accept, edit or dismiss each one; nothing changes until you do.' : 'Suggestions to start from. Accept, edit or dismiss each one; nothing changes until you do.'}${a.suggestions.some(s => s.placeholder) ? ' Fill in anything in [brackets].' : ''}</p>
<ul class="ra-sugs">${a.suggestions.map((s, i) => `<li class="ra-sug"><p>${s.example ? `<span class="ra-tag">Example</span> ` : ''}${s.from ? `<span class="ra-muted">${esc(s.from)} →</span> ` : ''}${esc(s.text)}${s.replaces && s.replaces !== 'purpose' ? ` <span class="ra-muted ra-small">(replaces ${esc(itemText(s.replaces))})</span>` : ''}</p>
<div class="ra-row">${s.example && st.step !== 'outcomes' && st.step !== 'standards' && st.step !== 'responsibilities' ? '' : `<button type="button" class="ra-btn ra-btn-sm ra-btn-primary" data-accept="${i}">Accept<span class="ra-sr">: ${esc(s.text)}</span></button>`}
<button type="button" class="ra-btn ra-btn-sm ra-btn-secondary" data-edit-sug="${i}">Edit<span class="ra-sr">: ${esc(s.text)}</span></button><button type="button" class="ra-link" data-dismiss="${i}">Dismiss<span class="ra-sr">: ${esc(s.text)}</span></button></div></li>`).join('')}</ul>` : ''}` : ''}</div></section>`;
    }
    function itemText(id) {
      const r = role();
      const x = [...r.outcomes, ...r.responsibilities, ...r.standards].find(i => i.id === id);
      return x ? `“${x.text}”` : '';
    }
    async function runAssist(action) {
      const r = role();
      const draft = el.querySelector('[data-draft]');
      const req = { action, step: st.step, role_id: r.id, text: draft ? draft.value.trim() : '', outcome_id: null };
      st.assistBusy = true; st.assist = null; render();
      let out = null;
      await settle();
      if (opts.adapter.assist && !st.readOnly) {
        try { out = await opts.adapter.assist(req, clone(E.normalize(def, st.a))); } catch (e) { out = null; }
      }
      if (!out || !out.suggestions) out = E.assistLocal(def, st.a, req, related);
      if (destroyed) return;
      st.assistBusy = false; st.assist = out; render();
      const first = el.querySelector('[data-accept], [data-edit-sug]');
      if (first) first.focus(); else { const o = el.querySelector('.ra-assist-out'); if (o) o.focus && o.focus(); }
    }
    function acceptSuggestion(i, edit) {
      const r = role();
      const s = st.assist.suggestions[i];
      if (!s) return;
      if (edit) {
        const target = st.step === 'purpose' ? el.querySelector('[data-key="purpose"]') : el.querySelector('[data-draft]');
        if (target) { target.value = s.text; target.focus(); target.dispatchEvent(new Event('input')); }
        if (s.replaces && st.step !== 'purpose') st.pendingReplace = s.replaces;
        if (s.outcome_ids || s.outcome_id) st.pendingLink = s.outcome_ids || [s.outcome_id];
        return;
      }
      const L = def.limits;
      if (st.step === 'purpose') r.purpose = s.text;
      else if (s.replaces) {
        const x = [...r.outcomes, ...r.responsibilities, ...r.standards].find(o => o.id === s.replaces);
        if (x) x.text = s.text;
      } else if (st.step === 'outcomes' && r.outcomes.length < L.outcomes) r.outcomes.push({ id: E.uid('o'), text: s.text });
      else if (st.step === 'responsibilities' && r.responsibilities.length < L.responsibilities) r.responsibilities.push({ id: E.uid('p'), text: s.text, outcome_ids: s.outcome_ids || [] });
      else if (st.step === 'standards' && r.standards.length < L.standards) r.standards.push({ id: E.uid('s'), text: s.text, outcome_id: s.outcome_id || null });
      else if (st.step === 'collaboration' && s.relation && r.relations.length < L.relations) r.relations.push({ id: E.uid('h'), kind: s.relation.kind, role_id: s.relation.role_id, role_name: '', receives: '', provides: '', output_to_role_id: null, output_to_name: '' });
      st.assist.suggestions.splice(i, 1);
      changed(); render();
      const nextBtn = el.querySelector('[data-accept], [data-edit-sug]') || el.querySelector('.ra-title');
      if (nextBtn) nextBtn.focus();
    }
    function wireAssist() {
      el.querySelectorAll('[data-assist]').forEach(b => b.addEventListener('click', () => runAssist(b.dataset.assist)));
      el.querySelectorAll('[data-accept]').forEach(b => b.addEventListener('click', () => acceptSuggestion(Number(b.dataset.accept), false)));
      el.querySelectorAll('[data-edit-sug]').forEach(b => b.addEventListener('click', () => acceptSuggestion(Number(b.dataset.editSug), true)));
      el.querySelectorAll('[data-dismiss]').forEach(b => b.addEventListener('click', () => { st.assist.suggestions.splice(Number(b.dataset.dismiss), 1); render(); const f = el.querySelector('[data-accept], [data-edit-sug], [data-assist]'); if (f) f.focus(); }));
    }

    // ------------------------------------------------------------ list editor (outcomes, responsibilities, standards)
    function listEditor(kind, items, extra) {
      const r = role();
      const label = { outcomes: 'Outcome', responsibilities: 'Responsibility', standards: 'Success standard' }[kind];
      const max = def.limits[kind];
      return `<ol class="ra-items" data-key="${kind}" tabindex="-1">${items.map((x, i) => `<li class="ra-item" data-item="${esc(x.id)}">
<div class="ra-item-row"><label class="ra-sr" for="${pid}-${x.id}">${esc(label)} ${i + 1}</label><input id="${pid}-${x.id}" type="text" maxlength="${def.limits.text}" value="${esc(x.text)}" data-text="${esc(x.id)}">
<button type="button" class="ra-link" data-del="${esc(x.id)}">Remove<span class="ra-sr"> ${esc(label.toLowerCase())} ${i + 1}</span></button></div>${extra ? extra(x, i) : ''}</li>`).join('')}</ol>
${items.length < max ? `<div class="ra-add-item"><label for="${pid}-draft">${items.length ? `Add another ${label.toLowerCase()}` : `Add ${label.toLowerCase() === 'outcome' ? 'an' : 'a'} ${label.toLowerCase()}`}</label>
<div class="ra-row"><input id="${pid}-draft" type="text" maxlength="${def.limits.text}" data-draft><button type="button" class="ra-btn ra-btn-secondary" data-add>Add</button></div></div>` : `<p class="ra-muted ra-small">That’s the most this tool holds for one role.</p>`}`;
    }
    function wireList(kind, makeItem) {
      const r = role();
      const list = r[kind];
      el.querySelectorAll('[data-text]').forEach(inp => inp.addEventListener('input', () => { const x = list.find(i => i.id === inp.dataset.text); if (x) { x.text = inp.value; changed({ wait: 800 }); } }));
      el.querySelectorAll('[data-text]').forEach(inp => inp.addEventListener('change', () => { const x = list.find(i => i.id === inp.dataset.text); if (x && !inp.value.trim()) { r[kind] = list.filter(i => i !== x); unlink(r, x.id); changed(); render(); } }));
      el.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => { r[kind] = r[kind].filter(i => i.id !== b.dataset.del); unlink(r, b.dataset.del); changed(); render(); const d = el.querySelector('[data-draft]'); if (d) d.focus(); }));
      const draft = el.querySelector('[data-draft]');
      const add = () => {
        const v = draft.value.trim();
        if (!v) { draft.focus(); return; }
        if (st.pendingReplace) {
          const x = r[kind].find(i => i.id === st.pendingReplace);
          st.pendingReplace = null;
          if (x) { x.text = v; st.pendingLink = null; changed(); st.assist = null; render(); el.querySelector('[data-draft]') && el.querySelector('[data-draft]').focus(); return; }
        }
        r[kind].push(makeItem(v, st.pendingLink || null));
        st.pendingLink = null;
        changed(); render(); const d = el.querySelector('[data-draft]'); if (d) d.focus();
      };
      if (draft) {
        el.querySelector('[data-add]').addEventListener('click', add);
        draft.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
      }
    }
    function unlink(r, id) {
      r.responsibilities.forEach(p => { p.outcome_ids = p.outcome_ids.filter(x => x !== id); });
      r.standards.forEach(s => { if (s.outcome_id === id) s.outcome_id = null; });
    }

    // ------------------------------------------------------------ steps
    function renderIdentify(r, S) {
      const fns = allFunctions().slice();
      for (const id of r.function_ids) if (!fns.some(f => f.id === id)) fns.push({ id, name: fnNames.get(id) || id });
      const opt = (v, cur, label) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(label)}</option>`;
      frame(r, S, `<div class="ra-grid">
<div class="ra-field"><label for="${pid}-title">Role title <span class="ra-req">(required)</span></label><input id="${pid}-title" type="text" maxlength="${def.limits.title}" value="${esc(r.title)}" data-key="title" placeholder="e.g. Finance Manager"></div>
<fieldset class="ra-group" data-key="functions" tabindex="-1"><legend>Business function <span class="ra-req">(required; choose one or more)</span></legend>
<div class="ra-chips">${fns.map(f => `<label class="ra-chip"><input type="checkbox" value="${esc(f.id)}" data-fn${r.function_ids.includes(f.id) ? ' checked' : ''}><span>${esc(f.name)}</span></label>`).join('')}</div>
<div class="ra-field"><label for="${pid}-fo">Another function <span class="ra-opt">(optional)</span></label><input id="${pid}-fo" type="text" maxlength="${def.limits.name}" value="${esc(r.function_other)}" data-fo></div></fieldset>
<fieldset class="ra-group" data-key="status" tabindex="-1"><legend>Role status <span class="ra-req">(required)</span></legend><div class="ra-chips">
<label class="ra-chip"><input type="radio" name="${pid}-st" value="current" data-status${r.status === 'current' ? ' checked' : ''}><span>Current: this role exists today</span></label>
<label class="ra-chip"><input type="radio" name="${pid}-st" value="future" data-status${r.status === 'future' ? ' checked' : ''}><span>Future: not staffed yet</span></label></div></fieldset>
<div class="ra-two">
<div class="ra-field"><label for="${pid}-ar">Arrangement <span class="ra-opt">(if applicable)</span></label><select id="${pid}-ar" data-arr>${opt('', r.arrangement, 'Choose…')}${def.arrangements.map(x => opt(x.id, r.arrangement, x.label)).join('')}</select></div>
<div class="ra-field"><label for="${pid}-ow">Current owner <span class="ra-opt">(the person in it today)</span></label><input id="${pid}-ow" type="text" maxlength="${def.limits.name}" value="${esc(r.owner_name)}" data-ow placeholder="${r.status === 'future' ? 'Leave blank if not hired yet' : 'Name, or “Me”'}">
<button type="button" class="ra-link ra-small" data-me>That’s me</button></div></div>
<div class="ra-field"><label for="${pid}-rt">Reports to <span class="ra-opt">(if applicable)</span></label><select id="${pid}-rt" data-rt>${opt('', r.reports_to.role_id || '', r.reports_to.text ? 'Someone else (type below)' : 'No one / not set')}${others(r).map(o => opt(o.id, r.reports_to.role_id || '', roleTitle(o))).join('')}${opt('__other', r.reports_to.role_id ? '' : (r.reports_to.text ? '__other' : 'x'), 'Someone else…')}</select>
<input type="text" class="ra-mt" maxlength="${def.limits.name}" aria-label="Reports to (name or role)" value="${esc(r.reports_to.text)}" data-rtt ${r.reports_to.role_id || !r.reports_to.text ? 'hidden' : ''} placeholder="Name or role"></div></div>`,
      navButtons(true));
      const T2 = el.querySelector(`#${pid}-title`);
      T2.addEventListener('input', () => { r.title = T2.value; changed({ wait: 800 }); });
      el.querySelectorAll('[data-fn]').forEach(c => c.addEventListener('change', () => { r.function_ids = [...el.querySelectorAll('[data-fn]:checked')].map(x => x.value); changed(); }));
      el.querySelector('[data-fo]').addEventListener('input', e => { r.function_other = e.target.value; changed({ wait: 800 }); });
      el.querySelectorAll('[data-status]').forEach(c => c.addEventListener('change', () => { r.status = c.value; changed(); }));
      el.querySelector('[data-arr]').addEventListener('change', e => { r.arrangement = e.target.value; if (r.arrangement === 'owner' && !r.owner_name) { r.owner_name = 'Me'; el.querySelector('[data-ow]').value = 'Me'; } changed(); });
      el.querySelector('[data-ow]').addEventListener('input', e => { r.owner_name = e.target.value; changed({ wait: 800 }); });
      el.querySelector('[data-me]').addEventListener('click', () => { r.owner_name = 'Me'; r.arrangement = 'owner'; changed(); render(); el.querySelector('[data-ow]').focus(); });
      const rt = el.querySelector('[data-rt]'), rtt = el.querySelector('[data-rtt]');
      rt.addEventListener('change', () => {
        if (rt.value === '__other') { r.reports_to.role_id = null; rtt.hidden = false; rtt.focus(); }
        else { r.reports_to = { role_id: rt.value || null, text: '' }; rtt.hidden = true; rtt.value = ''; }
        changed();
      });
      rtt.addEventListener('input', () => { r.reports_to.text = rtt.value; changed({ wait: 800 }); });
    }
    function renderPurpose(r, S) {
      frame(r, S, `<p class="ra-example"><span class="ra-tag">Example</span> ${esc(S.example)}</p>
<div class="ra-field"><label for="${pid}-pu">Why does ${esc(roleTitle(r))} exist? <span class="ra-req">(required)</span></label><textarea id="${pid}-pu" rows="4" maxlength="${def.limits.purpose}" data-key="purpose">${esc(r.purpose)}</textarea></div>${assistBar('purpose')}`, navButtons(false));
      el.querySelector('[data-key="purpose"]').addEventListener('input', e => { r.purpose = e.target.value; changed({ wait: 800 }); });
      wireAssist();
    }
    function renderOutcomes(r, S) {
      const tasky = r.outcomes.filter(o => E.isTaskLike(o.text));
      frame(r, S, `<div class="ra-pairs" role="table" aria-label="Tasks and outcomes"><div role="row" class="ra-pair ra-pair-head"><span role="columnheader">Task</span><span role="columnheader">Outcome</span></div>
${S.pairs.map(([t, o]) => `<div role="row" class="ra-pair"><span role="cell">${esc(t)}</span><span role="cell">${esc(o)}</span></div>`).join('')}</div>
${listEditor('outcomes', r.outcomes)}
<p class="ra-hint ra-small">${r.outcomes.length < 3 ? `Most roles own three to five primary outcomes. You have ${r.outcomes.length}; you can continue with fewer.` : r.outcomes.length > 5 ? 'More than five outcomes can mean this is really two roles. That’s fine to keep for now.' : `${r.outcomes.length} outcomes. That’s a good range.`}</p>
${tasky.length ? `<p class="ra-note ra-small">${tasky.length === 1 ? `“${esc(tasky[0].text)}” reads` : `${tasky.length} of these read`} like a task. Try “Turn this into an outcome”.</p>` : ''}${assistBar('outcomes')}`, navButtons(false));
      wireList('outcomes', v => ({ id: E.uid('o'), text: v }));
      wireAssist();
    }
    function renderResponsibilities(r, S) {
      const unsupported = r.outcomes.filter(o => !r.responsibilities.some(p => p.outcome_ids.includes(o.id)));
      const orphans = r.responsibilities.filter(p => !p.outcome_ids.length);
      frame(r, S, `<details class="ra-example-box"><summary>See an example</summary><p><strong>Outcome:</strong> ${esc(S.example.outcome)}</p><ul>${S.example.items.map(t => `<li>${esc(t)}</li>`).join('')}</ul></details>
${listEditor('responsibilities', r.responsibilities, p => r.outcomes.length ? `<fieldset class="ra-links"><legend class="ra-small">Supports which outcome?</legend>${r.outcomes.map(o => `<label class="ra-mini"><input type="checkbox" data-link="${esc(p.id)}" value="${esc(o.id)}"${p.outcome_ids.includes(o.id) ? ' checked' : ''}><span>${esc(o.text)}</span></label>`).join('')}</fieldset>` : '')}
${(unsupported.length || orphans.length) && r.responsibilities.length ? `<div class="ra-note ra-small"><p><strong>Check the fit:</strong></p><ul>${unsupported.map(o => `<li>No responsibilities support “${esc(o.text)}” yet.</li>`).join('')}${orphans.length ? `<li>${orphans.length} responsibilit${orphans.length === 1 ? 'y isn’t' : 'ies aren’t'} linked to an outcome.</li>` : ''}</ul></div>` : ''}${assistBar('responsibilities')}`, navButtons(false));
      wireList('responsibilities', (v, link) => ({ id: E.uid('p'), text: v, outcome_ids: link || (r.outcomes.length === 1 ? [r.outcomes[0].id] : []) }));
      el.querySelectorAll('[data-link]').forEach(c => c.addEventListener('change', () => {
        const p = r.responsibilities.find(x => x.id === c.dataset.link);
        p.outcome_ids = [...el.querySelectorAll(`[data-link="${p.id}"]:checked`)].map(x => x.value);
        changed();
      }));
      wireAssist();
    }
    function renderStandards(r, S) {
      frame(r, S, `<details class="ra-example-box"><summary>See examples</summary><ul>${S.examples.map(t => `<li>${esc(t)}</li>`).join('')}</ul></details>
${listEditor('standards', r.standards, s => r.outcomes.length ? `<div class="ra-field ra-field-inline"><label for="${pid}-so-${s.id}" class="ra-small">For outcome</label><select id="${pid}-so-${s.id}" data-sout="${esc(s.id)}"><option value="">Whole role</option>${r.outcomes.map(o => `<option value="${esc(o.id)}"${s.outcome_id === o.id ? ' selected' : ''}>${esc(o.text)}</option>`).join('')}</select></div>` : '')}
${r.standards.filter(s => E.isVague(s.text)).length ? `<p class="ra-note ra-small">Some standards could be read differently by different people. “Make this more specific” can help.</p>` : ''}${assistBar('standards')}`, navButtons(false));
      wireList('standards', (v, link) => ({ id: E.uid('s'), text: v, outcome_id: link ? link[0] : null }));
      el.querySelectorAll('[data-sout]').forEach(s => s.addEventListener('change', () => { const x = r.standards.find(i => i.id === s.dataset.sout); x.outcome_id = s.value || null; changed(); }));
      wireAssist();
    }
    function renderCollaboration(r, S) {
      const os = others(r);
      const roleOptions = (cur, name) => `<option value="">${name ? 'Another role (named below)' : 'Choose a role…'}</option>${os.map(o => `<option value="${esc(o.id)}"${o.id === cur ? ' selected' : ''}>${esc(roleTitle(o))}</option>`).join('')}<option value="__new"${!cur && name ? ' selected' : ''}>A role not created yet…</option>`;
      frame(r, S, `${os.length ? '' : '<p class="ra-note ra-small">You don’t have other roles yet. You can name a role that doesn’t exist yet, or skip this step.</p>'}
<ol class="ra-rels">${r.relations.map((h, i) => `<li class="ra-rel" data-rel="${esc(h.id)}"><fieldset><legend>Relationship ${i + 1}</legend>
<div class="ra-two"><div class="ra-field"><label for="${pid}-k-${h.id}">This role…</label><select id="${pid}-k-${h.id}" data-rk="${esc(h.id)}">${def.relation_kinds.map(k => `<option value="${esc(k.id)}"${k.id === h.kind ? ' selected' : ''}>${esc(k.label)}</option>`).join('')}</select></div>
<div class="ra-field"><label for="${pid}-r-${h.id}">Role</label><select id="${pid}-r-${h.id}" data-rr="${esc(h.id)}">${roleOptions(h.role_id, h.role_name)}</select>
<input type="text" class="ra-mt" maxlength="${def.limits.name}" aria-label="Name of the role" value="${esc(h.role_name)}" data-rn="${esc(h.id)}" ${h.role_id ? 'hidden' : ''} placeholder="e.g. Bookkeeper">
${!h.role_id && h.role_name ? `<button type="button" class="ra-link ra-small" data-mk="${esc(h.id)}">Add “${esc(h.role_name)}” as a future role</button>` : ''}</div></div>
<div class="ra-field"><label for="${pid}-rc-${h.id}">What information or work this role receives <span class="ra-opt">(optional)</span></label><input id="${pid}-rc-${h.id}" type="text" maxlength="${def.limits.text}" value="${esc(h.receives)}" data-rc="${esc(h.id)}"></div>
<div class="ra-field"><label for="${pid}-rp-${h.id}">What information or work this role provides <span class="ra-opt">(optional)</span></label><input id="${pid}-rp-${h.id}" type="text" maxlength="${def.limits.text}" value="${esc(h.provides)}" data-rp="${esc(h.id)}"></div>
<div class="ra-field"><label for="${pid}-ro-${h.id}">Which role receives the output <span class="ra-opt">(optional)</span></label><select id="${pid}-ro-${h.id}" data-ro="${esc(h.id)}"><option value="">Not set</option>${os.map(o => `<option value="${esc(o.id)}"${o.id === h.output_to_role_id ? ' selected' : ''}>${esc(roleTitle(o))}</option>`).join('')}</select></div>
<button type="button" class="ra-link" data-rdel="${esc(h.id)}">Remove relationship ${i + 1}</button></fieldset></li>`).join('')}</ol>
${r.relations.length < def.limits.relations ? '<button type="button" class="ra-btn ra-btn-secondary" data-radd>Add a working relationship</button>' : ''}${os.length ? assistBar('collaboration') : ''}`,
      navButtons(false, 'Review my Role Blueprint'));
      const H = id => r.relations.find(h => h.id === id);
      el.querySelector('[data-radd]') && el.querySelector('[data-radd]').addEventListener('click', () => {
        r.relations.push({ id: E.uid('h'), kind: 'collaborates', role_id: null, role_name: '', receives: '', provides: '', output_to_role_id: null, output_to_name: '' });
        render(); const s = el.querySelectorAll('[data-rr]'); s[s.length - 1].focus();
      });
      el.querySelectorAll('[data-rk]').forEach(s => s.addEventListener('change', () => { H(s.dataset.rk).kind = s.value; changed(); }));
      el.querySelectorAll('[data-rr]').forEach(s => s.addEventListener('change', () => {
        const h = H(s.dataset.rr);
        if (s.value === '__new' || s.value === '') { h.role_id = null; const n = el.querySelector(`[data-rn="${h.id}"]`); n.hidden = false; n.focus(); }
        else { h.role_id = s.value; h.role_name = ''; el.querySelector(`[data-rn="${h.id}"]`).hidden = true; }
        changed();
      }));
      el.querySelectorAll('[data-rn]').forEach(i => i.addEventListener('input', () => { H(i.dataset.rn).role_name = i.value; changed({ wait: 800 }); }));
      el.querySelectorAll('[data-rn]').forEach(i => i.addEventListener('change', () => { render(); }));
      el.querySelectorAll('[data-rc]').forEach(i => i.addEventListener('input', () => { H(i.dataset.rc).receives = i.value; changed({ wait: 800 }); }));
      el.querySelectorAll('[data-rp]').forEach(i => i.addEventListener('input', () => { H(i.dataset.rp).provides = i.value; changed({ wait: 800 }); }));
      el.querySelectorAll('[data-ro]').forEach(s => s.addEventListener('change', () => { H(s.dataset.ro).output_to_role_id = s.value || null; changed(); }));
      el.querySelectorAll('[data-rdel]').forEach(b => b.addEventListener('click', () => { r.relations = r.relations.filter(h => h.id !== b.dataset.rdel); changed(); render(); focusTitle(); }));
      el.querySelectorAll('[data-mk]').forEach(b => b.addEventListener('click', () => {
        const h = H(b.dataset.mk);
        if (st.a.roles.length >= def.limits.roles) return;
        const nr = E.blankRole(def, { title: h.role_name, status: 'future', arrangement: 'unassigned' });
        st.a.roles.push(nr); h.role_id = nr.id; h.role_name = '';
        changed(); render();
        const sel = el.querySelector(`[data-rr="${h.id}"]`); if (sel) sel.focus();
      }));
      // Empty relationships (no role picked or named) are dropped on save; keep the UI honest.
      wireAssist();
    }

    // ------------------------------------------------------------ review: analysis + document
    function renderReview(r) {
      const v = E.roleValidation(def, r);
      const done = E.isComplete(def, r);
      const x = E.assessRole(def, st.a, r.id, related);
      const stale = done && r.analyzed_sig && r.analyzed_sig !== x.signature;
      const doc = E.documentData(def, st.a, r.id, related);
      const cls = def.classifications.find(c => c.id === x.classification);
      const analysis = done ? `<section class="ra-private" aria-labelledby="${pid}-an"><p class="ra-private-tag">Private to you · not included in the Role Blueprint you share</p>
<h3 id="${pid}-an">Your Role Blueprint Assessment</h3>
<p class="ra-class"><span class="ra-tag ra-tag-${esc(x.classification)}">${esc(CLASS_LABEL[x.classification])}</span> ${cls ? esc(cls.description) : ''}</p>
${stale ? `<p class="ra-note" role="status">You’ve changed this blueprint since this analysis. <button type="button" class="ra-link" data-regen>Regenerate the analysis</button></p>` : ''}
<h4 class="ra-h4">What You’ve Established</h4><ul class="ra-ul">${x.established.map(s => `<li>${esc(s)}</li>`).join('')}</ul>
<h4 class="ra-h4">What Your Blueprint Reveals</h4>${x.reveals.map(s => `<p class="ra-measure">${esc(s)}</p>`).join('')}
${x.friction.length ? `<h4 class="ra-h4">Where Friction May Exist</h4>${x.friction.map(f => `<div class="ra-insight"><h5>${esc(f.title)}</h5><p>${esc(f.text)}</p></div>`).join('')}` : ''}
${x.growth.length ? `<h4 class="ra-h4">Why This Matters for Growth</h4><ul class="ra-ul">${x.growth.map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}
<div class="ra-nextmove"><p class="ra-kicker">Your Next Best Move</p><p>${esc(x.next_move)}</p></div>
<details class="ra-dims"><summary>How each part of the role reads</summary><dl>${Object.entries(x.dimensions).map(([k, d]) => `<div><dt>${esc(DIM_LABEL[k])}: <span class="ra-dim ra-dim-${esc(d.status)}">${esc(STATUS_LABEL[d.status] || d.status)}</span></dt><dd>${esc(d.note)}</dd></div>`).join('')}</dl>
<p class="ra-muted ra-small">These are developmental indicators based on your answers, not a validated score. They describe what your answers may suggest, not verified facts about your business.</p></details></section>` : '';
      shell(`<p class="ra-back"><button type="button" class="ra-link" data-home>← All roles</button></p>
<p class="ra-kicker">Role Blueprint · ${esc(roleTitle(r))}</p>${stepper(r)}
<h2 class="ra-title" tabindex="-1">${done ? 'Your Role Blueprint' : 'Review your Role Blueprint'}</h2>
${st.justSaved ? '<p class="ra-saved-note" role="status">Your Role Blueprint is saved. You can come back and update it anytime, or add another role below.</p>' : ''}
${!v.complete ? `<div class="ra-missing" role="alert"><p><strong>Before you save, finish:</strong></p><ul>${v.missing.map(m => `<li><button type="button" class="ra-link" data-step-fix="${esc(m.step)}">${esc(m.label)}</button></li>`).join('')}</ul></div>` : ''}
${analysis}
<section class="ra-docwrap" aria-labelledby="${pid}-doc"><h3 id="${pid}-doc">${done ? 'The Role Blueprint to share' : 'Preview'}</h3><p class="ra-muted ra-measure">This is the document you can share with the person in the role, a contractor or a future hire. Your private assessment isn’t included.</p>
<div class="ra-doctools"><button type="button" class="ra-btn ra-btn-quiet" data-print>Print or save as PDF</button><button type="button" class="ra-btn ra-btn-quiet" data-copy>Copy to clipboard</button><button type="button" class="ra-btn ra-btn-quiet" data-dup-this>Duplicate for another role</button><span class="ra-muted" data-copy-msg aria-live="polite"></span></div>
<div class="ra-doc" data-doc>${docHtml(doc)}</div></section>
<div class="ra-actions"><button type="button" class="ra-btn ra-btn-secondary" data-step-fix="identify">Edit this blueprint</button>${done ? `<button type="button" class="ra-btn ra-btn-primary" data-another>Add another role</button>` : `<button type="button" class="ra-btn ra-btn-primary" data-finish>Save Role Blueprint</button>`}</div>
<p class="ra-error" data-error role="alert" hidden></p>
${done && st.submitted && opts.next ? nextHtml(opts.next) : ''}`);
      el.querySelector('[data-home]').addEventListener('click', () => { st.view = 'dashboard'; st.tab = 'blueprints'; render(); focusTitle(); });
      el.querySelectorAll('[data-step]').forEach(b => b.addEventListener('click', () => goStep(b.dataset.step)));
      el.querySelectorAll('[data-step-fix]').forEach(b => b.addEventListener('click', () => goStep(b.dataset.stepFix)));
      const rg = el.querySelector('[data-regen]');
      if (rg) rg.addEventListener('click', () => { r.analyzed_sig = x.signature; changed({ r: null }); render(); const h = el.querySelector(`#${pid}-an`); if (h) { h.setAttribute('tabindex', '-1'); h.focus(); } });
      el.querySelector('[data-print]').addEventListener('click', () => printDoc(doc));
      el.querySelector('[data-copy]').addEventListener('click', async () => {
        const msg = el.querySelector('[data-copy-msg]');
        try { await navigator.clipboard.writeText(E.documentText(doc)); msg.textContent = 'Copied.'; } catch { msg.textContent = 'Copy didn’t work here. Select the document text and copy it.'; }
      });
      el.querySelector('[data-dup-this]').addEventListener('click', () => { if (st.a.roles.length >= def.limits.roles) return; const c = E.duplicateRole(def, r); st.a.roles.push(c); changed({ r: c }); openRole(c.id); });
      const another = el.querySelector('[data-another]');
      if (another) another.addEventListener('click', () => newRole(E.blankRole(def)));
      const fin = el.querySelector('[data-finish]');
      if (fin) fin.addEventListener('click', () => finish(r));
      wireComplete();
    }
    async function finish(r) {
      if (!E.roleValidation(def, r).complete) return;
      const btn = el.querySelector('[data-finish]'), err = el.querySelector('[data-error]');
      btn.disabled = true; btn.textContent = 'Saving…'; err.hidden = true;
      r.completed_at = new Date().toISOString(); r.step = 'review';
      r.analyzed_sig = E.assessRole(def, st.a, r.id, related).signature;
      touch(r);
      await settle();
      try {
        if (!st.readOnly) st.server = st.submitted ? await opts.adapter.save(clone(E.normalize(def, st.a))) : await opts.adapter.submit(clone(E.normalize(def, st.a)));
      } catch (e) {
        if (!isReadOnlyError(e)) { r.completed_at = null; btn.disabled = false; btn.textContent = 'Save Role Blueprint'; err.hidden = false; err.innerHTML = `${esc((e && e.message) || 'That didn’t save.')} Your work is still here. <button type="button" class="ra-link" data-again>Try again</button>`; err.querySelector('[data-again]').addEventListener('click', () => finish(r)); return; }
        st.readOnly = true;
      }
      st.submitted = true; st.justSaved = true; setSave(st.readOnly ? 'readonly' : 'saved');
      render(); focusTitle();
      if (opts.onComplete) try { opts.onComplete({ answers: clone(st.a), server: st.server }); } catch { /* host error */ }
    }
    function nextHtml(n) {
      const c = n.complete;
      const done = `<p class="ra-done" role="status"><span aria-hidden="true">✓</span> ${esc((c && c.done_text) || 'Done.')}</p>`;
      return `<section class="ra-next"><h3>${esc(n.heading || 'What’s next')}</h3>${n.body ? `<p>${esc(n.body)}</p>` : ''}
<div class="ra-row">${c ? `<span data-complete-box>${c.completed ? done : `<button type="button" class="ra-btn ra-btn-primary" data-complete>${esc(c.label)}</button>`}</span>` : ''}
${(n.actions || []).map((a2, i) => `<a class="ra-btn ${i || c ? 'ra-btn-secondary' : 'ra-btn-primary'}" href="${esc(a2.href)}">${esc(a2.label)}</a>`).join(' ')}</div>
<p class="ra-error" data-complete-error role="alert" hidden></p></section>`;
    }
    function wireComplete() {
      const c = opts.next && opts.next.complete;
      const btn = el.querySelector('[data-complete]');
      if (!c || !btn) return;
      const err = el.querySelector('[data-complete-error]');
      btn.addEventListener('click', async () => {
        btn.disabled = true; btn.textContent = 'Saving…'; err.hidden = true;
        try { await c.run(); c.completed = true; el.querySelector('[data-complete-box]').innerHTML = `<p class="ra-done" role="status"><span aria-hidden="true">✓</span> ${esc(c.done_text || 'Done.')}</p>`; }
        catch (e) { btn.disabled = false; btn.textContent = c.label; err.hidden = false; err.textContent = isReadOnlyError(e) ? 'Preview: days aren’t marked complete here.' : `${(e && e.message) || 'That didn’t save.'} Try again.`; }
      });
    }

    function render() {
      if (destroyed) return;
      if (st.view === 'dashboard' || !role()) { st.view = 'dashboard'; renderDashboard(); return; }
      const r = role();
      if (st.step === 'review') { renderReview(r); return; }
      const S = STEPS.find(s => s.id === st.step);
      ({ identify: renderIdentify, purpose: renderPurpose, outcomes: renderOutcomes, responsibilities: renderResponsibilities, standards: renderStandards, collaboration: renderCollaboration }[st.step])(r, S);
    }
    (async () => {
      try {
        const s = await opts.adapter.load();
        if (destroyed) return;
        st.server = s;
        st.a = E.normalize(def, s && s.answers ? s.answers : {});
        st.submitted = !!(s && s.submitted_at);
        render();
      } catch (e) {
        if (isReadOnlyError(e)) { st.readOnly = true; render(); return; }
        el.innerHTML = `<div class="ra-error" role="alert"><p>${esc((e && e.message) || 'This tool couldn’t load.')}</p></div>`;
      }
    })();
    function destroy() { destroyed = true; clearTimeout(save.timer); clearTimeout(save.debounce); }
    return { destroy, getAnswers: () => clone(st.a), flush: settle };
  }

  // ------------------------------------------------------------ the Role Blueprint document
  function docHtml(doc) {
    if (!doc) return '';
    const ul = items => items.length ? `<ul>${items.map(x => `<li>${x}</li>`).join('')}</ul>` : '<p class="ra-doc-empty">Not defined yet.</p>';
    const meta = [['Business function', doc.functions.join(', ')], ['Current owner', doc.owner], ['Arrangement', doc.arrangement], ['Role status', doc.status], ['Reports to', doc.reports_to]].filter(m => m[1]);
    return `<header class="ra-doc-head">${doc.business_name ? `<p class="ra-doc-biz">${esc(doc.business_name)}</p>` : ''}<p class="ra-doc-kind">${esc(doc.title)}</p><h4 class="ra-doc-title">${esc(doc.role_title)}</h4></header>
<dl class="ra-doc-meta">${meta.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
<h5>Role Purpose</h5><p>${esc(doc.purpose) || '<span class="ra-doc-empty">Not defined yet.</span>'}</p>
<h5>Outcome Ownership</h5>${ul(doc.outcomes.map(esc))}
<h5>Core Responsibilities</h5>${ul(doc.responsibilities.map(p => `${esc(p.text)}${p.serves.length ? `<span class="ra-doc-sub">Supports: ${esc(p.serves.join('; '))}</span>` : ''}`))}
<h5>Success Standards</h5>${ul(doc.standards.map(s => `${esc(s.text)}${s.outcome ? `<span class="ra-doc-sub">For: ${esc(s.outcome)}</span>` : ''}`))}
${doc.relations.length ? `<h5>Collaboration and Handoffs</h5>${ul(doc.relations.map(h => `<strong>${esc(h.kind)} ${esc(h.role)}</strong>${h.receives ? `<span class="ra-doc-sub">Receives: ${esc(h.receives)}</span>` : ''}${h.provides ? `<span class="ra-doc-sub">Provides: ${esc(h.provides)}</span>` : ''}${h.output_to ? `<span class="ra-doc-sub">Output goes to: ${esc(h.output_to)}</span>` : ''}`))}` : ''}`;
  }
  function printDoc(doc) {
    const prev = document.querySelector('.ra-print-root'); if (prev) prev.remove();
    const holder = document.createElement('div');
    holder.className = 'ra-print-root ra';
    holder.innerHTML = `<div class="ra-print ra-doc">${docHtml(doc)}</div>`;
    document.body.appendChild(holder);
    document.documentElement.classList.add('ra-printing');
    const done = () => { document.documentElement.classList.remove('ra-printing'); holder.remove(); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    window.print();
  }

  // Admin: read-only summary of a member's roles and blueprints (no editing).
  function mountReadOnly(el, { definition: def, response, related, engine: eng } = {}) {
    const E = eng || engine();
    const resp = response || {};
    const a = E.normalize(def, resp.answers || {});
    const s = E.summary(def, a, related);
    const status = { not_started: 'Not started', in_progress: 'In progress', completed: 'Completed' }[resp.status] || resp.status || '';
    el.classList.add('ra', 'ra-readonly');
    el.innerHTML = `<p>${esc(def.title)} · version ${esc(resp.tool_version || def.version)} · <strong>${esc(status)}</strong></p>
<p>${s.total} roles · ${s.completed} completed Role Blueprints · ${s.owner_roles} held by the owner · ${s.future} future · ${s.needs_clarity} needing more clarity</p>
${a.roles.length ? a.roles.map(r => `<details><summary>${esc(r.title || 'Untitled role')}${r.archived ? ' (archived)' : ''} · ${esc(CLASS_LABEL[E.assessRole(def, a, r.id, related).classification])}${E.isComplete(def, r) ? ' · complete' : ''}</summary><div class="ra-doc">${docHtml(E.documentData(def, a, r.id, related))}</div></details>`).join('') : '<p>No roles yet.</p>'}`;
  }

  T.tools['role-architect'] = { id: 'role-architect', schema_version: 1, mount, mountReadOnly, docHtml };
})(typeof self !== 'undefined' ? self : this);
