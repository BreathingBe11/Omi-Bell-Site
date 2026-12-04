/* Omi Toolkit · Business Process Mapper player (schema version 1).
   Process library (cards or list, filter by function, search) → for each process: 1 Define → 2 Map the Current State
   (an SVG workflow editor: add, edit, delete, duplicate, connect, reconnect, branch, parallel paths, reorder, drag, zoom,
   pan, fit, undo / redo, workflow or swimlane view, and a step list that does everything without dragging; the list is
   the default on phones) → 3 Analyze → 4 Design the Future State (Keep · Eliminate · Delegate · Automate · Simplify ·
   Combine, current / future / side by side, contextual suggestions, comparison) → 5 Commit → completion.
   Autosaves; resumes where the member left off; every stage stays editable.

   OmiToolkit.tools['business-process-mapper'].mount(el, { definition, adapter, related, next, context })
     adapter: load() · save(answers) · submit(answers) · synthesize()?
   OmiToolkit.tools['business-process-mapper'].mountReadOnly(el, { definition, response, related }) */
(function (root) {
  'use strict';
  const T = (root.OmiToolkit = root.OmiToolkit || {});
  T.tools = T.tools || {};
  const ID = 'business-process-mapper';
  const engine = () => (T.engines || {})[ID];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clone = o => JSON.parse(JSON.stringify(o == null ? {} : o));
  const isReadOnlyError = e => e && (e.code === 'read_only' || e.code === 'preview_read_only');
  const reduced = () => !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const narrow = () => !!(root.matchMedia && root.matchMedia('(max-width: 720px)').matches);
  const plural = (n, w, p) => `${n} ${n === 1 ? w : p || `${w}s`}`;
  const trunc = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trim()}…` : s);
  let seq = 0;

  const ICONS = {
    keep: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    eliminate: '<path d="M6 6l12 12M18 6L6 18"/>',
    delegate: '<circle cx="8" cy="8" r="3"/><path d="M3 19c.4-3 2.4-5 5-5"/><path d="M13 14h8M18 11l3 3-3 3"/>',
    automate: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
    simplify: '<path d="M4 7h16M7 12h10M10 17h4"/>',
    combine: '<path d="M5 5l6 7-6 7M19 5l-6 7 6 7"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    undo: '<path d="M9 7L4 12l5 5"/><path d="M4 12h10a6 6 0 0 1 0 12"/>',
    redo: '<path d="M15 7l5 5-5 5"/><path d="M20 12H10a6 6 0 0 0 0 12"/>',
    fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    zin: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5M8 11h6M11 8v6"/>',
    zout: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5M8 11h6"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    branch: '<circle cx="6" cy="6" r="2.2"/><circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="9" r="2.2"/><path d="M6 8.2v7.6M18 11.2c0 3-3 4-10 5"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    up: '<path d="M12 19V5M6 11l6-6 6 6"/>', down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>',
  };
  const icon = k => `<svg class="bpm-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[k] || ICONS.plus}</svg>`;

  // ------------------------------------------------------------ the map (SVG)
  const W = 172; const H = 70; const GX = 64; const GY = 34;
  function layout(E, g, mode, labelFor) {
    const L = E.live(g);
    const { lvl, back } = E.levels(g);
    const pos = new Map(); const lanes = [];
    if (mode === 'swimlane') {
      const order = E.ordered(g);
      const own = n => E.whoKey(n) || 'none';
      // Start and End sit in the lane of the step they lead to or come from.
      const keyOf = n => { if (n.type === 'start') { const e = g.edges.find(x => x.from === n.id); const m = e && L.find(y => y.id === e.to); return m && m.type !== 'end' ? own(m) : own(n); } if (n.type === 'end') { const e = g.edges.find(x => x.to === n.id); const m = e && L.find(y => y.id === e.from); return m && m.type !== 'start' ? own(m) : own(n); } return own(n); };
      const keys = []; order.forEach(n => { const k = keyOf(n); if (!keys.includes(k)) keys.push(k); });
      let y = 16;
      for (const k of keys) {
        const ns = order.filter(n => keyOf(n) === k);
        const perLvl = {}; let rows = 1;
        ns.forEach(n => { const l = lvl.get(n.id); perLvl[l] = (perLvl[l] || 0) + 1; rows = Math.max(rows, perLvl[l]); });
        const seen = {};
        ns.forEach(n => { const l = lvl.get(n.id); const r = (seen[l] = (seen[l] || 0) + 1) - 1; pos.set(n.id, { x: 150 + l * (W + GX), y: y + 18 + r * (H + GY) }); });
        const h = rows * (H + GY) + 18;
        lanes.push({ key: k, label: k === 'none' ? 'No one assigned' : k === 'system' ? 'Technology' : labelFor(ns[0]), y, h });
        y += h + 8;
      }
    } else {
      const byL = {};
      E.ordered(g).forEach(n => { const l = lvl.get(n.id); (byL[l] = byL[l] || []).push(n); });
      for (const [l, ns] of Object.entries(byL)) ns.forEach((n, i) => pos.set(n.id, n.x !== null && n.x !== undefined && n.y !== null && n.y !== undefined ? { x: n.x, y: n.y } : { x: 24 + Number(l) * (W + GX), y: 24 + i * (H + GY + 16) }));
    }
    let mx = 0; let my = 0; let nx = Infinity; let ny = Infinity;
    for (const p of pos.values()) { mx = Math.max(mx, p.x + W); my = Math.max(my, p.y + H); nx = Math.min(nx, p.x); ny = Math.min(ny, p.y); }
    if (!pos.size) { nx = 0; ny = 0; }
    return { pos, lanes, back, bounds: { x: Math.min(nx, 0) - 20, y: Math.min(ny, 0) - 20, w: mx - Math.min(nx, 0) + 60, h: my - Math.min(ny, 0) + 80 } };
  }
  function shape(type) {
    switch (type) {
      case 'start': case 'end': return `<rect class="bpm-s" width="${W}" height="${H}" rx="${H / 2}"/>`;
      case 'decision': return `<polygon class="bpm-s" points="16,0 ${W - 16},0 ${W},${H / 2} ${W - 16},${H} 16,${H} 0,${H / 2}"/>`;
      case 'handoff': return `<polygon class="bpm-s" points="14,0 ${W},0 ${W - 14},${H} 0,${H}"/>`;
      case 'approval': return `<rect class="bpm-s" width="${W}" height="${H}" rx="8"/><rect class="bpm-s2" x="4" y="4" width="${W - 8}" height="${H - 8}" rx="5"/>`;
      case 'waiting': return `<polygon class="bpm-s" points="12,0 ${W - 12},0 ${W},12 ${W},${H - 12} ${W - 12},${H} 12,${H} 0,${H - 12} 0,12"/>`;
      case 'quality': return `<rect class="bpm-s" width="${W}" height="${H}" rx="8"/><rect class="bpm-bar" width="6" height="${H}" rx="3"/>`;
      default: return `<rect class="bpm-s" width="${W}" height="${H}" rx="8"/>`;
    }
  }
  // opts: { interactive, sel, hl:Set, ideas:{id:n}, whoOf(n), ownerOf(n), future, idp }
  function svgMap(E, def, g, lay, o) {
    const { pos, lanes, back } = lay;
    const T2 = id => def.node_types.find(t => t.id === id) || def.node_types[1];
    const A = id => def.actions.find(a => a.id === id);
    const hl = o.hl && o.hl.size ? o.hl : null;
    const lanesSvg = lanes.map((l, i) => `<g class="bpm-lane${i % 2 ? ' is-alt' : ''}"><rect x="${lay.bounds.x}" y="${l.y}" width="${lay.bounds.w + 400}" height="${l.h}"/><text x="${lay.bounds.x + 12}" y="${l.y + 22}" class="bpm-lane-t">${esc(trunc(l.label || '', 18))}</text></g>`).join('');
    const edges = g.edges.map(e => {
      const a = pos.get(e.from); const b = pos.get(e.to);
      if (!a || !b) return '';
      let d; let mid;
      if (back.has(e.id) || b.x + 4 < a.x) {
        const y = Math.max(a.y, b.y) + H + 36;
        d = `M${a.x + W / 2},${a.y + H} C${a.x + W / 2},${y} ${b.x + W / 2},${y} ${b.x + W / 2},${b.y + H}`;
        mid = { x: (a.x + b.x) / 2 + W / 2, y: y - 8 };
      } else if (Math.abs(b.x - a.x) < 8) {
        const down = b.y > a.y;
        d = `M${a.x + W / 2},${a.y + (down ? H : 0)} L${b.x + W / 2},${b.y + (down ? 0 : H)}`;
        mid = { x: a.x + W / 2, y: (a.y + b.y + H) / 2 };
      } else {
        const p = { x: a.x + W, y: a.y + H / 2 }; const q = { x: b.x, y: b.y + H / 2 }; const dx = (q.x - p.x) * 0.5;
        d = `M${p.x},${p.y} C${p.x + dx},${p.y} ${q.x - dx},${q.y} ${q.x},${q.y}`;
        mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
      }
      const dim = hl && !(hl.has(e.from) && hl.has(e.to)) ? ' is-dim' : '';
      const lab = e.label ? `<g class="bpm-el" transform="translate(${mid.x},${mid.y})"><rect x="${-(e.label.length * 3.4 + 9)}" y="-10" width="${e.label.length * 6.8 + 18}" height="20" rx="10"/><text text-anchor="middle" y="4">${esc(trunc(e.label, 22))}</text></g>` : '';
      return `<g class="bpm-e${back.has(e.id) ? ' is-back' : ''}${e.bypass_of ? ' is-bypass' : ''}${dim}"><path d="${d}" marker-end="url(#${o.idp}-ar)"/>${lab}</g>`;
    }).join('');
    const nodes = E.live(g).map(n => {
      const p = pos.get(n.id); if (!p) return '';
      const t = T2(n.type);
      const who = o.whoOf(n);
      const owner = o.ownerOf(n);
      const assignable = !['start', 'end', 'waiting', 'automation'].includes(n.type) && !E.isAutomated(n);
      const unassigned = assignable && !who;
      const ideas = o.ideas ? (o.ideas[n.id] || 0) : 0;
      const acts = (n.actions || []).map(x => A(x)).filter(Boolean);
      const words = n.name.length > 24 ? [n.name.slice(0, n.name.lastIndexOf(' ', 24) > 8 ? n.name.lastIndexOf(' ', 24) : 24).trim(), n.name.slice(n.name.lastIndexOf(' ', 24) > 8 ? n.name.lastIndexOf(' ', 24) : 24).trim()] : [n.name];
      const label = `${t.label}: ${n.name}${who ? `, done by ${who}` : unassigned ? ', no one assigned' : ''}${ideas ? `, ${plural(ideas, 'suggestion')}` : ''}${acts.length ? `, ${acts.map(x => x.label).join(' and ')}` : ''}`;
      const cls = ['bpm-n', `bpm-n-${n.type}`, owner ? 'is-owner' : '', unassigned ? 'is-unassigned' : '', o.sel === n.id ? 'is-sel' : '', hl ? (hl.has(n.id) ? 'is-hl' : 'is-dim') : '', o.connectFrom === n.id ? 'is-from' : '', E.isAutomated(n) ? 'is-auto' : ''].filter(Boolean).join(' ');
      return `<g class="${cls}" data-node="${esc(n.id)}" transform="translate(${p.x},${p.y})"${o.interactive ? ` role="button" tabindex="0" aria-label="${esc(label)}" data-k="node-${esc(n.id)}"${o.sel === n.id ? ' aria-pressed="true"' : ' aria-pressed="false"'}` : ''}><title>${esc(label)}</title>${shape(n.type)}
<text x="${n.type === 'quality' ? 16 : 14}" y="17" class="bpm-n-type"><tspan class="bpm-n-g">${t.glyph}</tspan> ${esc(t.label.toUpperCase())}</text>
<text x="${n.type === 'quality' ? 16 : 14}" y="${words.length > 1 ? 34 : 40}" class="bpm-n-t">${esc(trunc(words[0], 25))}</text>${words.length > 1 ? `<text x="${n.type === 'quality' ? 16 : 14}" y="49" class="bpm-n-t">${esc(trunc(words[1], 25))}</text>` : ''}
${['start', 'end'].includes(n.type) ? '' : `<text x="${n.type === 'quality' ? 16 : 14}" y="${H - 7}" class="bpm-n-who">${esc(trunc(E.isAutomated(n) && !who ? 'Technology' : who || (unassigned ? 'No one assigned' : ''), 24))}</text>`}
${owner ? `<g class="bpm-badge bpm-badge-you" transform="translate(${W - 40},-9)"><rect width="36" height="18" rx="9"/><text x="18" y="13" text-anchor="middle">YOU</text></g>` : ''}
${ideas ? `<g class="bpm-badge bpm-badge-idea" transform="translate(${W - (owner ? 72 : 32)},-9)"><rect width="28" height="18" rx="9"/><text x="14" y="13" text-anchor="middle">★${ideas}</text></g>` : ''}
${acts.length ? `<g class="bpm-acts" transform="translate(0,${H + 4})">${acts.map((x, i) => `<g class="bpm-act bpm-act-${x.id}" transform="translate(${i * 60},0)"><rect width="56" height="16" rx="8"/><text x="28" y="12" text-anchor="middle">${esc(x.label)}</text></g>`).join('')}</g>` : ''}</g>`;
    }).join('');
    return `<defs><marker id="${o.idp}-ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" class="bpm-ar"/></marker></defs><g class="bpm-lanes">${lanesSvg}</g><g class="bpm-edges">${edges}</g><g class="bpm-nodes">${nodes}</g>`;
  }

  // ------------------------------------------------------------ the tool
  function mount(el, opts) {
    const E = opts.engine || engine();
    if (!E) throw new Error('Load engine.js before player.js');
    const def = opts.definition;
    const related = opts.related || null;
    const connected = !!(related && related.profile);
    const pid = `bpm${++seq}`;
    const st = { view: 'library', a: E.normalize(def, {}), readOnly: false, submitted: false, sel: null, connectFrom: null, mode: narrow() ? 'list' : 'workflow', zoom: { k: 1, tx: 0, ty: 0, fitted: false },
      hist: {}, hl: new Set(), libView: 'cards', filter: '', search: '', confirm: null, form: null, futureView: 'future', combine: new Set(), aiBusy: false, aiTried: null, sop: 'current', editRec: null };
    const save = { inflight: null, dirty: false, attempt: 0, timer: null, debounce: null, status: 'idle' };
    let destroyed = false; let cleanups = [];
    el.classList.add('bpm');
    el.innerHTML = '<p class="bpm-muted" role="status">Loading…</p>';
    const proc = () => st.a.processes.find(p => p.id === st.a.active) || null;
    const stamp = p => { p.updated_at = new Date().toISOString(); };
    const roles = () => E.roles(def, st.a, related);
    const techs = () => E.techs(def, st.a, related);
    const fns = () => E.functions(def, related).list;
    const whoOf = n => E.whoText(def, st.a, related, n.who);

    // "Build an AI prompt": the process so far, then the question for this part.
    const AI = T.aiPrompt || null;
    function aiPromptFor(key) {
      const p = proc(); if (!p) return null;
      const d = p.define;
      const stepsOf = g => (g ? E.live(g).filter(n => !['start', 'end'].includes(n.type)).map((n, i) => `${i + 1}. ${n.name || 'Unnamed step'}${whoOf(n) ? ` (${whoOf(n)})` : ''}`).join('\n') : '');
      const base = { tool: 'Business Process Mapper', business: related && related.profile && related.profile.business ? related.profile.business.name : null };
      const ctx = [['Process', d.name], ['What it does', d.description], ['What starts it', d.trigger], ['Steps today', stepsOf(p.current)]];
      if (key === 'proc') return { title: d.name || 'This process', prompt: AI.compose({ ...base, task: 'describing a business process before I map it', context: ctx,
        ask: 'Help me describe this process: what it does in one sentence, what starts it, what it produces when it’s done, and the main steps from start to finish in the order they really happen today (not how they should happen).',
        format: 'Label the parts “Description:”, “What starts it:”, “Done when:” and “Steps:” (a numbered list of 5 to 12 short step names, each starting with a verb, with who does it in brackets).' }) };
      if (key.startsWith('step:')) {
        const [, kind, id] = key.split(':'); const g = kind === 'future' ? p.future : p.current; const n = g && g.nodes.find(x => x.id === id); if (!n) return null;
        return { title: n.name || 'This step', prompt: AI.compose({ ...base, task: `one step of a process${kind === 'future' ? ' (the improved version)' : ''}`,
          context: [...ctx, ['The step I need help with', n.name], ['Who does it', whoOf(n)], ['What happens (my draft)', n.desc], ['Inputs', n.inputs], ['Outputs', n.outputs], ['Done when', n.criteria], ['Challenges (my draft)', n.challenges]],
          ask: 'Help me describe this step: what happens in it, what it needs and produces, how we know it’s done, and the problems that tend to come up in it.',
          format: 'Label the parts “What happens:”, “Inputs:”, “Outputs:”, “Done when:” and “Challenges:”. Keep each to one or two short lines.' }) };
      }
      if (key === 'commit') {
        const c = p.commit || {};
        let ideas = []; try { ideas = E.improvementOptions(def, st.a, related, p.id).map(o => o.label || o.text || o.name).filter(Boolean); } catch { /* optional context */ }
        return { title: 'My first improvement', prompt: AI.compose({ ...base, task: 'planning the first improvement to this process',
          context: [...ctx, ['Steps in my improved version', stepsOf(p.future)], ['Improvements I’m considering', ideas.join('\n')], ['The improvement I chose', c.improvement], ['Why this one (my draft)', c.reason], ['Expected benefit (my draft)', c.benefit],
            ['Who will implement it', c.owner], ['Resources needed (my draft)', c.resources], ['Dependencies (my draft)', c.dependencies]],
          ask: 'Help me plan the improvement I chose: why it’s the right one to start with, the benefit I can expect, the resources and dependencies to plan for, and one way to measure whether it worked.',
          format: 'Label the parts “Why this one:”, “Expected benefit:”, “Resources needed:”, “Dependencies:” and “How I’ll measure it:”. Keep each short.' }) };
      }
      return null;
    }
    const detachAi = AI ? AI.attach(el, aiPromptFor) : () => {};
    const ownerOf = n => E.isOwner(def, st.a, related, n);
    const stageIdx = id => E.STAGES.indexOf(id);

    // ------------------------------------------------------------ saving
    function setSave(status) {
      save.status = status;
      el.querySelectorAll('[data-save]').forEach(box => {
        box.className = `bpm-save bpm-save-${status}`;
        box.innerHTML = esc({ idle: '', saving: 'Saving…', saved: 'All changes saved.', error: 'Your last change didn’t save. ', readonly: 'Preview: changes aren’t saved.' }[status]) + (status === 'error' ? '<button type="button" class="bpm-link" data-retry>Retry now</button>' : '');
        const b = box.querySelector('[data-retry]'); if (b) b.addEventListener('click', () => { save.attempt = 0; flush(); });
      });
    }
    function changed({ wait = 0 } = {}) {
      if (st.readOnly) { setSave('readonly'); return; }
      const p = proc(); if (p) stamp(p);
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
    const exitHref = opts.next && opts.next.actions && opts.next.actions[0] ? opts.next.actions[0].href : null;
    const sr = '<p class="bpm-sr" role="status" aria-live="polite" data-announce></p>';

    // ------------------------------------------------------------ frame
    function frame(stageId, body, actions, { title, lead, wide } = {}) {
      cleanups.forEach(f => f()); cleanups = [];
      const p = proc();
      const i = stageIdx(stageId); const S = def.stages[i];
      const can = id => id === 'define' || (p.define.name && (id === 'current' || E.validate(def, p.current).valid));
      el.innerHTML = `<p class="bpm-crumb"><button type="button" class="bpm-link" data-library data-k="lib">← All processes</button> <span aria-hidden="true">/</span> <span>${esc(p.define.name || 'New process')}</span> <span class="bpm-pill">${esc(E.lifecycleLabel(def, E.lifecycle(def, p)))}</span></p>
<nav class="bpm-steps" aria-label="Process stages"><ol>${def.stages.map((x, k) => `<li><button type="button" data-go="${x.id}" aria-label="Stage ${k + 1}: ${esc(x.short)}"${x.id === stageId ? ' aria-current="step"' : ''}${can(x.id) ? '' : ' disabled'} data-k="go-${x.id}"><span class="bpm-step-n" aria-hidden="true">${k + 1}</span><span class="bpm-step-l">${esc(x.short)}</span></button></li>`).join('')}</ol>
<div class="bpm-bar" aria-hidden="true"><span style="width:${Math.round(((i + 1) / def.stages.length) * 100)}%"></span></div></nav>
<p class="bpm-kicker">Stage ${i + 1} of ${def.stages.length} · ${esc(S.label)}</p><h2 class="bpm-title" tabindex="-1">${esc(title || S.title || S.label)}</h2>${lead === null ? '' : `<p class="bpm-lead">${esc(lead || S.lead)}</p>`}
<div class="bpm-missing" data-missing role="alert" tabindex="-1" hidden></div><div class="bpm-body${wide ? ' bpm-wide' : ''}">${body}</div>
<div class="bpm-actions">${actions || ''}<span class="bpm-spacer"></span>${exitHref ? '<button type="button" class="bpm-link" data-exit>Save and exit</button>' : ''}<p class="bpm-save" data-save role="status" aria-live="polite"></p></div>${sr}`;
      el.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => goStage(b.dataset.go)));
      el.querySelector('[data-library]').addEventListener('click', () => toLibrary());
      const ex = el.querySelector('[data-exit]');
      if (ex) ex.addEventListener('click', async () => { ex.textContent = 'Saving…'; await settle(); root.location.href = exitHref; });
      setSave(st.readOnly ? 'readonly' : save.status === 'error' ? 'error' : save.status === 'saved' ? 'saved' : 'idle');
    }
    function focusTitle() { const h = el.querySelector('.bpm-title'); if (h) h.focus({ preventScroll: true }); if (el.scrollIntoView) el.scrollIntoView({ block: 'start', behavior: reduced() ? 'auto' : 'smooth' }); }
    function goStage(id, { focus = true } = {}) {
      const p = proc(); if (!p) return;
      p.stage = id; st.sel = null; st.connectFrom = null; st.hl = new Set(); st.form = null; st.combine = new Set(); st.zoom.fitted = false;
      if (id === 'analyze') p.visited.analyze = true;
      if (id === 'future') { p.visited.future = true; if (!p.future) { p.future = E.initFuture(def, p); } }
      st.view = 'process'; st.a.view = 'process';
      changed(); render(); if (focus) focusTitle();
    }
    function toLibrary() { st.view = 'library'; st.a.view = 'library'; st.sel = null; changed({ wait: 300 }); render(); focusTitle(); }
    function showMissing(list) {
      const box = el.querySelector('[data-missing]');
      box.hidden = false; box.innerHTML = `<p>${list.map(m => esc(m.label)).join(' ')}</p>`; box.focus();
    }
    function rerender() {
      const ae = document.activeElement;
      const k = ae && el.contains(ae) && ae.getAttribute('data-k');
      // Keep the caret where it was in a text box, so typing continues normally after a redraw.
      let caret = null; try { if (k && typeof ae.selectionStart === 'number') caret = [ae.selectionStart, ae.selectionEnd]; } catch { /* not a text field */ }
      const y = root.scrollY; render(); if (root.scrollTo && typeof y === 'number') root.scrollTo(0, y);
      if (k) { const n = el.querySelector(`[data-k="${CSS.escape(k)}"]`); if (n) { n.focus({ preventScroll: true }); if (caret) { try { n.setSelectionRange(caret[0], caret[1]); } catch { /* not a text field */ } } } }
    }

    // ------------------------------------------------------------ library
    function renderLibrary() {
      cleanups.forEach(f => f()); cleanups = [];
      st.a = E.normalize(def, st.a);
      const L = def.library;
      const all = st.a.processes.map(p => E.summary(def, st.a, related, p));
      const q = st.search.trim().toLowerCase();
      const list = all.filter(s => (!st.filter || s.function_id === st.filter) && (!q || s.name.toLowerCase().includes(q)));
      const usedFns = fns().filter(f => all.some(s => s.function_id === f.id));
      const date = iso => (iso ? new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '—');
      const done = all.some(s => ['planned', 'in_progress', 'testing', 'implemented', 'review'].includes(s.status));
      const card = s => `<li class="bpm-card" data-proc="${esc(s.id)}"><h3><button type="button" class="bpm-card-open" data-open="${esc(s.id)}" data-k="open-${esc(s.id)}">${esc(s.name)}</button></h3>
<p class="bpm-small bpm-muted">${esc(s.function || 'No function chosen')} · ${plural(s.steps, 'step')}</p>
<dl class="bpm-facts"><div><dt>Status</dt><dd><span class="bpm-pill">${esc(s.status_label)}</span></dd></div><div><dt>Current state</dt><dd>${s.has_current ? '✓ Mapped' : '— Not yet'}</dd></div><div><dt>Future state</dt><dd>${s.has_future ? '✓ Designed' : '— Not yet'}</dd></div>
<div><dt>Opportunities</dt><dd>${s.has_current ? s.opportunities : '—'}</dd></div><div><dt>Implementation</dt><dd>${esc(s.implementation)}</dd></div><div><dt>Last updated</dt><dd>${esc(date(s.updated_at))}</dd></div></dl>
${st.confirm === `del:${s.id}` ? `<div class="bpm-confirm" role="group" aria-label="Delete ${esc(s.name)}?"><p>Delete <strong>${esc(s.name)}</strong> and its maps? This can’t be undone.</p><div class="bpm-row"><button type="button" class="bpm-btn bpm-btn-sm bpm-btn-danger" data-del-yes="${esc(s.id)}" data-k="dy-${esc(s.id)}">Delete it</button><button type="button" class="bpm-btn bpm-btn-sm bpm-btn-secondary" data-del-no data-k="dn">Keep it</button></div></div>`
    : `<div class="bpm-row"><button type="button" class="bpm-btn bpm-btn-sm bpm-btn-secondary" data-open="${esc(s.id)}" data-k="op2-${esc(s.id)}">Open</button><button type="button" class="bpm-link bpm-small" data-del="${esc(s.id)}" data-k="del-${esc(s.id)}">Delete</button></div>`}</li>`;
      el.innerHTML = `<section class="bpm-lib"><p class="bpm-kicker">${esc(def.title)} · Day ${def.curriculum.day} · ${esc(def.curriculum.minutes)} minutes</p><h2 class="bpm-title" tabindex="-1">${esc(L.title)}</h2>${L.body.map(b => `<p class="bpm-lead">${esc(b)}</p>`).join('')}
${connected && !all.length ? `<p class="bpm-note">${esc(def.intro_note)}</p>` : ''}
<div class="bpm-row bpm-lib-top"><button type="button" class="bpm-btn bpm-btn-primary" data-create data-k="create">${icon('plus')} ${esc(L.cta)}</button><p class="bpm-small bpm-muted">${all.length ? `${plural(all.length, 'process', 'processes')}. Day 10 needs one with an improvement planned${done ? ' — you have that.' : '.'}` : ''}</p></div>
${all.length ? `<div class="bpm-lib-tools"><label class="bpm-field bpm-inline"><span>Search</span><input type="search" value="${esc(st.search)}" placeholder="Process name" data-search data-k="search"></label>
<label class="bpm-field bpm-inline"><span>Business function</span><select data-filter data-k="filter"><option value="">All functions</option>${usedFns.map(f => `<option value="${esc(f.id)}"${st.filter === f.id ? ' selected' : ''}>${esc(f.name)}</option>`).join('')}</select></label>
<div class="bpm-seg" role="group" aria-label="Show processes as"><button type="button" data-lv="cards" aria-pressed="${st.libView === 'cards'}" data-k="lv-c">Cards</button><button type="button" data-lv="list" aria-pressed="${st.libView === 'list'}" data-k="lv-l">List</button></div></div>
${list.length ? (st.libView === 'cards' ? `<ul class="bpm-cards">${list.map(card).join('')}</ul>` : `<div class="bpm-tablewrap"><table class="bpm-table"><caption class="bpm-sr">Your processes</caption><thead><tr><th scope="col">Process</th><th scope="col">Function</th><th scope="col">Status</th><th scope="col">Current</th><th scope="col">Future</th><th scope="col">Opportunities</th><th scope="col">Implementation</th><th scope="col">Updated</th></tr></thead><tbody>${list.map(s => `<tr><th scope="row"><button type="button" class="bpm-link" data-open="${esc(s.id)}" data-k="lo-${esc(s.id)}">${esc(s.name)}</button></th><td>${esc(s.function || '—')}</td><td>${esc(s.status_label)}</td><td>${s.has_current ? 'Mapped' : '—'}</td><td>${s.has_future ? 'Designed' : '—'}</td><td>${s.has_current ? s.opportunities : '—'}</td><td>${esc(s.implementation)}</td><td>${esc(date(s.updated_at))}</td></tr>`).join('')}</tbody></table></div>`)
    : '<p class="bpm-muted">No processes match.</p>'}` : `<p class="bpm-empty">${esc(L.empty)}</p>`}
${done && opts.next ? nextHtml(opts.next) : ''}
<p class="bpm-save" data-save role="status" aria-live="polite"></p></section>${sr}`;
      el.querySelector('[data-create]').addEventListener('click', () => {
        if (st.a.processes.length >= def.limits.processes) { announce('That’s the most processes this tool holds. Delete one to add another.'); return; }
        const p = E.newProcess(def, related, null);
        st.a.processes.push(p); st.a.active = p.id; st.view = 'process'; p.stage = 'define'; changed(); render(); focusTitle();
      });
      el.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => { const p = st.a.processes.find(x => x.id === b.dataset.open); st.a.active = p.id; goStage(p.stage); }));
      el.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => { st.confirm = `del:${b.dataset.del}`; rerender(); const y = el.querySelector('[data-del-yes]'); if (y) y.focus(); }));
      const dn = el.querySelector('[data-del-no]'); if (dn) dn.addEventListener('click', () => { st.confirm = null; rerender(); });
      const dy = el.querySelector('[data-del-yes]');
      if (dy) dy.addEventListener('click', () => { st.a.processes = st.a.processes.filter(p => p.id !== dy.dataset.delYes); if (st.a.active === dy.dataset.delYes) st.a.active = null; delete st.a.ai[dy.dataset.delYes]; st.confirm = null; changed(); render(); el.querySelector('[data-create]').focus(); announce('Process deleted.'); });
      const s = el.querySelector('[data-search]'); if (s) s.addEventListener('input', () => { st.search = s.value; rerender(); });
      const f = el.querySelector('[data-filter]'); if (f) f.addEventListener('change', () => { st.filter = f.value; rerender(); });
      el.querySelectorAll('[data-lv]').forEach(b => b.addEventListener('click', () => { st.libView = b.dataset.lv; rerender(); }));
      wireComplete();
      setSave(st.readOnly ? 'readonly' : 'idle');
    }

    // ------------------------------------------------------------ 1. define
    function renderDefine() {
      const p = proc(); const d = p.define;
      const sugg = E.suggestedProcesses(def, related);
      const rs = roles();
      const ownerVal = d.owner.kind === 'me' ? 'me' : d.owner.kind === 'role' ? `role:${d.owner.role_id}` : d.owner.kind === 'person' ? 'person' : '';
      const f = (label, key, ph, help) => `<label class="bpm-field"><span>${esc(label)}</span>${help ? `<span class="bpm-help">${esc(help)}</span>` : ''}<input type="text" maxlength="${def.limits.text}" value="${esc(d[key] || '')}" placeholder="${esc(ph || '')}" data-d="${key}" data-k="d-${key}"></label>`;
      const b = d.baseline;
      const num = (label, key, unit) => `<label class="bpm-field bpm-num"><span>${esc(label)}</span><span class="bpm-num-in"><input type="number" min="0" inputmode="decimal" value="${b[key] === null || b[key] === undefined ? '' : b[key]}" data-b="${key}" data-k="b-${key}"><span class="bpm-muted">${esc(unit)}</span></span></label>`;
      const started = p.current.nodes.length > 0;
      frame('define', `${!d.template && !d.name ? `<section class="bpm-sugg"><h3>Start from a suggestion</h3><p class="bpm-small bpm-muted">${connected ? 'Ordered using your Function Map and Systems Audit. ' : ''}Each one starts your map with typical steps you then change to match reality.</p>
<ul class="bpm-sugg-list">${sugg.map(s => `<li><button type="button" class="bpm-sugg-b" data-tpl="${esc(s.id)}" data-k="tpl-${esc(s.id)}"><span class="bpm-sugg-n">${esc(s.name)}</span>${s.why.length ? `<span class="bpm-sugg-why">${esc(s.why.join(' · '))}</span>` : ''}</button></li>`).join('')}</ul>
<p class="bpm-or"><span>or</span></p><button type="button" class="bpm-btn bpm-btn-secondary" data-scratch data-k="scratch">Start from scratch</button></section>` : ''}
<section class="bpm-form" aria-label="About this process">
${AI ? AI.button('proc', { compact: true }) : ''}${f('Process name', 'name', 'e.g. Client onboarding')}
<label class="bpm-field"><span>Business function</span><select data-fn data-k="fn"><option value="">Choose…</option>${fns().map(x => `<option value="${esc(x.id)}"${d.function_id === x.id ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
<label class="bpm-field"><span>Process owner</span><span class="bpm-help">Who is accountable for this process working well, overall?</span><select data-owner data-k="owner"><option value="">Choose…</option><option value="me"${ownerVal === 'me' ? ' selected' : ''}>Me</option>${rs.map(r => `<option value="role:${esc(r.id)}"${ownerVal === `role:${r.id}` ? ' selected' : ''}>${esc(r.title)}${r.person ? ` (${esc(r.person)})` : ''}${r.source === 'added' ? ' · added here' : ''}</option>`).join('')}<option value="person"${ownerVal === 'person' ? ' selected' : ''}>Someone else…</option></select></label>
${ownerVal === 'person' ? `<label class="bpm-field"><span>Their name or role</span><input type="text" maxlength="60" value="${esc(d.owner.name || '')}" data-owner-name data-k="owner-name"></label>` : ''}
${f('Description', 'description', 'What this process does, in a sentence')}
${f('What starts it?', 'trigger', 'e.g. A client signs the proposal')}
${f('What does “done” look like?', 'outcome', 'e.g. The client is ready to start')}
<div class="bpm-two"><label class="bpm-field"><span>How often does it happen?</span><select data-freq data-k="freq"><option value="">Choose…</option>${def.frequencies.map(x => `<option value="${x.id}"${d.frequency === x.id ? ' selected' : ''}>${esc(x.label)}</option>`).join('')}</select></label>
<fieldset class="bpm-field"><legend>Who receives the outcome?</legend><div class="bpm-radios">${def.customers.map(x => `<label class="bpm-radio"><input type="radio" name="${pid}-cust" value="${x.id}" data-cust${d.customer === x.id ? ' checked' : ''} data-k="cust-${x.id}"><span>${esc(x.label)}</span></label>`).join('')}</div></fieldset></div>
${d.customer ? f(d.customer === 'external' ? 'Which customers? (optional)' : 'Who inside the business? (optional)', 'customer_who', '') : ''}
<fieldset class="bpm-field"><legend>What should improving it achieve?</legend><span class="bpm-help">Choose any that apply.</span><div class="bpm-chips">${def.objectives.map(o => `<label class="bpm-chip"><input type="checkbox" value="${o.id}" data-obj${d.objectives.includes(o.id) ? ' checked' : ''} data-k="obj-${o.id}"><span>${esc(o.label)}</span></label>`).join('')}</div></fieldset>
<details class="bpm-more"${[b.minutes, b.cost, b.per_month, b.wait_hours].some(v => v !== null && v !== undefined) || b.challenges ? ' open' : ''}><summary data-k="base">Starting numbers (optional)</summary><p class="bpm-small bpm-muted">Rough estimates are fine and help you measure improvement later. Leave anything blank.</p>
<div class="bpm-grid3">${num('Time to complete once', 'minutes', 'minutes')}${num('Cost each time', 'cost', '$')}${num('Times per month', 'per_month', 'times')}${num('Typical waiting', 'wait_hours', 'hours')}</div>
<label class="bpm-field"><span>Known challenges</span><textarea rows="2" maxlength="${def.limits.text}" data-b="challenges" data-k="b-ch">${esc(b.challenges || '')}</textarea></label></details>
${started ? '' : `<p class="bpm-small bpm-muted">${d.template ? 'Your map will start with typical steps for this process.' : 'Your map will start with a Start and an End. You add what happens in between.'}</p>`}</section>`,
        `<button type="button" class="bpm-btn bpm-btn-primary" data-next data-k="next">${esc(def.stages[0].cta)}</button>`);
      const P = () => proc();
      el.querySelectorAll('[data-tpl]').forEach(x => x.addEventListener('click', () => {
        const t = def.templates.find(y => y.id === x.dataset.tpl);
        const fresh = E.newProcess(def, related, t.id);
        Object.assign(P().define, fresh.define, { owner: P().define.owner, objectives: P().define.objectives, baseline: P().define.baseline });
        if (!P().current.nodes.length) P().current = E.starterGraph(def, t.id);
        changed(); rerender(); const n = el.querySelector('[data-d="name"]'); if (n) n.focus(); announce(`${t.name} chosen. Your map starts with typical steps.`);
      }));
      const sc = el.querySelector('[data-scratch]'); if (sc) sc.addEventListener('click', () => { const n = el.querySelector('[data-d="name"]'); n.focus(); });
      el.querySelectorAll('[data-d]').forEach(x => x.addEventListener('input', () => { P().define[x.dataset.d] = x.value; changed({ wait: 600 }); }));
      el.querySelector('[data-fn]').addEventListener('change', e => { P().define.function_id = e.target.value || null; changed(); });
      el.querySelector('[data-owner]').addEventListener('change', e => { const v = e.target.value; P().define.owner = v === 'me' ? { kind: 'me' } : v.startsWith('role:') ? { kind: 'role', role_id: v.slice(5) } : v === 'person' ? { kind: 'person', name: '' } : {}; changed(); rerender(); });
      const on = el.querySelector('[data-owner-name]'); if (on) on.addEventListener('input', () => { P().define.owner = { kind: 'person', name: on.value }; changed({ wait: 600 }); });
      el.querySelector('[data-freq]').addEventListener('change', e => { P().define.frequency = e.target.value || null; changed(); });
      el.querySelectorAll('[data-cust]').forEach(x => x.addEventListener('change', () => { P().define.customer = x.value; changed(); rerender(); }));
      el.querySelectorAll('[data-obj]').forEach(x => x.addEventListener('change', () => { const o = P().define.objectives; P().define.objectives = x.checked ? [...o, x.value] : o.filter(y => y !== x.value); changed(); }));
      el.querySelectorAll('[data-b]').forEach(x => x.addEventListener('input', () => { P().define.baseline[x.dataset.b] = x.dataset.b === 'challenges' ? x.value : (x.value === '' ? null : Number(x.value)); changed({ wait: 600 }); }));
      el.querySelector('[data-next]').addEventListener('click', () => {
        const p2 = P(); p2.define.name = (p2.define.name || '').trim();
        if (!p2.define.name) { showMissing([{ label: 'Name the process first.' }]); el.querySelector('[data-d="name"]').focus(); return; }
        if (!p2.current.nodes.length) p2.current = E.ensureEnds({ nodes: [], edges: [] });
        goStage('current');
      });
    }

    // ------------------------------------------------------------ the editor (current and future)
    function histKey(kind) { return `${st.a.active}:${kind}`; }
    function graphOf(kind) { const p = proc(); return kind === 'future' ? p.future : p.current; }
    function setGraph(kind, g) { const p = proc(); if (kind === 'future') p.future = g; else p.current = g; }
    function edit(kind, fn, msg) {
      const before = clone(graphOf(kind));
      const out = fn(clone(before));
      if (!out || out === before) return false;
      const h = st.hist[histKey(kind)] = st.hist[histKey(kind)] || { undo: [], redo: [] };
      h.undo.push(before); if (h.undo.length > 50) h.undo.shift(); h.redo = [];
      setGraph(kind, out);
      st.a = E.normalize(def, st.a);
      changed(); rerender(); if (msg) announce(msg);
      return true;
    }
    function undoRedo(kind, dir) {
      const h = st.hist[histKey(kind)]; if (!h) return;
      const from = dir < 0 ? h.undo : h.redo; const to = dir < 0 ? h.redo : h.undo;
      if (!from.length) return;
      to.push(clone(graphOf(kind))); setGraph(kind, from.pop());
      st.a = E.normalize(def, st.a);
      if (st.sel && !graphOf(kind).nodes.some(n => n.id === st.sel)) st.sel = null;
      changed(); rerender(); announce(dir < 0 ? 'Undone.' : 'Redone.');
    }
    function nodeIn(kind, id) { return graphOf(kind).nodes.find(n => n.id === id); }
    function patchNode(kind, id, patch, { wait = 600, quiet = true } = {}) {
      const n = nodeIn(kind, id); if (!n) return;
      Object.assign(n, patch);
      changed({ wait });
      if (!quiet) rerender(); else refreshMap(kind);
    }
    function toolbar(kind) {
      const h = st.hist[histKey(kind)] || { undo: [], redo: [] };
      const editable = kind === 'current' || st.futureView === 'future';
      return `<div class="bpm-toolbar" role="toolbar" aria-label="Map tools">
<div class="bpm-seg" role="group" aria-label="View"><button type="button" data-mode="workflow" aria-pressed="${st.mode === 'workflow'}" data-k="m-w">Workflow</button><button type="button" data-mode="swimlane" aria-pressed="${st.mode === 'swimlane'}" data-k="m-s">Swimlanes</button><button type="button" data-mode="list" aria-pressed="${st.mode === 'list'}" data-k="m-l">Step list</button></div>
${editable ? `<button type="button" class="bpm-tb" data-add-end data-k="tb-add">${icon('plus')}<span>Add step</span></button>
<button type="button" class="bpm-tb" data-undo${h.undo.length ? '' : ' disabled'} aria-label="Undo" title="Undo (Ctrl+Z)" data-k="tb-undo">${icon('undo')}</button><button type="button" class="bpm-tb" data-redo${h.redo.length ? '' : ' disabled'} aria-label="Redo" title="Redo (Ctrl+Shift+Z)" data-k="tb-redo">${icon('redo')}</button>` : ''}
${st.mode !== 'list' ? `<span class="bpm-tb-sep"></span><button type="button" class="bpm-tb" data-zoom="1.2" aria-label="Zoom in" data-k="tb-zi">${icon('zin')}</button><button type="button" class="bpm-tb" data-zoom="0.83" aria-label="Zoom out" data-k="tb-zo">${icon('zout')}</button><button type="button" class="bpm-tb" data-fit aria-label="Fit the map to the screen" data-k="tb-fit">${icon('fit')}</button>` : ''}
</div>${st.connectFrom ? `<p class="bpm-connecting" role="status">Choose the step that “${esc((nodeIn(kind, st.connectFrom) || {}).name || '')}” leads to, or <button type="button" class="bpm-link" data-cancel-connect data-k="cc">cancel</button>. You can also pick it from the list in the step panel.</p>` : ''}`;
    }
    function legend() {
      return `<details class="bpm-legend"><summary data-k="legend">Map key</summary><ul>${def.node_types.map(t => `<li><span class="bpm-lg-g" aria-hidden="true">${t.glyph}</span> <strong>${esc(t.label)}</strong> — ${esc(t.help)}</li>`).join('')}
<li><span class="bpm-badge-inline">YOU</span> a step you do yourself</li><li><span class="bpm-lg-dash" aria-hidden="true"></span> dashed outline: no one assigned</li><li><span class="bpm-badge-inline bpm-badge-idea">★</span> suggestions for this step</li><li>A line curving underneath goes back to an earlier step (rework).</li></ul></details>`;
    }
    function mapHtml(kind, { interactive = true, ideas = null, idp = `${pid}-${kind}`, small = false } = {}) {
      const g = graphOf(kind);
      const lay = layout(E, g, st.mode === 'swimlane' ? 'swimlane' : 'workflow', n => whoOf(n) || 'No one assigned');
      return `<div class="bpm-canvas${small ? ' bpm-canvas-sm' : ''}" data-canvas="${kind}" data-idp="${idp}"><svg class="bpm-svg" role="group" aria-label="${kind === 'future' ? 'Future state map (proposed)' : 'Current state map'}" xmlns="http://www.w3.org/2000/svg"><g data-vp>${svgMap(E, def, g, lay, { interactive, sel: st.sel, hl: st.hl, ideas, whoOf, ownerOf, idp, connectFrom: st.connectFrom })}</g></svg></div>`;
    }
    function applyZoom(cv) {
      const vp = cv.querySelector('[data-vp]'); if (!vp) return;
      const z = st.zoom;
      vp.setAttribute('transform', `translate(${z.tx},${z.ty}) scale(${z.k})`);
    }
    // readable: never shrink below a size where step names can be read; start at the left and let the member pan.
    function fit(cv, kind, readable) {
      const g = graphOf(kind);
      const lay = layout(E, g, st.mode === 'swimlane' ? 'swimlane' : 'workflow', () => '');
      const w = cv.clientWidth || 900; const h = cv.clientHeight || 460; const b = lay.bounds;
      const k = Math.max(readable ? 0.8 : 0.3, Math.min(1.1, w / b.w, h / b.h));
      st.zoom = { k, tx: b.w * k <= w ? (w - b.w * k) / 2 - b.x * k : 8 - b.x * k, ty: Math.max(8, (h - b.h * k) / 2) - b.y * k, fitted: true };
      applyZoom(cv);
    }
    function refreshMap(kind) {
      const cv = el.querySelector(`[data-canvas="${kind}"]`);
      if (!cv) return;
      const g = graphOf(kind);
      const lay = layout(E, g, st.mode === 'swimlane' ? 'swimlane' : 'workflow', n => whoOf(n) || 'No one assigned');
      cv.querySelector('[data-vp]').innerHTML = svgMap(E, def, g, lay, { interactive: true, sel: st.sel, hl: st.hl, ideas: cv.__ideas || null, whoOf, ownerOf, idp: cv.dataset.idp, connectFrom: st.connectFrom });
    }
    function selectNode(kind, id) {
      if (st.connectFrom && id && st.connectFrom !== id) {
        const from = st.connectFrom; st.connectFrom = null;
        const isDec = (nodeIn(kind, from) || {}).type === 'decision';
        const n = (graphOf(kind).edges.filter(e => e.from === from).length) + 1;
        edit(kind, g => E.connect(g, from, id, isDec ? `Option ${n}` : ''), 'Connected.');
        return;
      }
      st.sel = id; st.form = null; st.combine = new Set();
      rerender();
      if (narrow() || st.mode === 'list') { const pnl = el.querySelector('[data-panel] h3'); if (pnl) { pnl.setAttribute('tabindex', '-1'); pnl.focus(); } }
    }
    function wireCanvas(kind, editable) {
      const cv = el.querySelector(`[data-canvas="${kind}"]`);
      if (!cv) return;
      if (!st.zoom.fitted) fit(cv, kind, true); else applyZoom(cv);
      const svg = cv.querySelector('svg');
      let drag = null;
      const pt = e => ({ x: e.clientX, y: e.clientY });
      const down = e => {
        if (e.button !== undefined && e.button !== 0) return;
        const ng = e.target.closest && e.target.closest('[data-node]');
        drag = { start: pt(e), node: ng ? ng.dataset.node : null, moved: false, z: Object.assign({}, st.zoom) };
        if (drag.node && editable && st.mode === 'workflow') {
          const lay = layout(E, graphOf(kind), 'workflow', () => '');
          drag.p0 = Object.assign({}, lay.pos.get(drag.node));
        }
        if (svg.setPointerCapture && e.pointerId !== undefined) { try { svg.setPointerCapture(e.pointerId); } catch { /* ignore */ } }
      };
      const move = e => {
        if (!drag) return;
        const dx = e.clientX - drag.start.x; const dy = e.clientY - drag.start.y;
        if (!drag.moved && Math.hypot(dx, dy) < 4) return;
        drag.moved = true;
        if (drag.node && drag.p0) {
          const n = nodeIn(kind, drag.node);
          if (!drag.snap) { drag.snap = clone(graphOf(kind)); }
          n.x = Math.round(drag.p0.x + dx / st.zoom.k); n.y = Math.round(drag.p0.y + dy / st.zoom.k);
          refreshMap(kind);
        } else if (!drag.node) {
          st.zoom.tx = drag.z.tx + dx; st.zoom.ty = drag.z.ty + dy; applyZoom(cv);
        }
      };
      const up = () => {
        if (!drag) return;
        const d = drag; drag = null;
        if (!d.moved && d.node) { selectNode(kind, d.node); return; }
        if (d.moved && d.node && d.snap) {
          const h = st.hist[histKey(kind)] = st.hist[histKey(kind)] || { undo: [], redo: [] };
          h.undo.push(d.snap); h.redo = []; changed({ wait: 300 });
        }
        if (!d.moved && !d.node && st.sel) { st.sel = null; rerender(); }
      };
      svg.addEventListener('pointerdown', down); svg.addEventListener('pointermove', move); svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', () => { drag = null; });
      const wheel = e => {
        if (!e.ctrlKey && !e.metaKey && Math.abs(e.deltaY) < 1) return;
        e.preventDefault();
        const r = svg.getBoundingClientRect(); const f = e.deltaY < 0 ? 1.1 : 0.9;
        const k = Math.max(0.3, Math.min(2.5, st.zoom.k * f)); const mx = e.clientX - r.left; const my = e.clientY - r.top;
        st.zoom.tx = mx - ((mx - st.zoom.tx) * k) / st.zoom.k; st.zoom.ty = my - ((my - st.zoom.ty) * k) / st.zoom.k; st.zoom.k = k; applyZoom(cv);
      };
      svg.addEventListener('wheel', wheel, { passive: false });
      svg.addEventListener('keydown', e => {
        const ng = e.target.closest && e.target.closest('[data-node]');
        if (!ng) return;
        const id = ng.dataset.node;
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectNode(kind, id); }
        else if (editable && (e.key === 'Delete' || e.key === 'Backspace') && st.sel === id) { e.preventDefault(); removeNode(kind, id); }
        else if (editable && st.mode === 'workflow' && /^Arrow/.test(e.key)) {
          e.preventDefault();
          const lay = layout(E, graphOf(kind), 'workflow', () => ''); const p0 = lay.pos.get(id); const s = e.shiftKey ? 60 : 20;
          edit(kind, g => { const n = g.nodes.find(x => x.id === id); n.x = p0.x + (e.key === 'ArrowRight' ? s : e.key === 'ArrowLeft' ? -s : 0); n.y = p0.y + (e.key === 'ArrowDown' ? s : e.key === 'ArrowUp' ? -s : 0); return g; });
        }
      });
    }
    function wireToolbar(kind) {
      el.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => { st.mode = b.dataset.mode; st.zoom.fitted = false; rerender(); }));
      const add = el.querySelector('[data-add-end]');
      if (add) add.addEventListener('click', () => {
        const g = graphOf(kind);
        if (E.live(g).filter(n => n.type !== 'start' && n.type !== 'end').length >= def.limits.nodes) { announce('That’s the most steps a map holds.'); return; }
        const L = E.live(g);
        const after = (st.sel && L.find(n => n.id === st.sel && n.type !== 'end')) || [...E.ordered(g)].reverse().find(n => n.type !== 'end' && n.type !== 'decision' && g.edges.filter(e => e.from === n.id).length === 1) || L.find(n => n.type === 'start');
        let nid = null;
        edit(kind, g2 => { const r = E.addStep(g2, { after: after ? after.id : null }); nid = r.id; return r.g; }, 'Step added.');
        st.sel = nid; rerender(); const nm = el.querySelector('[data-f="name"]'); if (nm) nm.focus();
      });
      const u = el.querySelector('[data-undo]'); if (u) u.addEventListener('click', () => undoRedo(kind, -1));
      const r = el.querySelector('[data-redo]'); if (r) r.addEventListener('click', () => undoRedo(kind, 1));
      el.querySelectorAll('[data-zoom]').forEach(b => b.addEventListener('click', () => { const cv = el.querySelector(`[data-canvas="${kind}"]`); const k = Math.max(0.3, Math.min(2.5, st.zoom.k * Number(b.dataset.zoom))); const w = (cv.clientWidth || 900) / 2; const h = (cv.clientHeight || 460) / 2; st.zoom.tx = w - ((w - st.zoom.tx) * k) / st.zoom.k; st.zoom.ty = h - ((h - st.zoom.ty) * k) / st.zoom.k; st.zoom.k = k; applyZoom(cv); }));
      const f = el.querySelector('[data-fit]'); if (f) f.addEventListener('click', () => fit(el.querySelector(`[data-canvas="${kind}"]`), kind));
      const cc = el.querySelector('[data-cancel-connect]'); if (cc) cc.addEventListener('click', () => { st.connectFrom = null; rerender(); });
      const key = e => {
        if (!el.contains(document.activeElement) || /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '')) return;
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undoRedo(kind, e.shiftKey ? 1 : -1); }
        else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); undoRedo(kind, 1); }
        else if (e.key === 'Escape' && (st.connectFrom || st.sel)) { st.connectFrom = null; st.sel = null; rerender(); }
      };
      document.addEventListener('keydown', key); cleanups.push(() => document.removeEventListener('keydown', key));
    }
    function removeNode(kind, id) {
      const n = nodeIn(kind, id); if (!n) return;
      const starts = E.live(graphOf(kind)).filter(x => x.type === n.type).length;
      if ((n.type === 'start' || n.type === 'end') && starts <= 1) { announce(`A map needs at least one ${n.type === 'start' ? 'Start' : 'End'}.`); return; }
      st.sel = null;
      edit(kind, g => E.removeStep(g, id), `${n.name} deleted. Undo is available.`);
    }
    // The step list: every editing action without dragging. Default on small screens.
    function listHtml(kind, ideas, editable) {
      const g = graphOf(kind);
      const order = E.ordered(g);
      const nm = id => (g.nodes.find(n => n.id === id) || {}).name || '';
      return `<ol class="bpm-list">${order.map((n, i) => { const t = def.node_types.find(x => x.id === n.type); const who = whoOf(n); const o = g.edges.filter(e => e.from === n.id);
        const acts = (n.actions || []).map(a => def.actions.find(x => x.id === a)).filter(Boolean);
        return `<li class="bpm-li bpm-li-${n.type}${st.sel === n.id ? ' is-sel' : ''}${st.hl.size ? (st.hl.has(n.id) ? ' is-hl' : ' is-dim') : ''}"><button type="button" class="bpm-li-b" data-pick="${esc(n.id)}" aria-pressed="${st.sel === n.id}" data-k="li-${esc(n.id)}"><span class="bpm-li-n">${i + 1}</span><span class="bpm-li-g" aria-hidden="true">${t.glyph}</span><span class="bpm-li-main"><span class="bpm-li-type">${esc(t.label)}</span><span class="bpm-li-t">${esc(n.name)}</span>
${['start', 'end'].includes(n.type) ? '' : `<span class="bpm-li-who">${ownerOf(n) ? '<span class="bpm-badge-inline">YOU</span> ' : ''}${esc(who || (E.isAutomated(n) ? 'Technology' : n.type === 'waiting' ? '' : 'No one assigned'))}</span>`}
${o.length && (o.length > 1 || o[0].label || (order[i + 1] && order[i + 1].id !== o[0].to)) ? `<span class="bpm-li-paths">${o.map(e => `→ ${e.label ? `${esc(e.label)}: ` : ''}${esc(nm(e.to))}`).join('<br>')}</span>` : ''}
${acts.length ? `<span class="bpm-li-acts">${acts.map(a => `<span class="bpm-act-tag bpm-act-${a.id}">${icon(a.id)}${esc(a.label)}</span>`).join('')}</span>` : ''}</span>${ideas && ideas[n.id] ? `<span class="bpm-badge-inline bpm-badge-idea" title="Suggestions">★${ideas[n.id]}</span>` : ''}</button></li>`; }).join('')}</ol>
${editable ? '<p class="bpm-small bpm-muted">Choose a step to edit it, connect it, move it or add a step after it.</p>' : ''}`;
    }
    function whoSelect(kind, n, attr) {
      const v = n.who.kind === 'me' ? 'me' : n.who.kind === 'role' ? `role:${n.who.role_id}` : n.who.kind === 'person' ? 'person' : n.who.kind === 'system' ? 'system' : '';
      return `<label class="bpm-field"><span>Who does it?</span><select ${attr} data-k="${attr}-${esc(n.id)}"><option value="">No one assigned yet</option><option value="me"${v === 'me' ? ' selected' : ''}>Me</option>${roles().map(r => `<option value="role:${esc(r.id)}"${v === `role:${r.id}` ? ' selected' : ''}>${esc(r.title)}${r.person ? ` (${esc(r.person)})` : ''}${r.source === 'added' ? ' · added here' : ''}</option>`).join('')}<option value="person"${v === 'person' ? ' selected' : ''}>Someone else…</option><option value="system"${v === 'system' ? ' selected' : ''}>Technology (no person)</option><option value="new">+ Add a role…</option></select></label>
${v === 'person' ? `<label class="bpm-field"><span>Their name or role</span><input type="text" maxlength="60" value="${esc(n.who.name || '')}" data-who-name data-k="whon-${esc(n.id)}"></label>` : ''}`;
    }
    function whoFrom(v) { return v === 'me' ? { kind: 'me' } : v.startsWith('role:') ? { kind: 'role', role_id: v.slice(5) } : v === 'person' ? { kind: 'person', name: '' } : v === 'system' ? { kind: 'system' } : {}; }
    function addRolePrompt(after) {
      st.form = { addRole: true, after };
      rerender(); const i = el.querySelector('[data-new-role]'); if (i) i.focus();
    }
    function nodePanel(kind, editable) {
      const g = graphOf(kind);
      const n = st.sel ? g.nodes.find(x => x.id === st.sel && !x.eliminated && !x.combined_into) : null;
      if (!n) return `<div class="bpm-panel-empty"><p><strong>Choose a step</strong> on the map or in the list to see and edit its details.</p>${editable ? '<p class="bpm-small bpm-muted">Use <strong>Add step</strong> to add one after the selected step. Drag steps to arrange them, or use the arrow keys on a focused step.</p>' : ''}${legend()}</div>`;
      const t = def.node_types.find(x => x.id === n.type);
      const out = g.edges.filter(e => e.from === n.id); const inn = g.edges.filter(e => e.to === n.id);
      const others = E.live(g).filter(x => x.id !== n.id);
      const nm = id => (g.nodes.find(x => x.id === id) || {}).name || '';
      const field = (label, key, area) => `<label class="bpm-field"><span>${esc(label)}</span>${area ? `<textarea rows="2" maxlength="${def.limits.text}" data-f="${key}" data-k="f-${key}-${esc(n.id)}">${esc(n[key] || '')}</textarea>` : `<input type="text" maxlength="${key === 'name' ? def.limits.name : def.limits.text}" value="${esc(n[key] || '')}" data-f="${key}" data-k="f-${key}-${esc(n.id)}">`}</label>`;
      const S = E.standards(related); const D = E.decisions(related); const TS = techs();
      const more = !['start', 'end'].includes(n.type);
      const filled = n.inputs || n.outputs || n.criteria || n.standards.length || n.techs.length || n.active !== null || n.wait !== null || n.challenges || n.decision_id;
      const ro = !editable;
      if (ro) return `<div class="bpm-panel-ro"><p class="bpm-kicker"><span aria-hidden="true">${t.glyph}</span> ${esc(t.label)}</p><h3>${esc(n.name)}</h3>${n.desc ? `<p>${esc(n.desc)}</p>` : ''}<p class="bpm-small">${esc(whoOf(n) || 'No one assigned')}</p></div>`;
      return `<div class="bpm-node-form" data-node-form="${esc(n.id)}"><p class="bpm-kicker"><span aria-hidden="true">${t.glyph}</span> ${esc(t.label)}</p><h3>${esc(n.name || 'New step')}</h3>
<label class="bpm-field"><span>Step type</span><select data-type data-k="type-${esc(n.id)}">${def.node_types.map(x => `<option value="${x.id}"${x.id === n.type ? ' selected' : ''}>${x.glyph} ${esc(x.label)} — ${esc(x.help)}</option>`).join('')}</select></label>
${field('Name', 'name')}${AI && more ? AI.button(`step:${kind}:${n.id}`, { compact: true }) : ''}
${more && n.type !== 'automation' && n.type !== 'waiting' ? (kind === 'future' && (n.origin || [])[0] === n.id ? `<p class="bpm-small">Who does it: <strong>${esc(whoOf(n) || 'No one assigned')}</strong>. Use <strong>Delegate</strong> below to change it.</p>` : whoSelect(kind, n, 'data-who')) : ''}
${st.form && st.form.addRole ? `<form class="bpm-inline-form" data-role-form><label class="bpm-field"><span>New role title</span><input type="text" maxlength="60" data-new-role data-k="newrole"></label><p class="bpm-small bpm-muted">Kept with your process maps as a proposed role. It isn’t added to your Role Architect blueprints.</p><div class="bpm-row"><button type="submit" class="bpm-btn bpm-btn-sm bpm-btn-secondary" data-k="newrole-b">Add role</button><button type="button" class="bpm-link" data-role-cancel data-k="newrole-c">Cancel</button></div></form>` : ''}
${more ? field('What happens (optional)', 'desc', true) : ''}
${more ? `<details class="bpm-more"${filled ? ' open' : ''}><summary data-k="more-${esc(n.id)}">More details: tools, inputs, outputs, standards, time</summary>
<fieldset class="bpm-field"><legend>Technology used</legend>${TS.length ? `<div class="bpm-chips">${TS.map(x => `<label class="bpm-chip"><input type="checkbox" value="${esc(x.id)}" data-tech${n.techs.includes(x.id) ? ' checked' : ''} data-k="tech-${esc(x.id)}"><span>${esc(x.name)}${x.source === 'added' ? ' ·  added here' : ''}</span></label>`).join('')}</div>` : '<p class="bpm-small bpm-muted">No technology in your profile yet.</p>'}
<form class="bpm-add-row" data-tech-form><label class="bpm-sr" for="${pid}-nt">Add technology</label><input id="${pid}-nt" type="text" maxlength="60" placeholder="Add technology not listed" data-new-tech data-k="newtech"><button type="submit" class="bpm-btn bpm-btn-sm bpm-btn-secondary" data-k="newtech-b">Add</button></form></fieldset>
${field('Inputs: what this step needs', 'inputs')}${field('Outputs: what this step produces', 'outputs')}${field('Done when… (completion criteria)', 'criteria')}
${S.length ? `<fieldset class="bpm-field"><legend>Standards that apply (Day 6)</legend><div class="bpm-chips">${S.map(s => `<label class="bpm-chip"><input type="checkbox" value="${esc(s.id)}" data-std${n.standards.includes(s.id) ? ' checked' : ''} data-k="std-${esc(s.id)}"><span>${esc(s.name)}</span></label>`).join('')}</div></fieldset>` : ''}
${(n.type === 'decision' || n.type === 'approval') && D.length ? `<label class="bpm-field"><span>Which decision is this? (Day 5 Decision Rights)</span><select data-dec data-k="dec-${esc(n.id)}"><option value="">Not one of my listed decisions</option>${D.map(d => `<option value="${esc(d.id)}"${n.decision_id === d.id ? ' selected' : ''}>${esc(d.name)}</option>`).join('')}</select></label>` : ''}
<div class="bpm-two"><label class="bpm-field bpm-num"><span>Hands-on time</span><span class="bpm-num-in"><input type="number" min="0" inputmode="numeric" value="${n.active === null ? '' : n.active}" data-min="active" data-k="act-${esc(n.id)}"><span class="bpm-muted">minutes</span></span></label>
<label class="bpm-field bpm-num"><span>Waiting before or during it</span><span class="bpm-num-in"><input type="number" min="0" inputmode="decimal" value="${n.wait === null ? '' : Math.round((n.wait / 60) * 10) / 10}" data-min="wait" data-k="wait-${esc(n.id)}"><span class="bpm-muted">hours</span></span></label></div>
${field('Challenges or problems', 'challenges', true)}</details>` : ''}
<section class="bpm-paths"><h4>${n.type === 'decision' ? 'Paths (one for each answer)' : 'Leads to'}</h4>${out.length ? `<ul>${out.map(e => `<li class="bpm-path"><label class="bpm-field bpm-inline"><span class="bpm-sr">Goes to</span><select data-reconnect="${esc(e.id)}" data-k="rc-${esc(e.id)}">${others.map(x => `<option value="${esc(x.id)}"${x.id === e.to ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
${n.type === 'decision' || e.label ? `<label class="bpm-field bpm-inline"><span class="bpm-sr">Label for the path to ${esc(nm(e.to))}</span><input type="text" maxlength="40" value="${esc(e.label || '')}" placeholder="e.g. Yes" data-elabel="${esc(e.id)}" data-k="el-${esc(e.id)}"></label>` : ''}<button type="button" class="bpm-x" data-unlink="${esc(e.id)}" aria-label="Remove the connection to ${esc(nm(e.to))}" data-k="ul-${esc(e.id)}">×</button></li>`).join('')}</ul>` : '<p class="bpm-small bpm-muted">Nothing yet.</p>'}
${n.type !== 'end' ? `<div class="bpm-row"><label class="bpm-field bpm-inline"><span class="bpm-sr">Connect to</span><select data-connect-to data-k="ct-${esc(n.id)}"><option value="">Connect to an existing step…</option>${others.filter(x => !out.some(e => e.to === x.id) && x.type !== 'start').map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select></label><button type="button" class="bpm-btn bpm-btn-sm bpm-btn-secondary" data-connect-mode data-k="cm-${esc(n.id)}">${icon('link')} Pick on map</button></div>` : ''}
${inn.length ? `<p class="bpm-small bpm-muted">Comes after: ${inn.map(e => esc(nm(e.from))).join(', ')}</p>` : ''}</section>
<div class="bpm-node-btns">${n.type !== 'end' ? `<button type="button" class="bpm-btn bpm-btn-sm bpm-btn-secondary" data-after data-k="after-${esc(n.id)}">${icon('plus')} Add step after</button>` : ''}
${n.type === 'decision' ? `<button type="button" class="bpm-btn bpm-btn-sm bpm-btn-secondary" data-branch data-k="br-${esc(n.id)}">${icon('branch')} Add a path</button>` : ''}
${!['start', 'end'].includes(n.type) ? `<button type="button" class="bpm-btn bpm-btn-sm bpm-btn-secondary" data-parallel data-k="par-${esc(n.id)}">${icon('branch')} Add a parallel step</button><button type="button" class="bpm-btn bpm-btn-sm bpm-btn-secondary" data-dup data-k="dup-${esc(n.id)}">${icon('copy')} Duplicate</button>
<button type="button" class="bpm-btn bpm-btn-sm bpm-btn-secondary" data-move="-1" data-k="mu-${esc(n.id)}">${icon('up')} Move earlier</button><button type="button" class="bpm-btn bpm-btn-sm bpm-btn-secondary" data-move="1" data-k="md-${esc(n.id)}">${icon('down')} Move later</button>` : ''}
${kind === 'current' || !(n.origin || []).length || n.origin[0] !== n.id ? `<button type="button" class="bpm-btn bpm-btn-sm bpm-btn-danger" data-remove data-k="rm-${esc(n.id)}">${icon('trash')} Delete step</button>` : ''}</div></div>`;
    }
    function wireNodePanel(kind) {
      const box = el.querySelector('[data-node-form]'); if (!box) return;
      const id = box.dataset.nodeForm;
      const n = () => nodeIn(kind, id);
      box.querySelector('[data-type]').addEventListener('change', e => { edit(kind, g => { g.nodes.find(x => x.id === id).type = e.target.value; return g; }, 'Step type changed.'); });
      box.querySelectorAll('[data-f]').forEach(x => x.addEventListener('input', () => { patchNode(kind, id, { [x.dataset.f]: x.value }); if (x.dataset.f === 'name') { const h = box.querySelector('h3'); if (h) h.textContent = x.value || 'New step'; } }));
      const w = box.querySelector('[data-who]');
      if (w) w.addEventListener('change', () => { if (w.value === 'new') { addRolePrompt(id); return; } patchNode(kind, id, { who: whoFrom(w.value) }, { wait: 0, quiet: false }); });
      const wn = box.querySelector('[data-who-name]'); if (wn) wn.addEventListener('input', () => patchNode(kind, id, { who: { kind: 'person', name: wn.value } }));
      const rf = box.querySelector('[data-role-form]');
      if (rf) {
        rf.addEventListener('submit', e => { e.preventDefault(); const v = rf.querySelector('[data-new-role]').value.trim(); if (!v) return; const ex = roles().find(r => r.title.toLowerCase() === v.toLowerCase()); const rid = ex ? ex.id : E.newId('x'); if (!ex) st.a.added_roles.push({ id: rid, title: v }); st.form = null; if (kind === 'future' && (n().origin || [])[0] === id) { st.form = { node: id, action: 'delegate' }; edit('future', f => E.delegate(def, f, id, { kind: 'role', role_id: rid }, proc().current)); } else patchNode(kind, id, { who: { kind: 'role', role_id: rid } }, { wait: 0, quiet: false }); announce(ex ? `${v} is already a role; assigned.` : `${v} added and assigned.`); });
        rf.querySelector('[data-role-cancel]').addEventListener('click', () => { st.form = null; rerender(); });
      }
      box.querySelectorAll('[data-tech]').forEach(x => x.addEventListener('change', () => { const t = n().techs; patchNode(kind, id, { techs: x.checked ? [...t, x.value] : t.filter(y => y !== x.value) }, { wait: 0 }); }));
      const tf = box.querySelector('[data-tech-form]');
      if (tf) tf.addEventListener('submit', e => { e.preventDefault(); const v = tf.querySelector('[data-new-tech]').value.trim(); if (!v) return; const ex = techs().find(t => t.name.toLowerCase() === v.toLowerCase()); const tid = ex ? ex.id : E.newId('x'); if (!ex) st.a.added_techs.push({ id: tid, name: v }); patchNode(kind, id, { techs: [...new Set([...n().techs, tid])] }, { wait: 0, quiet: false }); announce(ex ? `${v} is already in your stack; added to this step.` : `${v} added.`); });
      box.querySelectorAll('[data-std]').forEach(x => x.addEventListener('change', () => { const t = n().standards; patchNode(kind, id, { standards: x.checked ? [...t, x.value] : t.filter(y => y !== x.value) }, { wait: 0 }); }));
      const dc = box.querySelector('[data-dec]'); if (dc) dc.addEventListener('change', () => patchNode(kind, id, { decision_id: dc.value || null }, { wait: 0 }));
      box.querySelectorAll('[data-min]').forEach(x => x.addEventListener('input', () => { const v = x.value === '' ? null : Number(x.value); patchNode(kind, id, { [x.dataset.min]: v === null || !isFinite(v) ? null : x.dataset.min === 'wait' ? Math.round(v * 60) : v }); }));
      box.querySelectorAll('[data-reconnect]').forEach(x => x.addEventListener('change', () => edit(kind, g => E.updateEdge(g, x.dataset.reconnect, { to: x.value }), 'Reconnected.')));
      box.querySelectorAll('[data-elabel]').forEach(x => x.addEventListener('input', () => { const e = graphOf(kind).edges.find(y => y.id === x.dataset.elabel); if (e) { e.label = x.value; changed({ wait: 600 }); refreshMap(kind); } }));
      box.querySelectorAll('[data-unlink]').forEach(x => x.addEventListener('click', () => edit(kind, g => E.removeEdge(g, x.dataset.unlink), 'Connection removed.')));
      const ct = box.querySelector('[data-connect-to]'); if (ct) ct.addEventListener('change', () => { if (!ct.value) return; const isDec = n().type === 'decision'; const c = graphOf(kind).edges.filter(e => e.from === id).length + 1; edit(kind, g => E.connect(g, id, ct.value, isDec ? `Option ${c}` : ''), 'Connected.'); });
      const cm = box.querySelector('[data-connect-mode]'); if (cm) cm.addEventListener('click', () => { st.connectFrom = id; rerender(); announce('Now choose the step it leads to on the map.'); const f = el.querySelector('[data-canvas] [data-node]:not(.is-from)'); if (f) f.focus(); });
      const af = box.querySelector('[data-after]'); if (af) af.addEventListener('click', () => { let nid; if (edit(kind, g => { const r = E.addStep(g, { after: id }); nid = r.id; return r.g; }, 'Step added.')) { st.sel = nid; rerender(); const f = el.querySelector('[data-f="name"]'); if (f) f.focus(); } });
      const br = box.querySelector('[data-branch]'); if (br) br.addEventListener('click', () => { let nid; if (edit(kind, g => { const r = E.addStep(g, { after: id }); nid = r.id; return r.g; }, 'Path added with a new step.')) { st.sel = nid; rerender(); const f = el.querySelector('[data-f="name"]'); if (f) f.focus(); } });
      const pa = box.querySelector('[data-parallel]'); if (pa) pa.addEventListener('click', () => { let nid; if (edit(kind, g => { const r = E.addParallel(g, id); nid = r.id; return r.g; }, 'Parallel step added.')) { st.sel = nid; rerender(); const f = el.querySelector('[data-f="name"]'); if (f) f.focus(); } });
      const du = box.querySelector('[data-dup]'); if (du) du.addEventListener('click', () => { let nid; if (edit(kind, g => { const r = E.duplicateStep(g, id); nid = r.id; return r.g; }, 'Step duplicated.')) { st.sel = nid; rerender(); } });
      box.querySelectorAll('[data-move]').forEach(x => x.addEventListener('click', () => { const g2 = E.moveStep(graphOf(kind), id, Number(x.dataset.move)); if (!g2) { announce('This step can’t move that way. Use the connections above to rearrange branches.'); return; } g2.nodes.forEach(m => { m.x = null; m.y = null; }); st.zoom.fitted = false; edit(kind, () => g2, x.dataset.move < 0 ? 'Moved earlier.' : 'Moved later.'); }));
      const rm = box.querySelector('[data-remove]'); if (rm) rm.addEventListener('click', () => removeNode(kind, id));
    }
    function validationHtml(v) {
      if (!v.issues.length) return '<p class="bpm-check bpm-check-ok" role="status"><span aria-hidden="true">✓</span> Map check: every step connects from Start to End.</p>';
      return `<div class="bpm-check" role="status"><p><strong>Map check</strong> · ${plural(v.issues.filter(i => i.level === 'error').length, 'thing')} to fix${v.issues.some(i => i.level === 'warning') ? ', plus suggestions' : ''}</p><ul>${v.issues.map(i => `<li class="bpm-check-${i.level}"><span class="bpm-sr">${i.level === 'error' ? 'To fix:' : 'Suggestion:'}</span>${i.step ? `<button type="button" class="bpm-link" data-issue="${esc(i.step)}" data-k="iss-${esc(i.id)}">${esc(i.text)}</button>` : esc(i.text)}</li>`).join('')}</ul></div>`;
    }
    function editorHtml(kind, { ideas = null } = {}) {
      return `${toolbar(kind)}<div class="bpm-editor${st.mode === 'list' ? ' is-list' : ''}"><div class="bpm-editor-main">${st.mode === 'list' ? listHtml(kind, ideas, true) : mapHtml(kind, { ideas })}</div><aside class="bpm-panel" data-panel aria-label="Step details">${kind === 'future' && st.sel && futurePanel() ? `${futurePanel()}<details class="bpm-more bpm-more-edit"${st.form && st.form.addRole ? ' open' : ''}><summary data-k="editdetails">Edit this step’s details and connections</summary>${nodePanel(kind, true)}</details>` : nodePanel(kind, true)}</aside></div>`;
    }
    function wireEditor(kind, ideas) {
      const cv = el.querySelector(`[data-canvas="${kind}"]`); if (cv) cv.__ideas = ideas;
      wireToolbar(kind); wireCanvas(kind, true); wireNodePanel(kind);
      el.querySelectorAll('[data-pick]').forEach(b => b.addEventListener('click', () => selectNode(kind, b.dataset.pick)));
      el.querySelectorAll('[data-issue]').forEach(b => b.addEventListener('click', () => selectNode(kind, b.dataset.issue)));
    }

    // ------------------------------------------------------------ 2. current state
    function renderCurrent() {
      const p = proc();
      const v = E.validate(def, p.current);
      frame('current', `${editorHtml('current')}${validationHtml(v)}`,
        `<button type="button" class="bpm-btn bpm-btn-secondary" data-go="define" data-k="back">Back</button><button type="button" class="bpm-btn bpm-btn-primary" data-next data-k="next">${esc(def.stages[1].cta)}</button>`, { wide: true });
      wireEditor('current', null);
      el.querySelector('[data-next]').addEventListener('click', () => {
        const v2 = E.validate(def, proc().current);
        if (!v2.valid) { showMissing([{ label: 'Fix the items in the map check first, so the analysis reflects the whole process.' }]); return; }
        goStage('analyze');
      });
    }

    // ------------------------------------------------------------ 3. analyze
    function recState(key) { const p = proc(); return p.recs[key] || null; }
    function renderAnalyze() {
      const p = proc();
      const x = E.analysis(def, st.a, related, p.id);
      const m = x.metrics;
      const ai = st.a.ai[p.id];
      const sig = E.signature(def, st.a, related);
      const story = ai && ai.sig === sig && ai.analysis ? ai.analysis : x.narrative;
      const tile = (n, l, note) => `<div class="bpm-tile"><p class="bpm-tile-n">${n}</p><p class="bpm-tile-l">${esc(l)}</p>${note ? `<p class="bpm-tile-x">${esc(note)}</p>` : ''}</div>`;
      const ideaCount = Object.fromEntries(Object.entries(x.ideas).map(([k, v]) => [k, v.length]));
      const findingCard = f => {
        const r = recState(f.key);
        const steps = f.steps.map(id => (p.current.nodes.find(n => n.id === id) || {}).name).filter(Boolean);
        return `<li class="bpm-find${r ? ` is-${r.status}` : ''}" data-find="${esc(f.key)}"><div class="bpm-find-h"><h4>${esc(f.category)}</h4><p class="bpm-small"><span class="bpm-pill">${esc({ high: 'Higher impact', medium: 'Medium impact', low: 'Lower impact' }[f.impact])}</span> <span class="bpm-pill bpm-pill-soft">${esc({ quick: 'Quick to try', moderate: 'Some effort', major: 'Bigger effort' }[f.effort])}</span> <span class="bpm-muted">${esc(def.principles[f.principle])}</span></p></div>
<dl class="bpm-six"><div><dt>What we noticed</dt><dd>${esc(f.observed)}</dd></div><div><dt>What this could mean</dt><dd>${esc(f.meaning)}</dd></div><div><dt>Why it matters</dt><dd>${esc(f.why)}</dd></div><div><dt>What you could change</dt><dd>${esc(f.change)}${f.actions.length ? ` <span class="bpm-find-acts">${f.actions.map(a => { const d = def.actions.find(y => y.id === a); return `<span class="bpm-act-tag bpm-act-${a}">${icon(a)}${esc(d.label)}</span>`; }).join('')}</span>` : ''}</dd></div><div><dt>Expected benefit</dt><dd>${esc(f.benefit)}</dd></div>${f.considerations ? `<div><dt>Implementation considerations</dt><dd>${esc(f.considerations)}</dd></div>` : ''}</dl>
${f.evidence.length ? `<p class="bpm-small bpm-muted">Based on: ${esc(f.evidence.map(e => e.source).join(' · '))}</p>` : ''}
<div class="bpm-row">${steps.length ? `<button type="button" class="bpm-btn bpm-btn-sm bpm-btn-secondary" data-show="${esc(f.key)}" aria-pressed="${st.hlKey === f.key}" data-k="show-${esc(f.key)}">${st.hlKey === f.key ? 'Hide on map' : `Show ${plural(steps.length, 'step')} on map`}</button>` : ''}
<button type="button" class="bpm-btn bpm-btn-sm ${r && r.status === 'accepted' ? 'bpm-btn-primary' : 'bpm-btn-secondary'}" data-rec="accepted" data-key="${esc(f.key)}" aria-pressed="${!!(r && r.status === 'accepted')}" data-k="acc-${esc(f.key)}">${r && r.status === 'accepted' ? '✓ Accepted' : 'Accept'}</button>
<button type="button" class="bpm-btn bpm-btn-sm bpm-btn-secondary" data-rec="modified" data-key="${esc(f.key)}" aria-pressed="${!!(r && r.status === 'modified')}" data-k="mod-${esc(f.key)}">${r && r.status === 'modified' ? '✓ My version' : 'Change it'}</button>
<button type="button" class="bpm-btn bpm-btn-sm bpm-btn-secondary" data-rec="dismissed" data-key="${esc(f.key)}" aria-pressed="${!!(r && r.status === 'dismissed')}" data-k="dis-${esc(f.key)}">${r && r.status === 'dismissed' ? 'Dismissed' : 'Dismiss'}</button></div>
${r && r.status === 'modified' ? `<label class="bpm-field"><span>Your version of this change</span><textarea rows="2" maxlength="${def.limits.text}" data-rec-note="${esc(f.key)}" data-k="note-${esc(f.key)}">${esc(r.note || '')}</textarea></label>` : ''}</li>`;
      };
      const top = x.findings.filter(f => !(recState(f.key) || {}).status || recState(f.key).status !== 'dismissed').slice(0, 3);
      frame('analyze', `${!x.validation.valid ? validationHtml(x.validation) : ''}
<section class="bpm-dash" aria-label="Process at a glance"><h3>At a glance</h3><div class="bpm-tiles">${tile(m.steps, 'total steps')}${tile(`${m.owner}`, 'steps you do', m.assignable ? `${m.owner_pct}% of steps with someone assigned (a share of steps, not of time)` : '')}${tile(m.manual, 'manual activities')}${tile(m.automated, 'automated')}${tile(m.decisions + m.approvals, 'decisions and approvals', `${m.decisions} decision${m.decisions === 1 ? '' : 's'}, ${m.approvals} approval${m.approvals === 1 ? '' : 's'}`)}
${tile(m.handoffs, 'handoffs')}${tile(m.unassigned, 'steps with no one assigned')}${tile(m.techs, 'technology platforms')}${tile(x.findings.some(f => f.id === 'bottleneck') ? 1 : 0, 'likely bottleneck')}${tile(x.findings.length, 'opportunities')}
${tile(m.active_known ? E.mins(m.active_total) : '—', 'hands-on time', m.active_known ? `from ${plural(m.active_known, 'step')} you estimated` : 'Add times in step details')}${tile(m.wait_known ? E.mins(m.wait_total) : '—', 'waiting time', m.wait_known ? `from ${plural(m.wait_known, 'step')} you estimated` : '')}</div></section>
<section class="bpm-story"><h3>What this suggests</h3><p>${esc(story)}</p><p class="bpm-small bpm-muted" data-ai-status>${st.aiBusy ? 'Writing your summary…' : ai && ai.sig === sig && ai.analysis ? 'Summary written with AI from your map, then checked against it.' : ''}</p></section>
${top.length ? `<section class="bpm-start"><h3>Where to start</h3><p class="bpm-small bpm-muted">Ordered by likely impact, then by how easy and low-risk it is to try. Steps that hold up the whole process come first.</p><ol>${top.map(f => `<li><strong>${esc(f.category)}:</strong> ${esc(f.change)}</li>`).join('')}</ol></section>` : ''}
<div class="bpm-analyze">
<div class="bpm-analyze-map"><div class="bpm-sticky">${toolbarLite()}${st.mode === 'list' ? listHtml('current', ideaCount, false) : mapHtml('current', { ideas: ideaCount, idp: `${pid}-an` })}<p class="bpm-small bpm-muted">★ marks steps with suggestions. Select “Show on map” on a finding to highlight its steps.</p></div></div>
<div class="bpm-analyze-list">${x.findings.length ? def.groups.map(gp => { const fs = x.findings.filter(f => f.group === gp.id); return fs.length ? `<section class="bpm-group"><h3>${esc(gp.label)} <span class="bpm-muted bpm-small">(${fs.length})</span></h3><ul class="bpm-finds">${fs.map(findingCard).join('')}</ul></section>` : ''; }).join('') : '<p class="bpm-muted">Nothing significant stands out yet. Add who does each step, rough times and challenges for a sharper analysis.</p>'}
<p class="bpm-small bpm-muted">${esc(def.disclaimer)}</p></div></div>`,
        `<button type="button" class="bpm-btn bpm-btn-secondary" data-go="current" data-k="back">Back to the map</button><button type="button" class="bpm-btn bpm-btn-primary" data-go="future" data-k="next">${esc(def.stages[2].cta)}</button>`, { wide: true });
      wireLite('current');
      el.querySelectorAll('[data-show]').forEach(b => b.addEventListener('click', () => {
        const f = x.findings.find(y => y.key === b.dataset.show);
        if (st.hlKey === f.key) { st.hlKey = null; st.hl = new Set(); } else { st.hlKey = f.key; st.hl = new Set(f.steps); }
        rerender(); announce(st.hl.size ? `${plural(st.hl.size, 'step')} highlighted on the map.` : 'Highlight cleared.');
      }));
      el.querySelectorAll('[data-rec]').forEach(b => b.addEventListener('click', () => {
        const pr = proc(); const k = b.dataset.key; const cur = pr.recs[k];
        if (cur && cur.status === b.dataset.rec) delete pr.recs[k]; else pr.recs[k] = { status: b.dataset.rec, note: (cur && cur.note) || '' };
        changed(); rerender();
        if (b.dataset.rec === 'modified' && pr.recs[k]) { const t = el.querySelector(`[data-rec-note="${CSS.escape(k)}"]`); if (t) t.focus(); }
      }));
      el.querySelectorAll('[data-rec-note]').forEach(t => t.addEventListener('input', () => { proc().recs[t.dataset.recNote].note = t.value; changed({ wait: 600 }); }));
      synthesize();
    }
    function toolbarLite() {
      return `<div class="bpm-toolbar" role="toolbar" aria-label="Map view"><div class="bpm-seg" role="group" aria-label="View"><button type="button" data-mode="workflow" aria-pressed="${st.mode === 'workflow'}" data-k="m-w">Workflow</button><button type="button" data-mode="swimlane" aria-pressed="${st.mode === 'swimlane'}" data-k="m-s">Swimlanes</button><button type="button" data-mode="list" aria-pressed="${st.mode === 'list'}" data-k="m-l">Step list</button></div>
${st.mode !== 'list' ? `<button type="button" class="bpm-tb" data-fit aria-label="Fit the map to the screen" data-k="tb-fit">${icon('fit')}</button>` : ''}</div>`;
    }
    function wireLite(kind) {
      el.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => { st.mode = b.dataset.mode; st.zoom.fitted = false; rerender(); }));
      const f = el.querySelector('[data-fit]'); if (f) f.addEventListener('click', () => fit(el.querySelector(`[data-canvas="${kind}"]`), kind));
      wireCanvas(kind, false);
      el.querySelectorAll('[data-pick]').forEach(b => b.addEventListener('click', () => { st.sel = b.dataset.pick; rerender(); }));
    }
    async function synthesize() {
      const p = proc(); if (!p) return;
      const sig = E.signature(def, st.a, related);
      const ai = st.a.ai[p.id];
      if (!opts.adapter.synthesize || st.readOnly || st.aiBusy || st.aiTried === sig || (ai && ai.sig === sig) || !E.synthesisPrompt(def, st.a, related)) return;
      st.aiBusy = true; st.aiTried = sig;
      const b = el.querySelector('[data-ai-status]'); if (b) b.textContent = 'Writing your summary…';
      try {
        await settle();
        const out = await opts.adapter.synthesize();
        if (!destroyed && out && out.sig === sig && out.pid) { st.a.ai[out.pid] = { sig: out.sig, analysis: out.analysis, comparison: out.comparison || '' }; changed(); }
      } catch { /* the written summary stands */ }
      st.aiBusy = false;
      if (!destroyed && st.view === 'process' && proc() && ['analyze', 'future'].includes(proc().stage)) rerender();
    }

    // ------------------------------------------------------------ 4. future state
    function futurePanel() {
      const p = proc(); const n = st.sel ? p.future.nodes.find(x => x.id === st.sel && !x.eliminated && !x.combined_into) : null;
      if (!n || ['start', 'end'].includes(n.type)) return '';
      const x = E.analysis(def, st.a, related, p.id);
      const has = a => (n.actions || []).includes(a);
      const ideas = (x.ideas[(n.origin || [])[0]] || []).filter(i => (!p.recs[i.key] || p.recs[i.key].status !== 'dismissed') && !has(i.action));
      const f = st.form && st.form.node === n.id ? st.form.action : null;
      const c = n.change || {};
      const TS = techs();
      const control = E.isControl(def, n);
      const form = () => {
        if (f === 'keep') return `<p class="bpm-small">${esc(def.actions[0].question)} Mark it as kept on purpose.</p><div class="bpm-row"><button type="button" class="bpm-btn bpm-btn-sm bpm-btn-primary" data-do="keep" data-k="do-keep">${has('keep') ? 'Remove “Keep”' : 'Keep this step'}</button></div>`;
        if (f === 'eliminate') return `${control ? '<p class="bpm-warn" role="note"><strong>This looks like a control</strong> (an approval, review, or a money, legal, safety or quality check). Removing it could let errors or risk through. Consider a lighter version instead, such as a spot-check or a limit.</p>' : ''}<label class="bpm-field"><span>Why can it go? (kept in the history)</span><input type="text" maxlength="${def.limits.text}" data-elim-reason data-k="elim-r"></label><p class="bpm-small bpm-muted">The steps before and after it will be joined. You can restore it any time.</p><div class="bpm-row"><button type="button" class="bpm-btn bpm-btn-sm bpm-btn-danger" data-do="eliminate" data-k="do-elim">Eliminate this step</button></div>`;
        if (f === 'delegate') return `${whoSelect('future', n, 'data-del-who')}<label class="bpm-check-row"><input type="checkbox" data-del-ok${c.delegate && c.delegate.verified ? ' checked' : ''} data-k="del-ok"><span>I’ve checked they have the responsibility, time, training and authority for this.</span></label>${c.delegate ? '<div class="bpm-row"><button type="button" class="bpm-link" data-undo-act="delegate" data-k="un-del">Undo delegation</button></div>' : ''}`;
        if (f === 'automate') { const a = c.automate || {}; return `<label class="bpm-field"><span>With which technology?</span><select data-auto="tech" data-k="au-tech"><option value="">Choose…</option>${TS.map(t => `<option value="${esc(t.id)}"${a.tech === t.id ? ' selected' : ''}>${esc(t.name)}</option>`).join('')}</select></label>
<label class="bpm-field"><span>What starts it?</span><input type="text" maxlength="${def.limits.text}" value="${esc(a.trigger || '')}" data-auto="trigger" data-k="au-trig"></label><label class="bpm-field"><span>What does the automation do?</span><input type="text" maxlength="${def.limits.text}" value="${esc(a.does || '')}" data-auto="does" data-k="au-does"></label>
<label class="bpm-field"><span>Who checks it, and when?</span><input type="text" maxlength="${def.limits.text}" value="${esc(a.oversight || '')}" placeholder="e.g. Sam reviews exceptions every Friday" data-auto="oversight" data-k="au-ov"></label>
<fieldset class="bpm-field"><legend>Where is it at?</legend><div class="bpm-radios">${def.automation_stages.map(s => `<label class="bpm-radio"><input type="radio" name="${pid}-austage" value="${s.id}" data-auto-stage${(a.stage || 'opportunity') === s.id ? ' checked' : ''} data-k="aus-${s.id}"><span>${esc(s.label)}</span></label>`).join('')}</div></fieldset>${n.challenges ? '<p class="bpm-warn" role="note">You noted problems with this step. Simplify it first: automating a broken step makes the problem happen faster.</p>' : ''}
<div class="bpm-row">${c.automate ? '<button type="button" class="bpm-link" data-undo-act="automate" data-k="un-au">Remove automation</button>' : '<button type="button" class="bpm-btn bpm-btn-sm bpm-btn-primary" data-do="automate" data-k="do-au">Mark as an automation opportunity</button>'}</div>`; }
        if (f === 'simplify') return `<label class="bpm-field"><span>Simplified step name</span><input type="text" maxlength="${def.limits.name}" value="${esc(n.name)}" data-simp="name" data-k="si-name"></label><label class="bpm-field"><span>How it will work now</span><textarea rows="2" maxlength="${def.limits.text}" data-simp="desc" data-k="si-desc">${esc(n.desc || '')}</textarea></label><label class="bpm-field"><span>Done when…</span><input type="text" maxlength="${def.limits.text}" value="${esc(n.criteria || '')}" data-simp="criteria" data-k="si-crit"></label><label class="bpm-field"><span>What changes (in a sentence)</span><input type="text" maxlength="${def.limits.text}" value="${esc((c.simplify && c.simplify.note) || '')}" data-simp="note" data-k="si-note"></label>
<div class="bpm-row"><button type="button" class="bpm-btn bpm-btn-sm bpm-btn-primary" data-do="simplify" data-k="do-si">${c.simplify ? 'Update' : 'Simplify this step'}</button>${c.simplify ? '<button type="button" class="bpm-link" data-undo-act="simplify" data-k="un-si">Undo simplify</button>' : ''}</div>`;
        if (f === 'combine') {
          if (c.combine) return `<p class="bpm-small">Combined from ${plural(c.combine.from.length, 'step')}: ${esc(c.combine.from.map(id => (p.future.nodes.find(y => y.id === id) || {}).name).join(', '))}.</p><button type="button" class="bpm-btn bpm-btn-sm bpm-btn-secondary" data-uncombine data-k="uncomb">Split them again</button>`;
          const near = [...p.future.edges.filter(e => e.to === n.id).map(e => e.from), ...p.future.edges.filter(e => e.from === n.id).map(e => e.to)].map(id => p.future.nodes.find(y => y.id === id)).filter(y => y && !['start', 'end', 'decision'].includes(y.type) && !y.eliminated && !y.combined_into);
          return near.length ? `<fieldset class="bpm-field"><legend>Combine “${esc(n.name)}” with…</legend><div class="bpm-chips">${near.map(y => `<label class="bpm-chip"><input type="checkbox" value="${esc(y.id)}" data-comb${st.combine.has(y.id) ? ' checked' : ''} data-k="comb-${esc(y.id)}"><span>${esc(y.name)}</span></label>`).join('')}</div></fieldset><p class="bpm-small bpm-muted">Who does it, inputs, outputs, tools, standards and “done” criteria are all kept.</p><div class="bpm-row"><button type="button" class="bpm-btn bpm-btn-sm bpm-btn-primary" data-do="combine" data-k="do-comb">Combine</button></div>` : '<p class="bpm-small bpm-muted">Only steps that follow one another directly can be combined. Nothing next to this step can be.</p>';
        }
        return '';
      };
      return `<section class="bpm-actions6" aria-label="Choose an action for this step"><p class="bpm-kicker">${esc((def.node_types.find(t => t.id === n.type) || {}).label || '')}</p><h3>${esc(n.name)}</h3><h4>What should happen to this step?</h4><div class="bpm-a6">${def.actions.map(a => `<button type="button" class="bpm-a6-b bpm-act-${a.id}${has(a.id) ? ' is-on' : ''}" data-act="${a.id}" aria-pressed="${f === a.id}" aria-describedby="${pid}-aq-${a.id}" data-k="a6-${a.id}">${icon(a.id)}<span>${esc(a.label)}</span>${has(a.id) ? '<span class="bpm-sr"> (chosen)</span><span aria-hidden="true" class="bpm-a6-dot">●</span>' : ''}</button><span class="bpm-sr" id="${pid}-aq-${a.id}">${esc(a.definition)}. ${esc(a.question)}</span>`).join('')}</div>
${f ? `<div class="bpm-a6-form" data-a6-form><p class="bpm-a6-def"><strong>${esc(def.actions.find(a => a.id === f).label)}:</strong> ${esc(def.actions.find(a => a.id === f).definition)}. <em>${esc(def.actions.find(a => a.id === f).question)}</em></p>${form()}</div>` : ''}
${ideas.length ? `<div class="bpm-ideas"><h5>${icon('star')} Suggestions for this step</h5><ul>${ideas.map(i => { const a = def.actions.find(y => y.id === i.action); return `<li><p><span class="bpm-act-tag bpm-act-${a.id}">${icon(a.id)}${esc(a.label)}</span> ${esc(i.why)}</p><div class="bpm-row"><button type="button" class="bpm-btn bpm-btn-sm bpm-btn-secondary" data-idea-use="${esc(i.action)}" data-k="iu-${esc(i.key)}">Consider it</button><button type="button" class="bpm-link bpm-small" data-idea-off="${esc(i.key)}" data-k="io-${esc(i.key)}">Dismiss</button></div></li>`; }).join('')}</ul><p class="bpm-small bpm-muted">Suggestions never change your design until you choose.</p></div>` : ''}</section>`;
    }
    function wireFuturePanel() {
      const p = proc(); const id = st.sel;
      el.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => { st.form = st.form && st.form.node === id && st.form.action === b.dataset.act ? null : { node: id, action: b.dataset.act }; st.combine = new Set(); rerender(); const f = el.querySelector('[data-a6-form] input, [data-a6-form] select, [data-a6-form] button'); if (f && st.form) f.focus(); }));
      el.querySelectorAll('[data-idea-use]').forEach(b => b.addEventListener('click', () => { st.form = { node: id, action: b.dataset.ideaUse }; rerender(); const f = el.querySelector('[data-a6-form] input, [data-a6-form] select, [data-a6-form] button'); if (f) f.focus(); }));
      el.querySelectorAll('[data-idea-off]').forEach(b => b.addEventListener('click', () => { proc().recs[b.dataset.ideaOff] = { status: 'dismissed', note: '' }; changed(); rerender(); announce('Suggestion dismissed.'); }));
      const doBtn = el.querySelector('[data-do]');
      if (doBtn) doBtn.addEventListener('click', () => {
        const a = doBtn.dataset.do;
        if (a === 'keep') { const on = !(nodeIn('future', id).actions || []).includes('keep'); edit('future', f => E.setKeep(def, f, id, on), on ? 'Marked Keep.' : 'Keep removed.'); }
        if (a === 'eliminate') { const r = el.querySelector('[data-elim-reason]').value; st.form = null; st.sel = null; edit('future', f => E.eliminate(def, f, id, r), 'Step eliminated. Restore it from “Removed steps”.'); }
        if (a === 'automate') edit('future', f => E.automate(def, f, id, {}), 'Marked as an automation opportunity.');
        if (a === 'simplify') { const v = {}; el.querySelectorAll('[data-simp]').forEach(x => { v[x.dataset.simp] = x.value; }); edit('future', f => E.simplify(def, f, id, v, proc().current), 'Step simplified.'); }
        if (a === 'combine') {
          if (!st.combine.size) { announce('Choose at least one step to combine with.'); return; }
          const r = E.combine(def, clone(proc().future), [id, ...st.combine]);
          if (r.error) { announce(r.error); return; }
          st.combine = new Set(); st.form = null; edit('future', () => r.f, 'Steps combined.'); st.sel = r.id; rerender();
        }
      });
      el.querySelectorAll('[data-undo-act]').forEach(b => b.addEventListener('click', () => {
        const a = b.dataset.undoAct;
        edit('future', f => (a === 'delegate' ? E.delegate(def, f, id, null) : a === 'automate' ? E.automate(def, f, id, null) : E.simplify(def, f, id, null)), 'Removed.');
      }));
      const dw = el.querySelector('[data-del-who]');
      if (dw) dw.addEventListener('change', () => { if (dw.value === 'new') { addRolePrompt(id); return; } edit('future', f => E.delegate(def, f, id, dw.value ? whoFrom(dw.value) : null, proc().current), dw.value ? 'Delegated.' : 'Delegation removed.'); });
      const dn = el.querySelector('[data-a6-form] [data-who-name]'); if (dn) dn.addEventListener('input', () => { const n = nodeIn('future', id); n.who = { kind: 'person', name: dn.value }; changed({ wait: 600 }); });
      const ok = el.querySelector('[data-del-ok]'); if (ok) ok.addEventListener('change', () => { const n = nodeIn('future', id); if (n.change.delegate) { n.change.delegate.verified = ok.checked; changed(); } else announce('Choose who will do it first.'); });
      el.querySelectorAll('[data-auto]').forEach(x => x.addEventListener(x.tagName === 'SELECT' ? 'change' : 'input', () => { const n = nodeIn('future', id); const cur = (n.change && n.change.automate) || {}; edit2(() => E.automate(def, proc().future, id, Object.assign({}, cur, { [x.dataset.auto]: x.value || (x.dataset.auto === 'tech' ? null : '') })), x.tagName === 'SELECT'); }));
      el.querySelectorAll('[data-auto-stage]').forEach(x => x.addEventListener('change', () => { const n = nodeIn('future', id); edit2(() => E.automate(def, proc().future, id, Object.assign({}, n.change.automate || {}, { stage: x.value })), true); }));
      el.querySelectorAll('[data-comb]').forEach(x => x.addEventListener('change', () => { if (x.checked) st.combine.add(x.value); else st.combine.delete(x.value); }));
      const un = el.querySelector('[data-uncombine]'); if (un) un.addEventListener('click', () => { const n = nodeIn('future', id); const first = n.change.combine.from[0]; st.sel = first; edit('future', f => E.uncombine(def, f, id), 'Steps split again.'); });
      el.querySelectorAll('[data-restore]').forEach(b => b.addEventListener('click', () => edit('future', f => E.restore(def, f, b.dataset.restore), 'Step restored.')));
      el.querySelectorAll('[data-hint-off]').forEach(b => b.addEventListener('click', () => { proc().hints_off.push(b.dataset.hintOff); changed(); rerender(); announce('Suggestion dismissed.'); }));
      el.querySelectorAll('[data-hint-show]').forEach(b => b.addEventListener('click', () => { const ids = b.dataset.hintShow.split(',').filter(Boolean); st.hl = new Set(ids); if (ids.length === 1) st.sel = ids[0]; rerender(); }));
      // Small typed edits save without a full re-render (so typing isn't interrupted); choices re-render.
      function edit2(fn, full) { const before = clone(proc().future); proc().future = fn(); const h = st.hist[histKey('future')] = st.hist[histKey('future')] || { undo: [], redo: [] }; if (full) { h.undo.push(before); h.redo = []; } if (full) { st.a = E.normalize(def, st.a); changed(); rerender(); } else changed({ wait: 600 }); }
    }
    function renderFuture() {
      const p = proc();
      if (!p.future) p.future = E.initFuture(def, p);
      st.a = E.normalize(def, st.a);
      const P = proc();
      const hints = E.hints(def, st.a, related, P.id);
      const cmp = E.compare(def, st.a, related, P.id);
      const removed = P.future.nodes.filter(n => n.eliminated);
      const x = E.analysis(def, st.a, related, P.id);
      const ideaCount = {};
      for (const n of E.live(P.future)) { const k = (n.origin || [])[0]; const c = (x.ideas[k] || []).filter(i => !P.recs[i.key] || P.recs[i.key].status !== 'dismissed').length; if (c && !(n.actions || []).length) ideaCount[n.id] = c; }
      const ai = st.a.ai[P.id]; const sig = E.signature(def, st.a, related);
      const views = `<div class="bpm-seg bpm-fv" role="group" aria-label="Show"><button type="button" data-fv="future" aria-pressed="${st.futureView === 'future'}" data-k="fv-f">Future state (proposed)</button><button type="button" data-fv="current" aria-pressed="${st.futureView === 'current'}" data-k="fv-c">Current state</button><button type="button" data-fv="side" aria-pressed="${st.futureView === 'side'}" data-k="fv-s">Side by side</button></div>`;
      let main;
      if (st.futureView === 'future') main = editorHtml('future', { ideas: ideaCount });
      else if (st.futureView === 'current') main = `${toolbarLite()}${st.mode === 'list' ? listHtml('current', null, false) : mapHtml('current', { interactive: false, idp: `${pid}-cv` })}<p class="bpm-small bpm-muted">Your current state is kept exactly as you mapped it.</p>`;
      else main = `${toolbarLite()}<div class="bpm-side"><section><h3>Current state</h3>${listHtml('current', null, false)}</section><section><h3>Future state <span class="bpm-pill">Proposed</span></h3>${listHtml('future', null, false)}</section></div>`;
      const rows = cmp.rows.map(r => `<tr><th scope="row">${esc(r[0])}</th><td>${r[1] === null ? '<span class="bpm-muted">Not enough estimates</span>' : esc(r[1])}</td><td>${r[2] === null ? '<span class="bpm-muted">Not enough estimates</span>' : esc(r[2])}${r[3] ? ' <span class="bpm-muted bpm-small">(proposed)</span>' : ''}</td></tr>`).join('');
      frame('future', `${views}${main}
${removed.length ? `<section class="bpm-removed"><h3>Removed steps</h3><ul>${removed.map(n => `<li><span class="bpm-strike">${esc(n.name)}</span>${n.change.eliminate && n.change.eliminate.reason ? ` <span class="bpm-muted bpm-small">— ${esc(n.change.eliminate.reason)}</span>` : ''} <button type="button" class="bpm-link bpm-small" data-restore="${esc(n.id)}" data-k="rs-${esc(n.id)}">Restore</button></li>`).join('')}</ul></section>` : ''}
${hints.length ? `<section class="bpm-hints" aria-label="Suggestions while you design"><h3>${icon('star')} While you design</h3><ul>${hints.slice(0, st.allHints ? 99 : 6).map(h => `<li class="bpm-hint${h.level === 'warning' ? ' is-warn' : ''}"><p>${h.level === 'warning' ? '<strong>Check: </strong>' : ''}${esc(h.text)}</p><div class="bpm-row">${h.steps.length ? `<button type="button" class="bpm-link bpm-small" data-hint-show="${esc(h.steps.join(','))}" data-k="hs-${esc(h.key)}">Show</button>` : ''}<button type="button" class="bpm-link bpm-small" data-hint-off="${esc(h.key)}" data-k="ho-${esc(h.key)}">Dismiss</button></div></li>`).join('')}</ul>${hints.length > 6 ? `<button type="button" class="bpm-link bpm-small" data-all-hints data-k="allh">${st.allHints ? 'Show fewer' : `Show all ${hints.length}`}</button>` : ''}</section>` : ''}
<section class="bpm-compare"><h3>Current vs. future <span class="bpm-pill">Proposed</span></h3><div class="bpm-tablewrap"><table class="bpm-table"><thead><tr><th scope="col">Measure</th><th scope="col">Current</th><th scope="col">Future (proposed)</th></tr></thead><tbody>${rows}</tbody></table></div>
<ul class="bpm-counts">${def.actions.map(a => `<li class="bpm-act-tag bpm-act-${a.id}">${icon(a.id)}${esc(a.label)}: <strong>${cmp.counts[a.id]}</strong></li>`).join('')}</ul>
${cmp.narrative.map(t => `<p>${esc(t)}</p>`).join('')}${ai && ai.sig === sig && ai.comparison ? `<p>${esc(ai.comparison)}</p>` : ''}
${cmp.risks.length ? `<div class="bpm-risks"><h4>Before you rely on this design</h4><ul>${cmp.risks.map(r => `<li>${esc(r)}</li>`).join('')}</ul></div>` : ''}
<p class="bpm-small bpm-muted">This is a proposed design. Fewer steps isn’t automatically better; controls that protect customers, money, safety and quality belong in it.</p>
<div class="bpm-row"><button type="button" class="bpm-btn bpm-btn-sm bpm-btn-secondary" data-version data-k="ver">Save a version</button>${st.confirm === 'rebuild' ? `<span class="bpm-confirm-inline" role="group" aria-label="Start the design over?">Start over from your current map? Your design is saved as a version first. <button type="button" class="bpm-btn bpm-btn-sm bpm-btn-danger" data-rebuild-yes data-k="rb-y">Start over</button> <button type="button" class="bpm-link" data-rebuild-no data-k="rb-n">Cancel</button></span>` : '<button type="button" class="bpm-link bpm-small" data-rebuild data-k="rb">Start the design over from the current map</button>'}${P.versions.length ? `<details class="bpm-versions"><summary data-k="vers">Saved versions (${P.versions.length})</summary><ul>${P.versions.slice().reverse().map(v => `<li>${esc(v.label)} <span class="bpm-muted bpm-small">${esc(new Date(v.at).toLocaleString())}</span> <button type="button" class="bpm-link bpm-small" data-restore-ver="${esc(v.id)}" data-k="rv-${esc(v.id)}">Restore</button></li>`).join('')}</ul></details>` : ''}</div></section>`,
        `<button type="button" class="bpm-btn bpm-btn-secondary" data-go="analyze" data-k="back">Back</button><button type="button" class="bpm-btn bpm-btn-primary" data-next data-k="next">${esc(def.stages[3].cta)}</button>`, { wide: true });
      if (st.futureView === 'future') { wireEditor('future', ideaCount); wireFuturePanel(); }
      else wireLite('current');
      if (st.futureView !== 'future') { el.querySelectorAll('[data-restore]').forEach(b => b.addEventListener('click', () => edit('future', f => E.restore(def, f, b.dataset.restore), 'Step restored.'))); el.querySelectorAll('[data-hint-off]').forEach(b => b.addEventListener('click', () => { proc().hints_off.push(b.dataset.hintOff); changed(); rerender(); })); }
      const ah = el.querySelector('[data-all-hints]'); if (ah) ah.addEventListener('click', () => { st.allHints = !st.allHints; rerender(); });
      el.querySelectorAll('[data-fv]').forEach(b => b.addEventListener('click', () => { st.futureView = b.dataset.fv; st.zoom.fitted = false; st.sel = null; rerender(); }));
      el.querySelector('[data-version]').addEventListener('click', () => { E.addVersion(def, proc(), `Version ${proc().versions.length + 1}`); changed(); rerender(); announce('Version saved.'); });
      const rb = el.querySelector('[data-rebuild]'); if (rb) rb.addEventListener('click', () => { st.confirm = 'rebuild'; rerender(); const y = el.querySelector('[data-rebuild-yes]'); if (y) y.focus(); });
      const rbn = el.querySelector('[data-rebuild-no]'); if (rbn) rbn.addEventListener('click', () => { st.confirm = null; rerender(); });
      const rby = el.querySelector('[data-rebuild-yes]'); if (rby) rby.addEventListener('click', () => { E.addVersion(def, proc(), 'Before starting over'); proc().future = E.initFuture(def, proc()); st.confirm = null; st.sel = null; st.zoom.fitted = false; st.a = E.normalize(def, st.a); changed(); rerender(); announce('Design restarted from your current map. Your previous design is saved as a version.'); });
      el.querySelectorAll('[data-restore-ver]').forEach(b => b.addEventListener('click', () => { const v = proc().versions.find(y => y.id === b.dataset.restoreVer); E.addVersion(def, proc(), 'Before restoring'); proc().future = clone(v.future); st.a = E.normalize(def, st.a); changed(); rerender(); announce(`${v.label} restored. Your previous design was saved as a version.`); }));
      el.querySelector('[data-next]').addEventListener('click', () => {
        const pr = proc();
        if (!pr.future.nodes.some(n => (n.actions || []).length)) { showMissing([{ label: 'Choose at least one action on a step: Keep, Eliminate, Delegate, Automate, Simplify or Combine.' }]); return; }
        goStage('commit');
      });
      synthesize();
    }

    // ------------------------------------------------------------ 5. commit
    function renderCommit() {
      const p = proc();
      const opts2 = E.improvementOptions(def, st.a, related, p.id);
      const c = p.commit || {};
      const chosen = c.source || (c.improvement ? 'own' : '');
      const rs = roles();
      const lc = E.lifecycle(def, p);
      const planned = ['planned', 'in_progress', 'testing', 'implemented', 'review'].includes(lc);
      const sopV = st.sop === 'future' && p.future ? 'future' : 'current';
      const sop = E.sopSource(def, st.a, related, p.id, sopV);
      const fld = (label, key, ph, area) => `<label class="bpm-field"><span>${esc(label)}</span>${area ? `<textarea rows="2" maxlength="${def.limits.text}" data-c="${key}" placeholder="${esc(ph || '')}" data-k="c-${key}">${esc(c[key] || '')}</textarea>` : `<input type="text" maxlength="${key === 'owner' ? 80 : def.limits.text}" value="${esc(c[key] || '')}" placeholder="${esc(ph || '')}" data-c="${key}" data-k="c-${key}"${key === 'owner' ? ` list="${pid}-owners"` : ''}>`}</label>`;
      frame('commit', `<fieldset class="bpm-field bpm-commit-pick"><legend>Which improvement will you implement first?</legend>${opts2.length ? '<span class="bpm-help">From your future-state design.</span>' : ''}<div class="bpm-radios">${opts2.map(o => `<label class="bpm-radio"><input type="radio" name="${pid}-imp" value="${esc(o.id)}" data-imp${chosen === o.id ? ' checked' : ''} data-k="imp-${esc(o.id)}"><span><span class="bpm-act-tag bpm-act-${o.action}">${icon(o.action)}${esc(def.actions.find(a => a.id === o.action).label)}</span> ${esc(o.text)}</span></label>`).join('')}
<label class="bpm-radio"><input type="radio" name="${pid}-imp" value="own" data-imp${chosen === 'own' ? ' checked' : ''} data-k="imp-own"><span>Something else</span></label></div></fieldset>
${chosen ? `<section class="bpm-form">${fld('The improvement', 'improvement', '')}${AI ? AI.button('commit', { compact: true }) : ''}${fld('Why this one', 'reason', 'e.g. It’s the step that holds everything up', true)}${fld('Expected benefit', 'benefit', 'e.g. Clients start sooner, and I get two hours back a week', true)}
<datalist id="${pid}-owners"><option value="Me">${rs.map(r => `<option value="${esc(r.person ? `${r.title} (${r.person})` : r.title)}">`).join('')}</datalist>
${fld('Who will implement it?', 'owner', 'A person or role')}${fld('Resources needed', 'resources', 'Time, tools, training or budget', true)}${fld('Dependencies', 'dependencies', 'Anything that has to happen first', true)}
<label class="bpm-field"><span>Target completion date</span><input type="date" value="${esc(c.date || '')}" data-c="date" data-k="c-date"></label>
<fieldset class="bpm-field"><legend>How will you know it worked?</legend><div class="bpm-radios bpm-radios-2">${def.success_measures.map(m => `<label class="bpm-radio"><input type="radio" name="${pid}-measure" value="${m.id}" data-measure${c.measure === m.id ? ' checked' : ''} data-k="ms-${m.id}"><span>${esc(m.label)}</span></label>`).join('')}</div></fieldset>
${c.measure === 'other' ? fld('Your measure', 'measure_other', '') : ''}
<div class="bpm-two">${fld('Where it is today (optional)', 'baseline', 'e.g. 5 days to onboard')}${fld('Where you want it (optional)', 'target', 'e.g. 2 days')}</div>
<p class="bpm-small bpm-muted">Saved to your Business Profile for your Week Two Business Systems Plan and your Week Three scorecards.</p></section>` : ''}
${planned ? `<section class="bpm-status"><h3>Implementation</h3><label class="bpm-field"><span>Where is this improvement at?</span><select data-life data-k="life"><option value="">${esc(E.lifecycleLabel(def, 'planned'))}</option>${['in_progress', 'testing', 'implemented', 'review'].map(s => `<option value="${s}"${p.lifecycle === s ? ' selected' : ''}>${esc(E.lifecycleLabel(def, s))}</option>`).join('')}</select></label>
${['implemented', 'review'].includes(p.lifecycle) ? `<fieldset class="bpm-field"><legend>Did it work?</legend><div class="bpm-radios">${def.outcomes.map(o => `<label class="bpm-radio"><input type="radio" name="${pid}-out" value="${o.id}" data-out${p.outcome && p.outcome.result === o.id ? ' checked' : ''} data-k="out-${o.id}"><span>${esc(o.label)}</span></label>`).join('')}</div></fieldset><label class="bpm-field"><span>What happened?</span><textarea rows="2" maxlength="${def.limits.text}" data-out-notes data-k="out-n">${esc((p.outcome && p.outcome.notes) || '')}</textarea></label>` : ''}</section>` : ''}
<details class="bpm-sop"><summary data-k="sop">Preview: SOP outline for Day 11</summary><p class="bpm-small bpm-muted">${esc(def.sop_note)}</p><div class="bpm-seg" role="group" aria-label="SOP from"><button type="button" data-sop="current" aria-pressed="${sopV === 'current'}" data-k="sop-c">As it runs today</button><button type="button" data-sop="future" aria-pressed="${sopV === 'future'}"${p.future ? '' : ' disabled'} data-k="sop-f">Proposed future state</button></div>
${sop ? `<p><strong>${esc(sop.label)}</strong></p><dl class="bpm-facts bpm-facts-sop"><div><dt>Trigger</dt><dd>${esc(sop.trigger || '—')}</dd></div><div><dt>Outcome</dt><dd>${esc(sop.outcome || '—')}</dd></div><div><dt>Owner</dt><dd>${esc(sop.owner || '—')}</dd></div><div><dt>Roles</dt><dd>${esc(sop.roles.join(', ') || '—')}</dd></div><div><dt>Technology</dt><dd>${esc(sop.technology.join(', ') || '—')}</dd></div></dl><ol>${sop.steps.map(s => `<li><strong>${esc(s.name)}</strong>${s.responsible ? ` — ${esc(s.responsible)}` : ''}${s.paths.length ? `<br><span class="bpm-small">${s.paths.map(x => `${esc(x.label || 'Then')}: ${esc(x.to)}`).join(' · ')}</span>` : ''}${s.completion ? `<br><span class="bpm-small bpm-muted">Done when: ${esc(s.completion)}</span>` : ''}</li>`).join('')}</ol>` : ''}</details>
<p class="bpm-error" data-error role="alert" hidden></p>`,
        `<button type="button" class="bpm-btn bpm-btn-secondary" data-go="future" data-k="back">Back</button><button type="button" class="bpm-btn bpm-btn-primary" data-finish data-k="finish">${esc(def.stages[4].cta)}</button>`);
      const P = () => proc();
      el.querySelectorAll('[data-imp]').forEach(r => r.addEventListener('change', () => {
        const o = opts2.find(y => y.id === r.value);
        const pr = P(); const prev = pr.commit || {};
        pr.commit = Object.assign({}, prev, { source: o ? o.id : 'own', improvement: o ? o.text.replace(/[“”]/g, '"') : (prev.source && prev.source !== 'own' ? '' : prev.improvement || '') });
        if (o && !prev.owner && o.action === 'delegate') { const n = pr.future.nodes.find(y => `c:${y.id}:delegate` === o.id); if (n) pr.commit.owner = whoOf(n) || ''; }
        changed(); rerender(); const f = el.querySelector('[data-c="improvement"]'); if (f && !o) f.focus();
      }));
      el.querySelectorAll('[data-c]').forEach(x => x.addEventListener(x.type === 'date' ? 'change' : 'input', () => { const pr = P(); pr.commit = Object.assign({}, pr.commit || {}, { [x.dataset.c]: x.value }); changed({ wait: 600 }); }));
      el.querySelectorAll('[data-measure]').forEach(x => x.addEventListener('change', () => { const pr = P(); pr.commit = Object.assign({}, pr.commit || {}, { measure: x.value }); changed(); rerender(); }));
      const life = el.querySelector('[data-life]'); if (life) life.addEventListener('change', () => { P().lifecycle = life.value || null; changed(); rerender(); announce(`Status: ${E.lifecycleLabel(def, E.lifecycle(def, P()))}.`); });
      el.querySelectorAll('[data-out]').forEach(x => x.addEventListener('change', () => { P().outcome = Object.assign({}, P().outcome || {}, { result: x.value, at: new Date().toISOString() }); changed(); }));
      const on = el.querySelector('[data-out-notes]'); if (on) on.addEventListener('input', () => { P().outcome = Object.assign({ at: new Date().toISOString() }, P().outcome || {}, { notes: on.value }); changed({ wait: 600 }); });
      el.querySelectorAll('[data-sop]').forEach(b => b.addEventListener('click', () => { st.sop = b.dataset.sop; rerender(); }));
      el.querySelector('[data-finish]').addEventListener('click', finish);
    }
    async function finish() {
      const btn = el.querySelector('[data-finish]'); const err = el.querySelector('[data-error]');
      st.a = E.normalize(def, st.a);
      const p = proc();
      const v = E.validateSubmit(def, { processes: [p], active: p.id });
      if (!v.complete) { showMissing(v.missing); return; }
      btn.disabled = true; btn.textContent = 'Saving…'; err.hidden = true;
      try {
        st.a.submitted_pid = p.id;
        await settle();
        await opts.adapter.submit(clone(E.normalize(def, st.a)));
        st.submitted = true; st.view = 'done'; st.a.view = 'library'; render(); focusTitle();
      } catch (e) {
        if (isReadOnlyError(e)) { st.readOnly = true; st.submitted = true; st.view = 'done'; render(); return; }
        btn.disabled = false; btn.textContent = def.stages[4].cta; err.hidden = false; err.textContent = (e && e.message) || 'That didn’t save. Try again.';
      }
    }

    // ------------------------------------------------------------ completion
    function renderDone() {
      cleanups.forEach(f => f()); cleanups = [];
      st.a = E.normalize(def, st.a);
      const p = proc();
      const cmp = p && p.future ? E.compare(def, st.a, related, p.id) : null;
      const c = p && p.commit;
      const stat = (n, l) => `<div class="bpm-tile"><p class="bpm-tile-n">${n}</p><p class="bpm-tile-l">${esc(l)}</p></div>`;
      const m = c && c.measure ? def.success_measures.find(x => x.id === c.measure) : null;
      el.innerHTML = `<section class="bpm-done${reduced() ? '' : ' is-revealing'}"><div class="bpm-done-mark" aria-hidden="true"><svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="24"/><path d="M15 27l7 7 15-16"/></svg></div>
<h2 class="bpm-title" tabindex="-1">${esc(def.completion.title)}</h2>${def.completion.body.map(b => `<p class="bpm-lead">${esc(b)}</p>`).join('')}
${cmp ? `<div class="bpm-tiles">${stat(cmp.current.steps, 'steps mapped today')}${stat(`${cmp.current.owner} → ${cmp.future.owner}`, 'steps that need you (proposed)')}${stat(`${cmp.current.handoffs} → ${cmp.future.handoffs}`, 'handoffs (proposed)')}${stat(Object.values(cmp.counts).reduce((s, n) => s + n, 0), 'design changes chosen')}</div>` : ''}
${c ? `<div class="bpm-done-act"><p class="bpm-kicker">Your Day 10 Small doable action</p><p class="bpm-done-imp">${esc(c.improvement)}</p><p class="bpm-small">${[c.owner ? `Responsible: ${esc(c.owner)}` : '', c.date ? `Target: ${esc(c.date)}` : '', m ? `Measure: ${esc(m.id === 'other' ? c.measure_other : m.label)}` : '', c.baseline || c.target ? `${esc(c.baseline || '?')} → ${esc(c.target || '?')}` : ''].filter(Boolean).join(' · ')}</p></div>` : ''}
<div class="bpm-row bpm-done-btns"><button type="button" class="bpm-btn bpm-btn-secondary" data-view-proc data-k="vp">View this process</button><button type="button" class="bpm-btn bpm-btn-secondary" data-library data-k="lib">All my processes</button><button type="button" class="bpm-btn bpm-btn-secondary" data-another data-k="another">Map another process</button>${exitHref ? `<a class="bpm-btn bpm-btn-secondary" href="${esc(exitHref)}">Return to Today’s Lesson</a>` : ''}</div>
${connected ? '<p class="bpm-small bpm-muted">Saved to your Business Profile. Day 11’s SOP Builder can start from this map.</p>' : ''}
${opts.next ? nextHtml(opts.next) : ''}<p class="bpm-save" data-save role="status" aria-live="polite"></p></section>${sr}`;
      el.querySelector('[data-view-proc]').addEventListener('click', () => goStage('commit'));
      el.querySelector('[data-library]').addEventListener('click', toLibrary);
      el.querySelector('[data-another]').addEventListener('click', () => { const np = E.newProcess(def, related, null); st.a.processes.push(np); st.a.active = np.id; st.view = 'process'; changed(); render(); focusTitle(); });
      wireComplete();
      setSave(st.readOnly ? 'readonly' : 'idle');
    }
    function nextHtml(nx) {
      const c = nx.complete; if (!c) return '';
      const done = `<p class="bpm-done-ok" role="status"><span aria-hidden="true">✓</span> ${esc(c.done_text || 'Done.')}</p>`;
      return `<section class="bpm-next"><p>When you’re ready, finish the rest of today’s lesson, then mark the day complete.</p><div class="bpm-row"><span data-complete-box>${c.completed ? done : `<button type="button" class="bpm-btn bpm-btn-primary" data-complete>${esc(c.label)}</button>`}</span></div><p class="bpm-error" data-complete-error role="alert" hidden></p></section>`;
    }
    function wireComplete() {
      const c = opts.next && opts.next.complete; const btn = el.querySelector('[data-complete]');
      if (!c || !btn) return;
      const err = el.querySelector('[data-complete-error]');
      btn.addEventListener('click', async () => {
        btn.disabled = true; btn.textContent = 'Saving…'; err.hidden = true;
        try { await settle(); await c.run(); c.completed = true; el.querySelector('[data-complete-box]').innerHTML = `<p class="bpm-done-ok" role="status"><span aria-hidden="true">✓</span> ${esc(c.done_text || 'Done.')}</p>`; }
        catch (e) { btn.disabled = false; btn.textContent = c.label; err.hidden = false; err.textContent = isReadOnlyError(e) ? 'Preview: days aren’t marked complete here.' : `${(e && e.message) || 'That didn’t save.'} Try again.`; }
      });
    }

    function render() {
      if (destroyed) return;
      st.a = E.normalize(def, st.a);
      if (st.view === 'done') return renderDone();
      const p = proc();
      if (st.view !== 'process' || !p) return renderLibrary();
      ({ define: renderDefine, current: renderCurrent, analyze: renderAnalyze, future: renderFuture, commit: renderCommit }[p.stage] || renderDefine)();
    }
    (async () => {
      try {
        const s = await opts.adapter.load();
        if (destroyed) return;
        st.a = E.normalize(def, s && s.answers ? s.answers : {});
        st.submitted = !!(s && s.submitted_at);
        st.view = st.a.view === 'process' && proc() ? 'process' : 'library';
        render();
      } catch (e) {
        if (isReadOnlyError(e)) { st.readOnly = true; render(); return; }
        el.innerHTML = `<div class="bpm-error" role="alert"><p>${esc((e && e.message) || 'This tool couldn’t load.')}</p></div>`;
      }
    })();
    function destroy() { destroyed = true; detachAi(); clearTimeout(save.timer); clearTimeout(save.debounce); cleanups.forEach(f => f()); }
    return { destroy, getAnswers: () => clone(st.a), flush: settle };
  }

  // Admin: a member's processes, read-only.
  function mountReadOnly(el, { definition: def, response, related, engine: eng } = {}) {
    const E = eng || engine();
    const resp = response || {};
    const a = E.normalize(def, resp.answers || {});
    const status = { not_started: 'Not started', in_progress: 'In progress', completed: 'Completed' }[resp.status] || resp.status || '';
    el.classList.add('bpm', 'bpm-readonly');
    el.innerHTML = `<p>${esc(def.title)} · version ${esc(resp.tool_version || def.version)} · <strong>${esc(status)}</strong></p>
${a.processes.length ? `<ul>${a.processes.map(p => { const s = E.summary(def, a, related || null, p); const c = p.commit; return `<li><strong>${esc(s.name)}</strong> <span class="bpm-muted">(${esc(s.function || 'no function')} · ${esc(s.status_label)} · ${plural(s.steps, 'step')} · ${s.opportunities} opportunities)</span>${c && c.improvement ? `<br>Improvement: ${esc(c.improvement)}${c.owner ? ` — ${esc(c.owner)}` : ''}${c.date ? `, by ${esc(c.date)}` : ''}` : ''}</li>`; }).join('')}</ul>` : '<p class="bpm-muted">No processes yet.</p>'}`;
  }

  T.tools[ID] = { id: ID, schema_version: 1, mount, mountReadOnly, layout, svgMap };
})(typeof self !== 'undefined' ? self : this);
