/* Omi Toolkit · Business Function Map engine (schema version 1).
   Pure functions shared by the browser player and the server: normalizing
   answers, copying today's map into the next stage, structural metrics,
   completion checks, the rules-based operational analysis, and the Business
   Structure section the Business Architecture Blueprint will read.

   Answers shape:
   { objective: { ids: [up to 2], other },
     functions: [{ id, name, custom, current: Side, next: Side, needs: [ids], note }],
     next_initialized: bool,
     commitment: { function_id, move, so_that, statement, statement_edited } }
   Side = { owner, person, shared_with, primary: '' | 'me' | 'other', primary_name } */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.OmiToolkit = root.OmiToolkit || {};
    root.OmiToolkit.engines = root.OmiToolkit.engines || {};
    root.OmiToolkit.engines['business-function-map'] = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TOOL_ID = 'business-function-map';
  const SCHEMA_VERSION = 1;
  const ID_RE = /^[a-z0-9_-]{1,40}$/;
  const TEAM = ['team_full_time', 'team_part_time'];
  const OTHER_OWNERS = ['partner', ...TEAM, 'contractor', 'provider', 'future_hire'];
  const MAX_OBJECTIVES = 2;
  // "Growing revenue and capacity" and "Reducing dependence on me" → as chosen.
  function objectiveLabels(def, a) {
    return a.objective.ids.map(id => (id === 'other' ? a.objective.other : (def.objectives.find(o => o.id === id) || {}).label)).filter(Boolean);
  }

  const str = (v, max) => (typeof v === 'string' ? v.replace(/\u0000/g, '').trim().slice(0, max) : '');
  const ids = list => list.map(x => x.id);

  function blankSide() { return { owner: '', person: '', shared_with: '', primary: '', primary_name: '' }; }
  function cleanSide(def, raw, side) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const L = def.limits;
    const owners = ids(def.ownership[side]);
    const out = blankSide();
    const owner = r.owner === 'team_member' ? 'team_full_time' : r.owner; // early drafts had one "Team member"
    out.owner = owners.includes(owner) ? owner : '';
    out.person = str(r.person, L.person);
    if (out.owner === 'shared') {
      out.shared_with = str(r.shared_with, L.person);
      out.primary = ['me', 'other'].includes(r.primary) ? r.primary : '';
      out.primary_name = out.primary === 'other' ? str(r.primary_name, L.person) : '';
    }
    return out;
  }

  // Suggested functions with no ownership filled in: members map their own structure.
  function defaultFunctions(def) {
    return def.functions.map(f => ({ id: f.id, name: f.name, custom: false, current: blankSide(), next: blankSide(), needs: [], note: '' }));
  }

  function normalize(def, raw) {
    const a = raw && typeof raw === 'object' ? raw : {};
    const L = def.limits;
    const objIds = ids(def.objectives);
    const o = a.objective && typeof a.objective === 'object' ? a.objective : {};
    // Up to two objectives. (An early draft saved a single `id`; still read.)
    const picked = Array.isArray(o.ids) ? o.ids : (o.id ? [o.id] : []);
    const objective = { ids: [...new Set(picked.filter(x => objIds.includes(x)))].slice(0, MAX_OBJECTIVES), other: '' };
    if (objective.ids.includes('other')) objective.other = str(o.other, L.text);
    const suggested = new Map(def.functions.map(f => [f.id, f]));
    const needIds = ids(def.needs);
    let functions;
    if (!Array.isArray(a.functions)) functions = defaultFunctions(def);
    else {
      const seen = new Set();
      functions = [];
      for (const f of a.functions.slice(0, L.functions)) {
        if (!f || typeof f !== 'object' || typeof f.id !== 'string' || !ID_RE.test(f.id) || seen.has(f.id)) continue;
        const custom = !suggested.has(f.id);
        if (custom && !/^c_/.test(f.id)) continue;
        seen.add(f.id);
        let needs = Array.isArray(f.needs) ? [...new Set(f.needs.filter(n => needIds.includes(n)))] : [];
        if (needs.includes('no_change') && needs.length > 1) needs = needs.filter(n => n !== 'no_change');
        functions.push({
          id: f.id, custom, name: str(f.name, L.name) || (custom ? '' : suggested.get(f.id).name),
          current: cleanSide(def, f.current, 'current'), next: cleanSide(def, f.next, 'next'),
          needs, note: str(f.note, L.note),
        });
      }
    }
    const c = a.commitment && typeof a.commitment === 'object' ? a.commitment : {};
    const commitment = {
      function_id: functions.some(f => f.id === c.function_id) ? c.function_id : '',
      move: str(c.move, L.text), so_that: str(c.so_that, L.text),
      statement: str(c.statement, L.statement), statement_edited: c.statement_edited === true,
    };
    if (!commitment.statement_edited) commitment.statement = statementFor(commitment);
    return { objective, functions, next_initialized: a.next_initialized === true, commitment };
  }

  function statementFor(c) {
    const move = String(c.move || '').trim().replace(/[.\s]+$/, '');
    const so = String(c.so_that || '').trim().replace(/[.\s]+$/, '');
    if (!move) return '';
    const lower = s => (/^[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);
    return `My next move is to ${lower(move).replace(/^to\s+/i, '')}${so ? ` so that ${so.replace(/^so that\s+/i, '')}` : ''}.`;
  }

  // "Design My Next Stage": copy today's owners into the next stage for any
  // function that has no next-stage owner yet. Saved next-stage decisions are kept.
  function initNext(def, answers) {
    const a = normalize(def, answers);
    for (const f of a.functions) {
      if (!f.next.owner && f.current.owner) f.next = Object.assign({}, f.current);
    }
    a.next_initialized = true;
    return a;
  }

  // ------------------------------------------------------------ metrics
  const applicable = (f, side) => f[side].owner !== 'not_applicable';
  // Owned by the business owner: "Me", or shared with the owner named as primary.
  const isSelf = s => s.owner === 'me' || (s.owner === 'shared' && s.primary === 'me');
  const changed = f => f.current.owner !== f.next.owner
    || f.current.person.toLowerCase() !== f.next.person.toLowerCase()
    || f.needs.some(n => n !== 'no_change');
  const pct = (n, d) => (d ? Math.round((n / d) * 100) : 0);
  // The same person typed two ways ("jo", "Jo"): show the capitalized spelling.
  const betterName = (a, b) => (a === a.toLowerCase() && b !== b.toLowerCase() ? b : a);

  function metrics(def, answers) {
    const a = normalize(def, answers);
    const now = a.functions.filter(f => applicable(f, 'current'));
    const next = a.functions.filter(f => f.next.owner && applicable(f, 'next'));
    const selfNow = now.filter(f => isSelf(f.current)).length;
    const selfNext = next.filter(f => isSelf(f.next)).length;
    return {
      total: now.length,
      total_next: next.length,
      owner_now: selfNow, owner_now_pct: pct(selfNow, now.length),
      owner_next: selfNext, owner_next_pct: pct(selfNext, next.length),
      unassigned_now: now.filter(f => f.current.owner === 'unassigned').length,
      unassigned_next: next.filter(f => f.next.owner === 'unassigned').length,
      shared_now: now.filter(f => f.current.owner === 'shared').length,
      shared_next: next.filter(f => f.next.owner === 'shared').length,
      changes: a.next_initialized ? now.filter(changed).length : 0,
      future_hires: next.filter(f => f.next.owner === 'future_hire' || f.needs.includes('future_hire')).length,
      more_support: now.filter(f => f.needs.includes('more_support')).length,
    };
  }

  // ------------------------------------------------------------ completion
  function validateStep(def, answers, step) {
    const a = normalize(def, answers);
    const missing = [];
    if (step === 'objective') {
      if (!a.objective.ids.length) missing.push({ id: 'objective', label: 'Your next-stage objective' });
      else if (a.objective.ids.includes('other') && !a.objective.other) missing.push({ id: 'objective_other', label: 'Describe your objective' });
    } else if (step === 'today') {
      if (!a.functions.length) missing.push({ id: 'functions', label: 'At least one business function' });
      for (const f of a.functions) {
        if (!f.name) missing.push({ id: `${f.id}.name`, fn: f.id, label: 'A name for each function' });
        if (!f.current.owner) missing.push({ id: `${f.id}.current`, fn: f.id, label: `Owner today: ${f.name || 'unnamed function'}` });
      }
      if (a.functions.length && a.functions.every(f => f.current.owner === 'not_applicable')) missing.push({ id: 'functions', label: 'At least one function that applies to your business' });
    } else if (step === 'next') {
      if (!a.next_initialized) missing.push({ id: 'next', label: 'Your next-stage design' });
      for (const f of a.functions) {
        if (applicable(f, 'current') && !f.next.owner) missing.push({ id: `${f.id}.next`, fn: f.id, label: `Next-stage owner: ${f.name}` });
      }
    } else if (step === 'commit') {
      const c = a.commitment;
      if (!c.function_id || !a.functions.some(f => f.id === c.function_id && applicable(f, 'current'))) missing.push({ id: 'commit_function', label: 'The function you’ll address first' });
      if (!c.move) missing.push({ id: 'commit_move', label: 'My next move is to…' });
      if (!c.so_that) missing.push({ id: 'commit_so_that', label: 'So that…' });
    } else throw new Error(`Unknown step: ${step}`);
    return { step, complete: missing.length === 0, missing };
  }
  const STEPS = ['objective', 'today', 'next', 'commit'];
  function validateSubmit(def, answers) {
    const missing = [];
    for (const s of STEPS) missing.push(...validateStep(def, answers, s).missing.map(m => Object.assign({ step: s }, m)));
    return { complete: missing.length === 0, missing };
  }
  function hasAnyAnswer(answers) {
    const a = answers || {};
    return !!((a.objective && (a.objective.id || (Array.isArray(a.objective.ids) && a.objective.ids.length))) || (Array.isArray(a.functions) && a.functions.some(f => f && f.current && f.current.owner)));
  }
  function deriveStatus(answers, submittedAt) {
    if (submittedAt) return 'completed';
    return hasAnyAnswer(answers) ? 'in_progress' : 'not_started';
  }
  // For cards: how many of the five steps are done.
  function progress(def, answers) {
    const a = normalize(def, answers);
    let done = 0;
    for (const s of ['objective', 'today', 'next']) if (validateStep(def, a, s).complete) done++;
    if (validateStep(def, a, 'next').complete) done++; // compare
    if (validateStep(def, a, 'commit').complete) done++;
    return { answered: done, total: 5, label: `${done} of 5 steps done` };
  }

  // ------------------------------------------------------------ analysis
  // Rules-based operational analysis. Observations come from the map itself;
  // consequences are phrased as possibilities; recommendations are small moves.
  // Optional related.audit_gaps: flagged Operations Audit items by their audit IDs.
  const AUDIT_PHRASES = {
    'checklist.written_sops': 'written SOPs aren’t in place yet',
    'checklist.sop_access': 'SOPs aren’t easy to find',
    'checklist.current_role_descriptions': 'role descriptions aren’t written for every role',
    'checklist.role_map': 'there’s no role map yet',
    'checklist.onboarding': 'there’s no set onboarding process',
    'clarity.ownership': 'who makes the call isn’t always clear',
    'checklist.review_cadence': 'there’s no regular review rhythm',
  };
  const PLURAL = { partner: 'your business partner', team_full_time: 'full-time team members', team_part_time: 'part-time team members', contractor: 'contractors', provider: 'external service providers', future_hire: 'future hires' };
  function joinList(items) {
    if (items.length <= 1) return items.join('');
    if (items.length === 2) return `${items[0]} and ${items[1]}`;
    return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
  }
  const verb = (n, one, many) => (n === 1 ? one : many);
  const ownerLabel = (def, side, id) => (def.ownership[side].find(o => o.id === id) || {}).label || '';

  function analysis(def, answers, contextId, related) {
    const a = normalize(def, answers);
    const kind = id => (def.functions.find(f => f.id === id) || {}).kind || 'execution';
    const now = a.functions.filter(f => f.current.owner && applicable(f, 'current'));
    const m = metrics(def, a);
    const has = id => a.objective.ids.includes(id);
    const objLabels = objectiveLabels(def, a);
    const objectiveText = objLabels.join(' and ');
    const quoted = objLabels.map(l => `“${l}”`).join(' and ');
    const names = list => list.map(f => f.name);
    const out = { reveals: [], decisions: [], stage: [], creating: [], requires: [], focus: [], strengths: [], swot: { strengths: [], weaknesses: [], opportunities: [], threats: [] } };
    const SRC = k => (def.readiness && def.readiness.sources[k] ? Object.assign({ id: k }, def.readiness.sources[k]) : null);
    const matched = [];
    const hit = id => matched.push(id);
    if (!now.length) return { sections: out, matched, objective: objectiveText };

    const selfNow = now.filter(f => isSelf(f.current));
    const others = now.filter(f => OTHER_OWNERS.includes(f.current.owner) || (f.current.owner === 'shared' && f.current.primary !== 'me'));
    const solo = !others.length && !now.some(f => f.current.owner === 'shared');
    const revenueSelf = selfNow.filter(f => kind(f.id) === 'revenue');
    const deliverySelf = selfNow.filter(f => kind(f.id) === 'delivery');
    const unassignedNow = now.filter(f => f.current.owner === 'unassigned');
    const sharedNoPrimary = now.filter(f => f.current.owner === 'shared' && !f.current.primary);
    const designed = a.next_initialized;
    const nextFns = a.functions.filter(f => f.next.owner && applicable(f, 'next'));
    const transfers = designed ? now.filter(f => isSelf(f.current) && f.next.owner && !isSelf(f.next) && f.next.owner !== 'not_applicable' && f.next.owner !== 'unassigned') : [];
    const hires = designed ? nextFns.filter(f => f.next.owner === 'future_hire' || f.needs.includes('future_hire')) : [];
    const changes = designed ? now.filter(changed) : [];
    const unassignedNext = designed ? nextFns.filter(f => f.next.owner === 'unassigned') : [];
    const sysNeeds = designed ? now.filter(f => f.needs.includes('automation') || f.needs.includes('systems')) : [];
    const planned = designed ? now.filter(f => f.needs.length && !f.needs.includes('no_change')) : [];
    const leadershipKept = designed && a.functions.some(f => kind(f.id) === 'strategy' && isSelf(f.current) && isSelf(f.next));
    const partnerFns = now.filter(f => f.current.owner === 'partner');
    const auditGaps = (related && Array.isArray(related.audit_gaps) ? related.audit_gaps : []).filter(r => AUDIT_PHRASES[r]);

    // People named on several functions (only when a specific person or role is given).
    const load = new Map();
    for (const f of now) {
      if (isSelf(f.current) || !f.current.person) continue;
      const k = f.current.person.toLowerCase();
      if (!load.has(k)) load.set(k, { person: f.current.person, fns: [] });
      else load.get(k).person = betterName(load.get(k).person, f.current.person);
      load.get(k).fns.push(f.name);
    }
    const heavy = [...load.values()].filter(x => x.fns.length >= 3).sort((x, y) => y.fns.length - x.fns.length)[0];

    // ---- What your structure reveals / what this could be creating
    if (solo) {
      hit('solo');
      out.reveals.push(`You’re accountable for ${selfNow.length === now.length ? 'every one' : `${selfNow.length}`} of your ${now.length} functions yourself. That’s common for an owner-run business and isn’t a problem on its own. It does mean the business moves at the pace of your time and attention.`);
      if (has('grow') || has('build_team') || has('expand')) out.creating.push('As demand grows, each function may grow with it, and all of that lands on you. More revenue can turn into more work for you rather than more freedom.');
    } else if (revenueSelf.length && deliverySelf.length) {
      hit('owner_revenue_delivery');
      out.reveals.push(`Your business currently depends on you for both generating revenue (${joinList(names(revenueSelf))}) and delivering the work (${joinList(names(deliverySelf))}). That structure may have helped you establish the business, and it can create competing demands as the business grows.`);
      out.creating.push('When sales increase, your delivery responsibilities may increase too, leaving less time for business development, planning and leadership. Your ability to grow may become more tied to your personal availability.');
    } else if (selfNow.length > now.length / 2) {
      hit('owner_concentration');
      out.reveals.push(`You directly own ${selfNow.length} of your ${now.length} functions (${m.owner_now_pct}%), including ${joinList(names(selfNow).slice(0, 4))}.`);
      out.creating.push('When several functions route through one person, decisions in each can wait on that person’s time, and priorities can compete with each other.');
    } else {
      hit('distributed');
      out.reveals.push(`Ownership is spread across your business: ${selfNow.length ? `you directly own ${selfNow.length} of ${now.length} functions, and the rest sit with` : `you don’t directly own any of your ${now.length} functions. They sit with`} ${joinList([...new Set(others.map(f => PLURAL[f.current.owner] || 'others'))])}${now.some(f => f.current.owner === 'shared') ? ' or shared owners' : ''}.`);
    }
    if (unassignedNow.length) {
      hit('unassigned');
      out.reveals.push(`${joinList(names(unassignedNow))} ${verb(unassignedNow.length, 'has', 'have')} no identified owner today.`);
      out.creating.push(`Functions without an owner tend to be handled reactively: picked up when something goes wrong, overlooked, or done differently each time.`);
    }
    if (sharedNoPrimary.length) {
      hit('shared_no_primary');
      out.reveals.push(`${joinList(names(sharedNoPrimary))} ${verb(sharedNoPrimary.length, 'is', 'are')} shared without one person named as primarily accountable.`);
      out.creating.push('When ownership is shared without a primary owner, decisions can stall or get made twice, and it can be unclear who follows through.');
    }
    if (heavy) {
      hit('concentrated_person');
      out.reveals.push(`${heavy.person} is accountable for ${heavy.fns.length} functions: ${joinList(heavy.fns)}.`);
      out.creating.push(`If ${heavy.person} is stretched or unavailable, several parts of the business may slow at once, and it may be hard to give each function full attention.`);
    }

    // ---- How decisions flow in this structure, and what the chosen goals ask of it
    const shape = solo ? 'solo' : selfNow.length * 2 > now.length ? 'owner' : 'distributed';
    const DEC = {
      solo: 'Every decision comes back to you. That keeps things fast and consistent while volume is low. As it grows, decisions start waiting in line for your time, and the business can only move as fast as you can decide.',
      owner: 'Most decisions route through you, because you own most functions. When the people around you have to check before they act, work can pause at each decision point. Each important decision works best with one clear decider, and that decider doesn’t have to be you every time.',
      distributed: 'Decisions are spread across several owners. That can make the business faster, as long as each owner knows what they can decide on their own and when to bring it to you, and owners coordinate where their functions meet, like sales handing a new client to delivery.',
    };
    out.decisions.push({ text: DEC[shape], source: shape === 'solo' ? SRC('emyth') : SRC('bain') });
    if (partnerFns.length) out.decisions.push({ text: 'With a business partner, decisions usually follow who owns which function. Where the two of you overlap, agree in advance who makes the final call.', source: SRC('bain') });
    const unnamed = now.filter(f => [...TEAM, 'contractor', 'provider'].includes(f.current.owner) && !f.current.person);
    if (unnamed.length >= 2) out.decisions.push({ text: `${joinList(names(unnamed))} ${verb(unnamed.length, 'is', 'are')} owned by a role with no named person. Naming who it is makes it clear who decides.`, source: null });
    const STAGE = {
      grow: { solo: 'To grow revenue and capacity, the functions that grow with each client, usually sales and delivery, will need more capacity than one person can give. Decide who takes on part of them before the demand arrives.', owner: 'To grow revenue and capacity, look first at the functions that grow with each client. While they sit with you, more revenue mostly means more work for you. Decide which one gets support or a new owner first.', distributed: 'To grow revenue and capacity, check that the owners of your sales and delivery functions have room to take on more, and that the hand-offs between them are written down, so extra volume doesn’t turn into mix-ups.' },
      expand: { solo: 'Preparing for expansion means the business has to run in places you aren’t. Start by writing down how the functions you own get done, so they can be repeated.', owner: 'Preparing for expansion means the business has to run in places you aren’t. The functions you own are the ones to document first, so someone else can run them the same way.', distributed: 'Preparing for expansion means copying how each function runs. Ask each owner to write down how their function works, and agree on a few shared numbers you’ll all review together.' },
      build_team: { solo: 'Building a team works best when the seats are defined before the people. Decide which whole function a new person will own, not just which tasks they’ll help with.', owner: 'Building a team works best when the seats are defined before the people. Choose which of your functions should become someone else’s seat first.', distributed: 'You already have owners in place. Building the team further means deciding which function needs a dedicated owner or a second person next.' },
      reduce_dependence: { solo: 'To rely less on you, move ownership, not just tasks. Pick a function that doesn’t need your judgment every time and give it an owner with clear limits.', owner: 'To rely less on you, move ownership, not just tasks. Start with a function that doesn’t need your judgment every time, and agree on what its new owner can decide alone.', distributed: 'Most functions are already off your plate. The next step is making sure their owners can decide without checking with you, and that you see results through a regular review instead of daily questions.' },
      stabilize: { solo: 'Stability in an owner-run business comes from routines: a regular time to review each function, and written steps for the work you repeat.', owner: 'Stability comes from clear owners and steady routines. Give the functions you hold a regular review time, and write down the steps others will need when they help.', distributed: 'Stability comes from clear owners, clear hand-offs and a regular review where each owner reports on their function.' },
      other: { solo: 'Look at which functions your goal will put the most pressure on, and whether you can carry that alone.', owner: 'Look at which functions your goal will put the most pressure on. If they sit with you, plan their support first.', distributed: 'Look at which functions your goal will put the most pressure on, and check that each owner has the room and authority to respond.' },
    };
    const STAGE_SRC = { build_team: 'eos', reduce_dependence: 'emyth', stabilize: 'gallup', expand: 'eos' };
    for (const id of a.objective.ids) {
      const label = objLabels[a.objective.ids.indexOf(id)];
      out.stage.push({ title: `For “${label}”`, text: STAGE[id][shape], source: SRC(STAGE_SRC[id]) });
    }

    // ---- What your next stage requires
    if (objLabels.length) out.requires.push(`You’re designing for ${quoted}.`);
    if (designed) {
      const misReduce = has('reduce_dependence') && m.owner_next_pct >= m.owner_now_pct && m.owner_next > 0 && m.owner_next * 2 >= m.total_next;
      const misTeam = has('build_team') && !nextFns.some(f => [...TEAM, 'future_hire', 'contractor'].includes(f.next.owner));
      if (misReduce) {
        hit('misaligned_reduce');
        out.requires.push(`You want to reduce dependence on you, but your next-stage map still has you owning ${m.owner_next} of ${m.total_next} functions (${m.owner_next_pct}%). Moving even one function off your plate would start to close that gap.`);
      }
      if (misTeam) {
        hit('misaligned_team');
        out.requires.push('You want to build your team, but your next-stage map doesn’t yet give any function to a team member, contractor or future hire.');
      }
      if (transfers.length) {
        hit('transfers');
        out.requires.push(`Your next-stage design moves ownership of ${joinList(names(transfers))} from you to ${joinList([...new Set(transfers.map(f => (f.next.person || ownerLabel(def, 'next', f.next.owner)).replace(/^(Full-time team member|Part-time team member|Contractor|Future hire|External service provider)$/, s => `a ${s.toLowerCase()}`)))])}.`);
        if (auditGaps.length) {
          hit('delegation_without_infrastructure');
          out.requires.push(`Your Operations Audit also shows that ${joinList(auditGaps.map(r => AUDIT_PHRASES[r]))}. Before transferring full ownership, you may need clear standards, responsibilities and a repeatable process for what you’re handing over, so the new owner isn’t left guessing.`);
        }
      }
      if (hires.length >= 2 || (hires.length && hires.length * 2 >= Math.max(1, changes.length))) {
        hit('hiring_dependency');
        out.requires.push(`Your next stage relies on future hires for ${joinList(names(hires))}. Changes like this tend to work best in sequence: start with the one that frees the most of your time, and consider contractors, automation, delegation or existing capacity in the meantime.`);
      }
      if ((has('grow') || has('expand')) && !changes.length) {
        hit('growth_without_change');
        out.requires.push(`You’re aiming to ${has('grow') ? 'grow revenue and capacity' : 'expand'}, and your design keeps today’s structure as it is. That may be right. It’s worth testing whether the current structure can absorb more demand: which function would feel it first?`);
      }
      if (unassignedNext.length) {
        hit('unassigned_next');
        out.requires.push(`${joinList(names(unassignedNext))} still ${verb(unassignedNext.length, 'has', 'have')} no owner in your next-stage design.`);
      }
      if (sysNeeds.length) {
        hit('systems_capacity');
        out.requires.push(`You’ve flagged better systems or automation for ${joinList(names(sysNeeds))}. Those can add capacity without adding people.`);
      }
    }

    // ---- Recommended focus: one to three small, practical moves
    const focus = [];
    // Each focus item carries a ready-made "My next move is to…" for the Next Move step.
    const add = (id, text, fnId, move) => { if (focus.length < 3 && !focus.some(f => f.id === id)) focus.push({ id, text, function_id: fnId || null, move: move || '' }); };
    const lc = s2 => s2.charAt(0).toLowerCase() + s2.slice(1);
    if (matched.includes('delegation_without_infrastructure')) add('document_before_transfer', `Before handing over ${transfers[0].name}, document one repeatable process for it, and write down who owns it and what they can decide.`, transfers[0].id, `document how ${lc(transfers[0].name)} gets done and who decides what`);
    if (matched.includes('misaligned_reduce') || matched.includes('misaligned_team')) {
      const cand = selfNow.find(f => !['strategy', 'revenue'].includes(kind(f.id))) || selfNow.find(f => kind(f.id) !== 'strategy') || selfNow[0];
      if (cand) add('first_function_off_plate', `Pick one function to move off your plate first. ${cand.name} could be a good place to start.`, cand.id, `choose who will own ${lc(cand.name)} and what they can decide`);
    }
    if (unassignedNow.length) add('assign_owner', `Name an owner for ${unassignedNow[0].name}, even if it’s you for now, so it stops being handled reactively.`, unassignedNow[0].id, `name an owner for ${lc(unassignedNow[0].name)}`);
    if (sharedNoPrimary.length) add('name_primary', `Name one primary accountable person for ${sharedNoPrimary[0].name}.`, sharedNoPrimary[0].id, `name one person who makes the final call on ${lc(sharedNoPrimary[0].name)}`);
    if (matched.includes('hiring_dependency')) add('sequence_hires', `Sequence your hires: start with ${hires[0].name}, and decide what will cover it until then.`, hires[0].id, `plan the first hire for ${lc(hires[0].name)} and what covers it until then`);
    if (heavy) add('person_load', `Talk with ${heavy.person} about which of their ${heavy.fns.length} functions matters most right now, and what support would help.`, null, `talk with ${heavy.person} about which of their functions matters most and what support would help`);
    if (matched.includes('growth_without_change')) add('stress_test', 'Imagine demand doubled next quarter. Pick the function that would strain first and decide how it would get support.', null, 'decide how the function that would strain first gets support if demand doubles');
    if (matched.includes('owner_revenue_delivery') && !transfers.some(f => kind(f.id) === 'delivery')) add('delivery_piece', `Choose one part of ${deliverySelf[0].name} that someone else could own, and define what “done well” looks like for it.`, deliverySelf[0].id, `hand one part of ${lc(deliverySelf[0].name)} to someone else, with a clear picture of “done well”`);
    if (transfers.length && !focus.length) add('first_transfer', `Start with ${transfers[0].name}: agree on what the new owner can decide on their own and when it comes back to you.`, transfers[0].id, `agree with the new owner of ${lc(transfers[0].name)} what they can decide on their own`);
    out.focus = focus;

    // ---- Strengths
    if (objLabels.length) out.strengths.push(`You’ve named a clear focus for your next stage: ${quoted}.`);
    if (!unassignedNow.length && !sharedNoPrimary.length) out.strengths.push('Every function has a named owner today.');
    if (partnerFns.length) out.strengths.push(`You and your business partner have divided ownership of specific functions (${partnerFns.length} ${verb(partnerFns.length, 'sits', 'sit')} with your partner).`);
    if (leadershipKept && transfers.length) {
      hit('strategic_transition');
      out.strengths.push(`You’re keeping leadership and strategy while moving ${joinList(names(transfers))} to others. That’s a move toward a more sustainable leadership structure.`);
    } else if (transfers.length) out.strengths.push('You’ve identified which responsibilities could move off your plate.');
    if (planned.length >= 2) out.strengths.push(`You’ve thought through what ${planned.length} of your changes will need.`);
    const concentrated = matched.some(x => ['solo', 'owner_revenue_delivery', 'owner_concentration'].includes(x));
    if (designed && !unassignedNow.length && !sharedNoPrimary.length && changes.length <= 2 && !concentrated && !heavy) {
      hit('stable_clear');
      out.strengths.push('Your current structure already has clear owners and needs few changes for your next stage.');
    }

    // ---- SWOT of the team structure: functions mapped to who covers them today.
    // Strengths, weaknesses and threats come from today's map; opportunities also use the chosen goals.
    const W = out.swot;
    const push = (q, text, fnIds, extra) => { if (W[q].length < 4) W[q].push(Object.assign({ text, function_ids: fnIds || [] }, extra || {})); };
    const byKind = k => now.filter(f => kind(f.id) === k);
    const ownedByOthers = now.filter(f => !isSelf(f.current) && !['unassigned', 'shared'].includes(f.current.owner));
    const specialistIds = ['finance', 'legal', 'technology'];
    const specialistsOut = now.filter(f => specialistIds.includes(f.id) && ['provider', 'contractor'].includes(f.current.owner));
    const specialistsSelf = selfNow.filter(f => specialistIds.includes(f.id));
    const teamOwned = now.filter(f => TEAM.includes(f.current.owner));
    const partTimeCore = now.filter(f => f.current.owner === 'team_part_time' && ['revenue', 'delivery', 'core'].includes(kind(f.id)));
    const execSelf = selfNow.filter(f => ['execution', 'delivery'].includes(kind(f.id)));
    const owners = new Set(now.map(f => isSelf(f.current) ? 'me' : f.current.person ? `p:${f.current.person.toLowerCase()}` : f.current.owner));
    const coreOutside = now.filter(f => ['revenue', 'delivery'].includes(kind(f.id)) && ['contractor', 'provider'].includes(f.current.owner));
    const essentialUnassigned = unassignedNow.filter(f => ['core', 'revenue', 'delivery', 'strategy'].includes(kind(f.id)));
    const revenue = byKind('revenue');
    // Strengths
    if (!unassignedNow.length && !sharedNoPrimary.length) push('strengths', 'Every function has a named owner, so nothing waits for someone to notice it.');
    if (solo) push('strengths', 'With one owner for everything, decisions are fast and consistent right now.');
    if (ownedByOthers.length) push('strengths', `${ownedByOthers.length === now.length ? `All ${now.length}` : `${ownedByOthers.length} of your ${now.length}`} functions are owned by someone other than you${ownedByOthers.length <= 3 ? ` (${joinList(names(ownedByOthers))})` : ''}, so they can keep moving without you.`, ownedByOthers.map(f => f.id));
    if (revenue.length && revenue.every(f => !isSelf(f.current) && f.current.owner !== 'unassigned')) push('strengths', `${joinList(names(revenue))} ${verb(revenue.length, 'doesn’t', 'don’t')} depend on your time.`, revenue.map(f => f.id));
    if (specialistsOut.length) push('strengths', `You use outside specialists for ${joinList(names(specialistsOut))}, which brings expertise without a full-time hire.`, specialistsOut.map(f => f.id));
    if (partnerFns.length) push('strengths', 'Ownership is divided between you and your business partner, so the load is shared at the top.', partnerFns.map(f => f.id));
    if (!solo && !heavy && selfNow.length * 2 <= now.length) push('strengths', 'No one person is carrying most of the functions.');
    if (!W.strengths.length) push('strengths', 'You’ve mapped every function and who owns it, which is the starting point for every structural decision.');
    // Weaknesses
    if (unassignedNow.length) push('weaknesses', `${joinList(names(unassignedNow))} ${verb(unassignedNow.length, 'has', 'have')} no owner.`, unassignedNow.map(f => f.id));
    if (sharedNoPrimary.length) push('weaknesses', `${joinList(names(sharedNoPrimary))} ${verb(sharedNoPrimary.length, 'is', 'are')} shared with no one making the final call.`, sharedNoPrimary.map(f => f.id));
    if (revenueSelf.length && deliverySelf.length) push('weaknesses', 'You own both bringing in the work and delivering it, so those two compete for the same hours.', revenueSelf.concat(deliverySelf).map(f => f.id));
    else if (selfNow.length * 2 > now.length && !solo) push('weaknesses', `You own ${selfNow.length} of ${now.length} functions, so your time sets the limit on how much each one can do.`, selfNow.map(f => f.id));
    if (solo && now.length > 1) push('weaknesses', 'Every function shares the same person’s hours, so there’s little room for any one of them to grow.');
    if (heavy) push('weaknesses', `${heavy.person} owns ${heavy.fns.length} functions, which can stretch their attention.`);
    if (partTimeCore.length) push('weaknesses', `${joinList(names(partTimeCore))} ${verb(partTimeCore.length, 'is', 'are')} owned by a part-time team member, so ${verb(partTimeCore.length, 'it gets', 'they get')} limited hours each week.`, partTimeCore.map(f => f.id));
    if (unnamed.length) push('weaknesses', `${joinList(names(unnamed))} ${verb(unnamed.length, 'has', 'have')} an owner type but no named person, which can blur who decides.`, unnamed.map(f => f.id));
    if (!W.weaknesses.length) push('weaknesses', 'No structural weak spots stood out. Check the map against how a busy week actually goes.');
    // Opportunities
    if (unassignedNow.length) push('opportunities', `Assigning ${unassignedNow[0].name} is a quick win that needs no new hire.`, [unassignedNow[0].id], { move: `name an owner for ${lc(unassignedNow[0].name)}`, function_id: unassignedNow[0].id });
    if ((has('grow') || has('expand')) && partTimeCore.length) push('opportunities', `As you grow, ${partTimeCore[0].name} could move to full-time ownership or get added support.`, [partTimeCore[0].id], { move: `decide whether ${lc(partTimeCore[0].name)} needs full-time ownership`, function_id: partTimeCore[0].id });
    if (specialistsSelf.length) push('opportunities', `${specialistsSelf[0].name} could go to an outside provider or contractor, adding expertise without adding staff.`, [specialistsSelf[0].id], { move: `find an outside provider for ${lc(specialistsSelf[0].name)}`, function_id: specialistsSelf[0].id });
    if (teamOwned.length && execSelf.length) push('opportunities', `Your team already owns ${joinList(names(teamOwned.slice(0, 2)))}${teamOwned.length > 2 ? ' and more' : ''}. If they have room, ${execSelf[0].name} could be next.`, [execSelf[0].id], { move: `see whether a team member could own ${lc(execSelf[0].name)}`, function_id: execSelf[0].id });
    if (owners.size > 1 && !now.some(f => f.current.owner === 'shared')) {
      const critical = now.find(f => ['delivery', 'revenue'].includes(kind(f.id)) && !isSelf(f.current)) || now.find(f => ['delivery', 'revenue'].includes(kind(f.id)));
      if (critical) push('opportunities', `No one shares or backs up any function. Training a second person on ${critical.name} would add cover if its owner is out.`, [critical.id], { move: `train a backup for ${lc(critical.name)}`, function_id: critical.id });
    }
    if (has('build_team') && solo) { const first = execSelf[0] || selfNow.find(f => kind(f.id) !== 'strategy'); if (first) push('opportunities', `Your first hire can own a whole function, not just tasks. ${first.name} is a natural first seat.`, [first.id], { move: `define ${lc(first.name)} as the first seat to hire for`, function_id: first.id }); }
    if ((has('grow') || has('expand')) && (revenueSelf[0] || deliverySelf[0])) { const f = deliverySelf[0] || revenueSelf[0]; push('opportunities', `Adding capacity to ${f.name}, through another person, a contractor or better systems, directly supports your growth goal.`, [f.id], { move: `decide how ${lc(f.name)} gets more capacity`, function_id: f.id }); }
    if (has('reduce_dependence') && execSelf.length) push('opportunities', `${execSelf[execSelf.length - 1].name} may not need your judgment every time, which makes it a good one to move first.`, [execSelf[execSelf.length - 1].id], { move: `move ${lc(execSelf[execSelf.length - 1].name)} to a new owner with clear limits`, function_id: execSelf[execSelf.length - 1].id });
    if (!W.opportunities.length) push('opportunities', 'Your structure is in good shape for your goals. The opportunity is to write down how each owner runs their function, so it holds as you grow.', [], { move: 'ask each function owner to write down how their function runs' });
    // Threats
    if (revenueSelf.length && deliverySelf.length) push('threats', 'If you’re out for a few weeks, both bringing in work and delivering it could slow at the same time.', revenueSelf.concat(deliverySelf).map(f => f.id));
    else if (selfNow.length * 2 > now.length) push('threats', `Your availability is the single point of failure for ${selfNow.length} functions.`, selfNow.map(f => f.id));
    if (heavy) push('threats', `If ${heavy.person} leaves or is out, ${heavy.fns.length} functions lose their owner at once.`);
    if (coreOutside.length) push('threats', `${joinList(names(coreOutside))} ${verb(coreOutside.length, 'depends', 'depend')} on someone outside the business. If that relationship changes, ${verb(coreOutside.length, 'it would', 'they would')} need a new owner quickly.`, coreOutside.map(f => f.id));
    if (essentialUnassigned.length) push('threats', `With no one owning ${joinList(names(essentialUnassigned))}, problems there can surface late.`, essentialUnassigned.map(f => f.id));
    if ((has('grow') || has('expand')) && (selfNow.length * 2 > now.length || heavy)) push('threats', 'Growth will add the most pressure to functions that already sit with one person.');
    if (!W.threats.length) push('threats', 'No major structural risks stood out. The common one for any business is someone being out unexpectedly, so know who would cover each function.');

    // Recommended focus, informed by the SWOT: fill up to three from its opportunities.
    for (const o of W.opportunities) if (o.move) add(`swot_${o.function_id || 'general'}`, o.text, o.function_id, o.move);
    if (!focus.length) add('clarify_one', 'Choose the function you’re least sure about, and write down who owns it, what they can decide, and when it comes back to you.', null, 'write down who owns my least clear function and what they can decide');
    out.focus = focus;
    return { sections: out, matched, objective: objectiveText };
  }

  // ------------------------------------------------------------ readiness
  // Shown at the top of Design Next: what the chosen objectives (up to two) mean
  // for the map made so far, with the source of each idea, plus specific
  // "consider this" suggestions per function. Rules only; nothing invented.
  function readiness(def, answers, related) {
    const R = def.readiness;
    const a = normalize(def, answers);
    const kind = id => (def.functions.find(f => f.id === id) || {}).kind || 'execution';
    const now = a.functions.filter(f => f.current.owner && applicable(f, 'current'));
    const has = id => a.objective.ids.includes(id);
    const points = [];
    const used = new Set();
    const src = k => { if (!k) return null; used.add(k); return Object.assign({ id: k }, R.sources[k]); };
    const pairKey = a.objective.ids.filter(x => x !== 'other').slice().sort().join('+');
    if (R.pairs[pairKey]) points.push({ id: 'objectives', title: 'What your goals ask of your structure', text: R.pairs[pairKey], source: src(a.objective.ids.map(x => R.objective_sources[x]).find(Boolean)) });
    else for (const id of a.objective.ids) points.push({ id: `objective_${id}`, title: `For “${objectiveLabels(def, { objective: { ids: [id], other: a.objective.other } })[0]}”`, text: R.objective_guidance[id], source: src(R.objective_sources[id]) });
    if (!now.length) return { heading: R.heading, intro: R.intro, points, considerations: [], sources: [...used].map(k => Object.assign({ id: k }, R.sources[k])) };

    const selfNow = now.filter(f => isSelf(f.current));
    const unassigned = now.filter(f => f.current.owner === 'unassigned');
    const sharedNoPrimary = now.filter(f => f.current.owner === 'shared' && !f.current.primary);
    const load = new Map();
    for (const f of now) {
      if (isSelf(f.current) || !f.current.person) continue;
      const k = f.current.person.toLowerCase();
      if (!load.has(k)) load.set(k, { person: f.current.person, fns: [] });
      else load.get(k).person = betterName(load.get(k).person, f.current.person);
      load.get(k).fns.push(f);
    }
    const heavy = [...load.values()].filter(x => x.fns.length >= 3).sort((x, y) => y.fns.length - x.fns.length)[0];
    const auditGaps = related && Array.isArray(related.audit_gaps) ? related.audit_gaps : [];
    const names = list => joinList(list.map(f => f.name));

    if (selfNow.length === now.length) {
      points.push({ id: 'solo', title: 'You’re running every function', text: `That’s normal at this stage. As you design what’s next, ask which function you’d hand off first if you could, and what someone would need to own it without checking with you.`, source: src('emyth') });
    } else if (selfNow.length * 2 >= now.length && selfNow.length >= 3) {
      points.push({ id: 'owner_load', title: 'You’re carrying most of the business', text: `You’re accountable for ${selfNow.length} of your ${now.length} functions, including ${names(selfNow.slice(0, 4))}.${has('reduce_dependence') || has('grow') || has('expand') ? ' For the goals you chose, these are the functions to look at first.' : ''}`, source: src('emyth') });
    }
    if (heavy) points.push({ id: 'person_load', title: `${heavy.person} is carrying a lot`, text: `${heavy.person} is accountable for ${heavy.fns.length} functions: ${names(heavy.fns)}. If your next stage adds volume to any of them, they may need support, or one of them may need a new owner.`, source: null });
    if (unassigned.length) points.push({ id: 'unassigned', title: `${unassigned.length === 1 ? 'One function has' : `${unassigned.length} functions have`} no owner`, text: `${names(unassigned)} ${unassigned.length === 1 ? 'has' : 'have'} no one accountable today. Every function your business needs should have one owner, even if that’s you for now.`, source: src('eos') });
    if (sharedNoPrimary.length) points.push({ id: 'shared', title: 'Shared without a decider', text: `${names(sharedNoPrimary)} ${sharedNoPrimary.length === 1 ? 'is' : 'are'} shared with no one named as primary. Sharing the work is fine; the decisions still need one clear owner.`, source: src('bain') });
    const expGaps = auditGaps.filter(r => ['checklist.role_map', 'checklist.current_role_descriptions', 'clarity.ownership'].includes(r));
    if (expGaps.length) points.push({ id: 'expectations', title: 'Expectations may not be written down yet', text: `Your Day 1 audit shows that ${joinList(expGaps.map(r => AUDIT_PHRASES[r]))}. Whoever takes on a function will need to know what owning it means.`, source: src('gallup') });

    // "Consider this for your next stage": one line per function, with suggested What's needed.
    const cons = [];
    const add = (f, text, needs) => { if (cons.length < 5 && !cons.some(c => c.function_id === f.id)) cons.push({ function_id: f.id, name: f.name, text, needs }); };
    for (const f of unassigned) add(f, 'Name an owner, even if it’s you for now.', ['assign']);
    for (const f of sharedNoPrimary) add(f, 'Name one person who makes the final call.', ['clearer_ownership']);
    const stepping = has('reduce_dependence') || has('build_team') || has('grow') || has('expand');
    if (stepping) {
      const sopGap = auditGaps.includes('checklist.written_sops') || auditGaps.includes('checklist.sop_access');
      const order = ['delivery', 'execution', 'core'];
      for (const k of order) for (const f of selfNow.filter(x => kind(x.id) === k)) {
        add(f, k === 'delivery' ? 'Could someone else own this as you grow? Start with the parts that don’t need your judgment.' : 'Could this move to a team member, contractor or provider?', sopGap ? ['delegate', 'systems'] : ['delegate']);
      }
    }
    if (has('grow') || has('expand')) for (const f of selfNow.filter(x => kind(x.id) === 'revenue')) add(f, 'This grows with demand. What support or capacity would it need?', ['more_support']);
    if (heavy) for (const f of heavy.fns) add(f, `${heavy.person} also holds ${heavy.fns.length - 1} other function${heavy.fns.length - 1 === 1 ? '' : 's'}. Would this one need more support?`, ['more_support']);
    return { heading: R.heading, intro: R.intro, points, considerations: cons, sources: [...used].map(k => Object.assign({ id: k }, R.sources[k])) };
  }

  // ------------------------------------------------------------ visual map
  // Groups functions by who owns them on one side ('current' or 'next') for the
  // visual map and its image. A named person gets their own card.
  const GROUP_ORDER = ['me', 'partner', 'person', 'team_full_time', 'team_part_time', 'contractor', 'provider', 'future_hire', 'shared', 'unassigned'];
  const GROUP_LABEL = { me: 'You', partner: 'Business partner', team_full_time: 'Full-time team member', team_part_time: 'Part-time team member', contractor: 'Contractor', provider: 'External service provider', future_hire: 'Future hire', shared: 'Shared', unassigned: 'Unassigned' };
  function mapGroups(def, answers, side) {
    const a = normalize(def, answers);
    const kind = id => (def.functions.find(f => f.id === id) || {}).kind || 'execution';
    const groups = new Map();
    for (const f of a.functions) {
      const s = f[side];
      if (!s.owner || s.owner === 'not_applicable') continue;
      let key, label, sub = '';
      if (s.owner === 'me' || (s.owner === 'shared' && s.primary === 'me')) { key = 'me'; label = 'You'; }
      else if (s.owner !== 'shared' && s.owner !== 'unassigned' && s.person) { key = `person:${s.person.toLowerCase()}`; label = s.person; sub = GROUP_LABEL[s.owner]; }
      else { key = s.owner; label = GROUP_LABEL[s.owner]; }
      if (!groups.has(key)) groups.set(key, { key, type: key.startsWith('person:') ? 'person' : key, label, sub, functions: [] });
      else if (key.startsWith('person:')) groups.get(key).label = betterName(groups.get(key).label, label);
      const other = f[side === 'current' ? 'next' : 'current'];
      groups.get(key).functions.push({ id: f.id, name: f.name, kind: kind(f.id),
        shared: s.owner === 'shared' ? (s.shared_with || 'shared') : '',
        moved: side === 'next' && !!other.owner && (other.owner !== s.owner || other.person.toLowerCase() !== s.person.toLowerCase()),
        next_move: a.commitment.function_id === f.id });
    }
    return [...groups.values()].sort((x, y) => GROUP_ORDER.indexOf(x.type) - GROUP_ORDER.indexOf(y.type) || x.label.localeCompare(y.label));
  }

  function computeResults(def, answers, contextId, related) {
    const a = normalize(def, answers);
    const an = analysis(def, a, contextId, related);
    const fn = a.functions.find(f => f.id === a.commitment.function_id);
    return {
      tool_id: def.id, tool_version: def.version, schema_version: def.schema_version,
      metrics: metrics(def, a),
      analysis: an.sections, matched: an.matched, analysis_version: 1,
      used_audit: !!(related && Array.isArray(related.audit_gaps)),
      priority_function: fn ? { id: fn.id, name: fn.name } : null,
      commitment: a.commitment.statement,
      headline: fn ? `Next move: ${fn.name}` : null,
    };
  }
  function resultLabel(results) { return results && results.headline ? results.headline : null; }

  // The Business Structure section of the Business Architecture Blueprint, and
  // the shared function list later tools (role descriptions, SOPs, scorecards) can reference.
  function blueprintSection(def, answers, results) {
    const a = normalize(def, answers);
    const side = (f, s) => ({ owner: f[s].owner, owner_label: ownerLabel(def, s, f[s].owner), person: f[s].person || null,
      shared_with: f[s].shared_with || null, primary: f[s].primary || null, primary_name: f[s].primary_name || null });
    const labels = objectiveLabels(def, a);
    return {
      tool_id: def.id, tool_version: def.version,
      objectives: a.objective.ids.map((id, i) => ({ id, label: labels[i] })),
      objective: a.objective.ids.length ? { id: a.objective.ids[0], label: labels[0] } : null,
      functions: a.functions.map(f => ({ id: f.id, name: f.name, custom: f.custom, current: side(f, 'current'), next: side(f, 'next'), needs: f.needs, note: f.note || null })),
      metrics: metrics(def, a),
      analysis: results ? results.analysis : null,
      recommendations: results && results.analysis ? results.analysis.focus : [],
      commitment: a.commitment.statement ? { function_id: a.commitment.function_id, statement: a.commitment.statement } : null,
    };
  }

  function checkDefinition(def) {
    const p = [];
    if (def.id !== TOOL_ID) p.push('id');
    if (def.schema_version !== SCHEMA_VERSION) p.push('schema_version');
    for (const f of def.functions) if (!ID_RE.test(f.id) || /^c_/.test(f.id)) p.push(`function id ${f.id}`);
    if (new Set(def.functions.map(f => f.id)).size !== def.functions.length) p.push('duplicate function ids');
    return p;
  }

  return { TOOL_ID, SCHEMA_VERSION, normalize, initNext, statementFor, metrics, validateStep, validateSubmit, hasAnyAnswer,
    deriveStatus, progress, analysis, readiness, mapGroups, computeResults, resultLabel, blueprintSection, checkDefinition, isSelf };
});
