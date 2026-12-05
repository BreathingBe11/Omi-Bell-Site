/* Omi Toolkit · SOP Builder engine (schema version 1).
   Pure functions, browser + server. A member keeps a living SOP library. Each SOP follows one structure (General
   Information · Getting Started · Steps · Decision Rules and Exceptions · Quality and Completion · Maintenance · Supporting
   Materials) and can start from a Day 10 process map, a spoken or written description, an existing document, or a blank
   page. The Transferability Assessment scores five dimensions from what is written (specific text counts, vague or empty
   text doesn't, AI drafts the member hasn't reviewed count for half), separates missing information from weaknesses the
   member's own entries confirm, flags critical gaps and explains what the combination means. Links to the Business Profile
   are kept with the wording they had when linked, so profile changes raise a review notice instead of rewriting an SOP. */
(function (root, factory) {
  const E = factory();
  if (typeof module === 'object' && module.exports) module.exports = E;
  else { root.OmiToolkit = root.OmiToolkit || {}; root.OmiToolkit.engines = root.OmiToolkit.engines || {}; root.OmiToolkit.engines[E.TOOL_ID] = E; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TOOL_ID = 'sop-builder';
  const SCHEMA_VERSION = 1;
  const SID = /^sop_[a-z0-9]{4,12}$/;
  const XID = /^[a-z]{1,3}_[a-z0-9]{3,14}$/;
  const RID = /^[a-z0-9_:-]{1,60}$/;
  const ISO = /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/;
  const DATE = /^\d{4}-\d{2}-\d{2}$/;
  const STATUSES = ['draft', 'in_progress', 'review', 'active', 'needs_update', 'archived'];
  const DIMS = ['clarity', 'ownership', 'decisions', 'quality', 'readiness'];
  const ORIGINS = ['process', 'talk', 'import', 'scratch', 'duplicate'];
  const arr = x => (Array.isArray(x) ? x : []);
  const obj = x => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
  const str = (x, n) => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, n || 300) : '');
  // Multi-line text keeps its line breaks (instructions, pasted documents).
  const txt = (x, n) => (typeof x === 'string' ? x.replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, n || 2000) : '');
  const num = (x, max) => { const n = typeof x === 'string' && x.trim() !== '' ? Number(x) : x; return typeof n === 'number' && isFinite(n) && n >= 0 ? Math.min(Math.round(n), max || 1e5) : null; };
  const uniq = xs => [...new Set(xs)];
  const plural = (n, w, p) => `${n} ${n === 1 ? w : p || `${w}s`}`;
  const listJoin = xs => (xs.length < 3 ? xs.join(' and ') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
  const clone = o => JSON.parse(JSON.stringify(o));
  function hash(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(36); }
  function newId(p) { return `${p}_${Math.random().toString(36).slice(2, 10).padEnd(6, '0')}`; }
  const nowIso = () => new Date().toISOString();
  const today = () => new Date().toISOString().slice(0, 10);
  const lc = s => String(s || '').toLowerCase();

  // ------------------------------------------------------------ Business Profile context
  const profileOf = related => (related && related.profile && related.profile.shareable ? related.profile : null);
  function roles(def, answers, related) {
    const P = profileOf(related);
    const fromP = P ? arr(P.shareable.roles).filter(r => r && !r.archived && r.title).map(r => ({ id: r.id, title: r.title, person: r.owner_name && r.owner_name !== 'Me' ? r.owner_name : null,
      owner: r.arrangement === 'owner', source: 'Role Architect' })) : [];
    const added = arr(obj(obj(answers).added).roles).map(r => ({ id: r.id, title: r.title, person: null, owner: false, source: 'added' }));
    return [...fromP, ...added.filter(r => !fromP.some(p => p.id === r.id))];
  }
  function techs(def, answers, related) {
    const P = profileOf(related);
    const t = P && P.shareable.technology ? arr(P.shareable.technology.technologies).filter(x => x && x.name).map(x => ({ id: x.id, name: x.name, source: 'Tech Model Canvas' })) : [];
    return [...t, ...arr(obj(obj(answers).added).techs).filter(x => !t.some(y => y.id === x.id)).map(x => ({ id: x.id, name: x.name, source: 'added' }))];
  }
  const FALLBACK_FUNCTIONS = [['leadership', 'Leadership & Strategy'], ['sales', 'Sales'], ['marketing', 'Marketing'], ['delivery', 'Client or Product Delivery'], ['finance', 'Finance'],
    ['operations', 'Operations'], ['customer_experience', 'Customer Experience'], ['people', 'People & Human Resources'], ['technology', 'Technology'], ['administration', 'Administration'], ['legal', 'Legal & Compliance']]
    .map(([id, name]) => ({ id, name, owner: null }));
  function functions(def, answers, related) {
    const P = profileOf(related);
    const f = P && P.shareable.business_structure ? arr(P.shareable.business_structure.functions).filter(x => x && x.name && (!x.current || x.current.owner !== 'not_applicable')) : [];
    const base = f.length ? f.map(x => ({ id: x.id, name: x.name, owner: x.current ? x.current.owner : null, source: 'Business Function Map' })) : FALLBACK_FUNCTIONS.map(x => Object.assign({ source: 'default' }, x));
    return [...base, ...arr(obj(obj(answers).added).functions).filter(x => !base.some(y => y.id === x.id)).map(x => ({ id: x.id, name: x.name, owner: null, source: 'added' }))];
  }
  function standards(related) {
    const P = profileOf(related);
    return P && P.shareable.working_standards ? arr(P.shareable.working_standards.standards).filter(s => s && s.name).map(s => ({ id: s.id, name: s.name, text: s.standard || s.text || '', category: s.category || null })) : [];
  }
  function decisionSummary(d) {
    const s = typeof d.standard === 'string' ? d.standard : d.standard && typeof d.standard === 'object' ? (d.standard.text || d.standard.sentence || '') : '';
    return str(s || [d.boundary, d.escalate_when ? `Escalate when ${d.escalate_when}` : ''].filter(Boolean).join('. '), 400);
  }
  function decisions(related) {
    const P = profileOf(related);
    return P && P.shareable.decision_rights ? arr(P.shareable.decision_rights.decisions).filter(d => d && d.name).map(d => ({ id: d.id, name: d.name, role_id: d.role_id || null, level: d.level || null,
      approver: d.approver || null, escalate_when: d.escalate_when || null, escalate_to: d.escalate_to || null, function_id: d.function_id || null, summary: decisionSummary(d) })) : [];
  }
  function processes(related) {
    const P = profileOf(related);
    return P && P.shareable.processes ? arr(P.shareable.processes.processes).filter(p => p && p.id && p.name) : [];
  }
  function processAnalysis(related, pid) {
    const P = profileOf(related);
    const x = P && P.private && P.private.process_analysis;
    return x ? arr(x.processes).find(p => p.id === pid) || null : null;
  }
  function auditGaps(related) {
    const P = profileOf(related);
    const a = P && P.private && P.private.operations_audit;
    return a ? arr(a.gaps) : [];
  }

  // ------------------------------------------------------------ normalize
  // Who does something: you, a role (with the title it had when linked), or a named person.
  function normWho(w) {
    const x = obj(w);
    if (x.kind === 'me') return { kind: 'me' };
    if (x.kind === 'role' && RID.test(x.id || '')) return { kind: 'role', id: x.id, label: str(x.label, 120) };
    if (x.kind === 'person' && str(x.name, 80)) return { kind: 'person', name: str(x.name, 80) };
    return {};
  }
  const hasWho = w => !!(w && w.kind);
  const normRef = (r, keys) => { const x = obj(r); if (!RID.test(x.id || '') || !str(x.name, 160)) return null; const o = { id: x.id, name: str(x.name, 160) }; for (const k of keys || []) o[k] = str(x[k], 1200); return o; };
  const refs = (xs, keys, n) => { const out = []; for (const r of arr(xs)) { const o = normRef(r, keys); if (o && !out.some(y => y.id === o.id)) out.push(o); } return out.slice(0, n || 30); };
  const url = u => { const s = str(u, 600); return /^https?:\/\/[^\s<>"']+$/i.test(s) ? s : ''; };
  const links = (xs, n) => arr(xs).map(l => ({ id: XID.test(obj(l).id || '') ? l.id : newId('l'), label: str(obj(l).label, 120), url: url(obj(l).url), kind: ['document', 'template', 'checklist', 'video', 'screenshot', 'link'].includes(obj(l).kind) ? l.kind : 'link' }))
    .filter(l => l.url || l.label).slice(0, n);
  const STEP_FIELDS = ['title', 'instructions', 'who', 'techs', 'output', 'resources', 'minutes', 'decision', 'quality', 'handoff', 'links'];
  function normStep(def, s) {
    const x = obj(s);
    return { id: XID.test(x.id || '') ? x.id : newId('st'), title: str(x.title, 160), instructions: txt(x.instructions, 3000), who: normWho(x.who), techs: refs(x.techs, [], 12),
      output: txt(x.output, 600), resources: txt(x.resources, 800), minutes: num(x.minutes, 2400), decision: txt(x.decision, 1200), quality: txt(x.quality, 800), handoff: txt(x.handoff, 800),
      links: links(x.links, def.limits.links_per_step), src: ['process', 'talk', 'import', 'ai', 'duplicate'].includes(x.src) ? x.src : null,
      ai: uniq(arr(x.ai).filter(f => STEP_FIELDS.includes(f))), source_step: str(x.source_step, 40) || null };
  }
  function content(def, s) {
    const x = obj(s);
    const g = obj(x.general); const st = obj(x.start); const r = obj(x.rules); const q = obj(x.quality); const m = obj(x.maint);
    const fn = normRef(g.function);
    const pr = obj(g.process);
    return {
      general: { title: str(g.title, 140), purpose: txt(g.purpose, 1200), scope: txt(g.scope, 1200), function: fn,
        process: RID.test(pr.id || '') ? { id: pr.id, name: str(pr.name, 160), version: pr.version === 'future' ? 'future' : pr.version === 'unmapped' ? 'unmapped' : 'current' } : null,
        owner: normWho(g.owner), roles: arr(g.roles).map(normWho).filter(hasWho).slice(0, 20), future: normWho(g.future) },
      start: { trigger: txt(st.trigger, 800), prereqs: txt(st.prereqs, 1200), resources: txt(st.resources, 1200), techs: refs(st.techs, [], 20), access: txt(st.access, 1200),
        no_tech: st.no_tech === true, no_access: st.no_access === true },
      steps: arr(x.steps).slice(0, def.limits.steps).map(y => normStep(def, y)),
      rules: { cannot_follow: txt(r.cannot_follow, 1200), exceptions: txt(r.exceptions, 1200), approver: normWho(r.approver), escalate_when: txt(r.escalate_when, 1200), escalate_to: normWho(r.escalate_to),
        independent: txt(r.independent, 1200), decisions: refs(r.decisions, ['summary'], 12) },
      quality: { success: txt(q.success, 1200), standards: refs(q.standards, ['text'], 12), verify: txt(q.verify, 1200), confirmer: normWho(q.confirmer), next: txt(q.next, 800), record: txt(q.record, 600) },
      maint: { maintainer: normWho(m.maintainer), review: def.review_cycles.some(c => c.id === m.review) ? m.review : def.default_review, triggers: txt(m.triggers, 800),
        last_reviewed: DATE.test(m.last_reviewed || '') ? m.last_reviewed : null, change_note: txt(m.change_note, 600) },
      materials: links(x.materials, def.limits.attachments),
    };
  }
  const CONTENT_KEYS = ['general', 'start', 'steps', 'rules', 'quality', 'maint', 'materials'];
  function normSop(def, s, i) {
    const x = obj(s);
    const c = content(def, x);
    const v = obj(x.version);
    const h = obj(x.handoff);
    return Object.assign({ id: x.id, code: /^SOP-\d{3,4}$/.test(x.code || '') ? x.code : null, origin: ORIGINS.includes(x.origin) ? x.origin : 'scratch',
      status: STATUSES.includes(x.status) ? x.status : 'draft', tested: x.tested === true, tested_at: ISO.test(x.tested_at || '') ? x.tested_at : null,
      created_at: ISO.test(x.created_at || '') ? x.created_at : nowIso(), updated_at: ISO.test(x.updated_at || '') ? x.updated_at : null,
      version: { major: num(v.major, 999) || 0, minor: num(v.minor, 999) === null ? 1 : num(v.minor, 999) } }, c, {
      source: x.source && obj(x.source).text ? { kind: x.source.kind === 'talk' ? 'talk' : 'import', name: str(x.source.name, 160), text: txt(x.source.text, def.limits.source_chars), at: ISO.test(x.source.at || '') ? x.source.at : nowIso() } : null,
      src: Object.fromEntries(Object.entries(obj(x.src)).filter(([k, v2]) => /^[a-z_.]{3,40}$/.test(k) && typeof v2 === 'string').slice(0, 40).map(([k, v2]) => [k, str(v2, 80)])),
      ai: Object.fromEntries(Object.entries(obj(x.ai)).filter(([k, v2]) => /^[a-z_.]{3,40}$/.test(k) && v2 === true).slice(0, 40)),
      followups: arr(x.followups).map(f => ({ id: XID.test(obj(f).id || '') ? f.id : newId('q'), q: str(f.q, 300), field: str(f.field, 40), step_id: XID.test(f.step_id || '') ? f.step_id : null,
        state: ['open', 'answered', 'skipped'].includes(f.state) ? f.state : 'open' })).filter(f => f.q).slice(0, 12),
      issues: arr(x.issues).map(f => ({ kind: ['missing', 'conflict', 'outdated', 'note'].includes(obj(f).kind) ? f.kind : 'note', text: str(f.text, 400) })).filter(f => f.text).slice(0, 20),
      assessments: arr(x.assessments).map(a => ({ at: ISO.test(obj(a).at || '') ? a.at : null, overall: num(a.overall, 100), band: str(a.band, 40),
        scores: Object.fromEntries(DIMS.map(d => [d, num(obj(a.scores)[d], 100) || 0])), critical: num(a.critical, 99) || 0 })).filter(a => a.at && a.overall !== null).slice(-def.limits.assessments),
      handoff: { answers: Object.fromEntries(def.handoff.questions.filter(q => def.handoff.answers.some(o => o.id === obj(h.answers)[q.id])).map(q => [q.id, h.answers[q.id]])),
        notes: txt(h.notes, 2000), tester: str(h.tester, 80), improvements: txt(h.improvements, 1200), at: ISO.test(h.at || '') ? h.at : null },
      versions: arr(x.versions).filter(y => obj(y).content).map(y => ({ id: XID.test(y.id || '') ? y.id : newId('v'), n: str(y.n, 12), at: ISO.test(y.at || '') ? y.at : nowIso(), note: str(y.note, 300), content: content(def, y.content) })).slice(-def.limits.versions),
      acks: Object.fromEntries(Object.entries(obj(x.acks)).filter(([k, v2]) => /^[a-z]+:[a-z0-9_:-]{1,60}$/.test(k) && typeof v2 === 'string').slice(0, 80)),
      ai_note: x.ai_note && str(obj(x.ai_note).text, 1600) ? { sig: str(x.ai_note.sig, 40), text: str(x.ai_note.text, 1600) } : null,
      draft_from: x.draft_from === 'ai' ? 'ai' : null });
  }
  function normalize(def, answers) {
    const a = obj(answers);
    const seen = new Set();
    const sops = [];
    for (const s of arr(a.sops)) { if (!SID.test(obj(s).id || '') || seen.has(s.id)) continue; seen.add(s.id); sops.push(normSop(def, s)); if (sops.length >= def.limits.sops) break; }
    // Stable SOP numbers: keep each one's number, give new ones the next free number.
    const used = new Set(sops.map(s => s.code).filter(Boolean));
    let next = 1;
    for (const s of sops) { if (s.code && sops.filter(y => y.code === s.code).length === 1) continue; while (used.has(`SOP-${String(next).padStart(3, '0')}`)) next++; s.code = `SOP-${String(next).padStart(3, '0')}`; used.add(s.code); }
    const ad = obj(a.added);
    const added = (xs, key) => arr(xs).filter(x => XID.test(obj(x).id || '') && str(x[key], 120)).map(x => ({ id: x.id, [key]: str(x[key], 120) })).slice(0, def.limits.added);
    const d11 = obj(a.day11);
    const dr = obj(a.draft);
    return { view: ['library', 'create', 'talk', 'import', 'process', 'sop', 'done'].includes(a.view) ? a.view : 'library', tab: a.tab === 'needs' ? 'needs' : 'library',
      active: sops.some(s => s.id === a.active) ? a.active : null, sops,
      added: { roles: added(ad.roles, 'title'), techs: added(ad.techs, 'name'), functions: added(ad.functions, 'name'), processes: added(ad.processes, 'name') },
      day11: sops.some(s => s.id === d11.sop_id) ? { sop_id: d11.sop_id, at: ISO.test(d11.at || '') ? d11.at : null } : null,
      draft: dr.kind === 'talk' || dr.kind === 'import' ? { kind: dr.kind, text: txt(dr.text, def.limits.source_chars), name: str(dr.name, 160) } : null };
  }
  const sopOf = (a, id) => a.sops.find(s => s.id === id) || null;
  const versionLabel = s => `v${s.version.major}.${s.version.minor}`;

  // ------------------------------------------------------------ who, labels
  function whoText(def, answers, related, w) {
    const x = obj(w);
    if (x.kind === 'me') { const P = profileOf(related); return P && P.business && P.business.owner_name ? P.business.owner_name : 'You (business owner)'; }
    if (x.kind === 'role') return x.label || ((roles(def, answers, related).find(r => r.id === x.id) || {}).title) || 'A role';
    if (x.kind === 'person') return x.name;
    return '';
  }
  const whoKey = w => (w && w.kind === 'me' ? 'me' : w && w.kind === 'role' ? `r:${w.id}` : w && w.kind === 'person' ? `p:${lc(w.name)}` : null);
  function roleWho(def, answers, related, id) { const r = roles(def, answers, related).find(x => x.id === id); return r ? { kind: 'role', id: r.id, label: r.title } : {}; }
  // Every distinct person or role in the SOP (owner, listed roles, steps).
  function responsible(def, s) {
    const ws = [...s.general.roles, ...s.steps.map(x => x.who)].filter(hasWho);
    const out = []; for (const w of ws) if (!out.some(y => whoKey(y) === whoKey(w))) out.push(w);
    return out;
  }
  // Match free text (from a process outline, a description or a document) to the member's roles.
  function matchWho(def, answers, related, text) {
    const t = str(text, 160); if (!t) return {};
    if (/^(you|me|i|myself|the owner|owner|business owner|you \(business owner\)|ceo|founder)$/i.test(t)) return { kind: 'me' };
    const r = roles(def, answers, related).find(x => lc(x.title) === lc(t) || (t.length > 3 && lc(x.title).includes(lc(t))) || lc(t).includes(lc(x.title)));
    if (r) return { kind: 'role', id: r.id, label: r.title };
    return { kind: 'person', name: t.slice(0, 80) };
  }
  function matchTechs(def, answers, related, names) {
    const T = techs(def, answers, related);
    const out = [];
    for (const n of arr(names)) { const t = T.find(x => lc(x.name) === lc(n)) || T.find(x => lc(n).includes(lc(x.name)) || lc(x.name).includes(lc(n))); if (t) { if (!out.some(y => y.id === t.id)) out.push({ id: t.id, name: t.name }); } }
    return out;
  }
  function stepTechsMissing(def, answers, related, names) { const T = techs(def, answers, related); return arr(names).filter(n => !T.some(x => lc(x.name) === lc(n) || lc(n).includes(lc(x.name)) || lc(x.name).includes(lc(n)))); }
  function addTech(def, a, name) {
    const n = str(name, 120); if (!n) return null;
    const ex = a.added.techs.find(t => lc(t.name) === lc(n)); if (ex) return { id: ex.id, name: ex.name };
    const t = { id: newId('xt'), name: n }; a.added.techs.push(t); return { id: t.id, name: t.name };
  }
  function addRole(def, a, title) {
    const n = str(title, 120); if (!n) return null;
    const ex = a.added.roles.find(t => lc(t.title) === lc(n)); if (ex) return { kind: 'role', id: ex.id, label: ex.title };
    const t = { id: newId('xr'), title: n }; a.added.roles.push(t); return { kind: 'role', id: t.id, label: t.title };
  }
  function addFunction(def, a, name) {
    const n = str(name, 120); if (!n) return null;
    const ex = a.added.functions.find(t => lc(t.name) === lc(n)); if (ex) return { id: ex.id, name: ex.name };
    const t = { id: newId('xf'), name: n }; a.added.functions.push(t); return { id: t.id, name: t.name };
  }
  // A process the member hasn't mapped in the Business Process Mapper yet. Kept with their SOPs (never written into Day 10).
  function addProcess(def, a, name) {
    const n = str(name, 160); if (!n) return null;
    const ex = a.added.processes.find(t => lc(t.name) === lc(n)); if (ex) return { id: ex.id, name: ex.name, version: 'unmapped' };
    const t = { id: newId('xp'), name: n }; a.added.processes.push(t); return { id: t.id, name: t.name, version: 'unmapped' };
  }

  // ------------------------------------------------------------ creating SOPs
  function blank(def, origin) {
    const t = nowIso();
    return normSop(def, { id: newId('sop'), origin: origin || 'scratch', status: 'draft', created_at: t, updated_at: t, version: { major: 0, minor: 1 },
      maint: { review: def.default_review }, steps: [] });
  }
  function newSop(def, answers, related, origin) {
    const s = blank(def, origin);
    return s;
  }
  const isWork = s => ['action', 'decision', 'approval', 'handoff', 'automation', 'quality', 'waiting'].includes(s.type);
  // Option A: turn a Day 10 process outline into an editable SOP draft. A process map shows how work moves;
  // the SOP explains how it gets done, so instructions start from the member's own step notes, never invented detail.
  function fromProcess(def, answers, related, pid, version) {
    const a = normalize(def, answers);
    const p = processes(related).find(x => x.id === pid);
    if (!p) return null;
    const outline = p.sop && (version === 'future' ? p.sop.future : p.sop.current) || (p.sop && (p.sop.current || p.sop.future));
    const s = blank(def, 'process');
    const src = 'Business Process Mapper';
    s.general.title = p.name;
    s.general.process = { id: p.id, name: p.name, version: outline && outline.version === 'future' ? 'future' : 'current' };
    s.src['general.process'] = src;
    if (p.function && p.function.id) {
      const f = functions(def, a, related).find(x => x.id === p.function.id) || { id: p.function.id, name: p.function.name };
      s.general.function = { id: f.id, name: f.name }; s.src['general.function'] = src;
    }
    if (outline && outline.purpose) { s.general.purpose = outline.purpose; s.src['general.purpose'] = src; }
    const owner = matchWho(def, a, related, p.owner || (outline && outline.owner));
    if (hasWho(owner)) { s.general.owner = owner; s.src['general.owner'] = owner.kind === 'role' ? 'Role Architect' : src; }
    if (p.trigger || (outline && outline.trigger)) { s.start.trigger = p.trigger || outline.trigger; s.src['start.trigger'] = src; }
    if (p.outcome || (outline && outline.outcome)) { s.quality.success = p.outcome || outline.outcome; s.src['quality.success'] = src; }
    const steps = outline ? arr(outline.steps).filter(isWork) : [];
    const D = decisions(related);
    const S = standards(related);
    s.steps = steps.map((x, i) => {
      const who = x.type === 'automation' || x.automated ? {} : matchWho(def, a, related, x.responsible);
      const pathText = arr(x.paths).filter(p2 => p2.to).map(p2 => `${p2.label ? `If ${p2.label.replace(/^if\s+/i, '')}: ` : ''}go to “${p2.to}”`).join('. ');
      const dec = D.find(d => d.name === x.decision);
      return normStep(def, { title: x.name, instructions: x.description || '', who, techs: matchTechs(def, a, related, x.technology),
        output: x.outputs || '', resources: x.inputs || '', quality: x.completion || (x.type === 'quality' ? 'Check the work against the standard before moving on.' : ''),
        decision: [x.type === 'approval' ? 'This step needs an approval before the work continues.' : '', dec ? `Decision rights: ${dec.name}${dec.summary ? ` (${dec.summary})` : ''}.` : x.decision ? `Decision: ${x.decision}.` : '', pathText].filter(Boolean).join(' '),
        src: 'process', source_step: x.id });
    });
    // Handoffs: where the next step is done by someone else, say who receives the work.
    s.steps.forEach((x, i) => { const n = s.steps[i + 1]; if (n && hasWho(x.who) && hasWho(n.who) && whoKey(x.who) !== whoKey(n.who) && !x.handoff) x.handoff = `Pass the work to ${whoText(def, a, related, n.who)} for “${n.title}”.`; });
    // Technology, roles, decision rights and standards linked to the process.
    s.start.techs = matchTechs(def, a, related, outline ? outline.technology : []);
    if (s.start.techs.length) s.src['start.techs'] = 'Tech Model Canvas';
    s.general.roles = responsible(def, s);
    if (s.general.roles.length) s.src['general.roles'] = src;
    const decIds = uniq(steps.map(x => x.decision).filter(Boolean));
    s.rules.decisions = D.filter(d => decIds.includes(d.name)).map(d => ({ id: d.id, name: d.name, summary: d.summary }));
    if (s.rules.decisions.length) s.src['rules.decisions'] = 'Decision Rights';
    const stdNames = uniq([...(outline ? arr(outline.standards) : [])]);
    s.quality.standards = S.filter(x => stdNames.includes(x.name)).map(x => ({ id: x.id, name: x.name, text: x.text }));
    if (s.quality.standards.length) s.src['quality.standards'] = 'Working Standards';
    if (outline && outline.kind === 'proposed') s.issues.push({ kind: 'note', text: 'Built from your proposed future-state design, which isn’t implemented yet. Keep this SOP in Draft until the new way is in place.' });
    return normSop(def, s);
  }

  // Option B (without AI): read a spoken or written description into steps, roles, technology and decision points.
  function splitClauses(text) {
    const t = String(text || '').replace(/\r/g, '').replace(/…/g, '...');
    // Numbered or bulleted lines are steps as written.
    const lines = t.split('\n').map(l => l.trim()).filter(Boolean);
    const listed = lines.filter(l => /^(\d+[.)]|[-*•–])\s+/.test(l));
    if (listed.length >= 2) return listed.map(l => l.replace(/^(\d+[.)]|[-*•–])\s+/, '').trim());
    const sentences = t.replace(/\n+/g, ' ').split(/(?<=[.!?])\s+/).map(x => x.trim()).filter(Boolean);
    const out = [];
    for (const s of sentences) {
      const parts = s.replace(/[.!?]+$/, '')
        .split(/,?\s+(?:and then|then|after that|afterwards|next|once that'?s done|once that is done|finally|and finally)\s+|;\s*|,\s+and\s+(?=[a-z]+\s)|,\s+(?=(?:i|we|they|she|he|you)\s)|,\s+(?=[a-z]+\s+(?:a|an|the|them|their|our|my|it|in|to)\b)/i)
        .map(x => x.trim()).filter(x => x.length > 2);
      out.push(...parts);
    }
    return out;
  }
  const TRIGGER = /^(?:every time|each time|whenever|when(?:ever)?|once|as soon as|after)\s+([^,]+),\s*(.*)$/i;
  const capFirst = s => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
  function cleanStepText(def, c) {
    let t = c.replace(/^(?:and|so|then|also)\s+/i, '').replace(/^(?:i|we|they|she|he|you)\s+(?:usually\s+|always\s+|typically\s+|normally\s+|will\s+|then\s+|just\s+)?/i, '');
    t = t.replace(/^(?:go(?:es)? into|log into|open up)\s+/i, 'Open ');
    const verb = (t.split(/\s+/)[0] || '').toLowerCase().replace(/s$/, '');
    if (def.action_verbs.includes(verb) && /s$/.test(t.split(/\s+/)[0] || '') && !/ss$/.test(t.split(/\s+/)[0])) t = verb + t.slice(t.split(/\s+/)[0].length);
    return capFirst(t.trim());
  }
  function techNamesIn(def, answers, related, text) {
    const names = [...techs(def, answers, related).map(t => t.name), ...def.talk_tech_names];
    const out = [];
    for (const n of names) { const re = new RegExp(`(^|[^a-z0-9])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`, 'i'); if (re.test(text) && !out.some(o => lc(o) === lc(n))) out.push(n); }
    return out;
  }
  function rolesIn(def, answers, related, text) {
    return roles(def, answers, related).filter(r => new RegExp(`\\b${r.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(text));
  }
  function fromTalk(def, answers, related, text) {
    const a = normalize(def, answers);
    const raw = txt(text, def.limits.source_chars);
    const s = blank(def, 'talk');
    s.source = { kind: 'talk', name: '', text: raw, at: nowIso() };
    let clauses = splitClauses(raw);
    const first = clauses[0] || '';
    const m = TRIGGER.exec(first);
    const lead = /^(?:every time|each time|whenever|when(?:ever)?|once|as soon as|after)\s+(.+)$/i.exec(first);
    if (m) { s.start.trigger = `${capFirst(m[1].trim())}.`; clauses[0] = m[2]; if (!m[2].trim()) clauses = clauses.slice(1); }
    else if (lead && clauses.length > 1) { s.start.trigger = `${capFirst(lead[1].trim())}.`; clauses = clauses.slice(1); }
    if (s.start.trigger) s.src['start.trigger'] = 'Your description';
    const speakerMe = /\b(i|my|me)\b/i.test(raw);
    const knownRoles = rolesIn(def, a, related, raw);
    const owner = speakerMe ? { kind: 'me' } : knownRoles[0] ? { kind: 'role', id: knownRoles[0].id, label: knownRoles[0].title } : {};
    s.steps = clauses.filter(c => c.trim().length > 2).slice(0, def.limits.steps).map(c => {
      const title = cleanStepText(def, c).replace(/[.]+$/, '');
      const names = techNamesIn(def, a, related, c);
      const roleHit = rolesIn(def, a, related, c)[0];
      const who = roleHit ? { kind: 'role', id: roleHit.id, label: roleHit.title } : /^\s*(?:i|we)\b/i.test(c) || speakerMe ? (owner.kind ? owner : {}) : {};
      const decision = /\b(if|unless|depending on|in case|otherwise|either)\b/i.test(c) ? capFirst(c.trim()) : '';
      const st = normStep(def, { title: title.length > 90 ? `${title.slice(0, title.lastIndexOf(' ', 88)).trim()}…` : title, instructions: title.length > 90 ? `${title}.` : '', who, techs: matchTechs(def, a, related, names), decision, src: 'talk' });
      st._tech = names;
      return st;
    });
    // Tools mentioned that aren't in the Tech Model Canvas are added as the member's own (they can remove them).
    for (const st of s.steps) { for (const n of stepTechsMissing(def, a, related, st._tech)) { const t = addTech(def, a, n); if (t && !st.techs.some(x => x.id === t.id)) st.techs.push(t); } delete st._tech; }
    s.start.techs = []; for (const st of s.steps) for (const t of st.techs) if (!s.start.techs.some(x => x.id === t.id)) s.start.techs.push(t);
    if (s.start.techs.length) s.src['start.techs'] = 'Your description';
    if (hasWho(owner)) { s.general.owner = owner; s.src['general.owner'] = 'Your description'; }
    s.general.roles = responsible(def, s);
    s.general.title = guessTitle(def, s, raw);
    s.followups = followupsFor(def, a, related, s);
    return { sop: normSop(def, s), added: a.added };
  }
  function guessTitle(def, s, raw) {
    const m = /(?:new|a)\s+(client|customer|order|hire|employee|lead|project|invoice|booking|refund|request|student|member|patient)/i.exec(raw);
    if (m) {
      const noun = m[1].toLowerCase();
      const verb = { client: 'Onboard', customer: 'Onboard', hire: 'Onboard', employee: 'Onboard', student: 'Onboard', member: 'Onboard', patient: 'Onboard', order: 'Fulfill', lead: 'Follow up on', project: 'Start', invoice: 'Send', booking: 'Confirm', refund: 'Process', request: 'Handle' }[noun];
      return `${verb} a new ${noun}`;
    }
    return s.steps[0] ? s.steps[0].title.slice(0, 80) : 'New procedure';
  }
  // Targeted follow-up questions for what someone else would need that the description didn't say.
  function followupsFor(def, a, related, s) {
    const q = [];
    const add = (id, text, field, stepId) => { if (q.length < 6) q.push({ id: newId('q'), q: text, field, step_id: stepId || null, state: 'open' }); };
    if (!s.general.purpose) add('purpose', 'In a sentence, what does this procedure achieve, and for whom?', 'general.purpose');
    if (!s.start.trigger) add('trigger', 'What starts this procedure? (an email, a signed contract, a date…)', 'start.trigger');
    const unowned = s.steps.filter(x => !hasWho(x.who));
    if (unowned.length) add('who', `Who does ${unowned.length === s.steps.length ? 'these steps' : `“${unowned[0].title}”`}? Name a role if you can.`, 'step.who', unowned[0].id);
    else if (s.steps.length && s.steps.every(x => x.who.kind === 'me')) add('delegate', 'Today you do every step. Which role or person could eventually do this instead of you?', 'delegate');
    if (!s.steps.some(x => x.decision)) add('exceptions', 'What usually goes wrong, and what should someone do when it does?', 'rules.cannot_follow');
    if (!s.quality.success) add('success', 'How do you know it’s done well? What does the client or the next person see?', 'quality.success');
    if (s.start.techs.length && !s.start.access) add('access', `What logins or permissions does someone need for ${listJoin(s.start.techs.slice(0, 3).map(t => t.name))}?`, 'start.access');
    else if (!s.start.techs.length && !s.start.no_tech) add('tech', 'Which tools or software do you use for this, if any?', 'start.techs_text');
    return q;
  }
  // Apply a follow-up answer to its field (the member can still edit it in the SOP).
  function answerFollowup(def, answers, related, sid, qid, text) {
    const a = normalize(def, answers);
    const s = sopOf(a, sid); if (!s) return a;
    const f = s.followups.find(x => x.id === qid); if (!f) return a;
    const t = txt(text, 1200);
    if (!t) { f.state = 'skipped'; return normalize(def, a); }
    f.state = 'answered';
    const set = (path, v) => { const [sec, key] = path.split('.'); s[sec][key] = s[sec][key] ? `${s[sec][key]}\n${v}` : v; s.src[path] = 'Your answer'; };
    if (f.field === 'step.who' || f.field === 'delegate') {
      const w = matchWho(def, a, related, t);
      if (f.field === 'delegate') { s.general.future = w; s.src['general.future'] = 'Your answer'; }
      else s.steps.filter(x => !hasWho(x.who)).forEach(x => { x.who = w; });
      if (w.kind === 'person' && f.field === 'step.who') { const r = roles(def, a, related).find(x => lc(t).includes(lc(x.title))); if (r) s.steps.forEach(x => { if (x.who.kind === 'person' && x.who.name === w.name) x.who = { kind: 'role', id: r.id, label: r.title }; }); }
      s.general.roles = responsible(def, s);
    } else if (f.field === 'start.techs_text') {
      const names = uniq([...techNamesIn(def, a, related, t), ...t.split(/,|\band\b/).map(x => str(x, 60)).filter(x => x && x.length < 40 && !/^(no|none|nothing)$/i.test(x))]);
      if (/^(no|none|nothing)\b/i.test(t)) s.start.no_tech = true;
      for (const n of names.slice(0, 8)) { const m = matchTechs(def, a, related, [n])[0] || addTech(def, a, n); if (m && !s.start.techs.some(x => x.id === m.id)) s.start.techs.push(m); }
    } else if (/^(general|start|rules|quality|maint)\.[a-z_]+$/.test(f.field)) set(f.field, t);
    return normalize(def, a);
  }

  // Option C (without AI): reorganize an existing document into the SOP structure.
  const HEADS = [
    ['general.title', /^(title|sop|procedure name|name)\b/i], ['general.purpose', /^(purpose|objective|goal|why)\b/i], ['general.scope', /^(scope|applies to|coverage)\b/i],
    ['general.owner', /^(owner|process owner|accountable)\b/i], ['general.roles', /^(roles?|responsibilit|who)\b/i], ['start.trigger', /^(trigger|when to use|when|start)\b/i],
    ['start.prereqs', /^(prerequisites?|before you (begin|start)|requirements?)\b/i], ['start.resources', /^(resources|materials needed|what you need|inputs?|information needed)\b/i],
    ['start.techs', /^(tools?|technology|software|systems?)\b/i], ['start.access', /^(access|permissions?|logins?)\b/i], ['steps', /^(steps?|procedure|process|instructions?|how to)\b/i],
    ['rules.exceptions', /^(exceptions?|edge cases?|special cases?)\b/i], ['rules.escalate_when', /^(escalat|problems?|troubleshoot|issues?)\b/i],
    ['quality.success', /^(success|definition of done|done when|outcome|expected result)\b/i], ['quality.verify', /^(quality|checks?|verification|checklist|review)\b/i],
    ['quality.record', /^(records?|documentation|logging|where to record)\b/i], ['maint.triggers', /^(maintenance|updates?|revision|version)\b/i],
  ];
  function headingOf(line) {
    const l = line.replace(/^#+\s*/, '').replace(/[:：]\s*$/, '').replace(/^\d+(\.\d+)*[.)]?\s+(?=[A-Za-z])/, '').trim();
    if (l.length > 60 || l.split(/\s+/).length > 7) return null;
    const isHead = /^#+\s/.test(line) || /[:：]\s*$/.test(line) || (/^[A-Z][A-Za-z &/-]+$/.test(l) && l.split(/\s+/).length <= (/^\d+[.)]\s/.test(line) ? 2 : 3) && l === l.replace(/[.]$/, ''));
    if (!isHead) return null;
    const h = HEADS.find(([, re]) => re.test(l));
    return h ? h[0] : null;
  }
  function fromImport(def, answers, related, text, name) {
    const a = normalize(def, answers);
    const raw = txt(text, def.limits.source_chars);
    const s = blank(def, 'import');
    s.source = { kind: 'import', name: str(name, 160), text: raw, at: nowIso() };
    const lines = raw.split('\n').map(l => l.trim());
    const buckets = {}; let cur = null; const loose = [];
    for (const l of lines) {
      if (!l) continue;
      const inline = /^([A-Za-z][A-Za-z &/-]{2,40})[:：]\s+(.+)$/.exec(l);
      const h = headingOf(l);
      if (h) { cur = h; buckets[cur] = buckets[cur] || []; continue; }
      if (inline) { const k = headingOf(`${inline[1]}:`); if (k && k !== 'steps') { (buckets[k] = buckets[k] || []).push(inline[2]); continue; } }
      if (cur) buckets[cur].push(l); else loose.push(l);
    }
    const join = k => (buckets[k] || []).map(x => x.replace(/^[-*•–]\s+/, '')).join('\n');
    const title0 = (lines.find(l => l) || '').replace(/^#+\s*/, '').replace(/^(sop|standard operating procedure)[:\s-]*/i, '').trim();
    s.general.title = str(join('general.title') || (title0.length <= 80 && !/^\d+[.)]/.test(title0) ? title0 : '') || str(name, 80).replace(/\.[a-z0-9]+$/i, ''), 140);
    for (const k of ['general.purpose', 'general.scope', 'start.trigger', 'start.prereqs', 'start.resources', 'start.access', 'rules.exceptions', 'rules.escalate_when', 'quality.success', 'quality.verify', 'quality.record', 'maint.triggers']) {
      const v = join(k); if (v) { const [sec, key] = k.split('.'); s[sec][key] = txt(v, 1200); s.src[k] = 'Your document'; }
    }
    const ownerText = join('general.owner'); if (ownerText) { s.general.owner = matchWho(def, a, related, ownerText.split('\n')[0]); s.src['general.owner'] = 'Your document'; }
    let stepLines = buckets.steps || [];
    if (!stepLines.length) stepLines = loose.filter(l => /^(\d+[.)]|[-*•–])\s+/.test(l));
    if (!stepLines.length) stepLines = loose.slice(title0 && loose[0] === title0 ? 1 : 0);
    const steps = [];
    for (const l of stepLines) {
      const isNew = /^(\d+[.)]|step\s+\d+[:.)-]?|[-*•–])\s*/i.test(l) || !steps.length;
      const body = l.replace(/^(\d+[.)]|step\s+\d+[:.)-]?|[-*•–])\s*/i, '').trim();
      if (!body) continue;
      if (isNew) steps.push({ title: body, more: [] }); else steps[steps.length - 1].more.push(body);
    }
    s.steps = steps.slice(0, def.limits.steps).map(x => {
      const long = x.title.length > 90;
      const title = long ? `${x.title.slice(0, x.title.lastIndexOf(' ', 80) > 20 ? x.title.lastIndexOf(' ', 80) : 80).trim()}…` : x.title.replace(/[.]+$/, '');
      const names = techNamesIn(def, a, related, [x.title, ...x.more].join(' '));
      const r = rolesIn(def, a, related, [x.title, ...x.more].join(' '))[0];
      return normStep(def, { title, instructions: [long ? x.title : '', ...x.more].filter(Boolean).join('\n'), techs: matchTechs(def, a, related, names), who: r ? { kind: 'role', id: r.id, label: r.title } : {},
        decision: /\b(if|unless|otherwise|in case)\b/i.test([x.title, ...x.more].join(' ')) ? x.more.concat([x.title]).find(y => /\b(if|unless|otherwise|in case)\b/i.test(y)) : '', src: 'import' });
    });
    const toolText = join('start.techs');
    const mentioned = techNamesIn(def, a, related, raw);
    s.start.techs = matchTechs(def, a, related, uniq([...mentioned, ...toolText.split(/\n|,/).map(x => str(x, 60)).filter(Boolean)]));
    if (s.start.techs.length) s.src['start.techs'] = 'Your document';
    s.general.roles = responsible(def, s);
    if (!hasWho(s.general.owner)) { const r = rolesIn(def, a, related, join('general.roles') || raw)[0]; if (r) { s.general.roles = [...s.general.roles, { kind: 'role', id: r.id, label: r.title }].filter((w, i, xs) => xs.findIndex(y => whoKey(y) === whoKey(w)) === i); } }
    s.issues = importIssues(def, a, related, s, raw);
    return { sop: normSop(def, s), added: a.added };
  }
  // What the document is missing, and where it conflicts with the Business Profile (only where there's evidence).
  function importIssues(def, a, related, s, raw) {
    const out = [];
    const miss = minimum(def, s).missing.map(m => m.label);
    if (miss.length) out.push({ kind: 'missing', text: `Not in the document: ${listJoin(miss.map(m => m.toLowerCase()))}.` });
    if (!s.rules.exceptions && !s.rules.cannot_follow && !s.rules.escalate_when) out.push({ kind: 'missing', text: 'Nothing on exceptions or escalation, so unusual cases will still come to you.' });
    if (!s.start.access) out.push({ kind: 'missing', text: 'No logins or permissions are listed.' });
    const P = profileOf(related);
    if (P && P.shareable.technology) {
      const T = techs(def, a, related).filter(t => t.source !== 'added');
      const unknown = def.talk_tech_names.filter(n => new RegExp(`(^|[^a-z])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z]|$)`, 'i').test(raw) && !T.some(t => lc(t.name) === lc(n) || lc(t.name).includes(lc(n))));
      if (unknown.length) out.push({ kind: 'outdated', text: `Mentions ${listJoin(unknown.slice(0, 4))}, which ${unknown.length === 1 ? 'isn’t' : 'aren’t'} in your Tech Model Canvas. If you’ve moved off ${unknown.length === 1 ? 'it' : 'them'}, update those steps.` });
    }
    if (P && arr(P.shareable.roles).length) {
      const titled = (raw.match(/\b(?:the\s+)?([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}\s+(?:Manager|Coordinator|Assistant|Specialist|Lead|Director|Associate|Administrator|Bookkeeper|VA))\b/g) || []).map(x => x.replace(/^the\s+/i, ''));
      const R = roles(def, a, related);
      const unknownRoles = uniq(titled).filter(t => !R.some(r => lc(r.title) === lc(t)));
      if (unknownRoles.length) out.push({ kind: 'conflict', text: `Names ${listJoin(unknownRoles.slice(0, 3).map(r => `“${r}”`))}, which ${unknownRoles.length === 1 ? 'isn’t a role' : 'aren’t roles'} in your Role Architect. Check whether the title changed or the role still exists.` });
    }
    const D = decisions(related);
    const amounts = raw.match(/\$\s?\d[\d,]*(\.\d+)?/g) || [];
    for (const d of D.filter(d => d.summary && /\$\s?\d/.test(d.summary))) {
      const theirs = d.summary.match(/\$\s?\d[\d,]*(\.\d+)?/g) || [];
      if (amounts.length && theirs.length && !theirs.some(x => amounts.includes(x)) && new RegExp(`\\b${(d.name.split(/\s+/)[0] || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i').test(raw)) {
        out.push({ kind: 'conflict', text: `Your Decision Rights for “${d.name}” say ${theirs[0]}, but this document mentions ${amounts[0]}. Check which is current.` }); break;
      }
    }
    if (/\b(19|20)\d\d\b/.test(raw)) { const years = (raw.match(/\b(19|20)\d\d\b/g) || []).map(Number); const y = new Date().getFullYear(); if (years.length && Math.max(...years) < y - 1) out.push({ kind: 'outdated', text: `The most recent year mentioned is ${Math.max(...years)}. Check that the steps still match how you work now.` }); }
    return out.slice(0, 8);
  }

  // ------------------------------------------------------------ step and SOP editing
  function addStep(def, s0, after) {
    const s = clone(s0);
    const st = normStep(def, {});
    const i = after ? s.steps.findIndex(x => x.id === after) : -1;
    if (i >= 0) s.steps.splice(i + 1, 0, st); else s.steps.push(st);
    return { sop: s, id: st.id };
  }
  function duplicateStep(def, s0, id) {
    const s = clone(s0);
    const i = s.steps.findIndex(x => x.id === id); if (i < 0) return { sop: s, id: null };
    const c = clone(s.steps[i]); c.id = newId('st'); c.title = c.title ? `${c.title} (copy)`.slice(0, 160) : ''; c.src = 'duplicate'; c.source_step = null;
    c.links = c.links.map(l => Object.assign({}, l, { id: newId('l') }));
    s.steps.splice(i + 1, 0, c);
    return { sop: s, id: c.id };
  }
  function removeStep(def, s0, id) { const s = clone(s0); s.steps = s.steps.filter(x => x.id !== id); return s; }
  function moveStep(def, s0, id, to) {
    const s = clone(s0);
    const i = s.steps.findIndex(x => x.id === id); if (i < 0) return s;
    const j = Math.max(0, Math.min(s.steps.length - 1, typeof to === 'number' ? to : to === 'up' ? i - 1 : i + 1));
    const [x] = s.steps.splice(i, 1); s.steps.splice(j, 0, x);
    return s;
  }
  function duplicateSop(def, answers, sid) {
    const a = normalize(def, answers);
    const s = sopOf(a, sid); if (!s) return null;
    const c = clone(s);
    const t = nowIso();
    Object.assign(c, { id: newId('sop'), code: null, origin: 'duplicate', status: 'draft', tested: false, tested_at: null, created_at: t, updated_at: t, version: { major: 0, minor: 1 },
      source: null, followups: [], assessments: [], handoff: { answers: {}, notes: '', tester: '', improvements: '', at: null }, versions: [], acks: {}, ai_note: null, issues: [] });
    c.general.title = `${s.general.title || 'Untitled SOP'} (copy)`.slice(0, 140);
    c.steps = c.steps.map(x => Object.assign(x, { id: newId('st') }));
    c.maint.last_reviewed = null; c.maint.change_note = '';
    return normSop(def, c);
  }
  // A version is a saved checkpoint of the SOP's content. Publishing as Active starts a new major version.
  function saveVersion(def, s0, note, { major = false } = {}) {
    const s = clone(s0);
    s.version = major ? { major: s.version.major + 1, minor: 0 } : { major: s.version.major, minor: s.version.minor + 1 };
    s.maint.change_note = str(note, 600) || s.maint.change_note;
    const snap = {}; for (const k of CONTENT_KEYS) snap[k] = clone(s[k]);
    s.versions = [...s.versions, { id: newId('v'), n: `${s.version.major}.${s.version.minor}`, at: nowIso(), note: str(note, 300) || (major ? 'Published' : 'Saved version'), content: snap }].slice(-def.limits.versions);
    return s;
  }
  function restoreVersion(def, s0, vid) {
    const v = s0.versions.find(x => x.id === vid); if (!v) return s0;
    let s = saveVersion(def, s0, `Before restoring v${v.n}`);
    s = clone(s);
    for (const k of CONTENT_KEYS) s[k] = clone(v.content[k]);
    s.maint.change_note = `Restored the content of v${v.n}.`;
    return s;
  }
  function changedSections(def, a, b) {
    const L = Object.fromEntries(def.sections.map(x => [x.id, x.label]));
    return CONTENT_KEYS.filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k])).map(k => L[k]);
  }
  function setStatus(def, s0, status) {
    let s = clone(s0);
    if (!STATUSES.includes(status)) return s;
    if (status === 'active' && s.status !== 'active') { s = saveVersion(def, s, 'Published as Active', { major: true }); s.maint.last_reviewed = s.maint.last_reviewed || today(); }
    s.status = status;
    return s;
  }
  function markReviewed(def, s0, date) { const s = clone(s0); s.maint.last_reviewed = DATE.test(date || '') ? date : today(); if (s.status === 'needs_update') s.status = 'active'; return s; }
  function addMonths(iso, n) {
    const [y, m, d] = iso.split('-').map(Number);
    const t = new Date(Date.UTC(y, m - 1 + n, 1));
    const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
    t.setUTCDate(Math.min(d, last));
    return t.toISOString().slice(0, 10);
  }
  function nextReview(def, s) {
    const base = s.maint.last_reviewed || (s.status === 'active' || s.status === 'needs_update' ? (s.versions.slice().reverse().find(v => /Published/.test(v.note)) || {}).at || s.created_at : null);
    if (!base) return null;
    const c = def.review_cycles.find(x => x.id === s.maint.review) || def.review_cycles[1];
    return addMonths(String(base).slice(0, 10), c.months);
  }

  // ------------------------------------------------------------ minimum (Day 11) and progress
  const words = t => String(t || '').trim().split(/\s+/).filter(Boolean).length;
  function actionable(st) { return !!(st.title && words(st.title) >= 2 && (words(st.instructions) >= 3 || words(st.title) >= 4)); }
  function hasRole(s) { return hasWho(s.general.owner) || s.general.roles.length > 0 || s.steps.some(x => hasWho(x.who)); }
  function minimum(def, s) {
    const ok = { title: !!s.general.title, purpose: words(s.general.purpose) >= 3, role: hasRole(s), trigger: words(s.start.trigger) >= 2, step: s.steps.some(actionable), success: words(s.quality.success) >= 3 };
    const missing = def.minimum.filter(m => !ok[m.id]);
    return { complete: !missing.length, missing, ok };
  }
  function sectionState(def, s) {
    const f = (t, n) => words(t) >= (n || 3);
    return {
      general: !!s.general.title && f(s.general.purpose) && hasWho(s.general.owner),
      start: f(s.start.trigger, 2) && (s.start.techs.length > 0 || s.start.no_tech) && (f(s.start.access, 2) || s.start.no_access),
      steps: s.steps.length > 0 && s.steps.every(x => x.title && hasWho(x.who) || (x.techs.length && !hasWho(x.who) && /automat/i.test(x.instructions))) && s.steps.some(actionable),
      rules: f(s.rules.cannot_follow) && (hasWho(s.rules.approver) || hasWho(s.rules.escalate_to)),
      quality: f(s.quality.success) && f(s.quality.verify, 2),
      maint: hasWho(s.maint.maintainer) && !!s.maint.review,
      materials: s.materials.length > 0 || s.steps.some(x => x.links.length),
    };
  }

  // ------------------------------------------------------------ Transferability Assessment
  // How much a written field counts: 0 when empty or a placeholder, ½ when short or vague, 1 when specific.
  // AI-drafted text the member hasn't reviewed counts for half.
  const PLACEHOLDER = /^(tbd|tba|n\/?a|todo|to do|\?+|-+|none|same|see above|ask me|ask owner|ask the owner)\.?$/i;
  function vagueHits(def, t) { const s = ` ${lc(t)} `; return def.vague_words.filter(w => s.includes(` ${w}`) || s.includes(`${w} `)).length; }
  function spec(def, t, min, aiFlag) {
    const s = String(t || '').trim();
    if (!s || PLACEHOLDER.test(s) || /^\[[^\]]*\]$/.test(s)) return 0;
    let v = words(s) >= (min || 4) ? 1 : 0.5;
    if (/\[[^\]]+\]/.test(s)) v = Math.min(v, 0.5); // still has blanks to fill in
    if (vagueHits(def, s) && words(s) < 14) v = Math.min(v, 0.5);
    return aiFlag ? v / 2 : v;
  }
  const share = (xs, f) => (xs.length ? xs.reduce((n, x) => n + f(x), 0) / xs.length : 0);
  const pct = x => Math.max(0, Math.min(100, Math.round(x)));
  function bandOf(def, n) { return def.bands.find(b => n >= b.min && n <= b.max) || def.bands[0]; }
  const startsWithVerb = (def, t) => def.action_verbs.includes(lc(String(t || '').split(/\s+/)[0]).replace(/[^a-z]/g, ''));
  function scores(def, answers, related, s) {
    const aiS = (st, f) => st.ai.includes(f);
    const aiP = p => !!s.ai[p];
    const steps = s.steps;
    const ev = { clarity: [], ownership: [], decisions: [], quality: [], readiness: [] };
    const part = (dim, label, got, max) => { ev[dim].push({ label, got: Math.round(got * 10) / 10, max }); return got; };
    // Instruction Clarity
    const detail = share(steps, st => spec(def, st.instructions, 10, aiS(st, 'instructions')));
    const titles = share(steps, st => (st.title && words(st.title) >= 2 ? (startsWithVerb(def, st.title) ? 1 : 0.7) : 0));
    const outputs = share(steps, st => spec(def, st.output, 3, aiS(st, 'output')));
    const vague = steps.length ? 1 - Math.min(1, steps.reduce((n, st) => n + vagueHits(def, `${st.title} ${st.instructions}`), 0) / steps.length) : 0;
    const ps = (spec(def, s.general.purpose, 8, aiP('general.purpose')) + spec(def, s.general.scope, 6, aiP('general.scope'))) / 2;
    const clarity = steps.length ? part('clarity', 'Steps have specific instructions', detail * 45, 45) + part('clarity', 'Step titles say what to do', titles * 10, 10) + part('clarity', 'Steps say what they produce', outputs * 20, 20)
      + part('clarity', 'Clear, specific language', vague * 10, 10) + part('clarity', 'Purpose and scope explained', ps * 15, 15) : part('clarity', 'Steps written', 0, 100);
    // Ownership Clarity
    const assignable = steps.filter(st => !(st.techs.length && !hasWho(st.who) && /automat/i.test(st.instructions)));
    const stepOwners = assignable.length ? share(assignable, st => (hasWho(st.who) ? 1 : 0)) : 0;
    const transitions = steps.slice(0, -1).map((st, i) => [st, steps[i + 1]]).filter(([x, y]) => hasWho(x.who) && hasWho(y.who) && whoKey(x.who) !== whoKey(y.who));
    const handoffs = transitions.length ? share(transitions, ([x]) => spec(def, x.handoff, 4, aiS(x, 'handoff'))) : (steps.length ? 1 : 0);
    const ownership = part('ownership', 'Accountable process owner named', hasWho(s.general.owner) ? 15 : 0, 15) + part('ownership', 'Every step has someone responsible', stepOwners * 35, 35)
      + part('ownership', 'Handoffs between people explained', handoffs * 15, 15) + part('ownership', 'Responsible roles listed', responsible(def, s).length ? 5 : 0, 5)
      + part('ownership', 'Who confirms completion', hasWho(s.quality.confirmer) || hasWho(s.general.owner) && spec(def, s.quality.verify, 4) ? 10 : 0, 10)
      + part('ownership', 'Who receives the finished work', spec(def, s.quality.next, 4, aiP('quality.next')) * 10, 10) + part('ownership', 'Who maintains this SOP', hasWho(s.maint.maintainer) ? 10 : 0, 10);
    // Decision Coverage
    const decSteps = steps.filter(st => st.decision);
    const decisions_ = part('decisions', 'What to do when the usual way can’t be followed', spec(def, s.rules.cannot_follow, 6, aiP('rules.cannot_follow')) * 20, 20)
      + part('decisions', 'Permitted exceptions', spec(def, s.rules.exceptions, 4, aiP('rules.exceptions')) * 15, 15) + part('decisions', 'Who approves exceptions', hasWho(s.rules.approver) ? 15 : 0, 15)
      + part('decisions', 'When to escalate', spec(def, s.rules.escalate_when, 5, aiP('rules.escalate_when')) * 15, 15) + part('decisions', 'Who receives escalations', hasWho(s.rules.escalate_to) ? 15 : 0, 15)
      + part('decisions', 'Decisions the role can make alone', spec(def, s.rules.independent, 4, aiP('rules.independent')) * 10, 10)
      + part('decisions', 'Decision points and decision rights documented', s.rules.decisions.length ? 10 : decSteps.length ? share(decSteps, st => spec(def, st.decision, 6, aiS(st, 'decision'))) * 10 : 0, 10);
    // Quality Control
    const checks = steps.length ? Math.min(1, steps.filter(st => spec(def, st.quality, 3, aiS(st, 'quality')) > 0).length / Math.max(1, Math.ceil(steps.length / 3))) : 0;
    const quality = part('quality', 'What successful execution looks like', spec(def, s.quality.success, 8, aiP('quality.success')) * 25, 25)
      + part('quality', 'Quality standards linked', s.quality.standards.length ? 15 : 0, 15) + part('quality', 'What to verify before completion', spec(def, s.quality.verify, 5, aiP('quality.verify')) * 20, 20)
      + part('quality', 'Quality checkpoints in the steps', checks * 20, 20) + part('quality', 'Where completed work is recorded', spec(def, s.quality.record, 3, aiP('quality.record')) * 10, 10)
      + part('quality', 'Who confirms completion', hasWho(s.quality.confirmer) ? 10 : 0, 10);
    // Execution Readiness
    const techUsed = s.start.techs.length || steps.some(st => st.techs.length);
    const materials = s.materials.length || steps.some(st => st.links.length || spec(def, st.resources, 2));
    const readiness = part('readiness', 'Trigger is clear', spec(def, s.start.trigger, 4, aiP('start.trigger')) * 15, 15) + part('readiness', 'Prerequisites listed', spec(def, s.start.prereqs, 4, aiP('start.prereqs')) * 15, 15)
      + part('readiness', 'Information and resources listed', spec(def, s.start.resources, 4, aiP('start.resources')) * 15, 15) + part('readiness', 'Technology identified', techUsed || s.start.no_tech ? 20 : 0, 20)
      + part('readiness', 'Permissions and access documented', s.start.no_access ? 20 : spec(def, s.start.access, 3, aiP('start.access')) * 20, 20) + part('readiness', 'Supporting materials linked', materials ? 15 : 0, 15);
    const out = { clarity: pct(clarity), ownership: pct(ownership), decisions: pct(decisions_), quality: pct(quality), readiness: pct(readiness) };
    return { scores: out, evidence: ev };
  }
  function assess(def, answers, related, sid) {
    const a = normalize(def, answers);
    const s = sopOf(a, sid); if (!s) return null;
    const { scores: sc, evidence } = scores(def, a, related, s);
    const usedVague = s.steps.filter(x => vagueHits(def, `${x.title} ${x.instructions}`));
    const overall = Math.round(DIMS.reduce((n, d) => n + sc[d], 0) / DIMS.length);
    const band = bandOf(def, overall);
    const W = id => whoText(def, a, related, id);
    const steps = s.steps;
    // Missing information: fields with nothing usable yet.
    const missing = [];
    const miss = (path, label, dim) => missing.push({ path, label, dimension: dim });
    if (!words(s.general.purpose)) miss('general.purpose', 'Purpose', 'clarity');
    if (!hasWho(s.general.owner)) miss('general.owner', 'Process owner', 'ownership');
    if (!words(s.start.trigger)) miss('start.trigger', 'Trigger', 'readiness');
    if (!words(s.start.prereqs)) miss('start.prereqs', 'Prerequisites', 'readiness');
    if (!s.start.techs.length && !s.start.no_tech && !steps.some(x => x.techs.length)) miss('start.techs', 'Technology', 'readiness');
    if (!words(s.start.access) && !s.start.no_access) miss('start.access', 'Permissions and access', 'readiness');
    if (!words(s.rules.cannot_follow) && !words(s.rules.exceptions)) miss('rules.exceptions', 'Exceptions', 'decisions');
    if (!hasWho(s.rules.approver)) miss('rules.approver', 'Exception approver', 'decisions');
    if (!words(s.rules.escalate_when) || !hasWho(s.rules.escalate_to)) miss('rules.escalate', 'Escalation path', 'decisions');
    if (!words(s.quality.success)) miss('quality.success', 'What success looks like', 'quality');
    if (!words(s.quality.verify)) miss('quality.verify', 'Completion checks', 'quality');
    if (!hasWho(s.maint.maintainer)) miss('maint.maintainer', 'SOP maintainer', 'ownership');
    const unowned = steps.filter(x => !hasWho(x.who) && !(x.techs.length && /automat/i.test(x.instructions)));
    if (unowned.length) miss('steps.who', `Someone responsible for ${plural(unowned.length, 'step')}`, 'ownership');
    const thin = steps.filter(x => spec(def, x.instructions, 10) < 1);
    if (thin.length && steps.length) miss('steps.instructions', `Detailed instructions for ${plural(thin.length, 'step')}`, 'clarity');
    // Weaknesses the member's own entries confirm (not just missing fields).
    const weak = [];
    const meSteps = steps.filter(x => x.who.kind === 'me');
    if (steps.length >= 2 && meSteps.length === steps.length) weak.push({ id: 'all_me', dimension: 'ownership', text: `You’re responsible for all ${plural(steps.length, 'step')}, so this procedure stops when you’re unavailable.` });
    else if (meSteps.length && meSteps.length / Math.max(1, steps.length) >= 0.5) weak.push({ id: 'mostly_me', dimension: 'ownership', text: `You do ${meSteps.length} of ${plural(steps.length, 'step')} yourself.` });
    if (s.rules.approver.kind === 'me' && s.rules.escalate_to.kind === 'me' && hasWho(s.general.owner) && s.general.owner.kind !== 'me') weak.push({ id: 'exceptions_me', dimension: 'decisions', text: 'Every exception and escalation is routed to you, even though someone else owns the procedure.' });
    const h = s.handoff.answers;
    const hq = id => (def.handoff.questions.find(q => q.id === id) || {}).q;
    for (const id of ['follow', 'access', 'wrong', 'done']) if (h[id] === 'no') weak.push({ id: `handoff_${id}`, dimension: { follow: 'clarity', access: 'readiness', wrong: 'decisions', done: 'quality' }[id], text: `In your Handoff Test you answered “No” to: ${hq(id)}` });
    if (s.general.process) {
      const pa = processAnalysis(related, s.general.process.id);
      const f = pa && arr(pa.findings).find(x => /owner/i.test(x.id || '') || /depend/i.test(x.category || ''));
      if (f && !weak.some(w => w.id === 'all_me')) weak.push({ id: 'process_owner', dimension: 'ownership', text: `Your Day 10 analysis of “${s.general.process.name}” found: ${f.observed}` });
    }
    if (usedVague.length) weak.push({ id: 'vague', dimension: 'clarity', text: `${plural(usedVague.length, 'step')} use${usedVague.length === 1 ? 's' : ''} phrases like “as needed” or “the usual” that only you can interpret.` });
    // Critical unresolved issues, flagged even when the overall score is high.
    const critical = [];
    const approvalHints = steps.filter(x => /\b(approv|sign[- ]?off|authori[sz])/i.test(`${x.title} ${x.instructions} ${x.decision}`));
    if ((approvalHints.length || words(s.rules.exceptions)) && !hasWho(s.rules.approver)) critical.push({ id: 'approver', text: approvalHints.length ? `“${approvalHints[0].title}” needs an approval, but no one is named to approve it.` : 'Exceptions are allowed, but no one is named to approve them.' });
    if ((s.start.techs.length || steps.some(x => x.techs.length)) && !words(s.start.access) && !s.start.no_access) critical.push({ id: 'access', text: 'This SOP uses technology, but the logins and permissions someone needs aren’t documented.' });
    if (unowned.length && steps.length) critical.push({ id: 'owner_steps', text: `${plural(unowned.length, 'step')} ${unowned.length === 1 ? 'has' : 'have'} no one responsible.` });
    if (!words(s.start.trigger)) critical.push({ id: 'trigger', text: 'Nothing says what starts this procedure.' });
    if (!steps.length) critical.push({ id: 'no_steps', text: 'There are no steps yet.' });
    if (h.access === 'no') critical.push({ id: 'handoff_access', text: 'You said the responsible person doesn’t have the access or resources they need.' });
    // What's working.
    const working = [];
    const L = d => def.dimensions.find(x => x.id === d).label;
    for (const d of DIMS) if (sc[d] >= 75) working.push({ dimension: d, text: { clarity: `Your instructions are specific: ${steps.length - thin.length} of ${plural(steps.length, 'step')} say exactly what to do.`, ownership: 'It’s clear who does each part and who’s accountable.', decisions: 'You’ve documented how exceptions and escalations are handled, so unusual cases don’t automatically come back to you.', quality: 'You’ve defined what “done well” means and how it’s checked.', readiness: 'Someone would know what they need before they start: the trigger, tools, access and resources.' }[d] });
    if (!working.length) { const best = DIMS.slice().sort((x, y) => sc[y] - sc[x])[0]; if (sc[best] > 0) working.push({ dimension: best, text: `${L(best)} is your strongest area so far (${sc[best]}).` }); }
    if (s.quality.standards.length) working.push({ dimension: 'quality', text: `Linked to your working standards: ${listJoin(s.quality.standards.slice(0, 3).map(x => `“${x.name}”`))}.` });
    if (s.tested) working.push({ dimension: 'readiness', text: 'Someone has tested this procedure in practice.' });
    // What this means: combinations of gaps, in plain business terms.
    const means = implications(def, a, related, s, sc, { thin, meSteps, critical, usedVague });
    const recs = recommendations(def, a, related, s, sc, evidence, { thin, unowned, critical, meSteps, usedVague, transitions: steps.slice(0, -1).filter((x, i) => hasWho(x.who) && hasWho(steps[i + 1].who) && whoKey(x.who) !== whoKey(steps[i + 1].who) && spec(def, x.handoff, 4) < 1) });
    return { sop_id: s.id, scores: sc, evidence, overall, band: { id: band.id, label: band.label, meaning: band.meaning }, missing, weaknesses: weak, critical, working: working.slice(0, 5), implications: means, recommendations: recs,
      unreviewed_ai: Object.keys(s.ai).length + steps.reduce((n, x) => n + x.ai.length, 0), tested: s.tested, sig: signatureOf(def, s) };
  }
  function signatureOf(def, s) { const c = {}; for (const k of CONTENT_KEYS) c[k] = s[k]; return hash(JSON.stringify([c, s.ai, s.handoff.answers, s.tested])); }
  function implications(def, a, related, s, sc, x) {
    const out = [];
    const P = s.general.process ? processes(related).find(p => p.id === s.general.process.id) : null;
    const external = P && P.customer === 'external';
    const name = s.general.title || 'this procedure';
    const add = (id, topics, text) => out.push({ id, topics, text });
    if (sc.clarity >= 60 && sc.decisions < 50) add('routine_but_exceptions', ['dependency', 'bottleneck', 'delegation'], `Your routine ${lc(name)} steps are well documented. However, your team may still need to interrupt you when something unusual happens: a request for an exception, a delay, or incomplete information. Without documented decision rules, you remain a dependency even after delegating the work.`);
    else if (sc.decisions < 50) add('no_rules', ['dependency', 'bottleneck'], 'When something doesn’t go to plan, there’s no written guidance on what to do or who decides, so those moments are likely to come back to you.');
    if (x.meSteps.length && x.meSteps.length === s.steps.length && s.steps.length >= 2) add('continuity', ['continuity', 'dependency', 'scalability'], `Today you do every step, so if you’re out sick, on vacation or busy with clients, ${lc(name)} waits for you. Documenting it is the first step; naming who could take it over is the next.`);
    if (sc.clarity < 40) add('training', ['training', 'inconsistency'], 'Training someone on this would still depend on you showing them in person, and each person you train may end up doing it a little differently.');
    else if (sc.clarity < 60) add('interpretation', ['inconsistency', 'rework'], 'Some steps leave room for interpretation. Different people may do them differently, which can mean inconsistent results and rework.');
    if (sc.quality < 50 && sc.clarity >= 50) add('quality_gap', ['rework', 'customer', 'inconsistency'], `Someone could follow every step and still produce work that misses your standard, because “done well” isn’t defined. You’d stay the quality control department${external ? ', and your clients would notice the difference' : ''}.`);
    else if (sc.quality < 50) add('quality_unknown', ['rework', 'customer'], `There’s no clear way to know the work is done right${external ? ' before it reaches a client' : ''}, so problems are more likely to be found late.`);
    if (sc.ownership < 50) add('ownership', ['bottleneck', 'delegation'], 'It isn’t clear who does each part or who receives the work next, so tasks can stall between people, or quietly fall back to you.');
    if (sc.readiness < 50) add('readiness', ['delegation', 'dependency'], 'Someone new could understand the steps but still be blocked on day one by missing logins, files or prerequisites, and those questions would come to you.');
    if (external && (sc.quality < 70 || sc.decisions < 60) && !out.some(o => o.topics.includes('customer'))) add('customer', ['customer'], 'Because clients experience this procedure directly, gaps here show up as an inconsistent client experience.');
    const overall = Math.round(DIMS.reduce((n, d) => n + sc[d], 0) / DIMS.length);
    if (overall >= 80 && x.critical.length) add('strong_but_critical', ['delegation'], `This SOP is well documented overall, but ${x.critical.length === 1 ? 'one critical gap remains' : `${x.critical.length} critical gaps remain`}. Until ${x.critical.length === 1 ? 'it’s' : 'they’re'} resolved, a handoff is likely to stall at that point.`);
    if (overall >= 80 && !x.critical.length) add('ready', ['scalability', 'delegation'], s.tested ? 'This procedure is documented and tested. It’s an asset your business owns, not something that lives only in your head.' : 'The documentation supports a handoff. The real proof is someone else running it: try the Handoff Test with the person who’ll use it.');
    return out.slice(0, 5);
  }
  function recommendations(def, a, related, s, sc, ev, x) {
    const R = def.recommendations;
    const recs = [];
    const add = (id, prio, extra) => { if (R[id] && !recs.some(r => r.id === id)) recs.push(Object.assign({ id, dimension: R[id].dimension, title: R[id].title, why: def.why[id], section: R[id].section, questions: R[id].questions, priority: prio }, extra || {})); };
    const crit = new Set(x.critical.map(c => c.id));
    if (crit.has('approver')) add('approver', 300);
    if (crit.has('access')) add('access', 298);
    if (crit.has('owner_steps')) add('step_owner', 297, { step_ids: s.steps.filter(y => !hasWho(y.who)).map(y => y.id) });
    if (crit.has('trigger')) add('trigger', 296);
    const low = d => 100 - sc[d];
    if (x.thin.length) add('steps_detail', 60 + low('clarity') / 3, { step_ids: x.thin.map(y => y.id) });
    if (x.usedVague.length) add('vague', 55 + low('clarity') / 4, { step_ids: x.usedVague.map(y => y.id) });
    if (s.steps.some(y => spec(def, y.output, 3) < 1)) add('steps_output', 40 + low('clarity') / 4, { step_ids: s.steps.filter(y => spec(def, y.output, 3) < 1).map(y => y.id) });
    if (spec(def, s.general.purpose, 8) < 1 || spec(def, s.general.scope, 6) < 1) add('purpose_scope', 35 + low('clarity') / 4);
    if (!hasWho(s.general.owner)) add('process_owner', 70);
    if (x.transitions.length) add('handoffs', 50 + low('ownership') / 3, { step_ids: x.transitions.map(y => y.id) });
    if (spec(def, s.quality.next, 4) < 1) add('receiver', 30 + low('ownership') / 4);
    if (!hasWho(s.maint.maintainer)) add('maintainer', 25);
    if (x.meSteps.length && x.meSteps.length / Math.max(1, s.steps.length) >= 0.5) add('delegate', 45, { step_ids: x.meSteps.map(y => y.id) });
    if (spec(def, s.rules.cannot_follow, 6) < 1 || spec(def, s.rules.exceptions, 4) < 1) add('exceptions', 65 + low('decisions') / 3);
    if (!hasWho(s.rules.approver)) add('approver', 62);
    if (spec(def, s.rules.escalate_when, 5) < 1 || !hasWho(s.rules.escalate_to)) add('escalation', 60 + low('decisions') / 4);
    if (spec(def, s.rules.independent, 4) < 1) add('independent', 40 + low('decisions') / 4);
    if (spec(def, s.quality.success, 8) < 1) add('success', 68 + low('quality') / 4);
    if (spec(def, s.quality.verify, 5) < 1) add('verify', 50 + low('quality') / 4);
    if (s.steps.length && !s.steps.some(y => spec(def, y.quality, 3))) add('checkpoints', 35 + low('quality') / 4);
    if (!s.quality.standards.length && standards(related).length) add('standards', 30);
    if (spec(def, s.quality.record, 3) < 1) add('record', 28);
    if (spec(def, s.start.trigger, 4) < 1) add('trigger', 55);
    if (spec(def, s.start.prereqs, 4) < 1 || spec(def, s.start.resources, 4) < 1) add('prereqs', 40 + low('readiness') / 4);
    if (!s.start.techs.length && !s.start.no_tech && !s.steps.some(y => y.techs.length)) add('technology', 38);
    if (!s.start.no_access && spec(def, s.start.access, 3) < 1) add('access', 52);
    if (!s.materials.length && !s.steps.some(y => y.links.length)) add('materials', 20);
    return recs.sort((p, q) => q.priority - p.priority).map((r, i) => Object.assign(r, { rank: i + 1, critical: r.priority >= 296 }));
  }
  // Keep a short history so members can see their documentation improve.
  function recordAssessment(def, s0, r) {
    const s = clone(s0);
    const entry = { at: nowIso(), overall: r.overall, band: r.band.id, scores: r.scores, critical: r.critical.length };
    const last = s.assessments[s.assessments.length - 1];
    if (last && last.overall === entry.overall && JSON.stringify(last.scores) === JSON.stringify(entry.scores) && last.critical === entry.critical) return s;
    s.assessments = [...s.assessments, entry].slice(-def.limits.assessments);
    return s;
  }

  // ------------------------------------------------------------ the library
  function isDocumented(s) { return s.status !== 'archived' && ['active', 'review', 'needs_update'].includes(s.status); }
  function summary(def, answers, related, s, on) {
    const m = minimum(def, s);
    const nr = nextReview(def, s);
    const last = s.assessments[s.assessments.length - 1] || null;
    const fn = s.general.function;
    const st = def.statuses.find(x => x.id === s.status);
    const notices = changes(def, answers, related, s).length;
    return { id: s.id, code: s.code, title: s.general.title || 'Untitled SOP', function: fn ? fn.name : null, function_id: fn ? fn.id : null,
      roles: uniq([s.general.owner, ...responsible(def, s)].filter(hasWho).map(w => whoText(def, answers, related, w))), role_keys: uniq([s.general.owner, ...responsible(def, s)].filter(hasWho).map(whoKey)),
      process: s.general.process ? s.general.process.name : null, process_id: s.general.process ? s.general.process.id : null,
      status: s.status, status_label: st ? st.label : s.status, version: versionLabel(s), tested: s.tested, complete: m.complete,
      updated_at: s.updated_at || s.created_at, next_review: nr, due: s.status !== 'archived' && (s.status === 'needs_update' || (!!nr && nr <= (on || today())) || notices > 0), notices,
      score: last ? last.overall : null, band: last ? (def.bands.find(b => b.id === last.band) || {}).label || null : null, steps: s.steps.length };
  }
  function dashboard(def, answers, related, on) {
    const a = normalize(def, answers);
    const live = a.sops.filter(s => s.status !== 'archived');
    const S = live.map(s => summary(def, a, related, s, on));
    const needs = processesNeeding(def, a, related);
    return { total: live.length, completed: S.filter(x => x.complete).length, in_progress: S.filter(x => !x.complete).length, undocumented: needs.length, due: S.filter(x => x.due).length, archived: a.sops.length - live.length };
  }
  // Processes from the Business Process Mapper without a completed, active SOP, most important first.
  function processesNeeding(def, answers, related) {
    const a = normalize(def, answers);
    const P = processes(related);
    const gaps = auditGaps(related).map(g => g.ref);
    const covered = new Set(a.sops.filter(s => s.general.process && s.status === 'active' && minimum(def, s).complete).map(s => s.general.process.id));
    const freqLabel = { daily: 'several times a day', day: 'daily', weekly: 'weekly', biweekly: 'every two weeks', monthly: 'monthly' };
    const R = def.priority_reasons;
    return P.filter(p => !covered.has(p.id)).map(p => {
      const why = []; let score = 0;
      const pa = processAnalysis(related, p.id);
      const m = pa && pa.metrics;
      if (freqLabel[p.frequency]) { why.push({ id: 'frequency', text: R.frequency.replace('{freq}', freqLabel[p.frequency]) }); score += { daily: 5, day: 4, weekly: 3, biweekly: 2, monthly: 1 }[p.frequency]; }
      const rev = arr(p.objectives).some(o => (o.id || o) === 'revenue') || (p.function && ['sales', 'finance'].includes(p.function.id));
      if (rev) { why.push({ id: 'revenue', text: R.revenue.replace('{why}', arr(p.objectives).some(o => (o.id || o) === 'revenue') ? 'you named revenue growth as an objective' : `part of ${p.function.name}`) }); score += 3; }
      if (p.customer === 'external') { why.push({ id: 'customer', text: R.customer }); score += 3; }
      if (m && m.steps && m.owner && m.owner / m.steps >= 0.5) { why.push({ id: 'owner', text: R.owner.replace('{owner}', m.owner).replace('{steps}', m.steps) }); score += 4; }
      if (arr(p.risks).length) { why.push({ id: 'risk', text: R.risk.replace('{risks}', listJoin(uniq(arr(p.risks)).slice(0, 2).map(x => lc(x)))) }); score += 2; }
      if (p.commitment && p.commitment.improvement) { why.push({ id: 'improvement', text: R.improvement }); score += 1; }
      if (gaps.includes('checklist.written_sops') && !why.length) { why.push({ id: 'audit', text: R.audit }); score += 1; }
      const draft = a.sops.find(s => s.general.process && s.general.process.id === p.id && s.status !== 'archived');
      return { id: p.id, name: p.name, function: p.function ? p.function.name : null, owner: p.owner || null, steps: p.current_steps || 0, has_future: !!(p.sop && p.sop.future),
        has_outline: !!(p.sop && (p.sop.current || p.sop.future)), why, score, draft_sop_id: draft ? draft.id : null, draft_status: draft ? draft.status : null };
    }).sort((x, y) => y.score - x.score || x.name.localeCompare(y.name)).map((x, i) => Object.assign(x, { recommended: i < 3 && x.score >= 4 }));
  }

  // ------------------------------------------------------------ Business Profile changes (never silent)
  // A linked role, technology, standard or decision that changed in the profile since it was linked.
  function changes(def, answers, related, s) {
    if (!profileOf(related)) return [];
    const a = answers && answers.sops ? answers : normalize(def, answers);
    const out = [];
    const R = roles(def, a, related); const T = techs(def, a, related); const S = standards(related); const D = decisions(related);
    const seenRole = new Set();
    const whoRefs = [s.general.owner, ...s.general.roles, s.rules.approver, s.rules.escalate_to, s.quality.confirmer, s.maint.maintainer, ...s.steps.map(x => x.who)].filter(w => w && w.kind === 'role');
    for (const w of whoRefs) {
      if (seenRole.has(w.id)) continue; seenRole.add(w.id);
      const r = R.find(x => x.id === w.id);
      const key = `role:${w.id}`;
      if (!r && !/^xr_/.test(w.id)) out.push({ key, kind: 'role', id: w.id, sig: 'removed', text: `The role “${w.label}” is no longer in your Role Architect.`, from: w.label, to: null });
      else if (r && w.label && r.title !== w.label) out.push({ key, kind: 'role', id: w.id, sig: hash(r.title), text: `The role “${w.label}” is now called “${r.title}” in your Role Architect.`, from: w.label, to: r.title });
    }
    const techRefs = [...s.start.techs, ...s.steps.flatMap(x => x.techs)];
    const seenT = new Set();
    for (const t of techRefs) {
      if (seenT.has(t.id)) continue; seenT.add(t.id);
      const x = T.find(y => y.id === t.id);
      const key = `tech:${t.id}`;
      if (!x && !/^xt_/.test(t.id)) out.push({ key, kind: 'tech', id: t.id, sig: 'removed', text: `${t.name} is no longer in your Tech Model Canvas.`, from: t.name, to: null });
      else if (x && x.name !== t.name) out.push({ key, kind: 'tech', id: t.id, sig: hash(x.name), text: `${t.name} is now listed as ${x.name} in your Tech Model Canvas.`, from: t.name, to: x.name });
    }
    for (const st of s.quality.standards) {
      const x = S.find(y => y.id === st.id); const key = `std:${st.id}`;
      if (!x) out.push({ key, kind: 'std', id: st.id, sig: 'removed', text: `The standard “${st.name}” is no longer in your Working Standards.`, from: st.name, to: null });
      else if (x.name !== st.name || (x.text || '') !== (st.text || '')) out.push({ key, kind: 'std', id: st.id, sig: hash(`${x.name}|${x.text}`), text: `Your standard “${x.name}” changed since you linked it.`, from: st.text || st.name, to: x.text || x.name });
    }
    for (const d of s.rules.decisions) {
      const x = D.find(y => y.id === d.id); const key = `dec:${d.id}`;
      if (!x) out.push({ key, kind: 'dec', id: d.id, sig: 'removed', text: `The decision “${d.name}” is no longer in your Decision Rights.`, from: d.name, to: null });
      else if (x.name !== d.name || (x.summary || '') !== (d.summary || '')) out.push({ key, kind: 'dec', id: d.id, sig: hash(`${x.name}|${x.summary}`), text: `Your decision rights for “${x.name}” changed since you linked them.`, from: d.summary || d.name, to: x.summary || x.name });
    }
    return out.filter(c => s.acks[c.key] !== c.sig);
  }
  // Apply the profile's new wording (only when the member chooses to).
  function acceptChange(def, answers, related, s0, key) {
    const s = clone(s0);
    const c = changes(def, answers, related, s0).find(x => x.key === key); if (!c) return s;
    if (c.to === null) { s.acks[key] = c.sig; return s; }
    const fix = w => { if (w && w.kind === 'role' && w.id === c.id) w.label = c.to; };
    if (c.kind === 'role') { [s.general.owner, ...s.general.roles, s.rules.approver, s.rules.escalate_to, s.quality.confirmer, s.maint.maintainer, ...s.steps.map(x => x.who)].forEach(fix); }
    if (c.kind === 'tech') { [...s.start.techs, ...s.steps.flatMap(x => x.techs)].forEach(t => { if (t.id === c.id) t.name = c.to; }); }
    if (c.kind === 'std') { const x = standards(related).find(y => y.id === c.id); s.quality.standards.forEach(t => { if (t.id === c.id) { t.name = x.name; t.text = x.text; } }); }
    if (c.kind === 'dec') { const x = decisions(related).find(y => y.id === c.id); s.rules.decisions.forEach(t => { if (t.id === c.id) { t.name = x.name; t.summary = x.summary; } }); }
    return s;
  }
  function keepChange(def, answers, related, s0, key) { const s = clone(s0); const c = changes(def, answers, related, s0).find(x => x.key === key); if (c) s.acks[key] = c.sig; return s; }

  // ------------------------------------------------------------ export
  function docData(def, answers, related, sid) {
    const a = normalize(def, answers);
    const s = sopOf(a, sid); if (!s) return null;
    const W = w => (w && w.kind === 'me' ? 'Business owner' : whoText(def, a, related, w));
    const P = profileOf(related);
    const r = s.assessments[s.assessments.length - 1] || null;
    const cyc = def.review_cycles.find(c => c.id === s.maint.review);
    return { business: P && P.business ? P.business.name || null : null, code: s.code, title: s.general.title || 'Untitled SOP', version: versionLabel(s), status: (def.statuses.find(x => x.id === s.status) || {}).label,
      tested: s.tested, created: s.created_at.slice(0, 10), updated: (s.updated_at || s.created_at).slice(0, 10), next_review: nextReview(def, s), last_reviewed: s.maint.last_reviewed,
      general: [['Purpose', s.general.purpose], ['Scope', s.general.scope], ['Business function', s.general.function && s.general.function.name], ['Associated process', s.general.process && s.general.process.name],
        ['Process owner', W(s.general.owner)], ['Responsible roles', responsible(def, s).map(W).join(', ')], ['Could eventually be run by', W(s.general.future)]].filter(x => x[1]),
      start: [['Trigger', s.start.trigger], ['Before you begin', s.start.prereqs], ['Information and resources', s.start.resources],
        ['Technology', s.start.no_tech ? 'None needed' : uniq([...s.start.techs, ...s.steps.flatMap(x => x.techs)].map(t => t.name)).join(', ')], ['Permissions and access', s.start.no_access ? 'None needed' : s.start.access]].filter(x => x[1]),
      steps: s.steps.map((x, i) => ({ n: i + 1, title: x.title || `Step ${i + 1}`, instructions: x.instructions, who: W(x.who), techs: x.techs.map(t => t.name).join(', '), output: x.output, resources: x.resources,
        minutes: x.minutes, decision: x.decision, quality: x.quality, handoff: x.handoff, links: x.links })),
      rules: [['If the standard process can’t be followed', s.rules.cannot_follow], ['Permitted exceptions', s.rules.exceptions], ['Who approves exceptions', W(s.rules.approver)], ['When to escalate', s.rules.escalate_when],
        ['Escalate to', W(s.rules.escalate_to)], ['Decisions the responsible role can make', s.rules.independent], ['Decision rights', s.rules.decisions.map(d => `${d.name}${d.summary ? `: ${d.summary}` : ''}`).join('\n')]].filter(x => x[1]),
      quality: [['Successful execution looks like', s.quality.success], ['Standards', s.quality.standards.map(x => `${x.name}${x.text ? `: ${x.text}` : ''}`).join('\n')], ['Verify before completion', s.quality.verify],
        ['Who confirms completion', W(s.quality.confirmer)], ['What happens next', s.quality.next], ['Record completed work in', s.quality.record]].filter(x => x[1]),
      maint: [['Maintained by', W(s.maint.maintainer)], ['Review', cyc ? cyc.label : ''], ['Update when', s.maint.triggers], ['Last reviewed', s.maint.last_reviewed], ['Next review', nextReview(def, s)], ['Latest change', s.maint.change_note]].filter(x => x[1]),
      materials: s.materials, transferability: r ? { overall: r.overall, band: (def.bands.find(b => b.id === r.band) || {}).label } : null,
      versions: s.versions.slice().reverse().map(v => ({ n: `v${v.n}`, at: v.at.slice(0, 10), note: v.note })) };
  }

  // ------------------------------------------------------------ AI (optional; the member reviews everything)
  const OUTSIDE = /\b(research|studies|study|surveys?)\s+(shows?|suggests?|finds?|found|indicates?)\b|\baccording to\b|\bstatistic(s|ally)?\b|\bon average\b|\bindustry (average|benchmark|standard)s?\b|\bbenchmarks?\b|\b(most|many|\d+% of) (businesses|companies|owners)\b/i;
  const VERIFIED = /\b(verified|confirmed|audited|guarantee[ds]?|proven)\b/i;
  const SAVE = /\bsav(e|es|ing|ings)\b.*\b(\d|hours?|minutes?|money|dollars?)\b|\b(increase|boost|grow)s? (your )?revenue by\b/i;
  function profileContext(def, a, related) {
    const P = profileOf(related);
    return { business: P && P.business ? P.business.name || null : null, roles: roles(def, a, related).map(r => r.title), technology: techs(def, a, related).map(t => t.name),
      functions: functions(def, a, related).filter(f => f.source !== 'default').map(f => f.name), standards: standards(related).slice(0, 12).map(s => ({ name: s.name, text: s.text })),
      decision_rights: decisions(related).slice(0, 12).map(d => ({ name: d.name, summary: d.summary })) };
  }
  const SOP_SCHEMA = { type: 'object', additionalProperties: false,
    required: ['title', 'purpose', 'scope', 'trigger', 'prereqs', 'resources', 'access', 'technology', 'owner', 'steps', 'cannot_follow', 'exceptions', 'escalate_when', 'success', 'verify', 'questions', 'issues'],
    properties: { title: { type: 'string' }, purpose: { type: 'string' }, scope: { type: 'string' }, trigger: { type: 'string' }, prereqs: { type: 'string' }, resources: { type: 'string' }, access: { type: 'string' },
      technology: { type: 'array', items: { type: 'string' } }, owner: { type: 'string' },
      steps: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['title', 'instructions', 'who', 'technology', 'output', 'decision', 'quality', 'handoff'],
        properties: { title: { type: 'string' }, instructions: { type: 'string' }, who: { type: 'string' }, technology: { type: 'array', items: { type: 'string' } }, output: { type: 'string' }, decision: { type: 'string' }, quality: { type: 'string' }, handoff: { type: 'string' } } } },
      cannot_follow: { type: 'string' }, exceptions: { type: 'string' }, escalate_when: { type: 'string' }, success: { type: 'string' }, verify: { type: 'string' },
      questions: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['q', 'field'], properties: { q: { type: 'string' }, field: { type: 'string' } } } },
      issues: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['kind', 'text'], properties: { kind: { type: 'string', enum: ['missing', 'conflict', 'outdated', 'note'] }, text: { type: 'string' } } } } } };
  const RULES = `Rules:
- Use only what the member wrote and the Business Profile context. Never invent internal policies, amounts, deadlines, names, tools, clients or facts about the business.
- If something important is unknown, leave that field as an empty string and ask about it in "questions" (at most 5, each with the field it fills: general.purpose, start.trigger, start.prereqs, start.access, rules.cannot_follow, rules.exceptions, rules.escalate_when, quality.success, quality.verify, step.who).
- Step titles start with a verb. Instructions say what to do in the member's own terms. Where a specific detail is needed and unknown, use a short placeholder in square brackets, e.g. [template name].
- "who" is a role title from the context, "Owner" for the business owner, a name the member used, or "" if unknown. Technology names must be ones the member mentioned or ones in the context.
- Never cite research, statistics or other businesses. Plain, warm, professional English.`;
  function assistValid(answers, ask) {
    const a = obj(answers);
    const sops = arr(a.sops);
    if (ask.action === 'talk' || ask.action === 'import') return typeof ask.text === 'string' && ask.text.trim().length >= 20;
    if (ask.action === 'expand') return sops.some(s => s && s.id === ask.target_id);
    if (ask.action === 'improve') { const [sid] = String(ask.target_id || '').split('|'); return sops.some(s => s && s.id === sid); }
    return false;
  }
  function assistPrompt(def, answers, ask, related) {
    const a = normalize(def, answers);
    const ctx = profileContext(def, a, related);
    const system = `You help a small-business owner turn what they know into a Standard Operating Procedure (SOP) someone else could follow without calling them. A process map shows how work moves; an SOP explains how the work gets done.\n${RULES}`;
    if (ask.action === 'talk' || ask.action === 'import') {
      const doing = ask.action === 'talk' ? 'The member described how they do a task (spoken or typed). Organize it into the SOP structure: purpose, trigger, steps with who and technology, decision points, and anything else they said.'
        : 'The member pasted an existing procedure document. Reorganize it into the SOP structure without dropping any instruction. In "issues", list what is missing and anything outdated or in conflict with the Business Profile context, only where the text gives evidence.';
      return { system, prompt: `${doing}\n\nBusiness Profile context (JSON):\n${JSON.stringify(ctx)}\n\nMember's text:\n"""\n${String(ask.text).slice(0, def.limits.source_chars)}\n"""`, schema: SOP_SCHEMA, max_tokens: 6000, timeout_ms: 45000 };
    }
    if (ask.action === 'expand') {
      const s = sopOf(a, ask.target_id); if (!s || !s.steps.length) return null;
      const steps = s.steps.map(x => ({ id: x.id, title: x.title, notes: x.instructions, who: whoText(def, a, related, x.who), technology: x.techs.map(t => t.name), output: x.output, decision: x.decision }));
      return { system, prompt: `Expand each step of the SOP "${s.general.title}" into clear instructions someone else could follow. Keep each step's meaning; don't add steps. Use the step's notes, technology and output. Use [placeholders] for any specific detail you don't know.\nPurpose: ${s.general.purpose || '(not written)'}\nBusiness Profile context (JSON):\n${JSON.stringify(ctx)}\nSteps (JSON):\n${JSON.stringify(steps)}\n\nReturn {"steps": [{"id", "instructions", "output", "quality"}]} with the same ids.`,
        schema: { type: 'object', additionalProperties: false, required: ['steps'], properties: { steps: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['id', 'instructions', 'output', 'quality'], properties: { id: { type: 'string' }, instructions: { type: 'string' }, output: { type: 'string' }, quality: { type: 'string' } } } } } }, max_tokens: 6000, timeout_ms: 45000 };
    }
    if (ask.action === 'improve') {
      const [sid, rid] = String(ask.target_id).split('|');
      const s = sopOf(a, sid); const rec = def.recommendations[rid];
      if (!s || !rec) return null;
      const fields = improveFields(def, rid);
      const cur = docData(def, a, related, sid);
      return { system, prompt: `Recommendation to improve: "${rec.title}". Why: ${def.why[rid]}\nThe member answered these questions (JSON): ${ask.text || '(no answers yet)'}\nCurrent SOP (JSON): ${JSON.stringify({ title: cur.title, general: cur.general, start: cur.start, steps: cur.steps.map(x => ({ n: x.n, title: x.title, who: x.who, instructions: x.instructions })), rules: cur.rules, quality: cur.quality })}\nBusiness Profile context (JSON): ${JSON.stringify(ctx)}\n\nIf the member's answers are enough, write improved text for these fields only: ${fields.join(', ')}, in SOP wording, using only what they said. If they aren't, return no updates and ask up to 3 clarifying "questions". Return {"updates": [{"field", "text"}], "questions": [{"q", "field"}], "note"}.`,
        schema: { type: 'object', additionalProperties: false, required: ['updates', 'questions', 'note'], properties: { note: { type: 'string' },
          updates: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['field', 'text'], properties: { field: { type: 'string' }, text: { type: 'string' } } } },
          questions: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['q', 'field'], properties: { q: { type: 'string' }, field: { type: 'string' } } } } } } };
    }
    return null;
  }
  const TEXT_FIELDS = ['general.purpose', 'general.scope', 'start.trigger', 'start.prereqs', 'start.resources', 'start.access', 'rules.cannot_follow', 'rules.exceptions', 'rules.escalate_when', 'rules.independent',
    'quality.success', 'quality.verify', 'quality.next', 'quality.record', 'maint.triggers'];
  function improveFields(def, rid) { return arr((def.recommendations[rid] || {}).questions).map(q => q.field).filter(f => TEXT_FIELDS.includes(f)); }
  function cleanText(t, n) { const s = txt(t, n || 1200); return s && !OUTSIDE.test(s) && !VERIFIED.test(s) && !SAVE.test(s) ? s : ''; }
  // An AI draft becomes an SOP the member reviews; every field it filled is marked until they edit or confirm it.
  function sopFromAi(def, answers, related, reply, kind, text, name) {
    const a = normalize(def, answers);
    const r = obj(reply);
    const s = blank(def, kind);
    s.source = { kind, name: str(name, 160), text: txt(text, def.limits.source_chars), at: nowIso() };
    s.draft_from = 'ai';
    const label = kind === 'talk' ? 'Your description' : 'Your document';
    const put = (path, v) => { const t = cleanText(v); if (!t) return; const [sec, key] = path.split('.'); s[sec][key] = t; s.src[path] = label; s.ai[path] = true; };
    s.general.title = str(r.title, 140) || (kind === 'import' ? str(name, 80).replace(/\.[a-z0-9]+$/i, '') : 'New procedure');
    put('general.purpose', r.purpose); put('general.scope', r.scope); put('start.trigger', r.trigger); put('start.prereqs', r.prereqs); put('start.resources', r.resources); put('start.access', r.access);
    put('rules.cannot_follow', r.cannot_follow); put('rules.exceptions', r.exceptions); put('rules.escalate_when', r.escalate_when); put('quality.success', r.success); put('quality.verify', r.verify);
    const owner = matchWho(def, a, related, str(r.owner, 120));
    if (hasWho(owner)) { s.general.owner = owner; s.src['general.owner'] = label; }
    const mentioned = techNamesIn(def, a, related, String(text || ''));
    const allowedTech = n => mentioned.some(m => lc(m) === lc(n)) || techs(def, a, related).some(t => lc(t.name) === lc(n));
    const techRefs = names => { const out = []; for (const n of arr(names).map(x => str(x, 60)).filter(allowedTech)) { const m = matchTechs(def, a, related, [n])[0] || addTech(def, a, n); if (m && !out.some(y => y.id === m.id)) out.push(m); } return out; };
    s.steps = arr(r.steps).slice(0, def.limits.steps).map(x => {
      const st = normStep(def, { title: cleanText(x.title, 160), instructions: cleanText(x.instructions, 3000), who: str(x.who, 80) ? matchWho(def, a, related, x.who) : {}, techs: techRefs(x.technology),
        output: cleanText(x.output, 600), decision: cleanText(x.decision), quality: cleanText(x.quality, 800), handoff: cleanText(x.handoff, 800), src: kind });
      st.ai = ['instructions', 'output', 'decision', 'quality', 'handoff'].filter(f => st[f]);
      return st;
    }).filter(st => st.title);
    s.start.techs = techRefs(r.technology); for (const st of s.steps) for (const t of st.techs) if (!s.start.techs.some(y => y.id === t.id)) s.start.techs.push(t);
    s.general.roles = responsible(def, s);
    const FQ = ['general.purpose', 'start.trigger', 'start.prereqs', 'start.access', 'rules.cannot_follow', 'rules.exceptions', 'rules.escalate_when', 'quality.success', 'quality.verify', 'step.who'];
    s.followups = arr(r.questions).map(q => ({ id: newId('q'), q: cleanText(q.q, 300), field: FQ.includes(q.field) ? q.field : 'general.purpose', step_id: q.field === 'step.who' ? (s.steps.find(x => !hasWho(x.who)) || {}).id || null : null, state: 'open' })).filter(q => q.q).slice(0, 5);
    if (!s.followups.length && kind === 'talk') s.followups = followupsFor(def, a, related, s);
    s.issues = kind === 'import' ? [...arr(r.issues).map(i => ({ kind: ['missing', 'conflict', 'outdated', 'note'].includes(i.kind) ? i.kind : 'note', text: cleanText(i.text, 400) })).filter(i => i.text), ...importIssues(def, a, related, s, String(text || '')).filter(i => i.kind !== 'missing')].slice(0, 8) : [];
    return { sop: normSop(def, s), added: a.added };
  }
  function cleanAssist(def, answers, ask, reply) {
    const r = obj(reply);
    if (ask.action === 'talk' || ask.action === 'import') {
      if (!arr(r.steps).length) return { suggestions: [], source: 'ai' };
      return { suggestions: [{ kind: 'sop', reply: r }], source: 'ai' };
    }
    if (ask.action === 'expand') {
      const a = normalize(def, answers); const s = sopOf(a, ask.target_id); if (!s) return { suggestions: [], source: 'ai' };
      const ids = new Set(s.steps.map(x => x.id));
      const out = arr(r.steps).filter(x => ids.has(obj(x).id)).map(x => ({ id: x.id, instructions: cleanText(x.instructions, 3000), output: cleanText(x.output, 600), quality: cleanText(x.quality, 800) })).filter(x => x.instructions);
      return { suggestions: out.length ? [{ kind: 'expand', steps: out }] : [], source: 'ai' };
    }
    if (ask.action === 'improve') {
      const [, rid] = String(ask.target_id).split('|');
      const allowed = improveFields(def, rid);
      const updates = arr(r.updates).filter(u => allowed.includes(obj(u).field)).map(u => ({ field: u.field, text: cleanText(u.text) })).filter(u => u.text);
      const questions = arr(r.questions).map(q => ({ q: cleanText(obj(q).q, 300), field: str(q.field, 40) })).filter(q => q.q).slice(0, 3);
      if (!updates.length && !questions.length) return { suggestions: [], source: 'ai' };
      return { suggestions: [{ kind: 'improve', rec: rid, updates, questions, note: cleanText(r.note, 300) }], source: 'ai' };
    }
    return { suggestions: [], source: 'ai' };
  }
  // Without AI: the built-in readers, and improvements that use the member's own answers as written.
  function assistLocal(def, answers, ask, related) {
    if (ask.action === 'talk' || ask.action === 'import') return { suggestions: [{ kind: 'local' }], source: 'local' };
    if (ask.action === 'expand') {
      const a = normalize(def, answers); const s = sopOf(a, ask.target_id);
      const steps = s ? s.steps.filter(x => !x.instructions).map(x => ({ id: x.id, instructions: `${x.title}${x.techs.length ? ` in ${listJoin(x.techs.map(t => t.name))}` : ''}. [Where to find it, what to enter or send, and how you know it worked]`, output: x.output || '', quality: x.quality || '' })) : [];
      return { suggestions: steps.length ? [{ kind: 'expand', steps, local: true }] : [], source: 'local' };
    }
    if (ask.action === 'improve') {
      const [, rid] = String(ask.target_id).split('|');
      let given = {}; try { given = JSON.parse(ask.text || '{}'); } catch { given = {}; }
      const allowed = improveFields(def, rid);
      const updates = Object.entries(obj(given)).filter(([f, v]) => allowed.includes(f) && txt(v, 1200)).map(([f, v]) => ({ field: f, text: txt(v, 1200) }));
      return { suggestions: [{ kind: 'improve', rec: rid, updates, questions: updates.length ? [] : arr((def.recommendations[rid] || {}).questions), note: '', local: true }], source: 'local' };
    }
    return { suggestions: [], source: 'local' };
  }
  // The assessment narrative ("What this means") in the member's terms; checked against the facts.
  function facts(def, answers, related) {
    const a = normalize(def, answers);
    const s = sopOf(a, a.active); if (!s) return null;
    const r = assess(def, a, related, s.id);
    if (!r || !s.steps.length) return null;
    return { sop: s.general.title, steps: s.steps.length, overall: r.overall, band: r.band.label, scores: r.scores, critical: r.critical.map(c => c.text), weaknesses: r.weaknesses.map(w => w.text),
      missing: r.missing.map(m => m.label), implications: r.implications.map(i => i.text), tested: s.tested, sig: r.sig };
  }
  function synthesisPrompt(def, answers, related) {
    const f = facts(def, answers, related);
    if (!f) return null;
    return { system: 'You explain, for a small-business owner, what the gaps in one of their SOPs could mean for their business. Use only the facts given. Keep missing information separate from confirmed weaknesses. Use “may”, “could” or “suggests” for anything inferred. Consider owner dependency, training, consistency, customer experience, rework, decision bottlenecks, scalability, delegation readiness and continuity, but only where the facts support it. Never estimate money, time saved or revenue. Never cite research, statistics or other businesses. Never say anything is verified or guaranteed. Address the owner as “you”. No lists.',
      prompt: `Facts (JSON):\n${JSON.stringify(f)}\n\nReturn JSON: {"means": "3–5 sentences on what this combination of gaps could mean for the business"}`,
      schema: { type: 'object', additionalProperties: false, required: ['means'], properties: { means: { type: 'string' } } } };
  }
  function groundedCheck(def, answers, related) {
    const f = facts(def, answers, related);
    const nums = new Set(JSON.stringify(f || {}).match(/\d+(\.\d+)?/g) || []);
    return text => {
      const t = String(text || '');
      if (!t) return true;
      if (t.length > 1600) return false;
      if (OUTSIDE.test(t) || VERIFIED.test(t) || SAVE.test(t) || /\$/.test(t)) return false;
      return !(t.match(/\d+(\.\d+)?/g) || []).some(n => !nums.has(n));
    };
  }
  function cleanSynthesis(def, answers, related, reply) {
    const a = normalize(def, answers);
    const f = facts(def, a, related); if (!f) return null;
    const t = str(obj(reply).means, 1600);
    if (!t || !groundedCheck(def, a, related)(t)) return null;
    return { sid: a.active, sig: f.sig, means: t };
  }

  // ------------------------------------------------------------ Day 11, status, results, Business Profile
  function validateSubmit(def, answers) {
    const a = normalize(def, answers);
    if (!a.sops.length) return { complete: false, missing: [{ id: 'sop', label: 'Create an SOP.' }] };
    if (a.sops.some(s => s.status !== 'archived' && minimum(def, s).complete)) return { complete: true, missing: [] };
    const s = sopOf(a, a.active) || a.sops[0];
    return { complete: false, missing: minimum(def, s).missing.map(m => ({ id: m.id, label: `Add: ${m.label}.`, section: m.section })) };
  }
  function hasAnyAnswer(answers) { return arr(obj(answers).sops).length > 0; }
  function deriveStatus(answers, submittedAt) { return submittedAt ? 'completed' : hasAnyAnswer(answers) ? 'in_progress' : 'not_started'; }
  function progress(def, answers) {
    const a = normalize(def, answers);
    const live = a.sops.filter(s => s.status !== 'archived');
    const done = live.filter(s => minimum(def, s).complete).length;
    return { answered: done, total: Math.max(1, live.length), label: live.length ? `${plural(live.length, 'SOP')} · ${done} complete` : 'Not started' };
  }
  function computeResults(def, answers) {
    const a = normalize(def, answers);
    const live = a.sops.filter(s => s.status !== 'archived');
    return { schema_version: SCHEMA_VERSION, sops: live.length, complete: live.filter(s => minimum(def, s).complete).length, label: `${plural(live.length, 'SOP')} in your library` };
  }
  function resultLabel(results) { return results && results.label ? results.label : null; }
  // For the Business Profile and the Week Two Business Systems Plan: the library, readiness and what still needs documenting.
  function profileSection(def, answers, related) {
    const a = normalize(def, answers);
    const W = w => whoText(def, a, related, w);
    const live = a.sops.filter(s => s.status !== 'archived');
    const rows = live.map(s => {
      const sm = summary(def, a, related, s);
      const r = assess(def, a, related, s.id);
      return {
        shareable: { id: s.id, code: s.code, title: sm.title, function: s.general.function, process: s.general.process, owner: W(s.general.owner) || null, roles: sm.roles,
          maintainer: W(s.maint.maintainer) || null, status: s.status, status_label: sm.status_label, version: sm.version, tested: s.tested, complete: sm.complete, steps: s.steps.length,
          technology: uniq([...s.start.techs, ...s.steps.flatMap(x => x.techs)].map(t => t.name)), standards: s.quality.standards.map(x => x.name),
          next_review: sm.next_review, due_for_review: sm.due, updated_at: sm.updated_at,
          transferability: r ? { overall: r.overall, band: r.band.label } : null },
        private: { id: s.id, scores: r ? r.scores : null, overall: r ? r.overall : null, band: r ? r.band.label : null, critical: r ? r.critical.map(c => c.text) : [],
          weaknesses: r ? r.weaknesses.map(w => w.text) : [], missing: r ? r.missing.map(m => m.label) : [],
          dependencies: s.steps.filter(x => x.who.kind === 'me').map(x => x.title), outstanding: r ? r.recommendations.slice(0, 5).map(x => x.title) : [],
          history: s.assessments.map(h => ({ at: h.at, overall: h.overall })), handoff_test: Object.keys(s.handoff.answers).length ? { answers: s.handoff.answers, at: s.handoff.at } : null },
      };
    });
    const needs = processesNeeding(def, a, related);
    const documented = uniq(live.filter(s => s.general.process && isDocumented(s) && minimum(def, s).complete).map(s => s.general.process.id));
    const scored = rows.filter(r => r.private.overall !== null);
    const d11 = a.day11 ? sopOf(a, a.day11.sop_id) : null;
    return {
      shareable: { sops: rows.map(r => r.shareable), first_sop_id: d11 ? d11.id : null, documented_process_ids: documented,
        undocumented_processes: needs.map(n => ({ id: n.id, name: n.name, function: n.function, recommended: n.recommended, reasons: n.why.map(w => w.text), draft_sop_id: n.draft_sop_id })),
        priorities: needs.filter(n => n.recommended).map(n => ({ id: n.id, name: n.name, reasons: n.why.map(w => w.text) })),
        counts: dashboard(def, a, related), functions: uniq(live.map(s => s.general.function && s.general.function.name).filter(Boolean)),
        technology: uniq(rows.flatMap(r => r.shareable.technology)), proposed_additions: { roles: a.added.roles, technologies: a.added.techs, functions: a.added.functions, processes: a.added.processes } },
      private: { sops: rows.map(r => r.private), average_transferability: scored.length ? Math.round(scored.reduce((n, r) => n + r.private.overall, 0) / scored.length) : null,
        owner_dependent_steps: rows.reduce((n, r) => n + r.private.dependencies.length, 0), critical_issues: rows.reduce((n, r) => n + r.private.critical.length, 0) },
    };
  }
  function checkDefinition(def) {
    const errs = [];
    if (def.dimensions.map(d => d.id).join() !== DIMS.join()) errs.push('dimensions');
    if (def.statuses.map(s => s.id).join() !== STATUSES.join()) errs.push('statuses');
    for (const [id, r] of Object.entries(def.recommendations)) { if (!DIMS.includes(r.dimension)) errs.push(`rec ${id} dimension`); if (!def.why[id]) errs.push(`rec ${id} why`); if (!def.sections.some(s => s.id === r.section)) errs.push(`rec ${id} section`); }
    let prev = -1; for (const b of def.bands) { if (b.min !== prev + 1) errs.push(`band ${b.id}`); prev = b.max; } if (prev !== 100) errs.push('bands end');
    if (!def.review_cycles.some(c => c.id === def.default_review)) errs.push('default_review');
    return errs;
  }

  return { TOOL_ID, SCHEMA_VERSION, STATUSES, DIMS, CONTENT_KEYS, TEXT_FIELDS, roles, techs, functions, standards, decisions, processes, normalize, normStep, newId, blank, newSop, fromProcess, fromTalk,
    followupsFor, answerFollowup, fromImport, splitClauses, techNamesIn, matchWho, matchTechs, addTech, addRole, addFunction, addProcess, roleWho, whoText, whoKey, hasWho, responsible,
    addStep, duplicateStep, removeStep, moveStep, duplicateSop, saveVersion, restoreVersion, changedSections, setStatus, markReviewed, nextReview, versionLabel, minimum, actionable, sectionState,
    spec, scores, assess, bandOf, recordAssessment, improveFields, summary, dashboard, processesNeeding, changes, acceptChange, keepChange, docData,
    assistValid, assistPrompt, cleanAssist, assistLocal, sopFromAi, facts, synthesisPrompt, groundedCheck, cleanSynthesis,
    validateSubmit, hasAnyAnswer, deriveStatus, progress, computeResults, resultLabel, profileSection, checkDefinition, plural, listJoin, words };
});
