/* Omi Toolkit · Standards Builder engine (schema version 1).
   Pure functions shared by the browser player and the server.

   Core Value (what matters) → Observable Behavior (how it shows up) → Working Standard
   (what the organization consistently expects).

   Answers shape:
   { friction: { ids: [], other },
     standards: [{ id: 'w_…', key, name, category, value, behavior, standard, roles: ['all'|'owner'|'r_…'], role_other,
                   trigger, success, exception, decision_id, status: 'draft'|'saved', dismissed: [], created_at, updated_at }],
     doc: { company_name, priorities }, step }

   Related (from the host, all optional): business_name, audit_gaps, leadership { values: [names],
   values_detail: [{ name, definition, looks }] }, roles [{ id, title, arrangement, status, function_ids }],
   decisions [{ id, name, role_id, level, approver, function_id, standard }].
   Every rating comes from the words the member wrote; nothing is invented. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.OmiToolkit = root.OmiToolkit || {};
    root.OmiToolkit.engines = root.OmiToolkit.engines || {};
    root.OmiToolkit.engines['working-standards'] = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TOOL_ID = 'working-standards';
  const SCHEMA_VERSION = 1;
  const WID = /^w_[a-z0-9]{3,24}$/, RID = /^r_[a-z0-9]{3,24}$/, DID = /^d_[a-z0-9]{3,24}$/, KEY = /^[a-z0-9_]{1,40}$/;
  const ISO = /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/;
  const str = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
  const para = (v, max) => (typeof v === 'string' ? v.replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, max) : '');
  const arr = v => (Array.isArray(v) ? v : []);
  const uniq = a => [...new Set(a)];
  function uid(prefix) {
    let s = '';
    const c = (typeof crypto !== 'undefined' && crypto.getRandomValues) ? crypto.getRandomValues(new Uint8Array(10)) : null;
    for (let i = 0; i < 10; i++) s += 'abcdefghijklmnopqrstuvwxyz0123456789'[(c ? c[i] : Math.floor(Math.random() * 256)) % 36];
    return `${prefix}_${s}`;
  }
  function fixId(v, re, prefix, i, seen) {
    let id = typeof v === 'string' && re.test(v) && !seen.has(v) ? v : `${prefix}_fix${i}`;
    while (seen.has(id)) id += 'x';
    seen.add(id);
    return id;
  }

  // ------------------------------------------------------------ normalize
  function normalize(def, answers) {
    const a = answers && typeof answers === 'object' ? answers : {};
    const L = def.limits;
    const cats = def.categories.map(c => c.id);
    const fr = def.friction.map(f => f.id);
    const seen = new Set();
    const standards = arr(a.standards).slice(0, L.standards).map((s0, i) => {
      const s = s0 && typeof s0 === 'object' ? s0 : {};
      return {
        id: fixId(s.id, WID, 'w', i, seen), key: typeof s.key === 'string' && KEY.test(s.key) ? s.key : null,
        name: str(s.name, L.name), category: cats.includes(s.category) ? s.category : '',
        value: str(s.value, L.name), behavior: str(s.behavior, L.text), standard: str(s.standard, L.text),
        roles: uniq(arr(s.roles).filter(r => r === 'all' || r === 'owner' || (typeof r === 'string' && RID.test(r)))).slice(0, 12),
        role_other: str(s.role_other, L.name), trigger: str(s.trigger, L.text), success: str(s.success, L.text), exception: str(s.exception, L.text),
        decision_id: typeof s.decision_id === 'string' && DID.test(s.decision_id) ? s.decision_id : null,
        status: s.status === 'saved' ? 'saved' : 'draft',
        dismissed: uniq(arr(s.dismissed).filter(x => typeof x === 'string' && KEY.test(x))).slice(0, 10),
        created_at: typeof s.created_at === 'string' && ISO.test(s.created_at) ? s.created_at : null,
        updated_at: typeof s.updated_at === 'string' && ISO.test(s.updated_at) ? s.updated_at : null,
      };
    }).filter(s => s.name || s.standard || s.behavior);
    const f = a.friction && typeof a.friction === 'object' ? a.friction : {};
    const d = a.doc && typeof a.doc === 'object' ? a.doc : {};
    return {
      friction: { ids: uniq(arr(f.ids).filter(x => fr.includes(x) || x === 'other')), other: str(f.other, L.other) },
      standards,
      doc: { company_name: str(d.company_name, L.name), priorities: para(d.priorities, 2000) },
      step: ['friction', 'categories', 'standards', 'results'].includes(a.step) ? a.step : 'friction',
    };
  }
  function blankStandard(def, init) {
    const now = new Date().toISOString();
    return Object.assign({ id: uid('w'), key: null, name: '', category: '', value: '', behavior: '', standard: '', roles: [], role_other: '', trigger: '', success: '', exception: '',
      decision_id: null, status: 'draft', dismissed: [], created_at: now, updated_at: now }, init || {});
  }

  // ------------------------------------------------------------ people
  function roleList(related) { return ((related && related.roles) || []).filter(r => !r.archived); }
  function roleLabel(id, related) {
    if (id === 'all') return 'Everyone';
    if (id === 'owner') return 'Business owner';
    const r = roleList(related).find(x => x.id === id);
    return r ? r.title : '';
  }
  function rolesText(s, related) { return s.roles.map(id => roleLabel(id, related)).filter(Boolean).concat(s.role_other ? [s.role_other] : []); }

  // ------------------------------------------------------------ library & recommendations
  // Who a library standard most likely belongs to: a role in the matching function, else everyone.
  const CAT_FUNCTIONS = { customer_experience: ['customer_experience', 'delivery'], quality: ['delivery', 'operations'] };
  function fromLibrary(def, key, related) {
    const L = def.library.find(x => x.key === key);
    if (!L) return null;
    const fns = CAT_FUNCTIONS[L.category];
    const r = fns ? roleList(related).find(x => (x.function_ids || []).some(f => fns.includes(f)) && x.arrangement !== 'owner') : null;
    const values = ((related && related.leadership && related.leadership.values) || []);
    const value = values.find(v => v.toLowerCase() === L.value.toLowerCase()) || L.value;
    return blankStandard(def, { key: L.key, name: L.name, category: L.category, value, behavior: L.behavior, standard: L.standard,
      roles: r ? [r.id] : ['all'], trigger: L.trigger, success: L.success, exception: L.exception });
  }
  // Start a working standard from a value and one of its behaviors (Day 3's Values in Action, or one the
  // member adds). Value and behavior are theirs; the category is a best guess from the closest library standard.
  function fromBehavior(def, value, behavior, related) {
    let best = null, bs = 0;
    for (const L of def.library) { const sc = similarity(`${value} ${behavior}`, `${L.value} ${L.behavior} ${L.name} ${L.standard}`); if (sc > bs) { best = L; bs = sc; } }
    return blankStandard(def, { value: str(value, def.limits.name), behavior: str(behavior, def.limits.text), category: best && bs >= 0.34 ? best.category : '', roles: ['all'] });
  }
  // Day 3 values with their "what this looks like" behaviors, plus values the member used on Day 6 only,
  // each behavior marked with the standard already started from it.
  function valuesInAction(def, answers, related) {
    const a = normalize(def, answers);
    const detail = (related && related.leadership && related.leadership.values_detail) || [];
    const names = uniq([...detail.map(v => v.name), ...a.standards.map(s => s.value).filter(Boolean)].map(n => n.trim())).filter(Boolean);
    const seen = new Set();
    return names.filter(n => { const k = n.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).map(n => {
      const d = detail.find(v => v.name.toLowerCase() === n.toLowerCase());
      const mine = a.standards.filter(s => s.value.toLowerCase() === n.toLowerCase());
      const behaviors = uniq([...(d ? d.looks || [] : []), ...mine.map(s => s.behavior).filter(Boolean)]);
      return { name: d ? d.name : n, definition: d ? d.definition || '' : '', from_day3: !!d,
        behaviors: behaviors.map(b => ({ text: b, from_day3: !!(d && (d.looks || []).includes(b)), standard_id: (mine.find(s => s.behavior === b) || {}).id || null })) };
    });
  }
  function recommendations(def, answers, related) {
    const a = normalize(def, answers);
    const score = {}, why = {};
    const bump = (cat, n, reason) => { score[cat] = (score[cat] || 0) + n; (why[cat] = why[cat] || []).push(reason); };
    for (const id of a.friction.ids) { const f = def.friction.find(x => x.id === id); if (f) for (const c of f.categories) bump(c, 2, f.label); }
    for (const g of (related && related.audit_gaps) || []) for (const c of (def.audit_categories[g] || [])) bump(c, 1, 'Your Day 1 Operations Audit');
    const have = new Set(a.standards.map(s => s.key).filter(Boolean));
    const cats = def.categories.map(c => ({ id: c.id, label: c.label, focus: c.focus, recommended: (score[c.id] || 0) >= 2, score: score[c.id] || 0,
      reasons: uniq(why[c.id] || []), count: a.standards.filter(s => s.category === c.id).length }));
    const stds = def.library.filter(L => !have.has(L.key)).map(L => ({ key: L.key, category: L.category, name: L.name, standard: L.standard, value: L.value,
      matches: L.friction.filter(f => a.friction.ids.includes(f)).map(f => def.friction.find(x => x.id === f).label) }))
      .sort((x, y) => y.matches.length - x.matches.length);
    return { categories: cats, standards: stds };
  }

  // ------------------------------------------------------------ evaluating one standard
  const VAGUE = /\b(better|good|great|properly|appropriate(ly)?|professional(ly)?|timely|asap|quickly|promptly|soon|nice|well|right|efficient(ly)?|effective(ly)?|reasonable|as needed|when possible|try to|best effort|clear(ly)?|positive|high[- ]quality|excellent|happy|satisfied|pleased|smooth(ly)?|fine|okay|judg(e)?ment|common sense)\b/i;
  const ACTION = /\b(communicate|send|post|update|confirm|review|verify|document|record|respond|acknowledge|escalate|complete|submit|follow|deliver|raise|include|notify|tell|share|check|use|log|track|correct|address|provide|give|schedule|ask|report|reply|close|finish|test|file|attach|tag|hand off|flag)\b/i;
  const SPECIFIC = /(\b(before|within|by|after|each|every|at least|no later than|including|with|using|in writing|in \[|the same day|[0-9]+|hours?|days?|deadline|weekly|daily|monthly|checklist|template|log|tracker|system|channel|record|date)\b|\d)/i;
  const OBSERVABLE = /(\b(within|before|by|every|each|no|all|none|zero|on time|on first|without|logged|documented|recorded|posted|sent|acknowledged|completed|confirmed|passes|meets|found|includes?|has|have|reflects?|[0-9]+|hours?|days?|deadline)\b|\d)/i;
  const TIMING = /\b(every|each|whenever|when|before|after|within|daily|weekly|monthly|quarterly|at the start|at the end|as soon as|always|once|per|start of|end of|upon|on receipt|at each)\b/i;
  const LOOSE_TIMING = /\b(as needed|sometimes|occasionally|when possible|if time allows|ad hoc|whenever necessary)\b/i;
  const OWNER_APPROVAL = /\b((needs?|requires?|get|gets|with|await\w*|after|pending)\s+(my|the owner['’]?s?|owner|ceo['’]?s?|founder['’]?s?)\s+(approval|sign[- ]?off|ok)|approved by (me|the owner|the ceo|the founder)|check(s|ed)? with (me|the owner|the ceo)|ask (me|the owner|the ceo)|run (it |them )?(by|past) me|to (me|the owner|the ceo) for (approval|review|sign[- ]?off)|(owner|ceo|founder|i) (approves?|decides?|signs? off|reviews?) (all|every|each))\b/i;
  const ABSOLUTE = /\b(always|never|immediately|24\/7|instantly|at all times|no matter what|every single)\b/i;
  const PROCESS = /\b(tracking system|tracker|checklist|template|guidelines?|process|procedure|sop|workflow|decision log|customer record|project tool|system)\b/i;
  const words = t => String(t || '').trim().split(/\s+/).filter(Boolean).length;
  const quote = t => `“${String(t).replace(/[.\s]+$/, '')}”`;
  const placeholders = t => /\[[^\]]+\]/.test(String(t || ''));
  const toks = t => new Set((String(t || '').toLowerCase().match(/[a-z]{4,}/g) || []).filter(w => !['that', 'this', 'with', 'from', 'their', 'they', 'them', 'have', 'will', 'should', 'when', 'what', 'about', 'every', 'each'].includes(w)));
  function similarity(x, y) { const A = toks(x), B = toks(y); if (!A.size || !B.size) return 0; let n = 0; for (const w of A) if (B.has(w)) n++; return n / Math.min(A.size, B.size); }
  function linkedDecision(s, related) {
    const ds = (related && related.decisions) || [];
    if (s.decision_id) return ds.find(d => d.id === s.decision_id) || null;
    let best = null, bs = 0;
    for (const d of ds) { const sc = similarity(`${s.name} ${s.standard}`, d.name); if (sc > bs && sc >= 0.6) { best = d; bs = sc; } }
    return best;
  }
  const ownerish = (party, related) => party === 'owner' || !!roleList(related).find(r => r.id === party && r.arrangement === 'owner');

  function evaluate(def, s0, related) {
    const s = Object.assign({ name: '', category: '', value: '', behavior: '', standard: '', roles: [], role_other: '', trigger: '', success: '', exception: '', decision_id: null, dismissed: [], key: null }, s0);
    const C = {};
    const set = (id, status, note) => { C[id] = { status, note }; };
    const text = s.standard;
    // Clarity: a specific action someone can take, not an intention.
    if (!text) set('clarity', 'needs_definition', 'No working standard written yet.');
    else if (words(text) < 6 || (VAGUE.test(text) && !SPECIFIC.test(text)) || !ACTION.test(text)) set('clarity', 'needs_definition', 'This reads as an intention rather than an action someone can take.');
    else if (placeholders(text)) set('clarity', 'developing', 'Fill in the details in [brackets] so everyone reads it the same way.');
    else if (SPECIFIC.test(text) && words(text) >= 8) set('clarity', 'well_defined', 'The expectation is specific: what to do and how.');
    else set('clarity', 'developing', 'Clear in intent; add what exactly is done, or by when, so everyone reads it the same way.');
    // Observability: can someone tell whether it was met?
    if (!s.success) set('observability', OBSERVABLE.test(text) && SPECIFIC.test(text) ? 'developing' : 'needs_definition', 'No success criteria yet, so meeting it would be a judgment call.');
    else if (VAGUE.test(s.success) && !OBSERVABLE.test(s.success)) set('observability', 'needs_definition', 'The success criteria still depend on someone’s opinion.');
    else if (OBSERVABLE.test(s.success) && !placeholders(s.success)) set('observability', 'well_defined', 'Someone could check whether this was met without asking you.');
    else set('observability', 'developing', 'Make the success criteria something you could check, such as a time window, a count or a record.');
    // Ownership
    const named = s.roles.filter(r => r !== 'all');
    if (!s.roles.length && !s.role_other) set('ownership', 'needs_definition', 'No one is named as responsible.');
    else if (named.length || s.role_other) set('ownership', 'well_defined', `Responsibility sits with ${rolesText(s, related).join(', ')}.`);
    else set('ownership', /\b(assignment owners?|owners? of|whoever|the person who|the role that)\b/i.test(text) ? 'well_defined' : 'developing',
      /\b(assignment owners?|owners? of|whoever|the person who|the role that)\b/i.test(text) ? 'It applies to everyone, and the standard says who acts in each case.' : 'It applies to everyone. That works for company-wide standards; if one role should uphold it, name that role.');
    // Consistency: defined conditions under which it repeats.
    if (!s.trigger) set('consistency', TIMING.test(text) ? 'developing' : 'needs_definition', 'Say when this applies, so it happens the same way every time.');
    else if (LOOSE_TIMING.test(s.trigger) && !TIMING.test(s.trigger.replace(LOOSE_TIMING, ''))) set('consistency', 'developing', '“As needed” leaves the timing to judgment; name the moment it applies.');
    else if (placeholders(s.trigger)) set('consistency', 'developing', 'Fill in the timing in [brackets].');
    else if (ABSOLUTE.test(`${text} ${s.trigger}`) && !s.exception) set('consistency', 'developing', 'Absolutes like “always” or “immediately” are hard to keep without an exception.');
    else set('consistency', 'well_defined', 'It applies under defined conditions.');
    // Independence: can it be followed without the owner stepping in?
    const d = linkedDecision(s, related);
    const routesToOwner = OWNER_APPROVAL.test(`${text} ${s.exception}`);
    if (routesToOwner && d && (d.level === 'independent' || d.level === 'inform')) set('independence', 'needs_definition', `This sends ${quote(d.name)} to you for approval, but your Day 5 decision rights let ${roleLabel(d.role_id, related) || 'the role'} decide it.`);
    else if (routesToOwner) set('independence', 'developing', 'Following it still requires your approval. If that’s routine, set a limit under which people can act on their own.');
    else if (!s.exception) set('independence', 'developing', 'Say what happens when the standard can’t be met, so people know what to do without asking you.');
    else if (VAGUE.test(s.exception) && !/\b(escalate|to the|notify|tell|ask|inform)\b/i.test(s.exception)) set('independence', 'developing', 'The exception leaves it to judgment; name what to do or who to go to.');
    else if (/\b(me|the owner|ceo|founder)\b/i.test(s.exception) && !/\b(over|above|outside|exceed\w*|beyond|unless)\b/i.test(s.exception)) set('independence', 'developing', 'Every exception comes to you. Consider a role or a limit that handles routine exceptions.');
    else set('independence', 'well_defined', d ? `It can be followed without you; exceptions follow your decision rights for ${quote(d.name)}.` : 'It can be followed without you, with a clear path when it can’t be met.');

    const st = Object.values(C).map(c => c.status);
    const needs = st.filter(x => x === 'needs_definition').length;
    const status = st.every(x => x === 'well_defined') ? 'well_defined' : needs >= 2 || C.clarity.status === 'needs_definition' ? 'needs_definition' : 'developing';
    let explanation = '';
    if (C.clarity.status === 'needs_definition' && text) explanation = `This standard communicates an intention but does not establish an actionable expectation. People may interpret ${quote(text)} differently, which could result in inconsistent work and continued dependence on you to clarify what you meant.`;
    else if (status === 'well_defined') explanation = 'This standard is specific, observable and owned, and it can be followed without you stepping in.';
    else {
      const weak = def.criteria.filter(c => C[c.id].status !== 'well_defined').map(c => c.label.toLowerCase());
      explanation = `This standard has a clear foundation. It would be easier to follow consistently with more ${listJoin(weak)}.`;
    }
    return { criteria: C, status, explanation, suggestion: suggestion(def, s, C, related), decision: d ? { id: d.id, name: d.name, level: d.level } : null };
  }
  const listJoin = xs => xs.length <= 1 ? (xs[0] || '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
  // One suggested improvement, from the library (closest match in the same category) or a fill-in template.
  function suggestion(def, s, C, related) {
    if (C.clarity.status === 'well_defined' && C.observability.status !== 'needs_definition' && C.consistency.status !== 'needs_definition') {
      if (C.observability.status !== 'well_defined' && !s.success) return { id: 'success', field: 'success', text: s.key ? (def.library.find(L => L.key === s.key) || {}).success || '' : '', label: 'Add success criteria' };
      return null;
    }
    if (s.dismissed.includes('standard')) return null;
    const pool = def.library.filter(L => !s.category || L.category === s.category);
    let best = null, bs = 0;
    for (const L of pool) { const sc = similarity(`${s.name} ${s.standard} ${s.behavior}`, `${L.name} ${L.standard} ${L.behavior}`); if (sc > bs) { best = L; bs = sc; } }
    if (best && bs >= 0.25 && best.standard !== s.standard) return { id: 'standard', field: 'standard', text: best.standard, fills: { trigger: best.trigger, success: best.success, exception: best.exception }, label: 'Suggested improvement', from: 'library' };
    if (/communicat/i.test(s.standard) || s.category === 'communication') { const L = def.library.find(x => x.key === 'com_delays'); return { id: 'standard', field: 'standard', text: L.standard, fills: { trigger: L.trigger, success: L.success, exception: L.exception }, label: 'Suggested improvement', from: 'library' }; }
    const t = (s.standard || s.name || 'this').replace(/[.\s]+$/, '');
    return { id: 'standard', field: 'standard', text: `[Role] ${t.charAt(0).toLowerCase()}${t.slice(1)} [by when / how often], [in which channel or record], so that [the result it protects].`, label: 'Suggested structure', placeholder: true };
  }

  // ------------------------------------------------------------ validation & status
  const complete = s => !!(s.name && s.category && s.standard);
  function validateStandard(def, s) {
    const m = [];
    if (!s.name) m.push({ id: 'name', label: 'Give the standard a short name.' });
    if (!s.category) m.push({ id: 'category', label: 'Choose a category.' });
    if (!s.standard) m.push({ id: 'standard', label: 'Write the working standard itself.' });
    return { complete: !m.length, missing: m };
  }
  function validateSubmit(def, answers) {
    const a = normalize(def, answers);
    return a.standards.some(s => s.status === 'saved' && complete(s)) ? { complete: true, missing: [] }
      : { complete: false, missing: [{ id: 'standard', label: 'Save at least one working standard.', step: 'standards' }] };
  }
  function hasAnyAnswer(answers) { const a = answers || {}; return !!((a.standards && a.standards.length) || (a.friction && a.friction.ids && a.friction.ids.length)); }
  function deriveStatus(answers, submittedAt) { return submittedAt ? 'completed' : hasAnyAnswer(answers) ? 'in_progress' : 'not_started'; }
  function progress(def, answers) {
    const a = normalize(def, answers);
    const saved = a.standards.filter(s => s.status === 'saved' && complete(s)).length;
    return { answered: saved, total: Math.max(1, a.standards.length), label: saved ? `${saved} working standard${saved === 1 ? '' : 's'}` : a.standards.length ? `${a.standards.length} draft${a.standards.length === 1 ? '' : 's'}` : a.friction.ids.length ? 'Started' : 'Not started' };
  }

  // ------------------------------------------------------------ organization-level analysis
  function analysis(def, answers, related) {
    const a = normalize(def, answers);
    const saved = a.standards.filter(s => s.status === 'saved' && complete(s));
    const ev = new Map(saved.map(s => [s.id, evaluate(def, s, related)]));
    const F = [];
    const add = (weight, id, kind, x) => F.push(Object.assign({ id, kind, weight }, x));
    const ref = s => ({ kind: 'standard', id: s.id, label: s.name });
    const catLabel = id => (def.categories.find(c => c.id === id) || {}).label || id;
    if (!saved.length) return { findings: [], dashboard: dashboard(def, a, saved, ev, related), next_actions: ['Save your first working standard to see your analysis.'] };

    const ownerDep = saved.filter(s => OWNER_APPROVAL.test(`${s.standard} ${s.exception}`) || (s.roles.length === 1 && s.roles[0] === 'owner' && /\b(approv|decid|review)/i.test(s.standard)));
    const decs = (related && related.decisions) || [];
    const ownerApprovalDecs = decs.filter(d => d.level === 'approval' && ownerish(d.approver, related));
    if (ownerDep.length >= 2 || (ownerDep.length && ownerApprovalDecs.length >= 2)) add(95, 'leadership_dependency', ownerDep.length >= 2 ? 'confirmed' : 'potential', {
      title: 'Leadership dependency',
      what: `${ownerDep.length} of your working standards require you to approve or review routine actions${ownerApprovalDecs.length ? `, and ${ownerApprovalDecs.length} of your Day 5 decisions also need your approval` : ''}. This suggests your business may continue to depend on you for decisions that could otherwise be distributed.`,
      impact: 'Slower execution, more interruptions for you, and limited leadership capacity.',
      action: 'Set approval thresholds and name which routine decisions people can make on their own.',
      evidence: ownerDep.map(ref).concat(ownerApprovalDecs.map(d => ({ kind: 'decision', id: d.id, label: d.name }))) });
    const unowned = saved.filter(s => !s.roles.length && !s.role_other);
    if (unowned.length) add(90, 'no_ownership', 'confirmed', {
      title: 'Expectations without an owner',
      what: `${unowned.length} working standard${unowned.length === 1 ? ' has' : 's have'} no responsible role.`,
      impact: 'When no one is named, people may assume someone else is upholding the standard, and it can fall back to you.',
      action: 'Name the role (or “Everyone”) for each standard.', evidence: unowned.map(ref) });
    const conflicts = saved.filter(s => { const e = ev.get(s.id); return e.criteria.independence.status === 'needs_definition' && e.decision; });
    if (conflicts.length) add(88, 'decision_conflict', 'confirmed', {
      title: 'Standards that conflict with your decision rights',
      what: conflicts.map(s => `${quote(s.name)} requires your approval for ${quote(ev.get(s.id).decision.name)}, which your Day 5 decision rights let the role decide.`).join(' '),
      impact: 'When a standard and a decision right disagree, people tend to follow the stricter one, which can quietly undo the authority you delegated.',
      action: 'Update the standard to match the decision right, or change the decision right if approval really is needed.', evidence: conflicts.map(ref) });
    const vals = (related && related.leadership && related.leadership.values) || [];
    const linked = new Set(saved.map(s => s.value.toLowerCase()).filter(Boolean));
    const untranslated = vals.filter(v => !linked.has(v.toLowerCase()));
    if (vals.length && untranslated.length) add(80, 'values_untranslated', 'confirmed', {
      title: 'Core values without a working standard yet',
      what: `${listJoin(untranslated.map(v => quote(v)))} ${untranslated.length === 1 ? 'is' : 'are'} one of your Day 3 core values but ${untranslated.length === 1 ? 'isn’t' : 'aren’t'} connected to a working standard yet.`,
      impact: 'Values that aren’t translated into behavior tend to stay on the wall: people may agree with them but act on them differently.',
      action: `Write one working standard that shows what ${quote(untranslated[0])} looks like in daily work.`, evidence: untranslated.map(v => ({ kind: 'value', id: v, label: v })) });
    const addressed = new Set(saved.flatMap(s => { const L = def.library.find(x => x.key === s.key); return L ? L.friction : []; }));
    const cats = new Set(saved.map(s => s.category));
    const unaddressed = a.friction.ids.filter(id => id !== 'other' && !addressed.has(id) && !def.friction.find(f => f.id === id).categories.some(c => cats.has(c)));
    if (unaddressed.length) add(85, 'friction_unaddressed', 'confirmed', {
      title: 'Frustrations not yet addressed',
      what: `You said ${listJoin(unaddressed.map(id => quote(def.friction.find(f => f.id === id).label)))}, and none of your saved standards address ${unaddressed.length === 1 ? 'it' : 'them'} yet.`,
      impact: 'Recurring frustrations tend to keep pulling you in until there’s an agreed standard to point to.',
      action: `Add a ${catLabel(def.friction.find(f => f.id === unaddressed[0]).categories[0])} standard for ${quote(def.friction.find(f => f.id === unaddressed[0]).label)}.`,
      evidence: unaddressed.map(id => ({ kind: 'friction', id, label: def.friction.find(f => f.id === id).label })) });
    const intentions = saved.filter(s => ev.get(s.id).criteria.clarity.status === 'needs_definition');
    if (intentions.length) add(87, 'intentions', 'confirmed', {
      title: 'Intentions rather than actions',
      what: `${intentions.length} standard${intentions.length === 1 ? ' describes' : 's describe'} an intention rather than a specific action: ${listJoin(intentions.slice(0, 3).map(s => quote(s.standard)))}.`,
      impact: 'People may interpret these differently, so you may still be asked what they mean.',
      action: 'Rewrite each as an action: who does what, by when, and how you’d know.', evidence: intentions.map(ref) });
    const hard = saved.filter(s => ev.get(s.id).criteria.consistency.status !== 'well_defined');
    if (hard.length) add(70, 'hard_to_maintain', 'potential', {
      title: 'Standards that may be hard to keep consistently',
      what: `${hard.length} standard${hard.length === 1 ? ' doesn’t say' : 's don’t say'} clearly when ${hard.length === 1 ? 'it applies' : 'they apply'}, or rel${hard.length === 1 ? 'ies' : 'y'} on absolutes without an exception.`,
      impact: 'Standards without defined conditions tend to be applied unevenly, especially when people are busy.',
      action: 'Add a trigger or frequency, and an exception for when it can’t be met.', evidence: hard.map(ref) });
    const needsProcess = saved.filter(s => PROCESS.test(`${s.standard} ${s.success}`));
    const noSops = ((related && related.audit_gaps) || []).includes('checklist.written_sops');
    if (needsProcess.length) add(noSops ? 75 : 60, 'process_support', noSops ? 'confirmed' : 'potential', {
      title: 'Standards that rely on a process',
      what: `${needsProcess.length} standard${needsProcess.length === 1 ? ' depends' : 's depend'} on a checklist, system or guideline${noSops ? ', and your Day 1 Operations Audit says written SOPs aren’t in place yet' : ' that may not be documented yet'}.`,
      impact: 'A standard tells people what’s expected; without a documented process, each person may meet it a different way.',
      action: 'Note which process each standard needs. You’ll document them as systems in Week 2.', evidence: needsProcess.map(ref) });
    const blanks = saved.filter(s => [s.standard, s.trigger, s.success, s.exception].some(placeholders));
    if (blanks.length) add(83, 'placeholders', 'confirmed', {
      title: 'Details still to fill in',
      what: `${blanks.length} saved standard${blanks.length === 1 ? ' still has' : 's still have'} details in [brackets], such as ${quote([blanks[0].standard, blanks[0].trigger, blanks[0].success, blanks[0].exception].join(' ').match(/\[[^\]]+\]/)[0])}.`,
      impact: 'Until the blanks are filled in, each person may fill them in differently.',
      action: `Replace the [bracketed] details in ${quote(blanks[0].name)} with what your business actually does.`, evidence: blanks.map(ref) });
    F.sort((x, y) => y.weight - x.weight);
    const next = F.slice(0, 3).map(f => f.action);
    if (!next.length) next.push('Share your Company Working Standards with the people they apply to and ask what’s unclear.');
    return { findings: F, dashboard: dashboard(def, a, saved, ev, related), next_actions: next };
  }
  function dashboard(def, a, saved, ev, related) {
    const byCat = Object.fromEntries(def.categories.map(c => [c.id, saved.filter(s => s.category === c.id).length]));
    const byStatus = Object.fromEntries(def.statuses.map(x => [x.id, saved.filter(s => ev.get(s.id).status === x.id).length]));
    const values = uniq(saved.map(s => s.value).filter(Boolean));
    return { total: saved.length, drafts: a.standards.length - saved.length, by_category: byCat, by_status: byStatus, values,
      all_values: (related && related.leadership && related.leadership.values) || [] };
  }

  // ------------------------------------------------------------ the Company Working Standards document
  function documentData(def, answers, related, dateIso) {
    const a = normalize(def, answers);
    const saved = a.standards.filter(s => s.status === 'saved' && complete(s));
    const an = analysis(def, a, related);
    const detail = (related && related.leadership && related.leadership.values_detail) || [];
    const valueNames = uniq([...detail.map(v => v.name), ...saved.map(s => s.value).filter(Boolean)]);
    return {
      title: def.document.title, company: a.doc.company_name || (related && related.business_name) || '',
      date: dateIso || new Date().toISOString(),
      values: valueNames.map(n => { const d = detail.find(v => v.name.toLowerCase() === n.toLowerCase()); return { name: n, definition: d ? d.definition : '',
        behaviors: uniq([...(d ? d.looks || [] : []), ...saved.filter(s => s.value.toLowerCase() === n.toLowerCase() && s.behavior).map(s => s.behavior)]) }; }),
      categories: def.categories.map(c => ({ id: c.id, label: c.label, standards: saved.filter(s => s.category === c.id).map(s => ({ id: s.id, name: s.name, value: s.value, behavior: s.behavior,
        standard: s.standard, roles: rolesText(s, related), trigger: s.trigger, success: s.success, exception: s.exception })) })).filter(c => c.standards.length),
      insights: an.findings.map(f => ({ title: f.title, kind: f.kind, what: f.what, action: f.action })),
      priorities: a.doc.priorities ? a.doc.priorities.split('\n').map(x => x.replace(/^[-•\d.)\s]+/, '').trim()).filter(Boolean) : an.next_actions,
    };
  }
  function documentText(doc) {
    const L = [];
    if (doc.company) L.push(doc.company.toUpperCase());
    L.push(doc.title, new Date(doc.date).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }), '');
    if (doc.values.length) { L.push('CORE VALUES AND OBSERVABLE BEHAVIORS'); for (const v of doc.values) { L.push(`${v.name}${v.definition ? `: ${v.definition}` : ''}`); for (const b of v.behaviors) L.push(`  • ${b}`); } L.push(''); }
    L.push('WORKING STANDARDS');
    for (const c of doc.categories) {
      L.push('', c.label.toUpperCase());
      for (const s of c.standards) {
        L.push(`${s.name}: ${s.standard}`);
        if (s.roles.length) L.push(`  Responsible: ${s.roles.join(', ')}`);
        if (s.trigger) L.push(`  When: ${s.trigger}`);
        if (s.success) L.push(`  Success: ${s.success}`);
        if (s.exception) L.push(`  Exceptions: ${s.exception}`);
      }
    }
    if (doc.insights.length) { L.push('', 'ORGANIZATIONAL INSIGHTS'); for (const i of doc.insights) L.push(`• ${i.title}${i.kind === 'potential' ? ' (potential)' : ''}: ${i.what}`); }
    if (doc.priorities.length) { L.push('', 'IMPLEMENTATION PRIORITIES'); doc.priorities.forEach((p, n) => L.push(`${n + 1}. ${p}`)); }
    return L.join('\n');
  }

  // ------------------------------------------------------------ results & shared data
  function computeResults(def, answers, context, related) {
    const a = normalize(def, answers);
    const an = analysis(def, a, related);
    const saved = a.standards.filter(s => s.status === 'saved' && complete(s));
    return { total: saved.length, by_category: an.dashboard.by_category, by_status: an.dashboard.by_status, values: an.dashboard.values, findings: an.findings.map(f => ({ id: f.id, kind: f.kind })) };
  }
  function resultLabel(results) { const n = results ? results.total || 0 : 0; return n ? `${n} working standard${n === 1 ? '' : 's'}` : null; }
  // For the Day 7 Business Architecture Blueprint, Week 2 systems and Week 3 scorecards: stable IDs, structured fields.
  function blueprintSection(def, answers, results, related) {
    const a = normalize(def, answers);
    const an = analysis(def, a, related);
    return {
      tool_id: def.id, tool_version: def.version, company_name: a.doc.company_name || null,
      standards: a.standards.filter(s => s.status === 'saved' && complete(s)).map(s => {
        const e = evaluate(def, s, related);
        return { id: s.id, name: s.name, category: s.category, value: s.value || null, behavior: s.behavior, standard: s.standard, roles: s.roles, role_names: rolesText(s, related),
          trigger: s.trigger, success: s.success, exception: s.exception, decision_id: e.decision ? e.decision.id : null, definition_status: e.status,
          criteria: Object.fromEntries(Object.entries(e.criteria).map(([k, v]) => [k, v.status])), needs_process: PROCESS.test(`${s.standard} ${s.success}`) };
      }),
      friction: a.friction, findings: an.findings.map(f => ({ id: f.id, kind: f.kind, title: f.title, what: f.what, action: f.action, evidence: f.evidence })),
      next_actions: an.next_actions, priorities: documentData(def, a, related).priorities,
    };
  }

  // ------------------------------------------------------------ AI (host-provided): a stronger version of one standard; a write-up of the findings
  function assistValid(answers, ask) { return !!(answers && answers.standards && answers.standards.some(s => s.id === ask.target_id)); }
  function assistPrompt(def, answers, req, related) {
    const a = normalize(def, answers);
    const s = a.standards.find(x => x.id === req.target_id);
    if (!s || req.action !== 'improve') return null;
    const e = evaluate(def, s, related);
    const system = `You are an experienced operations strategist helping a small-business owner write a working standard: a specific, observable expectation people can follow without asking the owner.
Rules: use only facts in the JSON. Never invent tools, channels, numbers, names or deadlines; put unknown specifics in [square brackets]. Keep the owner's intent. One sentence per field. Plain, warm, professional English.`;
    const prompt = `Rewrite this working standard so it is clear, observable, owned, consistent and can be followed without the owner. The evaluation below says what is weak.
JSON:\n${JSON.stringify({ business: (related && related.business_name) || null, standard: { name: s.name, category: s.category, value: s.value, behavior: s.behavior, standard: s.standard, responsible: rolesText(s, related), trigger: s.trigger, success: s.success, exception: s.exception },
  evaluation: Object.fromEntries(Object.entries(e.criteria).map(([k, v]) => [k, `${v.status}: ${v.note}`])), roles: roleList(related).map(r => r.title), decisions: ((related && related.decisions) || []).map(d => d.standard || d.name) })}`;
    const schema = { type: 'object', additionalProperties: false, required: ['standard', 'trigger', 'success', 'exception', 'note'], properties: {
      standard: { type: 'string' }, trigger: { type: 'string' }, success: { type: 'string' }, exception: { type: 'string' }, note: { type: 'string' } } };
    return { system, prompt, schema };
  }
  function cleanAssist(def, answers, req, reply) {
    if (!reply || typeof reply.standard !== 'string' || !reply.standard.trim()) return { suggestions: [], note: '', source: 'ai' };
    const L = def.limits.text;
    const fills = {};
    for (const k of ['trigger', 'success', 'exception']) if (typeof reply[k] === 'string' && reply[k].trim()) fills[k] = str(reply[k], L);
    return { suggestions: [{ id: 'standard', field: 'standard', text: str(reply.standard, L), fills, label: 'Suggested improvement', from: 'ai', placeholder: /\[[^\]]+\]/.test(reply.standard) }], note: str(reply.note, 300), source: 'ai' };
  }
  function assistLocal(def, answers, req, related) {
    const a = normalize(def, answers);
    const s = a.standards.find(x => x.id === req.target_id);
    if (!s) return { suggestions: [], note: '', source: 'library' };
    const sg = suggestion(def, Object.assign({}, s, { dismissed: [] }), evaluate(def, s, related).criteria, related);
    return { suggestions: sg ? [sg] : [], note: sg ? '' : 'This standard is already well defined.', source: 'library' };
  }
  function findingsSig(an) { const t = JSON.stringify(an.findings.map(f => [f.id, f.what])); let h = 5381; for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) >>> 0; return h.toString(36); }
  function synthesisPrompt(def, answers, related) {
    const an = analysis(def, answers, related);
    if (!an.findings.length) return null;
    const system = `You are an experienced operations strategist writing for a small-business owner about their working standards.
Use only the findings provided. Never invent problems, people, numbers or facts. Keep "confirmed" findings as facts about what they wrote and "potential" findings as possibilities ("may", "can"). No industry benchmarks. Two or three sentences each.`;
    const prompt = `Findings (JSON):\n${JSON.stringify(an.findings.map(f => ({ id: f.id, kind: f.kind, title: f.title, what: f.what, evidence: f.evidence.map(e => e.label) })))}\nWrite "summary" (3 sentences) and, per finding id, "implications" (the operational consequence) and "recommendations" (a practical improvement).`;
    const item = { type: 'object', additionalProperties: false, required: ['finding_id', 'text'], properties: { finding_id: { type: 'string' }, text: { type: 'string' } } };
    const schema = { type: 'object', additionalProperties: false, required: ['summary', 'implications', 'recommendations'], properties: { summary: { type: 'string' }, implications: { type: 'array', items: item }, recommendations: { type: 'array', items: item } } };
    return { system, prompt, schema, sig: findingsSig(an) };
  }

  // Fact-check for AI wording: drop any text that adds numbers not in the findings, claims outside evidence
  // (research, statistics, benchmarks, experts) or says a documented plan is already done.
  const AI_OUTSIDE = /\b(research|studies|study|surveys?|data)\s+(shows?|suggests?|finds?|found|indicates?|proves?)\b|\baccording to\b|\bstatistic(s|ally)?\b|\bon average\b|\bindustry (average|benchmark|standard)s?\b|\bbenchmarks?\b|\bexperts? (say|agree|recommend)\b|\b(most|many|the majority of|\d+% of) (businesses|companies|owners|leaders|founders|organizations)\b|\bproven\b|\bscientific/i;
  const AI_DONE = /\byou(’|')?ve (already )?(implemented|rolled out|put in place|transformed|eliminated|fixed|solved)\b|\byou have (already )?(implemented|rolled out|put in place|transformed|eliminated|fixed|solved)\b/i;
  function aiGrounded(sourceJson) {
    const known = new Set((String(sourceJson).match(/\d+(?:\.\d+)?/g) || []).map(n => String(Number(n))));
    return t => !AI_OUTSIDE.test(t) && !AI_DONE.test(t) && (String(t).match(/\d+(?:\.\d+)?/g) || []).every(n => known.has(String(Number(n))));
  }
  function cleanSynthesis(def, answers, related, reply) {
    const an = analysis(def, answers, related);
    const ids = new Set(an.findings.map(f => f.id));
    if (!reply || typeof reply.summary !== 'string') return null;
    const ok = aiGrounded(JSON.stringify(an));
    const pick = list => Object.fromEntries(arr(list).filter(x => x && ids.has(x.finding_id) && typeof x.text === 'string' && ok(x.text)).map(x => [x.finding_id, para(x.text, 800)]));
    return { sig: findingsSig(an), summary: ok(reply.summary) ? para(reply.summary, 1500) : '', implications: pick(reply.implications), recommendations: pick(reply.recommendations), generated_at: new Date().toISOString() };
  }

  function checkDefinition(def) {
    const p = [];
    if (def.id !== TOOL_ID) p.push('id');
    if (def.schema_version !== SCHEMA_VERSION) p.push('schema_version');
    const cats = new Set(def.categories.map(c => c.id));
    const fr = new Set(def.friction.map(f => f.id));
    for (const L of def.library) { if (!cats.has(L.category)) p.push(`library ${L.key} category`); for (const f of L.friction) if (!fr.has(f)) p.push(`library ${L.key} friction ${f}`); }
    for (const c of def.categories) if (def.library.filter(L => L.category === c.id).length < 4) p.push(`category ${c.id} library`);
    if (new Set(def.library.map(L => L.key)).size !== def.library.length) p.push('duplicate keys');
    return p;
  }

  return { TOOL_ID, SCHEMA_VERSION, uid, normalize, blankStandard, fromLibrary, fromBehavior, valuesInAction, recommendations, evaluate, validateStandard, validateSubmit, hasAnyAnswer, deriveStatus, progress,
    analysis, documentData, documentText, computeResults, resultLabel, blueprintSection, rolesText, roleLabel, roleList, findingsSig,
    assistValid, assistPrompt, cleanAssist, assistLocal, synthesisPrompt, cleanSynthesis, checkDefinition, complete };
});
