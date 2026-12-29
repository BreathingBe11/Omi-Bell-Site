'use strict';
// Interactive toolkit tools (the Operations Audit, the Business Function Map, …) on cohort days.
// The day is the assignment: each member gets one saved response per day's
// tool, which resumes from Today, the calendar or the Library. The server
// re-checks every answer and calculates results from the saved option IDs
// and the definition version the member started on.

const C = require('./core');
const H = require('./http');
const toolkit = require('../toolkit');
const { requireUser, ensureProfile, requireAdmin } = require('./identity');
const member = require('./member');
const ai = require('./ai');

const { HttpError } = H;
const routes = {};
const CONTEXT = 'reset'; // Smooth Operators is the Reset: recommendations name its deliverables.

// Per-tool settings from the toolkit manifest. The Operations Audit is final once
// submitted; living tools (the Business Function Map) stay editable and re-analyze on change.
const editable = tool => !!(tool.manifest && tool.manifest.editable_after_submit);
// A tool saved once per member and cohort (the Role Architect) is shared by every day that opens it,
// under its own ID; an alias (Day 5's "decision-rights") opens a different module of the same saved work.
const storageId = tool => tool.storage_id || tool.id;
const cohortScoped = tool => !!(tool.manifest && tool.manifest.scope === 'cohort');
const moduleOf = tool => tool.module || undefined;
const completesDay = tool => !!(tool.manifest && tool.manifest.completes_day);

