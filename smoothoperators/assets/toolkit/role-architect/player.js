/* Omi Toolkit · Role Architect player (schema version 1).
   Dashboard (Business Roles · Role Blueprints) → the Role Blueprint builder
   (Role · Purpose · Outcomes · Responsibilities · Success Standards · Collaboration)
   → the role's private analysis and its shareable Role Blueprint.
   Autosaves, resumes, stays editable. Requires engine.js first.

   OmiToolkit.tools['role-architect'].mount(el, { definition, context, adapter, related, next, onComplete })
   adapter: load() · save(answers) · submit(answers) · assist(request)? · synthesize()?
   opts.module: 'blueprints' (Day 4) | 'decisions' (Day 5: Decision Rights & RACI); opts.modules: unlocked parts. */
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
    // Which part of the Role Architect this day opens (Day 4: blueprints, Day 5: decisions), and which parts are unlocked.
    const module = opts.module === 'decisions' ? 'decisions' : 'blueprints';
    const modules = opts.modules || ['blueprints', 'decisions'];
    const st = { view: 'dashboard', tab: 'blueprints', dstep: 'discover', raciView: null, roleId: null, step: 'identify', a: E.normalize(def, {}), server: null, readOnly: false, submitted: false,
      assist: null, assistBusy: false, confirm: null, justSaved: false, showArchived: false };
    const save = { inflight: null, dirty: false, attempt: 0, timer: null, debounce: null, status: 'idle' };
    let destroyed = false;
    // "Build an AI prompt": the role (or decision) so far, then the question for this step.
    const AI = T.aiPrompt || null;
    const AI_ASK = {
      purpose: ['the purpose of a role', 'Help me write why this role exists: the result it is responsible for in my business, in one or two sentences, not a list of tasks.', 'One or two sentences.'],
      outcomes: ['the key outcomes of a role', 'Help me write 3 to 5 outcomes this role is accountable for: results that can be checked, not tasks.', 'A list, one outcome per line, each starting with a verb or a result.'],
      responsibilities: ['the responsibilities of a role', 'Help me list the responsibilities that produce these outcomes, so someone in this role knows what they own.', 'A list, one responsibility per line. Note which outcome each one supports.'],
      standards: ['the performance standards of a role', 'Help me write performance standards for this role that two different people would read the same way (how much, how fast, how well).', 'A list, one standard per line, each specific and measurable where it makes sense.'],
      collaboration: ['the working relationships of a role', 'Help me describe who this role works with, what they hand each other, and how they communicate.', 'A list, one relationship per line: “With [role]: what they exchange and how.”'],
    };
    function aiPromptFor(key) {
      const base = { tool: 'Role Architect', business: related && related.business_name };
      const list = xs => (xs || []).map(x => (typeof x === 'string' ? x : x.text)).filter(Boolean).join('\n');
      if (key.startsWith('dec:')) {
        const d = (DR().decisions || []).find(x => x.id === key.slice(4)); if (!d) return null;
        const lv = (def.decision_levels.find(l => l.id === d.level) || {}).label;
        const P = x => (x ? E.partyLabel(def, st.a, x) : '');
        return { title: d.name || 'This decision', prompt: AI.compose({ ...base, task: 'a decision right (who decides what, and within which limits)',
          context: [['Decision', d.name], ['Who handles it', P(d.role_id)], ['Level of authority', lv], ['Final approval', P(d.approver)], ['Boundaries (my draft)', d.boundary],
            ['Dollar limit', d.threshold_amount == null ? '' : `$${d.threshold_amount}`], ['Other threshold', d.threshold_other], ['Escalate when (my draft)', d.escalate_when], ['Escalate to', P(d.escalate_to)],
            ['Written standard (draft)', d.standard_edited && d.standard_text ? d.standard_text : E.generatedStandard(def, st.a, d)]],
          ask: 'Help me set clear limits for this decision: the boundaries the person can decide within, when they must escalate and to whom, and a written standard my team can follow.',
          format: 'Label the parts “Boundaries:”, “Escalate when:” and “Written standard:” (2 or 3 sentences).' }) };
      }
      const r = role(); const A = AI_ASK[key]; if (!r || !A) return null;
      return { title: `${roleTitle(r)}: ${key}`, prompt: AI.compose({ ...base, task: A[0], ask: A[1], format: A[2],
        context: [['Role', roleTitle(r)], ['Business functions it covers', [...aiFns(r), r.function_other].filter(Boolean).join(', ')], ['Purpose', r.purpose], ['Outcomes', list(r.outcomes)],
          ['Responsibilities', list(r.responsibilities)], ['Performance standards', list(r.standards)]] }) };
    }
    const aiFns = r => (r.function_ids || []).map(id => fnNames.get(id) || id);
    const detachAi = AI ? AI.attach(el, aiPromptFor) : () => {};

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
      const cur = s => (s.module === 'decisions' ? st.view === 'decisions' && (s.id === 'raci' ? st.dstep === 'raci' : st.dstep !== 'raci') : st.view === 'dashboard' && st.tab === s.id);
      return `<nav class="ra-tabs" aria-label="Role Architect sections"><ul>${def.sections.map(s => s.active || (s.module === 'decisions' && decisionsUnlocked())
        ? `<li><button type="button" data-tab="${esc(s.id)}"${cur(s) ? ' aria-current="page"' : ''}>${esc(s.label)}</button></li>`
        : `<li><span class="ra-tab-soon" aria-disabled="true">${esc(s.label)} <small>${esc(s.note || 'Coming soon')}</small></span></li>`).join('')}</ul></nav>`;
    }
    function shell(body) {
      el.innerHTML = `${tabs()}${body}<p class="ra-save" data-save role="status" aria-live="polite"></p>`;
      el.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => {
        st.assist = null;
        if (b.dataset.tab === 'decision_rights') { st.view = 'decisions'; st.dstep = ['raci', 'analysis', 'improve'].includes(DR().step) ? 'discover' : DR().step; }
        else if (b.dataset.tab === 'raci') { st.view = 'decisions'; st.dstep = 'raci'; }
        else { st.view = 'dashboard'; st.tab = b.dataset.tab; }
        render(); focusTitle();
      }));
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
      return `<section class="ra-assist" aria-labelledby="${pid}-as"><h3 id="${pid}-as" class="ra-sr">Suggestions</h3><div class="ra-assist-bar">${acts.map(x => `<button type="button" class="ra-chipbtn" data-assist="${x}"${st.assistBusy ? ' disabled' : ''}>${esc(ACTION_LABEL[x])}</button>`).join('')}${AI && AI_ASK[step] ? AI.button(step, { compact: true }) : ''}</div>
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

    // ================================================================ Day 5: Decision Rights & RACI
    const DSTEPS = def.decision_steps || [];
    const DR = () => st.a.decision_rights;
    const RC = () => st.a.raci;
    const decisionsUnlocked = () => modules.includes('decisions');
    function dchanged(wait) { changed({ r: null, wait: wait || 0 }); }
    function partyOptions(cur, { blank = 'Choose…', exclude = null } = {}) {
      return `<option value="">${esc(blank)}</option>${E.parties(def, st.a).filter(p => p.id !== exclude).map(p => `<option value="${esc(p.id)}"${p.id === cur ? ' selected' : ''}>${esc(p.label)}</option>`).join('')}`;
    }
    function dStepper() {
      const i = DSTEPS.findIndex(s => s.id === st.dstep);
      return `<nav class="ra-steps" aria-label="Decision Rights steps"><ol>${DSTEPS.map((s, n) => `<li><button type="button" data-dstep="${esc(s.id)}"${s.id === st.dstep ? ' aria-current="step"' : ''}><span class="ra-step-n" aria-hidden="true">${n + 1}</span>${esc(s.label)}</button></li>`).join('')}</ol>
