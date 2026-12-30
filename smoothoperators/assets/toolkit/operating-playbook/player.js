/* Omi Toolkit · Business Operating Playbook player. Requires engine.js and the shared components
   (components/sortboard.js + tiles.js for the roadmap board, components/story.js, components/document.js).
   opts.module: 'systems' (Day 14 · Business Systems Plan) | 'goals' | 'business' | 'team' | 'scorecards' | 'decisions' (Days 15–19 · Business
   Scorecard Builder) | 'playbook' (Day 21). opts.modules: the modules already open. opts.links: { day: url } for days
   that are open; opts.loadPdf(): resolves jsPDF on demand; opts.dayTitles: titles members may already see. */
(function (root) {
  'use strict';
  const T = (root.OmiToolkit = root.OmiToolkit || {});
  T.tools = T.tools || {};
  const engine = () => T.engines && T.engines['operating-playbook'];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clone = o => JSON.parse(JSON.stringify(o));
  const isReadOnlyError = e => e && (e.code === 'read_only' || e.code === 'preview_read_only');
  const reduced = () => !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const STATE_ICON = { confirmed: '✓', needs_review: '!', not_established: '○', incomplete: '◐', suggested: '+', not_applicable: '–' };
  let seq = 0;

  // Today's date (YYYY-MM-DD) where the member is, plus n days.
  function dateIn(tz, plus) {
    const d = new Date(Date.now() + (plus || 0) * 86400000);
    try { return new Intl.DateTimeFormat('en-CA', { timeZone: tz || undefined, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d); } catch { return d.toISOString().slice(0, 10); }
  }

  function mount(el, opts) {
    const E = opts.engine || engine();
    if (!E) throw new Error('Load engine.js before player.js');
    const def = opts.definition;
    const related = opts.related || null;
    const links = opts.links || {};
    const module = opts.module === 'playbook' || (E.SC_MODULES || []).includes(opts.module) ? opts.module : 'systems';
    const entry = opts.entry === 'toolkit' ? 'toolkit' : 'day';
    const uid = `opb${++seq}`;
    const st = { a: E.normalize(def, {}), view: 'loading', step: 'plan', readOnly: false, submitted: false, busy: false, missing: null, open: new Set(), msg: '', tab: null, scView: null, practice: null, loopKpi: null, scDone: false, moreGoals: false };
    if (E.SC_MODULES.includes(module)) st.tab = module;
    const save = { inflight: null, dirty: false, attempt: 0, timer: null, debounce: null, status: 'idle' };
    let destroyed = false, board = null, story = null;
    el.classList.add('opb');
    el.innerHTML = '<p class="opb-muted" role="status">Loading…</p>';
    const exitHref = opts.next && opts.next.actions && opts.next.actions[0] ? opts.next.actions[0].href : null;
    const S = def.systems;
    const sr = '<p class="opb-sr" role="status" aria-live="polite" data-announce></p>';

    // ------------------------------------------------------------ saving
    function setSave(status) {
      save.status = status;
      el.querySelectorAll('[data-save]').forEach(box => {
        box.className = `opb-save opb-save-${status}`;
        box.innerHTML = esc({ idle: '', saving: 'Saving…', saved: 'All changes saved.', error: 'Your last change didn’t save. ', readonly: 'Preview: changes aren’t saved.' }[status]) + (status === 'error' ? '<button type="button" class="opb-link" data-act="retry">Retry now</button>' : '');
      });
    }
    function changed(wait) {
      if (st.readOnly) { setSave('readonly'); return; }
      save.dirty = true; clearTimeout(save.debounce);
      if (wait) { setSave('saving'); save.debounce = setTimeout(flush, wait); } else flush();
    }
    function flush() {
      if (destroyed || !save.dirty || save.inflight) return;
      clearTimeout(save.timer); save.dirty = false; setSave('saving');
      save.inflight = opts.adapter.save(clone(E.normalize(def, st.a))).then(() => { save.attempt = 0; if (!save.dirty) setSave('saved'); }, e => {
        if (isReadOnlyError(e)) { st.readOnly = true; setSave('readonly'); return; }
        save.dirty = true; save.attempt++; setSave('error');
        save.timer = setTimeout(flush, Math.min(30000, 2000 * 2 ** (save.attempt - 1)));
      }).finally(() => { save.inflight = null; if (save.dirty && save.status !== 'error') flush(); });
    }
    async function settle() { clearTimeout(save.debounce); if (save.dirty) flush(); while (save.inflight) { try { await save.inflight; } catch { /* handled */ } } }
    function announce(msg) { const l = el.querySelector('[data-announce]'); if (!l) return; l.textContent = ''; setTimeout(() => { if (!destroyed) l.textContent = msg; }, 30); }
    function focusSel(sel) { const n = el.querySelector(sel); if (n) n.focus({ preventScroll: false }); }
    function focusTitle() { const h = el.querySelector('.opb-title'); if (h) h.focus({ preventScroll: true }); if (el.scrollIntoView) el.scrollIntoView({ block: 'start', behavior: reduced() ? 'auto' : 'smooth' }); }
    const now = () => new Date().toISOString();

    // ------------------------------------------------------------ views
    function render() {
      if (destroyed) return;
      if (board) { board.destroy(); board = null; }
      if (story) { story.destroy(); story = null; }
      if (module === 'playbook') return renderPlaybook();
      if (st.tab) return renderSC();
      if (st.view === 'story') return renderStory();
      if (st.view === 'done') return renderDone();
      return renderPlan();
    }
    function renderStory() {
      el.innerHTML = '<div data-story></div>';
      const scenes = E.scenes(def, st.a, related);
      const toPlan = () => { st.view = 'plan'; render(); focusTitle(); };
      if (!T.ui || !T.ui.story) { toPlan(); return; }
      story = T.ui.story(el.querySelector('[data-story]'), { label: S.story.label, scenes, skipLabel: S.story.skip, onSkip: toPlan, cta: { label: S.story.cta, run: toPlan } });
      if (!st.a.systems.story_seen_at) { st.a.systems.story_seen_at = now(); changed(); }
    }
    function exportsHtml() {
      return `<div class="opb-row opb-exports"><button type="button" class="opb-btn opb-btn-secondary opb-btn-sm" data-act="print">Print plan</button>
<button type="button" class="opb-btn opb-btn-secondary opb-btn-sm" data-act="pdf">Download PDF</button>
<button type="button" class="opb-btn opb-btn-secondary opb-btn-sm" data-act="csv">Download roadmap (CSV)</button></div><p class="opb-small opb-muted" data-export-msg aria-live="polite"></p>`;
    }
    function header() {
      const biz = E.businessName(related);
      const M = def.modules.systems;
      return `<header class="opb-head"><p class="opb-kicker">${esc(M.week)} · Day ${M.day} · ${esc(M.lesson)}</p><h2 class="opb-title" tabindex="-1">${esc(S.intro.heading)}</h2>
${biz ? `<p class="opb-biz">${esc(biz)}</p>` : ''}<p class="opb-lead">${esc(S.intro.body)}</p>
<div class="opb-row opb-row-between"><button type="button" class="opb-link" data-act="replay">Replay your Week Two story</button><p class="opb-save" data-save aria-live="polite"></p></div></header>`;
    }
    function stepsNav() {
      return `<nav class="opb-steps" aria-label="Business Systems Plan steps"><ol>${S.steps.map((s, i) => `<li><button type="button" data-act="step" data-step="${s.id}"${st.step === s.id ? ' aria-current="step"' : ''}><span class="opb-step-n" aria-hidden="true">${i + 1}</span>${esc(s.label)}${s.optional ? ' <span class="opb-opt">(optional)</span>' : ''}</button></li>`).join('')}</ol></nav>`;
    }
    function renderPlan() {
      const body = { plan: planStep, roadmap: roadmapStep, stress: stressStep, commit: commitStep }[st.step]();
      el.innerHTML = `<div class="opb-wrap">${header()}${stepsNav()}<div class="opb-body">${body}</div>${sr}</div>`;
      setSave(save.status === 'idle' ? 'idle' : save.status);
      if (st.step === 'roadmap') mountBoard();
    }
    const pill = (state, extra) => `<span class="opb-pill opb-pill-${esc(state)}"><span aria-hidden="true">${STATE_ICON[state] || ''}</span> ${esc(def.states[state])}${extra ? ` ${esc(extra)}` : ''}</span>`;
    function suggestionHtml(g, compact) {
      return `<li class="opb-sugg"><div><p class="opb-sugg-t">${pill('suggested')} ${esc(g.title)}</p><p class="opb-small opb-muted">${esc(g.why)}${compact ? '' : ` · ${esc(g.label)}`} · Suggested for ${esc(E.columnLabel(def, g.column))}</p></div>
<div class="opb-row"><button type="button" class="opb-btn opb-btn-sm opb-btn-primary" data-act="add-sugg" data-key="${esc(g.key)}">Add to roadmap<span class="opb-sr">: ${esc(g.title)}</span></button>
<button type="button" class="opb-link" data-act="dismiss" data-key="${esc(g.key)}">Dismiss<span class="opb-sr">: ${esc(g.title)}</span></button></div></li>`;
    }
    function planStep() {
      const secs = E.planSections(def, st.a, related);
      const sugg = E.suggestions(def, st.a, related);
      const counts = { confirmed: 0, needs_review: 0, not_established: 0, incomplete: 0 };
      secs.forEach(s => { counts[s.state]++; });
      return `<section aria-labelledby="${uid}-ph"><h3 id="${uid}-ph" class="opb-h3">Your Week Two systems</h3>
<p class="opb-small opb-muted">${secs.length} parts: ${Object.entries(counts).filter(([, n]) => n).map(([k, n]) => `${n} ${def.states[k].toLowerCase()}`).join(', ')}. Each part links back to the day where you can change it.</p>
<div class="opb-secs">${secs.map(s => {
        const mine = sugg.filter(g => g.section === s.id);
        const link = links[s.day] ? `<a class="opb-btn opb-btn-sm opb-btn-quiet" href="${esc(links[s.day])}">Open Day ${s.day}<span class="opb-sr">: ${esc(s.tool)}</span></a>` : '';
        const empty = s.state === 'not_established' || s.state === 'incomplete';
        return `<article class="opb-sec opb-sec-${esc(s.state)}" aria-labelledby="${uid}-s-${s.id}"><p class="opb-kicker">Day ${s.day} · ${esc(s.tool)}</p>
<h4 id="${uid}-s-${s.id}" class="opb-sec-h">${esc(s.title)}</h4><p>${pill(s.state)}</p>
<p>${empty ? `${esc(s.what)} ${s.state === 'incomplete' ? 'You’ve started Day ' + s.day + ', but nothing is saved to your Business Profile yet.' : 'Nothing saved here yet.'}` : esc(s.summary)}</p>
${s.items.length || s.flags.length ? `<details class="opb-details"${st.open.has(s.id) ? ' open' : ''} data-sec="${s.id}"><summary>Details<span class="opb-sr">: ${esc(s.title)}</span></summary>
${s.items.length ? `<dl class="opb-kv">${s.items.map(i => `<div><dt>${esc(i.label)}</dt><dd>${esc(i.text)}</dd></div>`).join('')}</dl>` : ''}
${s.flags.length ? `<p class="opb-bt">Still open</p><ul class="opb-flags">${s.flags.map(f => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}</details>` : ''}
${mine.length ? `<ul class="opb-suggs">${suggestionHtml(mine[0], true)}</ul>${mine.length > 1 ? `<p class="opb-small opb-muted">${E.plural(mine.length - 1, 'more suggestion')} on your roadmap.</p>` : ''}` : ''}
${link ? `<div class="opb-row">${link}</div>` : ''}</article>`;
      }).join('')}</div>
<div class="opb-row opb-row-end"><button type="button" class="opb-btn opb-btn-primary" data-act="step" data-step="roadmap">Build your roadmap</button></div></section>${exportsHtml()}`;
    }
    function actionMeta(x) { return [x.owner, x.target_date, x.status !== 'not_started' ? def.systems.statuses.find(s => s.id === x.status).label : null, x.id === st.a.systems.commitment_id ? 'Your commitment' : null].filter(Boolean).join(' · '); }
    function roadmapStep() {
      const sugg = E.suggestions(def, st.a, related);
      const acts = st.a.roadmap.actions;
      const owners = E.ownerChoices(related);
      return `<section aria-labelledby="${uid}-rh"><h3 id="${uid}-rh" class="opb-h3">Implementation roadmap</h3>
<p class="opb-small opb-muted">Add the actions that matter, then place each one in time. Keep Next 7 days small. Drag a card, tap it and choose a column, or use the number keys.</p>
${sugg.length ? `<details class="opb-details opb-tray"${st.open.has('sugg') ? ' open' : ''} data-sec="sugg"><summary>${E.plural(sugg.length, 'suggested action')} from your Week Two work</summary><ul class="opb-suggs">${sugg.map(g => suggestionHtml(g, false)).join('')}</ul></details>` : ''}
<form class="opb-add" data-form="add"><label for="${uid}-new">Add your own action</label><div class="opb-row"><input id="${uid}-new" type="text" maxlength="${def.limits.short}" data-new autocomplete="off"><button type="submit" class="opb-btn opb-btn-secondary opb-btn-sm">Add</button></div></form>
<div class="opb-board" data-board></div>
${acts.length ? `<h4 class="opb-bt">Action details</h4><ul class="opb-acts">${acts.map(x => actionEditor(x, owners)).join('')}</ul>` : ''}
<datalist id="${uid}-owners">${owners.map(o => `<option value="${esc(o)}"></option>`).join('')}</datalist>
<div class="opb-row opb-row-between"><button type="button" class="opb-btn opb-btn-ghost" data-act="step" data-step="plan">Back to your plan</button><button type="button" class="opb-btn opb-btn-primary" data-act="step" data-step="stress">Next: stress test (optional)</button></div></section>`;
    }
    function actionEditor(x) {
      const f = (k, label, input) => `<div class="opb-field"><label for="${uid}-${x.id}-${k}">${label}</label>${input}</div>`;
      const v = k => esc(x[k] || '');
      const opt = (list, cur, blank) => `${blank ? `<option value="">${esc(blank)}</option>` : ''}${list.map(o => `<option value="${esc(o.id)}"${o.id === cur ? ' selected' : ''}>${esc(o.label)}</option>`).join('')}`;
      return `<li class="opb-act"><details${st.open.has(x.id) ? ' open' : ''} data-sec="${x.id}"><summary><span class="opb-act-t">${esc(x.title)}</span><span class="opb-small opb-muted"> · ${esc(E.columnLabel(def, x.column))}${actionMeta(x) ? ` · ${esc(actionMeta(x))}` : ''}</span></summary>
<div class="opb-grid" data-action="${x.id}">
${f('title', 'Action', `<input id="${uid}-${x.id}-title" type="text" maxlength="${def.limits.short}" value="${v('title')}" data-f="title">`)}
${f('column', 'When', `<select id="${uid}-${x.id}-column" data-f="column">${opt(def.systems.columns, x.column, def.systems.tray)}</select>`)}
${f('owner', 'Owner', `<input id="${uid}-${x.id}-owner" type="text" maxlength="120" value="${v('owner')}" data-f="owner" list="${uid}-owners">`)}
${f('target_date', 'Target date', `<input id="${uid}-${x.id}-target_date" type="date" value="${v('target_date')}" data-f="target_date">`)}
${f('priority', 'Priority', `<select id="${uid}-${x.id}-priority" data-f="priority">${opt(def.systems.priorities, x.priority, 'Not set')}</select>`)}
${f('status', 'Status', `<select id="${uid}-${x.id}-status" data-f="status">${opt(def.systems.statuses, x.status)}</select>`)}
<div class="opb-field opb-span">${`<label for="${uid}-${x.id}-description">Description</label><textarea id="${uid}-${x.id}-description" rows="2" maxlength="${def.limits.text}" data-f="description">${v('description')}</textarea>`}</div>
<div class="opb-field opb-span">${`<label for="${uid}-${x.id}-outcome">Expected outcome</label><input id="${uid}-${x.id}-outcome" type="text" maxlength="500" value="${v('outcome')}" data-f="outcome">`}</div>
</div><p class="opb-small opb-muted">${x.source && x.source.label ? `Source: ${esc(x.source.label)}` : 'Added by you'}${x.completed_at ? ` · Completed ${esc(x.completed_at)}` : ''}</p>
<button type="button" class="opb-link opb-danger" data-act="remove" data-id="${x.id}">Remove from roadmap<span class="opb-sr">: ${esc(x.title)}</span></button></details></li>`;
    }
    function mountBoard() {
      const host = el.querySelector('[data-board]');
      if (!host || !T.ui || !T.ui.sortboard) return;
      const items = st.a.roadmap.actions.map(x => ({ id: x.id, label: x.title, meta: actionMeta(x) }));
      const value = Object.fromEntries(st.a.roadmap.actions.filter(x => x.column).map(x => [x.id, x.column]));
      board = T.ui.sortboard(host, { items, value, zones: def.systems.columns.map(c => ({ id: c.id, label: c.label, help: c.help })), trayLabel: def.systems.tray, removeLabel: 'Remove from roadmap',
        onMove: (id, zone) => { st.a = E.updateAction(def, st.a, id, { column: zone }, now()); changed(); refreshEditor(id); },
        onRemove: id => { const x = st.a.roadmap.actions.find(y => y.id === id); host._removed = host._removed || {}; host._removed[id] = x; st.a = E.removeAction(def, st.a, id); changed(); dropEditor(id); },
        onRestore: (item, zone) => { const x = (host._removed || {})[item.id]; if (x) { st.a.roadmap.actions.push(Object.assign({}, x, { column: zone })); st.a = E.normalize(def, st.a); changed(); } } });
    }
    function refreshEditor(id) {
      const x = st.a.roadmap.actions.find(y => y.id === id); if (!x) return;
      const sel = el.querySelector(`[data-action="${id}"] [data-f="column"]`); if (sel) sel.value = x.column || '';
      const sum = el.querySelector(`[data-sec="${id}"] > summary .opb-muted`); if (sum) sum.textContent = ` · ${E.columnLabel(def, x.column)}${actionMeta(x) ? ` · ${actionMeta(x)}` : ''}`;
    }
    function dropEditor(id) { const d = el.querySelector(`[data-sec="${id}"]`); if (d && d.parentElement) d.parentElement.remove(); }
    function stressStep() {
      const X = S.stress;
      const facts = E.stressFacts(def, related);
      const taken = new Set(st.a.roadmap.actions.map(x => x.source && x.source.key));
      return `<section aria-labelledby="${uid}-sh"><h3 id="${uid}-sh" class="opb-h3">${esc(X.title)}</h3><p>${esc(X.intro)}</p>
${X.scenarios.map(sc => { const v = st.a.systems.stress[sc.id] || {}; return `<fieldset class="opb-sc"><legend>${esc(sc.title)}</legend><p class="opb-small opb-muted">${esc(sc.prompt)}</p>
${facts[sc.id].length ? `<p class="opb-bt">What your plan shows</p><ul class="opb-facts">${facts[sc.id].map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : '<p class="opb-small opb-muted">Nothing saved yet that speaks to this.</p>'}
<div class="opb-radios">${X.answers.map(o => `<label class="opb-radio"><input type="radio" name="${uid}-st-${sc.id}" value="${o.id}" data-stress="${sc.id}"${v.answer === o.id ? ' checked' : ''}> ${esc(o.label)}</label>`).join('')}</div>
<div class="opb-field"><label for="${uid}-sn-${sc.id}">Notes (optional)</label><textarea id="${uid}-sn-${sc.id}" rows="2" maxlength="600" data-stress-note="${sc.id}">${esc(v.note || '')}</textarea></div>
${taken.has(`stress:${sc.id}`) ? '<p class="opb-small opb-ok">An action for this is on your roadmap.</p>' : `<button type="button" class="opb-btn opb-btn-sm opb-btn-secondary" data-act="stress-action" data-sc="${sc.id}">Add an action for this<span class="opb-sr">: ${esc(sc.title)}</span></button>`}</fieldset>`; }).join('')}
<div class="opb-row opb-row-between"><button type="button" class="opb-btn opb-btn-ghost" data-act="step" data-step="roadmap">Back to your roadmap</button><button type="button" class="opb-btn opb-btn-primary" data-act="step" data-step="commit">Next: your commitment</button></div></section>`;
    }
    function commitStep() {
      const C = S.commit;
      const week = st.a.roadmap.actions.filter(x => x.column === 'next_7');
      const c = E.commitment(def, st.a);
      const v = E.validateSubmit(def, st.a, 'systems');
      return `<section aria-labelledby="${uid}-ch"><h3 id="${uid}-ch" class="opb-h3">${esc(C.heading)}</h3>
<div class="opb-sda"><p class="opb-bt">Small doable action</p><p>${esc(C.action)}</p></div><p class="opb-small opb-muted">${esc(C.help)}</p>
${week.length ? `<fieldset class="opb-sc"><legend>Your Next 7 days</legend><div class="opb-radios">${week.map(x => `<label class="opb-radio"><input type="radio" name="${uid}-cm" value="${x.id}" data-commit${c && c.id === x.id ? ' checked' : ''}> ${esc(x.title)}</label>`).join('')}</div></fieldset>` : '<p>Nothing in Next 7 days yet. Write one below, or move an action there on your roadmap.</p>'}
<form class="opb-add" data-form="commit-new"><label for="${uid}-cn">Or write a new one</label><div class="opb-row"><input id="${uid}-cn" type="text" maxlength="${def.limits.short}" data-commit-new autocomplete="off"><button type="submit" class="opb-btn opb-btn-secondary opb-btn-sm">Add to Next 7 days</button></div></form>
${c ? `<div class="opb-grid opb-commit" data-action="${c.id}"><div class="opb-field"><label for="${uid}-c-owner">Owner</label><input id="${uid}-c-owner" type="text" maxlength="120" value="${esc(c.owner)}" data-f="owner" list="${uid}-owners"></div>
<div class="opb-field"><label for="${uid}-c-date">Target date</label><input id="${uid}-c-date" type="date" value="${esc(c.target_date || '')}" data-f="target_date"></div>
<div class="opb-field opb-span"><label for="${uid}-c-out">Expected outcome</label><input id="${uid}-c-out" type="text" maxlength="500" value="${esc(c.outcome)}" data-f="outcome"></div></div>` : ''}
<datalist id="${uid}-owners">${E.ownerChoices(related).map(o => `<option value="${esc(o)}"></option>`).join('')}</datalist>
${st.missing ? `<div class="opb-missing" role="alert" tabindex="-1" data-missing><p>Before you save:</p><ul>${st.missing.map(m => `<li>${esc(m.label)}</li>`).join('')}</ul></div>` : ''}
<div class="opb-row opb-row-between"><button type="button" class="opb-btn opb-btn-ghost" data-act="step" data-step="stress">Back</button>
<button type="button" class="opb-btn opb-btn-primary" data-act="submit"${st.busy ? ' disabled' : ''}>${st.busy ? 'Saving…' : st.submitted && v.complete ? 'Save changes' : 'Save my Business Systems Plan'}</button></div>
<p class="opb-error" data-error role="alert" hidden></p></section>`;
    }
    function nextHtml(nx) {
      const c = nx && nx.complete; if (!c) return '';
      const done = `<p class="opb-ok" role="status"><span aria-hidden="true">✓</span> ${esc(c.done_text || 'Done.')}</p>`;
      return `<section class="opb-next"><p>When you’re ready, finish the rest of today’s lesson, then mark the day complete.</p><div class="opb-row"><span data-complete-box>${c.completed ? done : `<button type="button" class="opb-btn opb-btn-primary" data-act="complete-day">${esc(c.label)}</button>`}</span></div><p class="opb-error" data-complete-error role="alert" hidden></p></section>`;
    }
    function renderDone() {
      const C = S.closing;
      const pil = E.pillars(def, st.a, related);
      const c = E.commitment(def, st.a);
      const titles = opts.dayTitles || {};
      const ahead = [15, 16, 17, 18, 19, 20, 21].filter(d => titles[d]);
      const word = p => (p.status === 'completed' ? 'Complete' : p.status === 'in_progress' ? `In progress · ${p.done} of ${p.total} days complete` : p.id === 'scorecards' ? 'Begins on Day 15' : 'Not started');
      el.innerHTML = `<section class="opb-wrap opb-closing" aria-labelledby="${uid}-dh"><p class="opb-kicker">Week Two · Day 14</p><h2 id="${uid}-dh" class="opb-title opb-hero" tabindex="-1">${esc(C.headline)}</h2>
${c ? `<div class="opb-sda"><p class="opb-bt">Your seven-day commitment</p><p><strong>${esc(c.title)}</strong>${c.target_date ? ` · by ${esc(c.target_date)}` : ''}${c.owner ? ` · ${esc(c.owner)}` : ''}</p></div>` : ''}
<h3 class="opb-h3">${esc(C.pillars_heading)}</h3><ol class="opb-pillars">${pil.map(p => `<li class="opb-pillar opb-pillar-${p.status}"><span class="opb-pillar-i" aria-hidden="true">${p.status === 'completed' ? '✓' : p.status === 'in_progress' ? '◐' : '○'}</span><div><p class="opb-kicker">${esc(p.week)}</p><p class="opb-pillar-t">${esc(p.label)}</p><p class="opb-small">${esc(word(p))}</p></div></li>`).join('')}</ol>
<p>${esc(C.breath)}</p>
<h3 class="opb-h3">${esc(C.preview_heading)}</h3><p>${esc(C.preview)}</p>${ahead.length ? `<ul class="opb-ahead">${ahead.map(d => `<li>Day ${d}: ${esc(titles[d])}</li>`).join('')}</ul>` : ''}
${exportsHtml()}
<div class="opb-row"><button type="button" class="opb-btn opb-btn-secondary" data-act="back-plan">Back to my plan</button>${entry === 'day' && exitHref ? `<a class="opb-btn opb-btn-ghost" href="${esc(exitHref)}">Return to today’s curriculum</a>` : ''}</div>
${opts.next ? nextHtml(opts.next) : ''}${sr}</section>`;
    }


    // ============================================================ Day 21 · Business Operating Playbook
    const PB = def.playbook;
    function renderPlaybook() {
      if (st.pbView === 'story') return renderPbStory();
      if (st.pbView === 'done') return renderPbDone();
      return renderPbBook();
    }
    function renderPbStory() {
      el.innerHTML = '<div data-story></div>';
      const toBook = () => { st.pbView = 'book'; render(); focusTitle(); };
      if (!T.ui || !T.ui.story) { toBook(); return; }
      story = T.ui.story(el.querySelector('[data-story]'), { label: PB.story.label, scenes: E.playbookScenes(def, st.a, related), skipLabel: PB.story.skip, onSkip: toBook, cta: { label: PB.story.cta, run: toBook } });
      if (!st.a.playbook.story_seen_at) { st.a.playbook.story_seen_at = now(); changed(); }
    }
    // The document as on-screen HTML: headings fit inside the page, wide tables scroll on their own.
    function docHtml(doc) {
      let n = 0;
      return T.ui.doc.html(doc).replace(/<h1>/g, '<p class="opb-doc-t">').replace(/<\/h1>/g, '</p>').replace(/<h2>/g, () => `<h3 class="opb-doc-h" id="${uid}-sec-${n++}">`).replace(/<\/h2>/g, '</h3>')
        .replace(/<table>/g, '<div class="opb-tablewrap" role="region" tabindex="0" aria-label="Table"><table class="opb-ro">').replace(/<\/table>/g, '</table></div>');
    }
    function pbExports() {
      return `<div class="opb-row opb-exports"><button type="button" class="opb-btn opb-btn-primary opb-btn-sm" data-act="pb-pdf" data-part="all">Download my full Playbook (PDF)</button><button type="button" class="opb-btn opb-btn-secondary opb-btn-sm" data-act="pb-print">Print</button></div>
<details class="opb-details" data-sec="pb-more"${st.open.has('pb-more') ? ' open' : ''}><summary>More downloads</summary><div class="opb-row opb-exports">
<button type="button" class="opb-btn opb-btn-secondary opb-btn-sm" data-act="pb-pdf" data-part="standards">Week One: Standards (PDF)</button>
<button type="button" class="opb-btn opb-btn-secondary opb-btn-sm" data-act="pb-pdf" data-part="systems">Week Two: Systems (PDF)</button>
<button type="button" class="opb-btn opb-btn-secondary opb-btn-sm" data-act="pb-pdf" data-part="scorecards">Week Three: Scorecards (PDF)</button>
<button type="button" class="opb-btn opb-btn-secondary opb-btn-sm" data-act="sc-csv">Scorecard (CSV)</button>
<button type="button" class="opb-btn opb-btn-secondary opb-btn-sm" data-act="csv">Roadmap (CSV)</button></div></details><p class="opb-small opb-muted" data-export-msg aria-live="polite"></p>`;
    }
    function renderPbBook() {
      const M = def.modules.playbook; const biz = E.businessName(related); const p = st.a.playbook; const C = PB.commit;
      const doc = E.playbookDocument(def, st.a, related, now());
      const pil = E.pillars(def, st.a, related);
      const open = E.unfinishedDays(def, st.a, related);
      const done = E.moduleStatus(def, st.a, 'playbook') === 'completed';
      el.innerHTML = `<div class="opb-wrap"><header class="opb-head"><p class="opb-kicker">${esc(M.week)} · Day ${M.day} · ${esc(M.lesson)}</p><h2 class="opb-title" tabindex="-1">${esc(M.title)}</h2>${biz ? `<p class="opb-biz">${esc(biz)}</p>` : ''}
<p class="opb-lead">${esc(PB.intro)}</p><div class="opb-row opb-row-between"><button type="button" class="opb-link" data-act="pb-replay">Replay your 21-day story</button><p class="opb-save" data-save aria-live="polite"></p></div></header>
<ol class="opb-pillars">${pil.map(x => `<li class="opb-pillar opb-pillar-${x.status}"><span class="opb-pillar-i" aria-hidden="true">${x.status === 'completed' ? '✓' : x.status === 'in_progress' ? '◐' : '○'}</span><div><p class="opb-kicker">${esc(x.week)}</p><p class="opb-pillar-t">${esc(x.label)}</p><p class="opb-small">${x.done} of ${x.total} days complete</p></div></li>`).join('')}</ol>
${open.length ? `<details class="opb-details opb-open-days" data-sec="pb-open"${st.open.has('pb-open') ? ' open' : ''}><summary>${E.plural(open.length, 'day')} still open. Your playbook shows what’s missing; finish them any time and it updates.</summary><ul class="opb-list">${open.map(d => `<li>${links[d.day] ? `<a href="${esc(links[d.day])}">Day ${d.day}: ${esc(d.title)}</a>` : `Day ${d.day}: ${esc(d.title)}`} <span class="opb-small opb-muted">(${d.status === 'in_progress' ? 'in progress' : 'not started'})</span></li>`).join('')}</ul></details>` : ''}
${pbExports()}
<nav class="opb-toc" aria-label="Playbook contents"><ol>${doc.sections.map((s, i) => `${s.part ? `<li class="opb-toc-part">${esc(s.part)}</li>` : ''}<li><a href="#${uid}-sec-${i}">${esc(s.title)}</a></li>`).join('')}</ol></nav>
<article class="opb-docview" aria-label="${esc(M.title)}">${docHtml(doc)}</article>
<section class="opb-sc opb-final" aria-labelledby="${uid}-fc"><h3 id="${uid}-fc" class="opb-h3">${esc(C.title)}</h3><p class="opb-small opb-muted">${esc(C.help)}</p>
<div class="opb-grid"><div class="opb-field opb-span"><label for="${uid}-po">${esc(C.outcome)}</label><textarea id="${uid}-po" rows="2" maxlength="600" data-pb="outcome">${esc(p.outcome)}</textarea></div>
<div class="opb-field opb-span"><label for="${uid}-pbh">${esc(C.behavior)}</label><textarea id="${uid}-pbh" rows="2" maxlength="400" data-pb="behavior">${esc(p.behavior)}</textarea></div>
<div class="opb-field"><label for="${uid}-pr">${esc(C.review)}</label><input id="${uid}-pr" type="date" value="${esc(p.review_date || '')}" data-pb="review_date"></div></div>
<div class="opb-sda"><p class="opb-bt">Small doable action</p><p>${esc(C.action)}</p></div>
${st.missing ? `<div class="opb-missing" role="alert" tabindex="-1" data-missing><p>Before you save:</p><ul>${st.missing.map(x => `<li>${esc(x.label)}</li>`).join('')}</ul></div>` : ''}
<div class="opb-row opb-row-end"><button type="button" class="opb-btn opb-btn-primary" data-act="pb-submit"${st.busy ? ' disabled' : ''}>${st.busy ? 'Saving…' : done ? 'Save changes' : 'Save my commitment'}</button></div><p class="opb-error" data-error role="alert" hidden></p></section>
${sr}</div>`;
      setSave(save.status);
    }
    function renderPbDone() {
      const Cl = PB.closing; const p = st.a.playbook;
      el.innerHTML = `<section class="opb-wrap opb-closing" aria-labelledby="${uid}-cl"><p class="opb-kicker">Week Three · Day 21</p><h2 id="${uid}-cl" class="opb-title opb-hero" tabindex="-1">${esc(Cl.headline)}</h2><p class="opb-lead">${esc(Cl.body)}</p>
<div class="opb-sda"><p class="opb-bt">Your next 30 days</p><p><strong>${esc(p.outcome)}</strong></p><p>Leadership behavior: ${esc(p.behavior)}</p><p>Playbook review: ${esc(p.review_date || '')}</p></div>
${pbExports()}
<div class="opb-row"><button type="button" class="opb-btn opb-btn-secondary" data-act="pb-book">Back to my Playbook</button>${entry === 'day' && exitHref ? `<a class="opb-btn opb-btn-ghost" href="${esc(exitHref)}">Return to today’s curriculum</a>` : ''}</div>
${opts.next ? nextHtml(opts.next) : ''}${sr}</section>`;
    }
    async function pbSubmit() {
      const v = E.validateSubmit(def, st.a, 'playbook');
      if (!v.complete) { st.missing = v.missing; rerender('[data-missing]'); return; }
      st.missing = null; st.busy = true; rerender();
      try {
        await settle();
        const r = await opts.adapter.submit(clone(E.normalize(def, st.a)));
        if (r && r.answers) st.a = E.normalize(def, r.answers);
        st.busy = false; setSave('saved'); st.pbView = 'done'; render(); focusTitle();
      } catch (e) {
        st.busy = false; rerender();
        const err = el.querySelector('[data-error]'); if (err) { err.hidden = false; err.textContent = isReadOnlyError(e) ? 'Preview: this isn’t saved here.' : `${(e && e.message) || 'That didn’t save.'} Try again.`; }
      }
    }
    function pbClick(b, act) {
      if (act === 'pb-replay') { st.pbView = 'story'; render(); return true; }
      if (act === 'pb-book') { st.pbView = 'book'; render(); focusTitle(); return true; }
      if (act === 'pb-print') { T.ui.doc.print(E.playbookDocument(def, st.a, related, now())); return true; }
      if (act === 'pb-pdf') { const part = b.dataset.part || 'all'; exportDoc(E.playbookDocument(def, st.a, related, now(), part), part === 'all' ? 'business-operating-playbook' : `playbook-${part}`); return true; }
      if (act === 'pb-submit') { pbSubmit(); return true; }
      return false;
    }

    // ============================================================ Business Scorecard Builder (Days 15–19)
    const SC = def.scorecards;
    const scUnlocked = () => (opts.modules && opts.modules.length ? E.SC_MODULES.filter(m => opts.modules.includes(m)) : E.SC_MODULES);
    const lbl = (list, id) => (list.find(x => x.id === id) || {}).label || '';
    const options = (list, cur, blank, key) => `${blank !== undefined ? `<option value="">${esc(blank)}</option>` : ''}${list.map(o => `<option value="${esc(o.id)}"${o.id === cur ? ' selected' : ''}>${esc(o[key || 'label'])}</option>`).join('')}`;
    const kOf = id => st.a.scorecards.kpis.find(k => k.id === id);
    function statusChip(k) { const s = E.kpiStatus(def, k); return `<span class="opb-st opb-st-${s.color}"><span aria-hidden="true">${esc(s.icon)}</span> ${esc(s.label)}</span>`; }
    function scHeader() {
      const M = def.modules[st.tab];
      const biz = E.businessName(related);
      const open = scUnlocked();
      return `<header class="opb-head"><p class="opb-kicker">${esc(M.week)} · Day ${M.day} · ${esc(M.lesson)}</p><h2 class="opb-title" tabindex="-1">${esc(SC.builder)}</h2>
${biz ? `<p class="opb-biz">${esc(biz)}</p>` : ''}<div class="opb-row opb-row-between"><p class="opb-small opb-muted">${a11yCounts()}</p><p class="opb-save" data-save aria-live="polite"></p></div></header>
<nav class="opb-steps opb-mods" aria-label="Scorecard Builder modules"><ol>${E.SC_MODULES.map(m => { const d = def.modules[m]; const on = open.includes(m); const s = E.moduleStatus(def, st.a, m);
        return `<li><button type="button" data-act="sc-tab" data-tab="${m}"${st.tab === m ? ' aria-current="step"' : ''}${on ? '' : ' disabled'}><span class="opb-step-n" aria-hidden="true">${s === 'completed' ? '✓' : d.day}</span><span>${esc(d.title)}${on ? '' : `<span class="opb-opt"> · opens Day ${d.day}</span>`}${s === 'completed' ? '<span class="opb-sr"> (complete)</span>' : ''}</span></button></li>`; }).join('')}</ol></nav>`;
    }
    function a11yCounts() { const sc = st.a.scorecards; const n = sc.kpis.filter(k => !k.na).length; return `${E.plural(sc.goals.length, 'goal')} · ${E.plural(n, 'KPI')} · ${sc.kpis.filter(k => k.priority && !k.na).length} priority`; }
    function sdaBox(m) { return `<div class="opb-sda"><p class="opb-bt">Small doable action</p><p>${esc(SC.texts[m].action)}</p></div>`; }
    function saveBox(m) {
      if (m !== module) return `<p class="opb-small opb-muted">Changes save automatically. This part was completed on Day ${def.modules[m].day}${E.moduleStatus(def, st.a, m) === 'completed' ? '' : ' (still open)'}.</p>`;
      const done = E.moduleStatus(def, st.a, m) === 'completed';
      return `${st.missing ? `<div class="opb-missing" role="alert" tabindex="-1" data-missing><p>Before you save:</p><ul>${st.missing.map(x => `<li>${esc(x.label)}</li>`).join('')}</ul></div>` : ''}
<div class="opb-row opb-row-end"><button type="button" class="opb-btn opb-btn-primary" data-act="sc-submit"${st.busy ? ' disabled' : ''}>${st.busy ? 'Saving…' : done ? 'Save changes' : `Save Day ${def.modules[m].day}`}</button></div><p class="opb-error" data-error role="alert" hidden></p>
${st.scDone ? `<div class="opb-done" tabindex="-1" data-done><p class="opb-ok"><span aria-hidden="true">✓</span> Day ${def.modules[m].day} saved. Everything stays editable here and in Library → My Tools.</p>${m === 'decisions' ? `<p class="opb-quote">${esc(SC.texts.decisions.closing)}</p>` : ''}${opts.next ? nextHtml(opts.next) : ''}${entry === 'day' && exitHref ? `<a class="opb-btn opb-btn-ghost" href="${esc(exitHref)}">Return to today’s curriculum</a>` : ''}</div>` : ''}`;
    }
    function sugHtml(k) { const sug = E.suggestedThresholds(k); return sug && (k.thresholds.green !== sug.green || k.thresholds.red !== sug.red) ? `<p class="opb-small">${pill('suggested')} On track at ${esc(E.fmt(def, k, sug.green))}, off track ${k.direction === 'lower' ? 'above' : 'below'} ${esc(E.fmt(def, k, sug.red))}. <button type="button" class="opb-link" data-act="sc-thr" data-id="${k.id}">Use these</button></p>` : ''; }
    function confHtml(k) { const miss = E.confirmMissing(def, k); return E.kpiState(def, k) === 'confirmed' ? `<p class="opb-ok"><span aria-hidden="true">✓</span> Confirmed</p>` : miss.length ? `<p class="opb-small">Still needed to confirm: ${esc(miss.map(m => m.label).join(', '))}.</p>` : `<button type="button" class="opb-btn opb-btn-primary opb-btn-sm" data-act="sc-confirm" data-id="${k.id}">Confirm this KPI<span class="opb-sr">: ${esc(k.name)}</span></button>`; }
    function refreshKpi(id) { const k = kOf(id); if (!k) return; const put = (sel, h) => { const n = el.querySelector(sel); if (n) n.innerHTML = h; }; put(`[data-kstat="${id}"]`, kpiSummary(k)); put(`[data-ksug="${id}"]`, sugHtml(k)); put(`[data-kconf="${id}"]`, confHtml(k)); }
    // A KPI's editor. mode: 'basic' (choose and assign) or 'full' (Day 18 confirmation, results and history).
    function kpiEditor(k, mode) {
      const id = `${uid}-k-${k.id}`;
      const f = (key, label, input, span) => `<div class="opb-field${span ? ' opb-span' : ''}"><label for="${id}-${key}">${label}</label>${input}</div>`;
      const sc = st.a.scorecards;
      const R = E.scRoles(related).roles;
      const t = E.currentTarget(k) || {};
      const fns = E.scFunctions(def, related);
      const srcs = E.dataSources(def, related, k.function_id);
      const basic = `${f('name', 'KPI', `<input id="${id}-name" type="text" maxlength="160" value="${esc(k.name)}" data-kf="name">`)}
${f('kind', 'Leading or lagging', `<select id="${id}-kind" data-kf="kind">${options(SC.kinds, k.kind, 'Not sure yet')}</select>`)}
${f('owner', 'Owner', `<input id="${id}-owner" type="text" maxlength="120" value="${esc(k.owner)}" data-kf="owner" list="${uid}-owners">`)}
${f('goal', 'Goal', `<select id="${id}-goal" data-kf="goal_id">${options(sc.goals.map(g => ({ id: g.id, label: g.title })), k.goal_id, 'No goal')}</select>`)}
${f('fn', 'Function', `<select id="${id}-fn" data-kf="function_id">${options(fns.map(x => ({ id: x.id, label: x.name })), k.function_id, 'No function')}</select>`)}
${f('role', 'Role', `<select id="${id}-role" data-kf="role_id">${options(R.map(r => ({ id: r.id, label: r.title })), k.role_id, 'No role')}</select>`)}`;
      const full = mode !== 'full' ? '' : `
${f('def', 'How it’s measured', `<textarea id="${id}-def" rows="2" maxlength="600" data-kf="definition">${esc(k.definition)}</textarea>`, true)}
${f('formula', 'Formula', `<input id="${id}-formula" type="text" maxlength="300" value="${esc(k.formula)}" data-kf="formula">`)}
${f('unit', 'Unit', `<select id="${id}-unit" data-kf="unit">${options(SC.units, k.unit, 'Choose')}</select>`)}
${f('src', 'Data source', `<input id="${id}-src" type="text" maxlength="160" value="${esc(k.data_source)}" data-kf="data_source" list="${id}-srcs"><datalist id="${id}-srcs">${srcs.map(s => `<option value="${esc(s)}"></option>`).join('')}</datalist>`)}
${f('freq', 'Measured', `<select id="${id}-freq" data-kf="frequency">${options(SC.frequencies, k.frequency, 'Choose')}</select>`)}
${f('review', 'Reviewed', `<select id="${id}-review" data-kf="review">${options(SC.frequencies, k.review, 'Choose')}</select>`)}
${f('dir', 'Direction', `<select id="${id}-dir" data-kf="direction">${options(SC.directions, k.direction, 'Choose')}</select>`)}
<fieldset class="opb-sub opb-span"><legend>Baseline</legend>${k.baseline ? '' : `<p class="opb-small">${pill('not_established')} Leave it blank if you don’t know it yet: that’s not a zero.</p>`}<div class="opb-grid">
${f('bv', 'Starting value', `<input id="${id}-bv" type="text" inputmode="decimal" value="${k.baseline ? esc(k.baseline.value) : ''}" data-kb="value">`)}
${f('bd', 'As of', `<input id="${id}-bd" type="date" value="${k.baseline && k.baseline.date ? esc(k.baseline.date) : ''}" data-kb="date">`)}</div>
${k.baseline ? '' : st.a.roadmap.actions.some(x => x.source && x.source.key === `baseline:${k.id}`) ? '<p class="opb-small opb-ok">An action to establish this baseline is on your roadmap.</p>' : `<button type="button" class="opb-btn opb-btn-sm opb-btn-secondary" data-act="sc-baseline" data-id="${k.id}">Add “establish a baseline” to my roadmap<span class="opb-sr">: ${esc(k.name)}</span></button>`}</fieldset>
<fieldset class="opb-sub opb-span"><legend>Target</legend><div class="opb-grid">
${k.direction === 'range' ? `${f('tmin', 'From', `<input id="${id}-tmin" type="text" inputmode="decimal" value="${t.min == null ? '' : esc(t.min)}" data-kt="min">`)}${f('tmax', 'To', `<input id="${id}-tmax" type="text" inputmode="decimal" value="${t.max == null ? '' : esc(t.max)}" data-kt="max">`)}`
        : f('tv', 'Target value', `<input id="${id}-tv" type="text" inputmode="decimal" value="${t.value == null ? '' : esc(t.value)}" data-kt="value">`)}
${f('td', 'Target date', `<input id="${id}-td" type="date" value="${esc(t.date || '')}" data-kt="date">`)}</div>
${k.targets.length > 1 ? `<p class="opb-small opb-muted">Earlier targets: ${k.targets.slice(0, -1).map(x => esc(E.targetText(def, k, x))).join('; ')}</p>` : ''}</fieldset>
${k.direction === 'range' ? '' : `<fieldset class="opb-sub opb-span"><legend>Thresholds</legend><div class="opb-grid">
${f('green', `On track at ${k.direction === 'lower' ? 'or below' : 'or above'}`, `<input id="${id}-green" type="text" inputmode="decimal" value="${k.thresholds.green == null ? '' : esc(k.thresholds.green)}" data-kh="green">`)}
${f('red', `Off track ${k.direction === 'lower' ? 'above' : 'below'}`, `<input id="${id}-red" type="text" inputmode="decimal" value="${k.thresholds.red == null ? '' : esc(k.thresholds.red)}" data-kh="red">`)}</div>
<div data-ksug="${k.id}">${sugHtml(k)}</div>
<p class="opb-small opb-muted">Between the two is “Watch”.</p></fieldset>`}
${f('resp', 'If it falls short, we will…', `<textarea id="${id}-resp" rows="2" maxlength="600" data-kf="response">${esc(k.response)}</textarea>`, true)}
<div class="opb-span opb-confirm" data-kconf="${k.id}">${confHtml(k)}</div>
<fieldset class="opb-sub opb-span"><legend>Results</legend>
<form class="opb-grid" data-form="sc-actual" data-id="${k.id}">${f('ap', 'Period ending', `<input id="${id}-ap" type="date" data-ap required>`)}${f('av', 'Result', `<input id="${id}-av" type="text" inputmode="decimal" data-av required>`)}${f('an', 'Note (optional)', `<input id="${id}-an" type="text" maxlength="300" data-an>`)}<div class="opb-span"><button type="submit" class="opb-btn opb-btn-sm opb-btn-secondary">Add result</button></div></form>
${k.actuals.length ? `<div class="opb-tablewrap" role="region" tabindex="0" aria-label="Results for ${esc(k.name)}"><table class="opb-ro"><thead><tr><th scope="col">Period</th><th scope="col">Result</th><th scope="col">Target then</th><th scope="col">Note</th><th scope="col"><span class="opb-sr">Remove</span></th></tr></thead><tbody>${k.actuals.slice().reverse().map(v => `<tr><td>${esc(v.period)}</td><td>${esc(E.fmt(def, k, v.value))}</td><td>${esc(v.target ? E.targetText(def, k, v.target) : 'Not set')}</td><td>${esc(v.note)}</td><td><button type="button" class="opb-link opb-danger" data-act="sc-unactual" data-id="${k.id}" data-v="${v.id}">Remove<span class="opb-sr"> result for ${esc(v.period)}</span></button></td></tr>`).join('')}</tbody></table></div>` : '<p class="opb-small opb-muted">Not yet measured.</p>'}</fieldset>`;
      return `<li class="opb-kpi"><details${st.open.has(k.id) ? ' open' : ''} data-sec="${k.id}"><summary><span class="opb-chev" aria-hidden="true">▸</span><span class="opb-act-t">${esc(k.name)}</span> <span data-kstat="${k.id}">${kpiSummary(k)}</span></summary>
<div class="opb-grid" data-kpi="${k.id}">${basic}
<div class="opb-field"><label class="opb-check"><input type="checkbox" data-kf="priority"${k.priority ? ' checked' : ''}> Priority KPI</label></div>${full}</div>
<button type="button" class="opb-link opb-danger" data-act="sc-rmkpi" data-id="${k.id}">Remove KPI<span class="opb-sr">: ${esc(k.name)}</span></button></details></li>`;
    }
    function kpiSummary(k) {
      const bits = [k.kind ? lbl(SC.kinds, k.kind) : null, k.owner || null, k.priority ? 'Priority' : null].filter(Boolean).map(esc).join(' · ');
      return `<span class="opb-small opb-muted">${bits}</span> ${pill(E.kpiState(def, k))} ${statusChip(k)}`;
    }
    function libCard(s, ctx) {
      return `<li class="opb-sugg"><div><p class="opb-sugg-t">${pill('suggested')} ${esc(s.name)}${s.kind ? ` <span class="opb-tag">${esc(lbl(SC.kinds, s.kind))}</span>` : ''}</p>
${s.why || s.formula ? `<details class="opb-why"><summary>What it measures and why</summary><dl class="opb-kv">
<div><dt>What it measures</dt><dd>${esc(s.measures)}</dd></div>${s.why ? `<div><dt>Why it matters</dt><dd>${esc(s.why)}</dd></div>` : ''}${s.formula ? `<div><dt>How to calculate it</dt><dd>${esc(s.formula)}</dd></div>` : ''}
${s.source ? `<div><dt>Where to find the data</dt><dd>${esc(s.source)}${s.sources && s.sources.length ? ` You use ${esc(E.listJoin(s.sources))}.` : ''}</dd></div>` : ''}${s.review ? `<div><dt>How often to review</dt><dd>${esc(lbl(SC.frequencies, s.review))}</dd></div>` : ''}${s.informs ? `<div><dt>Decisions it informs</dt><dd>${esc(s.informs)}</dd></div>` : ''}</dl></details>` : `<p class="opb-small opb-muted">${esc(s.measures)}</p>`}</div>
<div class="opb-row"><button type="button" class="opb-btn opb-btn-sm opb-btn-primary" data-act="sc-addkpi" data-lib="${esc(s.lib || s.id || '')}" data-outcome="${esc(s.outcome || '')}" data-name="${esc(s.outcome ? s.name : '')}" ${Object.entries(ctx).map(([k2, v]) => `data-${k2}="${esc(v)}"`).join(' ')}>Add<span class="opb-sr">: ${esc(s.name)}</span></button>
<button type="button" class="opb-link" data-act="sc-dismiss" data-key="${esc(s.key)}">Dismiss<span class="opb-sr">: ${esc(s.name)}</span></button></div></li>`;
    }
    function ownKpiForm(ctx, label) {
      return `<form class="opb-add" data-form="sc-ownkpi" ${Object.entries(ctx).map(([k2, v]) => `data-${k2}="${esc(v)}"`).join(' ')}><label for="${uid}-own-${esc(Object.values(ctx).join('-') || 'x')}">${esc(label || 'Add your own KPI')}</label><div class="opb-row"><input id="${uid}-own-${esc(Object.values(ctx).join('-') || 'x')}" type="text" maxlength="160" data-ownname autocomplete="off"><button type="submit" class="opb-btn opb-btn-secondary opb-btn-sm">Add</button></div></form>`;
    }
    const ownersList = () => `<datalist id="${uid}-owners">${E.ownerChoices(related).map(o => `<option value="${esc(o)}"></option>`).join('')}</datalist>`;

    function viewGoals() {
      const sc = st.a.scorecards; const T2 = SC.texts.goals;
      const sugg = E.goalSuggestions(def, st.a, related);
      const shown = st.moreGoals ? sugg : sugg.slice(0, 4);
      return `<section aria-labelledby="${uid}-gh"><h3 id="${uid}-gh" class="opb-h3">Goals & KPIs</h3><p>${esc(T2.intro)}</p>
<fieldset class="opb-sc"><legend>${esc(T2.model_q)}</legend><p class="opb-small opb-muted">${esc(T2.model_help)}</p><div class="opb-chips">${SC.models.map(m => `<button type="button" class="opb-chip" data-act="sc-model" data-model="${m.id}" aria-pressed="${sc.model === m.id}">${esc(m.label)}</button>`).join('')}</div></fieldset>
<details class="opb-teach"${sc.goals.length ? '' : ' open'} data-sec="teach"><summary>${esc(T2.teach_title)}</summary>${T2.teach.map(p => `<p>${esc(p)}</p>`).join('')}</details>
<h4 class="opb-bt">Your goals (${sc.goals.length} of 3)</h4>
${sc.goals.length ? `<ol class="opb-goals">${sc.goals.map((g, i) => { const ks = sc.kpis.filter(k => k.goal_id === g.id && !k.na); const ks2 = E.kpiSuggestions(def, st.a, related, { goal_id: g.id }).slice(0, 3);
        return `<li class="opb-goal"><div class="opb-grid" data-goal="${g.id}"><div class="opb-field opb-span"><label for="${uid}-g-${g.id}">Goal ${i + 1}</label><input id="${uid}-g-${g.id}" type="text" maxlength="160" value="${esc(g.title)}" data-gf="title"></div>
<div class="opb-field"><label for="${uid}-gf-${g.id}">Function</label><select id="${uid}-gf-${g.id}" data-gf="function_id">${options(E.scFunctions(def, related).map(x => ({ id: x.id, label: x.name })), g.function_id, 'Not linked')}</select></div>
<div class="opb-field"><label for="${uid}-gt-${g.id}">Timeframe</label><select id="${uid}-gt-${g.id}" data-gf="timeframe">${options(SC.timeframes, g.timeframe)}</select></div></div>
<p class="opb-bt">KPIs for this goal</p>${ks.length ? `<ul class="opb-acts">${ks.map(k => kpiEditor(k, 'basic')).join('')}</ul>` : `<p class="opb-small">${pill('not_established')} Add at least one.</p>`}
${ks2.length ? `<ul class="opb-suggs">${ks2.map(s => libCard(s, { goal: g.id })).join('')}</ul>` : ''}${ownKpiForm({ goal: g.id }, 'Add your own KPI for this goal')}
<button type="button" class="opb-link opb-danger" data-act="sc-rmgoal" data-id="${g.id}">Remove goal<span class="opb-sr">: ${esc(g.title)}</span></button></li>`; }).join('')}</ol>` : ''}
${sc.goals.length < 12 ? `<h4 class="opb-bt">Suggested goals</h4>${shown.length ? `<ul class="opb-suggs">${shown.map(g => `<li class="opb-sugg"><div><p class="opb-sugg-t">${pill('suggested')} ${esc(g.title)}</p>${g.why.length ? `<p class="opb-small opb-muted">${esc(g.why.join(' '))}</p>` : ''}</div>
<div class="opb-row"><button type="button" class="opb-btn opb-btn-sm opb-btn-primary" data-act="sc-addgoal" data-lib="${g.lib}">Add goal<span class="opb-sr">: ${esc(g.title)}</span></button><button type="button" class="opb-link" data-act="sc-dismiss" data-key="${esc(g.key)}">Dismiss<span class="opb-sr">: ${esc(g.title)}</span></button></div></li>`).join('')}</ul>${sugg.length > shown.length ? `<button type="button" class="opb-link" data-act="sc-moregoals">Show ${sugg.length - shown.length} more</button>` : ''}` : ''}
<form class="opb-add" data-form="sc-owngoal"><label for="${uid}-owngoal">Or write your own goal</label><div class="opb-row"><input id="${uid}-owngoal" type="text" maxlength="160" data-owngoal autocomplete="off"><button type="submit" class="opb-btn opb-btn-secondary opb-btn-sm">Add goal</button></div></form>` : ''}
${sdaBox('goals')}${saveBox('goals')}</section>`;
    }
    function viewBusiness() {
      const sc = st.a.scorecards;
      const n = sc.kpis.filter(k => k.function_id && !k.na).length;
      return `<section aria-labelledby="${uid}-bh"><h3 id="${uid}-bh" class="opb-h3">Business Performance</h3><p>${esc(SC.texts.business.intro)}</p>
<p class="opb-count"><strong>${E.plural(n, 'business KPI')}</strong> selected · aim for 5–10</p>
<div class="opb-fns">${E.scFunctions(def, related).map(fn => { const ks = sc.kpis.filter(k => k.function_id === fn.id && !k.na); const sg = E.kpiSuggestions(def, st.a, related, { function_id: fn.id });
        const shown = st.open.has(`more-${fn.id}`) ? sg : sg.slice(0, 2);
        return `<article class="opb-sec opb-fn" aria-labelledby="${uid}-fn-${fn.id}"><h4 id="${uid}-fn-${fn.id}" class="opb-sec-h">${esc(fn.name)}</h4>${fn.owner ? `<p class="opb-small opb-muted">Owner today: ${esc(fn.owner)}</p>` : ''}
${ks.length ? `<ul class="opb-acts">${ks.map(k => kpiEditor(k, 'basic')).join('')}</ul>` : `<p class="opb-small">${pill('not_established')} No KPI yet.</p>`}
${shown.length ? `<ul class="opb-suggs">${shown.map(s => libCard(s, { fn: fn.id })).join('')}</ul>` : ''}${sg.length > shown.length ? `<button type="button" class="opb-link" data-act="sc-more" data-key="more-${fn.id}">Show ${sg.length - shown.length} more for ${esc(fn.name)}</button>` : ''}
${ownKpiForm({ fn: fn.id }, `Add your own KPI for ${fn.name}`)}</article>`; }).join('')}</div>
${sdaBox('business')}${saveBox('business')}</section>`;
    }
    function viewTeam() {
      const sc = st.a.scorecards; const RR = E.scRoles(related);
      const act = sc.kpis.filter(k => !k.na);
      return `<section aria-labelledby="${uid}-th"><h3 id="${uid}-th" class="opb-h3">Team Performance</h3><p>${esc(SC.texts.team.intro)}</p>
${RR.solo ? '<p class="opb-note">You’re running this solo for now, so every KPI is yours. When you add people, assign them here.</p>' : ''}
<h4 class="opb-bt">Who owns each KPI</h4>${act.length ? `<div class="opb-tablewrap" role="region" tabindex="0" aria-label="KPI owners"><table class="opb-ro opb-owners"><thead><tr><th scope="col">KPI</th><th scope="col">Priority</th><th scope="col">Owner</th><th scope="col">Role</th></tr></thead><tbody>
${act.map(k => `<tr data-kpi="${k.id}"><th scope="row">${esc(k.name)}</th><td><label class="opb-check"><input type="checkbox" data-kf="priority"${k.priority ? ' checked' : ''}><span class="opb-sr">Priority: ${esc(k.name)}</span></label></td>
<td><label class="opb-sr" for="${uid}-ow-${k.id}">Owner: ${esc(k.name)}</label><input id="${uid}-ow-${k.id}" type="text" maxlength="120" value="${esc(k.owner)}" data-kf="owner" list="${uid}-owners">${k.priority && !k.owner ? ` <span class="opb-small">${pill('incomplete')}</span>` : ''}</td>
<td><label class="opb-sr" for="${uid}-ro-${k.id}">Role: ${esc(k.name)}</label><select id="${uid}-ro-${k.id}" data-kf="role_id">${options(RR.roles.map(r => ({ id: r.id, label: r.title })), k.role_id, 'No role')}</select></td></tr>`).join('')}</tbody></table></div>` : `<p>${pill('not_established')} No KPIs yet. Start with Goals & KPIs.</p>`}
<h4 class="opb-bt">Role scorecards</h4>${RR.roles.length ? `<div class="opb-secs">${RR.roles.map(r => { const na = sc.na_roles.includes(r.id); const ks = act.filter(k => k.role_id === r.id); const sg = na ? [] : E.roleSuggestions(def, st.a, related, r.id).slice(0, 2);
        return `<article class="opb-sec${na ? ' opb-sec-not_established' : ''}" aria-labelledby="${uid}-r-${r.id}"><p class="opb-kicker">${r.status === 'future' ? 'Future role' : 'Current role'}${r.person ? ` · ${esc(r.person)}` : ''}</p><h4 id="${uid}-r-${r.id}" class="opb-sec-h">${esc(r.title)}</h4>
${na ? `<p>${pill('not_applicable')}</p>` : `${r.outcomes.length ? `<p class="opb-small"><strong>Outcomes (Day 4):</strong> ${esc(r.outcomes.map(o => o.text).join(' '))}</p>` : ''}
${r.status === 'future' ? `<div class="opb-field"><label for="${uid}-int-${r.id}">Interim owner until this role is filled</label><input id="${uid}-int-${r.id}" type="text" maxlength="120" value="${esc(sc.interim[r.id] || '')}" data-interim="${r.id}" list="${uid}-owners"></div>` : ''}
${ks.length ? `<ul class="opb-list">${ks.map(k => `<li>${esc(k.name)} ${statusChip(k)}</li>`).join('')}</ul>` : '<p class="opb-small opb-muted">No KPIs assigned yet.</p>'}
${sg.length ? `<ul class="opb-suggs">${sg.map(s => libCard(s, { role: r.id })).join('')}</ul>` : ''}`}
<button type="button" class="opb-link" data-act="sc-narole" data-id="${r.id}">${na ? 'This role applies after all' : 'Mark not applicable'}<span class="opb-sr">: ${esc(r.title)}</span></button></article>`; }).join('')}</div>` : `<p>${pill('not_established')} No Role Blueprints yet (Day 4). Your KPIs stay with you, and you can link roles later.</p>`}
${sdaBox('team')}${saveBox('team')}</section>`;
    }
    function scTable(rows, caption) {
      return rows.length ? `<div class="opb-tablewrap" role="region" tabindex="0" aria-label="${esc(caption)}"><table class="opb-ro"><caption class="opb-sr">${esc(caption)}</caption><thead><tr><th scope="col">KPI</th><th scope="col">Owner</th><th scope="col">Target</th><th scope="col">Latest</th><th scope="col">Status</th></tr></thead><tbody>
${rows.map(r => `<tr><th scope="row">${esc(r.name)}</th><td>${esc(r.owner)}</td><td>${esc(r.target)}</td><td>${esc(r.latest)}</td><td><span class="opb-st opb-st-${r.status}"><span aria-hidden="true">${esc(r.icon)}</span> ${esc(r.status_label)}</span></td></tr>`).join('')}</tbody></table></div>` : `<p>${pill('not_established')} Nothing here yet.</p>`;
    }
    function viewScorecards() {
      const sc = st.a.scorecards; const V = E.scorecardViews(def, st.a, related);
      const view = st.scView || 'dashboard';
      const pr = sc.kpis.filter(k => k.priority && !k.na);
      const others = sc.kpis.filter(k => !k.priority && !k.na);
      const tabs = [['dashboard', 'CEO Dashboard'], ['executive', 'Executive Scorecard'], ['functions', 'Function Scorecards'], ['roles', 'Role Scorecards']];
      const body = view === 'dashboard' ? `<p class="opb-small">${['green', 'yellow', 'red', 'gray'].map(c => `<span class="opb-st opb-st-${c}"><span aria-hidden="true">${esc(SC.status[c].icon)}</span> ${V.counts[c]} ${esc(SC.status[c].label.toLowerCase())}</span>`).join(' ')}</p>
${pr.length ? `<ul class="opb-tiles">${pr.map(k => { const s = E.kpiStatus(def, k); return `<li class="opb-tile opb-tile-${s.color}"><p class="opb-tile-s"><span aria-hidden="true">${esc(s.icon)}</span> ${esc(s.label)}</p><p class="opb-tile-n">${esc(k.name)}</p>
<p class="opb-tile-v">${s.latest ? esc(E.fmt(def, k, s.latest.value)) : '—'}</p><p class="opb-small">Target: ${esc(E.targetText(def, k))}</p>${s.trend.length > 1 ? `<p class="opb-small opb-muted">Recent: ${s.trend.map(v => esc(E.fmt(def, k, v))).join(' → ')}</p>` : ''}<p class="opb-small opb-muted">${esc(k.owner || 'No owner')}</p></li>`; }).join('')}</ul>` : `<p>${pill('not_established')} Mark your most important KPIs as priority to see them here.</p>`}`
        : view === 'executive' ? scTable(V.executive, 'Executive Business Scorecard')
        : (view === 'functions' ? V.functions : V.roles).map(g => `<h4 class="opb-bt">${esc(g.name)}</h4>${scTable(g.rows, g.name)}`).join('') || `<p>${pill('not_established')} No KPIs yet.</p>`;
      return `<section aria-labelledby="${uid}-sh2"><h3 id="${uid}-sh2" class="opb-h3">Scorecards & CEO Dashboard</h3><p>${esc(SC.texts.scorecards.intro)}</p>
<p>${sc.confirmed_at ? pill('confirmed', 'scorecard') : '<span class="opb-pill">Draft scorecard</span>'}</p>
<div class="opb-chips" role="group" aria-label="Scorecard views">${tabs.map(([id, l]) => `<button type="button" class="opb-chip" data-act="sc-view" data-view="${id}" aria-pressed="${view === id}">${l}</button>`).join('')}</div>
<div class="opb-view">${body}</div>
<h4 class="opb-bt">Confirm your priority KPIs</h4><p class="opb-small opb-muted">Suggested values are labeled; nothing is confirmed until you confirm it. Financial figures are never filled in for you.</p>
${pr.length ? `<ul class="opb-acts">${pr.map(k => kpiEditor(k, 'full')).join('')}</ul>` : `<p>${pill('not_established')} No priority KPIs yet.</p>`}
${others.length ? `<details class="opb-details" data-sec="others"${st.open.has('others') ? ' open' : ''}><summary>Other KPIs (${others.length})</summary><ul class="opb-acts">${others.map(k => kpiEditor(k, 'full')).join('')}</ul></details>` : ''}
<div class="opb-row opb-exports"><button type="button" class="opb-btn opb-btn-secondary opb-btn-sm" data-act="sc-print">Print scorecards</button><button type="button" class="opb-btn opb-btn-secondary opb-btn-sm" data-act="sc-pdf">Download PDF</button><button type="button" class="opb-btn opb-btn-secondary opb-btn-sm" data-act="sc-csv">Download scorecard (CSV)</button></div><p class="opb-small opb-muted" data-export-msg aria-live="polite"></p>
${sdaBox('scorecards')}${saveBox('scorecards')}</section>`;
    }
    function viewDecisions() {
      const sc = st.a.scorecards; const T2 = SC.texts.decisions; const P2 = SC.practice;
      const kpis = sc.kpis.filter(k => !k.na);
      const nk = st.loopKpi ? kOf(st.loopKpi) : null;
      const pr = st.practice;
      return `<section aria-labelledby="${uid}-dh2"><h3 id="${uid}-dh2" class="opb-h3">The Operator’s Decision Loop</h3><p>${esc(T2.intro)}</p>
<ol class="opb-loop">${T2.steps.map((s, i) => `<li${pr != null && pr === i ? ' aria-current="step"' : ''}><strong>${esc(s.label)}</strong><span class="opb-small">${esc(s.help)}</span></li>`).join('')}</ol>
<section class="opb-sc" aria-labelledby="${uid}-ph2"><h4 id="${uid}-ph2" class="opb-bt">${esc(P2.title)}</h4><p class="opb-small opb-muted">${esc(P2.note)}</p>
${pr == null ? `<button type="button" class="opb-btn opb-btn-sm opb-btn-secondary" data-act="sc-practice">${sc.practice_done_at ? 'Run the practice loop again' : 'Try the practice loop'}</button>${sc.practice_done_at ? ' <span class="opb-small opb-ok">Practice loop done.</span>' : ''}`
        : `<p><strong>${esc(P2.kpi)}</strong> · target ${esc(P2.target)} · now ${esc(P2.current)}</p><div class="opb-practice" tabindex="-1" data-practice><p class="opb-kicker">Step ${pr + 1} of 6 · ${esc(T2.steps[pr].label)}</p><p>${esc(T2.steps[pr].help)}</p><p class="opb-quote">${esc(P2.answers[T2.steps[pr].id])}</p></div>
<div class="opb-row">${pr > 0 ? '<button type="button" class="opb-btn opb-btn-sm opb-btn-ghost" data-act="sc-pr-back">Back</button>' : ''}<button type="button" class="opb-btn opb-btn-sm opb-btn-primary" data-act="sc-pr-next">${pr === 5 ? 'Finish practice' : 'Next step'}</button><button type="button" class="opb-link" data-act="sc-pr-stop">Stop</button></div>`}</section>
<section class="opb-sc" aria-labelledby="${uid}-lh"><h4 id="${uid}-lh" class="opb-bt">Run a decision loop</h4>${kpis.length ? `<form class="opb-grid" data-form="sc-decision">
<div class="opb-field opb-span"><label for="${uid}-dk">1 · Measure: which KPI?</label><select id="${uid}-dk" data-loopkpi>${options(kpis.map(k => ({ id: k.id, label: k.name })), st.loopKpi || '', 'Choose a KPI')}</select></div>
${nk ? `<p class="opb-span opb-small"><strong>2 · Compare:</strong> ${esc(E.gapText(def, nk))}</p>` : ''}
<div class="opb-field opb-span"><label for="${uid}-df">3 · Investigate: what factors explain it?</label><textarea id="${uid}-df" rows="2" maxlength="1000" name="factors"></textarea></div>
<div class="opb-field opb-span"><label for="${uid}-dd">4 · Decide: what will you do?</label><textarea id="${uid}-dd" rows="2" maxlength="1000" name="decision" required></textarea></div>
<div class="opb-field"><label for="${uid}-do">5 · Assign: owner</label><input id="${uid}-do" type="text" maxlength="120" name="owner" list="${uid}-owners" value="${esc(nk ? nk.owner : '')}"></div>
<div class="opb-field"><label for="${uid}-dt">Due date</label><input id="${uid}-dt" type="date" name="due_date"></div>
<div class="opb-field"><label for="${uid}-de">Expected outcome</label><input id="${uid}-de" type="text" maxlength="600" name="expected_outcome"></div>
<div class="opb-field"><label for="${uid}-dr">6 · Review: check back on</label><input id="${uid}-dr" type="date" name="follow_up"></div>
<div class="opb-field opb-span"><label class="opb-check"><input type="checkbox" name="to_roadmap" checked> Add the action to my roadmap (Next 7 days)</label></div>
<div class="opb-span"><button type="submit" class="opb-btn opb-btn-primary opb-btn-sm">Add to my Decision Log</button></div></form>` : `<p>${pill('not_established')} Add KPIs first, or try the practice loop above.</p>`}</section>
<h4 class="opb-bt">Leadership Decision Log</h4>${sc.decisions.length ? `<ul class="opb-acts">${sc.decisions.slice().reverse().map(d => { const k = kOf(d.kpi_id); const ac = st.a.roadmap.actions.find(x => x.id === d.action_id);
        return `<li class="opb-act"><details data-sec="${d.id}"${st.open.has(d.id) ? ' open' : ''}><summary><span class="opb-act-t">${esc(d.decision || '(no decision written)')}</span><span class="opb-small opb-muted"> · ${esc(k ? k.name : 'No KPI')} · ${esc({ open: 'Open', in_progress: 'In progress', closed: 'Closed' }[d.status])}</span></summary>
<div class="opb-grid" data-dec="${d.id}"><p class="opb-span opb-small">${d.gap ? `${esc(d.gap)} ` : ''}${d.factors ? `Factors: ${esc(d.factors)}` : ''}</p>
<div class="opb-field"><label for="${uid}-ds-${d.id}">Status</label><select id="${uid}-ds-${d.id}" data-df="status">${options([{ id: 'open', label: 'Open' }, { id: 'in_progress', label: 'In progress' }, { id: 'closed', label: 'Closed' }], d.status)}</select></div>
<div class="opb-field"><label for="${uid}-dfu-${d.id}">Check back on</label><input id="${uid}-dfu-${d.id}" type="date" value="${esc(d.follow_up || '')}" data-df="follow_up"></div>
<div class="opb-field"><label for="${uid}-dow-${d.id}">Owner</label><input id="${uid}-dow-${d.id}" type="text" value="${esc(d.owner)}" data-df="owner" list="${uid}-owners"></div>
<div class="opb-field opb-span"><label for="${uid}-dao-${d.id}">What actually happened</label><textarea id="${uid}-dao-${d.id}" rows="2" maxlength="1000" data-df="actual_outcome">${esc(d.actual_outcome)}</textarea></div></div>
<p class="opb-small">${ac ? `On your roadmap: ${esc(ac.title)} (${esc(E.columnLabel(def, ac.column))})` : `<button type="button" class="opb-link" data-act="sc-decaction" data-id="${d.id}">Add the action to my roadmap</button>`}</p></details></li>`; }).join('')}</ul>` : `<p class="opb-small opb-muted">No decisions logged yet.</p>`}
<h4 class="opb-bt">Your review rhythm</h4><p class="opb-small opb-muted">Use a meeting you already hold from your Team Operating System where you can, so you’re not adding meetings.</p>
${E.rhythmView(def, st.a, related).map(r => `<fieldset class="opb-sc" data-cad="${r.id}"><legend>${esc(r.label)}</legend><p class="opb-small opb-muted">${esc(r.help)}${r.kpis.length ? ` Reviews: ${esc(r.kpis.join(', '))}.` : ''}</p>
<div class="opb-radios">${r.options.length ? `<label class="opb-radio"><input type="radio" name="${uid}-cad-${r.id}" value="link" data-cadmode${r.mode === 'link' ? ' checked' : ''}> Use an existing meeting</label>` : ''}
<label class="opb-radio"><input type="radio" name="${uid}-cad-${r.id}" value="review" data-cadmode${r.mode === 'review' ? ' checked' : ''}> Add a performance review</label>
<label class="opb-radio"><input type="radio" name="${uid}-cad-${r.id}" value="none" data-cadmode${r.mode === 'none' ? ' checked' : ''}> Not now</label></div>
${r.mode === 'link' ? `<div class="opb-field"><label for="${uid}-cl-${r.id}">Meeting</label><select id="${uid}-cl-${r.id}" data-cadlink>${options(r.options.map(o => ({ id: o.id, label: o.name })), (st.a.scorecards.rhythm[r.id] || {}).link_id, 'Choose a meeting')}</select></div>` : ''}
${r.mode === 'review' ? `<div class="opb-field"><label for="${uid}-cd-${r.id}">When (for example “First Monday, 30 minutes”)</label><input id="${uid}-cd-${r.id}" type="text" maxlength="60" value="${esc(r.day)}" data-cadday></div>` : ''}</fieldset>`).join('')}
${sdaBox('decisions')}<p class="opb-quote">${esc(T2.closing)}</p>${saveBox('decisions')}</section>`;
    }
    function renderSC() {
      const body = { goals: viewGoals, business: viewBusiness, team: viewTeam, scorecards: viewScorecards, decisions: viewDecisions }[st.tab]();
      el.innerHTML = `<div class="opb-wrap">${scHeader()}<div class="opb-body">${body}</div>${ownersList()}${sr}</div>`;
      setSave(save.status);
    }
    function rerender(focusSel2) {
      const ae = document.activeElement; const fid = ae && el.contains(ae) && ae.id; const y = root.scrollY;
      render(); if (root.scrollTo && typeof y === 'number') root.scrollTo(0, y);
      const n = focusSel2 ? el.querySelector(focusSel2) : fid ? el.querySelector(`#${CSS.escape(fid)}`) : null; if (n) n.focus({ preventScroll: true });
    }
    function scSet(a2, msg, focus) { st.a = a2; changed(); rerender(focus); if (msg) announce(msg); }
    function scClick(b, act) {
      const sc = st.a.scorecards;
      if (act === 'sc-tab') { st.tab = b.dataset.tab; st.missing = null; st.scDone = false; if (!sc.modules[st.tab].visited_at) { sc.modules[st.tab].visited_at = now(); changed(); } render(); focusTitle(); return true; }
      if (act === 'sc-model') { sc.model = sc.model === b.dataset.model ? null : b.dataset.model; changed(); rerender(); return true; }
      if (act === 'sc-addgoal') { const r = E.addGoal(def, st.a, { lib: b.dataset.lib }, now()); scSet(r.answers, r.goal ? `Goal added: ${r.goal.title}.` : null, r.goal ? `#${uid}-g-${r.goal.id}` : null); return true; }
      if (act === 'sc-rmgoal') { scSet(E.removeGoal(def, st.a, b.dataset.id), 'Goal removed.', `#${uid}-owngoal`); return true; }
      if (act === 'sc-moregoals') { st.moreGoals = true; rerender(); return true; }
      if (act === 'sc-more') { st.open.add(b.dataset.key); rerender(); return true; }
      if (act === 'sc-dismiss') { scSet(E.dismissKey(def, st.a, b.dataset.key), 'Suggestion dismissed.', '.opb-body .opb-h3'); return true; }
      if (act === 'sc-addkpi') {
        const f = { goal_id: b.dataset.goal || null, function_id: b.dataset.fn || undefined, role_id: b.dataset.role || null };
        if (b.dataset.role) { const role = E.scRoles(related).roles.find(r => r.id === b.dataset.role); if (role) { f.owner = role.status === 'future' ? (sc.interim[role.id] || 'Me') : role.person || 'Me'; if (!f.function_id) f.function_id = role.functions[0] || undefined; } }
        if (b.dataset.outcome) Object.assign(f, { name: b.dataset.name, kind: 'lagging', source: { key: `outcome:${b.dataset.outcome}`, label: 'Role Blueprint (Day 4)' } }); else f.lib = b.dataset.lib;
        if (f.function_id === undefined) delete f.function_id;
        const r = E.addKpi(def, st.a, related, f, now());
        if (r.kpi) st.open.add(r.kpi.id);
        scSet(r.answers, r.kpi ? `KPI added: ${r.kpi.name}.` : 'That KPI is already in your scorecard.', '.opb-body .opb-h3'); return true;
      }
      if (act === 'sc-rmkpi') { const k = kOf(b.dataset.id); scSet(E.removeKpi(def, st.a, b.dataset.id), `Removed: ${k ? k.name : 'KPI'}.`, '.opb-body .opb-h3'); return true; }
      if (act === 'sc-narole') { const i = sc.na_roles.indexOf(b.dataset.id); if (i >= 0) sc.na_roles.splice(i, 1); else sc.na_roles.push(b.dataset.id); changed(); rerender(); return true; }
      if (act === 'sc-view') { st.scView = b.dataset.view; rerender(); return true; }
      if (act === 'sc-thr') { const k = kOf(b.dataset.id); const s2 = E.suggestedThresholds(k); if (s2) scSet(E.updateKpi(def, st.a, k.id, { thresholds: s2 }, now()), 'Suggested thresholds applied. You can change them.'); return true; }
      if (act === 'sc-confirm') { const r = E.confirmKpi(def, st.a, b.dataset.id, now()); scSet(r.answers, r.ok ? 'KPI confirmed.' : 'Some details are still needed.'); return true; }
      if (act === 'sc-baseline') { const r = E.baselineAction(def, st.a, b.dataset.id, now()); scSet(r.answers, r.action ? `Added to your roadmap: ${r.action.title}.` : null); return true; }
      if (act === 'sc-unactual') { scSet(E.removeActual(def, st.a, b.dataset.id, b.dataset.v), 'Result removed.'); return true; }
      if (act === 'sc-practice') { st.practice = 0; rerender('[data-practice]'); return true; }
      if (act === 'sc-pr-back') { st.practice = Math.max(0, st.practice - 1); rerender('[data-practice]'); return true; }
      if (act === 'sc-pr-stop') { st.practice = null; rerender(); return true; }
      if (act === 'sc-pr-next') { if (st.practice < 5) { st.practice++; rerender('[data-practice]'); } else { st.practice = null; sc.practice_done_at = now(); changed(); rerender(); announce('Practice loop done. Nothing was saved to your scorecards.'); } return true; }
      if (act === 'sc-decaction') { const r = E.decisionAction(def, st.a, b.dataset.id, null, now()); scSet(r.answers, r.action ? 'Added to your roadmap.' : null); return true; }
      if (act === 'sc-csv') { const r = E.scorecardCsv(def, st.a, related); T.ui.doc.save(new Blob([T.ui.doc.csv(r.head, r.rows)], { type: 'text/csv;charset=utf-8' }), `${fileBase()}-business-scorecard.csv`); const m2 = el.querySelector('[data-export-msg]'); if (m2) m2.textContent = 'Scorecard downloaded.'; return true; }
      if (act === 'sc-print') { T.ui.doc.print(E.scorecardDocument(def, st.a, related, now())); return true; }
      if (act === 'sc-pdf') { exportDoc(E.scorecardDocument(def, st.a, related, now()), 'business-scorecards'); return true; }
      if (act === 'sc-submit') { scSubmitModule(); return true; }
      return false;
    }
    async function scSubmitModule() {
      const v = E.validateSubmit(def, st.a, module);
      if (!v.complete) { st.missing = v.missing; rerender('[data-missing]'); return; }
      st.missing = null; st.busy = true; rerender();
      try {
        await settle();
        const r = await opts.adapter.submit(clone(E.normalize(def, st.a)));
        if (r && r.answers) st.a = E.normalize(def, r.answers);
        st.busy = false; st.scDone = true; setSave('saved'); rerender('[data-done]');
      } catch (e) {
        st.busy = false; rerender();
        const err = el.querySelector('[data-error]'); if (err) { err.hidden = false; err.textContent = isReadOnlyError(e) ? 'Preview: this isn’t saved here.' : `${(e && e.message) || 'That didn’t save.'} Try again.`; }
      }
    }
    function scChange(t) {
      const kbox = t.closest('[data-kpi]');
      if (kbox && (t.dataset.kf || t.dataset.kt || t.dataset.kh || t.dataset.kb)) {
        const id = kbox.dataset.kpi; const k = kOf(id); if (!k) return true;
        let patch = {};
        if (t.dataset.kf) patch[t.dataset.kf] = t.type === 'checkbox' ? t.checked : ['goal_id', 'function_id', 'role_id'].includes(t.dataset.kf) ? (t.value || null) : t.value;
        if (t.dataset.kt) { const box = t.closest('fieldset'); const g = s2 => { const n = box.querySelector(`[data-kt="${s2}"]`); return n ? n.value : undefined; }; const cur = E.currentTarget(k) || {};
          patch.target = { value: g('value') !== undefined ? g('value') : cur.value, min: g('min') !== undefined ? g('min') : cur.min, max: g('max') !== undefined ? g('max') : cur.max, date: g('date') || null }; }
        if (t.dataset.kh) patch.thresholds = { [t.dataset.kh]: t.value };
        if (t.dataset.kb) { const box = t.closest('fieldset'); const v = box.querySelector('[data-kb="value"]').value; patch.baseline = v.trim() === '' ? null : { value: v, date: box.querySelector('[data-kb="date"]').value || null }; }
        st.a = E.updateKpi(def, st.a, id, patch, now()); changed();
        const structural = ['priority', 'goal_id', 'function_id', 'role_id', 'direction'].includes(t.dataset.kf) || t.dataset.kt || t.dataset.kb;
        if (structural && t.tagName !== 'INPUT') rerender(); else if (t.type === 'checkbox') rerender(); else refreshKpi(id);
        return true;
      }
      const gbox = t.closest('[data-goal]');
      if (gbox && t.dataset.gf) { st.a = E.updateGoal(def, st.a, gbox.dataset.goal, { [t.dataset.gf]: t.value || null }); changed(); return true; }
      if (t.dataset.interim) { st.a.scorecards.interim[t.dataset.interim] = t.value; changed(); return true; }
      const dbox = t.closest('[data-dec]');
      if (dbox && t.dataset.df) { st.a = E.updateDecision(def, st.a, dbox.dataset.dec, { [t.dataset.df]: t.value || (t.dataset.df === 'follow_up' ? null : '') }, now()); changed(); return true; }
      if (t.hasAttribute('data-loopkpi')) { st.loopKpi = t.value || null; rerender(); return true; }
      const cad = t.closest('[data-cad]');
      if (cad) { const c = cad.dataset.cad; const r = Object.assign({ mode: null, link_id: null, day: '', notes: '' }, st.a.scorecards.rhythm[c]);
        if (t.hasAttribute('data-cadmode')) { r.mode = t.value; st.a.scorecards.rhythm[c] = r; changed(); rerender(); return true; }
        if (t.hasAttribute('data-cadlink')) r.link_id = t.value || null; if (t.hasAttribute('data-cadday')) r.day = t.value;
        st.a.scorecards.rhythm[c] = r; changed(); return true; }
      return false;
    }
    function scSubmitForm(f) {
      const type = f.dataset.form;
      if (type === 'sc-owngoal') { const inp = f.querySelector('[data-owngoal]'); const v = inp.value.trim(); if (!v) { inp.focus(); return true; } const r = E.addGoal(def, st.a, { title: v }, now()); scSet(r.answers, r.goal ? `Goal added: ${v}.` : null, r.goal ? `#${uid}-g-${r.goal.id}` : null); return true; }
      if (type === 'sc-ownkpi') { const inp = f.querySelector('[data-ownname]'); const v = inp.value.trim(); if (!v) { inp.focus(); return true; }
        const fields = { name: v, goal_id: f.dataset.goal || null, role_id: f.dataset.role || null }; if (f.dataset.fn) fields.function_id = f.dataset.fn; else if (f.dataset.goal) { const g = st.a.scorecards.goals.find(x => x.id === f.dataset.goal); if (g && g.function_id) fields.function_id = g.function_id; }
        const r = E.addKpi(def, st.a, related, fields, now()); if (r.kpi) st.open.add(r.kpi.id); scSet(r.answers, r.kpi ? `KPI added: ${v}.` : null, r.kpi ? `#${uid}-k-${r.kpi.id}-kind` : null); return true; }
      if (type === 'sc-actual') { const id = f.dataset.id; const r = E.addActual(def, st.a, id, { period: f.querySelector('[data-ap]').value, value: f.querySelector('[data-av]').value, note: f.querySelector('[data-an]').value }, now());
        if (!r.ok) { announce('Enter a period and a number.'); f.querySelector(r.answers && !f.querySelector('[data-ap]').value ? '[data-ap]' : '[data-av]').focus(); return true; }
        scSet(r.answers, 'Result added.', `#${uid}-k-${id}-ap`); return true; }
      if (type === 'sc-decision') {
        const fd = new FormData(f); const k = st.loopKpi ? kOf(st.loopKpi) : null;
        const fields = { kpi_id: st.loopKpi, goal_id: k ? k.goal_id : null, current: k && E.kpiStatus(def, k).latest ? E.fmt(def, k, E.kpiStatus(def, k).latest.value) : '', expected: k ? E.targetText(def, k) : '', gap: k ? E.gapText(def, k) : '',
          factors: fd.get('factors'), decision: fd.get('decision'), owner: fd.get('owner'), due_date: fd.get('due_date') || null, expected_outcome: fd.get('expected_outcome'), follow_up: fd.get('follow_up') || null };
        if (!String(fields.decision || '').trim()) { f.querySelector('[name="decision"]').focus(); return true; }
        let r = E.addDecision(def, st.a, fields, now()); let a2 = r.answers;
        if (r.decision && fd.get('to_roadmap')) a2 = E.decisionAction(def, a2, r.decision.id, null, now()).answers;
        st.loopKpi = null; scSet(a2, 'Added to your Decision Log.', '.opb-body .opb-h3'); return true;
      }
      return false;
    }

    // ------------------------------------------------------------ exports
    const fileBase = () => (E.businessName(related) || 'business').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'business';
    function exportPdf() { return exportDoc(E.planDocument(def, st.a, related, now()), 'business-systems-plan'); }
    async function exportDoc(doc, name) {
      const msg = el.querySelector('[data-export-msg]');
      if (!opts.loadPdf) { T.ui.doc.print(doc); return; }
      if (msg) msg.textContent = 'Preparing your PDF…';
      try { const jsPDF = await opts.loadPdf(); T.ui.doc.save(T.ui.doc.pdf(jsPDF, doc), `${fileBase()}-${name}.pdf`); if (msg) msg.textContent = 'PDF downloaded.'; }
      catch { if (msg) msg.textContent = 'The PDF couldn’t be created here. Use Print and choose Save as PDF.'; }
    }
    function exportCsv() {
      const r = E.roadmapCsv(def, st.a);
      const msg = el.querySelector('[data-export-msg]');
      T.ui.doc.save(new Blob([T.ui.doc.csv(r.head, r.rows)], { type: 'text/csv;charset=utf-8' }), `${fileBase()}-implementation-roadmap.csv`);
      if (msg) msg.textContent = r.rows.length ? 'Roadmap downloaded.' : 'Roadmap downloaded (no actions yet).';
    }

    // ------------------------------------------------------------ events
    async function submit() {
      const v = E.validateSubmit(def, st.a, 'systems');
      if (!v.complete) { st.missing = v.missing; render(); focusSel('[data-missing]'); return; }
      st.missing = null; st.busy = true; render();
      try {
        await settle();
        const r = await opts.adapter.submit(clone(E.normalize(def, st.a)));
        if (r && r.answers) st.a = E.normalize(def, r.answers);
        st.submitted = true; st.busy = false; setSave('saved');
        st.view = 'done'; render(); focusTitle();
      } catch (e) {
        st.busy = false; render();
        const err = el.querySelector('[data-error]');
        if (err) { err.hidden = false; err.textContent = isReadOnlyError(e) ? 'Preview: your plan isn’t saved here.' : `${(e && e.message) || 'That didn’t save.'} Try again.`; }
      }
    }
    async function completeDay(btn) {
      const c = opts.next && opts.next.complete; if (!c) return;
      const err = el.querySelector('[data-complete-error]');
      btn.disabled = true; btn.textContent = 'Saving…'; if (err) err.hidden = true;
      try { await settle(); await c.run(); c.completed = true; const box = el.querySelector('[data-complete-box]'); if (box) box.innerHTML = `<p class="opb-ok" role="status"><span aria-hidden="true">✓</span> ${esc(c.done_text || 'Done.')}</p>`; }
      catch (e) { btn.disabled = false; btn.textContent = c.label; if (err) { err.hidden = false; err.textContent = isReadOnlyError(e) ? 'Preview: days aren’t marked complete here.' : `${(e && e.message) || 'That didn’t save.'} Try again.`; } }
    }
    function goStep(step) {
      st.step = step; st.missing = null;
      if (st.a.systems.step !== step) { st.a.systems.step = step; changed(); }
      render();
      const h = el.querySelector('.opb-body .opb-h3'); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
      if (el.scrollIntoView) el.scrollIntoView({ block: 'start', behavior: reduced() ? 'auto' : 'smooth' });
    }
    function onClick(e) {
      const b = e.target.closest('[data-act]'); if (!b || !el.contains(b)) return;
      const act = b.dataset.act;
      if (act === 'retry') { flush(); return; }
      if (act === 'complete-day') { completeDay(b); return; }
      if (act.startsWith('sc-')) { scClick(b, act); return; }
      if (act.startsWith('pb-') && pbClick(b, act)) return;
      if (act === 'step') { goStep(b.dataset.step); return; }
      if (act === 'replay') { st.view = 'story'; render(); return; }
      if (act === 'back-plan') { st.view = 'plan'; render(); focusTitle(); return; }
      if (act === 'print') { T.ui.doc.print(E.planDocument(def, st.a, related, now())); return; }
      if (act === 'pdf') { exportPdf(); return; }
      if (act === 'csv') { exportCsv(); return; }
      if (act === 'submit') { submit(); return; }
      if (act === 'complete-day') { completeDay(b); return; }
      if (act === 'add-sugg') {
        const g = E.suggestions(def, st.a, related).find(s => s.key === b.dataset.key);
        const r = E.addSuggestion(def, st.a, related, b.dataset.key, undefined, now());
        st.a = r.answers; changed(); render();
        if (r.action) announce(`Added to ${E.columnLabel(def, r.action.column)}: ${r.action.title}.`);
        focusSel(st.step === 'roadmap' ? '[data-new]' : '.opb-body .opb-h3');
        return g;
      }
      if (act === 'dismiss') { st.a = E.dismissSuggestion(def, st.a, b.dataset.key); changed(); render(); announce('Suggestion dismissed.'); focusSel('.opb-body .opb-h3'); return; }
      if (act === 'remove') { const id = b.dataset.id; const x = st.a.roadmap.actions.find(y => y.id === id); st.a = E.removeAction(def, st.a, id); changed(); render(); announce(`Removed: ${x ? x.title : 'action'}.`); focusSel('[data-new]'); return; }
      if (act === 'stress-action') {
        const sc = S.stress.scenarios.find(s => s.id === b.dataset.sc);
        const r = E.addAction(def, st.a, { title: `Prepare for: ${sc.title.toLowerCase()}`, origin: 'stress', column: null, source: { key: `stress:${sc.id}`, day: 14, section: 'stress', label: `${S.stress.title}` } }, now());
        st.a = r.answers; changed(); render(); announce('Added to Not prioritized on your roadmap. You can rename it and place it there.'); return;
      }
    }
    function fieldTarget(t) { const box = t.closest('[data-action]'); return box ? box.dataset.action : null; }
    function onInput(e) {
      const t = e.target;
      if (t.dataset.pb && t.tagName === 'TEXTAREA') { st.a.playbook[t.dataset.pb] = t.value; changed(1000); return; }
      if (t.dataset.f && fieldTarget(t)) {
        const id = fieldTarget(t);
        const k = t.dataset.f;
        if (['title', 'owner', 'description', 'outcome'].includes(k)) { const x = st.a.roadmap.actions.find(y => y.id === id); if (x) { x[k] = t.value; x.updated_at = now(); changed(1000); } }
        return;
      }
      if (t.dataset.stressNote) { const k = t.dataset.stressNote; st.a.systems.stress[k] = Object.assign({ answer: null, note: '' }, st.a.systems.stress[k], { note: t.value }); changed(1000); }
    }
    function onChange(e) {
      const t = e.target;
      if (st.tab && scChange(t)) return;
      if (t.dataset.pb) { st.a.playbook[t.dataset.pb] = t.value || (t.dataset.pb === 'review_date' ? null : ''); changed(); return; }
      if (t.dataset.f && fieldTarget(t)) {
        const id = fieldTarget(t); const k = t.dataset.f;
        const val = k === 'column' ? (t.value || null) : t.value;
        st.a = E.updateAction(def, st.a, id, { [k]: val }, now()); changed();
        if (board && ['title', 'column', 'owner', 'target_date', 'status'].includes(k)) {
          board.set(st.a.roadmap.actions.map(x => ({ id: x.id, label: x.title, meta: actionMeta(x) })), Object.fromEntries(st.a.roadmap.actions.filter(x => x.column).map(x => [x.id, x.column])));
          refreshEditor(id);
        }
        return;
      }
      if (t.dataset.stress) { const k = t.dataset.stress; st.a.systems.stress[k] = Object.assign({ answer: null, note: '' }, st.a.systems.stress[k], { answer: t.value }); changed(); return; }
      if (t.hasAttribute('data-commit')) {
        st.a.systems.commitment_id = t.value;
        const c = st.a.roadmap.actions.find(x => x.id === t.value);
        if (c && !c.target_date) st.a = E.updateAction(def, st.a, c.id, { target_date: dateIn(opts.timeZone, 7) }, now());
        changed(); render(); focusSel(`[data-commit][value="${t.value}"]`);
      }
    }
    function onSubmitForm(e) {
      const f = e.target.closest('[data-form]'); if (!f) return;
      e.preventDefault();
      if (st.tab && scSubmitForm(f)) return;
      if (f.dataset.form === 'add') {
        const inp = f.querySelector('[data-new]'); const title = inp.value.trim(); if (!title) { inp.focus(); return; }
        const r = E.addAction(def, st.a, { title, column: null }, now()); st.a = r.answers; changed(); render();
        announce(`Added to ${def.systems.tray}: ${title}.`); focusSel('[data-new]');
      }
      if (f.dataset.form === 'commit-new') {
        const inp = f.querySelector('[data-commit-new]'); const title = inp.value.trim(); if (!title) { inp.focus(); return; }
        const r = E.addAction(def, st.a, { title, column: 'next_7', target_date: dateIn(opts.timeZone, 7), owner: 'Me' }, now());
        st.a = r.answers; if (r.action) st.a.systems.commitment_id = r.action.id; changed(); render();
        announce(`Your commitment: ${title}.`); focusSel(`[data-commit][value="${r.action ? r.action.id : ''}"]`);
      }
    }
    function onToggle(e) { const d = e.target; if (d.tagName === 'DETAILS' && d.dataset.sec) { if (d.open) st.open.add(d.dataset.sec); else st.open.delete(d.dataset.sec); } }
    el.addEventListener('click', onClick);
    el.addEventListener('input', onInput);
    el.addEventListener('change', onChange);
    el.addEventListener('submit', onSubmitForm);
    el.addEventListener('toggle', onToggle, true);

    (async () => {
      try {
        const s = await opts.adapter.load();
        st.a = E.normalize(def, (s && s.answers) || {});
        st.submitted = !!(s && s.submitted_at) && E.moduleStatus(def, st.a, 'systems') === 'completed';
        st.step = st.a.systems.step || 'plan';
        st.view = module === 'systems' && !st.a.systems.story_seen_at && entry === 'day' ? 'story' : 'plan';
        if (module === 'playbook') { const pd = E.moduleStatus(def, st.a, 'playbook') === 'completed'; st.pbView = !st.a.playbook.story_seen_at && entry === 'day' ? 'story' : pd && entry === 'day' ? 'done' : 'book'; }
        if (st.tab && !st.a.scorecards.modules[st.tab].visited_at && !st.readOnly) { st.a.scorecards.modules[st.tab].visited_at = now(); changed(); }
        render();
        if (st.view === 'plan') setSave('idle');
      } catch (e) {
        if (isReadOnlyError(e)) { st.readOnly = true; st.view = 'plan'; render(); return; }
        el.innerHTML = `<div class="opb-error" role="alert"><p>${esc((e && e.message) || 'This tool couldn’t load.')}</p></div>`;
      }
    })();
    function destroy() {
      destroyed = true; clearTimeout(save.timer); clearTimeout(save.debounce);
      if (board) board.destroy(); if (story) story.destroy();
      el.removeEventListener('click', onClick); el.removeEventListener('input', onInput); el.removeEventListener('change', onChange);
      el.removeEventListener('submit', onSubmitForm); el.removeEventListener('toggle', onToggle, true);
    }
    return { destroy, getAnswers: () => clone(st.a), flush: settle };
  }

  // Admin: a member's saved roadmap and commitment, read-only.
  function mountReadOnly(el, { definition: def, response, engine: eng } = {}) {
    const E = eng || engine();
    const resp = response || {};
    const a = E.normalize(def, resp.answers || {});
    const c = E.commitment(def, a);
    const status = { not_started: 'Not started', in_progress: 'In progress', completed: 'Completed' }[resp.status] || resp.status || '';
    el.classList.add('opb', 'opb-readonly');
    el.innerHTML = `<p>${esc(def.modules.systems.title)} · <strong>${esc(status)}</strong></p>
${c ? `<p><strong>Seven-day commitment:</strong> ${esc(c.title)}${c.target_date ? ` (by ${esc(c.target_date)})` : ''}</p>` : '<p>No commitment yet.</p>'}
${a.roadmap.actions.length ? `<table class="opb-ro"><thead><tr><th scope="col">Action</th><th scope="col">When</th><th scope="col">Owner</th><th scope="col">Status</th></tr></thead><tbody>${a.roadmap.actions.map(x => `<tr><td>${esc(x.title)}</td><td>${esc(E.columnLabel(def, x.column))}</td><td>${esc(x.owner || '—')}</td><td>${esc(def.systems.statuses.find(s => s.id === x.status).label)}</td></tr>`).join('')}</tbody></table>` : '<p>No roadmap actions yet.</p>'}
${a.scorecards.goals.length || a.scorecards.kpis.length ? `<p><strong>Business Scorecard Builder (Days 15–19):</strong> ${E.SC_MODULES.map(m => `Day ${def.modules[m].day} ${{ not_started: 'not started', in_progress: 'in progress', completed: 'complete' }[E.moduleStatus(def, a, m)]}`).join(' · ')}</p>
${a.scorecards.goals.length ? `<p><strong>Goals:</strong> ${a.scorecards.goals.map(g => esc(g.title)).join('; ')}</p>` : ''}
${a.scorecards.kpis.length ? `<table class="opb-ro"><thead><tr><th scope="col">KPI</th><th scope="col">Owner</th><th scope="col">Target</th><th scope="col">Status</th><th scope="col">State</th></tr></thead><tbody>${a.scorecards.kpis.filter(k => !k.na).map(k => `<tr><td>${esc(k.name)}${k.priority ? ' (priority)' : ''}</td><td>${esc(k.owner || '—')}</td><td>${esc(E.targetText(def, k))}</td><td>${esc(E.kpiStatus(def, k).label)}</td><td>${esc(def.states[E.kpiState(def, k)])}</td></tr>`).join('')}</tbody></table>` : ''}
${a.scorecards.decisions.length ? `<p><strong>Decisions logged:</strong> ${a.scorecards.decisions.length}</p>` : ''}` : ''}
${E.stressSummary(def, a).length ? `<p><strong>Stress test:</strong> ${E.stressSummary(def, a).map(s => `${esc(s.title)}: ${esc(s.answer_label)}`).join('; ')}</p>` : ''}`;
  }

  T.tools['operating-playbook'] = { id: 'operating-playbook', schema_version: 1, mount, mountReadOnly };
})(typeof self !== 'undefined' ? self : this);