// Findings from other tools this one reads, by those tools' own IDs (never copies):
// - operations-audit: flagged gaps, the Operator Profile, whether values are written down
// - business-function-map: ownership metrics from the latest map
// - profile: the business name from the member's application
// Missing tools simply leave their part out.
async function relatedFor(sql, a) {
  const uses = (a.tool.manifest && a.tool.manifest.uses) || [];
  const out = {};
  if (uses.includes('operations-audit')) {
    const audit = toolkit.get('operations-audit');
    const r = audit && audit.engine.gaps ? (await sql`select * from so_tool_assignments where user_id = ${a.user.id} and cohort_id = ${a.cohort.id}
                         and tool_id = 'operations-audit' and submitted_at is not null order by submitted_at desc limit 1`)[0] : null;
    const def = r && toolkit.definition('operations-audit', r.tool_version);
    if (def) {
      out.audit_gaps = audit.engine.gaps(def, r.answers).map(g => g.ref);
      out.audit_submitted_at = r.submitted_at;
      if (r.results && r.results.profile) out.audit_profile = r.results.profile.name;
      out.audit_has_values = !!(r.answers && r.answers.checklist && r.answers.checklist.core_values === 'yes');
    }
  }
  if (uses.includes('business-function-map')) {
    const map = toolkit.get('business-function-map');
    const r = map ? (await sql`select * from so_tool_assignments where user_id = ${a.user.id} and cohort_id = ${a.cohort.id}
                     and tool_id = 'business-function-map' order by (submitted_at is not null) desc, updated_at desc limit 1`)[0] : null;
    const def = r && toolkit.definition('business-function-map', r.tool_version);
    if (def && map.engine.validateStep(def, r.answers, 'today').complete) {
      const m = map.engine.metrics(def, r.answers);
      out.map = { owner_now_pct: m.owner_now_pct, owner_next_pct: m.owner_next_pct, unassigned_now: m.unassigned_now, total: m.total };
      // The functions themselves (stable IDs, owners today and next stage), for tools that build on them.
      out.map_functions = map.engine.blueprintSection(def, r.answers, null).functions
        .filter(f => f.current.owner !== 'not_applicable' || (f.next.owner && f.next.owner !== 'not_applicable'))
        .map(f => ({ id: f.id, name: f.name, current: { owner: f.current.owner, owner_label: f.current.owner_label, person: f.current.person, primary_name: f.current.primary_name },
          next: { owner: f.next.owner, owner_label: f.next.owner_label, person: f.next.person } }));
    }
  }
  if (uses.includes('leadership-standards')) {
    const ls = toolkit.get('leadership-standards');
    const r = ls ? (await sql`select * from so_tool_assignments where user_id = ${a.user.id} and cohort_id = ${a.cohort.id}
                    and tool_id = 'leadership-standards' order by (submitted_at is not null) desc, updated_at desc limit 1`)[0] : null;
    const def = r && toolkit.definition('leadership-standards', r.tool_version);
    if (def && r.submitted_at) {
      const d = ls.engine.documentData(def, r.answers, null);
      const la = ls.engine.normalize(def, r.answers);
      out.leadership = { philosophy: d.philosophy, values: d.values.map(v => v.name), decision_principles: d.decision_principles,
        values_detail: d.values.map(v => ({ name: v.name, definition: v.definition, looks: v.looks })),
        // How they said they want to lead (going forward) and how it works today, by option ID.
        ideal: { decisions: la.q.decisions.ideal, delegation: la.q.delegation.ideal, pressure: la.q.pressure.ideal },
        current: { decisions: la.q.decisions.current, delegation: la.q.delegation.current, pressure: la.q.pressure.current } };
    }
  }
  // The whole Business Profile (Days 1–6), for milestones such as the Week One Blueprint.
  if (uses.includes('business-profile')) out.profile = await require('./business-profile').businessProfile(sql, a.user.id, a.cohort.id);
  // Day 4 roles and Day 5 decision rights, from the member's saved Role Architect.
  if (uses.includes('role-architect')) {
    const ra = toolkit.get('role-architect');
    const r = ra ? (await sql`select * from so_tool_assignments where user_id = ${a.user.id} and cohort_id = ${a.cohort.id}
                    and tool_id = 'role-architect' order by updated_at desc limit 1`)[0] : null;
    const def = r && toolkit.definition('role-architect', r.tool_version);
    if (def) {
      const x = ra.engine.normalize(def, r.answers);
      const roles = x.roles.filter(o => !o.archived && o.title);
      if (roles.length) out.roles = roles.map(o => ({ id: o.id, title: o.title, arrangement: o.arrangement || null, status: o.status || null, function_ids: o.function_ids }));
      const decs = x.decision_rights.decisions.filter(ra.engine.decisionComplete);
      if (decs.length) out.decisions = decs.map(d => ({ id: d.id, name: d.name, role_id: d.role_id, level: d.level, approver: d.approver, function_id: d.function_id,
        standard: d.approved ? ra.engine.standardOf(def, x, d) : null }));
    }
  }
  if (uses.includes('profile')) {
    const i = (await sql`select business_name from so_intakes where user_id = ${a.user.id} and cohort_id = ${a.cohort.id} order by created_at desc limit 1`.catch(() => []))[0];
    if (i && i.business_name) out.business_name = i.business_name;
  }
  return Object.keys(out).length ? out : null;
}
function resultsFor(tool, def, answers, context, related, now) {
  const E = tool.engine;
  return E.validateSubmit ? Object.assign(E.computeResults(def, answers, context, related), { generated_at: now.toISOString() }) : E.computeResults(def, answers, context);
}
async function markDayComplete(sql, a) {
  await sql`insert into so_day_progress (user_id, cohort_id, day_id, started_at, completed_at) values (${a.user.id}, ${a.cohort.id}, ${a.day.id}, now(), now())
            on conflict (user_id, cohort_id, day_id) do update set started_at = coalesce(so_day_progress.started_at, now()),
              completed_at = coalesce(so_day_progress.completed_at, now()), updated_at = now()`;
}

async function memberDay(sql, req, now, n) {
  const user = await requireUser(req);
  await ensureProfile(sql, user);
  const ctx = await C.memberContext(sql, user, now);
  const day = await member.dayByNumber(sql, ctx.cohort, n);
  const state = C.dayState(ctx.cohort, day, now);
  if (state === 'locked') throw new HttpError(403, 'day_locked', 'This day has not unlocked yet.');
  if (state === 'preparing') throw new HttpError(403, 'day_preparing', 'This day’s content is being prepared.');
  const tool = day.tool_id ? toolkit.get(day.tool_id) : null;
  if (!tool) throw new HttpError(404, 'no_tool', 'This day doesn’t have an interactive tool.');
  return { user, cohort: ctx.cohort, day, tool };
}