<div class="ra-bar" aria-hidden="true"><span style="width:${Math.round(((i + 1) / DSTEPS.length) * 100)}%"></span></div></nav>`;
    }
    function dFrame(body, actions) {
      const S = DSTEPS.find(s => s.id === st.dstep);
      shell(`<p class="ra-kicker">Decision Rights · Day 5</p>${dStepper()}
${DR().completed_at ? '<p class="ra-saved-note" role="status">Your Decision Rights are saved. You can keep refining them anytime.</p>' : ''}
<h2 class="ra-title" tabindex="-1">${esc(S.title)}</h2><p class="ra-guide ra-measure">${esc(S.guidance)}</p>
<p class="ra-small ra-muted" role="status" data-min>${minText()}</p>
<div class="ra-missing" data-missing role="alert" hidden></div>${body}<div class="ra-actions">${actions}</div><p class="ra-error" data-error role="alert" hidden></p>`);
      el.querySelectorAll('[data-dstep]').forEach(b => b.addEventListener('click', () => goD(b.dataset.dstep)));
      el.querySelectorAll('[data-dnext]').forEach(b => b.addEventListener('click', () => goD(DSTEPS[DSTEPS.findIndex(s => s.id === st.dstep) + 1].id)));
      el.querySelectorAll('[data-dprev]').forEach(b => b.addEventListener('click', () => goD(DSTEPS[Math.max(0, DSTEPS.findIndex(s => s.id === st.dstep) - 1)].id)));
    }
    function minText() {
      const v = E.validateDecisions(def, st.a);
      return `Today’s minimum: ${v.missing.length ? `${4 - v.missing.length} of 4 done.` : 'all done.'} ${v.missing.length ? esc(v.missing.map(m => m.label).join(' ')) : ''}`;
    }
    function updateMin() { const m = el.querySelector('[data-min]'); if (m) m.innerHTML = minText(); }
    function goD(step) { st.view = 'decisions'; st.dstep = step; DR().step = step; dchanged(300); render(); focusTitle(); }
    const dNav = (label, first) => `${first ? '' : '<button type="button" class="ra-btn ra-btn-secondary" data-dprev>Back</button>'}<button type="button" class="ra-btn ra-btn-primary" data-dnext>${esc(label || 'Continue')}</button>`;
    const fnOptions = cur => `<option value="">No specific function</option>${allFunctions().map(f => `<option value="${esc(f.id)}"${f.id === cur ? ' selected' : ''}>${esc(f.name)}</option>`).join('')}`;

    // Quick role (for owners who skipped Day 4, or to add a future hire / unassigned role)
    function quickRoleHtml() {
      return `<details class="ra-quickrole"${active().length ? '' : ' open'}><summary>Add a role${active().length ? '' : ' (you haven’t defined any yet)'}</summary>
<p class="ra-small ra-muted">Roles are shared with your Role Blueprints. You can fill in the full blueprint later.</p>
<div class="ra-two"><div class="ra-field"><label for="${pid}-qt">Role title</label><input id="${pid}-qt" type="text" maxlength="${def.limits.title}" data-qr-title placeholder="e.g. Office Manager"></div>
<div class="ra-field"><label for="${pid}-qf">Business function</label><select id="${pid}-qf" data-qr-fn>${fnOptions('')}</select></div>
<div class="ra-field"><label for="${pid}-qa">Who holds it</label><select id="${pid}-qa" data-qr-arr>${def.arrangements.map(x => `<option value="${esc(x.id)}">${esc(x.label)}</option>`).join('')}</select></div>
<div class="ra-field"><label for="${pid}-qs">Status</label><select id="${pid}-qs" data-qr-status><option value="current">Current role</option><option value="future">Future role (not filled yet)</option></select></div></div>
<button type="button" class="ra-btn ra-btn-secondary" data-qr-add>Add role</button></details>`;
    }
    function wireQuickRole() {
      const b = el.querySelector('[data-qr-add]');
      if (!b) return;
      b.addEventListener('click', () => {
        const t = el.querySelector('[data-qr-title]').value.trim();
        if (!t) { el.querySelector('[data-qr-title]').focus(); return; }
        if (st.a.roles.length >= def.limits.roles) return;
        const arrv = el.querySelector('[data-qr-arr]').value, fn = el.querySelector('[data-qr-fn]').value;
        st.a.roles.push(E.blankRole(def, { title: t, function_ids: fn ? [fn] : [], arrangement: arrv, owner_name: arrv === 'owner' ? 'Me' : '', status: el.querySelector('[data-qr-status]').value }));
        dchanged(); render(); const q = el.querySelector('[data-qr-title]'); if (q) q.focus();
      });
    }
    const active = () => st.a.roles.filter(r => !r.archived);

    function renderDiscover() {
      const sug = E.suggestDecisions(def, st.a, related);
      const groups = {};
      for (const s of sug) (groups[s.function_id || 'other'] = groups[s.function_id || 'other'] || []).push(s);
      const D = DR().decisions;
      dFrame(`${D.length ? `<h3 class="ra-h3">Your decisions (${D.length})</h3><ul class="ra-chosen">${D.map(d => `<li><span>${esc(d.name)}</span>${d.function_id ? ` <span class="ra-muted ra-small">${esc(fnNames.get(d.function_id) || d.function_id)}</span>` : ''} <button type="button" class="ra-link" data-drem="${esc(d.id)}">Remove<span class="ra-sr"> ${esc(d.name)}</span></button></li>`).join('')}</ul>` : '<p class="ra-note">Choose three to five decisions to start. This is a quick start; you can add the rest of your business over time.</p>'}
