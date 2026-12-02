/* Omi Toolkit · Role Architect engine (schema version 1).
   Pure functions shared by the browser player and the server.

   The Role Architect holds every role in a business. Its first active part is the
   Role Blueprint (Day 4): role, purpose, outcomes, responsibilities, success
   standards, collaboration. Decision Rights and the RACI Matrix (Day 5) are
   reserved in the answers and read these same stable IDs later.

   Answers shape:
   { roles: [{
       id: 'r_…', title, function_ids: [], function_other, owner_name, arrangement, status: 'current'|'future',
       reports_to: { role_id, text }, purpose,
       outcomes: [{ id: 'o_…', text }],
       responsibilities: [{ id: 'p_…', text, outcome_ids: [] }],
       standards: [{ id: 's_…', text, outcome_id }],
       relations: [{ id: 'h_…', kind, role_id, role_name, receives, provides, output_to_role_id, output_to_name }],
       step, completed_at, analyzed_sig, archived, created_at, updated_at }],
     decision_rights: {}, raci: {} }        // reserved for Day 5

   Nothing here invents facts about a business: suggestions come from the member's
   own words, the written library in the definition, or (on the server) AI the
   member accepts, edits or rejects. The analysis frames everything as what the
   answers may suggest. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.OmiToolkit = root.OmiToolkit || {};
    root.OmiToolkit.engines = root.OmiToolkit.engines || {};
    root.OmiToolkit.engines['role-architect'] = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TOOL_ID = 'role-architect';
  const SCHEMA_VERSION = 1;
  const STEPS = ['identify', 'purpose', 'outcomes', 'responsibilities', 'standards', 'collaboration'];
  const ID = { role: /^r_[a-z0-9]{3,24}$/, outcome: /^o_[a-z0-9]{3,24}$/, resp: /^p_[a-z0-9]{3,24}$/, std: /^s_[a-z0-9]{3,24}$/, rel: /^h_[a-z0-9]{3,24}$/ };
  const FN_ID = /^[a-z0-9_]{1,40}$/;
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
  // Keep IDs stable; repair a missing or malformed one deterministically so saves never churn.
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
    const arrangements = def.arrangements.map(x => x.id);
    const kinds = def.relation_kinds.map(x => x.id);
    const seenRole = new Set();
    const roles = arr(a.roles).slice(0, L.roles).map((r0, ri) => {
      const r = r0 && typeof r0 === 'object' ? r0 : {};
      const id = fixId(r.id, ID.role, 'r', ri, seenRole);
      const seen = new Set();
      const outcomes = arr(r.outcomes).slice(0, L.outcomes).map((o, i) => ({ id: fixId(o && o.id, ID.outcome, 'o', `${ri}x${i}`, seen), text: str(o && o.text, L.text) })).filter(o => o.text);
      const oids = new Set(outcomes.map(o => o.id));
      return {
        id,
        title: str(r.title, L.title),
        function_ids: uniq(arr(r.function_ids).filter(f => typeof f === 'string' && FN_ID.test(f))).slice(0, 6),
        function_other: str(r.function_other, L.name),
        owner_name: str(r.owner_name, L.name),
        arrangement: arrangements.includes(r.arrangement) ? r.arrangement : '',
        status: r.status === 'future' ? 'future' : r.status === 'current' ? 'current' : '',
        reports_to: { role_id: r.reports_to && typeof r.reports_to.role_id === 'string' && ID.role.test(r.reports_to.role_id) && r.reports_to.role_id !== id ? r.reports_to.role_id : null, text: str(r.reports_to && r.reports_to.text, L.name) },
        purpose: para(r.purpose, L.purpose),
        outcomes,
        responsibilities: arr(r.responsibilities).slice(0, L.responsibilities).map((p, i) => ({ id: fixId(p && p.id, ID.resp, 'p', `${ri}x${i}`, seen), text: str(p && p.text, L.text),
          outcome_ids: uniq(arr(p && p.outcome_ids).filter(x => oids.has(x))) })).filter(p => p.text),
        standards: arr(r.standards).slice(0, L.standards).map((s, i) => ({ id: fixId(s && s.id, ID.std, 's', `${ri}x${i}`, seen), text: str(s && s.text, L.text),
          outcome_id: s && oids.has(s.outcome_id) ? s.outcome_id : null })).filter(s => s.text),
        relations: arr(r.relations).slice(0, L.relations).map((h, i) => ({ id: fixId(h && h.id, ID.rel, 'h', `${ri}x${i}`, seen),
          kind: kinds.includes(h && h.kind) ? h.kind : 'collaborates',
          role_id: h && typeof h.role_id === 'string' && ID.role.test(h.role_id) && h.role_id !== id ? h.role_id : null,
          role_name: str(h && h.role_name, L.name), receives: str(h && h.receives, L.text), provides: str(h && h.provides, L.text),
          output_to_role_id: h && typeof h.output_to_role_id === 'string' && ID.role.test(h.output_to_role_id) ? h.output_to_role_id : null,
          output_to_name: str(h && h.output_to_name, L.name) })).filter(h => h.role_id || h.role_name),
        step: STEPS.includes(r.step) || r.step === 'review' ? r.step : 'identify',
        completed_at: typeof r.completed_at === 'string' && ISO.test(r.completed_at) ? r.completed_at : null,
        analyzed_sig: typeof r.analyzed_sig === 'string' ? r.analyzed_sig.slice(0, 40) : null,
        archived: r.archived === true,
        created_at: typeof r.created_at === 'string' && ISO.test(r.created_at) ? r.created_at : null,
        updated_at: typeof r.updated_at === 'string' && ISO.test(r.updated_at) ? r.updated_at : null,
      };
    });
    // Links to roles that no longer exist become plain names (nothing silently disappears).
    const byId = new Map(roles.map(r => [r.id, r]));
    for (const r of roles) {
      if (r.reports_to.role_id && !byId.has(r.reports_to.role_id)) r.reports_to.role_id = null;
      for (const h of r.relations) {
        if (h.role_id && !byId.has(h.role_id)) h.role_id = null;
        if (h.output_to_role_id && !byId.has(h.output_to_role_id)) h.output_to_role_id = null;
      }
      r.relations = r.relations.filter(h => h.role_id || h.role_name);
    }
    return { roles, decision_rights: a.decision_rights && typeof a.decision_rights === 'object' && !Array.isArray(a.decision_rights) ? a.decision_rights : {},
      raci: a.raci && typeof a.raci === 'object' && !Array.isArray(a.raci) ? a.raci : {} };
  }

  function blankRole(def, init) {
    const now = new Date().toISOString();
    return Object.assign({ id: uid('r'), title: '', function_ids: [], function_other: '', owner_name: '', arrangement: '', status: '', reports_to: { role_id: null, text: '' },
      purpose: '', outcomes: [], responsibilities: [], standards: [], relations: [], step: 'identify', completed_at: null, analyzed_sig: null, archived: false,
      created_at: now, updated_at: now }, init || {});
  }
  // Business Function Map owner → role fields (no guessing beyond what the map says).
  const MAP_ARRANGEMENT = { me: 'owner', partner: 'owner', team_full_time: 'employee', team_part_time: 'employee', contractor: 'contractor', provider: 'contractor', unassigned: 'unassigned' };
  function roleFromFunction(def, fn) {
    const cur = (fn && fn.current) || {};
    const next = (fn && fn.next) || {};
    const lib = def.library[fn.id];
    const futureOnly = cur.owner === 'not_applicable' || (cur.owner === 'unassigned' && next.owner === 'future_hire');
    return blankRole(def, {
      title: lib ? lib.title : `${fn.name} Lead`,
      function_ids: [fn.id],
      owner_name: cur.owner === 'me' ? 'Me' : cur.owner === 'partner' ? (cur.person || 'Co-owner') : (cur.person || (cur.owner === 'shared' ? (cur.primary_name || '') : '')),
      arrangement: futureOnly ? 'unassigned' : (MAP_ARRANGEMENT[cur.owner] || ''),
      status: futureOnly ? 'future' : 'current',
    });
  }
  function duplicateRole(def, role) {
    const map = {};
    const nid = (p, old) => (map[old] = uid(p));
    const r = JSON.parse(JSON.stringify(role));
    const now = new Date().toISOString();
    r.id = uid('r'); r.title = `Copy of ${role.title || 'role'}`.slice(0, def.limits.title);
    r.outcomes.forEach(o => { o.id = nid('o', o.id); });
    r.responsibilities.forEach(p => { p.id = uid('p'); p.outcome_ids = p.outcome_ids.map(x => map[x]).filter(Boolean); });
    r.standards.forEach(s => { s.id = uid('s'); s.outcome_id = s.outcome_id ? map[s.outcome_id] || null : null; });
    r.relations.forEach(h => { h.id = uid('h'); });
    Object.assign(r, { step: 'identify', completed_at: null, analyzed_sig: null, archived: false, created_at: now, updated_at: now });
    return r;
  }
  // A role other roles point to, or a finished blueprint, is archived rather than deleted.
  function canDelete(answers, roleId) {
    const r = answers.roles.find(x => x.id === roleId);
    if (!r || r.completed_at) return false;
    return !answers.roles.some(o => o.id !== roleId && (o.reports_to.role_id === roleId || o.relations.some(h => h.role_id === roleId || h.output_to_role_id === roleId)));
  }

  // ------------------------------------------------------------ validation
  function functionNames(def, related) {
    const m = new Map(def.functions.map(f => [f.id, f.name]));
    for (const f of (related && related.map_functions) || []) m.set(f.id, f.name);
    return m;
  }
  function validateStep(def, role, step) {
    const missing = [];
    const need = (ok, id, label) => { if (!ok) missing.push({ id, label, step }); };
    if (step === 'identify') {
      need(role.title, 'title', 'Give the role a title.');
      need(role.function_ids.length || role.function_other, 'functions', 'Choose the business function this role belongs to.');
      need(role.status, 'status', 'Say whether this is a current or future role.');
    } else if (step === 'purpose') need(role.purpose, 'purpose', 'Write why this role exists.');
    else if (step === 'outcomes') need(role.outcomes.length, 'outcomes', 'Add at least one outcome this role owns.');
    else if (step === 'responsibilities') need(role.responsibilities.length, 'responsibilities', 'Add at least one responsibility.');
    else if (step === 'standards') need(role.standards.length, 'standards', 'Add at least one success standard.');
    return { complete: !missing.length, missing };
  }
  function roleValidation(def, role) {
    const missing = [];
    for (const s of STEPS) missing.push(...validateStep(def, role, s).missing);
    return { complete: !missing.length, missing };
  }
  const isComplete = (def, role) => !!(role && !role.archived && role.completed_at && roleValidation(def, role).complete);
  const active = a => a.roles.filter(r => !r.archived);
  function validateSubmit(def, answers) {
    const a = normalize(def, answers);
    const done = active(a).filter(r => isComplete(def, r));
    return done.length ? { complete: true, missing: [] } : { complete: false, missing: [{ id: 'blueprint', label: 'Complete at least one Role Blueprint.', step: 'identify' }] };
  }
  function hasAnyAnswer(answers) { const a = answers || {}; return !!(a.roles && a.roles.length); }
  function deriveStatus(answers, submittedAt) { return submittedAt ? 'completed' : hasAnyAnswer(answers) ? 'in_progress' : 'not_started'; }
  function progress(def, answers) {
    const a = normalize(def, answers);
    const act = active(a);
    const done = act.filter(r => isComplete(def, r)).length;
    const label = done ? `${done} Role Blueprint${done === 1 ? '' : 's'} complete` : act.length ? `${act.length} role${act.length === 1 ? '' : 's'} started` : 'Not started';
    return { answered: done, total: Math.max(1, act.length), label };
  }
  // Short content signature: tells the member their analysis is older than their edits.
  function signature(role) {
    const s = JSON.stringify([role.title, role.purpose, role.status, role.arrangement, role.outcomes, role.responsibilities, role.standards, role.relations, role.reports_to]);
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return h.toString(36);
  }

  // ------------------------------------------------------------ language signals
  const TASK_VERBS = new Set(('run post respond reply answer send process schedule create write update check call email book pay file order review make do handle manage track prepare organize organise '
    + 'follow set clean enter input upload attend coordinate help assist support monitor reconcile invoice draft edit design build fix meet contact research plan publish complete '
    + 'collect gather print scan type answer submit approve verify confirm log record buy purchase ship pack deliver train onboard recruit interview hire run').split(' '));
  const RESULT = /\b(are|is|stay|stays|remain|remains|receive|receives|get|gets|feel|feels|know|knows|has|have|accurate|accurately|on time|consistent|consistently|timely|reliable|reliably|without|current|complete|smooth|smoothly|clear|resolved|paid|met|available|organized|secure|visible|protected|predictable|steady)\b/i;
  const VAGUE = /\b(good|great|well|properly|appropriately|nice|better|best|as needed|happy|fine|efficient|efficiently|stuff|things|various|etc|try|hopefully|quality|whatever|somehow|asap|sometimes)\b/i;
  const OBSERVABLE = /(\b(by|within|every|each|daily|weekly|monthly|quarterly|annually|yearly|deadline|on time|before|after|no later|accurate|accurately|errors?|complete|completed|documented|reported|delivered|resolved|responded|response|reviewed|signed|current|zero|no|all|always|never|same day|business days?|hours?)\b|\d)/i;
  const APPROVAL = /\b((needs?|requires?|awaiting|waits? for|wait for|gets?|get|my|owner'?s?)\s+(my\s+|the owner'?s?\s+)?(approval|sign[- ]?off|ok)|approved by (me|the owner)|(i|owner|the owner) (review|reviews|approve|approves|decide|decides|sign off|signs off|check|checks)|check(s|ed)? with (me|the owner)|ask(s|ed)? (me|the owner)|run (it |them )?by me|to me for (approval|review|sign[- ]?off))\b/i;
  const words = t => String(t || '').trim().split(/\s+/).filter(Boolean);
  const firstWord = t => (words(t)[0] || '').toLowerCase().replace(/[^a-z]/g, '');
  const isTaskLike = t => TASK_VERBS.has(firstWord(t)) && !/\bso that\b/i.test(t);
  const isOutcomeLike = t => !isTaskLike(t) && (RESULT.test(t) || /^(maintain|ensure|keep|protect|grow|increase|reduce|deliver(ed)?)\b/i.test(String(t).trim()));
  const isObservable = t => OBSERVABLE.test(t);
  const isVague = t => words(t).length < 4 || (VAGUE.test(t) && !isObservable(t));
  const STOP = new Set('that this with from into their there they them your have will been were what when which while about every each than then also only more most such over under onto upon both just make made being does done role roles business clients client team'.split(' '));
  const tokens = t => new Set(String(t || '').toLowerCase().match(/[a-z]{4,}/g)?.filter(w => !STOP.has(w)) || []);
  function similar(a, b) {
    const A = tokens(a), B = tokens(b);
    if (!A.size || !B.size) return false;
    let n = 0;
    for (const w of A) if (B.has(w)) n++;
    return n >= 2 && n / Math.min(A.size, B.size) >= 0.6;
  }
  function activityList(t) {
    const parts = String(t || '').split(/[,;]|\band\b/i).map(s => s.trim()).filter(Boolean);
    return parts.length >= 3 && parts.filter(isTaskLike).length >= 2;
  }
  const quote = t => `“${String(t).replace(/[.\s]+$/, '')}”`;

  // ------------------------------------------------------------ assessment
  function roleName(answers, id, fallback) { const r = id && answers.roles.find(x => x.id === id); return r ? (r.title || 'Untitled role') : (fallback || ''); }
  function assessRole(def, answers, roleId, related) {
    const a = answers;
    const r = a.roles.find(x => x.id === roleId);
    if (!r) return null;
    const others = active(a).filter(x => x.id !== r.id);
    const ownerHeld = r.arrangement === 'owner';
    const ownerRoles = active(a).filter(x => x.arrangement === 'owner');
    const D = {};
    const dim = (id, status, note) => { D[id] = { status, note }; };

    // Purpose clarity
    const pw = words(r.purpose).length;
    if (!r.purpose) dim('purpose', 'not_assessed', 'No purpose written yet.');
    else if (activityList(r.purpose) || pw < 5) dim('purpose', 'weak', 'The purpose reads more like a list of activities than a reason for the role to exist.');
    else if (pw >= 8 && (/\bexists? to\b|\bso that\b|\bensur|\bmaintain|\bprotect|\bkeep|\bmake sure\b|\bresponsible for\b/i.test(r.purpose) || !isTaskLike(r.purpose))) dim('purpose', 'strong', 'The role has a clear reason for existing.');
    else dim('purpose', 'partial', 'The purpose is started; it could say more about what the business would lose without this role.');

    // Outcome ownership
    const taskOutcomes = r.outcomes.filter(o => isTaskLike(o.text));
    const resultOutcomes = r.outcomes.filter(o => isOutcomeLike(o.text));
    if (!r.outcomes.length) dim('outcomes', 'not_assessed', 'No outcomes yet.');
    else if (taskOutcomes.length === r.outcomes.length) dim('outcomes', 'weak', 'The outcomes are written as tasks, not results.');
    else if (resultOutcomes.length >= 2 && taskOutcomes.length / r.outcomes.length < 1 / 3) dim('outcomes', 'strong', `${resultOutcomes.length} outcomes are written as results the business needs.`);
    else dim('outcomes', 'partial', r.outcomes.length < 3 ? 'There’s a start; most roles own three to five outcomes.' : 'Some outcomes still read as activities rather than results.');

    // Responsibility alignment
    const unsupported = r.outcomes.filter(o => !r.responsibilities.some(p => p.outcome_ids.includes(o.id)));
    const orphans = r.responsibilities.filter(p => !p.outcome_ids.length);
    const linked = r.responsibilities.length - orphans.length;
    if (!r.outcomes.length && !r.responsibilities.length) dim('alignment', 'not_assessed', 'Add outcomes and responsibilities to see how they line up.');
    else if (!r.responsibilities.length) dim('alignment', 'weak', 'There are outcomes but no responsibilities yet.');
    else if (!r.outcomes.length) dim('alignment', 'weak', 'There are responsibilities but no outcomes for them to serve.');
    else if (!linked) dim('alignment', 'partial', 'Responsibilities aren’t linked to outcomes yet.');
    else if (!unsupported.length && orphans.length <= 1) dim('alignment', 'strong', 'Every outcome has responsibilities behind it.');
    else if (unsupported.length > r.outcomes.length / 2) dim('alignment', 'weak', `${unsupported.length} of ${r.outcomes.length} outcomes have no responsibilities linked to them.`);
    else dim('alignment', 'partial', [unsupported.length ? `${unsupported.length} outcome${unsupported.length === 1 ? ' has' : 's have'} no linked responsibilities` : '', orphans.length ? `${orphans.length} responsibilit${orphans.length === 1 ? 'y isn’t' : 'ies aren’t'} linked to an outcome` : ''].filter(Boolean).join('; ') + '.');

    // Performance clarity
    const vague = r.standards.filter(s => isVague(s.text));
    const observable = r.standards.filter(s => isObservable(s.text) && !isVague(s.text));
    const coveredOutcomes = r.outcomes.filter(o => r.standards.some(s => s.outcome_id === o.id));
    const anyStdLinks = r.standards.some(s => s.outcome_id);
    if (!r.standards.length) dim('performance', r.outcomes.length ? 'weak' : 'not_assessed', r.outcomes.length ? 'There’s no way yet to tell whether the role is performing well.' : 'No success standards yet.');
    else if (observable.length >= Math.max(1, Math.ceil(r.standards.length / 2)) && vague.length <= r.standards.length / 3 && (r.standards.length >= 2 || r.outcomes.length <= 1)
      && (!anyStdLinks || coveredOutcomes.length >= Math.ceil(r.outcomes.length / 2))) dim('performance', 'strong', 'Success standards are specific enough for someone else to check.');
    else if (vague.length === r.standards.length) dim('performance', 'weak', 'The success standards would still depend on someone’s judgement to evaluate.');
    else dim('performance', 'partial', vague.length ? `${vague.length} standard${vague.length === 1 ? ' is' : 's are'} still open to interpretation.` : 'A start; another standard or two would make performance easier to judge.');

    // Collaboration clarity (solo businesses aren't marked down)
    const incompleteRel = r.relations.filter(h => !h.receives && !h.provides);
    if (!r.relations.length) dim('collaboration', others.length ? 'partial' : 'not_assessed', others.length ? 'No working relationships or handoffs named yet.' : 'This is your only role so far, so there are no handoffs to assess.');
    else if (!incompleteRel.length) dim('collaboration', 'strong', `Handoffs with ${r.relations.length} role${r.relations.length === 1 ? '' : 's'} are named, with what moves between them.`);
    else dim('collaboration', 'partial', `${incompleteRel.length} relationship${incompleteRel.length === 1 ? ' doesn’t' : 's don’t'} say what is received or provided.`);

    // Owner dependency: owner-held by choice vs. owner needed to keep it working
    const approvalText = [...r.responsibilities, ...r.standards].map(x => x.text).concat(r.relations.map(h => `${h.receives} ${h.provides}`)).filter(t => APPROVAL.test(t));
    const docsStrong = D.outcomes.status === 'strong' && D.performance.status === 'strong';
    if (!r.arrangement) dim('owner', 'not_assessed', 'No arrangement chosen yet.');
    else if (ownerHeld) dim('owner', docsStrong ? 'intentional' : 'owner_held', docsStrong ? 'You hold this role, and it’s documented well enough to hand over when you choose.' : 'You hold this role today. That can be a deliberate choice.');
    else if (approvalText.length) dim('owner', 'possible', 'Parts of this role appear to wait on your approval.');
    else if (D.outcomes.status !== 'strong' && D.performance.status !== 'strong' && r.outcomes.length) dim('owner', 'possible', 'Without clear results and standards, you may still be the one setting priorities and judging the work.');
    else dim('owner', 'low', 'The role looks able to run without your day-to-day involvement.');

    // Classification (developmental, not a score)
    const core = ['purpose', 'outcomes', 'alignment', 'performance'].map(k => D[k].status);
    const weakN = core.filter(s => s === 'weak' || s === 'not_assessed').length;
    const started = r.purpose || r.outcomes.length || r.responsibilities.length || r.standards.length;
    let classification;
    if (!started) classification = 'not_assessed';
    else if (core.every(s => s === 'strong') && ['strong', 'not_assessed'].includes(D.collaboration.status)) classification = 'clearly_defined';
    else if (weakN >= 2 || (D.purpose.status !== 'strong' && D.outcomes.status === 'weak')) classification = 'needs_definition';
    else classification = 'taking_shape';

    // Overlap: another role owns a similar outcome and there's no relationship between them
    const related2 = id => r.relations.some(h => h.role_id === id || h.output_to_role_id === id) || others.find(o => o.id === id).relations.some(h => h.role_id === r.id || h.output_to_role_id === r.id);
    let overlap = null;
    for (const o of r.outcomes) for (const other of others) {
      const m = other.outcomes.find(x => similar(x.text, o.text));
      if (m && !overlap && !related2(other.id)) overlap = { outcome: o.text, other };
    }
    const mapFn = related && related.map_functions ? related.map_functions.find(f => r.function_ids.includes(f.id)) : null;
    const name = r.title || 'this role';

    const P = [];
    const pat = (weight, id, x) => P.push(Object.assign({ id, weight }, x));
    if (!ownerHeld && approvalText.length) pat(95, 'owner_approval', {
      title: 'Work may still route back to you',
      reveals: `Parts of ${quote(name)} mention your approval or review, so the role may own the work without owning the decisions.`,
      friction: 'Work can stall while it waits for you, and the person in the role may hesitate to act on their own judgement.',
      growth: 'Every approval that sits with you limits how much the business can grow without your time. Clear decision rights let the role move without waiting.',
      move: `List the decisions in ${quote(name)} that can be made without your approval, and the few that still need it. You’ll turn this into Decision Rights on Day 5.` });
    if (r.responsibilities.length >= 3 && ['weak', 'partial', 'not_assessed'].includes(D.outcomes.status) && ['weak', 'partial'].includes(D.performance.status)) pat(90, 'tasks_without_direction', {
      title: 'Clear tasks, unclear results',
      reveals: `${quote(name)} has defined responsibilities but its outcomes and success standards are less clear. The business may have someone who completes assignments but still depends on you to decide priorities and judge performance.`,
      friction: 'When results aren’t named, people do what they’re told rather than what the business needs, and feedback can feel personal instead of grounded in agreed standards.',
      growth: 'Delegating tasks keeps you as the person who connects the work to results. Delegating outcomes is what frees your capacity as the business grows.',
      move: taskOutcomes.length ? `Rewrite ${quote(taskOutcomes[0].text)} as the result it should produce, then add one success standard for it.`
        : `Choose the most important result ${quote(name)} produces and write one success standard that shows when it’s being met.` });
    if (ownerHeld && ownerRoles.length >= 2 && !docsStrong) pat(88, 'owner_stack', {
      title: 'Several roles still sit with you',
      reveals: `You hold ${ownerRoles.length} roles, including ${quote(name)}, and this one doesn’t yet have clear outcomes and standards. Handing it to someone else may be difficult because what “done well” means hasn’t been written down.`,
      friction: 'Undocumented expectations tend to transfer as “watch what I do”, which can lead to rework and to the role drifting back to you.',
      growth: 'Each role you hold competes for the same hours. Documented roles are the ones you can hand off, hire for or train someone into.',
      move: `Finish the outcomes and success standards for ${quote(name)} so someone else could pick it up from the document alone.` });
    if (overlap) pat(85, 'shared_outcome', {
      title: 'Two roles may own the same result',
      reveals: `${quote(name)} and ${quote(overlap.other.title || 'another role')} both appear to own a result like ${quote(overlap.outcome)}, and no working relationship between them is named.`,
      friction: 'Shared results without a clear owner can lead to duplicated work, conflicting priorities and accountability confusion: each role may assume the other has it covered.',
      growth: 'As more people join, unclear ownership multiplies. One owner per result keeps accountability clear as the team grows.',
      move: `Decide which role owns ${quote(overlap.outcome)}, and name the handoff between ${quote(name)} and ${quote(overlap.other.title || 'the other role')}.` });
    if (r.outcomes.length && r.responsibilities.length && unsupported.length && linked) pat(80, 'expectations_without_method', {
      title: 'Expectations without a method',
      reveals: `${unsupported.length === 1 ? 'An outcome' : `${unsupported.length} outcomes`} in ${quote(name)} ${unsupported.length === 1 ? 'has' : 'have'} no responsibilities behind ${unsupported.length === 1 ? 'it' : 'them'}, so the role may have expectations without an established way of meeting them.`,
      friction: 'People can be held to results nobody has worked out how to produce, which tends to end in frustration on both sides.',
      growth: 'A clear method is what makes a result repeatable by someone new, and it’s the start of the SOPs you’ll build in Week 2.',
      move: `Add the two or three responsibilities that produce ${quote(unsupported[0].text)}.` });
    if (r.outcomes.length && !r.responsibilities.length) pat(80, 'expectations_without_method', {
      title: 'Expectations without a method',
      reveals: `${quote(name)} has outcomes but no responsibilities yet, so the role may have expectations without an established way of meeting them.`,
      friction: 'People can be held to results nobody has worked out how to produce.',
      growth: 'A clear method is what makes a result repeatable by someone new.',
      move: `Add the two or three responsibilities that produce ${quote(r.outcomes[0].text)}.` });
    if (r.status === 'current' && r.arrangement === 'unassigned') pat(78, 'unassigned', {
      title: 'A current role with no one in it',
      reveals: `${quote(name)} is needed now but isn’t assigned to anyone.`,
      friction: 'Unassigned work usually falls back to whoever notices it first, often you, or doesn’t get done.',
      growth: 'Gaps like this are where owner capacity quietly goes. Naming even a temporary owner makes the gap visible and manageable.',
      move: `Decide who holds ${quote(name)} for now, even temporarily, and add their name to the role.` });
    if (r.status === 'future' && (D.performance.status !== 'strong' || D.outcomes.status !== 'strong')) pat(75, 'future_role', {
      title: 'A future role that isn’t hire-ready yet',
      reveals: `${quote(name)} is a future role whose results or standards aren’t fully defined.`,
      friction: 'Hiring for a role without clear outcomes makes it hard to choose between candidates and to onboard the person you choose.',
      growth: 'A defined role is what you interview against, onboard against and evaluate against. It shortens the time before a new hire is truly independent.',
      move: `Finish the success standards for ${quote(name)} before you hire, so you can interview and onboard against them.` });
    if (taskOutcomes.length && !P.some(p => p.id === 'tasks_without_direction')) pat(72, 'task_outcomes', {
      title: 'Some outcomes are really tasks',
      reveals: `${taskOutcomes.length === 1 ? quote(taskOutcomes[0].text) + ' reads' : `${taskOutcomes.length} outcomes read`} as an activity rather than a result.`,
      friction: 'When outcomes are written as tasks, the role can be “done” without the business getting what it needed.',
      growth: 'Outcome-based roles let people improve how the work is done without you redesigning it for them.',
      move: `Rewrite ${quote(taskOutcomes[0].text)} as the result it should produce. “Turn this into an outcome” can help.` });
    if (r.relations.length && incompleteRel.length) pat(70, 'unclear_handoffs', {
      title: 'Handoffs that aren’t spelled out',
      reveals: `${quote(name)} names working relationships, but not what moves between the roles.`,
      friction: 'Handoffs that live in people’s memories are where work gets dropped, delayed or done twice.',
      growth: 'Clear handoffs are what let work move between people without you coordinating it.',
      move: `Fill in what ${quote(name)} receives from and provides to ${quote(roleName(answers, incompleteRel[0].role_id, incompleteRel[0].role_name))}.` });
    else if (!r.relations.length && others.length) pat(60, 'unclear_handoffs', {
      title: 'No handoffs named yet',
      reveals: `${quote(name)} doesn’t name the roles it depends on or hands work to.`,
      friction: 'Without named handoffs, coordination tends to run through you.',
      growth: 'Clear working relationships are what let roles coordinate directly, without you in the middle.',
      move: `Name the one role ${quote(name)} hands work to most often, and what it hands over.` });
    if (orphans.length >= 2 && linked) pat(65, 'orphan_work', {
      title: 'Work that doesn’t connect to a result',
      reveals: `${orphans.length} responsibilities in ${quote(name)} aren’t linked to any outcome.`,
      friction: 'Work that doesn’t serve a named result is easy to over-invest in, and hard to prioritize when time is short.',
      growth: 'Trimming or reassigning disconnected work is one of the fastest ways to free capacity.',
      move: `Link ${quote(orphans[0].text)} to the outcome it serves, or decide whether it still belongs in this role.` });
    if (vague.length && D.performance.status === 'partial' && !P.some(p => p.id === 'tasks_without_direction')) pat(55, 'vague_standards', {
      title: 'Standards still open to interpretation',
      reveals: `${quote(vague[0].text)} would be judged differently by different people.`,
      friction: 'Standards that need interpretation lead to performance conversations that rest on opinion.',
      growth: 'Observable standards are the base for the scorecards you’ll build in Week 3.',
      move: `Rewrite ${quote(vague[0].text)} so someone else could check it without asking you.` });
    P.sort((x, y) => y.weight - x.weight);
    const top = P.slice(0, 3);

    const established = [];
    if (D.purpose.status === 'strong') established.push(`A clear reason for the role to exist: ${quote(r.purpose.split(/(?<=[.!?])\s/)[0])}`);
    if (D.outcomes.status === 'strong') established.push(`${resultOutcomes.length} outcomes written as results the business needs, not tasks.`);
    else if (resultOutcomes.length) established.push(`${quote(resultOutcomes[0].text)} is written as a result, not a task.`);
    if (D.alignment.status === 'strong') established.push('Every outcome has responsibilities behind it, so the role has a method as well as expectations.');
    if (D.performance.status === 'strong') established.push(`${observable.length} success standard${observable.length === 1 ? '' : 's'} someone else could check without relying on your judgement.`);
    if (D.collaboration.status === 'strong') established.push(D.collaboration.note);
    if (D.owner.status === 'intentional') established.push(D.owner.note);
    if (r.status === 'future' && D.outcomes.status === 'strong') established.push('You’re designing this role before it’s filled, which makes hiring and onboarding far easier.');
    if (!established.length && started) established.push(`You’ve named ${quote(name)} and started defining it, which is the step most businesses skip.`);
    if (mapFn && mapFn.current && mapFn.current.owner === 'me' && mapFn.next && mapFn.next.owner && !['me', 'not_applicable'].includes(mapFn.next.owner))
      established.push(`On your Business Function Map, ${mapFn.name} moves away from you in the next stage. This blueprint is what makes that handoff possible.`);

    const reveals = top.length ? top.map(p => p.reveals) : classification === 'clearly_defined'
      ? [`${quote(name)} reads as a coherent role: a clear purpose, results it owns, a method for producing them and standards to judge them by. It could be handed to someone new with this document as the starting point.`]
      : [`${quote(name)} has a foundation in place. The next layer is making each part specific enough that someone else could run it without checking with you.`];
    const next_move = top[0] ? top[0].move : classification === 'clearly_defined'
      ? (ownerHeld ? `Share this Role Blueprint with the person you’d most like to take ${quote(name)} on, and ask what they’d need to own it.` : `Walk through this Role Blueprint with the person in ${quote(name)} and ask what’s missing or unclear to them.`)
      : `Add one more success standard to ${quote(name)} that someone else could check without asking you.`;
    return { role_id: r.id, classification, dimensions: D, established: established.slice(0, 5), reveals, friction: top.map(p => ({ id: p.id, title: p.title, text: p.friction })),
      growth: top.map(p => p.growth), next_move, patterns: P.map(p => p.id),
      gaps: { unsupported_outcomes: unsupported.map(o => o.id), orphan_responsibilities: orphans.map(p => p.id), task_like_outcomes: taskOutcomes.map(o => o.id), vague_standards: vague.map(s => s.id) },
      signature: signature(r) };
  }

  // ------------------------------------------------------------ dashboard
  function summary(def, answers, related) {
    const a = normalize(def, answers);
    const act = active(a);
    const cls = act.map(r => ({ r, x: assessRole(def, a, r.id, related) }));
    return {
      total: act.length,
      completed: act.filter(r => isComplete(def, r)).length,
      owner_roles: act.filter(r => r.arrangement === 'owner').length,
      unassigned: act.filter(r => r.arrangement === 'unassigned' || (!r.owner_name && r.arrangement !== 'owner' && r.status === 'current')).length,
      future: act.filter(r => r.status === 'future').length,
      needs_clarity: cls.filter(c => c.x.classification !== 'clearly_defined').length,
      archived: a.roles.length - act.length,
      roles: cls.map(c => ({ id: c.r.id, title: c.r.title, classification: c.x.classification, completed: isComplete(def, c.r) })),
    };
  }
  // Where to start: a function you own today that moves to someone else next stage, if the map says so.
  function startSuggestion(def, answers, related) {
    const fns = (related && related.map_functions) || [];
    const a = normalize(def, answers);
    const covered = new Set(active(a).flatMap(r => r.function_ids));
    const pick = fns.find(f => f.current && f.current.owner === 'me' && f.next && !['me', 'not_applicable', ''].includes(f.next.owner || '') && !covered.has(f.id))
      || fns.find(f => f.current && f.current.owner === 'unassigned' && !covered.has(f.id));
    if (!pick) return null;
    return { function_id: pick.id, name: pick.name,
      reason: pick.current.owner === 'me' ? `On your Business Function Map you own ${pick.name} today and plan to hand it on. A Role Blueprint is what makes that handoff possible.` : `${pick.name} is unassigned on your Business Function Map, so it may be falling to whoever notices it.` };
  }

  // ------------------------------------------------------------ the Role Blueprint document (shareable; no analysis)
  function documentData(def, answers, roleId, related) {
    const a = normalize(def, answers);
    const r = a.roles.find(x => x.id === roleId);
    if (!r) return null;
    const names = functionNames(def, related);
    const out = id => r.outcomes.find(o => o.id === id);
    return {
      title: def.document.title, business_name: (related && related.business_name) || '',
      role_title: r.title || 'Untitled role',
      functions: r.function_ids.map(id => names.get(id) || id).concat(r.function_other ? [r.function_other] : []),
      owner: r.status === 'future' && !r.owner_name ? 'To be hired' : /^(me|myself|i)$/i.test(r.owner_name) ? 'Business Owner' : (r.owner_name || (r.arrangement === 'unassigned' ? 'Unassigned' : '')),
      arrangement: (def.arrangements.find(x => x.id === r.arrangement) || {}).label || '',
      status: r.status === 'future' ? 'Future role' : r.status === 'current' ? 'Current role' : '',
      reports_to: roleName(a, r.reports_to.role_id, r.reports_to.text),
      purpose: r.purpose,
      outcomes: r.outcomes.map(o => o.text),
      responsibilities: r.responsibilities.map(p => ({ text: p.text, serves: p.outcome_ids.map(id => out(id)).filter(Boolean).map(o => o.text) })),
      standards: r.standards.map(s => ({ text: s.text, outcome: s.outcome_id && out(s.outcome_id) ? out(s.outcome_id).text : '' })),
      relations: r.relations.map(h => ({ kind: (def.relation_kinds.find(k => k.id === h.kind) || {}).label || '', role: roleName(a, h.role_id, h.role_name),
        receives: h.receives, provides: h.provides, output_to: roleName(a, h.output_to_role_id, h.output_to_name) })),
      updated_at: r.updated_at,
    };
  }
  function documentText(doc) {
    const L = [];
    if (doc.business_name) L.push(doc.business_name.toUpperCase());
    L.push(`${doc.title}: ${doc.role_title}`, '');
    const meta = [['Business function', doc.functions.join(', ')], ['Current owner', doc.owner], ['Arrangement', doc.arrangement], ['Role status', doc.status], ['Reports to', doc.reports_to]];
    for (const [k, v] of meta) if (v) L.push(`${k}: ${v}`);
    L.push('', 'ROLE PURPOSE', doc.purpose || '—', '', 'OUTCOME OWNERSHIP', ...doc.outcomes.map(o => `• ${o}`));
    L.push('', 'CORE RESPONSIBILITIES', ...doc.responsibilities.map(p => `• ${p.text}${p.serves.length ? ` (supports: ${p.serves.join('; ')})` : ''}`));
    L.push('', 'SUCCESS STANDARDS', ...doc.standards.map(s => `• ${s.text}${s.outcome ? ` (for: ${s.outcome})` : ''}`));
    if (doc.relations.length) {
      L.push('', 'COLLABORATION AND HANDOFFS');
      for (const h of doc.relations) L.push(`• ${h.kind} ${h.role}${h.receives ? `. Receives: ${h.receives}` : ''}${h.provides ? `. Provides: ${h.provides}` : ''}${h.output_to ? `. Output goes to: ${h.output_to}` : ''}`);
    }
    return L.join('\n');
  }

  // ------------------------------------------------------------ results & shared data
  function computeResults(def, answers, context, related) {
    const a = normalize(def, answers);
    const s = summary(def, a, related);
    return { summary: Object.assign({}, s, { roles: undefined }), roles: s.roles,
      completed_role_ids: active(a).filter(r => isComplete(def, r)).map(r => r.id) };
  }
  function resultLabel(results) { const n = results && results.completed_role_ids ? results.completed_role_ids.length : 0; return n ? `${n} Role Blueprint${n === 1 ? '' : 's'}` : null; }
  // For the Business Architecture Blueprint, Decision Rights, RACI, SOPs, scorecards and hiring tools.
  // Stable IDs throughout; archived roles stay listed (flagged) so references never break. No private analysis.
  function blueprintSection(def, answers, results, related) {
    const a = normalize(def, answers);
    const names = functionNames(def, related);
    return {
      tool_id: def.id, tool_version: def.version,
      roles: a.roles.map(r => ({
        id: r.id, title: r.title, archived: r.archived, completed: isComplete(def, r), status: r.status || null, arrangement: r.arrangement || null,
        owner_name: r.owner_name || null, reports_to_role_id: r.reports_to.role_id, reports_to_text: r.reports_to.text || null,
        functions: r.function_ids.map(id => ({ id, name: names.get(id) || id })), function_other: r.function_other || null,
        purpose: r.purpose, outcomes: r.outcomes, responsibilities: r.responsibilities, standards: r.standards, relations: r.relations,
        clarity: assessRole(def, a, r.id, related).classification, updated_at: r.updated_at,
      })),
      decision_rights: a.decision_rights, raci: a.raci,
    };
  }

  // ------------------------------------------------------------ assistance
  // Actions: write · example · specific · outcome · missing. Steps: purpose · outcomes · responsibilities · standards · collaboration.
  const ACTIONS = ['write', 'example', 'specific', 'outcome', 'missing'];
  function libFor(def, role) {
    for (const f of role.function_ids) if (def.library[f]) return { id: f, ...def.library[f] };
    return null;
  }
  function taskToOutcome(def, text) {
    const t = String(text || '').toLowerCase();
    const hit = def.task_outcomes.find(x => x.keys.some(k => t.includes(k)));
    if (hit) return hit.outcome;
    const w = words(text);
    if (!w.length) return '';
    const rest = w.slice(1).join(' ').replace(/[.\s]+$/, '');
    return rest ? `${rest.charAt(0).toUpperCase()}${rest.slice(1)} ${/s$/i.test(rest.split(' ').pop()) ? 'are' : 'is'} handled [to the agreed standard], [on time], without needing your follow-up.` : '';
  }
  function makeSpecific(text, kind) {
    const t = String(text || '').replace(/[.\s]+$/, '');
    if (!t) return '';
    if (kind === 'standards') return `${t}, [by when / how often], [checked how].`;
    if (kind === 'purpose') return `${t}, so that [what the business would lose without it].`;
    return `${t} [for whom], [to what standard].`;
  }
  function assistLocal(def, answers, req, related) {
    const a = normalize(def, answers);
    const r = a.roles.find(x => x.id === req.role_id);
    if (!r) return { suggestions: [], note: 'Choose a role first.' };
    const lib = libFor(def, r);
    const S = [];
    const add = (text, extra) => { if (text && !S.some(s => s.text === text)) S.push(Object.assign({ text }, extra || {})); };
    const have = list => new Set(list.map(x => x.text.toLowerCase()));
    const step = req.step, action = req.action, text = str(req.text, 400);
    const libOutcome = lib && req.outcome_id ? lib.outcomes.find(o => similar(o.text, (r.outcomes.find(x => x.id === req.outcome_id) || {}).text || '')) : null;
    let note = lib ? `Suggestions from the ${def.functions.find(f => f.id === lib.id) ? def.functions.find(f => f.id === lib.id).name : 'role'} library. Edit them to fit your business.` : 'Suggestions to start from. Edit them to fit your business.';
    if (step === 'purpose') {
      if (action === 'specific' && (text || r.purpose)) add(makeSpecific(text || r.purpose, 'purpose'), { replaces: 'purpose', placeholder: true });
      else if (action === 'example') add(def.steps.find(s => s.id === 'purpose').example, { example: true });
      else if (lib) { const t = r.title || lib.title; add(`The ${t}${/\brole$/i.test(t) ? '' : ' role'} exists to${lib.purpose.replace(/^.*?\bexists to\b/, '')}`); }
      else add(`The ${r.title || 'this'} role exists to [the result the business needs] so that [what would be missing without it].`, { placeholder: true });
    } else if (step === 'outcomes') {
      const h = have(r.outcomes);
      if (action === 'outcome') {
        const src = text ? [{ text }] : r.outcomes.filter(o => isTaskLike(o.text));
        for (const o of src) add(taskToOutcome(def, o.text), o.id ? { replaces: o.id, placeholder: /\[/.test(taskToOutcome(def, o.text)) } : { placeholder: /\[/.test(taskToOutcome(def, o.text)) });
        if (!src.length) note = 'Type a task in the box, or none of your outcomes read like tasks.';
      } else if (action === 'specific') {
        for (const o of (text ? [{ text }] : r.outcomes.filter(o => isVague(o.text) || !isOutcomeLike(o.text)))) add(makeSpecific(o.text, 'outcomes'), { replaces: o.id, placeholder: true });
      } else if (action === 'example') for (const [task, out] of def.steps.find(s => s.id === 'outcomes').pairs) add(out, { example: true, from: task });
      else if (lib) for (const o of lib.outcomes) { if (!h.has(o.text.toLowerCase()) && !r.outcomes.some(x => similar(x.text, o.text))) add(o.text); }
      else note = 'Choose a business function in Step 1 to get suggested outcomes, or use “Give me an example”.';
    } else if (step === 'responsibilities') {
      const h = have(r.responsibilities);
      const targets = req.outcome_id ? r.outcomes.filter(o => o.id === req.outcome_id) : action === 'missing' ? r.outcomes.filter(o => !r.responsibilities.some(p => p.outcome_ids.includes(o.id))) : r.outcomes;
      if (action === 'specific') for (const p of r.responsibilities.filter(p => isVague(p.text))) add(makeSpecific(p.text, 'responsibilities'), { replaces: p.id, placeholder: true });
      else if (action === 'example') for (const t of def.steps.find(s => s.id === 'responsibilities').example.items) add(t, { example: true });
      else for (const o of targets) {
        const lo = lib && (libOutcome || lib.outcomes.find(x => similar(x.text, o.text)));
        if (lo) for (const t of lo.responsibilities) { if (!h.has(t.toLowerCase())) add(t, { outcome_ids: [o.id] }); }
        else { const kw = def.task_outcomes.find(x => x.outcome.toLowerCase() === o.text.toLowerCase()); if (kw) for (const k of kw.keys.slice(0, 2)) add(`${k.charAt(0).toUpperCase()}${k.slice(1)} [how and when].`, { outcome_ids: [o.id], placeholder: true }); }
      }
      if (!S.length && action !== 'example') note = r.outcomes.length ? 'No library match for these outcomes. Try “Give me an example”, or write the recurring work that produces each one.' : 'Add outcomes first; responsibilities are suggested for each outcome.';
    } else if (step === 'standards') {
      const h = have(r.standards);
      if (action === 'specific') for (const s of r.standards.filter(s => isVague(s.text) || !isObservable(s.text))) add(makeSpecific(s.text, 'standards'), { replaces: s.id, placeholder: true });
      else if (action === 'example') for (const t of def.steps.find(s => s.id === 'standards').examples) add(t, { example: true });
      else for (const o of (action === 'missing' ? r.outcomes.filter(o => !r.standards.some(s => s.outcome_id === o.id)) : r.outcomes)) {
        const lo = lib && lib.outcomes.find(x => similar(x.text, o.text));
        if (lo) for (const t of lo.standards) { if (!h.has(t.toLowerCase())) add(t, { outcome_id: o.id }); }
        else add(`${o.text.replace(/[.\s]+$/, '')}, checked [how often] by [who].`, { outcome_id: o.id, placeholder: true });
      }
    } else if (step === 'collaboration') {
      for (const other of active(a).filter(x => x.id !== r.id && !r.relations.some(h => h.role_id === x.id))) {
        const shared = r.outcomes.some(o => other.outcomes.some(x => similar(x.text, o.text))) || other.function_ids.some(f => r.function_ids.includes(f));
        const handsTo = (r.function_ids.includes('sales') && other.function_ids.some(f => ['delivery', 'customer_experience', 'finance'].includes(f)))
          || (r.function_ids.includes('marketing') && other.function_ids.includes('sales')) || (r.function_ids.includes('delivery') && other.function_ids.includes('finance'));
        if (shared || handsTo) add(`${handsTo ? 'Hands work off to' : 'Collaborates with'} ${other.title || 'Untitled role'}`, { relation: { role_id: other.id, kind: handsTo ? 'hands_off' : 'collaborates' } });
      }
      if (!S.length) note = active(a).length > 1 ? 'No obvious relationships from your roles yet. Add the roles this one works with most.' : 'Add other roles to your Role Architect to connect them here.';
    }
    return { suggestions: S.slice(0, 10), note, source: 'library' };
  }

  // Context and instructions for the AI version of the same actions (server only sends what this member saved).
  function assistPrompt(def, answers, req, related) {
    const a = normalize(def, answers);
    const r = a.roles.find(x => x.id === req.role_id);
    if (!r || !ACTIONS.includes(req.action) || !['purpose', 'outcomes', 'responsibilities', 'standards', 'collaboration'].includes(req.step)) return null;
    const names = functionNames(def, related);
    const ctx = {
      business_name: (related && related.business_name) || null,
      operator_profile: (related && related.audit_profile) || null,
      operations_gaps: (related && related.audit_gaps) || [],
      leadership_philosophy: (related && related.leadership && related.leadership.philosophy) || null,
      core_values: (related && related.leadership && related.leadership.values) || [],
      business_functions: ((related && related.map_functions) || []).map(f => ({ id: f.id, name: f.name, owner_today: f.current && f.current.owner_label, owner_next_stage: f.next && f.next.owner_label })),
      other_roles: active(a).filter(x => x.id !== r.id).map(x => ({ id: x.id, title: x.title, functions: x.function_ids.map(id => names.get(id) || id), outcomes: x.outcomes.map(o => o.text) })),
      this_role: { title: r.title, functions: r.function_ids.map(id => names.get(id) || id).concat(r.function_other ? [r.function_other] : []), status: r.status, arrangement: r.arrangement,
        owner: r.owner_name, purpose: r.purpose, outcomes: r.outcomes, responsibilities: r.responsibilities, standards: r.standards,
        relations: r.relations.map(h => ({ kind: h.kind, role: roleName(a, h.role_id, h.role_name), receives: h.receives, provides: h.provides })) },
    };
    const step = def.steps.find(s => s.id === req.step);
    const doing = {
      write: `Draft suggestions for the "${step.title}" step.`,
      example: `Give example ${req.step === 'purpose' ? 'purpose statements' : req.step} for a role like this one, clearly as examples.`,
      specific: `Make the member's current ${req.step === 'purpose' ? 'purpose statement' : req.step} more specific and observable. Use "replaces" with the id of each item you rewrite (or "purpose").`,
      outcome: 'Turn the task(s) into outcome statements: the result the business needs, not the activity. Use "replaces" with the id of each outcome you rewrite.',
      missing: `Suggest what is missing from this role's ${req.step}${req.step === 'responsibilities' ? ', especially for outcomes that have no supporting responsibilities' : ''}${req.step === 'standards' ? ', especially for outcomes that have no standard' : ''}.`,
    }[req.action];
    const system = `You are an experienced operations strategist helping a small-business owner write a Role Blueprint, a document that defines a role by the outcomes it owns, not its tasks.
Write in plain, warm, professional English. Each suggestion is one sentence the owner can accept, edit or reject.
Rules:
- Only use facts present in the JSON context. Never invent numbers, names, tools, clients, deadlines or facts about the business. Where a specific detail is needed and unknown, put a short placeholder in square brackets, e.g. [within one business day].
- Outcomes are results ("Employees are paid accurately and on time."), not activities ("Run payroll.").
- Responsibilities are recurring activities that produce an outcome; link them with outcome_ids from the context.
- Success standards are observable without relying on personal feelings about the person; no numeric KPIs are required.
- Relationships may only reference roles listed in other_roles (by id).
- Return at most 5 suggestions. Do not repeat what the role already has.`;
    const prompt = `Step: ${step.title}. Question: ${step.question}
Task: ${doing}${req.text ? `\nThe member typed: ${JSON.stringify(req.text)}` : ''}${req.outcome_id ? `\nFocus on outcome id ${req.outcome_id}.` : ''}
Context (JSON):\n${JSON.stringify(ctx)}`;
    const schema = { type: 'object', additionalProperties: false, required: ['suggestions', 'note'], properties: {
      note: { type: 'string' },
      suggestions: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['text', 'replaces', 'outcome_ids', 'relation_role_id', 'relation_kind'], properties: {
        text: { type: 'string' }, replaces: { type: 'string' }, outcome_ids: { type: 'array', items: { type: 'string' } },
        relation_role_id: { type: 'string' }, relation_kind: { type: 'string', enum: ['', 'depends', 'collaborates', 'hands_off'] } } } } } };
    return { system, prompt, schema };
  }
  // Clean an AI reply against the member's own data (unknown ids dropped; nothing overwritten here).
  function cleanAssist(def, answers, req, reply) {
    const a = normalize(def, answers);
    const r = a.roles.find(x => x.id === req.role_id);
    if (!r || !reply || !Array.isArray(reply.suggestions)) return { suggestions: [], note: '', source: 'ai' };
    const oids = new Set(r.outcomes.map(o => o.id));
    const replaceable = new Set(['purpose', ...r.outcomes.map(o => o.id), ...r.responsibilities.map(p => p.id), ...r.standards.map(s => s.id)]);
    const others = new Set(active(a).filter(x => x.id !== r.id).map(x => x.id));
    const out = [];
    for (const s of reply.suggestions.slice(0, 6)) {
      const text = str(s && s.text, req.step === 'purpose' ? def.limits.purpose : def.limits.text);
      if (!text) continue;
      const o = { text };
      if (s.replaces && replaceable.has(s.replaces)) o.replaces = s.replaces;
      const ids = arr(s.outcome_ids).filter(x => oids.has(x));
      if (ids.length && req.step === 'responsibilities') o.outcome_ids = ids;
      if (ids.length && req.step === 'standards') o.outcome_id = ids[0];
      if (req.step === 'collaboration') { if (!others.has(s.relation_role_id)) continue; o.relation = { role_id: s.relation_role_id, kind: ['depends', 'collaborates', 'hands_off'].includes(s.relation_kind) ? s.relation_kind : 'collaborates' }; }
      if (/\[[^\]]+\]/.test(text)) o.placeholder = true;
      out.push(o);
    }
    return { suggestions: out, note: str(reply.note, 300), source: 'ai' };
  }

  function checkDefinition(def) {
    const p = [];
    if (def.id !== TOOL_ID) p.push('id');
    if (def.schema_version !== SCHEMA_VERSION) p.push('schema_version');
    if (def.steps.map(s => s.id).join() !== STEPS.join()) p.push('steps');
    for (const f of def.functions) if (!FN_ID.test(f.id)) p.push(`function ${f.id}`);
    for (const k of Object.keys(def.library)) if (!def.functions.some(f => f.id === k)) p.push(`library ${k}`);
    return p;
  }

  return { TOOL_ID, SCHEMA_VERSION, STEPS, ACTIONS, uid, normalize, blankRole, roleFromFunction, duplicateRole, canDelete, validateStep, roleValidation, isComplete,
    validateSubmit, hasAnyAnswer, deriveStatus, progress, signature, isTaskLike, isOutcomeLike, isVague, isObservable, assessRole, summary, startSuggestion,
    documentData, documentText, computeResults, resultLabel, blueprintSection, assistLocal, assistPrompt, cleanAssist, checkDefinition, functionNames };
});
