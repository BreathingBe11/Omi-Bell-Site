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
      insights: insights(def, a, contextId),
    };
  }

  // ---------------------------------------------------------------- insights
  // "What Your Answers Reveal": interpretation rules that connect answers across
  // the checklist and the Clarity Check. A checklist No/Partly is a gap; a clarity
  // answer worth 1–2 is a gap and 3 is a reported strength. Not applicable yet
  // and skipped questions never count. Deterministic: same answers, same result.
  function pred(def, a, p, trig) {
    if (p.all) { const t = []; for (const q of p.all) if (!pred(def, a, q, t)) return false; trig.push(...t); return true; }
    if (p.any) { let ok = false; for (const q of p.any) { const t = []; if (pred(def, a, q, t)) { ok = true; trig.push(...t); } } return ok; }
    if (p.atLeast) { let n = 0; const t = []; for (const q of p.of) { const tt = []; if (pred(def, a, q, tt)) { n++; t.push(...tt); } } if (n >= p.atLeast) { trig.push(...t); return true; } return false; }
    const ref = p.gap || p.yes || p.strong;
    const [sec, id] = ref.split('.');
    let ok = false;
    if (sec === 'checklist') {
      const v = itemState(def, a, id) === 'open' ? a.checklist[id] : undefined;
      ok = p.gap ? (v === 'no' || v === 'partly') : p.yes ? v === 'yes' : false;
    } else {
      const q = clarityQuestions(def).find(x => x.id === id);
      const o = q && q.options.find(x => x.id === a.clarity[id]);
      ok = !!o && (p.gap ? o.points <= 2 : p.strong ? o.points === 3 : false);
    }
    if (ok) trig.push(ref);
    return ok;
  }

  // "What we saw", built only from the participant's own answers.
  function evidence(def, a, refs) {
    const items = Object.fromEntries(checklistItems(def).map(i => [i.id, i]));
    const by = { yes: [], partly: [], no: [] };
    const quotes = [];
    for (const ref of refs) {
      const [sec, id] = ref.split('.');
      if (sec === 'checklist') { const v = a.checklist[id]; if (by[v]) by[v].push(items[id].label); }
      else {
        const q = clarityQuestions(def).find(x => x.id === id);
        const o = q.options.find(x => x.id === a.clarity[id]);
        if (o) quotes.push(`For ${q.label.toLowerCase()}, you chose: “${o.text}”`);
      }
    }
    const out = [];
    if (by.yes.length) out.push(`You answered Yes for ${joinList(by.yes)}.`);
    if (by.partly.length) out.push(`You answered Partly for ${joinList(by.partly)}.`);
    if (by.no.length) out.push(`You answered No for ${joinList(by.no)}.`);
    return out.concat(quotes).join(' ');
  }
  function joinList(items) {
    if (items.length <= 1) return items.join('');
    if (items.length === 2) return `${items[0]} and ${items[1]}`;
    return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
  }

  // Which insights to show: one lead and up to two supporting. Within an issue the
  // most specific rule wins; a combined rule also covers the issues it sequences.
  function insights(def, answers, contextId) {
    const I = def.insights;
    if (!I) return null;
    const a = normalize(def, answers);
    const ctx = contextFor(def, contextId);
    const clarity = clarityScore(def, a);
    const matched = [];
    for (const r of I.rules) { const t = []; if (pred(def, a, r.when, t)) matched.push({ rule: r, triggers: [...new Set(t)] }); }
    const rank = (x, y) => (y.rule.specificity - x.rule.specificity) || (y.rule.weight - x.rule.weight) || (y.triggers.length - x.triggers.length);
    const best = new Map();
    for (const m of matched.slice().sort(rank)) if (!best.has(m.rule.issue)) best.set(m.rule.issue, m);
    const ordered = [...best.values()].sort((x, y) => (y.rule.weight - x.rule.weight) || (y.triggers.length - x.triggers.length));
    const covered = new Set();
    let shown = [];
    for (const m of ordered) {
      if (covered.has(m.rule.issue)) continue;
      shown.push(m);
      covered.add(m.rule.issue);
      for (const c of m.rule.covers || []) covered.add(c);
    }
    shown = shown.slice(0, I.max_shown || 3);
    let kind = 'rules';
    if (!shown.length) {
      const list = gaps(def, a);
      if (list.length) {
        // No combination matched: explain the most important single gap and give one test.
        const top = list.find(g => g.severity === 'high') || list[0];
        const [fid, fb] = Object.entries(I.fallbacks).find(([, f]) => f.items.includes(top.ref)) || [];
        if (fb) {
          const refs = list.map(g => g.ref).filter(r => fb.items.includes(r));
          shown = [{ rule: Object.assign({ id: `fallback_${fid}`, issue: fid }, fb), triggers: refs }];
          kind = 'fallback';
        }
      } else {
        const strong = clarity.responses.filter(r => r.points === 3).map(r => `clarity.${r.id}`);
        shown = [{ rule: Object.assign({ issue: 'strength' }, I.strength), triggers: strong }];
        kind = 'strength';
      }
    }
    const fill = (t, v) => String(t || '').replace(/\{(\w+)\}/g, (_, k) => (v[k] === undefined ? '' : v[k]));
    const items = shown.map((m, i) => {
      const r = m.rule;
      const strongSaw = kind === 'strength' && m.triggers.length
        ? `You chose the clearest answer for ${joinList(m.triggers.map(t => clarityQuestions(def).find(q => `clarity.${q.id}` === t).label.toLowerCase()))}, and every checklist item that applies to you is in place.` : '';
      return {
        id: r.id, role: i === 0 ? 'lead' : 'supporting', title: r.title,
        saw: kind === 'strength' ? (strongSaw || 'Every checklist item that applies to you is in place.') : evidence(def, a, m.triggers),
        creating: r.creating, check: r.check, start: r.start,
        connects: r.followup ? (ctx.id === 'reset' ? r.followup_note || '' : '') : (ctx.id === 'reset' && r.days && I.connects.reset ? fill(I.connects.reset, { days: r.days }) : ''),
        day_numbers: ctx.id === 'reset' ? (r.day_numbers || []) : [],
        triggers: m.triggers,
      };
    });
    return {
      version: I.version, heading: I.heading, labels: I.labels,
      intro: clarity.complete ? fill(I.intro, { total: clarity.total, max: clarity.max }) : '',
      kind, items,
      matched: matched.map(m => ({ id: m.rule.id, triggers: m.triggers })),
      shown: items.map(x => x.id),
    };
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
    computeResults, validFocus, checkDefinition, insights };
});
