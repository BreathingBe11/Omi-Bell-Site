/* Omi Toolkit · Hiring & Onboarding Builder engine (schema version 1).
   Pure functions, browser + server. One tool, two workspaces:
     Hiring Studio      · Identify (Capacity Needs Assessment) · Define (Role Success Profile, Job Description)
                          · Select (Hiring Pipeline, Candidate Evaluation Template)
     Onboarding Studio  · Equip (Onboarding Checklist, Knowledge & Resource Assignments) · Integrate (Integration Plan)
                          · Infrastructure Readiness Assessment
   → the Hiring & Onboarding Playbook. Day 13 walks one role through the five stages; the Toolkit keeps a plan per role.
   Connected mode reads the Business Profile (Days 1–12) by stable IDs and never writes back to another tool. Items copied
   from the profile keep a reference (src: kind, id, base text) so a later change in the source is offered for review and
   never applied silently. Every suggestion (AI or the built-in library) waits for the member to accept, edit or dismiss.
   No compensation, payroll, budgets, candidate records, passwords, Social Security numbers, banking or identity documents
   are collected; worker classification is never decided here. */
(function (root, factory) {
  const E = factory();
  if (typeof module === 'object' && module.exports) module.exports = E;
  else { root.OmiToolkit = root.OmiToolkit || {}; root.OmiToolkit.engines = root.OmiToolkit.engines || {}; root.OmiToolkit.engines[E.TOOL_ID] = E; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TOOL_ID = 'hiring-onboarding';
  const SCHEMA_VERSION = 1;
  const STAGES = ['identify', 'define', 'select', 'equip', 'integrate'];
  const VIEWS = ['home', 'intro', ...STAGES, 'readiness', 'playbook', 'done'];
  const LIST_FIELDS = ['responsibilities', 'outcomes', 'skills_required', 'skills_preferred', 'authority', 'tech', 'standards'];
  const XID = /^[a-z]{1,3}_[a-z0-9]{3,16}$/;
  const SID = /^[A-Za-z0-9_:.-]{1,80}$/;
  const ISO = /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/;
  const DATE = /^\d{4}-\d{2}-\d{2}$/;
  const arr = x => (Array.isArray(x) ? x : []);
  const obj = x => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
  const str = (x, n) => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, n || 300) : '');
  const txt = (x, n) => (typeof x === 'string' ? x.replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, n || 1200) : '');
  const num = (x, max) => { const n = typeof x === 'string' && x.trim() !== '' ? Number(x) : x; return typeof n === 'number' && isFinite(n) && n >= 0 ? Math.min(Math.round(n), max || 1e5) : null; };
  const uniq = xs => [...new Set(xs)];
  const plural = (n, w, p) => `${n} ${n === 1 ? w : p || `${w}s`}`;
  const listJoin = xs => (xs.length < 3 ? xs.join(' and ') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
  const clone = o => JSON.parse(JSON.stringify(o));
  const lc = s => String(s || '').toLowerCase();
  const lcFirst = s => (s && /^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s || '');
  const noDot = s => String(s || '').replace(/[.!?]+$/, '');
  const slug = s => lc(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'x';
  const nowIso = () => new Date().toISOString();
  const byId = (xs, id) => arr(xs).find(x => x && x.id === id) || null;
  function hash(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(36); }
  function newId(p) { return `${p}_${Math.random().toString(36).slice(2, 10).padEnd(6, '0')}`; }
  const okId = (id, p) => (typeof id === 'string' && XID.test(id) && (!p || id.startsWith(`${p}_`)) ? id : newId(p));

  // Credentials and identity numbers never belong in a plan: redact anything that looks like one.
  const SECRET = /\b(password|passcode|passwd|pwd|pin|login|username|user name)\s*(is|[:=])\s*\S+/gi;
  const DIGITS = /\b\d{3}[- ]?\d{2}[- ]?\d{4}\b|\b(?:\d[ -]?){9,}\b/g;
  const scrub = s => String(s || '').replace(SECRET, (m, w) => `${w}: [removed]`).replace(DIGITS, '[removed]');
  const sensitive = s => { const t = String(s || ''); SECRET.lastIndex = 0; DIGITS.lastIndex = 0; const r = SECRET.test(t) || DIGITS.test(t); SECRET.lastIndex = 0; DIGITS.lastIndex = 0; return r; };
  const safeStr = (x, n) => scrub(str(x, n));
  const safeTxt = (x, n) => scrub(txt(x, n));
  const url = x => { const s = str(x, 500); return /^(https?:\/\/|\/)[^\s<>"']+$/i.test(s) ? s : ''; };

  // Interview questions stay job-related: flag anything that touches a protected or personal characteristic.
  const PERSONAL = /\b(age|how old|born|birth ?(date|day|place)|married|marital|spouse|husband|wife|partner'?s|children|kids|pregnan\w*|family plans?|childcare|religio\w*|church|pray\w*|national origin|nationality|where are you (really )?from|native (language|tongue)|accent|race|racial|ethnic\w*|disab\w*|health|medical|illness|sick days?|gender|sex|sexual|orientation|maiden name|citizenship|arrest(ed)?|criminal|retire\w*|union|veteran|military discharge|weight|height)\b/i;
  const flagQuestion = t => PERSONAL.test(String(t || ''));

  // ------------------------------------------------------------ Business Profile context (read by stable IDs)
  const profileOf = related => (related && related.profile && related.profile.shareable ? related.profile : null);
  function businessName(related) { const P = profileOf(related); return P && P.business ? (P.business.document_names && P.business.document_names.standards) || P.business.name || null : (related && related.business_name) || null; }
  function roles(related) { const P = profileOf(related); return P ? arr(P.shareable.roles).filter(r => r && r.id && r.title && !r.archived) : []; }
  const roleOf = (related, id) => (id ? roles(related).find(r => r.id === id) || null : null);
  function functionsOf(related) {
    const P = profileOf(related);
    return P && P.shareable.business_structure ? arr(P.shareable.business_structure.functions).filter(f => f && f.id && f.name && (!f.current || f.current.owner !== 'not_applicable')) : [];
  }
  const FALLBACK_FUNCTIONS = [['leadership', 'Leadership & Strategy'], ['sales', 'Sales'], ['marketing', 'Marketing'], ['delivery', 'Client or Product Delivery'], ['finance', 'Finance'],
    ['operations', 'Operations'], ['customer_experience', 'Customer Experience'], ['people', 'People & Human Resources'], ['technology', 'Technology'], ['administration', 'Administration']].map(([id, name]) => ({ id, name }));
  function functions(related) { const f = functionsOf(related); return f.length ? f.map(x => ({ id: x.id, name: x.name })) : FALLBACK_FUNCTIONS.slice(); }
  function decisions(related) {
    const P = profileOf(related);
    return (P && P.shareable.decision_rights ? arr(P.shareable.decision_rights.decisions) : []).filter(d => d && d.id && d.name)
      .map(d => ({ id: d.id, name: d.name, role_id: d.role_id || null, level: d.level || null, approver: d.approver || null, function_id: d.function_id || null }));
  }
  function techs(related) {
    const P = profileOf(related);
    return (P && P.shareable.technology ? arr(P.shareable.technology.technologies) : []).filter(t => t && t.id && t.name)
      .map(t => ({ id: t.id, name: t.name, functions: arr(t.functions).map(f => (typeof f === 'string' ? f : f && f.id)).filter(Boolean), owner_role: t.owner && t.owner.role_id || null, critical: t.criticality === 'critical',
        categories: arr(t.categories).map(c => (c && c.id) || c).filter(Boolean) }));
  }
  function standards(related) {
    const P = profileOf(related);
    return (P && P.shareable.working_standards ? arr(P.shareable.working_standards.standards) : []).filter(s => s && s.id && s.name)
      .map(s => ({ id: s.id, name: s.name, text: s.standard || s.text || '', roles: arr(s.roles) }));
  }
  function leadership(related) {
    const P = profileOf(related); const L = P && P.shareable.leadership;
    if (!L) return null;
    return { philosophy: L.philosophy || '', values: arr(L.values).map(v => (typeof v === 'string' ? { name: v, definition: '' } : { name: v && v.name, definition: (v && v.definition) || '' })).filter(v => v.name) };
  }
  function processes(related) {
    const P = profileOf(related);
    return (P && P.shareable.processes ? arr(P.shareable.processes.processes) : []).filter(p => p && p.id && p.name)
      .map(p => ({ id: p.id, name: p.name, function_id: p.function && p.function.id || null, owner: p.owner || null }));
  }
  function sops(related) {
    const P = profileOf(related);
    return (P && P.shareable.sops ? arr(P.shareable.sops.sops) : []).filter(s => s && s.id && s.title)
      .map(s => ({ id: s.id, code: s.code || '', title: s.title, status: s.status || '', process_id: s.process_id || null }));
  }
  // An SOP documents a process when it names the process ID; older SOP records keep the process ID in their own ID (sop_onb001 ↔ pr_onb001).
  function sopFor(related, proc) { return sops(related).find(s => s.process_id === proc.id || (!s.process_id && s.id.replace(/^sop_/, '') === proc.id.replace(/^pr_/, ''))) || null; }
  function tos(related) { const P = profileOf(related); return P && P.shareable.team_operating_system ? P.shareable.team_operating_system : null; }
  function auditGaps(related) { const P = profileOf(related); return P && P.private && P.private.operations_audit ? arr(P.private.operations_audit.gaps).filter(g => g && g.label) : []; }
  function systems(related) { const P = profileOf(related); return P && P.shareable.operational_systems ? arr(P.shareable.operational_systems.systems).filter(s => s && s.name) : []; }

  // ------------------------------------------------------------ normalizing
  const normSrc = s => { const o = obj(s); return typeof o.kind === 'string' && /^[a-z_]{2,20}$/.test(o.kind) && SID.test(o.id || '') ? { kind: o.kind, id: o.id, base: str(o.base, 600) } : null; };
  const normItem = (x, n) => { const o = typeof x === 'string' ? { text: x } : obj(x); const text = safeStr(o.text, n || 400); return text ? { id: okId(o.id, 'hi'), text, src: normSrc(o.src) } : null; };
  const normItems = (def, xs) => { const seen = new Set(); return arr(xs).map(x => normItem(x)).filter(x => x && !seen.has(x.id) && seen.add(x.id)).slice(0, def.limits.items); };
  const pick = (list, v, d) => (arr(list).some(x => x.id === v) ? v : d);
  function normStage(def, s) {
    const o = obj(s); const kind = pick(def.pipeline_kinds, o.kind, 'custom'); const K = byId(def.pipeline_kinds, kind);
    return { id: okId(o.id, 'hs'), kind, name: str(o.name, 80) || K.label, owner: safeStr(o.owner, 120), instructions: safeTxt(o.instructions, 800), requirements: safeTxt(o.requirements, 600),
      picks: uniq(arr(o.picks).map(p => str(p, 80)).filter(Boolean)).slice(0, 12), answer: safeTxt(o.answer, 1500) };
  }
  function normTask(def, t) {
    const o = obj(t);
    return { id: okId(o.id, 'ht'), category: pick(def.categories, o.category, 'culture'), name: safeStr(o.name, 160), description: safeTxt(o.description, 800), owner: safeStr(o.owner, 120), role: safeStr(o.role, 120),
      timing: pick(def.timings, o.timing, 'week1'), custom: safeStr(o.custom, 80), due: DATE.test(o.due || '') ? o.due : '', status: pick(def.statuses, o.status, 'not_started'),
      link: url(o.link), notes: safeTxt(o.notes, 800), required: o.required !== false, src: normSrc(o.src) };
  }
  function normPhase(def, p) {
    const o = obj(p);
    return { id: okId(o.id, 'hf'), key: ['learn', 'contribute', 'own', 'custom'].includes(o.key) ? o.key : 'custom', name: str(o.name, 60) || 'Phase', days: num(o.days, 730),
      focus: arr(o.focus).map(f => str(f, 120)).filter(Boolean).slice(0, 10), objectives: safeTxt(o.objectives, 1500), deliverables: safeTxt(o.deliverables, 1200), success: safeTxt(o.success, 1200),
      resources: safeTxt(o.resources, 1200), checkins: safeTxt(o.checkins, 800), owner: safeStr(o.owner, 120), independence: pick(def.independence, o.independence, 'supported'),
      milestones: normItems(def, o.milestones).slice(0, def.limits.milestones) };
  }
  function normPlanCore(def, p) {
    const o = obj(p); const r = obj(o.role); const c = obj(o.capacity); const pr = obj(o.profile); const jd = obj(o.jd); const rb = obj(o.rubric); const ob = obj(o.onboarding); const ig = obj(o.integration);
    const fn = obj(pr.function);
    const tasks = []; const tseen = new Set();
    for (const t of arr(ob.tasks)) { const x = normTask(def, t); if (!x.name || tseen.has(x.id)) continue; tseen.add(x.id); tasks.push(x); if (tasks.length >= def.limits.tasks) break; }
    const criteria = arr(rb.criteria).map(x => { const k = obj(x); const name = str(k.name, 120); return name ? { id: okId(k.id, 'hc'), name, description: safeTxt(k.description, 600), src: normSrc(k.src) } : null; }).filter(Boolean).slice(0, def.limits.criteria);
    const cids = new Set(criteria.map(x => x.id));
    return {
      id: okId(o.id, 'hp'), archived: o.archived === true,
      created_at: ISO.test(o.created_at || '') ? o.created_at : nowIso(), updated_at: ISO.test(o.updated_at || '') ? o.updated_at : nowIso(),
      intent: pick(def.intents, o.intent, ''),
      role: { source: ['existing', 'future', 'new'].includes(r.source) ? r.source : '', key: str(r.key, 100), role_id: SID.test(r.role_id || '') ? r.role_id : null, member_id: SID.test(r.member_id || '') ? r.member_id : null },
      skipped: uniq(arr(o.skipped).filter(s => STAGES.includes(s))),
      visited: uniq(arr(o.visited).filter(s => STAGES.includes(s) || s === 'readiness')),
      capacity: { drivers: uniq(arr(c.drivers).filter(d => def.drivers.some(x => x.id === d))), other: safeStr(c.other, 200),
        work: safeTxt(c.work, 1200), who: safeTxt(c.who, 600), impact: safeTxt(c.impact, 1200), improve: safeTxt(c.improve, 1200),
        decision: pick(def.decisions, c.decision, ''), notes: safeTxt(c.notes, 1200),
        recs: c.recs && ISO.test(obj(c.recs).at || '') ? { at: c.recs.at, source: c.recs.source === 'ai' ? 'ai' : 'local', summary: txt(c.recs.summary, 800),
          items: arr(c.recs.items).filter(i => def.decisions.some(d => d.id === obj(i).id)).map(i => ({ id: i.id, why: txt(i.why, 600), recommended: i.recommended === true })).slice(0, 6) } : null },
      profile: { title: str(pr.title, 100), function: fn.id && str(fn.name, 80) ? { id: str(fn.id, 80), name: str(fn.name, 80) } : null, purpose: safeTxt(pr.purpose, 800), problem: safeTxt(pr.problem, 800),
        responsibilities: normItems(def, pr.responsibilities), outcomes: normItems(def, pr.outcomes), skills_required: normItems(def, pr.skills_required), skills_preferred: normItems(def, pr.skills_preferred),
        authority: normItems(def, pr.authority), tech: normItems(def, pr.tech), standards: normItems(def, pr.standards),
        reports_to: safeStr(pr.reports_to, 120), direct_reports: safeStr(pr.direct_reports, 300), location: safeStr(pr.location, 120),
        engagement: pick(def.engagements, pr.engagement, ''), arrangement: pick(def.arrangements, pr.arrangement, ''), commitment: pick(def.commitments, pr.commitment, '') },
      dismissed: uniq(arr(o.dismissed).filter(k => typeof k === 'string' && k.length <= 120)).slice(0, 400),
      acks: uniq(arr(o.acks).filter(k => typeof k === 'string' && k.length <= 120)).slice(0, 200),
      jd: jd && ISO.test(jd.at || '') ? { at: jd.at, source: ['ai', 'local'].includes(jd.source) ? jd.source : 'local', sig: str(jd.sig, 40),
        sections: Object.fromEntries(def.jd_sections.map(s => [s.id, safeTxt(obj(jd.sections)[s.id], 3000)])) } : null,
      pipeline: { stages: arr(obj(o.pipeline).stages).map(s => normStage(def, s)).slice(0, def.limits.stages), seeded: obj(o.pipeline).seeded === true },
      rubric: { criteria, seeded: rb.seeded === true,
        scale: def.rubric_scale.map((d, i) => { const s = obj(arr(rb.scale)[i]); return { n: d.n, label: str(s.label, 40) || d.label, text: str(s.text, 200) || d.text }; }),
        questions: arr(rb.questions).map(x => { const q = obj(x); const text = safeStr(q.text, 400); return text || XID.test(q.id || '') ? { id: okId(q.id, 'hq'), text, criterion: cids.has(q.criterion) ? q.criterion : null } : null; }).filter(Boolean).slice(0, def.limits.questions) },
      onboarding: { tasks, seeded: ob.seeded === true, filter: pick(def.timings, ob.filter, '') },
      integration: { phases: arr(ig.phases).map(x => normPhase(def, x)).slice(0, def.limits.phases), seeded: ig.seeded === true },
    };
  }
  function normPlan(def, p) {
    const o = obj(p); const x = normPlanCore(def, o);
    x.published = o.published && ISO.test(obj(o.published).at || '') && obj(o.published.plan) === o.published.plan ? { at: o.published.at, plan: normPlanCore(def, o.published.plan) } : null;
    x.versions = arr(o.versions).filter(v => ISO.test(obj(v).at || '')).map(v => ({ at: v.at, note: str(v.note, 200) })).slice(-def.limits.versions);
    return x;
  }
  function normTemplate(def, t) {
    const o = obj(t); const name = str(o.name, 100); if (!name) return null;
    return { id: okId(o.id, 'htp'), name, at: ISO.test(o.at || '') ? o.at : nowIso(), engagement: pick(def.engagements, o.engagement, ''),
      tasks: arr(o.tasks).map(x => normTask(def, Object.assign({}, x, { status: 'not_started', due: '' }))).filter(x => x.name).slice(0, def.limits.tasks) };
  }
  function normalize(def, answers) {
    const a = obj(answers);
    const seen = new Set();
    const plans = [];
    for (const p of arr(a.plans)) { const x = normPlan(def, p); if (seen.has(x.id)) continue; seen.add(x.id); plans.push(x); if (plans.length >= def.limits.plans) break; }
    const ids = new Set(plans.map(p => p.id));
    const keep = id => (id && ids.has(id) ? id : null);
    return {
      view: VIEWS.includes(a.view) ? a.view : 'intro',
      seeded: a.seeded === true,
      plans,
      active: keep(a.active) || (plans.find(p => !p.archived) || plans[0] || { id: null }).id,
      day13: keep(a.day13),
      saving: keep(a.saving),
      templates: arr(a.templates).map(t => normTemplate(def, t)).filter(Boolean).slice(0, def.limits.templates),
    };
  }
  const planOf = (a, id) => arr(a.plans).find(p => p.id === id) || null;
  const activePlan = a => planOf(a, a.active) || planOf(a, a.day13) || arr(a.plans)[0] || null;
  function newPlan(def, over) { return normPlan(def, Object.assign({ id: newId('hp'), created_at: nowIso(), updated_at: nowIso() }, over || {})); }
  function seed(def, answers) {
    const a = normalize(def, answers);
    if (!a.plans.length) { const p = newPlan(def); a.plans.push(p); a.active = p.id; a.day13 = p.id; }
    if (!a.day13) a.day13 = a.plans[0].id;
    a.seeded = true;
    return a;
  }
  function setIntent(def, plan, intent) {
    const I = byId(def.intents, intent); if (!I) return plan;
    plan.intent = I.id; plan.skipped = I.skip.slice();
    return plan;
  }

  // ------------------------------------------------------------ Stage 1 · the capacity picture
  const ownerLabel = o => (o && (o.owner_label || o.owner)) || '';
  const aOf = s => (/^[aeiou]/i.test(s) ? `an ${s}` : `a ${s}`);
  function capacityMap(def, answers, related) {
    const R = roles(related);
    const T = tos(related);
    const tm = T ? arr(T.team) : [];
    const existing = R.filter(r => r.status !== 'future').map(r => ({ key: `role:${r.id}`, title: r.title, who: r.owner_name || null, function: r.functions && r.functions[0] ? r.functions[0].name : null, source: 'Role Architect' }));
    const future = R.filter(r => r.status === 'future').map(r => ({ key: `role:${r.id}`, title: r.title, function: r.functions && r.functions[0] ? r.functions[0].name : null, source: 'Role Architect' }))
      .concat(tm.filter(m => (m.status === 'planned' || m.horizon === 'future') && !(m.role_id && R.some(r => r.id === m.role_id))).map(m => ({ key: `tm:${m.id}`, title: m.title || m.name || m.label, function: m.function ? m.function.name || m.function : null, source: 'Team Operating System' })));
    const F = functionsOf(related);
    const unassigned = F.filter(f => (f.current && f.current.owner === 'unassigned') || (f.next && f.next.owner === 'unassigned')).map(f => ({ key: `fn:${f.id}`, title: f.name, text: `${f.name} has no clear owner${f.current && f.current.owner === 'unassigned' ? ' today' : ' in your next stage'}.`, source: 'Business Function Map' }));
    const delegation = F.filter(f => f.current && f.current.owner === 'me' && f.next && f.next.owner && !['me', 'unassigned'].includes(f.next.owner))
      .map(f => ({ key: `fn:${f.id}`, title: f.name, text: `Your Function Map moves ${f.name} from you to ${aOf(lcFirst(ownerLabel(f.next)))}.`, source: 'Business Function Map' }))
      .concat(processes(related).filter(p => /^(you|me|owner)\b/i.test(p.owner || '')).map(p => ({ key: p.function_id ? `fn:${p.function_id}` : 'new', title: p.name, text: `You run ${p.name} yourself today.`, source: 'Business Process Mapper' })));
    const gaps = auditGaps(related).filter(g => /people|team|role|routine|delegat|capacity/i.test(`${g.area || ''} ${g.label}`)).map(g => ({ title: g.label, text: `${g.label} came up in your Operations Audit${g.severity === 'high' ? ' as a high priority' : ''}.`, source: 'Operations Audit' }))
      .concat(systems(related).filter(s => s.status === 'missing' && /people|hiring|onboard|training|performance/i.test(`${s.area || ''} ${s.name}`)).map(s => ({ title: s.name, text: `${s.name} isn’t in place yet.`, source: 'Operational Systems Audit' })));
    return { existing, future, unassigned, delegation, gaps, connected: !!profileOf(related) };
  }
  function roleChoices(def, answers, related) {
    const m = capacityMap(def, answers, related);
    const fnSeen = new Set();
    const fns = [...m.delegation, ...m.unassigned].filter(x => x.key.startsWith('fn:') && !fnSeen.has(x.key) && fnSeen.add(x.key));
    return { existing: m.existing, future: m.future, functions: fns };
  }
  const ENGAGE_FROM = { employee: 'employee', contractor: 'contractor', fractional: 'contractor', agency: 'agency', volunteer: 'other' };
  function applyRole(def, plan, related, key) {
    const k = String(key || '');
    const p = plan;
    const keepCap = p.capacity;
    const blank = newPlan(def).profile;
    p.profile = blank; p.dismissed = []; p.acks = [];
    p.capacity = keepCap;
    if (k.startsWith('role:')) {
      const r = roleOf(related, k.slice(5)); if (!r) return p;
      p.role = { source: r.status === 'future' ? 'future' : 'existing', key: k, role_id: r.id, member_id: null };
      p.profile.title = r.title;
      p.profile.function = r.functions && r.functions[0] ? { id: r.functions[0].id, name: r.functions[0].name } : null;
      p.profile.purpose = txt(r.purpose, 800);
      p.profile.engagement = ENGAGE_FROM[r.arrangement] || '';
      const boss = roleOf(related, r.reports_to_role_id); if (boss) p.profile.reports_to = boss.title;
      const reports = roles(related).filter(x => x.reports_to_role_id === r.id).map(x => x.title); if (reports.length) p.profile.direct_reports = reports.join(', ');
    } else if (k.startsWith('tm:')) {
      const m = arr((tos(related) || {}).team).find(x => x.id === k.slice(3)); if (!m) return p;
      p.role = { source: 'future', key: k, role_id: m.role_id || null, member_id: m.id };
      p.profile.title = m.title || m.name || '';
      const fid = m.function && (m.function.id || m.function); const f = functions(related).find(x => x.id === fid); if (f) p.profile.function = f;
      const boss = arr((tos(related) || {}).team).find(x => x.id === m.reports_to); if (boss) p.profile.reports_to = boss.title || boss.label || '';
    } else if (k.startsWith('fn:')) {
      const f = functions(related).find(x => x.id === k.slice(3)); if (!f) return p;
      p.role = { source: 'new', key: k, role_id: null, member_id: null };
      p.profile.function = { id: f.id, name: f.name };
    } else p.role = { source: 'new', key: 'new', role_id: null, member_id: null };
    // Copy what the profile already holds for this role; each item keeps its source so changes can be offered later.
    const S = sourceItems(def, p, related);
    for (const f of ['responsibilities', 'outcomes', 'authority', 'tech', 'standards']) p.profile[f] = S[f].filter(x => x.seed !== false).slice(0, def.limits.items).map(x => ({ id: newId('hi'), text: x.text, src: { kind: x.kind, id: x.id, base: x.text } }));
    p.updated_at = nowIso();
    return p;
  }
  function decisionText(d, related) {
    const appr = d.approver ? (roleOf(related, d.approver) || { title: null }).title : null;
    if (d.level === 'independent') return `Decides independently: ${d.name}`;
    if (d.level === 'inform') return `Decides, then informs: ${d.name}`;
    if (d.level === 'consult') return `Decides after consulting: ${d.name}`;
    if (d.level === 'approval') return `Recommends, with approval${appr ? ` from the ${appr}` : ''}: ${d.name}`;
    return d.name;
  }
  // Everything the Business Profile holds for this role, by field. Linked by IDs only: role ID, function ID, technology, process and decision IDs.
  function sourceItems(def, plan, related) {
    const out = Object.fromEntries(LIST_FIELDS.map(f => [f, []]));
    if (!profileOf(related)) return out;
    const r = roleOf(related, plan.role.role_id);
    const fid = plan.profile.function ? plan.profile.function.id : r && r.functions && r.functions[0] ? r.functions[0].id : null;
    const fids = uniq([fid, ...(r ? arr(r.functions).map(f => f.id) : [])].filter(Boolean));
    if (r) {
      for (const x of arr(r.responsibilities)) { const t = typeof x === 'string' ? x : x && x.text; if (t) out.responsibilities.push({ kind: 'resp', id: (x && x.id) || `r:${slug(t)}`, text: str(t, 400) }); }
      for (const x of arr(r.outcomes)) { const t = typeof x === 'string' ? x : x && x.text; if (t) out.outcomes.push({ kind: 'outcome', id: (x && x.id) || `o:${slug(t)}`, text: str(t, 400) }); }
    }
    for (const p of processes(related)) if (p.function_id && fids.includes(p.function_id)) out.responsibilities.push({ kind: 'process', id: p.id, text: `Run the ${lcFirst(p.name)} process` });
    if (r) for (const d of decisions(related)) if (d.role_id === r.id) out.authority.push({ kind: 'decision', id: d.id, text: decisionText(d, related) });
    for (const t of techs(related)) if (t.functions.some(f => fids.includes(f)) || (r && t.owner_role === r.id)) out.tech.push({ kind: 'tech', id: t.id, text: t.name });
    for (const s of standards(related)) if (r && s.roles.includes(r.id)) out.standards.push({ kind: 'standard', id: s.id, text: s.text ? `${s.name}: ${s.text}` : s.name });
    for (const v of (leadership(related) || { values: [] }).values) out.standards.push({ kind: 'value', id: `v:${slug(v.name)}`, text: v.definition ? `${v.name}: ${v.definition}` : v.name, seed: false });
    for (const t of out.tech) out.skills_preferred.push({ kind: 'tech_skill', id: t.id, text: `Experience with ${t.text}`, seed: false });
    return out;
  }
  // Suggestions the member hasn't added or dismissed, by field.
  function suggestions(def, plan, related) {
    const S = sourceItems(def, plan, related);
    const out = {};
    for (const f of LIST_FIELDS) {
      const have = new Set(plan.profile[f].filter(i => i.src).map(i => `${i.src.kind}:${i.src.id}`));
      out[f] = S[f].filter(x => !have.has(`${x.kind}:${x.id}`) && !plan.dismissed.includes(`${f}:${x.kind}:${x.id}`)).map(x => ({ key: `${f}:${x.kind}:${x.id}`, field: f, kind: x.kind, id: x.id, text: x.text }));
    }
    return out;
  }
  function addSuggestion(def, plan, related, key) {
    const [f] = String(key).split(':');
    const s = (suggestions(def, plan, related)[f] || []).find(x => x.key === key); if (!s) return null;
    const item = { id: newId('hi'), text: s.text, src: { kind: s.kind, id: s.id, base: s.text } };
    plan.profile[f].push(item); return item;
  }
  // A source item changed or disappeared since the member accepted it: offered for review, never applied on its own.
  function sourceChanges(def, plan, related) {
    if (!profileOf(related)) return [];
    const S = sourceItems(def, plan, related);
    const out = [];
    for (const f of LIST_FIELDS) {
      for (const i of plan.profile[f]) {
        if (!i.src || i.src.kind === 'value' || i.src.kind === 'tech_skill') continue;
        const cur = S[f].find(x => x.kind === i.src.kind && x.id === i.src.id);
        const key = `${i.id}:${hash(cur ? cur.text : '-')}`;
        if (plan.acks.includes(key)) continue;
        if (!cur) out.push({ key, field: f, item_id: i.id, kind: 'removed', text: i.text });
        else if (cur.text !== i.src.base && cur.text !== i.text) out.push({ key, field: f, item_id: i.id, kind: 'changed', text: cur.text, old: i.text });
      }
    }
    return out;
  }
  function applyChange(def, plan, related, key, use) {
    const c = sourceChanges(def, plan, related).find(x => x.key === key); if (!c) return plan;
    const list = plan.profile[c.field]; const i = list.find(x => x.id === c.item_id); if (!i) return plan;
    if (c.kind === 'changed') { if (use) i.text = c.text; i.src.base = c.text; }
    else if (use) plan.profile[c.field] = list.filter(x => x.id !== i.id);
    else i.src = null;
    if (!use || c.kind === 'changed') plan.acks.push(key);
    return plan;
  }

  // Contextual recommendations for the capacity decision. The member decides; these explain the options using their own data.
  function capacityRecs(def, plan, related) {
    const c = plan.capacity; const D = new Set(c.drivers);
    const fid = plan.profile.function && plan.profile.function.id;
    const F = functionsOf(related).find(f => f.id === fid) || null;
    const T = techs(related).filter(t => fid && t.functions.includes(fid)).map(t => t.name);
    const P = processes(related).filter(p => fid && p.function_id === fid);
    const documented = P.filter(p => sopFor(related, p));
    const team = arr((tos(related) || {}).team).filter(m => m.status !== 'planned' && m.type !== 'owner' && !/^me$/i.test(m.label || ''));
    const R = [];
    const add = (id, score, why) => R.push({ id, score, why });
    let s = 0;
    s = (D.has('demand') ? 3 : 0) + (D.has('growth') ? 2 : 0) + (D.has('revenue') ? 2 : 0) + (D.has('customer') ? 1 : 0) + (F && F.next && /team_full|team_part|employee/.test(F.next.owner || '') ? 2 : 0);
    add('hire', s, [D.has('demand') || D.has('growth') ? 'The work is ongoing and growing, which is when a dedicated role makes sense.' : 'Hire when the work is ongoing and needs one clear owner.', F && F.next && /team_/.test(F.next.owner || '') ? `Your Business Function Map already plans ${aOf(lcFirst(ownerLabel(F.next)))} for ${F.name}.` : ''].filter(Boolean).join(' '));
    s = (D.has('expertise') ? 3 : 0) + (D.has('coverage') ? 1 : 0) + (F && F.next && /contractor|agency|outsourc/.test(F.next.owner || '') ? 2 : 0);
    add('outsource', s, [D.has('expertise') ? 'You need specialized expertise, which a contractor, agency or service provider can bring without a permanent role.' : 'Outsource when the work is specialized, occasional or easy to define as a deliverable.', F && F.next && /contractor/.test(F.next.owner || '') ? `Your Function Map plans a contractor for ${F.name}.` : ''].filter(Boolean).join(' '));
    s = (D.has('time') ? 2 : 0) + (D.has('coverage') ? 2 : 0) + (team.length ? 1 : 0);
    add('redistribute', team.length ? s : 0, team.length ? `You already have ${listJoin(team.slice(0, 3).map(m => m.label || m.name || m.title))} on your team. Check whether the work fits an existing role before adding one.` : 'Redistribute when someone already on your team has room and the skills.');
    s = (D.has('time') ? 2 : 0) + (T.length ? 2 : 0);
    add('automate', s, T.length ? `You already use ${listJoin(T.slice(0, 3))} in this area. See whether part of the work can run there.` : 'Automate repetitive, rules-based steps before you hand the work to a person.');
    s = (D.has('quality') ? 3 : 0) + (D.has('time') ? 1 : 0) + (P.length && documented.length < P.length ? 1 : 0);
    add('simplify', s, [D.has('quality') ? 'When quality is slipping, a simpler, documented way of working usually helps more than another pair of hands.' : 'Simplify the work first so the person you bring in inherits a clean process.', documented.length ? `${listJoin(documented.map(p => p.name))} ${documented.length === 1 ? 'is' : 'are'} already documented in your SOP Builder, which makes handing ${documented.length === 1 ? 'it' : 'them'} over easier.` : ''].filter(Boolean).join(' '));
    s = D.has('time') && !D.has('customer') && !D.has('revenue') && !D.has('demand') ? 1 : 0;
    add('eliminate', s, 'If the work doesn’t serve a customer or one of your objectives, stopping it frees capacity at no cost.');
    R.sort((x, y) => y.score - x.score || def.decisions.findIndex(d => d.id === y.id) - def.decisions.findIndex(d => d.id === x.id));
    const top = R[0].score;
    return { at: nowIso(), source: 'local', summary: c.work ? `Based on what you described${c.drivers.length ? ` (${listJoin(c.drivers.filter(d => d !== 'other').map(d => lcFirst(byId(def.drivers, d).label)))})` : ''}, here’s how the options compare. You decide.` : 'Describe the work first and these recommendations get more specific.',
      items: R.map(r => ({ id: r.id, why: r.why, recommended: top > 0 && r.score >= top - 1 && r.score > 0 })).slice(0, 6) };
  }

  // ------------------------------------------------------------ Stage 2 · job description
  const bullets = xs => xs.map(x => `- ${noDot(x.text)}`).join('\n');
  function jdLocal(def, plan, related) {
    const p = plan.profile; const biz = businessName(related);
    const L = leadership(related);
    const eng = byId(def.engagements, p.engagement); const arrg = byId(def.arrangements, p.arrangement); const cm = byId(def.commitments, p.commitment);
    const sections = {
      about_business: [biz ? `[Add two or three sentences about ${biz}: what you do and who you serve.]` : '[Add two or three sentences about your business: what you do and who you serve.]', L && L.values.length ? `We work by our values: ${listJoin(L.values.map(v => v.name))}.` : ''].filter(Boolean).join('\n'),
      about_role: [`We’re looking for ${p.title ? aOf(p.title) : 'a [role title]'}${p.function ? ` to join our ${p.function.name} work` : ''}.`, p.problem, p.reports_to ? `This role reports to the ${p.reports_to}.` : '', p.direct_reports ? `It works with and supports: ${p.direct_reports}.` : ''].filter(Boolean).join(' '),
      purpose: p.purpose || '[Add the role’s primary purpose.]',
      responsibilities: p.responsibilities.length ? bullets(p.responsibilities) : '[Add the key responsibilities.]',
      outcomes: p.outcomes.length ? bullets(p.outcomes) : '[Add the outcomes this role is expected to deliver.]',
      required: p.skills_required.length ? bullets(p.skills_required) : '[Add the qualifications a candidate must have.]',
      preferred: p.skills_preferred.length ? bullets(p.skills_preferred) : '',
      arrangement: [eng && p.engagement !== 'undecided' ? eng.label : '', cm && p.commitment !== 'undecided' ? cm.label : '', arrg && p.arrangement !== 'undecided' ? arrg.label : '', p.location].filter(Boolean).join(' · ') || '[Add the working arrangement.]',
      apply: '[Add how to apply: where to send an application, what to include and the closing date.]',
    };
    return { at: nowIso(), source: 'local', sig: jdSig(plan), sections };
  }
  const jdSig = plan => hash(JSON.stringify([plan.profile.title, plan.profile.purpose, plan.profile.problem, ...LIST_FIELDS.map(f => plan.profile[f].map(i => i.text)), plan.profile.engagement, plan.profile.arrangement, plan.profile.commitment]));
  function jdText(def, plan, related) {
    const j = plan.jd || jdLocal(def, plan, related);
    return [`${plan.profile.title || 'Job description'}${businessName(related) ? ` · ${businessName(related)}` : ''}`, '', ...def.jd_sections.filter(s => j.sections[s.id]).flatMap(s => [s.label.toUpperCase(), j.sections[s.id], ''])].join('\n').trim();
  }

  // ------------------------------------------------------------ Stage 3 · pipeline and evaluation
  function pipelineStage(def, plan, kind) {
    const K = byId(def.pipeline_kinds, kind) || byId(def.pipeline_kinds, 'custom');
    const p = plan.profile;
    const answer = kind === 'screen' ? p.skills_required.map(x => `- ${noDot(x.text)}`).join('\n') : kind === 'select' ? plan.rubric.criteria.map(c => `- ${c.name}`).join('\n') : '';
    return normStage(def, { id: newId('hs'), kind: K.id, name: K.label, instructions: K.instructions, requirements: K.requirements, answer, owner: kind === 'source' || kind === 'offer' ? (p.reports_to || '') : '' });
  }
  function seedPipeline(def, plan) {
    if (plan.pipeline.seeded) return plan;
    if (!plan.pipeline.stages.length) plan.pipeline.stages = def.default_pipeline.map(k => pipelineStage(def, plan, k));
    plan.pipeline.seeded = true; return plan;
  }
  function movePipeline(plan, id, index) {
    const xs = plan.pipeline.stages; const i = xs.findIndex(s => s.id === id); if (i < 0) return false;
    const [s] = xs.splice(i, 1); const j = Math.max(0, Math.min(xs.length, index)); xs.splice(j, 0, s); return i !== j;
  }
  function criterionSuggestions(def, plan, related) {
    const p = plan.profile; const out = [];
    for (const i of p.responsibilities) out.push({ kind: 'resp', id: i.id, name: noDot(i.text).slice(0, 120), description: `Can ${lcFirst(noDot(i.text))} to the standard this role needs.` });
    for (const i of p.outcomes) out.push({ kind: 'outcome', id: i.id, name: `Delivers: ${lcFirst(noDot(i.text))}`.slice(0, 120), description: `Shows how they’ve delivered results like this before.` });
    for (const i of p.authority) out.push({ kind: 'decision', id: i.id, name: `Judgment: ${noDot(i.text).replace(/^[^:]+:\s*/, '')}`.slice(0, 120), description: 'Makes sound decisions within the authority this role holds.' });
    for (const i of p.standards) out.push({ kind: i.src && i.src.kind === 'value' ? 'value' : 'standard', id: i.id, name: `Upholds: ${noDot(i.text).split(':')[0]}`.slice(0, 120), description: noDot(i.text).includes(':') ? noDot(i.text).split(':').slice(1).join(':').trim() : 'Works to this standard without reminders.' });
    const L = leadership(related);
    if (L) for (const v of L.values) if (!p.standards.some(i => i.src && i.src.kind === 'value' && i.text.startsWith(v.name))) out.push({ kind: 'value', id: `v:${slug(v.name)}`, name: `Lives our value: ${v.name}`.slice(0, 120), description: v.definition || '' });
    const have = new Set(plan.rubric.criteria.filter(c => c.src).map(c => `${c.src.kind}:${c.src.id}`));
    return out.filter(x => !have.has(`${x.kind}:${x.id}`) && !plan.dismissed.includes(`crit:${x.kind}:${x.id}`)).map(x => Object.assign({ key: `crit:${x.kind}:${x.id}` }, x));
  }
  function addCriterion(def, plan, related, key) {
    const s = criterionSuggestions(def, plan, related).find(x => x.key === key); if (!s) return null;
    const c = { id: newId('hc'), name: s.name, description: s.description, src: { kind: s.kind, id: s.id, base: s.name } };
    plan.rubric.criteria.push(c); return c;
  }
  function seedRubric(def, plan, related) {
    if (plan.rubric.seeded) return plan;
    if (!plan.rubric.criteria.length) {
      const S = criterionSuggestions(def, plan, related);
      const pickKinds = ['resp', 'resp', 'outcome', 'decision', 'value', 'standard'];
      const chosen = [];
      for (const k of pickKinds) { const s = S.find(x => x.kind === k && !chosen.includes(x)); if (s) chosen.push(s); }
      for (const s of chosen.slice(0, 5)) addCriterion(def, plan, related, s.key);
      for (const c of plan.rubric.criteria.slice(0, 5)) { const q = questionFor(c); if (q) plan.rubric.questions.push({ id: newId('hq'), text: q, criterion: c.id }); }
    }
    plan.rubric.seeded = true; return plan;
  }
  function questionFor(c, variant) {
    const k = c.src ? c.src.kind : 'custom';
    const n = noDot(c.name).replace(/^(Delivers|Judgment|Upholds|Lives our value):\s*/i, '');
    if (variant) return `Imagine you’ve just joined us and this is part of your role: ${lcFirst(n)}. How would you approach your first month of it, and what would you ask us?`;
    if (k === 'resp') return `Tell me about a time you were responsible for work like this: ${lcFirst(n)}. What did you do, and what was the result?`;
    if (k === 'outcome') return `How would you make sure that ${lcFirst(n)}? Walk me through your approach and how you’d know it’s working.`;
    if (k === 'decision') return `Describe a time you had to make a call like this: ${lcFirst(n)}. What did you consider, and who did you involve?`;
    if (k === 'standard') return `One of our standards is “${n}”. Tell me about a time you held yourself to a standard like that.`;
    if (k === 'value') return `One of our values is ${n}. Tell me about a time you showed it at work.`;
    return `Tell me about a time you demonstrated ${lcFirst(n)} at work. What happened?`;
  }

  // ------------------------------------------------------------ Stage 4 · onboarding
  const TIMING = { culture: 'day1', people: 'week1', tech: 'before', process: 'week1', admin: 'before', performance: 'week1' };
  function onboardingSuggestions(def, plan, related) {
    const p = plan.profile; const out = [];
    const add = (category, key, name, extra) => out.push(Object.assign({ key, category, name, timing: TIMING[category], description: '', src: null, link: '' }, extra || {}));
    const L = leadership(related);
    // Culture & Standards
    if (L && L.values.length) add('culture', 'ob:values', `Walk through our core values: ${listJoin(L.values.map(v => v.name))}`, { src: { kind: 'values', id: 'values' }, description: 'Share a real example of each value in action.' });
    if (L && L.philosophy) add('culture', 'ob:leadership', 'Explain how I lead and what to expect from me', { src: { kind: 'leadership', id: 'philosophy' }, description: L.philosophy.slice(0, 300) });
    for (const i of p.standards.filter(x => x.src && x.src.kind === 'standard')) add('culture', `ob:std:${i.src.id}`, `Review the standard: ${noDot(i.text).split(':')[0]}`, { src: { kind: 'standard', id: i.src.id }, description: noDot(i.text).split(':').slice(1).join(':').trim() });
    // People & Relationships
    if (p.reports_to) add('people', 'ob:manager', `Meet the ${p.reports_to} and agree how you’ll work together`, { owner: p.reports_to, timing: 'day1' });
    const T = tos(related);
    const team = T ? arr(T.team).filter(m => m.status !== 'planned' && m.id !== plan.role.member_id) : [];
    if (team.length) add('people', 'ob:team', `Introduce the team: ${listJoin(team.slice(0, 6).map(m => m.label || m.name || m.title))}`, { src: { kind: 'team', id: 'team' } });
    if (T && arr(T.escalation).length) add('people', 'ob:escalation', 'Review the escalation matrix: who to contact when something escalates', { src: { kind: 'escalation', id: 'escalation' }, timing: 'week1' });
    // Technology & Access
    for (const i of p.tech) add('tech', `ob:tech:${i.src ? i.src.id : i.id}`, `Set up access to ${i.text}`, { src: i.src ? { kind: 'tech', id: i.src.id } : null, description: 'Grant the access this role needs, using your usual secure process. Don’t record login details here.' });
    // Processes & Procedures
    const fid = p.function && p.function.id;
    const procIds = new Set(p.responsibilities.filter(i => i.src && i.src.kind === 'process').map(i => i.src.id));
    for (const pr of processes(related)) {
      if (!procIds.has(pr.id) && !(fid && pr.function_id === fid)) continue;
      const s = sopFor(related, pr);
      if (s) add('process', `ob:sop:${s.id}`, `Train on ${s.code ? `${s.code} ` : ''}${s.title}`, { src: { kind: 'sop', id: s.id }, timing: 'week1', description: `Walk through the SOP, then have them run ${lcFirst(pr.name)} with you watching.` });
      else add('process', `ob:proc:${pr.id}`, `Learn the ${lcFirst(pr.name)} process`, { src: { kind: 'process', id: pr.id }, timing: 'first30', description: 'This process isn’t documented as an SOP yet. Walk through it together and capture the steps.' });
    }
    // Performance & Expectations
    if (T) for (const x of arr(T.rhythm).slice(0, 4)) add('performance', `ob:rhythm:${x.id}`, `Join the ${x.name}`, { src: { kind: 'rhythm', id: x.id }, description: x.purpose || '', timing: 'week1' });
    // Administration by engagement type (the member customizes for their jurisdiction).
    for (const [i, t] of arr(def.admin_by_engagement[p.engagement || 'undecided']).entries()) add('admin', `ob:eng:${p.engagement || 'undecided'}:${i}`, t, { timing: 'before' });
    // Built-in starting points, minus the ones the member's own profile already covers.
    const covered = new Set([L && L.values.length ? 'culture:1' : '', L && L.philosophy ? 'culture:2' : '', p.standards.some(x => x.src && x.src.kind === 'standard') ? 'culture:3' : '',
      p.reports_to ? 'people:1' : '', team.length ? 'people:2' : '', T && arr(T.escalation).length ? 'people:5' : '', T && arr(T.rhythm).length ? 'performance:2' : '', p.engagement && p.engagement !== 'undecided' ? 'admin:0' : '']);
    for (const c of def.categories) c.suggest.forEach((t, i) => { if (!covered.has(`${c.id}:${i}`)) add(c.id, `ob:def:${c.id}:${i}`, t); });
    const have = new Set(plan.onboarding.tasks.map(t => (t.src ? `${t.src.kind}:${t.src.id}` : `name:${lc(t.name)}`)));
    const seen = new Set();
    return out.filter(s => !have.has(s.src ? `${s.src.kind}:${s.src.id}` : `name:${lc(s.name)}`) && !have.has(`name:${lc(s.name)}`) && !plan.dismissed.includes(s.key) && !seen.has(s.key) && seen.add(s.key));
  }
  function taskFrom(def, plan, s) {
    return normTask(def, { id: newId('ht'), category: s.category, name: s.name, description: s.description || '', timing: s.timing, owner: s.owner || (s.category === 'admin' || s.category === 'tech' ? plan.profile.reports_to || '' : plan.profile.reports_to || ''), role: plan.profile.title, src: s.src, link: s.link || '', required: s.required !== false });
  }
  function addTaskSuggestion(def, plan, related, key) {
    const s = onboardingSuggestions(def, plan, related).find(x => x.key === key); if (!s) return null;
    const t = taskFrom(def, plan, s); plan.onboarding.tasks.push(t); return t;
  }
  function seedOnboarding(def, plan, related) {
    if (plan.onboarding.seeded) return plan;
    if (!plan.onboarding.tasks.length) {
      const S = onboardingSuggestions(def, plan, related);
      // Everything from the member's own profile, plus the first few defaults per category so no column starts empty.
      const take = [...S.filter(s => !s.key.startsWith('ob:def:')), ...def.categories.flatMap(c => S.filter(s => s.key.startsWith(`ob:def:${c.id}:`)).slice(0, c.id === 'admin' && S.some(s => s.key.startsWith('ob:eng:')) ? 1 : 2))];
      for (const s of take.slice(0, def.limits.tasks)) plan.onboarding.tasks.push(taskFrom(def, plan, s));
    }
    plan.onboarding.seeded = true; return plan;
  }
  function moveTask(def, plan, id, category, index) {
    const xs = plan.onboarding.tasks; const i = xs.findIndex(t => t.id === id); if (i < 0) return plan;
    const [t] = xs.splice(i, 1); t.category = pick(def.categories, category, t.category);
    const inCat = xs.map((x, k) => [x, k]).filter(([x]) => x.category === t.category);
    let at = xs.length;
    if (typeof index === 'number' && inCat[index]) at = inCat[index][1]; else if (inCat.length) at = inCat[inCat.length - 1][1] + 1;
    xs.splice(at, 0, t); return plan;
  }
  function duplicateTask(def, plan, id) {
    const i = plan.onboarding.tasks.findIndex(t => t.id === id); if (i < 0) return null;
    const t = normTask(def, Object.assign(clone(plan.onboarding.tasks[i]), { id: newId('ht'), name: `${plan.onboarding.tasks[i].name} (copy)`.slice(0, 160), status: 'not_started' }));
    plan.onboarding.tasks.splice(i + 1, 0, t); return t;
  }
  // Knowledge & Resource Assignments: each process, SOP, technology and standard this role needs, and whether onboarding covers it.
  function knowledge(def, plan, related) {
    const p = plan.profile; const T = plan.onboarding.tasks;
    const has = (kind, id) => T.some(t => t.src && t.src.kind === kind && t.src.id === id);
    const out = [];
    const fid = p.function && p.function.id;
    const procIds = new Set(p.responsibilities.filter(i => i.src && i.src.kind === 'process').map(i => i.src.id));
    for (const pr of processes(related)) {
      if (!procIds.has(pr.id) && !(fid && pr.function_id === fid)) continue;
      const s = sopFor(related, pr);
      out.push(s ? { kind: 'sop', id: s.id, label: `${s.code ? `${s.code} ` : ''}${s.title}`, type: 'SOP', assigned: has('sop', s.id), key: `ob:sop:${s.id}` } : { kind: 'process', id: pr.id, label: pr.name, type: 'Process (no SOP yet)', assigned: has('process', pr.id), key: `ob:proc:${pr.id}` });
    }
    for (const i of p.tech) out.push({ kind: 'tech', id: i.src ? i.src.id : i.id, label: i.text, type: 'Technology', assigned: i.src ? has('tech', i.src.id) : T.some(t => t.category === 'tech' && lc(t.name).includes(lc(i.text))), key: `ob:tech:${i.src ? i.src.id : i.id}` });
    for (const i of p.standards.filter(x => x.src && x.src.kind === 'standard')) out.push({ kind: 'standard', id: i.src.id, label: noDot(i.text).split(':')[0], type: 'Working standard', assigned: has('standard', i.src.id), key: `ob:std:${i.src.id}` });
    return out;
  }
  function templateFromPlan(def, plan, name) {
    return normTemplate(def, { id: newId('htp'), name: name || `${plan.profile.title || 'Role'} onboarding`, at: nowIso(), engagement: plan.profile.engagement, tasks: plan.onboarding.tasks.map(t => Object.assign(clone(t), { id: newId('ht') })) });
  }
  function applyTemplate(def, plan, tpl) {
    const names = new Set(plan.onboarding.tasks.map(t => `${t.category}:${lc(t.name)}`));
    let n = 0;
    for (const t of tpl.tasks) { if (names.has(`${t.category}:${lc(t.name)}`) || plan.onboarding.tasks.length >= def.limits.tasks) continue; plan.onboarding.tasks.push(normTask(def, Object.assign(clone(t), { id: newId('ht'), role: plan.profile.title }))); n++; }
    plan.onboarding.seeded = true; return n;
  }

  // ------------------------------------------------------------ Stage 5 · integration
  function phasesFor(def, preset) {
    const P = byId(def.phase_presets, preset) || def.phase_presets[0];
    return P.phases.map(([key, name, days]) => { const d = byId(def.phases, key) || {}; return normPhase(def, { id: newId('hf'), key, name, days, focus: d.focus || [], objectives: arr(d.focus).map(f => `- ${f}`).join('\n'), independence: d.independence || 'supported' }); });
  }
  function seedIntegration(def, plan) {
    if (plan.integration.seeded) return plan;
    if (!plan.integration.phases.length) {
      const preset = ['contractor', 'agency'].includes(plan.profile.engagement) ? 'project' : 'standard';
      plan.integration.phases = phasesFor(def, preset).map(ph => Object.assign(ph, { owner: plan.profile.reports_to || '', checkins: ph.key === 'learn' ? 'Short daily check-in for the first week, then weekly' : ph.key === 'contribute' ? 'Weekly one-to-one' : 'Every two weeks, and by exception' }));
    }
    plan.integration.seeded = true; return plan;
  }
  function milestoneSuggestions(def, plan, related) {
    const p = plan.profile; const out = [];
    const phase = key => plan.integration.phases.find(x => x.key === key) || null;
    const L = phase('learn'), C = phase('contribute'), O = phase('own') || plan.integration.phases[plan.integration.phases.length - 1];
    const add = (ph, kind, id, text) => { if (ph) out.push({ key: `ms:${ph.id}:${kind}:${id}`, phase_id: ph.id, kind, id, text }); };
    for (const t of plan.onboarding.tasks.filter(t => t.category === 'process' && t.src)) add(L, 'task', t.id, `Completes: ${noDot(t.name)}`);
    for (const i of p.tech.slice(0, 4)) add(L, 'tech', i.id, `Working confidently in ${i.text}`);
    if (p.reports_to) add(L, 'manager', 'boss', `Has agreed working norms with the ${p.reports_to}`);
    for (const i of p.responsibilities.slice(0, 5)) add(C || O, 'resp', i.id, `${noDot(i.text)}, with review`);
    for (const i of p.outcomes) add(O, 'outcome', i.id, `Delivers: ${lcFirst(noDot(i.text))}`);
    for (const i of p.authority) add(O, 'decision', i.id, `Makes this call within their authority: ${noDot(i.text).replace(/^[^:]+:\s*/, '')}`);
    const have = new Set(plan.integration.phases.flatMap(ph => ph.milestones.filter(m => m.src).map(m => `${ph.id}:${m.src.kind}:${m.src.id}`)));
    return out.filter(s => !have.has(`${s.phase_id}:${s.kind}:${s.id}`) && !plan.dismissed.includes(s.key));
  }
  function addMilestone(def, plan, related, key) {
    const s = milestoneSuggestions(def, plan, related).find(x => x.key === key); if (!s) return null;
    const ph = plan.integration.phases.find(x => x.id === s.phase_id); if (!ph || ph.milestones.length >= def.limits.milestones) return null;
    const m = { id: newId('hm'), text: s.text, src: { kind: s.kind, id: s.id, base: s.text } }; ph.milestones.push(m); return m;
  }

  // ------------------------------------------------------------ Infrastructure readiness
  function readiness(def, plan, related) {
    const p = plan.profile; const T = plan.onboarding.tasks; const checks = [];
    const connected = !!profileOf(related);
    const add = (id, label, status, text, link) => checks.push(Object.assign({ id, label, status, text }, link || {}));
    const tool = d => ({ day: d, tool: def.tools[String(d)] });
    add('outcomes', 'Role outcomes', p.outcomes.length ? 'ready' : 'missing', p.outcomes.length ? `${plural(p.outcomes.length, 'outcome')} defined.` : 'This role has no expected outcomes yet, so it’s hard to know when the person is succeeding.', p.outcomes.length ? null : Object.assign({ stage: 'define' }, connected ? tool(4) : {}));
    add('authority', 'Decision authority', p.authority.length ? 'ready' : 'missing', p.authority.length ? `${plural(p.authority.length, 'decision')} this role can make.` : 'This role has no decision authority defined, so every call will come back to you.', p.authority.length ? null : Object.assign({ stage: 'define' }, connected ? tool(5) : {}));
    const procs = processes(related);
    const linked = p.responsibilities.filter(i => i.src && i.src.kind === 'process').map(i => procs.find(x => x.id === i.src.id)).filter(Boolean);
    for (const pr of linked) {
      const s = sopFor(related, pr);
      add(`sop:${pr.id}`, `${pr.name} SOP`, s ? 'ready' : 'attention', s ? `${pr.name} is documented${s.code ? ` (${s.code})` : ''}.` : `You’ve identified ${lcFirst(pr.name)} as a responsibility for this role, but there is no documented ${lcFirst(pr.name)} SOP.`, s ? null : tool(11));
    }
    const loose = p.responsibilities.filter(i => !(i.src && i.src.kind === 'process') && !procs.some(x => lc(i.text).includes(lc(x.name))));
    if (!p.responsibilities.length) add('process', 'Documented processes', 'missing', 'No responsibilities are listed yet, so there’s nothing to hand over.', { stage: 'define' });
    else if (loose.length && connected) add('process', 'Documented processes', 'attention', `${plural(loose.length, 'responsibility', 'responsibilities')} ${loose.length === 1 ? 'isn’t' : 'aren’t'} connected to a mapped process yet: ${listJoin(loose.slice(0, 3).map(i => `“${noDot(i.text)}”`))}${loose.length > 3 ? ' and more' : ''}.`, tool(10));
    else add('process', 'Documented processes', 'ready', 'Every responsibility connects to a process you’ve mapped.');
    const techTasks = T.filter(t => t.category === 'tech');
    if (!p.tech.length) add('tech', 'Technology access procedure', 'attention', 'No technology or resources are listed for this role yet.', Object.assign({ stage: 'define' }, connected ? tool(9) : {}));
    else if (!techTasks.length) add('tech', 'Technology access procedure', 'missing', `This role needs ${listJoin(p.tech.slice(0, 4).map(i => i.text))}, but there’s no technology access procedure in onboarding yet.`, { stage: 'equip' });
    else {
      const unknown = connected ? p.tech.filter(i => !i.src) : [];
      add('tech', 'Technology access procedure', unknown.length ? 'attention' : 'ready', unknown.length ? `${listJoin(unknown.map(i => i.text))} ${unknown.length === 1 ? 'isn’t' : 'aren’t'} in your Tech Model Canvas yet, so ownership and access aren’t recorded.` : `${plural(techTasks.length, 'access task')} in onboarding.`, unknown.length ? tool(9) : null);
    }
    const unowned = T.filter(t => !t.owner);
    if (!T.length) add('owners', 'Onboarding task owners', 'missing', 'There’s no onboarding checklist yet.', { stage: 'equip' });
    else add('owners', 'Onboarding task owners', unowned.length ? 'attention' : 'ready', unowned.length ? `${plural(unowned.length, 'onboarding task')} ${unowned.length === 1 ? 'has' : 'have'} no owner, so ${unowned.length === 1 ? 'it' : 'they'} may not happen.` : 'Every onboarding task has an owner.', unowned.length ? { stage: 'equip' } : null);
    const hasStd = p.standards.length || standards(related).length;
    add('standards', 'Working standards', hasStd ? 'ready' : 'attention', hasStd ? 'Standards are in place to show what good work looks like.' : 'There are no written working standards to show this person what good looks like.', hasStd ? null : (connected ? tool(6) : { stage: 'define' }));
    const ph = plan.integration.phases;
    if (!ph.length) add('checkins', 'Integration check-ins', 'missing', 'There’s no integration plan yet.', { stage: 'integrate' });
    else { const no = ph.filter(x => !x.checkins); add('checkins', 'Integration check-ins', no.length ? 'attention' : 'ready', no.length ? `${listJoin(no.map(x => x.name))} ${no.length === 1 ? 'has' : 'have'} no check-ins planned.` : 'Every phase has check-ins planned.', no.length ? { stage: 'integrate' } : null); }
    if (!p.reports_to) add('reporting', 'Reporting relationship', 'attention', 'It isn’t clear who this role reports to.', { stage: 'define' });
    const counts = { ready: checks.filter(c => c.status === 'ready').length, attention: checks.filter(c => c.status === 'attention').length, missing: checks.filter(c => c.status === 'missing').length };
    return { checks, counts, total: checks.length, label: counts.missing || counts.attention ? `${plural(counts.attention + counts.missing, 'gap')} to close` : 'Ready', gaps: checks.filter(c => c.status !== 'ready') };
  }

  // ------------------------------------------------------------ status and progress
  function stageStatus(def, plan) {
    const p = plan.profile; const c = plan.capacity;
    const S = (checks) => { const done = checks.filter(([ok]) => ok).length; return { complete: done === checks.length, pct: Math.round((done / checks.length) * 100), missing: checks.filter(([ok]) => !ok).map(([, m]) => m) }; };
    const out = {
      identify: S([[!!c.work, 'Describe the work that needs to be completed.'], [c.drivers.length > 0, 'Choose what’s driving the need.'], [!!c.decision, 'Choose your capacity decision.']]),
      define: S([[!!p.title, 'Give the role a title.'], [!!p.purpose, 'Write the role’s primary purpose.'], [p.responsibilities.length > 0, 'Add at least one key responsibility.'], [p.outcomes.length > 0, 'Add at least one expected outcome.'], [!!p.engagement, 'Choose the engagement type (Still determining is fine).']]),
      select: S([[plan.pipeline.stages.length > 0, 'Add at least one stage to your hiring pipeline.'], [plan.rubric.criteria.length > 0, 'Add at least one evaluation criterion.']]),
      equip: S([[plan.onboarding.tasks.length >= 3, 'Add at least three onboarding tasks.']]),
      integrate: S([[plan.integration.phases.length > 0, 'Add at least one integration phase.'], [plan.integration.phases.length > 0 && plan.integration.phases.every(x => x.objectives || x.milestones.length), 'Give every phase learning objectives or milestones.']]),
    };
    for (const s of STAGES) out[s].skipped = plan.skipped.includes(s);
    return out;
  }
  function planProgress(def, plan, related) {
    const s = stageStatus(def, plan);
    const avg = ids => { const live = ids.filter(i => !s[i].skipped); return live.length ? Math.round(live.reduce((n, i) => n + s[i].pct, 0) / live.length) : null; };
    const r = readiness(def, plan, related);
    return { hiring: avg(['identify', 'define', 'select']), onboarding: avg(['equip']), integration: avg(['integrate']), readiness: r.label, gaps: r.gaps.length, stages: s };
  }
  function validatePlan(def, plan) {
    const missing = [];
    if (!plan.profile.title) missing.push({ id: 'title', label: 'Give the role a title.', stage: 'define' });
    const s = stageStatus(def, plan);
    for (const id of STAGES) if (!s[id].skipped) for (const m of s[id].missing) if (!(id === 'define' && /title/.test(m))) missing.push({ id, label: m, stage: id });
    return { complete: missing.length === 0, missing };
  }
  function validateSubmit(def, answers) {
    const a = normalize(def, answers);
    const plan = planOf(a, a.saving) || planOf(a, a.day13) || activePlan(a);
    if (!plan) return { complete: false, missing: [{ id: 'plan', label: 'Start a plan for one role.', stage: 'identify' }] };
    return validatePlan(def, plan);
  }

  // ------------------------------------------------------------ the playbook
  const label = (list, id) => (byId(list, id) || { label: '' }).label;
  function docData(def, plan, related) {
    const p = plan.profile; const c = plan.capacity; const sk = new Set(plan.skipped);
    const r = readiness(def, plan, related);
    const has = id => { const s = byId(def.playbook.sections, id); return !s.stage || !sk.has(s.stage); };
    const jd = plan.jd || jdLocal(def, plan, related);
    const d = {
      title: def.output_title, role: p.title || 'Untitled role', business: businessName(related) || 'Your business', updated_at: plan.published ? plan.published.at : null, generated_at: nowIso(),
      sections: def.playbook.sections.filter(s => has(s.id)).map(s => s.id),
      capacity: { drivers: c.drivers.map(x => (x === 'other' && c.other ? c.other : label(def.drivers, x))), work: c.work, who: c.who, impact: c.impact, improve: c.improve, decision: label(def.decisions, c.decision), notes: c.notes },
      profile: { title: p.title, function: p.function ? p.function.name : '', purpose: p.purpose, problem: p.problem, reports_to: p.reports_to, direct_reports: p.direct_reports,
        engagement: label(def.engagements, p.engagement), arrangement: label(def.arrangements, p.arrangement), commitment: label(def.commitments, p.commitment), location: p.location,
        lists: LIST_FIELDS.map(f => ({ id: f, label: def.profile_fields[f] || 'Standards and values', items: p[f].map(i => i.text) })).filter(x => x.items.length) },
      jd: def.jd_sections.map(s => ({ id: s.id, label: s.label, text: jd.sections[s.id] || '' })).filter(s => s.text),
      pipeline: plan.pipeline.stages.map((s, i) => ({ n: i + 1, name: s.name, kind: label(def.pipeline_kinds, s.kind), owner: s.owner, instructions: s.instructions, requirements: s.requirements, question: (byId(def.pipeline_kinds, s.kind) || {}).question || '', picks: s.picks, answer: s.answer })),
      rubric: { scale: plan.rubric.scale, criteria: plan.rubric.criteria.map(x => ({ name: x.name, description: x.description, questions: plan.rubric.questions.filter(q => q.criterion === x.id && q.text).map(q => q.text) })), general: plan.rubric.questions.filter(q => !q.criterion && q.text).map(q => q.text) },
      onboarding: def.categories.map(cat => ({ id: cat.id, label: cat.label, tasks: plan.onboarding.tasks.filter(t => t.category === cat.id).map(t => ({ name: t.name, description: t.description, owner: t.owner, timing: t.timing === 'custom' ? t.custom || 'Custom' : label(def.timings, t.timing), due: t.due, status: label(def.statuses, t.status), link: t.link, notes: t.notes, required: t.required })) })).filter(x => x.tasks.length),
      integration: plan.integration.phases.map(ph => ({ name: ph.name, days: ph.days, objectives: ph.objectives, deliverables: ph.deliverables, success: ph.success, resources: ph.resources, checkins: ph.checkins, owner: ph.owner, independence: label(def.independence, ph.independence), milestones: ph.milestones.map(m => m.text) })),
      readiness: r.checks.map(x => ({ label: x.label, status: x.status, status_label: label(def.readiness_statuses, x.status), text: x.text })),
      gaps: r.gaps.map(x => ({ label: x.label, text: x.text, status_label: label(def.readiness_statuses, x.status), tool: x.tool || null, day: x.day || null })),
      engagement_note: def.engagement_note,
    };
    return d;
  }
  function docText(def, plan, related) {
    const d = docData(def, plan, related); const L = [];
    const S = def.playbook.sections; let n = 0;
    const H = id => { n++; L.push('', `${n}. ${byId(S, id).label}`.toUpperCase()); };
    const kv = (k, v) => { if (v) L.push(`${k}: ${v}`); };
    L.push(d.business, `${d.title}: ${d.role}`, `Last updated ${(d.updated_at || d.generated_at).slice(0, 10)}`);
    for (const id of d.sections) {
      H(id);
      if (id === 'capacity') { kv('Drivers', d.capacity.drivers.join(', ')); kv('Work to be completed', d.capacity.work); kv('Who does it today', d.capacity.who); kv('Impact of the gap', d.capacity.impact); kv('What would improve', d.capacity.improve); kv('Capacity decision', d.capacity.decision); kv('Notes', d.capacity.notes); }
      if (id === 'profile') { const P = d.profile; kv('Title', P.title); kv('Function', P.function); kv('Purpose', P.purpose); kv('Problem solved', P.problem); kv('Reports to', P.reports_to); kv('Direct reports', P.direct_reports); kv('Engagement', P.engagement); kv('Working arrangement', [P.arrangement, P.commitment, P.location].filter(Boolean).join(' · ')); for (const x of P.lists) { L.push(`${x.label}:`); for (const i of x.items) L.push(`  - ${i}`); } }
      if (id === 'jd') for (const s of d.jd) { L.push(`${s.label}:`); for (const l of s.text.split('\n')) L.push(`  ${l}`); }
      if (id === 'pipeline') for (const s of d.pipeline) { L.push(`Stage ${s.n}: ${s.name}${s.owner ? ` (owner: ${s.owner})` : ''}`); if (s.instructions) L.push(`  ${s.instructions}`); if (s.picks.length) L.push(`  ${s.picks.join(', ')}`); if (s.answer) for (const l of s.answer.split('\n')) L.push(`  ${l}`); if (s.requirements) L.push(`  Complete when: ${s.requirements}`); }
      if (id === 'rubric') { L.push(`Scale: ${d.rubric.scale.map(s => `${s.n} ${s.label}`).join(' · ')}`); for (const c of d.rubric.criteria) { L.push(`${c.name}${c.description ? `: ${c.description}` : ''}`); for (const q of c.questions) L.push(`  - ${q}`); } for (const q of d.rubric.general) L.push(`  - ${q}`); }
      if (id === 'onboarding') for (const cat of d.onboarding) { L.push(`${cat.label}:`); for (const t of cat.tasks) L.push(`  - ${t.name} (${t.timing}${t.owner ? `, ${t.owner}` : ''}${t.required ? '' : ', optional'})${t.description ? `: ${t.description}` : ''}`); }
      if (id === 'integration') for (const ph of d.integration) { L.push(`${ph.name}${ph.days ? ` (first ${ph.days} days)` : ''} · ${ph.independence}`); for (const [k, v] of [['Objectives', ph.objectives], ['Deliverables', ph.deliverables], ['Success criteria', ph.success], ['Resources', ph.resources], ['Check-ins', ph.checkins], ['Responsible', ph.owner]]) if (v) L.push(`  ${k}: ${v.replace(/\n/g, '; ')}`); for (const m of ph.milestones) L.push(`  - ${m}`); }
      if (id === 'readiness') for (const x of d.readiness) L.push(`- ${x.label}: ${x.status_label}. ${x.text}`);
      if (id === 'gaps') { if (!d.gaps.length) L.push('None. This role is ready.'); for (const x of d.gaps) L.push(`- ${x.text}${x.tool ? ` (${x.tool})` : ''}`); }
    }
    return L.join('\n');
  }
  function publishable(def, plan) { const p = clone(plan); delete p.published; delete p.versions; return normPlanCore(def, p); }
  function saveVersion(def, answers, planId, note) {
    const a = normalize(def, answers);
    const plan = planOf(a, planId); if (!plan) return a;
    const at = nowIso();
    plan.updated_at = at;
    plan.published = { at, plan: publishable(def, plan) };
    plan.versions.push({ at, note: str(note, 200) }); plan.versions = plan.versions.slice(-def.limits.versions);
    a.saving = plan.id;
    return a;
  }
  function duplicatePlan(def, answers, planId) {
    const a = normalize(def, answers); const p = planOf(a, planId); if (!p || a.plans.length >= def.limits.plans) return a;
    const c = clone(p); delete c.published; c.versions = [];
    c.id = newId('hp'); c.created_at = c.updated_at = nowIso(); c.archived = false;
    c.profile.title = `${p.profile.title || 'Role'} (copy)`.slice(0, 100);
    for (const f of LIST_FIELDS) for (const i of c.profile[f]) i.id = newId('hi');
    const cmap = {}; for (const x of c.rubric.criteria) { const n = newId('hc'); cmap[x.id] = n; x.id = n; }
    for (const q of c.rubric.questions) { q.id = newId('hq'); q.criterion = cmap[q.criterion] || null; }
    for (const s of c.pipeline.stages) s.id = newId('hs');
    for (const t of c.onboarding.tasks) { t.id = newId('ht'); t.status = 'not_started'; t.due = ''; }
    for (const ph of c.integration.phases) { ph.id = newId('hf'); for (const m of ph.milestones) m.id = newId('hm'); }
    c.dismissed = []; c.acks = [];
    const i = a.plans.findIndex(x => x.id === p.id); a.plans.splice(i + 1, 0, normPlan(def, c));
    return a;
  }

  // ------------------------------------------------------------ AI
  const OUTSIDE = /\b(research|studies|study|surveys?)\s+(shows?|suggests?|finds?|found|indicates?)\b|\baccording to\b|\bstatistic(s|ally)?\b|\bon average\b|\bindustry (average|benchmark|standard)s?\b|\bbenchmarks?\b|\b(most|many|\d+% of) (businesses|companies|owners|teams|employers)\b/i;
  const MONEY = /\$|£|€|\b(dollars?|salary|salaries|wage|wages|compensation|pay range|hourly rate|per hour|stipend|commission|equity|stock options?|bonus(es)?|budget|labor costs?|payroll)\b/i;
  const BENEFITS = /\b(benefits?|health (insurance|plan)|dental|vision|401\s?\(?k\)?|retirement plan|pension|pto|paid time off|vacation days|holidays? (off|paid)|perks?)\b/i;
  const SAVE = /\bsav(e|es|ing|ings)\b.*\b(\d|hours?|minutes?|money|dollars?)\b/i;
  const LEGAL = /\b(is|are|should be|must be|qualif(y|ies) as|classif(y|ied) as)\s+(an?\s+)?(exempt|non-exempt|w-?2|1099|independent contractor|employee)\b/i;
  const bad = s => OUTSIDE.test(s) || MONEY.test(s) || BENEFITS.test(s) || SAVE.test(s) || LEGAL.test(s);
  const cleanText = (t, n) => { const s = scrub(txt(t, n || 600)); return s && !bad(s) ? s : ''; };
  // Longer generated text: drop only the sentences or lines that break the rules.
  const cleanLong = (t, n) => scrub(txt(t, n || 3000)).split('\n').map(line => line.split(/(?<=[.!?])\s+/).filter(x => !bad(x) && !PERSONAL.test(x)).join(' ')).filter((l, i, xs) => l.trim() || (i > 0 && xs[i - 1].trim())).join('\n').trim();
  const RULES = `Rules:
- Use only what the member wrote and the Business Profile context given. Never invent people, tools, policies, qualifications, amounts, deadlines or facts about the business. Where something is missing, write a bracketed placeholder like [Add …] or say it is missing.
- Never mention compensation, pay, benefits, perks or budgets. Never decide or imply a legal worker classification.
- Never cite research, statistics, benchmarks or other businesses. Never estimate money or time saved.
- Keep everything job-related. Nothing about age, family, health, religion, national origin, gender or any other personal characteristic.
- Adapt to the size of the business: a solo owner preparing a first hire needs a lighter process than a growing team.
- Plain, warm, professional English. Address the owner as “you”.`;
  const ACTIONS = ['capacity', 'jd', 'questions', 'milestones'];
  function assistValid(answers, ask) {
    const a = obj(answers); if (!ACTIONS.includes(ask.action)) return false;
    const p = arr(a.plans).find(x => x && x.id === ask.target_id); if (!p) return false;
    if (ask.action === 'capacity') return !!str(obj(p.capacity).work, 10);
    if (ask.action === 'jd') return !!str(obj(p.profile).title, 10);
    if (ask.action === 'questions') return arr(obj(p.rubric).criteria).length > 0;
    if (ask.action === 'milestones') return arr(obj(p.integration).phases).length > 0;
    return false;
  }
  function context(def, plan, related) {
    const p = plan.profile;
    return { business: businessName(related), role: { title: p.title, function: p.function ? p.function.name : null, purpose: p.purpose, problem: p.problem, reports_to: p.reports_to, direct_reports: p.direct_reports,
      engagement: label(def.engagements, p.engagement) || null, arrangement: label(def.arrangements, p.arrangement) || null, commitment: label(def.commitments, p.commitment) || null,
      ...Object.fromEntries(LIST_FIELDS.map(f => [f, p[f].map(i => i.text)])) },
    capacity: { drivers: plan.capacity.drivers.map(x => label(def.drivers, x)), work: plan.capacity.work, who: plan.capacity.who, impact: plan.capacity.impact, improve: plan.capacity.improve },
    values: ((leadership(related) || { values: [] }).values).map(v => v.name), technology: techs(related).map(t => t.name).slice(0, 20) };
  }
  function assistPrompt(def, answers, ask, related) {
    const a = normalize(def, answers); const plan = planOf(a, ask.target_id); if (!plan) return null;
    const ctx = context(def, plan, related);
    const system = `You help a small-business owner build a repeatable system for identifying staffing needs, bringing the right people into the business, and equipping them to succeed without the owner’s constant involvement.\n${RULES}`;
    if (ask.action === 'capacity') {
      const local = capacityRecs(def, plan, related);
      return { system, prompt: `Help the owner decide how to close this capacity gap. Compare these options: ${def.decisions.map(d => `${d.id} (${d.label}: ${d.text})`).join('; ')}.\nRefer to what they wrote and their Business Profile. Recommend one or two, and say why in their terms. The owner decides.\nContext (JSON): ${JSON.stringify(ctx)}\nBuilt-in comparison (JSON): ${JSON.stringify(local.items)}\n\nReturn {"summary": "two sentences", "items":[{"id","why","recommended"}]} with all six options, most suitable first. "why" is one or two sentences.`,
        schema: { type: 'object', additionalProperties: false, required: ['summary', 'items'], properties: { summary: { type: 'string' }, items: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['id', 'why', 'recommended'], properties: { id: { type: 'string' }, why: { type: 'string' }, recommended: { type: 'boolean' } } } } } } };
    }
    if (ask.action === 'jd') {
      return { system, prompt: `Write a job description for this role from the Role Success Profile. Sections: ${def.jd_sections.map(s => `${s.id} (${s.label})`).join(', ')}.\nUse bullet lines ("- ") for responsibilities, outcomes and qualifications. For about_business, use only the business name and values given; otherwise leave a bracketed placeholder. For apply, always write a bracketed placeholder unless the owner gave instructions. Never add qualifications, compensation, benefits or policies the owner didn’t write.\nContext (JSON): ${JSON.stringify(ctx)}\n\nReturn {"sections": {${def.jd_sections.map(s => `"${s.id}"`).join(', ')}}} with plain-text values.`,
        schema: { type: 'object', additionalProperties: false, required: ['sections'], properties: { sections: { type: 'object', additionalProperties: false, required: def.jd_sections.map(s => s.id), properties: Object.fromEntries(def.jd_sections.map(s => [s.id, { type: 'string' }])) } } }, max_tokens: 3000 };
    }
    if (ask.action === 'questions') {
      const C = plan.rubric.criteria.map(c => ({ id: c.id, name: c.name, description: c.description }));
      return { system, prompt: `Suggest structured interview questions for these evaluation criteria: two per criterion, behavior-based ("Tell me about a time…") or situational ("How would you…"), each tied to the work of this role. Every question must be job-related and non-discriminatory.\nCriteria (JSON): ${JSON.stringify(C)}\nContext (JSON): ${JSON.stringify(ctx)}\n\nReturn {"questions":[{"criterion","text"}]} where criterion is an id from the list.`,
        schema: { type: 'object', additionalProperties: false, required: ['questions'], properties: { questions: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['criterion', 'text'], properties: { criterion: { type: 'string' }, text: { type: 'string' } } } } } } };
    }
    if (ask.action === 'milestones') {
      const P = plan.integration.phases.map(ph => ({ id: ph.id, name: ph.name, days: ph.days, independence: ph.independence, milestones: ph.milestones.map(m => m.text) }));
      return { system, prompt: `Suggest integration milestones for each phase of this role’s plan, so the person moves from learning to contributing to owning their results. Base them on the role’s responsibilities, outcomes, decision authority and technology. At most four per phase, each one observable ("Runs … without review").\nPhases (JSON): ${JSON.stringify(P)}\nContext (JSON): ${JSON.stringify(ctx)}\n\nReturn {"milestones":[{"phase","text"}]} where phase is an id from the list.`,
        schema: { type: 'object', additionalProperties: false, required: ['milestones'], properties: { milestones: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['phase', 'text'], properties: { phase: { type: 'string' }, text: { type: 'string' } } } } } } };
    }
    return null;
  }
  function cleanAssist(def, answers, ask, reply, related) {
    const a = normalize(def, answers); const plan = planOf(a, ask.target_id); const r = obj(reply);
    if (!plan) return { suggestions: [], source: 'ai' };
    if (ask.action === 'capacity') {
      const seen = new Set();
      const items = arr(r.items).map(x => { const o = obj(x); if (!def.decisions.some(d => d.id === o.id) || seen.has(o.id)) return null; seen.add(o.id); const why = cleanText(o.why); return why ? { id: o.id, why, recommended: o.recommended === true } : null; }).filter(Boolean);
      if (items.length < 3) return { suggestions: [], source: 'ai' };
      const local = capacityRecs(def, plan, related);
      for (const l of local.items) if (!items.some(i => i.id === l.id)) items.push(Object.assign({}, l, { recommended: false }));
      return { suggestions: [{ kind: 'capacity', recs: { at: nowIso(), source: 'ai', summary: cleanText(r.summary, 800) || local.summary, items } }], source: 'ai' };
    }
    if (ask.action === 'jd') {
      const S = obj(r.sections);
      const sections = Object.fromEntries(def.jd_sections.map(s => [s.id, cleanLong(S[s.id], 3000)]));
      if (!sections.about_role && !sections.responsibilities) return { suggestions: [], source: 'ai' };
      if (!/\[/.test(sections.apply || '')) sections.apply = jdLocal(def, plan, related).sections.apply;
      return { suggestions: [{ kind: 'jd', jd: { at: nowIso(), source: 'ai', sig: jdSig(plan), sections } }], source: 'ai' };
    }
    if (ask.action === 'questions') {
      const ids = new Set(plan.rubric.criteria.map(c => c.id));
      const qs = arr(r.questions).map(x => { const o = obj(x); const t = cleanText(o.text, 400); return t && !flagQuestion(t) && ids.has(o.criterion) ? { criterion: o.criterion, text: t } : null; }).filter(Boolean).slice(0, 20);
      return { suggestions: qs.length ? [{ kind: 'questions', questions: qs }] : [], source: 'ai' };
    }
    if (ask.action === 'milestones') {
      const ids = new Set(plan.integration.phases.map(p => p.id));
      const ms = arr(r.milestones).map(x => { const o = obj(x); const t = cleanText(o.text, 300); return t && ids.has(o.phase) ? { phase: o.phase, text: t } : null; }).filter(Boolean).slice(0, 16);
      return { suggestions: ms.length ? [{ kind: 'milestones', milestones: ms }] : [], source: 'ai' };
    }
    return { suggestions: [], source: 'ai' };
  }
  function assistLocal(def, answers, ask, related) {
    const a = normalize(def, answers); const plan = planOf(a, ask.target_id);
    if (!plan) return { suggestions: [], source: 'local' };
    if (ask.action === 'capacity') return { suggestions: [{ kind: 'capacity', recs: capacityRecs(def, plan, related) }], source: 'local' };
    if (ask.action === 'jd') return { suggestions: [{ kind: 'jd', jd: jdLocal(def, plan, related) }], source: 'local' };
    if (ask.action === 'questions') {
      const have = new Set(plan.rubric.questions.map(q => lc(q.text)));
      const qs = plan.rubric.criteria.flatMap(c => [0, 1].map(v => ({ criterion: c.id, text: questionFor(c, v) }))).filter(q => !have.has(lc(q.text)));
      return { suggestions: qs.length ? [{ kind: 'questions', questions: qs }] : [], source: 'local' };
    }
    if (ask.action === 'milestones') { const ms = milestoneSuggestions(def, plan, related).map(s => ({ phase: s.phase_id, text: s.text, key: s.key })); return { suggestions: ms.length ? [{ kind: 'milestones', milestones: ms }] : [], source: 'local' }; }
    return { suggestions: [], source: 'local' };
  }

  // ------------------------------------------------------------ status, results, Business Profile
  function hasAnyAnswer(answers) {
    return arr(obj(answers).plans).some(p => { const o = obj(p); return !!(str(obj(o.profile).title) || str(obj(o.capacity).work) || arr(obj(o.onboarding).tasks).length); });
  }
  function deriveStatus(answers, submittedAt) { return submittedAt ? 'completed' : hasAnyAnswer(answers) ? 'in_progress' : 'not_started'; }
  function progress(def, answers) {
    const a = normalize(def, answers); const plan = planOf(a, a.day13) || activePlan(a);
    if (!plan) return { answered: 0, total: STAGES.length, label: 'Not started' };
    const s = stageStatus(def, plan); const live = STAGES.filter(id => !s[id].skipped); const done = live.filter(id => s[id].complete).length;
    const roles = a.plans.filter(p => !p.archived).length;
    return { answered: done, total: live.length, label: done ? `${done} of ${live.length} stages${roles > 1 ? ` · ${plural(roles, 'role')}` : ''}` : 'Not started' };
  }
  function computeResults(def, answers) {
    const a = normalize(def, answers);
    const live = a.plans.filter(p => !p.archived);
    return { schema_version: SCHEMA_VERSION, roles: live.length, saved: live.filter(p => p.published).length, label: def.output_title };
  }
  function resultLabel(results) { return results && results.label ? results.label : null; }
  // For the Business Profile, the Day 14 Systems Plan and Week Three. Only playbooks the member saved are shared, each from
  // its saved snapshot; autosaved edits stay in the tool until they save again.
  function profileSection(def, answers, related) {
    const cur = normalize(def, answers);
    const saved = cur.plans.filter(p => !p.archived && p.published);
    const priv = { saved: saved.length > 0, drafts: cur.plans.filter(p => !p.archived && !p.published).map(p => ({ id: p.id, title: p.profile.title || null, progress: planProgress(def, p, related).stages })) };
    if (!saved.length) return { shareable: null, private: priv };
    const plans = saved.map(live => {
      const plan = Object.assign(normPlan(def, Object.assign({}, live.published.plan, { id: live.id })), { published: live.published, versions: live.versions });
      const d = docData(def, plan, related); const r = readiness(def, plan, related); const pp = planProgress(def, plan, related); const p = plan.profile;
      return {
        id: plan.id, saved_at: live.published.at, versions: live.versions.map(v => v.at), intent: plan.intent || null, skipped: plan.skipped,
        role: { title: p.title, function: p.function, role_id: plan.role.role_id, member_id: plan.role.member_id, source: plan.role.source || null, engagement: p.engagement || null, arrangement: p.arrangement || null, commitment: p.commitment || null },
        capacity: { drivers: plan.capacity.drivers, work: plan.capacity.work || null, impact: plan.capacity.impact || null, decision: plan.capacity.decision || null },
        // Week Three: everything a scorecard will need, with stable IDs.
        scorecard_basis: { responsibilities: p.responsibilities.map(i => ({ id: i.id, text: i.text, src: i.src && { kind: i.src.kind, id: i.src.id } })), outcomes: p.outcomes.map(i => ({ id: i.id, text: i.text, src: i.src && { kind: i.src.kind, id: i.src.id } })),
          authority: p.authority.map(i => ({ id: i.id, text: i.text, decision_id: i.src && i.src.kind === 'decision' ? i.src.id : null })), reports_to: p.reports_to || null, direct_reports: p.direct_reports || null,
          success_criteria: plan.integration.phases.filter(ph => ph.success).map(ph => ({ phase_id: ph.id, phase: ph.name, text: ph.success })),
          milestones: plan.integration.phases.flatMap(ph => ph.milestones.map(m => ({ id: m.id, phase_id: ph.id, phase: ph.name, days: ph.days, text: m.text }))),
          cadence: plan.integration.phases.filter(ph => ph.checkins).map(ph => ({ phase_id: ph.id, phase: ph.name, checkins: ph.checkins, owner: ph.owner || null })),
          expectations: plan.onboarding.tasks.filter(t => t.category === 'performance').map(t => ({ id: t.id, text: t.name })) },
        // Day 14 and the Week Two Systems Plan.
        summary: { hiring_readiness: pp.hiring, onboarding_readiness: pp.onboarding, integration_readiness: pp.integration, readiness: r.counts, gaps: r.gaps.map(g => ({ id: g.id, label: g.label, text: g.text, status: g.status, day: g.day || null, tool: g.tool || null })),
          knowledge_transfer: knowledge(def, plan, related).map(k => ({ kind: k.kind, id: k.id, label: k.label, assigned: k.assigned })), tasks: plan.onboarding.tasks.length, phases: plan.integration.phases.map(ph => ({ id: ph.id, name: ph.name, days: ph.days })) },
        playbook: d,
      };
    });
    return {
      shareable: { updated_at: saved.map(p => p.published.at).sort().pop(), plans, templates: cur.templates.map(t => ({ id: t.id, name: t.name, tasks: t.tasks.length })),
        capacity_needs: plans.map(p => ({ plan_id: p.id, role: p.role.title, decision: p.capacity.decision, drivers: p.capacity.drivers })),
        planned_roles: plans.filter(p => p.role.source !== 'existing').map(p => ({ plan_id: p.id, title: p.role.title, engagement: p.role.engagement })),
        outstanding_gaps: plans.flatMap(p => p.summary.gaps.map(g => Object.assign({ plan_id: p.id, role: p.role.title }, g))) },
      private: Object.assign(priv, { capacity_recs: saved.map(p => ({ plan_id: p.id, recs: p.capacity.recs })) }),
    };
  }
  function checkDefinition(def) {
    const errs = [];
    if (def.stages.map(s => s.id).join() !== STAGES.join()) errs.push('stages');
    for (const k of def.default_pipeline) if (!byId(def.pipeline_kinds, k)) errs.push(`pipeline ${k}`);
    for (const i of def.intents) for (const s of i.skip) if (!STAGES.includes(s)) errs.push(`intent ${i.id} skip ${s}`);
    if (def.playbook.sections.length !== 9) errs.push('playbook sections');
    if (def.categories.length !== 6) errs.push('categories');
    for (const p of def.phase_presets) for (const [k] of p.phases) if (!byId(def.phases, k)) errs.push(`preset ${p.id} ${k}`);
    for (const e of def.engagements) if (!def.admin_by_engagement[e.id]) errs.push(`admin ${e.id}`);
    return errs;
  }

  return { TOOL_ID, SCHEMA_VERSION, STAGES, VIEWS, LIST_FIELDS, normalize, normPlan, normTask, normStage, normPhase, newPlan, planOf, activePlan, seed, setIntent,
    capacityMap, roleChoices, applyRole, sourceItems, suggestions, addSuggestion, sourceChanges, applyChange, capacityRecs,
    jdLocal, jdText, jdSig, pipelineStage, seedPipeline, movePipeline, criterionSuggestions, addCriterion, seedRubric, questionFor, flagQuestion,
    onboardingSuggestions, taskFrom, addTaskSuggestion, seedOnboarding, moveTask, duplicateTask, knowledge, templateFromPlan, applyTemplate,
    phasesFor, seedIntegration, milestoneSuggestions, addMilestone, readiness, stageStatus, planProgress, validatePlan,
    docData, docText, saveVersion, duplicatePlan, sensitive, scrub, functions, roles, businessName, decisions, techs, processes, sops, leadership, standards,
    assistValid, assistPrompt, cleanAssist, assistLocal, validateSubmit, hasAnyAnswer, deriveStatus, progress, computeResults, resultLabel, profileSection, checkDefinition, newId, plural, listJoin };
});
