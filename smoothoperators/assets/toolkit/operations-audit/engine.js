/* Omi Toolkit · Operations Audit engine (schema version 1).
   Pure functions shared by the browser player and the server, so a saved
   response is always read and scored against the definition version the
   participant saw. No DOM, no network, no dependencies.

   Answers shape: { checklist: { <item_id>: <option_id> }, clarity: { <question_id>: <option_id> } } */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.OmiToolkit = root.OmiToolkit || {};
    root.OmiToolkit.engines = root.OmiToolkit.engines || {};
    root.OmiToolkit.engines['operations-audit'] = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const TOOL_ID = 'operations-audit';
  const SCHEMA_VERSION = 1;
  const STATUSES = ['not_started', 'in_progress', 'completed'];

  const section = (def, id) => def.sections.find(s => s.id === id);
  const own = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);

  function checklistItems(def) {
    const s = section(def, 'checklist');
    return s.areas.flatMap(a => a.items.map(i => Object.assign({}, i, { area: a.id, area_title: a.title })));
  }
  function clarityQuestions(def) { return section(def, 'clarity').questions; }

  // Options a checklist item accepts. "Not applicable yet" only where the item allows it.
  function optionsFor(def, item) {
    return section(def, 'checklist').options.filter(o => !o.only_when_allowed || (item.not_applicable && item.not_applicable.allowed));
  }

  // 'open' | 'pending' (waits on another answer) | 'excluded' (automatically skipped)
  function itemState(def, answers, itemOrId) {
    const item = typeof itemOrId === 'string' ? checklistItems(def).find(i => i.id === itemOrId) : itemOrId;
    const c = item && item.condition;
    if (!c) return 'open';
    const dep = answers && answers.checklist ? answers.checklist[c.depends_on] : undefined;
    if (c.exclude_when.includes(dep)) return 'excluded';
    if (c.show_when.includes(dep)) return 'open';
    return 'pending';
  }

  // Keeps only valid answers and applies the conditional rule: when a question
  // is excluded or pending its old answer is dropped, so reopening it needs a fresh selection.
  function normalize(def, raw) {
    const out = { checklist: {}, clarity: {} };
    const a = raw && typeof raw === 'object' ? raw : {};
    const cl = a.checklist && typeof a.checklist === 'object' ? a.checklist : {};
    const items = checklistItems(def);
    for (const item of items) {
      const v = cl[item.id];
      if (typeof v === 'string' && optionsFor(def, item).some(o => o.id === v)) out.checklist[item.id] = v;
    }
    for (const item of items) if (item.condition && itemState(def, out, item) !== 'open') delete out.checklist[item.id];
    const ca = a.clarity && typeof a.clarity === 'object' ? a.clarity : {};
    for (const q of clarityQuestions(def)) {
      const v = ca[q.id];
      if (typeof v === 'string' && q.options.some(o => o.id === v)) out.clarity[q.id] = v;
    }
    return out;
  }

  function validateSection(def, answers, sectionId) {
    const a = normalize(def, answers);
    const missing = [];
    if (sectionId === 'checklist') {
      for (const item of checklistItems(def)) {
        const st = itemState(def, a, item);
        if (st === 'open' && !own(a.checklist, item.id)) missing.push(item.id);
      }
    } else if (sectionId === 'clarity') {
      for (const q of clarityQuestions(def)) if (!own(a.clarity, q.id)) missing.push(q.id);
    } else throw new Error(`Unknown section: ${sectionId}`);
    return { section: sectionId, complete: missing.length === 0, missing };
  }

  function hasAnyAnswer(answers) {
    return !!answers && (Object.keys(answers.checklist || {}).length + Object.keys(answers.clarity || {}).length) > 0;
  }
  function deriveStatus(answers, submittedAt) {
    if (submittedAt) return 'completed';
    return hasAnyAnswer(answers) ? 'in_progress' : 'not_started';
  }

  const PLAIN = [['yes', 'in place'], ['partly', 'partial'], ['no', 'missing'], ['not_applicable_yet', 'not applicable yet'], ['excluded', 'skipped'], ['unanswered', 'unanswered']];
  function plainCounts(counts) {
    const parts = PLAIN.filter(([k]) => counts[k]).map(([k, w]) => `${counts[k]} ${w}`);
    return parts.length ? parts.join(', ') : 'No questions';
  }

  function checklistSummary(def, answers) {
    const a = normalize(def, answers);
    const s = section(def, 'checklist');
    const zero = () => ({ yes: 0, partly: 0, no: 0, not_applicable_yet: 0, excluded: 0, unanswered: 0 });
    const total = { earned: 0, possible: 0, counts: zero() };
    const areas = s.areas.map(area => {
      const out = { id: area.id, title: area.title, earned: 0, possible: 0, counts: zero(), items: [] };
      for (const raw of area.items) {
        const item = Object.assign({}, raw, { area: area.id });
        const st = itemState(def, a, item);
        const ans = a.checklist[item.id];
        let status;
        if (st === 'excluded') status = 'excluded';
        else if (ans) status = ans;
        else status = 'unanswered';
        const opt = ans ? s.options.find(o => o.id === ans) : null;
        const points = opt && typeof opt.points === 'number' ? opt.points : null;
        const applicable = status !== 'excluded' && status !== 'not_applicable_yet';
        if (applicable) out.possible += 2;
        if (points !== null) out.earned += points;
        out.counts[status]++;
        out.items.push({ id: item.id, label: item.label, question: item.question, status, answer: ans || null,
          answer_label: opt ? opt.label : null, points, points_possible: applicable ? 2 : 0, pending: st === 'pending' });
      }
      out.summary = `${area.title} · ${plainCounts(out.counts)}`;
      total.earned += out.earned; total.possible += out.possible;
      for (const k of Object.keys(total.counts)) total.counts[k] += out.counts[k];
      return out;
    });
    total.summary = plainCounts(total.counts);
    return { areas, total };
  }

  function clarityScore(def, answers) {
    const a = normalize(def, answers);
    const qs = clarityQuestions(def);
    let total = 0;
    const responses = qs.map(q => {
      const opt = q.options.find(o => o.id === a.clarity[q.id]) || null;
      if (opt) total += opt.points;
      return { id: q.id, label: q.label, question: q.question, option_id: opt ? opt.id : null, text: opt ? opt.text : null, points: opt ? opt.points : null };
    });
    const max = qs.reduce((n, q) => n + Math.max(...q.options.map(o => o.points)), 0);
    const min = qs.reduce((n, q) => n + Math.min(...q.options.map(o => o.points)), 0);
    return { total, min, max, complete: responses.every(r => r.option_id), responses };
  }

  function profileFor(def, total, contextId) {
    const p = def.profiles.find(x => total >= x.min && total <= x.max);
    if (!p) return null;
    const ctx = contextFor(def, contextId);
    const description = ctx.profile_descriptions && ctx.profile_descriptions[p.id] ? ctx.profile_descriptions[p.id] : p.description;
    return { id: p.id, name: p.name, min: p.min, max: p.max, description };
  }

  function contextFor(def, contextId) {
    const r = def.recommendations;
    const id = contextId && r.contexts[contextId] ? contextId : r.default_context;
    return Object.assign({ id }, r.contexts[id]);
  }

  // Flagged gaps in audit order: checklist No/Partly, clarity 1/2-point answers.
  function gaps(def, answers) {
    const a = normalize(def, answers);
    const f = def.flags;
    const out = [];
    let index = 0;
    const cs = section(def, 'checklist');
    for (const item of checklistItems(def)) {
      index++;
      if (itemState(def, a, item) !== 'open') continue;
      const v = a.checklist[item.id];
      const sev = f.checklist.high.includes(v) ? 'high' : f.checklist.low.includes(v) ? 'low' : null;
      if (sev) out.push({ section: 'checklist', item: item.id, ref: `checklist.${item.id}`, label: item.label, question: item.question,
        area: item.area_title, answer: v, answer_label: cs.options.find(o => o.id === v).label, severity: sev, index });
    }
    for (const q of clarityQuestions(def)) {
      index++;
      const opt = q.options.find(o => o.id === a.clarity[q.id]);
      if (!opt) continue;
      const sev = f.clarity.high_points.includes(opt.points) ? 'high' : f.clarity.low_points.includes(opt.points) ? 'low' : null;
      if (sev) out.push({ section: 'clarity', item: q.id, ref: `clarity.${q.id}`, label: q.label, question: q.question,
        area: 'Clarity Check', answer: opt.id, answer_label: opt.text, points: opt.points, severity: sev, index });
    }
    return out;
  }

  // Groups gaps by deliverable. Groups with a No or 1-point answer first, then the rest;
  // ties by group order (week), then the earliest flagged question in audit order.
  function recommendations(def, answers, contextId) {
    const ctx = contextFor(def, contextId);
    const all = gaps(def, answers);
    const groups = ctx.groups.map(g => {
      const list = all.filter(x => g.items.includes(x.ref));
      return { id: g.id, label: g.label, order: g.order, gaps: list,
        has_high: list.some(x => x.severity === 'high'), first_index: list.length ? Math.min(...list.map(x => x.index)) : Infinity };
    }).filter(g => g.gaps.length);
    groups.sort((x, y) => (y.has_high - x.has_high) || (x.order - y.order) || (x.first_index - y.first_index));
    return { context: ctx.id, heading: ctx.heading, intro: ctx.intro || '', groups: groups.slice(0, ctx.max || 3).map(clean), all_groups: groups.map(clean) };
    function clean(g) { return { id: g.id, label: g.label, order: g.order, has_high: g.has_high, gaps: g.gaps }; }
  }

  function computeResults(def, answers, contextId) {
    const a = normalize(def, answers);
    const clarity = clarityScore(def, a);
    const list = gaps(def, a);
    return {
      tool_id: def.id, tool_version: def.version, schema_version: def.schema_version, context: contextFor(def, contextId).id,
      definition_text: def.definition_text,
      profile: clarity.complete ? profileFor(def, clarity.total, contextId) : null,
      clarity,
      checklist: checklistSummary(def, a),
      gaps: list,
      no_gaps: list.length === 0,
      recommendations: recommendations(def, a, contextId),
    };
  }

  // Plain-language analysis of the results: why this profile, the main patterns
  // in the gaps (grouped like the recommendations), what's working, and where
  // to start. Deterministic: the same answers always give the same text.
  function joinList(items) {
    if (items.length <= 1) return items.join('');
    if (items.length === 2) return `${items[0]} and ${items[1]}`;
    return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
  }
  const fill = (t, vars) => String(t || '').replace(/\{(\w+)\}/g, (_, k) => (vars[k] === undefined ? '' : vars[k]));
  function analysis(def, answers, contextId) {
    const A = def.analysis;
    if (!A) return null;
    const a = normalize(def, answers);
    const clarity = clarityScore(def, a);
    const sum = checklistSummary(def, a);
    const rec = recommendations(def, a, contextId);
    const ctx = contextFor(def, contextId);
    const profile = clarity.complete ? profileFor(def, clarity.total, contextId) : null;

    // Why this profile: the Clarity Check answers, strongest first.
    const by = pts => clarity.responses.filter(r => r.points === pts).map(r => r.label);
    const lower = s => s.charAt(0).toLowerCase() + s.slice(1);
    const parts = [];
    if (by(3).length) parts.push(fill(A.clarity_levels['3'], { list: joinList(by(3).map(lower)) }));
    if (by(2).length) parts.push(fill(A.clarity_levels['2'], { list: joinList(by(2)) }));
    if (by(1).length) parts.push(fill(A.clarity_levels['1'], { list: joinList(by(1)) }));
    const c = sum.total.counts;
    const applicable = c.yes + c.partly + c.no + c.unanswered;
    const checklistLine = `On the Operations Checklist, ${c.yes} of ${applicable} foundations are fully in place${c.partly ? `, ${c.partly} ${c.partly === 1 ? 'is' : 'are'} partly there` : ''}${c.no ? `, and ${c.no} ${c.no === 1 ? 'is' : 'are'} missing` : ''}.`;
    const summary = profile
      ? `You scored ${clarity.total} of ${clarity.max} on the Clarity Check, which makes you a ${profile.name}. ${parts.join(' ')} ${checklistLine}`
      : `${parts.join(' ')} ${checklistLine}`;

    // Patterns: one paragraph per group with gaps, most urgent first (same order as the recommendations).
    const themes = rec.all_groups.slice(0, 3).map(g => {
      const t = A.themes[g.id] || {};
      const evidence = g.gaps.map(x => `${x.label} (${x.section === 'checklist' ? (x.answer === 'no' ? 'missing' : 'partly in place') : x.severity === 'high' ? 'decided in the moment' : 'partly there'})`);
      return { id: g.id, title: t.title || g.label, text: g.has_high ? t.high : t.low, evidence: `In your answers: ${joinList(evidence)}.` };
    });

    const flaggedGroups = new Set(rec.all_groups.map(g => g.id));
    const strong = ctx.groups.filter(g => !flaggedGroups.has(g.id)).map(g => (A.themes[g.id] || {}).strength).filter(Boolean);
    const strengths = strong.length && themes.length ? fill(A.strengths, { list: joinList(strong) }) : '';
    const first = rec.groups[0] ? rec.groups[0].label : '';
    const closing = rec.groups.length ? fill(A.closing[ctx.id] || A.closing.standalone, { first }) : A.closing.none;
    return { heading: A.heading, summary: summary.trim(), themes, strengths, closing };
  }

  // A focus gap must be one of the participant's flagged items.
  function validFocus(def, answers, focus) {
    if (focus === null || focus === undefined) return null;
    if (!focus || typeof focus !== 'object') return false;
    const g = gaps(def, answers).find(x => x.section === focus.section && x.item === focus.item);
    return g ? { section: g.section, item: g.item, label: g.label } : false;
  }

  // Basic integrity checks for a definition file (used by tests and hosts on load).
  function checkDefinition(def) {
    const problems = [];
    if (def.id !== TOOL_ID) problems.push('id must be operations-audit');
    if (def.schema_version !== SCHEMA_VERSION) problems.push('schema_version must be 1');
    if (!Number.isInteger(def.version)) problems.push('version must be an integer');
    const ids = new Set();
    for (const i of checklistItems(def)) { if (ids.has(i.id)) problems.push(`duplicate item ${i.id}`); ids.add(i.id); }
    const refs = new Set([...checklistItems(def).map(i => `checklist.${i.id}`), ...clarityQuestions(def).map(q => `clarity.${q.id}`)]);
    for (const [cid, c] of Object.entries(def.recommendations.contexts)) {
      for (const g of c.groups) for (const r of g.items) if (!refs.has(r)) problems.push(`${cid}/${g.id}: unknown item ${r}`);
    }
    const c = clarityScore(def, {});
    for (let t = c.min; t <= c.max; t++) if (!def.profiles.find(p => t >= p.min && t <= p.max)) problems.push(`no profile for score ${t}`);
    return problems;
  }

  return { TOOL_ID, SCHEMA_VERSION, STATUSES, checklistItems, clarityQuestions, optionsFor, itemState, normalize, validateSection,
    deriveStatus, hasAnyAnswer, checklistSummary, plainCounts, clarityScore, profileFor, contextFor, gaps, recommendations,
    computeResults, validFocus, checkDefinition, analysis };
});
