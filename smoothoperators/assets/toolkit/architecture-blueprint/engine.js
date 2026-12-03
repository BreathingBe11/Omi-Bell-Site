/* Omi Toolkit · Business Architecture Blueprint engine (Week 1 milestone, schema version 1).
   A milestone, not an exercise: it reads the member's Business Profile (Days 1–6, assembled by the host
   from each tool's saved work) and turns it into a story (scenes), a living document (sections) and an
   alignment review. Rules decide what is true; AI (host-provided) only rewrites the narrative, and only
   from the facts handed to it. Nothing is invented, and documented plans are never described as done.

   related: { profile: <Business Profile>, leadership: { ideal } }
   answers: { ai, recs: { <observation id>: { status: 'accepted'|'revised'|'dismissed', text } },
              reflection: { text, commitment, saved_at, journal_note_id }, story_seen_at, step }

   Reusable for later milestones (Day 14 Systems Plan, Day 21 Scorecards): scenes, sections with typed
   blocks (p, list, table, kv, items), the observation model, versions and the presentation prompt. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.OmiToolkit = root.OmiToolkit || {};
    root.OmiToolkit.engines = root.OmiToolkit.engines || {};
    root.OmiToolkit.engines['architecture-blueprint'] = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TOOL_ID = 'architecture-blueprint';
  const SCHEMA_VERSION = 1;
  const ISO = /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/;
  const KEY = /^[a-z0-9_]{1,60}$/;
  const str = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
  const para = (v, max) => (typeof v === 'string' ? v.replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, max) : '');
  const arr = v => (Array.isArray(v) ? v : []);
  const uniq = a => [...new Set(a)];
  const iso = v => (typeof v === 'string' && ISO.test(v) ? v : null);
  const listJoin = xs => (xs.length <= 1 ? xs[0] || '' : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
  const q = t => `“${String(t).replace(/[.\s]+$/, '')}”`;
  const firstSentence = t => (String(t || '').split(/(?<=[.!?])\s+/)[0] || '').trim();
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many || `${one}s`}`;
  function hash(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(36); }

  // ------------------------------------------------------------ normalize
  function normalize(def, answers) {
    const a = answers && typeof answers === 'object' ? answers : {};
    const L = def.limits;
    const recs = {};
    for (const [k, v] of Object.entries(a.recs && typeof a.recs === 'object' ? a.recs : {}).slice(0, 60)) {
      if (!KEY.test(k) || !v || typeof v !== 'object') continue;
      if (['accepted', 'revised', 'dismissed'].includes(v.status)) recs[k] = { status: v.status, text: v.status === 'revised' ? str(v.text, L.short) : '' };
    }
    const r = a.reflection && typeof a.reflection === 'object' ? a.reflection : {};
    const ai = a.ai && typeof a.ai === 'object' && typeof a.ai.sig === 'string' ? cleanAiShape(a.ai, L) : null;
    return {
      ai, recs,
      reflection: { text: para(r.text, L.text), commitment: str(r.commitment, L.short), saved_at: iso(r.saved_at),
        journal_note_id: typeof r.journal_note_id === 'string' && /^[0-9a-f-]{36}$/i.test(r.journal_note_id) ? r.journal_note_id : null },
      story_seen_at: iso(a.story_seen_at),
      business_name: str(a.business_name, 160),
      step: ['opening', 'story', 'blueprint', 'closing'].includes(a.step) ? a.step : 'opening',
    };
  }
  function cleanAiShape(x, L) {
    const pick = o => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([k]) => KEY.test(k)).slice(0, 40)
      .map(([k, v]) => [k, typeof v === 'string' ? para(v, L.text) : v && typeof v === 'object' ? Object.fromEntries(['observed', 'why', 'meaning', 'adjustment'].map(f => [f, para(v[f], 800)])) : '']));
    return { sig: x.sig.slice(0, 40), generated_at: iso(x.generated_at), executive_summary: para(x.executive_summary, L.text), scenes: pick(x.scenes), alignment: pick(x.alignment) };
  }

  // ------------------------------------------------------------ facts from the Business Profile
  // One compact, deterministic reading of Days 1–6 that scenes, sections and the alignment review share.
  // Apply the member's own blueprint name (saved with the milestone) on top of the related data.
  const withName = (answers, related) => { const n = answers && typeof answers.business_name === 'string' ? answers.business_name.trim() : ''; return n ? Object.assign({}, related, { business_name_override: n.slice(0, 160) }) : related; };
  function facts(def, related) {
    const P = (related && related.profile) || {};
    const sh = P.shareable || {}, pr = P.private || {};
    const days = P.days || {};
    const done = d => days[d] && days[d].status === 'completed';
    const started = d => days[d] && days[d].status !== 'not_started';
    const roles = arr(sh.roles).filter(r => !r.archived && r.title);
    const roleById = id => roles.find(r => r.id === id);
    const ownerish = p => p === 'owner' || !!(roleById(p) && roleById(p).arrangement === 'owner');
    const party = p => (p === 'owner' ? 'you' : roleById(p) ? roleById(p).title : '');
    const bs = sh.business_structure || null;
    const fnAll = bs ? arr(bs.functions) : [];
    const fns = fnAll.filter(f => f.current && f.current.owner !== 'not_applicable');
    const metrics = (pr.business_structure_analysis && pr.business_structure_analysis.metrics) || {};
    const changing = fns.filter(f => f.next && f.next.owner && f.next.owner !== f.current.owner && f.next.owner !== 'not_applicable');
    const lead = sh.leadership || null;
    const dr = sh.decision_rights || null;
    const decisions = dr ? arr(dr.decisions) : [];
    const finalOf = d => (d.level === 'approval' ? d.approver : d.role_id);
    const ws = sh.working_standards || null;
    const standards = ws ? arr(ws.standards) : [];
    const d3values = lead ? arr(lead.values) : [];
    const valueNames = uniq([...d3values.map(v => v.name), ...standards.map(s => s.value).filter(Boolean)]);
    const audit = pr.operations_audit || {};
    // The name on documents: what they set here, else what they typed on Day 6 or Day 3, else their application.
    const names = (P.business && P.business.document_names) || {};
    return {
      business: (related && related.business_name_override) || names.standards || names.leadership || (P.business && P.business.name) || '', application_name: (P.business && P.business.name) || '', days, done, started,
      completed_days: [1, 2, 3, 4, 5, 6].filter(done), started_days: [1, 2, 3, 4, 5, 6].filter(started),
      audit: { profile: audit.profile || null, gaps: arr(audit.gaps), strengths: arr(audit.strengths) },
      objective: bs && bs.objective ? bs.objective.label : '', objectives: bs ? arr(bs.objectives).map(o => o.label) : [],
      commitment: bs && bs.commitment ? bs.commitment.statement : '',
      functions: fns, changing, owner_now: metrics.owner_now_pct, owner_next: metrics.owner_next_pct, unassigned_now: metrics.unassigned_now,
      philosophy: lead ? lead.philosophy || '' : '', principles: lead ? arr(lead.decision_principles).concat(arr(lead.comm_principles)) : [],
      commitments: lead ? arr(lead.commitments) : [], expectations: lead ? arr(lead.expectations) : [], d3values,
      ideal: (related && related.leadership && related.leadership.ideal) || null,
      roles, owner_roles: roles.filter(r => r.arrangement === 'owner'), future_roles: roles.filter(r => r.status === 'future'),
      outcomes: roles.flatMap(r => arr(r.outcomes).map(o => ({ role: r, text: o.text }))),
      clarity: Object.fromEntries(arr(pr.role_clarity).map(c => [c.id, c.clarity])),
      decisions, finalOf, ownerish, party,
      delegated_now: decisions.filter(d => d.state !== 'future' && !ownerish(finalOf(d))),
      delegated_next: decisions.filter(d => d.state === 'future' && !ownerish(finalOf(d))),
      retained: decisions.filter(d => ownerish(finalOf(d))),
      raci: dr && dr.raci ? arr(dr.raci.activities) : [],
      decision_findings: pr.decision_analysis ? arr(pr.decision_analysis.findings) : [], decision_improvement: pr.decision_improvement ? pr.decision_improvement.text : '',
      standards, ws_priorities: ws ? arr(ws.priorities) : [], ws_findings: pr.working_standards_analysis ? arr(pr.working_standards_analysis.findings) : [],
      valueNames,
    };
  }

  // ------------------------------------------------------------ the story (eight scenes)
  function scenes(def, answers, related) {
    related = withName(answers, related);
    const F = facts(def, related);
    const a = normalize(def, answers);
    const ai = a.ai && a.ai.sig === signature(def, related) ? a.ai : null;
    const S = [];
    const add = (id, x) => { const d = def.scenes.find(s => s.id === id); S.push(Object.assign({ id, label: d.label, headline: d.headline, day: d.day, tool: d.tool || null }, x, { narrative: (ai && ai.scenes[id]) || x.narrative, ai: !!(ai && ai.scenes[id]) })); };
    const who = F.business || 'your business';
    const missing = (day, what) => ({ status: 'open', narrative: `${what} is still open. When you finish Day ${day}, this part of your architecture fills in.`, insights: [] });

    const counts = [[F.functions.length, 'business function', 'mapped'], [F.roles.length, 'role', 'defined'], [F.decisions.length, 'decision', 'documented'], [F.standards.length, 'working standard', 'written']].filter(c => c[0]);
    add('showed_up', { status: F.completed_days.length ? 'complete' : 'open',
      narrative: F.started_days.length ? `This week you worked on ${who} instead of only in it. You completed ${F.completed_days.length === 6 ? 'all six exercises' : `${F.completed_days.length} of six exercises`}${F.started_days.length > F.completed_days.length ? ` and started ${F.started_days.length - F.completed_days.length} more` : ''}, and each one is a decision about how your business is designed.`
        : 'This week is about working on your business, not only in it. Your architecture builds as you complete each day.',
      insights: counts.slice(0, 3).map(([n, one, verb]) => ({ big: String(n), text: `${one}${n === 1 ? '' : 's'} ${verb}` })) });

    if (!F.audit.profile && !F.audit.gaps.length) add('reality', missing(1, 'Your Operations Audit'));
    else add('reality', { status: 'complete',
      narrative: `You took an honest look at how ${who} runs today${F.audit.profile ? `, and it showed you operate as a ${F.audit.profile}` : ''}. The gaps it found aren’t failures; they’re where intentional improvement starts.`,
      insights: [F.audit.profile && { label: 'Operator type', text: F.audit.profile }, F.audit.strengths[0] && { label: 'A strength in place', text: F.audit.strengths[0] },
        F.audit.gaps[0] && { label: 'Opportunity', text: F.audit.gaps[0].label }].filter(Boolean) });

    if (!F.functions.length) add('growth', missing(2, 'Your Business Function Map'));
    else {
      const ch = F.changing[0];
      add('growth', { status: F.done(2) ? 'complete' : 'partial',
        narrative: `You mapped ${plural(F.functions.length, 'business function')} and decided who owns each one today and in the next stage${F.objective ? `, working toward your objective: ${q(F.objective)}` : ''}.`,
        insights: [Number.isFinite(F.owner_now) && Number.isFinite(F.owner_next) && { big: `${F.owner_now}% → ${F.owner_next}%`, text: 'of functions owned by you, today → next stage' },
          ch && { label: 'A planned ownership change', text: `${ch.name}: ${ch.current.owner_label} → ${ch.next.owner_label}` },
          !ch && F.unassigned_now ? { label: 'Capacity', text: `${plural(F.unassigned_now, 'function')} without an owner today` } : null].filter(Boolean),
        visual: { nodes: F.functions.map(f => ({ id: f.id, name: f.name, now: f.current.owner_label, next: f.next && f.next.owner_label, me: f.current.owner === 'me', changes: F.changing.includes(f) })) } });
    }

    if (!F.philosophy && !F.d3values.length) add('lead', missing(3, 'Your Leadership Philosophy'));
    else {
      const env = F.ideal && ({ within_role: 'people make decisions within their assigned responsibilities', risk_based: 'authority follows the level of risk and impact', collective: 'decisions are discussed together' })[F.ideal.decisions];
      add('lead', { status: F.done(3) ? 'complete' : 'partial',
        narrative: `You put into words the leader you’re becoming${env ? `, and the environment you intend to create: one where ${env}` : ''}.`,
        insights: [F.philosophy && { label: 'In your words', text: firstSentence(F.philosophy), quote: true }, F.principles[0] && { label: 'A defining principle', text: F.principles[0] },
          F.commitments[0] && { label: 'What people can count on you for', text: F.commitments[0] }].filter(Boolean).slice(0, 3) });
    }

    if (!F.roles.length) add('ownership', missing(4, 'Your Role Architect'));
    else {
      const r0 = F.roles.find(r => arr(r.outcomes).length) || F.roles[0];
      const unclear = F.roles.filter(r => F.clarity[r.id] && F.clarity[r.id] !== 'clearly_defined');
      add('ownership', { status: F.roles.some(r => r.completed) ? 'complete' : 'partial',
        narrative: `You defined ${plural(F.roles.length, 'role')} by the outcomes they own, not just the tasks they do${F.owner_roles.length ? `, and named the ${F.owner_roles.length === 1 ? 'one' : F.owner_roles.length} you hold yourself` : ''}.`,
        insights: [{ big: String(F.outcomes.length), text: `outcome${F.outcomes.length === 1 ? '' : 's'} assigned to an owner` },
          r0 && arr(r0.outcomes)[0] && { label: r0.title, text: arr(r0.outcomes)[0].text },
          unclear.length ? { label: 'Opportunity', text: `${plural(unclear.length, 'role')} could use clearer accountability` } : null].filter(Boolean),
        visual: { roles: F.roles.slice(0, 6).map(r => ({ id: r.id, title: r.title, owner: r.arrangement === 'owner', future: r.status === 'future', functions: arr(r.functions).map(f => f.id), outcomes: arr(r.outcomes).slice(0, 3).map(o => o.text) })) } });
    }

    if (!F.decisions.length) add('decisions', missing(5, 'Your Decision Rights'));
    else {
      const top = F.decision_findings[0];
      add('decisions', { status: F.done(5) ? 'complete' : 'partial',
        narrative: `You decided which decisions stay with you and which belong with the people closest to the work${F.delegated_next.length ? ', including decisions you plan to hand off in the next stage' : ''}. Documenting authority is the first step; using it consistently is what comes next.`,
        insights: [{ big: String(F.delegated_now.length), text: `decision${F.delegated_now.length === 1 ? '' : 's'} delegated today` },
          F.delegated_next.length ? { big: String(F.delegated_next.length), text: 'planned for future delegation' } : { big: String(F.retained.length), text: `decision${F.retained.length === 1 ? '' : 's'} you retain` },
          top && { label: 'Opportunity', text: top.title }].filter(Boolean),
        visual: { decisions: F.decisions.slice(0, 8).map(d => ({ name: d.name, to: F.party(F.finalOf(d)), role_id: d.role_id, owner: F.ownerish(F.finalOf(d)), future: d.state === 'future' })) } });
    }

    if (!F.valueNames.length && !F.standards.length) add('matters', missing(6, 'Your Standards'));
    else add('matters', { status: F.done(6) ? 'complete' : 'partial',
      narrative: `You named what matters and turned it into how work gets done${F.standards.length ? `: ${plural(F.standards.length, 'working standard')} people can follow without checking with you` : ''}.`,
      insights: [F.d3values.find(v => arr(v.looks).length) && { label: F.d3values.find(v => arr(v.looks).length).name, text: arr(F.d3values.find(v => arr(v.looks).length).looks)[0] },
        F.standards[0] && { label: 'A standard you’ll uphold', text: F.standards[0].standard },
        F.standards[1] && { label: F.standards[1].name, text: F.standards[1].standard }].filter(Boolean).slice(0, 3),
      visual: { values: F.valueNames.slice(0, 6) } });

    add('built', { status: 'complete', narrative: def.built_narrative, insights: [] });
    return S;
  }

  // ------------------------------------------------------------ the alignment review (rules)
  // Each observation: dimension, kind (strength · opportunity · contradiction · not_yet), what was observed,
  // why it matters, what it could mean, an adjustment, the blueprint section it relates to, and evidence.
  function observations(def, related) {
    const F = facts(def, related);
    const O = [];
    const add = (id, dimension, kind, x) => O.push(Object.assign({ id, dimension, kind }, x));
    const solo = !F.roles.some(r => r.arrangement && !['owner', 'unassigned'].includes(r.arrangement)) && !F.future_roles.length;
    // Directional
    if (!F.objective) add('dir_open', 'directional', 'not_yet', { observed: 'Your next-stage objective isn’t set yet.', why: 'Direction is what the rest of the architecture is designed to serve.', meaning: '', adjustment: 'Finish your Business Function Map (Day 2) to set your objective.', section: 'direction', evidence: [] });
    else if (Number.isFinite(F.owner_now) && Number.isFinite(F.owner_next) && F.owner_next >= 60 && F.owner_next >= F.owner_now - 5 && !solo) add('dir_owner_heavy', 'directional', 'opportunity', {
      observed: `Your objective is ${q(F.objective)}, but your next-stage map still has you owning ${F.owner_next}% of functions.`,
      why: 'A structure that keeps most ownership with the owner limits how far the business can move in a new direction.',
      meaning: 'The direction may depend on your available time more than on the design of the business.',
      adjustment: 'Choose one function to move away from you in the next stage, and define its role.', section: 'architecture', evidence: [`Objective: ${F.objective}`, `Owner share: ${F.owner_now}% → ${F.owner_next}%`] });
    else if (Number.isFinite(F.owner_now) && Number.isFinite(F.owner_next) && F.owner_next < F.owner_now) add('dir_shift', 'directional', 'strength', {
      observed: `Your objective is ${q(F.objective)}, and your next-stage map moves you from owning ${F.owner_now}% to ${F.owner_next}% of functions.`,
      why: 'The structure you designed points in the same direction as your objective.', meaning: '', adjustment: '', section: 'architecture', evidence: [`Owner share: ${F.owner_now}% → ${F.owner_next}%`] });
    // Structural
    if (F.functions.length && F.roles.length) {
      const covered = new Set(F.roles.flatMap(r => arr(r.functions).map(f => f.id)));
      const gaps = F.functions.filter(f => !covered.has(f.id));
      if (gaps.length) add('str_uncovered', 'structural', 'opportunity', {
        observed: `${plural(gaps.length, 'business function')} on your map ${gaps.length === 1 ? 'has' : 'have'} no role defined yet: ${listJoin(gaps.slice(0, 4).map(f => f.name))}.`,
        why: 'A function without a defined role relies on whoever notices the work, which is often you.',
        meaning: 'Work in these areas may be inconsistent or quietly absorbed by the owner.',
        adjustment: `Create a Role Blueprint for ${gaps[0].name}.`, section: 'roles', evidence: gaps.map(f => f.name) });
      else add('str_covered', 'structural', 'strength', { observed: `Every business function on your map has at least one role defined.`, why: 'Functions and roles fit together, so ownership has somewhere to live.', meaning: '', adjustment: '', section: 'roles', evidence: [] });
      const hires = F.functions.filter(f => f.next && f.next.owner === 'future_hire' && !F.future_roles.some(r => arr(r.functions).some(x => x.id === f.id)));
      if (hires.length) add('str_future_hire', 'structural', 'opportunity', {
        observed: `Your map plans a future hire for ${listJoin(hires.map(f => f.name))}, but no future role is defined there yet.`,
        why: 'Hiring goes faster and onboarding goes better when the role is designed before the person arrives.', meaning: 'You may end up hiring for tasks rather than outcomes.',
        adjustment: `Define the future role for ${hires[0].name} in the Role Architect.`, section: 'roles', evidence: hires.map(f => f.name) });
    } else if (!F.roles.length) add('str_open', 'structural', 'not_yet', { observed: 'No roles are defined yet.', why: 'Roles are where functions become owned.', meaning: '', adjustment: 'Define one Role Blueprint (Day 4).', section: 'roles', evidence: [] });
    // Authority
    const intent = F.ideal && (F.ideal.decisions === 'within_role' || F.ideal.delegation === 'transfer_authority');
    if (F.decisions.length >= 3) {
      const ownerFinal = F.decisions.filter(d => F.ownerish(F.finalOf(d)));
      if (intent && !solo && ownerFinal.length / F.decisions.length >= 0.5) add('auth_philosophy', 'authority', 'contradiction', {
        observed: `Your leadership philosophy emphasizes ${F.ideal.decisions === 'within_role' ? 'people deciding within their responsibilities' : 'transferring authority within agreed boundaries'}, but ${ownerFinal.length} of ${F.decisions.length} documented decisions end with you.`,
        why: 'People tend to follow how authority actually works, not the philosophy written about it.',
        meaning: 'This may create a disconnect between the culture you want and the way your business currently operates.',
        adjustment: `Delegate ${q(ownerFinal[0].name)} within a clear boundary, as your philosophy describes.`, section: 'decisions', evidence: ownerFinal.slice(0, 4).map(d => d.name) });
      const conflicts = [];
      for (const r of F.roles.filter(x => x.arrangement !== 'owner' && arr(x.outcomes).length)) for (const d of F.decisions)
        if (d.level === 'approval' && F.ownerish(d.approver) && arr(r.functions).some(f => f.id === d.function_id) && d.role_id === r.id) conflicts.push({ r, d });
      if (conflicts.length) add('auth_outcomes_approval', 'authority', 'contradiction', {
        observed: `${conflicts[0].r.title} owns outcomes in this area, but ${q(conflicts[0].d.name)} still needs your approval${conflicts.length > 1 ? `, as do ${conflicts.length - 1} similar decision${conflicts.length > 2 ? 's' : ''}` : ''}.`,
        why: 'A role accountable for results needs authority over the decisions that drive them.',
        meaning: 'The role may escalate routine work to you, keeping you in the day-to-day.',
        adjustment: `Give ${conflicts[0].r.title} a limit under which they can decide ${q(conflicts[0].d.name)} without you.`, section: 'decisions', evidence: conflicts.map(c => `${c.r.title}: ${c.d.name}`) });
      if (F.delegated_now.length) add('auth_delegated', 'authority', 'strength', { observed: `${plural(F.delegated_now.length, 'decision')} ${F.delegated_now.length === 1 ? 'is' : 'are'} documented as made by someone other than you today${F.delegated_next.length ? `, and ${F.delegated_next.length} more ${F.delegated_next.length === 1 ? 'is' : 'are'} planned for the next stage` : ''}.`,
        why: 'Documented authority lets people act without waiting for you.', meaning: '', adjustment: '', section: 'decisions', evidence: F.delegated_now.slice(0, 4).map(d => d.name) });
      const mm = F.decision_findings.find(f => f.id === 'mismatch');
      if (mm) add('auth_mismatch', 'authority', 'opportunity', { observed: mm.what, why: 'When the role that decides isn’t the role that’s accountable, results and authority drift apart.', meaning: 'Accountability may feel unfair, or decisions may bounce between roles.', adjustment: mm.change || 'Align who decides with who is accountable.', section: 'decisions', evidence: arr(mm.evidence).map(e => e.label).slice(0, 4) });
    } else add('auth_open', 'authority', 'not_yet', { observed: F.decisions.length ? `${plural(F.decisions.length, 'decision')} documented so far.` : 'No decision rights are documented yet.', why: 'Authority alignment needs at least three decisions to read.', meaning: '', adjustment: 'Define authority for at least three recurring decisions (Day 5).', section: 'decisions', evidence: [] });
    // Cultural
    if (F.d3values.length && F.standards.length) {
      const linked = new Set(F.standards.map(s => (s.value || '').toLowerCase()));
      const withStd = F.d3values.filter(v => linked.has(v.name.toLowerCase()));
      const without = F.d3values.filter(v => !linked.has(v.name.toLowerCase()));
      if (withStd.length) add('cul_values_standards', 'cultural', 'strength', { observed: `${listJoin(withStd.map(v => q(v.name)))} ${withStd.length === 1 ? 'is' : 'are'} carried from your values into working standards.`, why: 'Values that show up in standards become how work is done, not just what’s on the wall.', meaning: '', adjustment: '', section: 'values', evidence: withStd.map(v => v.name) });
      if (without.length) add('cul_values_untranslated', 'cultural', 'opportunity', { observed: `${listJoin(without.map(v => q(v.name)))} ${without.length === 1 ? 'doesn’t' : 'don’t'} have a working standard yet.`, why: 'Values without observable standards are interpreted differently by different people.', meaning: 'The culture you described may show up unevenly.', adjustment: `Write one working standard for ${q(without[0].name)}.`, section: 'values', evidence: without.map(v => v.name) });
      const extra = uniq(F.standards.map(s => s.value).filter(v => v && !F.d3values.some(x => x.name.toLowerCase() === v.toLowerCase())));
      if (extra.length) add('cul_new_values', 'cultural', 'opportunity', { observed: `Your standards introduce ${listJoin(extra.map(v => q(v)))}, which ${extra.length === 1 ? 'isn’t' : 'aren’t'} among your Day 3 core values.`, why: 'Keeping one list of values avoids mixed messages.', meaning: '', adjustment: `Decide whether ${q(extra[0])} belongs in your core values, and add it if so.`, section: 'values', evidence: extra });
      const dep = F.ws_findings.find(f => f.id === 'leadership_dependency' || f.id === 'decision_conflict');
      if (dep && intent) add('cul_standards_dependency', 'cultural', 'contradiction', { observed: `Your philosophy points toward distributed decisions, but your working standards show: ${dep.title.toLowerCase()}.`, why: 'Standards are how people actually work; they carry more weight than the philosophy behind them.', meaning: 'Team members may keep checking with you even where you intend them not to.', adjustment: dep.action || 'Bring the standards in line with your decision rights.', section: 'values', evidence: arr(dep.evidence).map(e => e.label).slice(0, 4) });
    } else add('cul_open', 'cultural', 'not_yet', { observed: !F.d3values.length ? 'Core values aren’t defined yet.' : 'No working standards are saved yet.', why: 'Cultural alignment compares your values with the standards that put them into practice.', meaning: '', adjustment: !F.d3values.length ? 'Complete your Leadership Philosophy (Day 3).' : 'Save one working standard (Day 6).', section: 'values', evidence: [] });
    // Capacity
    if (Number.isFinite(F.owner_now) && Number.isFinite(F.owner_next) && F.owner_next < F.owner_now) add('cap_owner_share', 'capacity', 'strength', { observed: `Your design moves you from owning ${F.owner_now}% of functions to ${F.owner_next}%.`, why: 'Every function you hand off frees time for leading the business.', meaning: '', adjustment: '', section: 'architecture', evidence: [] });
    const heldUnclear = F.owner_roles.filter(r => F.clarity[r.id] && F.clarity[r.id] !== 'clearly_defined');
    if (F.owner_roles.length >= 2 && heldUnclear.length) add('cap_owner_roles', 'capacity', 'opportunity', { observed: `You hold ${plural(F.owner_roles.length, 'role')}, and ${listJoin(heldUnclear.map(r => q(r.title)))} ${heldUnclear.length === 1 ? 'isn’t' : 'aren’t'} clearly defined yet.`, why: 'Roles you hold are easiest to hand off when what “done well” means is written down.', meaning: 'Handing these roles off later may take longer than it needs to.', adjustment: `Finish the outcomes and success standards for ${q(heldUnclear[0].title)}.`, section: 'roles', evidence: heldUnclear.map(r => r.title) });
    if (F.decisions.length >= 3 && F.retained.length / F.decisions.length >= 0.5 && !solo) add('cap_retained', 'capacity', 'opportunity', { observed: `You retain ${F.retained.length} of ${F.decisions.length} documented decisions.`, why: 'Retained decisions are part of your weekly workload.', meaning: 'Your capacity for growth work may stay limited by routine decisions.', adjustment: 'Pick one retained decision to delegate with a limit.', section: 'decisions', evidence: F.retained.slice(0, 4).map(d => d.name) });
    const proc = F.standards.filter(s => s.needs_process);
    if (proc.length) add('cap_systems', 'capacity', 'opportunity', { observed: `${plural(proc.length, 'working standard')} depend${proc.length === 1 ? 's' : ''} on a process that may not be documented yet.`, why: 'A standard says what is expected; a system makes it repeatable without you.', meaning: 'This is exactly what Week Two is for.', adjustment: `Note the process behind ${q(proc[0].name)}; you’ll build it in Week Two.`, section: 'values', evidence: proc.map(s => s.name) });
    return O;
  }

  // ------------------------------------------------------------ signature, summary, priorities
  function signature(def, related) { return hash(JSON.stringify([facts(def, related).business, observations(def, related).map(o => [o.id, o.observed]), scenesInput(def, related)])); }
  function scenesInput(def, related) { const F = facts(def, related); return [F.completed_days, F.functions.length, F.roles.length, F.decisions.length, F.standards.length, F.philosophy.slice(0, 200)]; }
  function executiveSummary(def, answers, related) {
    related = withName(answers, related);
    const a = normalize(def, answers);
    if (a.ai && a.ai.sig === signature(def, related) && a.ai.executive_summary) return { text: a.ai.executive_summary, ai: true };
    const F = facts(def, related);
    const O = observations(def, related);
    const bits = [];
    const parts = [[F.functions.length, 'business function', 'mapped'], [F.roles.length, 'role', 'defined'], [F.decisions.length, 'decision', 'documented'], [F.standards.length, 'working standard', 'written']].filter(x => x[0]).map(([n, w, v]) => `${plural(n, w)} ${v}`);
    bits.push(`${F.business ? `${F.business}’s` : 'Your'} Week One architecture${parts.length ? ` includes ${listJoin(parts)}` : ' is just beginning'}.`);
    if (F.objective) bits.push(`The intended direction: ${q(F.objective)}.`);
    const s = O.find(o => o.kind === 'strength'), c = O.find(o => o.kind === 'contradiction') || O.find(o => o.kind === 'opportunity');
    if (s) bits.push(`A real strength: ${s.observed.charAt(0).toLowerCase()}${s.observed.slice(1)}`);
    if (c) bits.push(`The most important alignment opportunity: ${c.observed.charAt(0).toLowerCase()}${c.observed.slice(1)}`);
    bits.push('These decisions are documented; putting them into practice is the work ahead.');
    return { text: bits.join(' '), ai: false };
  }
  function aiAlignment(def, answers, related) { const a = normalize(def, answers); return a.ai && a.ai.sig === signature(def, related) ? a.ai.alignment : {}; }
  function priorities(def, answers, related) {
    const a = normalize(def, answers);
    const F = facts(def, related);
    const O = observations(def, related).filter(o => o.adjustment && o.kind !== 'strength' && o.kind !== 'not_yet');
    const out = [];
    const push = (text, from) => { if (text && !out.some(x => x.text === text)) out.push({ text, from }); };
    for (const o of O) { const r = a.recs[o.id]; if (r && r.status === 'accepted') push(o.adjustment, 'Accepted recommendation'); if (r && r.status === 'revised') push(r.text, 'Your revised recommendation'); }
    push(F.decision_improvement, 'Your Day 5 improvement');
    push(F.commitment, 'Your Day 2 commitment');
    for (const p of F.ws_priorities.slice(0, 2)) push(p, 'Your Day 6 priorities');
    for (const o of O) if (!a.recs[o.id]) push(o.adjustment, 'Recommendation');
    if (a.reflection.commitment) out.unshift({ text: a.reflection.commitment, from: 'Your seven-day commitment' });
    return out.slice(0, 6);
  }

  // ------------------------------------------------------------ the document (ten sections of typed blocks)
  // Block sources: 'input' (the member's own words or choices), 'ai' (AI interpretation), 'rec' (recommendation), 'rule'.
  function blueprint(def, answers, related, nowIso) {
    related = withName(answers, related);
    const a = normalize(def, answers);
    const F = facts(def, related);
    const O = observations(def, related);
    const ai = aiAlignment(def, answers, related);
    const sum = executiveSummary(def, answers, related);
    const sec = id => Object.assign({}, def.sections.find(s => s.id === id), { blocks: [] });
    const S = {};
    const open = (s, day, what) => s.blocks.push({ type: 'open', text: `${what} is still open. Complete Day ${day} to add it to your blueprint.`, day });
    S.summary = sec('summary'); S.summary.blocks.push({ type: 'p', text: sum.text, source: sum.ai ? 'ai' : 'rule', private: true });
    S.summary.blocks.push({ type: 'kv', items: [['Exercises completed', `${F.completed_days.length} of 6`], ['Business functions', String(F.functions.length)], ['Roles', String(F.roles.length)], ['Documented decisions', String(F.decisions.length)], ['Working standards', String(F.standards.length)]] });
    S.health = sec('health');
    if (F.audit.profile || F.audit.gaps.length) {
      if (F.audit.profile) S.health.blocks.push({ type: 'kv', items: [['Operator type', F.audit.profile]], source: 'input' });
      if (F.audit.strengths.length) S.health.blocks.push({ type: 'list', title: 'Strengths in place', items: F.audit.strengths.slice(0, 6), source: 'input' });
      if (F.audit.gaps.length) S.health.blocks.push({ type: 'list', title: 'Opportunities for intentional improvement', items: F.audit.gaps.slice(0, 8).map(g => g.label), source: 'input', private: true });
    } else open(S.health, 1, 'The Operations Audit');
    S.direction = sec('direction');
    if (F.objective) {
      S.direction.blocks.push({ type: 'kv', items: [['Next-stage objective', F.objectives.length > 1 ? listJoin(F.objectives) : F.objective]].concat(F.commitment ? [['Commitment', F.commitment]] : []), source: 'input' });
    } else open(S.direction, 2, 'Your organizational direction');
    S.architecture = sec('architecture');
    if (F.functions.length) {
      S.architecture.blocks.push({ type: 'table', head: ['Business function', 'Owner today', 'Owner next stage'], rows: F.functions.map(f => [f.name, f.current.owner_label + (f.current.person ? ` (${f.current.person})` : ''), (f.next && f.next.owner_label) || '—']), source: 'input' });
      if (Number.isFinite(F.owner_now)) S.architecture.blocks.push({ type: 'kv', items: [['Functions owned by you today', `${F.owner_now}%`], ['Next stage', Number.isFinite(F.owner_next) ? `${F.owner_next}%` : '—']], source: 'rule' });
    } else open(S.architecture, 2, 'Your Business Function Map');
    S.leadership = sec('leadership');
    if (F.philosophy || F.commitments.length) {
      if (F.philosophy) S.leadership.blocks.push({ type: 'quote', text: F.philosophy, source: 'input' });
      if (F.commitments.length) S.leadership.blocks.push({ type: 'list', title: 'Leadership commitments', items: F.commitments, source: 'input' });
      if (F.expectations.length) S.leadership.blocks.push({ type: 'list', title: 'Team expectations', items: F.expectations, source: 'input' });
      if (F.principles.length) S.leadership.blocks.push({ type: 'list', title: 'Decision-making and communication principles', items: F.principles, source: 'input' });
    } else open(S.leadership, 3, 'Your Leadership Philosophy');
    S.roles = sec('roles');
    if (F.roles.length) S.roles.blocks.push({ type: 'items', items: F.roles.map(r => ({ title: r.title, meta: [r.status === 'future' ? 'Future role' : 'Current role', r.arrangement === 'owner' ? 'Held by you' : r.owner_name || '', arr(r.functions).map(f => f.name).join(', ')].filter(Boolean).join(' · '),
      text: r.purpose || '', list: arr(r.outcomes).map(o => o.text) })), source: 'input' });
    else open(S.roles, 4, 'Your Role Blueprints');
    S.decisions = sec('decisions');
    if (F.decisions.length) {
      S.decisions.blocks.push({ type: 'kv', items: [['Delegated today', String(F.delegated_now.length)], ['Planned for future delegation', String(F.delegated_next.length)], ['Retained by you', String(F.retained.length)]], source: 'rule' });
      S.decisions.blocks.push({ type: 'list', title: 'Decision-making standards', items: F.decisions.map(d => d.standard || d.name), source: 'input' });
      if (F.raci.length) {
        const cols = uniq(F.raci.flatMap(x => Object.keys(x.cells || {})));
        S.decisions.blocks.push({ type: 'table', title: 'RACI', head: ['Activity'].concat(cols.map(c => F.party(c) === 'you' ? 'You' : F.party(c))), rows: F.raci.map(x => [x.name].concat(cols.map(c => (x.cells[c] === 'AR' ? 'A/R' : x.cells[c] || '–')))), source: 'input' });
      }
    } else open(S.decisions, 5, 'Your Decision Rights');
    S.values = sec('values');
    if (F.d3values.length || F.standards.length) {
      if (F.d3values.length) S.values.blocks.push({ type: 'items', title: 'Core values', items: F.d3values.map(v => ({ title: v.name, text: v.definition || '', list: arr(v.looks).slice(0, 3) })), source: 'input' });
      if (F.standards.length) S.values.blocks.push({ type: 'items', title: 'Operating standards', items: F.standards.map(s => ({ title: s.name, meta: [s.value, arr(s.role_names).join(', ')].filter(Boolean).join(' · '), text: s.standard, list: [s.trigger && `When: ${s.trigger}`, s.success && `Success: ${s.success}`].filter(Boolean) })), source: 'input' });
    } else open(S.values, 6, 'Your core values and standards');
    S.alignment = sec('alignment');
    S.alignment.blocks.push({ type: 'alignment', dimensions: def.dimensions.map(d => ({ id: d.id, label: d.label, question: d.question,
      items: O.filter(o => o.dimension === d.id).map(o => Object.assign({}, o, ai[o.id] ? { observed: ai[o.id].observed || o.observed, why: ai[o.id].why || o.why, meaning: ai[o.id].meaning || o.meaning, adjustment: ai[o.id].adjustment || o.adjustment, ai: true } : {},
        { rec: a.recs[o.id] || null })) })) });
    S.priorities = sec('priorities');
    const pr = priorities(def, answers, related);
    const mine = pr.filter(p => p.from !== 'Recommendation'), sugg = pr.filter(p => p.from === 'Recommendation');
    if (mine.length) S.priorities.blocks.push({ type: 'ol', items: mine.map(p => `${p.text} (${p.from})`), source: 'input' });
    if (sugg.length) S.priorities.blocks.push({ type: 'list', title: mine.length ? 'Further recommendations to consider' : 'Recommendations to consider', items: sugg.map(p => p.text), source: 'rec', private: true });
    return { title: def.document.title, brand: def.document.brand, business: F.business, generated_at: nowIso || new Date().toISOString(),
      version: (a.ai && a.ai.generated_at) ? `1.${String(a.ai.generated_at).slice(0, 10).replace(/-/g, '')}` : '1.0', sections: def.sections.map(s => S[s.id]),
      updated_at: (related && related.profile && related.profile.updated_at) || null };
  }

  // ------------------------------------------------------------ plain text (copy, presentation prompt)
  function blueprintText(doc, { includePrivate = true } = {}) {
    const L = [];
    L.push(`${doc.business ? `${doc.business} · ` : ''}${doc.title}`, '');
    for (const s of doc.sections) {
      if (!includePrivate && (s.id === 'health' || s.id === 'alignment')) continue;
      L.push(`${s.number}. ${s.title.toUpperCase()}`);
      for (const b of s.blocks) {
        if (!includePrivate && b.private) continue;
        if (b.type === 'p' || b.type === 'quote' || b.type === 'open') L.push(b.text);
        if (b.type === 'kv') for (const [k, v] of b.items) L.push(`${k}: ${v}`);
        if (b.type === 'list' || b.type === 'ol') { if (b.title) L.push(`${b.title}:`); b.items.forEach((x, i) => L.push(`${b.type === 'ol' ? `${i + 1}.` : '•'} ${x}`)); }
        if (b.type === 'table') { if (b.title) L.push(`${b.title}:`); L.push(b.head.join(' | ')); for (const r of b.rows) L.push(r.join(' | ')); }
        if (b.type === 'items') { if (b.title) L.push(`${b.title}:`); for (const it of b.items) { L.push(`• ${it.title}${it.meta ? ` (${it.meta})` : ''}${it.text ? `: ${it.text}` : ''}`); for (const x of it.list || []) L.push(`    – ${x}`); } }
        if (b.type === 'alignment') for (const d of b.dimensions) { L.push(`${d.label}:`); for (const o of d.items) { if (o.rec && o.rec.status === 'dismissed') continue; L.push(`  • [${o.kind === 'not_yet' ? 'not yet assessed' : o.kind}] ${o.observed}${o.adjustment && o.kind !== 'strength' ? ` Adjustment: ${o.rec && o.rec.status === 'revised' ? o.rec.text : o.adjustment}` : ''}`); } }
      }
      L.push('');
    }
    return L.join('\n').trim();
  }
  function presentationPrompt(def, answers, related, o) {
    related = withName(answers, related);
    const opts = o || {};
    const doc = blueprint(def, answers, related);
    const purpose = (def.presentation.purposes.find(p => p.id === opts.purpose) || def.presentation.purposes[def.presentation.purposes.length - 1]);
    const includePrivate = opts.include_private === undefined ? purpose.private_default : !!opts.include_private;
    const name = doc.business || 'my business';
    const prefs = [`Purpose: ${purpose.label}.`, opts.slides ? `Target length: about ${Math.min(60, Math.max(3, Number(opts.slides) || 0))} slides.` : '', opts.colors ? `Brand colors: ${str(opts.colors, 200)}.` : '', opts.tone ? `Tone: ${str(opts.tone, 120)}.` : ''].filter(Boolean).join('\n');
    return `Act as an executive presentation designer and organizational strategy consultant. Create a professional presentation for ${name} based on the Business Architecture Blueprint provided below. The presentation should communicate our organizational direction, business structure, leadership philosophy, roles and ownership, decision-making authority, core values, operating standards and implementation priorities. Use clear executive-level language, concise slide content and appropriate visual frameworks. Include organizational diagrams, ownership maps and decision-making tables where relevant. Distinguish current business conditions from proposed future conditions. Do not invent information or introduce unsupported claims. Use my provided brand colors, fonts and visual identity, or ask me for those preferences before finalizing the design.

Presentation preferences:
${prefs}
${includePrivate ? '' : '\nThis version is for a wider audience: operational gaps and private alignment recommendations have been left out, so do not speculate about them.\n'}
BUSINESS ARCHITECTURE BLUEPRINT
${blueprintText(doc, { includePrivate })}`;
  }

  // ------------------------------------------------------------ AI synthesis (host-provided)
  function synthesisPrompt(def, answers, related) {
    related = withName(answers, related);
    const F = facts(def, related);
    const O = observations(def, related);
    const S = scenes(def, {}, related);
    const system = `You are an executive organizational strategist writing a personal Week One review for a small-business owner in the Smooth Operators program.
Write warmly, with substance, like a trusted advisor: celebratory without hype, specific, plain English, second person.
Rules:
- Use only facts in the JSON. Never invent accomplishments, numbers, roles, values, names or business information.
- Documenting something is not doing it: say "you defined", "you documented", "you plan to", never "you have delegated" unless the data says it is current.
- Connect decisions across days (direction → structure → leadership → roles → decisions → standards); don't just summarize each day.
- Quote the owner's own words briefly where it helps (philosophy, values).
- For incomplete days, acknowledge what is done and frame the rest as the next part of their architecture.
- Alignment items: keep each item's meaning and kind; improve the wording; use "may"/"could" for implications; no scores.`;
    const prompt = `Business: ${F.business || 'not named'}.
Facts (JSON): ${JSON.stringify({ completed_days: F.completed_days, started_days: F.started_days, operator_type: F.audit.profile, strengths: F.audit.strengths.slice(0, 4), gaps: F.audit.gaps.slice(0, 4).map(g => g.label),
  objective: F.objective, commitment: F.commitment, owner_share_now: F.owner_now, owner_share_next: F.owner_next, changing: F.changing.slice(0, 5).map(f => `${f.name}: ${f.current.owner_label} → ${f.next.owner_label}`),
  philosophy: F.philosophy.slice(0, 800), commitments: F.commitments.slice(0, 5), values: F.d3values.map(v => ({ name: v.name, looks: arr(v.looks).slice(0, 2) })),
  roles: F.roles.slice(0, 8).map(r => ({ title: r.title, held_by_owner: r.arrangement === 'owner', future: r.status === 'future', outcomes: arr(r.outcomes).slice(0, 3).map(o => o.text) })),
  decisions_delegated_today: F.delegated_now.map(d => d.name).slice(0, 6), decisions_planned_future: F.delegated_next.map(d => d.name).slice(0, 6), decisions_retained: F.retained.map(d => d.name).slice(0, 6),
  standards: F.standards.slice(0, 6).map(s => ({ name: s.name, value: s.value, standard: s.standard })) })}
Scenes (id, headline, the rule-based draft): ${JSON.stringify(S.filter(s => s.id !== 'built').map(s => ({ id: s.id, headline: s.headline, draft: s.narrative })))}
Alignment observations (keep ids and kinds): ${JSON.stringify(O.map(o => ({ id: o.id, dimension: o.dimension, kind: o.kind, observed: o.observed, why: o.why, meaning: o.meaning, adjustment: o.adjustment })))}
Write: "executive_summary" (4–6 sentences), "scenes" (one narrative per scene id, 2–3 sentences each), "alignment" (one rewrite per observation id).`;
    const item = { type: 'object', additionalProperties: false, required: ['id', 'observed', 'why', 'meaning', 'adjustment'], properties: { id: { type: 'string' }, observed: { type: 'string' }, why: { type: 'string' }, meaning: { type: 'string' }, adjustment: { type: 'string' } } };
    const schema = { type: 'object', additionalProperties: false, required: ['executive_summary', 'scenes', 'alignment'], properties: {
      executive_summary: { type: 'string' },
      scenes: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['id', 'narrative'], properties: { id: { type: 'string' }, narrative: { type: 'string' } } } },
      alignment: { type: 'array', items: item } } };
    return { system, prompt, schema, sig: signature(def, related), max_tokens: 8000, timeout_ms: 55000 };
  }
  function cleanSynthesis(def, answers, related, reply) {
    related = withName(answers, related);
    if (!reply || typeof reply.executive_summary !== 'string') return null;
    const ok = groundedCheck(def, related);
    const sceneIds = new Set(def.scenes.map(s => s.id).filter(id => id !== 'built'));
    const obs = new Set(observations(def, related).map(o => o.id));
    const L = def.limits;
    // Anything that fails the fact-check is dropped, and the rule-based wording shows instead.
    const keep = (t, max) => { const v = para(t, max); return v && ok(v) ? v : ''; };
    return { sig: signature(def, related), generated_at: new Date().toISOString(), executive_summary: keep(reply.executive_summary, L.text),
      scenes: Object.fromEntries(arr(reply.scenes).filter(x => x && sceneIds.has(x.id) && typeof x.narrative === 'string').map(x => [x.id, keep(x.narrative, 900)]).filter(([, v]) => v)),
      alignment: Object.fromEntries(arr(reply.alignment).filter(x => x && obs.has(x.id)).map(x => { const f = { observed: keep(x.observed, 800), why: keep(x.why, 800), meaning: keep(x.meaning, 800), adjustment: keep(x.adjustment, 800) };
        return [x.id, f.observed ? f : null]; }).filter(([, v]) => v)) };
  }

  // ------------------------------------------------------------ fact-check for AI wording
  // AI text may only restate the member's data. It fails if it brings in a number that isn't in their data,
  // claims outside evidence (research, statistics, benchmarks, experts), or says a documented plan is done.
  const OUTSIDE = /\b(research|studies|study|surveys?|data)\s+(shows?|suggests?|finds?|found|indicates?|proves?)\b|\baccording to\b|\bstatistic(s|ally)?\b|\bon average\b|\bindustry (average|benchmark|standard)s?\b|\bbenchmarks?\b|\bexperts? (say|agree|recommend)\b|\b(most|many|the majority of|\d+% of) (businesses|companies|owners|leaders|founders|organizations)\b|\bproven\b|\bscientific/i;
  const DONE = /\byou(’|')?ve (already )?(implemented|rolled out|put in place|transformed|eliminated|fixed|solved)\b|\byou have (already )?(implemented|rolled out|put in place|transformed|eliminated|fixed|solved)\b|\bis now (fully )?(running|in place|implemented|operating)\b|\bnow runs without you\b/i;
  function groundedCheck(def, related) {
    const F = facts(def, related);
    const source = JSON.stringify([F, observations(def, related).map(o => [o.observed, o.why, o.meaning, o.adjustment]), scenes(def, {}, related).map(s => [s.narrative, s.insights])]);
    const known = new Set((source.match(/\d+(?:\.\d+)?/g) || []).map(n => String(Number(n))));
    const WORDNUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
    // The most of each thing this member has: a number next to the noun can't exceed it.
    const MAX = { function: F.functions.length, role: F.roles.length, decision: F.decisions.length, standard: F.standards.length, value: F.valueNames.length,
      outcome: F.outcomes.length, exercise: 6, day: 7, activity: F.raci.length, gap: F.audit.gaps.length, strength: F.audit.strengths.length };
    const NOUN = /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(?:\w+\s+){0,2}?(functions?|roles?|decisions?|standards?|values?|outcomes?|exercises?|days?|activit(?:y|ies)|gaps?|strengths?)\b/gi;
    return text => {
      if (OUTSIDE.test(text) || DONE.test(text)) return false;
      for (const n of (text.match(/\d+(?:\.\d+)?/g) || [])) if (!known.has(String(Number(n)))) return false;
      let m;
      NOUN.lastIndex = 0;
      while ((m = NOUN.exec(text))) {
        const n = /\d/.test(m[1]) ? Number(m[1]) : WORDNUM[m[1].toLowerCase()];
        const noun = m[2].toLowerCase().replace(/ies$/, 'y').replace(/s$/, '');
        if (noun in MAX && n > MAX[noun]) return false;
      }
      return true;
    };
  }

  // ------------------------------------------------------------ completion & host hooks
  function validateSubmit(def, answers) {
    const a = normalize(def, answers);
    const m = [];
    if (!a.reflection.text) m.push({ id: 'reflection', label: 'Write your reflection.' });
    if (!a.reflection.commitment) m.push({ id: 'commitment', label: 'Name one change for the next seven days.' });
    return { complete: !m.length, missing: m };
  }
  function hasAnyAnswer(answers) { const a = answers || {}; return !!(a.story_seen_at || a.ai || (a.reflection && a.reflection.text) || (a.recs && Object.keys(a.recs).length)); }
  function deriveStatus(answers, submittedAt) { return submittedAt ? 'completed' : hasAnyAnswer(answers) ? 'in_progress' : 'not_started'; }
  function progress(def, answers) { const a = normalize(def, answers); const done = !!(a.reflection.text && a.reflection.commitment); return { answered: done ? 1 : 0, total: 1, label: done ? 'Blueprint reviewed' : a.story_seen_at ? 'Story watched' : 'Not started' }; }
  function computeResults(def, answers, context, related) { const a = normalize(def, answers); return { reflected_at: a.reflection.saved_at, recommendations: Object.keys(a.recs).length }; }
  function resultLabel(results) { return results && results.reflected_at ? 'Blueprint reviewed' : null; }
  // Mirrors the closing reflection into My Journal (the host stores it as a journal entry).
  function journalNote(def, answers) {
    const a = normalize(def, answers);
    if (!a.reflection.text && !a.reflection.commitment) return null;
    return { id: a.reflection.journal_note_id, title: def.closing.journal_title,
      body: `${def.closing.reflection}\n\n${a.reflection.text}\n\nMy seven-day change: ${a.reflection.commitment}`.trim() };
  }
  function blueprintSection(def, answers, results, related) { return blueprint(def, answers, related); }
  function checkDefinition(def) {
    const p = [];
    if (def.id !== TOOL_ID) p.push('id');
    if (def.scenes.length !== 8) p.push('eight scenes');
    if (def.sections.length !== 10) p.push('ten sections');
    if (def.dimensions.length !== 5) p.push('five dimensions');
    return p;
  }

  return { TOOL_ID, SCHEMA_VERSION, normalize, facts, groundedCheck, withName, scenes, observations, signature, executiveSummary, priorities, blueprint, blueprintText, presentationPrompt,
    synthesisPrompt, cleanSynthesis, validateSubmit, hasAnyAnswer, deriveStatus, progress, computeResults, resultLabel, journalNote, blueprintSection, checkDefinition };
});