function stateOut(row, tool) {
  if (!row) {
    const blank = tool.engine && tool.id !== 'operations-audit' ? tool.engine.normalize(defFor(tool, tool.current_version), {}) : { checklist: {}, clarity: {} };
    return { assignment_id: null, tool_id: tool.id, tool_version: tool.current_version, status: 'not_started',
      answers: blank, section_completed_at: {}, submitted_at: null, results: null, focus_gap: null };
  }
  const E = tool.engine;
  const status = E && E.moduleStatus ? E.moduleStatus(defFor(tool, row.tool_version), row.answers, moduleOf(tool)) : row.status;
  return { assignment_id: row.id, tool_id: row.tool_id, tool_version: row.tool_version, status, answers: row.answers,
    section_completed_at: row.section_completed_at || {}, submitted_at: row.submitted_at, results: row.results, focus_gap: row.focus_gap,
    updated_at: row.updated_at };
}

// Short summary for cards on Today, the day page, the calendar and the Library.
function cardOut(row, tool, def) {
  const E = tool.engine;
  const status = row && E.moduleStatus ? E.moduleStatus(def, row.answers, moduleOf(tool)) : row ? row.status : 'not_started';
  const base = { id: tool.id, kind: (tool.manifest && tool.manifest.kind) || 'tool', title: tool.storage_id !== tool.id ? tool.title.replace(/ \(Role Architect\)$/, '') : def.title, summary: tool.summary || def.summary || '', status,
    submitted_at: row ? row.submitted_at : null, editable: editable(tool), toolkit: !!(tool.manifest && tool.manifest.toolkit_entry) };
  if (E.moduleProgress && tool.module && tool.module !== (tool.manifest && tool.manifest.module)) {
    const p = E.moduleProgress(def, row ? row.answers : {}, tool.module);
    return Object.assign(base, { answered: p.answered, total: p.total, progress_label: p.label, profile: status === 'completed' ? p.label : null });
  }
  if (E.progress) {
    const p = E.progress(def, row ? row.answers : {});
    return Object.assign(base, { answered: p.answered, total: p.total, progress_label: p.label,
      profile: row && row.results && E.resultLabel ? E.resultLabel(row.results) : null });
  }
  const answers = row ? E.normalize(def, row.answers) : { checklist: {}, clarity: {} };
  const items = E.checklistItems(def).filter(i => E.itemState(def, answers, i) === 'open').length + E.clarityQuestions(def).length;
  const answered = Object.keys(answers.checklist).length + Object.keys(answers.clarity).length;
  return Object.assign(base, { answered, total: items,
    profile: row && row.results && row.results.profile ? row.results.profile.name : null });
}

async function loadRow(sql, a, { lock = false } = {}) {
  const q = cohortScoped(a.tool)
    ? sql`select * from so_tool_assignments where user_id = ${a.user.id} and cohort_id = ${a.cohort.id}
          and tool_id = ${storageId(a.tool)} order by updated_at desc limit 1`
    : sql`select * from so_tool_assignments where user_id = ${a.user.id} and cohort_id = ${a.cohort.id}
          and day_id = ${a.day.id} and tool_id = ${a.tool.id}`;
  return (await (lock ? sql`${q} for update` : q))[0] || null;
}

// Creates the assignment on first save, pinned to the current definition version.
async function ensureRow(tx, a) {
  if (cohortScoped(a.tool)) {
    // One saved Role Architect per member and cohort, whichever day opens it first.
    await tx`select pg_advisory_xact_lock(hashtext(${`tool:${a.user.id}:${a.cohort.id}:${storageId(a.tool)}`}))`;
    const existing = await loadRow(tx, a, { lock: true });
    if (existing) return existing;
  }
  await tx`insert into so_tool_assignments (user_id, cohort_id, day_id, tool_id, tool_version, context)
           values (${a.user.id}, ${a.cohort.id}, ${a.day.id}, ${storageId(a.tool)}, ${a.tool.current_version}, ${CONTEXT})
           on conflict (user_id, cohort_id, day_id, tool_id) do nothing`;
  return loadRow(tx, a, { lock: true });
}

