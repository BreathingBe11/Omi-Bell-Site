/* Omi Toolkit · Team Operating System Builder engine (schema version 1).
   Pure functions, browser + server. Six steps (Team Structure · Communication Protocols · Management Rhythm · Accountability
   Framework · Escalation Matrix · AI Management System Review) produce a team-facing Team Operating System document.
   Connected mode reads the Business Profile (roles and function ownership, technology, decision rights, standards,
   leadership, processes, SOPs, Day 1 and Day 8 gaps) and never re-asks for it; nothing here writes back to another tool.
   Team members and roles keep stable IDs (tm_…) that the rest of the tool references, so a later Toolkit resource can reuse
   the rhythm (frequency, duration, participants) without this tool collecting compensation. Every suggestion (AI or the
   built-in library) is returned for the member to accept, edit or dismiss; nothing changes their system on its own. */
(function (root, factory) {
  const E = factory();
  if (typeof module === 'object' && module.exports) module.exports = E;
  else { root.OmiToolkit = root.OmiToolkit || {}; root.OmiToolkit.engines = root.OmiToolkit.engines || {}; root.OmiToolkit.engines[E.TOOL_ID] = E; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TOOL_ID = 'team-operating-system';
  const SCHEMA_VERSION = 1;
  const STEPS = ['team', 'comms', 'rhythm', 'accountability', 'escalation', 'review'];
  const VIEWS = ['intro', ...STEPS, 'document', 'done'];
  const MID = /^tm_[a-z0-9]{3,16}$/;
  const XID = /^[a-z]{1,3}_[a-z0-9]{3,16}$/;
  const RID = /^[a-z0-9_:-]{1,60}$/;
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
  const nowIso = () => new Date().toISOString();
  function hash(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(36); }
  function newId(p) { return `${p}_${Math.random().toString(36).slice(2, 10).padEnd(6, '0')}`; }
  const byId = (xs, id) => arr(xs).find(x => x.id === id) || null;

  // ------------------------------------------------------------ Business Profile context
  const profileOf = related => (related && related.profile && related.profile.shareable ? related.profile : null);
  function businessName(related) { const P = profileOf(related); return P && P.business ? (P.business.document_names && P.business.document_names.standards) || P.business.name || null : (related && related.business_name) || null; }
  function profileRoles(related) {
    const P = profileOf(related);
    return P ? arr(P.shareable.roles).filter(r => r && r.id && r.title && !r.archived) : [];
  }
  function profileFunctions(related) {
    const P = profileOf(related);
    return P && P.shareable.business_structure ? arr(P.shareable.business_structure.functions).filter(f => f && f.id && f.name && (!f.current || f.current.owner !== 'not_applicable')) : [];
  }
  const FALLBACK_FUNCTIONS = [['leadership', 'Leadership & Strategy'], ['sales', 'Sales'], ['marketing', 'Marketing'], ['delivery', 'Client or Product Delivery'], ['finance', 'Finance'],
    ['operations', 'Operations'], ['customer_experience', 'Customer Experience'], ['people', 'People & Human Resources'], ['technology', 'Technology'], ['administration', 'Administration']].map(([id, name]) => ({ id, name }));
  function functions(related) { const f = profileFunctions(related); return f.length ? f.map(x => ({ id: x.id, name: x.name, source: 'Business Function Map' })) : FALLBACK_FUNCTIONS.map(x => Object.assign({ source: 'default' }, x)); }
  function techs(related) {
    const P = profileOf(related);
    return P && P.shareable.technology ? arr(P.shareable.technology.technologies).filter(t => t && t.id && t.name).map(t => ({ id: t.id, name: t.name, cats: arr(t.categories).map(c => c.id || c) })) : [];
  }
  function decisions(related) {
    const P = profileOf(related);
    const D = P && P.shareable.decision_rights ? arr(P.shareable.decision_rights.decisions) : [];
    return D.filter(d => d && d.id && d.name).map(d => ({ id: d.id, name: d.name, role_id: d.role_id || null, level: d.level || null, approver: d.approver || null, state: d.state || 'current',
      escalate_when: d.escalate_when || null, escalate_to: d.escalate_to || null,
      standard: typeof d.standard === 'string' ? d.standard : d.standard && (d.standard.text || d.standard.sentence) || '' }));
  }
  function standards(related) {
    const P = profileOf(related);
    return P && P.shareable.working_standards ? arr(P.shareable.working_standards.standards).filter(s => s && s.name).map(s => ({ id: s.id, name: s.name, text: s.standard || s.text || '' })) : [];
  }
  function leadership(related) {
    const P = profileOf(related);
    const L = P && P.shareable.leadership;
    if (!L) return null;
    return { philosophy: L.philosophy || '', values: arr(L.values).map(v => (typeof v === 'string' ? v : v && v.name)).filter(Boolean), decision_principles: arr(L.decision_principles), comm_principles: arr(L.comm_principles) };
  }
  function processes(related) {
    const P = profileOf(related);
    const list = P && P.shareable.processes ? arr(P.shareable.processes.processes) : [];
    return list.filter(p => p && p.id && p.name).map(p => {
      const steps = p.sop && p.sop.current ? arr(p.sop.current.steps) : [];
      let handoffs = 0; for (let i = 1; i < steps.length; i++) if (steps[i].responsible && steps[i - 1].responsible && steps[i].responsible !== steps[i - 1].responsible) handoffs++;
      return { id: p.id, name: p.name, owner: p.owner || null, roles: arr(p.roles), handoffs, owner_steps: steps.filter(s => /^you\b|business owner/i.test(s.responsible || '')).length, steps: steps.length };
    });
  }
  function sops(related) {
    const P = profileOf(related);
    return P && P.shareable.sops ? arr(P.shareable.sops.sops).filter(s => s && s.title).map(s => ({ id: s.id, title: s.title, status: s.status, owner: s.owner || null, code: s.code || null })) : [];
  }
  // Day 1 gaps and Day 8 systems that touch people, routines, ownership and communication.
  const AUDIT_TEAM = ['checklist.role_map', 'checklist.current_role_descriptions', 'checklist.planned_role_descriptions', 'checklist.onboarding', 'checklist.review_cadence', 'checklist.written_sops', 'checklist.sop_access', 'clarity.ownership', 'clarity.priorities'];
  const SYSTEMS_TEAM = ['meetings', 'task_management', 'knowledge_sharing', 'internal_requests', 'performance_management', 'onboarding', 'training', 'contractor_management', 'scheduling'];
  function teamGaps(related) {
    const P = profileOf(related);
    if (!P) return { audit: [], systems: [] };
    const audit = P.private && P.private.operations_audit ? arr(P.private.operations_audit.gaps).filter(g => AUDIT_TEAM.includes(g.ref)).map(g => ({ ref: g.ref, label: g.label, severity: g.severity || null })) : [];
    const os = P.shareable.operational_systems;
    const systems = os ? arr(os.systems).filter(s => SYSTEMS_TEAM.includes(s.id) && (s.status === 'missing' || s.status === 'informal')).map(s => ({ id: s.id, name: s.name, status: s.status })) : [];
    return { audit, systems };
  }

  // ------------------------------------------------------------ normalize
  const ref = r => { const x = obj(r); return RID.test(x.id || '') && str(x.name, 160) ? { id: x.id, name: str(x.name, 160) } : null; };
  const ids = (xs, n) => uniq(arr(xs).filter(x => typeof x === 'string' && MID.test(x))).slice(0, n || 60);
  const opt = (v, list, d) => (list.some(o => o.id === v) ? v : d);
  function normMember(def, m) {
    const x = obj(m);
    return { id: x.id, name: str(x.name, 80), title: str(x.title, 120), type: opt(x.type, def.member_types, 'other'), function: ref(x.function), responsibilities: txt(x.responsibilities, 1200),
      reports_to: MID.test(x.reports_to || '') && x.reports_to !== x.id ? x.reports_to : null, contact: str(x.contact, 120),
      horizon: x.horizon === 'future' ? 'future' : 'current', status: x.status === 'planned' ? 'planned' : 'active', role_id: RID.test(x.role_id || '') ? x.role_id : null,
      src: x.src === 'Role Architect' || x.src === 'Business Function Map' ? x.src : null };
  }
  function normProtocol(def, p) {
    const x = obj(p);
    return { id: XID.test(x.id || '') ? x.id : newId('cp'), category: def.comm_categories.some(c => c.id === x.category) ? x.category : 'custom', name: str(x.name, 120),
      channel: ref(x.channel), response: opt(x.response, def.response_times, 'bd1'), response_other: str(x.response_other, 120), owner: MID.test(x.owner || '') ? x.owner : null,
      applies: ids(x.applies), notes: txt(x.notes, 800), ai: x.ai === true };
  }
  function normActivity(def, v) {
    const x = obj(v);
    return { id: XID.test(x.id || '') ? x.id : newId('ac'), lib: def.activities.some(a => a.id === x.lib) ? x.lib : null, name: str(x.name, 120),
      column: opt(x.column, def.columns, 'weekly'), purpose: txt(x.purpose, 600), timing: str(x.timing, 120), minutes: num(x.minutes, 600),
      owner: MID.test(x.owner || '') ? x.owner : null, required: ids(x.required), optional: ids(x.optional).filter(i => !ids(x.required).includes(i)),
      format: x.format === 'async' ? 'async' : 'sync', channel: ref(x.channel), prep: txt(x.prep, 600), outcome: txt(x.outcome, 600),
      agenda: arr(x.agenda).map(g => ({ id: XID.test(obj(g).id || '') ? g.id : newId('ag'), text: str(obj(g).text, 200) })).filter(g => g.text).slice(0, def.limits.agenda),
      record: str(x.record, 200), ai: x.ai === true };
  }
  function normRecs(def, xs) {
    return arr(xs).map(r => ({ id: str(obj(r).id, 60), kind: str(r.kind, 30), area: str(r.area, 30), title: str(r.title, 160), text: txt(r.text, 600), why: txt(r.why, 600),
      activity_ids: arr(r.activity_ids).filter(i => XID.test(i)).slice(0, 6), fix: ['async', 'combine', 'owner', 'purpose'].includes(r.fix) ? r.fix : null,
      state: ['open', 'accepted', 'dismissed'].includes(r.state) ? r.state : 'open', edit: txt(r.edit, 600) })).filter(r => r.id && r.text).slice(0, def.limits.recs);
  }
  function normLevel(def, l) {
    const x = obj(l);
    return { issues: txt(x.issues, 1200), examples: txt(x.examples, 1200), notify: ids(x.notify), channel: ref(x.channel), timeframe: opt(x.timeframe, def.response_times, ''),
      timeframe_other: str(x.timeframe_other, 120), info: txt(x.info, 800), decider: MID.test(x.decider || '') ? x.decider : null, followup: txt(x.followup, 800) };
  }
  function normalize(def, answers) {
    const a = obj(answers);
    const t = obj(a.team);
    const seen = new Set();
    const members = [];
    for (const m of arr(t.members)) { if (!MID.test(obj(m).id || '') || seen.has(m.id)) continue; seen.add(m.id); members.push(normMember(def, m)); if (members.length >= def.limits.members) break; }
    const known = new Set(members.map(m => m.id));
    const keep = i => (i && known.has(i) ? i : null);
    for (const m of members) { m.reports_to = keep(m.reports_to); }
    const c = obj(a.comms);
    const r = obj(a.rhythm);
    const acc = obj(a.accountability);
    const esc = obj(a.escalation);
    const rv = obj(a.review);
    const cm = obj(a.commitment);
    const keys = new Set(def.accountability.stages.flatMap(s => s.prompts.map(p => `${s.id}.${p.id}`)));
    const protocols = arr(c.protocols).slice(0, def.limits.protocols).map(p => normProtocol(def, p));
    for (const p of protocols) { p.owner = keep(p.owner); p.applies = p.applies.filter(i => known.has(i)); }
    const activities = arr(r.activities).slice(0, def.limits.activities).map(v => normActivity(def, v));
    for (const v of activities) { v.owner = keep(v.owner); v.required = v.required.filter(i => known.has(i)); v.optional = v.optional.filter(i => known.has(i)); }
    const levels = Object.fromEntries(def.escalation.levels.map(l => [l.id, normLevel(def, obj(esc.levels)[l.id])]));
    for (const l of Object.values(levels)) { l.notify = l.notify.filter(i => known.has(i)); l.decider = keep(l.decider); }
    const tpl = arr(esc.template).map(g => ({ id: XID.test(obj(g).id || '') || def.escalation.template.some(d => d.id === obj(g).id) ? g.id : newId('tp'), text: str(obj(g).text, 200) })).filter(g => g.text).slice(0, 12);
    return {
      view: VIEWS.includes(a.view) ? a.view : 'intro',
      done: Object.fromEntries(Object.entries(obj(a.done)).filter(([k, v]) => STEPS.includes(k) && ISO.test(v || ''))),
      seeded: a.seeded === true,
      team: { composition: uniq(arr(t.composition).filter(x => def.composition.some(o => o.id === x))), other: str(t.other, 120), members },
      channels: arr(a.channels).filter(x => XID.test(obj(x).id || '') && str(x.name, 80)).map(x => ({ id: x.id, name: str(x.name, 80) })).slice(0, def.limits.channels),
      comms: { protocols, boundaries: Object.fromEntries(def.boundaries.map(b => [b.id, txt(obj(c.boundaries)[b.id], 600)])) },
      rhythm: { activities, check: r.check && ISO.test(obj(r.check).at || '') ? { at: r.check.at, sig: str(r.check.sig, 40), source: r.check.source === 'ai' ? 'ai' : 'local', recs: normRecs(def, r.check.recs) } : null },
      accountability: { answers: Object.fromEntries(Object.entries(obj(acc.answers)).filter(([k]) => keys.has(k)).map(([k, v]) => [k, txt(v, 800)]).filter(([, v]) => v)),
        open: def.accountability.stages.some(s => s.id === acc.open) ? acc.open : null,
        protocol: acc.protocol && txt(obj(acc.protocol).text, 6000) ? { text: txt(acc.protocol.text, 6000), source: ['ai', 'local', 'member'].includes(acc.protocol.source) ? acc.protocol.source : 'member',
          at: ISO.test(acc.protocol.at || '') ? acc.protocol.at : nowIso(), approved: acc.protocol.approved === true, sig: str(acc.protocol.sig, 40) } : null },
      escalation: { levels, template: tpl.length ? tpl : clone(def.escalation.template), seeded: esc.seeded === true,
        acks: Object.fromEntries(Object.entries(obj(esc.acks)).filter(([k, v]) => /^[a-z0-9_:-]{3,80}$/.test(k) && v === true).slice(0, 40)) },
      review: rv && ISO.test(rv.at || '') ? { at: rv.at, sig: str(rv.sig, 40), source: rv.source === 'ai' ? 'ai' : 'local',
        working: normRecs(def, rv.working), friction: normRecs(def, rv.friction), improvements: normRecs(def, rv.improvements),
        next: rv.next && txt(obj(rv.next).text, 600) ? { text: txt(rv.next.text, 600), why: txt(rv.next.why, 600), state: ['open', 'accepted', 'dismissed'].includes(rv.next.state) ? rv.next.state : 'open', edit: txt(rv.next.edit, 600) } : null } : null,
      commitment: { practice: str(cm.practice, 200), change: ['implement', 'eliminate', 'improve'].includes(cm.change) ? cm.change : '', owner: MID.test(cm.owner || '') && known.has(cm.owner) ? cm.owner : null,
        date: DATE.test(cm.date || '') ? cm.date : '', outcome: txt(cm.outcome, 600) },
      versions: arr(a.versions).filter(v => ISO.test(obj(v).at || '') && obj(v).doc).map(v => ({ id: XID.test(v.id || '') ? v.id : newId('v'), at: v.at, note: str(v.note, 200), doc: v.doc })).slice(-def.limits.versions),
      // What the member last saved to their Business Profile (explicitly, with confirmation). Autosaved edits stay here until then.
      published: a.published && ISO.test(obj(a.published).at || '') && obj(a.published.answers) === a.published.answers ? { at: a.published.at, answers: publishable(def, a.published.answers) } : null,
    };
  }

  function publishable(def, answers) { const x = normalize(def, Object.assign({}, obj(answers), { versions: [], published: null, review: null })); delete x.versions; delete x.published; delete x.review; delete x.view; return x; }

  // ------------------------------------------------------------ team
  const memberOf = (a, id) => a.team.members.find(m => m.id === id) || null;
  const ownerOf = a => a.team.members.find(m => m.type === 'owner') || null;
  function memberLabel(a, id) {
    const m = memberOf(a, id); if (!m) return '';
    if (m.type === 'owner' && (!m.name || /^(me|you)$/i.test(m.name))) return m.title && !/^business owner$/i.test(m.title) ? `You (${m.title})` : 'You (business owner)';
    return m.name && m.title ? `${m.name} (${m.title})` : m.name || m.title || 'Unnamed role';
  }
  const memberIdFor = roleId => `tm_r${hash(roleId).slice(0, 10)}`;
  function typeFor(def, role) {
    if (role.arrangement && def.arrangement_types[role.arrangement]) return def.arrangement_types[role.arrangement];
    return 'other';
  }
  const responsibilitiesText = r => arr(r.outcomes).map(o => (typeof o === 'string' ? o : o && o.text)).filter(Boolean).concat(arr(r.responsibilities).map(o => (typeof o === 'string' ? o : o && (o.text || o.name)))).filter(Boolean).slice(0, 6).join('\n');
  function memberFromRole(def, r) {
    const fn = arr(r.functions)[0];
    const isOwner = r.arrangement === 'owner';
    return normMember(def, { id: memberIdFor(r.id), name: isOwner ? 'You' : (r.owner_name && r.owner_name !== 'Me' ? r.owner_name : ''), title: r.title, type: typeFor(def, r),
      function: fn ? { id: fn.id || fn, name: fn.name || fn } : null, responsibilities: responsibilitiesText(r),
      horizon: r.status === 'future' ? 'future' : 'current', status: r.status === 'future' || r.arrangement === 'unassigned' ? 'planned' : 'active', role_id: r.id, src: 'Role Architect' });
  }
  // First visit: the team board starts from the member's Role Architect roles (Day 4) and Day 2 function ownership.
  function seed(def, answers, related) {
    const a = normalize(def, answers);
    if (a.seeded) return a;
    a.seeded = true;
    if (!a.team.members.length) {
      const R = profileRoles(related);
      const members = R.map(r => memberFromRole(def, r));
      if (!members.some(m => m.type === 'owner')) members.unshift(normMember(def, { id: 'tm_owner', name: 'You', title: 'Business owner', type: 'owner', status: 'active', horizon: 'current' }));
      const owner = members.find(m => m.type === 'owner');
      for (const r of R) {
        const m = members.find(x => x.role_id === r.id);
        const to = r.reports_to_role_id ? members.find(x => x.role_id === r.reports_to_role_id) : null;
        if (m && to && to.id !== m.id) m.reports_to = to.id;
        else if (m && owner && m.id !== owner.id && m.type !== 'owner') m.reports_to = owner.id;
      }
      a.team.members = members;
      if (!a.team.composition.length) {
        const types = uniq(members.filter(m => m.status === 'active' && m.type !== 'owner').map(m => m.type)).filter(t => def.composition.some(c => c.id === t));
        a.team.composition = types.length ? types : ['solo'];
      }
    }
    // The protocol matrix starts pre-filled from the member's own technology (Day 9); every row is marked as a suggestion.
    if (!a.comms.protocols.length) a.comms.protocols = suggestProtocols(def, a, related);
    if (!a.escalation.seeded) { a.escalation = seedEscalation(def, a, related); }
    return a;
  }
  // Roles added in the Role Architect since the board was set up: offered, never added silently.
  function newRoles(def, answers, related) {
    const a = normalize(def, answers);
    return profileRoles(related).filter(r => !a.team.members.some(m => m.role_id === r.id));
  }
  function addRoles(def, answers, related, roleIds) {
    const a = normalize(def, answers);
    for (const r of newRoles(def, a, related).filter(x => arr(roleIds).includes(x.id))) { const m = memberFromRole(def, r); const o = ownerOf(a); if (o && m.type !== 'owner') m.reports_to = o.id; a.team.members.push(m); }
    return a;
  }
  function newMember(def, over) { return normMember(def, Object.assign({ id: newId('tm'), type: 'full_time', status: 'active', horizon: 'current' }, over || {})); }
  function isSolo(a) {
    const others = a.team.members.filter(m => m.type !== 'owner' && m.status === 'active');
    return others.length === 0 || (a.team.composition.length === 1 && a.team.composition[0] === 'solo');
  }
  function teamStats(a) {
    const active = a.team.members.filter(m => m.status === 'active');
    const planned = a.team.members.filter(m => m.status === 'planned');
    const owner = ownerOf(a);
    const ownerRoles = a.team.members.filter(m => m.type === 'owner').length;
    const reportsToOwner = owner ? a.team.members.filter(m => m.reports_to === owner.id && m.status === 'active').length : 0;
    return { members: a.team.members.length, active: active.length, planned: planned.length, owner_roles: ownerRoles, reports_to_owner: reportsToOwner, solo: isSolo(a),
      people: active.filter(m => m.type !== 'owner').length };
  }
  // Day 2 functions with no clear owner, and functions none of the cards cover.
  function unownedFunctions(def, answers, related) {
    const a = normalize(def, answers);
    const covered = new Set(a.team.members.filter(m => m.function).map(m => m.function.id));
    return profileFunctions(related).filter(f => {
      const o = f.current ? f.current.owner : null;
      return !o || o === 'unassigned' || (!covered.has(f.id) && o !== 'me' && o !== 'shared');
    }).map(f => ({ id: f.id, name: f.name, reason: !f.current || !f.current.owner || f.current.owner === 'unassigned' ? 'Unassigned in your Business Function Map' : 'No team card covers it yet' }));
  }

  // ------------------------------------------------------------ channels and communication
  function channels(def, answers, related) {
    const a = normalize(def, answers);
    const T = techs(related);
    const pref = T.filter(t => t.cats.some(c => def.channel_categories.includes(c)));
    const rest = T.filter(t => !pref.includes(t));
    const out = [...pref.map(t => ({ id: t.id, name: t.name, source: 'Tech Model Canvas' })), ...rest.map(t => ({ id: t.id, name: t.name, source: 'Tech Model Canvas' })),
      ...def.default_channels.map(c => ({ id: c.id, name: c.name, source: 'default' })), ...a.channels.map(c => ({ id: c.id, name: c.name, source: 'added' }))];
    const seen = new Set(); return out.filter(c => { const k = lc(c.name); if (seen.has(k)) return false; seen.add(k); return true; });
  }
  function addChannel(def, answers, name) {
    const a = normalize(def, answers);
    const n = str(name, 80); if (!n) return { a, channel: null };
    const ex = a.channels.find(c => lc(c.name) === lc(n)); if (ex) return { a, channel: { id: ex.id, name: ex.name } };
    const c = { id: newId('xc'), name: n }; a.channels.push(c); return { a, channel: { id: c.id, name: c.name } };
  }
  function channelFor(def, answers, related, cat) {
    const C = channels(def, answers, related);
    const k = def.comm_categories.find(c => c.id === cat);
    if (!k) return null;
    for (const h of k.channel_hint) { const m = C.find(c => c.source !== 'default' && lc(c.name).includes(h)); if (m) return { id: m.id, name: m.name }; }
    const f = C.find(c => c.id === k.fallback); return f ? { id: f.id, name: f.name } : null;
  }
  const responseLabel = (def, id, other) => (id === 'custom' ? other || 'Agreed case by case' : (byId(def.response_times, id) || {}).label || '');
  // The built-in protocol suggestions: one per category not already covered, using the member's own technology.
  function suggestProtocols(def, answers, related) {
    const a = normalize(def, answers);
    const have = new Set(a.comms.protocols.map(p => p.category));
    const owner = ownerOf(a);
    return def.comm_categories.filter(c => !have.has(c.id)).map(c => normProtocol(def, { id: newId('cp'), category: c.id, name: c.label, channel: channelFor(def, a, related, c.id), response: c.response,
      owner: ['approvals', 'strategy', 'urgent'].includes(c.id) && owner ? owner.id : null, notes: c.notes, ai: true }));
  }

  // ------------------------------------------------------------ management rhythm
  const libOf = (def, id) => def.activities.find(x => x.id === id) || null;
  function library(def, answers) {
    const a = normalize(def, answers);
    const used = new Set(a.rhythm.activities.map(x => x.lib).filter(Boolean));
    const solo = isSolo(a);
    return def.activities.map(x => ({ id: x.id, name: x.name, column: x.column, format: x.format, minutes: x.minutes, purpose: x.purpose, used: used.has(x.id), fits: !solo || !!x.solo }));
  }
  function activityFrom(def, answers, libId, column) {
    const a = normalize(def, answers);
    const L = libOf(def, libId);
    const owner = ownerOf(a);
    const everyone = a.team.members.filter(m => m.status === 'active').map(m => m.id);
    const base = L ? { lib: L.id, name: L.name, column: column || L.column, purpose: L.purpose, minutes: L.minutes, format: L.format, outcome: L.outcome,
      agenda: L.format === 'sync' && L.agenda ? L.agenda.map(t => ({ id: newId('ag'), text: t })) : [] } : { name: 'New activity', column: column || 'weekly', format: 'sync' };
    return normActivity(def, Object.assign(base, { id: newId('ac'), owner: owner ? owner.id : null,
      required: L && ['one_on_one', 'feedback_conversations', 'leadership_checkin', 'weekly_priorities', 'priority_review', 'financial_review', 'performance_review', 'annual_planning', 'strategic_planning'].includes(L.id) ? (owner ? [owner.id] : []) : everyone }));
  }
  function moveActivity(def, answers, id, column, index) {
    const a = normalize(def, answers);
    const i = a.rhythm.activities.findIndex(x => x.id === id); if (i < 0) return a;
    const [x] = a.rhythm.activities.splice(i, 1);
    if (def.columns.some(c => c.id === column)) x.column = column;
    const inCol = a.rhythm.activities.filter(y => y.column === x.column);
    const at = typeof index === 'number' && index >= 0 && index < inCol.length ? a.rhythm.activities.indexOf(inCol[index]) : (inCol.length ? a.rhythm.activities.indexOf(inCol[inCol.length - 1]) + 1 : a.rhythm.activities.length);
    a.rhythm.activities.splice(at, 0, x);
    return a;
  }
  function duplicateActivity(def, answers, id) {
    const a = normalize(def, answers);
    const i = a.rhythm.activities.findIndex(x => x.id === id); if (i < 0) return a;
    const c = clone(a.rhythm.activities[i]); c.id = newId('ac'); c.name = `${c.name} (copy)`.slice(0, 120); c.agenda = c.agenda.map(g => ({ id: newId('ag'), text: g.text }));
    a.rhythm.activities.splice(i + 1, 0, normActivity(def, c));
    return a;
  }
  function agendaFor(def, act) { const L = act.lib ? libOf(def, act.lib) : null; return (L && L.agenda ? L.agenda : def.generic_agenda).slice(); }
  const PER_MONTH = { daily: 21, weekly: 4.33, biweekly: 2.17, monthly: 1, quarterly: 1 / 3, annually: 1 / 12, as_needed: 0 };
  function rhythmStats(def, answers) {
    const a = normalize(def, answers);
    const sync = a.rhythm.activities.filter(x => x.format === 'sync');
    const minutesPerMonth = sync.reduce((n, x) => n + (x.minutes || 0) * PER_MONTH[x.column], 0);
    const owner = ownerOf(a);
    const ownerIn = owner ? sync.filter(x => x.required.includes(owner.id) || x.owner === owner.id).length : 0;
    return { activities: a.rhythm.activities.length, sync: sync.length, async: a.rhythm.activities.length - sync.length, hours_per_month: Math.round(minutesPerMonth / 6) / 10,
      recurring_sync: sync.filter(x => x.column !== 'as_needed').length, owner_in_sync: ownerIn, by_column: Object.fromEntries(def.columns.map(c => [c.id, a.rhythm.activities.filter(x => x.column === c.id).length])) };
  }
  const FAMILY = { updates: ['async_checkin', 'priority_review', 'task_updates', 'project_status', 'weekly_priorities'], alignment: ['team_alignment', 'blocker_resolution', 'function_meeting', 'project_status', 'leadership_checkin'],
    feedback: ['one_on_one', 'feedback_conversations', 'team_development'], planning: ['strategic_planning', 'priorities_reset', 'annual_planning'] };
  const STATUSY = /\b(update|status|report|check-?in|progress|priorit)/i;
  function rhythmSig(def, a) { return hash(JSON.stringify([a.rhythm.activities.map(x => [x.id, x.column, x.format, x.owner, x.required, x.purpose, x.minutes]), a.team.members.map(m => [m.id, m.type, m.status])])); }
  // The Meeting Efficiency Check, from what the member built. Each finding names the activities and why it matters.
  function rhythmCheck(def, answers) {
    const a = normalize(def, answers);
    const acts = a.rhythm.activities;
    const st = teamStats(a);
    const rs = rhythmStats(def, a);
    const owner = ownerOf(a);
    const recs = [];
    const add = (id, kind, title, text, why, activityIds, fix) => recs.push({ id, kind, title, text, why, activity_ids: activityIds || [], fix: fix || null, state: 'open', edit: '' });
    const nm = id => (acts.find(x => x.id === id) || {}).name;
    // Overlap: two recurring sync activities in the same column and family.
    for (const [fam, libs] of Object.entries(FAMILY)) {
      for (const col of def.columns) {
        if (col.id === 'as_needed') continue;
        const xs = acts.filter(x => x.column === col.id && x.format === 'sync' && x.lib && libs.includes(x.lib));
        if (xs.length >= 2) add(`overlap:${fam}:${col.id}`, 'overlap', `${xs[0].name} and ${xs[1].name} may overlap`, `Consider folding “${xs[1].name}” into “${xs[0].name}” as an agenda item.`,
          `Both are ${col.label.toLowerCase()} ${fam === 'updates' ? 'update' : fam} conversations. Two meetings with the same purpose cost people time twice and split the decisions across two places.`, [xs[0].id, xs[1].id], 'combine');
      }
    }
    // Could be asynchronous.
    for (const x of acts) {
      const L = x.lib ? libOf(def, x.lib) : null;
      if (x.format === 'sync' && ((L && L.format === 'async') || (!L && STATUSY.test(x.name)) || (L && FAMILY.updates.includes(L.id)))) add(`async:${x.id}`, 'async', `${x.name} could be asynchronous`, `Share “${x.name}” in writing, in ${x.channel ? x.channel.name : 'your daily channel'}, and save live time for decisions and problem-solving.`,
        'Status updates don’t need everyone in the same place at the same time. Written updates can be read when it suits each person and leave a record.', [x.id], 'async');
    }
    // No clear purpose or owner.
    for (const x of acts) {
      if (!x.purpose || x.purpose.split(/\s+/).length < 3) add(`purpose:${x.id}`, 'purpose', `${x.name} needs a clear purpose`, `Write one sentence on why “${x.name}” exists and what it should produce.`, 'An activity without a clear purpose tends to drift, run long or be skipped. People prepare better when they know the outcome.', [x.id], 'purpose');
      if (!x.owner) add(`owner:${x.id}`, 'owner', `${x.name} has no owner`, `Choose who runs “${x.name}”: they schedule it, keep it on track and share what was decided.`, 'When no one owns a recurring activity, it falls to whoever is most senior, which is often you.', [x.id], 'owner');
    }
    // Leadership involvement.
    if (owner && st.people >= 2 && rs.recurring_sync >= 3 && rs.owner_in_sync / Math.max(1, rs.sync) > 0.75) {
      const xs = acts.filter(x => x.format === 'sync' && x.required.includes(owner.id) && !['one_on_one', 'leadership_checkin', 'strategic_planning', 'annual_planning', 'feedback_conversations'].includes(x.lib)).slice(0, 3);
      if (xs.length) add('leader:involvement', 'leadership', 'You’re required in almost every meeting', `Make yourself optional in ${listJoin(xs.map(x => `“${x.name}”`))}, or hand them to the activity owner.`,
        `You are required in ${rs.owner_in_sync} of ${rs.sync} live activities. If you have to attend for them to work, the rhythm still depends on you.`, xs.map(x => x.id));
    }
    // Missing feedback or alignment with a team.
    const libs = new Set(acts.map(x => x.lib));
    if (st.people >= 1 && !FAMILY.feedback.some(l => libs.has(l)) && !acts.some(x => /feedback|one-on-one|1:1|one on one/i.test(x.name)))
      add('missing:feedback', 'feedback', 'No regular time for feedback', 'Add a biweekly or monthly one-on-one so each person gets feedback and support before small issues grow.', 'Without a set time, feedback tends to happen only when something has gone wrong.');
    if (st.people >= 1 && !['team_alignment', 'async_checkin', 'weekly_priorities', 'function_meeting'].some(l => libs.has(l)) && !acts.some(x => ['daily', 'weekly'].includes(x.column) && /align|priorit|check-?in|stand-?up|huddle/i.test(x.name)))
      add('missing:alignment', 'alignment', 'No regular moment for alignment', 'Add a weekly alignment meeting or an asynchronous check-in so priorities and blockers surface every week.', 'Without a shared weekly moment, priorities live in individual conversations and people work from different lists.');
    // Excessive for the size of the business.
    if (st.solo && acts.filter(x => x.format === 'sync' && ['daily', 'weekly'].includes(x.column) && !['weekly_priorities', 'priority_review'].includes(x.lib)).length >= 2)
      add('size:solo', 'size', 'More meetings than a solo business needs', 'Keep one weekly planning block for yourself and move the rest to as-needed until you add people.', 'Recurring team meetings with no team yet add calendar weight without the benefit. Design them now, schedule them when you hire.');
    else if (!st.solo && st.active <= 3 && rs.hours_per_month > 16)
      add('size:small', 'size', 'A heavy rhythm for a small team', `Your live activities add up to about ${rs.hours_per_month} hours a month per person who attends. Look for one to drop, shorten or make asynchronous.`, 'With a small team, every hour in a meeting is an hour away from the work itself.');
    return { at: nowIso(), sig: rhythmSig(def, a), source: 'local', recs: normRecs(def, recs) };
  }
  // Accepting a recommendation that has a fix applies it; the others are recorded as accepted for the member's plan.
  function applyRec(def, answers, recId) {
    const a = normalize(def, answers);
    const r = a.rhythm.check && a.rhythm.check.recs.find(x => x.id === recId);
    if (!r) return a;
    r.state = 'accepted';
    const [x, y] = r.activity_ids.map(id => a.rhythm.activities.find(v => v.id === id));
    if (r.fix === 'async' && x) x.format = 'async';
    if (r.fix === 'combine' && x && y) {
      x.agenda.push({ id: newId('ag'), text: `${y.name}: ${y.purpose || 'review'}`.slice(0, 200) });
      for (const i of y.required) if (!x.required.includes(i)) x.required.push(i);
      a.rhythm.activities = a.rhythm.activities.filter(v => v.id !== y.id);
    }
    return a;
  }

  // ------------------------------------------------------------ accountability
  const promptKeys = def => def.accountability.stages.flatMap(s => s.prompts.map(p => `${s.id}.${p.id}`));
  function stageProgress(def, answers) {
    const a = normalize(def, answers);
    return def.accountability.stages.map(s => ({ id: s.id, answered: s.prompts.filter(p => a.accountability.answers[`${s.id}.${p.id}`]).length, total: s.prompts.length }));
  }
  function accountabilitySig(def, a) { return hash(JSON.stringify(a.accountability.answers)); }
  function protocolLocal(def, answers, related) {
    const a = normalize(def, answers);
    const L = leadership(related);
    const lines = [];
    const intro = [`This is how we make and keep commitments${businessName(related) ? ` at ${businessName(related)}` : ''}.`];
    if (L && L.values.length) intro.push(`It reflects our core values: ${listJoin(L.values.slice(0, 5))}.`);
    if (decisions(related).length) intro.push('Approvals and reviews follow our Decision Rights.');
    lines.push(intro.join(' '));
    for (const s of def.accountability.stages) {
      const got = s.prompts.filter(p => a.accountability.answers[`${s.id}.${p.id}`]);
      if (!got.length) continue;
      lines.push('', `${s.n}. ${s.label}`);
      for (const p of got) lines.push(`- ${p.label}: ${a.accountability.answers[`${s.id}.${p.id}`].replace(/\n+/g, ' ')}`);
    }
    return lines.join('\n');
  }

  // ------------------------------------------------------------ escalation
  function decisionsByLevel(def, related) {
    const D = decisions(related).filter(d => d.state !== 'future');
    return Object.fromEntries(def.escalation.levels.map(l => [l.id, D.filter(d => l.decision_levels.includes(d.level))]));
  }
  function memberForRole(a, roleId) { if (!roleId) return null; if (roleId === 'owner') return ownerOf(a); return a.team.members.find(m => m.role_id === roleId) || null; }
  function seedEscalation(def, answers, related) {
    const a = normalize(def, answers);
    const e = clone(a.escalation);
    e.seeded = true;
    const by = decisionsByLevel(def, related);
    const owner = ownerOf(a);
    for (const l of def.escalation.levels) {
      const cur = e.levels[l.id];
      const d = def.escalation.defaults[l.id] || {};
      if (!cur.timeframe) cur.timeframe = d.timeframe || '';
      if (!cur.info) cur.info = d.info || '';
      if (!cur.followup) cur.followup = d.followup || '';
      if (!cur.examples && by[l.id].length) cur.examples = by[l.id].slice(0, 6).map(x => x.name).join('\n');
      if ((l.id === 'l3' || l.id === 'l4') && owner && !cur.notify.length) cur.notify = [owner.id];
      if ((l.id === 'l3' || l.id === 'l4') && owner && !cur.decider) cur.decider = owner.id;
    }
    return e;
  }
  const STOP = new Set(['a', 'an', 'the', 'to', 'of', 'or', 'and', 'on', 'for', 'in', 'new', 'any', 'our', 'with', 'from']);
  const keyWords = s => lc(s).replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(w => w.length > 2 && !STOP.has(w));
  function mentions(text, name) {
    const t = ` ${lc(text).replace(/[^a-z0-9 ]+/g, ' ')} `;
    if (t.includes(` ${lc(name).replace(/[^a-z0-9 ]+/g, ' ').trim()} `)) return true;
    const k = keyWords(name); if (k.length < 2) return false;
    return k.filter(w => t.includes(` ${w}`)).length >= Math.min(2, k.length);
  }
  // Where the new escalation rules and the member's Decision Rights disagree. Flagged, never resolved silently.
  function conflicts(def, answers, related) {
    const a = normalize(def, answers);
    const out = [];
    const lvl = id => a.escalation.levels[id];
    const textOf = id => `${lvl(id).issues}\n${lvl(id).examples}`;
    const label = id => (byId(def.escalation.levels, id) || {}).label;
    for (const d of decisions(related).filter(x => x.state !== 'future')) {
      const owner = memberForRole(a, d.role_id);
      const who = owner ? memberLabel(a, owner.id) : 'the responsible role';
      const approver = memberForRole(a, d.approver);
      if (d.level === 'approval' && mentions(textOf('l1'), d.name))
        out.push({ key: `c:${d.id}:l1`, level: 'l1', decision_id: d.id, text: `Your Decision Rights say “${d.name}” needs approval${approver ? ` from ${memberLabel(a, approver.id)}` : ''}, but your matrix lists it under ${label('l1')}.`, keep: 'Keep both as written', source: 'Decision Rights' });
      if (d.level === 'consult' && mentions(textOf('l1'), d.name))
        out.push({ key: `c:${d.id}:l1c`, level: 'l1', decision_id: d.id, text: `Your Decision Rights say ${who} consults someone before “${d.name}”, but your matrix lists it under ${label('l1')}.`, keep: 'Keep both as written', source: 'Decision Rights' });
      if ((d.level === 'independent' || d.level === 'inform') && (mentions(textOf('l3'), d.name) || mentions(textOf('l4'), d.name)))
        out.push({ key: `c:${d.id}:up`, level: mentions(textOf('l3'), d.name) ? 'l3' : 'l4', decision_id: d.id, text: `Your Decision Rights let ${who} decide “${d.name}” on their own, but your matrix escalates it. That may send decisions back to leadership that the role can already make.`, keep: 'Keep both as written', source: 'Decision Rights' });
      if (d.level === 'approval' && approver && lvl('l3').decider && lvl('l3').decider !== approver.id && mentions(textOf('l3'), d.name))
        out.push({ key: `c:${d.id}:dec`, level: 'l3', decision_id: d.id, text: `“${d.name}” is approved by ${memberLabel(a, approver.id)} in your Decision Rights, but ${label('l3')} names ${memberLabel(a, lvl('l3').decider)} as the decision-maker.`, keep: 'Keep both as written', source: 'Decision Rights' });
    }
    if ((lvl('l4').issues || lvl('l4').examples) && !lvl('l4').notify.length) out.push({ key: 'm:l4:notify', level: 'l4', text: 'Immediate Intervention has no one to notify yet.', source: 'matrix' });
    if (lvl('l3').issues && !lvl('l3').decider) out.push({ key: 'm:l3:decider', level: 'l3', text: 'Escalate doesn’t say who makes the decision yet.', source: 'matrix' });
    return out.filter(c => !a.escalation.acks[c.key]);
  }

  // ------------------------------------------------------------ step status
  function stepStatus(def, answers) {
    const a = normalize(def, answers);
    const named = a.team.members.filter(m => m.name || m.title);
    // Examples pre-filled from Decision Rights don't count on their own: the member describes the issues for each level.
    const levels = def.escalation.levels.filter(l => a.escalation.levels[l.id].issues);
    // Pre-filled protocols count once the member has reviewed the step (pressed Next) or confirmed or written one.
    const comms = a.comms.protocols.some(p => p.channel && p.name) && (!!a.done.comms || a.comms.protocols.some(p => !p.ai));
    const answered = Object.keys(a.accountability.answers).length;
    return {
      team: { complete: named.length >= 1, missing: named.length ? [] : ['Add at least one person or role.'] },
      comms: { complete: comms, missing: comms ? [] : [a.comms.protocols.some(p => p.channel && p.name) ? 'Review your communication protocols.' : 'Add at least one communication protocol with a channel.'] },
      rhythm: { complete: a.rhythm.activities.length >= 1, missing: a.rhythm.activities.length ? [] : ['Add at least one management activity.'] },
      accountability: { complete: !!(a.accountability.protocol && a.accountability.protocol.approved) || answered >= def.accountability.minimum_answers,
        missing: a.accountability.protocol && a.accountability.protocol.approved ? [] : answered >= def.accountability.minimum_answers ? [] : [`Answer at least ${def.accountability.minimum_answers} accountability questions, or approve a protocol.`] },
      escalation: { complete: levels.length >= 2, missing: levels.length >= 2 ? [] : ['Describe the issues for at least two escalation levels.'] },
      review: { complete: !!a.review, missing: a.review ? [] : ['Run your review.'] },
    };
  }

  // ------------------------------------------------------------ the review
  function reviewSig(def, a) { return hash(JSON.stringify([a.team, a.comms, a.rhythm.activities, a.accountability, a.escalation.levels])); }
  function reviewFacts(def, answers, related) {
    const a = normalize(def, answers);
    const st = teamStats(a);
    const rs = rhythmStats(def, a);
    const owner = ownerOf(a);
    const P = processes(related);
    const G = teamGaps(related);
    const by = decisionsByLevel(def, related);
    return {
      business: businessName(related), solo: st.solo, composition: a.team.composition.map(c => (byId(def.composition, c) || {}).label),
      team: a.team.members.map(m => ({ who: memberLabel(a, m.id), type: (byId(def.member_types, m.type) || {}).label, status: m.status, function: m.function ? m.function.name : null, reports_to: m.reports_to ? memberLabel(a, m.reports_to) : null, has_responsibilities: !!m.responsibilities })),
      owner_roles: st.owner_roles, reports_to_owner: st.reports_to_owner, unowned_functions: unownedFunctions(def, a, related).map(f => f.name),
      protocols: a.comms.protocols.map(p => ({ type: p.name, channel: p.channel ? p.channel.name : null, response: responseLabel(def, p.response, p.response_other), owner: p.owner ? memberLabel(a, p.owner) : null })),
      boundaries_set: def.boundaries.filter(b => a.comms.boundaries[b.id]).map(b => b.label), boundaries_missing: def.boundaries.filter(b => !a.comms.boundaries[b.id]).map(b => b.label),
      rhythm: a.rhythm.activities.map(x => ({ name: x.name, frequency: (byId(def.columns, x.column) || {}).label, format: x.format, owner: x.owner ? memberLabel(a, x.owner) : null, required: x.required.length, owner_required: !!(owner && x.required.includes(owner.id)), has_purpose: !!x.purpose, has_agenda: x.agenda.length > 0 })),
      rhythm_stats: rs, rhythm_findings: a.rhythm.check ? a.rhythm.check.recs.filter(r => r.state !== 'dismissed').map(r => r.title) : [],
      accountability_answered: Object.keys(a.accountability.answers).length, accountability_stages: stageProgress(def, a), protocol_approved: !!(a.accountability.protocol && a.accountability.protocol.approved),
      escalation: def.escalation.levels.map(l => ({ level: l.label, described: !!(a.escalation.levels[l.id].issues || a.escalation.levels[l.id].examples), notify: a.escalation.levels[l.id].notify.map(i => memberLabel(a, i)), decider: a.escalation.levels[l.id].decider ? memberLabel(a, a.escalation.levels[l.id].decider) : null })),
      conflicts: conflicts(def, a, related).map(c => c.text), approvals_in_decision_rights: by.l3.length, independent_decisions: by.l1.length,
      processes: P.map(p => ({ name: p.name, handoffs: p.handoffs, owner_steps: p.owner_steps, steps: p.steps })), sops: sops(related).map(s => s.title),
      day1_gaps: G.audit.map(g => g.label), day8_systems: G.systems.map(s => `${s.name} (${s.status})`),
      values: (leadership(related) || { values: [] }).values,
    };
  }
  const R = (id, area, text, why) => ({ id, area, text, why: why || '', state: 'open', edit: '' });
  // The built-in review: specific to what the member wrote, with missing information named as missing.
  function reviewLocal(def, answers, related) {
    const a = normalize(def, answers);
    const f = reviewFacts(def, a, related);
    const st = teamStats(a);
    const rs = f.rhythm_stats;
    const working = []; const friction = []; const improvements = [];
    const owner = ownerOf(a);
    // Strengths.
    if (f.protocols.length >= 4 && f.protocols.every(p => p.channel)) working.push(R('w:protocols', 'communication', `Every one of your ${f.protocols.length} communication protocols names a channel and a response expectation, so people don’t have to guess where to go.`));
    if (f.boundaries_set.length >= 4) working.push(R('w:boundaries', 'communication', `You’ve set ${f.boundaries_set.length} communication boundaries, including ${listJoin(f.boundaries_set.slice(0, 2).map(x => x.toLowerCase()))}.`));
    if (rs.async >= 1) working.push(R('w:async', 'rhythm', `${plural(rs.async, 'activity', 'activities')} in your rhythm ${rs.async === 1 ? 'runs' : 'run'} asynchronously, which keeps live time for decisions.`));
    if (f.rhythm.length && f.rhythm.every(x => x.owner)) working.push(R('w:owners', 'ownership', 'Every management activity has an owner.'));
    if (f.protocol_approved) working.push(R('w:protocol', 'accountability', 'You have an approved accountability protocol, so expectations don’t depend on reminders.'));
    else if (f.accountability_answered >= 15) working.push(R('w:acc', 'accountability', `You answered ${f.accountability_answered} accountability questions across all five stages of the loop.`));
    if (f.escalation.filter(l => l.described).length === 4) working.push(R('w:escalation', 'escalation', 'All four escalation levels are described, so your team knows what they can handle and when to bring you in.'));
    if (f.approvals_in_decision_rights || f.independent_decisions) working.push(R('w:decisions', 'decisions', `Your escalation matrix builds on your Decision Rights (${plural(f.independent_decisions, 'decision')} the team can make on their own, ${plural(f.approvals_in_decision_rights, 'approval')}).`));
    if (st.solo && f.rhythm.length && rs.recurring_sync <= 2) working.push(R('w:solo', 'growth', 'Your rhythm is light enough for a solo business and ready to grow into when you hire.'));
    // Friction and missing information.
    if (owner && st.owner_roles >= 3) friction.push(R('f:hats', 'dependency', `You hold ${st.owner_roles} roles on your team board. Each is a place the business waits on you.`, 'Roles that all sit with the owner are where decisions and handoffs slow down first as the business grows.'));
    if (owner && st.people >= 2 && st.reports_to_owner >= Math.max(3, st.people)) friction.push(R('f:span', 'dependency', `Everyone (${plural(st.reports_to_owner, 'person', 'people')}) reports directly to you.`, 'When every question routes to one person, that person becomes the bottleneck.'));
    if (f.unowned_functions.length) friction.push(R('f:unowned', 'ownership', `${listJoin(f.unowned_functions.slice(0, 4))} ${f.unowned_functions.length === 1 ? 'has' : 'have'} no clear owner on your team board.`, 'Work without an owner tends to fall back to the business owner by default.'));
    const noResp = a.team.members.filter(m => m.status === 'active' && m.type !== 'owner' && !m.responsibilities);
    if (noResp.length) friction.push(R('f:resp', 'ownership', `${listJoin(noResp.slice(0, 3).map(m => memberLabel(a, m.id)))} ${noResp.length === 1 ? 'has' : 'have'} no responsibilities listed yet. That’s missing information, not a weakness, but it limits how far they can act on their own.`));
    if (!f.protocols.some(p => /urgent/i.test(p.type))) friction.push(R('f:urgent', 'communication', 'You haven’t set how urgent issues are communicated.', 'Without an urgent channel, everything tends to arrive in the same place and feel urgent.'));
    if (f.boundaries_missing.includes('What qualifies as urgent')) friction.push(R('f:urgentdef', 'communication', 'What qualifies as urgent isn’t defined yet.'));
    if (f.protocols.length && new Set(f.protocols.map(p => p.channel)).size === 1 && f.protocols.length >= 3) friction.push(R('f:onechannel', 'communication', `All of your protocols use ${f.protocols[0].channel}. Urgent and routine messages arrive in the same place.`));
    const bigHandoffs = f.processes.filter(p => p.handoffs >= 3);
    if (bigHandoffs.length) friction.push(R('f:handoffs', 'coordination', `${bigHandoffs[0].name} has ${bigHandoffs[0].handoffs} handoffs in your Day 10 map. Your rhythm ${f.rhythm.some(x => /handoff/i.test(x.name)) ? 'includes' : 'doesn’t yet include'} a handoff moment.`, 'Each handoff is a place work can wait or be dropped.'));
    for (const t of f.rhythm_findings.slice(0, 3)) friction.push(R(`f:rh:${hash(t)}`, 'rhythm', `${t}.`));
    if (!f.rhythm.length) friction.push(R('f:norhythm', 'rhythm', 'Your management rhythm is empty.'));
    if (f.accountability_answered < def.accountability.minimum_answers && !f.protocol_approved) friction.push(R('f:acc', 'accountability', `${f.accountability_answered ? `Only ${f.accountability_answered} of the accountability questions are answered` : 'None of the accountability questions are answered yet'}. Expectations may still depend on reminders.`));
    const gapStages = f.accountability_stages.filter(s => s.answered === 0).map(s => (byId(def.accountability.stages, s.id) || {}).label);
    if (gapStages.length && gapStages.length < 5) friction.push(R('f:stages', 'accountability', `${listJoin(gapStages)} ${gapStages.length === 1 ? 'isn’t' : 'aren’t'} answered yet in your accountability loop.`));
    for (const c of f.conflicts.slice(0, 2)) friction.push(R(`f:c:${hash(c)}`, 'decisions', c));
    if (!f.escalation[3].described) friction.push(R('f:l4', 'escalation', 'Immediate Intervention isn’t described yet.', 'Critical issues need the clearest rules of all, because there’s no time to ask.'));
    if (f.day1_gaps.length) friction.push(R('f:day1', 'growth', `Your Day 1 Operations Audit flagged ${listJoin(f.day1_gaps.slice(0, 3).map(x => x.toLowerCase()))}.`));
    if (f.day8_systems.length) friction.push(R('f:day8', 'coordination', `Your Day 8 audit shows ${listJoin(f.day8_systems.slice(0, 3))} among your team and communication systems.`));
    // Improvements, from the friction found.
    const has = id => friction.some(x => x.id === id);
    if (has('f:hats') || has('f:span')) {
      const cand = a.team.members.filter(m => m.type === 'owner' && m.title && !/owner|ceo|founder/i.test(m.title))[0];
      improvements.push(R('i:delegate', 'delegation', cand ? `Choose one role you hold, such as ${cand.title}, and name who could own it next, even as a planned role.` : 'Choose one decision or role you hold and name who could own it next.', 'Moving one role off your plate is the fastest way to reduce how often work waits on you.'));
    }
    if (has('f:span')) improvements.push(R('i:lead', 'dependency', 'Name a point of contact for routine questions so not every question routes to you.', 'A second point of contact spreads the load and builds leadership in your team.'));
    if (has('f:unowned')) improvements.push(R('i:unowned', 'ownership', `Add an owner for ${f.unowned_functions[0]} on your team board, even if it’s a planned role.`, 'Naming an owner, even a future one, makes it clear who the work belongs to.'));
    if (has('f:urgent')) improvements.push(R('i:urgent', 'communication', 'Add an urgent-issues protocol with its own channel, and write one sentence on what qualifies as urgent.', 'A separate urgent channel lets everything else wait for working hours.'));
    else if (has('f:urgentdef')) improvements.push(R('i:urgent', 'communication', 'Write one sentence in your communication boundaries on what qualifies as urgent.', 'When “urgent” is defined, everything else can wait for working hours without anyone worrying.'));
    if (has('f:handoffs')) improvements.push(R('i:handoff', 'coordination', `Add an operational handoff to your daily rhythm for ${bigHandoffs[0].name}.`, 'A predictable handoff moment keeps work moving between people.'));
    if (f.rhythm_findings.length) improvements.push(R('i:rhythm', 'rhythm', 'Work through the open findings in your Meeting Efficiency Check.', 'Each one makes your rhythm lighter or clearer.'));
    if (has('f:acc') || has('f:stages')) improvements.push(R('i:acc', 'accountability', 'Finish the accountability loop and approve your protocol.', 'A written protocol means commitments don’t depend on how often you remind people.'));
    if (has('f:l4')) improvements.push(R('i:l4', 'escalation', 'Describe Immediate Intervention: the safety, legal, financial, security and reputational issues that come straight to you.', 'Your team should never have to guess about the most serious issues.'));
    if (f.conflicts.length) improvements.push(R('i:conflicts', 'decisions', 'Resolve the differences between your escalation matrix and your Decision Rights, in whichever tool is out of date.', 'Two different rules for the same decision lead to second-guessing.'));
    if (has('f:resp')) improvements.push(R('i:resp', 'ownership', `Add two or three key responsibilities for ${memberLabel(a, noResp[0].id)} on your team board.`, 'Written responsibilities let someone act without checking with you first.'));
    if (has('f:onechannel')) improvements.push(R('i:channels', 'communication', 'Give urgent issues and approvals their own channel, separate from everyday updates.', 'When everything arrives in one place, people can’t tell what needs attention now.'));
    if (has('f:day8')) improvements.push(R('i:day8', 'coordination', 'Use the rhythm you designed today as your meetings system, and write where decisions from each meeting are recorded.', 'An informal meeting system becomes an established one once its cadence, owners and records are written down.'));
    if (has('f:day1') && !improvements.length) improvements.push(R('i:day1', 'growth', `Pick one Day 1 gap (${f.day1_gaps[0].toLowerCase()}) and add the activity or owner that would close it.`, 'Closing one known gap at a time keeps the system practical.'));
    if (st.solo) improvements.push(R('i:solo', 'growth', 'Keep your rhythm light now and mark the team activities you’ll start when you hire your first person.', 'Designing the system before you hire means your first hire starts with clarity.'));
    if (f.sops.length === 0 && profileOf(related)) improvements.push(R('i:sops', 'delegation', 'Link your Level 1 issues to SOPs as you write them, so “resolve independently” has instructions behind it.'));
    // One move for the next seven days: the most leveraged improvement.
    const order = ['i:urgent', 'i:delegate', 'i:unowned', 'i:rhythm', 'i:acc', 'i:handoff', 'i:l4', 'i:conflicts', 'i:resp', 'i:lead', 'i:channels', 'i:day8', 'i:day1', 'i:solo', 'i:sops'];
    const pick = order.map(id => improvements.find(x => x.id === id)).find(Boolean);
    const next = pick ? { text: pick.text, why: `${pick.why} It’s small enough to put in place within seven days.`.trim(), state: 'open', edit: '' }
      : { text: 'Share your Team Operating System with your team (or keep it for your first hire) and ask one person what’s unclear.', why: 'A system only works once the people using it understand it.', state: 'open', edit: '' };
    return { at: nowIso(), sig: reviewSig(def, a), source: 'local', working: normRecs(def, working), friction: normRecs(def, friction), improvements: normRecs(def, improvements), next };
  }

  // ------------------------------------------------------------ AI (optional; the member reviews everything)
  const OUTSIDE = /\b(research|studies|study|surveys?)\s+(shows?|suggests?|finds?|found|indicates?)\b|\baccording to\b|\bstatistic(s|ally)?\b|\bon average\b|\bindustry (average|benchmark|standard)s?\b|\bbenchmarks?\b|\b(most|many|\d+% of) (businesses|companies|owners|teams)\b/i;
  const MONEY = /\$|\b(dollars?|salary|salaries|wage|wages|compensation|hourly rate|cost of (the )?meeting|meeting costs?|labor costs?)\b/i;
  const SAVE = /\bsav(e|es|ing|ings)\b.*\b(\d|hours?|minutes?|money|dollars?)\b/i;
  const cleanText = (t, n) => { const s = txt(t, n || 600); return s && !OUTSIDE.test(s) && !MONEY.test(s) && !SAVE.test(s) ? s : ''; };
  const RULES = `Rules:
- Use only what the member wrote and the Business Profile context given. Never invent people, tools, policies, amounts, deadlines or facts about the business. If something is missing, say it is missing.
- Never cite research, statistics, benchmarks or other businesses. Never estimate money, salaries, meeting costs or time saved.
- Adapt to the size of the business: a solo owner preparing to hire needs a lighter system than a team of twenty.
- Plain, warm, professional English. Address the owner as “you”.`;
  const ACTIONS = ['protocols', 'agenda', 'rhythm_check', 'protocol', 'review'];
  function assistValid(answers, ask) {
    const a = obj(answers);
    if (!ACTIONS.includes(ask.action)) return false;
    if (ask.action === 'agenda') return arr(obj(a.rhythm).activities).some(x => x && x.id === ask.target_id);
    if (ask.action === 'rhythm_check') return arr(obj(a.rhythm).activities).length > 0;
    if (ask.action === 'protocol') return Object.keys(obj(obj(a.accountability).answers)).length > 0;
    return arr(obj(a.team).members).length > 0;
  }
  function context(def, a, related) {
    return { business: businessName(related), solo: isSolo(a), team: a.team.members.map(m => ({ id: m.id, who: memberLabel(a, m.id), type: m.type, status: m.status, function: m.function ? m.function.name : null })),
      technology: channels(def, a, related).filter(c => c.source !== 'default').map(c => c.name), standards: standards(related).slice(0, 10).map(s => `${s.name}: ${s.text}`),
      values: (leadership(related) || { values: [] }).values, decision_rights: decisions(related).slice(0, 12).map(d => `${d.name} (${d.level})`) };
  }
  function assistPrompt(def, answers, ask, related) {
    const a = normalize(def, answers);
    const ctx = context(def, a, related);
    const system = `You help a small-business owner design their Team Operating System: how their team communicates, coordinates, meets, stays accountable and escalates problems, so people can perform without constant access to the owner.\n${RULES}`;
    if (ask.action === 'protocols') {
      const C = channels(def, a, related).map(c => c.name);
      return { system, prompt: `Suggest communication protocols for these categories: ${def.comm_categories.filter(c => !a.comms.protocols.some(p => p.category === c.id)).map(c => `${c.id} (${c.label})`).join(', ') || 'none left'}.\nFor each, choose a channel ONLY from this list: ${JSON.stringify(C)}. Choose a response time id from: ${def.response_times.filter(r => r.id !== 'custom').map(r => r.id).join(', ')}. Choose an owner id from the team (or "").\nContext (JSON): ${JSON.stringify(ctx)}\nCurrent protocols (JSON): ${JSON.stringify(a.comms.protocols.map(p => ({ name: p.name, channel: p.channel && p.channel.name })))}\n\nReturn {"protocols":[{"category","channel","response","owner","notes"}]}. Notes: one short instruction sentence.`,
        schema: { type: 'object', additionalProperties: false, required: ['protocols'], properties: { protocols: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['category', 'channel', 'response', 'owner', 'notes'], properties: { category: { type: 'string' }, channel: { type: 'string' }, response: { type: 'string' }, owner: { type: 'string' }, notes: { type: 'string' } } } } } } };
    }
    if (ask.action === 'agenda') {
      const x = a.rhythm.activities.find(v => v.id === ask.target_id); if (!x) return null;
      return { system, prompt: `Write a reusable agenda for "${x.name}" (${(byId(def.columns, x.column) || {}).label}, ${x.minutes || '?'} minutes, ${x.format === 'async' ? 'asynchronous' : 'live'}).\nPurpose: ${x.purpose || '(not written)'}\nExpected outcome: ${x.outcome || '(not written)'}\nContext (JSON): ${JSON.stringify(ctx)}\n\nReturn {"agenda":["item", …]} with 4–7 short items, each starting with a verb or a question.`,
        schema: { type: 'object', additionalProperties: false, required: ['agenda'], properties: { agenda: { type: 'array', items: { type: 'string' } } } } };
    }
    if (ask.action === 'rhythm_check') {
      const acts = a.rhythm.activities.map(x => ({ id: x.id, name: x.name, frequency: x.column, format: x.format, minutes: x.minutes, purpose: x.purpose, owner: x.owner ? memberLabel(a, x.owner) : null, required: x.required.map(i => memberLabel(a, i)) }));
      return { system, prompt: `Review this management rhythm. Identify: meetings with overlapping purposes, activities that could be combined, activities that could be asynchronous, meetings without a clear purpose, unnecessary leadership involvement, missing opportunities for feedback or alignment, unclear ownership, and practices that may be excessive for the size of the business. Only flag what the data shows.\nContext (JSON): ${JSON.stringify(ctx)}\nActivities (JSON): ${JSON.stringify(acts)}\n\nReturn {"recs":[{"kind","title","text","why","activity_ids"}]} with at most 8 recommendations. kind is one of overlap, async, purpose, owner, leadership, feedback, alignment, size. "text" says what to change; "why" explains why, referring to their activities by name. activity_ids must be ids from the list.`,
        schema: { type: 'object', additionalProperties: false, required: ['recs'], properties: { recs: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['kind', 'title', 'text', 'why', 'activity_ids'], properties: { kind: { type: 'string' }, title: { type: 'string' }, text: { type: 'string' }, why: { type: 'string' }, activity_ids: { type: 'array', items: { type: 'string' } } } } } } } };
    }
    if (ask.action === 'protocol') {
      const ans = def.accountability.stages.map(s => ({ stage: s.label, answers: s.prompts.filter(p => a.accountability.answers[`${s.id}.${p.id}`]).map(p => ({ q: p.label, a: a.accountability.answers[`${s.id}.${p.id}`] })) }));
      return { system, prompt: `Write the accountability protocol for this team's Team Operating System from the member's answers below. Use the five stages as headings (numbered "1. Set expectations" etc.), with short bullet lines ("- ") under each, in the member's terms. Align it with their core values, standards and decision rights in the context where relevant. Don't add practices they didn't describe; where a stage has no answers, write "- To be decided." Don't include performance scorecards or KPIs.\nContext (JSON): ${JSON.stringify(ctx)}\nAnswers (JSON): ${JSON.stringify(ans)}\n\nReturn {"text": "the protocol, plain text with line breaks"}.`,
        schema: { type: 'object', additionalProperties: false, required: ['text'], properties: { text: { type: 'string' } } }, max_tokens: 3000 };
    }
    if (ask.action === 'review') {
      const f = reviewFacts(def, a, related);
      return { system, prompt: `Review this Team Operating System across: ${def.review.areas.map(x => `${x.id} (${x.label})`).join(', ')}. Reference the member's actual responses. Identify inconsistencies between sections, missing information (say it is missing, don't assume), existing strengths, unnecessary complexity and practical improvements. Adapt to the size and structure of the business; avoid generic advice.\nFacts (JSON): ${JSON.stringify(f)}\n\nReturn {"working":[{"area","text"}], "friction":[{"area","text","why"}], "improvements":[{"area","text","why"}], "next":{"text","why"}}. At most 5 per list. "next" is one improvement they can put in place within seven days. area is one of the ids above.`,
        schema: { type: 'object', additionalProperties: false, required: ['working', 'friction', 'improvements', 'next'], properties: {
          working: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['area', 'text'], properties: { area: { type: 'string' }, text: { type: 'string' } } } },
          friction: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['area', 'text', 'why'], properties: { area: { type: 'string' }, text: { type: 'string' }, why: { type: 'string' } } } },
          improvements: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['area', 'text', 'why'], properties: { area: { type: 'string' }, text: { type: 'string' }, why: { type: 'string' } } } },
          next: { type: 'object', additionalProperties: false, required: ['text', 'why'], properties: { text: { type: 'string' }, why: { type: 'string' } } } } }, max_tokens: 4000, timeout_ms: 45000 };
    }
    return null;
  }
  function cleanAssist(def, answers, ask, reply, related) {
    const a = normalize(def, answers);
    const r = obj(reply);
    if (ask.action === 'protocols') {
      const C = channels(def, a, related);
      const out = arr(r.protocols).map(p => {
        const cat = def.comm_categories.find(c => c.id === obj(p).category); if (!cat || a.comms.protocols.some(x => x.category === cat.id)) return null;
        const ch = C.find(c => lc(c.name) === lc(p.channel)) || null;
        return normProtocol(def, { category: cat.id, name: cat.label, channel: ch ? { id: ch.id, name: ch.name } : channelFor(def, a, related, cat.id), response: def.response_times.some(x => x.id === p.response) ? p.response : cat.response,
          owner: memberOf(a, p.owner) ? p.owner : null, notes: cleanText(p.notes, 300) || cat.notes, ai: true });
      }).filter(Boolean);
      return { suggestions: out.length ? [{ kind: 'protocols', protocols: out }] : [], source: 'ai' };
    }
    if (ask.action === 'agenda') {
      const items = arr(r.agenda).map(x => cleanText(x, 200)).filter(Boolean).slice(0, def.limits.agenda);
      return { suggestions: items.length >= 2 ? [{ kind: 'agenda', target_id: ask.target_id, agenda: items }] : [], source: 'ai' };
    }
    if (ask.action === 'rhythm_check') {
      const ok = new Set(a.rhythm.activities.map(x => x.id));
      const KINDS = ['overlap', 'async', 'purpose', 'owner', 'leadership', 'feedback', 'alignment', 'size'];
      const recs = arr(r.recs).map((x, i) => {
        const kind = KINDS.includes(obj(x).kind) ? x.kind : null; const text = cleanText(x.text); const why = cleanText(x.why); const title = cleanText(x.title, 160);
        if (!kind || !text || !title) return null;
        const aids = arr(x.activity_ids).filter(id => ok.has(id)).slice(0, 4);
        return { id: `ai:${kind}:${aids.join('-') || i}`, kind, title, text, why, activity_ids: aids, fix: kind === 'async' && aids.length === 1 ? 'async' : kind === 'overlap' && aids.length === 2 ? 'combine' : null, state: 'open', edit: '' };
      }).filter(Boolean);
      return { suggestions: recs.length ? [{ kind: 'rhythm_check', check: { at: nowIso(), sig: rhythmSig(def, a), source: 'ai', recs: normRecs(def, recs) } }] : [], source: 'ai' };
    }
    if (ask.action === 'protocol') {
      const t = cleanText(r.text, 6000);
      return { suggestions: t ? [{ kind: 'protocol', text: t }] : [], source: 'ai' };
    }
    if (ask.action === 'review') {
      const areas = def.review.areas.map(x => x.id);
      const list = (xs, p) => arr(xs).map((x, i) => { const t = cleanText(obj(x).text); return t ? R(`${p}:ai${i}`, areas.includes(x.area) ? x.area : 'growth', t, cleanText(x.why)) : null; }).filter(Boolean).slice(0, 5);
      const nx = obj(r.next); const nt = cleanText(nx.text);
      const out = { at: nowIso(), sig: reviewSig(def, a), source: 'ai', working: normRecs(def, list(r.working, 'w')), friction: normRecs(def, list(r.friction, 'f')), improvements: normRecs(def, list(r.improvements, 'i')),
        next: nt ? { text: nt, why: cleanText(nx.why), state: 'open', edit: '' } : null };
      if (!out.working.length && !out.friction.length && !out.improvements.length) return { suggestions: [], source: 'ai' };
      if (!out.next) out.next = reviewLocal(def, a, related).next;
      return { suggestions: [{ kind: 'review', review: out }], source: 'ai' };
    }
    return { suggestions: [], source: 'ai' };
  }
  function assistLocal(def, answers, ask, related) {
    const a = normalize(def, answers);
    if (ask.action === 'protocols') { const p = suggestProtocols(def, a, related); return { suggestions: p.length ? [{ kind: 'protocols', protocols: p }] : [], source: 'local' }; }
    if (ask.action === 'agenda') { const x = a.rhythm.activities.find(v => v.id === ask.target_id); return { suggestions: x ? [{ kind: 'agenda', target_id: x.id, agenda: agendaFor(def, x) }] : [], source: 'local' }; }
    if (ask.action === 'rhythm_check') return { suggestions: [{ kind: 'rhythm_check', check: rhythmCheck(def, a) }], source: 'local' };
    if (ask.action === 'protocol') return { suggestions: [{ kind: 'protocol', text: protocolLocal(def, a, related) }], source: 'local' };
    if (ask.action === 'review') return { suggestions: [{ kind: 'review', review: reviewLocal(def, a, related) }], source: 'local' };
    return { suggestions: [], source: 'local' };
  }

  // ------------------------------------------------------------ the document (team-facing; the review stays private)
  const activityLine = (def, a, x) => ({ id: x.id, name: x.name, frequency: (byId(def.columns, x.column) || {}).label, column: x.column, purpose: x.purpose, timing: x.timing || null, minutes: x.minutes,
    owner: x.owner ? memberLabel(a, x.owner) : null, required: x.required.map(i => memberLabel(a, i)), optional: x.optional.map(i => memberLabel(a, i)),
    format: x.format === 'async' ? 'Asynchronous' : 'Live', channel: x.channel ? x.channel.name : null, prep: x.prep || null, outcome: x.outcome || null, record: x.record || null, agenda: x.agenda.map(g => g.text) });
  function priorities(def, a) {
    const out = [];
    const cm = a.commitment;
    if (cm.practice) out.push({ kind: 'commitment', text: `${(byId(def.commitment.changes, cm.change) || { label: 'Change' }).label}: ${cm.practice}`, owner: cm.owner ? memberLabel(a, cm.owner) : null, date: cm.date || null, outcome: cm.outcome || null });
    if (a.review && a.review.next && a.review.next.state === 'accepted') out.push({ kind: 'next', text: a.review.next.edit || a.review.next.text });
    if (a.review) for (const r of a.review.improvements.filter(x => x.state === 'accepted')) out.push({ kind: 'improvement', text: r.edit || r.text });
    if (a.rhythm.check) for (const r of a.rhythm.check.recs.filter(x => x.state === 'accepted' && !x.fix)) out.push({ kind: 'rhythm', text: r.edit || r.text });
    return out;
  }
  function docData(def, answers, related) {
    const a = normalize(def, answers);
    const st = teamStats(a);
    const members = a.team.members;
    const fnNames = uniq(members.map(m => m.function && m.function.name).filter(Boolean));
    const updated = a.versions.length ? a.versions[a.versions.length - 1].at : null;
    return {
      title: def.output_title, business: businessName(related) || 'Your business', updated_at: updated, generated_at: nowIso(),
      overview: { composition: a.team.composition.map(c => (c === 'other' && a.team.other ? a.team.other : (byId(def.composition, c) || {}).label)).filter(Boolean), active: st.active, planned: st.planned, functions: fnNames, solo: st.solo,
        values: (leadership(related) || { values: [] }).values },
      team: members.map(m => ({ id: m.id, who: memberLabel(a, m.id), name: m.name || null, title: m.title || null, type: (byId(def.member_types, m.type) || {}).label, function: m.function ? m.function.name : null,
        responsibilities: m.responsibilities ? m.responsibilities.split('\n').filter(Boolean) : [], reports_to: m.reports_to ? memberLabel(a, m.reports_to) : null, contact: m.contact || null,
        horizon: m.horizon === 'future' ? 'Future role' : 'Current role', status: m.status === 'planned' ? 'Planned' : 'Active' })),
      protocols: a.comms.protocols.map(p => ({ type: p.name, channel: p.channel ? p.channel.name : null, response: responseLabel(def, p.response, p.response_other), owner: p.owner ? memberLabel(a, p.owner) : null,
        applies: p.applies.length ? p.applies.map(i => memberLabel(a, i)) : ['Everyone'], notes: p.notes || null })),
      boundaries: def.boundaries.filter(b => a.comms.boundaries[b.id]).map(b => ({ label: b.label, text: a.comms.boundaries[b.id] })),
      rhythm: def.columns.map(c => ({ id: c.id, label: c.label, activities: a.rhythm.activities.filter(x => x.column === c.id).map(x => activityLine(def, a, x)) })).filter(c => c.activities.length),
      agendas: a.rhythm.activities.filter(x => x.agenda.length).map(x => ({ name: x.name, frequency: (byId(def.columns, x.column) || {}).label, items: x.agenda.map(g => g.text) })),
      accountability: a.accountability.protocol && a.accountability.protocol.text ? { text: a.accountability.protocol.text, approved: a.accountability.protocol.approved } : (Object.keys(a.accountability.answers).length ? { text: protocolLocal(def, a, related), approved: false } : null),
      escalation: def.escalation.levels.map(l => { const v = a.escalation.levels[l.id]; return { id: l.id, n: l.n, label: l.label, text: l.text, issues: v.issues || null, examples: v.examples ? v.examples.split('\n').filter(Boolean) : [],
        notify: v.notify.map(i => memberLabel(a, i)), channel: v.channel ? v.channel.name : null, timeframe: v.timeframe ? responseLabel(def, v.timeframe, v.timeframe_other) : null, info: v.info || null,
        decider: v.decider ? memberLabel(a, v.decider) : null, followup: v.followup || null }; }),
      template: { intro: def.escalation.template_intro, urgent: def.escalation.urgent_note, items: a.escalation.template.map(t => t.text) },
      priorities: priorities(def, a),
    };
  }
  function docText(def, answers, related) {
    const d = docData(def, answers, related);
    const L = [];
    const H = s => { L.push('', s.toUpperCase(), ''); };
    L.push(d.title, d.business, `Last updated ${(d.updated_at || d.generated_at).slice(0, 10)}`);
    const S = def.document.sections;
    H(`1. ${S[0].label}`); if (d.overview.composition.length) L.push(`Team: ${d.overview.composition.join(', ')}.`); L.push(`${plural(d.overview.active, 'active role')}, ${plural(d.overview.planned, 'planned role')}.`); if (d.overview.functions.length) L.push(`Functions: ${d.overview.functions.join(', ')}.`); if (d.overview.values.length) L.push(`Core values: ${d.overview.values.join(', ')}.`);
    H(`2. ${S[1].label}`); for (const m of d.team) { L.push(`${m.who} · ${m.type} · ${m.status}${m.function ? ` · ${m.function}` : ''}${m.reports_to ? ` · Reports to ${m.reports_to}` : ''}`); for (const r of m.responsibilities) L.push(`  - ${r}`); }
    H(`3. ${S[2].label}`); for (const p of d.protocols) L.push(`${p.type}: ${p.channel || 'channel not set'} · ${p.response}${p.owner ? ` · Owner: ${p.owner}` : ''}${p.notes ? `. ${p.notes}` : ''}`);
    H(`4. ${S[3].label}`); for (const b of d.boundaries) L.push(`${b.label}: ${b.text}`); if (!d.boundaries.length) L.push('To be decided.');
    H(`5. ${S[4].label}`); for (const c of d.rhythm) { L.push(c.label); for (const x of c.activities) L.push(`  - ${x.name} (${x.format}${x.minutes ? `, ${x.minutes} min` : ''}${x.owner ? `, owner: ${x.owner}` : ''})${x.purpose ? `: ${x.purpose}` : ''}`); }
    H(`6. ${S[5].label}`); for (const g of d.agendas) { L.push(`${g.name} (${g.frequency})`); g.items.forEach((t, i) => L.push(`  ${i + 1}. ${t}`)); }
    H(`7. ${S[6].label}`); L.push(d.accountability ? d.accountability.text : 'To be decided.');
    H(`8. ${S[7].label}`); for (const l of d.escalation) { L.push(`Level ${l.n} · ${l.label}: ${l.issues || l.text}`); for (const e of l.examples) L.push(`  - ${e}`); if (l.notify.length) L.push(`  Notify: ${l.notify.join(', ')}${l.channel ? ` via ${l.channel}` : ''}${l.timeframe ? `, ${l.timeframe.toLowerCase()}` : ''}`); if (l.decider) L.push(`  Decides: ${l.decider}`); if (l.info) L.push(`  Include: ${l.info}`); if (l.followup) L.push(`  Follow-up: ${l.followup}`); }
    H(`9. ${S[8].label}`); L.push(d.template.intro); d.template.items.forEach((t, i) => L.push(`  ${i + 1}. ${t}`)); L.push(d.template.urgent);
    H(`10. ${S[9].label}`); for (const p of d.priorities) L.push(`- ${p.text}${p.owner ? ` (${p.owner}${p.date ? `, by ${p.date}` : ''})` : ''}`); if (!d.priorities.length) L.push('To be decided.');
    return L.join('\n');
  }
  // A saved version of the document (kept on each save to the Business Profile; restoring isn't needed: the steps are the source).
  function saveVersion(def, answers, related, note) {
    const a = normalize(def, answers);
    const doc = docData(def, a, related);
    const at = nowIso();
    doc.updated_at = at;
    a.versions.push({ id: newId('v'), at, note: str(note, 200), doc });
    a.versions = a.versions.slice(-def.limits.versions);
    a.published = { at, answers: publishable(def, a) };
    return a;
  }

  // ------------------------------------------------------------ Day 12, status, results, Business Profile
  function validateSubmit(def, answers) {
    const a = normalize(def, answers);
    const s = stepStatus(def, a);
    const missing = [];
    for (const id of ['team', 'comms', 'rhythm', 'accountability', 'escalation']) for (const m of s[id].missing) missing.push({ id, label: m, step: id });
    const cm = a.commitment;
    if (!cm.practice) missing.push({ id: 'commitment', label: 'Name one management practice to implement, eliminate or improve.', step: 'document' });
    if (!cm.change) missing.push({ id: 'commitment', label: 'Choose the intended change.', step: 'document' });
    if (!cm.owner) missing.push({ id: 'commitment', label: 'Choose who is responsible.', step: 'document' });
    if (!cm.date) missing.push({ id: 'commitment', label: 'Set a target date.', step: 'document' });
    return { complete: missing.length === 0, missing };
  }
  function hasAnyAnswer(answers) { const a = obj(answers); return arr(obj(a.team).members).length > 0 || arr(obj(a.comms).protocols).length > 0 || arr(obj(a.rhythm).activities).length > 0; }
  function deriveStatus(answers, submittedAt) { return submittedAt ? 'completed' : hasAnyAnswer(answers) ? 'in_progress' : 'not_started'; }
  function progress(def, answers) {
    const s = stepStatus(def, answers);
    const done = STEPS.filter(id => s[id].complete).length;
    return { answered: done, total: STEPS.length, label: done ? `${done} of ${STEPS.length} steps` : 'Not started' };
  }
  function computeResults(def, answers) {
    const a = normalize(def, answers);
    const st = teamStats(a);
    return { schema_version: SCHEMA_VERSION, members: st.members, protocols: a.comms.protocols.length, activities: a.rhythm.activities.length, label: 'Team Operating System' };
  }
  function resultLabel(results) { return results && results.label ? results.label : null; }
  // For the Business Profile, the Week Two Systems Plan and the Business Operating Playbook. shareable = the team-facing
  // system; private = the owner's review, efficiency findings and conflicts.
  // Only what the member saved to the profile is shared; before the first save there's nothing to share.
  function profileSection(def, answers, related) {
    const cur = normalize(def, answers);
    if (!cur.published) return { shareable: null, private: { review: cur.review, saved: false } };
    const a = normalize(def, Object.assign({}, cur.published.answers, { versions: cur.versions, review: cur.review }));
    const d = docData(def, a, related);
    return {
      shareable: { updated_at: d.updated_at, saved_at: cur.published.at, composition: a.team.composition, solo: isSolo(a),
        team: a.team.members.map(m => ({ id: m.id, name: m.name || null, title: m.title || null, label: memberLabel(a, m.id), type: m.type, function: m.function, reports_to: m.reports_to, role_id: m.role_id, horizon: m.horizon, status: m.status })),
        protocols: d.protocols, boundaries: d.boundaries,
        // Each activity keeps its frequency, duration and participant IDs, so a later Toolkit resource can reuse them.
        rhythm: a.rhythm.activities.map(x => ({ id: x.id, name: x.name, column: x.column, per_month: Math.round(PER_MONTH[x.column] * 100) / 100, minutes: x.minutes, format: x.format, owner: x.owner, required: x.required, optional: x.optional, purpose: x.purpose || null, agenda: x.agenda.map(g => g.text) })),
        accountability_protocol: d.accountability, escalation: d.escalation, escalation_template: d.template.items, priorities: d.priorities,
        commitment: a.commitment.practice ? { practice: a.commitment.practice, change: a.commitment.change, owner: a.commitment.owner ? memberLabel(a, a.commitment.owner) : null, date: a.commitment.date || null, outcome: a.commitment.outcome || null } : null,
        versions: a.versions.map(v => ({ at: v.at, note: v.note })) },
      private: { saved: true, review: cur.review, rhythm_check: a.rhythm.check, rhythm_stats: rhythmStats(def, a), conflicts: conflicts(def, a, related).map(c => c.text), unowned_functions: unownedFunctions(def, a, related).map(f => f.name), team_stats: teamStats(a) },
    };
  }
  function checkDefinition(def) {
    const errs = [];
    if (def.steps.map(s => s.id).join() !== STEPS.join()) errs.push('steps');
    for (const x of def.activities) if (!def.columns.some(c => c.id === x.column)) errs.push(`activity ${x.id} column`);
    for (const c of def.comm_categories) { if (!def.response_times.some(r => r.id === c.response)) errs.push(`category ${c.id} response`); if (!def.default_channels.some(d => d.id === c.fallback)) errs.push(`category ${c.id} fallback`); }
    for (const l of Object.keys(def.escalation.defaults)) if (!def.escalation.levels.some(x => x.id === l)) errs.push(`escalation default ${l}`);
    for (const s of def.accountability.stages) for (const p of s.prompts) if (!p.label) errs.push(`prompt ${s.id}.${p.id} label`);
    if (def.document.sections.length !== 10) errs.push('document sections');
    return errs;
  }

  return { TOOL_ID, SCHEMA_VERSION, STEPS, VIEWS, normalize, seed, newRoles, addRoles, newMember, memberOf, ownerOf, memberLabel, isSolo, teamStats, unownedFunctions, functions, techs, decisions, standards, leadership, processes, sops, teamGaps, businessName,
    channels, addChannel, channelFor, responseLabel, suggestProtocols, normProtocol, library, activityFrom, moveActivity, duplicateActivity, agendaFor, rhythmStats, rhythmCheck, rhythmSig, applyRec, normActivity,
    promptKeys, stageProgress, protocolLocal, accountabilitySig, decisionsByLevel, seedEscalation, conflicts, mentions, stepStatus, reviewFacts, reviewLocal, reviewSig,
    assistValid, assistPrompt, cleanAssist, assistLocal, docData, docText, saveVersion, priorities,
    validateSubmit, hasAnyAnswer, deriveStatus, progress, computeResults, resultLabel, profileSection, checkDefinition, newId, plural, listJoin };
});