<h3 class="ra-h3">Suggested decisions</h3>${sug.length ? Object.entries(groups).map(([fid, list]) => `<section class="ra-sgroup" aria-label="${esc(fnNames.get(fid) || 'Other')}"><h4 class="ra-h4">${esc(fnNames.get(fid) || 'Other')}</h4><ul class="ra-sugs">${list.map(s => `<li class="ra-sug"><p>${esc(s.name)}${s.from === 'responsibility' ? ` <span class="ra-muted ra-small">(from your ${esc(s.from_role)} responsibilities)</span>` : ''}</p>
<div class="ra-row"><button type="button" class="ra-btn ra-btn-sm ra-btn-primary" data-dadd="${esc(s.key)}">Add<span class="ra-sr">: ${esc(s.name)}</span></button><button type="button" class="ra-link" data-ddismiss="${esc(s.key)}">Not relevant<span class="ra-sr">: ${esc(s.name)}</span></button></div></li>`).join('')}</ul></section>`).join('')
  : '<p class="ra-muted">No more suggestions from your functions and roles. Add your own below.</p>'}
<div class="ra-add-item"><label for="${pid}-dn">Add your own decision</label><div class="ra-row"><input id="${pid}-dn" type="text" maxlength="${def.limits.text}" data-dnew placeholder="e.g. Approve a client payment plan"><select aria-label="Business function for this decision" data-dnewfn>${fnOptions('')}</select><button type="button" class="ra-btn ra-btn-secondary" data-dnewadd>Add</button></div></div>
${quickRoleHtml()}`, dNav('Assign authority', true));
      el.querySelectorAll('[data-dadd]').forEach(b => b.addEventListener('click', () => {
        const s = sug.find(x => x.key === b.dataset.dadd);
        if (!s || D.length >= def.limits.decisions) return;
        D.push(E.newDecision(def, s)); dchanged(); render();
        const nb = el.querySelector('[data-dadd]') || el.querySelector('[data-dnext]'); if (nb) nb.focus();
      }));
      el.querySelectorAll('[data-ddismiss]').forEach(b => b.addEventListener('click', () => { DR().dismissed.push(b.dataset.ddismiss); dchanged(); render(); const nb = el.querySelector('[data-dadd]') || el.querySelector('[data-dnew]'); if (nb) nb.focus(); }));
      el.querySelectorAll('[data-drem]').forEach(b => b.addEventListener('click', () => { DR().decisions = D.filter(d => d.id !== b.dataset.drem); dchanged(); render(); focusTitle(); }));
      const addOwn = () => {
        const inp = el.querySelector('[data-dnew]'), v = inp.value.trim();
        if (!v) { inp.focus(); return; }
        const fid = el.querySelector('[data-dnewfn]').value || null;
        const rs = active().filter(r => fid && r.function_ids.includes(fid));
        D.push(E.newDecision(def, { name: v, function_id: fid, role_id: rs.length ? rs[0].id : null })); dchanged(); render(); el.querySelector('[data-dnew]').focus();
      };
      el.querySelector('[data-dnewadd]').addEventListener('click', addOwn);
      el.querySelector('[data-dnew]').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addOwn(); } });
      wireQuickRole();
    }

    function chips(d, field, label, required) {
      const all = E.parties(def, st.a).filter(p => p.id !== d.role_id);
      return `<fieldset class="ra-links" data-key="${field}-${esc(d.id)}" tabindex="-1"><legend class="ra-small">${esc(label)} ${required ? '<span class="ra-req">(required)</span>' : '<span class="ra-opt">(optional)</span>'}</legend>
${all.length ? all.map(p => `<label class="ra-mini"><input type="checkbox" id="${pid}-${field}-${esc(d.id)}-${esc(p.id)}" data-dchip="${field}" data-did="${esc(d.id)}" value="${esc(p.id)}"${d[field].includes(p.id) ? ' checked' : ''}><span>${esc(p.label)}</span></label>`).join('') : '<span class="ra-muted ra-small">Add another role to choose from.</span>'}</fieldset>`;
    }
    function decisionCard(d, i) {
      const miss = E.decisionMissing(d);
      const gen = E.generatedStandard(def, st.a, d);
      const lib = Object.values(def.decision_library).flat().find(x => x.key === d.key) || {};
      const lv = def.decision_levels;
      const p = `${pid}-${d.id}`;
      return `<li class="ra-dcard${miss.length ? '' : ' is-ready'}${d.approved && !miss.length ? ' is-approved' : ''}" data-dcard="${esc(d.id)}"><fieldset><legend>${i + 1}. ${esc(d.name)} ${d.approved && !miss.length ? '<span class="ra-tag ra-tag-clearly_defined">Approved</span>' : ''}</legend>