function defFor(tool, version) {
  const def = toolkit.definition(tool.id, version);
  if (!def) throw new HttpError(500, 'tool_version_missing', 'This tool version is no longer available.');
  return def;
}

// Most tools fit in 20,000 characters; tools that hold many records (the Role Architect) set their own limit.
function answersFrom(req, tool) {
  const b = H.body(req);
  if (!b || typeof b.answers !== 'object' || b.answers === null || Array.isArray(b.answers)) throw new HttpError(400, 'invalid_input', 'Answers are required.');
  const max = Math.min(1000000, (tool && tool.manifest && tool.manifest.max_answers_chars) || 20000);
  if (JSON.stringify(b.answers).length > max) throw new HttpError(400, 'too_long', 'That’s more than this tool accepts.');
  return b.answers;
}

// ------------------------------------------------------------------ member
routes['GET day/:n/tool'] = async ({ sql, req, now, params }) => {
  const a = await memberDay(sql, req, now, params.n);
  const row = req.soPreview ? null : await loadRow(sql, a);
  const def = defFor(a.tool, row ? row.tool_version : a.tool.current_version);
  // Day titles the insights can link to: only days whose titles members may already see.
  const days = await sql`select * from so_days where cohort_id = ${a.cohort.id} order by day_number`;
  const day_titles = Object.fromEntries(days.filter(d => d.preview_published || C.dayState(a.cohort, d, now) === 'available').map(d => [d.day_number, d.title]));
  const related = req.soPreview ? null : await relatedFor(sql, a);
  const prog = req.soPreview ? null : (await sql`select completed_at from so_day_progress where user_id = ${a.user.id} and cohort_id = ${a.cohort.id} and day_id = ${a.day.id}`)[0];
  // The day's own Small Doable Action, so a tool can show the same words as the day page.
  const day_action = a.day.action_body ? { title: a.day.action_title && a.day.action_title !== 'Today’s action' ? a.day.action_title : null, body: a.day.action_body } : null;
  // Parts of a shared tool that are open now (the Role Architect's Decision Rights unlock with Day 5).
  const modules = a.tool.module ? [...new Set([a.tool.module, ...days.filter(d => d.tool_id && C.dayState(a.cohort, d, now) === 'available')
    .map(d => toolkit.get(d.tool_id)).filter(t => t && storageId(t) === storageId(a.tool) && t.module).map(t => t.module)])] : null;
  return { day_number: a.day.day_number, day_title: a.day.title, context: CONTEXT, definition: def, day_titles, related, day_action, editable: editable(a.tool),
    module: a.tool.module || null, modules, title: a.tool.id === 'decision-rights' ? 'Decision Rights & RACI' : a.tool.storage_id !== a.tool.id ? a.tool.title : def.title, kind: (a.tool.manifest && a.tool.manifest.kind) || 'tool',
    // Milestones (and tools with tool_links, like the Day 13 readiness check) link back to the earlier days' tools so members can edit at the source.
    tool_days: a.tool.manifest && (a.tool.manifest.kind === 'milestone' || a.tool.manifest.tool_links) ? days.filter(d => d.tool_id && d.day_number < a.day.day_number && C.dayState(a.cohort, d, now) === 'available').map(d => d.day_number) : undefined,
    day_completion: (a.tool.manifest && a.tool.manifest.day_completion) || null, day_completed: !!(prog && prog.completed_at), state: stateOut(row, a.tool) };
};

// Autosave: every change. Ignored once a final tool (the audit) is submitted; living
// tools keep saving after completion and their analysis is regenerated.
routes['PUT day/:n/tool'] = async ({ sql, req, now, params }) => {
  const a = await memberDay(sql, req, now, params.n);
  const raw = answersFrom(req, a.tool);
  await H.rateLimit(sql, `tool:${a.user.id}`, 900, 600);
  const row = await sql.begin(async tx => {
    const r = await ensureRow(tx, a);
    const E = a.tool.engine;
    if (r.submitted_at && editable(a.tool)) {
      const def = defFor(a.tool, r.tool_version);
      const answers = E.normalize(def, raw);
      const ok = E.validateSubmit(def, answers, moduleOf(a.tool)).complete;
      const results = ok ? resultsFor(a.tool, def, answers, r.context, await relatedFor(tx, a), now) : r.results;
      return (await tx`update so_tool_assignments set answers = ${tx.json(answers)}, status = ${ok ? 'completed' : 'in_progress'},
                       results = ${results ? tx.json(results) : null}, updated_at = now() where id = ${r.id} returning *`)[0];
    }
    if (r.submitted_at) return r;
    const answers = E.normalize(defFor(a.tool, r.tool_version), raw);
    return (await tx`update so_tool_assignments set answers = ${tx.json(answers)}, status = ${E.deriveStatus(answers, null)}, updated_at = now()
                     where id = ${r.id} returning *`)[0];
  });
  return stateOut(row, a.tool);
};

