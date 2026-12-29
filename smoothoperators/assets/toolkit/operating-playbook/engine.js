/* Omi Toolkit · Business Operating Playbook engine (schema version 1).
   Pure functions, browser + server. One saved workspace per member and cohort (manifest scope "cohort") behind
   the Week Three experiences, each a module opened by its day:
     systems  · Day 14 · Business Systems Plan: Week Two in one view, the Implementation Roadmap, an optional
                stress test and a seven-day commitment.
     playbook · Day 21 · Business Operating Playbook (opens on Day 21).
   The plan reads the Business Profile (Days 1–13) by stable IDs and never keeps an editable copy of another tool's
   data: each section summarizes what was saved and links back to the source day. Roadmap actions are this tool's own
   records; an action suggested from another day keeps a reference to its source so it is never suggested twice.
   Nothing is described as done unless the source day says so; missing work reads "Not yet established". */
(function (root, factory) {
  const E = factory();
  if (typeof module === 'object' && module.exports) module.exports = E;
  else { root.OmiToolkit = root.OmiToolkit || {}; root.OmiToolkit.engines = root.OmiToolkit.engines || {}; root.OmiToolkit.engines[E.TOOL_ID] = E; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TOOL_ID = 'operating-playbook';
  const SCHEMA_VERSION = 1;
  const MODULES = ['systems', 'playbook'];
  const COLUMNS = ['next_7', 'next_30', 'next_90', 'later'];
  const PRIORITIES = ['high', 'medium', 'low'];
  const STATUSES = ['not_started', 'in_progress', 'blocked', 'done'];
  const STRESS = ['prepared', 'difficulty', 'disrupt', 'na'];
  const ORIGINS = ['systems', 'stress', 'decisions', 'playbook'];
  const XID = /^[a-z]{1,3}_[a-z0-9]{3,16}$/;
  const SKEY = /^[A-Za-z0-9_:.\-]{1,160}$/;
  const ISO = /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/;
  const DATE = /^\d{4}-\d{2}-\d{2}$/;
  const arr = x => (Array.isArray(x) ? x : []);
  const obj = x => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
  const str = (x, n) => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, n || 200) : '');
  const txt = (x, n) => (typeof x === 'string' ? x.replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, n || 1500) : '');
  const uniq = xs => [...new Set(xs)];
  const plural = (n, w, p) => `${n} ${n === 1 ? w : p || `${w}s`}`;
  const listJoin = xs => (xs.length < 3 ? xs.join(' and ') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
  const slugKey = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'x';
  function newId(p) { return `${p}_${Math.random().toString(36).slice(2, 10).padEnd(6, '0')}`; }
  const okId = (id, p) => (typeof id === 'string' && XID.test(id) && (!p || id.startsWith(`${p}_`)) ? id : newId(p));

  // ------------------------------------------------------------ saved answers
  function normAction(def, x) {
    const a = obj(x);
    const s = obj(a.source);
    const L = def.limits || {};
    const source = s.key && SKEY.test(s.key) ? { key: s.key, day: Number.isInteger(s.day) && s.day >= 1 && s.day <= 21 ? s.day : null, section: str(s.section, 40) || null, label: str(s.label, 120) || null } : null;
    return {
      id: okId(a.id, 'ra'), title: str(a.title, L.short || 200), description: txt(a.description, L.text || 1500), source,
      owner: str(a.owner, 120), target_date: DATE.test(a.target_date || '') ? a.target_date : null, outcome: txt(a.outcome, 500),
      priority: PRIORITIES.includes(a.priority) ? a.priority : '', status: STATUSES.includes(a.status) ? a.status : 'not_started',
      completed_at: DATE.test(a.completed_at || '') ? a.completed_at : null, column: COLUMNS.includes(a.column) ? a.column : null,
      origin: ORIGINS.includes(a.origin) ? a.origin : 'systems', created_at: ISO.test(a.created_at || '') ? a.created_at : null, updated_at: ISO.test(a.updated_at || '') ? a.updated_at : null,
    };
  }
  function normalize(def, answers) {
    const a = obj(answers);
    const s = obj(a.systems);
    const r = obj(a.roadmap);
    const L = def.limits || {};
    const seen = new Set();
    const actions = arr(r.actions).slice(0, L.actions || 120).map(x => normAction(def, x)).filter(x => { if (!x.title || seen.has(x.id)) return false; seen.add(x.id); return true; });
    const stress = {};
    for (const sc of def.systems.stress.scenarios) {
      const v = obj(obj(s.stress)[sc.id]);
      if (STRESS.includes(v.answer) || str(v.note)) stress[sc.id] = { answer: STRESS.includes(v.answer) ? v.answer : null, note: txt(v.note, 600) };
    }
    return {
      schema_version: SCHEMA_VERSION,
      systems: {
        story_seen_at: ISO.test(s.story_seen_at || '') ? s.story_seen_at : null,
        step: def.systems.steps.some(x => x.id === s.step) ? s.step : null,
        commitment_id: actions.some(x => x.id === s.commitment_id) ? s.commitment_id : null,
        stress, completed_at: ISO.test(s.completed_at || '') ? s.completed_at : null,
      },
      roadmap: { actions, dismissed: uniq(arr(r.dismissed).filter(k => typeof k === 'string' && SKEY.test(k))).slice(0, 300) },
    };
  }

  // ------------------------------------------------------------ the Business Profile (read-only)
  const P = related => obj(obj(related).profile);
  const SH = related => obj(P(related).shareable);
  const PR = related => obj(P(related).private);
  const dayStatus = (related, d) => (obj(obj(P(related).days)[d]).status) || 'not_started';
  function businessName(related) {
    const b = obj(P(related).business);
    return str(obj(b.document_names).standards) || str(b.name) || str(obj(related).business_name) || '';
  }
  function ownerChoices(related) {
    const sh = SH(related);
    const tos = obj(sh.team_operating_system);
    const team = arr(tos.team).filter(m => m.type !== 'owner' && m.status !== 'planned').map(m => str(m.label)).filter(Boolean);
    const roles = arr(sh.roles).filter(r => !r.archived && r.title).map(r => str(r.title));
    return uniq(['Me', ...team, ...roles]).slice(0, 40);
  }

  // Each Week Two section: what was saved, its state, what's still open, and the actions it suggests.
  function stateFor(related, day, hasData) {
    const st = dayStatus(related, day);
    if (!hasData) return st === 'in_progress' ? 'incomplete' : 'not_established';
    return st === 'completed' ? 'confirmed' : 'needs_review';
  }
  function money(n, cur) { try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: cur || 'USD', maximumFractionDigits: 0 }).format(n); } catch { return `${n}`; } }

  function dependencies(def, related) {
    const os = obj(SH(related).operational_systems);
    const pv = obj(PR(related).operational_systems_analysis);
    const systems = arr(os.systems);
    const has = systems.length > 0;
    const by = k => systems.filter(s => s.status === k);
    const items = [], flags = [], sugg = [];
    if (has) {
      items.push({ label: 'Systems assessed', text: `${systems.length}: ${by('missing').length} missing, ${by('informal').length} informal, ${by('established').length} established` });
      if (os.priority_system) items.push({ label: 'Priority system', text: os.priority_system.name });
      const dep = arr(pv.owner_dependent);
      if (dep.length) items.push({ label: 'Depends on you', text: listJoin(dep.slice(0, 5).map(d => d.name)) });
      const vul = arr(pv.vulnerabilities);
      if (vul.length) items.push({ label: 'Vulnerabilities', text: listJoin(vul.slice(0, 4).map(v => v.name)) });
      if (by('missing').length) flags.push(`${plural(by('missing').length, 'system')} ${by('missing').length === 1 ? 'is' : 'are'} missing: ${listJoin(by('missing').slice(0, 4).map(s => s.name))}.`);
      if (!os.priority_system) flags.push('No priority system chosen yet.');
      const pri = os.priority_system;
      if (pri && pri.status !== 'established') sugg.push({ key: `d8:priority:${pri.id}`, title: `Put a working ${pri.name} system in place`, why: 'Your Day 8 priority system.', column: 'next_30' });
      for (const d of dep.slice(0, 3)) sugg.push({ key: `d8:dep:${d.id}`, title: `Reduce how much ${d.name} depends on you`, why: 'Flagged as owner-dependent on Day 8.', column: 'next_90' });
      for (const r of arr(pv.recommended).slice(0, 3)) if (!pri || r.id !== pri.id) sugg.push({ key: `d8:rec:${r.id}`, title: `Strengthen ${r.name}`, why: arr(r.reasons)[0] || 'Recommended on Day 8.', column: 'later' });
    }
    return { has, items, flags, sugg, summary: has ? `${plural(systems.length, 'system')} assessed${os.priority_system ? `; priority: ${os.priority_system.name}` : ''}.` : null };
  }
  function technology(def, related) {
    const t = obj(SH(related).technology);
    const techs = arr(t.technologies);
    const has = techs.length > 0;
    const items = [], flags = [], sugg = [];
    if (has) {
      const crit = techs.filter(x => x.criticality === 'critical');
      items.push({ label: 'Technologies mapped', text: `${techs.length}${crit.length ? ` (${crit.length} critical: ${listJoin(crit.slice(0, 4).map(x => x.name))})` : ''}` });
      const flows = arr(t.manual_flows);
      const mins = flows.reduce((n, f) => n + (f.weekly_minutes || 0), 0);
      if (flows.length) items.push({ label: 'Manual hand-offs', text: `${flows.length}${mins ? `, about ${Math.round(mins / 6) / 10} hours a week you estimated` : ''}` });
      const c = obj(t.costs);
      if (c.monthly) items.push({ label: 'Monthly cost', text: `${money(c.monthly, c.currency)}${c.estimated ? ' (your estimate)' : ''}${c.unknown ? `; ${plural(c.unknown, 'cost')} not yet known` : ''}` });
      const plan = arr(t.plan);
      if (plan.length) items.push({ label: 'Technology plan', text: `${plural(plan.length, 'accepted change')}, ${plan.filter(p => p.status === 'done').length} done` });
      if (t.immediate_action && t.immediate_action.text) items.push({ label: 'Immediate action', text: t.immediate_action.text });
      for (const g of arr(t.coverage_gaps).slice(0, 3)) flags.push({ missing_connection: `No connection: ${g.text}.`, no_owner: `No owner: ${g.text}.`, missing_system: `No tool for: ${g.text}.` }[g.kind] || `${g.text}.`);
      if (t.immediate_action && t.immediate_action.text) sugg.push({ key: 'd9:action', title: t.immediate_action.text, why: 'Your Day 9 immediate action.', column: 'next_7', owner: t.immediate_action.who || '', target_date: t.immediate_action.date || null });
      for (const p of plan.filter(p => p.status !== 'done').slice(0, 3)) sugg.push({ key: `d9:plan:${p.id}`, title: p.title, why: 'From your accepted technology plan.', column: { now: 'next_30', next: 'next_90' }[p.horizon] || 'later' });
      for (const f of flows.slice(0, 2)) sugg.push({ key: `d9:flow:${f.id}`, title: `Automate or hand off ${f.from} → ${f.to}`, why: `A manual hand-off${f.who ? ` done by ${f.who === 'You' ? 'you' : f.who}` : ''}.`, column: 'next_90' });
      for (const g of arr(t.coverage_gaps).filter(g => g.kind === 'no_owner').slice(0, 2)) sugg.push({ key: `d9:owner:${slugKey(g.text)}`, title: `Assign an owner for ${g.text}`, why: 'No one owns this tool yet.', column: 'next_30' });
    }
    return { has, items, flags, sugg, summary: has ? `${plural(techs.length, 'technology', 'technologies')} mapped.` : null };
  }
  function processes(def, related) {
    const p = obj(SH(related).processes);
    const list = arr(p.processes);
    const has = list.length > 0;
    const items = [], flags = [], sugg = [];
    if (has) {
      items.push({ label: 'Processes', text: list.slice(0, 6).map(x => `${x.name} (${x.status_label || x.status})`).join('; ') });
      const cm = p.commitment;
      if (cm && cm.improvement) items.push({ label: 'Committed improvement', text: `${cm.improvement}${cm.target_date ? ` by ${cm.target_date}` : ''}` });
      else flags.push('No process improvement committed yet.');
      const noFuture = list.filter(x => x.future_steps == null);
      if (noFuture.length) flags.push(`${plural(noFuture.length, 'process', 'processes')} without an improved version yet.`);
      if (cm && cm.improvement) sugg.push({ key: `d10:commit:${p.primary_process_id || 'x'}`, title: cm.improvement, why: 'Your Day 10 committed improvement.', column: 'next_7', owner: cm.owner || '', target_date: cm.target_date || null, outcome: cm.benefit || '' });
      for (const x of noFuture.slice(0, 2)) sugg.push({ key: `d10:future:${x.id}`, title: `Design the improved version of ${x.name}`, why: 'Mapped as it runs today.', column: 'next_90' });
    }
    return { has, items, flags, sugg, summary: has ? `${plural(list.length, 'process', 'processes')} mapped.` : null };
  }
  function sops(def, related) {
    const s = obj(SH(related).sops);
    const list = arr(s.sops);
    const und = arr(s.undocumented_processes);
    const has = list.length > 0;
    const items = [], flags = [], sugg = [];
    if (has || und.length) {
      const active = list.filter(x => x.status === 'active');
      if (list.length) items.push({ label: 'SOPs', text: `${list.length} in your library, ${active.length} active` });
      const avg = obj(PR(related).sop_analysis).average_transferability;
      if (avg != null) items.push({ label: 'Average transferability', text: `${avg} of 100` });
      if (und.length) items.push({ label: 'Not yet documented', text: listJoin(und.slice(0, 5).map(x => x.name)) });
      const due = list.filter(x => x.due_for_review);
      if (due.length) flags.push(`${plural(due.length, 'SOP')} due for review.`);
      const drafts = list.filter(x => x.status === 'draft' || x.status === 'in_progress');
      if (drafts.length) flags.push(`${plural(drafts.length, 'SOP')} still in draft.`);
      for (const x of arr(s.priorities).slice(0, 3)) sugg.push({ key: `d11:sop:${x.id}`, title: `Write the SOP for ${x.name}`, why: arr(x.reasons)[0] || 'A priority process without an SOP.', column: 'next_30' });
      for (const x of due.slice(0, 2)) sugg.push({ key: `d11:review:${x.id}`, title: `Review ${x.code ? `${x.code} ` : ''}${x.title}`, why: 'Due for review.', column: 'next_30' });
    }
    return { has: has || und.length > 0, items, flags, sugg, summary: has ? `${plural(list.length, 'SOP')} in your library.` : und.length ? 'No SOPs yet.' : null };
  }
  function team(def, related) {
    const t = SH(related).team_operating_system;
    const pv = obj(PR(related).team_operating_system_analysis);
    const has = !!(t && arr(t.team).length);
    const items = [], flags = [], sugg = [];
    if (has) {
      const cur = arr(t.team).filter(m => m.horizon !== 'future' && m.status !== 'planned');
      items.push({ label: 'Team', text: t.solo ? 'Just you for now' : `${plural(cur.length, 'person', 'people')} today${arr(t.team).length > cur.length ? `, ${arr(t.team).length - cur.length} planned` : ''}` });
      if (arr(t.rhythm).length) items.push({ label: 'Management rhythm', text: listJoin(arr(t.rhythm).slice(0, 5).map(r => r.name)) });
      if (arr(t.protocols).length) items.push({ label: 'Communication protocols', text: `${arr(t.protocols).length}` });
      if (arr(t.escalation).length) items.push({ label: 'Escalation path', text: `${plural(arr(t.escalation).length, 'level')}` });
      if (t.commitment && t.commitment.practice) items.push({ label: 'Commitment', text: t.commitment.practice });
      if (!arr(t.rhythm).length) flags.push('No meeting rhythm saved yet.');
      for (const f of arr(pv.unowned_functions).slice(0, 3)) flags.push(`No owner yet for ${f}.`);
      if (t.commitment && t.commitment.practice) sugg.push({ key: 'd12:commit', title: t.commitment.practice, why: 'Your Day 12 commitment.', column: 'next_7', owner: t.commitment.owner || '', target_date: t.commitment.date || null, outcome: t.commitment.outcome || '' });
      for (const f of arr(pv.unowned_functions).slice(0, 2)) sugg.push({ key: `d12:own:${slugKey(f)}`, title: `Assign an owner for ${f}`, why: 'A function with no clear owner.', column: 'next_30' });
    } else if (pv.saved === false) flags.push('Your Team Operating System isn’t saved to your profile yet.');
    return { has, items, flags, sugg, summary: has ? (t.solo ? 'Solo operator, with your rhythm and protocols saved.' : `${plural(arr(t.team).length, 'team member')} and ${plural(arr(t.rhythm).length, 'recurring meeting')}.`) : null };
  }
  function hiring(def, related) {
    const h = SH(related).hiring_onboarding;
    const plans = arr(h && h.plans);
    const has = plans.length > 0;
    const items = [], flags = [], sugg = [];
    if (has) {
      items.push({ label: 'Plans', text: listJoin(plans.slice(0, 5).map(p => p.role && p.role.title).filter(Boolean)) || plural(plans.length, 'plan') });
      const gaps = arr(h.outstanding_gaps);
      if (gaps.length) flags.push(`${plural(gaps.length, 'readiness gap')} to close before the next hire.`);
      for (const g of gaps.slice(0, 3)) sugg.push({ key: `d13:gap:${g.plan_id}:${g.id}`, title: g.text || g.label, why: `Readiness gap for ${g.role || 'your plan'}.`, column: 'next_90' });
    } else if (obj(PR(related).hiring_onboarding_analysis).drafts && arr(PR(related).hiring_onboarding_analysis.drafts).length) flags.push('Your hiring plan is still a draft.');
    return { has, items, flags, sugg, summary: has ? `${plural(plans.length, 'hiring plan')} saved.` : null };
  }
  const SECTION_FNS = { dependencies, technology, processes, sops, team, hiring };
  function planSections(def, answers, related) {
    return def.systems.sections.map(s => {
      const x = SECTION_FNS[s.id](def, related);
      const state = stateFor(related, s.day, x.has);
      return Object.assign({}, s, { state, day_status: dayStatus(related, s.day), summary: x.summary, items: x.items, flags: x.flags,
        suggestions: x.sugg.map(g => Object.assign({ section: s.id, day: s.day, label: `Day ${s.day} · ${s.tool}` }, g)) });
    });
  }
  // Suggested roadmap actions not yet added or dismissed.
  function suggestions(def, answers, related) {
    const a = normalize(def, answers);
    const taken = new Set(a.roadmap.actions.map(x => x.source && x.source.key).filter(Boolean));
    const out = [];
    for (const s of planSections(def, a, related)) for (const g of s.suggestions) if (!taken.has(g.key) && !a.roadmap.dismissed.includes(g.key) && !out.some(o => o.key === g.key)) out.push(g);
    return out;
  }
  function addAction(def, answers, fields, nowIso) {
    const a = normalize(def, answers);
    if (a.roadmap.actions.length >= (def.limits.actions || 120)) return { answers: a, action: null };
    const t = nowIso || new Date().toISOString();
    const x = normAction(def, Object.assign({ status: 'not_started' }, fields, { id: newId('ra'), created_at: t, updated_at: t }));
    if (!x.title) return { answers: a, action: null };
    a.roadmap.actions.push(x);
    return { answers: a, action: x };
  }
  function addSuggestion(def, answers, related, key, column, nowIso) {
    const g = suggestions(def, answers, related).find(s => s.key === key);
    if (!g) return { answers: normalize(def, answers), action: null };
    return addAction(def, answers, { title: g.title, owner: g.owner || '', target_date: g.target_date || null, outcome: g.outcome || '', column: column === undefined ? g.column : column,
      source: { key: g.key, day: g.day, section: g.section, label: g.label } }, nowIso);
  }
  function dismissSuggestion(def, answers, key) {
    const a = normalize(def, answers);
    if (SKEY.test(key) && !a.roadmap.dismissed.includes(key)) a.roadmap.dismissed.push(key);
    return a;
  }
  function updateAction(def, answers, id, patch, nowIso) {
    const a = normalize(def, answers);
    const i = a.roadmap.actions.findIndex(x => x.id === id);
    if (i < 0) return a;
    const cur = a.roadmap.actions[i];
    const next = normAction(def, Object.assign({}, cur, patch, { id: cur.id, source: cur.source, origin: cur.origin, created_at: cur.created_at, updated_at: nowIso || new Date().toISOString() }));
    if (!next.title) next.title = cur.title;
    if (next.status === 'done' && !next.completed_at) next.completed_at = (nowIso || new Date().toISOString()).slice(0, 10);
    if (next.status !== 'done') next.completed_at = null;
    a.roadmap.actions[i] = next;
    return a;
  }
  function removeAction(def, answers, id) {
    const a = normalize(def, answers);
    a.roadmap.actions = a.roadmap.actions.filter(x => x.id !== id);
    if (a.systems.commitment_id === id) a.systems.commitment_id = null;
    return a;
  }
  const columnLabel = (def, c) => (c ? def.systems.columns.find(x => x.id === c).label : def.systems.tray);
  function actionOut(def, x) {
    return { id: x.id, title: x.title, description: x.description || null, source: x.source, owner: x.owner || null, target_date: x.target_date, outcome: x.outcome || null,
      priority: x.priority || null, status: x.status, completed_at: x.completed_at, column: x.column, column_label: columnLabel(def, x.column), origin: x.origin };
  }

  // ------------------------------------------------------------ stress test (a reflection, never a score)
  function stressFacts(def, related) {
    const sh = SH(related), pv = PR(related);
    const dep = arr(obj(pv.operational_systems_analysis).owner_dependent);
    const sopsAll = arr(obj(sh.sops).sops);
    const active = sopsAll.filter(s => s.status === 'active').length;
    const tos = sh.team_operating_system;
    const t = obj(sh.technology);
    const flows = arr(t.manual_flows);
    const crit = arr(t.technologies).filter(x => x.criticality === 'critical');
    const sole = arr(obj(pv.technology_analysis).utilization).filter(u => u.access_sole).length;
    const plans = arr(obj(sh.hiring_onboarding).plans);
    const procs = arr(obj(sh.processes).processes);
    const f = {
      away: [dep.length ? `${plural(dep.length, 'system')} depend${dep.length === 1 ? 's' : ''} on you (Day 8).` : null,
        sopsAll.length ? `${plural(active, 'active SOP')} others can follow (Day 11).` : null,
        tos && arr(tos.escalation).length ? 'An escalation path is defined (Day 12).' : tos ? 'No escalation path saved (Day 12).' : null],
      volume: [flows.length ? `${plural(flows.length, 'manual hand-off')} between tools (Day 9).` : null,
        procs.length ? `${plural(procs.length, 'process', 'processes')} mapped (Day 10).` : null,
        plans.length ? `${plural(plans.length, 'hiring plan')} saved (Day 13).` : null],
      leaves: [tos ? (tos.solo ? 'You’re currently a team of one (Day 12).' : `${plural(arr(tos.team).filter(m => m.type !== 'owner' && m.horizon !== 'future').length, 'team member')} today (Day 12).`) : null,
        sopsAll.length ? `${plural(active, 'active SOP')} (Day 11).` : null],
      tech: [crit.length ? `${plural(crit.length, 'critical technology', 'critical technologies')}: ${listJoin(crit.slice(0, 3).map(x => x.name))} (Day 9).` : null,
        sole ? `${plural(sole, 'tool')} only one person can access (Day 9).` : null],
      newhire: [plans.length ? `${plural(plans.length, 'onboarding plan')} saved (Day 13).` : 'No onboarding plan saved yet (Day 13).',
        sopsAll.length ? `${plural(active, 'active SOP')} to learn from (Day 11).` : null],
    };
    const out = {};
    for (const sc of def.systems.stress.scenarios) out[sc.id] = arr(f[sc.id]).filter(Boolean);
    return out;
  }
  function stressSummary(def, answers) {
    const a = normalize(def, answers);
    const label = id => (def.systems.stress.answers.find(x => x.id === id) || {}).label || null;
    return def.systems.stress.scenarios.filter(s => a.systems.stress[s.id] && a.systems.stress[s.id].answer)
      .map(s => ({ id: s.id, title: s.title, answer: a.systems.stress[s.id].answer, answer_label: label(a.systems.stress[s.id].answer), note: a.systems.stress[s.id].note || null }));
  }

  // ------------------------------------------------------------ the Week Two story (real data only)
  function scenes(def, answers, related) {
    const S = def.systems.story;
    const secs = planSections(def, answers, related);
    const out = [{ id: 'open', kicker: 'Week Two', headline: S.opening, narrative: S.opening_narrative, insights: [] }];
    for (const d of S.days) {
      const st = dayStatus(related, d.day);
      const sec = secs.find(s => s.day === d.day);
      const line = st === 'completed' ? d.done : st === 'in_progress' || (sec && sec.state !== 'not_established') ? d.started : d.open;
      out.push({ id: `day${d.day}`, day: d.day, kicker: `Day ${d.day}${sec ? ` · ${sec.tool}` : ''}`, headline: `Day ${d.day}: ${line}`,
        open: st !== 'completed', insights: sec && sec.state !== 'not_established' ? sec.items.slice(0, 2).map(i => ({ label: i.label, text: i.text })) : [] });
    }
    out.push({ id: 'built', kicker: 'Week Two', headline: S.closing, insights: [] });
    return out;
  }

  // ------------------------------------------------------------ progress across the three pillars (actual status)
  function pillars(def, answers, related) {
    const a = normalize(def, answers);
    return def.systems.closing.pillars.map(p => {
      const sts = p.days.map(d => (d === 14 ? moduleStatus(def, a, 'systems') : dayStatus(related, d)));
      const done = sts.filter(s => s === 'completed').length;
      return { id: p.id, label: p.label, week: p.week, total: p.days.length, done,
        status: done === p.days.length ? 'completed' : sts.some(s => s !== 'not_started') ? 'in_progress' : 'not_started' };
    });
  }

  // ------------------------------------------------------------ completion per module
  function commitment(def, answers) { const a = normalize(def, answers); return a.roadmap.actions.find(x => x.id === a.systems.commitment_id) || null; }
  function validateSystems(def, a) {
    const c = a.roadmap.actions.find(x => x.id === a.systems.commitment_id);
    const missing = [];
    if (!c) missing.push({ id: 'commitment', label: 'Choose one improvement for the next seven days.', step: 'commit' });
    else {
      if (c.column !== 'next_7') missing.push({ id: 'column', label: 'Your commitment belongs in Next 7 days.', step: 'commit' });
      if (!c.target_date) missing.push({ id: 'target_date', label: 'Add a target date for your commitment.', step: 'commit' });
    }
    return { complete: !missing.length, missing };
  }
  function validateSubmit(def, answers, module) {
    const a = normalize(def, answers);
    if (module === 'playbook') return { complete: false, missing: [{ id: 'playbook', label: def.modules.playbook.opens }] };
    return validateSystems(def, a);
  }
  function hasAnyAnswer(answers) { const a = obj(answers); return !!(arr(obj(a.roadmap).actions).length || obj(a.systems).story_seen_at || Object.keys(obj(obj(a.systems).stress)).length); }
  function deriveStatus(answers, submittedAt) { return submittedAt ? 'completed' : hasAnyAnswer(answers) ? 'in_progress' : 'not_started'; }
  function moduleStatus(def, answers, module) {
    const a = normalize(def, answers);
    if (module === 'playbook') return 'not_started';
    if (a.systems.completed_at && validateSystems(def, a).complete) return 'completed';
    return a.systems.completed_at || a.systems.story_seen_at || a.roadmap.actions.length || Object.keys(a.systems.stress).length ? 'in_progress' : 'not_started';
  }
  function moduleProgress(def, answers, module) {
    const a = normalize(def, answers);
    if (module === 'playbook') return { answered: 0, total: 1, label: 'Opens on Day 21' };
    const n = a.roadmap.actions.length;
    const c = a.roadmap.actions.find(x => x.id === a.systems.commitment_id);
    const label = moduleStatus(def, a, 'systems') === 'completed' ? `${plural(n, 'roadmap action')} · commitment set` : n ? `${plural(n, 'roadmap action')}${c ? ' · commitment chosen' : ''}` : a.systems.story_seen_at ? 'Plan reviewed' : 'Not started';
    return { answered: (a.systems.story_seen_at ? 1 : 0) + (n ? 1 : 0) + (c ? 1 : 0), total: 3, label };
  }
  function progress(def, answers) { return moduleProgress(def, answers, 'systems'); }
  function markComplete(def, answers, module, nowIso) {
    const a = normalize(def, answers);
    if (module !== 'playbook') a.systems.completed_at = a.systems.completed_at || nowIso;
    return a;
  }
  function computeResults(def, answers) {
    const a = normalize(def, answers);
    const c = a.roadmap.actions.find(x => x.id === a.systems.commitment_id);
    return { schema_version: SCHEMA_VERSION, actions: a.roadmap.actions.length, commitment: c ? c.title : null, label: moduleProgress(def, a, 'systems').label };
  }
  function resultLabel(results) { return results && results.commitment ? 'Commitment set' : null; }

  // ------------------------------------------------------------ the exported Business Systems Plan
  function planDocument(def, answers, related, nowIso) {
    const a = normalize(def, answers);
    const S = def.states;
    const sections = planSections(def, a, related).map(s => {
      const blocks = [{ type: 'p', text: `${s.what} Source: Day ${s.day}, ${s.tool}. Status: ${S[s.state]}.` }];
      if (s.state === 'not_established' || s.state === 'incomplete') blocks.push({ type: 'missing', text: `Day ${s.day} hasn’t been saved yet. Complete it in the ${s.tool} to fill in this section.` });
      if (s.items.length) blocks.push({ type: 'kv', items: s.items.map(i => [i.label, i.text]) });
      if (s.flags.length) blocks.push({ type: 'list', title: 'Still open', items: s.flags });
      return { title: s.title, blocks };
    });
    const acts = a.roadmap.actions;
    const roadmap = acts.length ? [{ type: 'table', head: ['Action', 'When', 'Owner', 'Target date', 'Status', 'Source'],
      rows: [...def.systems.columns.map(c => c.id), null].flatMap(col => acts.filter(x => x.column === col).map(x => [x.title, columnLabel(def, x.column), x.owner || '—', x.target_date || '—',
        def.systems.statuses.find(s => s.id === x.status).label, x.source && x.source.label ? x.source.label : 'Added by you'])) }]
      : [{ type: 'missing', text: 'No roadmap actions yet.' }];
    const c = acts.find(x => x.id === a.systems.commitment_id);
    const stress = stressSummary(def, a);
    return {
      brand: def.brand, title: def.modules.systems.title, business: businessName(related), generated_at: nowIso || new Date().toISOString(), label: 'Week Two',
      sections: [
        ...sections,
        { title: 'Implementation roadmap', blocks: roadmap },
        { title: 'Seven-day commitment', blocks: c ? [{ type: 'kv', items: [['Improvement', c.title], ['Owner', c.owner || '—'], ['Target date', c.target_date || '—'], ['Expected outcome', c.outcome || '—']] }] : [{ type: 'missing', text: 'No seven-day commitment chosen yet.' }] },
        ...(stress.length ? [{ title: def.systems.stress.title, blocks: [{ type: 'p', text: 'A self-assessment to guide the roadmap, not a validated score.' }, { type: 'list', items: stress.map(s => `${s.title}: ${s.answer_label}${s.note ? ` (${s.note})` : ''}`) }] }] : []),
      ],
    };
  }
  function roadmapCsv(def, answers) {
    const a = normalize(def, answers);
    return { head: ['Action', 'Description', 'When', 'Owner', 'Target date', 'Expected outcome', 'Priority', 'Status', 'Completed', 'Source'],
      rows: a.roadmap.actions.map(x => [x.title, x.description, columnLabel(def, x.column), x.owner, x.target_date || '', x.outcome, x.priority, def.systems.statuses.find(s => s.id === x.status).label, x.completed_at || '', x.source && x.source.label ? x.source.label : 'Added by you']) };
  }

  // What the host adds back into the Business Profile: the roadmap and commitment (shareable), the stress test (private).
  function profileSection(def, answers) {
    const a = normalize(def, answers);
    const c = a.roadmap.actions.find(x => x.id === a.systems.commitment_id);
    return {
      shareable: { completed_at: a.systems.completed_at, roadmap: a.roadmap.actions.map(x => actionOut(def, x)), commitment: c ? actionOut(def, c) : null },
      private: { stress: stressSummary(def, a) },
    };
  }

  function checkDefinition(def) {
    const errs = [];
    if (def.id !== TOOL_ID) errs.push('id');
    for (const m of MODULES) if (!def.modules[m]) errs.push(`module ${m}`);
    for (const c of COLUMNS) if (!def.systems.columns.some(x => x.id === c)) errs.push(`column ${c}`);
    for (const s of def.systems.sections) if (!SECTION_FNS[s.id]) errs.push(`section ${s.id}`);
    for (const s of STATUSES) if (!def.systems.statuses.some(x => x.id === s)) errs.push(`status ${s}`);
    for (const s of STRESS) if (!def.systems.stress.answers.some(x => x.id === s)) errs.push(`stress ${s}`);
    return errs;
  }

  return { TOOL_ID, SCHEMA_VERSION, MODULES, COLUMNS, normalize, normAction, businessName, ownerChoices, planSections, suggestions, addAction, addSuggestion, dismissSuggestion,
    updateAction, removeAction, actionOut, columnLabel, stressFacts, stressSummary, scenes, pillars, commitment, validateSubmit, hasAnyAnswer, deriveStatus,
    moduleStatus, moduleProgress, progress, markComplete, computeResults, resultLabel, planDocument, roadmapCsv, profileSection, checkDefinition, newId, plural, listJoin };
});