<div class="ra-two"><div class="ra-field"><label for="${p}-n">Decision</label><input id="${p}-n" type="text" maxlength="${def.limits.text}" value="${esc(d.name)}" data-dname="${esc(d.id)}"></div>
<div class="ra-field"><label for="${p}-f">Business function</label><select id="${p}-f" data-dfn="${esc(d.id)}">${fnOptions(d.function_id)}</select></div></div>
<div class="ra-two"><div class="ra-field"><label for="${p}-r">Who handles this decision? <span class="ra-req">(required)</span></label><select id="${p}-r" data-drole="${esc(d.id)}" data-key="role-${esc(d.id)}">${partyOptions(d.role_id)}</select></div>
<fieldset class="ra-field ra-inline-radio"><legend>Is this how it works…</legend><label class="ra-mini"><input type="radio" id="${p}-s-c" name="${p}-s" value="current" data-dstate="${esc(d.id)}"${d.state === 'current' ? ' checked' : ''}><span>Today</span></label><label class="ra-mini"><input type="radio" id="${p}-s-f" name="${p}-s" value="future" data-dstate="${esc(d.id)}"${d.state === 'future' ? ' checked' : ''}><span>Next stage</span></label></fieldset></div>
<fieldset class="ra-levels" data-key="level-${esc(d.id)}" tabindex="-1"><legend>Level of authority <span class="ra-req">(required)</span></legend>${lv.map((l, n) => `<label class="ra-choice"><input type="radio" id="${p}-l-${esc(l.id)}" name="${p}-l" value="${esc(l.id)}" data-dlevel="${esc(d.id)}"${d.level === l.id ? ' checked' : ''}><span><strong>${n + 1}. ${esc(l.label)}</strong><span class="ra-small ra-muted"> ${esc(l.help)}</span></span></label>`).join('')}</fieldset>
${d.level === 'approval' ? `<div class="ra-field"><label for="${p}-ap">Who gives final approval? <span class="ra-req">(required)</span></label><select id="${p}-ap" data-dapprover="${esc(d.id)}" data-key="approver-${esc(d.id)}">${partyOptions(d.approver, { exclude: d.role_id })}</select>
<p class="ra-small ra-muted">${esc(d.role_id ? E.partyLabel(def, st.a, d.role_id) : 'The handling role')} handles and prepares the decision; ${esc(d.approver ? E.partyLabel(def, st.a, d.approver) : 'the approver')} has final authority.</p></div>` : ''}
${d.level === 'consult' ? chips(d, 'consult', 'Who is consulted before deciding?', true) : ''}
${d.level ? chips(d, 'inform', d.level === 'inform' ? 'Who is informed afterward?' : 'Who else is kept informed?', d.level === 'inform') : ''}
${d.level && d.level !== 'consult' ? `<details class="ra-more"${d.consult.length ? ' open' : ''}><summary>Also consult someone</summary>${chips(d, 'consult', 'Consulted', false)}</details>` : ''}
${d.level ? `${AI ? AI.button(`dec:${d.id}`, { compact: true }) : ''}<div class="ra-two"><div class="ra-field"><label for="${p}-b">Boundaries <span class="ra-opt">(in plain language)</span></label><input id="${p}-b" type="text" maxlength="${def.limits.text}" value="${esc(d.boundary)}" data-dbound="${esc(d.id)}" placeholder="${esc(lib.boundary_hint ? `e.g. ${lib.boundary_hint}` : 'e.g. within company policy')}"></div>
<div class="ra-field"><label for="${p}-a">Dollar limit <span class="ra-opt">(optional)</span></label><div class="ra-money"><span aria-hidden="true">$</span><input id="${p}-a" type="number" min="0" step="1" inputmode="decimal" value="${d.threshold_amount == null ? '' : esc(d.threshold_amount)}" data-damt="${esc(d.id)}"></div></div></div>
<div class="ra-field"><label for="${p}-o">Other threshold <span class="ra-opt">(optional)</span></label><input id="${p}-o" type="text" maxlength="${def.limits.text}" value="${esc(d.threshold_other)}" data-dother="${esc(d.id)}" placeholder="e.g. up to two days of schedule change"></div>
<div class="ra-two"><div class="ra-field"><label for="${p}-ew">Escalate when <span class="ra-opt">(optional)</span></label><input id="${p}-ew" type="text" maxlength="${def.limits.text}" value="${esc(d.escalate_when)}" data-dwhen="${esc(d.id)}" placeholder="e.g. outside company policy"></div>
<div class="ra-field"><label for="${p}-et">Escalate to <span class="ra-opt">(optional)</span></label><select id="${p}-et" data-dto="${esc(d.id)}">${partyOptions(d.escalate_to, { blank: 'Not set', exclude: d.role_id })}</select></div></div>` : ''}
${miss.length ? `<p class="ra-note ra-small">To finish: ${esc(miss.join(' '))}</p>` : `<div class="ra-standard"><p class="ra-kicker">Written standard</p>
<label class="ra-sr" for="${p}-st">Written standard for ${esc(d.name)}</label><textarea id="${p}-st" rows="3" maxlength="600" data-dstd="${esc(d.id)}">${esc(d.standard_edited && d.standard_text ? d.standard_text : gen)}</textarea>
${d.standard_edited ? `<button type="button" class="ra-link ra-small" data-dstdreset="${esc(d.id)}">Use the suggested wording</button>` : ''}
<label class="ra-check"><input type="checkbox" data-dapprove="${esc(d.id)}"${d.approved ? ' checked' : ''}> This standard is right</label></div>`}
<button type="button" class="ra-link" data-dremove="${esc(d.id)}">Remove this decision</button></fieldset></li>`;
    }
    function renderAuthority() {
      const D = DR().decisions;
      dFrame(D.length ? `<ol class="ra-dcards">${D.map(decisionCard).join('')}</ol>` : '<p class="ra-note">Add a few decisions first.</p><button type="button" class="ra-btn ra-btn-secondary" data-dstep="discover">Choose decisions</button>',
        dNav('Review RACI'));
      const Dx = id => D.find(d => d.id === id);
      // Any change to a decision re-opens approval of its generated wording.
      const touchD = (d, rerender) => { if (!d.standard_edited) d.approved = false; dchanged(rerender ? 0 : 700); if (rerender) { const f = document.activeElement && document.activeElement.id; render(); if (f) { const n = document.getElementById(f); if (n) n.focus(); } } };
      el.querySelectorAll('[data-dname]').forEach(i => i.addEventListener('input', () => { Dx(i.dataset.dname).name = i.value; touchD(Dx(i.dataset.dname)); }));
      el.querySelectorAll('[data-dfn]').forEach(s => s.addEventListener('change', () => { Dx(s.dataset.dfn).function_id = s.value || null; touchD(Dx(s.dataset.dfn), true); }));
      el.querySelectorAll('[data-drole]').forEach(s => s.addEventListener('change', () => { const d = Dx(s.dataset.drole); d.role_id = s.value || null; d.inform = d.inform.filter(x => x !== d.role_id); d.consult = d.consult.filter(x => x !== d.role_id); if (d.approver === d.role_id) d.approver = null; touchD(d, true); }));
      el.querySelectorAll('[data-dstate]').forEach(s => s.addEventListener('change', () => { Dx(s.dataset.dstate).state = s.value; touchD(Dx(s.dataset.dstate), true); }));
      el.querySelectorAll('[data-dlevel]').forEach(s => s.addEventListener('change', () => { Dx(s.dataset.dlevel).level = s.value; touchD(Dx(s.dataset.dlevel), true); }));
      el.querySelectorAll('[data-dapprover]').forEach(s => s.addEventListener('change', () => { Dx(s.dataset.dapprover).approver = s.value || null; touchD(Dx(s.dataset.dapprover), true); }));
      el.querySelectorAll('[data-dchip]').forEach(c => c.addEventListener('change', () => { const d = Dx(c.dataset.did); const f = c.dataset.dchip; d[f] = [...el.querySelectorAll(`[data-dchip="${f}"][data-did="${d.id}"]:checked`)].map(x => x.value); touchD(d, true); }));
      el.querySelectorAll('[data-dbound]').forEach(i => i.addEventListener('input', () => { Dx(i.dataset.dbound).boundary = i.value; touchD(Dx(i.dataset.dbound)); }));
      el.querySelectorAll('[data-damt]').forEach(i => i.addEventListener('input', () => { const n = parseFloat(i.value); Dx(i.dataset.damt).threshold_amount = Number.isFinite(n) && n > 0 ? n : null; touchD(Dx(i.dataset.damt)); }));
      el.querySelectorAll('[data-dother]').forEach(i => i.addEventListener('input', () => { Dx(i.dataset.dother).threshold_other = i.value; touchD(Dx(i.dataset.dother)); }));
      el.querySelectorAll('[data-dwhen]').forEach(i => i.addEventListener('input', () => { Dx(i.dataset.dwhen).escalate_when = i.value; touchD(Dx(i.dataset.dwhen)); }));
      el.querySelectorAll('[data-dto]').forEach(s => s.addEventListener('change', () => { Dx(s.dataset.dto).escalate_to = s.value || null; touchD(Dx(s.dataset.dto), true); }));
      // Typing updates the written standard in place (no redraw, so keyboard focus stays put).
      const live = id => {
        const d = Dx(id), t = el.querySelector(`[data-dstd="${id}"]`), c = el.querySelector(`[data-dapprove="${id}"]`);
        if (t && !d.standard_edited) t.value = E.generatedStandard(def, st.a, d);
        if (c && !d.standard_edited) c.checked = false;
      };
      [['dname'], ['dbound'], ['damt'], ['dother'], ['dwhen']].forEach(([k]) => el.querySelectorAll(`[data-${k}]`).forEach(i => i.addEventListener('input', () => live(i.dataset[k]))));
      el.querySelectorAll('[data-dstd]').forEach(t => t.addEventListener('input', () => { const d = Dx(t.dataset.dstd); d.standard_text = t.value; d.standard_edited = true; dchanged(700); }));
      el.querySelectorAll('[data-dstdreset]').forEach(b => b.addEventListener('click', () => { const d = Dx(b.dataset.dstdreset); d.standard_text = ''; d.standard_edited = false; d.approved = false; dchanged(); render(); }));
      // Approving updates the card in place (no redraw, so focus and clicks stay where they are).
      el.querySelectorAll('[data-dapprove]').forEach(c => c.addEventListener('change', () => {
        const d = Dx(c.dataset.dapprove); d.approved = c.checked;
        if (c.checked && !d.standard_edited) d.standard_text = E.generatedStandard(def, st.a, d);
        dchanged();
        const card = el.querySelector(`[data-dcard="${d.id}"]`);
        card.classList.toggle('is-approved', c.checked);
        const lg = card.querySelector('legend');
        const tag = lg.querySelector('.ra-tag');
        if (c.checked && !tag) lg.insertAdjacentHTML('beforeend', ' <span class="ra-tag ra-tag-clearly_defined">Approved</span>'); else if (!c.checked && tag) tag.remove();
        updateMin();
      }));
      el.querySelectorAll('[data-dremove]').forEach(b => b.addEventListener('click', () => { DR().decisions = D.filter(d => d.id !== b.dataset.dremove); dchanged(); render(); focusTitle(); }));
    }

    function raciSelect(x, p) {
      const v = x.cells[p.id] || '';
      return `<select aria-label="${esc(x.name)}: ${esc(p.label)}" data-cell="${esc(x.id)}" data-party="${esc(p.id)}" class="ra-cell ra-cell-${esc(v || 'none')}"><option value="">–</option>${def.raci_values.map(o => `<option value="${esc(o.id)}"${o.id === v ? ' selected' : ''}>${esc(o.id === 'AR' ? 'A/R' : o.id)} · ${esc(o.label)}</option>`).join('')}</select>`;
    }
    function renderRaci() {
      if (!RC().activities.length && !RC().seeded) { RC().activities = E.suggestRaci(def, st.a, related).map(E.newActivity); RC().seeded = true; dchanged(); }
      const acts = RC().activities;
      const cols = E.parties(def, st.a);
      const chk = E.raciChecks(def, st.a);
      const W = id => (chk.activities.find(c => c.id === id) || { warnings: [] }).warnings;
      const reviewed = acts.filter(x => x.reviewed).length;
      if (!st.raciView) st.raciView = (typeof window !== 'undefined' && window.innerWidth < 760) ? 'cards' : 'matrix';
      const legend = `<p class="ra-small ra-muted">${def.raci_values.map(o => `<strong>${esc(o.id === 'AR' ? 'A/R' : o.id)}</strong> ${esc(o.label)} (${esc(o.help.toLowerCase())})`).join(' · ')} · <strong>–</strong> no involvement</p>`;
      const warnList = x => { const w = W(x.id); return w.length ? `<ul class="ra-warn">${w.map(z => `<li><span>${esc(z.text)}</span> <label class="ra-mini"><input type="checkbox" data-ack="${esc(x.id)}" value="${esc(z.code)}"${x.acknowledged.includes(z.code) ? ' checked' : ''}><span>Keep as is</span></label></li>`).join('')}</ul>` : ''; };
      const reviewBox = x => `<label class="ra-check"><input type="checkbox" data-rev="${esc(x.id)}"${x.reviewed ? ' checked' : ''}> Reviewed<span class="ra-sr">: ${esc(x.name)}</span></label>`;
      const matrix = `<div class="ra-tablewrap" tabindex="0" role="region" aria-label="RACI matrix"><table class="ra-table ra-raci"><thead><tr><th scope="col">Activity</th>${cols.map(p => `<th scope="col">${esc(p.label)}</th>`).join('')}<th scope="col">Reviewed</th></tr></thead><tbody>
