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
  const MODULES = ['systems', 'goals', 'business', 'team', 'scorecards', 'decisions', 'playbook'];
  const COLUMNS = ['next_7', 'next_30', 'next_90', 'later'];
  const PRIORITIES = ['high', 'medium', 'low'];
  const STATUSES = ['not_started', 'in_progress', 'blocked', 'done'];
  const STRESS = ['prepared', 'difficulty', 'disrupt', 'na'];
  const ORIGINS = ['systems', 'stress', 'scorecards', 'decisions', 'playbook'];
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
      scorecards: normScorecards(def, a.scorecards, actions),
      playbook: normPlaybook(a.playbook),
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
      const sts = p.days.map(d => statusOfDay(def, a, related, d));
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
    if (module === 'playbook') return validatePlaybook(def, a);
    if (SC_MODULES.includes(module)) return validateScorecards(def, a, module);
    return validateSystems(def, a);
  }
  function hasAnyAnswer(answers) { const a = obj(answers); return !!(arr(obj(a.roadmap).actions).length || arr(obj(a.scorecards).goals).length || arr(obj(a.scorecards).kpis).length || obj(a.playbook).story_seen_at || obj(a.playbook).outcome || obj(a.systems).story_seen_at || Object.keys(obj(obj(a.systems).stress)).length); }
  function deriveStatus(answers, submittedAt) { return submittedAt ? 'completed' : hasAnyAnswer(answers) ? 'in_progress' : 'not_started'; }
  function moduleStatus(def, answers, module) {
    const a = normalize(def, answers);
    if (module === 'playbook') return a.playbook.completed_at && validatePlaybook(def, a).complete ? 'completed' : a.playbook.completed_at || a.playbook.story_seen_at || a.playbook.outcome || a.playbook.behavior || a.playbook.review_date ? 'in_progress' : 'not_started';
    if (SC_MODULES.includes(module)) return scStatus(def, a, module);
    if (a.systems.completed_at && validateSystems(def, a).complete) return 'completed';
    return a.systems.completed_at || a.systems.story_seen_at || a.roadmap.actions.length || Object.keys(a.systems.stress).length ? 'in_progress' : 'not_started';
  }
  function moduleProgress(def, answers, module) {
    const a = normalize(def, answers);
    if (module === 'playbook') { const n = ['outcome', 'behavior', 'review_date'].filter(k => a.playbook[k]).length; return { answered: n, total: 3, label: moduleStatus(def, a, 'playbook') === 'completed' ? 'Playbook complete · commitment set' : a.playbook.story_seen_at || n ? `Playbook revealed${n ? ` · ${n} of 3 commitment parts` : ''}` : 'Not started' }; }
    if (SC_MODULES.includes(module)) return scProgress(def, a, module);
    const n = a.roadmap.actions.length;
    const c = a.roadmap.actions.find(x => x.id === a.systems.commitment_id);
    const label = moduleStatus(def, a, 'systems') === 'completed' ? `${plural(n, 'roadmap action')} · commitment set` : n ? `${plural(n, 'roadmap action')}${c ? ' · commitment chosen' : ''}` : a.systems.story_seen_at ? 'Plan reviewed' : 'Not started';
    return { answered: (a.systems.story_seen_at ? 1 : 0) + (n ? 1 : 0) + (c ? 1 : 0), total: 3, label };
  }
  function progress(def, answers) { return moduleProgress(def, answers, 'systems'); }
  function markComplete(def, answers, module, nowIso) {
    const a = normalize(def, answers);
    if (SC_MODULES.includes(module)) { a.scorecards.modules[module].completed_at = a.scorecards.modules[module].completed_at || nowIso; if (module === 'scorecards') a.scorecards.confirmed_at = a.scorecards.confirmed_at || nowIso; }
    else if (module === 'playbook') a.playbook.completed_at = a.playbook.completed_at || nowIso;
    else a.systems.completed_at = a.systems.completed_at || nowIso;
    return a;
  }
  function computeResults(def, answers) {
    const a = normalize(def, answers);
    const c = a.roadmap.actions.find(x => x.id === a.systems.commitment_id);
    return { schema_version: SCHEMA_VERSION, actions: a.roadmap.actions.length, commitment: c ? c.title : null, label: moduleProgress(def, a, 'systems').label };
  }
  function resultLabel(results) { return results && results.commitment ? 'Commitment set' : null; }


  // ============================================================ Business Scorecard Builder (Days 15–19)
  // One set of goals and KPIs, viewed five ways: Goals & KPIs (15), Business Performance (16), Team Performance (17),
  // Scorecards & CEO Dashboard (18) and the Operator's Decision Loop (19). Every scorecard is a view of the same KPIs.
  // Targets keep their history: a new target is appended, and each recorded actual keeps the target that applied then.
  // A missing actual is "Not yet measured", never zero; a missing baseline becomes a roadmap action, never a guess.
  const SC_MODULES = ['goals', 'business', 'team', 'scorecards', 'decisions'];
  const KINDS = ['leading', 'lagging'];
  const UNITS = ['currency', 'percent', 'count', 'hours', 'days', 'months', 'score'];
  const DIRS = ['higher', 'lower', 'range'];
  const FREQS = ['weekly', 'monthly', 'quarterly'];
  const TIMEFRAMES = ['90d', '6m', '12m'];
  const MODELS = ['services', 'retainer', 'products', 'digital', 'mixed'];
  const CADENCES = ['weekly', 'monthly', 'quarterly'];
  const DEC_STATUS = ['open', 'in_progress', 'closed'];
  const val = x => { const n = typeof x === 'string' && x.trim() !== '' ? Number(x.replace(/[,$%\s]/g, '')) : x; return typeof n === 'number' && isFinite(n) && Math.abs(n) <= 1e12 ? Math.round(n * 10000) / 10000 : null; };
  const pick = (x, list) => (list.includes(x) ? x : '');
  const isoOr = x => (ISO.test(x || '') ? x : null);
  const dateOr = x => (DATE.test(x || '') ? x : null);
  const kLib = (def, id) => def.scorecards.kpi_lib.find(k => k.id === id) || null;
  const gLib = (def, id) => def.scorecards.goals_lib.find(g => g.id === id) || null;
  const fnName = (def, related, id) => { const f = scFunctions(def, related).find(x => x.id === id) || def.scorecards.functions.find(x => x.id === id); return f ? f.name : null; };

  function normTarget(t) { const o = obj(t); const value = val(o.value), min = val(o.min), max = val(o.max); return value == null && min == null && max == null ? null : { value, min, max, date: dateOr(o.date), set_at: isoOr(o.set_at) }; }
  function normKpi(def, x) {
    const k = obj(x); const s = obj(k.source); const th = obj(k.thresholds); const bl = obj(k.baseline);
    return {
      id: okId(k.id, 'k'), name: str(k.name, 160), description: txt(k.description, 600), lib: kLib(def, k.lib) ? k.lib : null,
      goal_id: typeof k.goal_id === 'string' && XID.test(k.goal_id) ? k.goal_id : null, function_id: str(k.function_id, 60) || null,
      role_id: typeof k.role_id === 'string' && /^[A-Za-z0-9_:-]{1,60}$/.test(k.role_id) ? k.role_id : null, kind: pick(k.kind, KINDS), owner: str(k.owner, 120),
      priority: k.priority === true, na: k.na === true,
      definition: txt(k.definition, 600), formula: str(k.formula, 300), unit: pick(k.unit, UNITS), data_source: str(k.data_source, 160),
      frequency: pick(k.frequency, FREQS), review: pick(k.review, FREQS), direction: pick(k.direction, DIRS),
      baseline: val(bl.value) == null ? null : { value: val(bl.value), date: dateOr(bl.date) },
      targets: arr(k.targets).slice(-40).map(normTarget).filter(Boolean),
      thresholds: { green: val(th.green), red: val(th.red) },
      actuals: arr(k.actuals).slice(-200).map(v => { const o = obj(v); const value = val(o.value); return value == null || !DATE.test(o.period || '') ? null
        : { id: okId(o.id, 'v'), period: o.period, value, note: str(o.note, 300), target: normTarget(o.target), entered_at: isoOr(o.entered_at) }; }).filter(Boolean),
      response: txt(k.response, 600), notes: txt(k.notes, 1000), source: s.key && SKEY.test(s.key) ? { key: s.key, label: str(s.label, 120) || null } : null,
      confirmed_at: isoOr(k.confirmed_at), created_at: isoOr(k.created_at), updated_at: isoOr(k.updated_at),
    };
  }
  function normDecision(def, x, actionIds) {
    const d = obj(x);
    return { id: okId(d.id, 'dl'), kpi_id: typeof d.kpi_id === 'string' && XID.test(d.kpi_id) ? d.kpi_id : null, goal_id: typeof d.goal_id === 'string' && XID.test(d.goal_id) ? d.goal_id : null,
      current: str(d.current, 120), expected: str(d.expected, 120), gap: str(d.gap, 200), factors: txt(d.factors, 1000), decision: txt(d.decision, 1000),
      action_id: actionIds.has(d.action_id) ? d.action_id : null, owner: str(d.owner, 120), due_date: dateOr(d.due_date), expected_outcome: txt(d.expected_outcome, 600),
      follow_up: dateOr(d.follow_up), actual_outcome: txt(d.actual_outcome, 1000), status: DEC_STATUS.includes(d.status) ? d.status : 'open', created_at: isoOr(d.created_at), updated_at: isoOr(d.updated_at) };
  }
  function normScorecards(def, s, actions) {
    const o = obj(s);
    const seenG = new Set();
    const goals = arr(o.goals).slice(0, 12).map(g => { const x = obj(g); const src = obj(x.source);
      return { id: okId(x.id, 'g'), title: str(x.title, 160), description: txt(x.description, 600), function_id: str(x.function_id, 60) || null, timeframe: pick(x.timeframe, TIMEFRAMES) || '90d',
        lib: gLib(def, x.lib) ? x.lib : null, source: src.key && SKEY.test(src.key) ? { key: src.key, label: str(src.label, 120) || null } : null, created_at: isoOr(x.created_at) }; })
      .filter(g => g.title && !seenG.has(g.id) && seenG.add(g.id));
    const gids = new Set(goals.map(g => g.id));
    const seenK = new Set();
    const kpis = arr(o.kpis).slice(0, 80).map(k => normKpi(def, k)).filter(k => k.name && !seenK.has(k.id) && seenK.add(k.id)).map(k => (k.goal_id && !gids.has(k.goal_id) ? Object.assign(k, { goal_id: null }) : k));
    const ids = new Set(actions.map(a => a.id));
    const rhythm = {};
    for (const c of CADENCES) { const r = obj(obj(o.rhythm)[c]); const mode = ['link', 'review', 'none'].includes(r.mode) ? r.mode : null;
      if (mode) rhythm[c] = { mode, link_id: mode === 'link' ? str(r.link_id, 60) || null : null, day: str(r.day, 60), notes: txt(r.notes, 400) }; }
    const mods = {};
    for (const m of SC_MODULES) { const v = obj(obj(o.modules)[m]); mods[m] = { completed_at: isoOr(v.completed_at), visited_at: isoOr(v.visited_at) }; }
    return { model: pick(o.model, MODELS) || null, goals, kpis, dismissed: uniq(arr(o.dismissed).filter(k => typeof k === 'string' && SKEY.test(k))).slice(0, 400),
      na_roles: uniq(arr(o.na_roles).filter(k => typeof k === 'string' && /^[A-Za-z0-9_:-]{1,60}$/.test(k))).slice(0, 60),
      interim: Object.fromEntries(Object.entries(obj(o.interim)).filter(([k, v]) => /^[A-Za-z0-9_:-]{1,60}$/.test(k) && typeof v === 'string').slice(0, 60).map(([k, v]) => [k, str(v, 120)])),
      rhythm, decisions: arr(o.decisions).slice(0, 200).map(d => normDecision(def, d, ids)), practice_done_at: isoOr(o.practice_done_at), confirmed_at: isoOr(o.confirmed_at), modules: mods };
  }

  // ------------------------------------------------------------ what the profile offers
  function scFunctions(def, related) {
    const bs = obj(SH(related).business_structure);
    const fns = arr(bs.functions).filter(f => !(f.current && f.current.owner === 'not_applicable' && (!f.next || f.next.owner === 'not_applicable' || !f.next.owner)));
    return fns.length ? fns.map(f => ({ id: f.id, name: f.name, owner: f.current && (f.current.person || f.current.owner_label) || null })) : def.scorecards.functions.map(f => ({ id: f.id, name: f.name, owner: null }));
  }
  function scRoles(related) {
    const sh = SH(related);
    const roles = arr(sh.roles).filter(r => !r.archived && r.title).map(r => ({ id: r.id, title: r.title, status: r.status === 'future' ? 'future' : 'current', person: r.owner_name || null,
      functions: arr(r.functions).map(f => f.id), outcomes: arr(r.outcomes).map(o => ({ id: o.id, text: o.text })) }));
    const tos = sh.team_operating_system;
    return { roles, solo: !!(tos && tos.solo) || !roles.some(r => r.status === 'current' && r.person && !/^me$/i.test(r.person)) };
  }
  function dataSources(def, related, fn) {
    const cats = obj(def.scorecards.tech_for)[fn] || [];
    return arr(obj(SH(related).technology).technologies).filter(t => arr(t.categories).some(c => cats.includes(c.id))).map(t => t.name);
  }
  const kpiOwnerFor = (def, related, fn) => { const f = scFunctions(def, related).find(x => x.id === fn); return f && f.owner && !/^me$/i.test(f.owner) ? f.owner : 'Me'; };

  // ------------------------------------------------------------ goals
  function goalSuggestions(def, answers, related) {
    const a = normalize(def, answers); const sc = a.scorecards;
    const P0 = P(related); const sh = SH(related);
    const objs = arr(obj(sh.business_structure).objectives).map(o => o.id);
    const reasons = {};
    const add = (id, why) => { (reasons[id] = reasons[id] || []).push(why); };
    for (const g of def.scorecards.goals_lib) {
      if (arr(g.objectives).some(o => objs.includes(o))) add(g.id, 'Matches the objective you set on Day 2.');
      if (sc.model && arr(g.models).includes(sc.model)) add(g.id, 'Fits how you earn revenue.');
    }
    if (arr(obj(PR(related).operational_systems_analysis).owner_dependent).length) add('owner_time', 'Day 8 showed parts of the business depend on you.');
    if (arr(obj(sh.hiring_onboarding).plans).length) add('team', 'You’re planning a hire (Day 13).');
    if (arr(obj(sh.technology).manual_flows).length || arr(obj(sh.processes).processes).length) add('delivery', 'You mapped processes that could run faster (Days 9–10).');
    if (obj(obj(P0.private).operations_audit).gaps && arr(P0.private.operations_audit.gaps).some(g => /scorecard|metrics/.test(g.ref))) add('grow_revenue', 'Day 1 showed you don’t track metrics yet.');
    const taken = new Set(sc.goals.map(g => g.lib).filter(Boolean));
    return def.scorecards.goals_lib.filter(g => !taken.has(g.id) && !sc.dismissed.includes(`goal:${g.id}`))
      .map(g => ({ key: `goal:${g.id}`, lib: g.id, title: g.title, function_id: g.function, why: arr(reasons[g.id]), recommended: !!reasons[g.id] }))
      .sort((x, y) => y.why.length - x.why.length);
  }
  function addGoal(def, answers, fields, nowIso) {
    const a = normalize(def, answers);
    if (a.scorecards.goals.length >= 12) return { answers: a, goal: null };
    const lib = fields.lib ? gLib(def, fields.lib) : null;
    const g = { id: newId('g'), title: str(fields.title || (lib && lib.title), 160), function_id: fields.function_id || (lib && lib.function) || null, timeframe: fields.timeframe || '90d', lib: lib ? lib.id : null,
      source: lib ? { key: `goal:${lib.id}`, label: 'Suggested goal' } : null, created_at: nowIso || new Date().toISOString() };
    if (!g.title) return { answers: a, goal: null };
    a.scorecards.goals.push(g);
    return { answers: normalize(def, a), goal: g };
  }
  function updateGoal(def, answers, id, patch) {
    const a = normalize(def, answers); const g = a.scorecards.goals.find(x => x.id === id);
    if (g) for (const k of ['title', 'description', 'function_id', 'timeframe']) if (k in patch) g[k] = patch[k];
    return normalize(def, a);
  }
  function removeGoal(def, answers, id) {
    const a = normalize(def, answers);
    a.scorecards.goals = a.scorecards.goals.filter(g => g.id !== id);
    a.scorecards.kpis.forEach(k => { if (k.goal_id === id) k.goal_id = null; });
    return normalize(def, a);
  }
  function dismissKey(def, answers, key) { const a = normalize(def, answers); if (SKEY.test(key) && !a.scorecards.dismissed.includes(key)) a.scorecards.dismissed.push(key); return a; }

  // ------------------------------------------------------------ KPIs
  // Library KPIs not yet in the scorecard (each library KPI is added once, whichever day suggests it).
  function kpiSuggestions(def, answers, related, ctx) {
    const a = normalize(def, answers); const sc = a.scorecards; const c = obj(ctx);
    const have = new Set(sc.kpis.map(k => k.lib).filter(Boolean));
    let list = def.scorecards.kpi_lib;
    if (c.goal_id) { const g = sc.goals.find(x => x.id === c.goal_id); const gl = g && g.lib ? gLib(def, g.lib) : null;
      const ids = gl ? gl.kpis : list.filter(k => k.function === (g && g.function_id)).map(k => k.id);
      list = ids.map(id => kLib(def, id)).filter(Boolean); }
    else if (c.function_id) list = list.filter(k => k.function === c.function_id);
    else if (c.functions) list = list.filter(k => c.functions.includes(k.function));
    const fitModel = k => !k.models || !sc.model || k.models.includes(sc.model);
    const ctxKey = c.goal_id || c.function_id || c.role_id || 'all';
    return list.filter(k => !have.has(k.id) && !sc.dismissed.includes(`kpi:${k.id}`) && !sc.dismissed.includes(`kpi:${k.id}:${ctxKey}`))
      .sort((x, y) => Number(fitModel(y)) - Number(fitModel(x)))
      .map(k => Object.assign({ key: `kpi:${k.id}`, sources: dataSources(def, related, k.function) }, k));
  }
  function addKpi(def, answers, related, fields, nowIso) {
    const a = normalize(def, answers);
    if (a.scorecards.kpis.length >= 80) return { answers: a, kpi: null };
    const lib = fields.lib ? kLib(def, fields.lib) : null;
    if (lib && a.scorecards.kpis.some(k => k.lib === lib.id)) return { answers: a, kpi: null };
    const t = nowIso || new Date().toISOString();
    const fn = fields.function_id || (lib && lib.function) || null;
    const srcs = lib ? dataSources(def, related, lib.function) : [];
    const k = normKpi(def, Object.assign(lib ? { name: lib.name, description: lib.measures, lib: lib.id, kind: lib.kind, unit: lib.unit, direction: lib.direction, frequency: lib.frequency,
      review: lib.review, definition: lib.measures, formula: lib.formula, data_source: srcs[0] || '', source: { key: `kpi:${lib.id}`, label: 'KPI library' } } : {},
    { owner: kpiOwnerFor(def, related, fn) }, fields, { id: newId('k'), function_id: fn, created_at: t, updated_at: t }));
    if (k.goal_id && !('priority' in fields)) k.priority = true;
    if (!k.name) return { answers: a, kpi: null };
    a.scorecards.kpis.push(k);
    return { answers: normalize(def, a), kpi: k };
  }
  const currentTarget = k => (k.targets.length ? k.targets[k.targets.length - 1] : null);
  // Edits a KPI. A changed target is appended (history kept); everything else is replaced in place.
  function updateKpi(def, answers, id, patch, nowIso) {
    const a = normalize(def, answers); const k = a.scorecards.kpis.find(x => x.id === id);
    if (!k) return a;
    const t = nowIso || new Date().toISOString();
    for (const f of ['name', 'description', 'goal_id', 'function_id', 'role_id', 'kind', 'owner', 'priority', 'na', 'definition', 'formula', 'unit', 'data_source', 'frequency', 'review', 'direction', 'baseline', 'thresholds', 'response', 'notes'])
      if (f in patch) k[f] = f === 'thresholds' ? Object.assign({}, k.thresholds, patch.thresholds) : patch[f];
    if (patch.target) {
      const nt = normTarget(Object.assign({}, patch.target, { set_at: t })); const cur = currentTarget(k);
      if (nt && (!cur || cur.value !== nt.value || cur.min !== nt.min || cur.max !== nt.max || cur.date !== nt.date)) {
        if (cur && !k.confirmed_at && !k.actuals.length) k.targets[k.targets.length - 1] = nt; else k.targets.push(nt);
      }
    }
    k.updated_at = t;
    return normalize(def, a);
  }
  function removeKpi(def, answers, id) {
    const a = normalize(def, answers); const k = a.scorecards.kpis.find(x => x.id === id);
    a.scorecards.kpis = a.scorecards.kpis.filter(x => x.id !== id);
    if (k && k.lib) a.scorecards.dismissed.push(`kpi:${k.lib}`);
    return normalize(def, a);
  }
  function addActual(def, answers, id, entry, nowIso) {
    const a = normalize(def, answers); const k = a.scorecards.kpis.find(x => x.id === id);
    const value = val(entry.value);
    if (!k || value == null || !DATE.test(entry.period || '')) return { answers: a, ok: false };
    k.actuals.push({ id: newId('v'), period: entry.period, value, note: str(entry.note, 300), target: currentTarget(k), entered_at: nowIso || new Date().toISOString() });
    k.actuals.sort((x, y) => x.period.localeCompare(y.period));
    return { answers: normalize(def, a), ok: true };
  }
  function removeActual(def, answers, id, vid) { const a = normalize(def, answers); const k = a.scorecards.kpis.find(x => x.id === id); if (k) k.actuals = k.actuals.filter(v => v.id !== vid); return normalize(def, a); }

  // Suggested thresholds from the target: clearly labeled, never applied without the member choosing them.
  function suggestedThresholds(k) {
    const t = currentTarget(k); if (!t || k.direction === 'range') return null;
    if (t.value == null) return null;
    const r = n => Math.round(n * 100) / 100;
    return k.direction === 'lower' ? { green: t.value, red: r(t.value * 1.1) } : { green: t.value, red: r(t.value * 0.9) };
  }
  function statusOf(def, k, v) {
    const t = currentTarget(k);
    if (v == null) return 'gray';
    if (k.direction === 'range') {
      if (!t || t.min == null || t.max == null) return 'gray';
      if (v >= t.min && v <= t.max) return 'green';
      const band = Math.max(Math.abs(t.max - t.min) * 0.1, 1e-9);
      return v >= t.min - band && v <= t.max + band ? 'yellow' : 'red';
    }
    const g = k.thresholds.green != null ? k.thresholds.green : t ? t.value : null;
    if (g == null) return 'gray';
    // Without an off-track threshold, more than 10% short of the on-track line counts as off track.
    const red = k.thresholds.red != null ? k.thresholds.red : Math.round(g * (k.direction === 'lower' ? 1.1 : 0.9) * 10000) / 10000;
    if (k.direction === 'lower') return v <= g ? 'green' : v > red ? 'red' : 'yellow';
    return v >= g ? 'green' : v < red ? 'red' : 'yellow';
  }
  function kpiStatus(def, k) {
    const latest = k.actuals.length ? k.actuals[k.actuals.length - 1] : null;
    const color = k.na ? 'gray' : statusOf(def, k, latest ? latest.value : null);
    const S = def.scorecards.status[color];
    const t = currentTarget(k);
    const label = k.na ? 'Not applicable' : !latest ? 'Not yet measured' : color === 'gray' ? 'No target yet' : S.label;
    return { color, label, icon: S.icon, latest, target: t, trend: k.actuals.slice(-4).map(v => v.value) };
  }
  function fmt(def, k, v) {
    if (v == null) return '—';
    const n = Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 });
    return { currency: `$${n}`, percent: `${n}%`, hours: `${n} h`, days: `${n} days`, months: `${n} months` }[k.unit] || n;
  }
  function targetText(def, k, t) { t = t === undefined ? currentTarget(k) : t; if (!t) return 'Not set'; const v = k.direction === 'range' ? `${fmt(def, k, t.min)}–${fmt(def, k, t.max)}` : `${k.direction === 'lower' ? '≤ ' : k.direction === 'higher' ? '≥ ' : ''}${fmt(def, k, t.value)}`; return `${v}${t.date ? ` by ${t.date}` : ''}`; }
  // What a KPI still needs before it can be confirmed (Day 18).
  function confirmMissing(def, k) {
    const m = [];
    const t = currentTarget(k);
    if (!(t && (k.direction === 'range' ? t.min != null && t.max != null : t.value != null))) m.push({ id: 'target', label: 'Target value' });
    if (!(t && t.date)) m.push({ id: 'target_date', label: 'Target date' });
    if (!k.definition && !k.formula) m.push({ id: 'method', label: 'How it’s measured' });
    if (!k.data_source) m.push({ id: 'data_source', label: 'Data source' });
    if (!k.owner) m.push({ id: 'owner', label: 'Owner' });
    if (!k.review) m.push({ id: 'review', label: 'Review frequency' });
    if (!k.direction) m.push({ id: 'direction', label: 'Which direction is better' });
    if (k.direction !== 'range' && k.thresholds.green == null && k.thresholds.red == null) m.push({ id: 'thresholds', label: 'On-track and off-track thresholds' });
    return m;
  }
  function kpiState(def, k) { return k.na ? 'not_applicable' : k.confirmed_at && !confirmMissing(def, k).length ? 'confirmed' : 'incomplete'; }
  function confirmKpi(def, answers, id, nowIso) {
    const a = normalize(def, answers); const k = a.scorecards.kpis.find(x => x.id === id);
    if (!k || confirmMissing(def, k).length) return { answers: a, ok: false };
    k.confirmed_at = nowIso || new Date().toISOString();
    return { answers: normalize(def, a), ok: true };
  }
  // A KPI without a baseline: an action to establish one (on the shared roadmap, once).
  function baselineAction(def, answers, id, nowIso) {
    const a = normalize(def, answers); const k = a.scorecards.kpis.find(x => x.id === id);
    if (!k || a.roadmap.actions.some(x => x.source && x.source.key === `baseline:${k.id}`)) return { answers: a, action: null };
    return addAction(def, a, { title: `Establish a baseline for ${k.name}`, owner: k.owner, column: 'next_30', origin: 'scorecards',
      description: k.data_source ? `Pull the current figure from ${k.data_source}.` : '', source: { key: `baseline:${k.id}`, day: 18, section: 'scorecards', label: 'Day 18 · Scorecards' } }, nowIso);
  }
  const activeKpis = a => a.scorecards.kpis.filter(k => !k.na);
  const priorityKpis = a => activeKpis(a).filter(k => k.priority);

  // ------------------------------------------------------------ scorecard views (one source of truth)
  function scorecardRow(def, related, k) {
    const s = kpiStatus(def, k);
    return { id: k.id, name: k.name, kind: k.kind, owner: k.owner || '—', function: fnName(def, related, k.function_id) || '—', target: targetText(def, k),
      latest: s.latest ? `${fmt(def, k, s.latest.value)} (${s.latest.period})` : 'Not yet measured', status: s.color, status_label: s.label, icon: s.icon,
      frequency: k.frequency, state: kpiState(def, k), baseline: k.baseline ? fmt(def, k, k.baseline.value) : null };
  }
  function scorecardViews(def, answers, related) {
    const a = normalize(def, answers);
    const rows = activeKpis(a).map(k => scorecardRow(def, related, k));
    const by = (key, k) => (key === 'function' ? k.function_id || 'none' : k.role_id || 'none');
    const group = key => { const g = {}; for (const k of activeKpis(a)) (g[by(key, k)] = g[by(key, k)] || []).push(scorecardRow(def, related, k)); return g; };
    const R = scRoles(related).roles;
    return {
      executive: rows.filter(r => a.scorecards.kpis.find(k => k.id === r.id).priority),
      functions: Object.entries(group('function')).map(([id, list]) => ({ id, name: id === 'none' ? 'Not linked to a function' : fnName(def, related, id) || id, rows: list })),
      roles: Object.entries(group('role')).map(([id, list]) => ({ id, name: id === 'none' ? 'Not linked to a role' : ((R.find(r => r.id === id) || {}).title || id), rows: list })),
      counts: ['green', 'yellow', 'red', 'gray'].reduce((o, c) => Object.assign(o, { [c]: rows.filter(r => r.status === c && a.scorecards.kpis.find(k => k.id === r.id).priority).length }), {}),
    };
  }

  // ------------------------------------------------------------ roles (Day 17)
  function roleSuggestions(def, answers, related, roleId) {
    const a = normalize(def, answers);
    const role = scRoles(related).roles.find(r => r.id === roleId); if (!role) return [];
    const lib = kpiSuggestions(def, a, related, { functions: role.functions, role_id: roleId }).slice(0, 3);
    const outs = role.outcomes.filter(o => !a.scorecards.kpis.some(k => k.source && k.source.key === `outcome:${o.id}`) && !a.scorecards.dismissed.includes(`outcome:${o.id}`))
      .map(o => ({ key: `outcome:${o.id}`, outcome: o.id, name: o.text.replace(/\.$/, ''), measures: 'An outcome from this role’s Role Blueprint (Day 4).', function: role.functions[0] || null }));
    return [...outs, ...lib];
  }

  // ------------------------------------------------------------ the review rhythm and decisions (Day 19)
  function rhythmView(def, answers, related) {
    const a = normalize(def, answers);
    const tos = arr(obj(SH(related).team_operating_system).rhythm);
    return def.scorecards.cadences.map(c => { const r = a.scorecards.rhythm[c.id] || null; const link = r && r.mode === 'link' ? tos.find(x => x.id === r.link_id) : null;
      return Object.assign({}, c, { mode: r ? r.mode : null, meeting: link ? link.name : null, day: r ? r.day : '', notes: r ? r.notes : '', kpis: activeKpis(a).filter(k => (k.review || k.frequency) === c.id).map(k => k.name),
        options: tos.map(x => ({ id: x.id, name: x.name, column: x.column })) }); });
  }
  function addDecision(def, answers, fields, nowIso) {
    const a = normalize(def, answers); const t = nowIso || new Date().toISOString();
    const d = normDecision(def, Object.assign({}, fields, { id: newId('dl'), created_at: t, updated_at: t }), new Set(a.roadmap.actions.map(x => x.id)));
    if (!d.decision && !d.kpi_id) return { answers: a, decision: null };
    a.scorecards.decisions.push(d);
    return { answers: normalize(def, a), decision: d };
  }
  function updateDecision(def, answers, id, patch, nowIso) {
    const a = normalize(def, answers); const i = a.scorecards.decisions.findIndex(d => d.id === id);
    if (i >= 0) a.scorecards.decisions[i] = normDecision(def, Object.assign({}, a.scorecards.decisions[i], patch, { id, updated_at: nowIso || new Date().toISOString() }), new Set(a.roadmap.actions.map(x => x.id)));
    return normalize(def, a);
  }
  // The decision's action lives on the shared roadmap; the decision keeps a link to it.
  function decisionAction(def, answers, id, title, nowIso) {
    const a = normalize(def, answers); const d = a.scorecards.decisions.find(x => x.id === id);
    if (!d || d.action_id) return { answers: a, action: null };
    const r = addAction(def, a, { title: str(title || d.decision, 200), owner: d.owner, target_date: d.due_date, outcome: d.expected_outcome, column: 'next_7', origin: 'decisions',
      source: { key: `decision:${d.id}`, day: 19, section: 'decisions', label: 'Day 19 · Decision Log' } }, nowIso);
    if (r.action) { const x = r.answers.scorecards.decisions.find(y => y.id === id); x.action_id = r.action.id; }
    return { answers: normalize(def, r.answers), action: r.action };
  }
  function gapText(def, k) {
    if (!k) return '';
    const s = kpiStatus(def, k); const t = s.target;
    if (!s.latest) return 'Not yet measured.';
    if (!t || t.value == null) return `Latest ${fmt(def, k, s.latest.value)}; no target yet.`;
    const diff = Math.round((s.latest.value - t.value) * 100) / 100;
    return `${fmt(def, k, s.latest.value)} against a target of ${targetText(def, k)} (${diff >= 0 ? '+' : ''}${diff.toLocaleString('en-US')}): ${s.label.toLowerCase()}.`;
  }

  // ------------------------------------------------------------ completion per module
  function validateScorecards(def, a, m) {
    const sc = a.scorecards; const missing = [];
    if (m === 'goals') {
      if (sc.goals.length < 3) missing.push({ id: 'goals', label: `Choose ${3 - sc.goals.length} more goal${sc.goals.length === 2 ? '' : 's'} (three in all).` });
      for (const g of sc.goals) if (!activeKpis(a).some(k => k.goal_id === g.id)) missing.push({ id: `kpi:${g.id}`, label: `Add at least one KPI for “${g.title}”.` });
    }
    if (m === 'business') { const n = activeKpis(a).filter(k => k.function_id).length; if (n < 3) missing.push({ id: 'business', label: `Select ${3 - n} more KPI${n === 2 ? '' : 's'} linked to your business functions (at least three).` }); }
    if (m === 'team') {
      const pr = priorityKpis(a);
      if (!pr.length) missing.push({ id: 'priority', label: 'Mark at least one KPI as a priority.' });
      for (const k of pr) if (!k.owner) missing.push({ id: `owner:${k.id}`, label: `Choose an owner for “${k.name}”.` });
    }
    if (m === 'scorecards') {
      const pr = priorityKpis(a);
      if (!pr.length) missing.push({ id: 'priority', label: 'Mark at least one KPI as a priority.' });
      for (const k of pr) if (kpiState(def, k) !== 'confirmed') missing.push({ id: `confirm:${k.id}`, label: `Confirm “${k.name}” (target, date and how it’s measured).` });
    }
    if (m === 'decisions') {
      if (!CADENCES.some(c => sc.rhythm[c] && sc.rhythm[c].mode !== 'none')) missing.push({ id: 'rhythm', label: 'Set at least one review in your rhythm.' });
      if (!sc.decisions.length && !sc.practice_done_at) missing.push({ id: 'loop', label: 'Run one decision loop (a real one or the practice loop).' });
    }
    return { complete: !missing.length, missing };
  }
  function scStatus(def, a, m) {
    const v = validateScorecards(def, a, m).complete;
    if (a.scorecards.modules[m].completed_at && v) return 'completed';
    const started = { goals: a.scorecards.goals.length || a.scorecards.kpis.length || a.scorecards.model, business: activeKpis(a).some(k => k.function_id && !k.goal_id),
      team: a.scorecards.kpis.some(k => k.role_id) || a.scorecards.na_roles.length, scorecards: a.scorecards.kpis.some(k => k.confirmed_at || k.actuals.length),
      decisions: a.scorecards.decisions.length || Object.keys(a.scorecards.rhythm).length || a.scorecards.practice_done_at }[m];
    return a.scorecards.modules[m].completed_at || a.scorecards.modules[m].visited_at || started ? 'in_progress' : 'not_started';
  }
  function scProgress(def, a, m) {
    const sc = a.scorecards; const pr = priorityKpis(a);
    const label = {
      goals: `${plural(sc.goals.length, 'goal')} · ${plural(activeKpis(a).filter(k => k.goal_id).length, 'KPI')}`,
      business: `${plural(activeKpis(a).filter(k => k.function_id).length, 'business KPI')}`,
      team: `${pr.filter(k => k.owner).length} of ${plural(pr.length, 'priority KPI')} owned`,
      scorecards: `${pr.filter(k => kpiState(def, k) === 'confirmed').length} of ${plural(pr.length, 'priority KPI')} confirmed`,
      decisions: `${plural(sc.decisions.length, 'decision')} logged`,
    }[m];
    const v = validateScorecards(def, a, m);
    return { answered: v.complete ? 1 : 0, total: 1, label: scStatus(def, a, m) === 'not_started' ? 'Not started' : label };
  }
  function scorecardCsv(def, answers, related) {
    const a = normalize(def, answers);
    return { head: ['KPI', 'Goal', 'Function', 'Role', 'Leading or lagging', 'Owner', 'Priority', 'How it’s measured', 'Formula', 'Unit', 'Data source', 'Measured', 'Reviewed', 'Direction', 'Baseline', 'Baseline date', 'Target', 'Target date', 'Green at', 'Red at', 'Latest result', 'Latest period', 'Status', 'State'],
      rows: activeKpis(a).map(k => { const s = kpiStatus(def, k); const t = currentTarget(k); const g = a.scorecards.goals.find(x => x.id === k.goal_id); const role = scRoles(related).roles.find(r => r.id === k.role_id);
        return [k.name, g ? g.title : '', fnName(def, related, k.function_id) || '', role ? role.title : '', k.kind, k.owner, k.priority ? 'Yes' : '', k.definition, k.formula, k.unit, k.data_source, k.frequency, k.review, k.direction,
          k.baseline ? k.baseline.value : 'Not yet established', k.baseline ? k.baseline.date || '' : '', t ? (k.direction === 'range' ? `${t.min}–${t.max}` : t.value) : '', t ? t.date || '' : '', k.thresholds.green == null ? '' : k.thresholds.green, k.thresholds.red == null ? '' : k.thresholds.red,
          s.latest ? s.latest.value : 'Not yet measured', s.latest ? s.latest.period : '', s.label, def.states[kpiState(def, k)]]; }) };
  }
  function scorecardDocument(def, answers, related, nowIso) {
    const a = normalize(def, answers); const v = scorecardViews(def, a, related);
    const table = rows => ({ type: 'table', head: ['KPI', 'Owner', 'Target', 'Latest', 'Status'], rows: rows.map(r => [r.name, r.owner, r.target, r.latest, r.status_label]) });
    const goals = a.scorecards.goals.map(g => `${g.title} (${(def.scorecards.timeframes.find(t => t.id === g.timeframe) || {}).label || ''}): ${activeKpis(a).filter(k => k.goal_id === g.id).map(k => k.name).join(', ') || 'no KPI yet'}`);
    return { brand: def.brand, title: 'Business Scorecards', business: businessName(related), generated_at: nowIso || new Date().toISOString(), label: `Week Three · ${a.scorecards.confirmed_at ? 'Confirmed' : 'Draft'} scorecard`,
      sections: [
        { title: 'Goals', blocks: goals.length ? [{ type: 'list', items: goals }] : [{ type: 'missing', text: 'No goals chosen yet.' }] },
        { title: 'Executive Business Scorecard', blocks: v.executive.length ? [table(v.executive)] : [{ type: 'missing', text: 'No priority KPIs yet.' }] },
        ...v.functions.map(f => ({ title: `Function scorecard: ${f.name}`, blocks: [table(f.rows)] })),
        ...v.roles.filter(r => r.id !== 'none').map(r => ({ title: `Role scorecard: ${r.name}`, blocks: [table(r.rows)] })),
        { title: 'Leadership Decision Log', blocks: a.scorecards.decisions.length ? [{ type: 'table', head: ['Decision', 'KPI', 'Owner', 'Due', 'Status'], rows: a.scorecards.decisions.map(d => [d.decision || '—', (a.scorecards.kpis.find(k => k.id === d.kpi_id) || {}).name || '—', d.owner || '—', d.due_date || '—', d.status]) }] : [{ type: 'missing', text: 'No decisions logged yet.' }] },
      ] };
  }
  function scorecardsProfile(def, a, related) {
    const sc = a.scorecards;
    return { model: sc.model, confirmed_at: sc.confirmed_at, goals: sc.goals.map(g => ({ id: g.id, title: g.title, function_id: g.function_id, timeframe: g.timeframe })),
      kpis: sc.kpis.map(k => { const s = kpiStatus(def, k); return { id: k.id, name: k.name, goal_id: k.goal_id, function_id: k.function_id, role_id: k.role_id, kind: k.kind, owner: k.owner || null, priority: k.priority, na: k.na,
        unit: k.unit, direction: k.direction, frequency: k.frequency, review: k.review, data_source: k.data_source || null, baseline: k.baseline, target: currentTarget(k), target_history: k.targets,
        latest: s.latest ? { period: s.latest.period, value: s.latest.value } : null, status: s.color, state: kpiState(def, k) }; }),
      rhythm: rhythmView(def, a, related).map(r => ({ id: r.id, mode: r.mode, meeting: r.meeting, day: r.day || null })),
      decisions: sc.decisions.map(d => ({ id: d.id, kpi_id: d.kpi_id, decision: d.decision, owner: d.owner || null, due_date: d.due_date, action_id: d.action_id, follow_up: d.follow_up, status: d.status })),
      modules: Object.fromEntries(SC_MODULES.map(m => [m, scStatus(def, a, m)])) };
  }


  // ============================================================ Day 21 · Business Operating Playbook
  // Everything from Days 1–19 assembled into one document (Standards, Systems, Scorecards, Operating the Business),
  // plus a final 30-day commitment. Reads the Business Profile and this workspace; copies nothing into other tools.
  const SC_DAY = { 15: 'goals', 16: 'business', 17: 'team', 18: 'scorecards', 19: 'decisions' };
  function normPlaybook(p) {
    const o = obj(p);
    return { story_seen_at: isoOr(o.story_seen_at), outcome: txt(o.outcome, 600), behavior: txt(o.behavior, 400), review_date: dateOr(o.review_date), completed_at: isoOr(o.completed_at) };
  }
  // A day's real status: this workspace for Days 14–19, the Business Profile for the rest.
  function statusOfDay(def, a, related, d) { return d === 14 ? moduleStatus(def, a, 'systems') : SC_DAY[d] ? scStatus(def, a, SC_DAY[d]) : dayStatus(related, d); }
  const DAY_TITLES = { 1: 'Operations Audit', 2: 'Business Function Map', 3: 'Leadership & Culture Standards', 4: 'Role Blueprints', 5: 'Decision Rights & RACI', 6: 'Company Working Standards',
    7: 'Business Architecture Blueprint', 8: 'Operational Systems Audit', 9: 'Tech Model Canvas', 10: 'Business Process Mapper', 11: 'SOP Builder', 12: 'Team Operating System', 13: 'Hiring & Onboarding',
    14: 'Business Systems Plan', 15: 'Goals & KPIs', 16: 'Business Performance', 17: 'Team Performance', 18: 'Business Scorecards', 19: 'Operator’s Decision Loop' };
  const dayTitle = (related, d) => (obj(obj(P(related).days)[d]).title) || DAY_TITLES[d];
  // Days with a deliverable that aren't complete yet (Day 7 is a milestone view, Day 20 has no tool).
  function unfinishedDays(def, answers, related) {
    const a = normalize(def, answers);
    return [1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19].map(d => ({ day: d, title: dayTitle(related, d), status: statusOfDay(def, a, related, d) })).filter(x => x.status !== 'completed');
  }
  function playbookScenes(def, answers, related) {
    const a = normalize(def, answers); const S = def.playbook.story; const sh = SH(related); const sc = a.scorecards;
    const facts = {
      standards: [obj(sh.leadership).philosophy ? { label: 'Your leadership philosophy', text: sh.leadership.philosophy } : null,
        arr(obj(sh.leadership).values).length ? { label: 'Values', text: listJoin(sh.leadership.values.map(v => v.name)) } : null,
        arr(sh.roles).length ? { label: 'Roles defined', text: String(arr(sh.roles).filter(r => !r.archived).length), big: true } : null,
        arr(obj(sh.decision_rights).decisions).length ? { label: 'Decision rights', text: String(sh.decision_rights.decisions.length), big: true } : null,
        arr(obj(sh.working_standards).standards).length ? { label: 'Working standards', text: String(sh.working_standards.standards.length), big: true } : null],
      systems: [arr(obj(sh.processes).processes).length ? { label: 'Processes mapped', text: String(sh.processes.processes.length), big: true } : null,
        arr(obj(sh.sops).sops).length ? { label: 'SOPs', text: String(sh.sops.sops.length), big: true } : null,
        a.roadmap.actions.length ? { label: 'Roadmap actions', text: String(a.roadmap.actions.length), big: true } : null,
        commitment(def, a) ? { label: 'Your seven-day commitment', text: commitment(def, a).title } : null],
      scorecards: [sc.goals.length ? { label: 'Goals', text: listJoin(sc.goals.map(g => g.title)) } : null,
        activeKpis(a).length ? { label: 'KPIs', text: String(activeKpis(a).length), big: true } : null,
        priorityKpis(a).length ? { label: 'Priority KPIs confirmed', text: `${priorityKpis(a).filter(k => kpiState(def, k) === 'confirmed').length} of ${priorityKpis(a).length}`, big: true } : null,
        sc.decisions.length ? { label: 'Decisions logged', text: String(sc.decisions.length), big: true } : null],
    };
    const out = S.chapters.map(c => { const sts = c.days.map(d => statusOfDay(def, a, related, d)); const done = sts.filter(x => x === 'completed').length;
      const ins = facts[c.id].filter(Boolean).slice(0, 4);
      return { id: c.id, kicker: c.kicker, headline: c.headline, narrative: `${c.narrative} ${done === c.days.length ? `All ${c.days.length} days complete.` : `${done} of ${c.days.length} days complete.`}`, insights: ins, open: done < c.days.length }; });
    out.push({ id: 'final', kicker: 'Day 21', headline: S.final, insights: [] });
    return out;
  }

  // ------------------------------------------------------------ the document
  const miss = (d, tool) => ({ type: 'missing', text: `Complete Day ${d} (${tool}) to fill this in.` });
  function standardsSections(related) {
    const sh = SH(related);
    const bs = obj(sh.business_structure); const L = obj(sh.leadership); const roles = arr(sh.roles).filter(r => !r.archived);
    const dr = arr(obj(sh.decision_rights).decisions); const ws = arr(obj(sh.working_standards).standards);
    const roleName = id => (roles.find(r => r.id === id) || {}).title || '';
    return [
      { title: 'Business Function Map', blocks: arr(bs.functions).length ? [
        ...(bs.objective && bs.objective.label ? [{ type: 'kv', items: [['Business objective', bs.objective.label]] }] : []),
        { type: 'table', head: ['Function', 'Owner today', 'Next stage'], rows: bs.functions.map(f => [f.name, obj(f.current).person || obj(f.current).owner_label || '—', obj(f.next).owner_label || '—']) }] : [miss(2, 'Business Function Map')] },
      { title: 'Leadership & Culture Standards', blocks: L.philosophy || arr(L.values).length ? [
        ...(L.philosophy ? [{ type: 'kv', items: [['Leadership philosophy', L.philosophy]] }] : []),
        ...(arr(L.values).length ? [{ type: 'list', title: 'Values', items: L.values.map(v => `${v.name}${v.definition ? `: ${v.definition}` : ''}`) }] : []),
        ...(arr(L.decision_principles).length ? [{ type: 'list', title: 'Decision principles', items: L.decision_principles }] : []),
        ...(arr(L.comm_principles).length ? [{ type: 'list', title: 'Communication principles', items: L.comm_principles }] : [])] : [miss(3, 'Leadership Standards Builder')] },
      { title: 'Role Blueprints', blocks: roles.length ? [{ type: 'table', head: ['Role', 'Status', 'Person', 'Purpose'], rows: roles.map(r => [r.title, r.status === 'future' ? 'Future' : 'Current', r.owner_name || '—', r.purpose || '—']) },
        ...roles.filter(r => arr(r.outcomes).length).map(r => ({ type: 'list', title: `${r.title}: outcomes`, items: r.outcomes.map(o => o.text) }))] : [miss(4, 'Role Architect')] },
      { title: 'Decision Rights', blocks: dr.length ? [{ type: 'table', head: ['Decision', 'Who decides', 'Standard'], rows: dr.map(x => [x.name, roleName(x.role_id) || '—', x.standard || '—']) }] : [miss(5, 'Decision Rights & RACI')] },
      { title: 'Company Working Standards', blocks: ws.length ? [{ type: 'table', head: ['Standard', 'What good looks like', 'Who'], rows: ws.map(x => [x.name, x.standard || '—', arr(x.role_names).join(', ') || 'Everyone']) }] : [miss(6, 'Working Standards')] },
    ];
  }
  function playbookDocument(def, answers, related, nowIso, part) {
    const a = normalize(def, answers); const PT = def.playbook.parts; const want = part || 'all';
    const tag = (secs, p) => secs.map((s, i) => (i === 0 ? Object.assign({ part: PT[p] }, s) : s));
    const plan = planDocument(def, a, related, nowIso).sections.filter(s => !['Implementation roadmap', 'Seven-day commitment', def.systems.stress.title].includes(s.title));
    const scd = scorecardDocument(def, a, related, nowIso).sections.filter(s => s.title !== 'Leadership Decision Log');
    const V = scorecardViews(def, a, related);
    const pb = a.playbook;
    const rh = rhythmView(def, a, related).filter(r => r.mode && r.mode !== 'none');
    const operate = [
      { title: 'CEO Dashboard', blocks: V.executive.length ? [{ type: 'p', text: `On track: ${V.counts.green} · Watch: ${V.counts.yellow} · Off track: ${V.counts.red} · Not yet measured: ${V.counts.gray}` },
        { type: 'table', head: ['Priority KPI', 'Owner', 'Target', 'Latest', 'Status'], rows: V.executive.map(r => [r.name, r.owner, r.target, r.latest, r.status_label]) }] : [miss(18, 'Business Scorecards')] },
      { title: 'Implementation Roadmap', blocks: a.roadmap.actions.length ? [{ type: 'table', head: ['Action', 'When', 'Owner', 'Target date', 'Status'],
        rows: [...def.systems.columns.map(c => c.id), null].flatMap(col => a.roadmap.actions.filter(x => x.column === col).map(x => [x.title, columnLabel(def, x.column), x.owner || '—', x.target_date || '—', def.systems.statuses.find(s => s.id === x.status).label])) }] : [miss(14, 'Business Systems Plan')] },
      { title: 'Review rhythm', blocks: rh.length ? [{ type: 'list', items: rh.map(r => `${r.label}: ${r.mode === 'link' ? `in “${r.meeting || 'an existing meeting'}”` : r.day || 'its own review'}`) }] : [miss(19, 'Operator’s Decision Loop')] },
      { title: 'Leadership Decision Log', blocks: a.scorecards.decisions.length ? [{ type: 'table', head: ['Decision', 'KPI', 'Owner', 'Due', 'Check back', 'Status'],
        rows: a.scorecards.decisions.map(d => [d.decision || '—', (a.scorecards.kpis.find(k => k.id === d.kpi_id) || {}).name || '—', d.owner || '—', d.due_date || '—', d.follow_up || '—', { open: 'Open', in_progress: 'In progress', closed: 'Closed' }[d.status]]) }] : [miss(19, 'Operator’s Decision Loop')] },
      { title: 'My 30-day commitment', blocks: pb.outcome || pb.behavior ? [{ type: 'kv', items: [['30-day outcome', pb.outcome || '—'], ['Leadership behavior', pb.behavior || '—'], ['Next playbook review', pb.review_date || '—']] }] : [{ type: 'missing', text: 'Make your final commitment on Day 21.' }] },
    ];
    const parts = { standards: tag(standardsSections(related), 'standards'), systems: tag(plan, 'systems'), scorecards: tag(scd, 'scorecards'), operate: tag(operate, 'operate') };
    const titles = { all: def.modules.playbook.title, standards: 'Standards (Week One)', systems: 'Systems (Week Two)', scorecards: 'Scorecards (Week Three)', operate: 'Operating the Business' };
    return { brand: def.brand, title: want === 'all' ? titles.all : `${def.modules.playbook.title}: ${titles[want]}`, business: businessName(related), generated_at: nowIso || new Date().toISOString(),
      label: want === 'all' ? 'Smooth Operators · 21 days' : titles[want], sections: want === 'all' ? [...parts.standards, ...parts.systems, ...parts.scorecards, ...parts.operate] : parts[want] };
  }
  function validatePlaybook(def, a) {
    const p = a.playbook; const missing = [];
    if (!p.outcome) missing.push({ id: 'outcome', label: 'Write the outcome you’re committing to for the next 30 days.' });
    if (!p.behavior) missing.push({ id: 'behavior', label: 'Choose one leadership behavior to practice.' });
    if (!p.review_date) missing.push({ id: 'review_date', label: 'Set the date you’ll review your playbook.' });
    return { complete: !missing.length, missing };
  }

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
  function profileSection(def, answers, related) {
    const a = normalize(def, answers);
    const c = a.roadmap.actions.find(x => x.id === a.systems.commitment_id);
    return {
      shareable: { completed_at: a.systems.completed_at, roadmap: a.roadmap.actions.map(x => actionOut(def, x)), commitment: c ? actionOut(def, c) : null },
      scorecards: scorecardsProfile(def, a, related),
      playbook: { completed_at: a.playbook.completed_at, outcome: a.playbook.outcome || null, behavior: a.playbook.behavior || null, review_date: a.playbook.review_date },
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
    for (const g of def.scorecards.goals_lib) for (const k of g.kpis) if (!kLib(def, k)) errs.push(`goal ${g.id} kpi ${k}`);
    for (const k of def.scorecards.kpi_lib) { if (!KINDS.includes(k.kind) || !UNITS.includes(k.unit) || !DIRS.includes(k.direction) || !FREQS.includes(k.frequency) || !FREQS.includes(k.review)) errs.push(`kpi ${k.id}`);
      if (!def.scorecards.functions.some(f => f.id === k.function)) errs.push(`kpi ${k.id} function`); }
    return errs;
  }

  return { TOOL_ID, SCHEMA_VERSION, MODULES, COLUMNS, normalize, normAction, businessName, ownerChoices, planSections, suggestions, addAction, addSuggestion, dismissSuggestion,
    updateAction, removeAction, actionOut, columnLabel, stressFacts, stressSummary, scenes, pillars, commitment, validateSubmit, hasAnyAnswer, deriveStatus,
    moduleStatus, moduleProgress, progress, markComplete, computeResults, resultLabel, planDocument, roadmapCsv, profileSection, checkDefinition, newId, plural, listJoin,
    SC_MODULES, scFunctions, scRoles, dataSources, goalSuggestions, addGoal, updateGoal, removeGoal, dismissKey, kpiSuggestions, addKpi, updateKpi, removeKpi, addActual, removeActual,
    currentTarget, suggestedThresholds, kpiStatus, fmt, targetText, confirmMissing, kpiState, confirmKpi, baselineAction, scorecardViews, roleSuggestions, rhythmView,
    addDecision, updateDecision, decisionAction, gapText, scorecardCsv, scorecardDocument, scorecardsProfile,
    statusOfDay, unfinishedDays, playbookScenes, playbookDocument, validatePlaybook };
});
