/* Omi Toolkit · Operational Systems Audit engine (Week 2 · Day 8, schema version 1).
   Pure functions, browser + server. Inventory → sort (missing / informal / established / future need) →
   assess (five maturity dimensions, owner dependency, involvement, impact) → Operational Systems Profile.
   Rules decide every finding; AI (host-provided, optional) only rewrites the wording, from these facts.

   answers: { step, systems: [{ id, area, name, custom, from }], status: { <id>: 'missing'|'informal'|'established'|'future' },
              assess: { <id>: { repeatability, documentation, ownership, transferability, reliability: 0-3|'unknown',
                                dependency, frequency, impact: <level id>|'unknown', hours: number|null, when } },
              dismissed: [<library id>], priority: { id, chosen_at } | null, ai: { sig, ... } | null }
   related (connected mode): { profile: <Business Profile> }. Standalone mode passes nothing. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.OmiToolkit = root.OmiToolkit || {};
    root.OmiToolkit.engines = root.OmiToolkit.engines || {};
    root.OmiToolkit.engines['operational-systems-audit'] = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TOOL_ID = 'operational-systems-audit';
  const SCHEMA_VERSION = 1;
  const ISO = /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/;
  const SID = /^[a-z0-9_]{1,40}$/;
  const STATUSES = ['missing', 'informal', 'established', 'future'];
  const CURRENT = ['informal', 'established'];
  const UNKNOWN = 'unknown';
  const str = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
  const para = (v, max) => (typeof v === 'string' ? v.replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, max) : '');
  const arr = v => (Array.isArray(v) ? v : []);
  const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  const plural = (n, w, p) => `${n} ${n === 1 ? w : p || `${w}s`}`;
  const listJoin = a => (a.length < 2 ? a.join('') : a.length === 2 ? `${a[0]} and ${a[1]}` : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
  // Answer labels are in the owner's voice ("Needs me for key steps"); findings speak to them.
  const you = s => String(s || '').replace(/\bI\b/g, 'you').replace(/\bme\b/g, 'you').replace(/\bmy\b/g, 'your');
  const withA = s => (/^shared/i.test(s) ? lower1(s) : `${/^[aeiou]/i.test(s) ? 'an' : 'a'} ${lower1(s)}`);
  const lower1 = s => (s && !/^[A-Z]{2}/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
  function hash(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(36); }

  // ------------------------------------------------------------ taxonomy
  const area = (def, id) => def.areas.find(a => a.id === id) || null;
  function library(def) { return def.areas.flatMap(a => a.systems.map(s => ({ id: s.id, name: s.name, area: a.id }))); }
  function libSystem(def, id) { for (const a of def.areas) { const s = a.systems.find(x => x.id === id); if (s) return { id: s.id, name: s.name, area: a.id, keywords: s.keywords }; } return null; }
  // What the curriculum's Systems Explorer shows: the same taxonomy the audit uses.
  function explorerData(def) {
    return { heading: def.explorer.heading, instructions: def.explorer.instructions, systems_label: def.explorer.systems_label, note: def.explorer.note,
      areas: def.areas.map(a => ({ id: a.id, name: a.name, icon: a.icon, tagline: a.tagline, description: a.description, systems: a.systems.map(s => s.name) })) };
  }

  // ------------------------------------------------------------ normalize
  const dimIds = def => def.dimensions.map(d => d.id);
  const levelIds = q => q.levels.map(l => l.id);
  function normalizeAssess(def, x) {
    x = obj(x);
    const o = {};
    for (const id of dimIds(def)) { const v = x[id]; if (v === UNKNOWN || (Number.isInteger(v) && v >= 0 && v <= 3)) o[id] = v; }
    for (const q of [def.dependency, def.frequency, def.impact]) { const v = x[q.id]; if (v === UNKNOWN || levelIds(q).includes(v)) o[q.id] = v; }
    const h = typeof x.hours === 'string' && x.hours.trim() !== '' ? Number(x.hours) : x.hours;
    if (typeof h === 'number' && Number.isFinite(h) && h >= 0 && h <= def.limits.hours) o.hours = Math.round(h * 2) / 2;
    if (levelIds(def.future_when).includes(x.when)) o.when = x.when;
    return o;
  }
  function normalize(def, answers) {
    const a = obj(answers);
    const seen = new Set();
    const systems = [];
    for (const s of arr(a.systems)) {
      if (systems.length >= def.limits.systems) break;
      const x = obj(s);
      if (!SID.test(String(x.id || '')) || seen.has(x.id)) continue;
      const lib = libSystem(def, x.id);
      const custom = !lib;
      if (custom && !/^c_[a-z0-9]{4,12}$/.test(x.id)) continue;
      const ar = lib ? lib.area : (area(def, x.area) ? x.area : null);
      const name = lib ? lib.name : str(x.name, def.limits.name);
      if (!ar || !name) continue;
      seen.add(x.id);
      systems.push({ id: x.id, area: ar, name, custom, from: x.from === 'profile' ? 'profile' : custom ? 'custom' : 'library' });
    }
    const status = {}, assess = {};
    for (const s of systems) {
      const v = obj(a.status)[s.id];
      if (STATUSES.includes(v)) status[s.id] = v;
      const as = normalizeAssess(def, obj(a.assess)[s.id]);
      if (Object.keys(as).length) assess[s.id] = as;
    }
    const lib = new Set(library(def).map(s => s.id));
    const dismissed = [...new Set(arr(a.dismissed).filter(id => lib.has(id) && !seen.has(id)))];
    const p = obj(a.priority);
    const priority = p.id && seen.has(p.id) && status[p.id] && status[p.id] !== 'future' ? { id: p.id, chosen_at: ISO.test(p.chosen_at || '') ? p.chosen_at : null } : null;
    const ai = a.ai && typeof a.ai === 'object' && typeof a.ai.sig === 'string' ? cleanStored(a.ai) : null;
    const step = ['intro', 'inventory', 'sort', 'assess', 'profile'].includes(a.step) ? a.step : 'intro';
    return { step, systems, status, assess, dismissed, priority, ai };
  }
  function cleanStored(x) {
    const out = { sig: str(x.sig, 40), generated_at: ISO.test(x.generated_at || '') ? x.generated_at : null, headline: str(x.headline, 200), summary: para(x.summary, 1500), connections: {}, priorities: {} };
    for (const [k, v] of Object.entries(obj(x.connections))) if (/^[a-z0-9_:-]{1,80}$/.test(k) && typeof v === 'string') out.connections[k] = para(v, 600);
    for (const [k, v] of Object.entries(obj(x.priorities))) if (SID.test(k) && typeof v === 'string') out.priorities[k] = para(v, 600);
    return out;
  }
  function newCustomId() { return `c_${Math.random().toString(36).slice(2, 10).padEnd(6, '0')}`; }

  // ------------------------------------------------------------ assessment state
  function required(def, status) {
    if (CURRENT.includes(status)) return [...dimIds(def), def.dependency.id, def.frequency.id, def.impact.id];
    if (status === 'missing') return [def.impact.id];
    return [];
  }
  // complete: every required answer given ("Not sure" counts as an answer).
  function assessState(def, a, id) {
    const st = a.status[id];
    const req = required(def, st);
    const x = a.assess[id] || {};
    const answered = req.filter(k => x[k] !== undefined).length;
    return { required: req.length, answered, complete: answered === req.length, started: answered > 0 };
  }
  // Maturity of an informal or established system, 0–100, from the dimensions answered with a level.
  // Fewer than three known dimensions: not rated ("uncertain" when answered "Not sure", "incomplete" when unanswered).
  function maturity(def, a, id) {
    const st = a.status[id];
    if (!CURRENT.includes(st)) return null;
    const x = a.assess[id] || {};
    const dims = dimIds(def);
    const known = dims.filter(k => Number.isInteger(x[k]));
    const answered = dims.filter(k => x[k] !== undefined);
    const byDim = Object.fromEntries(dims.map(k => [k, Number.isInteger(x[k]) ? Math.round((x[k] / 3) * 100) : null]));
    if (known.length < 3) return { score: null, band: null, state: answered.length < dims.length ? 'incomplete' : 'uncertain', known: known.length, by: byDim };
    const score = Math.round(known.reduce((t, k) => t + x[k], 0) / known.length / 3 * 100);
    const band = def.maturity_bands.slice().reverse().find(b => score >= b.min);
    return { score, band: band.id, band_label: band.label, state: 'rated', known: known.length, by: byDim };
  }
  const DEP = { none: 0, light: 1, key_steps: 2, total: 3 };
  const FREQ = { rarely: 1, monthly: 1.05, weekly: 1.15, daily: 1.3, many_daily: 1.4 };
  const IMPACT = { low: 1, moderate: 2, high: 3, critical: 4 };
  const label = (q, id) => (id === UNKNOWN ? 'Not sure' : (q.levels.find(l => l.id === id) || {}).label || '');

  // Weight used to rank vulnerabilities and priorities. Missing systems carry their full impact;
  // current ones weigh impact by how fragile they are, how much they need the owner and how often.
  function riskScore(def, a, id) {
    const st = a.status[id];
    const x = a.assess[id] || {};
    const imp = IMPACT[x.impact] || 2;
    // A missing system carries its full impact; someone (usually the owner) covers the gap by hand.
    if (st === 'missing') return x.impact === undefined ? 0 : imp * 1.3 * 1.35 * 1.15;
    if (!CURRENT.includes(st)) return 0;
    const m = maturity(def, a, id);
    if (x.impact === undefined && (!m || m.state === 'incomplete')) return 0;
    const gap = m && m.score !== null ? 1 - m.score / 100 : 0.6;
    const dep = x.dependency in DEP ? DEP[x.dependency] : 1.5;
    const freq = FREQ[x.frequency] || 1.15;
    // A stable system that runs without the owner isn't a vulnerability, whatever its impact.
    if (m && m.state === 'rated' && m.score >= 70 && dep <= 1) return 0;
    return imp * (0.3 + gap) * (1 + dep * 0.35) * freq;
  }

  // ------------------------------------------------------------ Business Profile (connected mode)
  function profileOf(related) { return related && related.profile && related.profile.shareable ? related.profile : null; }
  // Suggestions are never added on their own: each one says why, and the member adds or dismisses it.
  function suggestions(def, answers, related) {
    const P = profileOf(related);
    if (!P) return [];
    const a = normalize(def, answers);
    const have = new Set(a.systems.map(s => s.id));
    const skip = new Set([...have, ...a.dismissed]);
    const out = new Map();
    const add = (id, why) => { if (skip.has(id)) return; const s = libSystem(def, id); if (!s) return; const e = out.get(id) || { id, name: s.name, area: s.area, why: [] }; if (!e.why.includes(why) && e.why.length < 2) e.why.push(why); out.set(id, e); };
    const fns = arr(P.shareable.business_structure && P.shareable.business_structure.functions).filter(f => f && f.current && f.current.owner !== 'not_applicable');
    for (const f of fns) for (const id of arr(def.from_functions[f.id])) add(id, `Day 2: ${f.name} is part of your business.`);
    // Words in your roles' outcomes and responsibilities, your decisions and your standards.
    const texts = [];
    for (const r of arr(P.shareable.roles).filter(r => !r.archived)) {
      for (const o of arr(r.outcomes)) if (o && o.text) texts.push([o.text, `Day 4: ${r.title} outcome “${o.text}”`]);
      for (const x of arr(r.responsibilities)) { const t = typeof x === 'string' ? x : x && (x.text || x.name); if (t) texts.push([t, `Day 4: ${r.title} responsibility “${t}”`]); }
    }
    const dr = P.shareable.decision_rights;
    for (const d of arr(dr && dr.decisions)) if (d && d.name) texts.push([d.name, `Day 5 decision “${d.name}”`]);
    for (const s of arr(P.shareable.working_standards && P.shareable.working_standards.standards)) { const t = s && (s.name || s.title); if (t) texts.push([t, `Day 6 standard “${t}”`]); }
    for (const ar of def.areas) for (const s of ar.systems) {
      const re = new RegExp(`\\b(${s.keywords.map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'i');
      const hit = texts.find(([t]) => re.test(t));
      if (hit) add(s.id, hit[1].length > 140 ? `${hit[1].slice(0, 137)}…”` : hit[1]);
    }
    const audit = P.private && P.private.operations_audit;
    for (const g of arr(audit && audit.gaps)) for (const id of arr(def.audit_gaps[g.ref])) add(id, `Day 1: your Operations Audit flagged ${g.label}.`);
    return [...out.values()].sort((x, y) => def.areas.findIndex(r => r.id === x.area) - def.areas.findIndex(r => r.id === y.area)).slice(0, 18);
  }
  // Who the Business Profile says owns each area today (Day 2 functions and Day 4 roles), for the assessment
  // and for comparing assigned ownership with actual dependency.
  function ownershipFor(def, related, areaId) {
    const P = profileOf(related);
    if (!P) return null;
    const ar = area(def, areaId);
    const fns = arr(P.shareable.business_structure && P.shareable.business_structure.functions).filter(f => ar.function_ids.includes(f.id) && f.current && f.current.owner !== 'not_applicable');
    const roles = arr(P.shareable.roles).filter(r => !r.archived && r.status !== 'future' && arr(r.functions).some(f => ar.function_ids.includes(f.id || f)));
    const decisions = arr(P.shareable.decision_rights && P.shareable.decision_rights.decisions).filter(d => ar.function_ids.includes(d.function_id) && d.state !== 'future');
    if (!fns.length && !roles.length && !decisions.length) return null;
    const roleTitle = id => (arr(P.shareable.roles).find(r => r.id === id) || {}).title || (id === 'owner' ? 'the business owner' : null);
    return {
      functions: fns.map(f => ({ id: f.id, name: f.name, owner: f.current.owner, owner_label: f.current.owner_label || f.current.owner, person: f.current.person || null, next_owner: f.next && f.next.owner, next_label: f.next && f.next.owner_label })),
      roles: roles.map(r => ({ id: r.id, title: r.title, by_owner: r.arrangement === 'owner', person: r.owner_name || null })),
      decisions: decisions.map(d => ({ id: d.id, name: d.name, role: roleTitle(d.role_id), by_owner: d.role_id === 'owner' || (arr(P.shareable.roles).find(r => r.id === d.role_id) || {}).arrangement === 'owner', level: d.level })),
    };
  }
  function ownershipLine(o) {
    if (!o) return '';
    const bits = o.functions.map(f => `${f.name}: ${f.owner === 'me' ? 'owned by you' : `owned by ${f.person ? `${f.person} (${lower1(f.owner_label)})` : lower1(f.owner_label)}`}`);
    const rs = o.roles.filter(r => !r.by_owner).map(r => `${r.title}${r.person ? ` (${r.person})` : ''}`);
    if (rs.length) bits.push(`Role${rs.length === 1 ? '' : 's'}: ${rs.join(', ')}`);
    return bits.join(' · ');
  }

  // ------------------------------------------------------------ analysis
  function analysis(def, answers, related) {
    const a = normalize(def, answers);
    const name = id => (a.systems.find(s => s.id === id) || {}).name;
    const areaName = id => (area(def, id) || {}).short;
    const sorted = a.systems.filter(s => a.status[s.id]);
    const by = Object.fromEntries(STATUSES.map(k => [k, sorted.filter(s => a.status[s.id] === k)]));
    const counts = Object.fromEntries(STATUSES.map(k => [k, by[k].length]));
    const current = [...by.informal, ...by.established];
    const assessed = sorted.filter(s => required(def, a.status[s.id]).length && assessState(def, a, s.id).complete);
    const toAssess = sorted.filter(s => required(def, a.status[s.id]).length);
    // Inventory by area.
    const areas = def.areas.map(ar => ({ id: ar.id, name: ar.name, short: ar.short, systems: a.systems.filter(s => s.area === ar.id).map(s => ({ id: s.id, name: s.name, status: a.status[s.id] || null })) }));
    // Maturity of current systems.
    const mat = current.map(s => ({ id: s.id, name: s.name, area: s.area, status: a.status[s.id], ...maturity(def, a, s.id) }));
    const rated = mat.filter(m => m.state === 'rated');
    const avg = rated.length ? Math.round(rated.reduce((t, m) => t + m.score, 0) / rated.length) : null;
    const dimAvg = def.dimensions.map(d => { const v = rated.map(m => m.by[d.id]).filter(x => x !== null); return { id: d.id, label: d.label, score: v.length ? Math.round(v.reduce((t, x) => t + x, 0) / v.length) : null }; });
    // Owner dependency.
    const dep = current.map(s => ({ id: s.id, name: s.name, area: s.area, status: a.status[s.id], x: a.assess[s.id] || {} }));
    const heavy = dep.filter(d => d.x.dependency === 'key_steps' || d.x.dependency === 'total');
    const depAnswered = dep.filter(d => d.x.dependency && d.x.dependency !== UNKNOWN);
    const hoursKnown = dep.filter(d => typeof d.x.hours === 'number');
    const hours = hoursKnown.reduce((t, d) => t + d.x.hours, 0);
    const daily = dep.filter(d => d.x.frequency === 'daily' || d.x.frequency === 'many_daily');
    const establishedButDependent = heavy.filter(d => d.status === 'established');
    const heavyByArea = def.areas.map(ar => ({ id: ar.id, short: ar.short, n: heavy.filter(d => d.area === ar.id).length })).filter(x => x.n).sort((x, y) => y.n - x.n);
    const patterns = [];
    if (heavy.length) patterns.push({ id: 'share', text: depAnswered.length === 1 ? `The one current system you rated for dependency, ${heavy[0].name}, ${heavy[0].x.dependency === 'total' ? 'can’t happen without you' : 'needs you at key steps'}.`
      : `Of the ${plural(depAnswered.length, 'current system')} you rated for dependency, ${heavy.length === depAnswered.length ? `all ${heavy.length}` : heavy.length} need${heavy.length === 1 ? 's' : ''} you at key steps or can’t happen without you.` });
    if (heavyByArea.length && heavyByArea[0].n >= 2) patterns.push({ id: 'area', text: `Your involvement concentrates in ${heavyByArea[0].short}: ${listJoin(heavy.filter(d => d.area === heavyByArea[0].id).map(d => d.name))}.` });
    if (establishedButDependent.length) patterns.push({ id: 'established', text: `${listJoin(establishedButDependent.map(d => d.name))} ${establishedButDependent.length === 1 ? 'is' : 'are'} established, yet still ${establishedButDependent.length === 1 ? 'depends' : 'depend'} on you. A system that needs you at key steps is established in name more than in practice.` });
    if (daily.length) patterns.push({ id: 'daily', text: `You’re pulled into ${listJoin(daily.map(d => d.name))} daily or more.` });
    const docLow = rated.filter(m => m.by.documentation !== null && m.by.documentation <= 33 && m.by.reliability !== null && m.by.reliability >= 67);
    if (docLow.length) patterns.push({ id: 'memory', text: `${listJoin(docLow.map(m => m.name))} ${docLow.length === 1 ? 'works' : 'work'} reliably but ${docLow.length === 1 ? 'isn’t' : 'aren’t'} written down, so ${docLow.length === 1 ? 'it relies' : 'they rely'} on memory. That holds until the person who remembers is unavailable.` });
    // Vulnerabilities: the highest-risk missing or current systems, with what could follow.
    const scored = sorted.map(s => ({ s, score: riskScore(def, a, s.id) })).filter(x => x.score > 0).sort((x, y) => y.score - x.score);
    const vulnerabilities = scored.slice(0, 5).map(({ s, score }) => {
      const x = a.assess[s.id] || {};
      const st = a.status[s.id];
      const m = maturity(def, a, s.id);
      const why = [];
      if (st === 'missing') why.push('It doesn’t exist yet');
      if (x.impact && x.impact !== UNKNOWN) why.push(`Impact if it fails: ${lower1(label(def.impact, x.impact))}`);
      if (m && m.state === 'rated') why.push(`${m.band_label} (${m.score} of 100)`);
      if (x.dependency === 'total' || x.dependency === 'key_steps') why.push(you(label(def.dependency, x.dependency)));
      if (x.frequency === 'daily' || x.frequency === 'many_daily') why.push(`You’re involved ${lower1(label(def.frequency, x.frequency))}`);
      return { id: s.id, name: s.name, area: s.area, area_name: areaName(s.area), status: st, score: Math.round(score * 10) / 10, why, consequence: (area(def, s.area) || {}).consequence };
    });
    // Connections: how weak spots in one area feed problems in another.
    const weak = new Map();
    for (const v of scored) if (!weak.has(v.s.area)) weak.set(v.s.area, v.s);
    const connections = [];
    for (const l of def.links) {
      const fa = weak.get(l.from), fb = weak.get(l.to);
      if (fa && fb && connections.length < 4) connections.push({ id: `${l.from}:${l.to}`, from: l.from, to: l.to, systems: [fa.id, fb.id], text: l.text.replace('{a}', lower1(fa.name)).replace('{b}', lower1(fb.name)) });
    }
    // Where the Business Profile and these answers disagree (connected mode only).
    const contradictions = [];
    const P = profileOf(related);
    if (P) {
      for (const d of heavy) {
        const o = ownershipFor(def, related, d.area);
        if (!o) continue;
        const elsewhere = o.functions.filter(f => !['me', 'unassigned', 'shared'].includes(f.owner));
        const roles = o.roles.filter(r => !r.by_owner);
        const decs = o.decisions.filter(x => !x.by_owner && (x.level === 'independent' || x.level === 'inform'));
        const needs = d.x.dependency === 'total' ? 'can’t happen without you' : 'needs you at key steps';
        if (elsewhere.length) contradictions.push({ id: `fn:${d.id}`, system: d.id, kind: 'ownership', text: `On Day 2 you assigned ${elsewhere[0].name} to ${elsewhere[0].person || withA(elsewhere[0].owner_label)}, but ${d.name} ${needs}.`,
          meaning: 'Ownership on paper hasn’t yet become ownership in practice. The owner may need the authority, information or documentation to run it without you.' });
        else if (roles.length) contradictions.push({ id: `role:${d.id}`, system: d.id, kind: 'ownership', text: `In your Day 4 roles, the ${roles[0].title} covers ${areaName(d.area)}, but ${d.name} ${needs}.`,
          meaning: 'The role exists; the system that would let the role run it may not yet.' });
        if (decs.length && contradictions.length < 6) contradictions.push({ id: `dec:${d.id}`, system: d.id, kind: 'decision', text: `On Day 5, ${/^the business owner$/.test(decs[0].role) ? decs[0].role : `the ${decs[0].role}`} can decide “${decs[0].name}” without you, yet ${d.name} ${needs}.`,
          meaning: 'If the decision is delegated but the system isn’t, decisions may still route back to you in practice.' });
      }
      // Planned transfers (Day 2 next stage) that the system isn’t ready for yet.
      const planned = new Map();
      for (const m of rated) {
        const o = ownershipFor(def, related, m.area);
        const f = o && o.functions.find(f => f.owner === 'me' && f.next_owner && !['me', 'not_applicable', 'unassigned'].includes(f.next_owner));
        if (f && m.by.transferability !== null && m.by.transferability <= 33) planned.set(f.id, { f, systems: [...((planned.get(f.id) || {}).systems || []), m] });
      }
      for (const { f, systems } of planned.values()) if (contradictions.length < 8) contradictions.push({ id: `next:${f.id}`, system: systems[0].id, kind: 'readiness',
        text: `Day 2 plans to move ${f.name} to ${withA(f.next_label || f.next_owner)}, but you rated ${listJoin(systems.map(m => m.name))} as hard to hand off.`, meaning: 'That handoff will go more smoothly once these systems are written down and someone else can run them.' });
    }
    const priorities = recommend(def, a);
    const prof = profileType(def, counts, heavy.length, depAnswered.length, rated, avg);
    const futureList = by.future.map(s => ({ id: s.id, name: s.name, area: s.area, when: (a.assess[s.id] || {}).when || null, when_label: (a.assess[s.id] || {}).when ? label(def.future_when, a.assess[s.id].when) : null }));
    return { counts, total: sorted.length, unsorted: a.systems.length - sorted.length, areas, assessed: assessed.length, to_assess: toAssess.length,
      maturity: { average: avg, average_band: avg === null ? null : def.maturity_bands.slice().reverse().find(b => avg >= b.min).label, systems: mat.sort((x, y) => (x.score === null) - (y.score === null) || (x.score || 0) - (y.score || 0)), dimensions: dimAvg,
        incomplete: mat.filter(m => m.state === 'incomplete').map(m => m.name), uncertain: mat.filter(m => m.state === 'uncertain').map(m => m.name) },
      dependency: { heavy: heavy.map(d => d.id), rated: depAnswered.length, hours, hours_known: hoursKnown.length, daily: daily.map(d => d.id), patterns },
      missing: by.missing.map(s => ({ id: s.id, name: s.name, area: s.area, impact: (a.assess[s.id] || {}).impact || null, impact_label: (a.assess[s.id] || {}).impact ? label(def.impact, a.assess[s.id].impact) : null })),
      future: futureList, vulnerabilities, connections, contradictions, priorities, profile: prof, connected: !!P, name };
  }
  function profileType(def, counts, heavy, depRated, rated, avg) {
    const cur = counts.informal + counts.established;
    const P = id => def.profiles.find(p => p.id === id);
    if (depRated && heavy / depRated >= 0.5) return P('owner_powered');
    if (cur && counts.informal / cur >= 0.6) return P('informal');
    if (cur && counts.established / cur >= 0.6 && (!depRated || heavy / depRated < 0.3) && (avg === null || avg >= 60)) return P('systems_supported');
    return P('emerging');
  }
  // Three priority systems: by impact, fragility, owner dependency and frequency; at most two per area.
  function recommend(def, answers) {
    const a = answers.systems && answers.status && !Array.isArray(answers.status) ? answers : normalize(def, answers);
    const scored = a.systems.filter(s => a.status[s.id] && a.status[s.id] !== 'future').map(s => ({ s, score: riskScore(def, a, s.id) })).filter(x => x.score > 0).sort((x, y) => y.score - x.score);
    const out = [], perArea = {};
    const picked = [];
    for (const e of scored) { if (picked.length >= 3) break; if ((perArea[e.s.area] || 0) >= 2) continue; perArea[e.s.area] = (perArea[e.s.area] || 0) + 1; picked.push(e); }
    for (const e of scored) { if (picked.length >= 3) break; if (!picked.includes(e)) picked.push(e); }
    picked.sort((x, y) => y.score - x.score);
    for (const { s, score } of picked) {
      const x = a.assess[s.id] || {};
      const st = a.status[s.id];
      const m = maturity(def, a, s.id);
      const reasons = [];
      if (st === 'missing') reasons.push(`It’s missing, and a failure here would mean ${lower1(label(def.impact, x.impact) || 'real disruption')}.`);
      else {
        if (x.impact && x.impact !== UNKNOWN) reasons.push(`If it failed: ${lower1(label(def.impact, x.impact))}.`);
        if (m && m.state === 'rated') { const low = def.dimensions.filter(d => m.by[d.id] !== null && m.by[d.id] <= 33).map(d => d.label.toLowerCase()); reasons.push(`Rated ${m.band_label.toLowerCase()} (${m.score} of 100)${low.length ? `, lowest on ${listJoin(low)}` : ''}.`); }
        if (x.dependency === 'total' || x.dependency === 'key_steps') reasons.push(`${you(label(def.dependency, x.dependency))}${x.frequency && x.frequency !== UNKNOWN ? `, ${lower1(label(def.frequency, x.frequency))}` : ''}${typeof x.hours === 'number' ? `, about ${x.hours} hours a week` : ''}.`);
      }
      out.push({ id: s.id, name: s.name, area: s.area, status: st, score: Math.round(score * 10) / 10, reasons });
    }
    return out;
  }

  // ------------------------------------------------------------ AI wording (optional, host-provided)
  function signature(def, answers, related) {
    const x = analysis(def, answers, related);
    return hash(JSON.stringify([x.counts, x.maturity.average, x.vulnerabilities.map(v => [v.id, v.why]), x.connections.map(c => c.id), x.contradictions.map(c => c.id), x.priorities.map(p => [p.id, p.reasons]), x.dependency.patterns.map(p => p.text)]));
  }
  function facts(def, answers, related) {
    const x = analysis(def, answers, related);
    const nm = id => x.name(id);
    return {
      business: (profileOf(related) && profileOf(related).business && profileOf(related).business.name) || null,
      profile_type: x.profile.name, counts: x.counts, average_maturity: x.maturity.average, systems_needing_owner: x.dependency.heavy.length, systems_rated_for_dependency: x.dependency.rated,
      owner_hours_known: x.dependency.hours_known ? x.dependency.hours : null, not_fully_assessed: x.maturity.incomplete,
      patterns: x.dependency.patterns.map(p => p.text),
      vulnerabilities: x.vulnerabilities.map(v => ({ system: v.name, area: v.area_name, status: v.status, why: v.why, consequence: v.consequence })),
      connections: x.connections.map(c => ({ id: c.id, systems: c.systems.map(nm), draft: c.text })),
      contradictions: x.contradictions.map(c => c.text),
      priorities: x.priorities.map(p => ({ id: p.id, system: p.name, status: p.status, reasons: p.reasons })),
      missing: x.missing.map(m => m.name), future_needs: x.future.map(f => f.name),
    };
  }
  function synthesisPrompt(def, answers, related) {
    const a = normalize(def, answers);
    const x = analysis(def, a, related);
    if (!x.total || !x.priorities.length) return null;
    const F = facts(def, a, related);
    const system = `You are an operations advisor writing a short Operational Systems Profile for a small-business owner in the Smooth Operators program (Week Two, Day 8).
Write plainly and warmly, second person, specific, no hype.
Rules:
- Use only the facts in the JSON. Never invent systems, numbers, people, tools, causes or results.
- These are the owner's own self-ratings, not verified performance: say "you rated", "you described", "your answers suggest". Never say a system is proven, measured or verified.
- Explain how findings relate to each other (cause and effect across systems); don't just list gaps.
- Use "may" or "could" for consequences. No outside statistics, research or benchmarks.
- Keep each connection's meaning; improve its wording. Keep each priority's reasons; explain why it comes first.`;
    const prompt = `Facts (JSON): ${JSON.stringify(F)}
Write: "headline" (one sentence, under 20 words), "summary" (3–5 sentences connecting the most important findings), "connections" (one rewrite per connection id), "priorities" (one 1–2 sentence explanation per priority id).`;
    const schema = { type: 'object', additionalProperties: false, required: ['headline', 'summary', 'connections', 'priorities'], properties: {
      headline: { type: 'string' }, summary: { type: 'string' },
      connections: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['id', 'text'], properties: { id: { type: 'string' }, text: { type: 'string' } } } },
      priorities: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['id', 'text'], properties: { id: { type: 'string' }, text: { type: 'string' } } } } } };
    return { system, prompt, schema, sig: signature(def, a, related), max_tokens: 3000, timeout_ms: 45000 };
  }
  // AI text may only restate the member's data. It fails if it brings in a number that isn't in their data,
  // claims outside evidence, calls self-ratings verified, or says something is already fixed.
  const OUTSIDE = /\b(research|studies|study|surveys?|data)\s+(shows?|suggests?|finds?|found|indicates?|proves?)\b|\baccording to\b|\bstatistic(s|ally)?\b|\bon average\b|\bindustry (average|benchmark|standard)s?\b|\bbenchmarks?\b|\bexperts? (say|agree|recommend)\b|\b(most|many|the majority of|\d+% of) (businesses|companies|owners|leaders|founders|organizations)\b|\bproven\b|\bscientific/i;
  const VERIFIED = /\b(verified|measured|confirmed|audited)\b/i;
  const DONE = /\byou(’|')?ve (already )?(implemented|rolled out|put in place|fixed|solved|eliminated)\b|\byou have (already )?(implemented|rolled out|put in place|fixed|solved|eliminated)\b|\bnow runs without you\b/i;
  function groundedCheck(def, answers, related) {
    const F = facts(def, answers, related);
    const known = new Set((JSON.stringify(F).match(/\d+(?:\.\d+)?/g) || []).map(n => String(Number(n))));
    const total = Object.values(F.counts).reduce((t, n) => t + n, 0);
    const WORDNUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
    const NOUN = /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(?:\w+\s+){0,2}?(systems?|areas?|priorities)\b/gi;
    const MAX = { system: total, area: def.areas.length, priority: F.priorities.length };
    return text => {
      if (OUTSIDE.test(text) || VERIFIED.test(text) || DONE.test(text)) return false;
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
  function cleanSynthesis(def, answers, related, reply) {
    if (!reply || typeof reply.headline !== 'string' || typeof reply.summary !== 'string') return null;
    const a = normalize(def, answers);
    const x = analysis(def, a, related);
    const ok = groundedCheck(def, a, related);
    const keep = (t, max) => { const v = para(t, max); return v && ok(v) ? v : ''; };
    const cids = new Set(x.connections.map(c => c.id)), pids = new Set(x.priorities.map(p => p.id));
    const out = { sig: signature(def, a, related), generated_at: new Date().toISOString(), headline: keep(reply.headline, 200), summary: keep(reply.summary, 1500),
      connections: Object.fromEntries(arr(reply.connections).filter(c => c && cids.has(c.id) && typeof c.text === 'string').map(c => [c.id, keep(c.text, 600)]).filter(([, v]) => v)),
      priorities: Object.fromEntries(arr(reply.priorities).filter(p => p && pids.has(p.id) && typeof p.text === 'string').map(p => [p.id, keep(p.text, 600)]).filter(([, v]) => v)) };
    if (!out.headline || !out.summary) { out.headline = ''; out.summary = ''; }
    return out.summary || Object.keys(out.connections).length || Object.keys(out.priorities).length ? out : null;
  }
  // The wording to show: AI where it's fresh and passed the check, otherwise the rule-based text.
  function narrative(def, answers, related) {
    const a = normalize(def, answers);
    const x = analysis(def, a, related);
    const fresh = a.ai && a.ai.sig === signature(def, a, related) ? a.ai : null;
    const top = x.vulnerabilities[0];
    const ruleSummary = [
      `You took stock of ${plural(x.total, 'system')}: ${listJoin([[x.counts.established, 'established'], [x.counts.informal, 'informal'], [x.counts.missing, 'missing'], [x.counts.future, 'for the future']].filter(([n]) => n).map(([n, w]) => `${n} ${w}`))}.`,
      x.dependency.rated ? x.dependency.patterns[0] && x.dependency.patterns[0].id === 'share' ? x.dependency.patterns[0].text : 'None of the current systems you rated depend on you at key steps.' : '',
      top ? exposedSentence(def, a, top) : '',
      x.connections[0] ? x.connections[0].text : '',
    ].filter(Boolean).join(' ');
    return { ai: !!(fresh && fresh.summary), headline: (fresh && fresh.headline) || x.profile.name, summary: (fresh && fresh.summary) || ruleSummary,
      connections: Object.fromEntries(x.connections.map(c => [c.id, (fresh && fresh.connections[c.id]) || c.text])),
      priorities: Object.fromEntries(x.priorities.map(p => [p.id, (fresh && fresh.priorities[p.id]) || p.reasons.join(' ')])) };
  }

  function exposedSentence(def, a, v) {
    const x = a.assess[v.id] || {};
    const m = maturity(def, a, v.id);
    const bits = [];
    if (v.status === 'missing') bits.push('it doesn’t exist yet');
    if (x.impact && x.impact !== UNKNOWN) bits.push(`you said a failure would mean “${lower1(label(def.impact, x.impact))}”`);
    if (m && m.state === 'rated') bits.push(`you rated it ${m.band_label.toLowerCase()} (${m.score} of 100)`);
    if (x.dependency === 'total') bits.push('it can’t happen without you');
    else if (x.dependency === 'key_steps') bits.push('it needs you for key steps');
    return `Your most exposed system is ${v.name}: ${listJoin(bits)}.`;
  }

  // ------------------------------------------------------------ completion & host hooks
  function validateSubmit(def, answers) {
    const a = normalize(def, answers);
    const m = [];
    if (!a.systems.length) m.push({ id: 'inventory', label: 'Add at least one system to your systems inventory.' });
    const unsorted = a.systems.filter(s => !a.status[s.id]);
    if (unsorted.length) m.push({ id: 'sort', label: `Sort ${plural(unsorted.length, 'more system')}.` });
    const toAssess = a.systems.filter(s => a.status[s.id] && a.status[s.id] !== 'future');
    if (a.systems.length && !unsorted.length && toAssess.length && !toAssess.some(s => assessState(def, a, s.id).complete)) m.push({ id: 'assess', label: 'Finish assessing at least one system.' });
    if (a.systems.length && !unsorted.length && !toAssess.length) m.push({ id: 'assess', label: 'Sort at least one system as missing, informal or established.' });
    return { complete: !m.length, missing: m };
  }
  function hasAnyAnswer(answers) { const a = obj(answers); return !!(arr(a.systems).length || Object.keys(obj(a.status)).length); }
  function deriveStatus(answers, submittedAt) { return submittedAt ? 'completed' : hasAnyAnswer(answers) ? 'in_progress' : 'not_started'; }
  function progress(def, answers) {
    const a = normalize(def, answers);
    const n = a.systems.length, sorted = a.systems.filter(s => a.status[s.id]).length;
    const need = a.systems.filter(s => required(def, a.status[s.id]).length);
    const done = need.filter(s => assessState(def, a, s.id).complete).length;
    return { answered: sorted + done, total: n + need.length, label: !n ? 'Not started' : sorted < n ? `${plural(n, 'system')} · ${sorted} sorted` : `${plural(n, 'system')} · ${done} of ${need.length} assessed` };
  }
  function computeResults(def, answers, context, related) {
    const x = analysis(def, answers, related);
    return { profile: { id: x.profile.id, name: x.profile.name }, counts: x.counts, average_maturity: x.maturity.average, owner_dependent: x.dependency.heavy.length,
      priorities: x.priorities.map(p => p.id), assessed: x.assessed, to_assess: x.to_assess };
  }
  function resultLabel(results) { return results && results.profile ? results.profile.name : null; }
  // What the Business Profile carries forward for later Week Two tools.
  function profileSection(def, answers, related) {
    const a = normalize(def, answers);
    const x = analysis(def, a, related);
    const pr = a.priority ? a.systems.find(s => s.id === a.priority.id) : null;
    return {
      shareable: { systems: a.systems.filter(s => a.status[s.id]).map(s => ({ id: s.id, name: s.name, area: s.area, area_name: area(def, s.area).name, status: a.status[s.id], custom: s.custom })),
        priority_system: pr ? { id: pr.id, name: pr.name, area: pr.area, area_name: area(def, pr.area).name, status: a.status[pr.id], chosen_at: a.priority.chosen_at } : null },
      private: { profile: x.profile.name, counts: x.counts, average_maturity: x.maturity.average,
        assessments: a.systems.filter(s => a.assess[s.id]).map(s => ({ id: s.id, ...a.assess[s.id], maturity: (maturity(def, a, s.id) || {}).score ?? null })),
        owner_dependent: x.dependency.heavy, owner_hours_known: x.dependency.hours_known ? x.dependency.hours : null,
        vulnerabilities: x.vulnerabilities.map(v => ({ id: v.id, name: v.name, why: v.why })), contradictions: x.contradictions.map(c => c.text),
        recommended: x.priorities.map(p => ({ id: p.id, name: p.name, reasons: p.reasons })) },
    };
  }
  // Plain-text export (standalone "download" and the PDF builder use the same structure).
  function reportData(def, answers, related) {
    const a = normalize(def, answers);
    const x = analysis(def, a, related);
    const n = narrative(def, a, related);
    const pr = a.priority ? a.systems.find(s => s.id === a.priority.id) : null;
    return { title: def.output_title, profile: x.profile, narrative: n, x, priority: pr, disclaimer: def.disclaimer };
  }
  function checkDefinition(def) {
    const p = [];
    if (def.id !== TOOL_ID) p.push('id');
    if (def.areas.length !== 8) p.push('eight areas');
    if (def.dimensions.length !== 5) p.push('five dimensions');
    if (def.statuses.map(s => s.id).join() !== STATUSES.join()) p.push('statuses');
    const ids = library(def).map(s => s.id);
    if (new Set(ids).size !== ids.length) p.push('duplicate system ids');
    for (const l of def.links) if (!area(def, l.from) || !area(def, l.to)) p.push(`link ${l.from}:${l.to}`);
    for (const [f, l] of Object.entries(def.from_functions)) for (const id of l) if (!ids.includes(id)) p.push(`from_functions ${f}:${id}`);
    for (const [g, l] of Object.entries(def.audit_gaps)) for (const id of l) if (!ids.includes(id)) p.push(`audit_gaps ${g}:${id}`);
    return p;
  }

  return { TOOL_ID, SCHEMA_VERSION, STATUSES, UNKNOWN, library, libSystem, explorerData, normalize, newCustomId, required, assessState, maturity, riskScore,
    suggestions, ownershipFor, ownershipLine, analysis, recommend, signature, facts, synthesisPrompt, groundedCheck, cleanSynthesis, narrative,
    validateSubmit, hasAnyAnswer, deriveStatus, progress, computeResults, resultLabel, profileSection, reportData, checkDefinition };
});