${acts.map(x => `<tr class="${W(x.id).filter(z => !x.acknowledged.includes(z.code)).length ? 'is-gap' : ''}"><th scope="row"><span>${esc(x.name)}</span>${warnList(x)}<button type="button" class="ra-link ra-small" data-arem="${esc(x.id)}">Remove<span class="ra-sr"> ${esc(x.name)}</span></button></th>${cols.map(p => `<td>${raciSelect(x, p)}</td>`).join('')}<td>${reviewBox(x)}</td></tr>`).join('')}</tbody></table></div>`;
      const cards = `<ol class="ra-acards">${acts.map(x => `<li class="ra-acard"><fieldset><legend>${esc(x.name)}</legend>${cols.map(p => `<div class="ra-field ra-field-inline"><label class="ra-small" for="${pid}-c-${x.id}-${p.id}">${esc(p.label)}</label>${raciSelect(x, p).replace('<select ', `<select id="${pid}-c-${x.id}-${p.id}" `)}</div>`).join('')}
${warnList(x)}${reviewBox(x)}<button type="button" class="ra-link" data-arem="${esc(x.id)}">Remove<span class="ra-sr"> ${esc(x.name)}</span></button></fieldset></li>`).join('')}</ol>`;
      const more = E.suggestRaci(def, st.a, related);
      dFrame(`<p class="ra-small" role="status"><strong data-revcount>${reviewed} of ${acts.length}</strong> activities reviewed. Review at least three.</p>
