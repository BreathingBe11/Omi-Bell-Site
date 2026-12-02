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
  const OTHER_OWNERS = ['partner', 'team_member', 'contractor', 'provider', 'future_hire'];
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
    out.owner = owners.includes(r.owner) ? r.owner : '';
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
  const PLURAL = { partner: 'your business partner', team_member: 'team members', contractor: 'contractors', provider: 'external service providers', future_hire: 'future hires' };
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
    const out = { reveals: [], creating: [], requires: [], focus: [], strengths: [] };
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
      out.reveals.push(`Ownership is spread across your business: you directly own ${selfNow.length} of ${now.length} functions, and the rest sit with ${joinList([...new Set(others.map(f => PLURAL[f.current.owner] || 'others'))])}${now.some(f => f.current.owner === 'shared') ? ' or shared owners' : ''}.`);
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

    // ---- What your next stage requires
    if (objLabels.length) out.requires.push(`You’re designing for ${quoted}.`);
    if (designed) {
      const misReduce = has('reduce_dependence') && m.owner_next_pct >= m.owner_now_pct && m.owner_next > 0 && m.owner_next * 2 >= m.total_next;
      const misTeam = has('build_team') && !nextFns.some(f => ['team_member', 'future_hire', 'contractor'].includes(f.next.owner));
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
        out.requires.push(`Your next-stage design moves ownership of ${joinList(names(transfers))} from you to ${joinList([...new Set(transfers.map(f => (f.next.person || ownerLabel(def, 'next', f.next.owner)).replace(/^(Team member|Contractor|Future hire|External service provider)$/, s => `a ${s.toLowerCase()}`)))])}.`);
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
    const add = (id, text, fnId) => { if (focus.length < 3 && !focus.some(f => f.id === id)) focus.push({ id, text, function_id: fnId || null }); };
    if (matched.includes('delegation_without_infrastructure')) add('document_before_transfer', `Before handing over ${transfers[0].name}, document one repeatable process for it, and write down who owns it and what they can decide.`, transfers[0].id);
    if (matched.includes('misaligned_reduce') || matched.includes('misaligned_team')) {
      const cand = selfNow.find(f => !['strategy', 'revenue'].includes(kind(f.id))) || selfNow.find(f => kind(f.id) !== 'strategy') || selfNow[0];
      if (cand) add('first_function_off_plate', `Pick one function to move off your plate first. ${cand.name} could be a good place to start.`, cand.id);
    }
    if (unassignedNow.length) add('assign_owner', `Name an owner for ${unassignedNow[0].name}, even if it’s you for now, so it stops being handled reactively.`, unassignedNow[0].id);
    if (sharedNoPrimary.length) add('name_primary', `Name one primary accountable person for ${sharedNoPrimary[0].name}.`, sharedNoPrimary[0].id);
    if (matched.includes('hiring_dependency')) add('sequence_hires', `Sequence your hires: start with ${hires[0].name}, and decide what will cover it until then.`, hires[0].id);
    if (heavy) add('person_load', `Talk with ${heavy.person} about which of their ${heavy.fns.length} functions matters most right now, and what support would help.`);
    if (matched.includes('growth_without_change')) add('stress_test', 'Imagine demand doubled next quarter. Pick the function that would strain first and decide how it would get support.');
    if (matched.includes('owner_revenue_delivery') && !transfers.some(f => kind(f.id) === 'delivery')) add('delivery_piece', `Choose one part of ${deliverySelf[0].name} that someone else could own, and define what “done well” looks like for it.`, deliverySelf[0].id);
    if (transfers.length && !focus.length) add('first_transfer', `Start with ${transfers[0].name}: agree on what the new owner can decide on their own and when it comes back to you.`, transfers[0].id);
    if (!focus.length) add('clarify_one', 'Choose the function you’re least sure about, and write down who owns it, what they can decide, and when it comes back to you.');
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
  const GROUP_ORDER = ['me', 'partner', 'person', 'team_member', 'contractor', 'provider', 'future_hire', 'shared', 'unassigned'];
  const GROUP_LABEL = { me: 'You', partner: 'Business partner', team_member: 'Team member', contractor: 'Contractor', provider: 'External service provider', future_hire: 'Future hire', shared: 'Shared', unassigned: 'Unassigned' };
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
