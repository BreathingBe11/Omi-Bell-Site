/* Omi Toolkit · Hiring & Onboarding Builder player (schema version 1).
   Day entry: the people pipeline (Identify → Define → Select → Equip → Integrate) and "What are you building today?", then the
   five stages, the Infrastructure Readiness Assessment and the Hiring & Onboarding Playbook (Save to Business Profile, PDF / Word /
   Print, Save as Template) → the reveal. Toolkit entry: a dashboard of role cards, each opening the Hiring Studio or the Onboarding
   Studio directly. Everything autosaves; every suggestion (AI or built-in) waits for the member to accept, edit or dismiss.

   OmiToolkit.tools['hiring-onboarding'].mount(el, { definition, adapter, related, next, links, loadPdf, entry: 'day' | 'toolkit' })
     adapter: load() · save(answers) · submit(answers) · assist(req)?     links: { [day]: url } opens earlier tools
   OmiToolkit.tools['hiring-onboarding'].mountReadOnly(el, { definition, response, related }) */
(function (root) {
  'use strict';
  const T = (root.OmiToolkit = root.OmiToolkit || {});
  T.tools = T.tools || {};
  const ID = 'hiring-onboarding';
  const engine = () => (T.engines || {})[ID];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clone = o => JSON.parse(JSON.stringify(o == null ? {} : o));
  const isReadOnlyError = e => e && (e.code === 'read_only' || e.code === 'preview_read_only');
  const reduced = () => !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const plural = (n, w, p) => `${n} ${n === 1 ? w : p || `${w}s`}`;
  const date = iso => (iso ? new Date(String(iso).length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '');
  const byId = (xs, id) => (xs || []).find(x => x.id === id) || null;
  const lines = t => esc(t).replace(/\n/g, '<br>');
  let seq = 0;

  const ICONS = {
    plus: '<path d="M12 5v14M5 12h14"/>', up: '<path d="M12 19V5M6 11l6-6 6 6"/>', down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    left: '<path d="M19 12H5M11 6l-6 6 6 6"/>', right: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', pen: '<path d="M4 20l4-1 11-11-3-3L5 16z"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
    grip: '<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/>', link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  };
  const icon = k => `<svg class="hob-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[k] || ICONS.plus}</svg>`;
  const ib = (act, k, label, attrs) => `<button type="button" class="hob-ib" data-act="${act}" ${attrs || ''} aria-label="${esc(label)}" title="${esc(label)}">${icon(k)}</button>`;
  const SOURCE = { resp: 'Role Architect', outcome: 'Role Architect', process: 'Business Process Mapper', decision: 'Decision Rights', tech: 'Tech Model Canvas', tech_skill: 'Tech Model Canvas',
    standard: 'Working Standards', value: 'Leadership Standards', values: 'Leadership Standards', leadership: 'Leadership Standards', sop: 'SOP Builder', team: 'Team Operating System', escalation: 'Team Operating System', rhythm: 'Team Operating System' };
  const STATUS_CLS = { ready: 'is-ready', attention: 'is-attention', missing: 'is-missing' };

  // ------------------------------------------------------------ the playbook (shared by the player, downloads and admin)
  function docHtml(def, d, links) {
    const S = def.playbook.sections; let n = 0;
    const h = id => { n++; return `<h3 class="hob-doc-h"><span>${n}.</span> ${esc(byId(S, id).label)}</h3>`; };
    const dl = rows => { const r = rows.filter(([, v]) => v); return r.length ? `<dl class="hob-dl">${r.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${lines(v)}</dd>`).join('')}</dl>` : ''; };
    const tbd = '<p class="hob-muted">To be decided.</p>';
    const out = [];
    for (const id of d.sections) {
      if (id === 'capacity') { const c = d.capacity; out.push(`<section>${h(id)}${dl([['Drivers', c.drivers.join(', ')], ['Work to be completed', c.work], ['Who does it today', c.who], ['What’s happening without this capacity', c.impact], ['What would improve', c.improve], ['Capacity decision', c.decision], ['Notes', c.notes]]) || tbd}</section>`); }
      if (id === 'profile') { const P = d.profile; out.push(`<section>${h(id)}${dl([['Role title', P.title], ['Function', P.function], ['Primary purpose', P.purpose], ['Problem this role solves', P.problem], ['Reports to', P.reports_to], ['Direct reports', P.direct_reports], ['Engagement type', P.engagement], ['Working arrangement', [P.arrangement, P.commitment, P.location].filter(Boolean).join(' · ')]])}${P.lists.map(x => `<h4>${esc(x.label)}</h4><ul>${x.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>`).join('')}${P.engagement ? `<p class="hob-doc-note">${esc(d.engagement_note)}</p>` : ''}</section>`); }
      if (id === 'jd') out.push(`<section>${h(id)}${d.jd.length ? d.jd.map(s => `<h4>${esc(s.label)}</h4><p>${lines(s.text)}</p>`).join('') : tbd}</section>`);
      if (id === 'pipeline') out.push(`<section>${h(id)}${d.pipeline.length ? `<ol class="hob-doc-pipe">${d.pipeline.map(s => `<li><strong>${esc(s.name)}</strong>${s.owner ? ` <span class="hob-muted">· Owner: ${esc(s.owner)}</span>` : ''}${s.instructions ? `<br>${esc(s.instructions)}` : ''}${s.picks.length ? `<br><span class="hob-muted">${esc(s.picks.join(', '))}</span>` : ''}${s.answer ? `<div class="hob-doc-ans">${lines(s.answer)}</div>` : ''}${s.requirements ? `<span class="hob-muted">Complete when: ${esc(s.requirements)}</span>` : ''}</li>`).join('')}</ol>` : tbd}</section>`);
      if (id === 'rubric') out.push(`<section>${h(id)}<p class="hob-muted">Score each criterion: ${esc(d.rubric.scale.map(s => `${s.n} ${s.label}`).join(' · '))}</p>${d.rubric.criteria.length ? `<div class="hob-table-wrap" role="region" aria-label="Candidate evaluation template" tabindex="0"><table class="hob-doc-table"><thead><tr><th scope="col">Criterion</th><th scope="col">Interview questions</th><th scope="col">Score (1–5)</th></tr></thead><tbody>${d.rubric.criteria.map(c => `<tr><th scope="row">${esc(c.name)}${c.description ? `<span class="hob-doc-note">${esc(c.description)}</span>` : ''}</th><td>${c.questions.length ? `<ul>${c.questions.map(q => `<li>${esc(q)}</li>`).join('')}</ul>` : ''}</td><td></td></tr>`).join('')}</tbody></table></div>` : tbd}${d.rubric.general.length ? `<h4>Other questions</h4><ul>${d.rubric.general.map(q => `<li>${esc(q)}</li>`).join('')}</ul>` : ''}</section>`);
      if (id === 'onboarding') out.push(`<section>${h(id)}${d.onboarding.length ? d.onboarding.map(c => `<h4>${esc(c.label)}</h4><ul class="hob-doc-list">${c.tasks.map(t => `<li><span class="hob-doc-box" aria-hidden="true"></span><strong>${esc(t.name)}</strong> <span class="hob-muted">· ${esc(t.timing)}${t.due ? ` (${esc(date(t.due))})` : ''}${t.owner ? ` · ${esc(t.owner)}` : ''}${t.required ? '' : ' · Optional'}</span>${t.description ? `<br>${esc(t.description)}` : ''}${t.link ? `<br><span class="hob-muted">Resource: ${esc(t.link)}</span>` : ''}</li>`).join('')}</ul>`).join('') : tbd}</section>`);
      if (id === 'integration') out.push(`<section>${h(id)}${d.integration.length ? d.integration.map(p => `<div class="hob-doc-phase"><h4>${esc(p.name)}${p.days ? ` <span class="hob-muted">· first ${p.days} days</span>` : ''}</h4><p class="hob-muted">${esc(p.independence)}</p>${dl([['Learning objectives', p.objectives], ['Deliverables', p.deliverables], ['Success criteria', p.success], ['Resources', p.resources], ['Check-ins', p.checkins], ['Responsible', p.owner]])}${p.milestones.length ? `<h4>Milestones</h4><ul>${p.milestones.map(m => `<li>${esc(m)}</li>`).join('')}</ul>` : ''}</div>`).join('') : tbd}</section>`);
      if (id === 'readiness') out.push(`<section>${h(id)}<ul class="hob-doc-ready">${d.readiness.map(x => `<li class="${STATUS_CLS[x.status]}"><strong>${esc(x.label)}</strong> <span class="hob-pill">${esc(x.status_label)}</span><br>${esc(x.text)}</li>`).join('')}</ul></section>`);
      if (id === 'gaps') out.push(`<section>${h(id)}${d.gaps.length ? `<ul class="hob-doc-list">${d.gaps.map(x => `<li>${esc(x.text)}${x.tool ? ` <span class="hob-muted">· ${links && links[x.day] ? `<a href="${esc(links[x.day])}">Open ${esc(x.tool)}</a>` : esc(x.tool)}</span>` : ''}</li>`).join('')}</ul><p class="hob-muted">These are saved as recommendations for your Week Two Systems Plan.</p>` : '<p>None. This role is ready.</p>'}</section>`);
    }
    return `<header class="hob-doc-head"><p class="hob-kicker">${esc(d.business)}</p><h2 class="hob-doc-title">${esc(d.title)}</h2><p class="hob-doc-role">${esc(d.role)}</p><p class="hob-muted">Last updated ${esc(date(d.updated_at || d.generated_at))}</p></header>${out.join('')}`;
  }
  const DOC_CSS = 'body{font-family:Georgia,serif;color:#24323b;max-width:46rem;margin:2rem auto;padding:0 1rem;line-height:1.5}h2,h3,h4{color:#13293d;font-weight:400}h3{border-bottom:1px solid #ddd5c8;padding-bottom:.2rem;margin-top:1.6rem}.hob-muted{color:#5b6670}.hob-kicker{text-transform:uppercase;letter-spacing:.12em;font-size:.8rem;color:#0b5960}.hob-doc-role{font-size:1.2rem;margin:0}table{border-collapse:collapse;width:100%;font-size:.9rem}th,td{border:1px solid #ddd5c8;padding:.35rem .5rem;text-align:left;vertical-align:top}td:last-child{width:5rem}.hob-doc-note{display:block;font-weight:400;color:#5b6670;font-size:.85rem}.hob-dl dt{font-weight:700;margin-top:.4rem}.hob-dl dd{margin:0 0 .3rem}.hob-doc-box{display:inline-block;width:.8em;height:.8em;border:1px solid #5b6670;margin-right:.4em}.hob-doc-list{list-style:none;padding-left:0}.hob-doc-list li{margin:.35rem 0}.hob-pill{font-size:.75rem;border:1px solid #ddd5c8;border-radius:999px;padding:0 .4rem}.hob-doc-phase{border-left:3px solid #ddd5c8;padding-left:.8rem;margin:.8rem 0}';
  const wrapDoc = (def, d) => `<!doctype html><html><head><meta charset="utf-8"><title>${esc(d.title)} · ${esc(d.role)}</title><style>${DOC_CSS}</style></head><body>${docHtml(def, d, null)}</body></html>`;

  function mount(el, opts) {
    const E = opts.engine || engine();
    if (!E) throw new Error('Load engine.js before player.js');
    const def = opts.definition;
    const related = opts.related || null;
    const connected = !!(related && related.profile);
    const entry = opts.entry === 'toolkit' ? 'toolkit' : 'day';
    const links = opts.links || {};
    const uid = `hob${++seq}`;
    const AI = T.aiPrompt || null;
    const st = { a: E.normalize(def, {}), view: 'intro', readOnly: false, submitted: false, busy: null, confirm: null, openTask: null, openStage: null, openPhase: null,
      changeRole: false, qSugg: null, msSugg: null, trays: new Set(), showArchived: false, confirmSave: false, missing: null, filter: '', copied: null };
    const save = { inflight: null, dirty: false, attempt: 0, timer: null, debounce: null, status: 'idle' };
    let destroyed = false;
    el.classList.add('hob');
    el.innerHTML = '<p class="hob-muted" role="status">Loading…</p>';
    const exitHref = opts.next && opts.next.actions && opts.next.actions[0] ? opts.next.actions[0].href : null;
    const sr = '<p class="hob-sr" role="status" aria-live="polite" data-announce></p>';
    const P = () => E.activePlan(st.a);
    const stageDef = id => byId(def.stages, id);
    const ORDER = [...E.STAGES, 'readiness', 'playbook'];

    // ------------------------------------------------------------ saving
    function setSave(status) {
      save.status = status;
      el.querySelectorAll('[data-save]').forEach(box => {
        box.className = `hob-save hob-save-${status}`;
        box.innerHTML = esc({ idle: '', saving: 'Saving…', saved: 'All changes saved.', error: 'Your last change didn’t save. ', readonly: 'Preview: changes aren’t saved.' }[status]) + (status === 'error' ? '<button type="button" class="hob-link" data-act="retry">Retry now</button>' : '');
      });
    }
    function changed({ wait = 0 } = {}) {
      if (st.readOnly) { setSave('readonly'); return; }
      const p = P(); if (p) p.updated_at = new Date().toISOString();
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
    function focusTitle() { const h = el.querySelector('.hob-title'); if (h) h.focus({ preventScroll: true }); if (el.scrollIntoView) el.scrollIntoView({ block: 'start', behavior: reduced() ? 'auto' : 'smooth' }); }
    function focusK(k) { const n = el.querySelector(`[data-k="${CSS.escape(k)}"]`); if (n) n.focus(); }
    function rerender() {
      const ae = document.activeElement;
      const k = ae && el.contains(ae) && ae.getAttribute('data-k');
      let caret = null; try { if (k && typeof ae.selectionStart === 'number') caret = [ae.selectionStart, ae.selectionEnd]; } catch { /* not a text field */ }
      const y = root.scrollY; render(); if (root.scrollTo && typeof y === 'number') root.scrollTo(0, y);
      if (k) { const n = el.querySelector(`[data-k="${CSS.escape(k)}"]`); if (n) { n.focus({ preventScroll: true }); if (caret) { try { n.setSelectionRange(caret[0], caret[1]); } catch { /* not a text field */ } } } }
    }
    function enter(view) {
      const p = P(); if (!p || st.readOnly) return;
      let touched = false;
      if (view === 'select' && !p.pipeline.seeded) { E.seedRubric(def, p, related); E.seedPipeline(def, p); touched = true; }
      if (view === 'equip' && !p.onboarding.seeded) { E.seedOnboarding(def, p, related); touched = true; }
      if (view === 'integrate' && !p.integration.seeded) { E.seedIntegration(def, p); touched = true; }
      if ((E.STAGES.includes(view) || view === 'readiness') && !p.visited.includes(view)) { p.visited.push(view); touched = true; }
      if (touched) changed();
    }
    function go(view, { focus = true } = {}) {
      st.view = view; if (view !== 'done' && view !== 'home') st.a.view = view;
      st.confirm = null; st.qSugg = null; st.msSugg = null; st.confirmSave = false; st.missing = null; st.changeRole = false; st.openTask = null; st.openStage = null;
      enter(view); changed({ wait: 400 }); render(); if (focus) focusTitle();
    }
    const nextOf = (view, dir) => { const p = P(); let i = ORDER.indexOf(view) + dir; while (i >= 0 && i < ORDER.length && p && p.skipped.includes(ORDER[i])) i += dir; return ORDER[i] || null; };

    // ------------------------------------------------------------ small builders
    const B = (scope, id, field, extra) => `data-b="${esc(`${scope}|${id || ''}|${field || ''}`)}" data-k="${esc(`${scope}|${id || ''}|${field || ''}${extra ? `|${extra}` : ''}`)}"`;
    const fid = k => `${uid}-${String(k).replace(/[^a-z0-9_-]/gi, '-')}`;
    function input(label, scope, id, field, value, { area = false, rows = 3, placeholder = '', type = 'text', help = '' } = {}) {
      const f = fid(`${scope}-${id}-${field}`);
      return `<div class="hob-field"><label for="${f}">${esc(label)}</label>${help ? `<span class="hob-help">${esc(help)}</span>` : ''}${area ? `<textarea id="${f}" rows="${rows}" ${B(scope, id, field)} placeholder="${esc(placeholder)}">${esc(value || '')}</textarea>` : `<input id="${f}" type="${type}" ${B(scope, id, field)} value="${esc(value == null ? '' : value)}" placeholder="${esc(placeholder)}"${type === 'number' ? ' min="0" max="730" inputmode="numeric"' : ''}>`}</div>`;
    }
    function select(label, scope, id, field, value, options, { blank = '' } = {}) {
      const f = fid(`${scope}-${id}-${field}`);
      return `<div class="hob-field"><label for="${f}">${esc(label)}</label><select id="${f}" ${B(scope, id, field)}>${blank !== null ? `<option value="">${esc(blank || 'Choose…')}</option>` : ''}${options.map(o => `<option value="${esc(o.id)}"${o.id === value ? ' selected' : ''}>${esc(o.label)}</option>`).join('')}</select></div>`;
    }
    const pill = (t, cls) => `<span class="hob-pill${cls ? ` ${cls}` : ''}">${esc(t)}</span>`;
    const srcTag = src => (src && SOURCE[src.kind] ? `<span class="hob-src-tag">From your ${esc(SOURCE[src.kind])}</span>` : '');
    const aiBtn = key => (AI && def.ai_prompts && def.ai_prompts[key] ? AI.button(key) : '');
    const busyBtn = (act, label, busyLabel, cls, attrs) => `<button type="button" class="hob-btn hob-btn-sm ${cls || 'hob-btn-secondary'}" data-act="${act}" data-k="${act}" ${attrs || ''}${st.busy === act ? ' disabled' : ''}>${icon('spark')} ${esc(st.busy === act ? busyLabel : label)}</button>`;
    const confirmBox = (text, yesAct, yesLabel, attrs) => `<div class="hob-confirm" role="alert"><p>${esc(text)}</p><div class="hob-row"><button type="button" class="hob-btn hob-btn-sm hob-btn-danger" data-act="${yesAct}" data-k="${yesAct}-yes" ${attrs || ''}>${esc(yesLabel)}</button><button type="button" class="hob-btn hob-btn-sm hob-btn-secondary" data-act="cancel" data-k="cancel">Cancel</button></div></div>`;
    const ring = (pct, done, label) => `<span class="hob-ring${done ? ' is-done' : ''}" style="--p:${pct || 0}" aria-hidden="true">${done ? icon('check') : `<span>${pct || 0}%</span>`}</span><span class="hob-sr">${esc(label)}</span>`;
    const pctLabel = v => (v == null ? 'Set aside' : `${v}%`);

    // ------------------------------------------------------------ frame
    function flowNav() {
      const p = P(); const S = E.stageStatus(def, p);
      const r = E.readiness(def, p, related);
      const studio = s => def.studios[s];
      const item = id => {
        if (id === 'readiness') return `<li><button type="button" data-act="goto" data-view="readiness" data-k="nav-readiness"${st.view === 'readiness' ? ' aria-current="step"' : ''}><span class="hob-flow-dot ${r.gaps.length ? 'is-attention' : 'is-ready'}" aria-hidden="true">${r.gaps.length || icon('check')}</span><span class="hob-flow-l">Readiness</span><span class="hob-sr"> (${esc(r.label)})</span></button></li>`;
        if (id === 'playbook') return `<li><button type="button" data-act="goto" data-view="playbook" data-k="nav-playbook"${st.view === 'playbook' ? ' aria-current="step"' : ''}><span class="hob-flow-dot${p.published ? ' is-ready' : ''}" aria-hidden="true">${p.published ? icon('check') : icon('pen')}</span><span class="hob-flow-l">Playbook</span>${p.published ? '<span class="hob-sr"> (saved)</span>' : ''}</button></li>`;
        const s = S[id]; const d = stageDef(id);
        return `<li class="${s.skipped ? 'is-skipped' : ''}"><button type="button" data-act="goto" data-view="${id}" data-k="nav-${id}"${st.view === id ? ' aria-current="step"' : ''}>${ring(s.pct, s.complete, s.skipped ? 'set aside' : s.complete ? 'complete' : `${s.pct}% complete`)}<span class="hob-flow-l">${esc(d.label)}</span>${s.skipped ? '<span class="hob-flow-skip">Set aside</span>' : ''}</button></li>`;
      };
      return `<nav class="hob-flow" aria-label="Hiring and onboarding stages"><div class="hob-flow-studios" aria-hidden="true"><span style="grid-column:span 3">${esc(studio('hiring').label)}</span><span style="grid-column:span 2">${esc(studio('onboarding').label)}</span><span style="grid-column:span 2">Results</span></div><ol>${ORDER.map(item).join('')}</ol></nav>`;
    }
    function planBar() {
      const p = P(); const live = st.a.plans.filter(x => !x.archived);
      return `<div class="hob-planbar"><span class="hob-planbar-t">${icon('pen')} <strong>${esc(p.profile.title || 'New role')}</strong>${p.profile.function ? ` <span class="hob-muted">· ${esc(p.profile.function.name)}</span>` : ''}</span>${entry === 'toolkit' || live.length > 1 || st.submitted ? '<button type="button" class="hob-link" data-act="home" data-k="home">All roles</button>' : ''}</div>`;
    }
    function kicker() {
      const sd = stageDef(st.view);
      const studio = sd ? def.studios[sd.studio].label : st.view === 'readiness' ? def.studios.onboarding.label : 'Playbook';
      return entry === 'toolkit' ? `Toolkit · ${def.title} · ${studio}` : `${def.curriculum.label} · ${studio}`;
    }
    function frame(body) {
      el.innerHTML = `<div class="hob-shell"><p class="hob-kicker">${esc(kicker())}</p>${planBar()}${flowNav()}${body}<p class="hob-save" data-save role="status" aria-live="polite"></p>${sr}</div>`;
      setSave(st.readOnly ? 'readonly' : save.status === 'saved' ? 'saved' : 'idle');
    }
    function stageHead(id) {
      const s = stageDef(id);
      return `<p class="hob-kicker">Stage ${s.n} of 5 · ${esc(s.deliverable)}</p><h2 class="hob-title" tabindex="-1">${esc(s.title)}</h2><p class="hob-opening">${esc(s.opening)}</p><p class="hob-lead">${esc(s.lead)}</p>`;
    }
    function skippedNote(id) {
      const p = P(); if (!p.skipped.includes(id)) return '';
      return `<div class="hob-note hob-skipnote"><p>You set this stage aside for now. It’s here whenever you want it, and it’s left out of your playbook until you include it.</p><button type="button" class="hob-btn hob-btn-sm hob-btn-secondary" data-act="unskip" data-id="${id}" data-k="unskip">Include this stage</button></div>`;
    }
    function stageNav(id) {
      const p = P(); const prev = nextOf(id, -1); const nxt = nextOf(id, 1);
      const S = E.STAGES.includes(id) ? E.stageStatus(def, p)[id] : null;
      const lbl = v => (v === 'readiness' ? 'Readiness check' : v === 'playbook' ? 'Your playbook' : stageDef(v).label);
      return `${S && !S.skipped && S.missing.length ? `<p class="hob-help hob-step-missing">${esc(S.missing.join(' '))} You can come back to this.</p>` : ''}<div class="hob-actions"><button type="button" class="hob-btn hob-btn-secondary" data-act="goto" data-view="${prev || 'intro'}" data-k="prev">Previous</button>
<button type="button" class="hob-btn hob-btn-ghost" data-act="exit" data-k="exit">Save and exit</button>${S && !S.skipped ? `<button type="button" class="hob-link" data-act="skip" data-id="${id}" data-k="skip">Set this stage aside</button>` : ''}<span class="hob-spacer"></span>
${nxt ? `<button type="button" class="hob-btn hob-btn-primary" data-act="goto" data-view="${nxt}" data-k="next">Next: ${esc(lbl(nxt))}</button>` : ''}</div>`;
    }

    // ------------------------------------------------------------ Toolkit dashboard
    function roleCard(p) {
      const g = E.planProgress(def, p, related);
      const eng = byId(def.engagements, p.profile.engagement);
      const meter = (lbl, v) => `<div class="hob-meter"><span>${esc(lbl)}</span><span class="hob-meter-bar" aria-hidden="true"><span style="width:${v || 0}%"></span></span><span class="hob-meter-v">${esc(pctLabel(v))}</span></div>`;
      const cf = st.confirm === `archive:${p.id}`;
      return `<li class="hob-card${p.archived ? ' is-archived' : ''}" data-plan="${esc(p.id)}"><div class="hob-card-head"><h3>${esc(p.profile.title || 'New role')}</h3>${p.published ? pill('Playbook saved') : pill('Draft', 'hob-pill-soft')}${p.id === st.a.day13 ? pill('Day 13', 'hob-pill-gold') : ''}</div>
<p class="hob-muted hob-small">${esc([p.profile.function && p.profile.function.name, eng && eng.label].filter(Boolean).join(' · ') || 'Function and engagement not set yet')}</p>
${meter('Hiring', g.hiring)}${meter('Onboarding', g.onboarding)}${meter('Integration', g.integration)}
<p class="hob-small"><strong>Readiness:</strong> ${esc(g.readiness)} <span class="hob-muted">· Updated ${esc(date(p.updated_at))}</span></p>
${cf ? confirmBox(`Archive ${p.profile.title || 'this role'}? It leaves your dashboard and your Business Profile. You can restore it anytime.`, 'archive-yes', 'Archive', `data-id="${esc(p.id)}"`) : ''}
<div class="hob-row">${p.archived ? `<button type="button" class="hob-btn hob-btn-sm hob-btn-secondary" data-act="restore" data-id="${esc(p.id)}">Restore</button>` : `<button type="button" class="hob-btn hob-btn-sm hob-btn-primary" data-act="studio" data-studio="hiring" data-id="${esc(p.id)}" data-k="hs-${esc(p.id)}">Open Hiring Studio</button><button type="button" class="hob-btn hob-btn-sm hob-btn-primary" data-act="studio" data-studio="onboarding" data-id="${esc(p.id)}" data-k="os-${esc(p.id)}">Open Onboarding Studio</button>`}</div>
${p.archived ? '' : `<div class="hob-row hob-card-more"><button type="button" class="hob-link" data-act="open-plan" data-id="${esc(p.id)}">Edit</button><button type="button" class="hob-link" data-act="dup-plan" data-id="${esc(p.id)}">Duplicate role</button><button type="button" class="hob-link" data-act="dup-tpl" data-id="${esc(p.id)}"${p.onboarding.tasks.length ? '' : ' disabled'}>Duplicate onboarding template</button><button type="button" class="hob-link" data-act="view-playbook" data-id="${esc(p.id)}">View or export playbook</button><button type="button" class="hob-link" data-act="archive" data-id="${esc(p.id)}">Archive</button></div>`}</li>`;
    }
    function renderHome() {
      const plans = st.a.plans.filter(p => !p.archived); const arch = st.a.plans.filter(p => p.archived);
      el.innerHTML = `<div class="hob-shell hob-home"><p class="hob-kicker">${esc(entry === 'toolkit' ? 'Toolkit' : def.curriculum.label)} · ${esc(def.title)}</p><h2 class="hob-title" tabindex="-1">Your roles</h2>
<p class="hob-lead">A hiring and onboarding plan for every role you’re building. Open the Hiring Studio to define a role and how you’ll choose the right person, or the Onboarding Studio to equip someone already in it.</p>
<div class="hob-row"><button type="button" class="hob-btn hob-btn-primary hob-btn-lg" data-act="new-plan" data-k="new-plan"${st.a.plans.length >= def.limits.plans ? ' disabled' : ''}>${icon('plus')} Create New Role</button>${entry === 'day' ? '<button type="button" class="hob-btn hob-btn-secondary" data-act="day13" data-k="back-day">Back to Day 13</button>' : ''}</div>
${plans.length ? `<ul class="hob-cards">${plans.map(roleCard).join('')}</ul>` : '<p class="hob-empty">No roles yet. Create your first one to get started.</p>'}
${st.a.templates.length ? `<section class="hob-templates"><h3>Onboarding templates</h3><ul>${st.a.templates.map(t => `<li><strong>${esc(t.name)}</strong> <span class="hob-muted">· ${plural(t.tasks.length, 'task')} · ${esc(date(t.at))}</span>${st.confirm === `tpl:${t.id}` ? confirmBox(`Delete the template ${t.name}? Plans that used it keep their tasks.`, 'tpl-del-yes', 'Delete', `data-id="${esc(t.id)}"`) : ` <button type="button" class="hob-link" data-act="tpl-del" data-id="${esc(t.id)}">Delete</button>`}</li>`).join('')}</ul></section>` : ''}
${arch.length ? `<details class="hob-archived"${st.showArchived ? ' open' : ''} data-archived><summary>Archived roles (${arch.length})</summary><ul class="hob-cards">${arch.map(roleCard).join('')}</ul></details>` : ''}
<p class="hob-save" data-save role="status" aria-live="polite"></p>${sr}</div>`;
      setSave(st.readOnly ? 'readonly' : 'idle');
    }

    // ------------------------------------------------------------ intro: the people pipeline and today's intent
    function pipelineVisual() {
      const p = P(); const S = E.stageStatus(def, p);
      return `<ol class="hob-people">${def.stages.map(s => { const x = S[s.id]; return `<li class="${x.skipped ? 'is-skipped' : ''}${x.complete ? ' is-done' : ''}"><button type="button" data-act="goto" data-view="${s.id}" data-k="pp-${s.id}">${ring(x.pct, x.complete, x.skipped ? 'set aside' : x.complete ? 'complete' : `${x.pct}% complete`)}<strong>${esc(s.label)}</strong><span>${esc(s.deliverable)}</span>${x.skipped ? '<em>Set aside</em>' : ''}</button></li>`; }).join('')}</ol>`;
    }
    function renderIntro() {
      const p = P();
      const started = p.visited.length > 0;
      el.innerHTML = `<div class="hob-shell hob-intro"><p class="hob-kicker">${esc(entry === 'toolkit' ? `Toolkit · ${def.title}` : `${def.curriculum.label} · ${def.curriculum.title}`)}</p>
<h2 class="hob-title" tabindex="-1">${esc(def.intro.heading)}</h2><p class="hob-lead">${esc(def.intro.body)}</p>
${pipelineVisual()}
<fieldset class="hob-intents"><legend><h3>${esc(def.intro.question)}</h3></legend><p class="hob-help">${esc(def.intro.help)}</p><div class="hob-intent-grid">${def.intents.map(i => `<label class="hob-intent"><input type="radio" name="${uid}-intent" ${B('intent', p.id, 'intent', i.id)} value="${esc(i.id)}"${p.intent === i.id ? ' checked' : ''}><span><strong>${esc(i.label)}</strong><span>${esc(i.text)}</span></span></label>`).join('')}</div></fieldset>
${p.intent && p.skipped.length ? `<p class="hob-note">We’ll focus on ${esc(E.listJoin(def.stages.filter(s => !p.skipped.includes(s.id)).map(s => s.label)))}. ${esc(E.listJoin(def.stages.filter(s => p.skipped.includes(s.id)).map(s => s.label)))} ${p.skipped.length === 1 ? 'is' : 'are'} set aside, and you can open ${p.skipped.length === 1 ? 'it' : 'them'} anytime.</p>` : ''}
<p class="hob-note">${esc(def.intro.solo_note)}</p>
<p class="hob-muted hob-small">About ${esc(def.curriculum.minutes)} minutes. Everything saves as you go, so you can stop and come back.</p>
<div class="hob-row"><button type="button" class="hob-btn hob-btn-primary" data-act="start" data-k="start"${p.intent ? '' : ' disabled aria-describedby="' + uid + '-need"'}>${started ? 'Continue where you left off' : 'Start building'}</button>${p.published ? '<button type="button" class="hob-btn hob-btn-secondary" data-act="goto" data-view="playbook" data-k="viewdoc">View my playbook</button>' : ''}${st.a.plans.length > 1 || st.submitted ? '<button type="button" class="hob-btn hob-btn-ghost" data-act="home" data-k="home">All my roles</button>' : ''}</div>
${p.intent ? '' : `<p class="hob-help" id="${uid}-need">Choose what you’re building to begin.</p>`}
<p class="hob-save" data-save role="status" aria-live="polite"></p>${sr}</div>`;
      setSave(st.readOnly ? 'readonly' : 'idle');
    }

    // ------------------------------------------------------------ role picker (Identify, or Define when Identify is set aside)
    function rolePicker() {
      const p = P();
      if (p.role.source && !st.changeRole) {
        const lbl = { existing: 'Existing role', future: 'Future role', new: 'New role' }[p.role.source];
        return `<div class="hob-chosen"><span>${pill(lbl)} <strong>${esc(p.profile.title || 'Untitled role')}</strong>${p.role.role_id && connected ? ' <span class="hob-src-tag">Linked to your Role Architect</span>' : ''}</span><button type="button" class="hob-link" data-act="change-role" data-k="change-role">Choose a different role</button></div>`;
      }
      const C = E.roleChoices(def, st.a, related);
      const card = (c, kind) => `<li><button type="button" class="hob-choice" data-act="role-pick" data-key="${esc(c.key)}" data-k="rp-${esc(c.key)}"><strong>${esc(c.title)}</strong><span class="hob-muted">${esc([kind, c.who, c.function].filter(Boolean).join(' · '))}</span></button></li>`;
      const cf = st.confirm && st.confirm.startsWith('role:') ? st.confirm.slice(5) : null;
      return `<section class="hob-picker" aria-labelledby="${uid}-rp"><h3 id="${uid}-rp">Which role are you planning?</h3><p class="hob-help">Pick a role you already have, one you’ve planned, or start a new one.${connected ? ' Choosing a role brings in what your Business Profile already holds for it.' : ''}</p>
${cf ? confirmBox('Replace this role’s profile with the one you picked? Your capacity answers stay.', 'role-pick-yes', 'Replace the profile', `data-key="${esc(cf)}"`) : ''}
${C.existing.length ? `<h4>Existing roles</h4><ul class="hob-choices">${C.existing.map(c => card(c, 'Existing')).join('')}</ul>` : ''}
${C.future.length ? `<h4>Future roles</h4><ul class="hob-choices">${C.future.map(c => card(c, `Planned in your ${c.source}`)).join('')}</ul>` : ''}
${C.functions.length ? `<h4>Work you plan to hand over</h4><ul class="hob-choices">${C.functions.map(c => `<li><button type="button" class="hob-choice" data-act="role-pick" data-key="${esc(c.key)}" data-k="rp-${esc(c.key)}"><strong>A new ${esc(c.title)} role</strong><span class="hob-muted">${esc(c.text || '')}</span></button></li>`).join('')}</ul>` : ''}
<ul class="hob-choices"><li><button type="button" class="hob-choice hob-choice-new" data-act="role-pick" data-key="new" data-k="rp-new">${icon('plus')} <strong>Create a new role</strong><span class="hob-muted">Start from a blank profile</span></button></li></ul>
${st.changeRole ? '<button type="button" class="hob-link" data-act="change-role-cancel">Keep the current role</button>' : ''}</section>`;
    }

    // ------------------------------------------------------------ Stage 1 · Identify
    function capacityPicture() {
      if (!connected) return '';
      const m = E.capacityMap(def, st.a, related);
      const group = (label, xs, empty, pickable) => `<div class="hob-pic-g"><h4>${esc(label)} <span class="hob-count">${xs.length}</span></h4>${xs.length ? `<ul>${xs.map(x => `<li><strong>${esc(x.title)}</strong>${x.who ? ` <span class="hob-muted">· ${esc(x.who)}</span>` : ''}${x.text ? `<br><span class="hob-small">${esc(x.text)}</span>` : ''}<br><span class="hob-src-tag">${esc(x.source)}</span>${pickable && x.key && x.key !== 'new' ? ` <button type="button" class="hob-link" data-act="role-pick" data-key="${esc(x.key)}">Plan this role</button>` : ''}</li>`).join('')}</ul>` : `<p class="hob-muted hob-small">${esc(empty)}</p>`}</div>`;
      return `<details class="hob-picture"${P().role.source ? '' : ' open'}><summary>Your capacity picture <span class="hob-muted">· from your Business Profile</span></summary><div class="hob-pic-grid">
${group('Existing roles', m.existing, 'No roles in your Role Architect yet.', true)}${group('Future roles', m.future, 'No future roles planned yet.', true)}
${group('Unassigned responsibilities', m.unassigned, 'Every function has an owner.', true)}${group('Delegation opportunities', m.delegation, 'Nothing flagged for handover.', true)}${group('Capacity gaps', m.gaps, 'No people or capacity gaps flagged.', false)}</div></details>`;
    }
    function renderIdentify() {
      const p = P(); const c = p.capacity; const recs = c.recs;
      const order = recs ? recs.items.map(i => i.id).concat(def.decisions.map(d => d.id).filter(id => !recs.items.some(i => i.id === id))) : def.decisions.map(d => d.id);
      frame(`<section class="hob-step">${stageHead('identify')}${skippedNote('identify')}
${rolePicker()}${capacityPicture()}
<fieldset class="hob-field hob-checks"><legend>What’s driving this need? <span class="hob-help">Choose all that apply.</span></legend><div class="hob-chips">${def.drivers.map(d => `<label class="hob-chip"><input type="checkbox" ${B('capd', p.id, 'drivers', d.id)} value="${esc(d.id)}"${c.drivers.includes(d.id) ? ' checked' : ''}><span>${esc(d.label)}</span></label>`).join('')}</div></fieldset>
${c.drivers.includes('other') ? input('Describe the other driver', 'cap', p.id, 'other', c.other) : ''}
<div class="hob-grid">${def.capacity_questions.map(q => input(q.label, 'cap', p.id, q.id, c[q.id], { area: true, rows: 3, placeholder: q.placeholder })).join('')}</div>
<section class="hob-decide" aria-labelledby="${uid}-dec"><h3 id="${uid}-dec">How will you close this gap?</h3><p class="hob-help">Hiring is one option of six. Compare them, then choose. You decide.</p>
<div class="hob-row">${busyBtn('recs', recs ? 'Refresh my recommendations' : 'Compare my options', 'Comparing…')}</div>
${recs && recs.summary ? `<p class="hob-src">${esc(recs.summary)}</p>` : ''}
<div class="hob-decisions" role="radiogroup" aria-labelledby="${uid}-dec">${order.map(id => { const d = byId(def.decisions, id); const r = recs && recs.items.find(i => i.id === id); return `<label class="hob-decision${c.decision === id ? ' is-on' : ''}"><input type="radio" name="${uid}-dec" ${B('capdec', p.id, 'decision', id)} value="${esc(id)}"${c.decision === id ? ' checked' : ''}><span><strong>${esc(d.label)}</strong>${r && r.recommended ? ` ${pill('Recommended', 'hob-pill-gold')}` : ''}<span>${esc(d.text)}</span>${r ? `<span class="hob-why">${esc(r.why)}</span>` : ''}</span></label>`; }).join('')}</div>
${c.decision && c.decision !== 'hire' && c.decision !== 'outsource' ? `<p class="hob-note">You chose to ${esc(byId(def.decisions, c.decision).label.toLowerCase())}. You can still define the role and plan onboarding if you’ll need it later, or set those stages aside.</p>` : ''}
${input('Notes on your decision', 'cap', p.id, 'notes', c.notes, { area: true, rows: 2 })}</section>
${stageNav('identify')}</section>`);
    }

    // ------------------------------------------------------------ Stage 2 · Define
    function listEditor(field, label, help, sug) {
      const p = P(); const items = p.profile[field]; const S = sug[field] || [];
      const open = st.trays.has(field);
      return `<fieldset class="hob-list" data-list="${field}"><legend>${esc(label)}</legend>${help ? `<p class="hob-help">${esc(help)}</p>` : ''}
${items.length ? `<ul>${items.map(i => `<li><label class="hob-sr" for="${fid(`li-${i.id}`)}">${esc(label)}</label><input id="${fid(`li-${i.id}`)}" type="text" ${B('li', field, i.id)} value="${esc(i.text)}">${srcTag(i.src)}${ib('li-rm', 'trash', `Remove “${i.text}”`, `data-f="${field}" data-id="${esc(i.id)}"`)}</li>`).join('')}</ul>` : ''}
<div class="hob-inline-add"><label class="hob-sr" for="${fid(`new-${field}`)}">Add to ${esc(label)}</label><input id="${fid(`new-${field}`)}" type="text" data-new="${field}" data-k="new-${field}" placeholder="Add your own"><button type="button" class="hob-btn hob-btn-sm hob-btn-secondary" data-act="li-add" data-f="${field}" data-k="add-${field}">${icon('plus')} Add</button></div>
${S.length ? `<div class="hob-tray"><button type="button" class="hob-link" data-act="tray" data-f="${field}" aria-expanded="${open}" data-k="tray-${field}">${open ? 'Hide suggestions' : `${plural(S.length, 'suggestion')} from your Business Profile`}</button>${open ? `<ul>${S.map(s => `<li><span>${esc(s.text)} <span class="hob-src-tag">${esc(SOURCE[s.kind] || '')}</span></span><span class="hob-tray-btns"><button type="button" class="hob-btn hob-btn-sm hob-btn-secondary" data-act="sg-add" data-key="${esc(s.key)}">Add</button><button type="button" class="hob-link" data-act="sg-x" data-key="${esc(s.key)}">Dismiss</button></span></li>`).join('')}</ul>${S.length > 1 ? `<button type="button" class="hob-link" data-act="sg-all" data-f="${field}">Add all</button>` : ''}` : ''}</div>` : ''}</fieldset>`;
    }
    function changesBanner() {
      const ch = E.sourceChanges(def, P(), related); if (!ch.length) return '';
      return `<section class="hob-changes" aria-labelledby="${uid}-chg"><h3 id="${uid}-chg">Updates from your Business Profile</h3><p class="hob-help">Something you brought in has changed at its source. Nothing here changes until you choose.</p><ul>${ch.map(c => `<li>${c.kind === 'changed' ? `<span><strong>Updated:</strong> “${esc(c.text)}”<br><span class="hob-muted">You have: “${esc(c.old)}”</span></span><span class="hob-tray-btns"><button type="button" class="hob-btn hob-btn-sm hob-btn-secondary" data-act="chg-use" data-key="${esc(c.key)}">Use the update</button><button type="button" class="hob-link" data-act="chg-keep" data-key="${esc(c.key)}">Keep mine</button></span>` : `<span><strong>No longer in your profile:</strong> “${esc(c.text)}”</span><span class="hob-tray-btns"><button type="button" class="hob-btn hob-btn-sm hob-btn-secondary" data-act="chg-use" data-key="${esc(c.key)}">Remove it here</button><button type="button" class="hob-link" data-act="chg-keep" data-key="${esc(c.key)}">Keep it</button></span>`}</li>`).join('')}</ul></section>`;
    }
    function jdSection() {
      const p = P(); const j = p.jd;
      const stale = j && j.sig !== E.jdSig(p);
      return `<section class="hob-jd" aria-labelledby="${uid}-jd"><p class="hob-kicker">Job Description Generator</p><h3 id="${uid}-jd" tabindex="-1" data-jd-title>Job description</h3><p class="hob-help">${esc(def.jd_note)}</p>
${j ? `${stale ? `<p class="hob-warn">Your profile has changed since this was written. ${st.confirm === 'jd' ? '' : '<button type="button" class="hob-link" data-act="jd-regen">Write it again from the profile</button>'}</p>` : ''}${st.confirm === 'jd' ? confirmBox('Write the job description again from your profile? Your edits to it will be replaced.', 'jd-yes', 'Replace it') : ''}
<div class="hob-jd-edit">${def.jd_sections.map(s => input(s.label, 'jd', p.id, s.id, j.sections[s.id], { area: true, rows: ['responsibilities', 'outcomes', 'required'].includes(s.id) ? 5 : 3 })).join('')}</div>
<div class="hob-row"><button type="button" class="hob-btn hob-btn-sm hob-btn-secondary" data-act="jd-copy" data-k="jd-copy">${icon('copy')} ${st.copied === 'jd' ? 'Copied' : 'Copy'}</button><button type="button" class="hob-btn hob-btn-sm hob-btn-secondary" data-act="jd-word" data-k="jd-word">Download Word</button>${busyBtn('jd', 'Write it again', 'Writing…', 'hob-btn-ghost', 'data-again="1"')}${aiBtn('jd')}</div>`
    : `<div class="hob-row">${busyBtn('jd', 'Write my job description', 'Writing…', 'hob-btn-primary', p.profile.title ? '' : 'disabled')}${aiBtn('jd')}</div>${p.profile.title ? '' : '<p class="hob-help">Give the role a title first.</p>'}`}</section>`;
    }
    function renderDefine() {
      const p = P(); const f = p.profile; const F = def.profile_fields; const sug = E.suggestions(def, p, related);
      const fns = E.functions(related).map(x => ({ id: x.id, label: x.name }));
      if (f.function && !fns.some(x => x.id === f.function.id)) fns.push({ id: f.function.id, label: f.function.name });
      frame(`<section class="hob-step">${stageHead('define')}${skippedNote('define')}
${rolePicker()}${changesBanner()}
<article class="hob-profile" aria-labelledby="${uid}-pf"><p class="hob-kicker">Role Success Profile</p><h3 id="${uid}-pf">${esc(f.title || 'Your role')}</h3>
<div class="hob-grid">${input(F.title, 'pf', p.id, 'title', f.title, { placeholder: 'e.g. Operations Coordinator' })}${select(F.function, 'pf', p.id, 'function', f.function && f.function.id, fns)}
<div class="hob-span2">${input(F.purpose, 'pf', p.id, 'purpose', f.purpose, { area: true, rows: 2, placeholder: 'Why this role exists, in one or two sentences' })}</div>
<div class="hob-span2">${input(F.problem, 'pf', p.id, 'problem', f.problem, { area: true, rows: 2, placeholder: 'What isn’t working today that this person will fix' })}</div></div>
${listEditor('responsibilities', F.responsibilities, 'What this person owns, not every task they’ll do.', sug)}
${listEditor('outcomes', F.outcomes, 'How you’ll know they’re succeeding.', sug)}
<div class="hob-grid">${listEditor('skills_required', F.skills_required, 'Only what’s truly needed on day one.', sug)}${listEditor('skills_preferred', F.skills_preferred, 'Helpful, but someone can learn it.', sug)}</div>
${listEditor('authority', F.authority, 'What this person can decide without you.', sug)}
${listEditor('tech', F.tech, '', sug)}
${listEditor('standards', 'Standards and values this role upholds', '', sug)}
<div class="hob-grid">${input(F.reports_to, 'pf', p.id, 'reports_to', f.reports_to)}${input(F.direct_reports, 'pf', p.id, 'direct_reports', f.direct_reports, { placeholder: 'None, or the roles that report to this one' })}</div>
<fieldset class="hob-field"><legend>${esc(F.engagement)}</legend><div class="hob-seg">${def.engagements.map(x => `<label><input type="radio" name="${uid}-eng" ${B('pfr', p.id, 'engagement', x.id)} value="${esc(x.id)}"${f.engagement === x.id ? ' checked' : ''}><span>${esc(x.label)}</span></label>`).join('')}</div><p class="hob-note hob-small">${esc(def.engagement_note)}</p></fieldset>
<div class="hob-grid hob-grid3">${select(F.arrangement, 'pf', p.id, 'arrangement', f.arrangement, def.arrangements)}${select(F.commitment, 'pf', p.id, 'commitment', f.commitment, def.commitments)}${input('Location', 'pf', p.id, 'location', f.location, { placeholder: 'Optional' })}</div></article>
${jdSection()}
${stageNav('define')}</section>`);
    }

    // ------------------------------------------------------------ Stage 3 · Select
    function stagePanel(s) {
      const K = byId(def.pipeline_kinds, s.kind);
      const p = P();
      const qs = s.kind === 'interview' ? p.rubric.questions : [];
      return `<div class="hob-panel" data-panel aria-labelledby="${uid}-ps"><div class="hob-panel-head"><h4 id="${uid}-ps" tabindex="-1" data-panel-title>${esc(s.name)}</h4>${ib('ps-close', 'x', 'Close stage settings', `data-id="${esc(s.id)}" data-k="ps-close"`)}</div>
<div class="hob-grid">${input('Stage name', 'ps', s.id, 'name', s.name)}${input('Owner', 'ps', s.id, 'owner', s.owner, { placeholder: 'Who runs this stage' })}</div>
<fieldset class="hob-field"><legend>${esc(K.question)}</legend>${K.picks.length ? `<div class="hob-chips">${K.picks.map(x => `<label class="hob-chip"><input type="checkbox" ${B('psp', s.id, 'picks', x)} value="${esc(x)}"${s.picks.includes(x) ? ' checked' : ''}><span>${esc(x)}</span></label>`).join('')}</div>` : ''}
${input(K.picks.length ? 'Details' : 'Your answer', 'ps', s.id, 'answer', s.answer, { area: true, rows: 3 })}</fieldset>
${qs.length ? `<p class="hob-help">Your interview questions come from the Candidate Evaluation Builder below (${plural(qs.length, 'question')}).</p>` : ''}
${input('Instructions', 'ps', s.id, 'instructions', s.instructions, { area: true, rows: 2 })}${input('Complete when', 'ps', s.id, 'requirements', s.requirements, { area: true, rows: 2 })}
${st.confirm === `ps:${s.id}` ? confirmBox(`Remove the ${s.name} stage?`, 'ps-rm-yes', 'Remove', `data-id="${esc(s.id)}"`) : `<button type="button" class="hob-btn hob-btn-sm hob-btn-danger" data-act="ps-rm" data-id="${esc(s.id)}">${icon('trash')} Remove this stage</button>`}</div>`;
    }
    function renderSelect() {
      const p = P(); const xs = p.pipeline.stages; const R = p.rubric;
      const open = xs.find(s => s.id === st.openStage);
      const cs = E.criterionSuggestions(def, p, related);
      const trayOpen = st.trays.has('crit');
      frame(`<section class="hob-step">${stageHead('select')}${skippedNote('select')}
<section aria-labelledby="${uid}-pipe"><p class="hob-kicker">Hiring Pipeline Builder</p><h3 id="${uid}-pipe">The stages every candidate moves through</h3><p class="hob-help">Drag stages to reorder them, or use the arrows. Select a stage to set its owner, instructions and what it needs.</p>
<ol class="hob-pipe" data-pipe>${xs.map((s, i) => `<li class="hob-pstage${st.openStage === s.id ? ' is-open' : ''}" draggable="true" data-drag-stage="${esc(s.id)}"><span class="hob-grip" aria-hidden="true">${icon('grip')}</span><button type="button" class="hob-pstage-open" data-act="ps-open" data-id="${esc(s.id)}" data-k="ps-${esc(s.id)}" aria-expanded="${st.openStage === s.id}"><span class="hob-pstage-n">${i + 1}</span><strong>${esc(s.name)}</strong><span class="hob-muted hob-small">${esc(s.owner || 'No owner yet')}</span></button><span class="hob-pstage-btns">${ib('ps-up', 'left', `Move ${s.name} earlier`, `data-id="${esc(s.id)}" data-k="psu-${esc(s.id)}"${i === 0 ? ' disabled' : ''}`)}${ib('ps-down', 'right', `Move ${s.name} later`, `data-id="${esc(s.id)}" data-k="psd-${esc(s.id)}"${i === xs.length - 1 ? ' disabled' : ''}`)}</span></li>`).join('')}</ol>
<div class="hob-inline-add"><label for="${uid}-newstage">Add a stage</label><select id="${uid}-newstage" data-newstage data-k="newstage">${def.pipeline_kinds.map(k => `<option value="${esc(k.id)}">${esc(k.label)}</option>`).join('')}</select><button type="button" class="hob-btn hob-btn-sm hob-btn-secondary" data-act="ps-add" data-k="ps-add"${xs.length >= def.limits.stages ? ' disabled' : ''}>${icon('plus')} Add stage</button></div>
${open ? stagePanel(open) : ''}</section>
<section class="hob-rubric" aria-labelledby="${uid}-rb"><p class="hob-kicker">Candidate Evaluation Builder</p><h3 id="${uid}-rb">How you’ll evaluate every candidate</h3><p class="hob-help">Score each criterion from 1 to 5. Suggested criteria come from the role’s responsibilities, outcomes, decision authority, standards and values.</p>
<details class="hob-scale"><summary>Scoring scale: ${esc(R.scale.map(s => `${s.n} ${s.label}`).join(' · '))}</summary><div class="hob-scale-grid">${R.scale.map(s => `<div><span class="hob-scale-n">${s.n}</span>${input('Label', 'rs', s.n, 'label', s.label)}${input('What it means', 'rs', s.n, 'text', s.text)}</div>`).join('')}</div></details>
<ol class="hob-criteria">${R.criteria.map(c => { const qs = R.questions.filter(q => q.criterion === c.id); return `<li class="hob-crit"><div class="hob-grid">${input('Criterion', 'rc', c.id, 'name', c.name)}${input('What good looks like', 'rc', c.id, 'description', c.description)}</div>${srcTag(c.src)}
<ul class="hob-qs">${qs.map(q => `<li><label class="hob-sr" for="${fid(`rq-${q.id}`)}">Interview question</label><input id="${fid(`rq-${q.id}`)}" type="text" ${B('rq', q.id, 'text')} value="${esc(q.text)}">${ib('rq-rm', 'trash', 'Remove this question', `data-id="${esc(q.id)}"`)}${E.flagQuestion(q.text) ? `<p class="hob-warn">${esc(def.question_note)}</p>` : ''}</li>`).join('')}</ul>
<div class="hob-row"><button type="button" class="hob-link" data-act="rq-add" data-id="${esc(c.id)}" data-k="rqa-${esc(c.id)}">Add a question</button>${st.confirm === `rc:${c.id}` ? confirmBox(`Remove ${c.name} and its questions?`, 'rc-rm-yes', 'Remove', `data-id="${esc(c.id)}"`) : `<button type="button" class="hob-link" data-act="rc-rm" data-id="${esc(c.id)}">Remove criterion</button>`}</div></li>`; }).join('')}</ol>
${R.questions.filter(q => !q.criterion).length ? `<h4>Other questions</h4><ul class="hob-qs">${R.questions.filter(q => !q.criterion).map(q => `<li><input type="text" aria-label="Interview question" ${B('rq', q.id, 'text')} value="${esc(q.text)}">${ib('rq-rm', 'trash', 'Remove this question', `data-id="${esc(q.id)}"`)}${E.flagQuestion(q.text) ? `<p class="hob-warn">${esc(def.question_note)}</p>` : ''}</li>`).join('')}</ul>` : ''}
<div class="hob-inline-add"><label class="hob-sr" for="${uid}-newcrit">New criterion</label><input id="${uid}-newcrit" type="text" data-new="crit" data-k="new-crit" placeholder="Add your own criterion"><button type="button" class="hob-btn hob-btn-sm hob-btn-secondary" data-act="rc-add" data-k="rc-add"${R.criteria.length >= def.limits.criteria ? ' disabled' : ''}>${icon('plus')} Add</button></div>
${cs.length ? `<div class="hob-tray"><button type="button" class="hob-link" data-act="tray" data-f="crit" aria-expanded="${trayOpen}">${trayOpen ? 'Hide suggestions' : `${plural(cs.length, 'suggested criterion', 'suggested criteria')}`}</button>${trayOpen ? `<ul>${cs.map(s => `<li><span><strong>${esc(s.name)}</strong>${s.description ? `<br><span class="hob-small hob-muted">${esc(s.description)}</span>` : ''}</span><span class="hob-tray-btns"><button type="button" class="hob-btn hob-btn-sm hob-btn-secondary" data-act="crit-add" data-key="${esc(s.key)}">Add</button><button type="button" class="hob-link" data-act="crit-x" data-key="${esc(s.key)}">Dismiss</button></span></li>`).join('')}</ul>` : ''}</div>` : ''}
<p class="hob-note hob-small">${esc(def.question_note)}</p>
<div class="hob-row">${busyBtn('questions', 'Suggest interview questions', 'Suggesting…', 'hob-btn-secondary', R.criteria.length ? '' : 'disabled')}${aiBtn('questions')}</div>
${st.qSugg ? `<div class="hob-sugg" role="region" aria-label="Suggested questions" tabindex="-1" data-qsugg>${st.qSugg.length ? `<ul>${st.qSugg.map((q, i) => `<li><span>${esc(q.text)} <span class="hob-muted hob-small">· ${esc((R.criteria.find(c => c.id === q.criterion) || { name: '' }).name)}</span></span><span class="hob-tray-btns"><button type="button" class="hob-btn hob-btn-sm hob-btn-secondary" data-act="q-add" data-i="${i}">Add</button></span></li>`).join('')}</ul><div class="hob-row"><button type="button" class="hob-btn hob-btn-sm hob-btn-secondary" data-act="q-all">Add all</button><button type="button" class="hob-link" data-act="q-close">Dismiss</button></div>` : '<p class="hob-muted">Every criterion already has its suggested question.</p><button type="button" class="hob-link" data-act="q-close">Close</button>'}</div>` : ''}
<p class="hob-help">This is your process, not an applicant tracking system. You don’t need to enter any candidate’s information.</p></section>
${stageNav('select')}</section>`);
    }

    // ------------------------------------------------------------ Stage 4 · Equip
    function taskEditor(t) {
      const cats = def.categories.map(c => ({ id: c.id, label: c.label }));
      const i = P().onboarding.tasks.filter(x => x.category === t.category).findIndex(x => x.id === t.id);
      const n = P().onboarding.tasks.filter(x => x.category === t.category).length;
      return `<div class="hob-panel" data-panel aria-labelledby="${uid}-tk"><div class="hob-panel-head"><h4 id="${uid}-tk" tabindex="-1" data-panel-title>${esc(t.name || 'Onboarding task')}</h4>${ib('tk-close', 'x', 'Close task', `data-id="${esc(t.id)}" data-k="tk-close"`)}</div>
${srcTag(t.src)}
<div class="hob-grid">${input('Task', 'tk', t.id, 'name', t.name)}${select('Category', 'tk', t.id, 'category', t.category, cats, { blank: null })}
<div class="hob-span2">${input('Description', 'tk', t.id, 'description', t.description, { area: true, rows: 2 })}</div>
${input('Owner', 'tk', t.id, 'owner', t.owner, { placeholder: 'Who makes sure it happens' })}${input('Role', 'tk', t.id, 'role', t.role)}
${select('When', 'tk', t.id, 'timing', t.timing, def.timings, { blank: null })}${t.timing === 'custom' ? input('Describe the timing', 'tk', t.id, 'custom', t.custom) : input('Due date (optional)', 'tk', t.id, 'due', t.due, { type: 'date' })}
${select('Status', 'tk', t.id, 'status', t.status, def.statuses, { blank: null })}${input('Resource link (optional)', 'tk', t.id, 'link', t.link, { type: 'url', placeholder: 'https://' })}
<div class="hob-span2">${input('Notes', 'tk', t.id, 'notes', t.notes, { area: true, rows: 2 })}</div></div>
${E.sensitive(`${t.notes} ${t.description} ${t.name}`) || /\[removed\]/.test(`${t.notes} ${t.description} ${t.name}`) ? `<p class="hob-warn" role="alert">We removed what looked like a password or identity number. ${esc(def.privacy_note)}</p>` : ''}
<label class="hob-check"><input type="checkbox" ${B('tkr', t.id, 'required')}${t.required ? ' checked' : ''}> Required</label>
<div class="hob-row">${ib('tk-up', 'up', 'Move up', `data-id="${esc(t.id)}" data-k="tku-${esc(t.id)}"${i <= 0 ? ' disabled' : ''}`)}${ib('tk-down', 'down', 'Move down', `data-id="${esc(t.id)}" data-k="tkd-${esc(t.id)}"${i >= n - 1 ? ' disabled' : ''}`)}<button type="button" class="hob-btn hob-btn-sm hob-btn-secondary" data-act="tk-dup" data-id="${esc(t.id)}">${icon('copy')} Duplicate</button>
${st.confirm === `tk:${t.id}` ? confirmBox(`Delete “${t.name}”?`, 'tk-rm-yes', 'Delete', `data-id="${esc(t.id)}"`) : `<button type="button" class="hob-btn hob-btn-sm hob-btn-danger" data-act="tk-rm" data-id="${esc(t.id)}">${icon('trash')} Delete</button>`}</div></div>`;
    }
    function renderEquip() {
      const p = P(); const tasks = p.onboarding.tasks; const S = E.onboardingSuggestions(def, p, related);
      const K = E.knowledge(def, p, related);
      const open = tasks.find(t => t.id === st.openTask);
      const show = t => !st.filter || t.timing === st.filter;
      frame(`<section class="hob-step">${stageHead('equip')}${skippedNote('equip')}
${P().role.source ? '' : rolePicker()}
<p class="hob-privacy">${esc(def.privacy_note)}</p>
<div class="hob-filter" role="group" aria-label="Show tasks by timing"><button type="button" data-act="filter" data-v="" aria-pressed="${!st.filter}">All (${tasks.length})</button>${def.timings.map(t => `<button type="button" data-act="filter" data-v="${t.id}" aria-pressed="${st.filter === t.id}">${esc(t.label)} (${tasks.filter(x => x.timing === t.id).length})</button>`).join('')}</div>
<div class="hob-board" role="list">${def.categories.map(c => { const xs = tasks.filter(t => t.category === c.id); const ss = S.filter(s => s.category === c.id); const tr = st.trays.has(`cat:${c.id}`); return `<section class="hob-col" data-cat="${c.id}" role="listitem" aria-labelledby="${uid}-c-${c.id}"><h3 id="${uid}-c-${c.id}">${esc(c.label)} <span class="hob-count">${xs.length}</span></h3>${c.source && connected ? `<p class="hob-src-inline">From your ${esc(c.source)}</p>` : ''}
<ul class="hob-tasks">${xs.filter(show).map(t => `<li class="hob-task${st.openTask === t.id ? ' is-open' : ''}${t.status === 'done' ? ' is-done' : ''}" draggable="true" data-drag-task="${esc(t.id)}" data-task-id="${esc(t.id)}"><button type="button" class="hob-task-open" data-act="tk-open" data-id="${esc(t.id)}" data-k="tk-${esc(t.id)}" aria-expanded="${st.openTask === t.id}"><strong>${esc(t.name)}</strong><span class="hob-task-meta">${pill(t.timing === 'custom' ? t.custom || 'Custom' : byId(def.timings, t.timing).label, 'hob-pill-soft')}${t.required ? '' : pill('Optional', 'hob-pill-soft')}${t.status !== 'not_started' ? pill(byId(def.statuses, t.status).label) : ''}</span><span class="hob-muted hob-small">${esc(t.owner || 'No owner yet')}</span></button>
<label class="hob-sr" for="${fid(`mv-${t.id}`)}">Move ${esc(t.name)} to</label><select class="hob-move" id="${fid(`mv-${t.id}`)}" data-move="${esc(t.id)}" data-k="mv-${esc(t.id)}"><option value="">Move to…</option>${def.categories.filter(x => x.id !== c.id).map(x => `<option value="${x.id}">${esc(x.label)}</option>`).join('')}</select></li>`).join('')}</ul>
<button type="button" class="hob-btn hob-btn-sm hob-btn-ghost" data-act="tk-add" data-cat="${c.id}" data-k="tka-${c.id}">${icon('plus')} Add task</button>
${ss.length ? `<div class="hob-tray"><button type="button" class="hob-link" data-act="tray" data-f="cat:${c.id}" aria-expanded="${tr}">${tr ? 'Hide suggestions' : plural(ss.length, 'suggestion')}</button>${tr ? `<ul>${ss.map(s => `<li><span>${esc(s.name)}${s.src && SOURCE[s.src.kind] ? ` <span class="hob-src-tag">${esc(SOURCE[s.src.kind])}</span>` : ''}</span><span class="hob-tray-btns"><button type="button" class="hob-btn hob-btn-sm hob-btn-secondary" data-act="ob-add" data-key="${esc(s.key)}">Add</button><button type="button" class="hob-link" data-act="ob-x" data-key="${esc(s.key)}">Dismiss</button></span></li>`).join('')}</ul>` : ''}</div>` : ''}</section>`; }).join('')}</div>
${open ? taskEditor(open) : ''}
<section class="hob-knowledge" aria-labelledby="${uid}-kn"><p class="hob-kicker">Knowledge and Resource Assignments</p><h3 id="${uid}-kn">What this person needs to learn and use</h3>
${K.length ? `<div class="hob-table-wrap" role="region" aria-label="Knowledge and resources" tabindex="0"><table class="hob-table"><thead><tr><th scope="col">Resource</th><th scope="col">Type</th><th scope="col">In onboarding</th></tr></thead><tbody>${K.map(k => `<tr><th scope="row">${esc(k.label)}</th><td>${esc(k.type)}</td><td>${k.assigned ? `<span class="hob-ok">${icon('check')} Assigned</span>` : `<button type="button" class="hob-btn hob-btn-sm hob-btn-secondary" data-act="ob-add" data-key="${esc(k.key)}">Assign</button>`}</td></tr>`).join('')}</tbody></table></div>` : `<p class="hob-muted">${connected ? 'Add responsibilities and technology to the Role Success Profile, and the processes, SOPs and tools this role needs appear here.' : 'In Smooth Operators, the processes, SOPs and technology from your Business Profile appear here.'}</p>`}</section>
<section class="hob-tpl" aria-labelledby="${uid}-tp"><h3 id="${uid}-tp">Templates</h3><p class="hob-help">Save this checklist to reuse for the next person in a similar role.</p>
<div class="hob-inline-add"><label for="${uid}-tplname">Template name</label><input id="${uid}-tplname" type="text" data-tplname data-k="tplname" placeholder="${esc(`${p.profile.title || 'Role'} onboarding`)}"><button type="button" class="hob-btn hob-btn-sm hob-btn-secondary" data-act="tpl-save" data-k="tpl-save"${tasks.length ? '' : ' disabled'}>Save as template</button></div>
${st.a.templates.length ? `<div class="hob-inline-add"><label for="${uid}-tplpick">Add tasks from a template</label><select id="${uid}-tplpick" data-tplpick data-k="tplpick">${st.a.templates.map(t => `<option value="${esc(t.id)}">${esc(t.name)} (${plural(t.tasks.length, 'task')})</option>`).join('')}</select><button type="button" class="hob-btn hob-btn-sm hob-btn-secondary" data-act="tpl-apply" data-k="tpl-apply">Apply</button></div>` : ''}
<div class="hob-row">${aiBtn('onboarding')}</div></section>
${stageNav('equip')}</section>`);
    }

    // ------------------------------------------------------------ Stage 5 · Integrate
    function renderIntegrate() {
      const p = P(); const ph = p.integration.phases;
      const sel = ph.find(x => x.id === st.openPhase) || ph[0] || null;
      const ms = E.milestoneSuggestions(def, p, related).filter(s => sel && s.phase_id === sel.id);
      const tr = st.trays.has('ms');
      frame(`<section class="hob-step">${stageHead('integrate')}${skippedNote('integrate')}
<div class="hob-presets"><span class="hob-help">Start from:</span>${def.phase_presets.map(x => `<button type="button" class="hob-btn hob-btn-sm hob-btn-secondary" data-act="preset" data-id="${x.id}">${esc(x.label)} <span class="hob-muted">· ${esc(x.text)}</span></button>`).join('')}</div>
${st.confirm && st.confirm.startsWith('preset:') ? confirmBox('Replace your phases with this starting point? Your current phases and milestones will be replaced.', 'preset-yes', 'Replace my phases', `data-id="${esc(st.confirm.slice(7))}"`) : ''}
<ol class="hob-stairs" aria-label="Integration phases">${ph.map((x, i) => `<li style="--h:${Math.round(35 + 65 * ((i + 1) / ph.length))}%"><button type="button" data-act="ph-open" data-id="${esc(x.id)}" data-k="ph-${esc(x.id)}" aria-pressed="${sel && sel.id === x.id}"><span class="hob-stair-n">${i + 1}</span><strong>${esc(x.name)}</strong><span class="hob-small">${x.days ? `First ${x.days} days` : 'No duration yet'}</span><span class="hob-small hob-muted">${esc((byId(def.independence, x.independence) || { label: '' }).label.split(':')[0])} · ${plural(x.milestones.length, 'milestone')}</span></button></li>`).join('')}</ol>
${ph.length ? `<div class="hob-timeline" aria-hidden="true">${ph.map(x => `<span style="flex:${Math.max(1, (x.days || 1))}">${esc(x.name)}</span>`).join('')}</div>` : ''}
<div class="hob-row"><button type="button" class="hob-btn hob-btn-sm hob-btn-secondary" data-act="ph-add" data-k="ph-add"${ph.length >= def.limits.phases ? ' disabled' : ''}>${icon('plus')} Add a phase</button></div>
${sel ? `<div class="hob-panel" aria-labelledby="${uid}-ph"><div class="hob-panel-head"><h3 id="${uid}-ph" tabindex="-1" data-panel-title>${esc(sel.name)}</h3><span>${ib('ph-up', 'left', 'Move this phase earlier', `data-id="${esc(sel.id)}"${ph[0] === sel ? ' disabled' : ''}`)}${ib('ph-down', 'right', 'Move this phase later', `data-id="${esc(sel.id)}"${ph[ph.length - 1] === sel ? ' disabled' : ''}`)}</span></div>
${sel.focus.length ? `<p class="hob-help">Focus: ${esc(sel.focus.join(' · '))}</p>` : ''}
<div class="hob-grid">${input('Phase name', 'ph', sel.id, 'name', sel.name)}${input('Duration (days from the start date)', 'ph', sel.id, 'days', sel.days, { type: 'number' })}
<div class="hob-span2">${select('Expected level of independence', 'ph', sel.id, 'independence', sel.independence, def.independence, { blank: null })}</div>
${input('Learning objectives', 'ph', sel.id, 'objectives', sel.objectives, { area: true, rows: 4 })}${input('Deliverables', 'ph', sel.id, 'deliverables', sel.deliverables, { area: true, rows: 4 })}
${input('Success criteria', 'ph', sel.id, 'success', sel.success, { area: true, rows: 3, help: 'How you’ll know this phase is complete.' })}${input('Resources', 'ph', sel.id, 'resources', sel.resources, { area: true, rows: 3 })}
${input('Check-ins', 'ph', sel.id, 'checkins', sel.checkins, { placeholder: 'e.g. Weekly one-to-one' })}${input('Responsible manager', 'ph', sel.id, 'owner', sel.owner)}</div>
<h4>Milestones</h4>${sel.milestones.length ? `<ul class="hob-ms">${sel.milestones.map(m => `<li><label class="hob-sr" for="${fid(`ms-${m.id}`)}">Milestone</label><input id="${fid(`ms-${m.id}`)}" type="text" ${B('ms', sel.id, m.id)} value="${esc(m.text)}">${srcTag(m.src)}${ib('ms-rm', 'trash', 'Remove milestone', `data-ph="${esc(sel.id)}" data-id="${esc(m.id)}"`)}</li>`).join('')}</ul>` : '<p class="hob-muted hob-small">No milestones yet.</p>'}
<div class="hob-inline-add"><label class="hob-sr" for="${uid}-newms">New milestone</label><input id="${uid}-newms" type="text" data-new="ms" data-k="new-ms" placeholder="Add a milestone"><button type="button" class="hob-btn hob-btn-sm hob-btn-secondary" data-act="ms-add" data-id="${esc(sel.id)}" data-k="ms-add">${icon('plus')} Add</button></div>
${ms.length ? `<div class="hob-tray"><button type="button" class="hob-link" data-act="tray" data-f="ms" aria-expanded="${tr}">${tr ? 'Hide suggestions' : `${plural(ms.length, 'suggested milestone')} from your role profile`}</button>${tr ? `<ul>${ms.map(s => `<li><span>${esc(s.text)}</span><span class="hob-tray-btns"><button type="button" class="hob-btn hob-btn-sm hob-btn-secondary" data-act="msg-add" data-key="${esc(s.key)}">Approve</button><button type="button" class="hob-link" data-act="msg-x" data-key="${esc(s.key)}">Dismiss</button></span></li>`).join('')}</ul>` : ''}</div>` : ''}
<div class="hob-row">${busyBtn('milestones', 'Suggest milestones', 'Suggesting…')}</div>
${st.msSugg ? `<div class="hob-sugg" role="region" aria-label="Suggested milestones" tabindex="-1" data-mssugg>${st.msSugg.length ? `<ul>${st.msSugg.map((m, i) => `<li><span>${esc(m.text)} <span class="hob-muted hob-small">· ${esc((ph.find(x => x.id === m.phase) || { name: '' }).name)}</span></span><span class="hob-tray-btns"><button type="button" class="hob-btn hob-btn-sm hob-btn-secondary" data-act="msx-add" data-i="${i}">Approve</button></span></li>`).join('')}</ul><div class="hob-row"><button type="button" class="hob-btn hob-btn-sm hob-btn-secondary" data-act="msx-all">Approve all</button><button type="button" class="hob-link" data-act="msx-close">Dismiss</button></div>` : '<p class="hob-muted">No new milestones to suggest.</p><button type="button" class="hob-link" data-act="msx-close">Close</button>'}</div>` : ''}
${st.confirm === `ph:${sel.id}` ? confirmBox(`Remove the ${sel.name} phase and its milestones?`, 'ph-rm-yes', 'Remove', `data-id="${esc(sel.id)}"`) : `<button type="button" class="hob-btn hob-btn-sm hob-btn-danger" data-act="ph-rm" data-id="${esc(sel.id)}">${icon('trash')} Remove this phase</button>`}</div>` : '<p class="hob-muted">Choose a starting point or add a phase.</p>'}
${stageNav('integrate')}</section>`);
    }

    // ------------------------------------------------------------ Readiness
    function gapAction(x) {
      if (x.day && links[x.day]) return `<a class="hob-btn hob-btn-sm hob-btn-secondary" href="${esc(links[x.day])}">${icon('link')} Open ${esc(x.tool)}</a>`;
      if (x.stage) return `<button type="button" class="hob-btn hob-btn-sm hob-btn-secondary" data-act="goto" data-view="${x.stage}">Go to ${esc(stageDef(x.stage).label)}</button>${x.tool ? ` <span class="hob-muted hob-small">or update your ${esc(x.tool)} (Day ${x.day})</span>` : ''}`;
      if (x.tool) return `<span class="hob-muted hob-small">Update your ${esc(x.tool)} (Day ${x.day})</span>`;
      return '';
    }
    function renderReadiness() {
      const p = P(); const r = E.readiness(def, p, related);
      frame(`<section class="hob-step"><p class="hob-kicker">Onboarding Studio · Infrastructure Readiness Assessment</p><h2 class="hob-title" tabindex="-1">Is your business ready for this person?</h2>
<p class="hob-lead">If someone joined tomorrow, how much of what they need would exist outside your head? This check looks at what this role depends on. It refreshes each time you come back, and nothing here stops you from finishing today.</p>
<div class="hob-counts">${def.readiness_statuses.map(s => `<span class="hob-count-box ${STATUS_CLS[s.id]}"><strong>${r.counts[s.id]}</strong> ${esc(s.label)}</span>`).join('')}</div>
<ul class="hob-ready">${r.checks.map(x => `<li class="${STATUS_CLS[x.status]}"><div><strong>${esc(x.label)}</strong> ${pill(byId(def.readiness_statuses, x.status).label, `hob-pill-${x.status}`)}<p>${esc(x.text)}</p></div>${x.status !== 'ready' ? `<div class="hob-row">${gapAction(x)}</div>` : ''}</li>`).join('')}</ul>
${r.gaps.length ? '<p class="hob-note">Gaps you don’t close now are saved with your playbook as recommendations for your Week Two Systems Plan.</p>' : ''}
${stageNav('readiness')}</section>`);
    }

    // ------------------------------------------------------------ the playbook
    function nextHtml(nx) {
      const c = nx && nx.complete; if (!c) return '';
      const done = `<p class="hob-done-ok" role="status"><span aria-hidden="true">✓</span> ${esc(c.done_text || 'Done.')}</p>`;
      return `<section class="hob-next"><p>When you’re ready, finish the rest of today’s lesson, then mark the day complete.</p><div class="hob-row"><span data-complete-box>${c.completed ? done : `<button type="button" class="hob-btn hob-btn-primary" data-act="complete-day" data-k="cday">${esc(c.label)}</button>`}</span></div><p class="hob-error" data-complete-error role="alert" hidden></p></section>`;
    }
    async function completeDay(btn) {
      const c = opts.next && opts.next.complete; if (!c) return;
      const err = el.querySelector('[data-complete-error]');
      btn.disabled = true; btn.textContent = 'Saving…'; if (err) err.hidden = true;
      try { await settle(); await c.run(); c.completed = true; const box = el.querySelector('[data-complete-box]'); if (box) box.innerHTML = `<p class="hob-done-ok" role="status"><span aria-hidden="true">✓</span> ${esc(c.done_text || 'Done.')}</p>`; }
      catch (e) { btn.disabled = false; btn.textContent = c.label; if (err) { err.hidden = false; err.textContent = isReadOnlyError(e) ? 'Preview: days aren’t marked complete here.' : `${(e && e.message) || 'That didn’t save.'} Try again.`; } }
    }
    function renderPlaybook() {
      const p = P(); const d = E.docData(def, p, related); const v = E.validatePlan(def, p);
      const back = entry === 'toolkit' ? '<button type="button" class="hob-btn hob-btn-ghost" data-act="home" data-k="home2">Return to Toolkit</button>' : exitHref ? `<a class="hob-btn hob-btn-ghost" href="${esc(exitHref)}">Return to today’s curriculum</a>` : '';
      frame(`<section class="hob-step hob-docview"><p class="hob-kicker">Your deliverable</p><h2 class="hob-title" tabindex="-1">${esc(def.output_title)}</h2>
<p class="hob-lead">Everything you’ve built for ${esc(p.profile.title || 'this role')}, in one place.${p.skipped.length ? ' Stages you set aside are left out.' : ''}</p>
${st.missing && st.missing.length ? `<div class="hob-missing" role="alert" tabindex="-1" data-missing><p>Before you save, finish:</p><ul>${st.missing.map(m => `<li>${esc(m.label)} ${m.stage && stageDef(m.stage) ? `<button type="button" class="hob-link" data-act="goto" data-view="${esc(m.stage)}">Go to ${esc(stageDef(m.stage).label)}</button> <button type="button" class="hob-link" data-act="skip" data-id="${esc(m.stage)}">Set this stage aside</button>` : ''}</li>`).join('')}</ul></div>` : ''}
<div class="hob-doc-actions">${st.confirmSave ? `<div class="hob-confirm" role="alert"><p>Save this playbook to your Business Profile? It’s included in your Week Two Systems Plan and available to later days. Your Role Architect and other tools aren’t changed.</p><div class="hob-row"><button type="button" class="hob-btn hob-btn-primary" data-act="save-yes" data-k="save-yes">Yes, save my playbook</button><button type="button" class="hob-btn hob-btn-secondary" data-act="cancel" data-k="save-no">Cancel</button></div></div>`
    : `<button type="button" class="hob-btn hob-btn-primary" data-act="save-playbook" data-k="save-playbook"${st.busy === 'save' ? ' disabled' : ''}>${st.busy === 'save' ? 'Saving…' : p.published ? 'Save changes to my Business Profile' : 'Save my playbook'}</button>`}
<button type="button" class="hob-btn hob-btn-secondary" data-act="pdf" data-k="pdf">Download PDF</button><button type="button" class="hob-btn hob-btn-secondary" data-act="word" data-k="word">Download Word</button><button type="button" class="hob-btn hob-btn-secondary" data-act="print" data-k="print">Print</button>
<button type="button" class="hob-btn hob-btn-secondary" data-act="tpl-save" data-k="tpl-save2"${p.onboarding.tasks.length ? '' : ' disabled'}>Save as Template</button><button type="button" class="hob-btn hob-btn-ghost" data-act="goto" data-view="${p.skipped.includes('identify') ? 'define' : 'identify'}" data-k="edit">Edit</button>${back}</div>
${!v.complete && !st.missing ? `<p class="hob-help">Still to do before saving: ${esc(v.missing.map(m => m.label).join(' '))}</p>` : ''}
${st.flash ? `<p class="hob-ok" role="status">${esc(st.flash)}</p>` : ''}
<article class="hob-doc" aria-label="${esc(def.output_title)}">${docHtml(def, d, links)}</article>
${p.versions.length ? `<section class="hob-versions"><h3>Version history</h3><ul>${p.versions.slice().reverse().map((x, i) => `<li>${esc(date(x.at))} ${new Date(x.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}${x.note ? ` · ${esc(x.note)}` : ''}${i === 0 ? ` ${pill('Current')}` : ''}</li>`).join('')}</ul></section>` : ''}
${st.submitted && opts.next && p.id === st.a.day13 ? nextHtml(opts.next) : ''}</section>`);
    }
    async function savePlaybook() {
      const p = P();
      const v = E.validatePlan(def, p);
      if (!v.complete) { st.missing = v.missing; st.confirmSave = false; render(); const m = el.querySelector('[data-missing]'); if (m) m.focus(); return; }
      st.missing = null; st.confirmSave = false; st.busy = 'save'; render();
      const first = !p.published; const day13 = p.id === st.a.day13 && !st.submitted;
      const before = clone(st.a);
      st.a = E.saveVersion(def, st.a, p.id, first ? 'First version' : 'Updated');
      try {
        clearTimeout(save.debounce); save.dirty = false; await settle();
        await opts.adapter.submit(clone(E.normalize(def, st.a)));
        st.submitted = true; st.busy = null; setSave('saved');
        if (first && (day13 || entry === 'day')) { st.view = 'done'; render(); focusTitle(); return; }
        st.flash = 'Saved to your Business Profile.'; render(); announce('Saved to your Business Profile.'); st.flash = null;
      } catch (e) {
        st.busy = null;
        if (isReadOnlyError(e)) { st.readOnly = true; if (first) { st.view = 'done'; render(); } else render(); return; }
        st.a = E.normalize(def, before); st.missing = [{ label: (e && e.message) || 'That didn’t save. Try again.' }]; render();
      }
    }
    function renderDone() {
      const p = P();
      el.innerHTML = `<section class="hob-shell hob-done${reduced() ? '' : ' is-revealing'}"><div class="hob-done-mark" aria-hidden="true"><svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="24"/><path d="M15 27l7 7 15-16"/></svg></div>
<h2 class="hob-title" tabindex="-1">${esc(def.completion.title)}</h2>${def.completion.body.map(b => `<p class="hob-lead">${esc(b)}</p>`).join('')}
<ol class="hob-people hob-people-done">${def.stages.filter(s => !p.skipped.includes(s.id)).map(s => `<li class="is-done"><span>${ring(100, true, 'complete')}<strong>${esc(s.label)}</strong><span>${esc(s.deliverable)}</span></span></li>`).join('')}</ol>
<div class="hob-done-card"><p class="hob-kicker">Small doable action</p><p class="hob-done-t">${esc(def.completion.action)}</p><p class="hob-small">You’ve done it for ${esc(p.profile.title || 'this role')}.</p></div>
<p class="hob-small hob-muted">${esc(def.completion.toolkit)}</p>
<div class="hob-row">${exitHref ? `<a class="hob-btn hob-btn-primary" href="${esc(exitHref)}">Return to today’s curriculum</a>` : ''}<button type="button" class="hob-btn hob-btn-secondary" data-act="goto" data-view="playbook" data-k="viewdoc">View my playbook</button><button type="button" class="hob-btn hob-btn-ghost" data-act="home" data-k="home">All my roles</button></div>
${opts.next ? nextHtml(opts.next) : ''}<p class="hob-save" data-save role="status" aria-live="polite"></p>${sr}</section>`;
      setSave(st.readOnly ? 'readonly' : 'idle');
    }

    // ------------------------------------------------------------ downloads
    const fileName = (d, ext, kind) => `${`${d.business} ${d.role} ${kind || 'playbook'}`.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'hiring-onboarding-playbook'}.${ext}`;
    function downloadBlob(blob, name) {
      const u = URL.createObjectURL(blob); const l = document.createElement('a'); l.href = u; l.download = name; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000);
    }
    function printHtml(html) {
      const w = root.open('', '_blank');
      if (!w) { downloadBlob(new Blob([html], { type: 'text/html' }), 'hiring-onboarding-playbook.html'); return; }
      w.document.open(); w.document.write(html); w.document.close(); w.focus(); setTimeout(() => { try { w.print(); } catch { /* closed */ } }, 300);
    }
    const plainPdf = s => String(s || '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/→/g, '->').replace(/·/g, '-').replace(/[^\x09\x0a\x0d\x20-\x7e]/g, '');
    async function exportPdf(btn) {
      const p = P(); const d = E.docData(def, p, related);
      if (!opts.loadPdf) { printHtml(wrapDoc(def, d)); return; }
      btn.disabled = true; btn.textContent = 'Preparing…';
      try {
        const jsPDF = await opts.loadPdf();
        const doc = new jsPDF({ unit: 'pt', format: 'letter' });
        const Wd = doc.internal.pageSize.getWidth(), Hd = doc.internal.pageSize.getHeight(), Mg = 54;
        let y = Mg;
        const room = h => { if (y + h > Hd - Mg) { doc.addPage(); y = Mg; } };
        const text = (t, { size = 10.5, bold = false, color = [36, 50, 59], gap = 4, indent = 0 } = {}) => {
          doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size); doc.setTextColor(...color);
          for (const line of doc.splitTextToSize(plainPdf(t), Wd - Mg * 2 - indent)) { room(size * 1.35); doc.text(line, Mg + indent, y); y += size * 1.35; }
          y += gap;
        };
        const head = t => { room(44); y += 8; text(t, { size: 13, bold: true, color: [19, 41, 61], gap: 2 }); doc.setDrawColor(221, 213, 200); doc.line(Mg, y, Wd - Mg, y); y += 10; };
        const L = E.docText(def, p, related).split('\n');
        text(d.business, { size: 9, color: [91, 102, 112] });
        text(d.title, { size: 22, color: [19, 41, 61], gap: 2 });
        text(d.role, { size: 14, color: [19, 41, 61], gap: 2 });
        text(`Last updated ${date(d.updated_at || d.generated_at)}`, { size: 9, color: [91, 102, 112], gap: 8 });
        for (const l of L.slice(3)) {
          if (!l.trim()) continue;
          if (/^\d+\. [A-Z &]+$/.test(l.trim())) { const [n, ...rest] = l.trim().split(' '); const s = def.playbook.sections.find(x => x.label.toUpperCase() === rest.join(' ')); head(`${n} ${s ? s.label : rest.join(' ')}`); }
          else if (/^\s+/.test(l)) text(l.trim(), { indent: 14, size: 9.5, gap: 1 });
          else text(l, { gap: 2 });
        }
        doc.save(fileName(d, 'pdf'));
      } catch { printHtml(wrapDoc(def, d)); }
      btn.disabled = false; btn.textContent = 'Download PDF';
    }
    function exportWord() { const d = E.docData(def, P(), related); downloadBlob(new Blob(['\ufeff', wrapDoc(def, d)], { type: 'application/msword' }), fileName(d, 'doc')); }
    function exportJd() {
      const p = P(); const d = E.docData(def, p, related);
      const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(p.profile.title)}</title><style>${DOC_CSS}</style></head><body><p class="hob-kicker">${esc(d.business)}</p><h2>${esc(p.profile.title)}</h2>${d.jd.map(s => `<h3>${esc(s.label)}</h3><p>${lines(s.text)}</p>`).join('')}</body></html>`;
      downloadBlob(new Blob(['\ufeff', html], { type: 'application/msword' }), fileName(d, 'doc', 'job-description'));
    }
    async function copyText(t, key) {
      try { await root.navigator.clipboard.writeText(t); st.copied = key; announce('Copied.'); }
      catch { const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); st.copied = key; } catch { /* unavailable */ } ta.remove(); }
      rerender(); setTimeout(() => { if (!destroyed && st.copied === key) { st.copied = null; rerender(); } }, 2500);
    }

    // ------------------------------------------------------------ AI and suggestions
    async function assist(ask) {
      if (opts.adapter.assist && !st.readOnly) {
        try { await settle(); const r = await opts.adapter.assist(ask); if (r && r.suggestions && r.suggestions.length) return r; }
        catch (e) { if (isReadOnlyError(e)) st.readOnly = true; }
      }
      return E.assistLocal(def, st.a, ask, related);
    }
    async function runAssist(act, ask, apply) {
      st.busy = act; rerender();
      try { const r = await assist(ask); if (destroyed) return; apply((r.suggestions || [])[0] || null, r.source); }
      finally { st.busy = null; }
      rerender();
    }

    // ------------------------------------------------------------ input
    function setValue(n) {
      const [scope, id, field] = n.dataset.b.split('|');
      const p = P(); const v = n.type === 'checkbox' ? n.checked : n.value;
      if (scope === 'intent') { E.setIntent(def, p, n.value); return true; }
      if (scope === 'cap') { p.capacity[field] = v; return false; }
      if (scope === 'capd') { const d = n.value; p.capacity.drivers = n.checked ? [...new Set([...p.capacity.drivers, d])] : p.capacity.drivers.filter(x => x !== d); return d === 'other'; }
      if (scope === 'capdec') { p.capacity.decision = n.value; return true; }
      if (scope === 'pf') {
        if (field === 'function') { const f = E.functions(related).find(x => x.id === v); p.profile.function = f ? { id: f.id, name: f.name } : v && p.profile.function && p.profile.function.id === v ? p.profile.function : null; return true; }
        p.profile[field] = v; return field === 'arrangement' || field === 'commitment';
      }
      if (scope === 'pfr') { p.profile[field] = n.value; return true; }
      if (scope === 'li') { const i = p.profile[id].find(x => x.id === field); if (i) i.text = v; return false; }
      if (scope === 'jd') { if (p.jd) p.jd.sections[field] = v; return false; }
      if (scope === 'ps') { const s = p.pipeline.stages.find(x => x.id === id); if (s) s[field] = v; return false; }
      if (scope === 'psp') { const s = p.pipeline.stages.find(x => x.id === id); if (s) s.picks = n.checked ? [...new Set([...s.picks, n.value])] : s.picks.filter(x => x !== n.value); return false; }
      if (scope === 'rs') { const s = p.rubric.scale.find(x => String(x.n) === id); if (s) s[field] = v; return false; }
      if (scope === 'rc') { const c = p.rubric.criteria.find(x => x.id === id); if (c) c[field] = v; return false; }
      if (scope === 'rq') { const q = p.rubric.questions.find(x => x.id === id); if (q) q.text = v; return false; }
      if (scope === 'tk') { const t = p.onboarding.tasks.find(x => x.id === id); if (!t) return false; if (field === 'category') { E.moveTask(def, p, id, v); announce(`Moved to ${byId(def.categories, v).label}.`); return true; } t[field] = v; return field === 'timing' || field === 'status'; }
      if (scope === 'tkr') { const t = p.onboarding.tasks.find(x => x.id === id); if (t) t.required = n.checked; return true; }
      if (scope === 'ph') { const x = p.integration.phases.find(q => q.id === id); if (x) x[field] = field === 'days' ? (v === '' ? null : Math.max(0, Math.min(730, Math.round(Number(v) || 0)))) : v; return field === 'independence' || field === 'days'; }
      if (scope === 'ms') { const x = p.integration.phases.find(q => q.id === id); const m = x && x.milestones.find(q => q.id === field); if (m) m.text = v; return false; }
      return false;
    }
    const TEXTY = n => n.tagName === 'TEXTAREA' || (n.tagName === 'INPUT' && !['checkbox', 'radio', 'date', 'number'].includes(n.type));
    function onInput(e) { const n = e.target; if (!n.dataset || !n.dataset.b || !TEXTY(n)) return; setValue(n); changed({ wait: 700 }); }
    function onChange(e) {
      const n = e.target;
      if (n.dataset && n.dataset.move) { if (!n.value) return; E.moveTask(def, P(), n.dataset.move, n.value); changed(); rerender(); announce(`Moved to ${byId(def.categories, n.value).label}.`); return; }
      if (!n.dataset || !n.dataset.b) return;
      if (!TEXTY(n)) { const re = setValue(n); changed(); if (re) rerender(); }
      // Checks that show on leaving a field: the role title, personal-question and privacy warnings.
      else if (/^(pf\|[^|]*\|title$|rq\||tk\|[^|]*\|(name|notes|description)$)/.test(n.dataset.b)) setTimeout(() => { if (!destroyed) rerender(); }, 0); // after focus has moved on, so it's kept
    }
    function onToggle(e) { const d = e.target; if (d.hasAttribute && d.hasAttribute('data-archived')) st.showArchived = d.open; }
    function move(xs, id, dir) { const i = xs.findIndex(x => x.id === id); const j = i + dir; if (i < 0 || j < 0 || j >= xs.length) return false; [xs[i], xs[j]] = [xs[j], xs[i]]; return true; }
    const newVal = key => { const n = el.querySelector(`[data-new="${key}"]`); const v = n ? n.value.trim() : ''; return v; };
    function openPlan(id, view) { st.a.active = id; const p = P(); go(view || (p.visited.length ? st.a.view && ORDER.includes(st.a.view) ? st.a.view : 'identify' : 'intro')); }

    async function onClick(e) {
      const b = e.target.closest && e.target.closest('[data-act]');
      if (!b || !el.contains(b) || b.disabled) return;
      const act = b.dataset.act; const id = b.dataset.id; const p = P();
      switch (act) {
        case 'retry': flush(); return;
        case 'goto': go(b.dataset.view); return;
        case 'home': await settle(); st.view = 'home'; render(); focusTitle(); return;
        case 'start': go(p.visited.length && ORDER.includes(st.a.view) && !p.skipped.includes(st.a.view) ? st.a.view : E.STAGES.find(x => !p.skipped.includes(x)) || 'identify'); return;
        case 'day13': st.a.active = st.a.day13 || st.a.active; go('intro'); return;
        case 'exit': await settle(); if (exitHref && entry === 'day') { root.location.href = exitHref; return; } st.view = entry === 'toolkit' ? 'home' : 'intro'; render(); focusTitle(); announce('Saved. Come back anytime.'); return;
        case 'cancel': st.confirm = null; st.confirmSave = false; rerender(); return;
        case 'skip': if (!p.skipped.includes(id)) p.skipped.push(id); changed(); { const n = nextOf(id, 1); if (st.view === id && n) go(n); else rerender(); } announce('Set aside. You can include it again anytime.'); return;
        case 'unskip': p.skipped = p.skipped.filter(x => x !== id); enter(id); changed(); rerender(); announce('Included.'); return;
        // dashboard
        case 'new-plan': { const np = E.newPlan(def); st.a.plans.unshift(np); st.a.active = np.id; changed(); go('intro'); return; }
        case 'studio': st.a.active = id; { const q = P(); const S = def.studios[b.dataset.studio].stages.find(s => !q.skipped.includes(s)) || def.studios[b.dataset.studio].stages[0]; go(S); } return;
        case 'open-plan': openPlan(id, 'intro'); return;
        case 'view-playbook': st.a.active = id; go('playbook'); return;
        case 'dup-plan': st.a = E.duplicatePlan(def, st.a, id); changed(); rerender(); announce('Role duplicated.'); return;
        case 'dup-tpl': { const q = E.planOf(st.a, id); if (!q || st.a.templates.length >= def.limits.templates) return; st.a.templates.push(E.templateFromPlan(def, q)); changed(); rerender(); announce('Onboarding template saved.'); return; }
        case 'archive': st.confirm = `archive:${id}`; rerender(); focusK('archive-yes-yes'); return;
        case 'archive-yes': { const q = E.planOf(st.a, id); if (q) q.archived = true; if (st.a.active === id) st.a.active = (st.a.plans.find(x => !x.archived) || { id: null }).id || id; st.confirm = null; changed(); rerender(); announce('Archived.'); return; }
        case 'restore': { const q = E.planOf(st.a, id); if (q) q.archived = false; changed(); rerender(); announce('Restored.'); return; }
        case 'tpl-del': st.confirm = `tpl:${id}`; rerender(); return;
        case 'tpl-del-yes': st.a.templates = st.a.templates.filter(t => t.id !== id); st.confirm = null; changed(); rerender(); announce('Template deleted.'); return;
        // role
        case 'change-role': st.changeRole = true; rerender(); return;
        case 'change-role-cancel': st.changeRole = false; rerender(); return;
        case 'role-pick': {
          const has = p.profile.title || E.LIST_FIELDS.some(f => p.profile[f].length);
          if (has && p.role.key !== b.dataset.key) { st.confirm = `role:${b.dataset.key}`; st.changeRole = true; rerender(); focusK('role-pick-yes-yes'); return; }
          E.applyRole(def, p, related, b.dataset.key); st.changeRole = false; st.confirm = null; changed(); rerender(); announce(`${p.profile.title || 'New role'} chosen.`); return;
        }
        case 'role-pick-yes': E.applyRole(def, p, related, b.dataset.key); p.jd = null; st.changeRole = false; st.confirm = null; changed(); rerender(); announce('Profile replaced.'); return;
        // identify
        case 'recs': await runAssist('recs', { action: 'capacity', target_id: p.id }, s => { if (s && s.recs) { P().capacity.recs = s.recs; changed(); } }); return;
        // define
        case 'li-add': { const f = b.dataset.f; const v = newVal(f); if (!v || p.profile[f].length >= def.limits.items) return; p.profile[f].push({ id: E.newId('hi'), text: v, src: null }); changed(); rerender(); focusK(`new-${f}`); announce('Added.'); return; }
        case 'li-rm': p.profile[b.dataset.f] = p.profile[b.dataset.f].filter(i => i.id !== id); changed(); rerender(); announce('Removed.'); return;
        case 'tray': { const f = b.dataset.f; if (st.trays.has(f)) st.trays.delete(f); else st.trays.add(f); rerender(); return; }
        case 'sg-add': E.addSuggestion(def, p, related, b.dataset.key); changed(); rerender(); announce('Added.'); return;
        case 'sg-x': p.dismissed.push(b.dataset.key); changed(); rerender(); announce('Dismissed.'); return;
        case 'sg-all': for (const s of E.suggestions(def, p, related)[b.dataset.f] || []) E.addSuggestion(def, p, related, s.key); changed(); rerender(); announce('Added.'); return;
        case 'chg-use': E.applyChange(def, p, related, b.dataset.key, true); changed(); rerender(); announce('Updated.'); return;
        case 'chg-keep': E.applyChange(def, p, related, b.dataset.key, false); changed(); rerender(); announce('Kept yours.'); return;
        case 'jd': if (b.dataset.again && p.jd) { st.confirm = 'jd'; rerender(); focusK('jd-yes-yes'); return; }
          await runAssist('jd', { action: 'jd', target_id: p.id }, s => { if (s && s.jd) { P().jd = s.jd; changed(); } }); announce('Job description ready to edit.'); return;
        case 'jd-regen': st.confirm = 'jd'; rerender(); return;
        case 'jd-yes': st.confirm = null; await runAssist('jd', { action: 'jd', target_id: p.id }, s => { if (s && s.jd) { P().jd = s.jd; changed(); } }); announce('Job description replaced.'); return;
        case 'jd-copy': await copyText(E.jdText(def, p, related), 'jd'); return;
        case 'jd-word': exportJd(); return;
        // select
        case 'ps-open': st.openStage = st.openStage === id ? null : id; rerender(); if (st.openStage) { const h = el.querySelector('[data-panel-title]'); if (h) h.focus(); } return;
        case 'ps-close': st.openStage = null; rerender(); focusK(`ps-${id}`); return;
        case 'ps-up': case 'ps-down': if (move(p.pipeline.stages, id, act === 'ps-up' ? -1 : 1)) { changed(); rerender(); announce('Moved.'); } return;
        case 'ps-add': { const k = (el.querySelector('[data-newstage]') || {}).value || 'custom'; const s = E.pipelineStage(def, p, k); p.pipeline.stages.push(s); st.openStage = s.id; changed(); rerender(); announce(`${s.name} added.`); const h = el.querySelector('[data-panel-title]'); if (h) h.focus(); return; }
        case 'ps-rm': st.confirm = `ps:${id}`; rerender(); focusK('ps-rm-yes-yes'); return;
        case 'ps-rm-yes': p.pipeline.stages = p.pipeline.stages.filter(s => s.id !== id); st.openStage = null; st.confirm = null; changed(); rerender(); announce('Stage removed.'); return;
        case 'rc-add': { const v = newVal('crit'); if (!v) return; p.rubric.criteria.push({ id: E.newId('hc'), name: v, description: '', src: null }); changed(); rerender(); focusK('new-crit'); announce('Criterion added.'); return; }
        case 'rc-rm': st.confirm = `rc:${id}`; rerender(); return;
        case 'rc-rm-yes': p.rubric.criteria = p.rubric.criteria.filter(c => c.id !== id); p.rubric.questions = p.rubric.questions.filter(q => q.criterion !== id); st.confirm = null; changed(); rerender(); announce('Removed.'); return;
        case 'crit-add': E.addCriterion(def, p, related, b.dataset.key); changed(); rerender(); announce('Criterion added.'); return;
        case 'crit-x': p.dismissed.push(b.dataset.key); changed(); rerender(); return;
        case 'rq-add': { if (p.rubric.questions.length >= def.limits.questions) return; const q = { id: E.newId('hq'), text: '', criterion: id }; p.rubric.questions.push(q); rerender(); const n = el.querySelector(`[data-b="rq|${CSS.escape(q.id)}|text"]`); if (n) n.focus(); return; }
        case 'rq-rm': p.rubric.questions = p.rubric.questions.filter(q => q.id !== id); changed(); rerender(); announce('Removed.'); return;
        case 'questions': await runAssist('questions', { action: 'questions', target_id: p.id }, s => { st.qSugg = s && s.questions ? s.questions : []; }); { const n = el.querySelector('[data-qsugg]'); if (n) n.focus(); } return;
        case 'q-add': { const q = (st.qSugg || [])[Number(b.dataset.i)]; if (!q) return; p.rubric.questions.push({ id: E.newId('hq'), text: q.text, criterion: q.criterion }); st.qSugg.splice(Number(b.dataset.i), 1); changed(); rerender(); announce('Question added.'); return; }
        case 'q-all': for (const q of st.qSugg || []) if (p.rubric.questions.length < def.limits.questions) p.rubric.questions.push({ id: E.newId('hq'), text: q.text, criterion: q.criterion }); st.qSugg = null; changed(); rerender(); announce('Questions added.'); return;
        case 'q-close': st.qSugg = null; rerender(); return;
        // equip
        case 'filter': st.filter = b.dataset.v; rerender(); return;
        case 'tk-open': st.openTask = st.openTask === id ? null : id; rerender(); if (st.openTask) { const h = el.querySelector('[data-panel-title]'); if (h) h.focus(); } return;
        case 'tk-close': st.openTask = null; rerender(); focusK(`tk-${id}`); return;
        case 'tk-add': { if (p.onboarding.tasks.length >= def.limits.tasks) return; const t = E.normTask(def, { id: E.newId('ht'), category: b.dataset.cat, name: 'New task', role: p.profile.title, owner: p.profile.reports_to, timing: 'week1' }); p.onboarding.tasks.push(t); E.moveTask(def, p, t.id, t.category); st.openTask = t.id; st.filter = ''; changed(); rerender(); const n = el.querySelector(`[data-b="tk|${CSS.escape(t.id)}|name"]`); if (n) { n.focus(); n.select(); } return; }
        case 'tk-up': case 'tk-down': { const xs = p.onboarding.tasks; const inCat = xs.filter(t => t.category === (xs.find(x => x.id === id) || {}).category); const i = inCat.findIndex(t => t.id === id); const j = i + (act === 'tk-up' ? -1 : 1); if (j < 0 || j >= inCat.length) return; const a1 = xs.indexOf(inCat[i]); const a2 = xs.indexOf(inCat[j]); [xs[a1], xs[a2]] = [xs[a2], xs[a1]]; changed(); rerender(); announce('Moved.'); return; }
        case 'tk-dup': { const t = E.duplicateTask(def, p, id); if (t) { st.openTask = t.id; changed(); rerender(); announce('Duplicated.'); } return; }
        case 'tk-rm': st.confirm = `tk:${id}`; rerender(); focusK('tk-rm-yes-yes'); return;
        case 'tk-rm-yes': p.onboarding.tasks = p.onboarding.tasks.filter(t => t.id !== id); st.openTask = null; st.confirm = null; changed(); rerender(); announce('Deleted.'); return;
        case 'ob-add': E.addTaskSuggestion(def, p, related, b.dataset.key); changed(); rerender(); announce('Added to onboarding.'); return;
        case 'ob-x': p.dismissed.push(b.dataset.key); changed(); rerender(); return;
        case 'tpl-save': { if (st.a.templates.length >= def.limits.templates) { announce('You’ve reached the template limit. Delete one from All roles first.'); return; } const n = (el.querySelector('[data-tplname]') || {}).value || ''; st.a.templates.push(E.templateFromPlan(def, p, n.trim())); changed(); st.flash = st.view === 'playbook' ? 'Saved as a reusable onboarding template.' : null; rerender(); st.flash = null; announce('Saved as a template.'); return; }
        case 'tpl-apply': { const t = st.a.templates.find(x => x.id === (el.querySelector('[data-tplpick]') || {}).value); if (!t) return; const n = E.applyTemplate(def, p, t); changed(); rerender(); announce(`${plural(n, 'task')} added from ${t.name}.`); return; }
        // integrate
        case 'preset': if (p.integration.phases.length) { st.confirm = `preset:${id}`; rerender(); focusK('preset-yes-yes'); return; } // falls through
        case 'preset-yes': p.integration.phases = E.phasesFor(def, id).map(x => Object.assign(x, { owner: p.profile.reports_to || '' })); p.integration.seeded = true; st.openPhase = null; st.confirm = null; changed(); rerender(); announce('Phases replaced.'); return;
        case 'ph-open': st.openPhase = id; rerender(); return;
        case 'ph-add': { const x = E.normPhase(def, { id: E.newId('hf'), key: 'custom', name: `Phase ${p.integration.phases.length + 1}`, days: ((p.integration.phases[p.integration.phases.length - 1] || {}).days || 0) + 30, owner: p.profile.reports_to }); p.integration.phases.push(x); st.openPhase = x.id; changed(); rerender(); announce('Phase added.'); const h = el.querySelector('[data-panel-title]'); if (h) h.focus(); return; }
        case 'ph-up': case 'ph-down': if (move(p.integration.phases, id, act === 'ph-up' ? -1 : 1)) { changed(); rerender(); announce('Moved.'); } return;
        case 'ph-rm': st.confirm = `ph:${id}`; rerender(); focusK('ph-rm-yes-yes'); return;
        case 'ph-rm-yes': p.integration.phases = p.integration.phases.filter(x => x.id !== id); st.openPhase = null; st.confirm = null; changed(); rerender(); announce('Phase removed.'); return;
        case 'ms-add': { const v = newVal('ms'); const x = p.integration.phases.find(q => q.id === id); if (!v || !x || x.milestones.length >= def.limits.milestones) return; x.milestones.push({ id: E.newId('hm'), text: v, src: null }); changed(); rerender(); focusK('new-ms'); announce('Milestone added.'); return; }
        case 'ms-rm': { const x = p.integration.phases.find(q => q.id === b.dataset.ph); if (x) x.milestones = x.milestones.filter(m => m.id !== id); changed(); rerender(); announce('Removed.'); return; }
        case 'msg-add': E.addMilestone(def, p, related, b.dataset.key); changed(); rerender(); announce('Milestone approved.'); return;
        case 'msg-x': p.dismissed.push(b.dataset.key); changed(); rerender(); return;
        case 'milestones': await runAssist('milestones', { action: 'milestones', target_id: p.id }, s => { st.msSugg = s && s.milestones ? s.milestones.filter(m => !p.integration.phases.some(x => x.id === m.phase && x.milestones.some(q => q.text === m.text))) : []; }); { const n = el.querySelector('[data-mssugg]'); if (n) n.focus(); } return;
        case 'msx-add': { const m = (st.msSugg || [])[Number(b.dataset.i)]; const x = m && p.integration.phases.find(q => q.id === m.phase); if (!x) return; if (x.milestones.length < def.limits.milestones) x.milestones.push({ id: E.newId('hm'), text: m.text, src: null }); st.msSugg.splice(Number(b.dataset.i), 1); changed(); rerender(); announce('Milestone approved.'); return; }
        case 'msx-all': for (const m of st.msSugg || []) { const x = p.integration.phases.find(q => q.id === m.phase); if (x && x.milestones.length < def.limits.milestones) x.milestones.push({ id: E.newId('hm'), text: m.text, src: null }); } st.msSugg = null; changed(); rerender(); announce('Milestones approved.'); return;
        case 'msx-close': st.msSugg = null; rerender(); return;
        // playbook
        case 'save-playbook': { const v = E.validatePlan(def, p); if (!v.complete) { st.missing = v.missing; render(); const m = el.querySelector('[data-missing]'); if (m) m.focus(); return; } st.confirmSave = true; rerender(); focusK('save-yes'); return; }
        case 'save-yes': await savePlaybook(); return;
        case 'pdf': await exportPdf(b); return;
        case 'word': exportWord(); return;
        case 'print': printHtml(wrapDoc(def, E.docData(def, p, related))); return;
        case 'complete-day': await completeDay(b); return;
        default:
      }
    }

    // Drag and drop: pipeline stages and onboarding tasks (arrows and Move to menus do the same without a pointer).
    let drag = null;
    function onDragStart(e) {
      const t = e.target.closest && e.target.closest('[data-drag-stage],[data-drag-task]'); if (!t) return;
      drag = t.dataset.dragStage ? { kind: 'stage', id: t.dataset.dragStage } : { kind: 'task', id: t.dataset.dragTask };
      e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', drag.id); } catch { /* older browsers */ }
      t.classList.add('is-dragging');
    }
    function target(e) { return drag && e.target.closest ? (drag.kind === 'stage' ? e.target.closest('[data-pipe]') : e.target.closest('.hob-col[data-cat]')) : null; }
    function onDragOver(e) { const c = target(e); if (!c) return; e.preventDefault(); el.querySelectorAll('.is-over').forEach(x => x !== c && x.classList.remove('is-over')); c.classList.add('is-over'); }
    function onDrop(e) {
      const c = target(e); if (!drag) return; e.preventDefault(); const d = drag; drag = null; if (!c) { rerender(); return; }
      const p = P();
      if (d.kind === 'stage') {
        const li = e.target.closest('[data-drag-stage]'); const xs = p.pipeline.stages;
        let index = li ? xs.findIndex(s => s.id === li.dataset.dragStage) : xs.length - 1;
        if (li) { const r = li.getBoundingClientRect(); if (e.clientX > r.left + r.width / 2 && root.innerWidth > 700) index++; else if (root.innerWidth <= 700 && e.clientY > r.top + r.height / 2) index++; if (xs.findIndex(s => s.id === d.id) < index) index--; }
        if (E.movePipeline(p, d.id, index)) { changed(); announce('Moved.'); } rerender(); return;
      }
      const cat = c.dataset.cat; const card = e.target.closest('[data-task-id]');
      const inCat = p.onboarding.tasks.filter(t => t.category === cat && t.id !== d.id);
      const index = card && card.dataset.taskId !== d.id ? inCat.findIndex(t => t.id === card.dataset.taskId) : undefined;
      E.moveTask(def, p, d.id, cat, index); changed(); rerender(); announce(`Moved to ${byId(def.categories, cat).label}.`);
    }
    function onDragEnd() { drag = null; el.querySelectorAll('.is-dragging,.is-over').forEach(x => x.classList.remove('is-dragging', 'is-over')); }
    function onKey(e) {
      if (e.key === 'Enter' && e.target.matches && e.target.matches('[data-new],[data-tplname]')) { e.preventDefault(); const bt = e.target.closest('.hob-inline-add').querySelector('button'); if (bt) bt.click(); }
      if (e.key === 'Escape' && e.target.closest && e.target.closest('[data-panel]')) { const was = st.openTask || st.openStage; const k = st.openTask ? `tk-${was}` : `ps-${was}`; st.openTask = null; st.openStage = null; rerender(); focusK(k); }
    }

    // "Build an AI prompt": what the member has written so far, plus the question for this part.
    function aiPromptFor(key) {
      const Q = def.ai_prompts && def.ai_prompts[key]; if (!Q) return null;
      const p = P(); const d = E.docData(def, p, related);
      const ctx = [['Role', p.profile.title], ['Purpose', p.profile.purpose], ['Responsibilities', p.profile.responsibilities.map(i => i.text).join('\n')], ['Expected outcomes', p.profile.outcomes.map(i => i.text).join('\n')]];
      if (key === 'jd') ctx.push(['Problem this role solves', p.profile.problem], ['Required skills', p.profile.skills_required.map(i => i.text).join('\n')], ['Preferred skills', p.profile.skills_preferred.map(i => i.text).join('\n')], ['Engagement', d.profile.engagement], ['Working arrangement', [d.profile.arrangement, d.profile.commitment, d.profile.location].filter(Boolean).join(', ')]);
      if (key === 'questions') ctx.push(['Evaluation criteria', p.rubric.criteria.map(c => `${c.name}${c.description ? `: ${c.description}` : ''}`).join('\n')]);
      if (key === 'onboarding') ctx.push(['Onboarding checklist so far', d.onboarding.map(c => `${c.label}: ${c.tasks.map(t => `${t.name} (${t.timing})`).join('; ')}`).join('\n')], ['Technology', p.profile.tech.map(i => i.text).join(', ')]);
      return { title: key === 'jd' ? 'Job description' : key === 'questions' ? 'Interview questions' : 'Onboarding', prompt: AI.compose({ tool: def.title, task: Q.task, business: d.business === 'Your business' ? null : d.business, context: ctx, ask: Q.ask, format: Q.format }) };
    }
    const detachAi = AI ? AI.attach(el, aiPromptFor) : () => {};
    el.addEventListener('input', onInput); el.addEventListener('change', onChange); el.addEventListener('click', onClick); el.addEventListener('toggle', onToggle, true);
    el.addEventListener('dragstart', onDragStart); el.addEventListener('dragover', onDragOver); el.addEventListener('drop', onDrop); el.addEventListener('dragend', onDragEnd); el.addEventListener('keydown', onKey);

    function render() {
      if (destroyed) return;
      st.a = E.normalize(def, st.a);
      if (!P()) { const np = E.newPlan(def); st.a.plans.push(np); st.a.active = np.id; }
      if (st.view !== 'home' && P().archived) st.view = 'home';
      ({ home: renderHome, intro: renderIntro, identify: renderIdentify, define: renderDefine, select: renderSelect, equip: renderEquip, integrate: renderIntegrate, readiness: renderReadiness, playbook: renderPlaybook, done: renderDone }[st.view] || renderIntro)();
    }
    (async () => {
      try {
        const s = await opts.adapter.load();
        if (destroyed) return;
        st.a = E.normalize(def, s && s.answers ? s.answers : {});
        st.submitted = !!(s && s.submitted_at);
        const first = !st.a.seeded;
        if (first) st.a = E.seed(def, st.a);
        // Day 13 works on the Day 13 plan; the Toolkit opens on the dashboard.
        if (entry === 'day' && st.a.day13) st.a.active = st.a.day13;
        st.view = entry === 'toolkit' ? 'home' : E.VIEWS.includes(st.a.view) && !['done', 'home'].includes(st.a.view) ? st.a.view : 'intro';
        enter(st.view);
        render();
        if (first) changed();
      } catch (e) {
        if (isReadOnlyError(e)) { st.readOnly = true; st.a = E.seed(def, st.a); render(); return; }
        el.innerHTML = `<div class="hob-error" role="alert"><p>${esc((e && e.message) || 'This tool couldn’t load.')}</p></div>`;
      }
    })();
    function destroy() {
      destroyed = true; detachAi(); clearTimeout(save.timer); clearTimeout(save.debounce);
      el.removeEventListener('input', onInput); el.removeEventListener('change', onChange); el.removeEventListener('click', onClick); el.removeEventListener('toggle', onToggle, true);
      el.removeEventListener('dragstart', onDragStart); el.removeEventListener('dragover', onDragOver); el.removeEventListener('drop', onDrop); el.removeEventListener('dragend', onDragEnd); el.removeEventListener('keydown', onKey);
    }
    return { destroy, getAnswers: () => clone(st.a), flush: settle };
  }

  // Admin: a member's saved playbooks, read-only (drafts are summarized).
  function mountReadOnly(el, { definition: def, response, related, engine: eng } = {}) {
    const E = eng || engine();
    const resp = response || {};
    const a = E.normalize(def, resp.answers || {});
    const status = { not_started: 'Not started', in_progress: 'In progress', completed: 'Completed' }[resp.status] || resp.status || '';
    const pr = E.progress(def, a);
    const live = a.plans.filter(p => !p.archived);
    el.classList.add('hob', 'hob-readonly');
    el.innerHTML = `<p>${esc(def.title)} · version ${esc(resp.tool_version || def.version)} · <strong>${esc(status)}</strong> · ${esc(pr.label)} · ${plural(live.length, 'role')}</p>
${live.length ? live.map(p => `<details class="hob-ro"${p.id === a.day13 ? ' open' : ''}><summary>${esc(p.profile.title || 'Untitled role')} ${p.published ? `· saved ${esc(date(p.published.at))}` : '· draft'}${p.id === a.day13 ? ' · Day 13' : ''}</summary><div class="hob-doc">${docHtml(def, E.docData(def, p, related || null), null)}</div></details>`).join('') : '<p class="hob-muted">Nothing yet.</p>'}`;
  }

  T.tools[ID] = { id: ID, schema_version: 1, mount, mountReadOnly };
})(typeof self !== 'undefined' ? self : this);
