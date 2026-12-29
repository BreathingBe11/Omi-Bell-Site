/* Omi Toolkit · Team Operating System Builder player (schema version 1).
   Intro → six steps (Team Structure · Communication Protocols · Management Rhythm · Accountability Framework · Escalation Matrix ·
   AI Management System Review) → the Team Operating System document (Implementation Commitment, Save to Business Profile,
   PDF / Word / Print, version history) → completion. A progress stepper links every step; Previous / Next / Save and exit;
   autosaves. Every suggestion (AI or built-in) is shown for the member to accept, edit or dismiss.

   OmiToolkit.tools['team-operating-system'].mount(el, { definition, adapter, related, next, loadPdf, entry: 'day' | 'toolkit' })
     adapter: load() · save(answers) · submit(answers) · assist(req)?
   OmiToolkit.tools['team-operating-system'].mountReadOnly(el, { definition, response, related }) */
(function (root) {
  'use strict';
  const T = (root.OmiToolkit = root.OmiToolkit || {});
  T.tools = T.tools || {};
  const ID = 'team-operating-system';
  const engine = () => (T.engines || {})[ID];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clone = o => JSON.parse(JSON.stringify(o == null ? {} : o));
  const isReadOnlyError = e => e && (e.code === 'read_only' || e.code === 'preview_read_only');
  const reduced = () => !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const plural = (n, w, p) => `${n} ${n === 1 ? w : p || `${w}s`}`;
  const date = iso => (iso ? new Date(String(iso).length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '');
  const byId = (xs, id) => (xs || []).find(x => x.id === id) || null;
  let seq = 0;

  const ICONS = {
    plus: '<path d="M12 5v14M5 12h14"/>', up: '<path d="M12 19V5M6 11l6-6 6 6"/>', down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', pen: '<path d="M4 20l4-1 11-11-3-3L5 16z"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
  };
  const icon = k => `<svg class="tos-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[k] || ICONS.plus}</svg>`;
  const ib = (act, k, label, attrs) => `<button type="button" class="tos-ib" data-act="${act}" ${attrs || ''} aria-label="${esc(label)}" title="${esc(label)}">${icon(k)}</button>`;

  // ------------------------------------------------------------ the team-facing document (shared by the player, downloads and admin)
  function docHtml(def, d) {
    const S = def.document.sections;
    const h = (i, extra) => `<h3 class="tos-doc-h"><span>${i + 1}.</span> ${esc(S[i].label)}</h3>${extra || ''}`;
    const tbd = '<p class="tos-muted">To be decided.</p>';
    const lines = t => esc(t).replace(/\n/g, '<br>');
    const o = d.overview;
    const out = [];
    out.push(`<section>${h(0)}<dl class="tos-dl">${o.composition.length ? `<dt>Team</dt><dd>${esc(o.composition.join(', '))}</dd>` : ''}<dt>Roles</dt><dd>${plural(o.active, 'active role')}, ${plural(o.planned, 'planned role')}</dd>${o.functions.length ? `<dt>Functions</dt><dd>${esc(o.functions.join(', '))}</dd>` : ''}${o.values.length ? `<dt>Core values</dt><dd>${esc(o.values.join(', '))}</dd>` : ''}</dl></section>`);
    out.push(`<section>${h(1)}${d.team.length ? `<ul class="tos-doc-list">${d.team.map(m => `<li><strong>${esc(m.who)}</strong> <span class="tos-muted">· ${esc(m.type)} · ${esc(m.horizon)} · ${esc(m.status)}${m.function ? ` · ${esc(m.function)}` : ''}${m.reports_to ? ` · Reports to ${esc(m.reports_to)}` : ''}${m.contact ? ` · ${esc(m.contact)}` : ''}</span>${m.responsibilities.length ? `<ul>${m.responsibilities.map(r => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}</li>`).join('')}</ul>` : tbd}</section>`);
    out.push(`<section>${h(2)}${d.protocols.length ? `<div class="tos-table-wrap" role="region" aria-label="Communication protocols table" tabindex="0"><table class="tos-doc-table"><thead><tr><th scope="col">Communication</th><th scope="col">Channel</th><th scope="col">Response</th><th scope="col">Owner</th><th scope="col">Applies to</th></tr></thead><tbody>${d.protocols.map(p => `<tr><th scope="row">${esc(p.type)}${p.notes ? `<span class="tos-doc-note">${esc(p.notes)}</span>` : ''}</th><td>${esc(p.channel || '')}</td><td>${esc(p.response)}</td><td>${esc(p.owner || '')}</td><td>${esc(p.applies.join(', '))}</td></tr>`).join('')}</tbody></table></div>` : tbd}</section>`);
    out.push(`<section>${h(3)}${d.boundaries.length ? `<dl class="tos-dl">${d.boundaries.map(b => `<dt>${esc(b.label)}</dt><dd>${lines(b.text)}</dd>`).join('')}</dl>` : tbd}</section>`);
    out.push(`<section>${h(4)}${d.rhythm.length ? d.rhythm.map(c => `<h4>${esc(c.label)}</h4><ul class="tos-doc-list">${c.activities.map(x => `<li><strong>${esc(x.name)}</strong> <span class="tos-muted">· ${esc(x.format)}${x.minutes ? ` · ${x.minutes} min` : ''}${x.timing ? ` · ${esc(x.timing)}` : ''}${x.owner ? ` · Owner: ${esc(x.owner)}` : ''}</span>${x.purpose ? `<br>${esc(x.purpose)}` : ''}${x.required.length ? `<br><span class="tos-muted">Required: ${esc(x.required.join(', '))}${x.optional.length ? ` · Optional: ${esc(x.optional.join(', '))}` : ''}</span>` : ''}${x.channel ? `<br><span class="tos-muted">Where: ${esc(x.channel)}</span>` : ''}${x.prep ? `<br><span class="tos-muted">Preparation: ${esc(x.prep)}</span>` : ''}${x.outcome ? `<br><span class="tos-muted">Outcome: ${esc(x.outcome)}</span>` : ''}${x.record ? `<br><span class="tos-muted">Decisions recorded in: ${esc(x.record)}</span>` : ''}</li>`).join('')}</ul>`).join('') : tbd}</section>`);
    out.push(`<section>${h(5)}${d.agendas.length ? d.agendas.map(g => `<h4>${esc(g.name)} <span class="tos-muted">(${esc(g.frequency)})</span></h4><ol>${g.items.map(t => `<li>${esc(t)}</li>`).join('')}</ol>`).join('') : tbd}</section>`);
    out.push(`<section>${h(6)}${d.accountability ? `<div class="tos-doc-pre">${lines(d.accountability.text)}</div>` : tbd}</section>`);
    out.push(`<section>${h(7)}${d.escalation.map(l => `<div class="tos-doc-lv tos-tone-${esc(l.id)}"><h4>Level ${l.n} · ${esc(l.label)}</h4><p>${lines(l.issues || l.text)}</p>${l.examples.length ? `<ul>${l.examples.map(e => `<li>${esc(e)}</li>`).join('')}</ul>` : ''}<p class="tos-muted">${[l.notify.length ? `Notify: ${esc(l.notify.join(', '))}` : '', l.channel ? `Channel: ${esc(l.channel)}` : '', l.timeframe ? `Timeframe: ${esc(l.timeframe)}` : '', l.decider ? `Decides: ${esc(l.decider)}` : ''].filter(Boolean).join(' · ')}</p>${l.info ? `<p class="tos-muted">Include: ${lines(l.info)}</p>` : ''}${l.followup ? `<p class="tos-muted">Follow-up: ${lines(l.followup)}</p>` : ''}</div>`).join('')}</section>`);
    out.push(`<section>${h(8)}<p>${esc(d.template.intro)}</p><ol>${d.template.items.map(t => `<li>${esc(t)}</li>`).join('')}</ol><p class="tos-doc-urgent">${esc(d.template.urgent)}</p></section>`);
    out.push(`<section>${h(9)}${d.priorities.length ? `<ul class="tos-doc-list">${d.priorities.map(p => `<li>${esc(p.text)}${p.owner ? ` <span class="tos-muted">· ${esc(p.owner)}${p.date ? ` · by ${esc(date(p.date))}` : ''}</span>` : ''}${p.outcome ? `<br><span class="tos-muted">Expected outcome: ${esc(p.outcome)}</span>` : ''}</li>`).join('')}</ul>` : tbd}</section>`);
    return `<header class="tos-doc-head"><p class="tos-kicker">${esc(d.business)}</p><h2 class="tos-doc-title">${esc(d.title)}</h2><p class="tos-muted">Last updated ${esc(date(d.updated_at || d.generated_at))}</p></header>${out.join('')}`;
  }
  const DOC_CSS = 'body{font-family:Georgia,serif;color:#24323b;max-width:46rem;margin:2rem auto;padding:0 1rem;line-height:1.5}h2,h3,h4{color:#13293d;font-weight:400}h3{border-bottom:1px solid #ddd5c8;padding-bottom:.2rem;margin-top:1.6rem}.tos-muted{color:#5b6670}.tos-kicker{text-transform:uppercase;letter-spacing:.12em;font-size:.8rem;color:#0b5960}table{border-collapse:collapse;width:100%;font-size:.9rem}th,td{border:1px solid #ddd5c8;padding:.35rem .5rem;text-align:left;vertical-align:top}.tos-doc-note{display:block;font-weight:400;color:#5b6670;font-size:.85rem}.tos-dl dt{font-weight:700;margin-top:.4rem}.tos-dl dd{margin:0 0 .3rem}.tos-doc-lv{border-left:3px solid #ddd5c8;padding-left:.8rem;margin:.8rem 0}.tos-doc-urgent{font-weight:700}';
  const wrapDoc = (def, d) => `<!doctype html><html><head><meta charset="utf-8"><title>${esc(d.title)} · ${esc(d.business)}</title><style>${DOC_CSS}</style></head><body>${docHtml(def, d)}</body></html>`;

  function mount(el, opts) {
    const E = opts.engine || engine();
    if (!E) throw new Error('Load engine.js before player.js');
    const def = opts.definition;
    const related = opts.related || null;
    const connected = !!(related && related.profile);
    const entry = opts.entry === 'toolkit' ? 'toolkit' : 'day';
    const uid = `tos${++seq}`;
    const AI = T.aiPrompt || null;
    const st = { a: E.normalize(def, {}), view: 'intro', readOnly: false, submitted: false, busy: null, openM: null, confirm: null, sugg: null, newCh: null,
      sel: null, libCol: '', libOpen: false, agendaSug: null, editRec: null, protoSug: null, openLv: new Set(['l1']), confirmSave: false, missing: null, flash: null };
    const save = { inflight: null, dirty: false, attempt: 0, timer: null, debounce: null, status: 'idle' };
    let destroyed = false;
    el.classList.add('tos');
    el.innerHTML = '<p class="tos-muted" role="status">Loading…</p>';
    const exitHref = opts.next && opts.next.actions && opts.next.actions[0] ? opts.next.actions[0].href : null;
    const sr = '<p class="tos-sr" role="status" aria-live="polite" data-announce></p>';
    const M = id => E.memberLabel(st.a, id);
    const stepDef = id => byId(def.steps, id);

    // ------------------------------------------------------------ saving
    function setSave(status) {
      save.status = status;
      el.querySelectorAll('[data-save]').forEach(box => {
        box.className = `tos-save tos-save-${status}`;
        box.innerHTML = esc({ idle: '', saving: 'Saving…', saved: 'All changes saved.', error: 'Your last change didn’t save. ', readonly: 'Preview: changes aren’t saved.' }[status]) + (status === 'error' ? '<button type="button" class="tos-link" data-act="retry">Retry now</button>' : '');
      });
    }
    function changed({ wait = 0 } = {}) {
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
    function focusTitle() { const h = el.querySelector('.tos-title'); if (h) h.focus({ preventScroll: true }); if (el.scrollIntoView) el.scrollIntoView({ block: 'start', behavior: reduced() ? 'auto' : 'smooth' }); }
    function rerender() {
      const ae = document.activeElement;
      const k = ae && el.contains(ae) && ae.getAttribute('data-k');
      let caret = null; try { if (k && typeof ae.selectionStart === 'number') caret = [ae.selectionStart, ae.selectionEnd]; } catch { /* not a text field */ }
      const y = root.scrollY; render(); if (root.scrollTo && typeof y === 'number') root.scrollTo(0, y);
      if (k) { const n = el.querySelector(`[data-k="${CSS.escape(k)}"]`); if (n) { n.focus({ preventScroll: true }); if (caret) { try { n.setSelectionRange(caret[0], caret[1]); } catch { /* not a text field */ } } } }
    }
    function go(view, { focus = true } = {}) {
      st.view = view; if (view !== 'done' && view !== 'intro') st.a.view = view; // the intro never replaces where they left off
      st.confirm = null; st.sugg = null; st.newCh = null; st.agendaSug = null; st.editRec = null; st.protoSug = null; st.confirmSave = false; st.missing = null;
      changed({ wait: 400 }); render(); if (focus) focusTitle();
    }

    // ------------------------------------------------------------ small builders
    // data-b="scope|id|field" binds an input to the answers; data-k keeps focus across re-renders.
    const B = (scope, id, field, extra) => `data-b="${esc(`${scope}|${id || ''}|${field || ''}`)}" data-k="${esc(`${scope}|${id || ''}|${field || ''}${extra ? `|${extra}` : ''}`)}"`;
    const fid = k => `${uid}-${String(k).replace(/[^a-z0-9_-]/gi, '-')}`;
    function input(label, scope, id, field, value, { area = false, rows = 3, placeholder = '', type = 'text', help = '' } = {}) {
      const f = fid(`${scope}-${id}-${field}`);
      return `<div class="tos-field"><label for="${f}">${esc(label)}</label>${help ? `<span class="tos-help">${esc(help)}</span>` : ''}${area ? `<textarea id="${f}" rows="${rows}" ${B(scope, id, field)} placeholder="${esc(placeholder)}">${esc(value || '')}</textarea>` : `<input id="${f}" type="${type}" ${B(scope, id, field)} value="${esc(value == null ? '' : value)}" placeholder="${esc(placeholder)}"${type === 'number' ? ' min="0" max="600" inputmode="numeric"' : ''}>`}</div>`;
    }
    function select(label, scope, id, field, value, options, { blank = '' } = {}) {
      const f = fid(`${scope}-${id}-${field}`);
      return `<div class="tos-field"><label for="${f}">${esc(label)}</label><select id="${f}" ${B(scope, id, field)}>${blank !== null ? `<option value="">${esc(blank || 'Choose…')}</option>` : ''}${options.map(o => `<option value="${esc(o.id)}"${o.id === value ? ' selected' : ''}>${esc(o.label)}</option>`).join('')}</select></div>`;
    }
    const memberOpts = (except) => st.a.team.members.filter(m => m.id !== except).map(m => ({ id: m.id, label: M(m.id) }));
    function checks(legend, scope, id, field, values, options, empty) {
      return `<fieldset class="tos-field tos-checks"><legend>${esc(legend)}</legend><div class="tos-chips">${options.map(o => `<label class="tos-chip"><input type="checkbox" ${B(scope, id, field, o.id)} value="${esc(o.id)}"${values.includes(o.id) ? ' checked' : ''}><span>${esc(o.label)}</span></label>`).join('') || `<span class="tos-muted">${esc(empty || 'Add people on your team board first.')}</span>`}</div></fieldset>`;
    }
    function channelSelect(label, scope, id, field, value) {
      const C = E.channels(def, st.a, related);
      const key = `${scope}|${id}|${field}`;
      const fromCanvas = C.filter(c => c.source === 'Tech Model Canvas');
      const other = C.filter(c => c.source !== 'Tech Model Canvas');
      const opt = c => `<option value="${esc(c.id)}"${value && value.id === c.id ? ' selected' : ''}>${esc(c.name)}</option>`;
      const missing = value && !C.some(c => c.id === value.id) ? `<option value="${esc(value.id)}" selected>${esc(value.name)}</option>` : '';
      const f = fid(key);
      return `<div class="tos-field"><label for="${f}">${esc(label)}</label><select id="${f}" ${B(scope, id, field)} data-channel><option value="">Choose…</option>${missing}${fromCanvas.length ? `<optgroup label="From your Tech Model Canvas">${fromCanvas.map(opt).join('')}</optgroup>` : ''}<optgroup label="${fromCanvas.length ? 'Other channels' : 'Channels'}">${other.map(opt).join('')}</optgroup><option value="__new">+ Add a channel…</option></select>
${st.newCh === key ? `<div class="tos-inline-add"><label class="tos-sr" for="${f}-new">New channel name</label><input id="${f}-new" type="text" data-new-ch data-k="newch" placeholder="e.g. Microsoft Teams"><button type="button" class="tos-btn tos-btn-sm tos-btn-secondary" data-act="ch-add" data-key="${esc(key)}">Add</button><button type="button" class="tos-link" data-act="ch-cancel">Cancel</button></div>` : ''}</div>`;
    }
    function responseSelect(label, scope, id, field, value, other) {
      return `${select(label, scope, id, field, value, def.response_times.map(r => ({ id: r.id, label: r.label })), { blank: 'Choose…' })}${value === 'custom' ? input('Describe the expectation', scope, id, `${field}_other`, other) : ''}`;
    }
    const pill = (t, cls) => `<span class="tos-pill${cls ? ` ${cls}` : ''}">${esc(t)}</span>`;
    const suggestedTag = (scope, id) => `<span class="tos-ai-tag">Suggested</span> <button type="button" class="tos-link" data-act="keep-ai" data-scope="${scope}" data-id="${esc(id)}">Looks right</button>`;
    const aiBtn = key => (AI && def.ai_prompts && def.ai_prompts[key] ? AI.button(key) : '');
    const busyBtn = (act, label, busyLabel, cls, attrs) => `<button type="button" class="tos-btn tos-btn-sm ${cls || 'tos-btn-secondary'}" data-act="${act}" data-k="${act}" ${attrs || ''}${st.busy === act ? ' disabled' : ''}>${icon('spark')} ${esc(st.busy === act ? busyLabel : label)}</button>`;
    const profileNote = src => (connected ? `<p class="tos-src">Connected to your Business Profile: from your ${esc(src)}.</p>` : '');

    // ------------------------------------------------------------ frame
    function stepper() {
      const S = E.stepStatus(def, st.a);
      const items = [...def.steps.map(s => ({ id: s.id, n: s.n, label: s.short, done: S[s.id].complete })), { id: 'document', n: '', label: 'Document', done: st.submitted }];
      const doneCount = def.steps.filter(s => S[s.id].complete).length;
      return `<nav class="tos-stepper" aria-label="Team Operating System steps"><ol>${items.map(x => `<li><button type="button" data-act="goto" data-view="${x.id}" data-k="nav-${x.id}"${st.view === x.id ? ' aria-current="step"' : ''} class="${x.done ? 'is-done' : ''}"><span class="tos-step-n" aria-hidden="true">${x.done ? icon('check') : x.n || icon('pen')}</span><span class="tos-step-l">${esc(x.label)}</span>${x.done ? '<span class="tos-sr"> (complete)</span>' : ''}</button></li>`).join('')}</ol>
<div class="tos-bar" role="progressbar" aria-label="Steps complete" aria-valuemin="0" aria-valuemax="6" aria-valuenow="${doneCount}"><span style="width:${Math.round((doneCount / 6) * 100)}%"></span></div></nav>`;
    }
    function frame(body) {
      el.innerHTML = `<div class="tos-shell"><p class="tos-kicker">${esc(def.curriculum.label)} · ${esc(def.title)}</p>${stepper()}${body}<p class="tos-save" data-save role="status" aria-live="polite"></p>${sr}</div>`;
      setSave(st.readOnly ? 'readonly' : save.status === 'saved' ? 'saved' : 'idle');
    }
    function stepHead(id) {
      const s = stepDef(id);
      return `<p class="tos-kicker">Step ${s.n} of 6</p><h2 class="tos-title" tabindex="-1">${esc(s.label)}</h2><p class="tos-opening">${esc(s.opening)}</p><p class="tos-lead">${esc(s.lead)}</p>`;
    }
    function stepNav(id) {
      const i = def.steps.findIndex(s => s.id === id);
      const prev = i > 0 ? def.steps[i - 1] : null;
      const nxt = i < def.steps.length - 1 ? def.steps[i + 1] : null;
      const missing = E.stepStatus(def, st.a)[id].missing;
      return `${missing.length ? `<p class="tos-help tos-step-missing">${esc(missing.join(' '))} You can come back to this.</p>` : ''}<div class="tos-actions">${prev ? `<button type="button" class="tos-btn tos-btn-secondary" data-act="goto" data-view="${prev.id}" data-k="prev">Previous</button>` : `<button type="button" class="tos-btn tos-btn-secondary" data-act="goto" data-view="intro" data-k="prev">Previous</button>`}
<button type="button" class="tos-btn tos-btn-ghost" data-act="exit" data-k="exit">Save and exit</button><span class="tos-spacer"></span>
<button type="button" class="tos-btn tos-btn-primary" data-act="next" data-step="${id}" data-k="next">${nxt ? `Next: ${esc(nxt.label)}` : 'Next: Your document'}</button></div>`;
    }

    // ------------------------------------------------------------ intro
    function renderIntro() {
      const started = st.a.team.members.length > 1 || Object.keys(st.a.done).length;
      el.innerHTML = `<div class="tos-shell tos-intro"><p class="tos-kicker">${esc(def.curriculum.label)} · ${esc(def.curriculum.title)}</p>
<h2 class="tos-title" tabindex="-1">${esc(def.day_intro.heading)}</h2><p class="tos-lead">${esc(def.day_intro.body)}</p>
<ul class="tos-components">${def.components.map(c => `<li><strong>${esc(c.label)}</strong><span>${esc(c.text)}</span></li>`).join('')}</ul>
<p class="tos-note">${esc(def.day_intro.solo_note)}</p>
<ol class="tos-intro-steps">${def.steps.map(s => `<li><span>${s.n}</span>${esc(s.label)}</li>`).join('')}</ol>
<p class="tos-muted tos-small">About ${esc(def.curriculum.minutes)} minutes. Everything saves as you go, so you can stop and come back.</p>
<div class="tos-row"><button type="button" class="tos-btn tos-btn-primary" data-act="goto" data-view="${started && st.a.view !== 'intro' ? st.a.view : 'team'}" data-k="start">${started ? 'Continue where you left off' : 'Start with your team'}</button>${st.submitted ? '<button type="button" class="tos-btn tos-btn-secondary" data-act="goto" data-view="document" data-k="viewdoc">View my Team Operating System</button>' : ''}</div>
<p class="tos-save" data-save role="status" aria-live="polite"></p>${sr}</div>`;
      setSave(st.readOnly ? 'readonly' : 'idle');
    }

    // ------------------------------------------------------------ step 1 · team
    function memberCard(m, i, n) {
      const open = st.openM === m.id;
      const type = byId(def.member_types, m.type);
      const fns = E.functions(related).map(f => ({ id: f.id, label: f.name }));
      if (m.function && !fns.some(f => f.id === m.function.id)) fns.push({ id: m.function.id, label: m.function.name });
      const meta = [type && type.label, m.function && m.function.name, m.reports_to ? `Reports to ${M(m.reports_to)}` : null].filter(Boolean).join(' · ');
      return `<li class="tos-card tos-member${open ? ' is-open' : ''}${m.status === 'planned' ? ' is-planned' : ''}" data-member="${esc(m.id)}">
<div class="tos-card-h"><div class="tos-card-main"><p class="tos-card-t">${esc(M(m.id))}</p><p class="tos-small tos-muted">${esc(meta)}</p>
<p class="tos-pills">${pill(m.horizon === 'future' ? 'Future role' : 'Current role', m.horizon === 'future' ? 'tos-pill-soft' : '')} ${pill(m.status === 'planned' ? 'Planned' : 'Active', m.status === 'planned' ? 'tos-pill-gold' : '')}${m.src ? ` <span class="tos-src-inline">From your ${esc(m.src)}</span>` : ''}</p></div>
<div class="tos-tools"><button type="button" class="tos-btn tos-btn-sm tos-btn-secondary" data-act="m-edit" data-id="${esc(m.id)}" data-k="m-edit-${esc(m.id)}" aria-expanded="${open}">${open ? 'Done' : 'Edit'}</button>
${ib('m-up', 'up', `Move ${M(m.id)} up`, `data-id="${esc(m.id)}" data-k="m-up-${esc(m.id)}"${i === 0 ? ' disabled' : ''}`)}${ib('m-down', 'down', `Move ${M(m.id)} down`, `data-id="${esc(m.id)}" data-k="m-down-${esc(m.id)}"${i === n - 1 ? ' disabled' : ''}`)}${ib('m-remove', 'trash', `Remove ${M(m.id)}`, `data-id="${esc(m.id)}" data-k="m-rm-${esc(m.id)}"`)}</div></div>
${st.confirm === `m:${m.id}` ? `<div class="tos-confirm" role="alert"><p>Remove ${esc(M(m.id))} from your team board? Anything assigned to them in your protocols, rhythm and escalation matrix becomes unassigned. ${m.role_id ? 'Your Role Architect isn’t changed.' : ''}</p><div class="tos-row"><button type="button" class="tos-btn tos-btn-sm tos-btn-danger" data-act="m-remove-yes" data-id="${esc(m.id)}" data-k="m-rm-yes">Remove</button><button type="button" class="tos-btn tos-btn-sm tos-btn-secondary" data-act="cancel" data-k="m-rm-no">Cancel</button></div></div>` : ''}
${open ? `<div class="tos-card-b tos-grid">${input(m.type === 'owner' ? 'Name (or “You”)' : 'Name', 'm', m.id, 'name', m.name, { placeholder: m.status === 'planned' ? 'Not hired yet' : '' })}${input('Role or title', 'm', m.id, 'title', m.title)}
${select('Team member type', 'm', m.id, 'type', m.type, def.member_types.map(t => ({ id: t.id, label: t.label })), { blank: null })}${select('Primary function', 'm', m.id, 'function', m.function && m.function.id, fns, { blank: 'None yet' })}
${select('Reports to', 'm', m.id, 'reports_to', m.reports_to, memberOpts(m.id), { blank: 'No one' })}${input('Contact or availability (optional)', 'm', m.id, 'contact', m.contact, { placeholder: 'e.g. Mon–Thu, mornings' })}
${select('Current or future', 'm', m.id, 'horizon', m.horizon, def.horizons.map(h => ({ id: h.id, label: h.label })), { blank: null })}${select('Status', 'm', m.id, 'status', m.status, def.member_statuses.map(h => ({ id: h.id, label: h.label })), { blank: null })}
<div class="tos-span2">${input('Key responsibilities (one per line)', 'm', m.id, 'responsibilities', m.responsibilities, { area: true, rows: 4 })}</div></div>` : ''}</li>`;
    }
    function renderTeam() {
      const a = st.a;
      const fresh = E.newRoles(def, a, related);
      const un = E.unownedFunctions(def, a, related);
      const solo = E.isSolo(a);
      const G = E.teamGaps(related);
      const members = a.team.members;
      frame(`<section class="tos-step">${stepHead('team')}
<fieldset class="tos-field"><legend>Who currently contributes to your business?</legend><span class="tos-help">Choose all that apply.</span><div class="tos-chips">${def.composition.map(c => `<label class="tos-chip"><input type="checkbox" ${B('comp', '', '', c.id)} value="${esc(c.id)}"${a.team.composition.includes(c.id) ? ' checked' : ''}><span>${esc(c.label)}</span></label>`).join('')}</div>
${a.team.composition.includes('other') ? input('Other contributors', 'team', '', 'other', a.team.other) : ''}</fieldset>
${solo ? `<p class="tos-note">${esc(def.day_intro.solo_note)} Add the roles you expect to hire as <strong>Planned</strong> so your system is ready for them.</p>` : ''}
${fresh.length ? `<div class="tos-notice" role="region" aria-label="New roles"><p><strong>${plural(fresh.length, 'role')} in your Role Architect ${fresh.length === 1 ? 'isn’t' : 'aren’t'} on this board yet:</strong> ${esc(fresh.map(r => r.title).join(', '))}.</p><div class="tos-row"><button type="button" class="tos-btn tos-btn-sm tos-btn-secondary" data-act="add-roles" data-k="add-roles">Add ${fresh.length === 1 ? 'it' : 'them'} to my team board</button></div></div>` : ''}
${un.length ? `<div class="tos-warn-box" role="region" aria-label="Functions without a clear owner"><p><strong>Functions without a clear owner</strong></p><ul>${un.map(f => `<li><span>${esc(f.name)} <span class="tos-muted tos-small">· ${esc(f.reason)}</span></span><button type="button" class="tos-link" data-act="fn-owner" data-id="${esc(f.id)}" data-name="${esc(f.name)}" data-k="fn-${esc(f.id)}">Add an owner</button></li>`).join('')}</ul></div>` : ''}
${G.audit.length ? `<p class="tos-src">Your Day 1 Operations Audit flagged ${esc(E.listJoin(G.audit.slice(0, 3).map(g => g.label.toLowerCase())))}. Your team board is a good place to start closing ${G.audit.length === 1 ? 'it' : 'them'}.</p>` : ''}
<h3>Your team board <span class="tos-muted tos-small">(${plural(members.length, 'card')})</span></h3>
${connected && members.some(m => m.src) ? profileNote('Role Architect (Day 4) and Business Function Map (Day 2)') : ''}
<ul class="tos-cards">${members.map((m, i) => memberCard(m, i, members.length)).join('')}</ul>
<div class="tos-row"><button type="button" class="tos-btn tos-btn-sm tos-btn-secondary" data-act="m-add" data-k="m-add">${icon('plus')} Add a person or role</button><button type="button" class="tos-btn tos-btn-sm tos-btn-secondary" data-act="m-add-planned" data-k="m-add-planned">${icon('plus')} Add a planned role</button></div>
${stepNav('team')}</section>`);
    }

    // ------------------------------------------------------------ step 2 · communication
    function protoCard(p, i, n) {
      const fid0 = `p-${p.id}`;
      return `<li class="tos-card tos-proto${p.ai ? ' is-ai' : ''}" data-proto="${esc(p.id)}">
<div class="tos-card-h"><div class="tos-card-main">${input('Communication type', 'p', p.id, 'name', p.name)}${p.ai ? `<p class="tos-small">${suggestedTag('p', p.id)}</p>` : ''}</div>
<div class="tos-tools">${ib('p-up', 'up', `Move ${p.name || 'protocol'} up`, `data-id="${esc(p.id)}" data-k="p-up-${esc(p.id)}"${i === 0 ? ' disabled' : ''}`)}${ib('p-down', 'down', `Move ${p.name || 'protocol'} down`, `data-id="${esc(p.id)}" data-k="p-down-${esc(p.id)}"${i === n - 1 ? ' disabled' : ''}`)}${ib('p-remove', 'trash', `Delete ${p.name || 'protocol'}`, `data-id="${esc(p.id)}" data-k="p-rm-${esc(p.id)}"`)}</div></div>
${st.confirm === `p:${p.id}` ? `<div class="tos-confirm" role="alert"><p>Delete “${esc(p.name || 'this protocol')}”?</p><div class="tos-row"><button type="button" class="tos-btn tos-btn-sm tos-btn-danger" data-act="p-remove-yes" data-id="${esc(p.id)}" data-k="${fid0}-yes">Delete</button><button type="button" class="tos-btn tos-btn-sm tos-btn-secondary" data-act="cancel" data-k="${fid0}-no">Cancel</button></div></div>` : ''}
<div class="tos-grid tos-grid-3">${channelSelect('Primary channel', 'p', p.id, 'channel', p.channel)}${responseSelect('Expected response time', 'p', p.id, 'response', p.response, p.response_other)}${select('Responsible owner', 'p', p.id, 'owner', p.owner, memberOpts(), { blank: 'Whoever it concerns' })}</div>
<details class="tos-more"${p.applies.length ? ' open' : ''}><summary>Applies to: ${esc(p.applies.length ? p.applies.map(M).join(', ') : 'Everyone')}</summary>${checks('Team members or roles this applies to (leave empty for everyone)', 'p', p.id, 'applies', p.applies, memberOpts())}</details>
${input('Notes or instructions', 'p', p.id, 'notes', p.notes, { area: true, rows: 2 })}</li>`;
    }
    function renderComms() {
      const a = st.a;
      const P = a.comms.protocols;
      const free = def.comm_categories.filter(c => !P.some(p => p.category === c.id));
      const T9 = E.techs(related);
      frame(`<section class="tos-step">${stepHead('comms')}
${T9.length ? profileNote('Tech Model Canvas (Day 9): your channels are pre-filled. Change any of them') : ''}
<h3>Communication protocols</h3><p class="tos-help">For each kind of communication: where it happens, how quickly people respond and who owns it.</p>
<ul class="tos-cards tos-protos">${P.map((p, i) => protoCard(p, i, P.length)).join('') || '<li class="tos-muted">No protocols yet.</li>'}</ul>
<div class="tos-row tos-add-row"><label class="tos-sr" for="${uid}-newcat">Type of communication to add</label><select id="${uid}-newcat" data-newcat data-k="newcat">${free.map(c => `<option value="${esc(c.id)}">${esc(c.label)}</option>`).join('')}<option value="custom">Something else</option></select><button type="button" class="tos-btn tos-btn-sm tos-btn-secondary" data-act="p-add" data-k="p-add">${icon('plus')} Add a protocol</button>
${free.length ? busyBtn('p-suggest', 'Suggest protocols', 'Thinking…') : ''}</div>
${st.sugg ? `<div class="tos-sugg" role="region" aria-label="Suggested protocols" tabindex="-1" data-sugg><p><strong>${st.sugg.length ? `${plural(st.sugg.length, 'suggested protocol')}` : 'No new suggestions: every type of communication already has a protocol.'}</strong> Add the ones that fit; you can edit them after.</p>
<ul>${st.sugg.map(p => `<li><span><strong>${esc(p.name)}</strong> · ${esc(p.channel ? p.channel.name : 'channel to choose')} · ${esc(E.responseLabel(def, p.response))}${p.notes ? `<br><span class="tos-muted tos-small">${esc(p.notes)}</span>` : ''}</span><button type="button" class="tos-btn tos-btn-sm tos-btn-secondary" data-act="sugg-add" data-id="${esc(p.id)}" data-k="sugg-${esc(p.id)}">Add</button></li>`).join('')}</ul>
<div class="tos-row">${st.sugg.length > 1 ? '<button type="button" class="tos-btn tos-btn-sm tos-btn-primary" data-act="sugg-all" data-k="sugg-all">Add all</button>' : ''}<button type="button" class="tos-btn tos-btn-sm tos-btn-secondary" data-act="sugg-close" data-k="sugg-close">Dismiss</button></div></div>` : ''}
<h3>Communication boundaries</h3><p class="tos-help">Choose a starting point or write your own.</p>${aiBtn('boundaries')}
<div class="tos-bounds">${def.boundaries.map(b => `<div class="tos-bound">${input(b.label, 'bd', b.id, 'text', a.comms.boundaries[b.id], { area: true, rows: 2, placeholder: b.placeholder || '' })}<div class="tos-picks">${(b.picks || []).map((t, j) => `<button type="button" class="tos-pick" data-act="pick" data-target="bd|${esc(b.id)}|text" data-v="${esc(t)}" data-k="pick-bd-${esc(b.id)}-${j}">${esc(t)}</button>`).join('')}</div></div>`).join('')}</div>
${stepNav('comms')}</section>`);
    }

    // ------------------------------------------------------------ step 3 · rhythm
    function actCard(x, i, n) {
      const sel = st.sel === x.id;
      return `<li class="tos-act${sel ? ' is-selected' : ''}${x.format === 'async' ? ' is-async' : ''}" data-act-id="${esc(x.id)}" draggable="true" data-drag-act="${esc(x.id)}">
<button type="button" class="tos-act-open" data-act="sel" data-id="${esc(x.id)}" data-k="sel-${esc(x.id)}" aria-expanded="${sel}">${esc(x.name || 'Untitled activity')}</button>
<p class="tos-act-meta">${x.format === 'async' ? 'Asynchronous' : 'Live'}${x.minutes ? ` · ${x.minutes} min` : ''}${x.owner ? ` · ${esc(M(x.owner))}` : ' · <em>No owner</em>'}</p>
<div class="tos-act-tools"><label class="tos-sr" for="${uid}-mv-${esc(x.id)}">Move ${esc(x.name)} to</label><select id="${uid}-mv-${esc(x.id)}" data-move="${esc(x.id)}" data-k="mv-${esc(x.id)}">${def.columns.map(c => `<option value="${esc(c.id)}"${c.id === x.column ? ' selected' : ''}>${esc(c.label)}</option>`).join('')}</select>
${ib('x-up', 'up', `Move ${x.name} up`, `data-id="${esc(x.id)}" data-k="x-up-${esc(x.id)}"${i === 0 ? ' disabled' : ''}`)}${ib('x-down', 'down', `Move ${x.name} down`, `data-id="${esc(x.id)}" data-k="x-down-${esc(x.id)}"${i === n - 1 ? ' disabled' : ''}`)}</div></li>`;
    }
    function libraryPanel() {
      const L = E.library(def, st.a);
      const solo = E.isSolo(st.a);
      const cols = st.libCol ? def.columns.filter(c => c.id === st.libCol) : def.columns;
      return `<details class="tos-lib" data-lib-panel${st.libOpen ? ' open' : ''}><summary>Activity library <span class="tos-muted tos-small">(${L.length} ready-made activities)</span></summary>
<div class="tos-row"><label for="${uid}-libcol">Show</label><select id="${uid}-libcol" data-libcol data-k="libcol"><option value="">All frequencies</option>${def.columns.map(c => `<option value="${esc(c.id)}"${st.libCol === c.id ? ' selected' : ''}>${esc(c.label)}</option>`).join('')}</select></div>
${solo ? '<p class="tos-help">Activities marked “Fits a solo business” work before you hire. Drag an item onto the board, or use Add.</p>' : '<p class="tos-help">Drag an item onto the board, or use Add.</p>'}
${cols.map(c => { const xs = L.filter(x => x.column === c.id); return xs.length ? `<h4>${esc(c.label)}</h4><ul class="tos-lib-list">${xs.map(x => `<li draggable="true" data-drag-lib="${esc(x.id)}"${x.used ? ' class="is-used"' : ''}><div><strong>${esc(x.name)}</strong> <span class="tos-muted tos-small">· ${x.format === 'async' ? 'Asynchronous' : 'Live'}${x.minutes ? ` · ${x.minutes} min` : ''}</span>${solo && x.fits ? ` ${pill('Fits a solo business', 'tos-pill-soft')}` : ''}${x.used ? ` ${pill('On your board', 'tos-pill-soft')}` : ''}<br><span class="tos-small">${esc(x.purpose)}</span></div><button type="button" class="tos-btn tos-btn-sm tos-btn-secondary" data-act="lib-add" data-lib="${esc(x.id)}" data-to="${esc(c.id)}" data-k="lib-${esc(x.id)}" aria-label="Add ${esc(x.name)} to ${esc(c.label)}">Add</button></li>`).join('')}</ul>` : ''; }).join('')}
<div class="tos-add-custom"><h4>Add a custom activity</h4><div class="tos-row"><label class="tos-sr" for="${uid}-cname">Activity name</label><input id="${uid}-cname" type="text" data-custom-name data-k="cname" placeholder="Activity name"><label class="tos-sr" for="${uid}-ccol">Frequency</label><select id="${uid}-ccol" data-custom-col data-k="ccol">${def.columns.map(c => `<option value="${esc(c.id)}"${(st.libCol || 'weekly') === c.id ? ' selected' : ''}>${esc(c.label)}</option>`).join('')}</select><button type="button" class="tos-btn tos-btn-sm tos-btn-secondary" data-act="custom-add" data-k="custom-add">${icon('plus')} Add</button></div></div></details>`;
    }
    function configPanel(x) {
      const F = def.activity_fields;
      const ms = memberOpts();
      const sug = st.agendaSug && st.agendaSug.id === x.id ? st.agendaSug : null;
      return `<section class="tos-config" aria-labelledby="${uid}-cfg-h" data-config><div class="tos-config-h"><h3 id="${uid}-cfg-h" tabindex="-1" data-cfg-title>Configure: ${esc(x.name || 'Untitled activity')}</h3><button type="button" class="tos-btn tos-btn-sm tos-btn-secondary" data-act="sel-close" data-k="sel-close">Close</button></div>
${x.ai ? `<p class="tos-small">${suggestedTag('x', x.id)}</p>` : ''}
<div class="tos-grid">${input(F.name, 'x', x.id, 'name', x.name)}${select('Frequency', 'x', x.id, 'column', x.column, def.columns.map(c => ({ id: c.id, label: c.label })), { blank: null })}
<div class="tos-span2">${input(F.purpose, 'x', x.id, 'purpose', x.purpose, { area: true, rows: 2 })}</div>
${input(F.timing, 'x', x.id, 'timing', x.timing, { placeholder: 'e.g. Mondays at 9 a.m.' })}${input(F.minutes, 'x', x.id, 'minutes', x.minutes, { type: 'number' })}
${select(F.owner, 'x', x.id, 'owner', x.owner, ms, { blank: 'No owner yet' })}
<fieldset class="tos-field"><legend>${esc(F.format)}</legend><div class="tos-seg">${[['sync', 'Live'], ['async', 'Asynchronous']].map(([v, l]) => `<label><input type="radio" name="${uid}-fmt-${esc(x.id)}" ${B('x', x.id, 'format', v)} value="${v}"${x.format === v ? ' checked' : ''}><span>${l}</span></label>`).join('')}</div></fieldset>
<div class="tos-span2">${checks(F.required, 'x', x.id, 'required', x.required, ms)}</div><div class="tos-span2">${checks(F.optional, 'x', x.id, 'optional', x.optional, ms.filter(m => !x.required.includes(m.id)), ms.length ? 'Everyone on your team board is already required.' : '')}</div>
${channelSelect(F.channel, 'x', x.id, 'channel', x.channel)}${input(F.record, 'x', x.id, 'record', x.record)}
<div class="tos-span2">${input(F.prep, 'x', x.id, 'prep', x.prep, { area: true, rows: 2 })}</div><div class="tos-span2">${input(F.outcome, 'x', x.id, 'outcome', x.outcome, { area: true, rows: 2 })}</div></div>
<h4>Recurring agenda</h4>${x.agenda.length ? `<ol class="tos-agenda">${x.agenda.map((g, i) => `<li><label class="tos-sr" for="${fid(`ag-${g.id}`)}">Agenda item ${i + 1}</label><input id="${fid(`ag-${g.id}`)}" type="text" ${B('ag', `${x.id}:${g.id}`, 'text')} value="${esc(g.text)}">${ib('ag-up', 'up', `Move item ${i + 1} up`, `data-id="${esc(x.id)}" data-g="${esc(g.id)}" data-k="ag-up-${esc(g.id)}"${i === 0 ? ' disabled' : ''}`)}${ib('ag-down', 'down', `Move item ${i + 1} down`, `data-id="${esc(x.id)}" data-g="${esc(g.id)}" data-k="ag-down-${esc(g.id)}"${i === x.agenda.length - 1 ? ' disabled' : ''}`)}${ib('ag-remove', 'x', `Remove item ${i + 1}`, `data-id="${esc(x.id)}" data-g="${esc(g.id)}" data-k="ag-rm-${esc(g.id)}"`)}</li>`).join('')}</ol>` : `<p class="tos-help">${x.format === 'async' ? 'Asynchronous activities often don’t need an agenda, but a short prompt list helps.' : 'No agenda yet.'}</p>`}
<div class="tos-row"><button type="button" class="tos-btn tos-btn-sm tos-btn-secondary" data-act="ag-add" data-id="${esc(x.id)}" data-k="ag-add">${icon('plus')} Add an agenda item</button>${busyBtn('ag-suggest', 'Suggest an agenda', 'Drafting…', '', `data-id="${esc(x.id)}"`)}</div>
${sug ? `<div class="tos-sugg" role="region" aria-label="Suggested agenda" tabindex="-1" data-sugg><p><strong>Suggested agenda</strong>${sug.source === 'ai' ? ' <span class="tos-ai-tag">AI draft</span>' : ''}</p><ol>${sug.items.map(t => `<li>${esc(t)}</li>`).join('')}</ol><div class="tos-row"><button type="button" class="tos-btn tos-btn-sm tos-btn-primary" data-act="ag-use" data-mode="replace" data-k="ag-use">Use this agenda</button>${x.agenda.length ? '<button type="button" class="tos-btn tos-btn-sm tos-btn-secondary" data-act="ag-use" data-mode="append" data-k="ag-append">Add to mine</button>' : ''}<button type="button" class="tos-btn tos-btn-sm tos-btn-secondary" data-act="ag-dismiss" data-k="ag-dismiss">Dismiss</button></div></div>` : ''}
<div class="tos-row tos-config-foot"><button type="button" class="tos-btn tos-btn-sm tos-btn-secondary" data-act="x-dup" data-id="${esc(x.id)}" data-k="x-dup">${icon('copy')} Duplicate</button><button type="button" class="tos-btn tos-btn-sm tos-btn-danger" data-act="x-remove" data-id="${esc(x.id)}" data-k="x-rm">${icon('trash')} Delete</button></div>
${st.confirm === `x:${x.id}` ? `<div class="tos-confirm" role="alert"><p>Delete “${esc(x.name)}” from your rhythm?</p><div class="tos-row"><button type="button" class="tos-btn tos-btn-sm tos-btn-danger" data-act="x-remove-yes" data-id="${esc(x.id)}" data-k="x-rm-yes">Delete</button><button type="button" class="tos-btn tos-btn-sm tos-btn-secondary" data-act="cancel" data-k="x-rm-no">Cancel</button></div></div>` : ''}</section>`;
    }
    function recItem(scope, r, key) {
      const editing = st.editRec === key;
      const text = r.edit || r.text;
      return `<li class="tos-rec is-${r.state}" data-rec="${esc(key)}"><div class="tos-rec-b">${r.title ? `<p class="tos-rec-t">${esc(r.title)}</p>` : ''}
${editing ? `<label class="tos-sr" for="${fid(`ed-${key}`)}">Edit this recommendation</label><textarea id="${fid(`ed-${key}`)}" rows="3" ${B(scope, key, 'edit')}>${esc(text)}</textarea>` : `<p>${esc(text)}${r.edit ? ' <span class="tos-pill tos-pill-soft">Edited</span>' : ''}</p>`}
${r.why ? `<p class="tos-small tos-muted"><strong>Why:</strong> ${esc(r.why)}</p>` : ''}</div>
<div class="tos-rec-acts">${r.state === 'open' || editing ? `${editing ? `<button type="button" class="tos-btn tos-btn-sm tos-btn-primary" data-act="rec-save" data-scope="${scope}" data-key="${esc(key)}" data-k="rec-save-${esc(key)}">Save and accept</button>` : `<button type="button" class="tos-btn tos-btn-sm tos-btn-primary" data-act="rec-accept" data-scope="${scope}" data-key="${esc(key)}" data-k="rec-acc-${esc(key)}">Accept</button><button type="button" class="tos-btn tos-btn-sm tos-btn-secondary" data-act="rec-edit" data-scope="${scope}" data-key="${esc(key)}" data-k="rec-ed-${esc(key)}">Edit</button>`}<button type="button" class="tos-btn tos-btn-sm tos-btn-secondary" data-act="rec-dismiss" data-scope="${scope}" data-key="${esc(key)}" data-k="rec-dis-${esc(key)}">Dismiss</button>`
    : `${pill(r.state === 'accepted' ? 'Accepted' : 'Dismissed', r.state === 'accepted' ? '' : 'tos-pill-soft')} <button type="button" class="tos-link" data-act="rec-undo" data-scope="${scope}" data-key="${esc(key)}" data-k="rec-undo-${esc(key)}">Undo</button>`}</div></li>`;
    }
    // Read-only: the performance reviews set in the Business Scorecard Builder (Days 15–19). Nothing here is saved to Day 12.
    function perfReviews() {
      const sc = related && related.profile && related.profile.shareable && related.profile.shareable.scorecards;
      const rows = sc && Array.isArray(sc.rhythm) ? sc.rhythm.filter(r => r.mode === 'review' || (r.mode === 'link' && r.meeting)) : [];
      if (!rows.length) return '';
      const L = { weekly: 'Weekly operations review', monthly: 'Monthly performance review', quarterly: 'Quarterly review' };
      return `<section class="tos-src tos-perf" aria-labelledby="${uid}-perf-h"><h4 id="${uid}-perf-h">Performance review</h4><p class="tos-small">From your Business Scorecard Builder (Day 19). Shown here so your rhythm is complete; change it there.</p><ul>${rows.map(r => `<li>${esc(L[r.id] || r.id)}: ${r.mode === 'link' ? `reviewed in “${esc(r.meeting)}”` : `its own review${r.day ? ` · ${esc(r.day)}` : ''}`}</li>`).join('')}</ul></section>`;
    }
    function renderRhythm() {
      const a = st.a;
      const acts = a.rhythm.activities;
      const rs = E.rhythmStats(def, a);
      const chk = a.rhythm.check;
      const stale = chk && chk.sig !== E.rhythmSig(def, a);
      const G = E.teamGaps(related).systems.filter(s => s.id === 'meetings' || s.id === 'performance_management');
      const x = st.sel ? acts.find(v => v.id === st.sel) : null;
      frame(`<section class="tos-step">${stepHead('rhythm')}
${G.length ? `<p class="tos-src">Your Day 8 Operational Systems Audit shows ${esc(E.listJoin(G.map(s => `${s.name.toLowerCase()} as ${s.status}`)))}. This step is where that gets designed.</p>` : ''}
<dl class="tos-stats"><div><dt>Activities</dt><dd>${rs.activities}</dd></div><div><dt>Live</dt><dd>${rs.sync}</dd></div><div><dt>Asynchronous</dt><dd>${rs.async}</dd></div><div><dt>Live time a month</dt><dd>${rs.hours_per_month} h</dd></div></dl>
${libraryPanel()}
<p class="tos-help tos-board-help">Drag a card to another column, or use its “Move to” menu. Select a card to configure it.</p>
<div class="tos-board" data-board>${def.columns.map(c => { const xs = acts.filter(v => v.column === c.id); return `<section class="tos-col" data-col="${esc(c.id)}" aria-label="${esc(c.label)}"><h4>${esc(c.label)} <span class="tos-count">${xs.length}</span></h4><ul class="tos-col-list">${xs.map((v, i) => actCard(v, i, xs.length)).join('')}</ul><button type="button" class="tos-link tos-col-add" data-act="col-add" data-to="${esc(c.id)}" data-k="col-add-${esc(c.id)}">${icon('plus')} Add to ${esc(c.label.toLowerCase())}</button></section>`; }).join('')}</div>
${perfReviews()}
${x ? configPanel(x) : ''}
<section class="tos-check" aria-labelledby="${uid}-chk-h"><h3 id="${uid}-chk-h">Meeting Efficiency Check</h3><p class="tos-help">Looks for overlapping meetings, updates that could be written, activities without a clear purpose or owner, and whether the rhythm fits the size of your team.</p>
<div class="tos-row">${busyBtn('check', chk ? 'Run the check again' : 'Run the Meeting Efficiency Check', 'Checking…', '', acts.length ? '' : 'disabled')}</div>
${chk ? `${stale ? '<p class="tos-warn">Your rhythm has changed since this check. Run it again to see what still applies.</p>' : ''}${chk.recs.length ? `<ul class="tos-recs">${chk.recs.map(r => recItem('rc', r, r.id)).join('')}</ul>` : '<p class="tos-ok">Nothing to flag. Your rhythm looks lean and clear.</p>'}` : ''}</section>
${stepNav('rhythm')}</section>`);
    }

    // ------------------------------------------------------------ step 4 · accountability
    function renderAccountability() {
      const a = st.a;
      const P = E.stageProgress(def, a);
      const open = a.accountability.open || def.accountability.stages[0].id;
      const S = byId(def.accountability.stages, open);
      const answered = Object.keys(a.accountability.answers).length;
      const pr = a.accountability.protocol;
      const stale = pr && pr.source !== 'member' && pr.sig && pr.sig !== E.accountabilitySig(def, a);
      const T9 = E.techs(related).filter(t => t.cats.some(c => ['ops', 'knowledge', 'comms'].includes(c))).slice(0, 4);
      const n = def.accountability.stages.length;
      frame(`<section class="tos-step">${stepHead('accountability')}
<div class="tos-acc"><div class="tos-loop" role="group" aria-label="The accountability loop"><svg class="tos-loop-ring" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><circle cx="50" cy="50" r="38"/><path d="M84 38l4 6 4-7"/></svg><p class="tos-loop-c" aria-hidden="true">Close<br>the loop</p>
<ol>${def.accountability.stages.map((s, i) => { const ang = (-90 + (i * 360) / n) * (Math.PI / 180); const p = P.find(q => q.id === s.id); return `<li style="left:${(50 + 38 * Math.cos(ang)).toFixed(1)}%;top:${(50 + 38 * Math.sin(ang)).toFixed(1)}%"><button type="button" data-act="stage" data-id="${esc(s.id)}" data-k="stage-${esc(s.id)}"${s.id === open ? ' aria-current="true" class="is-open"' : ''}${p.answered === p.total ? ' data-full' : ''}><span class="tos-loop-n">${s.n}</span><span class="tos-loop-l">${esc(s.label)}</span><span class="tos-loop-p">${p.answered}/${p.total}</span></button></li>`; }).join('')}</ol></div>
<div class="tos-stage" aria-live="polite"><p class="tos-kicker">Stage ${S.n} of ${n}</p><h3 tabindex="-1" data-stage-title>${esc(S.label)}</h3>
${S.prompts.map(p => { const k = `${S.id}.${p.id}`; const picks = (p.picks || []).concat(p.tech ? T9.map(t => `In ${t.name}`) : []); return `<div class="tos-q">${input(p.q, 'acc', k, 'text', a.accountability.answers[k], { area: true, rows: 2 })}<div class="tos-picks">${picks.map((t, j) => `<button type="button" class="tos-pick" data-act="pick" data-target="acc|${esc(k)}|text" data-v="${esc(t)}" data-k="pick-${esc(k)}-${j}">${esc(t)}</button>`).join('')}</div></div>`; }).join('')}
<div class="tos-row">${S.n > 1 ? `<button type="button" class="tos-btn tos-btn-sm tos-btn-secondary" data-act="stage" data-id="${esc(def.accountability.stages[S.n - 2].id)}" data-k="stage-prev">Previous stage</button>` : ''}${S.n < n ? `<button type="button" class="tos-btn tos-btn-sm tos-btn-secondary" data-act="stage" data-id="${esc(def.accountability.stages[S.n].id)}" data-k="stage-next">Next stage: ${esc(def.accountability.stages[S.n].label)}</button>` : ''}</div></div></div>
<p class="tos-help">${answered} of ${P.reduce((s, x) => s + x.total, 0)} questions answered. ${esc(def.accountability.note || '')}</p>${aiBtn('accountability')}
<section class="tos-protocol" aria-labelledby="${uid}-pr-h"><h3 id="${uid}-pr-h">Your accountability protocol</h3>
<div class="tos-row">${busyBtn('protocol', pr ? 'Write it again from my answers' : 'Generate my accountability protocol', 'Writing…', pr ? '' : 'tos-btn-primary', answered ? '' : 'disabled')}</div>
${!answered && !pr ? '<p class="tos-help">Answer a few questions first; the protocol is written from your answers.</p>' : ''}
${st.protoSug ? `<div class="tos-sugg" role="region" aria-label="New draft" tabindex="-1" data-sugg><p><strong>A new draft from your answers.</strong> Replace your current protocol with it?</p><div class="tos-doc-pre">${esc(st.protoSug.text).replace(/\n/g, '<br>')}</div><div class="tos-row"><button type="button" class="tos-btn tos-btn-sm tos-btn-primary" data-act="proto-replace" data-k="proto-replace">Replace mine</button><button type="button" class="tos-btn tos-btn-sm tos-btn-secondary" data-act="proto-keep" data-k="proto-keep">Keep mine</button></div></div>` : ''}
${pr ? `${stale ? '<p class="tos-warn">Your answers have changed since this was written.</p>' : ''}<p class="tos-small">${pr.source === 'ai' ? '<span class="tos-ai-tag">AI draft</span> Written from your answers. ' : pr.source === 'local' ? 'Written from your answers. ' : ''}Edit anything, then approve it.</p>
${input('Accountability protocol', 'proto', '', 'text', pr.text, { area: true, rows: 14 })}
<div class="tos-row">${pr.approved ? `${pill('Approved')} <button type="button" class="tos-link" data-act="proto-unapprove" data-k="proto-unapprove">Mark as draft</button>` : '<button type="button" class="tos-btn tos-btn-sm tos-btn-primary" data-act="proto-approve" data-k="proto-approve">Approve this protocol</button>'}</div>` : ''}</section>
${stepNav('accountability')}</section>`);
    }

    // ------------------------------------------------------------ step 5 · escalation
    function renderEscalation() {
      const a = st.a;
      const by = E.decisionsByLevel(def, related);
      const C = E.conflicts(def, a, related);
      const ms = memberOpts();
      frame(`<section class="tos-step">${stepHead('escalation')}
${connected && E.decisions(related).length ? profileNote('Decision Rights (Day 5): examples are pre-filled by decision level. Nothing in your Decision Rights is changed here') : ''}
${C.length ? `<div class="tos-warn-box" role="region" aria-label="Things to check"><p><strong>${plural(C.length, 'thing')} to check</strong></p><ul>${C.map(c => `<li><span>${esc(c.text)}</span>${c.keep ? `<span class="tos-row"><button type="button" class="tos-link" data-act="lv-open" data-id="${esc(c.level)}" data-k="cf-open-${esc(c.key)}">Edit this level</button><button type="button" class="tos-link" data-act="ack" data-key="${esc(c.key)}" data-k="ack-${esc(c.key)}">${esc(c.keep)}</button></span>` : ''}</li>`).join('')}</ul></div>` : ''}
${aiBtn('escalation')}
<div class="tos-levels">${def.escalation.levels.map(l => {
        const v = a.escalation.levels[l.id];
        const D = by[l.id] || [];
        const ph = (def.escalation.fields.find(f => f.id === 'issues') || {}).placeholder || {};
        const described = !!v.issues;
        return `<details class="tos-level tos-tone-${esc(l.id)}" data-lv="${esc(l.id)}"${st.openLv.has(l.id) ? ' open' : ''}><summary><span class="tos-lv-n">${l.n}</span><span><strong>${esc(l.label)}</strong><span class="tos-small tos-muted"> · ${esc(l.text)}</span></span>${described ? `<span class="tos-pill">Described</span>` : ''}</summary>
<div class="tos-level-b">${D.length ? `<div class="tos-from"><p class="tos-small"><strong>From your Decision Rights</strong> (${esc(l.decision_levels.join(', '))}):</p><ul>${D.map(d => { const inEx = E.mentions(`${v.issues}\n${v.examples}`, d.name); return `<li>${esc(d.name)} ${inEx ? '<span class="tos-muted tos-small">· in your examples</span>' : `<button type="button" class="tos-link" data-act="lv-ex" data-id="${esc(l.id)}" data-v="${esc(d.name)}" data-k="lvex-${esc(d.id)}">Add as an example</button>`}</li>`; }).join('')}</ul></div>` : ''}
<div class="tos-grid">${`<div class="tos-span2">${input('Types of issues', 'lv', l.id, 'issues', v.issues, { area: true, rows: 2, placeholder: ph[l.id] || '' })}</div><div class="tos-span2">${input('Examples of applicable situations (one per line)', 'lv', l.id, 'examples', v.examples, { area: true, rows: 3 })}</div>`}
<div class="tos-span2">${checks('Who should be notified', 'lv', l.id, 'notify', v.notify, ms)}</div>
${channelSelect('Primary communication channel', 'lv', l.id, 'channel', v.channel)}${responseSelect('Expected notification timeframe', 'lv', l.id, 'timeframe', v.timeframe, v.timeframe_other)}
<div class="tos-span2">${input('Required information', 'lv', l.id, 'info', v.info, { area: true, rows: 2 })}</div>
${select('Who makes the decision', 'lv', l.id, 'decider', v.decider, ms, { blank: l.id === 'l1' ? 'The person handling it' : 'Choose…' })}
<div class="tos-span2">${input('Follow-up expectations', 'lv', l.id, 'followup', v.followup, { area: true, rows: 2 })}</div></div>
${C.filter(c => c.level === l.id).map(c => `<p class="tos-warn">${esc(c.text)}</p>`).join('')}</div></details>`;
      }).join('')}</div>
<section class="tos-template" aria-labelledby="${uid}-tp-h"><h3 id="${uid}-tp-h">Escalation communication template</h3><p class="tos-help">${esc(def.escalation.template_intro)}</p>
<ol class="tos-agenda">${a.escalation.template.map((t, i, xs) => `<li><label class="tos-sr" for="${fid(`tp-${t.id}`)}">Template question ${i + 1}</label><input id="${fid(`tp-${t.id}`)}" type="text" ${B('tp', t.id, 'text')} value="${esc(t.text)}">${ib('tp-up', 'up', `Move question ${i + 1} up`, `data-id="${esc(t.id)}" data-k="tp-up-${esc(t.id)}"${i === 0 ? ' disabled' : ''}`)}${ib('tp-down', 'down', `Move question ${i + 1} down`, `data-id="${esc(t.id)}" data-k="tp-down-${esc(t.id)}"${i === xs.length - 1 ? ' disabled' : ''}`)}${ib('tp-remove', 'x', `Remove question ${i + 1}`, `data-id="${esc(t.id)}" data-k="tp-rm-${esc(t.id)}"`)}</li>`).join('')}</ol>
<div class="tos-row"><button type="button" class="tos-btn tos-btn-sm tos-btn-secondary" data-act="tp-add" data-k="tp-add">${icon('plus')} Add a question</button></div>
<p class="tos-urgent">${esc(def.escalation.urgent_note)}</p></section>
${stepNav('escalation')}</section>`);
    }

    // ------------------------------------------------------------ step 6 · review
    function renderReview() {
      const a = st.a;
      const rv = a.review;
      const stale = rv && rv.sig !== E.reviewSig(def, a);
      const sec = id => byId(def.review.sections, id).label;
      frame(`<section class="tos-step">${stepHead('review')}
<p class="tos-note">${esc(def.review.private_note)} Nothing in your system changes unless you accept it.</p>
<div class="tos-row">${busyBtn('review', rv ? 'Run my review again' : 'Run my review', 'Reviewing your system…', rv ? '' : 'tos-btn-primary')}</div>
${rv ? `${stale ? '<p class="tos-warn">You’ve changed your system since this review. Run it again to include your changes.</p>' : ''}<p class="tos-small tos-muted">${rv.source === 'ai' ? 'AI review' : 'Review'} of ${date(rv.at)}, based only on what you’ve written and your Business Profile.</p>
${['working', 'friction', 'improvements'].map(k => `<section class="tos-rv tos-rv-${k}"><h3>${esc(sec(k))}</h3>${rv[k].length ? `<ul class="tos-recs">${rv[k].map(r => recItem('rv', r, `${k}:${r.id}`)).join('')}</ul>` : `<p class="tos-muted">${k === 'working' ? 'Not enough is filled in yet to name strengths.' : 'Nothing to flag here.'}</p>`}</section>`).join('')}
${rv.next ? `<section class="tos-rv tos-rv-next"><h3>${esc(sec('next'))}</h3><ul class="tos-recs">${recItem('rv', rv.next, 'next')}</ul>${rv.next.state === 'accepted' && !a.commitment.practice ? '<div class="tos-row"><button type="button" class="tos-btn tos-btn-sm tos-btn-secondary" data-act="next-commit" data-k="next-commit">Make this my Implementation Commitment</button></div>' : ''}</section>` : ''}` : '<p class="tos-help">Your review looks across all five sections: leadership dependency, ownership, communication, rhythm, coordination, accountability, decisions, escalation, delegation and readiness to grow.</p>'}
${stepNav('review')}</section>`);
    }

    // ------------------------------------------------------------ the document
    function nextHtml(nx) {
      const c = nx && nx.complete; if (!c) return '';
      const done = `<p class="tos-done-ok" role="status"><span aria-hidden="true">✓</span> ${esc(c.done_text || 'Done.')}</p>`;
      return `<section class="tos-next"><p>When you’re ready, finish the rest of today’s lesson, then mark the day complete.</p><div class="tos-row"><span data-complete-box>${c.completed ? done : `<button type="button" class="tos-btn tos-btn-primary" data-act="complete-day" data-k="cday">${esc(c.label)}</button>`}</span></div><p class="tos-error" data-complete-error role="alert" hidden></p></section>`;
    }
    async function completeDay(btn) {
      const c = opts.next && opts.next.complete; if (!c) return;
      const err = el.querySelector('[data-complete-error]');
      btn.disabled = true; btn.textContent = 'Saving…'; if (err) err.hidden = true;
      try { await settle(); await c.run(); c.completed = true; const box = el.querySelector('[data-complete-box]'); if (box) box.innerHTML = `<p class="tos-done-ok" role="status"><span aria-hidden="true">✓</span> ${esc(c.done_text || 'Done.')}</p>`; }
      catch (e) { btn.disabled = false; btn.textContent = c.label; if (err) { err.hidden = false; err.textContent = isReadOnlyError(e) ? 'Preview: days aren’t marked complete here.' : `${(e && e.message) || 'That didn’t save.'} Try again.`; } }
    }
    function commitmentForm() {
      const c = st.a.commitment; const F = def.commitment.fields;
      return `<section class="tos-commit" aria-labelledby="${uid}-cm-h"><p class="tos-kicker">Implementation Commitment</p><h3 id="${uid}-cm-h">${esc(def.commitment.question)}</h3>
<div class="tos-grid"><div class="tos-span2">${input(F.practice, 'cm', '', 'practice', c.practice, { placeholder: 'e.g. A weekly team alignment meeting' })}</div>
<fieldset class="tos-field"><legend>${esc(F.change)}</legend><div class="tos-seg">${def.commitment.changes.map(x => `<label><input type="radio" name="${uid}-change" ${B('cm', '', 'change', x.id)} value="${esc(x.id)}"${c.change === x.id ? ' checked' : ''}><span>${esc(x.label)}</span></label>`).join('')}</div></fieldset>
${select(F.owner, 'cm', '', 'owner', c.owner, memberOpts(), { blank: 'Choose…' })}${input(F.date, 'cm', '', 'date', c.date, { type: 'date' })}
<div class="tos-span2">${input(F.outcome, 'cm', '', 'outcome', c.outcome, { area: true, rows: 2 })}</div></div></section>`;
    }
    function renderDocument() {
      const a = st.a;
      const d = E.docData(def, a, related);
      const v = E.validateSubmit(def, a);
      const versions = a.versions.slice().reverse();
      frame(`<section class="tos-step tos-docview"><p class="tos-kicker">Your deliverable</p><h2 class="tos-title" tabindex="-1">${esc(def.output_title)}</h2>
<p class="tos-lead">Your team-facing operating system, built from your six steps. Your review stays private and isn’t included.</p>
${commitmentForm()}
${st.missing && st.missing.length ? `<div class="tos-missing" role="alert" tabindex="-1" data-missing><p>Before you save, finish:</p><ul>${st.missing.map(m => `<li>${esc(m.label)} ${m.step !== 'document' ? `<button type="button" class="tos-link" data-act="goto" data-view="${esc(m.step)}">Go to ${esc(stepDef(m.step).label)}</button>` : ''}</li>`).join('')}</ul></div>` : ''}
<div class="tos-doc-actions">${st.confirmSave ? `<div class="tos-confirm" role="alert"><p>Save this version to your Business Profile? It updates the Team Operating System in your profile for later days and your Week Two Systems Plan. Earlier versions stay in your version history. Your Role Architect, Decision Rights and other tools aren’t changed.</p><div class="tos-row"><button type="button" class="tos-btn tos-btn-primary" data-act="save-yes" data-k="save-yes">Yes, save to my Business Profile</button><button type="button" class="tos-btn tos-btn-secondary" data-act="cancel" data-k="save-no">Cancel</button></div></div>`
    : `<button type="button" class="tos-btn tos-btn-primary" data-act="save-profile" data-k="save-profile"${st.busy === 'save' ? ' disabled' : ''}>${st.busy === 'save' ? 'Saving…' : st.submitted ? 'Save changes to my Business Profile' : 'Save to Business Profile'}</button>`}
<button type="button" class="tos-btn tos-btn-secondary" data-act="pdf" data-k="pdf">Download PDF</button><button type="button" class="tos-btn tos-btn-secondary" data-act="word" data-k="word">Download Word</button><button type="button" class="tos-btn tos-btn-secondary" data-act="print" data-k="print">Print</button>
<button type="button" class="tos-btn tos-btn-ghost" data-act="goto" data-view="team" data-k="edit">Edit my system</button>${exitHref ? `<a class="tos-btn tos-btn-ghost" href="${esc(exitHref)}">Return to today’s curriculum</a>` : ''}</div>
${!v.complete && !st.missing ? `<p class="tos-help">Still to do before saving: ${esc(v.missing.map(m => m.label).join(' '))}</p>` : ''}
<article class="tos-doc" aria-label="${esc(def.output_title)}">${docHtml(def, d)}</article>
${versions.length ? `<section class="tos-versions"><h3>Version history</h3><ul>${versions.map((x, i) => `<li>${esc(date(x.at))} ${new Date(x.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}${x.note ? ` · ${esc(x.note)}` : ''}${i === 0 ? ` ${pill('Current')}` : ''}</li>`).join('')}</ul></section>` : ''}
${st.submitted && opts.next ? nextHtml(opts.next) : ''}</section>`);
    }
    async function saveProfile() {
      const v = E.validateSubmit(def, st.a);
      if (!v.complete) { st.missing = v.missing; st.confirmSave = false; render(); const m = el.querySelector('[data-missing]'); if (m) m.focus(); return; }
      st.missing = null; st.confirmSave = false; st.busy = 'save'; render();
      const first = !st.submitted;
      const before = st.a.versions.slice();
      st.a = E.saveVersion(def, st.a, related, first ? 'First version' : 'Updated');
      try {
        clearTimeout(save.debounce); save.dirty = false; await settle();
        await opts.adapter.submit(clone(E.normalize(def, st.a)));
        st.submitted = true; st.busy = null; setSave('saved');
        if (first) { st.view = 'done'; render(); focusTitle(); return; }
        render(); announce('Saved to your Business Profile.');
      } catch (e) {
        st.busy = null;
        if (isReadOnlyError(e)) { st.readOnly = true; if (first) { st.view = 'done'; render(); } else render(); return; }
        st.a.versions = before; st.missing = [{ label: (e && e.message) || 'That didn’t save. Try again.', step: 'document' }]; render();
      }
    }
    function renderDone() {
      const c = st.a.commitment;
      el.innerHTML = `<section class="tos-shell tos-done${reduced() ? '' : ' is-revealing'}"><div class="tos-done-mark" aria-hidden="true"><svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="24"/><path d="M15 27l7 7 15-16"/></svg></div>
<h2 class="tos-title" tabindex="-1">${esc(def.completion.title)}</h2>${def.completion.body.map(b => `<p class="tos-lead">${esc(b)}</p>`).join('')}
${c.practice ? `<div class="tos-done-card"><p class="tos-kicker">Your Small doable action this week</p><p class="tos-done-t">${esc((byId(def.commitment.changes, c.change) || { label: '' }).label)}: ${esc(c.practice)}</p><p class="tos-small">${c.owner ? esc(M(c.owner)) : ''}${c.date ? ` · by ${esc(date(c.date))}` : ''}</p>${c.outcome ? `<p class="tos-small">${esc(c.outcome)}</p>` : ''}</div>` : ''}
<p class="tos-small tos-muted">${esc(def.completion.toolkit)}</p>
<div class="tos-row">${exitHref ? `<a class="tos-btn tos-btn-primary" href="${esc(exitHref)}">Return to today’s curriculum</a>` : ''}<button type="button" class="tos-btn tos-btn-secondary" data-act="goto" data-view="document" data-k="viewdoc">View my Team Operating System</button></div>
${opts.next ? nextHtml(opts.next) : ''}<p class="tos-save" data-save role="status" aria-live="polite"></p>${sr}</section>`;
      setSave(st.readOnly ? 'readonly' : 'idle');
    }

    // ------------------------------------------------------------ downloads
    const fileName = (d, ext) => `${`${d.business} ${d.title}`.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'team-operating-system'}.${ext}`;
    function downloadBlob(blob, name) {
      const u = URL.createObjectURL(blob); const l = document.createElement('a'); l.href = u; l.download = name; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000);
    }
    function printHtml(html) {
      const w = root.open('', '_blank');
      if (!w) { downloadBlob(new Blob([html], { type: 'text/html' }), 'team-operating-system.html'); return; }
      w.document.open(); w.document.write(html); w.document.close(); w.focus(); setTimeout(() => { try { w.print(); } catch { /* closed */ } }, 300);
    }
    const plainPdf = s => String(s || '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/→/g, '->').replace(/[^\x09\x0a\x0d\x20-\x7e]/g, '');
    async function exportPdf(btn) {
      const d = E.docData(def, st.a, related);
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
        const lines = E.docText(def, st.a, related).split('\n');
        const S = def.document.sections.map((s, i) => `${i + 1}. ${s.label}`.toUpperCase());
        text(d.business, { size: 9, color: [91, 102, 112] });
        text(d.title, { size: 22, color: [19, 41, 61], gap: 2 });
        text(`Last updated ${date(d.updated_at || d.generated_at)}`, { size: 9, color: [91, 102, 112], gap: 8 });
        for (const l of lines.slice(3)) {
          if (!l.trim()) continue;
          const si = S.indexOf(l.trim());
          if (si >= 0) head(`${si + 1}. ${def.document.sections[si].label}`);
          else if (/^\s+/.test(l)) text(l.trim(), { indent: 14, size: 9.5, gap: 1 });
          else text(l, { gap: 2 });
        }
        doc.save(fileName(d, 'pdf'));
      } catch { printHtml(wrapDoc(def, d)); }
      btn.disabled = false; btn.textContent = 'Download PDF';
    }
    function exportWord() { const d = E.docData(def, st.a, related); downloadBlob(new Blob(['﻿', wrapDoc(def, d)], { type: 'application/msword' }), fileName(d, 'doc')); }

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
      const s = el.querySelector('[data-sugg]'); if (s) s.focus();
    }

    // ------------------------------------------------------------ input binding
    const memberF = id => st.a.team.members.find(m => m.id === id);
    const protoF = id => st.a.comms.protocols.find(p => p.id === id);
    const actF = id => st.a.rhythm.activities.find(x => x.id === id);
    const toggle = (xs, v, on) => { const i = xs.indexOf(v); if (on && i < 0) xs.push(v); if (!on && i >= 0) xs.splice(i, 1); };
    function channelValue(v) { const c = E.channels(def, st.a, related).find(x => x.id === v); return c ? { id: c.id, name: c.name } : null; }
    function findRec(scope, key) {
      if (scope === 'rc') return st.a.rhythm.check ? st.a.rhythm.check.recs.find(r => r.id === key) : null;
      const rv = st.a.review; if (!rv) return null;
      if (key === 'next') return rv.next;
      const [sec, ...rest] = key.split(':'); return (rv[sec] || []).find(r => r.id === rest.join(':')) || null;
    }
    // Returns true when the change needs a re-render (labels or lists elsewhere depend on it).
    function setValue(n) {
      const [scope, id, field] = n.dataset.b.split('|');
      const cb = n.type === 'checkbox'; const v = n.value;
      const a = st.a;
      if (scope === 'comp') {
        toggle(a.team.composition, v, n.checked);
        if (v === 'solo' && n.checked) a.team.composition = ['solo'];
        else if (v !== 'solo' && n.checked) toggle(a.team.composition, 'solo', false);
        return true;
      }
      if (scope === 'team') { a.team.other = v; return false; }
      if (scope === 'm') {
        const m = memberF(id); if (!m) return false;
        if (field === 'function') { const f = E.functions(related).find(x => x.id === v); m.function = f ? { id: f.id, name: f.name } : (m.function && m.function.id === v ? m.function : null); return true; }
        if (field === 'reports_to') { m.reports_to = v || null; return true; }
        m[field] = v; return ['type', 'horizon', 'status'].includes(field);
      }
      if (scope === 'p') {
        const p = protoF(id); if (!p) return false;
        if (field === 'channel') { if (v === '__new') { st.newCh = n.dataset.b; return true; } p.channel = channelValue(v); return false; }
        if (field === 'applies') { toggle(p.applies, v, n.checked); return true; }
        if (field === 'owner') { p.owner = v || null; return false; }
        p[field] = v; return field === 'response';
      }
      if (scope === 'bd') { a.comms.boundaries[id] = v; return false; }
      if (scope === 'x') {
        const x = actF(id); if (!x) return false;
        if (field === 'channel') { if (v === '__new') { st.newCh = n.dataset.b; return true; } x.channel = channelValue(v); return false; }
        if (field === 'required' || field === 'optional') { toggle(x[field], v, n.checked); if (field === 'required') toggle(x.optional, v, false); return true; }
        if (field === 'minutes') { const num = parseInt(v, 10); x.minutes = isFinite(num) && num >= 0 ? Math.min(num, 600) : null; return false; }
        if (field === 'owner') { x.owner = v || null; return true; }
        if (field === 'column') { st.a = E.moveActivity(def, a, id, v); return true; }
        x[field] = v; return field === 'format';
      }
      if (scope === 'ag') { const [xid, gid] = id.split(':'); const x = actF(xid); const g = x && x.agenda.find(q => q.id === gid); if (g) g.text = v; return false; }
      if (scope === 'acc') { a.accountability.answers[id] = v; if (!v.trim()) delete a.accountability.answers[id]; return false; }
      if (scope === 'proto') { if (a.accountability.protocol) { a.accountability.protocol.text = v; a.accountability.protocol.source = 'member'; } return false; }
      if (scope === 'lv') {
        const l = a.escalation.levels[id]; if (!l) return false;
        if (field === 'channel') { if (v === '__new') { st.newCh = n.dataset.b; return true; } l.channel = channelValue(v); return false; }
        if (field === 'notify') { toggle(l.notify, v, n.checked); return true; }
        if (field === 'decider') { l.decider = v || null; return true; }
        l[field] = v; return field === 'timeframe';
      }
      if (scope === 'tp') { const t = a.escalation.template.find(q => q.id === id); if (t) t.text = v; return false; }
      if (scope === 'cm') { a.commitment[field] = field === 'owner' ? v || null : v; return false; }
      if (scope === 'rc' || scope === 'rv') { const r = findRec(scope, id); if (r) r.edit = v; return false; }
      return cb;
    }
    function onInput(e) {
      const n = e.target;
      if (!n.dataset || !n.dataset.b || n.tagName === 'SELECT' || n.type === 'checkbox' || n.type === 'radio') return;
      setValue(n); changed({ wait: 700 });
    }
    function onChange(e) {
      const n = e.target;
      if (n.dataset && n.dataset.move) { st.a = E.moveActivity(def, st.a, n.dataset.move, n.value); changed(); rerender(); announce(`Moved to ${byId(def.columns, n.value).label}.`); return; }
      if (n.dataset && n.hasAttribute('data-libcol')) { st.libCol = n.value; st.libOpen = true; rerender(); return; }
      if (!n.dataset || !n.dataset.b) return;
      if (n.tagName === 'SELECT' || n.type === 'checkbox' || n.type === 'radio' || n.type === 'date' || n.type === 'number') {
        const re = setValue(n); changed(); if (re) rerender();
        if (st.newCh) { const f = el.querySelector('[data-new-ch]'); if (f) f.focus(); }
      }
    }
    function onToggle(e) {
      const d = e.target;
      if (d.dataset && d.dataset.lv) { if (d.open) st.openLv.add(d.dataset.lv); else st.openLv.delete(d.dataset.lv); }
      if (d.hasAttribute && d.hasAttribute('data-lib-panel')) st.libOpen = d.open;
    }
    function move(xs, id, dir) { const i = xs.findIndex(x => x.id === id); const j = i + dir; if (i < 0 || j < 0 || j >= xs.length) return false; [xs[i], xs[j]] = [xs[j], xs[i]]; return true; }
    function addActivity(libId, col, name) {
      const x = E.activityFrom(def, st.a, libId, col);
      if (name) x.name = name;
      st.a.rhythm.activities.push(x);
      st.a = E.moveActivity(def, st.a, x.id, x.column);
      st.sel = x.id; changed(); rerender();
      announce(`${x.name} added to ${byId(def.columns, x.column).label}.`);
      const h = el.querySelector('[data-cfg-title]'); if (h) h.focus();
    }

    async function onClick(e) {
      const b = e.target.closest && e.target.closest('[data-act]');
      if (!b || !el.contains(b) || b.disabled) return;
      const act = b.dataset.act; const id = b.dataset.id;
      const a = st.a;
      switch (act) {
        case 'retry': flush(); return;
        case 'goto': go(b.dataset.view); return;
        case 'next': a.done[b.dataset.step] = new Date().toISOString(); { const i = E.STEPS.indexOf(b.dataset.step); go(E.STEPS[i + 1] || 'document'); } return;
        case 'exit': await settle(); if (exitHref) { root.location.href = exitHref; return; } go('intro'); await settle(); announce('Saved. Come back anytime.'); return;
        case 'cancel': st.confirm = null; st.confirmSave = false; rerender(); return;
        case 'keep-ai': { const x = b.dataset.scope === 'p' ? protoF(id) : actF(id); if (x) x.ai = false; changed(); rerender(); return; }
        case 'pick': {
          const [scope, pid] = b.dataset.target.split('|');
          const cur = scope === 'bd' ? a.comms.boundaries[pid] || '' : a.accountability.answers[pid] || '';
          const v = b.dataset.v; const nv = !cur.trim() ? v : cur.includes(v) ? cur : `${cur.trim()}\n${v}`;
          if (scope === 'bd') a.comms.boundaries[pid] = nv; else a.accountability.answers[pid] = nv;
          changed(); rerender(); return;
        }
        // team
        case 'add-roles': st.a = E.addRoles(def, a, related, E.newRoles(def, a, related).map(r => r.id)); changed(); rerender(); announce('Added to your team board.'); return;
        case 'fn-owner': { const m = E.newMember(def, { title: `${b.dataset.name} owner`, function: { id, name: b.dataset.name }, status: 'planned', horizon: 'future', type: 'other' }); a.team.members.push(m); st.openM = m.id; changed(); rerender(); const f = el.querySelector(`[data-k="m|${CSS.escape(m.id)}|name"]`); if (f) f.focus(); return; }
        case 'm-add': case 'm-add-planned': { const m = E.newMember(def, act === 'm-add' ? {} : { status: 'planned', horizon: 'future', type: 'other' }); const o = E.ownerOf(a); if (o) m.reports_to = o.id; a.team.members.push(m); st.openM = m.id; changed(); rerender(); const f = el.querySelector(`[data-k="m|${CSS.escape(m.id)}|name"]`); if (f) f.focus(); return; }
        case 'm-edit': st.openM = st.openM === id ? null : id; rerender(); return;
        case 'm-up': case 'm-down': if (move(a.team.members, id, act === 'm-up' ? -1 : 1)) { changed(); rerender(); announce('Moved.'); } return;
        case 'm-remove': st.confirm = `m:${id}`; rerender(); { const y = el.querySelector('[data-k="m-rm-yes"]'); if (y) y.focus(); } return;
        case 'm-remove-yes': a.team.members = a.team.members.filter(m => m.id !== id); st.confirm = null; st.a = E.normalize(def, a); changed(); rerender(); announce('Removed.'); return;
        // communication
        case 'p-add': { const cat = (el.querySelector('[data-newcat]') || {}).value || 'custom'; const k = byId(def.comm_categories, cat); const p = E.normProtocol(def, { category: cat, name: k ? k.label : '', channel: k ? E.channelFor(def, a, related, cat) : null, response: k ? k.response : 'bd1', notes: k ? k.notes : '' }); a.comms.protocols.push(p); changed(); rerender(); const f = el.querySelector(`[data-k="p|${CSS.escape(p.id)}|name"]`); if (f) f.focus(); return; }
        case 'p-up': case 'p-down': if (move(a.comms.protocols, id, act === 'p-up' ? -1 : 1)) { changed(); rerender(); announce('Moved.'); } return;
        case 'p-remove': st.confirm = `p:${id}`; rerender(); return;
        case 'p-remove-yes': a.comms.protocols = a.comms.protocols.filter(p => p.id !== id); st.confirm = null; changed(); rerender(); announce('Deleted.'); return;
        case 'p-suggest': await runAssist('p-suggest', { action: 'protocols' }, s => { st.sugg = s && s.protocols ? s.protocols : []; }); return;
        case 'sugg-add': { const p = (st.sugg || []).find(x => x.id === id); if (p) { a.comms.protocols.push(p); st.sugg = st.sugg.filter(x => x.id !== id); } if (st.sugg && !st.sugg.length) st.sugg = null; changed(); rerender(); announce('Added.'); return; }
        case 'sugg-all': a.comms.protocols.push(...(st.sugg || [])); st.sugg = null; changed(); rerender(); announce('Added.'); return;
        case 'sugg-close': st.sugg = null; rerender(); return;
        case 'ch-add': {
          const name = (el.querySelector('[data-new-ch]') || {}).value || '';
          const r = E.addChannel(def, a, name); if (!r.channel) return;
          st.a = r.a; const [scope, tid, field] = b.dataset.key.split('|');
          const target = scope === 'p' ? protoF(tid) : scope === 'x' ? actF(tid) : scope === 'lv' ? st.a.escalation.levels[tid] : null;
          if (target) target[field] = r.channel;
          st.newCh = null; changed(); rerender(); announce(`${r.channel.name} added.`); return;
        }
        case 'ch-cancel': st.newCh = null; rerender(); return;
        // rhythm
        case 'sel': st.sel = st.sel === id ? null : id; st.agendaSug = null; st.confirm = null; rerender(); if (st.sel) { const h = el.querySelector('[data-cfg-title]'); if (h) { h.focus({ preventScroll: true }); if (h.scrollIntoView) h.scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' }); } } return;
        case 'sel-close': { const was = st.sel; st.sel = null; st.agendaSug = null; rerender(); const c = el.querySelector(`[data-k="sel-${CSS.escape(was || '')}"]`); if (c) c.focus(); return; }
        case 'col-add': st.libCol = b.dataset.to; st.libOpen = true; rerender(); { const p = el.querySelector('[data-lib-panel]'); if (p && p.scrollIntoView) p.scrollIntoView({ block: 'start', behavior: reduced() ? 'auto' : 'smooth' }); const s = el.querySelector('[data-libcol]'); if (s) s.focus({ preventScroll: true }); } return;
        case 'lib-add': addActivity(b.dataset.lib, b.dataset.to); return;
        case 'custom-add': { const n = (el.querySelector('[data-custom-name]') || {}).value || ''; const col = (el.querySelector('[data-custom-col]') || {}).value || 'weekly'; addActivity(null, col, n.trim() || 'New activity'); return; }
        case 'x-up': case 'x-down': {
          const x = actF(id); if (!x) return;
          const col = a.rhythm.activities.filter(v => v.column === x.column); const i = col.indexOf(x); const j = i + (act === 'x-up' ? -1 : 1);
          if (j < 0 || j >= col.length) return; st.a = E.moveActivity(def, a, id, x.column, j); changed(); rerender(); announce(`Moved to position ${j + 1}.`); return;
        }
        case 'x-dup': st.a = E.duplicateActivity(def, a, id); { const i = st.a.rhythm.activities.findIndex(v => v.id === id); st.sel = st.a.rhythm.activities[i + 1].id; } changed(); rerender(); announce('Duplicated.'); return;
        case 'x-remove': st.confirm = `x:${id}`; rerender(); return;
        case 'x-remove-yes': a.rhythm.activities = a.rhythm.activities.filter(v => v.id !== id); st.sel = null; st.confirm = null; changed(); rerender(); announce('Deleted.'); return;
        case 'ag-add': { const x = actF(id); if (!x || x.agenda.length >= def.limits.agenda) return; const g = { id: E.newId('ag'), text: '' }; x.agenda.push(g); rerender(); const f = el.querySelector(`[data-k="ag|${CSS.escape(`${id}:${g.id}`)}|text"]`); if (f) f.focus(); return; }
        case 'ag-up': case 'ag-down': { const x = actF(id); if (x && move(x.agenda, b.dataset.g, act === 'ag-up' ? -1 : 1)) { changed(); rerender(); } return; }
        case 'ag-remove': { const x = actF(id); if (x) { x.agenda = x.agenda.filter(g => g.id !== b.dataset.g); changed(); rerender(); announce('Removed.'); } return; }
        case 'ag-suggest': await runAssist('ag-suggest', { action: 'agenda', target_id: id }, (s, src) => { st.agendaSug = s && s.agenda ? { id, items: s.agenda, source: src } : null; }); return;
        case 'ag-use': { const x = actF(st.agendaSug && st.agendaSug.id); if (!x) return; const items = st.agendaSug.items.map(t => ({ id: E.newId('ag'), text: t })); x.agenda = (b.dataset.mode === 'append' ? x.agenda.concat(items) : items).slice(0, def.limits.agenda); st.agendaSug = null; changed(); rerender(); announce('Agenda updated.'); return; }
        case 'ag-dismiss': st.agendaSug = null; rerender(); return;
        case 'check': await runAssist('check', { action: 'rhythm_check' }, s => { if (s && s.check) st.a.rhythm.check = s.check; changed(); }); return;
        // recommendations (rhythm check and review)
        case 'rec-accept': case 'rec-save': {
          const scope = b.dataset.scope; const key = b.dataset.key;
          if (scope === 'rc') { const r = findRec('rc', key); if (r && r.fix && act === 'rec-accept') { st.a = E.applyRec(def, a, key); announce('Applied to your rhythm.'); } else if (r) { r.state = 'accepted'; } }
          else { const r = findRec('rv', key); if (r) r.state = 'accepted'; }
          st.editRec = null; changed(); rerender(); return;
        }
        case 'rec-edit': st.editRec = b.dataset.key; { const r = findRec(b.dataset.scope, b.dataset.key); if (r && !r.edit) r.edit = r.text; } rerender(); { const f = el.querySelector(`[data-k="${CSS.escape(`${b.dataset.scope}|${b.dataset.key}|edit`)}"]`); if (f) f.focus(); } return;
        case 'rec-dismiss': { const r = findRec(b.dataset.scope, b.dataset.key); if (r) r.state = 'dismissed'; st.editRec = null; changed(); rerender(); return; }
        case 'rec-undo': { const r = findRec(b.dataset.scope, b.dataset.key); if (r) r.state = 'open'; changed(); rerender(); return; }
        // accountability
        case 'stage': a.accountability.open = id; changed({ wait: 400 }); rerender(); { const h = el.querySelector('[data-stage-title]'); if (h && b.dataset.k !== `stage-${id}`) h.focus(); } return;
        case 'protocol': await runAssist('protocol', { action: 'protocol' }, (s, src) => {
          if (!s || !s.text) return;
          const pr = { text: s.text, source: src === 'ai' ? 'ai' : 'local', at: new Date().toISOString(), approved: false, sig: E.accountabilitySig(def, st.a) };
          if (st.a.accountability.protocol) st.protoSug = pr; else { st.a.accountability.protocol = pr; changed(); }
        }); return;
        case 'proto-replace': st.a.accountability.protocol = st.protoSug; st.protoSug = null; changed(); rerender(); announce('Protocol replaced.'); return;
        case 'proto-keep': st.protoSug = null; rerender(); return;
        case 'proto-approve': if (a.accountability.protocol) { a.accountability.protocol.approved = true; a.accountability.protocol.sig = E.accountabilitySig(def, a); } changed(); rerender(); announce('Protocol approved.'); return;
        case 'proto-unapprove': if (a.accountability.protocol) a.accountability.protocol.approved = false; changed(); rerender(); return;
        // escalation
        case 'ack': a.escalation.acks[b.dataset.key] = true; changed(); rerender(); announce('Kept as written.'); return;
        case 'lv-open': st.openLv.add(id); rerender(); { const d = el.querySelector(`[data-lv="${CSS.escape(id)}"]`); if (d) { const s = d.querySelector('summary'); if (s) s.focus(); } } return;
        case 'lv-ex': { const l = a.escalation.levels[id]; l.examples = l.examples ? `${l.examples.trim()}\n${b.dataset.v}` : b.dataset.v; changed(); rerender(); return; }
        case 'tp-add': { if (a.escalation.template.length >= 12) return; const t = { id: E.newId('tp'), text: '' }; a.escalation.template.push(t); rerender(); const f = el.querySelector(`[data-k="tp|${CSS.escape(t.id)}|text"]`); if (f) f.focus(); return; }
        case 'tp-up': case 'tp-down': if (move(a.escalation.template, id, act === 'tp-up' ? -1 : 1)) { changed(); rerender(); } return;
        case 'tp-remove': a.escalation.template = a.escalation.template.filter(t => t.id !== id); changed(); rerender(); announce('Removed.'); return;
        // review
        case 'review': await runAssist('review', { action: 'review' }, s => { if (s && s.review) { st.a.review = s.review; changed(); } }); { const h = el.querySelector('.tos-rv h3'); if (h) { h.setAttribute('tabindex', '-1'); h.focus(); } } return;
        case 'next-commit': { const nx = a.review && a.review.next; if (nx) { a.commitment.practice = (nx.edit || nx.text).slice(0, 200); if (!a.commitment.change) a.commitment.change = 'implement'; } changed(); go('document'); return; }
        // document
        case 'save-profile': { const v = E.validateSubmit(def, a); if (!v.complete) { st.missing = v.missing; render(); const m = el.querySelector('[data-missing]'); if (m) m.focus(); return; } st.missing = null; st.confirmSave = true; rerender(); const y = el.querySelector('[data-k="save-yes"]'); if (y) y.focus(); return; }
        case 'save-yes': await saveProfile(); return;
        case 'pdf': await exportPdf(b); return;
        case 'word': exportWord(); return;
        case 'print': printHtml(wrapDoc(def, E.docData(def, a, related))); return;
        case 'complete-day': await completeDay(b); return;
        default:
      }
    }

    // Drag and drop on the rhythm board (the Move to menu and the up / down buttons do the same without a pointer).
    let drag = null;
    function onDragStart(e) {
      const t = e.target.closest && e.target.closest('[data-drag-act],[data-drag-lib]'); if (!t) return;
      drag = t.dataset.dragAct ? { kind: 'act', id: t.dataset.dragAct } : { kind: 'lib', id: t.dataset.dragLib };
      e.dataTransfer.effectAllowed = drag.kind === 'act' ? 'move' : 'copy'; try { e.dataTransfer.setData('text/plain', drag.id); } catch { /* older browsers */ }
      t.classList.add('is-dragging');
    }
    function onDragOver(e) {
      if (!drag) return; const c = e.target.closest && e.target.closest('.tos-col[data-col]'); if (!c) return;
      e.preventDefault(); el.querySelectorAll('.tos-col.is-over').forEach(x => x !== c && x.classList.remove('is-over')); c.classList.add('is-over');
    }
    function onDrop(e) {
      if (!drag) return; const c = e.target.closest && e.target.closest('.tos-col[data-col]'); e.preventDefault();
      const d = drag; drag = null; if (!c) { rerender(); return; }
      const col = c.dataset.col;
      const card = e.target.closest('[data-act-id]');
      const inCol = st.a.rhythm.activities.filter(v => v.column === col && v.id !== d.id);
      const index = card && card.dataset.actId !== d.id ? inCol.findIndex(v => v.id === card.dataset.actId) : undefined;
      if (d.kind === 'act') { st.a = E.moveActivity(def, st.a, d.id, col, index); changed(); rerender(); announce(`Moved to ${byId(def.columns, col).label}.`); }
      else { const x = E.activityFrom(def, st.a, d.id, col); st.a.rhythm.activities.push(x); st.a = E.moveActivity(def, st.a, x.id, col, index); st.sel = x.id; changed(); rerender(); announce(`${x.name} added to ${byId(def.columns, col).label}.`); }
    }
    function onDragEnd() { drag = null; el.querySelectorAll('.is-dragging,.is-over').forEach(x => x.classList.remove('is-dragging', 'is-over')); }
    function onKey(e) {
      if (e.key === 'Enter' && e.target.matches && e.target.matches('[data-new-ch],[data-custom-name]')) { e.preventDefault(); const bt = e.target.closest('.tos-row,.tos-inline-add').querySelector('button'); if (bt) bt.click(); }
      if (e.key === 'Escape' && st.sel && e.target.closest && e.target.closest('[data-config]')) { const was = st.sel; st.sel = null; rerender(); const c = el.querySelector(`[data-k="sel-${CSS.escape(was)}"]`); if (c) c.focus(); }
    }

    // "Build an AI prompt": what the member has written so far, plus the question for this part.
    function aiPromptFor(key) {
      const P = def.ai_prompts && def.ai_prompts[key]; if (!P) return null;
      const d = E.docData(def, st.a, related);
      const ctx = [['Team', d.team.map(m => `${m.who} (${m.type}${m.function ? `, ${m.function}` : ''})`).join('\n')], ['Technology', E.channels(def, st.a, related).filter(c => c.source !== 'default').map(c => c.name).join(', ')]];
      if (key === 'boundaries') ctx.push(['Communication protocols', d.protocols.map(p => `${p.type}: ${p.channel || '?'}, ${p.response}`).join('\n')], ['My boundaries so far', d.boundaries.map(b => `${b.label}: ${b.text}`).join('\n')]);
      if (key === 'accountability') ctx.push(['My answers so far', def.accountability.stages.map(s => s.prompts.filter(p => st.a.accountability.answers[`${s.id}.${p.id}`]).map(p => `${s.label} · ${p.label}: ${st.a.accountability.answers[`${s.id}.${p.id}`]}`).join('\n')).filter(Boolean).join('\n')], ['Core values', (E.leadership(related) || { values: [] }).values.join(', ')]);
      if (key === 'escalation') ctx.push(['My decision rights', E.decisions(related).map(x => `${x.name} (${x.level})`).join('\n')], ['My escalation levels so far', d.escalation.map(l => `${l.label}: ${l.issues || ''}${l.examples.length ? ` (${l.examples.join('; ')})` : ''}`).join('\n')]);
      return { title: byId(def.steps, key === 'boundaries' ? 'comms' : key).label, prompt: AI.compose({ tool: def.title, task: P.task, business: d.business === 'Your business' ? null : d.business, context: ctx, ask: P.ask, format: P.format }) };
    }
    const detachAi = AI ? AI.attach(el, aiPromptFor) : () => {};
    el.addEventListener('input', onInput); el.addEventListener('change', onChange); el.addEventListener('click', onClick); el.addEventListener('toggle', onToggle, true);
    el.addEventListener('dragstart', onDragStart); el.addEventListener('dragover', onDragOver); el.addEventListener('drop', onDrop); el.addEventListener('dragend', onDragEnd); el.addEventListener('keydown', onKey);

    function render() {
      if (destroyed) return;
      st.a = E.normalize(def, st.a);
      if (st.sel && !st.a.rhythm.activities.some(x => x.id === st.sel)) st.sel = null;
      ({ intro: renderIntro, team: renderTeam, comms: renderComms, rhythm: renderRhythm, accountability: renderAccountability, escalation: renderEscalation, review: renderReview, document: renderDocument, done: renderDone }[st.view] || renderIntro)();
    }
    (async () => {
      try {
        const s = await opts.adapter.load();
        if (destroyed) return;
        st.a = E.normalize(def, s && s.answers ? s.answers : {});
        st.submitted = !!(s && s.submitted_at);
        const first = !st.a.seeded;
        if (first) st.a = E.seed(def, st.a, related);
        // From the Toolkit, a saved system opens on the document; otherwise pick up where they left off.
        st.view = entry === 'toolkit' && st.submitted ? 'document' : E.VIEWS.includes(st.a.view) && st.a.view !== 'done' ? st.a.view : 'intro';
        render();
        if (first) changed();
      } catch (e) {
        if (isReadOnlyError(e)) { st.readOnly = true; st.a = E.seed(def, st.a, related); render(); return; }
        el.innerHTML = `<div class="tos-error" role="alert"><p>${esc((e && e.message) || 'This tool couldn’t load.')}</p></div>`;
      }
    })();
    function destroy() {
      destroyed = true; detachAi(); clearTimeout(save.timer); clearTimeout(save.debounce);
      el.removeEventListener('input', onInput); el.removeEventListener('change', onChange); el.removeEventListener('click', onClick); el.removeEventListener('toggle', onToggle, true);
      el.removeEventListener('dragstart', onDragStart); el.removeEventListener('dragover', onDragOver); el.removeEventListener('drop', onDrop); el.removeEventListener('dragend', onDragEnd); el.removeEventListener('keydown', onKey);
    }
    return { destroy, getAnswers: () => clone(st.a), flush: settle };
  }

  // Admin: a member's Team Operating System, read-only (the private review isn't shown here either).
  function mountReadOnly(el, { definition: def, response, related, engine: eng } = {}) {
    const E = eng || engine();
    const resp = response || {};
    const a = E.normalize(def, resp.answers || {});
    const status = { not_started: 'Not started', in_progress: 'In progress', completed: 'Completed' }[resp.status] || resp.status || '';
    const p = E.progress(def, a);
    el.classList.add('tos', 'tos-readonly');
    el.innerHTML = `<p>${esc(def.title)} · version ${esc(resp.tool_version || def.version)} · <strong>${esc(status)}</strong> · ${esc(p.label)}${a.versions.length ? ` · ${plural(a.versions.length, 'saved version')}` : ''}</p>
${a.team.members.length || a.comms.protocols.length || a.rhythm.activities.length ? `<div class="tos-doc">${docHtml(def, E.docData(def, a, related || null))}</div>` : '<p class="tos-muted">Nothing yet.</p>'}`;
  }

  T.tools[ID] = { id: ID, schema_version: 1, mount, mountReadOnly };
})(typeof self !== 'undefined' ? self : this);