${chk.concentrated.length ? `<p class="ra-note ra-small">${chk.concentrated.map(c => `${esc(E.partyLabel(def, st.a, c.party))} is responsible for ${c.count} of ${acts.length} activities.`).join(' ')}</p>` : ''}
<div class="ra-row ra-viewtoggle" role="group" aria-label="View"><button type="button" class="ra-chipbtn" data-rview="matrix" aria-pressed="${st.raciView === 'matrix'}">Matrix view</button><button type="button" class="ra-chipbtn" data-rview="cards" aria-pressed="${st.raciView === 'cards'}">Card view</button></div>
${legend}${acts.length ? (st.raciView === 'matrix' ? matrix : cards) : '<p class="ra-muted">No activities yet. Add one below.</p>'}
<div class="ra-add-item"><label for="${pid}-an">Add an activity or outcome</label><div class="ra-row"><input id="${pid}-an" type="text" maxlength="${def.limits.text}" data-anew placeholder="e.g. Client invoices are sent on time"><select aria-label="Business function for this activity" data-anewfn>${fnOptions('')}</select><button type="button" class="ra-btn ra-btn-secondary" data-aadd>Add</button></div></div>
${more.length ? `<p><button type="button" class="ra-link" data-amore>Add ${more.length} more suggested activit${more.length === 1 ? 'y' : 'ies'} from your Role Blueprints</button></p>` : ''}${quickRoleHtml()}`, dNav('See my analysis'));
      const Ax = id => acts.find(x => x.id === id);
      el.querySelectorAll('[data-rview]').forEach(b => b.addEventListener('click', () => { st.raciView = b.dataset.rview; render(); const n = el.querySelector(`[data-rview="${st.raciView}"]`); if (n) n.focus(); }));
      el.querySelectorAll('[data-cell]').forEach(s => s.addEventListener('change', () => { const x = Ax(s.dataset.cell); if (s.value) x.cells[s.dataset.party] = s.value; else delete x.cells[s.dataset.party]; dchanged(); const id = s.id || null, k = `[data-cell="${s.dataset.cell}"][data-party="${s.dataset.party}"]`; render(); const n = el.querySelector(k); if (n) n.focus(); }));
      el.querySelectorAll('[data-rev]').forEach(c => c.addEventListener('change', () => {
        Ax(c.dataset.rev).reviewed = c.checked; dchanged();
        const n = el.querySelector('[data-revcount]'); if (n) n.textContent = `${acts.filter(x => x.reviewed).length} of ${acts.length}`;
        updateMin();
      }));
      el.querySelectorAll('[data-ack]').forEach(c => c.addEventListener('change', () => { const x = Ax(c.dataset.ack); x.acknowledged = c.checked ? [...new Set([...x.acknowledged, c.value])] : x.acknowledged.filter(k => k !== c.value); dchanged(); }));
      el.querySelectorAll('[data-arem]').forEach(b => b.addEventListener('click', () => { RC().activities = acts.filter(x => x.id !== b.dataset.arem); dchanged(); render(); focusTitle(); }));
      const addA = () => { const i = el.querySelector('[data-anew]'); const v = i.value.trim(); if (!v) { i.focus(); return; } if (acts.length >= def.limits.activities) return; acts.push(E.newActivity({ name: v, function_id: el.querySelector('[data-anewfn]').value || null })); dchanged(); render(); el.querySelector('[data-anew]').focus(); };
      el.querySelector('[data-aadd]').addEventListener('click', addA);
      el.querySelector('[data-anew]').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addA(); } });
      const am = el.querySelector('[data-amore]');
      if (am) am.addEventListener('click', () => { for (const s of more) if (acts.length < def.limits.activities) acts.push(E.newActivity(s)); dchanged(); render(); });
      wireQuickRole();
    }

    async function synthesize(an) {
      if (!opts.adapter.synthesize || st.readOnly || st.synthBusy || st.synthTried === an.sig) return;
      st.synthBusy = true; st.synthTried = an.sig;
      try {
        await settle();
        const out = await opts.adapter.synthesize();
        if (out && out.sig === an.sig) { DR().ai = out; dchanged(); }
      } catch (e) { /* the written analysis stands on its own */ }
      st.synthBusy = false;
      if (!destroyed && st.view === 'decisions' && st.dstep === 'analysis') render();
    }
    function analysisHtml(an, ai) {
      const metric = m => `<div class="ra-metric"><p class="ra-metric-v">${m.insufficient ? '—' : m.unit === '%' ? `${m.value}%` : esc(m.value)}</p><p class="ra-metric-l">${esc(m.label)}</p>
<p class="ra-small ra-muted">${m.insufficient ? 'Not enough data yet.' : `${m.numerator} of ${m.denominator}`}</p><details><summary class="ra-small">How this is calculated</summary><p class="ra-small">${esc(m.how)}${m.insufficient ? ' Shown once at least three items are defined.' : ''}</p></details></div>`;
      const risk = (f, lead) => `<div class="ra-insight${lead ? ' is-lead' : ''}"><h5>${esc(f.title)}</h5><p><strong>What we found:</strong> ${esc(f.what)}</p>