routes['POST day/:n/tool/sections/:section/complete'] = async ({ sql, req, now, params }) => {
  const a = await memberDay(sql, req, now, params.n);
  if (!a.tool.engine.validateSection) throw new HttpError(404, 'not_found', 'This tool doesn’t have sections.');
  const section = H.oneOf(params.section, ['checklist', 'clarity'], 'Section');
  const raw = answersFrom(req, a.tool);
  const row = await sql.begin(async tx => {
    const r = await ensureRow(tx, a);
    if (r.submitted_at) return r;
    const E = a.tool.engine;
    const def = defFor(a.tool, r.tool_version);
    const answers = E.normalize(def, raw);
    const v = E.validateSection(def, answers, section);
    await tx`update so_tool_assignments set answers = ${tx.json(answers)}, status = ${E.deriveStatus(answers, null)}, updated_at = now() where id = ${r.id}`;
    if (!v.complete) throw new HttpError(400, 'incomplete', 'Some questions still need an answer.', { section, missing: v.missing });
    const done = Object.assign({}, r.section_completed_at, { [section]: (r.section_completed_at || {})[section] || now.toISOString() });
    return (await tx`update so_tool_assignments set section_completed_at = ${tx.json(done)}, updated_at = now() where id = ${r.id} returning *`)[0];
  });
  return stateOut(row, a.tool);
};

// Final submission. Safe to retry: once a final tool is submitted, the saved result
// comes back unchanged. Living tools save again and regenerate their analysis.
routes['POST day/:n/tool/submit'] = async ({ sql, req, now, params }) => {
  const a = await memberDay(sql, req, now, params.n);
  const raw = answersFrom(req, a.tool);
  const row = await sql.begin(async tx => {
    const r = await ensureRow(tx, a);
    const E = a.tool.engine;
    if (E.validateSubmit) {
      if (r.submitted_at && !editable(a.tool)) return r;
      const def = defFor(a.tool, r.tool_version);
      let answers = E.normalize(def, raw);
      await tx`update so_tool_assignments set answers = ${tx.json(answers)}, updated_at = now() where id = ${r.id}`;
      const v = E.validateSubmit(def, answers, moduleOf(a.tool));
      if (!v.complete) throw new HttpError(400, 'incomplete', 'Some answers are still needed.', { missing: v.missing });
      // Modules record their own completion inside the saved answers (Day 5's Decision Rights).
      if (E.markComplete) answers = E.markComplete(def, answers, moduleOf(a.tool), now.toISOString());
      const results = resultsFor(a.tool, def, answers, r.context, await relatedFor(tx, a), now);
      const out = (await tx`update so_tool_assignments set answers = ${tx.json(answers)}, submitted_at = coalesce(submitted_at, ${now}), status = 'completed',
                            results = ${tx.json(results)}, updated_at = now() where id = ${r.id} returning *`)[0];
      if (completesDay(a.tool)) await markDayComplete(tx, a);
      // Milestone reflections are also kept in My Journal (one entry, updated on later saves).
      if (a.tool.manifest && a.tool.manifest.journal_note && E.journalNote) {
        const note = E.journalNote(def, answers);
        if (note) {
          const existing = note.id ? (await tx`select id from so_journal_notes where id = ${note.id} and user_id = ${a.user.id} and cohort_id = ${a.cohort.id}`)[0] : null;
          let id = existing && existing.id;
          if (id) await tx`update so_journal_notes set title = ${note.title}, body = ${note.body}, revision = revision + 1, updated_at = now() where id = ${id}`;
          else id = (await tx`insert into so_journal_notes (user_id, cohort_id, title, body) values (${a.user.id}, ${a.cohort.id}, ${note.title}, ${note.body}) returning id`)[0].id;
          if (!existing) {
            const withId = Object.assign({}, answers, { reflection: Object.assign({}, answers.reflection, { journal_note_id: id }) });
            return (await tx`update so_tool_assignments set answers = ${tx.json(withId)}, updated_at = now() where id = ${r.id} returning *`)[0];
          }
        }
      }
      return out;
    }
    if (r.submitted_at) return r;
    const def = defFor(a.tool, r.tool_version);
    const answers = E.normalize(def, raw);
    await tx`update so_tool_assignments set answers = ${tx.json(answers)}, status = ${E.deriveStatus(answers, null)}, updated_at = now() where id = ${r.id}`;
    for (const section of ['checklist', 'clarity']) {
      const v = E.validateSection(def, answers, section);
      if (!v.complete) throw new HttpError(400, 'incomplete', 'Some questions still need an answer.', { section, missing: v.missing });
    }
    const at = now.toISOString();
    const done = { checklist: (r.section_completed_at || {}).checklist || at, clarity: (r.section_completed_at || {}).clarity || at };
    const results = E.computeResults(def, answers, r.context);
    return (await tx`update so_tool_assignments set section_completed_at = ${tx.json(done)}, submitted_at = ${now}, status = 'completed',
                     results = ${tx.json(results)}, updated_at = now() where id = ${r.id} returning *`)[0];
  });
  C.recordEvent(sql, 'tool_submitted', { userId: a.user.id, cohortId: a.cohort.id, dayNumber: a.day.day_number });
  return stateOut(row, a.tool);
};

