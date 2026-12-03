/* Omi Toolkit · Tech Model Canvas engine (schema version 1).
   Pure functions, browser + server. Stack (categories, technologies, one record per technology) → Understand
   (purpose per category, functions, cost, owner, access, utilization, criticality, friction) → Connect (generated
   handoff questions + member-added connections) → Ecosystem (layout, current and future state) → Intelligence
   (rule-based, cross-tool findings with evidence) → Improvement Plan (recommendations, horizons, one action).
   Rules decide every finding. The optional AI overview only rewords them and is checked against the answers.
   Nothing here connects to a member's accounts, and no capability is claimed as confirmed. */
(function (root, factory) {
  const E = factory();
  if (typeof module === 'object' && module.exports) module.exports = E;
  else { root.OmiToolkit = root.OmiToolkit || {}; root.OmiToolkit.engines = root.OmiToolkit.engines || {}; root.OmiToolkit.engines[E.TOOL_ID] = E; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TOOL_ID = 'tech-model-canvas';
  const SCHEMA_VERSION = 1;
  const STEPS = ['intro', 'stack', 'understand', 'connect', 'ecosystem', 'intel', 'plan', 'done'];
  const ID = /^[a-z0-9_]{1,40}$/;
  const ISO = /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/;
  const DATE = /^\d{4}-\d{2}-\d{2}$/;
  const arr = x => (Array.isArray(x) ? x : []);
  const obj = x => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
  const str = (x, n) => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, n || 300) : '');
  const uniq = xs => [...new Set(xs)];
  const plural = (n, w, p) => `${n} ${n === 1 ? w : p || `${w}s`}`;
  const money = n => `$${(Math.round(n * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
  const listJoin = xs => (xs.length < 3 ? xs.join(' and ') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
  function hash(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(36); }
  function newId(p) { return `${p}_${Math.random().toString(36).slice(2, 10).padEnd(6, '0')}`; }

  // ------------------------------------------------------------ catalog
  // One record per platform id, even when a platform is listed in several categories (Notion).
  function catalog(def) {
    const m = new Map();
    for (const c of def.categories) for (const p of c.platforms) {
      const e = m.get(p.id) || { id: p.id, name: p.name, tags: [], uses: [], cats: [] };
      e.tags = uniq([...e.tags, ...p.tags]); e.uses = uniq([...e.uses, ...p.uses]); e.cats.push(c.id); m.set(p.id, e);
    }
    return m;
  }
  // Normalized names for duplicate detection: case, accents, "&", punctuation, common suffixes.
  function norm(name) {
    return String(name || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, 'and')
      .replace(/\.(com|io|ai|co|app)\b/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
      .replace(/\b(inc|llc|ltd|app|software|online|platform|the)\b/g, '').replace(/\s+/g, '');
  }
  function lev(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 3;
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }
  // What a typed name matches: an exact technology already in the stack, a catalog platform, or similar names to confirm.
  function matchName(def, answers, name) {
    const a = normalize(def, answers);
    const n = norm(name);
    if (!n) return { kind: 'empty' };
    const exact = a.techs.find(t => t.norm === n);
    if (exact) return { kind: 'existing', tech: exact };
    for (const p of catalog(def).values()) if (norm(p.name) === n) return { kind: 'catalog', platform: p };
    const similar = a.techs.filter(t => {
      const m = t.norm; if (m.length < 4 || n.length < 4) return false;
      return m.includes(n) || n.includes(m) || (Math.min(m.length, n.length) >= 5 && lev(m, n) <= 2);
    });
    if (similar.length) return { kind: 'similar', techs: similar };
    return { kind: 'new' };
  }

  // ------------------------------------------------------------ answers
  const pick = (v, ids) => (ids.includes(v) ? v : null);
  function categories(def, answers) {
    const a = obj(answers);
    return [...def.categories.map(c => ({ id: c.id, name: c.name, custom: false, icon: c.icon, tags: c.tags, uses: c.uses })),
      ...arr(a.custom_cats).map(c => ({ id: c.id, name: c.name, custom: true, icon: 'custom', tags: [`cat_${c.id}`], uses: [] }))];
  }
  function normalize(def, answers) {
    const a = obj(answers);
    const L = def.limits;
    const Q = def.questions;
    const cat = catalog(def);
    const customCats = [];
    for (const c of arr(a.custom_cats)) {
      const id = String(obj(c).id || ''); const name = str(obj(c).name, L.name);
      if (/^k_[a-z0-9]{4,12}$/.test(id) && name && !customCats.some(x => x.id === id) && customCats.length < L.categories) customCats.push({ id, name });
    }
    const catIds = [...def.categories.map(c => c.id), ...customCats.map(c => c.id)];
    const techs = [];
    for (const t0 of arr(a.techs)) {
      const t = obj(t0);
      const id = String(t.id || '');
      const plat = cat.get(String(t.catalog || ''));
      if (!/^(t_[a-z0-9]{4,12}|p_[a-z0-9_]{1,40})$/.test(id) || techs.some(x => x.id === id) || techs.length >= L.techs) continue;
      const name = plat ? plat.name : str(t.name, L.name);
      if (!name) continue;
      const cats = uniq(arr(t.cats).map(String).filter(c => catIds.includes(c)));
      const uses = {};
      for (const c of cats) { const u = uniq(arr(obj(t.uses)[c]).map(x => str(x, 80)).filter(Boolean)).slice(0, L.purposes); if (u.length) uses[c] = u; }
      const own = obj(t.owner); const acc = obj(t.access); const cost = obj(t.cost);
      const extra = arr(cost.extra).map(x => ({ label: str(obj(x).label, 60), amount: amt(obj(x).amount), freq: pick(obj(x).freq, ['monthly', 'annual', 'one_time', 'usage']) || 'monthly' })).filter(x => x.label || x.amount !== null).slice(0, 6);
      techs.push({ id, name, norm: norm(name), catalog: plat ? plat.id : null, custom: !plat, cats, uses,
        functions: uniq(arr(t.functions).map(String).filter(x => ID.test(x))).slice(0, 20),
        owner: { kind: pick(own.kind, Q.owner.kinds.map(k => k.id)), role_id: ID.test(String(own.role_id || '')) ? String(own.role_id) : null, name: str(own.name, 60) || null },
        access: { roles: uniq(arr(acc.roles).map(x => str(x, 60)).filter(Boolean)).slice(0, 12), sole: pick(acc.sole, Q.access.sole.levels.map(l => l.id)) },
        util: pick(t.util, Q.util.levels.map(l => l.id)), crit: pick(t.crit, Q.crit.levels.map(l => l.id)),
        friction: uniq(arr(t.friction).filter(f => Q.friction.options.some(o => o.id === f))), friction_other: str(t.friction_other, 200) || null,
        cost: { mode: pick(cost.mode, Q.cost.modes.map(m => m.id)), amount: amt(cost.amount), bundled_with: typeof cost.bundled_with === 'string' ? cost.bundled_with : null, extra },
        retired: t.retired === true, updated_at: ISO.test(t.updated_at) ? t.updated_at : null });
    }
    // Every technology keeps at least one category; a bundled cost must point at a real, different technology.
    for (const t of techs) { if (t.cost.mode === 'bundled' && !techs.some(x => x.id === t.cost.bundled_with && x.id !== t.id)) t.cost.bundled_with = null; }
    const valid = techs.filter(t => t.cats.length);
    const tid = new Set(valid.map(t => t.id));
    const cat_state = {};
    for (const [k, v] of Object.entries(obj(a.cat_state))) if (catIds.includes(k) && ['none', 'na', 'later'].includes(v)) cat_state[k] = v;
    const types = def.connection_types.map(c => c.id);
    const conns = [];
    for (const c0 of arr(a.conns)) {
      const c = obj(c0);
      if (!/^n_[a-z0-9_]{4,60}$/.test(String(c.id || '')) || conns.some(x => x.id === c.id) || conns.length >= L.conns) continue;
      if (!tid.has(c.from) || !tid.has(c.to) || c.from === c.to || !types.includes(c.type)) continue;
      const w = obj(c.who);
      conns.push({ id: c.id, key: typeof c.key === 'string' ? c.key.slice(0, 120) : null, from: c.from, to: c.to,
        info: uniq(arr(c.info).map(x => str(x, 80)).filter(Boolean)).slice(0, 6), dir: c.dir === 'both' ? 'both' : 'one', type: c.type,
        who: { kind: pick(w.kind, ['me', 'role', 'person', 'unknown']), role_id: typeof w.role_id === 'string' ? w.role_id.slice(0, 40) : null, name: str(w.name, 60) || null },
        freq: pick(c.freq, def.frequencies.map(f => f.id)), minutes: num(c.minutes, 0, 600), issues: str(c.issues, 200) || null,
        source: c.source === 'added' ? 'added' : 'suggested' });
    }
    const recs = {};
    for (const [k, v0] of Object.entries(obj(a.recs))) {
      const v = obj(v0);
      if (!/^[a-z0-9_:.-]{1,120}$/.test(k)) continue;
      recs[k] = { status: pick(v.status, ['accepted', 'deferred', 'dismissed']), title: str(v.title, 160) || null, role: str(v.role, 60) || null,
        horizon: pick(v.horizon, def.horizons.map(h => h.id)), priority: pick(v.priority, def.priorities.map(p => p.id)), impl: v.impl === 'done' ? 'done' : null, applied: v.applied === true };
      if (!recs[k].status && !recs[k].title && !recs[k].role && !recs[k].horizon && !recs[k].priority) delete recs[k];
    }
    const custom_recs = [];
    for (const r0 of arr(a.custom_recs)) {
      const r = obj(r0);
      if (!/^u_[a-z0-9]{4,12}$/.test(String(r.id || '')) || !str(r.title, 160) || custom_recs.length >= L.recs) continue;
      custom_recs.push({ id: r.id, type: pick(r.type, def.action_types.map(x => x.id)) || 'optimize', title: str(r.title, 160), techs: arr(r.techs).filter(x => tid.has(x)).slice(0, 6),
        horizon: pick(r.horizon, def.horizons.map(h => h.id)) || 'next', role: str(r.role, 60) || null, priority: pick(r.priority, def.priorities.map(p => p.id)) || 'medium',
        status: pick(r.status, ['accepted', 'deferred', 'dismissed']) || 'accepted', impl: r.impl === 'done' ? 'done' : null });
    }
    const ac = obj(a.action);
    const action = str(ac.text, 200) ? { rec_id: typeof ac.rec_id === 'string' ? ac.rec_id.slice(0, 120) : null, text: str(ac.text, 200), who: str(ac.who, 60) || null,
      date: DATE.test(ac.date) ? ac.date : null, first_step: str(ac.first_step, 200) || null, chosen_at: ISO.test(ac.chosen_at) ? ac.chosen_at : null } : null;
    const cv = obj(a.canvas);
    const positions = {};
    for (const [k, p] of Object.entries(obj(cv.positions))) if (tid.has(k) && Number.isFinite(obj(p).x) && Number.isFinite(obj(p).y)) positions[k] = { x: Math.round(p.x), y: Math.round(p.y) };
    const ai = obj(a.ai);
    return {
      step: STEPS.includes(a.step) ? a.step : 'intro', cursor: typeof a.cursor === 'string' && tid.has(a.cursor) ? a.cursor : null,
      custom_cats: customCats, cat_state, techs: valid, conns, recs, custom_recs, action,
      canvas: { positions, collapsed: uniq(arr(cv.collapsed).filter(c => catIds.includes(c))) },
      ai: typeof ai.sig === 'string' && typeof ai.overview === 'string' ? { sig: ai.sig, overview: str(ai.overview, 1200) } : null,
    };
  }
  function amt(v) { const n = typeof v === 'string' ? Number(v.replace(/[$,\s]/g, '')) : v; return Number.isFinite(n) && n >= 0 && n <= 1e7 ? Math.round(n * 100) / 100 : null; }
  function num(v, lo, hi) { const n = Number(v); return v !== null && v !== '' && Number.isFinite(n) && n >= lo && n <= hi ? n : null; }
  function newCustomTechId() { return newId('t'); }
  function newCustomCatId() { return newId('k'); }
  function catalogTechId(pid) { return `p_${pid}`; }
  function connId(from, to) { return `n_${from}__${to}`.slice(0, 63); }

  // ------------------------------------------------------------ Business Profile
  function profileOf(related) { return related && related.profile && related.profile.shareable ? related.profile : null; }
  function functionsFor(def, related) {
    const P = profileOf(related);
    const fns = P && P.shareable.business_structure ? arr(P.shareable.business_structure.functions).filter(f => f && f.current && f.current.owner !== 'not_applicable') : [];
    return fns.length ? { source: 'profile', list: fns.map(f => ({ id: f.id, name: f.name, owner: f.current.owner, person: f.current.person || null })) }
      : { source: 'fallback', list: def.functions_fallback.map(f => ({ id: f.id, name: f.name, owner: null, person: null })) };
  }
  function rolesFor(related) {
    const P = profileOf(related);
    return P ? arr(P.shareable.roles).filter(r => r && !r.archived && r.arrangement !== 'owner').map(r => ({ id: r.id, title: r.title, person: r.owner_name && r.owner_name !== 'Me' ? r.owner_name : null, status: r.status,
      functions: arr(r.functions).map(f => f.id || f) })) : [];
  }
  function day8(related) {
    const P = profileOf(related);
    const s = P && P.shareable.operational_systems; const pv = P && P.private && P.private.operational_systems_analysis;
    return s ? { systems: arr(s.systems), priority: s.priority_system || null, heavy: pv ? arr(pv.owner_dependent).map(h => h.id) : [], assessments: pv ? arr(pv.assessments) : [] } : null;
  }
  function ownerText(def, related, o) {
    if (!o || !o.kind) return null;
    const r = o.role_id && rolesFor(related).find(x => x.id === o.role_id);
    if (o.kind === 'me') return 'You';
    const who = r ? `${r.title}${r.person ? ` (${r.person})` : ''}` : o.name;
    const k = def.questions.owner.kinds.find(x => x.id === o.kind).label;
    return o.kind === 'none' ? k : who ? `${who}` : k;
  }
  function whoText(related, w) {
    if (!w || !w.kind) return null;
    if (w.kind === 'me') return 'You';
    if (w.kind === 'unknown') return 'Not sure who';
    const r = w.role_id && rolesFor(related).find(x => x.id === w.role_id);
    return r ? `${r.title}${r.person ? ` (${r.person})` : ''}` : w.name || 'Someone on the team';
  }

  // ------------------------------------------------------------ summaries
  const live = a => a.techs.filter(t => !t.retired);
  function catState(def, a, cid) { return live(a).some(t => t.cats.includes(cid)) ? 'selected' : a.cat_state[cid] || null; }
  function summary(def, answers) {
    const a = normalize(def, answers);
    const cats = categories(def, a);
    return { techs: live(a).length, categories: cats.filter(c => catState(def, a, c.id)).length, categories_total: cats.length,
      categories_with_tech: cats.filter(c => catState(def, a, c.id) === 'selected').length, custom: live(a).filter(t => t.custom).length };
  }
  // The eight Stage Two questions; "answered" counts those with a value (skipping is allowed).
  function techState(def, a, t) {
    const keys = {
      purpose: t.cats.some(c => (t.uses[c] || []).length), functions: t.functions.length > 0, cost: !!t.cost.mode && (t.cost.mode !== 'bundled' || !!t.cost.bundled_with),
      owner: !!t.owner.kind, access: !!t.access.sole || t.access.roles.length > 0, util: !!t.util, crit: !!t.crit, friction: t.friction.length > 0 };
    const n = Object.values(keys).filter(Boolean).length;
    return { keys, answered: n, total: 8, complete: n === 8 };
  }

  // ------------------------------------------------------------ costs: each subscription once
  const PER_MONTH = { monthly: 1, annual: 1 / 12 };
  function subscriptions(def, answers) {
    const a = normalize(def, answers);
    const T = live(a);
    const out = [];
    for (const t of T) {
      const c = t.cost;
      if (!c.mode || c.mode === 'bundled' || c.mode === 'free') continue;
      const bundled = T.filter(x => x.cost.mode === 'bundled' && x.cost.bundled_with === t.id).map(x => x.id);
      const lines = c.mode === 'multiple' ? c.extra.map((x, i) => ({ k: i, label: x.label || `${t.name} subscription ${i + 1}`, amount: x.amount, freq: x.freq }))
        : [{ k: 0, label: t.name, amount: c.amount, freq: c.mode === 'unknown' ? 'unknown' : c.mode }];
      for (const l of lines) {
        const certainty = l.freq === 'unknown' || l.amount === null ? 'unknown' : l.freq === 'usage' ? 'estimate' : 'known';
        out.push({ id: `s_${t.id}_${l.k}`, techs: [t.id, ...bundled], label: l.label, amount: l.amount, currency: def.currency, freq: l.freq, certainty, status: 'active',
          monthly: l.amount !== null && PER_MONTH[l.freq] ? l.amount * PER_MONTH[l.freq] : l.freq === 'usage' && l.amount !== null ? l.amount : null });
      }
    }
    return out;
  }
  function costs(def, answers) {
    const a = normalize(def, answers);
    const subs = subscriptions(def, a);
    const known = subs.filter(s => s.certainty === 'known' && s.monthly !== null);
    const est = subs.filter(s => s.certainty === 'estimate' && s.monthly !== null);
    const monthly = known.reduce((x, s) => x + s.monthly, 0) + est.reduce((x, s) => x + s.monthly, 0);
    const T = live(a);
    const unknownTechs = T.filter(t => !t.cost.mode || t.cost.mode === 'unknown' || (t.cost.mode !== 'free' && t.cost.mode !== 'bundled' && subs.filter(s => s.techs[0] === t.id).some(s => s.amount === null)));
    const oneTime = subs.filter(s => s.freq === 'one_time' && s.amount !== null).reduce((x, s) => x + s.amount, 0);
    return { subscriptions: subs, monthly: Math.round(monthly * 100) / 100, annual: Math.round(monthly * 12 * 100) / 100, one_time: oneTime,
      estimated: est.length > 0, unknown: unknownTechs.map(t => t.id), unknown_names: unknownTechs.map(t => t.name), free: T.filter(t => t.cost.mode === 'free').length,
      complete: !unknownTechs.length && !est.length };
  }

  // ------------------------------------------------------------ connection questions
  function tagsOf(def, t) { const p = t.catalog && catalog(def).get(t.catalog); return uniq([...(p ? p.tags : []), ...t.cats.map(c => `cat_${c}`)]); }
  const pairKey = (x, y) => [x, y].sort().join('|');
  // Products in the same suite, or one billed inside the other, aren't "overlaps" or handoffs to map.
  function sameSuite(def, x, y) {
    const S = def.suites || {};
    const inS = (p, q) => p.catalog && q.catalog && (S[p.catalog] || []).includes(q.catalog);
    return inS(x, y) || inS(y, x) || x.cost.bundled_with === y.id || y.cost.bundled_with === x.id;
  }
  function connectionQuestions(def, answers, related) {
    const a = normalize(def, answers);
    const T = live(a);
    const have = new Set(a.conns.map(c => pairKey(c.from, c.to)));
    const tags = new Map(T.map(t => [t.id, tagsOf(def, t)]));
    const critW = { critical: 2, significant: 1.5, some: 1, minimal: 0.6 };
    const seen = new Map();
    const consider = (from, to, flow, fn) => {
      if (from.id === to.id) return;
      const k = pairKey(from.id, to.id);
      const w = flow.weight * ((critW[from.crit] || 1) + (critW[to.crit] || 1)) / 2
        * (from.friction.includes('no_connect') || to.friction.includes('no_connect') ? 1.4 : 1)
        * (from.friction.includes('manual') || to.friction.includes('manual') ? 1.2 : 1)
        * (from.functions.some(f => to.functions.includes(f)) ? 1.2 : 1);
      const prev = seen.get(k);
      if (prev && prev.score >= w) return;
      seen.set(k, { key: `${flow.id}:${pairKey(from.id, to.id)}`, from: from.id, to: to.id, info: flow.info,
        q: flow.q.replace('{a}', from.name).replace('{b}', to.name).replace('{fn}', fn || 'the same work'), score: w, answered: have.has(k), why: fn ? `Both support ${fn}.` : null });
    };
    for (const f of def.flows) {
      const froms = T.filter(t => tags.get(t.id).includes(f.from)); const tos = T.filter(t => tags.get(t.id).includes(f.to));
      // One question per tool and flow: the most important partner (answered pairs always stay).
      const rank = t => (critW[t.crit] || 1) + (t.util === 'most' ? 0.2 : 0);
      const ok = (x, y) => x.id !== y.id && !sameSuite(def, x, y) && !(f.from.startsWith('cat_') && tags.get(x.id).some(g => tags.get(y.id).includes(g) && !g.startsWith('cat_')));
      const usedTo = new Set();
      for (const x of froms) {
        const cands = tos.filter(y => ok(x, y)).sort((p, q) => have.has(pairKey(x.id, q.id)) - have.has(pairKey(x.id, p.id)) || rank(q) - rank(p));
        for (const y of cands) { if (have.has(pairKey(x.id, y.id))) { consider(x, y, f); continue; } if (usedTo.has(y.id) || cands.indexOf(y) > 0 && !have.has(pairKey(x.id, cands[0].id))) continue; usedTo.add(y.id); consider(x, y, f); break; }
      }
    }
    // Shared business functions (from the member's own answers) when no template covers the pair.
    const fns = functionsFor(def, related).list;
    for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) {
      const x = T[i]; const y = T[j];
      if (seen.has(pairKey(x.id, y.id)) || sameSuite(def, x, y)) continue;
      const shared = x.functions.filter(f => y.functions.includes(f));
      if (!shared.length) continue;
      const fn = fns.find(f => f.id === shared[0]);
      const sx = tags.get(x.id); const sy = tags.get(y.id);
      if (sx.includes('ai') || sy.includes('ai') || sx.includes('passwords') || sy.includes('passwords') || sx.includes('design') || sy.includes('design')) continue;
      consider(x, y, def.shared_function_flow, fn ? fn.name : null);
    }
    const all = [...seen.values()].sort((p, q) => q.score - p.score);
    // Keep every one already answered, then the strongest unanswered, up to the limit.
    const answered = all.filter(q => q.answered);
    const open = all.filter(q => !q.answered).slice(0, Math.max(0, def.max_questions - answered.length));
    return [...answered, ...open].map(q => Object.assign(q, { conn: a.conns.find(c => pairKey(c.from, c.to) === pairKey(q.from, q.to)) || null }));
  }
  function activeConns(a) { const ids = new Set(live(a).map(t => t.id)); return a.conns.filter(c => c.type !== 'not_needed' && ids.has(c.from) && ids.has(c.to)); }
  function weeklyMinutes(def, c) { const f = def.frequencies.find(x => x.id === c.freq); return c.minutes !== null && f && f.per_week !== null ? Math.round(c.minutes * f.per_week) : null; }

  // ------------------------------------------------------------ ecosystem layout (deterministic; member moves override)
  const NODE = { w: 168, h: 44, gap: 14 };
  const CL = { w: 208, pad: 20, head: 38, colGap: 70, rowGap: 60 };
  function ecosystem(def, answers, related, { future = false } = {}) {
    const a = normalize(def, answers);
    const T = (future ? a.techs : live(a));
    const cats = categories(def, a);
    const primary = t => cats.find(c => c.id === t.cats[0]) || cats.find(c => t.cats.includes(c.id)); // where the member first placed it
    const groups = cats.map(c => ({ cat: c, techs: T.filter(t => primary(t) && primary(t).id === c.id) })).filter(g => g.techs.length);
    const recs = future ? recommendations(def, a, related).filter(r => r.status === 'accepted') : [];
    const intro = recs.filter(r => r.type === 'introduce');
    const cols = Math.max(1, Math.min(4, Math.ceil(Math.sqrt(groups.length + (intro.length ? 1 : 0)))));
    const clusters = []; const nodes = [];
    let colY = Array(cols).fill(0);
    const place = (g, i, proposed) => {
      const col = i % cols; const collapsed = !proposed && a.canvas.collapsed.includes(g.cat.id);
      const n = collapsed ? 1 : g.techs.length + (proposed ? 0 : 0);
      const h = CL.head + n * (NODE.h + NODE.gap) + CL.pad - NODE.gap;
      const x = col * (CL.w + CL.colGap); const y = colY[col];
      colY[col] += h + CL.rowGap;
      clusters.push({ id: g.cat.id, name: g.cat.name, x, y, w: CL.w, h, collapsed, count: g.techs.length, proposed: !!proposed });
      if (collapsed) nodes.push({ id: `cat:${g.cat.id}`, kind: 'cluster', name: `${g.cat.name} (${g.techs.length})`, x: x + (CL.w - NODE.w) / 2, y: y + CL.head, members: g.techs.map(t => t.id), cats: [g.cat.id] });
      else g.techs.forEach((t, k) => {
        const p = a.canvas.positions[t.id];
        nodes.push({ id: t.id, kind: proposed ? 'proposed' : 'tech', name: t.name, x: p ? p.x : x + (CL.w - NODE.w) / 2, y: p ? p.y : y + CL.head + k * (NODE.h + NODE.gap), cats: t.cats, tech: t, moved: !!p });
      });
    };
    groups.forEach((g, i) => place(g, i));
    if (intro.length) place({ cat: { id: '_proposed', name: 'Proposed additions' }, techs: intro.map(r => ({ id: `x:${r.id}`, name: r.subject || r.title, cats: [], tech: null })) }, groups.length, true);
    const nodeOf = id => nodes.find(n => n.id === id) || nodes.find(n => n.kind === 'cluster' && n.members.includes(id));
    const C = activeConns(a).filter(c => !future || true);
    const edges = []; let you = null;
    const youConns = C.filter(c => (c.type === 'manual' || c.type === 'partial') && c.who.kind === 'me');
    const retiring = new Set(recs.filter(r => r.type === 'retire').flatMap(r => r.techs));
    const integrating = new Map(); recs.filter(r => r.type === 'integrate' && r.conn).forEach(r => integrating.set(r.conn, r.id));
    // "You" appears only when the member said they carry information between tools themselves.
    if (youConns.length && !(future && youConns.every(c => integrating.has(c.id)))) {
      const inv = uniq(youConns.flatMap(c => [c.from, c.to])).map(nodeOf).filter(Boolean);
      const cx = inv.reduce((s, n) => s + n.x, 0) / inv.length; const cy = inv.reduce((s, n) => s + n.y, 0) / inv.length;
      const R = 68; const M = 6;
      const free = (x, y) => !clusters.some(c => x < c.x + c.w + M && x + R > c.x - M && y < c.y + c.h + M && y + R > c.y - M)
        && !nodes.some(n => x < n.x + NODE.w + M && x + R > n.x - M && y < n.y + NODE.h + M && y + R > n.y - M);
      const tx = cx + NODE.w / 2 - R / 2; const ty = cy + NODE.h / 2 - R / 2;
      let best = null;
      for (let dy = -400; dy <= 400; dy += 10) for (let dx = -500; dx <= 500; dx += 10) {
        const d = dx * dx + dy * dy;
        if ((!best || d < best.d) && free(tx + dx, ty + dy)) best = { d, x: tx + dx, y: ty + dy };
      }
      if (!best) best = { x: Math.max(...clusters.map(c => c.x + c.w)) + 30, y: ty };
      you = { id: 'you', kind: 'you', name: 'You', x: Math.round(best.x), y: Math.round(best.y), count: youConns.filter(c => !(future && integrating.has(c.id))).length };
      nodes.push(you);
    }
    for (const c of C) {
      const f = nodeOf(c.from); const t = nodeOf(c.to);
      if (!f || !t || f === t) continue;
      const proposed = future && integrating.has(c.id);
      const via = !proposed && you && (c.type === 'manual' || c.type === 'partial') && c.who.kind === 'me';
      edges.push({ id: c.id, from: f.id, to: t.id, type: proposed ? 'proposed' : c.type, via: via ? 'you' : null, dir: c.dir, conn: c,
        who: (c.type === 'manual' || c.type === 'partial') ? whoText(related, c.who) : null, info: c.info });
    }
    for (const n of nodes) if (n.kind === 'tech' && future) { if (retiring.has(n.id)) n.future = 'retire'; const d = recs.find(r => r.type === 'delegate' && r.techs.includes(n.id)); if (d) n.future = n.future || 'delegate', n.future_owner = d.role; }
    const xs = nodes.map(n => n.x); const ys = nodes.map(n => n.y);
    const bounds = nodes.length ? { x: Math.min(...xs, ...clusters.map(c => c.x)) - 30, y: Math.min(...ys, ...clusters.map(c => c.y)) - 30,
      w: Math.max(...xs.map(x => x + NODE.w), ...clusters.map(c => c.x + c.w)) - Math.min(...xs, ...clusters.map(c => c.x)) + 60,
      h: Math.max(...ys.map(y => y + NODE.h), ...clusters.map(c => c.y + c.h)) - Math.min(...ys, ...clusters.map(c => c.y)) + 60 } : { x: 0, y: 0, w: 400, h: 300 };
    return { nodes, edges, clusters, you, bounds, node: NODE, future };
  }

  // ------------------------------------------------------------ intelligence
  function analysis(def, answers, related) {
    const a = normalize(def, answers);
    const T = live(a);
    const C = activeConns(a);
    const P = profileOf(related);
    const fns = functionsFor(def, related);
    const roles = rolesFor(related);
    const d8 = day8(related);
    const cst = costs(def, a);
    const name = id => (a.techs.find(t => t.id === id) || {}).name || '';
    const fnName = id => (fns.list.find(f => f.id === id) || def.functions_fallback.find(f => f.id === id) || {}).name || id;
    const byType = k => C.filter(c => c.type === k);
    const manual = byType('manual'); const partial = byType('partial');
    const handled = [...manual, ...partial];
    const mine = handled.filter(c => c.who.kind === 'me');
    const crit = T.filter(t => t.crit === 'critical' || t.crit === 'significant');
    const metrics = {
      techs: T.length, monthly: cst.monthly, annual: cst.annual, cost_unknown: cst.unknown.length, cost_estimated: cst.estimated,
      auto: byType('auto').length, manual: manual.length, partial: partial.length, missing: byType('none').length, unknown: byType('unknown').length,
      owner_dependent: mine.length, no_owner: T.filter(t => t.owner.kind === 'none').length, owner_unset: T.filter(t => !t.owner.kind).length,
      critical: T.filter(t => t.crit === 'critical').length, significant: T.filter(t => t.crit === 'significant').length,
      functions_supported: uniq(T.flatMap(t => t.functions)).length, unanswered: T.filter(t => techState(def, a, t).answered < 4).length,
      weekly_minutes: handled.map(c => weeklyMinutes(def, c)).filter(m => m !== null).reduce((s, m) => s + m, 0), minutes_known: handled.filter(c => weeklyMinutes(def, c) !== null).length,
    };
    const flowText = c => `${name(c.from)} → ${name(c.to)}${c.info.length ? ` (${c.info.join(', ').toLowerCase()})` : ''}`;
    const sys8 = d8 ? d8.systems : [];
    const insights = [];
    const add = x => insights.push(x);
    const areaCats = id => def.day8_areas[id] || [];
    const techsInCats = cs => T.filter(t => t.cats.some(c => cs.includes(c)));
    const flowArea = c => { const cs = uniq([...a.techs.find(t => t.id === c.from).cats, ...a.techs.find(t => t.id === c.to).cats]); return Object.keys(def.day8_areas).filter(k => def.day8_areas[k].some(x => cs.includes(x))); };

    // 1. The owner as the integration layer (Connectivity · Ownership).
    if (mine.length) {
      const tools = uniq(mine.flatMap(c => [c.from, c.to])).map(name);
      const mins = mine.map(c => weeklyMinutes(def, c)).filter(m => m !== null);
      const dep8 = d8 ? sys8.filter(s => d8.heavy.includes(s.id) && mine.some(c => flowArea(c).includes(s.area))) : [];
      add({ id: 'you_bridge', dim: 'connectivity', score: 10 + mine.length * 2,
        headline: mine.length === 1 ? `You’re the link between ${tools[0]} and ${tools[1]}` : `You’re the integration layer between ${plural(tools.length, 'tool')}`,
        reveals: `You personally move information in ${plural(mine.length, 'handoff')}: ${mine.map(flowText).join('; ')}.${mins.length ? ` You estimated about ${Math.round(mins.reduce((s, m) => s + m, 0))} minutes a week on ${mins.length === mine.length ? (mine.length === 1 ? 'it' : 'them') : mins.length === 1 ? 'one of them' : `${mins.length} of them`}.` : ''}`,
        evidence: [{ source: 'Connect the Dots', text: `${plural(mine.length, 'manual handoff')} you handle yourself.` },
          ...dep8.map(s => ({ source: 'Day 8 Systems Audit', text: `${s.name} was rated as depending on you at key steps or entirely.` }))],
        why: dep8.length ? `Your Systems Audit already shows ${listJoin(dep8.map(s => s.name))} depending on you. The same work also runs through you between tools, so both the process and the data rely on your time.` : 'Every handoff you carry is work that stops when you’re busy, away or focused on something else.',
        consequence: 'As volume grows, these handoffs grow with it, and so does the time only you can give.',
        next: `Start with ${flowText(mine[0])}: decide whether it can be connected, or handed to someone with clear steps.`,
        assumptions: mins.length < mine.length ? ['Time estimates are missing for some handoffs, so the weekly time is incomplete.'] : [],
        recs: [
          { key: `integrate:${mine[0].id}`, type: 'integrate', conn: mine[0].id, techs: [mine[0].from, mine[0].to], title: `Investigate connecting ${name(mine[0].from)} and ${name(mine[0].to)}`, problem: `You move ${mine[0].info.join(', ').toLowerCase() || 'information'} between them by hand.`, benefit: 'Less manual entry and fewer handoffs that wait on you.', priority: 'high', effort: 'moderate', deps: ['Check what each product supports in your plan before changing anything.'], horizon: 'next' },
          ...(roles.length ? [{ key: `delegate_flow:${mine[0].id}`, type: 'delegate', techs: [mine[0].from, mine[0].to], title: `Hand the ${name(mine[0].from)} → ${name(mine[0].to)} handoff to a team role`, problem: 'This handoff depends on your time.', benefit: 'The work keeps moving when you’re not available.', priority: 'medium', effort: 'quick', deps: ['Write down the steps first.'], horizon: 'now', role: suggestRole(roles, a, [mine[0].from, mine[0].to]) }] : []),
          ...(dep8.some(s => s.status !== 'established') ? [{ key: `document:${dep8.find(s => s.status !== 'established').id}`, type: 'document', techs: [mine[0].from, mine[0].to], title: `Establish the ${dep8.find(s => s.status !== 'established').name.toLowerCase()} process before automating it`, problem: 'The process behind this handoff isn’t established yet.', benefit: 'You automate a process that already works, not an inconsistent one.', priority: 'high', effort: 'quick', deps: [], horizon: 'now', systems: [dep8.find(s => s.status !== 'established').name] }] : []),
        ] });
    }
    // 2. Manual work carried by others (Connectivity).
    const others = handled.filter(c => c.who.kind !== 'me');
    if (others.length) add({ id: 'manual_load', dim: 'connectivity', score: 5 + others.length,
      headline: `${plural(others.length, 'handoff')} still ${others.length === 1 ? 'needs' : 'need'} someone to move information by hand`,
      reveals: others.map(c => `${flowText(c)}: ${whoText(related, c.who) || 'someone'}`).join('; ') + '.',
      evidence: [{ source: 'Connect the Dots', text: `${plural(manual.filter(c => c.who.kind !== 'me').length, 'manual')} and ${plural(partial.filter(c => c.who.kind !== 'me').length, 'partly automated')} connection${others.length === 1 ? '' : 's'}.` }],
      why: 'Manual transfers are where details get missed, entered twice or delayed.', consequence: 'Errors and delays tend to show up later, in billing, reporting or client experience.',
      next: `Ask the person who moves ${others[0].info[0] ? others[0].info[0].toLowerCase() : 'this information'} what slows them down, then decide whether to connect, simplify or document it.`, assumptions: [],
      recs: others.slice(0, 2).map(c => ({ key: `integrate:${c.id}`, type: 'integrate', conn: c.id, techs: [c.from, c.to], title: `Investigate connecting ${name(c.from)} and ${name(c.to)}`, problem: `${whoText(related, c.who) || 'Someone'} moves ${c.info.join(', ').toLowerCase() || 'information'} by hand.`, benefit: 'Less re-entry and fewer delays.', priority: 'medium', effort: 'moderate', deps: ['Confirm what your plans support before setting anything up.'], horizon: 'next', role: whoText(related, c.who) })) });
    // 3. Missing and unknown connections (Connectivity · Continuity).
    const gaps = byType('none'); const unk = byType('unknown');
    if (gaps.length) add({ id: 'missing_links', dim: 'connectivity', score: 6 + gaps.length,
      headline: `${plural(gaps.length, 'connection')} you need ${gaps.length === 1 ? 'isn’t' : 'aren’t'} happening at all`,
      reveals: `Information doesn’t move between ${gaps.map(c => `${name(c.from)} and ${name(c.to)}`).join('; ')}.`,
      evidence: [{ source: 'Connect the Dots', text: 'You marked these as “The information does not transfer.”' }],
      why: 'When information doesn’t transfer, one of the tools is working from an incomplete picture.', consequence: 'Decisions and reports built on one tool may miss what lives in the other.',
      next: `Decide whether ${name(gaps[0].from)} and ${name(gaps[0].to)} really need to share information, and if so, what.`, assumptions: [],
      recs: gaps.slice(0, 2).map(c => ({ key: `integrate:${c.id}`, type: 'integrate', conn: c.id, techs: [c.from, c.to], title: `Decide how ${name(c.from)} and ${name(c.to)} should share information`, problem: 'Information doesn’t transfer between them.', benefit: 'Both tools work from the same information.', priority: 'medium', effort: 'moderate', deps: ['Confirm which information actually needs to move.'], horizon: 'next' })) });
    if (unk.length) add({ id: 'unknown_links', dim: 'continuity', score: 3 + unk.length,
      headline: `You’re not sure how ${plural(unk.length, 'handoff')} ${unk.length === 1 ? 'happens' : 'happen'}`,
      reveals: `${listJoin(unk.map(c => `${name(c.from)} → ${name(c.to)}`))}.`, evidence: [{ source: 'Connect the Dots', text: 'Marked “I don’t know.”' }],
      why: 'If nobody can say how information moves, nobody notices when it stops.', consequence: 'A quiet failure here could go unnoticed until something downstream breaks.',
      next: 'Ask whoever uses these tools day to day how the information gets across, and update your map.', assumptions: ['These may already be connected; that’s what to find out.'],
      recs: [{ key: `investigate_links`, type: 'investigate', techs: uniq(unk.flatMap(c => [c.from, c.to])).slice(0, 4), title: 'Find out how your unknown handoffs actually happen', problem: `${plural(unk.length, 'connection')} marked “I don’t know.”`, benefit: 'An accurate map before you change anything.', priority: 'medium', effort: 'quick', deps: [], horizon: 'now' }] });
    // 4. Ownership: no designated owner, critical tools on you alone (Ownership · Continuity).
    const noOwner = T.filter(t => t.owner.kind === 'none');
    if (noOwner.length) add({ id: 'no_owner', dim: 'ownership', score: 4 + noOwner.length + noOwner.filter(t => crit.includes(t)).length * 2,
      headline: `${plural(noOwner.length, 'technology', 'technologies')} ${noOwner.length === 1 ? 'has' : 'have'} no one looking after ${noOwner.length === 1 ? 'it' : 'them'}`,
      reveals: (() => { const c = noOwner.filter(t => crit.includes(t)); return c.length === noOwner.length ? `${listJoin(noOwner.map(t => t.name))}. You said losing ${c.length === 1 ? 'it' : 'them'} would cause significant disruption.` : `${listJoin(noOwner.map(t => t.name))}${c.length ? `, including ${listJoin(c.map(t => t.name))}, which you said would cause significant disruption if it stopped` : ''}.`; })(),
      evidence: [{ source: 'Understand Your Technology', text: 'Marked “No designated owner.”' }],
      why: 'Without an owner, renewals, access, settings and updates happen by accident.', consequence: 'Problems are found late, and nobody is sure whose job it is to fix them.',
      next: `Name an owner for ${noOwner[0].name}.`, assumptions: [],
      recs: noOwner.slice(0, 3).map(t => ({ key: `delegate:${t.id}`, type: 'delegate', techs: [t.id], title: `Assign an owner for ${t.name}`, problem: 'No designated owner.', benefit: 'Someone is responsible for access, renewals and settings.', priority: crit.includes(t) ? 'high' : 'medium', effort: 'quick', deps: [], horizon: 'now', role: suggestRole(roles, a, [t.id]) })) });
    // Day 4 roles responsible for the functions a tool supports, while you're the only administrator.
    const mis = [];
    for (const t of T) {
      if (t.owner.kind !== 'me' || t.access.sole !== 'yes') continue;
      const r = roles.find(r0 => r0.status !== 'future' && r0.functions.some(f => t.functions.includes(f)));
      if (r) mis.push({ t, r });
    }
    const roleAccess = new Set(mis.map(m => m.t.id));
    const soleCrit = crit.filter(t => t.owner.kind === 'me' && (t.access.sole === 'yes' || t.friction.includes('only_me')));
    if (soleCrit.length) add({ id: 'single_point', dim: 'continuity', score: 7 + soleCrit.length * 2,
      headline: `${soleCrit.length === 1 ? `${soleCrit[0].name} runs` : `${plural(soleCrit.length, 'critical tool')} run`} through you alone`,
      reveals: `${listJoin(soleCrit.map(t => t.name))}: you manage ${soleCrit.length === 1 ? 'it' : 'them'}, ${soleCrit.some(t => t.access.sole === 'yes') ? 'you’re the only administrator' : 'you’re the only one who knows how to use it'}, and the business would be significantly disrupted without ${soleCrit.length === 1 ? 'it' : 'them'}.`,
      evidence: [{ source: 'Understand Your Technology', text: 'Criticality, ownership and access answers.' }],
      why: 'A critical tool with a single administrator is a single point of failure, for access as much as for skills.', consequence: 'If you’re unavailable, or locked out, the function it supports can stop.',
      next: `Give a trusted second person appropriate admin access to ${soleCrit[0].name}, and write down how it’s set up.`, assumptions: ['Who should have access depends on your own security needs.'],
      recs: soleCrit.slice(0, 2).flatMap(t => [
        ...(roleAccess.has(t.id) ? [] : [{ key: `access:${t.id}`, type: 'delegate', techs: [t.id], title: `Add a second administrator to ${t.name}`, problem: 'Only you can manage it.', benefit: 'The business keeps running if you’re unavailable.', priority: 'high', effort: 'quick', deps: ['Choose the right permission level for that person.'], horizon: 'now', role: suggestRole(roles, a, [t.id]) }]),
        { key: `doc:${t.id}`, type: 'document', techs: [t.id], title: `Write down how ${t.name} is set up and used`, problem: 'How it works lives in your head.', benefit: 'Someone else can step in.', priority: 'medium', effort: 'quick', deps: [], horizon: 'next' }]) });
    // 5. Role and access misalignment (Day 4 · Ownership).
    if (mis.length) add({ id: 'role_access', dim: 'ownership', score: 6 + mis.length,
      headline: `Responsibility is delegated, but the ${mis.length === 1 ? 'tool isn’t' : 'tools aren’t'}`,
      reveals: uniq(mis.map(m => m.r.id)).map(rid => { const ms = mis.filter(m => m.r.id === rid); const r = ms[0].r; return `Your Role Architect gives ${r.title}${r.person ? ` (${r.person})` : ''} responsibility for ${listJoin(uniq(ms.flatMap(m => r.functions.filter(f => m.t.functions.includes(f)))).map(fnName))}, but you’re the only administrator of ${listJoin(ms.map(m => m.t.name))}`; }).join('. ') + '.',
      evidence: [{ source: 'Day 4 Role Architect', text: mis.map(m => m.r.title).join(', ') }, { source: 'Understand Your Technology', text: 'You said you’re the sole administrator.' }],
      why: 'A role can’t operate independently without access to the tools the work happens in.', consequence: 'Work routes back to you, which undoes the delegation you designed in Week One.',
      next: `Review what access ${mis[0].r.title} needs in ${mis[0].t.name}.`, assumptions: ['The right permission level depends on the role; full admin isn’t always needed.'],
      recs: mis.slice(0, 2).map(m => ({ key: `role_access:${m.t.id}`, type: 'delegate', techs: [m.t.id], title: `Review ${m.r.title}’s access to ${m.t.name}`, problem: 'The role is responsible, but only you can manage the tool.', benefit: 'The role can do the work you designed it for.', priority: 'high', effort: 'quick', deps: [], horizon: 'now', role: m.r.title })) });
    // 6. Day 8 gaps that existing technology might support (Utilization · Coverage). Always "investigate".
    if (d8) {
      const weak = sys8.filter(s => s.status === 'missing' || s.status === 'informal');
      const pairs = [];
      for (const s of weak) {
        const cand = techsInCats(areaCats(s.area)).filter(t => t.util !== 'most' && !t.friction.includes('expensive')).sort((x, y) => (y.util === 'unsure') - (x.util === 'unsure'));
        if (cand.length) pairs.push({ s, t: cand[0] });
      }
      if (pairs.length) add({ id: 'use_what_you_have', dim: 'utilization', score: 6 + pairs.length,
        headline: 'You may already own tools for some of your missing systems',
        reveals: pairs.slice(0, 4).map(p => `${p.s.name} is ${p.s.status === 'missing' ? 'missing' : 'informal'} in your Systems Audit, and you already use ${p.t.name}${p.t.util === 'unsure' ? ', which you’re not sure you’re using fully' : p.t.util ? ` (${def.questions.util.levels.find(l => l.id === p.t.util).label.toLowerCase().replace(/\.$/, '')})` : ''}`).join('. ') + '.',
        evidence: [{ source: 'Day 8 Systems Audit', text: listJoin(pairs.map(p => p.s.name)) }, { source: 'Your tech stack', text: listJoin(uniq(pairs.map(p => p.t.name))) }],
        why: 'Building on a tool you already pay for and know is usually faster and cheaper than adding another.', consequence: 'Buying new tools for each gap adds cost, logins and more handoffs to manage.',
        next: `Check whether ${pairs[0].t.name} can support ${pairs[0].s.name.toLowerCase()} before buying anything new.`, assumptions: ['Whether a product can do this depends on its features and your plan. Confirm before relying on it.'],
        recs: pairs.slice(0, 3).map(p => ({ key: `optimize:${p.t.id}:${p.s.id}`, type: 'optimize', techs: [p.t.id], systems: [p.s.name], title: `Investigate using ${p.t.name} for ${p.s.name.toLowerCase()}`, problem: `${p.s.name} is ${p.s.status} in your Systems Audit.`, benefit: 'A working system without a new subscription, if the capability is there.', priority: d8.priority && d8.priority.id === p.s.id ? 'high' : 'medium', effort: 'moderate', deps: ['Confirm the capability and permissions first.'], horizon: 'now' })) });
      // Automation readiness: manual flows over processes Day 8 says aren't established (Standards alignment).
      const shaky = handled.map(c => ({ c, s: sys8.find(s => (s.status === 'informal' || s.status === 'missing') && flowArea(c).includes(s.area)) })).filter(x => x.s);
      if (shaky.length) add({ id: 'automation_ready', dim: 'standards', score: 6 + shaky.length,
        headline: 'Some manual work isn’t ready to automate yet',
        reveals: shaky.slice(0, 3).map(x => `${flowText(x.c)} is manual, and ${x.s.name} is ${x.s.status} in your Systems Audit`).join('. ') + '.',
        evidence: [{ source: 'Connect the Dots', text: `${plural(shaky.length, 'manual or partly automated handoff')}` }, { source: 'Day 8 Systems Audit', text: listJoin(uniq(shaky.map(x => x.s.name))) }],
        why: 'Automating an inconsistent process makes inconsistency faster.', consequence: 'You may spend on automation that has to be rebuilt once the process settles.',
        next: `Agree the steps and standard for ${shaky[0].s.name.toLowerCase()} first, then automate.`, assumptions: [],
        recs: [{ key: `document:${shaky[0].s.id}`, type: 'document', techs: [shaky[0].c.from, shaky[0].c.to], systems: [shaky[0].s.name], title: `Establish the ${shaky[0].s.name.toLowerCase()} process before automating it`, problem: 'The process behind this handoff isn’t established.', benefit: 'Automation reinforces a standard instead of a habit.', priority: 'high', effort: 'moderate', deps: [], horizon: 'next' }] });
    }
    // 7. Overlap and redundancy (Cost and redundancy). Never "replace" without the functions each supports.
    const overlaps = [];
    for (const g of def.overlap_groups) {
      const ts0 = T.filter(t => tagsOf(def, t).some(x => g.tags.includes(x)));
      const ts = ts0.filter(t => !ts0.some(u => u.id !== t.id && sameSuite(def, u, t) && (def.suites[u.catalog] || []).includes(t.catalog)) && !(t.cost.mode === 'bundled' && ts0.some(u => u.id === t.cost.bundled_with)));
      if (ts.length >= 2 && !(g.soft && ts.length < 3)) overlaps.push({ g, ts });
    }
    const flagged = T.filter(t => t.friction.includes('overlap'));
    if (overlaps.length || flagged.length) {
      const o = overlaps[0];
      add({ id: 'overlap', dim: 'cost', score: 4 + overlaps.length * 2 + flagged.length,
        headline: o ? `You have more than one tool for ${o.g.label}` : 'Some of your tools overlap',
        reveals: [...overlaps.slice(0, 3).map(x => `${listJoin(x.ts.map(t => t.name))} ${x.ts.length === 2 ? 'both' : 'all'} cover ${x.g.label}`), ...(flagged.length ? [`You flagged ${listJoin(flagged.map(t => t.name))} as overlapping with another platform`] : [])].join('. ') + '.',
        evidence: [{ source: 'Your tech stack', text: 'Products with overlapping roles.' }, ...(flagged.length ? [{ source: 'Understand Your Technology', text: '“Overlaps with another platform.”' }] : [])],
        why: 'Overlapping tools split information, double logins and add cost.', consequence: 'People keep work in different places, and nobody has the full picture.',
        next: `List what each ${o ? o.g.label : 'overlapping'} tool is used for before deciding anything.`, assumptions: ['Each tool may support different functions; check them all before consolidating.'],
        recs: (o ? [o] : []).map(x => ({ key: `consolidate:${x.g.label}`, type: 'consolidate', techs: x.ts.map(t => t.id), title: `Evaluate consolidating ${x.g.label}: ${listJoin(x.ts.map(t => t.name))}`, problem: 'More than one tool for the same job.', benefit: 'One source of truth, fewer logins, possibly lower cost.', priority: 'medium', effort: 'major', deps: [`Map every function ${listJoin(x.ts.map(t => t.name))} support first.`], horizon: 'later' })) });
    }
    // 8. Spend and underuse (Cost · Utilization).
    const underused = T.filter(t => (t.util === 'barely' || t.friction.includes('expensive')) && t.cost.mode && !['free', 'bundled'].includes(t.cost.mode));
    if (underused.length) add({ id: 'paying_for_unused', dim: 'cost', score: 4 + underused.length,
      headline: `You may be paying for more than you use`,
      reveals: underused.map(t => `${t.name}${t.util === 'barely' ? ': you barely use it' : ''}${t.friction.includes('expensive') ? ', and you flagged it as too expensive' : ''}`).join('. ') + '.',
      evidence: [{ source: 'Understand Your Technology', text: 'Utilization, cost and friction answers.' }],
      why: 'Unused subscriptions are the easiest savings, but only once you know what depends on them.', consequence: 'The cost continues every billing cycle.',
      next: `Check what still depends on ${underused[0].name} before you decide to keep, downgrade or retire it.`, assumptions: ['Savings depend on your plan and contract terms; none are guaranteed.'],
      recs: underused.slice(0, 2).map(t => ({ key: `retire:${t.id}`, type: t.util === 'barely' && !crit.includes(t) ? 'retire' : 'optimize', techs: [t.id], title: t.util === 'barely' && !crit.includes(t) ? `Evaluate retiring ${t.name}` : `Get more value from ${t.name}`, problem: t.util === 'barely' ? 'Barely used.' : 'Flagged as too expensive.', benefit: 'Lower spend or more value from what you already pay for.', priority: 'low', effort: 'quick', deps: [`Check which functions ${t.name} supports first.`], horizon: 'next' })) });
    if (cst.unknown.length) add({ id: 'unknown_costs', dim: 'cost', score: 2 + Math.min(4, cst.unknown.length),
      headline: `You don’t yet know what ${plural(cst.unknown.length, 'tool')} cost${cst.unknown.length === 1 ? 's' : ''}`,
      reveals: `${listJoin(cst.unknown_names.slice(0, 6))}${cst.unknown.length > 6 ? ' and others' : ''}. Your spend totals leave ${cst.unknown.length === 1 ? 'it' : 'them'} out.`,
      evidence: [{ source: 'Understand Your Technology', text: 'Cost left as unknown or blank.' }], why: 'You can’t weigh value or spot savings without the cost.', consequence: 'Your real technology spend is higher than the total shown.',
      next: 'Check your card statements or account billing pages for these subscriptions.', assumptions: [],
      recs: [{ key: 'investigate_costs', type: 'investigate', techs: cst.unknown.slice(0, 6), title: 'Find the cost of every subscription', problem: `${plural(cst.unknown.length, 'cost')} unknown.`, benefit: 'An accurate picture of technology spend.', priority: 'low', effort: 'quick', deps: [], horizon: 'now' }] });
    // 9. Coverage: functions from the Business Function Map with no technology mapped (Coverage).
    if (fns.source === 'profile') {
      const uncovered = fns.list.filter(f => !T.some(t => t.functions.includes(f.id)) && f.id !== 'leadership');
      const answeredFns = T.some(t => t.functions.length);
      if (uncovered.length && answeredFns) add({ id: 'coverage', dim: 'coverage', score: 2 + uncovered.length,
        headline: `${plural(uncovered.length, 'business function')} ${uncovered.length === 1 ? 'has' : 'have'} no technology mapped`,
        reveals: `${listJoin(uncovered.map(f => f.name))} ${uncovered.length === 1 ? 'is' : 'are'} on your Business Function Map, but none of your tools ${uncovered.length === 1 ? 'is' : 'are'} marked as supporting ${uncovered.length === 1 ? 'it' : 'them'}.`,
        evidence: [{ source: 'Day 2 Business Function Map', text: listJoin(uncovered.map(f => f.name)) }],
        why: 'Not every function needs software. But where work depends on memory or paper, it’s harder to hand off.', consequence: 'These functions may rely on people remembering rather than systems.',
        next: 'Check whether these functions are supported by a tool you didn’t tag, or genuinely run without one.', assumptions: ['You may simply not have tagged every function yet.'],
        recs: [{ key: 'coverage', type: 'investigate', techs: [], title: `Confirm how ${uncovered[0].name.toLowerCase()} is supported today`, problem: 'No technology mapped to this function.', benefit: 'You know whether this is a real gap.', priority: 'low', effort: 'quick', deps: [], horizon: 'now' }] });
    }
    // 10. Security: critical tools held by one person and no password or access tool (Continuity).
    const secState = catState(def, a, 'security');
    if (secState !== 'selected' && secState !== 'na' && T.some(t => t.access.sole === 'yes') && T.length >= 4) add({ id: 'access_tools', dim: 'continuity', score: 3,
      headline: 'Access to your tools isn’t managed in one place',
      reveals: `You haven’t added a password or access tool, and you’re the only administrator of ${listJoin(T.filter(t => t.access.sole === 'yes').map(t => t.name).slice(0, 4))}.`,
      evidence: [{ source: 'Build Your Tech Stack', text: 'Security & Access category.' }, { source: 'Understand Your Technology', text: 'Access answers.' }],
      why: 'Shared, managed access is what lets someone else step in safely.', consequence: 'Onboarding, offboarding and emergencies all wait on you.',
      next: 'Decide how logins should be shared safely in your business.', assumptions: ['You may manage access another way that isn’t listed.'],
      recs: [{ key: 'introduce:access', type: 'introduce', techs: [], subject: 'Shared access management', title: 'Evaluate a shared way to manage logins and access', problem: 'Access to key tools depends on you.', benefit: 'Safe handoffs and faster onboarding.', priority: 'medium', effort: 'moderate', deps: ['Agree who needs access to what first.'], horizon: 'next' }] });
    // 11. Scalability: the combined weight of manual work (Scalability). Only with at least two handoffs.
    if (handled.length >= 2) {
      const obj8 = P && P.shareable.business_structure && P.shareable.business_structure.objective;
      add({ id: 'scale', dim: 'scalability', score: 3 + handled.length,
        headline: 'Growth will multiply your manual handoffs',
        reveals: `${plural(handled.length, 'handoff')} on your map ${handled.length === 1 ? 'needs' : 'need'} a person${mine.length ? `, and you handle ${mine.length === handled.length ? (handled.length === 2 ? 'both' : 'all') : mine.length} of them yourself` : ''}.${obj8 ? ` Your Week One objective is to “${obj8.label.replace(/\.$/, '')}”.` : ''}`,
        evidence: [{ source: 'Connect the Dots', text: `${plural(handled.length, 'manual or partly automated connection')}` }, ...(obj8 ? [{ source: 'Day 2 Business Function Map', text: obj8.label }] : [])],
        why: 'Each new customer, order or hire adds another round of the same manual work.', consequence: obj8 ? 'The infrastructure may work against the growth you’re aiming for.' : 'More volume means more time spent moving information instead of serving customers.',
        next: 'Rank your manual handoffs by how often they happen and start with the most frequent.', assumptions: metrics.minutes_known ? [] : ['Without time estimates, frequency is the best guide to which handoff matters most.'], recs: [] });
    }
    const top = insights.sort((x, y) => y.score - x.score);
    const gapsList = [
      ...byType('none').map(c => ({ kind: 'missing_connection', text: `${name(c.from)} → ${name(c.to)}` })),
      ...noOwner.map(t => ({ kind: 'no_owner', text: t.name })),
      ...(d8 ? sys8.filter(s => s.status === 'missing').map(s => ({ kind: 'missing_system', text: s.name })) : []),
    ];
    return { metrics, costs: cst, insights: top, gaps: gapsList, owner_dependent: mine.map(c => ({ id: c.id, from: name(c.from), to: name(c.to), info: c.info })),
      manual_flows: handled.map(c => ({ id: c.id, from: name(c.from), to: name(c.to), type: c.type, who: whoText(related, c.who), info: c.info, weekly_minutes: weeklyMinutes(def, c) })),
      profile_available: !!P, day8_available: !!d8, functions_source: fns.source };
  }
  function suggestRole(roles, a, techIds) {
    const fs = uniq(techIds.flatMap(id => (a.techs.find(t => t.id === id) || { functions: [] }).functions));
    const r = roles.find(r0 => r0.status !== 'future' && r0.functions.some(f => fs.includes(f))) || roles.find(r0 => r0.status !== 'future');
    return r ? r.title : null;
  }

  // ------------------------------------------------------------ recommendations and the plan
  function recommendations(def, answers, related) {
    const a = normalize(def, answers);
    const x = analysis(def, a, related);
    const out = []; const seen = new Set();
    for (const ins of x.insights) for (const r of ins.recs) {
      if (seen.has(r.key)) continue; seen.add(r.key);
      const s = a.recs[r.key] || {};
      out.push({ id: r.key, custom: false, type: r.type, title: s.title || r.title, subject: r.subject || null, techs: r.techs.filter(id => a.techs.some(t => t.id === id)), systems: r.systems || [],
        functions: uniq(r.techs.flatMap(id => (a.techs.find(t => t.id === id) || { functions: [] }).functions)), conn: r.conn || null,
        problem: r.problem, benefit: r.benefit, priority: s.priority || r.priority, effort: r.effort, deps: r.deps || [], role: s.role || r.role || null,
        horizon: s.horizon || r.horizon, status: s.status || null, impl: s.impl || null, applied: !!s.applied, insight: ins.id, edited: !!(s.title || s.role || s.horizon || s.priority) });
    }
    // Recommendations already accepted stay even if their finding changes (e.g. after a change is implemented).
    for (const [k, s] of Object.entries(a.recs)) if (!seen.has(k) && s.status === 'accepted' && s.title) out.push({ id: k, custom: false, type: k.split(':')[0].replace(/_.*/, '') in { integrate: 1, delegate: 1, document: 1, optimize: 1, consolidate: 1, retire: 1, introduce: 1, investigate: 1 } ? k.split(':')[0].replace(/_.*/, '') : 'optimize',
      title: s.title, subject: null, techs: [], systems: [], functions: [], conn: null, problem: '', benefit: '', priority: s.priority || 'medium', effort: 'moderate', deps: [], role: s.role, horizon: s.horizon || 'next', status: 'accepted', impl: s.impl, applied: s.applied, insight: null, edited: true });
    for (const r of a.custom_recs) out.push({ id: r.id, custom: true, type: r.type, title: r.title, subject: null, techs: r.techs, systems: [], functions: uniq(r.techs.flatMap(id => (a.techs.find(t => t.id === id) || { functions: [] }).functions)), conn: null,
      problem: 'Added by you.', benefit: '', priority: r.priority, effort: 'moderate', deps: [], role: r.role, horizon: r.horizon, status: r.status, impl: r.impl, applied: false, insight: null, edited: false });
    const rank = { high: 0, medium: 1, low: 2 };
    return out.sort((p, q) => rank[p.priority] - rank[q.priority]);
  }
  function plan(def, answers, related) {
    const recs = recommendations(def, answers, related);
    const acc = recs.filter(r => r.status === 'accepted');
    return { recs, accepted: acc, horizons: def.horizons.map(h => ({ ...h, recs: acc.filter(r => r.horizon === h.id) })), deferred: recs.filter(r => r.status === 'deferred'), dismissed: recs.filter(r => r.status === 'dismissed'), open: recs.filter(r => !r.status) };
  }
  // Marking an accepted recommendation as implemented updates the current-state map only on confirmation, here.
  function applyImplemented(def, answers, related, recId) {
    const a = JSON.parse(JSON.stringify(normalize(def, answers)));
    const r = recommendations(def, a, related).find(x => x.id === recId);
    if (!r || r.status !== 'accepted') return a;
    a.recs[recId] = Object.assign({}, a.recs[recId] || {}, { status: 'accepted', impl: 'done', applied: true, title: (a.recs[recId] && a.recs[recId].title) || r.title });
    if (r.type === 'integrate' && r.conn) { const c = a.conns.find(x => x.id === r.conn); if (c) { c.type = 'auto'; c.who = { kind: null, role_id: null, name: null }; } }
    if (r.type === 'delegate' && r.role) for (const id of r.techs) { const t = a.techs.find(x => x.id === id); if (t && !/^(access|role_access|delegate_flow):/.test(String(r.id))) { const role = rolesFor(related).find(x => x.title === r.role); t.owner = { kind: 'team', role_id: role ? role.id : null, name: role ? null : r.role }; } if (t && (String(r.id).startsWith('access:') || String(r.id).startsWith('role_access:'))) t.access.sole = 'no'; }
    if (r.type === 'delegate' && String(r.id).startsWith('delegate_flow:')) { const c = a.conns.find(x => x.id === r.id.split(':')[1]); const role = rolesFor(related).find(x => x.title === r.role); if (c) c.who = role ? { kind: 'role', role_id: role.id, name: null } : { kind: 'person', role_id: null, name: r.role || 'A team member' }; }
    if (r.type === 'retire') for (const id of r.techs) { const t = a.techs.find(x => x.id === id); if (t) t.retired = true; }
    return a;
  }

  // ------------------------------------------------------------ AI overview (optional), checked against the answers
  function facts(def, answers, related) {
    const a = normalize(def, answers);
    const x = analysis(def, a, related);
    return { technologies: live(a).map(t => t.name), metrics: x.metrics, findings: x.insights.slice(0, 5).map(i => ({ headline: i.headline, reveals: i.reveals, why: i.why })) };
  }
  function signature(def, answers, related) { return hash(JSON.stringify(facts(def, answers, related))); }
  function synthesisPrompt(def, answers, related) {
    const f = facts(def, answers, related);
    if (!f.technologies.length || !f.findings.length) return null;
    return { system: 'You write a short, plain overview for a small-business owner about how their technology supports their business. Use only the facts given. Never mention products they don’t use. Never claim a product has a feature or integration, never quote prices or savings, never cite research, statistics or other businesses, and never say anything is verified or already fixed. Use “may”, “could” or “suggests” where a finding is uncertain. Address the owner as “you”. 3 to 4 sentences, no lists.',
      prompt: `Facts (JSON):\n${JSON.stringify(f)}\n\nReturn JSON: {"overview": "..."}`, schema: { type: 'object', additionalProperties: false, required: ['overview'], properties: { overview: { type: 'string' } } } };
  }
  const OUTSIDE = /\b(research|studies|study|surveys?|data)\s+(shows?|suggests?|finds?|found|indicates?)\b|\baccording to\b|\bstatistic(s|ally)?\b|\bon average\b|\bindustry (average|benchmark|standard)s?\b|\bbenchmarks?\b|\b(most|many|\d+% of) (businesses|companies|owners)\b/i;
  const CLAIM = /\b(integrates? with|native(ly)?|built-in|out of the box|has an? (feature|integration|api)|supports? (an? )?(integration|api))\b/i;
  const VERIFIED = /\b(verified|confirmed|audited|guarantee[ds]?)\b/i;
  const DONE = /\byou(’|')?ve (already )?(implemented|automated|fixed|solved|connected)\b|\byou have (already )?(implemented|automated|fixed|solved|connected)\b/i;
  function groundedCheck(def, answers, related) {
    const f = facts(def, answers, related);
    const nums = new Set(JSON.stringify(f).match(/\d+(\.\d+)?/g) || []);
    const mine = new Set(f.technologies.map(n => n.toLowerCase()));
    const others = [...catalog(def).values()].map(p => p.name).filter(n => !mine.has(n.toLowerCase()));
    return text => {
      const t = String(text || '');
      if (!t || t.length > 1200) return false;
      if (OUTSIDE.test(t) || CLAIM.test(t) || VERIFIED.test(t) || DONE.test(t) || /\$/.test(t)) return false;
      if ((t.match(/\d+(\.\d+)?/g) || []).some(n => !nums.has(n))) return false;
      if (others.some(n => new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(t))) return false;
      return true;
    };
  }
  function cleanSynthesis(def, answers, related, reply) {
    const r = obj(reply);
    const ok = groundedCheck(def, answers, related);
    const o = str(r.overview, 1200);
    return o && ok(o) ? { sig: signature(def, answers, related), overview: o } : null;
  }
  function overview(def, answers, related) {
    const a = normalize(def, answers);
    const x = analysis(def, a, related);
    const sig = signature(def, a, related);
    if (a.ai && a.ai.sig === sig) return { ai: true, text: a.ai.overview };
    const m = x.metrics;
    const parts = [`You mapped ${plural(m.techs, 'technology', 'technologies')}${m.functions_supported ? ` supporting ${plural(m.functions_supported, 'business function')}` : ''}.`];
    const conn = m.auto + m.manual + m.partial + m.missing + m.unknown;
    if (conn) parts.push(`Of the ${plural(conn, 'connection')} you confirmed, ${m.auto} ${m.auto === 1 ? 'is' : 'are'} automatic and ${m.manual + m.partial} still need${m.manual + m.partial === 1 ? 's' : ''} a person.`);
    if (m.owner_dependent) parts.push(`${m.owner_dependent === 1 ? 'One of those runs' : `${m.owner_dependent} of those run`} through you.`);
    if (x.insights[0]) parts.push(`The most consequential finding: ${x.insights[0].headline.charAt(0).toLowerCase()}${x.insights[0].headline.slice(1)}.`);
    return { ai: false, text: parts.join(' ') };
  }

  // ------------------------------------------------------------ lifecycle
  function validateSubmit(def, answers) {
    const a = normalize(def, answers);
    const missing = [];
    if (!live(a).length) missing.push({ id: 'techs', label: 'Add at least one technology to your stack.' });
    if (!a.action) missing.push({ id: 'action', label: 'Choose one technology improvement to begin now.' });
    return { complete: !missing.length, missing };
  }
  function hasAnyAnswer(answers) { const a = obj(answers); return !!(arr(a.techs).length || arr(a.custom_cats).length || Object.keys(obj(a.cat_state)).length); }
  function deriveStatus(answers, submittedAt) { return submittedAt ? 'completed' : hasAnyAnswer(answers) ? 'in_progress' : 'not_started'; }
  function progress(def, answers) {
    const a = normalize(def, answers);
    const i = Math.max(0, STEPS.indexOf(a.step));
    const n = live(a).length;
    return { answered: n, total: n, step: a.step, label: n ? `${plural(n, 'technology', 'technologies')} mapped · ${STEPS[i] === 'done' ? 'complete' : `stage ${Math.min(6, Math.max(1, i))} of 6`}` : 'Not started' };
  }
  function computeResults(def, answers, context, related) {
    const x = analysis(def, answers, related);
    const p = plan(def, answers, related);
    const a = normalize(def, answers);
    return { schema_version: SCHEMA_VERSION, metrics: x.metrics, insights: x.insights.length, accepted: p.accepted.length, action: a.action ? a.action.text : null, label: `${plural(x.metrics.techs, 'technology', 'technologies')} mapped` };
  }
  function resultLabel(results) { return results && results.label ? results.label : null; }

  // ------------------------------------------------------------ Business Profile section (Day 10+ read this)
  function profileSection(def, answers, related) {
    const a = normalize(def, answers);
    const x = analysis(def, a, related);
    const p = plan(def, a, related);
    const cats = categories(def, a);
    const catName = id => (cats.find(c => c.id === id) || {}).name || id;
    const name = id => (a.techs.find(t => t.id === id) || {}).name || '';
    return {
      shareable: {
        technologies: live(a).map(t => ({ id: t.id, name: t.name, catalog: t.catalog, custom: t.custom, categories: t.cats.map(c => ({ id: c, name: catName(c) })),
          uses: t.uses, functions: t.functions, owner: { kind: t.owner.kind, role_id: t.owner.role_id, label: ownerText(def, related, t.owner) }, criticality: t.crit })),
        categories: cats.map(c => ({ id: c.id, name: c.name, custom: c.custom, applicability: catState(def, a, c.id) })),
        connections: activeConns(a).map(c => ({ id: c.id, from: c.from, to: c.to, from_name: name(c.from), to_name: name(c.to), type: c.type, info: c.info, direction: c.dir, who: whoText(related, c.who), frequency: c.freq })),
        manual_flows: x.manual_flows, owner_dependent: x.owner_dependent, coverage_gaps: x.gaps,
        costs: { monthly: x.costs.monthly, annual: x.costs.annual, one_time: x.costs.one_time, unknown: x.costs.unknown.length, estimated: x.costs.estimated, currency: def.currency },
        plan: p.accepted.map(r => ({ id: r.id, type: r.type, title: r.title, techs: r.techs, horizon: r.horizon, priority: r.priority, role: r.role, status: r.impl === 'done' ? 'done' : 'accepted' })),
        immediate_action: a.action,
      },
      private: {
        insights: x.insights.map(i => ({ id: i.id, dimension: i.dim, headline: i.headline, reveals: i.reveals, evidence: i.evidence, why: i.why, consequence: i.consequence, next: i.next, assumptions: i.assumptions })),
        utilization: live(a).map(t => ({ id: t.id, util: t.util, friction: t.friction, access_sole: t.access.sole })),
        subscriptions: x.costs.subscriptions.map(s => ({ id: s.id, techs: s.techs, amount: s.amount, currency: s.currency, frequency: s.freq, certainty: s.certainty })),
        metrics: x.metrics,
      },
    };
  }
  function reportData(def, answers, related) {
    const a = normalize(def, answers);
    return { title: def.output_title, a, x: analysis(def, a, related), plan: plan(def, a, related), overview: overview(def, a, related), eco: ecosystem(def, a, related), disclaimer: def.disclaimer, categories: categories(def, a) };
  }
  function checkDefinition(def) {
    const errs = [];
    const ids = new Set();
    for (const c of def.categories) { if (ids.has(c.id)) errs.push(`duplicate category ${c.id}`); ids.add(c.id); for (const p of c.platforms) if (!p.uses.length || !p.tags.length) errs.push(`platform ${p.id} needs tags and uses`); }
    const allTags = new Set([...def.categories.flatMap(c => c.platforms.flatMap(p => p.tags)), ...def.categories.flatMap(c => c.tags)]);
    for (const f of def.flows) for (const k of [f.from, f.to]) if (!allTags.has(k)) errs.push(`flow ${f.id} uses unknown tag ${k}`);
    for (const k of Object.values(def.day8_areas).flat()) if (!ids.has(k)) errs.push(`day8 area maps to unknown category ${k}`);
    return errs;
  }

  return { TOOL_ID, SCHEMA_VERSION, STEPS, catalog, norm, matchName, categories, normalize, newCustomTechId, newCustomCatId, catalogTechId, connId,
    functionsFor, rolesFor, day8, ownerText, whoText, summary, techState, catState, subscriptions, costs, tagsOf, connectionQuestions, activeConns, weeklyMinutes,
    ecosystem, analysis, recommendations, plan, applyImplemented, facts, signature, synthesisPrompt, groundedCheck, cleanSynthesis, overview,
    validateSubmit, hasAnyAnswer, deriveStatus, progress, computeResults, resultLabel, profileSection, reportData, checkDefinition, money, plural, listJoin };
});
