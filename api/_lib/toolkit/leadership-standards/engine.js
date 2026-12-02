/* Omi Toolkit · Leadership Standards Builder engine (schema version 1).
   Pure functions shared by the browser player and the server.
   - Original answers (how things work today vs. how they should work) are kept
     separate from generated drafts and from what the participant edited/approved.
   - The philosophy and value drafts are assembled from written building blocks
     using INTENDED practices; the analysis uses CURRENT practices. Nothing is invented.

   Answers shape:
   { q: { <question id>: { current, current_other, ideal, ideal_other } }   (communication: arrays)
     commitments: { ids: [], other }, expectations: { ids: [], other }, intention: { can, without },
     philosophy: { text, edited, variant, approved },
     values: [{ id, name, custom, definition, definition_edited, definition_approved,
                standards: { looks: [], not: [], commitment, variant, edited, approved } }],
     doc: { business_name, decision_principles, comm_principles } } */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.OmiToolkit = root.OmiToolkit || {};
    root.OmiToolkit.engines = root.OmiToolkit.engines || {};
    root.OmiToolkit.engines['leadership-standards'] = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TOOL_ID = 'leadership-standards';
  const SCHEMA_VERSION = 1;
  const ID_RE = /^[a-z0-9_-]{1,40}$/;
  const str = (v, max) => (typeof v === 'string' ? v.replace(/\u0000/g, '').trim().slice(0, max) : '');
  const lines = (v, max, n) => (Array.isArray(v) ? v.map(x => str(x, max)).slice(0, n) : []);
  const lower = s => (/^[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);
  function joinList(items) {
    if (items.length <= 1) return items.join('');
    if (items.length === 2) return `${items[0]} and ${items[1]}`;
    return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
  }
  const PRACTICE_QS = ['decisions', 'mistakes', 'delegation', 'communication', 'accountability', 'conflict', 'pressure'];
  const qdef = (def, id) => def.questions.find(q => q.id === id);
  const optIds = q => q.options.map(o => o.id).concat('other');

  // ------------------------------------------------------------ normalize
  function normalize(def, raw) {
    const a = raw && typeof raw === 'object' ? raw : {};
    const L = def.limits;
    const q = {};
    for (const id of PRACTICE_QS) {
      const Q = qdef(def, id);
      const r = a.q && a.q[id] && typeof a.q[id] === 'object' ? a.q[id] : {};
      const ok = optIds(Q);
      const one = v => (ok.includes(v) ? v : '');
      const many = v => (Array.isArray(v) ? [...new Set(v.filter(x => ok.includes(x)))] : (ok.includes(v) ? [v] : []));
      const cur = Q.multi_current ? many(r.current) : one(r.current);
      const idl = Q.multi_ideal ? many(r.ideal) : one(r.ideal);
      const hasOther = x => (Array.isArray(x) ? x.includes('other') : x === 'other');
      q[id] = { current: cur, current_other: hasOther(cur) ? str(r.current_other, L.text) : '', ideal: idl, ideal_other: hasOther(idl) ? str(r.ideal_other, L.text) : '' };
    }
    const pick = (id, r) => {
      const Q = qdef(def, id);
      const ok = optIds(Q);
      const o = r && typeof r === 'object' ? r : {};
      const ids = Array.isArray(o.ids) ? [...new Set(o.ids.filter(x => ok.includes(x)))].slice(0, Q.max) : [];
      return { ids, other: ids.includes('other') ? str(o.other, L.text) : '' };
    };
    const it = a.intention && typeof a.intention === 'object' ? a.intention : {};
    const ph = a.philosophy && typeof a.philosophy === 'object' ? a.philosophy : {};
    const bank = new Map(def.values_bank.map(v => [v.id, v]));
    const seen = new Set();
    const values = [];
    for (const v of Array.isArray(a.values) ? a.values.slice(0, L.values_max) : []) {
      if (!v || typeof v !== 'object' || typeof v.id !== 'string' || !ID_RE.test(v.id) || seen.has(v.id)) continue;
      const custom = !bank.has(v.id);
      if (custom && !/^c_/.test(v.id)) continue;
      seen.add(v.id);
      const name = custom ? str(v.name, 40) : bank.get(v.id).name;
      const s = v.standards && typeof v.standards === 'object' ? v.standards : {};
      values.push({
        id: v.id, name, custom,
        definition: str(v.definition, L.text), definition_edited: v.definition_edited === true, definition_approved: v.definition_approved === true,
        standards: { looks: lines(s.looks, L.line, L.lines), not: lines(s.not, L.line, L.lines), commitment: str(s.commitment, L.text),
          variant: Number.isInteger(s.variant) && s.variant >= 0 ? s.variant % 12 : 0, edited: s.edited === true, approved: s.approved === true },
      });
    }
    const d = a.doc && typeof a.doc === 'object' ? a.doc : {};
    const out = {
      q, commitments: pick('commitments', a.commitments), expectations: pick('expectations', a.expectations),
      intention: { can: str(it.can, L.text), without: str(it.without, L.text) },
      philosophy: { text: str(ph.text, L.long), edited: ph.edited === true, variant: Number.isInteger(ph.variant) && ph.variant >= 0 ? ph.variant % 8 : 0, approved: ph.approved === true },
      values,
      doc: { business_name: str(d.business_name, 160), decision_principles: str(d.decision_principles, L.long), comm_principles: str(d.comm_principles, L.long) },
    };
    // Drafts stay in step with the answers until the participant edits them.
    if (!out.philosophy.edited) out.philosophy.text = philosophyText(def, out, out.philosophy.variant);
    for (const v of out.values) {
      const sug = suggestion(def, v, v.standards.variant);
      if (!v.definition_edited) v.definition = suggestion(def, v, v.standards.variant).definition;
      if (!v.standards.edited) Object.assign(v.standards, { looks: sug.looks, not: sug.not, commitment: sug.commitment });
    }
    return out;
  }

  const label = (def, qid, id, other) => (id === 'other' ? other || 'Other' : ((qdef(def, qid).options.find(o => o.id === id) || {}).label || ''));
  const labels = (def, qid, ids, other) => (Array.isArray(ids) ? ids : [ids]).filter(Boolean).map(id => label(def, qid, id, other));

  // ------------------------------------------------------------ drafts
  // First-person philosophy from INTENDED practices. variant picks alternate wording.
  function philosophyText(def, a, variant = 0) {
    const v = variant % 2;
    const P = id => {
      const Q = qdef(def, id); const ideal = a.q[id].ideal;
      if (ideal === 'other') return a.q[id].ideal_other ? `${a.q[id].ideal_other.replace(/[.\s]+$/, '')}.` : '';
      return ideal && Q.philosophy[ideal] ? Q.philosophy[ideal][v] : '';
    };
    const comm = qdef(def, 'communication');
    const commIds = a.q.communication.ideal;
    const commBits = commIds.map(id => (id === 'other' ? a.q.communication.ideal_other : comm.phrases[id])).filter(Boolean);
    const commSentence = commBits.length ? (v ? `Expectations are communicated by ${joinList(commBits)}, so no one has to guess what’s expected.` : `I communicate expectations by ${joinList(commBits)}, so people never have to guess what’s expected of them.`) : '';
    const can = a.intention.can.replace(/[.\s]+$/, ''), without = a.intention.without.replace(/[.\s]+$/, '');
    const opener = can && without
      ? (v ? `My goal as a leader is a business where people can ${lower(can)} without needing me to ${lower(without)}.` : `I lead with one goal in mind: to build a business where people can ${lower(can)} without needing me to ${lower(without)}.`)
      : (v ? 'My goal as a leader is a business that runs on clear expectations and shared ownership.' : 'I lead with clear expectations and shared ownership.');
    const commit = labels(def, 'commitments', a.commitments.ids, a.commitments.other).map(lower);
    const expect = labels(def, 'expectations', a.expectations.ids, a.expectations.other).map(lower);
    const p1 = [opener, P('decisions')].filter(Boolean).join(' ');
    const p2 = [commSentence, P('delegation')].filter(Boolean).join(' ');
    const p3 = [P('accountability'), P('mistakes'), P('conflict'), P('pressure')].filter(Boolean).join(' ');
    const p4 = [commit.length ? (v ? `From me, people can always count on ${joinList(commit)}.` : `People can always expect ${joinList(commit)} from me.`) : '',
      expect.length ? (v ? `From everyone who contributes here, I expect ${joinList(expect)}.` : `In return, I expect ${joinList(expect)} from everyone who contributes to this business.`) : ''].filter(Boolean).join(' ');
    return [p1, p2, p3, p4].filter(Boolean).join('\n\n');
  }

  // Suggested definition and behavioral standards for a value; variant rotates the wording.
  function suggestion(def, value, variant = 0) {
    const b = def.values_bank.find(x => x.id === value.id);
    const fill = t => t.replace(/\{value\}/g, value.name || 'This value').replace(/\{lower\}/g, (value.name || 'this value').toLowerCase());
    const src = b || { definitions: def.custom_value.definitions.map(fill), looks: def.custom_value.looks.map(fill), not: def.custom_value.not.map(fill), commitments: def.custom_value.commitments.map(fill) };
    const rot = (list, n) => { const out = []; for (let i = 0; i < Math.min(n, list.length); i++) out.push(list[(variant + i) % list.length]); return out; };
    return { definition: src.definitions[variant % src.definitions.length], looks: rot(src.looks, 3), not: rot(src.not, 2), commitment: src.commitments[variant % src.commitments.length] };
  }

  // ------------------------------------------------------------ completion
  function questionComplete(def, a, id) {
    const Q = qdef(def, id);
    if (Q.type === 'pick') { const p = a[id]; return p.ids.length > 0 && (!p.ids.includes('other') || !!p.other); }
    if (Q.type === 'intention') return !!(a.intention.can && a.intention.without);
    const r = a.q[id];
    const okSide = (val, other) => (Array.isArray(val) ? val.length > 0 && (!val.includes('other') || !!other) : !!val && (val !== 'other' || !!other));
    return okSide(r.current, r.current_other) && okSide(r.ideal, r.ideal_other);
  }
  function validateSection(def, answers, section) {
    const a = normalize(def, answers);
    const L = def.limits;
    const missing = [];
    if (section === 'philosophy') {
      for (const Q of def.questions) if (!questionComplete(def, a, Q.id)) missing.push({ id: Q.id, label: `Question: ${Q.title}` });
      if (!a.philosophy.text) missing.push({ id: 'philosophy', label: 'Your leadership philosophy' });
      else if (!a.philosophy.approved) missing.push({ id: 'philosophy_approve', label: 'Approve your leadership philosophy' });
    } else if (section === 'values') {
      if (a.values.length < L.values_min) missing.push({ id: 'values', label: `Choose at least ${L.values_min} core values` });
      for (const v of a.values) {
        if (!v.name) missing.push({ id: `${v.id}.name`, label: 'A name for each value' });
        if (!v.definition) missing.push({ id: `${v.id}.definition`, label: `A definition for ${v.name || 'each value'}` });
        else if (!v.definition_approved) missing.push({ id: `${v.id}.approve`, label: `Approve the definition of ${v.name}` });
      }
    } else if (section === 'standards') {
      for (const v of a.values) {
        const s = v.standards;
        if (s.looks.filter(Boolean).length < 2 || s.not.filter(Boolean).length < 1 || !s.commitment) missing.push({ id: `${v.id}.standards`, label: `Complete the standards for ${v.name}` });
        else if (!s.approved) missing.push({ id: `${v.id}.standards_approve`, label: `Approve the standards for ${v.name}` });
      }
      if (!a.values.length) missing.push({ id: 'values', label: 'Choose your core values first' });
    } else throw new Error(`Unknown section: ${section}`);
    return { section, complete: !missing.length, missing };
  }
  function validateSubmit(def, answers) {
    const missing = [];
    for (const s of ['philosophy', 'values', 'standards']) missing.push(...validateSection(def, answers, s).missing.map(m => Object.assign({ step: s }, m)));
    return { complete: !missing.length, missing };
  }
  function hasAnyAnswer(answers) {
    const a = answers || {};
    return !!(a.q && Object.values(a.q).some(r => r && (r.current && r.current.length))) || !!(a.values && a.values.length);
  }
  function deriveStatus(answers, submittedAt) { return submittedAt ? 'completed' : hasAnyAnswer(answers) ? 'in_progress' : 'not_started'; }
  function progress(def, answers) {
    const a = normalize(def, answers);
    const done = def.questions.filter(Q => questionComplete(def, a, Q.id)).length;
    const sections = ['philosophy', 'values', 'standards'].filter(s => validateSection(def, a, s).complete).length;
    return { answered: done + sections, total: def.questions.length + 3, label: sections ? `${sections} of 3 sections done` : `${done} of ${def.questions.length} questions answered` };
  }

  // ------------------------------------------------------------ analysis
  // Leadership intelligence from CURRENT practices (and intended ones where the rule
  // compares them), plus Day 1 / Day 2 findings when available. Rules, not diagnoses.
  const AUDIT_PHRASES = {
    'checklist.written_sops': 'written SOPs aren’t in place yet', 'checklist.current_role_descriptions': 'role descriptions aren’t written for every role',
    'checklist.role_map': 'there’s no role map yet', 'clarity.ownership': 'who makes the call isn’t always clear',
    'checklist.review_cadence': 'there’s no regular review rhythm', 'checklist.core_values': 'core values aren’t written down yet',
  };
  function analysis(def, answers, related) {
    const a = normalize(def, answers);
    const cur = id => a.q[id].current, idl = id => a.q[id].ideal;
    const L = (id, side) => joinList(labels(def, id, a.q[id][side], a.q[id][`${side}_other`]).map(x => `“${x.replace(/\.$/, '')}”`));
    const commCur = a.q.communication.current;
    const expects = a.expectations.ids;
    const gaps = (related && Array.isArray(related.audit_gaps) ? related.audit_gaps : []).filter(r => AUDIT_PHRASES[r]);
    const map = related && related.map ? related.map : null;
    const distributedIdeal = ['within_role', 'risk_based', 'collective'].includes(idl('decisions'));
    const informal = (commCur.includes('as_needed') || commCur.includes('assume')) && !commCur.includes('written') && !commCur.includes('outcomes');
    const R = [];
    const add = (id, weight, x) => R.push(Object.assign({ id, weight }, x));

    if (cur('decisions') === 'approval' && ['closely_involved', 'struggle'].includes(cur('delegation')) && (cur('accountability') === 'take_over' || cur('mistakes') === 'correct_myself')) {
      add('owner_dependency', 100, {
        title: 'Work may still route back to you',
        noticed: `Today, decisions mostly need your approval (${L('decisions', 'current')}), you stay close to delegated work (${L('delegation', 'current')}), and when things go wrong you tend to step in (${cur('accountability') === 'take_over' ? L('accountability', 'current') : L('mistakes', 'current')}).`,
        why: 'Delegation without decision-making authority can add people you manage without reducing how much depends on you.',
        creating: `Work may pause while it waits for you, and problems may come back to you instead of being solved where they happen.${map && map.owner_now_pct > 50 ? ` Your Business Function Map shows you own ${map.owner_now_pct}% of your functions today, so hiring alone may not reduce dependence on you unless decision-making authority moves too.` : ''}`,
        todo: 'Define decision-making boundaries for each business function: what the owner can decide alone, what needs a check-in, and what still comes to you.',
        move: 'Pick one recurring decision this week and write down who can make it without you, and within what limits.',
      });
    }
    if (['define_outcome', 'transfer_authority'].includes(idl('delegation')) || ['within_role', 'risk_based'].includes(idl('decisions'))) {
      const infra = [];
      if (informal) infra.push('expectations are mostly communicated informally');
      for (const r of gaps.filter(x => ['checklist.role_map', 'checklist.current_role_descriptions', 'clarity.ownership', 'checklist.written_sops'].includes(x))) infra.push(AUDIT_PHRASES[r]);
      if (map && map.unassigned_now) infra.push(`${map.unassigned_now} business function${map.unassigned_now === 1 ? ' has' : 's have'} no owner on your Business Function Map`);
      if (infra.length) add('delegation_without_infrastructure', 90, {
        title: 'Autonomy needs something to stand on',
        noticed: `You want ${['define_outcome', 'transfer_authority'].includes(idl('delegation')) ? `delegation to work like ${L('delegation', 'ideal')}` : `decisions made like ${L('decisions', 'ideal')}`}. Right now, ${joinList(infra)}.`,
        why: 'People can only act independently when they know what they own, what good looks like, and which decisions are theirs.',
        creating: 'Handing over more authority before that is clear can lead to guessing, rework, and decisions drifting back to you.',
        todo: 'Before transferring more authority, write down the responsibilities, expected outcomes and decision limits for one role or function.',
        move: 'Write a one-page outline for one role: what it owns, what “done well” looks like, and which decisions it can make alone.',
      });
    }
    if (distributedIdeal && ['more_involved', 'decide_alone'].includes(cur('pressure'))) {
      add('pressure_inconsistency', 85, {
        title: 'Under pressure, authority may snap back to you',
        noticed: `You want decisions made like ${L('decisions', 'ideal')}, but when pressure rises your usual response is ${L('pressure', 'current')}.`,
        why: 'People learn how decisions really work from what happens in hard moments, more than from what’s said in calm ones.',
        creating: 'If authority comes back to you whenever things get difficult, people may hold back from deciding even in normal times.',
        todo: 'Agree in advance how decisions will be made when things get tense: who decides what, and when it escalates to you.',
        move: 'Write down, before the next busy period, which decisions stay with their owners even under pressure.',
      });
    }
    if (expects.some(x => ['accountability', 'quality_work', 'reliability', 'ownership'].includes(x)) && informal) {
      const docGap = gaps.filter(x => ['checklist.current_role_descriptions', 'checklist.written_sops'].includes(x));
      add('accountability_without_clarity', 80, {
        title: 'High expectations, mostly unwritten',
        noticed: `You expect ${joinList(labels(def, 'expectations', expects.filter(x => ['accountability', 'quality_work', 'reliability', 'ownership'].includes(x))).map(x => x.toLowerCase()))}, and today expectations are communicated ${L('communication', 'current')}.${docGap.length ? ` Your Day 1 audit also shows ${joinList(docGap.map(r => AUDIT_PHRASES[r]))}.` : ''}`,
        why: 'When standards live in conversations, people can be committed and still miss them.',
        creating: 'Inconsistent results may come from unclear standards rather than a lack of effort, which can make accountability conversations feel unfair to both sides.',
        todo: 'Write down the expected outcome, deadline and quality standard for your most important recurring work.',
        move: 'Choose one recurring task and write down what “done well” means, with a deadline and one quality check.',
      });
    }
    if (cur('conflict') === 'avoid' || cur('accountability') === 'avoid') {
      const both = cur('conflict') === 'avoid' && cur('accountability') === 'avoid';
      add('avoidance', both ? 88 : 75, {
        title: 'Hard conversations may be waiting too long',
        noticed: both ? `You said you tend to avoid uncomfortable conversations and to wait on performance issues until they become urgent.` : cur('conflict') === 'avoid' ? `You said you tend to avoid uncomfortable conversations (${L('conflict', 'current')}).` : `You said performance issues tend to wait until they become urgent (${L('accountability', 'current')}).`,
        why: 'Small concerns are easiest to resolve while they’re small. Left alone, they tend to grow and get harder to raise.',
        creating: 'Unresolved concerns can build into larger problems, frustration, or sudden changes that surprise people.',
        todo: 'Set a consistent rhythm for feedback, like a short weekly check-in, so concerns have a normal place to be raised.',
        move: 'Schedule one 15-minute check-in this week and raise one small concern while it’s still small.',
      });
    }
    if (cur('mistakes') === 'correct_myself' && idl('mistakes') !== 'correct_myself') {
      add('fixing_it_yourself', 60, {
        title: 'Fixing it yourself keeps the problem with you',
        noticed: `When mistakes happen, your first response is usually ${L('mistakes', 'current')}, and you’d like it to be ${L('mistakes', 'ideal')}.`,
        why: 'When the leader fixes mistakes, people learn that problems are the leader’s to solve.',
        creating: 'The same mistakes may come back, and you may stay the default fixer.',
        todo: 'Next time something goes wrong, ask the person closest to it what happened and what they’d do, before you step in.',
        move: 'The next time a mistake comes to you, ask “What do you think we should do?” before offering a fix.',
      });
    }
    if (cur('decisions') === 'inconsistent') {
      add('inconsistent_decisions', 55, {
        title: 'No consistent way to decide',
        noticed: 'You said there isn’t a consistent approach to decisions today.',
        why: 'When people don’t know how decisions get made, they either wait or guess.',
        creating: 'That can slow work down and lead to decisions being made twice or reversed.',
        todo: 'Choose one simple rule for who decides what, and share it.',
        move: 'Write a three-line decision rule: what people decide alone, what they check first, and what comes to you.',
      });
    }
    if (cur('pressure') === 'delay' && cur('decisions') === 'approval') {
      add('delay_bottleneck', 50, {
        title: 'Waiting for certainty can stall the work',
        noticed: 'Most decisions need your approval, and under pressure you tend to wait for more certainty.',
        why: 'When decisions need you and you’re waiting, everyone else is waiting too.',
        creating: 'Work may stall during exactly the moments when speed matters most.',
        todo: 'Give each pending decision a date: decide by then, or say what’s still needed.',
        move: 'List the decisions waiting on you and give each one a “decide by” date.',
      });
    }
    R.sort((x, y) => y.weight - x.weight);
    let shown = R.filter(r => !(r.id === 'fixing_it_yourself' && R.some(o => o.id === 'owner_dependency')));
    shown = shown.slice(0, 3);

    // Strengths from current practices that already support healthy operations.
    const STRONG = {
      decisions: { within_role: 'people already make decisions within their responsibilities', risk_based: 'decision authority already matches the stakes' },
      mistakes: { ask_explain: 'you start with understanding when mistakes happen', propose_solution: 'you ask people to bring solutions, not just problems', examine_process: 'you look at the process before blaming the person' },
      delegation: { define_outcome: 'you delegate outcomes and let people choose the approach', transfer_authority: 'you hand over authority along with responsibility', instruct_check_in: 'you pair delegation with clear instructions and regular check-ins' },
      accountability: { direct_conversation: 'you address performance directly', examine_clarity: 'you check whether expectations were clear before holding people accountable', corrective_plan: 'you use clear plans when expectations are missed' },
      conflict: { encourage_challenge: 'you invite people to challenge ideas respectfully', direct: 'you address disagreements directly' },
      pressure: { consult_closest: 'under pressure, you consult the people closest to the problem', reassess: 'under pressure, you reassess priorities and communicate changes' },
    };
    const strengths = [];
    for (const [qid, m] of Object.entries(STRONG)) if (m[cur(qid)]) strengths.push(m[cur(qid)]);
    if (commCur.includes('written')) strengths.push('you already put expectations in writing');
    if (commCur.includes('outcomes')) strengths.push('you set clear outcomes and deadlines');
    if (commCur.includes('meetings')) strengths.push('you hold regular meetings');
    const strengthText = strengths.slice(0, 5).map(s => s.charAt(0).toUpperCase() + s.slice(1) + '.');
    if (!strengthText.length && a.intention.can) strengthText.push('You have a clear picture of the business you want to build, and that gives every change a direction.');

    // Alignment: current vs intended, side by side. No score.
    const alignment = PRACTICE_QS.map(id => {
      const Q = qdef(def, id), r = a.q[id];
      const c = labels(def, id, r.current, r.current_other), i = labels(def, id, r.ideal, r.ideal_other);
      const same = Array.isArray(r.current) ? r.current.length && r.current.slice().sort().join() === r.ideal.slice().sort().join() : r.current && r.current === r.ideal;
      return { id, title: Q.title, current: c, ideal: i, aligned: !!same, answered: !!(c.length && i.length) };
    });

    // Tendencies: a short read of today's pattern.
    const central = [cur('decisions') === 'approval', ['closely_involved', 'struggle'].includes(cur('delegation')), cur('accountability') === 'take_over', cur('mistakes') === 'correct_myself', ['more_involved', 'decide_alone'].includes(cur('pressure'))].filter(Boolean).length;
    const shared = [['within_role', 'risk_based', 'collective'].includes(cur('decisions')), ['define_outcome', 'transfer_authority'].includes(cur('delegation')), ['consult_closest', 'reassess'].includes(cur('pressure'))].filter(Boolean).length;
    const tendencies = [];
    if (central >= 3) tendencies.push('Today, decisions and problem-solving tend to run through you.');
    else if (shared >= 2) tendencies.push('Today, you tend to share authority and let people own their decisions.');
    else if (central || shared) tendencies.push('Today, your approach mixes keeping control in some areas and sharing it in others.');
    if (informal) tendencies.push('Expectations are mostly communicated in conversation rather than in writing.');
    if (cur('conflict') === 'avoid' || cur('accountability') === 'avoid') tendencies.push('Difficult conversations tend to wait.');

    const gapsList = alignment.filter(x => x.answered && !x.aligned);
    const nextMove = shown[0] ? shown[0].move : gapsList[0] ? `This week, practice “${gapsList[0].ideal[0].replace(/\.$/, '')}” once, in one real situation, and notice what changes.` : 'Share your leadership philosophy with one person you work with and ask what would help them most.';
    if (related && related.audit_profile) tendencies.push(`Your Day 1 Operations Audit placed you as a ${related.audit_profile}.`);
    return { tendencies, strengths: strengthText, alignment, insights: shown.map(({ weight, ...x }) => x), matched: R.map(r => r.id), next_move: nextMove };
  }

  // ------------------------------------------------------------ document
  // The team-facing Leadership & Culture Standards. The private analysis is never in it.
  function documentData(def, answers, related) {
    const a = normalize(def, answers);
    const sentence = (qid, v = 0) => { const Q = qdef(def, qid), id = a.q[qid].ideal; return id === 'other' ? a.q[qid].ideal_other : (Q.philosophy && Q.philosophy[id] ? Q.philosophy[id][v] : ''); };
    const comm = qdef(def, 'communication');
    const commBits = a.q.communication.ideal.map(id => (id === 'other' ? a.q.communication.ideal_other : comm.phrases[id])).filter(Boolean);
    const split = t => t.split('\n').map(s => s.replace(/^[-•]\s*/, '').trim()).filter(Boolean);
    const decision = a.doc.decision_principles ? split(a.doc.decision_principles) : [sentence('decisions'), sentence('delegation'), sentence('pressure')].filter(Boolean);
    const commAcc = a.doc.comm_principles ? split(a.doc.comm_principles) : [commBits.length ? `We communicate expectations by ${joinList(commBits)}.` : '', sentence('accountability'), sentence('mistakes'), sentence('conflict')].filter(Boolean);
    return {
      title: def.document.title,
      business_name: a.doc.business_name || (related && related.business_name) || '',
      philosophy: a.philosophy.text,
      commitments: labels(def, 'commitments', a.commitments.ids, a.commitments.other),
      expectations: labels(def, 'expectations', a.expectations.ids, a.expectations.other),
      values: a.values.map(v => ({ id: v.id, name: v.name, definition: v.definition, looks: v.standards.looks.filter(Boolean), not: v.standards.not.filter(Boolean), commitment: v.standards.commitment })),
      decision_principles: decision, comm_principles: commAcc,
      default_decision_principles: [sentence('decisions'), sentence('delegation'), sentence('pressure')].filter(Boolean).join('\n'),
      default_comm_principles: [commBits.length ? `We communicate expectations by ${joinList(commBits)}.` : '', sentence('accountability'), sentence('mistakes'), sentence('conflict')].filter(Boolean).join('\n'),
    };
  }
  function documentText(doc) {
    const out = [doc.title.toUpperCase(), doc.business_name, '', 'LEADERSHIP PHILOSOPHY', doc.philosophy, '', 'LEADERSHIP COMMITMENTS', ...doc.commitments.map(x => `- ${x}`), '',
      'TEAM EXPECTATIONS', ...doc.expectations.map(x => `- ${x}`), '', 'CORE VALUES'];
    for (const v of doc.values) out.push('', v.name.toUpperCase(), v.definition, 'What this looks like:', ...v.looks.map(x => `- ${x}`), 'What this does not look like:', ...v.not.map(x => `- ${x}`), `Leadership commitment: ${v.commitment}`);
    out.push('', 'DECISION-MAKING PRINCIPLES', ...doc.decision_principles.map(x => `- ${x}`), '', 'COMMUNICATION AND ACCOUNTABILITY PRINCIPLES', ...doc.comm_principles.map(x => `- ${x}`));
    return out.filter((x, i) => x !== '' || i > 1).join('\n');
  }

  function computeResults(def, answers, contextId, related) {
    const a = normalize(def, answers);
    const an = analysis(def, a, related);
    return {
      tool_id: def.id, tool_version: def.version, schema_version: def.schema_version, analysis_version: 1,
      insights: an.insights, strengths: an.strengths, tendencies: an.tendencies, alignment: an.alignment, matched: an.matched, next_move: an.next_move,
      used: { audit: !!(related && Array.isArray(related.audit_gaps)), map: !!(related && related.map) },
      values: a.values.map(v => v.name), headline: a.values.length ? `${a.values.length} core values · ${joinList(a.values.map(v => v.name))}` : null,
    };
  }
  function resultLabel(results) { return results && results.values && results.values.length ? `${results.values.length} core values` : null; }
  function blueprintSection(def, answers, results, related) {
    const a = normalize(def, answers);
    return Object.assign({ tool_id: def.id, tool_version: def.version, approved: { philosophy: a.philosophy.approved, values: a.values.every(v => v.definition_approved), standards: a.values.every(v => v.standards.approved) } }, documentData(def, a, related));
  }
  function checkDefinition(def) {
    const p = [];
    if (def.id !== TOOL_ID) p.push('id');
    if (def.questions.length !== 10) p.push('ten questions');
    for (const Q of def.questions.filter(q => q.philosophy)) for (const o of Q.options) if (!Q.philosophy[o.id] || Q.philosophy[o.id].length !== 2) p.push(`${Q.id}.${o.id} philosophy`);
    for (const v of def.values_bank) if (v.looks.length < 3 || v.not.length < 2 || v.definitions.length < 2 || v.commitments.length < 2) p.push(`value ${v.id}`);
    return p;
  }

  return { TOOL_ID, SCHEMA_VERSION, PRACTICE_QS, normalize, philosophyText, suggestion, questionComplete, validateSection, validateSubmit,
    hasAnyAnswer, deriveStatus, progress, analysis, documentData, documentText, computeResults, resultLabel, blueprintSection, checkDefinition, label, labels };
});
