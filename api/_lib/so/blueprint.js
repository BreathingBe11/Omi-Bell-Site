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

const routes = {};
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

module.exports = { routes, businessStructure, businessFunctions, leadershipStandards };
