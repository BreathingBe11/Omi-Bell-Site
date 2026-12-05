/* Omi Toolkit · Business Process Mapper engine (schema version 1).
   Pure functions, browser + server. A member keeps a library of processes. Each process: Define → Map the Current
   State (a workflow graph with branches, parallel paths and rework loops) → Analyze (metrics, validation, rule-based
   findings grounded in Lean, BPM, Theory of Constraints, ECRS, continuous improvement and customer value, cross-checked
   with the Business Profile) → Design the Future State (a copy of the current state changed only by the member, using
   Keep · Eliminate · Delegate · Automate · Simplify · Combine) → Commit to one improvement. Suggestions are stored apart
   from the member's changes and never applied on their own. No savings, time or revenue is estimated for the member. */
(function (root, factory) {
  const E = factory();
  if (typeof module === 'object' && module.exports) module.exports = E;
  else { root.OmiToolkit = root.OmiToolkit || {}; root.OmiToolkit.engines = root.OmiToolkit.engines || {}; root.OmiToolkit.engines[E.TOOL_ID] = E; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TOOL_ID = 'business-process-mapper';
  const SCHEMA_VERSION = 1;
  const STAGES = ['define', 'current', 'analyze', 'future', 'commit'];
  const PID = /^pr_[a-z0-9]{4,12}$/;
  const NID = /^[a-z]_[a-z0-9]{4,12}$/;
  const RID = /^[a-z0-9_]{1,40}$/;
  const ISO = /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/;
  const DATE = /^\d{4}-\d{2}-\d{2}$/;
  const arr = x => (Array.isArray(x) ? x : []);
  const obj = x => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
  const str = (x, n) => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, n || 300) : '');
  const num = (x, max) => { const n = typeof x === 'string' && x.trim() !== '' ? Number(x) : x; return typeof n === 'number' && isFinite(n) && n >= 0 ? Math.min(n, max || 1e7) : null; };
  const uniq = xs => [...new Set(xs)];
  const plural = (n, w, p) => `${n} ${n === 1 ? w : p || `${w}s`}`;
  const listJoin = xs => (xs.length < 3 ? xs.join(' and ') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
  const quote = s => `“${s}”`;
  function hash(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(36); }
  function newId(p) { return `${p}_${Math.random().toString(36).slice(2, 10).padEnd(6, '0')}`; }
  const clone = o => JSON.parse(JSON.stringify(o));
  const WORK = ['action', 'decision', 'approval', 'handoff', 'automation', 'quality', 'waiting'];
  const HUMAN = ['action', 'decision', 'approval', 'handoff', 'quality'];

  // ------------------------------------------------------------ Business Profile context
  const profileOf = related => (related && related.profile && related.profile.shareable ? related.profile : null);
  function roles(def, answers, related) {
    const P = profileOf(related);
    const fromP = P ? arr(P.shareable.roles).filter(r => r && !r.archived).map(r => ({ id: r.id, title: r.title, person: r.owner_name && r.owner_name !== 'Me' ? r.owner_name : null,
      owner: r.arrangement === 'owner', functions: arr(r.functions).map(f => f.id || f), source: 'profile' })) : [];
    const added = arr(obj(answers).added_roles).map(r => ({ id: r.id, title: r.title, person: null, owner: false, functions: [], source: 'added' }));
    return [...fromP, ...added.filter(r => !fromP.some(p => p.id === r.id))];
  }
  function techs(def, answers, related) {
    const P = profileOf(related);
    const t = P && P.shareable.technology ? arr(P.shareable.technology.technologies).map(x => ({ id: x.id, name: x.name, source: 'profile', categories: arr(x.categories).map(c => c.name) })) : [];
    return [...t, ...arr(obj(answers).added_techs).map(x => ({ id: x.id, name: x.name, source: 'added', categories: [] }))];
  }
  function functions(def, related) {
    const P = profileOf(related);
    const f = P && P.shareable.business_structure ? arr(P.shareable.business_structure.functions).filter(x => x && (!x.current || x.current.owner !== 'not_applicable')) : [];
    return f.length ? { source: 'profile', list: f.map(x => ({ id: x.id, name: x.name, owner: x.current ? x.current.owner : null })) }
      : { source: 'fallback', list: FALLBACK_FUNCTIONS };
  }
  const FALLBACK_FUNCTIONS = [['leadership', 'Leadership & Strategy'], ['sales', 'Sales'], ['marketing', 'Marketing'], ['delivery', 'Client or Product Delivery'], ['finance', 'Finance'],
    ['operations', 'Operations'], ['customer_experience', 'Customer Experience'], ['people', 'People & Human Resources'], ['technology', 'Technology'], ['administration', 'Administration'], ['legal', 'Legal & Compliance']]
    .map(([id, name]) => ({ id, name, owner: null }));
  function standards(related) {
    const P = profileOf(related);
    return P && P.shareable.working_standards ? arr(P.shareable.working_standards.standards).map(s => ({ id: s.id, name: s.name, text: s.standard, category: s.category, roles: arr(s.roles), success: s.success || null })) : [];
  }
  function decisions(related) {
    const P = profileOf(related);
    return P && P.shareable.decision_rights ? arr(P.shareable.decision_rights.decisions).map(d => ({ id: d.id, name: d.name, role_id: d.role_id, level: d.level, approver: d.approver || null,
      threshold: d.threshold_amount == null ? null : d.threshold_amount, function_id: d.function_id || null })) : [];
  }
  function day8(related) {
    const P = profileOf(related);
    const s = P && P.shareable.operational_systems;
    const pv = P && P.private && P.private.operational_systems_analysis;
    return s ? { systems: arr(s.systems), priority: s.priority_system || null, heavy: pv ? arr(pv.owner_dependent).map(h => h.id) : [] } : null;
  }
  function day9(related) {
    const P = profileOf(related);
    const t = P && P.shareable.technology;
    const pv = P && P.private && P.private.technology_analysis;
    if (!t) return null;
    const overlap = pv ? arr(pv.insights).find(i => i.id === 'overlap') : null;
    return { connections: arr(t.connections), overlapText: overlap ? `${overlap.headline} ${overlap.reveals}` : '' };
  }
  function day1(related) {
    const P = profileOf(related);
    const a = P && P.private && P.private.operations_audit;
    return a && a.gaps ? arr(a.gaps) : [];
  }
  function suggestedProcesses(def, related) {
    const d8 = day8(related);
    const fl = functions(def, related);
    return def.templates.map(t => {
      const sys = d8 ? d8.systems.filter(s => t.systems.includes(s.id)) : [];
      const why = [];
      if (d8 && d8.priority && t.systems.includes(d8.priority.id)) why.push('Your Day 8 priority system');
      if (sys.some(s => d8.heavy.includes(s.id))) why.push('Depends on you in your Systems Audit');
      if (sys.some(s => s.status === 'informal')) why.push('Informal in your Systems Audit');
      if (sys.some(s => s.status === 'missing')) why.push('Missing in your Systems Audit');
      const f = fl.list.find(x => x.id === t.function);
      if (f && f.owner === 'me' && fl.source === 'profile') why.push(`${f.name} is yours on your Function Map`);
      const score = (why.includes('Your Day 8 priority system') ? 10 : 0) + why.length * 2;
      return { id: t.id, name: t.name, function: t.function, why, score };
    }).sort((a, b) => b.score - a.score);
  }

  // ------------------------------------------------------------ normalize
  function normWho(w, rs) {
    const x = obj(w);
    const kind = ['me', 'role', 'person', 'system'].includes(x.kind) ? x.kind : null;
    if (!kind) return {};
    if (kind === 'role') return RID.test(x.role_id || '') ? { kind, role_id: x.role_id } : {};
    if (kind === 'person') return { kind, name: typeof x.name === 'string' ? x.name.replace(/\s+/g, ' ').slice(0, 60) : '' };
    return { kind };
  }
  function normNode(def, n, future) {
    const x = obj(n);
    if (!NID.test(x.id || '')) return null;
    const type = def.node_types.some(t => t.id === x.type) ? x.type : 'action';
    const L = def.limits;
    const out = { id: x.id, type, name: str(x.name, L.name) || def.node_types.find(t => t.id === type).label, desc: str(x.desc, L.text), who: normWho(x.who),
      techs: uniq(arr(x.techs).filter(t => typeof t === 'string' && RID.test(t))).slice(0, 8), inputs: str(x.inputs, L.text), outputs: str(x.outputs, L.text),
      criteria: str(x.criteria, L.text), standards: uniq(arr(x.standards).filter(t => typeof t === 'string' && RID.test(t))).slice(0, 6),
      decision_id: typeof x.decision_id === 'string' && RID.test(x.decision_id) ? x.decision_id : null,
      active: num(x.active, 100000), wait: num(x.wait, 1000000), challenges: str(x.challenges, L.text),
      x: typeof x.x === 'number' && isFinite(x.x) ? Math.round(x.x) : null, y: typeof x.y === 'number' && isFinite(x.y) ? Math.round(x.y) : null };
    if (future) {
      const c = obj(x.change);
      out.origin = uniq(arr(x.origin).filter(i => typeof i === 'string' && NID.test(i))).slice(0, 12);
      out.actions = uniq(arr(x.actions).filter(a => def.actions.some(d => d.id === a)));
      out.change = {};
      if (c.eliminate) out.change.eliminate = { reason: str(obj(c.eliminate).reason, L.text) };
      if (c.delegate) out.change.delegate = { from: normWho(obj(c.delegate).from), verified: !!obj(c.delegate).verified };
      if (c.automate) { const a = obj(c.automate); out.change.automate = { tech: typeof a.tech === 'string' && RID.test(a.tech) ? a.tech : null, trigger: str(a.trigger, L.text), does: str(a.does, L.text), oversight: str(a.oversight, L.text), stage: def.automation_stages.some(s => s.id === a.stage) ? a.stage : 'opportunity' }; }
      if (c.simplify) { const s = obj(c.simplify); out.change.simplify = { note: str(s.note, L.text), before: str(s.before, L.name) }; }
      if (c.combine) out.change.combine = { from: uniq(arr(obj(c.combine).from).filter(i => typeof i === 'string' && NID.test(i))).slice(0, 12) };
      out.eliminated = !!x.eliminated;
      out.combined_into = typeof x.combined_into === 'string' && NID.test(x.combined_into) ? x.combined_into : null;
      out.removed_edges = arr(x.removed_edges).map(normEdgeRaw).filter(Boolean).slice(0, 20);
    }
    return out;
  }
  function normEdgeRaw(e) {
    const x = obj(e);
    if (!/^e_[a-z0-9]{4,12}$/.test(x.id || '') || !NID.test(x.from || '') || !NID.test(x.to || '') || x.from === x.to) return null;
    const out = { id: x.id, from: x.from, to: x.to, label: str(x.label, 40) };
    if (typeof x.bypass_of === 'string' && NID.test(x.bypass_of)) out.bypass_of = x.bypass_of;
    return out;
  }
  function normGraph(def, g, future) {
    const x = obj(g);
    const nodes = []; const seen = new Set();
    for (const n of arr(x.nodes)) { const m = normNode(def, n, future); if (m && !seen.has(m.id) && nodes.length < def.limits.nodes + (future ? 20 : 0)) { seen.add(m.id); nodes.push(m); } }
    const edges = []; const ek = new Set();
    for (const e of arr(x.edges)) {
      const m = normEdgeRaw(e);
      if (!m || !seen.has(m.from) || !seen.has(m.to)) continue;
      const k = `${m.from}>${m.to}`;
      if (ek.has(k) || edges.length >= def.limits.edges) continue;
      ek.add(k); edges.push(m);
    }
    return { nodes, edges };
  }
  function normProcess(def, p) {
    const x = obj(p);
    if (!PID.test(x.id || '')) return null;
    const L = def.limits;
    const d = obj(x.define);
    const b = obj(d.baseline);
    const c = x.commit ? obj(x.commit) : null;
    const out = {
      id: x.id, created_at: ISO.test(x.created_at || '') ? x.created_at : null, updated_at: ISO.test(x.updated_at || '') ? x.updated_at : null,
      stage: STAGES.includes(x.stage) ? x.stage : 'define', visited: { analyze: !!obj(x.visited).analyze, future: !!obj(x.visited).future },
      lifecycle: ['in_progress', 'testing', 'implemented', 'review'].includes(x.lifecycle) ? x.lifecycle : null,
      define: { name: str(d.name, L.name), template: def.templates.some(t => t.id === d.template) ? d.template : null, function_id: typeof d.function_id === 'string' && RID.test(d.function_id) ? d.function_id : null,
        owner: normWho(d.owner), description: str(d.description, L.text), trigger: str(d.trigger, L.text), outcome: str(d.outcome, L.text),
        frequency: def.frequencies.some(f => f.id === d.frequency) ? d.frequency : null, customer: def.customers.some(f => f.id === d.customer) ? d.customer : null, customer_who: str(d.customer_who, 80),
        objectives: uniq(arr(d.objectives).filter(o => def.objectives.some(x2 => x2.id === o))),
        baseline: { minutes: num(b.minutes, 100000), cost: num(b.cost), per_month: num(b.per_month, 100000), wait_hours: num(b.wait_hours, 100000), challenges: str(b.challenges, L.text) } },
      current: normGraph(def, x.current, false),
      future: x.future ? normGraph(def, x.future, true) : null,
      recs: {}, hints_off: uniq(arr(x.hints_off).filter(k => typeof k === 'string' && k.length < 120)).slice(0, L.recs),
      commit: null, outcome: null, versions: [],
    };
    for (const [k, v] of Object.entries(obj(x.recs)).slice(0, L.recs)) {
      const s = obj(v);
      if (k.length < 120 && ['accepted', 'dismissed', 'modified'].includes(s.status)) out.recs[k] = { status: s.status, note: str(s.note, L.text) };
    }
    if (c) out.commit = { source: typeof c.source === 'string' && c.source.length < 120 ? c.source : null, improvement: str(c.improvement, L.text), reason: str(c.reason, L.text), benefit: str(c.benefit, L.text),
      owner: str(c.owner, 80), resources: str(c.resources, L.text), dependencies: str(c.dependencies, L.text), date: DATE.test(c.date || '') ? c.date : null,
      measure: def.success_measures.some(m => m.id === c.measure) ? c.measure : null, measure_other: str(c.measure_other, 120), baseline: str(c.baseline, 80), target: str(c.target, 80) };
    if (x.outcome) { const o = obj(x.outcome); out.outcome = { result: def.outcomes.some(r => r.id === o.result) ? o.result : null, notes: str(o.notes, L.text), at: ISO.test(o.at || '') ? o.at : null }; }
    out.versions = arr(x.versions).map(v => { const y = obj(v); return ISO.test(y.at || '') ? { id: /^v_[a-z0-9]{4,12}$/.test(y.id || '') ? y.id : newId('v'), at: y.at, label: str(y.label, 80) || 'Saved version',
      current: normGraph(def, y.current, false), future: y.future ? normGraph(def, y.future, true) : null } : null; }).filter(Boolean).slice(-L.versions);
    return out;
  }
  function normalize(def, answers) {
    const a = obj(answers);
    const ps = []; const seen = new Set();
    for (const p of arr(a.processes)) { const m = normProcess(def, p); if (m && !seen.has(m.id) && ps.length < def.limits.processes) { seen.add(m.id); ps.push(m); } }
    const ai = {};
    for (const [k, v] of Object.entries(obj(a.ai))) { const y = obj(v); if (seen.has(k) && typeof y.sig === 'string') ai[k] = { sig: y.sig.slice(0, 40), analysis: str(y.analysis, 1500), comparison: str(y.comparison, 1500) }; }
    return {
      view: a.view === 'process' && seen.has(a.active) ? 'process' : 'library', active: seen.has(a.active) ? a.active : null,
      processes: ps,
      added_roles: arr(a.added_roles).map(r => { const y = obj(r); return /^x_[a-z0-9]{4,12}$/.test(y.id || '') && str(y.title, 60) ? { id: y.id, title: str(y.title, 60) } : null; }).filter(Boolean).slice(0, 20),
      added_techs: arr(a.added_techs).map(r => { const y = obj(r); return /^x_[a-z0-9]{4,12}$/.test(y.id || '') && str(y.name, 60) ? { id: y.id, name: str(y.name, 60) } : null; }).filter(Boolean).slice(0, 30),
      ai, submitted_pid: seen.has(a.submitted_pid) ? a.submitted_pid : null,
    };
  }
  function newProcess(def, related, templateId) {
    const t = def.templates.find(x => x.id === templateId);
    const now = new Date().toISOString();
    const p = { id: newId('pr'), created_at: now, updated_at: now, stage: 'define', visited: {}, define: { name: t ? t.name : '', template: t ? t.id : null, function_id: null, owner: {}, objectives: [], baseline: {} },
      current: { nodes: [], edges: [] }, future: null, recs: {}, hints_off: [], versions: [] };
    if (t) {
      const fl = functions(def, related);
      p.define.function_id = fl.list.some(f => f.id === t.function) ? t.function : null;
      p.define.trigger = t.trigger; p.define.outcome = t.outcome; p.define.customer = t.customer;
    }
    return p;
  }
  // Typical steps for a suggested process, as a straight path (decisions get two labelled branches).
  function starterGraph(def, templateId) {
    const t = def.templates.find(x => x.id === templateId);
    if (!t) return { nodes: [{ id: newId('s'), type: 'start', name: 'Start' }, { id: newId('s'), type: 'end', name: 'Done' }], edges: [] };
    const nodes = t.steps.map(([type, name]) => ({ id: newId('s'), type, name }));
    const edges = [];
    const link = (a, b, label) => edges.push({ id: newId('e'), from: a.id, to: b.id, label: label || '' });
    const extra = [];
    for (let i = 0; i < nodes.length - 1; i++) {
      const n = nodes[i];
      if (n.type === 'decision') {
        // Yes continues; No ends the process here (the member can redraw it, e.g. as a loop back).
        const stop = { id: newId('s'), type: 'end', name: t.no_end || 'Stop here' };
        extra.push(stop);
        link(n, nodes[i + 1], 'Yes'); link(n, stop, 'No');
      } else link(n, nodes[i + 1]);
    }
    nodes.push(...extra);
    return { nodes, edges };
  }
  // Answer the simple form: one graph with a start and end.
  function ensureEnds(g) {
    if (!g.nodes.length) { const s = { id: newId('s'), type: 'start', name: 'Start' }; const e = { id: newId('s'), type: 'end', name: 'Done' }; g.nodes.push(s, e); g.edges.push({ id: newId('e'), from: s.id, to: e.id, label: '' }); }
    return g;
  }

  // ------------------------------------------------------------ graph helpers
  const live = g => g.nodes.filter(n => !n.eliminated && !n.combined_into);
  const outs = (g, id) => g.edges.filter(e => e.from === id);
  const ins = (g, id) => g.edges.filter(e => e.to === id);
  const nodeOf = (g, id) => g.nodes.find(n => n.id === id);
  function reach(g, starts, dir) {
    const seen = new Set(starts); const q = [...starts];
    while (q.length) { const id = q.shift(); for (const e of g.edges) { const nx = dir === 'back' ? (e.to === id ? e.from : null) : (e.from === id ? e.to : null); if (nx && !seen.has(nx)) { seen.add(nx); q.push(nx); } } }
    return seen;
  }
  // Back edges (rework loops) by depth-first search from the starts.
  function backEdges(g) {
    const L = live(g); const state = new Map(); const back = new Set();
    const visit = id => { state.set(id, 1); for (const e of outs(g, id)) { const s = state.get(e.to); if (s === 1) back.add(e.id); else if (!s) visit(e.to); } state.set(id, 2); };
    L.filter(n => n.type === 'start').forEach(n => { if (!state.get(n.id)) visit(n.id); });
    L.forEach(n => { if (!state.get(n.id)) visit(n.id); });
    return back;
  }
  // Longest-path level for each node (ignoring rework loops), so the layout reads left to right.
  function levels(g) {
    const back = backEdges(g); const L = live(g);
    const fwd = g.edges.filter(e => !back.has(e.id));
    const lvl = new Map(L.map(n => [n.id, 0]));
    for (let k = 0; k < L.length; k++) { let changed = false; for (const e of fwd) { const v = (lvl.get(e.from) || 0) + 1; if (lvl.has(e.to) && v > lvl.get(e.to)) { lvl.set(e.to, v); changed = true; } } if (!changed) break; }
    return { lvl, back };
  }
  // Steps in reading order (level, then the order they were added).
  function ordered(g) {
    const { lvl } = levels(g);
    const idx = new Map(g.nodes.map((n, i) => [n.id, i]));
    return live(g).slice().sort((a, b) => (lvl.get(a.id) - lvl.get(b.id)) || (idx.get(a.id) - idx.get(b.id)));
  }
  function validate(def, g) {
    const L = live(g); const issues = [];
    const name = n => quote(n.name);
    const starts = L.filter(n => n.type === 'start'); const ends = L.filter(n => n.type === 'end');
    if (!starts.length) issues.push({ id: 'no_start', level: 'error', text: 'Add a Start step: what triggers this process?' });
    if (!ends.length) issues.push({ id: 'no_end', level: 'error', text: 'Add an End step: what does “done” look like?' });
    const fromStart = reach(g, starts.map(n => n.id));
    const toEnd = reach(g, ends.map(n => n.id), 'back');
    for (const n of L) {
      const o = outs(g, n.id).length; const i = ins(g, n.id).length;
      if (n.type !== 'start' && n.type !== 'end' && !o && !i) { issues.push({ id: `alone:${n.id}`, level: 'error', step: n.id, text: `${name(n)} isn’t connected to anything.` }); continue; }
      if (starts.length && !fromStart.has(n.id)) issues.push({ id: `unreached:${n.id}`, level: 'error', step: n.id, text: `Nothing leads to ${name(n)}.` });
      else if (ends.length && !toEnd.has(n.id) && n.type !== 'end') issues.push({ id: `deadend:${n.id}`, level: 'error', step: n.id, text: `${name(n)} doesn’t lead to an End.` });
      if (n.type === 'decision' && o < 2) issues.push({ id: `branches:${n.id}`, level: 'error', step: n.id, text: `Decision ${name(n)} needs at least two paths (for example Yes and No).` });
      if (n.type === 'decision' && o >= 2 && outs(g, n.id).some(e => !e.label)) issues.push({ id: `labels:${n.id}`, level: 'warning', step: n.id, text: `Label each path out of ${name(n)} so it’s clear when each one happens.` });
      if (n.type === 'end' && o) issues.push({ id: `endout:${n.id}`, level: 'warning', step: n.id, text: `${name(n)} is an End but continues to another step.` });
    }
    const work = L.filter(n => WORK.includes(n.type));
    if (!work.length) issues.push({ id: 'no_work', level: 'error', text: 'Add at least one step between Start and End.' });
    return { valid: !issues.some(i => i.level === 'error'), issues };
  }

  // ------------------------------------------------------------ editing (pure: each returns a new graph)
  function addStep(g0, { after, type = 'action', name } = {}) {
    const g = clone(g0);
    const n = { id: newId('s'), type, name: name || '', who: {}, techs: [], standards: [] };
    g.nodes.push(n);
    if (after && nodeOf(g, after)) {
      const o = outs(g, after);
      if (o.length === 1 && nodeOf(g, after).type !== 'decision') { const e = o[0]; g.edges.push({ id: newId('e'), from: n.id, to: e.to, label: '' }); e.to = n.id; }
      else g.edges.push({ id: newId('e'), from: after, to: n.id, label: nodeOf(g, after).type === 'decision' ? `Option ${o.length + 1}` : '' });
    }
    return { g, id: n.id };
  }
  // Remove a step and join what came before it to what came after, so the path isn't broken.
  function removeStep(g0, id) {
    const g = clone(g0);
    const i = ins(g, id); const o = outs(g, id);
    g.edges = g.edges.filter(e => e.from !== id && e.to !== id);
    for (const a of i) for (const b of o) if (a.from !== b.to && !g.edges.some(e => e.from === a.from && e.to === b.to)) g.edges.push({ id: newId('e'), from: a.from, to: b.to, label: a.label });
    g.nodes = g.nodes.filter(n => n.id !== id);
    return g;
  }
  function duplicateStep(g0, id) {
    const src = nodeOf(g0, id);
    if (!src || src.type === 'start') return { g: g0, id: null };
    const { g, id: nid } = addStep(g0, { after: id, type: src.type });
    Object.assign(nodeOf(g, nid), clone(Object.assign({}, src, { id: nid, name: `${src.name} (copy)`, x: null, y: null })));
    return { g, id: nid };
  }
  // A second path that runs alongside this step (same step before, same step after).
  function addParallel(g0, id) {
    const g = clone(g0);
    const n = { id: newId('s'), type: 'action', name: '', who: {}, techs: [], standards: [] };
    g.nodes.push(n);
    for (const e of ins(g0, id)) g.edges.push({ id: newId('e'), from: e.from, to: n.id, label: '' });
    for (const e of outs(g0, id)) g.edges.push({ id: newId('e'), from: n.id, to: e.to, label: '' });
    return { g, id: n.id };
  }
  function connect(g0, from, to, label) {
    if (!from || !to || from === to || g0.edges.some(e => e.from === from && e.to === to)) return g0;
    const g = clone(g0);
    g.edges.push({ id: newId('e'), from, to, label: label || '' });
    return g;
  }
  function updateEdge(g0, edgeId, patch) {
    const g = clone(g0);
    const e = g.edges.find(x => x.id === edgeId);
    if (!e) return g0;
    if (patch.to && patch.to !== e.from && !g.edges.some(x => x.from === e.from && x.to === patch.to && x.id !== edgeId)) e.to = patch.to;
    if (typeof patch.label === 'string') e.label = patch.label.slice(0, 40);
    return g;
  }
  function removeEdge(g0, edgeId) { const g = clone(g0); g.edges = g.edges.filter(e => e.id !== edgeId); return g; }
  // Move a step one place earlier or later on a simple stretch of the path (one way in, one way out).
  function moveStep(g0, id, dir) {
    const g = clone(g0);
    const n = nodeOf(g, id);
    if (!n || n.type === 'start' || n.type === 'end') return null;
    const a = dir < 0 ? (ins(g, id).length === 1 ? nodeOf(g, ins(g, id)[0].from) : null) : n;
    const b = dir < 0 ? n : (outs(g, id).length === 1 ? nodeOf(g, outs(g, id)[0].to) : null);
    if (!a || !b || a.type === 'start' || b.type === 'end' || a.type === 'decision' || b.type === 'decision') return null;
    if (ins(g, a.id).length !== 1 || outs(g, a.id).length !== 1 || ins(g, b.id).length !== 1 || outs(g, b.id).length !== 1) return null;
    const pIn = ins(g, a.id)[0]; const mid = outs(g, a.id)[0]; const bOut = outs(g, b.id)[0];
    if (mid.to !== b.id) return null;
    pIn.to = b.id; mid.from = b.id; mid.to = a.id; bOut.from = a.id;
    const ax = a.x; const ay = a.y; a.x = b.x; a.y = b.y; b.x = ax; b.y = ay;
    return g;
  }

  // ------------------------------------------------------------ who and what
  function whoKey(n) { const w = n.who || {}; return n.type === 'automation' || w.kind === 'system' ? 'system' : w.kind === 'me' ? 'me' : w.kind === 'role' ? `r:${w.role_id}` : w.kind === 'person' ? `p:${w.name.toLowerCase()}` : null; }
  function isOwner(def, answers, related, n) {
    const w = n.who || {};
    if (w.kind === 'me') return true;
    if (w.kind === 'role') { const r = roles(def, answers, related).find(x => x.id === w.role_id); return !!(r && r.owner); }
    return false;
  }
  function whoText(def, answers, related, w) {
    const x = w || {};
    if (x.kind === 'me') return 'You';
    if (x.kind === 'system') return 'Technology';
    if (x.kind === 'person') return x.name;
    if (x.kind === 'role') { const r = roles(def, answers, related).find(y => y.id === x.role_id); return r ? `${r.title}${r.person ? ` (${r.person})` : ''}` : 'A role'; }
    return null;
  }
  const techName = (def, answers, related, id) => (techs(def, answers, related).find(t => t.id === id) || {}).name || null;
  const isAutomated = n => n.type === 'automation' || !!(n.change && n.change.automate);
  const words = (def, key, n) => { const t = `${n.name} ${n.desc}`.toLowerCase(); return def[key].some(w => new RegExp(`\\b${w.replace(/[-]/g, '[- ]?')}`, 'i').test(t)); };
  const isControl = (def, n) => n.type === 'approval' || n.type === 'quality' || words(def, 'control_words', n);

  // ------------------------------------------------------------ metrics
  function metrics(def, answers, related, g) {
    const L = live(g);
    const work = L.filter(n => WORK.includes(n.type));
    const assignable = work.filter(n => n.type !== 'waiting' && !isAutomated(n));
    const owner = assignable.filter(n => isOwner(def, answers, related, n));
    const unassigned = assignable.filter(n => !n.who || !n.who.kind);
    const automated = work.filter(isAutomated);
    const manual = work.filter(n => HUMAN.includes(n.type) && !isAutomated(n));
    // A handoff: work passes from one person or role to another along a connection.
    const byId = new Map(L.map(n => [n.id, n]));
    // Count a handoff when the next person-assigned step (passing through waits and unassigned steps) belongs to someone else.
    let handoffs = 0;
    const nextOwners = id => { const out = new Set(); const seen = new Set([id]); const q = outs(g, id).map(e => e.to);
      while (q.length) { const x = q.shift(); if (seen.has(x)) continue; seen.add(x); const n = byId.get(x); if (!n || !WORK.includes(n.type)) continue; const k = whoKey(n); if (k && k !== 'system') out.add(k); else q.push(...outs(g, x).map(e => e.to)); }
      return out; };
    for (const a of L.filter(n => WORK.includes(n.type))) { const ka = whoKey(a); if (!ka || ka === 'system') continue; for (const kb of nextOwners(a.id)) if (kb !== ka) handoffs++; }
    const techIds = uniq(work.flatMap(n => n.techs.concat(n.change && n.change.automate && n.change.automate.tech ? [n.change.automate.tech] : [])));
    const known = k => work.filter(n => n[k] !== null && n[k] !== undefined);
    const sum = k => known(k).reduce((s, n) => s + n[k], 0);
    // Elapsed time along the longest path, only when every step on it has a known time.
    const { lvl, back } = levels(g);
    const fwd = g.edges.filter(e => !back.has(e.id));
    const best = new Map(); let complete = true;
    const order = L.slice().sort((a, b) => lvl.get(a.id) - lvl.get(b.id));
    for (const n of order) {
      const own = WORK.includes(n.type) ? (n.active === null && n.wait === null ? null : (n.active || 0) + (n.wait || 0)) : 0;
      const prev = fwd.filter(e => e.to === n.id).map(e => best.get(e.from)).filter(v => v !== undefined);
      const before = prev.length ? Math.max(...prev.map(v => (v === null ? -1 : v))) : 0;
      best.set(n.id, own === null || before === -1 ? null : before + own);
    }
    const endsT = L.filter(n => n.type === 'end').map(n => best.get(n.id));
    if (!endsT.length || endsT.some(v => v === null || v === undefined)) complete = false;
    return {
      steps: work.length, owner: owner.length, owner_ids: owner.map(n => n.id), assignable: assignable.length,
      owner_pct: assignable.length ? Math.round((owner.length / assignable.length) * 100) : 0,
      manual: manual.length, automated: automated.length, automated_ids: automated.map(n => n.id),
      approvals: work.filter(n => n.type === 'approval').length, decisions: work.filter(n => n.type === 'decision').length,
      handoffs, unassigned: unassigned.length, unassigned_ids: unassigned.map(n => n.id), techs: techIds.length, tech_ids: techIds,
      waiting: work.filter(n => n.type === 'waiting').length, loops: back.size,
      active_known: known('active').length, active_total: sum('active'), wait_known: known('wait').length, wait_total: sum('wait'),
      elapsed: complete ? Math.max(...endsT) : null,
    };
  }
  const mins = m => (m === null || m === undefined ? '—' : m < 60 ? `${Math.round(m)} min` : m < 1440 ? `${Math.round((m / 60) * 10) / 10} h` : `${Math.round((m / 1440) * 10) / 10} days`);
  // "within one business day", "24 hours", "2 days", "48 hours" → minutes (a business day counts as 24 hours here).
  function standardWindow(text) {
    const t = String(text || '').toLowerCase().replace(/one/g, '1').replace(/two/g, '2').replace(/three/g, '3').replace(/same[- ]day/g, '1 day');
    const m = t.match(/(\d+(\.\d+)?)\s*(business\s+)?(hours?|hrs?|days?|minutes?|mins?)/);
    if (!m) return null;
    const v = Number(m[1]); const u = m[4];
    return /^h/.test(u) ? v * 60 : /^d/.test(u) ? v * 1440 : v;
  }

  // ------------------------------------------------------------ analysis
  // Every finding separates what the map shows (observed) from what it could mean (inferred), and offers a change the
  // member decides on. Priority = impact and leverage, less effort and risk. Nothing is scored as a grade.
  function analysis(def, answers, related, pid) {
    const a = normalize(def, answers);
    const p = a.processes.find(x => x.id === pid) || a.processes[0];
    if (!p) return null;
    const g = p.current;
    const m = metrics(def, a, related, g);
    const v = validate(def, g);
    const L = live(g).filter(n => WORK.includes(n.type));
    const nm = n => quote(n.name);
    const who = n => whoText(def, a, related, n.who);
    const rs = roles(def, a, related);
    const D = decisions(related); const S = standards(related); const d8 = day8(related); const d9 = day9(related); const d1 = day1(related);
    const fn = functions(def, related).list.find(f => f.id === p.define.function_id);
    const external = p.define.customer === 'external';
    const obj2 = p.define.objectives;
    const F = [];
    const add = f => F.push(Object.assign({ evidence: [], steps: [], actions: [], effort: 'moderate', impact: 'medium', risk: 'low', considerations: '' }, f));
    const ownerSteps = L.filter(n => m.owner_ids.includes(n.id));
    const routine = ownerSteps.filter(n => !['decision', 'approval'].includes(n.type));

    // Leadership dependency
    if (ownerSteps.length >= 2 || (ownerSteps.length && m.owner_pct >= 50)) {
      const sys = d8 && p.define.template ? d8.systems.filter(s => def.templates.find(t => t.id === p.define.template).systems.includes(s.id) && d8.heavy.includes(s.id)) : [];
      add({ id: 'owner_dependency', category: 'Business owner dependency', group: 'leadership', principle: 'toc', impact: ownerSteps.length >= 3 ? 'high' : 'medium',
        observed: `You personally perform ${plural(ownerSteps.length, 'step')} in this process (${m.owner_pct}% of the steps that have someone responsible)${routine.length ? `, including ${plural(routine.length, 'routine activity', 'routine activities')}: ${listJoin(routine.slice(0, 3).map(nm))}` : ''}.`,
        meaning: `How often this process can run may be limited by your availability, even when demand grows.${sys.length ? ` Your Systems Audit already flagged ${listJoin(sys.map(s => s.name))} as depending on you, and this map shows where.` : ''}`,
        why: external ? 'Delays here reach your customers and can slow delivery, and when you get paid.' : 'Work waits for you, and your time goes to tasks others could carry.',
        change: routine.length ? `Delegate ${routine.length === 1 ? nm(routine[0]) : 'routine steps such as ' + listJoin(routine.slice(0, 2).map(nm))} to a trained team member, and keep the decisions that truly need you.` : 'Review which of these decisions could be made by a role within limits you set.',
        benefit: 'Less dependence on your time, more consistent turnaround, more capacity to serve more customers.',
        considerations: 'Write down what “done well” looks like first, confirm the role’s decision authority, and check in on the first few runs before stepping back.',
        steps: ownerSteps.map(n => n.id), actions: routine.length ? ['delegate'] : ['delegate', 'simplify'], effort: 'moderate',
        evidence: [{ source: 'Your map', text: `${ownerSteps.length} of ${m.assignable} assigned steps are yours.` }].concat(sys.length ? [{ source: 'Day 8 Systems Audit', text: `${listJoin(sys.map(s => s.name))} depends on you.` }] : []) });
    }
    // Ownership clarity
    if (m.unassigned || !p.define.owner.kind) {
      const un = L.filter(n => m.unassigned_ids.includes(n.id));
      add({ id: 'ownership', category: 'Ownership clarity', group: 'quality', principle: 'bpm', impact: un.length >= 2 || !p.define.owner.kind ? 'medium' : 'low', effort: 'quick',
        observed: `${un.length ? `${plural(un.length, 'step')} ${un.length === 1 ? 'has' : 'have'} no one responsible: ${listJoin(un.slice(0, 3).map(nm))}.` : ''}${!p.define.owner.kind ? `${un.length ? ' ' : ''}The process has no overall owner yet.` : ''}`.trim(),
        meaning: 'Unowned work tends to wait, get done twice, or land back on you by default.',
        why: 'Clear ownership is what lets a process run without you checking on it.',
        change: 'Name one responsible role or person for each step, and one owner for the whole process.', benefit: 'Fewer dropped handoffs and fewer “who’s doing this?” questions.',
        considerations: 'If the right role doesn’t exist yet, note it as a future role rather than assigning it to yourself by default.', steps: un.map(n => n.id), actions: ['delegate'] });
    }
    // Bottleneck (theory of constraints)
    const scored = L.filter(n => n.type !== 'automation').map(n => {
      let s = 0; const why = [];
      if (n.wait) { s += n.wait / 60; why.push(`${mins(n.wait)} of waiting`); }
      if (n.active) { s += n.active / 120; }
      if (m.owner_ids.includes(n.id)) { s += 2; why.push('it waits on you'); }
      if (n.type === 'approval') { s += 2; why.push('it’s an approval'); }
      if (ins(g, n.id).length > 1) { s += 1.5; why.push('several paths meet here'); }
      if (n.challenges) { s += 1; why.push('you noted a challenge'); }
      if (n.type === 'waiting') s += 1.5;
      return { n, s, why };
    }).sort((x, y) => y.s - x.s);
    if (scored.length && scored[0].s >= 3 && scored[0].why.length) {
      const b = scored[0];
      add({ id: 'bottleneck', category: 'Bottlenecks and constraints', group: 'efficiency', principle: 'toc', impact: 'high',
        observed: `${nm(b.n)} stands out: ${listJoin(b.why)}.`,
        meaning: `It may be the step that sets the pace for the whole process. Speeding up other steps may not help much while this one holds work up.`,
        why: external ? 'The slowest step sets how fast customers get their outcome.' : 'The slowest step sets how much this process can handle.',
        change: b.n.type === 'waiting' ? `Find out what the wait at ${nm(b.n)} depends on and whether it can start earlier or run alongside other work.` : `Focus your first improvement on ${nm(b.n)}: ${m.owner_ids.includes(b.n.id) ? 'delegate it or set a time for it' : b.n.type === 'approval' ? 'review whether every case needs approval' : 'simplify it or remove what it waits on'}.`,
        benefit: 'Work flows through faster without adding effort everywhere else.', considerations: 'Confirm it’s really the constraint by timing a few runs before changing it.',
        steps: [b.n.id], actions: b.n.type === 'waiting' ? ['simplify', 'eliminate'] : m.owner_ids.includes(b.n.id) ? ['delegate', 'simplify'] : ['simplify'],
        evidence: [{ source: 'Your map', text: b.why.join('; ') }] });
    }
    // Approvals and decision authority (Day 5)
    const approvals = L.filter(n => n.type === 'approval');
    if (approvals.length >= 2 || approvals.some(n => m.owner_ids.includes(n.id))) {
      const mine = approvals.filter(n => m.owner_ids.includes(n.id));
      add({ id: 'approvals', category: 'Excessive approvals', group: 'efficiency', principle: 'lean', impact: approvals.length >= 3 ? 'high' : 'medium',
        observed: `${plural(approvals.length, 'approval')} ${approvals.length === 1 ? 'is' : 'are'} in this process${mine.length ? `; ${mine.length === approvals.length ? (mine.length === 1 ? 'it’s' : 'all are') : `${mine.length}`} yours` : ''}.`,
        meaning: 'Each approval adds waiting. Some protect the business; others may be habits from when the business was smaller.',
        why: 'Approvals that don’t change outcomes slow customers down and keep decisions with you.',
        change: 'Keep approvals that protect money, legal or safety. For the rest, consider a limit (for example, approve only above an amount) or a written standard the role follows.',
        benefit: 'Faster flow for routine cases while you still see the ones that matter.', considerations: 'Set the limit in your Decision Rights so it’s clear and consistent.',
        steps: approvals.map(n => n.id), actions: ['keep', 'simplify', 'delegate'] });
    }
    for (const n of L.filter(x => x.type === 'approval' || x.type === 'decision')) {
      const d = n.decision_id ? D.find(x => x.id === n.decision_id) : null;
      if (!d || !n.who.kind) continue;
      const stepRole = n.who.kind === 'role' ? n.who.role_id : n.who.kind === 'me' ? 'owner' : null;
      const ownerRoleIds = rs.filter(r => r.owner).map(r => r.id);
      const isOwn = id => id === 'owner' || ownerRoleIds.includes(id);
      const authorized = d.level === 'approval' ? [d.approver] : [d.role_id];
      const ok = stepRole && authorized.some(x => x === stepRole || (isOwn(x) && isOwn(stepRole)));
      if (!ok) {
        const holder = authorized.map(x => (isOwn(x) ? 'you' : (rs.find(r => r.id === x) || {}).title || 'another role')).join(', ');
        add({ id: `authority:${n.id}`, category: 'Decision-making authority', group: 'quality', principle: 'bpm', impact: 'medium', effort: 'quick',
          observed: `${nm(n)} is done by ${who(n)}, but your Decision Rights give ${quote(d.name)} ${d.level === 'approval' ? 'final approval' : 'the decision'} to ${holder}.`,
          meaning: isOwn(stepRole) ? 'You may still be making a decision you already delegated, which keeps it waiting on you.' : 'The person doing this step may not have the authority to complete it, so work could stall or be decided inconsistently.',
          why: 'When the map and the decision rights disagree, people don’t know who decides.', change: isOwn(stepRole) ? `Let ${holder} make this decision as your Decision Rights say, or update the Decision Rights if that’s changed.` : 'Either give this step to the role with the authority, or update your Decision Rights (Day 5) on purpose.',
          benefit: 'Decisions happen where you intended them to.', considerations: 'This tool won’t change your Decision Rights for you.', steps: [n.id], actions: ['delegate'],
          evidence: [{ source: 'Day 5 Decision Rights', text: `${d.name}: ${d.level}` }, { source: 'Your map', text: `${n.name}: ${who(n)}` }] });
      }
    }
    // Handoffs (Lean: transport / motion of information)
    if (m.handoffs >= 3) {
      add({ id: 'handoffs', category: 'Unnecessary handoffs', group: 'efficiency', principle: 'lean', impact: m.handoffs >= 5 ? 'high' : 'medium',
        observed: `Work changes hands ${plural(m.handoffs, 'time')} in this process.`,
        meaning: 'Each handoff is a chance for waiting, missing information or something being redone.',
        why: 'Fewer handoffs usually means faster, more reliable outcomes for the person receiving them.',
        change: 'Look for neighbouring steps one role could do together, and agree what information travels with each handoff.', benefit: 'Less waiting and fewer dropped details.',
        considerations: 'Don’t merge work onto one person if it removes a needed check or overloads them.', actions: ['combine', 'simplify'],
        steps: g.edges.filter(e => { const x = nodeOf(g, e.from); const y = nodeOf(g, e.to); return x && y && whoKey(x) && whoKey(y) && whoKey(x) !== whoKey(y); }).flatMap(e => [e.from, e.to]) });
    }
    // Technology fragmentation and duplicate entry (Day 9)
    if (m.techs >= 4 || (d9 && d9.overlapText && m.tech_ids.filter(id => { const n2 = techName(def, a, related, id); return n2 && d9.overlapText.includes(n2); }).length >= 2)) {
      const names = m.tech_ids.map(id => techName(def, a, related, id)).filter(Boolean);
      const over = d9 && d9.overlapText ? names.filter(n2 => d9.overlapText.includes(n2)) : [];
      add({ id: 'tech_fragmentation', category: 'Technology fragmentation', group: 'efficiency', principle: 'bpm', impact: 'medium',
        observed: `This process uses ${plural(names.length, 'tool')}: ${listJoin(names)}.${over.length >= 2 ? ` Your Tech Model Canvas flagged ${listJoin(over)} as covering similar ground.` : ''}`,
        meaning: 'Information may be re-entered or checked in several places, and nobody sees the whole picture in one spot.',
        why: 'More tools per process means more logins, more copying and more ways for data to disagree.',
        change: over.length >= 2 ? `Investigate whether one of ${listJoin(over)} could do the job for this process, or connect them.` : 'Investigate whether fewer tools could cover this process, or whether the ones you use can be connected.',
        benefit: 'Less copying between tools and one place to look.', considerations: 'Check what your current plans actually support before switching or connecting anything.', actions: ['combine', 'automate'],
        steps: L.filter(n => n.techs.length).map(n => n.id), evidence: over.length >= 2 ? [{ source: 'Day 9 Tech Model Canvas', text: 'Overlapping tools' }] : [] });
    }
    const dup = L.filter(n => words(def, 'duplicate_words', n));
    const manualLinks = d9 ? d9.connections.filter(c => c.type === 'manual' || c.type === 'partial') : [];
    const linkHits = [];
    for (const e of g.edges) {
      const x = nodeOf(g, e.from); const y = nodeOf(g, e.to);
      if (!x || !y) continue;
      for (const c of manualLinks) if (x.techs.includes(c.from) && y.techs.includes(c.to)) linkHits.push({ e, c, x, y });
    }
    if (dup.length || linkHits.length) {
      add({ id: 'duplicate_entry', category: 'Duplicate work and data entry', group: 'efficiency', principle: 'lean', impact: 'medium',
        observed: [dup.length ? `${listJoin(dup.slice(0, 3).map(nm))} ${dup.length === 1 ? 'looks' : 'look'} like re-entering or re-checking work.` : '', linkHits.length ? `Your Tech Model Canvas shows ${listJoin(uniq(linkHits.map(h => `${h.c.from_name} → ${h.c.to_name}`)))} moved by hand, and this process uses that handoff.` : ''].filter(Boolean).join(' '),
        meaning: 'The same information may be handled more than once, which costs time and invites errors.',
        why: 'Duplicate entry is effort that doesn’t add value for the customer.', change: linkHits.length ? 'Investigate connecting those tools, or combine the steps so information is entered once.' : 'Combine these steps or remove the repeat, so information is entered once.',
        benefit: 'Less rework and fewer mismatches.', considerations: 'Keep any check that catches real errors until the new way is proven.', actions: ['combine', 'eliminate', 'automate'],
        steps: uniq([...dup.map(n => n.id), ...linkHits.flatMap(h => [h.x.id, h.y.id])]), evidence: linkHits.length ? [{ source: 'Day 9 Tech Model Canvas', text: 'Manual connection' }] : [] });
    }
    // Rework loops and waiting (Lean)
    if (m.loops) {
      add({ id: 'rework', category: 'Quality and consistency', group: 'quality', principle: 'lean', impact: 'medium',
        observed: `This process loops back ${plural(m.loops, 'time')} (work goes back to an earlier step).`,
        meaning: 'Rework usually means something wasn’t clear or complete the first time.',
        why: 'Every loop delays the outcome and repeats effort.', change: 'Find what causes the loop and fix it upstream: clearer inputs, a checklist, or a standard at the step before.',
        benefit: 'Fewer repeats and more predictable delivery.', considerations: 'Keep the check that catches the problem until the cause is fixed.', actions: ['simplify', 'keep'],
        steps: g.edges.filter(e => levels(g).back.has(e.id)).flatMap(e => [e.from, e.to]) });
    }
    const waits = L.filter(n => n.type === 'waiting' || (n.wait && n.wait >= 240));
    if (waits.length) {
      const std = S.find(s => s.category === 'customer_experience' && standardWindow(s.text)) || S.find(s => standardWindow(s.text));
      const win = std ? standardWindow(std.text) : null;
      const waitTotal = waits.reduce((s, n) => s + (n.wait || 0), 0);
      const conflict = external && win && waitTotal > win;
      add({ id: 'waiting', category: conflict ? 'Customer experience' : 'Bottlenecks and constraints', group: conflict || external ? 'customer' : 'efficiency', principle: conflict ? 'customer' : 'lean', impact: conflict ? 'high' : 'medium',
        observed: `${plural(waits.length, 'step')} ${waits.length === 1 ? 'involves' : 'involve'} waiting${waitTotal ? ` (about ${mins(waitTotal)} where you estimated it)` : ''}: ${listJoin(waits.slice(0, 3).map(nm))}.${conflict ? ` Your standard ${quote(std.name)} says: ${std.text}` : ''}`,
        meaning: conflict ? 'As mapped, this process may not be able to meet your own standard consistently.' : 'Waiting time often makes up most of how long a process takes, even when the work itself is quick.',
        why: external ? 'Customers feel waiting more than anything else in a process.' : 'Waiting holds up whatever depends on this process.',
        change: 'For each wait, ask what it depends on. Set a reminder or time limit, start it earlier, or run it alongside other work.',
        benefit: 'Shorter time to outcome without working harder.', considerations: conflict ? 'Either change the process or revisit the standard on purpose; don’t let them quietly disagree.' : 'Some waits are outside your control; focus on the ones that aren’t.',
        steps: waits.map(n => n.id), actions: ['simplify', 'automate'], evidence: conflict ? [{ source: 'Day 6 Standards', text: std.text }] : [] });
    }
    // Quality and customer value
    const hasCheck = L.some(n => n.type === 'quality' || n.type === 'approval');
    const relevant = S.filter(s => (fn && s.category === fn.id) || (external && s.category === 'customer_experience'));
    const used = new Set(L.flatMap(n => n.standards));
    if (external && !hasCheck) {
      add({ id: 'no_check', category: 'Quality and consistency', group: 'quality', principle: 'customer', impact: 'medium', effort: 'quick',
        observed: 'Nothing in this process checks the outcome before it reaches the customer.',
        meaning: 'Quality may depend on who does the work that day.', why: 'Consistent quality is what customers come back for.',
        change: `Add a short quality check before the End${relevant.length ? `, using your standard ${quote(relevant[0].name)}` : ''}.`, benefit: 'More consistent results and fewer fixes after delivery.',
        considerations: 'Keep it light: a checklist the person doing the work can use, not a new approval.', actions: ['keep', 'simplify'], steps: [] });
    }
    if (relevant.length && !relevant.some(s => used.has(s.id))) {
      add({ id: 'standards_unlinked', category: 'Quality and consistency', group: 'quality', principle: 'bpm', impact: 'low', effort: 'quick',
        observed: `Your standard ${quote(relevant[0].name)} applies here, but no step is linked to it.`,
        meaning: 'The standard may not be part of how the work is actually done.', why: 'Standards only help when they show up at the step where they apply.',
        change: 'Link the standard to the step it applies to, and add its completion criteria.', benefit: 'The person doing the step knows what “good” looks like.', considerations: '', actions: ['simplify'], steps: [],
        evidence: [{ source: 'Day 6 Standards', text: relevant[0].text }] });
    }
    // Automation and delegation readiness (only after simplifying)
    const autoReady = L.filter(n => HUMAN.includes(n.type) && n.type !== 'decision' && !isControl(def, n) && words(def, 'automate_words', n) && !isAutomated(n));
    if (autoReady.length) {
      const broken = autoReady.filter(n => n.challenges);
      add({ id: 'automation_ready', category: 'Automation readiness', group: 'efficiency', principle: 'ecrs', impact: autoReady.length >= 2 ? 'medium' : 'low',
        observed: `${listJoin(autoReady.slice(0, 3).map(nm))} ${autoReady.length === 1 ? 'looks' : 'look'} predictable and repeatable.`,
        meaning: `${autoReady.length === 1 ? 'It' : 'They'} may not need a person every time.${broken.length ? ` You noted challenges with ${listJoin(broken.map(nm))}, so simplify ${broken.length === 1 ? 'it' : 'them'} first: automating a broken step makes the problem faster.` : ''}`,
        why: 'Routine work done by people takes time away from work only people can do.', change: 'Investigate automating these with tools you already use, keeping a person to review exceptions.',
        benefit: 'More consistent, timely routine steps and more time for customers.', considerations: 'Treat it as an opportunity until you’ve checked that your tools can do it, then test before relying on it.',
        steps: autoReady.map(n => n.id), actions: broken.length ? ['simplify', 'automate'] : ['automate'] });
    }
    // Revenue and capacity
    if ((obj2.includes('revenue') || obj2.includes('capacity')) && ownerSteps.length) {
      const per = def.frequencies.find(f => f.id === p.define.frequency);
      const ownerMins = ownerSteps.every(n => n.active !== null) ? ownerSteps.reduce((s, n) => s + n.active, 0) : null;
      add({ id: 'capacity', category: 'Revenue-generating capacity', group: 'revenue', principle: 'toc', impact: 'high',
        observed: `You chose ${listJoin(obj2.filter(o => o === 'revenue' || o === 'capacity').map(o => def.objectives.find(x => x.id === o).label.toLowerCase()))} as a goal, and ${plural(ownerSteps.length, 'step')} still need${ownerSteps.length === 1 ? 's' : ''} you.${ownerMins !== null && per && per.per_month ? ` By your own estimates that’s about ${mins(ownerMins)} of your time each run, ${per.label.toLowerCase()}.` : ''}`,
        meaning: 'This process may grow only as fast as your calendar allows.', why: 'Capacity that depends on one person caps how many customers you can serve.',
        change: 'Start with the step that needs you most often and design it so someone else can run it.', benefit: 'Room to serve more customers without adding hours.',
        considerations: 'Revenue impact depends on demand and pricing; this tool doesn’t estimate it.', steps: ownerSteps.map(n => n.id), actions: ['delegate', 'automate'] });
    }
    // Resilience: one person does most of it
    const keyCount = {};
    L.forEach(n => { const k = whoKey(n); if (k && k !== 'system') keyCount[k] = (keyCount[k] || 0) + 1; });
    const top = Object.entries(keyCount).sort((x, y) => y[1] - x[1])[0];
    if (top && L.length >= 4 && top[1] / L.filter(n => whoKey(n) && whoKey(n) !== 'system').length >= 0.75 && top[0] !== 'me') {
      const n0 = L.find(n => whoKey(n) === top[0]);
      add({ id: 'resilience', category: 'Operational resilience', group: 'quality', principle: 'bpm', impact: 'medium',
        observed: `${who(n0)} does ${top[1]} of the ${L.filter(n => whoKey(n) && whoKey(n) !== 'system').length} assigned steps.`, meaning: 'If they’re away, this process may stop.',
        why: 'A process that one person carries is fragile.', change: 'Document the steps and cross-train a backup.', benefit: 'The process keeps running when someone is out.',
        considerations: 'Day 11’s SOP Builder can start from this map.', steps: L.filter(n => whoKey(n) === top[0]).map(n => n.id), actions: ['simplify', 'delegate'] });
    }
    // Complexity
    if (m.steps > 15 || m.decisions >= 4) {
      add({ id: 'complexity', category: 'Process complexity', group: 'efficiency', principle: 'ecrs', impact: 'medium',
        observed: `This process has ${plural(m.steps, 'step')} and ${plural(m.decisions, 'decision')}.`, meaning: 'It may be hard to follow consistently or to hand over.',
        why: 'Complex processes are harder to train, delegate and improve.', change: 'Look for steps to combine or remove, and decisions that a simple rule could settle.',
        benefit: 'Easier to run and to teach.', considerations: 'Simpler isn’t always better: keep the steps that protect quality and customers.', steps: [], actions: ['eliminate', 'combine', 'simplify'] });
    }
    // Day 1 gaps that touch processes
    const sopGap = d1.find(x => /sop|procedure|process|document/i.test(x.label));
    if (sopGap) {
      add({ id: 'documentation', category: 'Quality and consistency', group: 'quality', principle: 'ci', impact: 'low', effort: 'quick',
        observed: `Your Operations Audit flagged ${quote(sopGap.label)} as a gap.`, meaning: 'This process may live in people’s heads rather than in writing.',
        why: 'Written processes are what make delegation and consistency possible.', change: 'Once you’ve designed the future state, turn it into an SOP on Day 11.', benefit: 'A process others can follow.',
        considerations: '', steps: [], actions: ['simplify'], evidence: [{ source: 'Day 1 Operations Audit', text: sopGap.label }] });
    }
    // Prioritize: impact first, then lower effort and risk; findings about the constraint come first among equals.
    const I = { high: 3, medium: 2, low: 1 }; const Ef = { quick: 0, moderate: 1, major: 2 }; const R = { low: 0, medium: 0.5, high: 1 };
    F.forEach(f => { f.priority = I[f.impact] * 2 - Ef[f.effort] * 0.7 - R[f.risk] + (f.principle === 'toc' ? 0.4 : 0); f.key = `f:${f.id}`; });
    F.sort((x, y) => y.priority - x.priority);
    return { process: p, metrics: m, validation: v, findings: F, ideas: stepIdeas(def, a, related, p, g), narrative: narrative(def, a, related, p, m, F) };
  }
  function narrative(def, a, related, p, m, F) {
    if (!m.steps) return 'Map a few steps to see what your process suggests.';
    const parts = [`${quote(p.define.name || 'This process')} has ${plural(m.steps, 'step')}${m.owner ? `, ${m.owner} of them yours` : ''}${m.handoffs ? `, and work changes hands ${plural(m.handoffs, 'time')}` : ''}.`];
    const ids = F.map(f => f.id);
    if (ids.includes('owner_dependency') && ids.includes('bottleneck')) parts.push('The step most likely to hold work up and the steps that need you overlap, so your availability may be what sets the pace.');
    else if (ids.includes('bottleneck')) parts.push(`${F.find(f => f.id === 'bottleneck').observed} Improving it is likely to matter more than polishing other steps.`);
    if (ids.includes('waiting') && p.define.customer === 'external') parts.push('Most of the time your customer experiences may be waiting rather than work.');
    if (ids.includes('duplicate_entry') || ids.includes('tech_fragmentation')) parts.push('Information seems to be handled more than once across tools, which adds effort without adding value.');
    if (ids.includes('automation_ready') && (ids.includes('rework') || F.some(f => f.id === 'automation_ready' && /simplify/.test(f.meaning)))) parts.push('Some steps look ready to automate, but simplify the ones with known problems first.');
    if (parts.length === 1 && F.length) parts.push(`${F[0].observed} ${F[0].meaning}`);
    if (!F.length) parts.push('Nothing significant stands out from what you’ve mapped. Adding who does each step and rough times will sharpen the analysis.');
    return parts.join(' ');
  }
  // Suggested actions per step, with why. Never removes a control; never suggests automating a step with known problems
  // before simplifying it.
  function stepIdeas(def, a, related, p, g) {
    const out = {};
    const L = live(g).filter(n => WORK.includes(n.type));
    const D = decisions(related);
    const put = (n, action, why) => { (out[n.id] = out[n.id] || []).push({ key: `idea:${n.id}:${action}`, action, why }); };
    const order = ordered(g).filter(n => WORK.includes(n.type));
    for (const n of L) {
      const control = isControl(def, n);
      const own = isOwner(def, a, related, n);
      if (control && n.who.kind) put(n, 'keep', n.type === 'approval' ? 'It’s a control. Keep it where it protects money, legal, safety or quality; consider a limit so routine cases don’t wait.' : 'It protects quality or compliance. Keep it, and make it quick.');
      if (own && !['decision', 'approval'].includes(n.type)) put(n, 'delegate', 'This is routine work you do yourself. Could a trained team member do it to your standard?');
      if (own && ['decision', 'approval'].includes(n.type)) { const d = D.find(x => x.id === n.decision_id); put(n, 'delegate', d && d.level !== 'approval' && d.role_id !== 'owner' && !isOwner(def, a, related, { who: { kind: 'role', role_id: d.role_id } }) ? `Your Decision Rights already give ${quote(d.name)} to a role.` : 'Could a role decide this within limits you set?'); }
      if (!control && words(def, 'automate_words', n) && !isAutomated(n) && n.type !== 'decision') {
        if (n.challenges) put(n, 'simplify', 'Simplify first: you noted problems here, and automating a broken step makes the problem faster.');
        else put(n, 'automate', 'It looks predictable and repeatable. Investigate whether a tool you already use can do it, with a person reviewing exceptions.');
      }
      if (!control && words(def, 'duplicate_words', n)) put(n, 'eliminate', 'It looks like repeated work. What would happen if it were done right once instead?');
      if (n.type === 'waiting') put(n, 'simplify', 'What is this waiting on? A reminder, a time limit or starting earlier can shorten it.');
      if (n.challenges && !(out[n.id] || []).some(i => i.action === 'simplify')) put(n, 'simplify', `You noted: ${n.challenges}`);
      if (!n.outputs && !n.criteria && HUMAN.includes(n.type) && n.type !== 'decision' && !(out[n.id] || []).some(i => i.action === 'simplify')) put(n, 'simplify', 'It has no defined output or “done” criteria yet. Clarify what finished looks like.');
    }
    for (let i = 0; i < order.length - 1; i++) {
      const x = order[i]; const y = order[i + 1];
      if (!g.edges.some(e => e.from === x.id && e.to === y.id)) continue;
      if (whoKey(x) && whoKey(x) === whoKey(y) && x.techs.some(t => y.techs.includes(t)) && !isControl(def, x) && !isControl(def, y) && x.type !== 'decision' && y.type !== 'decision')
        put(x, 'combine', `${quote(x.name)} and ${quote(y.name)} are done by the same person in the same tool, one after the other. Could they happen together?`);
      if (x.type === 'handoff' && y.type === 'handoff') put(x, 'combine', 'Two handoffs in a row. Could one handoff carry everything?');
    }
    return out;
  }

  // ------------------------------------------------------------ future state
  function initFuture(def, p) {
    const f = clone(p.current);
    f.nodes = f.nodes.map(n => Object.assign(n, { origin: [n.id], actions: [], change: {}, eliminated: false, combined_into: null, removed_edges: [] }));
    return f;
  }
  function withAction(n, act, on) { n.actions = on ? uniq([...(n.actions || []), act]) : (n.actions || []).filter(x => x !== act); }
  function setKeep(def, f0, id, on) { const f = clone(f0); const n = nodeOf(f, id); if (n) withAction(n, 'keep', on); return f; }
  function eliminate(def, f0, id, reason) {
    const f = clone(f0); const n = nodeOf(f, id);
    if (!n || n.type === 'start' || n.type === 'end' || n.eliminated) return f0;
    const i = ins(f, id); const o = outs(f, id);
    n.removed_edges = [...i, ...o].map(e => clone(e));
    f.edges = f.edges.filter(e => e.from !== id && e.to !== id);
    for (const a of i) for (const b of o) if (a.from !== b.to && !f.edges.some(e => e.from === a.from && e.to === b.to)) f.edges.push({ id: newId('e'), from: a.from, to: b.to, label: a.label, bypass_of: id });
    n.eliminated = true; n.change.eliminate = { reason: (reason || '').slice(0, 300) }; withAction(n, 'eliminate', true);
    return f;
  }
  function restore(def, f0, id) {
    const f = clone(f0); const n = nodeOf(f, id);
    if (!n || !n.eliminated) return f0;
    f.edges = f.edges.filter(e => e.bypass_of !== id);
    for (const e of n.removed_edges) if (nodeOf(f, e.from) && nodeOf(f, e.to) && !f.edges.some(x => x.from === e.from && x.to === e.to)) f.edges.push(e);
    n.eliminated = false; n.removed_edges = []; delete n.change.eliminate; withAction(n, 'eliminate', false);
    return f;
  }
  function delegate(def, f0, id, who, cur) {
    const f = clone(f0); const n = nodeOf(f, id);
    if (!n) return f0;
    const orig = cur ? nodeOf(cur, (n.origin || [])[0]) : null;
    if (!who || !who.kind) { if (n.change.delegate) n.who = n.change.delegate.from; delete n.change.delegate; withAction(n, 'delegate', false); return f; }
    n.change.delegate = { from: n.change.delegate ? n.change.delegate.from : (orig ? orig.who : n.who), verified: false };
    n.who = who; withAction(n, 'delegate', true);
    return f;
  }
  function automate(def, f0, id, details) {
    const f = clone(f0); const n = nodeOf(f, id);
    if (!n) return f0;
    if (!details) { delete n.change.automate; withAction(n, 'automate', false); return f; }
    n.change.automate = Object.assign({ tech: null, trigger: '', does: '', oversight: '', stage: 'opportunity' }, n.change.automate || {}, details);
    withAction(n, 'automate', true);
    return f;
  }
  function simplify(def, f0, id, patch, cur) {
    const f = clone(f0); const n = nodeOf(f, id);
    if (!n) return f0;
    if (!patch) { if (n.change.simplify && n.change.simplify.before) n.name = n.change.simplify.before; delete n.change.simplify; withAction(n, 'simplify', false); return f; }
    const before = n.change.simplify ? n.change.simplify.before : n.name;
    ['name', 'desc', 'inputs', 'outputs', 'criteria'].forEach(k => { if (typeof patch[k] === 'string') n[k] = patch[k].slice(0, k === 'name' ? 80 : 300); });
    n.change.simplify = { note: (patch.note || (n.change.simplify && n.change.simplify.note) || '').slice(0, 300), before };
    withAction(n, 'simplify', true);
    return f;
  }
  // Merge steps into one. Keeps who did the first one (the member can change it), and every input, output, tool,
  // standard and criteria. The original steps stay in the record, marked as combined.
  function combine(def, f0, ids, fields) {
    const f = clone(f0);
    const ns = ids.map(id => nodeOf(f, id)).filter(n => n && !n.eliminated && !n.combined_into && !['start', 'end'].includes(n.type));
    if (ns.length < 2) return { f: f0, id: null, error: 'Choose at least two steps to combine.' };
    // Only steps that follow one another directly can become one step.
    const rank = new Map(ordered(f).map((n, i) => [n.id, i]));
    ns.sort((x, y) => rank.get(x.id) - rank.get(y.id));
    for (let i = 0; i < ns.length - 1; i++) if (!f.edges.some(e => e.from === ns[i].id && e.to === ns[i + 1].id)) return { f: f0, id: null, error: 'Combine works on steps that follow one another directly.' };
    const join = k => uniq(ns.map(n => n[k]).filter(Boolean)).join('; ').slice(0, 300);
    const n = { id: newId('s'), type: ns.some(x => x.type === 'quality') ? 'quality' : ns.every(x => x.type === 'handoff') ? 'handoff' : 'action',
      name: (fields && fields.name) || ns.map(x => x.name).join(' + ').slice(0, 80), desc: join('desc'), who: clone(ns[0].who || {}), techs: uniq(ns.flatMap(x => x.techs)).slice(0, 8),
      inputs: join('inputs'), outputs: join('outputs'), criteria: join('criteria'), standards: uniq(ns.flatMap(x => x.standards)).slice(0, 6), decision_id: null,
      active: ns.every(x => x.active !== null && x.active !== undefined) ? ns.reduce((s, x) => s + x.active, 0) : null, wait: null, challenges: join('challenges'),
      x: ns[0].x, y: ns[0].y, origin: uniq(ns.flatMap(x => x.origin || [x.id])), actions: ['combine'], change: { combine: { from: ns.map(x => x.id) } }, eliminated: false, combined_into: null, removed_edges: [] };
    const set = new Set(ns.map(x => x.id));
    const keep = [];
    for (const e of f.edges) {
      const a = set.has(e.from); const b = set.has(e.to);
      if (a && b) continue;
      if (a) keep.push(Object.assign({}, e, { from: n.id }));
      else if (b) keep.push(Object.assign({}, e, { to: n.id }));
      else keep.push(e);
    }
    const seen = new Set(); f.edges = keep.filter(e => { const k = `${e.from}>${e.to}`; if (seen.has(k) || e.from === e.to) return false; seen.add(k); return true; });
    ns.forEach(x => { x.combined_into = n.id; });
    f.nodes.push(n);
    return { f, id: n.id };
  }
  function uncombine(def, f0, id) {
    const f = clone(f0); const n = nodeOf(f, id);
    if (!n || !n.change.combine) return f0;
    const parts = n.change.combine.from.map(x => nodeOf(f, x)).filter(Boolean);
    parts.forEach(x => { x.combined_into = null; });
    const i = ins(f, id); const o = outs(f, id);
    f.edges = f.edges.filter(e => e.from !== id && e.to !== id);
    for (let k = 0; k < parts.length - 1; k++) f.edges.push({ id: newId('e'), from: parts[k].id, to: parts[k + 1].id, label: '' });
    for (const e of i) f.edges.push(Object.assign({}, e, { to: parts[0].id }));
    for (const e of o) f.edges.push(Object.assign({}, e, { from: parts[parts.length - 1].id }));
    f.nodes = f.nodes.filter(x => x.id !== id);
    return f;
  }
  // Contextual suggestions while designing. Dismissible; they never change the design themselves.
  function hints(def, answers, related, pid) {
    const a = normalize(def, answers);
    const p = a.processes.find(x => x.id === pid);
    if (!p || !p.future) return [];
    const f = p.future; const cur = p.current;
    const L = live(f).filter(n => WORK.includes(n.type));
    const rs = roles(def, a, related); const D = decisions(related); const S = standards(related);
    const nm = n => quote(n.name);
    const H = [];
    const ownRoutine = L.filter(n => isOwner(def, a, related, n) && !['decision', 'approval'].includes(n.type) && !isAutomated(n));
    if (ownRoutine.length >= 2) H.push({ key: `h:own:${ownRoutine.length}`, action: 'delegate', steps: ownRoutine.map(n => n.id), text: `You still do ${plural(ownRoutine.length, 'routine step')} in this design: ${listJoin(ownRoutine.slice(0, 3).map(nm))}. Review which ones could be delegated.` });
    const apr = L.filter(n => n.type === 'approval');
    if (apr.length >= 2) H.push({ key: `h:apr:${apr.length}`, action: 'simplify', steps: apr.map(n => n.id), text: `This design still has ${plural(apr.length, 'approval')}. Are all of them needed, or could a limit settle routine cases?` });
    for (const n of L) {
      if (!isControl(def, n) && words(def, 'automate_words', n) && !isAutomated(n) && !n.challenges && n.type !== 'decision') H.push({ key: `h:auto:${n.id}`, action: 'automate', steps: [n.id], text: `${nm(n)} looks repeatable. Explore automating it with a tool you already use.` });
      if (n.change.automate && (n.challenges || ins(f, n.id).some(e => levels(f).back.has(e.id)))) H.push({ key: `h:broken:${n.id}`, action: 'simplify', level: 'warning', steps: [n.id], text: `You’re automating ${nm(n)}, which has known problems or rework. Simplify it first, or the automation may repeat the problem faster.` });
      if (n.change.automate && !n.change.automate.oversight) H.push({ key: `h:oversight:${n.id}`, action: 'automate', steps: [n.id], text: `Who checks ${nm(n)} when the automation gets something wrong? Add the human oversight.` });
      if (n.change.delegate && HUMAN.includes(n.type) && n.type !== 'decision' && !n.outputs && !n.criteria) H.push({ key: `h:clarify:${n.id}`, action: 'simplify', steps: [n.id], text: `${nm(n)} is being handed over but doesn’t say what “done” looks like. Clarify its output or completion criteria so it can be done to your standard.` });
      if (n.change.delegate && n.who.kind === 'role') {
        const r = rs.find(x => x.id === n.who.role_id);
        const d = n.decision_id ? D.find(x => x.id === n.decision_id) : null;
        if (d && !(d.level === 'approval' ? d.approver === n.who.role_id : d.role_id === n.who.role_id)) H.push({ key: `h:auth:${n.id}`, action: 'delegate', level: 'warning', steps: [n.id], text: `${r ? r.title : 'This role'} doesn’t hold ${quote(d.name)} in your Decision Rights. Update your Decision Rights on purpose, or keep the decision where it is.` });
        else if (r && p.define.function_id && r.functions.length && !r.functions.includes(p.define.function_id)) H.push({ key: `h:fit:${n.id}`, action: 'delegate', steps: [n.id], text: `${r.title}’s blueprint doesn’t cover this function yet. Check they have the responsibility, time and training for ${nm(n)}.` });
        else if (!n.change.delegate.verified) H.push({ key: `h:verify:${n.id}`, action: 'delegate', steps: [n.id], text: `Before handing over ${nm(n)}, confirm ${whoText(def, a, related, n.who)} has the capacity and the authority it needs.` });
      }
    }
    for (const n of f.nodes.filter(x => x.eliminated && isControl(def, x))) H.push({ key: `h:control:${n.id}`, action: 'keep', level: 'warning', steps: [n.id], text: `${nm(n)} looks like a control (approval, review, money, legal, safety or quality). Removing it could let errors or risk through. Consider a lighter version instead, such as a spot-check or a limit.` });
    const order = ordered(f).filter(n => WORK.includes(n.type));
    for (let i = 0; i < order.length - 1; i++) {
      const x = order[i]; const y = order[i + 1];
      if (f.edges.some(e => e.from === x.id && e.to === y.id) && x.type === 'handoff' && y.type === 'handoff') H.push({ key: `h:hh:${x.id}`, action: 'combine', steps: [x.id, y.id], text: `${nm(x)} and ${nm(y)} both pass work along. Could they be one handoff, or an integration?` });
    }
    const std = S.find(s => standardWindow(s.text));
    if (std && p.define.customer === 'external') {
      const w = L.reduce((s, n) => s + (n.wait || 0), 0);
      if (w > standardWindow(std.text)) H.push({ key: `h:std:${std.id}`, action: 'simplify', level: 'warning', steps: L.filter(n => n.wait).map(n => n.id), text: `The waiting in this design (about ${mins(w)}) is longer than your standard ${quote(std.name)} allows.` });
    }
    const v = validate(def, f);
    v.issues.filter(i => i.level === 'error').slice(0, 3).forEach(i => H.push({ key: `h:v:${i.id}`, level: 'warning', steps: i.step ? [i.step] : [], text: i.text }));
    return H.filter(h => !p.hints_off.includes(h.key));
  }
  function actionCounts(def, p) {
    const c = Object.fromEntries(def.actions.map(x => [x.id, 0]));
    if (!p.future) return c;
    for (const n of p.future.nodes) for (const x of n.actions || []) if (x === 'combine') c.combine += (n.change.combine ? n.change.combine.from.length : 0); else c[x]++;
    return c;
  }
  function compare(def, answers, related, pid) {
    const a = normalize(def, answers);
    const p = a.processes.find(x => x.id === pid);
    if (!p || !p.future) return null;
    const c = metrics(def, a, related, p.current); const f = metrics(def, a, related, p.future);
    const counts = actionCounts(def, p);
    const fv = validate(def, p.future);
    const removedControls = p.future.nodes.filter(n => n.eliminated && isControl(def, n));
    const unverified = live(p.future).filter(n => n.change && n.change.automate && n.change.automate.stage !== 'implemented');
    const delegated = live(p.future).filter(n => n.change && n.change.delegate);
    const rows = [['Total steps', c.steps, f.steps], ['Owner-dependent steps', c.owner, f.owner], ['Manual activities', c.manual, f.manual], ['Automated activities', c.automated, f.automated, 'proposed'],
      ['Approval points', c.approvals, f.approvals], ['Handoffs', c.handoffs, f.handoffs], ['Technology platforms', c.techs, f.techs], ['Estimated completion time', c.elapsed === null ? null : mins(c.elapsed), f.elapsed === null ? null : mins(f.elapsed)]];
    const changed = def.actions.filter(x => x.id !== 'keep' && counts[x.id]).map(x => `${x.label.toLowerCase()} ${plural(counts[x.id], 'step')}`);
    const N = [];
    N.push(changed.length ? `This design would ${listJoin(changed)}${counts.keep ? `, and keep ${plural(counts.keep, 'step')} on purpose` : ''}.` : 'No changes yet. Choose Keep, Eliminate, Delegate, Automate, Simplify or Combine on a step to start your design.');
    if (f.owner < c.owner) N.push(`Steps that need you go from ${c.owner} to ${f.owner}, which could free your time for work only you can do and let the process run more often without you.`);
    if (f.handoffs < c.handoffs) N.push(`Handoffs go from ${c.handoffs} to ${f.handoffs}, so there are fewer places for work to wait or details to drop.`);
    if (f.automated > c.automated) N.push(`${plural(f.automated - c.automated, 'step')} would be automated. ${unverified.length ? 'These are proposals until you’ve confirmed your tools can do them and tested them.' : ''}`.trim());
    if (p.define.customer === 'external' && (f.owner < c.owner || f.handoffs < c.handoffs || f.wait_total < c.wait_total)) N.push('For customers, that could mean a quicker and more consistent experience.');
    if ((p.define.objectives.includes('revenue') || p.define.objectives.includes('capacity')) && f.owner < c.owner) N.push('Less reliance on you is what lets this process handle more customers, which supports revenue growth. This tool doesn’t estimate the amount.');
    if (f.steps < c.steps && !removedControls.length) N.push('Fewer steps isn’t automatically better; the controls in this process are still in place.');
    const risks = [];
    if (removedControls.length) risks.push(`You removed ${listJoin(removedControls.map(n => quote(n.name)))}, which looks like a control. Make sure the risk it covered is handled another way.`);
    if (delegated.length) risks.push(`Confirm the people taking on ${plural(delegated.length, 'delegated step')} have the time, training and authority.`);
    if (unverified.length) risks.push(`${plural(unverified.length, 'automation')} ${unverified.length === 1 ? 'isn’t' : 'aren’t'} implemented yet: check, test, and keep oversight until ${unverified.length === 1 ? 'it’s' : 'they’re'} proven.`);
    if (!fv.valid) risks.push('The future map has gaps (see the map check).');
    return { current: c, future: f, rows, counts, narrative: N, risks, valid: fv.valid, proposed: true };
  }
  // Candidate improvements to commit to, from the member's own design.
  function improvementOptions(def, answers, related, pid) {
    const a = normalize(def, answers);
    const p = a.processes.find(x => x.id === pid);
    if (!p || !p.future) return [];
    const out = [];
    const who = w => whoText(def, a, related, w);
    for (const n of p.future.nodes) {
      const c = n.change || {};
      if (c.eliminate && n.eliminated) out.push({ id: `c:${n.id}:eliminate`, action: 'eliminate', text: `Stop doing ${quote(n.name)}` });
      if (c.delegate && !n.combined_into && !n.eliminated) out.push({ id: `c:${n.id}:delegate`, action: 'delegate', text: `Hand ${quote(n.name)} to ${who(n.who) || 'a team member'}` });
      if (c.automate && !n.combined_into && !n.eliminated) out.push({ id: `c:${n.id}:automate`, action: 'automate', text: `Automate ${quote(n.name)}${c.automate.tech ? ` with ${techName(def, a, related, c.automate.tech) || 'your tools'}` : ''}` });
      if (c.simplify && !n.combined_into && !n.eliminated) out.push({ id: `c:${n.id}:simplify`, action: 'simplify', text: `Simplify ${quote(c.simplify.before || n.name)}${c.simplify.note ? `: ${c.simplify.note}` : ''}` });
      if (c.combine && !n.combined_into && !n.eliminated) out.push({ id: `c:${n.id}:combine`, action: 'combine', text: `Combine into one step: ${quote(n.name)}` });
    }
    return out;
  }
  function commitComplete(p) { const c = p.commit; return !!(c && c.improvement && c.owner && (c.measure && (c.measure !== 'other' || c.measure_other))); }
  function lifecycle(def, p) {
    let s = 'draft';
    if (validate(def, p.current).valid) s = 'mapped';
    if (s === 'mapped' && p.visited.analyze) s = 'analyzed';
    if (s === 'analyzed' && p.future && p.future.nodes.some(n => (n.actions || []).length)) s = 'designed';
    if (s === 'designed' && commitComplete(p)) s = 'planned';
    if (s === 'planned' && p.lifecycle) s = p.lifecycle;
    return s;
  }
  const lifecycleLabel = (def, id) => (def.lifecycle.find(l => l.id === id) || {}).label || id;
  function processDone(def, p) { return ['planned', 'in_progress', 'testing', 'implemented', 'review'].includes(lifecycle(def, p)); }
  function summary(def, answers, related, p) {
    const x = analysis(def, answers, related, p.id);
    const fn = functions(def, related).list.find(f => f.id === p.define.function_id);
    return { id: p.id, name: p.define.name || 'Untitled process', function: fn ? fn.name : null, function_id: p.define.function_id, status: lifecycle(def, p), status_label: lifecycleLabel(def, lifecycle(def, p)),
      has_current: validate(def, p.current).valid, has_future: !!(p.future && p.future.nodes.some(n => (n.actions || []).length)), opportunities: x ? x.findings.length : 0,
      implementation: p.lifecycle ? lifecycleLabel(def, p.lifecycle) : commitComplete(p) ? 'Planned' : 'Not started', updated_at: p.updated_at, steps: x ? x.metrics.steps : 0 };
  }
  function addVersion(def, p, label) {
    const v = { id: newId('v'), at: new Date().toISOString(), label: (label || 'Saved version').slice(0, 80), current: clone(p.current), future: p.future ? clone(p.future) : null };
    p.versions = [...(p.versions || []), v].slice(-def.limits.versions);
    return p;
  }

  // ------------------------------------------------------------ SOP source for Day 11
  function sopSource(def, answers, related, pid, version) {
    const a = normalize(def, answers);
    const p = a.processes.find(x => x.id === pid);
    if (!p) return null;
    const useFuture = version === 'future' && p.future;
    const g = useFuture ? p.future : p.current;
    const S = standards(related); const D = decisions(related);
    const steps = ordered(g).filter(n => WORK.includes(n.type)).map((n, i) => ({ n: i + 1, id: n.id, type: n.type, name: n.name, description: n.desc || null, responsible: whoText(def, a, related, n.who),
      technology: n.techs.map(t => techName(def, a, related, t)).filter(Boolean).concat(n.change && n.change.automate && n.change.automate.tech ? [techName(def, a, related, n.change.automate.tech)] : []).filter(Boolean),
      inputs: n.inputs || null, outputs: n.outputs || null, completion: n.criteria || null, standards: n.standards.map(id => (S.find(s => s.id === id) || {}).name).filter(Boolean),
      decision: n.decision_id ? (D.find(d => d.id === n.decision_id) || {}).name || null : null,
      paths: n.type === 'decision' ? outs(g, n.id).map(e => ({ label: e.label || null, to: (nodeOf(g, e.to) || {}).name })) : [],
      automated: isAutomated(n) }));
    const fn = functions(def, related).list.find(f => f.id === p.define.function_id);
    const implemented = useFuture ? p.lifecycle === 'implemented' : true;
    return { process_id: p.id, version: useFuture ? 'future' : 'current', kind: implemented ? 'in_place' : 'proposed',
      label: implemented ? 'SOP for the process as it runs today' : 'Draft SOP for a proposed process (not implemented yet)',
      name: p.define.name, purpose: p.define.description || null, function: fn ? fn.name : null, trigger: p.define.trigger || null, outcome: p.define.outcome || null,
      owner: whoText(def, a, related, p.define.owner), roles: uniq(steps.map(s => s.responsible).filter(Boolean)), technology: uniq(steps.flatMap(s => s.technology)),
      decision_points: steps.filter(s => s.type === 'decision' || s.type === 'approval').map(s => ({ step: s.n, name: s.name, decision: s.decision, paths: s.paths })),
      standards: uniq(steps.flatMap(s => s.standards)), steps };
  }

  // ------------------------------------------------------------ AI wording (optional, checked)
  function facts(def, answers, related) {
    const a = normalize(def, answers);
    const p = a.processes.find(x => x.id === a.active);
    if (!p) return null;
    const x = analysis(def, a, related, p.id);
    const c = p.future ? compare(def, a, related, p.id) : null;
    return { process: p.define.name, customer: p.define.customer, objectives: p.define.objectives.map(o => def.objectives.find(y => y.id === o).label),
      metrics: { steps: x.metrics.steps, owner: x.metrics.owner, owner_pct: x.metrics.owner_pct, handoffs: x.metrics.handoffs, approvals: x.metrics.approvals, automated: x.metrics.automated, waiting: x.metrics.waiting },
      findings: x.findings.slice(0, 5).map(f => ({ observed: f.observed, could_mean: f.meaning, change: f.change })),
      design: c ? { counts: c.counts, owner_after: c.future.owner, handoffs_after: c.future.handoffs, steps_after: c.future.steps, risks: c.risks } : null };
  }
  function signature(def, answers, related) { const f = facts(def, answers, related); return f ? hash(JSON.stringify(f)) : null; }
  function synthesisPrompt(def, answers, related) {
    const f = facts(def, answers, related);
    if (!f || !f.metrics.steps || !f.findings.length) return null;
    return { system: 'You write a short, plain explanation for a small-business owner about one of their business processes. Use only the facts given. Keep what was observed separate from what it could mean, using “may”, “could” or “suggests” for anything inferred. Never estimate money, time saved or revenue. Never cite research, statistics or other businesses. Never say anything is verified, confirmed or already done. Never recommend removing approvals, legal, financial, safety or quality checks. Address the owner as “you”. No lists.',
      prompt: `Facts (JSON):\n${JSON.stringify(f)}\n\nReturn JSON: {"analysis": "3–4 sentences on how the findings may interact", "comparison": "${f.design ? '2–3 sentences on what the proposed design changes and what still needs checking' : ''}"}`,
      schema: { type: 'object', additionalProperties: false, required: ['analysis', 'comparison'], properties: { analysis: { type: 'string' }, comparison: { type: 'string' } } } };
  }
  const OUTSIDE = /\b(research|studies|study|surveys?|data)\s+(shows?|suggests?|finds?|found|indicates?)\b|\baccording to\b|\bstatistic(s|ally)?\b|\bon average\b|\bindustry (average|benchmark|standard)s?\b|\bbenchmarks?\b|\b(most|many|\d+% of) (businesses|companies|owners)\b/i;
  const VERIFIED = /\b(verified|confirmed|audited|guarantee[ds]?|proven)\b/i;
  const DONE = /\byou(’|')?ve (already )?(implemented|automated|fixed|solved|delegated)\b|\byou have (already )?(implemented|automated|fixed|solved|delegated)\b/i;
  const SAVE = /\bsav(e|es|ing|ings)\b.*\b(\d|hours?|minutes?|money|dollars?)\b|\b(increase|boost|grow)s? (your )?revenue by\b/i;
  const REMOVE_CONTROL = /\b(remove|eliminate|drop|skip)\b[^.]*\b(approval|review|check|audit|compliance|safety)\b/i;
  function groundedCheck(def, answers, related) {
    const f = facts(def, answers, related);
    const nums = new Set(JSON.stringify(f || {}).match(/\d+(\.\d+)?/g) || []);
    return text => {
      const t = String(text || '');
      if (!t) return true;
      if (t.length > 1500) return false;
      if (OUTSIDE.test(t) || VERIFIED.test(t) || DONE.test(t) || SAVE.test(t) || REMOVE_CONTROL.test(t) || /\$/.test(t)) return false;
      if ((t.match(/\d+(\.\d+)?/g) || []).some(n => !nums.has(n))) return false;
      return true;
    };
  }
  function cleanSynthesis(def, answers, related, reply) {
    const r = obj(reply);
    const a = normalize(def, answers);
    if (!a.active) return null;
    const ok = groundedCheck(def, a, related);
    const an = str(r.analysis, 1500); const cp = str(r.comparison, 1500);
    if (!an || !ok(an)) return null;
    return { sig: signature(def, a, related), pid: a.active, analysis: an, comparison: cp && ok(cp) ? cp : '' };
  }

  // ------------------------------------------------------------ status, results, Business Profile
  function validateSubmit(def, answers) {
    const a = normalize(def, answers);
    if (!a.processes.length) return { complete: false, missing: [{ id: 'process', label: 'Create a process to map.' }] };
    if (a.processes.some(p => processDone(def, p))) return { complete: true, missing: [] };
    const p = a.processes.find(x => x.id === a.active) || a.processes[0];
    const missing = [];
    if (!p.define.name) missing.push({ id: 'define', label: 'Name the process.', stage: 'define' });
    if (!validate(def, p.current).valid) missing.push({ id: 'current', label: 'Finish the current-state map (see the map check).', stage: 'current' });
    if (!p.visited.analyze) missing.push({ id: 'analyze', label: 'Review the analysis.', stage: 'analyze' });
    if (!(p.future && p.future.nodes.some(n => (n.actions || []).length))) missing.push({ id: 'future', label: 'Design the future state: choose at least one action on a step.', stage: 'future' });
    if (!p.commit || !p.commit.improvement) missing.push({ id: 'improvement', label: 'Choose one improvement to implement first.', stage: 'commit' });
    if (!p.commit || !p.commit.owner) missing.push({ id: 'owner', label: 'Name who will implement it.', stage: 'commit' });
    if (!p.commit || !p.commit.measure || (p.commit.measure === 'other' && !p.commit.measure_other)) missing.push({ id: 'measure', label: 'Choose how you’ll measure success.', stage: 'commit' });
    return { complete: !missing.length, missing };
  }
  function hasAnyAnswer(answers) { return arr(obj(answers).processes).length > 0; }
  function deriveStatus(answers, submittedAt) { return submittedAt ? 'completed' : hasAnyAnswer(answers) ? 'in_progress' : 'not_started'; }
  function progress(def, answers) {
    const a = normalize(def, answers);
    const done = a.processes.filter(p => processDone(def, p)).length;
    return { answered: done, total: Math.max(1, a.processes.length), label: a.processes.length ? `${plural(a.processes.length, 'process', 'processes')} · ${done} with an improvement planned` : 'Not started' };
  }
  function computeResults(def, answers, context, related) {
    const a = normalize(def, answers);
    const done = a.processes.filter(p => processDone(def, p));
    return { schema_version: SCHEMA_VERSION, processes: a.processes.length, planned: done.length, label: `${plural(a.processes.length, 'process', 'processes')} mapped` };
  }
  function resultLabel(results) { return results && results.label ? results.label : null; }
  function profileSection(def, answers, related) {
    const a = normalize(def, answers);
    const list = a.processes.map(p => {
      const x = analysis(def, a, related, p.id);
      const c = p.future ? compare(def, a, related, p.id) : null;
      const fn = functions(def, related).list.find(f => f.id === p.define.function_id);
      const cm = p.commit;
      return {
        shareable: { id: p.id, name: p.define.name, function: fn ? { id: fn.id, name: fn.name } : null, owner: whoText(def, a, related, p.define.owner), trigger: p.define.trigger || null, outcome: p.define.outcome || null,
          frequency: p.define.frequency, customer: p.define.customer, objectives: p.define.objectives.map(o => ({ id: o, label: def.objectives.find(y => y.id === o).label })),
          baseline: p.define.baseline, status: lifecycle(def, p), status_label: lifecycleLabel(def, lifecycle(def, p)), updated_at: p.updated_at,
          roles: uniq(live(p.current).map(n => whoText(def, a, related, n.who)).filter(Boolean)),
          current_steps: x.metrics.steps, future_steps: c ? c.future.steps : null, action_counts: c ? c.counts : null,
          commitment: cm && cm.improvement ? { improvement: cm.improvement, reason: cm.reason || null, benefit: cm.benefit || null, owner: cm.owner || null, resources: cm.resources || null, dependencies: cm.dependencies || null,
            target_date: cm.date, measure: cm.measure ? (cm.measure === 'other' ? cm.measure_other : def.success_measures.find(m => m.id === cm.measure).label) : null, baseline: cm.baseline || null, target: cm.target || null } : null,
          outcome: p.outcome && p.outcome.result ? { result: p.outcome.result, notes: p.outcome.notes || null, at: p.outcome.at } : null,
          risks: x.findings.filter(f => f.group === 'quality' || f.group === 'customer').slice(0, 4).map(f => f.category),
          sop: { current: validate(def, p.current).valid ? sopSource(def, a, related, p.id, 'current') : null, future: p.future && c && c.valid ? sopSource(def, a, related, p.id, 'future') : null } },
        private: { id: p.id, metrics: x.metrics, future_metrics: c ? c.future : null, findings: x.findings.slice(0, 8).map(f => ({ id: f.id, category: f.category, group: f.group, observed: f.observed, meaning: f.meaning, change: f.change })),
          risks: c ? c.risks : [] },
      };
    });
    const primary = a.processes.find(p => p.id === a.submitted_pid && processDone(def, p)) || a.processes.filter(p => processDone(def, p)).sort((x, y) => String(y.updated_at).localeCompare(String(x.updated_at)))[0] || null;
    return {
      shareable: { processes: list.map(l => l.shareable), primary_process_id: primary ? primary.id : null,
        commitment: primary ? list.find(l => l.shareable.id === primary.id).shareable.commitment : null,
        proposed_additions: { roles: a.added_roles, technologies: a.added_techs } },
      private: { processes: list.map(l => l.private) },
    };
  }
  function checkDefinition(def) {
    const errs = [];
    for (const t of def.templates) { if (!def.functions_fallback && !FALLBACK_FUNCTIONS.some(f => f.id === t.function)) errs.push(`template ${t.id} function ${t.function}`); if (!t.steps.length || t.steps[0][0] !== 'start' || t.steps[t.steps.length - 1][0] !== 'end') errs.push(`template ${t.id} steps`); for (const s of t.steps) if (!def.node_types.some(n => n.id === s[0])) errs.push(`template ${t.id} type ${s[0]}`); }
    if (def.actions.length !== 6) errs.push('six actions');
    for (const t of def.templates) { const g = starterGraph(def, t.id); const v = validate(def, g); if (!v.valid) errs.push(`template ${t.id} starter invalid: ${v.issues.map(i => i.id).join(',')}`); }
    return errs;
  }

  return { TOOL_ID, SCHEMA_VERSION, STAGES, roles, techs, functions, standards, decisions, day8, day9, suggestedProcesses, normalize, newProcess, starterGraph, ensureEnds, newId,
    live, ordered, levels, validate, addStep, removeStep, duplicateStep, addParallel, connect, updateEdge, removeEdge, moveStep, whoKey, whoText, isOwner, isAutomated, isControl, techName,
    metrics, mins, standardWindow, analysis, stepIdeas, initFuture, setKeep, eliminate, restore, delegate, automate, simplify, combine, uncombine, hints, actionCounts, compare,
    improvementOptions, commitComplete, lifecycle, lifecycleLabel, processDone, summary, addVersion, sopSource, facts, signature, synthesisPrompt, groundedCheck, cleanSynthesis,
    validateSubmit, hasAnyAnswer, deriveStatus, progress, computeResults, resultLabel, profileSection, checkDefinition, plural, listJoin };
});
