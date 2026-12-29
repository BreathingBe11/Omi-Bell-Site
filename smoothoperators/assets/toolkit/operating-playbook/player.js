/* Omi Toolkit · Business Operating Playbook player. Requires engine.js and the shared components
   (components/sortboard.js + tiles.js for the roadmap board, components/story.js, components/document.js).
   opts.module: 'systems' (Day 14 · Business Systems Plan) | 'playbook' (Day 21). opts.links: { day: url } for days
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
    const module = opts.module === 'playbook' ? 'playbook' : 'systems';
    const entry = opts.entry === 'toolkit' ? 'toolkit' : 'day';
    const uid = `opb${++seq}`;
    const st = { a: E.normalize(def, {}), view: 'loading', step: 'plan', readOnly: false, submitted: false, busy: false, missing: null, open: new Set(), msg: '' };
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
      if (module === 'playbook') return renderPlaybookPlaceholder();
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
    function renderPlaybookPlaceholder() {
      el.innerHTML = `<section class="opb-wrap"><p class="opb-kicker">${esc(def.modules.playbook.week)} · Day ${def.modules.playbook.day}</p><h2 class="opb-title" tabindex="-1">${esc(def.modules.playbook.title)}</h2><p>${esc(def.modules.playbook.opens)}</p></section>`;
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

    // ------------------------------------------------------------ exports
    const fileBase = () => (E.businessName(related) || 'business').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'business';
    async function exportPdf() {
      const msg = el.querySelector('[data-export-msg]');
      const doc = E.planDocument(def, st.a, related, now());
      if (!opts.loadPdf) { T.ui.doc.print(doc); return; }
      if (msg) msg.textContent = 'Preparing your PDF…';
      try { const jsPDF = await opts.loadPdf(); T.ui.doc.save(T.ui.doc.pdf(jsPDF, doc), `${fileBase()}-business-systems-plan.pdf`); if (msg) msg.textContent = 'PDF downloaded.'; }
      catch { if (msg) msg.textContent = 'The PDF couldn’t be created here. Use Print plan and choose Save as PDF.'; }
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
${E.stressSummary(def, a).length ? `<p><strong>Stress test:</strong> ${E.stressSummary(def, a).map(s => `${esc(s.title)}: ${esc(s.answer_label)}`).join('; ')}</p>` : ''}`;
  }

  T.tools['operating-playbook'] = { id: 'operating-playbook', schema_version: 1, mount, mountReadOnly };
})(typeof self !== 'undefined' ? self : this);