// Suggestions for tools that offer them (the Role Architect). Reads the member's own saved
// answers and related tools only. AI when the deployment has a key; otherwise, or if AI
// fails, the tool's written library. Suggestions are returned, never saved: the member
// accepts, edits or rejects each one in the tool.
routes['POST day/:n/tool/assist'] = async ({ sql, req, now, params }) => {
  const a = await memberDay(sql, req, now, params.n);
  const E = a.tool.engine;
  if (!(a.tool.manifest && a.tool.manifest.assist) || !E.assistLocal) throw new HttpError(404, 'not_found', 'This tool doesn’t offer suggestions.');
  const b = H.body(req) || {};
  const ask = { action: String(b.action || ''), step: String(b.step || ''), role_id: String(b.role_id || ''), target_id: String(b.target_id || ''), text: typeof b.text === 'string' ? b.text.slice(0, Math.min(50000, Number(a.tool.manifest.assist_text_max) || 400)) : '',
    outcome_id: typeof b.outcome_id === 'string' ? b.outcome_id : null };
  const row = req.soPreview ? null : await loadRow(sql, a);
  const def = defFor(a.tool, row ? row.tool_version : a.tool.current_version);
  const answers = E.normalize(def, row ? row.answers : {});
  // Each tool says what a suggestion can be about (a saved role, a saved standard).
  const valid = E.assistValid ? E.assistValid(answers, ask) : (answers.roles || []).some(r => r.id === ask.role_id);
  if (!valid) throw new HttpError(400, 'invalid_input', 'Save it first, then ask for suggestions.');
  const related = req.soPreview ? null : await relatedFor(sql, a);
  const prompt = E.assistPrompt(def, answers, ask, related);
  if (!prompt) throw new HttpError(400, 'invalid_input', 'That suggestion isn’t available here.');
  let useAi = ai.available() && !req.soPreview;
  if (useAi) {
    // A generous hourly cap on AI calls; past it, the library still answers.
    try { await H.rateLimit(sql, `assist:${a.user.id}`, 60, 3600); } catch (e) { if (e.code !== 'rate_limited') throw e; useAi = false; }
  }
  if (useAi) {
    const reply = await ai.structured(prompt);
    const out = reply && E.cleanAssist(def, answers, ask, reply, related);
    if (out && out.suggestions.length) return out;
  }
  return E.assistLocal(def, answers, ask, related);
};

