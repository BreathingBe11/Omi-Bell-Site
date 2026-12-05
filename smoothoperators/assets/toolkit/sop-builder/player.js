/* Omi Toolkit · SOP Builder player (schema version 1).
   Dashboard + SOP Library (search, filters, cards or list) and Processes Needing Documentation → Create an SOP (Build From a
   Process · Talk It Out · Bring Your Own · Start from scratch) → the SOP editor (Edit with collapsible sections and step cards
   that can be added, duplicated, deleted, dragged or moved; Preview; Transferability Assessment with Improve and Reassess;
   the optional Handoff Test; Versions; Export to PDF, Word or a printable checklist). Autosaves. Opened from Day 11 it
   leads with today's one-SOP assignment; opened from the Toolkit it leads with the library.

   OmiToolkit.tools['sop-builder'].mount(el, { definition, adapter, related, next, loadPdf, entry: 'day' | 'toolkit' })
     speech? : a SpeechRecognition-compatible constructor to use instead of the browser's (e.g. a host's own dictation)
     adapter: load() · save(answers) · submit(answers) · assist(req)? · synthesize()?
   OmiToolkit.tools['sop-builder'].mountReadOnly(el, { definition, response, related }) */
(function (root) {
  'use strict';
  const T = (root.OmiToolkit = root.OmiToolkit || {});
  T.tools = T.tools || {};
  const ID = 'sop-builder';
  const engine = () => (T.engines || {})[ID];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clone = o => JSON.parse(JSON.stringify(o == null ? {} : o));
  const isReadOnlyError = e => e && (e.code === 'read_only' || e.code === 'preview_read_only');
  const reduced = () => !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const plural = (n, w, p) => `${n} ${n === 1 ? w : p || `${w}s`}`;
  const date = iso => (iso ? new Date(String(iso).length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '—');
  const PROFILE_SOURCES = ['Role Architect', 'Tech Model Canvas', 'Business Function Map', 'Business Process Mapper', 'Decision Rights', 'Working Standards'];
  let seq = 0;

  const ICONS = {
    plus: '<path d="M12 5v14M5 12h14"/>', up: '<path d="M12 19V5M6 11l6-6 6 6"/>', down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', grip: '<circle cx="9" cy="6" r="1.3"/><circle cx="15" cy="6" r="1.3"/><circle cx="9" cy="12" r="1.3"/><circle cx="15" cy="12" r="1.3"/><circle cx="9" cy="18" r="1.3"/><circle cx="15" cy="18" r="1.3"/>',
    map: '<path d="M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2z"/><path d="M9 4v14M15 6v14"/>', mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    doc: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>', pen: '<path d="M4 20l4-1 11-11-3-3L5 16z"/>', link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6"/>',
  };
  const icon = k => `<svg class="sop-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[k] || ICONS.plus}</svg>`;

  function mount(el, opts) {
    const E = opts.engine || engine();
    if (!E) throw new Error('Load engine.js before player.js');
    const def = opts.definition;
    const related = opts.related || null;
    const connected = !!(related && related.profile);
    const entry = opts.entry === 'toolkit' ? 'toolkit' : 'day';
    const uid = `sop${++seq}`;
    const F = def.fields;
    const st = { a: E.normalize(def, {}), view: 'library', tab: 'library', sopTab: 'edit', open: new Set(['general', 'steps']), openSteps: new Set(), libView: 'cards',
      filter: { q: '', fn: '', role: '', status: '', proc: '', archived: false }, confirm: null, busy: null, readOnly: false, submitted: false, improve: null, undo: null, flash: null,
      draft: { talk: '', import: '', name: '' }, pickProc: null, pickVersion: 'current', whoMode: {}, assessment: null, aiTried: null, listening: false };
    const save = { inflight: null, dirty: false, attempt: 0, timer: null, debounce: null, status: 'idle' };
    let destroyed = false; let recog = null;
    el.classList.add('sop');
    el.innerHTML = '<p class="sop-muted" role="status">Loading…</p>';
    const sop = () => st.a.sops.find(s => s.id === st.a.active) || null;
    const stamp = s => { if (s) s.updated_at = new Date().toISOString(); };
    const W = w => E.whoText(def, st.a, related, w);
    const exitHref = opts.next && opts.next.actions && opts.next.actions[0] ? opts.next.actions[0].href : null;
    const sr = '<p class="sop-sr" role="status" aria-live="polite" data-announce></p>';
    const lab = path => (F[path] || {}).label || path;
    const AI = T.aiPrompt || null;

    // ------------------------------------------------------------ saving
    function setSave(status) {
      save.status = status;
      el.querySelectorAll('[data-save]').forEach(box => {
        box.className = `sop-save sop-save-${status}`;
        box.innerHTML = esc({ idle: '', saving: 'Saving…', saved: 'All changes saved.', error: 'Your last change didn’t save. ', readonly: 'Preview: changes aren’t saved.' }[status]) + (status === 'error' ? '<button type="button" class="sop-link" data-act="retry">Retry now</button>' : '');
      });
    }
    function changed({ wait = 0, touch = true } = {}) {
      if (st.readOnly) { setSave('readonly'); return; }
      if (touch) stamp(sop());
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
    function focusTitle() { const h = el.querySelector('.sop-title'); if (h) h.focus({ preventScroll: true }); if (el.scrollIntoView) el.scrollIntoView({ block: 'start', behavior: reduced() ? 'auto' : 'smooth' }); }
    function rerender() {
      const ae = document.activeElement;
      const k = ae && el.contains(ae) && ae.getAttribute('data-k');
      let caret = null; try { if (k && typeof ae.selectionStart === 'number') caret = [ae.selectionStart, ae.selectionEnd]; } catch { /* not a text field */ }
      const y = root.scrollY; render(); if (root.scrollTo && typeof y === 'number') root.scrollTo(0, y);
      if (k) { const n = el.querySelector(`[data-k="${CSS.escape(k)}"]`); if (n) { n.focus({ preventScroll: true }); if (caret) { try { n.setSelectionRange(caret[0], caret[1]); } catch { /* not a text field */ } } } }
    }
    function go(view, { focus = true } = {}) { st.view = view; st.a.view = view === 'done' ? 'library' : view; st.confirm = null; st.improve = null; changed({ wait: 400, touch: false }); render(); if (focus) focusTitle(); }
    function openSop(id, tab) { st.a.active = id; st.sopTab = tab || 'edit'; st.assessment = null; st.improve = null; st.undo = null; go('sop'); }
    function put(s) { const i = st.a.sops.findIndex(x => x.id === s.id); if (i >= 0) st.a.sops[i] = s; else st.a.sops.push(s); }
    function getPath(s, path) { const [a, b] = path.split('.'); return s[a] ? s[a][b] : undefined; }
    function setPath(s, path, v) { const [a, b] = path.split('.'); s[a][b] = v; if (s.ai[path]) delete s.ai[path]; }

    // ------------------------------------------------------------ shared bits
    const chip = (t, cls) => `<span class="sop-pill${cls ? ` ${cls}` : ''}">${esc(t)}</span>`;
    function sourceNote(s, path) {
      const src = s.src[path]; const ai = s.ai[path];
      if (!src && !ai) return '';
      const prof = PROFILE_SOURCES.includes(src);
      return `<p class="sop-src${prof ? ' is-profile' : ''}">${prof ? `Connected to your Business Profile: populated from ${esc(src)}.` : src ? `From ${esc(src.charAt(0).toLowerCase() + src.slice(1))}.` : ''}${ai ? ` <span class="sop-ai-tag">AI draft</span> <button type="button" class="sop-link" data-act="confirm-ai" data-path="${esc(path)}" data-k="cai-${esc(path)}">Looks right</button>` : ''}</p>`;
    }
    function textField(s, path, { area = true, rows = 3 } = {}) {
      const f = F[path] || {}; const v = getPath(s, path) || ''; const fid = `${uid}-${path.replace('.', '-')}`;
      return `<div class="sop-field${s.ai[path] ? ' is-ai' : ''}"><label for="${fid}">${esc(f.label)}</label>${f.help ? `<span class="sop-help" id="${fid}-h">${esc(f.help)}</span>` : ''}
${area ? `<textarea id="${fid}" rows="${rows}" data-f="${esc(path)}" data-k="f-${esc(path)}" placeholder="${esc(f.placeholder || '')}"${f.help ? ` aria-describedby="${fid}-h"` : ''}>${esc(v)}</textarea>` : `<input id="${fid}" type="text" value="${esc(v)}" data-f="${esc(path)}" data-k="f-${esc(path)}" placeholder="${esc(f.placeholder || '')}"${f.help ? ` aria-describedby="${fid}-h"` : ''}>`}
${sourceNote(s, path)}</div>`;
    }
    const whoVal = w => (!w || !w.kind ? '' : w.kind === 'me' ? 'me' : w.kind === 'role' ? `r:${w.id}` : '__person');
    function whoSelect(target, w, label, { help = '', src = '' } = {}) {
      const R = E.roles(def, st.a, related);
      const fid = `${uid}-w-${target.replace(/[^a-z0-9_-]/gi, '-')}`;
      const mode = st.whoMode[target] || (w && w.kind === 'person' ? 'person' : null);
      const inList = w && w.kind === 'role' && R.some(r => r.id === w.id);
      return `<div class="sop-field sop-who"><label for="${fid}">${esc(label)}</label>${help ? `<span class="sop-help">${esc(help)}</span>` : ''}
<select id="${fid}" data-who="${esc(target)}" data-k="w-${esc(target)}"><option value="">Not set</option><option value="me"${w && w.kind === 'me' ? ' selected' : ''}>You (business owner)</option>
${R.length ? `<optgroup label="${connected ? 'Your roles (Role Architect)' : 'Your roles'}">${R.map(r => `<option value="r:${esc(r.id)}"${w && w.kind === 'role' && w.id === r.id ? ' selected' : ''}>${esc(r.title)}${r.person ? ` (${esc(r.person)})` : ''}</option>`).join('')}</optgroup>` : ''}
${w && w.kind === 'role' && !inList ? `<option value="r:${esc(w.id)}" selected>${esc(w.label)} (no longer in your roles)</option>` : ''}
<option value="__person"${mode === 'person' ? ' selected' : ''}>A named person…</option><option value="__new"${mode === 'new' ? ' selected' : ''}>+ Add a new role…</option></select>
${mode === 'person' ? `<input type="text" aria-label="${esc(label)}: person’s name" placeholder="Their name" value="${esc(w && w.kind === 'person' ? w.name : '')}" data-who-name="${esc(target)}" data-k="wn-${esc(target)}">` : ''}
${mode === 'new' ? `<span class="sop-inline"><input type="text" aria-label="New role title" placeholder="e.g. Client Success Coordinator" data-new-role="${esc(target)}" data-k="nr-${esc(target)}"><button type="button" class="sop-btn sop-btn-sm sop-btn-secondary" data-act="add-role" data-target="${esc(target)}" data-k="nrb-${esc(target)}">Add role</button></span><span class="sop-help">New roles are saved with your SOPs and listed as proposed additions in your Business Profile.</span>` : ''}
${src}</div>`;
    }
    function whoGet(s, target) { if (target.startsWith('st:')) { const x = s.steps.find(y => y.id === target.slice(3)); return x ? x.who : {}; } return getPath(s, target); }
    function whoSet(s, target, w) {
      if (target.startsWith('st:')) { const x = s.steps.find(y => y.id === target.slice(3)); if (x) x.who = w; s.general.roles = mergeRoles(s); return; }
      setPath(s, target, w);
      if (target === 'general.owner' && s.src['general.owner']) delete s.src['general.owner'];
    }
    // Roles listed in General: kept in sync with the people on the steps, plus any added directly.
    function mergeRoles(s) { const out = []; for (const w of [...s.general.roles, ...s.steps.map(x => x.who)].filter(E.hasWho)) if (!out.some(y => E.whoKey(y) === E.whoKey(w))) out.push(w); return out; }
    function techPicker(s, target, chosen) {
      const all = E.techs(def, st.a, related);
      const ids = new Set(chosen.map(t => t.id));
      const shown = all.filter(t => ids.has(t.id) || all.length <= 24 || target === 'start');
      return `<fieldset class="sop-field sop-techs"><legend>${esc(target === 'start' ? lab('start.techs') : lab('step.techs'))}</legend>
${connected && all.some(t => t.source === 'Tech Model Canvas') && target === 'start' ? '<span class="sop-help">From your Tech Model Canvas.</span>' : ''}
<div class="sop-chips">${shown.map(t => `<label class="sop-chk"><input type="checkbox" data-tech="${esc(target)}" value="${esc(t.id)}"${ids.has(t.id) ? ' checked' : ''} data-k="t-${esc(target)}-${esc(t.id)}"> ${esc(t.name)}</label>`).join('')}${chosen.filter(t => !all.some(x => x.id === t.id)).map(t => `<label class="sop-chk"><input type="checkbox" data-tech="${esc(target)}" value="${esc(t.id)}" checked data-k="t-${esc(target)}-${esc(t.id)}"> ${esc(t.name)}</label>`).join('')}</div>
<span class="sop-inline"><input type="text" aria-label="Add technology" placeholder="Add a tool" data-tech-new="${esc(target)}" data-k="tn-${esc(target)}"><button type="button" class="sop-btn sop-btn-sm sop-btn-secondary" data-act="add-tech" data-target="${esc(target)}" data-k="tnb-${esc(target)}">Add</button></span></fieldset>`;
    }
    function nextHtml(nx) {
      const c = nx && nx.complete; if (!c) return '';
      const done = `<p class="sop-done-ok" role="status"><span aria-hidden="true">✓</span> ${esc(c.done_text || 'Done.')}</p>`;
      return `<section class="sop-next"><p>When you’re ready, finish the rest of today’s lesson, then mark the day complete.</p><div class="sop-row"><span data-complete-box>${c.completed ? done : `<button type="button" class="sop-btn sop-btn-primary" data-act="complete-day" data-k="cday">${esc(c.label)}</button>`}</span></div><p class="sop-error" data-complete-error role="alert" hidden></p></section>`;
    }
    async function completeDay(btn) {
      const c = opts.next && opts.next.complete; if (!c) return;
      const err = el.querySelector('[data-complete-error]');
      btn.disabled = true; btn.textContent = 'Saving…'; if (err) err.hidden = true;
      try { await settle(); await c.run(); c.completed = true; const box = el.querySelector('[data-complete-box]'); if (box) box.innerHTML = `<p class="sop-done-ok" role="status"><span aria-hidden="true">✓</span> ${esc(c.done_text || 'Done.')}</p>`; }
      catch (e) { btn.disabled = false; btn.textContent = c.label; if (err) { err.hidden = false; err.textContent = isReadOnlyError(e) ? 'Preview: days aren’t marked complete here.' : `${(e && e.message) || 'That didn’t save.'} Try again.`; } }
    }

    // ------------------------------------------------------------ dashboard + library
    function renderLibrary() {
      const L = def.library;
      const d = E.dashboard(def, st.a, related);
      const all = st.a.sops.map(s => E.summary(def, st.a, related, s));
      const f = st.filter; const q = f.q.trim().toLowerCase();
      const list = all.filter(s => (f.archived ? true : s.status !== 'archived') && (!f.fn || s.function_id === f.fn) && (!f.role || s.role_keys.includes(f.role)) && (!f.status || s.status === f.status)
        && (!f.proc || s.process_id === f.proc) && (!q || `${s.title} ${s.code} ${s.process || ''} ${s.function || ''}`.toLowerCase().includes(q)));
      const fns = [...new Map(all.filter(s => s.function_id).map(s => [s.function_id, s.function])).entries()];
      const procs = [...new Map(all.filter(s => s.process_id).map(s => [s.process_id, s.process])).entries()];
      const roleOpts = []; for (const s of st.a.sops) for (const w of [s.general.owner, ...E.responsible(def, s)].filter(E.hasWho)) if (!roleOpts.some(r => r[0] === E.whoKey(w))) roleOpts.push([E.whoKey(w), W(w)]);
      const needs = E.processesNeeding(def, st.a, related);
      const day11Done = !!st.a.day11;
      const tile = (n, label, id, help) => `<div class="sop-tile${id === 'due' && n ? ' is-warn' : ''}"><p class="sop-tile-n">${n}</p><p class="sop-tile-l">${esc(label)}</p>${help ? `<p class="sop-tile-h">${esc(help)}</p>` : ''}</div>`;
      const card = s => `<li class="sop-card${s.status === 'archived' ? ' is-archived' : ''}"><p class="sop-card-code">${esc(s.code)} · ${esc(s.version)}</p><h3><button type="button" class="sop-card-open" data-act="open" data-id="${esc(s.id)}" data-k="open-${esc(s.id)}">${esc(s.title)}</button></h3>
<div class="sop-row sop-card-pills">${chip(s.status_label, `is-${s.status}`)}${s.tested ? chip('Tested', 'is-tested') : ''}${s.complete ? '' : chip('Not complete yet', 'sop-pill-soft')}${s.due ? chip(s.notices ? 'Review suggested' : 'Due for review', 'is-due') : ''}${s.score !== null ? chip(`${s.score} · ${s.band}`, 'sop-pill-soft') : ''}</div>
<dl class="sop-facts"><div><dt>Business function</dt><dd>${esc(s.function || '—')}</dd></div><div><dt>Responsible</dt><dd>${esc(s.roles.slice(0, 2).join(', ') || '—')}${s.roles.length > 2 ? ` +${s.roles.length - 2}` : ''}</dd></div><div><dt>Process</dt><dd>${esc(s.process || '—')}</dd></div>
<div><dt>Last updated</dt><dd>${esc(date(s.updated_at))}</dd></div><div><dt>Next review</dt><dd>${esc(s.next_review ? date(s.next_review) : '—')}</dd></div></dl>
${st.confirm === `del:${s.id}` ? `<div class="sop-confirm" role="group" aria-label="Delete ${esc(s.title)}?"><p>Delete <strong>${esc(s.title)}</strong> and its versions? This can’t be undone. Archiving keeps it out of the way instead.</p><div class="sop-row"><button type="button" class="sop-btn sop-btn-sm sop-btn-danger" data-act="del-yes" data-id="${esc(s.id)}" data-k="dy-${esc(s.id)}">Delete it</button><button type="button" class="sop-btn sop-btn-sm sop-btn-secondary" data-act="del-no" data-k="dn">Keep it</button></div></div>`
    : `<div class="sop-row"><button type="button" class="sop-btn sop-btn-sm sop-btn-secondary" data-act="open" data-id="${esc(s.id)}" data-k="op2-${esc(s.id)}">Open</button><button type="button" class="sop-link" data-act="dup" data-id="${esc(s.id)}" data-k="dup-${esc(s.id)}">Duplicate</button>${s.status === 'archived' ? `<button type="button" class="sop-link" data-act="unarchive" data-id="${esc(s.id)}" data-k="ua-${esc(s.id)}">Restore</button>` : `<button type="button" class="sop-link" data-act="archive" data-id="${esc(s.id)}" data-k="ar-${esc(s.id)}">Archive</button>`}<button type="button" class="sop-link" data-act="del" data-id="${esc(s.id)}" data-k="del-${esc(s.id)}">Delete</button></div>`}</li>`;
      const table = `<div class="sop-tablewrap"><table class="sop-table"><caption class="sop-sr">Your SOPs</caption><thead><tr><th scope="col">SOP</th><th scope="col">Function</th><th scope="col">Responsible</th><th scope="col">Process</th><th scope="col">Status</th><th scope="col">Version</th><th scope="col">Updated</th><th scope="col">Next review</th></tr></thead><tbody>${list.map(s => `<tr><th scope="row"><button type="button" class="sop-link" data-act="open" data-id="${esc(s.id)}" data-k="lo-${esc(s.id)}">${esc(s.title)}</button><br><span class="sop-small sop-muted">${esc(s.code)}</span></th><td>${esc(s.function || '—')}</td><td>${esc(s.roles.slice(0, 2).join(', ') || '—')}</td><td>${esc(s.process || '—')}</td><td>${esc(s.status_label)}${s.tested ? ' · Tested' : ''}${s.due ? ' · <strong>Review</strong>' : ''}</td><td>${esc(s.version)}</td><td>${esc(date(s.updated_at))}</td><td>${esc(s.next_review ? date(s.next_review) : '—')}</td></tr>`).join('')}</tbody></table></div>`;
      const needsList = needs.length ? `<ol class="sop-needs">${needs.map(n => `<li class="sop-need${n.recommended ? ' is-rec' : ''}"><div><h3>${esc(n.name)} ${n.recommended ? chip('Recommended first', 'is-rec') : ''}</h3><p class="sop-small sop-muted">${esc([n.function, n.owner ? `Owner: ${n.owner}` : '', n.steps ? plural(n.steps, 'step') : ''].filter(Boolean).join(' · '))}</p>
${n.why.length ? `<ul class="sop-why">${n.why.map(w => `<li>${esc(w.text)}</li>`).join('')}</ul>` : ''}</div>
<div class="sop-need-act">${n.draft_sop_id ? `<button type="button" class="sop-btn sop-btn-sm sop-btn-secondary" data-act="open" data-id="${esc(n.draft_sop_id)}" data-k="nd-${esc(n.id)}">Continue its SOP</button>` : n.has_outline ? `<button type="button" class="sop-btn sop-btn-sm sop-btn-primary" data-act="from-process" data-id="${esc(n.id)}" data-k="np-${esc(n.id)}">Create its SOP</button>` : '<span class="sop-small sop-muted">Finish its map on Day 10 first.</span>'}</div></li>`).join('')}</ol>`
        : `<p class="sop-empty">${connected && E.processes(related).length ? 'Every process you mapped has a completed, active SOP.' : 'Processes you map in the Business Process Mapper (Day 10) appear here until each has a completed, active SOP.'}</p>`;
      el.innerHTML = `<section class="sop-lib">
<p class="sop-kicker">${entry === 'toolkit' ? 'Smooth Operators Toolkit · SOP Builder' : `${esc(def.title)} · Day ${def.curriculum.day} · ${esc(def.curriculum.title)}`}</p>
${entry === 'day' && !day11Done ? `<div class="sop-day" role="note"><h2 class="sop-day-t">${esc(def.day_intro.title)}</h2>${def.day_intro.body.map(b => `<p>${esc(b)}</p>`).join('')}</div>` : ''}
<h2 class="sop-title" tabindex="-1">${esc(L.title)}</h2><p class="sop-lead">${esc(entry === 'toolkit' ? L.toolkit_lead : L.lead)}</p>
<div class="sop-tiles" role="list" aria-label="Your SOP library at a glance">${[['total', d.total], ['completed', d.completed], ['in_progress', d.in_progress], ['undocumented', d.undocumented], ['due', d.due]].map(([id, n]) => { const m = def.metrics.find(x => x.id === id); return `<div role="listitem">${tile(n, m.label, id)}</div>`; }).join('')}</div>
<div class="sop-row sop-lib-top"><button type="button" class="sop-btn sop-btn-primary" data-act="create" data-k="create">${icon('plus')} ${esc(L.cta)}</button>${entry === 'day' && day11Done ? '<p class="sop-small sop-ok">✓ Day 11’s SOP is saved. Keep building your library anytime.</p>' : ''}</div>
<div class="sop-tabs" role="tablist" aria-label="Library views"><button type="button" role="tab" id="${uid}-tl" aria-selected="${st.tab === 'library'}" aria-controls="${uid}-pl" data-act="tab" data-tab="library" data-k="tab-l">SOP Library (${d.total})</button><button type="button" role="tab" id="${uid}-tn" aria-selected="${st.tab === 'needs'}" aria-controls="${uid}-pn" data-act="tab" data-tab="needs" data-k="tab-n">Processes Needing Documentation (${needs.length})</button></div>
${st.tab === 'library' ? `<div role="tabpanel" id="${uid}-pl" aria-labelledby="${uid}-tl">${st.a.sops.length ? `<div class="sop-filters">
<label class="sop-field sop-inline-f"><span>Search</span><input type="search" value="${esc(f.q)}" placeholder="Name, number, process" data-filter="q" data-k="fq"></label>
<label class="sop-field sop-inline-f"><span>Business function</span><select data-filter="fn" data-k="ff"><option value="">All</option>${fns.map(([id, n]) => `<option value="${esc(id)}"${f.fn === id ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
<label class="sop-field sop-inline-f"><span>Responsible role</span><select data-filter="role" data-k="fr"><option value="">All</option>${roleOpts.map(([k, n]) => `<option value="${esc(k)}"${f.role === k ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
<label class="sop-field sop-inline-f"><span>Status</span><select data-filter="status" data-k="fs"><option value="">All</option>${def.statuses.map(x => `<option value="${x.id}"${f.status === x.id ? ' selected' : ''}>${esc(x.label)}</option>`).join('')}</select></label>
<label class="sop-field sop-inline-f"><span>Process</span><select data-filter="proc" data-k="fp"><option value="">All</option>${procs.map(([id, n]) => `<option value="${esc(id)}"${f.proc === id ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
<label class="sop-chk"><input type="checkbox" data-filter="archived"${f.archived ? ' checked' : ''} data-k="fa"> Show archived</label>
<div class="sop-seg" role="group" aria-label="Show SOPs as"><button type="button" data-act="lv" data-v="cards" aria-pressed="${st.libView === 'cards'}" data-k="lvc">Cards</button><button type="button" data-act="lv" data-v="list" aria-pressed="${st.libView === 'list'}" data-k="lvl">List</button></div></div>
${list.length ? (st.libView === 'cards' ? `<ul class="sop-cards">${list.map(card).join('')}</ul>` : table) : '<p class="sop-muted">No SOPs match these filters.</p>'}` : `<p class="sop-empty">${esc(L.empty)}</p>`}</div>`
    : `<div role="tabpanel" id="${uid}-pn" aria-labelledby="${uid}-tn"><p class="sop-lead sop-small">Processes from your Business Process Mapper without a completed, active SOP. ${needs.some(n => n.recommended) ? 'The ones marked “Recommended first” happen often, touch revenue or clients, or depend on you, based on your Business Profile.' : ''}</p>${needsList}</div>`}
${entry === 'day' && day11Done && opts.next ? nextHtml(opts.next) : ''}
<p class="sop-save" data-save role="status" aria-live="polite"></p></section>${sr}`;
      setSave(st.readOnly ? 'readonly' : save.status === 'error' ? 'error' : 'idle');
    }

    // ------------------------------------------------------------ create
    function renderCreate() {
      const P = E.processes(related);
      el.innerHTML = `<section class="sop-create"><p class="sop-crumb"><button type="button" class="sop-link" data-act="library" data-k="lib">← SOP Library</button></p>
<p class="sop-kicker">Create an SOP</p><h2 class="sop-title" tabindex="-1">How would you like to start?</h2><p class="sop-lead">Choose the way that’s easiest for you. Whichever you pick, you’ll review and edit everything before it’s saved as your SOP.</p>
<ul class="sop-paths">${def.pathways.map(p => { const off = false; return `<li class="sop-path${off ? ' is-off' : ''}"><p class="sop-kicker">${esc(p.kicker)}</p><h3>${icon({ process: 'map', talk: 'mic', import: 'doc' }[p.id])} ${esc(p.label)}</h3><p>${esc(p.body)}</p>
${off ? `<p class="sop-small sop-muted">${connected ? 'You haven’t mapped a process yet. Map one in the Business Process Mapper (Day 10), or choose another way.' : 'Available when your Business Process Mapper is connected.'}</p>` : `<button type="button" class="sop-btn sop-btn-secondary" data-act="path" data-path="${p.id}" data-k="path-${p.id}">${esc(p.label)}</button>`}</li>`; }).join('')}</ul>
<p class="sop-scratch"><button type="button" class="sop-link" data-act="path" data-path="scratch" data-k="path-scratch">${esc(def.scratch.label)}</button> <span class="sop-muted sop-small">${esc(def.scratch.body)}</span></p></section>${sr}`;
    }
    function renderProcessPick() {
      const P = E.processes(related);
      if (!P.length) st.pickProc = '__new';
      const sel = st.pickProc && P.find(p => p.id === st.pickProc);
      const isNew = st.pickProc === '__new';
      el.innerHTML = `<section class="sop-create"><p class="sop-crumb"><button type="button" class="sop-link" data-act="create" data-k="back-create">← Ways to start</button></p>
<p class="sop-kicker">Option A · Build From a Process</p><h2 class="sop-title" tabindex="-1">Which process should become an SOP?</h2><p class="sop-lead">${P.length ? 'Choose a process you mapped and its steps, roles, technology, handoffs and decision points come with it. Or add one you haven’t mapped yet.' : 'You haven’t mapped a process in the Business Process Mapper yet. Name the process you want to document and start from there.'}</p>
<fieldset class="sop-field"><legend>${P.length ? 'Your processes' : 'Your process'}</legend><div class="sop-radios">${P.map(p => `<label class="sop-radio"><input type="radio" name="${uid}-proc" value="${esc(p.id)}" data-pick-proc${st.pickProc === p.id ? ' checked' : ''} data-k="pp-${esc(p.id)}"><span><strong>${esc(p.name)}</strong><span class="sop-small sop-muted"> ${esc([p.function && p.function.name, p.current_steps ? plural(p.current_steps, 'step') : '', p.status_label].filter(Boolean).join(' · '))}</span></span></label>`).join('')}
<label class="sop-radio"><input type="radio" name="${uid}-proc" value="__new" data-pick-proc${isNew ? ' checked' : ''} data-k="pp-new"><span><strong>A process I haven’t mapped yet</strong><span class="sop-small sop-muted"> Not on the list? Add it here.</span></span></label></div></fieldset>
${isNew ? `<div class="sop-field"><label for="${uid}-np">What’s the process called?</label><span class="sop-help" id="${uid}-np-h">For example: Weekly payroll, Refund requests, Posting to social media. It’s saved with your SOPs; you can map it in the Business Process Mapper anytime.</span><input id="${uid}-np" type="text" value="${esc(st.draft.procName || '')}" data-new-proc data-k="np" aria-describedby="${uid}-np-h" placeholder="Name the process"></div>
<p class="sop-error" data-error role="alert" hidden></p>
<p class="sop-small">How would you like to write it?</p>
<div class="sop-actions"><button type="button" class="sop-btn sop-btn-primary" data-act="new-proc" data-how="talk" data-k="npt">${icon('mic')} Talk it through</button><button type="button" class="sop-btn sop-btn-secondary" data-act="new-proc" data-how="blank" data-k="npb">Start with a blank SOP</button></div></section>${sr}` : ''}
${sel && sel.sop && sel.sop.future ? `<fieldset class="sop-field"><legend>Which version?</legend><div class="sop-radios"><label class="sop-radio"><input type="radio" name="${uid}-ver" value="current" data-pick-ver${st.pickVersion === 'current' ? ' checked' : ''} data-k="pv-c"><span><strong>The way it runs today</strong> <span class="sop-small sop-muted">(current state)</span></span></label><label class="sop-radio"><input type="radio" name="${uid}-ver" value="future" data-pick-ver${st.pickVersion === 'future' ? ' checked' : ''} data-k="pv-f"><span><strong>Your improved design</strong> <span class="sop-small sop-muted">(future state; keep the SOP in Draft until it’s in place)</span></span></label></div></fieldset>` : ''}
${sel && !(sel.sop && (sel.sop.current || sel.sop.future)) ? '<p class="sop-warn">This process’s map isn’t finished yet, so there are no steps to bring over. Finish it on Day 10, or start this SOP another way.</p>' : ''}
${isNew ? '' : `<div class="sop-actions"><button type="button" class="sop-btn sop-btn-primary" data-act="build-process" data-k="build"${sel && sel.sop && (sel.sop.current || sel.sop.future) ? '' : ' disabled'}>Build my SOP draft</button></div></section>${sr}`}`;
    }
    // Voice typing needs the browser's speech recognition and a page that's allowed to use the microphone.
    function speechOk() {
      if (opts.speech) return true;
      if (!(root.SpeechRecognition || root.webkitSpeechRecognition)) return false;
      try { const fp = document.permissionsPolicy || document.featurePolicy; if (fp && fp.allowsFeature && !fp.allowsFeature('microphone')) return false; } catch { /* unknown: offer it */ }
      return true;
    }
    function renderTalk() {
      const t = def.talk;
      el.innerHTML = `<section class="sop-create"><p class="sop-crumb"><button type="button" class="sop-link" data-act="create" data-k="back-create">← Ways to start</button></p>
<p class="sop-kicker">Option B · Talk It Out</p><h2 class="sop-title" tabindex="-1">Tell me how it’s done.</h2><p class="sop-lead">${esc(t.lead)}</p>${st.pendingProc ? `<p class="sop-note">Process: <strong>${esc(st.pendingProc.name)}</strong></p>` : ''}
<div class="sop-bubble sop-bubble-them"><p>For example: “${esc(t.example)}”</p></div>
<div class="sop-field"><label for="${uid}-talk">Your description</label><textarea id="${uid}-talk" rows="8" data-draft="talk" data-k="talk" placeholder="Start with what kicks it off, then walk through what you do.">${esc(st.draft.talk)}</textarea></div>
<div class="sop-row">${speechOk() ? `<button type="button" class="sop-btn sop-btn-secondary" data-act="mic" data-k="mic" aria-pressed="${st.listening}">${icon('mic')} ${st.listening ? 'Stop voice typing' : 'Speak instead'}</button>` : ''}<span class="sop-small sop-muted" data-mic-state role="status" aria-live="polite">${st.listening ? 'Listening… speak naturally.' : ''}</span></div>
${speechOk() ? `<p class="sop-small sop-muted">${esc(t.voice_note)}</p>` : '<p class="sop-small sop-muted">Tip: your keyboard’s dictation (the microphone key on most phones) works here too.</p>'}
<p class="sop-error" data-error role="alert" hidden></p>
<div class="sop-actions"><button type="button" class="sop-btn sop-btn-primary" data-act="organize" data-kind="talk" data-k="org">${st.busy === 'organize' ? 'Organizing…' : 'Organize it into an SOP'}</button><p class="sop-save" data-save role="status" aria-live="polite"></p></div></section>${sr}`;
    }
    function renderImport() {
      const t = def.import;
      el.innerHTML = `<section class="sop-create"><p class="sop-crumb"><button type="button" class="sop-link" data-act="create" data-k="back-create">← Ways to start</button></p>
<p class="sop-kicker">Option C · Bring Your Own</p><h2 class="sop-title" tabindex="-1">Bring what you already have.</h2><p class="sop-lead">${esc(t.lead)}</p>
<div class="sop-field"><label for="${uid}-file">Upload a file</label><input id="${uid}-file" type="file" accept=".docx,.txt,.md,.markdown,.html,.htm,.csv,text/plain,text/markdown,text/html,text/csv,application/vnd.openxmlformats-officedocument.wordprocessingml.document" data-file data-k="file"><span class="sop-help">${esc(t.privacy)}</span><span class="sop-small" data-file-state role="status" aria-live="polite">${st.draft.name ? `Loaded: ${esc(st.draft.name)}` : ''}</span></div>
<div class="sop-field"><label for="${uid}-imp">Or paste it here</label><textarea id="${uid}-imp" rows="12" data-draft="import" data-k="imp" placeholder="Paste your existing procedure, checklist or notes.">${esc(st.draft.import)}</textarea></div>
<p class="sop-error" data-error role="alert" hidden></p>
<div class="sop-actions"><button type="button" class="sop-btn sop-btn-primary" data-act="organize" data-kind="import" data-k="org">${st.busy === 'organize' ? 'Organizing…' : 'Organize it into an SOP'}</button><p class="sop-save" data-save role="status" aria-live="polite"></p></div></section>${sr}`;
    }
    // .docx files are zip archives; the text lives in word/document.xml. Read in the browser, never uploaded as a file.
    async function readDocx(buf) {
      const dv = new DataView(buf); let eocd = -1;
      for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 70000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
      if (eocd < 0) throw new Error('zip');
      const count = dv.getUint16(eocd + 10, true); let p = dv.getUint32(eocd + 16, true);
      for (let i = 0; i < count; i++) {
        const method = dv.getUint16(p + 10, true); const csize = dv.getUint32(p + 20, true); const nlen = dv.getUint16(p + 28, true); const xlen = dv.getUint16(p + 30, true); const clen = dv.getUint16(p + 32, true); const off = dv.getUint32(p + 42, true);
        const name = new TextDecoder().decode(new Uint8Array(buf, p + 46, nlen));
        if (name === 'word/document.xml') {
          const lnlen = dv.getUint16(off + 26, true); const lxlen = dv.getUint16(off + 28, true);
          const data = new Uint8Array(buf, off + 30 + lnlen + lxlen, csize);
          let xml;
          if (method === 0) xml = new TextDecoder().decode(data);
          else { const ds = new DecompressionStream('deflate-raw'); xml = await new Response(new Blob([data]).stream().pipeThrough(ds)).text(); }
          return xml.replace(/<w:tab\/>/g, '\t').replace(/<w:br[^>]*\/>/g, '\n').replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '')
            .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/\n{3,}/g, '\n\n').trim();
        }
        p += 46 + nlen + xlen + clen;
      }
      throw new Error('nodoc');
    }
    async function readFile(file) {
      if (file.size > 5 * 1024 * 1024) throw new Error('That file is larger than 5 MB. Paste the text instead.');
      const n = file.name.toLowerCase();
      if (/\.pdf$/.test(n)) throw new Error('PDFs can’t be read here yet. Open it, copy the text, and paste it below.');
      if (/\.docx$/.test(n)) { try { return await readDocx(await file.arrayBuffer()); } catch { throw new Error('That Word file couldn’t be read. Open it, copy the text, and paste it below.'); } }
      if (/\.(doc|pages|rtf)$/.test(n)) throw new Error('That file type can’t be read here. Save it as .docx or copy and paste the text.');
      const text = await file.text();
      if (/\.html?$/.test(n)) { const d = new DOMParser().parseFromString(text, 'text/html'); d.querySelectorAll('script,style').forEach(x => x.remove()); d.querySelectorAll('li').forEach(x => { x.insertAdjacentText('afterbegin', '- '); }); d.querySelectorAll('p,li,h1,h2,h3,h4,br,div,tr').forEach(x => x.insertAdjacentText('afterend', '\n')); return d.body.textContent.replace(/\n{3,}/g, '\n\n').trim(); }
      return text;
    }
    async function organize(kind) {
      const text = (kind === 'talk' ? st.draft.talk : st.draft.import).trim();
      const err = el.querySelector('[data-error]');
      if (text.length < 20) { err.hidden = false; err.textContent = kind === 'talk' ? 'Describe the task in a sentence or two first.' : 'Paste or upload your document first.'; return; }
      stopMic();
      st.busy = 'organize'; rerender();
      let result = null;
      if (opts.adapter.assist && !st.readOnly) {
        try {
          const r = await opts.adapter.assist({ action: kind, text: text.slice(0, def.limits.source_chars) });
          const sug = r && r.suggestions && r.suggestions[0];
          if (sug && sug.kind === 'sop') result = E.sopFromAi(def, st.a, related, sug.reply, kind, text, st.draft.name);
        } catch { /* fall back to the built-in reader */ }
      }
      if (!result) result = kind === 'talk' ? E.fromTalk(def, st.a, related, text) : E.fromImport(def, st.a, related, text, st.draft.name);
      st.busy = null;
      st.a.added = result.added;
      const s = result.sop;
      if (kind === 'talk' && st.pendingProc) { s.general.process = st.pendingProc; if (!s.general.title || s.general.title === 'New procedure') s.general.title = st.pendingProc.name; st.pendingProc = null; }
      st.a.sops.push(s); st.a.active = s.id; st.a.draft = null;
      st.draft[kind] = ''; if (kind === 'import') st.draft.name = '';
      st.sopTab = kind === 'talk' && s.followups.some(q => q.state === 'open') ? 'talk' : 'edit';
      st.open = new Set(['general', 'steps']);
      if (kind === 'import' && s.issues.length) st.flash = 'issues';
      changed(); go('sop');
      announce(`Organized into ${plural(s.steps.length, 'step')}.`);
    }

    // ------------------------------------------------------------ SOP editor
    function renderSop() {
      const s = sop(); if (!s) { st.view = 'library'; return renderLibrary(); }
      const m = E.minimum(def, s);
      const sec = E.sectionState(def, s);
      const done = Object.values(sec).filter(Boolean).length;
      const notices = E.changes(def, st.a, related, s);
      const openQ = s.followups.filter(q => q.state === 'open');
      const tabs = [['edit', 'Edit'], ['preview', 'Preview'], ['assess', 'Transferability'], ['handoff', 'Handoff Test'], ['versions', 'Versions'], ['export', 'Export']];
      if (s.followups.length) tabs.splice(1, 0, ['talk', `Questions${openQ.length ? ` (${openQ.length})` : ''}`]);
      const body = { edit: editTab, talk: talkTab, preview: previewTab, assess: assessTab, handoff: handoffTab, versions: versionsTab, export: exportTab }[st.sopTab] || editTab;
      el.innerHTML = `<section class="sop-editor"><p class="sop-crumb"><button type="button" class="sop-link" data-act="library" data-k="lib">← SOP Library</button> <span aria-hidden="true">/</span> <span>${esc(s.code)}</span></p>
<header class="sop-head"><div><p class="sop-kicker">${esc(s.code)} · ${esc(E.versionLabel(s))}${s.general.function ? ` · ${esc(s.general.function.name)}` : ''}</p><h2 class="sop-title" tabindex="-1">${esc(s.general.title || 'Untitled SOP')}</h2></div>
<div class="sop-head-ctl"><label class="sop-field sop-inline-f"><span>Status</span><select data-status data-k="status">${def.statuses.map(x => `<option value="${x.id}"${s.status === x.id ? ' selected' : ''}>${esc(x.label)}</option>`).join('')}</select></label>
<label class="sop-chk sop-tested"><input type="checkbox" data-tested${s.tested ? ' checked' : ''} data-k="tested"> Tested in practice</label></div></header>
<div class="sop-meta" data-meta>${metaHtml(s, m, done)}</div>
${notices.length ? `<div class="sop-notice" role="region" aria-label="Business Profile changes"><p><strong>Your Business Profile changed.</strong> This SOP still uses the wording it had when you linked it. Review each change:</p><ul>${notices.map(c => `<li><span>${esc(c.text)}</span> <span class="sop-row sop-row-tight">${c.to !== null ? `<button type="button" class="sop-btn sop-btn-sm sop-btn-secondary" data-act="accept-change" data-key="${esc(c.key)}" data-k="ac-${esc(c.key)}">Use the new wording</button>` : ''}<button type="button" class="sop-link" data-act="keep-change" data-key="${esc(c.key)}" data-k="kc-${esc(c.key)}">${c.to === null ? 'Got it' : 'Keep as is'}</button></span></li>`).join('')}</ul></div>` : ''}
${s.issues.length && st.sopTab === 'edit' ? `<details class="sop-issues"${st.flash === 'issues' ? ' open' : ''}><summary>What we found in your ${s.origin === 'import' ? 'document' : 'draft'} (${s.issues.length})</summary><ul>${s.issues.map(i => `<li class="is-${i.kind}"><span class="sop-pill sop-pill-soft">${esc({ missing: 'Missing', conflict: 'Possible conflict', outdated: 'Possibly outdated', note: 'Note' }[i.kind])}</span> ${esc(i.text)}</li>`).join('')}</ul></details>` : ''}
${s.draft_from === 'ai' && Object.keys(s.ai).length + s.steps.reduce((n, x) => n + x.ai.length, 0) ? `<p class="sop-note">${icon('spark')} AI organized this draft from ${s.origin === 'talk' ? 'your description' : 'your document'}. Fields marked <span class="sop-ai-tag">AI draft</span> count for half in your assessment until you edit them or choose “Looks right”.</p>` : ''}
<div class="sop-tabs" role="tablist" aria-label="SOP views">${tabs.map(([id, l]) => `<button type="button" role="tab" id="${uid}-t-${id}" aria-selected="${st.sopTab === id}" aria-controls="${uid}-p" data-act="sop-tab" data-tab="${id}" data-k="st-${id}">${esc(l)}</button>`).join('')}</div>
<div class="sop-panel" role="tabpanel" id="${uid}-p" aria-labelledby="${uid}-t-${st.sopTab}">${body(s)}</div>
<div class="sop-actions"><button type="button" class="sop-btn sop-btn-primary" data-act="save-sop" data-k="save-sop">Save SOP</button><span class="sop-spacer"></span>${exitHref && entry === 'day' ? '<button type="button" class="sop-link" data-act="exit">Save and exit</button>' : ''}<p class="sop-save" data-save role="status" aria-live="polite"></p></div>
<div class="sop-missing" data-missing role="alert" tabindex="-1" hidden></div></section>${sr}`;
      st.flash = null;
      setSave(st.readOnly ? 'readonly' : save.status === 'error' ? 'error' : save.status === 'saved' ? 'saved' : 'idle');
      if (st.sopTab === 'assess') maybeSynthesize(s);
    }
    function metaHtml(s, m, done) {
      return `<div class="sop-min"><p class="sop-min-t">${m.complete ? '<span class="sop-ok">✓</span> Has everything a usable SOP needs' : `Essentials for a usable SOP: ${def.minimum.length - m.missing.length} of ${def.minimum.length}`}</p>
<ul class="sop-min-list">${def.minimum.map(x => `<li class="${m.ok[x.id] ? 'is-ok' : ''}"><span aria-hidden="true">${m.ok[x.id] ? '✓' : '○'}</span> ${esc(x.label)}<span class="sop-sr">${m.ok[x.id] ? ': done' : ': still needed'}</span></li>`).join('')}</ul></div>
<div class="sop-prog"><p class="sop-small">${done} of ${def.sections.length} sections complete</p><div class="sop-bar" aria-hidden="true"><span style="width:${Math.round((done / def.sections.length) * 100)}%"></span></div></div>`;
    }
    function refreshMeta() { const s = sop(); const box = el.querySelector('[data-meta]'); if (!s || !box) return; box.innerHTML = metaHtml(s, E.minimum(def, s), Object.values(E.sectionState(def, s)).filter(Boolean).length);
      el.querySelectorAll('[data-sec-state]').forEach(b => { const ok = E.sectionState(def, s)[b.dataset.secState]; b.textContent = ok ? '✓ Complete' : ''; }); }
    function section(id, inner, s) {
      const S = def.sections.find(x => x.id === id); const ok = E.sectionState(def, s)[id];
      const ai = AI && def.ai_prompts && def.ai_prompts[id] ? AI.button(`sec:${id}`) : '';
      return `<details class="sop-sec" data-sec="${id}"${st.open.has(id) ? ' open' : ''}><summary data-k="sum-${id}"><span class="sop-sec-t">${esc(S.label)}</span> <span class="sop-sec-ok" data-sec-state="${id}">${ok ? '✓ Complete' : ''}</span></summary><div class="sop-sec-b"><p class="sop-help">${esc(S.lead)}</p>${ai}${inner}</div></details>`;
    }
    function editTab(s) {
      const fns = E.functions(def, st.a, related);
      const P = [...E.processes(related), ...st.a.added.processes.map(x => ({ id: x.id, name: `${x.name} (not mapped yet)`, unmapped: true }))];
      const S = E.standards(related); const D = E.decisions(related);
      const general = `${textField(s, 'general.title', { area: false })}${textField(s, 'general.purpose')}${textField(s, 'general.scope', { rows: 2 })}
<div class="sop-grid2"><div class="sop-field"><label for="${uid}-fn">${esc(lab('general.function'))}</label><select id="${uid}-fn" data-fn data-k="fn"><option value="">Not set</option>${fns.map(f => `<option value="${esc(f.id)}"${s.general.function && s.general.function.id === f.id ? ' selected' : ''}>${esc(f.name)}</option>`).join('')}${s.general.function && !fns.some(f => f.id === s.general.function.id) ? `<option value="${esc(s.general.function.id)}" selected>${esc(s.general.function.name)}</option>` : ''}<option value="__new"${st.whoMode.fn === 'new' ? ' selected' : ''}>+ Add a function…</option></select>
${st.whoMode.fn === 'new' ? `<span class="sop-inline"><input type="text" aria-label="New business function" data-fn-new data-k="fnn"><button type="button" class="sop-btn sop-btn-sm sop-btn-secondary" data-act="add-fn" data-k="fnb">Add</button></span>` : ''}${sourceNote(s, 'general.function')}</div>
<div class="sop-field"><label for="${uid}-pr">${esc(lab('general.process'))}</label><select id="${uid}-pr" data-proc data-k="proc"><option value="">None</option>${P.map(p => `<option value="${esc(p.id)}"${s.general.process && s.general.process.id === p.id ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}${s.general.process && !P.some(p => p.id === s.general.process.id) ? `<option value="${esc(s.general.process.id)}" selected>${esc(s.general.process.name)}</option>` : ''}</select>${sourceNote(s, 'general.process')}</div></div>
<div class="sop-grid2">${whoSelect('general.owner', s.general.owner, lab('general.owner'), { help: F['general.owner'].help, src: sourceNote(s, 'general.owner') })}${whoSelect('general.future', s.general.future, lab('general.future'), { help: F['general.future'].help, src: sourceNote(s, 'general.future') })}</div>
<div class="sop-field"><span class="sop-label">${esc(lab('general.roles'))}</span><span class="sop-help">${esc(F['general.roles'].help)}</span><div class="sop-chips">${s.general.roles.map((w, i) => `<span class="sop-chip">${esc(W(w))} <button type="button" class="sop-x" data-act="role-rm" data-i="${i}" aria-label="Remove ${esc(W(w))}" data-k="rrm-${i}">×</button></span>`).join('') || '<span class="sop-muted sop-small">None yet.</span>'}</div>${whoSelect('roles+', {}, 'Add a responsible role')}${sourceNote(s, 'general.roles')}</div>
<p class="sop-small sop-muted">Created ${esc(date(s.created_at))} · Last updated ${esc(date(s.updated_at || s.created_at))} · ${E.nextReview(def, s) ? `Next review ${esc(date(E.nextReview(def, s)))}` : 'Next review is set once the SOP is Active or reviewed'}</p>`;
      const start = `${textField(s, 'start.trigger', { rows: 2 })}${textField(s, 'start.prereqs', { rows: 2 })}${textField(s, 'start.resources', { rows: 2 })}
${techPicker(s, 'start', s.start.techs)}${sourceNote(s, 'start.techs')}<label class="sop-chk"><input type="checkbox" data-check="start.no_tech"${s.start.no_tech ? ' checked' : ''} data-k="ck-nt"> ${esc(lab('start.no_tech'))}</label>
${textField(s, 'start.access', { rows: 2 })}<label class="sop-chk"><input type="checkbox" data-check="start.no_access"${s.start.no_access ? ' checked' : ''} data-k="ck-na"> ${esc(lab('start.no_access'))}</label>`;
      const steps = `<div class="sop-row sop-steps-top"><button type="button" class="sop-btn sop-btn-sm sop-btn-secondary" data-act="expand-all" data-k="exa">${s.steps.length && s.steps.every(x => st.openSteps.has(x.id)) ? 'Collapse all' : 'Expand all'}</button>${s.steps.length && opts.adapter.assist && !st.readOnly ? `<button type="button" class="sop-btn sop-btn-sm sop-btn-secondary" data-act="ai-expand" data-k="aix"${st.busy === 'expand' ? ' disabled' : ''}>${icon('spark')} ${st.busy === 'expand' ? 'Drafting…' : 'Help me write the instructions'}</button>` : ''}
${st.undo ? '<button type="button" class="sop-link" data-act="undo" data-k="undo">Undo the drafted instructions</button>' : ''}</div>
${s.steps.length ? '' : '<p class="sop-empty">No steps yet. Add the first one: what’s the first thing someone does?</p>'}
<ol class="sop-steps" data-steps>${s.steps.map((x, i) => stepCard(s, x, i)).join('')}</ol>
<button type="button" class="sop-btn sop-btn-secondary" data-act="add-step" data-k="add-step">${icon('plus')} Add a step</button>`;
      const rules = `${textField(s, 'rules.cannot_follow')}${textField(s, 'rules.exceptions')}
<div class="sop-grid2">${whoSelect('rules.approver', s.rules.approver, lab('rules.approver'))}${whoSelect('rules.escalate_to', s.rules.escalate_to, lab('rules.escalate_to'))}</div>
${textField(s, 'rules.escalate_when', { rows: 2 })}${textField(s, 'rules.independent', { rows: 2 })}
${D.length || s.rules.decisions.length ? `<fieldset class="sop-field"><legend>${esc(lab('rules.decisions'))}</legend><span class="sop-help">From your Decision Rights (Day 5). Linked decisions are copied into this SOP, so later changes ask before updating it.</span>${uniqBy([...s.rules.decisions, ...D], 'id').map(d => `<label class="sop-chk sop-chk-block"><input type="checkbox" data-dec value="${esc(d.id)}"${s.rules.decisions.some(x => x.id === d.id) ? ' checked' : ''} data-k="dec-${esc(d.id)}"> <span><strong>${esc(d.name)}</strong>${d.summary ? `<br><span class="sop-small sop-muted">${esc(d.summary)}</span>` : ''}</span></label>`).join('')}${sourceNote(s, 'rules.decisions')}</fieldset>` : connected ? '' : '<p class="sop-small sop-muted">Decision rights you define on Day 5 can be linked here.</p>'}`;
      const quality = `${textField(s, 'quality.success')}
${S.length || s.quality.standards.length ? `<fieldset class="sop-field"><legend>${esc(lab('quality.standards'))}</legend><span class="sop-help">From your Working Standards (Day 6).</span>${uniqBy([...s.quality.standards, ...S], 'id').map(x => `<label class="sop-chk sop-chk-block"><input type="checkbox" data-std value="${esc(x.id)}"${s.quality.standards.some(y => y.id === x.id) ? ' checked' : ''} data-k="std-${esc(x.id)}"> <span><strong>${esc(x.name)}</strong>${x.text ? `<br><span class="sop-small sop-muted">${esc(x.text)}</span>` : ''}</span></label>`).join('')}${sourceNote(s, 'quality.standards')}</fieldset>` : ''}
${textField(s, 'quality.verify', { rows: 2 })}<div class="sop-grid2">${whoSelect('quality.confirmer', s.quality.confirmer, lab('quality.confirmer'))}</div>${textField(s, 'quality.next', { rows: 2 })}${textField(s, 'quality.record', { area: false })}`;
      const maint = `<div class="sop-grid2">${whoSelect('maint.maintainer', s.maint.maintainer, lab('maint.maintainer'))}
<div class="sop-field"><label for="${uid}-rv">${esc(lab('maint.review'))}</label><select id="${uid}-rv" data-review data-k="rv">${def.review_cycles.map(c => `<option value="${c.id}"${s.maint.review === c.id ? ' selected' : ''}>${esc(c.label)}</option>`).join('')}</select></div></div>
${textField(s, 'maint.triggers', { rows: 2 })}<div class="sop-grid2"><div class="sop-field"><label for="${uid}-lr">${esc(lab('maint.last_reviewed'))}</label><input id="${uid}-lr" type="date" value="${esc(s.maint.last_reviewed || '')}" data-lastrev data-k="lr"><button type="button" class="sop-link" data-act="reviewed" data-k="rvd">Mark reviewed today</button></div>
<div class="sop-field"><span class="sop-label">Next review</span><p>${E.nextReview(def, s) ? esc(date(E.nextReview(def, s))) : '<span class="sop-muted">Set once the SOP is Active or reviewed.</span>'}</p></div></div>${textField(s, 'maint.change_note', { rows: 2 })}`;
      const materials = `${linksEditor('sop', s.materials)}`;
      return `<div class="sop-secs">${section('general', general, s)}${section('start', start, s)}${section('steps', steps, s)}${section('rules', rules, s)}${section('quality', quality, s)}${section('maint', maint, s)}${section('materials', materials, s)}</div>`;
    }
    const uniqBy = (xs, k) => xs.filter((x, i) => xs.findIndex(y => y[k] === x[k]) === i);
    function linksEditor(target, list) {
      return `<ul class="sop-links">${list.map((l, i) => `<li class="sop-link-row"><label class="sop-field"><span>Label</span><input type="text" value="${esc(l.label)}" data-link="${esc(target)}" data-i="${i}" data-lf="label" data-k="ll-${esc(target)}-${i}" placeholder="e.g. Welcome email template"></label>
<label class="sop-field"><span>Link</span><input type="url" value="${esc(l.url)}" data-link="${esc(target)}" data-i="${i}" data-lf="url" data-k="lu-${esc(target)}-${i}" placeholder="https://"></label>
<label class="sop-field"><span>Type</span><select data-link="${esc(target)}" data-i="${i}" data-lf="kind" data-k="lk-${esc(target)}-${i}">${['document', 'template', 'checklist', 'video', 'screenshot', 'link'].map(k => `<option value="${k}"${l.kind === k ? ' selected' : ''}>${k.charAt(0).toUpperCase() + k.slice(1)}</option>`).join('')}</select></label>
<button type="button" class="sop-x" data-act="link-rm" data-target="${esc(target)}" data-i="${i}" aria-label="Remove link ${esc(l.label || l.url)}" data-k="lr-${esc(target)}-${i}">×</button></li>`).join('')}</ul>
<button type="button" class="sop-btn sop-btn-sm sop-btn-secondary" data-act="link-add" data-target="${esc(target)}" data-k="la-${esc(target)}">${icon('link')} Add a link</button><span class="sop-help">Link to files stored in your own Drive, Dropbox, Loom and so on. Links open in a new tab.</span>`;
    }
    function stepCard(s, x, i) {
      const open = st.openSteps.has(x.id);
      const who = W(x.who);
      const sf = (f, label, { area = true, rows = 2, ph = '' } = {}) => { const fid = `${uid}-s-${x.id}-${f}`; return `<div class="sop-field${x.ai.includes(f) ? ' is-ai' : ''}"><label for="${fid}">${esc(label)}</label>${area ? `<textarea id="${fid}" rows="${rows}" data-sf="${esc(x.id)}" data-field="${f}" data-k="sf-${esc(x.id)}-${f}" placeholder="${esc(ph)}">${esc(x[f])}</textarea>` : `<input id="${fid}" type="${f === 'minutes' ? 'number' : 'text'}"${f === 'minutes' ? ' min="0" inputmode="numeric"' : ''} value="${esc(x[f] == null ? '' : x[f])}" data-sf="${esc(x.id)}" data-field="${f}" data-k="sf-${esc(x.id)}-${f}" placeholder="${esc(ph)}">`}${x.ai.includes(f) ? `<p class="sop-src"><span class="sop-ai-tag">AI draft</span> <button type="button" class="sop-link" data-act="confirm-step-ai" data-id="${esc(x.id)}" data-field="${f}" data-k="csa-${esc(x.id)}-${f}">Looks right</button></p>` : ''}</div>`; };
      return `<li class="sop-step${open ? ' is-open' : ''}" data-step="${esc(x.id)}"><div class="sop-step-h" draggable="true" data-drag="${esc(x.id)}"><span class="sop-grip" aria-hidden="true" title="Drag to reorder">${icon('grip')}</span><span class="sop-step-n" aria-hidden="true">${i + 1}</span>
<button type="button" class="sop-step-toggle" aria-expanded="${open}" data-act="step-toggle" data-id="${esc(x.id)}" data-k="stt-${esc(x.id)}"><span class="sop-sr">Step ${i + 1}: </span><span class="sop-step-title">${esc(x.title || 'Untitled step')}</span><span class="sop-step-who">${esc(who || (x.techs.length ? x.techs.map(t => t.name).join(', ') : 'No one assigned'))}</span></button>
<span class="sop-step-ctl"><button type="button" class="sop-ib" data-act="step-up" data-id="${esc(x.id)}" aria-label="Move step ${i + 1} up"${i === 0 ? ' disabled' : ''} data-k="su-${esc(x.id)}">${icon('up')}</button><button type="button" class="sop-ib" data-act="step-down" data-id="${esc(x.id)}" aria-label="Move step ${i + 1} down"${i === s.steps.length - 1 ? ' disabled' : ''} data-k="sd-${esc(x.id)}">${icon('down')}</button></span></div>
${open ? `<div class="sop-step-b">${x.src === 'process' ? '<p class="sop-src is-profile">Connected to your Business Profile: from your Business Process Mapper.</p>' : ''}${AI && def.ai_prompts ? AI.button(`step:${x.id}`, { compact: true }) : ''}
${sf('title', lab('step.title'), { area: false, ph: F['step.title'].placeholder })}${sf('instructions', lab('step.instructions'), { rows: 4, ph: F['step.instructions'].placeholder })}
<div class="sop-grid2">${whoSelect(`st:${x.id}`, x.who, lab('step.who'))}${sf('minutes', lab('step.minutes'), { area: false })}</div>
${techPicker(s, x.id, x.techs)}
${sf('output', lab('step.output'), { ph: F['step.output'].placeholder })}${sf('resources', lab('step.resources'), { ph: F['step.resources'].placeholder })}
<details class="sop-more"${x.decision || x.quality || x.handoff || x.links.length ? ' open' : ''}><summary data-k="sm-${esc(x.id)}">Decision point, quality check, handoff and links</summary>
${sf('decision', lab('step.decision'), { ph: F['step.decision'].placeholder })}${sf('quality', lab('step.quality'), { ph: F['step.quality'].placeholder })}${sf('handoff', lab('step.handoff'), { ph: F['step.handoff'].placeholder })}
${linksEditor(x.id, x.links)}</details>
<div class="sop-row"><button type="button" class="sop-btn sop-btn-sm sop-btn-secondary" data-act="step-add-below" data-id="${esc(x.id)}" data-k="sab-${esc(x.id)}">${icon('plus')} Add a step below</button><button type="button" class="sop-btn sop-btn-sm sop-btn-secondary" data-act="step-dup" data-id="${esc(x.id)}" data-k="sdp-${esc(x.id)}">${icon('copy')} Duplicate</button>
${st.confirm === `step:${x.id}` ? `<span class="sop-confirm-inline">Delete this step? <button type="button" class="sop-btn sop-btn-sm sop-btn-danger" data-act="step-del-yes" data-id="${esc(x.id)}" data-k="sdy-${esc(x.id)}">Delete</button><button type="button" class="sop-link" data-act="del-no" data-k="sdn">Keep</button></span>` : `<button type="button" class="sop-btn sop-btn-sm sop-btn-danger" data-act="step-del" data-id="${esc(x.id)}" data-k="sdl-${esc(x.id)}">${icon('trash')} Delete</button>`}</div></div>` : ''}</li>`;
    }
    // Talk It Out, continued: targeted follow-up questions, one at a time.
    function talkTab(s) {
      const qs = s.followups; const cur = qs.find(q => q.state === 'open');
      const heard = [`${plural(s.steps.length, 'step')}${s.steps.length ? `: ${s.steps.map(x => x.title).slice(0, 6).join(' → ')}${s.steps.length > 6 ? ' …' : ''}` : ''}`,
        s.start.trigger ? `Starts when: ${s.start.trigger}` : '', E.responsible(def, s).length ? `Who: ${E.responsible(def, s).map(W).join(', ')}` : '', s.start.techs.length ? `Technology: ${s.start.techs.map(t => t.name).join(', ')}` : '',
        s.steps.some(x => x.decision) ? `Decision points: ${s.steps.filter(x => x.decision).length}` : ''].filter(Boolean);
      return `<div class="sop-chat">${s.source ? `<div class="sop-bubble sop-bubble-me"><p class="sop-small sop-muted">You said</p><p>${esc(s.source.text.length > 600 ? `${s.source.text.slice(0, 600)}…` : s.source.text)}</p></div>` : ''}
<div class="sop-bubble sop-bubble-them"><p><strong>${esc(def.talk.heard)}</strong></p><ul>${heard.map(h => `<li>${esc(h)}</li>`).join('')}</ul></div>
${qs.filter(q => q.state !== 'open').map(q => `<div class="sop-bubble sop-bubble-them"><p>${esc(q.q)}</p></div><div class="sop-bubble sop-bubble-me"><p>${q.state === 'skipped' ? '<em>Skipped for now</em>' : '✓ Added to your SOP'}</p></div>`).join('')}
${cur ? `<div class="sop-bubble sop-bubble-them"><p class="sop-small sop-muted">${esc(def.talk.followups_lead)}</p><p><strong>${esc(cur.q)}</strong></p></div>
<div class="sop-field"><label for="${uid}-ans">Your answer</label><textarea id="${uid}-ans" rows="3" data-answer="${esc(cur.id)}" data-k="ans"></textarea></div>
<div class="sop-row"><button type="button" class="sop-btn sop-btn-primary" data-act="answer" data-id="${esc(cur.id)}" data-k="ans-b">Answer</button><button type="button" class="sop-btn sop-btn-secondary" data-act="skip" data-id="${esc(cur.id)}" data-k="ans-s">Skip</button></div>`
    : '<div class="sop-bubble sop-bubble-them"><p>That’s everything I wanted to ask. Review your SOP and edit anything that isn’t quite right.</p></div>'}
<div class="sop-row"><button type="button" class="sop-btn ${cur ? 'sop-btn-secondary' : 'sop-btn-primary'}" data-act="sop-tab" data-tab="edit" data-k="to-edit">Review my SOP</button></div></div>`;
    }
    function previewTab(s) {
      const d = E.docData(def, st.a, related, s.id);
      const rows = xs => `<dl class="sop-doc-dl">${xs.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v).replace(/\n/g, '<br>')}</dd></div>`).join('')}</dl>`;
      return `<article class="sop-doc" aria-label="SOP preview"><p class="sop-doc-k">${d.business ? `${esc(d.business)} · ` : ''}Standard Operating Procedure · ${esc(d.code)} · ${esc(d.version)} · ${esc(d.status)}${d.tested ? ' · Tested' : ''}</p><h3 class="sop-doc-t">${esc(d.title)}</h3>
${d.general.length ? `<h4>General Information</h4>${rows(d.general)}` : ''}${d.start.length ? `<h4>Getting Started</h4>${rows(d.start)}` : ''}
<h4>Step-by-Step Instructions</h4>${d.steps.length ? `<ol class="sop-doc-steps">${d.steps.map(x => `<li><p class="sop-doc-st"><strong>${esc(x.title)}</strong>${x.who ? ` <span class="sop-muted">· ${esc(x.who)}</span>` : ''}${x.minutes ? ` <span class="sop-muted">· about ${x.minutes} min</span>` : ''}</p>${x.instructions ? `<p>${esc(x.instructions).replace(/\n/g, '<br>')}</p>` : ''}
${[['Technology', x.techs], ['Output', x.output], ['Resources', x.resources], ['Decision', x.decision], ['Quality check', x.quality], ['Handoff', x.handoff]].filter(y => y[1]).map(([k, v]) => `<p class="sop-small"><strong>${k}:</strong> ${esc(v)}</p>`).join('')}${x.links.length ? `<p class="sop-small">${x.links.map(l => l.url ? `<a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.label || l.url)}</a>` : esc(l.label)).join(' · ')}</p>` : ''}</li>`).join('')}</ol>` : '<p class="sop-muted">No steps yet.</p>'}
${d.rules.length ? `<h4>Decision Rules and Exceptions</h4>${rows(d.rules)}` : ''}${d.quality.length ? `<h4>Quality and Completion</h4>${rows(d.quality)}` : ''}${d.maint.length ? `<h4>Maintenance</h4>${rows(d.maint)}` : ''}
${d.materials.length ? `<h4>Supporting Materials</h4><ul>${d.materials.map(l => `<li>${l.url ? `<a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.label || l.url)}</a>` : esc(l.label)} <span class="sop-muted sop-small">(${esc(l.kind)})</span></li>`).join('')}</ul>` : ''}</article>`;
    }
    // ------------------------------------------------------------ Transferability Assessment
    function assessTab(s) {
      const r = st.assessment && st.assessment.sop_id === s.id ? st.assessment : null;
      if (!r) return `<div class="sop-assess-intro"><p class="sop-lead">The Transferability Assessment looks at whether someone with the right skills could run this procedure without relying on you. It checks five things: ${E.listJoin(def.dimensions.map(d => d.label.toLowerCase()))}.</p><p class="sop-small sop-muted">${esc(def.assessment_note)}</p>
<button type="button" class="sop-btn sop-btn-primary" data-act="assess" data-k="assess">${s.assessments.length ? 'Reassess SOP' : 'Assess my SOP'}</button>${s.assessments.length ? `<p class="sop-small">Last assessed ${esc(date(s.assessments[s.assessments.length - 1].at))}: ${s.assessments[s.assessments.length - 1].overall}.</p>` : ''}</div>`;
      const hist = s.assessments;
      const ringC = 2 * Math.PI * 42;
      const bar = d => `<li class="sop-dim"><div class="sop-dim-h"><span>${esc(def.dimensions.find(x => x.id === d).label)}</span><strong>${r.scores[d]}</strong></div><div class="sop-meter" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${r.scores[d]}" aria-label="${esc(def.dimensions.find(x => x.id === d).label)}"><span style="width:${r.scores[d]}%" class="${r.scores[d] >= 80 ? 'is-hi' : r.scores[d] >= 60 ? 'is-mid' : 'is-lo'}"></span></div>
<details class="sop-ev"><summary data-k="ev-${d}">What this is based on</summary><p class="sop-small sop-muted">${esc(def.dimensions.find(x => x.id === d).question)}</p><ul>${r.evidence[d].map(e => `<li>${esc(e.label)}: ${e.got} of ${e.max}</li>`).join('')}</ul></details></li>`;
      const imp = st.improve && st.improve.sid === s.id ? st.improve : null;
      const recHtml = rec => `<li class="sop-rec${rec.critical ? ' is-critical' : ''}"><div class="sop-rec-h"><span class="sop-rec-n" aria-hidden="true">${rec.rank}</span><div><h5>${esc(rec.title)}${rec.critical ? ` ${chip('Critical', 'is-critical')}` : ''}</h5><p class="sop-small">${esc(rec.why)}</p></div>
<button type="button" class="sop-btn sop-btn-sm sop-btn-secondary" data-act="improve" data-rec="${esc(rec.id)}" data-k="imp-${esc(rec.id)}" aria-expanded="${!!(imp && imp.rec === rec.id)}">${icon('pen')} Improve</button></div>${imp && imp.rec === rec.id ? improvePanel(s, rec, imp) : ''}</li>`;
      return `<div class="sop-assess"><div class="sop-score"><svg viewBox="0 0 100 100" class="sop-ring" aria-hidden="true"><circle cx="50" cy="50" r="42" class="sop-ring-bg"/><circle cx="50" cy="50" r="42" class="sop-ring-fg is-${r.band.id}" stroke-dasharray="${(ringC * r.overall) / 100} ${ringC}" transform="rotate(-90 50 50)"/><text x="50" y="56" text-anchor="middle">${r.overall}</text></svg>
<div><p class="sop-kicker">Transferability Score</p><p class="sop-band">${esc(r.band.label)}</p><p>${esc(r.band.meaning)}</p>${hist.length > 1 ? `<p class="sop-small">Progress: ${hist.slice(-5).map(h => h.overall).join(' → ')}</p>` : ''}<p class="sop-small sop-muted">${esc(def.assessment_note)}${r.unreviewed_ai ? ` ${plural(r.unreviewed_ai, 'AI-drafted field')} still to review.` : ''}${r.tested ? '' : ' Not tested in practice yet.'}</p></div></div>
${r.critical.length ? `<div class="sop-critical" role="region" aria-label="Critical issues"><h4>Critical issues to resolve</h4><ul>${r.critical.map(c => `<li>${esc(c.text)}</li>`).join('')}</ul></div>` : ''}
<ul class="sop-dims">${E.DIMS.map(bar).join('')}</ul>
<div class="sop-grid2 sop-assess-cols"><section><h4>What Is Working</h4>${r.working.length ? `<ul class="sop-good">${r.working.map(w => `<li>${esc(w.text)}</li>`).join('')}</ul>` : '<p class="sop-muted">Strengths will show here as the SOP fills in.</p>'}</section>
<section><h4>Missing information</h4><p class="sop-small sop-muted">Not written down yet. This doesn’t mean it’s a problem in practice.</p>${r.missing.length ? `<ul>${r.missing.map(m => `<li>${esc(m.label)}</li>`).join('')}</ul>` : '<p class="sop-small">Nothing essential is missing.</p>'}
<h4>Confirmed by your own entries</h4><p class="sop-small sop-muted">Weaknesses your SOP or Handoff Test shows directly.</p>${r.weaknesses.length ? `<ul>${r.weaknesses.map(w => `<li>${esc(w.text)}</li>`).join('')}</ul>` : '<p class="sop-small">None found.</p>'}</section></div>
<section class="sop-means"><h4>What This Means for Your Business</h4>${s.ai_note && s.ai_note.sig === r.sig ? `<p>${esc(s.ai_note.text)}</p>` : ''}${r.implications.map(i => `<p>${esc(i.text)}</p>`).join('')}${st.busy === 'synth' ? '<p class="sop-small sop-muted" role="status">Writing a summary…</p>' : ''}</section>
<section><h4>Recommended Improvements</h4>${r.recommendations.length ? `<ol class="sop-recs">${r.recommendations.slice(0, st.showAllRecs ? 40 : 6).map(recHtml).join('')}</ol>${r.recommendations.length > 6 ? `<button type="button" class="sop-link" data-act="all-recs" data-k="allr">${st.showAllRecs ? 'Show fewer' : `Show all ${r.recommendations.length}`}</button>` : ''}` : '<p>No improvements to suggest right now. Test it with the person who’ll use it.</p>'}</section>
<div class="sop-row"><button type="button" class="sop-btn sop-btn-primary" data-act="assess" data-k="reassess">Reassess SOP</button><button type="button" class="sop-btn sop-btn-secondary" data-act="sop-tab" data-tab="handoff" data-k="to-ho">Take the Handoff Test</button></div></div>`;
    }
    function improvePanel(s, rec, imp) {
      const fieldsQ = rec.questions;
      const isText = f => E.TEXT_FIELDS.includes(f);
      const textQs = fieldsQ.filter(q => isText(q.field));
      const where = { 'step.instructions': 'steps', 'step.output': 'steps', 'step.who': 'steps', 'step.handoff': 'steps', 'step.quality': 'steps', 'start.techs': 'start', 'quality.standards': 'quality', materials: 'materials', 'rules.approver': 'rules', 'rules.escalate_to': 'rules', 'general.owner': 'general', 'maint.maintainer': 'maint' };
      const direct = fieldsQ.filter(q => !isText(q.field));
      const res = imp.result;
      return `<div class="sop-improve" role="region" aria-label="Improve: ${esc(rec.title)}">${textQs.length ? `<p class="sop-small">Answer in your own words. ${opts.adapter.assist ? 'AI can turn your answers into SOP wording; it won’t invent policies you haven’t described.' : 'Your answers go straight into the SOP, where you can edit them.'}</p>
${textQs.map(q => `<div class="sop-field"><label for="${uid}-iq-${esc(q.field)}">${esc(q.q)}</label><textarea id="${uid}-iq-${esc(q.field)}" rows="2" data-iq="${esc(q.field)}" data-k="iq-${esc(q.field)}">${esc(imp.answers[q.field] || '')}</textarea></div>`).join('')}
${res && res.questions && res.questions.length ? `<div class="sop-note"><p><strong>A few questions first:</strong></p><ul>${res.questions.map(q => `<li>${esc(q.q)}</li>`).join('')}</ul><p class="sop-small">Add the answers above, then try again.</p></div>` : ''}
${res && res.updates && res.updates.length ? `<div class="sop-proposal"><p><strong>Proposed wording</strong>${res.local ? '' : ' (AI draft from your answers)'}</p>${res.updates.map(u => `<p class="sop-small"><span class="sop-muted">${esc(lab(u.field))}:</span><br>${esc(u.text)}</p>`).join('')}<div class="sop-row"><button type="button" class="sop-btn sop-btn-sm sop-btn-primary" data-act="imp-accept" data-k="imp-acc">Add to my SOP</button><button type="button" class="sop-link" data-act="imp-dismiss" data-k="imp-dis">Dismiss</button></div></div>` : ''}
<div class="sop-row"><button type="button" class="sop-btn sop-btn-sm sop-btn-secondary" data-act="imp-run" data-k="imp-run"${st.busy === 'improve' ? ' disabled' : ''}>${opts.adapter.assist && !st.readOnly ? `${icon('spark')} ${st.busy === 'improve' ? 'Working…' : 'Improve with AI'}` : 'Use my answers'}</button></div>` : ''}
${direct.length ? `<p class="sop-small">${direct.map(q => esc(q.q)).join(' ')}</p><button type="button" class="sop-btn sop-btn-sm sop-btn-secondary" data-act="goto-sec" data-sec="${esc(where[direct[0].field] || rec.section)}" data-k="goto-${esc(rec.id)}">Go to ${esc(def.sections.find(x => x.id === (where[direct[0].field] || rec.section)).label)}</button>` : ''}</div>`;
    }
    function runAssess() {
      const s = sop(); if (!s) return;
      st.assessment = E.assess(def, st.a, related, s.id);
      put(E.recordAssessment(def, s, st.assessment));
      changed({ touch: false }); rerender(); announce(`Transferability Score ${st.assessment.overall}: ${st.assessment.band.label}.`);
    }
    async function maybeSynthesize(s) {
      const r = st.assessment;
      if (!r || !opts.adapter.synthesize || st.readOnly || st.busy || st.aiTried === r.sig || (s.ai_note && s.ai_note.sig === r.sig)) return;
      st.aiTried = r.sig; st.busy = 'synth';
      try { await settle(); const out = await opts.adapter.synthesize(); const cur = sop(); if (!destroyed && out && cur && out.sid === cur.id && out.means) { cur.ai_note = { sig: out.sig, text: out.means }; changed({ touch: false }); } }
      catch { /* the written analysis stays */ }
      st.busy = null; if (!destroyed && st.view === 'sop' && st.sopTab === 'assess') rerender();
    }
    async function runImprove() {
      const s = sop(); const imp = st.improve; if (!s || !imp) return;
      const rec = def.recommendations[imp.rec];
      const answers = Object.fromEntries(Object.entries(imp.answers).filter(([, v]) => String(v || '').trim()));
      const textAsk = JSON.stringify(answers);
      if (!opts.adapter.assist || st.readOnly) { imp.result = { local: true, updates: Object.entries(answers).map(([field, text]) => ({ field, text })), questions: Object.keys(answers).length ? [] : rec.questions }; rerender(); return; }
      st.busy = 'improve'; rerender();
      try { await settle(); const r = await opts.adapter.assist({ action: 'improve', target_id: `${s.id}|${imp.rec}`, text: textAsk }); const sug = r && r.suggestions && r.suggestions[0]; imp.result = sug ? Object.assign({ local: r.source !== 'ai' }, sug) : { local: true, updates: [], questions: rec.questions }; }
      catch { imp.result = { local: true, updates: Object.entries(answers).map(([field, text]) => ({ field, text })), questions: [] }; }
      st.busy = null; rerender();
    }
    function acceptImprove() {
      const s = clone(sop()); const imp = st.improve; if (!imp || !imp.result) return;
      for (const u of imp.result.updates) { if (!E.TEXT_FIELDS.includes(u.field)) continue; setPath(s, u.field, u.text); if (!imp.result.local) s.ai[u.field] = true; }
      put(E.normalize(def, { sops: [s] }).sops[0]); st.improve = null;
      changed(); runAssess(); announce('Added to your SOP and reassessed.');
    }
    // ------------------------------------------------------------ Handoff Test, versions, export
    function handoffTab(s) {
      const H = def.handoff; const h = s.handoff;
      return `<div class="sop-handoff"><p class="sop-lead">${esc(H.lead)}</p>${H.questions.map((q, i) => `<fieldset class="sop-field sop-hq"><legend>${i + 1}. ${esc(q.q)}</legend><div class="sop-seg-r">${H.answers.map(o => `<label class="sop-radio-pill"><input type="radio" name="${uid}-h-${q.id}" value="${o.id}" data-handoff="${q.id}"${h.answers[q.id] === o.id ? ' checked' : ''} data-k="h-${q.id}-${o.id}"> ${esc(o.label)}</label>`).join('')}</div></fieldset>`).join('')}
<div class="sop-grid2"><div class="sop-field"><label for="${uid}-ht">Who tested it? (optional)</label><input id="${uid}-ht" type="text" value="${esc(h.tester)}" data-hf="tester" data-k="ht"></div></div>
<div class="sop-field"><label for="${uid}-hn">Testing notes</label><textarea id="${uid}-hn" rows="3" data-hf="notes" data-k="hn" placeholder="What happened when someone else followed it? Where did they get stuck?">${esc(h.notes)}</textarea></div>
<div class="sop-field"><label for="${uid}-hi">Improvements to make</label><textarea id="${uid}-hi" rows="2" data-hf="improvements" data-k="hi">${esc(h.improvements)}</textarea></div>
<label class="sop-chk"><input type="checkbox" data-tested${s.tested ? ' checked' : ''} data-k="tested2"> Someone has tested this SOP in practice</label>
<p class="sop-small sop-muted">Documented and tested are tracked separately. The Handoff Test isn’t required to complete Day 11.</p></div>`;
    }
    function versionsTab(s) {
      const cur = {}; for (const k of E.CONTENT_KEYS) cur[k] = s[k];
      return `<div class="sop-versions"><p>Current version: <strong>${esc(E.versionLabel(s))}</strong> · ${esc(def.statuses.find(x => x.id === s.status).label)}. Publishing as Active starts a new major version (v1.0, v2.0…).</p>
<div class="sop-field"><label for="${uid}-vn">What changed? (optional)</label><input id="${uid}-vn" type="text" data-vnote data-k="vn" placeholder="e.g. Added exception rules and the deposit follow-up"></div>
<div class="sop-row"><button type="button" class="sop-btn sop-btn-secondary" data-act="save-version" data-k="sv">Save a version</button><button type="button" class="sop-btn sop-btn-secondary" data-act="dup" data-id="${esc(s.id)}" data-k="dup-cur">${icon('copy')} Duplicate this SOP</button></div>
${s.versions.length ? `<ol class="sop-vlist" reversed>${s.versions.slice().reverse().map(v => { const ch = E.changedSections(def, v.content, cur); return `<li><p><strong>v${esc(v.n)}</strong> · ${esc(date(v.at))} · ${esc(v.note)}</p><p class="sop-small sop-muted">${ch.length ? `Different now: ${esc(ch.join(', '))}` : 'Same as the current content'}</p>
${st.confirm === `restore:${v.id}` ? `<p class="sop-small">Restore v${esc(v.n)}? Your current content is saved as a version first.</p><div class="sop-row"><button type="button" class="sop-btn sop-btn-sm sop-btn-primary" data-act="restore-yes" data-id="${esc(v.id)}" data-k="ry-${esc(v.id)}">Restore</button><button type="button" class="sop-link" data-act="del-no" data-k="rn">Cancel</button></div>` : `<button type="button" class="sop-link" data-act="restore" data-id="${esc(v.id)}" data-k="rs-${esc(v.id)}"${ch.length ? '' : ' disabled'}>Restore this version</button>`}</li>`; }).join('')}</ol><p class="sop-small sop-muted">The last ${def.limits.versions} versions are kept.</p>` : '<p class="sop-muted">No saved versions yet.</p>'}</div>`;
    }
    function exportTab(s) {
      return `<div class="sop-export"><p>Download this SOP to use outside Smooth Operators: share it with your team, print it, or add it to your own documentation.</p>
<div class="sop-row"><button type="button" class="sop-btn sop-btn-primary" data-act="pdf" data-k="pdf">Download PDF</button><button type="button" class="sop-btn sop-btn-secondary" data-act="word" data-k="word">Download Word document</button><button type="button" class="sop-btn sop-btn-secondary" data-act="checklist" data-k="chk">Printable checklist</button></div>
<p class="sop-small sop-muted">Every export includes the SOP number, version, status, responsible roles, linked standards and review dates.</p>
${s.source ? `<details class="sop-orig"><summary data-k="orig">Your original ${s.source.kind === 'talk' ? 'description' : `document${s.source.name ? ` (${esc(s.source.name)})` : ''}`}</summary><pre>${esc(s.source.text)}</pre></details>` : ''}</div>`;
    }
    const plainPdf = t => String(t == null ? '' : t).replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/→/g, '->').replace(/[·•]/g, '-').replace(/…/g, '...').replace(/[^\x09\x0a\x0d\x20-\x7e\xa0-\xff]/g, '');
    const fileName = (d, ext) => `${d.code}-${d.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'sop'}.${ext}`;
    function downloadBlob(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
    function docHtml(d, { checklist = false } = {}) {
      const rows = xs => xs.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v).replace(/\n/g, '<br>')}</td></tr>`).join('');
      const head = `<p class="k">${d.business ? `${esc(d.business)} &middot; ` : ''}Standard Operating Procedure</p><h1>${esc(d.title)}</h1><p class="m">${esc(d.code)} &middot; ${esc(d.version)} &middot; ${esc(d.status)}${d.tested ? ' &middot; Tested' : ''} &middot; Updated ${esc(d.updated)}${d.next_review ? ` &middot; Next review ${esc(d.next_review)}` : ''}</p>`;
      const css = 'body{font-family:Georgia,serif;color:#24323b;max-width:46rem;margin:2rem auto;padding:0 1rem;line-height:1.5}h1{font-weight:400;color:#13293d;margin:.2rem 0}h2{font-size:1.1rem;color:#13293d;border-bottom:1px solid #ddd5c8;padding-bottom:.2rem;margin-top:1.6rem}.k,.m{font-family:Arial,sans-serif;font-size:.8rem;color:#5b6670;margin:0}table{border-collapse:collapse;width:100%}th{text-align:left;vertical-align:top;width:34%;padding:.3rem .6rem .3rem 0;font-family:Arial,sans-serif;font-size:.85rem}td{padding:.3rem 0;vertical-align:top}li{margin:.5rem 0}.d{font-size:.9rem;margin:.15rem 0}.box{display:inline-block;width:.9rem;height:.9rem;border:1.5px solid #13293d;margin-right:.5rem;vertical-align:-.1rem}.f{font-family:Arial,sans-serif;font-size:.75rem;color:#5b6670;margin-top:2rem}@media print{body{margin:0}}';
      if (checklist) {
        return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(d.title)} checklist</title><style>${css}</style></head><body>${head}
${d.start.length ? `<h2>Before you begin</h2><ul style="list-style:none;padding:0">${d.start.map(([k, v]) => `<li><span class="box"></span><strong>${esc(k)}:</strong> ${esc(v)}</li>`).join('')}</ul>` : ''}
<h2>Steps</h2><ol style="list-style:none;padding:0">${d.steps.map(x => `<li><span class="box"></span><strong>${x.n}. ${esc(x.title)}</strong>${x.who ? ` &middot; ${esc(x.who)}` : ''}${x.quality ? `<p class="d" style="margin-left:1.4rem">Check: ${esc(x.quality)}</p>` : ''}${x.handoff ? `<p class="d" style="margin-left:1.4rem">Handoff: ${esc(x.handoff)}</p>` : ''}</li>`).join('')}</ol>
${d.quality.length ? `<h2>Before you call it done</h2><ul style="list-style:none;padding:0">${d.quality.filter(([k]) => /Verify|Successful|Record/.test(k)).map(([k, v]) => `<li><span class="box"></span><strong>${esc(k)}:</strong> ${esc(v)}</li>`).join('')}</ul>` : ''}
<p class="f">Completed by ____________________ Date __________</p></body></html>`;
      }
      return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(d.title)}</title><style>${css}</style></head><body>${head}
${d.general.length ? `<h2>General Information</h2><table>${rows(d.general)}</table>` : ''}${d.start.length ? `<h2>Getting Started</h2><table>${rows(d.start)}</table>` : ''}
<h2>Step-by-Step Instructions</h2><ol>${d.steps.map(x => `<li><strong>${esc(x.title)}</strong>${x.who ? ` &middot; ${esc(x.who)}` : ''}${x.minutes ? ` &middot; about ${x.minutes} min` : ''}${x.instructions ? `<p class="d">${esc(x.instructions).replace(/\n/g, '<br>')}</p>` : ''}${[['Technology', x.techs], ['Output', x.output], ['Resources', x.resources], ['Decision', x.decision], ['Quality check', x.quality], ['Handoff', x.handoff]].filter(y => y[1]).map(([k, v]) => `<p class="d"><strong>${k}:</strong> ${esc(v)}</p>`).join('')}${x.links.length ? `<p class="d">${x.links.map(l => `${esc(l.label || '')}${l.url ? ` (${esc(l.url)})` : ''}`).join('; ')}</p>` : ''}</li>`).join('')}</ol>
${d.rules.length ? `<h2>Decision Rules and Exceptions</h2><table>${rows(d.rules)}</table>` : ''}${d.quality.length ? `<h2>Quality and Completion</h2><table>${rows(d.quality)}</table>` : ''}${d.maint.length ? `<h2>Maintenance</h2><table>${rows(d.maint)}</table>` : ''}
${d.materials.length ? `<h2>Supporting Materials</h2><ul>${d.materials.map(l => `<li>${esc(l.label || l.url)}${l.url ? ` (${esc(l.url)})` : ''}</li>`).join('')}</ul>` : ''}
${d.versions.length ? `<h2>Revision History</h2><table>${d.versions.map(v => `<tr><th>${esc(v.n)} &middot; ${esc(v.at)}</th><td>${esc(v.note)}</td></tr>`).join('')}</table>` : ''}
<p class="f">Built with the Smooth Operators SOP Builder.</p></body></html>`;
    }
    function printHtml(html) {
      const w = root.open('', '_blank');
      if (!w) { downloadBlob(new Blob([html], { type: 'text/html' }), 'sop.html'); return; }
      w.document.open(); w.document.write(html); w.document.close(); w.focus(); setTimeout(() => { try { w.print(); } catch { /* closed */ } }, 300);
    }
    async function exportPdf(btn) {
      const d = E.docData(def, st.a, related, sop().id);
      if (!opts.loadPdf) { printHtml(docHtml(d)); return; }
      btn.disabled = true; btn.textContent = 'Preparing…';
      try {
        const jsPDF = await opts.loadPdf();
        const doc = new jsPDF({ unit: 'pt', format: 'letter' });
        const Wd = doc.internal.pageSize.getWidth(), Hd = doc.internal.pageSize.getHeight(), M = 54;
        let y = M;
        const room = h => { if (y + h > Hd - M) { doc.addPage(); y = M; } };
        const text = (t, { size = 10.5, bold = false, color = [36, 50, 59], gap = 4, indent = 0 } = {}) => {
          doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size); doc.setTextColor(...color);
          for (const line of doc.splitTextToSize(plainPdf(t), Wd - M * 2 - indent)) { room(size * 1.35); doc.text(line, M + indent, y); y += size * 1.35; }
          y += gap;
        };
        const head = t => { room(44); y += 8; text(t, { size: 13, bold: true, color: [19, 41, 61], gap: 2 }); doc.setDrawColor(221, 213, 200); doc.line(M, y, Wd - M, y); y += 10; };
        const pairs = xs => xs.forEach(([k, v]) => { text(k, { bold: true, size: 9.5, color: [19, 41, 61], gap: 0 }); text(v, { indent: 10, gap: 5 }); });
        text(`${d.business ? `${d.business} - ` : ''}Standard Operating Procedure`, { size: 9, color: [91, 102, 112] });
        text(d.title, { size: 22, color: [19, 41, 61], gap: 2 });
        text(`${d.code} - ${d.version} - ${d.status}${d.tested ? ' - Tested' : ''} - Updated ${d.updated}${d.next_review ? ` - Next review ${d.next_review}` : ''}`, { size: 9, color: [91, 102, 112], gap: 8 });
        if (d.general.length) { head('General Information'); pairs(d.general); }
        if (d.start.length) { head('Getting Started'); pairs(d.start); }
        head('Step-by-Step Instructions');
        d.steps.forEach(x => { text(`${x.n}. ${x.title}${x.who ? ` (${x.who})` : ''}${x.minutes ? ` - about ${x.minutes} min` : ''}`, { bold: true, gap: 1 }); if (x.instructions) text(x.instructions, { indent: 14, gap: 1 });
          [['Technology', x.techs], ['Output', x.output], ['Resources', x.resources], ['Decision', x.decision], ['Quality check', x.quality], ['Handoff', x.handoff]].filter(z => z[1]).forEach(([k, v]) => text(`${k}: ${v}`, { indent: 14, size: 9.5, gap: 0 }));
          x.links.forEach(l => text(`${l.label || ''}${l.url ? ` ${l.url}` : ''}`, { indent: 14, size: 9, color: [11, 89, 96], gap: 0 })); y += 6; });
        if (d.rules.length) { head('Decision Rules and Exceptions'); pairs(d.rules); }
        if (d.quality.length) { head('Quality and Completion'); pairs(d.quality); }
        if (d.maint.length) { head('Maintenance'); pairs(d.maint); }
        if (d.materials.length) { head('Supporting Materials'); d.materials.forEach(l => text(`- ${l.label || ''}${l.url ? ` ${l.url}` : ''} (${l.kind})`)); }
        if (d.versions.length) { head('Revision History'); d.versions.forEach(v => text(`${v.n} - ${v.at} - ${v.note}`, { size: 9.5 })); }
        doc.save(fileName(d, 'pdf'));
      } catch { printHtml(docHtml(d)); }
      btn.disabled = false; btn.textContent = 'Download PDF';
    }

    // ------------------------------------------------------------ completion
    function renderDone() {
      const s = sop();
      el.innerHTML = `<section class="sop-done${reduced() ? '' : ' is-revealing'}"><div class="sop-done-mark" aria-hidden="true"><svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="24"/><path d="M15 27l7 7 15-16"/></svg></div>
<h2 class="sop-title" tabindex="-1">${esc(def.completion.title)}</h2>${def.completion.body.map(b => `<p class="sop-lead">${esc(b)}</p>`).join('')}
${s ? `<div class="sop-done-card"><p class="sop-kicker">${esc(s.code)} · ${esc(E.versionLabel(s))}</p><p class="sop-done-t">${esc(s.general.title)}</p><p class="sop-small">${plural(s.steps.length, 'step')}${E.responsible(def, s).length ? ` · ${esc(E.responsible(def, s).map(W).join(', '))}` : ''}</p>
${E.hasWho(s.general.future) ? `<p class="sop-small"><strong>Could eventually be run by:</strong> ${esc(W(s.general.future))}</p>` : `<div class="sop-done-act"><p class="sop-small"><strong>Today’s Small doable action:</strong> identify one person or role that could eventually run this without you.</p>${whoSelect('general.future', s.general.future, lab('general.future'))}</div>`}</div>` : ''}
<div class="sop-row sop-done-btns">${exitHref ? `<a class="sop-btn sop-btn-primary" href="${esc(exitHref)}">Return to Today’s Lesson</a>` : ''}<button type="button" class="sop-btn sop-btn-secondary" data-act="library" data-tab="library" data-k="lib">View My SOP Library</button></div>
${opts.next ? nextHtml(opts.next) : ''}<p class="sop-save" data-save role="status" aria-live="polite"></p></section>${sr}`;
      setSave(st.readOnly ? 'readonly' : 'idle');
    }
    async function saveSop(btn) {
      const s = sop(); if (!s) return;
      const m = E.minimum(def, s);
      if (!m.complete) {
        m.missing.forEach(x => st.open.add(x.section));
        if (st.sopTab !== 'edit') st.sopTab = 'edit';
        render();
        const mb = el.querySelector('[data-missing]');
        mb.hidden = false; mb.innerHTML = `<p>Your SOP is saved as a draft. To count as a usable SOP, it still needs: ${esc(E.listJoin(m.missing.map(x => x.label.toLowerCase())))}.</p>`;
        await settle(); mb.focus(); return;
      }
      const box = el.querySelector('[data-missing]');
      btn.disabled = true; btn.textContent = 'Saving…';
      const first = !st.a.day11;
      if (s.status === 'draft') s.status = 'in_progress';
      if (first) st.a.day11 = { sop_id: s.id, at: new Date().toISOString() };
      try {
        await settle();
        await opts.adapter.submit(clone(E.normalize(def, st.a)));
        st.submitted = true;
        if (first) { st.view = 'done'; st.a.view = 'library'; render(); focusTitle(); return; }
        btn.disabled = false; btn.textContent = 'Save SOP'; announce('SOP saved.'); setSave('saved');
      } catch (e) {
        if (isReadOnlyError(e)) { st.readOnly = true; if (first) { st.view = 'done'; render(); } return; }
        if (first) st.a.day11 = null;
        btn.disabled = false; btn.textContent = 'Save SOP'; box.hidden = false; box.innerHTML = `<p>${esc((e && e.message) || 'That didn’t save. Try again.')}</p>`; box.focus();
      }
    }

    // ------------------------------------------------------------ voice typing
    function stopMic() { if (recog) { try { recog.stop(); } catch { /* already stopped */ } recog = null; } st.listening = false; }
    function toggleMic() {
      if (st.listening) { stopMic(); rerender(); return; }
      const R = opts.speech || root.SpeechRecognition || root.webkitSpeechRecognition; if (!R) return;
      recog = new R(); recog.continuous = true; recog.interimResults = false; recog.lang = (root.navigator && root.navigator.language) || 'en-US';
      const base = st.draft.talk;
      let heard = '';
      recog.onresult = ev => { for (let i = ev.resultIndex; i < ev.results.length; i++) if (ev.results[i].isFinal) heard += `${ev.results[i][0].transcript.trim()} `; st.draft.talk = `${base}${base && !/\s$/.test(base) ? ' ' : ''}${heard}`.trimStart(); const ta = el.querySelector('[data-draft="talk"]'); if (ta) ta.value = st.draft.talk; };
      recog.onerror = ev => {
        const why = ev && ev.error;
        const msg = why === 'not-allowed' || why === 'service-not-allowed' ? 'Your browser didn’t allow the microphone. Allow it in the address bar, or use your keyboard’s microphone key, or type instead.'
          : why === 'no-speech' ? 'I didn’t hear anything. Try again, a little closer to the microphone.'
          : why === 'audio-capture' ? 'No microphone was found. Use your keyboard’s microphone key, or type instead.'
          : why === 'network' ? 'Voice typing needs an internet connection. Try again, or type instead.'
          : 'Voice typing stopped. Try again, or type instead.';
        st.listening = false; recog = null;
        if (!destroyed && st.view === 'talk') { rerender(); const s2 = el.querySelector('[data-mic-state]'); if (s2) s2.textContent = msg; }
      };
      recog.onend = () => { if (st.listening && recog) { st.listening = false; recog = null; if (!destroyed && st.view === 'talk') rerender(); } };
      try { recog.start(); st.listening = true; } catch { st.listening = false; }
      rerender();
    }

    // ------------------------------------------------------------ events (delegated)
    function onInput(e) {
      const t = e.target; const s = sop(); const d = t.dataset;
      if (d.filter !== undefined && t.type !== 'checkbox') { st.filter[d.filter] = t.value; if (t.tagName === 'SELECT') rerender(); else rerender(); return; }
      if (d.draft) { st.draft[d.draft] = t.value; st.a.draft = { kind: d.draft, text: t.value.slice(0, def.limits.source_chars), name: st.draft.name }; changed({ wait: 1200, touch: false }); return; }
      if (d.newProc !== undefined) { st.draft.procName = t.value; return; }
      if (d.iq && st.improve) { st.improve.answers[d.iq] = t.value; return; }
      if (!s) return;
      if (d.f) { setPath(s, d.f, t.value); if (d.f === 'general.title') { const h = el.querySelector('.sop-title'); if (h) h.textContent = t.value || 'Untitled SOP'; } changed({ wait: 600 }); refreshMeta(); const fld = t.closest('.sop-field'); if (fld) fld.classList.remove('is-ai'); return; }
      if (d.sf) { const x = s.steps.find(y => y.id === d.sf); if (!x) return; x[d.field] = d.field === 'minutes' ? (t.value === '' ? null : Math.max(0, Math.round(Number(t.value)) || 0)) : t.value; x.ai = x.ai.filter(f => f !== d.field);
        if (d.field === 'title') { const tt = el.querySelector(`[data-step="${CSS.escape(x.id)}"] .sop-step-title`); if (tt) tt.textContent = t.value || 'Untitled step'; } changed({ wait: 600 }); refreshMeta(); return; }
      if (d.whoName) { const w = t.value.trim() ? { kind: 'person', name: t.value.trim() } : {}; if (d.whoName === 'roles+') return; whoSet(s, d.whoName, w); changed({ wait: 700 }); refreshMeta(); return; }
      if (d.link) { const list = d.link === 'sop' ? s.materials : (s.steps.find(y => y.id === d.link) || {}).links; if (!list || !list[d.i]) return; list[d.i][d.lf] = t.value; changed({ wait: 700 }); return; }
      if (d.hf) { s.handoff[d.hf] = t.value; s.handoff.at = new Date().toISOString(); changed({ wait: 700 }); return; }
    }
    function onChange(e) {
      const t = e.target; const s = sop(); const d = t.dataset;
      if (d.filter === 'archived') { st.filter.archived = t.checked; rerender(); return; }
      if (d.file !== undefined) { const f = t.files && t.files[0]; if (!f) return; const stt = el.querySelector('[data-file-state]'); const err = el.querySelector('[data-error]'); stt.textContent = 'Reading…'; err.hidden = true;
        readFile(f).then(text => { st.draft.import = text.slice(0, def.limits.source_chars); st.draft.name = f.name; st.a.draft = { kind: 'import', text: st.draft.import, name: f.name }; changed({ touch: false }); rerender(); announce(`Loaded ${f.name}.`); },
          ex => { stt.textContent = ''; err.hidden = false; err.textContent = ex.message; t.value = ''; }); return; }
      if (d.pickProc !== undefined) { st.pickProc = t.value; st.pickVersion = 'current'; rerender(); return; }
      if (d.pickVer !== undefined) { st.pickVersion = t.value; return; }
      if (!s) return;
      if (d.who) {
        const v = t.value; const target = d.who;
        if (v === '__person' || v === '__new') { st.whoMode[target] = v === '__person' ? 'person' : 'new'; rerender(); const n = el.querySelector(`[data-${v === '__person' ? 'who-name' : 'new-role'}="${CSS.escape(target)}"]`); if (n) n.focus(); return; }
        delete st.whoMode[target];
        const w = v === 'me' ? { kind: 'me' } : v.startsWith('r:') ? E.roleWho(def, st.a, related, v.slice(2)) : {};
        if (v.startsWith('r:') && !w.kind) { const cur = whoGet(s, target); if (cur && cur.kind === 'role') return; }
        if (target === 'roles+') { if (E.hasWho(w) && !s.general.roles.some(y => E.whoKey(y) === E.whoKey(w))) s.general.roles.push(w); }
        else whoSet(s, target, w);
        changed(); rerender(); return;
      }
      if (d.tech) { const list = d.tech === 'start' ? s.start.techs : (s.steps.find(y => y.id === d.tech) || {}).techs; if (!list) return;
        const tch = E.techs(def, st.a, related).find(x => x.id === t.value) || list.find(x => x.id === t.value);
        if (t.checked && tch && !list.some(x => x.id === tch.id)) list.push({ id: tch.id, name: tch.name }); if (!t.checked) { const i = list.findIndex(x => x.id === t.value); if (i >= 0) list.splice(i, 1); }
        if (d.tech === 'start') delete s.src['start.techs']; changed(); refreshMeta(); return; }
      if (d.check) { setPath(s, d.check, t.checked); changed(); refreshMeta(); return; }
      if (d.fn !== undefined) { if (t.value === '__new') { st.whoMode.fn = 'new'; rerender(); const n = el.querySelector('[data-fn-new]'); if (n) n.focus(); return; } delete st.whoMode.fn; const f = E.functions(def, st.a, related).find(x => x.id === t.value); s.general.function = f ? { id: f.id, name: f.name } : null; delete s.src['general.function']; changed(); rerender(); return; }
      if (d.proc !== undefined) { const p = E.processes(related).find(x => x.id === t.value); const u = st.a.added.processes.find(x => x.id === t.value);
        s.general.process = p ? { id: p.id, name: p.name, version: 'current' } : u ? { id: u.id, name: u.name, version: 'unmapped' } : null; delete s.src['general.process']; changed(); return; }
      if (d.std !== undefined) { const x = uniqBy([...s.quality.standards, ...E.standards(related)], 'id').find(y => y.id === t.value); if (t.checked && x && !s.quality.standards.some(y => y.id === x.id)) s.quality.standards.push({ id: x.id, name: x.name, text: x.text || '' }); if (!t.checked) s.quality.standards = s.quality.standards.filter(y => y.id !== t.value); changed(); refreshMeta(); return; }
      if (d.dec !== undefined) { const x = uniqBy([...s.rules.decisions, ...E.decisions(related)], 'id').find(y => y.id === t.value); if (t.checked && x && !s.rules.decisions.some(y => y.id === x.id)) s.rules.decisions.push({ id: x.id, name: x.name, summary: x.summary || '' }); if (!t.checked) s.rules.decisions = s.rules.decisions.filter(y => y.id !== t.value); changed(); return; }
      if (d.review !== undefined) { s.maint.review = t.value; changed(); rerender(); return; }
      if (d.lastrev !== undefined) { s.maint.last_reviewed = t.value || null; changed(); rerender(); return; }
      if (d.status !== undefined) { put(E.setStatus(def, s, t.value)); changed(); rerender(); announce(`Status: ${def.statuses.find(x => x.id === t.value).label}.`); return; }
      if (d.tested !== undefined) { s.tested = t.checked; s.tested_at = t.checked ? new Date().toISOString() : null; changed(); rerender(); return; }
      if (d.handoff) { s.handoff.answers[d.handoff] = t.value; s.handoff.at = new Date().toISOString(); if (d.handoff === 'tested' && t.value === 'yes' && !s.tested) { s.tested = true; s.tested_at = s.handoff.at; } changed(); rerender(); return; }
      if (d.link && t.tagName === 'SELECT') { onInput(e); }
    }
    function onToggle(e) { const d = e.target.closest && e.target.closest('details[data-sec]'); if (!d || !el.contains(d)) return; if (d.open) st.open.add(d.dataset.sec); else st.open.delete(d.dataset.sec); }
    async function onClick(e) {
      const b = e.target.closest('[data-act]'); if (!b || !el.contains(b) || b.disabled) return;
      const act = b.dataset.act; const id = b.dataset.id; let s = sop();
      switch (act) {
        case 'retry': save.attempt = 0; flush(); return;
        case 'library': stopMic(); if (b.dataset.tab) { st.tab = 'library'; st.a.tab = 'library'; } go('library'); return;
        case 'tab': st.tab = b.dataset.tab; st.a.tab = st.tab; changed({ touch: false, wait: 400 }); rerender(); return;
        case 'lv': st.libView = b.dataset.v; rerender(); return;
        case 'create': stopMic(); st.pendingProc = null; go('create'); return;
        case 'path': { const p = b.dataset.path; if (p === 'scratch') { const n = E.newSop(def, st.a, related, 'scratch'); st.a.sops.push(n); st.a.active = n.id; st.open = new Set(['general', 'steps']); changed(); openSop(n.id); return; } go(p === 'process' ? 'process' : p); return; }
        case 'new-proc': {
          const name = (st.draft.procName || '').trim();
          if (!name) { const er = el.querySelector('[data-error]'); er.hidden = false; er.textContent = 'Name the process first.'; const n = el.querySelector('[data-new-proc]'); if (n) n.focus(); return; }
          const proc = E.addProcess(def, st.a, name); st.draft.procName = '';
          if (b.dataset.how === 'talk') { st.pendingProc = proc; go('talk'); return; }
          const n = E.newSop(def, st.a, related, 'scratch'); n.general.title = proc.name; n.general.process = proc;
          st.a.sops.push(n); st.open = new Set(['general', 'steps']); changed(); openSop(n.id); return;
        }
        case 'from-process': st.pickProc = id; st.pickVersion = 'current'; go('process'); return;
        case 'build-process': { const n = E.fromProcess(def, st.a, related, st.pickProc, st.pickVersion); if (!n) return; st.a.sops.push(n); st.open = new Set(['general', 'steps']); st.openSteps = new Set(n.steps.slice(0, 1).map(x => x.id)); changed(); openSop(n.id); announce(`Draft built with ${plural(n.steps.length, 'step')}.`); return; }
        case 'organize': organize(b.dataset.kind); return;
        case 'mic': toggleMic(); return;
        case 'open': openSop(id); return;
        case 'dup': { const c = E.duplicateSop(def, st.a, id); if (!c) return; st.a.sops.push(c); changed(); openSop(c.id); announce('Duplicated. You’re editing the copy.'); return; }
        case 'archive': case 'unarchive': { const x = st.a.sops.find(y => y.id === id); if (!x) return; x.status = act === 'archive' ? 'archived' : 'draft'; stamp(x); changed({ touch: false }); rerender(); announce(act === 'archive' ? 'Archived.' : 'Restored as a draft.'); return; }
        case 'del': st.confirm = `del:${id}`; rerender(); return;
        case 'del-no': st.confirm = null; rerender(); return;
        case 'del-yes': st.a.sops = st.a.sops.filter(y => y.id !== id); if (st.a.active === id) st.a.active = null; if (st.a.day11 && st.a.day11.sop_id === id) st.a.day11 = null; st.confirm = null; changed({ touch: false }); rerender(); announce('Deleted.'); return;
        case 'complete-day': completeDay(b); return;
        case 'exit': b.textContent = 'Saving…'; await settle(); root.location.href = exitHref; return;
      }
      if (!s) return;
      switch (act) {
        case 'sop-tab': st.sopTab = b.dataset.tab; st.improve = null; if (st.sopTab === 'assess') st.assessment = E.assess(def, st.a, related, s.id); rerender(); { const tb = el.querySelector(`[data-tab="${CSS.escape(st.sopTab)}"][role="tab"]`); if (tb) tb.focus(); } return;
        case 'confirm-ai': delete s.ai[b.dataset.path]; changed(); rerender(); return;
        case 'confirm-step-ai': { const x = s.steps.find(y => y.id === id); if (x) x.ai = x.ai.filter(f => f !== b.dataset.field); changed(); rerender(); return; }
        case 'accept-change': put(E.acceptChange(def, st.a, related, s, b.dataset.key)); changed(); rerender(); announce('Updated to the new wording.'); return;
        case 'keep-change': put(E.keepChange(def, st.a, related, s, b.dataset.key)); changed(); rerender(); return;
        case 'add-role': { const target = b.dataset.target; const inp = el.querySelector(`[data-new-role="${CSS.escape(target)}"]`); const w = E.addRole(def, st.a, inp && inp.value); if (!w) return; delete st.whoMode[target]; if (target === 'roles+') { if (!s.general.roles.some(y => E.whoKey(y) === E.whoKey(w))) s.general.roles.push(w); } else whoSet(s, target, w); changed(); rerender(); announce(`Added the role ${w.label}.`); return; }
        case 'role-rm': s.general.roles.splice(Number(b.dataset.i), 1); changed(); rerender(); return;
        case 'add-tech': { const target = b.dataset.target; const inp = el.querySelector(`[data-tech-new="${CSS.escape(target)}"]`); const name = inp && inp.value.trim(); if (!name) return; const tch = E.matchTechs(def, st.a, related, [name])[0] || E.addTech(def, st.a, name); const list = target === 'start' ? s.start.techs : (s.steps.find(y => y.id === target) || {}).techs; if (list && tch && !list.some(x => x.id === tch.id)) list.push(tch); changed(); rerender(); announce(`Added ${tch.name}.`); return; }
        case 'add-fn': { const inp = el.querySelector('[data-fn-new]'); const f = E.addFunction(def, st.a, inp && inp.value); if (!f) return; delete st.whoMode.fn; s.general.function = f; changed(); rerender(); return; }
        case 'reviewed': put(E.markReviewed(def, s)); changed(); rerender(); announce('Marked as reviewed today.'); return;
        case 'expand-all': { const all = s.steps.every(x => st.openSteps.has(x.id)); st.openSteps = all ? new Set() : new Set(s.steps.map(x => x.id)); rerender(); return; }
        case 'step-toggle': if (st.openSteps.has(id)) st.openSteps.delete(id); else st.openSteps.add(id); rerender(); return;
        case 'add-step': { const r = E.addStep(def, s); put(r.sop); st.openSteps.add(r.id); changed(); rerender(); focusStep(r.id); return; }
        case 'step-add-below': { const r = E.addStep(def, s, id); put(r.sop); st.openSteps.add(r.id); changed(); rerender(); focusStep(r.id); return; }
        case 'step-dup': { const r = E.duplicateStep(def, s, id); put(r.sop); if (r.id) st.openSteps.add(r.id); changed(); rerender(); announce('Step duplicated.'); return; }
        case 'step-del': st.confirm = `step:${id}`; rerender(); return;
        case 'step-del-yes': put(E.removeStep(def, s, id)); s = sop(); s.general.roles = mergeRoles(s).filter(w => s.steps.some(x => E.whoKey(x.who) === E.whoKey(w)) || s.general.roles.some(y => E.whoKey(y) === E.whoKey(w))); st.confirm = null; changed(); rerender(); announce('Step deleted.'); return;
        case 'step-up': case 'step-down': { put(E.moveStep(def, s, id, act === 'step-up' ? 'up' : 'down')); changed(); rerender(); const i = sop().steps.findIndex(x => x.id === id); announce(`Moved to step ${i + 1}.`); const n = el.querySelector(`[data-k="${act === 'step-up' ? 'su' : 'sd'}-${CSS.escape(id)}"]`); if (n && !n.disabled) n.focus(); else { const o = el.querySelector(`[data-k="stt-${CSS.escape(id)}"]`); if (o) o.focus(); } return; }
        case 'link-add': { const list = b.dataset.target === 'sop' ? s.materials : (s.steps.find(y => y.id === b.dataset.target) || {}).links; if (!list) return; list.push({ id: E.newId('l'), label: '', url: '', kind: 'link' }); changed({ wait: 2000 }); rerender(); const n = el.querySelector(`[data-k="ll-${CSS.escape(b.dataset.target)}-${list.length - 1}"]`); if (n) n.focus(); return; }
        case 'link-rm': { const list = b.dataset.target === 'sop' ? s.materials : (s.steps.find(y => y.id === b.dataset.target) || {}).links; if (!list) return; list.splice(Number(b.dataset.i), 1); changed(); rerender(); return; }
        case 'ai-expand': {
          st.busy = 'expand'; rerender();
          try {
            await settle();
            const r = await opts.adapter.assist({ action: 'expand', target_id: s.id });
            const sug = r && r.suggestions && r.suggestions[0];
            if (sug && sug.kind === 'expand' && sug.steps.length) {
              st.undo = clone(sop());
              const cur = clone(sop());
              for (const x of sug.steps) { const y = cur.steps.find(z => z.id === x.id); if (!y) continue; for (const f of ['instructions', 'output', 'quality']) if (x[f] && (!y[f] || f === 'instructions')) { y[f] = f === 'instructions' && y.instructions && !sug.local ? x[f] : y[f] || x[f]; if (!sug.local) y.ai = [...new Set([...y.ai, f])]; } }
              put(E.normalize(def, { sops: [cur] }).sops[0]); sug.steps.forEach(x => st.openSteps.add(x.id)); changed();
              announce(sug.local ? 'Added prompts to the steps without instructions. Replace the bracketed parts with your details.' : 'Drafted instructions. Review each step marked AI draft.');
            } else announce('Every step already has instructions.');
          } catch (ex) { announce((ex && ex.message) || 'That didn’t work. Try again.'); }
          st.busy = null; rerender(); return;
        }
        case 'undo': if (st.undo) { put(st.undo); st.undo = null; changed(); rerender(); announce('Undone.'); } return;
        case 'answer': case 'skip': { const ta = el.querySelector('[data-answer]'); st.a = E.normalize(def, E.answerFollowup(def, st.a, related, s.id, id, act === 'skip' ? '' : (ta ? ta.value : ''))); changed(); rerender(); const n = el.querySelector('[data-answer]') || el.querySelector('[data-k="to-edit"]'); if (n) n.focus(); return; }
        case 'assess': runAssess(); return;
        case 'all-recs': st.showAllRecs = !st.showAllRecs; rerender(); return;
        case 'improve': st.improve = st.improve && st.improve.rec === b.dataset.rec ? null : { sid: s.id, rec: b.dataset.rec, answers: {}, result: null }; rerender(); return;
        case 'imp-run': runImprove(); return;
        case 'imp-accept': acceptImprove(); return;
        case 'imp-dismiss': if (st.improve) st.improve.result = null; rerender(); return;
        case 'goto-sec': st.sopTab = 'edit'; st.open.add(b.dataset.sec); render(); { const sec = el.querySelector(`[data-sec="${CSS.escape(b.dataset.sec)}"] summary`); if (sec) { sec.focus(); if (sec.scrollIntoView) sec.scrollIntoView({ block: 'start' }); } } return;
        case 'save-version': { const n = el.querySelector('[data-vnote]'); put(E.saveVersion(def, s, n ? n.value : '')); changed(); rerender(); announce(`Saved ${E.versionLabel(sop())}.`); return; }
        case 'restore': st.confirm = `restore:${id}`; rerender(); return;
        case 'restore-yes': put(E.restoreVersion(def, s, id)); st.confirm = null; changed(); rerender(); announce('Version restored.'); return;
        case 'pdf': exportPdf(b); return;
        case 'word': { const d = E.docData(def, st.a, related, s.id); downloadBlob(new Blob(['﻿', docHtml(d)], { type: 'application/msword' }), fileName(d, 'doc')); return; }
        case 'checklist': printHtml(docHtml(E.docData(def, st.a, related, s.id), { checklist: true })); return;
        case 'save-sop': saveSop(b); return;
      }
    }
    function focusStep(sid) { const n = el.querySelector(`[data-k="sf-${CSS.escape(sid)}-title"]`); if (n) n.focus(); }
    // Drag and drop to reorder steps (the up and down buttons do the same for keyboards and screen readers).
    let dragId = null;
    function onDragStart(e) { const h = e.target.closest && e.target.closest('[data-drag]'); if (!h) return; dragId = h.dataset.drag; e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', dragId); } catch { /* IE */ } h.closest('.sop-step').classList.add('is-dragging'); }
    function onDragOver(e) { if (!dragId) return; const li = e.target.closest && e.target.closest('[data-step]'); if (!li) return; e.preventDefault(); el.querySelectorAll('.sop-step.is-over').forEach(x => x.classList.remove('is-over')); li.classList.add('is-over'); }
    function onDrop(e) {
      if (!dragId) return; const li = e.target.closest && e.target.closest('[data-step]'); e.preventDefault();
      const s = sop(); const from = dragId; dragId = null;
      if (!li || !s) { rerender(); return; }
      const to = s.steps.findIndex(x => x.id === li.dataset.step);
      put(E.moveStep(def, s, from, to)); changed(); rerender(); announce(`Moved to step ${to + 1}.`);
    }
    function onDragEnd() { dragId = null; el.querySelectorAll('.sop-step.is-dragging,.sop-step.is-over').forEach(x => x.classList.remove('is-dragging', 'is-over')); }
    // "Build an AI prompt": the member's SOP so far, plus the question for this section or step.
    function aiPromptFor(key) {
      const s = sop(); if (!s || !def.ai_prompts) return null;
      const [kind, id] = key.split(':');
      const P = def.ai_prompts[kind === 'sec' ? id : 'step']; if (!P) return null;
      const d = E.docData(def, st.a, related, s.id);
      const steps = d.steps.map(x => `${x.n}. ${x.title}${x.who ? ` (${x.who})` : ''}${x.techs ? ` [${x.techs}]` : ''}`).join('\n');
      const ctx = [['SOP', d.title], ['Business function', s.general.function && s.general.function.name], ['Process', s.general.process && s.general.process.name],
        ['Purpose', s.general.purpose], ['Process owner', W(s.general.owner)], ['Trigger', s.start.trigger], ['Technology', s.start.techs.map(t => t.name).join(', ')], ['Steps', steps]];
      let title = def.sections.find(x => x.id === id) ? def.sections.find(x => x.id === id).label : '';
      if (kind === 'sec') {
        const sec = { general: ['general.scope'], start: ['start.prereqs', 'start.resources', 'start.access'], rules: ['rules.cannot_follow', 'rules.exceptions', 'rules.escalate_when', 'rules.independent'], quality: ['quality.success', 'quality.verify', 'quality.next', 'quality.record'], maint: ['maint.triggers'] }[id] || [];
        for (const f of sec) ctx.push([`${lab(f)} (my draft)`, getPath(s, f)]);
        if (id === 'rules' && s.rules.decisions.length) ctx.push(['My decision rights', s.rules.decisions.map(x => `${x.name}${x.summary ? `: ${x.summary}` : ''}`).join('\n')]);
        if (id === 'quality' && s.quality.standards.length) ctx.push(['My quality standards', s.quality.standards.map(x => `${x.name}${x.text ? `: ${x.text}` : ''}`).join('\n')]);
      } else {
        const i = s.steps.findIndex(x => x.id === id); const x = s.steps[i]; if (!x) return null;
        title = `Step ${i + 1}: ${x.title || 'Untitled step'}`;
        ctx.push(['The step I need help with', `Step ${i + 1}: ${x.title}`], ['Who does it', W(x.who)], ['Tools for this step', x.techs.map(t => t.name).join(', ')], ['My notes on this step', x.instructions], ['What it produces (my draft)', x.output], ['Next step', s.steps[i + 1] ? s.steps[i + 1].title : '']);
      }
      return { title, prompt: AI.compose({ tool: 'SOP Builder', task: P.task, business: d.business, context: ctx, ask: P.ask, format: P.format }) };
    }
    const detachAi = AI ? AI.attach(el, aiPromptFor) : () => {};
    el.addEventListener('input', onInput); el.addEventListener('change', onChange); el.addEventListener('click', onClick); el.addEventListener('toggle', onToggle, true);
    el.addEventListener('dragstart', onDragStart); el.addEventListener('dragover', onDragOver); el.addEventListener('drop', onDrop); el.addEventListener('dragend', onDragEnd);
    el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches && e.target.matches('[data-new-role],[data-tech-new],[data-fn-new]')) { e.preventDefault(); const b = e.target.parentNode.querySelector('button'); if (b) b.click(); } });

    function render() {
      if (destroyed) return;
      st.a = E.normalize(def, st.a);
      ({ library: renderLibrary, create: renderCreate, process: renderProcessPick, talk: renderTalk, import: renderImport, sop: renderSop, done: renderDone }[st.view] || renderLibrary)();
    }
    (async () => {
      try {
        const s = await opts.adapter.load();
        if (destroyed) return;
        st.a = E.normalize(def, s && s.answers ? s.answers : {});
        st.submitted = !!(s && s.submitted_at);
        st.tab = st.a.tab;
        if (st.a.draft) { st.draft[st.a.draft.kind] = st.a.draft.text; if (st.a.draft.kind === 'import') st.draft.name = st.a.draft.name; }
        // From the Toolkit, the library comes first; from Day 11, pick up where they left off.
        st.view = entry === 'toolkit' ? 'library' : st.a.view === 'sop' && sop() ? 'sop' : ['talk', 'import', 'create'].includes(st.a.view) ? st.a.view : 'library';
        render();
      } catch (e) {
        if (isReadOnlyError(e)) { st.readOnly = true; render(); return; }
        el.innerHTML = `<div class="sop-error" role="alert"><p>${esc((e && e.message) || 'This tool couldn’t load.')}</p></div>`;
      }
    })();
    function destroy() { destroyed = true; detachAi(); stopMic(); clearTimeout(save.timer); clearTimeout(save.debounce); el.removeEventListener('input', onInput); el.removeEventListener('change', onChange); el.removeEventListener('click', onClick); el.removeEventListener('toggle', onToggle, true); }
    return { destroy, getAnswers: () => clone(st.a), flush: settle };
  }

  // Admin: a member's SOP library, read-only.
  function mountReadOnly(el, { definition: def, response, related, engine: eng } = {}) {
    const E = eng || engine();
    const resp = response || {};
    const a = E.normalize(def, resp.answers || {});
    const status = { not_started: 'Not started', in_progress: 'In progress', completed: 'Completed' }[resp.status] || resp.status || '';
    el.classList.add('sop', 'sop-readonly');
    el.innerHTML = `<p>${esc(def.title)} · version ${esc(resp.tool_version || def.version)} · <strong>${esc(status)}</strong></p>
${a.sops.length ? `<ul>${a.sops.map(s => { const m = E.summary(def, a, related || null, s); const last = s.assessments[s.assessments.length - 1]; return `<li><strong>${esc(m.code)} ${esc(m.title)}</strong> <span class="sop-muted">(${esc(m.status_label)} · ${esc(m.version)} · ${plural(s.steps.length, 'step')}${m.complete ? ' · complete' : ''}${s.tested ? ' · tested' : ''}${last ? ` · Transferability ${last.overall}` : ''})</span>${m.process ? `<br>Process: ${esc(m.process)}` : ''}${m.roles.length ? `<br>Responsible: ${esc(m.roles.join(', '))}` : ''}</li>`; }).join('')}</ul>` : '<p class="sop-muted">No SOPs yet.</p>'}`;
  }

  T.tools[ID] = { id: ID, schema_version: 1, mount, mountReadOnly };
})(typeof self !== 'undefined' ? self : this);
