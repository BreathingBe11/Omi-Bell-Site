'use strict';
// Shared data for the Week One Business Architecture Blueprint and later tools.
// The Blueprint isn't built yet; this is the interface it (and Week 2 SOPs and
// Week 3 scorecards) will read, so members never re-enter the same information.
// Source of truth: the member's saved Business Function Map (no copies).

const C = require('./core');
const toolkit = require('../toolkit');
const { requireUser } = require('./identity');

// The Business Structure section: objective, both maps, metrics, analysis,
// recommendations and the commitment. Null until the member has started a map.
async function businessStructure(sql, userId, cohortId) {
  const tool = toolkit.get('business-function-map');
  if (!tool) return null;
  const r = (await sql`select * from so_tool_assignments where user_id = ${userId} and cohort_id = ${cohortId}
                       and tool_id = 'business-function-map' order by (submitted_at is not null) desc, updated_at desc limit 1`)[0];
  if (!r) return null;
  const def = toolkit.definition(tool.id, r.tool_version);
  return Object.assign(tool.engine.blueprintSection(def, r.answers, r.results), {
    status: r.status, completed_at: r.submitted_at, updated_at: r.updated_at,
    analysis_generated_at: r.results && r.results.generated_at ? r.results.generated_at : null,
  });
}

// Just the business functions with stable IDs, for tools that attach SOPs, roles or metrics to them.
async function businessFunctions(sql, userId, cohortId) {
  const s = await businessStructure(sql, userId, cohortId);
  return s ? s.functions.map(f => ({ id: f.id, name: f.name, current_owner: f.current.owner_label, next_owner: f.next.owner_label })) : [];
}

// The Leadership & Culture Standards (Day 3): philosophy, commitments, expectations,
// values with behavioral standards, and principles. The private analysis is not included.
async function leadershipStandards(sql, userId, cohortId) {
  const tool = toolkit.get('leadership-standards');
  if (!tool) return null;
  const r = (await sql`select * from so_tool_assignments where user_id = ${userId} and cohort_id = ${cohortId}
                       and tool_id = 'leadership-standards' order by (submitted_at is not null) desc, updated_at desc limit 1`)[0];
  if (!r) return null;
  const def = toolkit.definition(tool.id, r.tool_version);
  const i = (await sql`select business_name from so_intakes where user_id = ${userId} and cohort_id = ${cohortId} order by created_at desc limit 1`.catch(() => []))[0];
  return Object.assign(tool.engine.blueprintSection(def, r.answers, r.results, i ? { business_name: i.business_name } : null), {
    status: r.status, completed_at: r.submitted_at, updated_at: r.updated_at,
  });
}

// Role Blueprints (Day 4, Role Architect): every role with stable role, outcome, responsibility and
// standard IDs, for Decision Rights and RACI (Day 5), SOPs (Week 2), scorecards (Week 3) and hiring
// tools. Archived roles stay listed (flagged) so references never break. No private analysis.
async function roleBlueprints(sql, userId, cohortId) {
  const tool = toolkit.get('role-architect');
  if (!tool) return null;
  const r = (await sql`select * from so_tool_assignments where user_id = ${userId} and cohort_id = ${cohortId}
                       and tool_id = 'role-architect' order by (submitted_at is not null) desc, updated_at desc limit 1`)[0];
  if (!r) return null;
  const def = toolkit.definition(tool.id, r.tool_version);
  const functions = await businessFunctions(sql, userId, cohortId);
  return Object.assign(tool.engine.blueprintSection(def, r.answers, r.results, functions.length ? { map_functions: functions } : null), {
    status: r.status, completed_at: r.submitted_at, updated_at: r.updated_at,
  });
}

// Day 6: Company Working Standards, each with a stable ID and structured fields, for the Day 7
// Blueprint, Week 2 systems and Week 3 scorecards.
async function workingStandards(sql, userId, cohortId) {
  const tool = toolkit.get('working-standards');
  if (!tool) return null;
  const r = (await sql`select * from so_tool_assignments where user_id = ${userId} and cohort_id = ${cohortId}
                       and tool_id = 'working-standards' order by (submitted_at is not null) desc, updated_at desc limit 1`)[0];
  if (!r) return null;
  const def = toolkit.definition(tool.id, r.tool_version);
  const rb = await roleBlueprints(sql, userId, cohortId);
  const i = (await sql`select business_name from so_intakes where user_id = ${userId} and cohort_id = ${cohortId} order by created_at desc limit 1`.catch(() => []))[0];
  const related = { business_name: i ? i.business_name : null, roles: rb ? rb.roles.filter(x => !x.archived).map(x => ({ id: x.id, title: x.title, arrangement: x.arrangement, status: x.status })) : [] };
  return Object.assign(tool.engine.blueprintSection(def, r.answers, r.results, related), { status: r.status, completed_at: r.submitted_at, updated_at: r.updated_at });
}

const routes = {};
routes['GET blueprint/working-standards'] = async ({ sql, req, now }) => {
  const user = await requireUser(req);
  const ctx = await C.memberContext(sql, user, now);
  return { working_standards: req.soPreview ? null : await workingStandards(sql, user.id, ctx.cohort.id) };
};
// Day 5: the Decision Rights Matrix, written decision standards, RACI Matrix, the member's
// own analysis and chosen improvement (the same saved Role Architect, by stable IDs).
routes['GET blueprint/decision-rights'] = async ({ sql, req, now }) => {
  const user = await requireUser(req);
  const ctx = await C.memberContext(sql, user, now);
  const rb = req.soPreview ? null : await roleBlueprints(sql, user.id, ctx.cohort.id);
  return { decision_rights: rb ? { decision_rights: rb.decision_rights, raci: rb.raci, analysis: rb.private_analysis, roles: rb.roles.map(r => ({ id: r.id, title: r.title, archived: r.archived })) } : null };
};
routes['GET blueprint/role-blueprints'] = async ({ sql, req, now }) => {
  const user = await requireUser(req);
  const ctx = await C.memberContext(sql, user, now);
  return { role_blueprints: req.soPreview ? null : await roleBlueprints(sql, user.id, ctx.cohort.id) };
};
routes['GET blueprint/leadership-standards'] = async ({ sql, req, now }) => {
  const user = await requireUser(req);
  const ctx = await C.memberContext(sql, user, now);
  return { leadership_standards: req.soPreview ? null : await leadershipStandards(sql, user.id, ctx.cohort.id) };
};
routes['GET blueprint/business-structure'] = async ({ sql, req, now }) => {
  const user = await requireUser(req);
  const ctx = await C.memberContext(sql, user, now);
  return { business_structure: req.soPreview ? null : await businessStructure(sql, user.id, ctx.cohort.id) };
};

module.exports = { routes, businessStructure, businessFunctions, leadershipStandards, roleBlueprints, workingStandards };