// AI write-up of a tool's deterministic findings (Day 5 Decision Rights analysis). Returns the
// cleaned text for the member's saved findings; the tool stores it with their answers. Without a key
// (or if AI fails) it answers 409 and the tool shows its own written analysis.
routes['POST day/:n/tool/synthesize'] = async ({ sql, req, now, params }) => {
  const a = await memberDay(sql, req, now, params.n);
  const E = a.tool.engine;
  if (!E.synthesisPrompt) throw new HttpError(404, 'not_found', 'This tool doesn’t offer an AI summary.');
  if (!ai.available() || req.soPreview) throw new HttpError(409, 'ai_unavailable', 'AI summaries aren’t turned on.');
  const row = await loadRow(sql, a);
  const milestone = !!(a.tool.manifest && a.tool.manifest.kind === 'milestone');
  if (!row && !milestone) throw new HttpError(400, 'invalid_input', 'Save your work first.');
  const def = defFor(a.tool, row ? row.tool_version : a.tool.current_version);
  const related = await relatedFor(sql, a);
  const saved = row ? row.answers : {};
  const prompt = E.synthesisPrompt(def, saved, related);
  if (!prompt) throw new HttpError(400, 'invalid_input', 'There’s nothing to summarize yet.');
  try { await H.rateLimit(sql, `assist:${a.user.id}`, 60, 3600); } catch (e) { if (e.code === 'rate_limited') throw new HttpError(409, 'ai_unavailable', 'AI summaries are paused for a bit.'); throw e; }
  const reply = await ai.structured(prompt);
  const out = reply && E.cleanSynthesis(def, saved, related, reply);
  if (!out) throw new HttpError(409, 'ai_unavailable', 'The AI summary didn’t come through. Your written analysis is below.');
  return out;
};

// Optional focus gap, chosen from the member's flagged items after submission.
routes['PUT day/:n/tool/focus'] = async ({ sql, req, now, params }) => {
  const a = await memberDay(sql, req, now, params.n);
  const b = H.body(req);
  if (!a.tool.engine.validFocus) throw new HttpError(404, 'not_found', 'This tool doesn’t have a focus choice.');
  const row = await loadRow(sql, a);
  if (!row || !row.submitted_at) throw new HttpError(409, 'not_submitted', 'See your results first, then choose a focus.');
  const def = defFor(a.tool, row.tool_version);
  const focus = a.tool.engine.validFocus(def, row.answers, b.focus_gap === undefined ? null : b.focus_gap);
  if (focus === false) throw new HttpError(400, 'invalid_focus', 'Choose one of the gaps flagged in your results.');
  const out = (await sql`update so_tool_assignments set focus_gap = ${focus ? sql.json(focus) : null}, updated_at = now()
                         where id = ${row.id} returning *`)[0];
  return stateOut(out, a.tool);
};

// The member's tools across all unlocked days (Library → My Tools).
routes['GET tools'] = async ({ sql, req, now }) => {
  const user = await requireUser(req);
  const ctx = await C.memberContext(sql, user, now);
  const days = await sql`select * from so_days where cohort_id = ${ctx.cohort.id} and tool_id is not null order by day_number`;
  const rows = req.soPreview ? [] : await sql`select * from so_tool_assignments where user_id = ${user.id} and cohort_id = ${ctx.cohort.id}`;
  const out = [];
  for (const d of days) {
    if (C.dayState(ctx.cohort, d, now) !== 'available') continue;
    const tool = toolkit.get(d.tool_id);
    if (!tool) continue;
    const row = (cohortScoped(tool) ? rows.filter(r => r.tool_id === storageId(tool)).sort((x, y) => y.updated_at - x.updated_at)[0]
      : rows.find(r => r.day_id === d.id && r.tool_id === tool.id)) || null;
    out.push({ day_number: d.day_number, day_title: d.title, ...cardOut(row, tool, defFor(tool, row ? row.tool_version : tool.current_version)) });
  }
  return { tools: out };
};