<p class="ra-small"><strong>Based on:</strong> ${f.evidence.map(e => `<span class="ra-evid">${esc(e.label)}</span>`).join(' ')}</p>
<p><strong>How this may affect the business:</strong> ${esc((ai && ai.implications[f.id]) || f.effect)}</p><p><strong>Recommended change:</strong> ${esc((ai && ai.recommendations[f.id]) || f.change)}</p></div>`;
      return `<section class="ra-private" aria-labelledby="${pid}-dan"><p class="ra-private-tag">Private to you · not included in the document you share</p><h3 id="${pid}-dan">Decision-Making and Accountability Analysis</h3>
<h4 class="ra-h4">Executive Summary</h4><p class="ra-measure">${esc((ai && ai.summary) || an.summary)}</p>${ai ? '<p class="ra-small ra-muted">Summary and explanations written with AI from the findings below. The findings themselves come from fixed rules.</p>' : ''}
${an.strengths.length ? `<h4 class="ra-h4">Key Strengths</h4><ul class="ra-ul">${an.strengths.map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}
<h4 class="ra-h4">Measures</h4><div class="ra-metrics">${an.metrics.list.map(metric).join('')}</div>
${an.metrics.concentration.length ? `<p class="ra-small"><strong>Responsibility by role</strong> (activities where the role is R or A/R): ${an.metrics.concentration.map(c => `${esc(c.label)} ${c.count} of ${c.of}`).join(' · ')}</p>` : ''}
<p class="ra-small ra-muted">These measures describe what you entered. They aren’t industry benchmarks.</p>
<h4 class="ra-h4">Most Significant Risks</h4>${an.risks.length ? an.risks.map((f, i) => risk(f, !i)).join('') : '<p>No significant risks stand out in what you’ve entered so far.</p>'}
${an.findings.length > 3 ? `<details class="ra-dims"><summary>Other patterns (${an.findings.length - 3})</summary>${an.findings.slice(3).map(f => risk(f)).join('')}</details>` : ''}</section>`;
    }
    function renderAnalysis() {
      const an = E.decisionAnalysis(def, st.a, related);
      const ai = DR().ai && DR().ai.sig === an.sig ? DR().ai : null;
      if (!ai && an.findings.length) synthesize(an);
      dFrame(`${st.synthBusy && !ai ? '<p class="ra-muted ra-small" role="status">Writing your summary…</p>' : ''}${analysisHtml(an, ai)}
<div class="ra-doctools"><button type="button" class="ra-btn ra-btn-quiet" data-aprint>Print my analysis</button></div>`,
        `<button type="button" class="ra-btn ra-btn-secondary" data-dprev>Back</button><button type="button" class="ra-btn ra-btn-primary" data-reviewed>I’ve reviewed this · Choose my improvement</button>`);
      el.querySelector('[data-reviewed]').addEventListener('click', () => { DR().analysis_reviewed_at = DR().analysis_reviewed_at || new Date().toISOString(); goD('improve'); });
      el.querySelector('[data-aprint]').addEventListener('click', () => printHtml(analysisHtml(an, ai)));
    }
    function renderImprove() {
      const an = E.decisionAnalysis(def, st.a, related);
      const imp = DR().improvement;
      const opts2 = an.findings.slice(0, 5).map(f => ({ id: f.id, text: f.small }));
      const isCustom = imp && !opts2.some(o => o.id === imp.finding_id && o.text === imp.text);
      const doc = E.decisionDocument(def, st.a, related);
      const done = DR().completed_at && E.validateDecisions(def, st.a).complete;
      dFrame(`<fieldset class="ra-group" data-key="improvement" tabindex="-1"><legend>Your one improvement</legend><div class="ra-choices">
${opts2.map(o => `<label class="ra-choice"><input type="radio" name="${pid}-imp" value="${esc(o.id)}" data-imp${imp && imp.finding_id === o.id && !isCustom ? ' checked' : ''}><span>${esc(o.text)}</span></label>`).join('')}
<label class="ra-choice"><input type="radio" name="${pid}-imp" value="custom" data-imp${isCustom ? ' checked' : ''}><span>Something else</span></label></div>
<div class="ra-field" ${isCustom ? '' : 'hidden'} data-impbox><label for="${pid}-ic">Describe it</label><input id="${pid}-ic" type="text" maxlength="400" value="${esc(isCustom ? imp.text : '')}" data-impc></div></fieldset>
<section class="ra-docwrap" aria-labelledby="${pid}-ddoc"><h3 id="${pid}-ddoc">Your Decision Rights & Accountability document</h3><p class="ra-muted ra-measure">Your approved decision standards, the Decision Rights Matrix and the RACI Matrix, ready to share with your team. Your analysis isn’t included.</p>
<div class="ra-doctools"><button type="button" class="ra-btn ra-btn-quiet" data-dprint>Print or save as PDF</button><button type="button" class="ra-btn ra-btn-quiet" data-dcopy>Copy to clipboard</button><span class="ra-muted" data-copy-msg aria-live="polite"></span></div>
<div class="ra-doc" data-ddoc>${decisionDocHtml(doc)}</div></section>
${done && opts.next ? nextHtml(opts.next) : ''}`,
        `<button type="button" class="ra-btn ra-btn-secondary" data-dprev>Back</button><button type="button" class="ra-btn ra-btn-primary" data-dsave>${done ? 'Save changes' : 'Save my Decision Rights'}</button>`);
      const setImp = () => {
        const r = el.querySelector('[data-imp]:checked');
        if (!r) return;
        el.querySelector('[data-impbox]').hidden = r.value !== 'custom';
        if (r.value === 'custom') { const t = el.querySelector('[data-impc]').value.trim(); DR().improvement = t ? { finding_id: 'custom', text: t } : null; }
        else DR().improvement = { finding_id: r.value, text: opts2.find(o => o.id === r.value).text };
        dchanged(400);
      };
      el.querySelectorAll('[data-imp]').forEach(r => r.addEventListener('change', () => { setImp(); if (r.value === 'custom') el.querySelector('[data-impc]').focus(); }));
      el.querySelector('[data-impc]').addEventListener('input', setImp);
      el.querySelector('[data-dprint]').addEventListener('click', () => printHtml(decisionDocHtml(E.decisionDocument(def, st.a, related))));
      el.querySelector('[data-dcopy]').addEventListener('click', async () => {
        const msg = el.querySelector('[data-copy-msg]');
        try { await navigator.clipboard.writeText(E.decisionDocumentText(E.decisionDocument(def, st.a, related))); msg.textContent = 'Copied.'; } catch { msg.textContent = 'Copy didn’t work here. Select the document text and copy it.'; }
      });
      el.querySelector('[data-dsave]').addEventListener('click', saveDecisions);
      wireComplete();
    }
    async function saveDecisions() {
      const v = E.validateDecisions(def, st.a);
      if (!v.complete) {
        const first = v.missing[0];
        if (first.step !== st.dstep) { st.dstep = first.step; render(); focusTitle(); }
        showMissing(v.missing); return;
      }
      const btn = el.querySelector('[data-dsave]'), err = el.querySelector('[data-error]');
      btn.disabled = true; btn.textContent = 'Saving…'; err.hidden = true;
      DR().completed_at = DR().completed_at || new Date().toISOString();
      await settle();
      try { if (!st.readOnly) st.server = await opts.adapter.submit(clone(E.normalize(def, st.a))); } catch (e) {
        if (!isReadOnlyError(e)) { btn.disabled = false; btn.textContent = 'Save my Decision Rights'; err.hidden = false; err.innerHTML = `${esc((e && e.message) || 'That didn’t save.')} Your work is still here. <button type="button" class="ra-link" data-again>Try again</button>`; err.querySelector('[data-again]').addEventListener('click', saveDecisions); return; }
        st.readOnly = true;
      }
      setSave(st.readOnly ? 'readonly' : 'saved');
      render(); focusTitle();
      if (opts.onComplete) try { opts.onComplete({ answers: clone(st.a), server: st.server }); } catch { /* host error */ }
    }
    function renderDecisions() {
      ({ discover: renderDiscover, authority: renderAuthority, raci: renderRaci, analysis: renderAnalysis, improve: renderImprove }[st.dstep] || renderDiscover)();
    }

    function render() {
      if (destroyed) return;
      if (st.view === 'decisions' && decisionsUnlocked()) { renderDecisions(); return; }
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
        if (module === 'decisions') { st.view = 'decisions'; st.dstep = st.a.decision_rights.completed_at ? 'improve' : st.a.decision_rights.step; }
        render();
      } catch (e) {
        if (isReadOnlyError(e)) { st.readOnly = true; render(); return; }
        el.innerHTML = `<div class="ra-error" role="alert"><p>${esc((e && e.message) || 'This tool couldn’t load.')}</p></div>`;
      }
    })();
    function destroy() { destroyed = true; detachAi(); clearTimeout(save.timer); clearTimeout(save.debounce); }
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

  function decisionDocHtml(doc) {
    if (!doc) return '';
    return `<header class="ra-doc-head">${doc.business_name ? `<p class="ra-doc-biz">${esc(doc.business_name)}</p>` : ''}<h4 class="ra-doc-title">${esc(doc.title)}</h4></header>
<h5>Decision-Making Standards</h5>${doc.decisions.length ? `<ul>${doc.decisions.map(d => `<li>${esc(d.standard)}</li>`).join('')}</ul>` : '<p class="ra-doc-empty">No approved standards yet.</p>'}
${doc.decisions.length ? `<h5>Decision Rights Matrix</h5><div class="ra-tablewrap" tabindex="0" role="region" aria-label="Decision Rights Matrix"><table class="ra-table"><thead><tr><th scope="col">Decision</th><th scope="col">Handled by</th><th scope="col">Authority</th><th scope="col">Boundaries</th><th scope="col">Consulted / informed</th><th scope="col">Escalation</th></tr></thead><tbody>
${doc.decisions.map(d => `<tr><th scope="row">${esc(d.name)}${d.function ? `<span class="ra-doc-sub">${esc(d.function)}</span>` : ''}${d.state === 'Next stage' ? '<span class="ra-doc-sub">Next stage</span>' : ''}</th><td>${esc(d.handler)}</td><td>${esc(d.level)}${d.approver ? `<span class="ra-doc-sub">Final approval: ${esc(d.approver)}</span>` : ''}</td><td>${esc(d.boundary || '—')}</td><td>${esc([d.consult.length ? `C: ${d.consult.join(', ')}` : '', d.inform.length ? `I: ${d.inform.join(', ')}` : ''].filter(Boolean).join(' · ') || '—')}</td><td>${esc(d.escalation || '—')}</td></tr>`).join('')}</tbody></table></div>` : ''}
${doc.raci.rows.length ? `<h5>RACI Matrix</h5><div class="ra-tablewrap" tabindex="0" role="region" aria-label="RACI Matrix"><table class="ra-table ra-raci-doc"><thead><tr><th scope="col">Activity</th>${doc.raci.columns.map(c => `<th scope="col">${esc(c.label)}</th>`).join('')}</tr></thead><tbody>
${doc.raci.rows.map(r => `<tr><th scope="row">${esc(r.name)}</th>${r.cells.map(c => `<td>${esc(c === 'AR' ? 'A/R' : c || '–')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
<p class="ra-doc-sub">R = Responsible · A = Accountable · A/R = Accountable and Responsible · C = Consulted · I = Informed</p>` : ''}`;
  }
  function printHtml(html) {
    const prev = document.querySelector('.ra-print-root'); if (prev) prev.remove();
    const holder = document.createElement('div');
    holder.className = 'ra-print-root ra';
    holder.innerHTML = `<div class="ra-print ra-doc">${html}</div>`;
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
${a.decision_rights.decisions.length || a.raci.activities.length ? `<details><summary>Decision Rights & RACI · ${E.moduleStatus(def, a, 'decisions') === 'completed' ? 'saved' : 'in progress'}${a.decision_rights.improvement ? ` · improvement: ${esc(a.decision_rights.improvement.text)}` : ''}</summary><div class="ra-doc">${decisionDocHtml(E.decisionDocument(def, a, related))}</div></details>` : ''}
${a.roles.length ? a.roles.map(r => `<details><summary>${esc(r.title || 'Untitled role')}${r.archived ? ' (archived)' : ''} · ${esc(CLASS_LABEL[E.assessRole(def, a, r.id, related).classification])}${E.isComplete(def, r) ? ' · complete' : ''}</summary><div class="ra-doc">${docHtml(E.documentData(def, a, r.id, related))}</div></details>`).join('') : '<p>No roles yet.</p>'}`;
  }

  T.tools['role-architect'] = { id: 'role-architect', schema_version: 1, mount, mountReadOnly, docHtml, decisionDocHtml };
})(typeof self !== 'undefined' ? self : this);
