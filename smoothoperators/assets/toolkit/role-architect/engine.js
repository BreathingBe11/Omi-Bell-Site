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
    const roleIds = new Set(roles.map(r => r.id));
    return { roles, decision_rights: normDecisionRights(def, a.decision_rights, roleIds), raci: normRaci(def, a.raci, roleIds) };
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
    if (answers.decision_rights && answers.decision_rights.decisions.some(d => [d.role_id, d.approver, d.escalate_to, ...d.inform, ...d.consult].includes(roleId))) return false;
    if (answers.raci && answers.raci.activities.some(x => x.cells[roleId])) return false;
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
  function validateSubmit(def, answers, module) {
    if (module === 'decisions') return validateDecisions(def, answers);
    const a = normalize(def, answers);
    const done = active(a).filter(r => isComplete(def, r));
    return done.length ? { complete: true, missing: [] } : { complete: false, missing: [{ id: 'blueprint', label: 'Complete at least one Role Blueprint.', step: 'identify' }] };
  }
  function hasAnyAnswer(answers) { const a = answers || {}; return !!((a.roles && a.roles.length) || (a.decision_rights && a.decision_rights.decisions && a.decision_rights.decisions.length)); }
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
    const an = decisionAnalysis(def, a, related);
    return { summary: Object.assign({}, s, { roles: undefined }), roles: s.roles,
      completed_role_ids: active(a).filter(r => isComplete(def, r)).map(r => r.id),
      decisions: { defined: an.metrics.decisions_defined, activities: an.metrics.activities, metrics: an.metrics.list, findings: an.findings.map(f => f.id), completed_at: a.decision_rights.completed_at } };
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
      decision_rights: { decisions: a.decision_rights.decisions.map(d => Object.assign({}, d, { standard: standardOf(def, a, d), complete: decisionComplete(d) })),
        standards: decisionDocument(def, a, related).decisions.map(d => ({ decision_id: d.id, text: d.standard })), improvement: a.decision_rights.improvement, completed_at: a.decision_rights.completed_at },
      raci: { activities: a.raci.activities.map(x => ({ id: x.id, name: x.name, function_id: x.function_id, source: x.source, cells: x.cells, reviewed: x.reviewed })) },
      // The member's own analysis, kept separate from what they share with the team.
      private_analysis: (() => { const an = decisionAnalysis(def, a, related); return { summary: an.summary, strengths: an.strengths, metrics: an.metrics.list,
        findings: an.findings.map(f => ({ id: f.id, title: f.title, what: f.what, change: f.change, evidence: f.evidence })), improvement: a.decision_rights.improvement }; })(),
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


  // ================================================================ Day 5: Decision Rights & RACI
  // Parties are role IDs from this same Role Architect, or 'owner' (the business owner, for
  // businesses that haven't defined a role for themselves). Nothing is copied from the roles.
  const LEVELS = ['independent', 'inform', 'consult', 'approval'];
  const RACI = ['R', 'A', 'AR', 'C', 'I'];
  const DID = /^d_[a-z0-9]{3,24}$/, AID = /^a_[a-z0-9]{3,24}$/;
  const KEY = /^[a-z0-9_]{1,40}$/;
  function normParty(v, roleIds) { return v === 'owner' || (typeof v === 'string' && roleIds.has(v)) ? v : null; }
  function normParties(v, roleIds) { return uniq(arr(v).map(x => normParty(x, roleIds)).filter(Boolean)).slice(0, 12); }
  function normDecisionRights(def, d0, roleIds) {
    const d = d0 && typeof d0 === 'object' && !Array.isArray(d0) ? d0 : {};
    const L = def.limits;
    const seen = new Set();
    const decisions = arr(d.decisions).slice(0, L.decisions).map((x0, i) => {
      const x = x0 && typeof x0 === 'object' ? x0 : {};
      const amt = Number(x.threshold_amount);
      return {
        id: fixId(x.id, DID, 'd', i, seen), key: typeof x.key === 'string' && KEY.test(x.key) ? x.key : null,
        name: str(x.name, L.text), function_id: typeof x.function_id === 'string' && FN_ID.test(x.function_id) ? x.function_id : null,
        role_id: normParty(x.role_id, roleIds), level: LEVELS.includes(x.level) ? x.level : null,
        boundary: str(x.boundary, L.text), threshold_amount: Number.isFinite(amt) && amt > 0 ? Math.min(Math.round(amt * 100) / 100, L.amount_max) : null,
        threshold_other: str(x.threshold_other, L.text),
        inform: normParties(x.inform, roleIds), consult: normParties(x.consult, roleIds), approver: normParty(x.approver, roleIds),
        escalate_when: str(x.escalate_when, L.text), escalate_to: normParty(x.escalate_to, roleIds),
        state: x.state === 'future' ? 'future' : 'current', priority: x.priority !== false,
        standard_text: str(x.standard_text, 600), standard_edited: x.standard_edited === true, approved: x.approved === true,
      };
    }).filter(x => x.name);
    const ai = d.ai && typeof d.ai === 'object' ? d.ai : null;
    return {
      decisions,
      dismissed: uniq(arr(d.dismissed).filter(k => typeof k === 'string' && KEY.test(k))).slice(0, 200),
      improvement: d.improvement && typeof d.improvement === 'object' && str(d.improvement.text, 400)
        ? { finding_id: typeof d.improvement.finding_id === 'string' ? d.improvement.finding_id.slice(0, 40) : 'custom', text: str(d.improvement.text, 400) } : null,
      analysis_reviewed_at: typeof d.analysis_reviewed_at === 'string' && ISO.test(d.analysis_reviewed_at) ? d.analysis_reviewed_at : null,
      completed_at: typeof d.completed_at === 'string' && ISO.test(d.completed_at) ? d.completed_at : null,
      step: ['discover', 'authority', 'raci', 'analysis', 'improve'].includes(d.step) ? d.step : 'discover',
      ai: ai && typeof ai.sig === 'string' ? { sig: ai.sig.slice(0, 40), summary: para(ai.summary, 1500),
        implications: Object.fromEntries(Object.entries(ai.implications || {}).slice(0, 12).map(([k, v]) => [String(k).slice(0, 40), para(v, 800)])),
        recommendations: Object.fromEntries(Object.entries(ai.recommendations || {}).slice(0, 12).map(([k, v]) => [String(k).slice(0, 40), para(v, 800)])),
        generated_at: typeof ai.generated_at === 'string' && ISO.test(ai.generated_at) ? ai.generated_at : null } : null,
    };
  }
  function normRaci(def, r0, roleIds) {
    const r = r0 && typeof r0 === 'object' && !Array.isArray(r0) ? r0 : {};
    const seen = new Set();
    return {
      activities: arr(r.activities).slice(0, def.limits.activities).map((x0, i) => {
        const x = x0 && typeof x0 === 'object' ? x0 : {};
        const cells = {};
        for (const [k, v] of Object.entries(x.cells && typeof x.cells === 'object' ? x.cells : {})) if (normParty(k, roleIds) && RACI.includes(v)) cells[k] = v;
        return { id: fixId(x.id, AID, 'a', i, seen), name: str(x.name, def.limits.text),
          function_id: typeof x.function_id === 'string' && FN_ID.test(x.function_id) ? x.function_id : null,
          source: x.source && typeof x.source === 'object' && typeof x.source.role_id === 'string' && roleIds.has(x.source.role_id)
            ? { role_id: x.source.role_id, outcome_id: typeof x.source.outcome_id === 'string' ? x.source.outcome_id.slice(0, 30) : null } : null,
          cells, reviewed: x.reviewed === true, acknowledged: uniq(arr(x.acknowledged).filter(k => typeof k === 'string' && KEY.test(k))).slice(0, 10) };
      }).filter(x => x.name),
      seeded: r.seeded === true,
    };
  }

  // ------------------------------------------------------------ parties
  function ownerHeld(a, party) { if (party === 'owner') return true; const r = a.roles.find(x => x.id === party); return !!(r && r.arrangement === 'owner'); }
  function partyLabel(def, a, party, { doc = false } = {}) {
    if (party === 'owner') return doc ? def.owner_party.doc_label : def.owner_party.label;
    const r = a.roles.find(x => x.id === party);
    if (!r) return '';
    const t = r.title || 'Untitled role';
    if (doc) return `the ${t}`;
    return `${t}${r.arrangement === 'owner' ? ' (you)' : r.status === 'future' ? ' (future)' : r.arrangement === 'unassigned' ? ' (unassigned)' : ''}`;
  }
  // Who can hold authority: every active role, plus "You (business owner)" when no role is yours yet.
  function parties(def, a) {
    const roles = active(a);
    const list = roles.map(r => ({ id: r.id, label: partyLabel(def, a, r.id), owner: r.arrangement === 'owner', future: r.status === 'future', unfilled: r.status === 'future' || r.arrangement === 'unassigned' }));
    if (!roles.some(r => r.arrangement === 'owner')) list.unshift({ id: 'owner', label: def.owner_party.label, owner: true, future: false, unfilled: false });
    return list;
  }
  const unfilled = (a, party) => { const r = a.roles.find(x => x.id === party); return !!(r && (r.status === 'future' || r.arrangement === 'unassigned')); };

  // ------------------------------------------------------------ suggestions (deterministic)
  const DECISION_WORDS = /\b(approv\w*|decid\w*|choos\w*|select\w*|refund\w*|discount\w*|hire|hiring|purchas\w*|buy|pricing|price|sign\w*|accept\w*|reject\w*|negotiat\w*|authori[sz]\w*)\b/i;
  function suggestDecisions(def, answers, related) {
    const a = normalize(def, answers);
    const roles = active(a);
    const fnIds = uniq([...roles.flatMap(r => r.function_ids), ...((related && related.map_functions) || []).filter(f => f.current && f.current.owner !== 'not_applicable').map(f => f.id)]);
    const have = new Set(a.decision_rights.decisions.map(d => d.key).filter(Boolean));
    const dismissed = new Set(a.decision_rights.dismissed);
    const handler = fid => {
      const inFn = roles.filter(r => r.function_ids.includes(fid));
      const r = inFn.find(x => x.arrangement !== 'owner' && x.status === 'current' && x.arrangement !== 'unassigned') || inFn.find(x => x.status === 'current') || inFn[0];
      return r ? r.id : (roles.find(x => x.arrangement === 'owner') || {}).id || 'owner';
    };
    const out = [];
    for (const fid of fnIds) for (const s of (def.decision_library[fid] || [])) {
      if (have.has(s.key) || dismissed.has(s.key)) continue;
      out.push({ key: s.key, name: s.name, function_id: fid, role_id: handler(fid), amount: s.amount, boundary_hint: s.boundary_hint, from: 'library' });
    }
    // Decisions hiding in the member's own responsibilities ("Approve…", "Issue refunds…").
    for (const r of roles) for (const p of r.responsibilities) {
      const key = `resp_${p.id.replace(/[^a-z0-9]/g, '')}`.slice(0, 40);
      if (!DECISION_WORDS.test(p.text) || have.has(key) || dismissed.has(key)) continue;
      out.push({ key, name: p.text.replace(/[.\s]+$/, ''), function_id: r.function_ids[0] || null, role_id: r.id, amount: /\b(refund|discount|purchas|buy|pay|spend|price)/i.test(p.text), boundary_hint: '', from: 'responsibility', from_role: r.title });
    }
    return out;
  }
  function newDecision(def, s) {
    return { id: uid('d'), key: s.key || null, name: s.name, function_id: s.function_id || null, role_id: s.role_id || null, level: null, boundary: '', threshold_amount: null, threshold_other: '',
      inform: [], consult: [], approver: null, escalate_when: '', escalate_to: null, state: 'current', priority: true, standard_text: '', standard_edited: false, approved: false };
  }
  // Activities from the member's own Role Blueprints: each outcome becomes an activity owned by that role.
  function suggestRaci(def, answers, related) {
    const a = normalize(def, answers);
    const roles = active(a);
    const have = new Set(a.raci.activities.map(x => x.source && `${x.source.role_id}:${x.source.outcome_id}`));
    const out = [];
    const ordered = roles.slice().sort((x, y) => Number(isComplete(def, y)) - Number(isComplete(def, x)));
    for (const r of ordered) for (const o of r.outcomes) {
      if (have.has(`${r.id}:${o.id}`)) continue;
      const cells = {};
      const fillA = r.status === 'future' || r.arrangement === 'unassigned' ? (r.reports_to.role_id || (roles.find(x => x.arrangement === 'owner') || {}).id || 'owner') : null;
      if (fillA) { cells[fillA] = 'A'; cells[r.id] = 'R'; } else cells[r.id] = 'AR';
      for (const h of r.relations) {
        if (!h.role_id || cells[h.role_id]) continue;
        cells[h.role_id] = h.kind === 'hands_off' ? 'I' : 'C';
      }
      out.push({ name: o.text, function_id: r.function_ids[0] || null, source: { role_id: r.id, outcome_id: o.id }, cells });
    }
    if (!roles.length) {
      const fns = ((related && related.map_functions) || []).filter(f => f.current && f.current.owner !== 'not_applicable').map(f => f.id);
      for (const fid of fns.length ? fns : ['delivery', 'sales', 'finance']) {
        const lib = def.library[fid];
        if (lib) out.push({ name: lib.outcomes[0].text, function_id: fid, source: null, cells: { owner: 'AR' } });
      }
    }
    return out.slice(0, 15);
  }
  function newActivity(s) { return { id: uid('a'), name: s.name, function_id: s.function_id || null, source: s.source || null, cells: Object.assign({}, s.cells || {}), reviewed: false, acknowledged: [] }; }

  // ------------------------------------------------------------ decisions → written standards
  const money = n => `$${Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  const lc = t => (t ? t.charAt(0).toLowerCase() + t.slice(1) : t);
  const VERBISH = /^(set|approve|accept|offer|adjust|spend|choose|change|add|pay|issue|follow|buy|resolve|make|hire|grant|respond|book|order|sign|agree|renew|decide|select|purchase|negotiate|reject|write|send|publish|cancel|extend|schedule|assign|refund|discount|price)\b/i;
  const listJoin = xs => xs.length <= 1 ? (xs[0] || '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
  function decisionComplete(d) {
    if (!d.role_id || !d.level) return false;
    if (d.level === 'inform') return d.inform.length > 0;
    if (d.level === 'consult') return d.consult.length > 0;
    if (d.level === 'approval') return !!d.approver;
    return true;
  }
  function decisionMissing(d) {
    const m = [];
    if (!d.role_id) m.push('Choose who handles this decision.');
    if (!d.level) m.push('Choose a level of authority.');
    if (d.level === 'inform' && !d.inform.length) m.push('Choose who is informed.');
    if (d.level === 'consult' && !d.consult.length) m.push('Choose who is consulted.');
    if (d.level === 'approval' && !d.approver) m.push('Choose who gives final approval.');
    return m;
  }
  function generatedStandard(def, answers, d) {
    const a = answers;
    if (!decisionComplete(d)) return '';
    const who = partyLabel(def, a, d.role_id, { doc: true });
    const Who = who.charAt(0).toUpperCase() + who.slice(1);
    const act = VERBISH.test(d.name) ? lc(d.name.replace(/[.\s]+$/, '')) : `make decisions about ${lc(d.name.replace(/[.\s]+$/, ''))}`;
    const amt = d.threshold_amount ? money(d.threshold_amount) : '';
    const bound = [d.boundary, d.threshold_other].filter(Boolean).join(', ');
    const dest = d.escalate_to ? partyLabel(def, a, d.escalate_to, { doc: true }) : '';
    const S = [];
    if (d.level === 'approval') {
      const ap = partyLabel(def, a, d.approver, { doc: true });
      if (amt) S.push(`${Who} may ${act} up to ${amt}${bound ? ` ${bound}` : ''}. Above ${amt}, ${who} prepares the decision and ${ap} gives final approval.`);
      else S.push(`${Who} prepares decisions to ${act}${bound ? ` ${bound}` : ''}, and ${ap} gives final approval.`);
    } else if (d.level === 'consult') {
      S.push(`${Who} consults ${listJoin(d.consult.map(p => partyLabel(def, a, p, { doc: true })))} before deciding to ${act}${amt ? ` (up to ${amt})` : ''}${bound ? ` ${bound}` : ''}, then makes the final decision.`);
    } else {
      S.push(`${Who} may ${d.level === 'independent' ? 'independently ' : ''}${act}${amt ? ` up to ${amt}` : ''}${bound ? ` ${bound}` : ''}${d.level === 'inform' ? `, and informs ${listJoin(d.inform.map(p => partyLabel(def, a, p, { doc: true })))} afterward` : ''}.`);
    }
    if (d.level !== 'approval' && d.level !== 'consult' && d.level !== 'inform' && d.inform.length) S.push(`${listJoin(d.inform.map(p => partyLabel(def, a, p, { doc: true })))} ${d.inform.length === 1 ? 'is' : 'are'} kept informed.`);
    if (dest) {
      const why = [amt && d.level !== 'approval' ? `exceeding ${amt}` : '', d.escalate_when ? `where ${lc(d.escalate_when.replace(/^(when|where|if)\s+/i, ''))}` : ''].filter(Boolean);
      S.push(why.length ? `Decisions ${why.join(' or ')} require escalation to ${dest}.` : `Exceptions are escalated to ${dest}.`);
    } else if (d.escalate_when) S.push(`When ${lc(d.escalate_when.replace(/^(when|where|if)\s+/i, ''))}, the decision is escalated.`);
    const text = S.join(' ').replace(/\s+/g, ' ').replace(/\s+([.,])/g, '$1');
    return d.state === 'future' ? `Next stage: ${text}` : text;
  }
  const standardOf = (def, a, d) => (d.standard_edited && d.standard_text ? d.standard_text : generatedStandard(def, a, d));

  // ------------------------------------------------------------ RACI checks
  function activityWarnings(def, a, x) {
    const cells = Object.entries(x.cells);
    const accountable = cells.filter(([, v]) => v === 'A' || v === 'AR').map(([k]) => k);
    const responsible = cells.filter(([, v]) => v === 'R' || v === 'AR').map(([k]) => k);
    const consulted = cells.filter(([, v]) => v === 'C').map(([k]) => k);
    const W = [];
    if (!accountable.length) W.push({ code: 'no_accountable', text: 'No role is accountable for this.' });
    if (accountable.length > 1) W.push({ code: 'multiple_accountable', text: `${accountable.length} roles are accountable. Choose one.` });
    if (!responsible.length) W.push({ code: 'no_responsible', text: 'No role is responsible for doing this work.' });
    if (consulted.length >= 3) W.push({ code: 'excess_consult', text: `${consulted.length} roles are consulted, which can slow this down.` });
    const unf = [...accountable, ...responsible].filter(p => unfilled(a, p));
    if (unf.length) W.push({ code: 'unfilled', text: `Assigned to a role that isn’t filled yet: ${uniq(unf).map(p => partyLabel(def, a, p)).join(', ')}.` });
    return W;
  }
  function raciChecks(def, answers) {
    const a = normalize(def, answers);
    const acts = a.raci.activities;
    const by = {};
    for (const x of acts) for (const [k, v] of Object.entries(x.cells)) if (v === 'R' || v === 'AR') by[k] = (by[k] || 0) + 1;
    const concentrated = acts.length >= 4 ? Object.entries(by).filter(([, n]) => n / acts.length >= 0.6).map(([k, n]) => ({ party: k, count: n })) : [];
    return { activities: acts.map(x => ({ id: x.id, warnings: activityWarnings(def, a, x) })), concentrated };
  }

  // ------------------------------------------------------------ metrics & analysis
  const pct = (n, d) => (d ? Math.round((n / d) * 100) : null);
  function decisionMetrics(def, answers) {
    const a = normalize(def, answers);
    const D = a.decision_rights.decisions.filter(decisionComplete);
    const acts = a.raci.activities;
    const final = d => (d.level === 'approval' ? d.approver : d.role_id);
    const ownerApproval = D.filter(d => d.level === 'approval' && ownerHeld(a, d.approver));
    const independent = D.filter(d => d.level === 'independent' || d.level === 'inform');
    const validA = acts.filter(x => Object.values(x.cells).filter(v => v === 'A' || v === 'AR').length === 1);
    const noBounds = D.filter(d => d.level !== 'approval' && !d.boundary && !d.threshold_amount && !d.threshold_other);
    const mism = mismatches(def, a);
    const conc = {};
    for (const x of acts) for (const [k, v] of Object.entries(x.cells)) if (v === 'R' || v === 'AR') conc[k] = (conc[k] || 0) + 1;
    const enoughD = D.length >= 3, enoughA = acts.length >= 3;
    const m = (id, label, num, den, how, enough, unit = '%') => ({ id, label, numerator: num, denominator: den, value: enough ? (unit === '%' ? pct(num, den) : num) : null, unit, how, insufficient: !enough });
    return {
      decisions_defined: D.length, activities: acts.length,
      list: [
        m('owner_approval', 'Decisions that need your approval', ownerApproval.length, D.length, 'Defined decisions set to “Approval Required” where the approver is you (or a role you hold), out of all defined decisions.', enoughD),
        m('independent', 'Decisions with independent authority', independent.length, D.length, 'Defined decisions set to “Decide Independently” or “Decide and Inform”, out of all defined decisions.', enoughD),
        m('valid_accountability', 'Activities with exactly one accountable role', validA.length, acts.length, 'RACI activities with one A (or A/R), out of all activities.', enoughA),
        m('mismatches', 'Authority–accountability mismatches', mism.length, D.length, 'Defined decisions whose final authority isn’t the accountable role on a RACI activity in the same business function.', enoughD && enoughA, 'count'),
        m('missing_boundaries', 'Decisions without defined boundaries', noBounds.length, D.length, 'Delegated decisions (any level except Approval Required) with no boundary, dollar limit or other threshold.', enoughD, 'count'),
      ],
      concentration: Object.entries(conc).sort((x, y) => y[1] - x[1]).map(([k, n]) => ({ party: k, label: partyLabel(def, a, k), count: n, of: acts.length, value: pct(n, acts.length) })),
      final_authority: D.map(d => ({ id: d.id, party: final(d) })),
    };
  }
  function mismatches(def, a) {
    const out = [];
    for (const d of a.decision_rights.decisions.filter(decisionComplete)) {
      if (!d.function_id) continue;
      const fin = d.level === 'approval' ? d.approver : d.role_id;
      const acts = a.raci.activities.filter(x => x.function_id === d.function_id);
      const accts = uniq(acts.flatMap(x => Object.entries(x.cells).filter(([, v]) => v === 'A' || v === 'AR').map(([k]) => k)));
      if (accts.length && !accts.includes(fin) && !(ownerHeld(a, fin) && accts.some(p => ownerHeld(a, p))))
        out.push({ decision: d, accountable: accts, activity: acts.find(x => Object.values(x.cells).some(v => v === 'A' || v === 'AR')) });
    }
    return out;
  }
  function decisionsSig(a) {
    const s = JSON.stringify([a.decision_rights.decisions.map(d => [d.id, d.role_id, d.level, d.approver, d.consult, d.inform, d.boundary, d.threshold_amount, d.escalate_to, d.escalate_when, d.state]), a.raci.activities.map(x => [x.id, x.cells])]);
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return h.toString(36);
  }
  // Deterministic findings; every one names the decisions/activities/inputs that triggered it.
  function decisionAnalysis(def, answers, related) {
    const a = normalize(def, answers);
    const D = a.decision_rights.decisions.filter(decisionComplete);
    const acts = a.raci.activities;
    const M = decisionMetrics(def, a);
    const roles = active(a);
    const solo = !roles.some(r => r.arrangement && r.arrangement !== 'owner' && r.arrangement !== 'unassigned') && !roles.some(r => r.status === 'future');
    const dLabel = d => ({ kind: 'decision', id: d.id, label: d.name });
    const aLabel = x => ({ kind: 'activity', id: x.id, label: x.name });
    const who = p => partyLabel(def, a, p);
    const F = [];
    const add = (weight, id, x) => F.push(Object.assign({ id, weight }, x));
    const enough = D.length >= 3;
    const ownerHandled = D.filter(d => ownerHeld(a, d.role_id) && d.state === 'current');
    const ownerApproval = D.filter(d => d.level === 'approval' && ownerHeld(a, d.approver));
    const fnName = id => functionNames(def, related).get(id) || id;
    const mf = (related && related.map_functions) || [];
    const handingOff = mf.filter(f => f.current && f.current.owner === 'me' && f.next && f.next.owner && !['me', 'not_applicable'].includes(f.next.owner));
    const lead = related && related.leadership && related.leadership.ideal;

    if (enough && !solo && ownerHandled.length / D.length >= 0.5) add(95, 'centralized', {
      title: 'Most decisions sit with you',
      what: `${ownerHandled.length} of ${D.length} defined decisions are handled by you or a role you hold.`,
      effect: 'When most decisions route through one person, work waits on that person’s availability, and the team has fewer chances to build judgment.',
      change: 'Move one recurring decision you handle today to the role closest to the work, with a clear boundary.',
      small: `Choose one of these, ${listJoin(ownerHandled.slice(0, 3).map(d => `“${d.name}”`))}, and assign it to another role with a dollar limit or rule.`,
      evidence: ownerHandled.map(dLabel) });
    if (solo && handingOff.length && ownerHandled.length) {
      const fs = handingOff.filter(f => ownerHandled.some(d => d.function_id === f.id));
      if (fs.length) add(90, 'next_stage_handoff', {
        title: 'Your next stage hands off work your decisions still depend on',
        what: `Your Business Function Map moves ${listJoin(fs.map(f => f.name))} away from you in the next stage, but the decisions you’ve defined there are handled by you, with no future-state assignment yet.`,
        effect: 'Running everything yourself isn’t a problem on its own. But when the people who take these functions on arrive, they’ll still need your decisions unless authority is defined in advance.',
        change: 'Add a future-state version of one of these decisions, assigned to the role that will take the function on.',
        small: `Mark one decision in ${fs[0].name} as next stage and assign it to the future role.`,
        evidence: ownerHandled.filter(d => fs.some(f => f.id === d.function_id)).map(dLabel).concat(fs.map(f => ({ kind: 'map', id: f.id, label: `${f.name}: ${f.current.owner_label} → ${f.next.owner_label}` }))) });
    }
    if (enough && ownerApproval.length / D.length >= 0.4 && !(solo && ownerApproval.every(d => ownerHeld(a, d.role_id)))) add(92, 'approval_dependency', {
      title: 'Approvals wait on you',
      what: `${ownerApproval.length} of ${D.length} defined decisions need your approval.`,
      effect: 'Approval steps add delay to every decision they touch, and they keep you in day-to-day operations even when the role could decide within limits.',
      change: 'Replace blanket approval with a boundary: the role decides up to a limit, and only exceptions come to you.',
      small: `Give “${ownerApproval[0].name}” a dollar limit or rule under which ${who(ownerApproval[0].role_id)} can decide without you.`,
      evidence: ownerApproval.map(dLabel) });
    const mm = mismatches(def, a);
    if (mm.length) add(85, 'mismatch', {
      title: 'Authority and accountability don’t line up',
      what: mm.slice(0, 3).map(x => `“${x.decision.name}” is decided by ${who(x.decision.level === 'approval' ? x.decision.approver : x.decision.role_id)}, while ${listJoin(x.accountable.map(who))} ${x.accountable.length === 1 ? 'is' : 'are'} accountable for ${x.activity ? `“${x.activity.name}”` : 'work'} in ${fnName(x.decision.function_id)}.`).join(' '),
      effect: 'A role held accountable for results it can’t make decisions about tends to escalate everything, or carry responsibility without control.',
      change: 'Give the accountable role the authority for the decisions that drive its results, or move accountability to the role that decides.',
      small: `Decide whether ${who(mm[0].accountable[0])} should make “${mm[0].decision.name}”, and update one of the two.`,
      evidence: mm.flatMap(x => [dLabel(x.decision)].concat(x.activity ? [aLabel(x.activity)] : [])) });
    const unclearEsc = D.filter(d => (d.escalate_when && !d.escalate_to) || ((d.threshold_amount || d.boundary) && d.level !== 'approval' && !d.escalate_to));
    if (unclearEsc.length) add(75, 'escalation', {
      title: 'Escalation paths aren’t clear',
      what: `${unclearEsc.length} decision${unclearEsc.length === 1 ? ' has' : 's have'} a limit or trigger but no one named to escalate to.`,
      effect: 'When a decision goes past its limit and it isn’t clear where it goes, it tends to stall or land with whoever is nearest, often you.',
      change: 'Name an escalation destination for every decision that has a boundary.',
      small: `Add who “${unclearEsc[0].name}” escalates to when it goes past its limit.`,
      evidence: unclearEsc.map(dLabel) });
    const noBounds = D.filter(d => d.level !== 'approval' && !d.boundary && !d.threshold_amount && !d.threshold_other);
    if (noBounds.length) add(70, 'missing_boundaries', {
      title: 'Delegated decisions without boundaries',
      what: `${noBounds.length} delegated decision${noBounds.length === 1 ? '' : 's'} ${noBounds.length === 1 ? 'has' : 'have'} no boundary, dollar limit or rule.`,
      effect: 'Authority without limits can feel risky to hand over, so it often gets checked anyway, or it gets used more widely than you intended.',
      change: 'Add a plain-language boundary to each delegated decision.',
      small: `Write one boundary for “${noBounds[0].name}”, such as a dollar limit or “within company policy”.`,
      evidence: noBounds.map(dLabel) });
    const heavyC = D.filter(d => d.consult.length >= 3).map(dLabel).concat(acts.filter(x => Object.values(x.cells).filter(v => v === 'C').length >= 3).map(aLabel));
    if (heavyC.length) add(65, 'excess_consultation', {
      title: 'A lot of consultation',
      what: `${heavyC.length} decision${heavyC.length === 1 ? ' or activity involves' : 's or activities involve'} three or more consulted roles.`,
      effect: 'Each consulted role adds a step. Broad consultation can turn routine decisions into meetings.',
      change: 'Keep consultation for the roles whose input changes the decision; move the rest to informed.',
      small: `Move one consulted role on “${heavyC[0].label}” to informed.`,
      evidence: heavyC });
    const chk = raciChecks(def, a);
    const noA = acts.filter(x => chk.activities.find(c => c.id === x.id).warnings.some(w => w.code === 'no_accountable'));
    const multiA = acts.filter(x => chk.activities.find(c => c.id === x.id).warnings.some(w => w.code === 'multiple_accountable'));
    const noRole = a.decision_rights.decisions.filter(d => !d.role_id);
    if (noA.length || noRole.length) add(88, 'unassigned', {
      title: 'Work or decisions without an owner',
      what: [noA.length ? `${noA.length} activit${noA.length === 1 ? 'y has' : 'ies have'} no accountable role` : '', noRole.length ? `${noRole.length} decision${noRole.length === 1 ? ' has' : 's have'} no one assigned` : ''].filter(Boolean).join('; ') + '.',
      effect: 'Unowned work tends to get done late, done twice, or fall back to the business owner.',
      change: 'Give every activity one accountable role.',
      small: noA.length ? `Choose one accountable role for “${noA[0].name}”.` : `Assign “${noRole[0].name}” to a role.`,
      evidence: noA.map(aLabel).concat(noRole.map(dLabel)) });
    if (multiA.length) add(80, 'multiple_accountable', {
      title: 'Shared accountability',
      what: `${multiA.length} activit${multiA.length === 1 ? 'y has' : 'ies have'} more than one accountable role.`,
      effect: 'When two roles are accountable, each may assume the other is handling it, and it’s hard to know who to ask.',
      change: 'Keep one A per activity; other roles can be responsible or consulted.',
      small: `Pick the one accountable role for “${multiA[0].name}”.`,
      evidence: multiA.map(aLabel) });
    for (const c of chk.concentrated) if (!(solo && ownerHeld(a, c.party))) add(78, 'concentration', {
      title: 'Responsibility concentrated in one role',
      what: `${who(c.party)} is responsible for ${c.count} of ${acts.length} activities.`,
      effect: 'When one role carries most of the work, it becomes the bottleneck and the single point of failure if that person is away.',
      change: 'Move responsibility for one or two activities to another role, or plan the role that will take them.',
      small: `Choose one activity ${who(c.party)} could hand to another role.`,
      evidence: acts.filter(x => ['R', 'AR'].includes(x.cells[c.party])).map(aLabel) });
    // Single-person dependency: the same party decides most decisions and is accountable for most activities.
    if (enough && acts.length >= 3 && !solo) {
      const fin = M.final_authority.reduce((m, x) => (m[x.party] = (m[x.party] || 0) + 1, m), {});
      const accts = acts.reduce((m, x) => { for (const [k, v] of Object.entries(x.cells)) if (v === 'A' || v === 'AR') m[k] = (m[k] || 0) + 1; return m; }, {});
      const p = Object.keys(fin).find(k => fin[k] / D.length >= 0.6 && (accts[k] || 0) / acts.length >= 0.6);
      if (p) add(82, 'single_person', {
        title: 'One person holds most of the authority and accountability',
        what: `${who(p)} has final authority on ${fin[p]} of ${D.length} decisions and is accountable for ${accts[p]} of ${acts.length} activities.`,
        effect: 'If that person is unavailable, both decisions and results stall at the same time.',
        change: 'Spread either decisions or accountability to a second role.',
        small: `Name a backup decision-maker for one of ${who(p)}’s decisions.`,
        evidence: D.filter(d => (d.level === 'approval' ? d.approver : d.role_id) === p).map(dLabel) });
    }
    // Stated leadership philosophy (Day 3, going forward) vs the authority actually defined.
    if (lead && enough && (lead.decisions === 'within_role' || lead.delegation === 'transfer_authority' || lead.decisions === 'risk_based')) {
      const central = D.filter(d => ownerHeld(a, d.level === 'approval' ? d.approver : d.role_id));
      if (central.length / D.length >= 0.5 && !solo) add(87, 'philosophy_gap', {
        title: 'Your stated philosophy and your decision rights point different ways',
        what: `In your Leadership Philosophy you said you want ${lead.decisions === 'within_role' ? 'people to make decisions within their assigned responsibilities' : lead.decisions === 'risk_based' ? 'decision authority to depend on risk and impact' : 'to transfer responsibility and decision-making authority within agreed boundaries'}, yet ${central.length} of ${D.length} defined decisions end with you.`,
        effect: 'When stated intentions and actual authority differ, people tend to follow the authority, not the statement, and may keep checking with you.',
        change: 'Bring one decision in line with your philosophy by delegating it within a boundary.',
        small: `Delegate “${central[0].name}” with a clear limit, as your philosophy describes.`,
        evidence: [{ kind: 'philosophy', id: 'leadership', label: 'Day 3 Leadership Philosophy (going forward)' }].concat(central.map(dLabel)) });
    }
    F.sort((x, y) => y.weight - x.weight);
    const strengths = [];
    const indep = D.filter(d => d.level === 'independent' || d.level === 'inform');
    if (enough && indep.length) strengths.push(`${indep.length} of ${D.length} decisions can be made without waiting for approval.`);
    const bounded = D.filter(d => d.boundary || d.threshold_amount || d.threshold_other);
    if (bounded.length) strengths.push(`${bounded.length} decision${bounded.length === 1 ? ' has' : 's have'} written boundaries, so the role knows where its authority ends.`);
    const withEsc = D.filter(d => d.escalate_to);
    if (withEsc.length) strengths.push(`${withEsc.length} decision${withEsc.length === 1 ? ' has' : 's have'} a named escalation path.`);
    const validA = acts.filter(x => Object.values(x.cells).filter(v => v === 'A' || v === 'AR').length === 1);
    if (acts.length >= 3 && validA.length === acts.length) strengths.push(`Every one of your ${acts.length} activities has exactly one accountable role.`);
    const future = a.decision_rights.decisions.filter(d => d.state === 'future' && decisionComplete(d));
    if (future.length) strengths.push(`You’ve planned ${future.length} next-stage decision${future.length === 1 ? '' : 's'} before the role is filled.`);
    if (solo && D.length) strengths.push('As a solo operator, holding these decisions yourself is expected. Writing them down now is what makes handing them off possible later.');
    const top = F.slice(0, 3);
    const summaryText = !D.length && !acts.length ? 'Add decisions and RACI activities to see an analysis.'
      : `You’ve defined ${D.length} decision${D.length === 1 ? '' : 's'} and ${acts.length} RACI activit${acts.length === 1 ? 'y' : 'ies'}. `
        + (enough ? `${M.list[1].numerator} of ${D.length} can be made without approval, and ${M.list[0].numerator} need${M.list[0].numerator === 1 ? 's' : ''} your approval. ` : 'Define at least three decisions for decision metrics. ')
        + (solo ? 'You currently hold every role, so this is about writing down how decisions work now and planning who takes them on next. ' : '')
        + (top.length ? `The most significant pattern: ${lc(top[0].title)}.` : 'No significant risks stand out in what you’ve entered.');
    return { summary: summaryText, strengths, risks: top, findings: F, metrics: M, sig: decisionsSig(a), solo, enough_data: enough || acts.length >= 3 };
  }

  // ------------------------------------------------------------ module completion (Day 4 blueprints · Day 5 decisions)
  function validateDecisions(def, answers) {
    const a = normalize(def, answers);
    const ready = a.decision_rights.decisions.filter(d => decisionComplete(d) && d.approved);
    const reviewed = a.raci.activities.filter(x => x.reviewed);
    const missing = [];
    if (ready.length < 3) missing.push({ id: 'decisions', step: 'authority', label: `Define authority for at least three decisions and approve their standards (${ready.length} of 3 so far).` });
    if (reviewed.length < 3) missing.push({ id: 'raci', step: 'raci', label: `Review RACI assignments for at least three activities (${reviewed.length} of 3 so far).` });
    if (!a.decision_rights.analysis_reviewed_at) missing.push({ id: 'analysis', step: 'analysis', label: 'Review your decision-making analysis.' });
    if (!a.decision_rights.improvement) missing.push({ id: 'improvement', step: 'improve', label: 'Choose one improvement to make.' });
    return { complete: !missing.length, missing };
  }
  function moduleStatus(def, answers, module) {
    const a = normalize(def, answers);
    if (module === 'decisions') {
      if (a.decision_rights.completed_at && validateDecisions(def, a).complete) return 'completed';
      return a.decision_rights.decisions.length || a.raci.activities.length ? 'in_progress' : 'not_started';
    }
    return validateSubmit(def, a).complete ? 'completed' : active(a).length ? 'in_progress' : 'not_started';
  }
  function moduleProgress(def, answers, module) {
    if (module !== 'decisions') return progress(def, answers);
    const a = normalize(def, answers);
    const ready = a.decision_rights.decisions.filter(d => decisionComplete(d) && d.approved).length;
    const reviewed = a.raci.activities.filter(x => x.reviewed).length;
    const done = a.decision_rights.completed_at && validateDecisions(def, a).complete;
    return { answered: Math.min(ready, 3) + Math.min(reviewed, 3) + (a.decision_rights.analysis_reviewed_at ? 1 : 0) + (a.decision_rights.improvement ? 1 : 0), total: 8,
      label: done ? `${ready} decision standard${ready === 1 ? '' : 's'}` : ready || reviewed ? `${ready} decisions · ${reviewed} activities reviewed` : 'Not started' };
  }
  function markComplete(def, answers, module, nowIso) {
    const a = normalize(def, answers);
    if (module === 'decisions') a.decision_rights.completed_at = a.decision_rights.completed_at || nowIso;
    return a;
  }

  // ------------------------------------------------------------ the shareable Decision Rights document
  function decisionDocument(def, answers, related) {
    const a = normalize(def, answers);
    const names = functionNames(def, related);
    const cols = parties(def, a).filter(p => a.raci.activities.some(x => x.cells[p.id]));
    // The team-facing document names roles plainly (no "(you)" or other owner-only notes).
    const nm = p => (p === 'owner' ? 'Business Owner' : (a.roles.find(r => r.id === p) || {}).title || '');
    return {
      title: 'Decision Rights & Accountability', business_name: (related && related.business_name) || '',
      decisions: a.decision_rights.decisions.filter(d => decisionComplete(d) && d.approved).map(d => ({
        id: d.id, name: d.name, function: d.function_id ? names.get(d.function_id) || d.function_id : '', handler: nm(d.role_id),
        level: (def.decision_levels.find(l => l.id === d.level) || {}).label, approver: d.approver ? nm(d.approver) : '',
        boundary: [d.boundary, d.threshold_amount ? `Up to ${money(d.threshold_amount)}` : '', d.threshold_other].filter(Boolean).join('; '),
        consult: d.consult.map(nm), inform: d.inform.map(nm),
        escalation: [d.escalate_when ? `When ${lc(d.escalate_when.replace(/^(when|where|if)\s+/i, ''))}` : '', d.escalate_to ? `to ${nm(d.escalate_to)}` : ''].filter(Boolean).join(', '), state: d.state === 'future' ? 'Next stage' : 'Current',
        standard: standardOf(def, a, d) })),
      raci: { columns: cols.map(p => ({ id: p.id, label: nm(p.id) })), rows: a.raci.activities.map(x => ({ id: x.id, name: x.name, cells: cols.map(p => x.cells[p.id] || '') })) },
    };
  }
  function decisionDocumentText(doc) {
    const L = [];
    if (doc.business_name) L.push(doc.business_name.toUpperCase());
    L.push(doc.title, '', 'DECISION-MAKING STANDARDS', ...doc.decisions.map(d => `• ${d.standard}`), '', 'DECISION RIGHTS MATRIX');
    for (const d of doc.decisions) L.push(`• ${d.name}: ${d.handler} · ${d.level}${d.approver ? ` · approval: ${d.approver}` : ''}${d.boundary ? ` · ${d.boundary}` : ''}${d.escalation ? ` · escalation: ${d.escalation}` : ''} · ${d.state}`);
    if (doc.raci.rows.length) {
      L.push('', 'RACI MATRIX', `Activity | ${doc.raci.columns.map(c => c.label).join(' | ')}`);
      for (const r of doc.raci.rows) L.push(`${r.name} | ${r.cells.map(c => (c === 'AR' ? 'A/R' : c || '–')).join(' | ')}`);
      L.push('', 'R = Responsible · A = Accountable · A/R = Accountable and Responsible · C = Consulted · I = Informed');
    }
    return L.join('\n');
  }

  // ------------------------------------------------------------ AI synthesis of the deterministic findings
  function synthesisPrompt(def, answers, related) {
    const an = decisionAnalysis(def, answers, related);
    if (!an.findings.length && !an.strengths.length) return null;
    const system = `You are an experienced operations strategist writing for a small-business owner.