// Used by the day component and the calendar.
async function dayToolCard(sql, cohort, day, userId) {
  const tool = day.tool_id ? toolkit.get(day.tool_id) : null;
  if (!tool) return null;
  const row = !userId ? null : cohortScoped(tool)
    ? (await sql`select * from so_tool_assignments where user_id = ${userId} and cohort_id = ${cohort.id} and tool_id = ${storageId(tool)} order by updated_at desc limit 1`)[0] || null
    : (await sql`select * from so_tool_assignments where user_id = ${userId} and cohort_id = ${cohort.id} and day_id = ${day.id} and tool_id = ${tool.id}`)[0] || null;
  const def = defFor(tool, row ? row.tool_version : tool.current_version);
  const card = cardOut(row, tool, def);
  // A tool can also teach on the day page itself, under the guidance (Day 8's Systems Explorer).
  // It shows the same taxonomy as the tool, from the current definition; nothing is saved.
  const embed = tool.manifest && tool.manifest.embed;
  if (embed && tool.engine.explorerData) card.embed = { kind: embed, data: tool.engine.explorerData(toolkit.definition(tool.id)) };
  return card;
}

// ------------------------------------------------------------------- admin
// The Smooth Operators day each tool is built for, so the admin picker can be numbered to match the days.
const TOOL_DAYS = { 'operations-audit': 1, 'business-function-map': 2, 'leadership-standards': 3, 'role-architect': 4, 'decision-rights': 5,
  'working-standards': 6, 'architecture-blueprint': 7, 'operational-systems-audit': 8, 'tech-model-canvas': 9, 'business-process-mapper': 10, 'sop-builder': 11,
  'team-operating-system': 12, 'hiring-onboarding': 13, 'business-systems-plan': 14,
  'goals-kpis': 15, 'business-performance': 16, 'team-performance': 17, 'business-scorecards': 18, 'decision-loop': 19, 'operating-playbook': 21 };
routes['GET admin/tools'] = async ({ sql, req }) => {
  await requireAdmin(req, sql, 'view');
  const day = t => (Object.prototype.hasOwnProperty.call(TOOL_DAYS, t.id) ? TOOL_DAYS[t.id] : null);
  return { tools: toolkit.list().map(t => Object.assign(t, { day: day(t) })).sort((a, b) => (a.day || 99) - (b.day || 99) || a.title.localeCompare(b.title)) };
};

// Read-only responses for a member's admin profile, each with the definition version they used.
routes['GET admin/members/:id/tools'] = async ({ sql, req, query, params }) => {
  await requireAdmin(req, sql, 'view');
  const userId = H.uuid(params.id, 'member');
  const cohort = query.cohort && /^[0-9a-f-]{36}$/i.test(query.cohort)
    ? (await sql`select * from so_cohorts where id = ${query.cohort}`)[0] || await C.loadCohort(sql) : await C.loadCohort(sql);
  const rows = await sql`select a.*, d.day_number, d.title as day_title from so_tool_assignments a join so_days d on d.id = a.day_id
                         where a.user_id = ${userId} and a.cohort_id = ${cohort.id} order by d.day_number, a.created_at`;
  return {
    timezone: cohort.timezone,
    tools: rows.map(r => {
      const tool = toolkit.get(r.tool_id);
      return { day_number: r.day_number, day_title: r.day_title, title: tool ? defFor(tool, r.tool_version).title : r.tool_id,
        definition: tool ? defFor(tool, r.tool_version) : null, context: r.context, response: stateOut(r, tool || { id: r.tool_id, current_version: r.tool_version }) };
    }),
  };
};

// Public trial pages (e.g. omibell.com/huedtrial) let a prospect try one tool with nothing saved.
// Only the tools listed here are served without signing in.
const TRIAL_TOOLS = new Set(['business-function-map']);
routes['GET trial/tools/:id'] = async ({ params }) => {
  if (!TRIAL_TOOLS.has(params.id)) throw new HttpError(404, 'not_found', 'This tool isn’t available as a trial.');
  const t = toolkit.get(params.id);
  return { id: t.id, title: t.title, version: t.current_version, definition: toolkit.definition(t.id), context: CONTEXT };
};

module.exports = { routes, dayToolCard, CONTEXT };