You receive deterministic findings about their decision rights and RACI matrix. Each finding lists the exact inputs that triggered it.
Write in plain, warm, direct English. Use only the facts in the findings and metrics. Never invent problems, numbers, people or facts.
Frame implications as possibilities ("may", "can"), not certainties. No industry benchmarks.
Keep each implication and recommendation to two or three sentences, specific to the named decisions and roles.`;
    const prompt = `Business: ${(related && related.business_name) || 'not named'}. Solo operator: ${an.solo ? 'yes' : 'no'}.
Findings and metrics (JSON):\n${JSON.stringify({ summary: an.summary, strengths: an.strengths, findings: an.findings.map(f => ({ id: f.id, title: f.title, what: f.what, evidence: f.evidence.map(e => e.label) })), metrics: an.metrics.list.map(m => ({ label: m.label, numerator: m.numerator, denominator: m.denominator, insufficient: m.insufficient })) })}
Write: "summary" (an executive summary, 3–4 sentences), "implications" (one per finding id: how it may affect business performance), "recommendations" (one per finding id: a recommended operational change).`;
    const schema = { type: 'object', additionalProperties: false, required: ['summary', 'implications', 'recommendations'], properties: {
      summary: { type: 'string' },
      implications: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['finding_id', 'text'], properties: { finding_id: { type: 'string' }, text: { type: 'string' } } } },
      recommendations: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['finding_id', 'text'], properties: { finding_id: { type: 'string' }, text: { type: 'string' } } } } } };
    return { system, prompt, schema, sig: an.sig };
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
    const an = decisionAnalysis(def, answers, related);
    const ids = new Set(an.findings.map(f => f.id));
    if (!reply || typeof reply.summary !== 'string') return null;
    const ok = aiGrounded(JSON.stringify(an));
    const pick = list => Object.fromEntries(arr(list).filter(x => x && ids.has(x.finding_id) && typeof x.text === 'string' && ok(x.text)).map(x => [x.finding_id, para(x.text, 800)]));
    return { sig: an.sig, summary: ok(reply.summary) ? para(reply.summary, 1500) : '', implications: pick(reply.implications), recommendations: pick(reply.recommendations), generated_at: new Date().toISOString() };
  }

  return { TOOL_ID, SCHEMA_VERSION, STEPS, ACTIONS, uid, normalize, blankRole, roleFromFunction, duplicateRole, canDelete, validateStep, roleValidation, isComplete,
    validateSubmit, hasAnyAnswer, deriveStatus, progress, signature, isTaskLike, isOutcomeLike, isVague, isObservable, assessRole, summary, startSuggestion,
    documentData, documentText, computeResults, resultLabel, blueprintSection, assistLocal, assistPrompt, cleanAssist, checkDefinition, functionNames,
    LEVELS, RACI, parties, partyLabel, ownerHeld, suggestDecisions, newDecision, suggestRaci, newActivity, decisionComplete, decisionMissing, generatedStandard, standardOf,
    activityWarnings, raciChecks, decisionMetrics, decisionAnalysis, validateDecisions, moduleStatus, moduleProgress, markComplete, decisionDocument, decisionDocumentText,
    synthesisPrompt, cleanSynthesis };
});
