'use strict';
// Architecture (Smooth Operators):
//   Data collection: Operations Audit · Business Function Map · Leadership Philosophy · Role Architect
//                    · Decision Rights · Working Standards · Operational Systems Audit (Day 8)
//     ↓
//   Business Profile: persistent, connected, cumulative; the single source of truth for each business
//     ↓
//   Generated deliverables: Week 1 Business Architecture Blueprint · Week 2 Systems Plan
//                           · Week 3 Business Scorecards → the Business Operating Playbook
//
// The Business Profile: one structured record per member and cohort that brings together every
// foundational choice they make in the Reset, so Day 7's Business Architecture Blueprint (and Week 2
// systems, Week 3 scorecards) can read a single source instead of each tool separately.
//
// It is assembled live from each tool's saved work (the sources of truth), so it never goes stale or
// disagrees with what the member entered, and nothing is copied or re-entered. Every record keeps the
// stable IDs its tool gave it (functions, roles, outcomes, decisions, standards).
//
// `shareable` holds what can go into a team-facing document; `private` holds the member's own analyses.

const C = require('./core');
const H = require('./http');
const toolkit = require('../toolkit');
const { requireUser, requireAdmin } = require('./identity');
const BP = require('./blueprint');

const PROFILE_VERSION = 1;

async function latest(sql, userId, cohortId, toolId) {
  return (await sql`select a.*, d.day_number from so_tool_assignments a left join so_days d on d.id = a.day_id
                    where a.user_id = ${userId} and a.cohort_id = ${cohortId} and a.tool_id = ${toolId}
                    order by (a.submitted_at is not null) desc, a.updated_at desc limit 1`)[0] || null;
}
const meta = r => (r ? { status: r.status, completed_at: r.submitted_at || null, updated_at: r.updated_at } : { status: 'not_started', completed_at: null, updated_at: null });

async function operationsAudit(sql, userId, cohortId) {
  const tool = toolkit.get('operations-audit');
  const r = tool && await latest(sql, userId, cohortId, 'operations-audit');
  if (!r || !r.submitted_at) return { ...meta(r), profile: null, gaps: [], strengths: [] };
  const def = toolkit.definition('operations-audit', r.tool_version);
  const a = tool.engine.normalize(def, r.answers);
  return { ...meta(r), profile: r.results && r.results.profile ? r.results.profile.name : null,
    // Checklist items already in place (answered "yes"), as strengths to build on.
    strengths: tool.engine.checklistItems(def).filter(i => a.checklist[i.id] === 'yes').map(i => i.label),
    gaps: tool.engine.gaps(def, r.answers).map(g => ({ ref: g.ref, label: g.label, area: g.area, severity: g.severity })) };
}

// Day 8: the systems inventory, statuses and the priority system the member chose (Week 2 tools build on it).
async function operationalSystems(sql, userId, cohortId) {
  const tool = toolkit.get('operational-systems-audit');
  const r = tool && await latest(sql, userId, cohortId, 'operational-systems-audit');
  if (!r) return null;
  const def = toolkit.definition('operational-systems-audit', r.tool_version);
  if (!def) return null;
  const s = tool.engine.profileSection(def, r.answers, null);
  return { ...meta(r), ...s };
}

// Day 9: the member's technology (tech stack, connections, plan). Computed after the rest of the profile so role and
// function names resolve; Day 10+ read shareable.technology.
async function technologyRow(sql, userId, cohortId) {
  const tool = toolkit.get('tech-model-canvas');
  const r = tool && await latest(sql, userId, cohortId, 'tech-model-canvas');
  if (!r) return null;
  const def = toolkit.definition('tech-model-canvas', r.tool_version);
  return def ? { r, def, tool } : null;
}

// Day 10: the member's process maps and their committed improvement. Computed last (it reads roles, decision rights,
// standards, systems and technology from the profile); Day 11+ and the Week Two plan read shareable.processes.
async function processRow(sql, userId, cohortId) {
  const tool = toolkit.get('business-process-mapper');
  const r = tool && await latest(sql, userId, cohortId, 'business-process-mapper');
  if (!r) return null;
  const def = toolkit.definition('business-process-mapper', r.tool_version);
  return def ? { r, def, tool } : null;
}

// Day 11: the member's SOP library. Computed after processes (it reads them to see what still needs documenting);
// the Week Two Business Systems Plan reads shareable.sops.
async function sopRow(sql, userId, cohortId) {
  const tool = toolkit.get('sop-builder');
  const r = tool && await latest(sql, userId, cohortId, 'sop-builder');
  if (!r) return null;
  const def = toolkit.definition('sop-builder', r.tool_version);
  return def ? { r, def, tool } : null;
}

// Day 12: the member's Team Operating System. Computed last (it reads roles, decision rights, technology, processes and SOPs);
// only what the member saved to their profile is shared (the tool keeps that snapshot). The Week Two plan reads
// shareable.team_operating_system; the private review stays in private.team_operating_system_analysis.
async function teamRow(sql, userId, cohortId) {
  const tool = toolkit.get('team-operating-system');
  const r = tool && await latest(sql, userId, cohortId, 'team-operating-system');
  if (!r) return null;
  const def = toolkit.definition('team-operating-system', r.tool_version);
  return def ? { r, def, tool } : null;
}

// Day 13: the member's Hiring & Onboarding plans. Computed after Day 12 (it reads roles, decisions, SOPs and the team).
// Only each plan's published snapshot is shared (shareable.hiring_onboarding); readiness and gaps stay private.
async function hiringRow(sql, userId, cohortId) {
  const tool = toolkit.get('hiring-onboarding');
  const r = tool && await latest(sql, userId, cohortId, 'hiring-onboarding');
  if (!r) return null;
  const def = toolkit.definition('hiring-onboarding', r.tool_version);
  return def ? { r, def, tool } : null;
}

// Day 14 (and later Week Three days): the member's Business Operating Playbook workspace, one per member and cohort.
// Shares the Implementation Roadmap and seven-day commitment (shareable.systems_plan); the stress test stays private.
const E14 = row => row.tool.engine.normalize(row.def, row.r.answers).systems;
async function playbookRow(sql, userId, cohortId) {
  const tool = toolkit.get('operating-playbook');
  const r = tool && await latest(sql, userId, cohortId, 'operating-playbook');
  if (!r) return null;
  const def = toolkit.definition('operating-playbook', r.tool_version);
  return def ? { r, def, tool } : null;
}

async function businessProfile(sql, userId, cohortId) {
  const intake = (await sql`select business_name, website_url from so_intakes where user_id = ${userId} and cohort_id = ${cohortId}
                            order by created_at desc limit 1`.catch(() => []))[0] || null;
  const [audit, structure, leadership, roles, standards, systems, techRow, procRow, sopsRow, tosRow, hobRow, opbRow] = await Promise.all([
    operationsAudit(sql, userId, cohortId),
    BP.businessStructure(sql, userId, cohortId),
    BP.leadershipStandards(sql, userId, cohortId),
    BP.roleBlueprints(sql, userId, cohortId),
    BP.workingStandards(sql, userId, cohortId),
    operationalSystems(sql, userId, cohortId),
    technologyRow(sql, userId, cohortId),
    processRow(sql, userId, cohortId),
    sopRow(sql, userId, cohortId),
    teamRow(sql, userId, cohortId),
    hiringRow(sql, userId, cohortId),
    playbookRow(sql, userId, cohortId),
  ]);
  const ra = roles || null;
  const dr = ra && ra.decision_rights ? ra.decision_rights : null;
  const days = {
    1: { title: 'Operations Audit', status: audit.status, completed_at: audit.completed_at },
    2: { title: 'Business Function Map', status: structure ? structure.status : 'not_started', completed_at: structure ? structure.completed_at : null },
    3: { title: 'Leadership & Culture Standards', status: leadership ? leadership.status : 'not_started', completed_at: leadership ? leadership.completed_at : null },
    4: { title: 'Role Blueprints', status: ra && ra.roles.some(r => r.completed) ? 'completed' : ra && ra.roles.length ? 'in_progress' : 'not_started', completed_at: ra ? ra.completed_at : null },
    5: { title: 'Decision Rights & RACI', status: dr && dr.completed_at ? 'completed' : dr && (dr.decisions.length || (ra.raci && ra.raci.activities.length)) ? 'in_progress' : 'not_started', completed_at: dr ? dr.completed_at : null },
    6: { title: 'Company Working Standards', status: standards ? standards.status : 'not_started', completed_at: standards ? standards.completed_at : null },
    8: { title: 'Operational Systems Audit', status: systems ? systems.status : 'not_started', completed_at: systems ? systems.completed_at : null },
    9: { title: 'Tech Model Canvas', status: techRow ? techRow.r.status : 'not_started', completed_at: techRow ? techRow.r.submitted_at || null : null },
    10: { title: 'Business Process Mapper', status: procRow ? procRow.r.status : 'not_started', completed_at: procRow ? procRow.r.submitted_at || null : null },
    11: { title: 'SOP Builder', status: sopsRow ? sopsRow.r.status : 'not_started', completed_at: sopsRow ? sopsRow.r.submitted_at || null : null },
    12: { title: 'Team Operating System', status: tosRow ? tosRow.r.status : 'not_started', completed_at: tosRow ? tosRow.r.submitted_at || null : null },
    13: { title: 'Hiring & Onboarding', status: hobRow ? hobRow.r.status : 'not_started', completed_at: hobRow ? hobRow.r.submitted_at || null : null },
    14: { title: 'Business Systems Plan', status: opbRow ? opbRow.tool.engine.moduleStatus(opbRow.def, opbRow.r.answers, 'systems') : 'not_started',
      completed_at: opbRow ? E14(opbRow).completed_at : null },
  };
  // Days 15–19: the Business Scorecard Builder modules of the same workspace.
  [[15, 'goals', 'Goals & KPIs'], [16, 'business', 'Business Performance'], [17, 'team', 'Team Performance'], [18, 'scorecards', 'Business Scorecards'], [19, 'decisions', 'Operator’s Decision Loop']].forEach(([d, m, title]) => {
    days[d] = { title, status: opbRow ? opbRow.tool.engine.moduleStatus(opbRow.def, opbRow.r.answers, m) : 'not_started',
      completed_at: opbRow ? (opbRow.tool.engine.normalize(opbRow.def, opbRow.r.answers).scorecards.modules[m].completed_at || null) : null };
  });
  const stamps = [audit.updated_at, structure && structure.updated_at, leadership && leadership.updated_at, ra && ra.updated_at, standards && standards.updated_at, systems && systems.updated_at, techRow && techRow.r.updated_at, procRow && procRow.r.updated_at, sopsRow && sopsRow.r.updated_at, tosRow && tosRow.r.updated_at, hobRow && hobRow.r.updated_at, opbRow && opbRow.r.updated_at].filter(Boolean).map(d => new Date(d).getTime());
  const profile = {
    profile_version: PROFILE_VERSION,
    business: { name: intake ? intake.business_name : null, website: intake ? intake.website_url || null : null,
      // Names the member typed on their Day 3 and Day 6 documents (they may prefer a shorter brand name).
      document_names: { leadership: leadership && leadership.business_name && leadership.business_name !== (intake && intake.business_name) ? leadership.business_name : null,
        standards: standards && standards.company_name ? standards.company_name : null } },
    updated_at: stamps.length ? new Date(Math.max(...stamps)).toISOString() : null,
    days,
    shareable: {
      business_structure: structure ? { objective: structure.objective, objectives: structure.objectives, functions: structure.functions, commitment: structure.commitment } : null,
      leadership: leadership ? { title: leadership.title, philosophy: leadership.philosophy, commitments: leadership.commitments, expectations: leadership.expectations,
        values: leadership.values, decision_principles: leadership.decision_principles, comm_principles: leadership.comm_principles } : null,
      roles: ra ? ra.roles.map(r => ({ id: r.id, title: r.title, archived: r.archived, completed: r.completed, status: r.status, arrangement: r.arrangement, owner_name: r.owner_name,
        reports_to_role_id: r.reports_to_role_id, functions: r.functions, purpose: r.purpose, outcomes: r.outcomes, responsibilities: r.responsibilities, standards: r.standards, relations: r.relations })) : [],
      decision_rights: dr ? { decisions: dr.decisions.filter(d => d.complete && d.approved).map(d => ({ id: d.id, name: d.name, function_id: d.function_id, role_id: d.role_id, level: d.level,
        approver: d.approver, boundary: d.boundary, threshold_amount: d.threshold_amount, escalate_when: d.escalate_when, escalate_to: d.escalate_to, state: d.state, standard: d.standard })),
        raci: ra.raci } : null,
      working_standards: standards ? { standards: standards.standards.map(({ criteria, definition_status, ...x }) => x), priorities: standards.priorities } : null,
      // Day 8: systems by status and the one system the member chose to prioritize.
      operational_systems: systems ? systems.shareable : null,
      // Day 9: technologies, connections, manual flows, costs, the accepted plan and the immediate action.
      technology: null,
      // Day 10: process maps (current and proposed future state), the committed improvement, SOP-ready outlines.
      processes: null,
      // Day 11: the SOP library, documented and undocumented processes, priorities, functions and technology in use.
      sops: null,
      // Day 12: the saved Team Operating System (team, protocols, boundaries, rhythm, accountability, escalation, commitment).
      team_operating_system: null,
      // Day 13: published hiring & onboarding plans (role, capacity need, playbook, scorecard basis), planned roles, templates.
      hiring_onboarding: null,
      // Day 14: the Implementation Roadmap and seven-day commitment.
      systems_plan: null,
      // Days 15–19: goals, KPIs (targets, target history, latest result, status), review rhythm and the Leadership Decision Log.
      scorecards: null,
      // Day 21: the final 30-day commitment and playbook review date.
      playbook: null,
    },
    private: {
      operations_audit: audit,
      business_structure_analysis: structure ? { metrics: structure.metrics, analysis: structure.analysis, recommendations: structure.recommendations } : null,
      role_clarity: ra ? ra.roles.map(r => ({ id: r.id, clarity: r.clarity })) : [],
      decision_analysis: ra ? ra.private_analysis : null,
      decision_improvement: dr ? dr.improvement : null,
      working_standards_analysis: standards ? { findings: standards.findings, next_actions: standards.next_actions, friction: standards.friction,
        standards: standards.standards.map(x => ({ id: x.id, definition_status: x.definition_status, criteria: x.criteria })) } : null,
      // Day 8 self-assessments and analysis (maturity, owner dependency, vulnerabilities, recommendations).
      operational_systems_analysis: systems ? systems.private : null,
      // Day 9 insights, utilization, subscriptions and metrics.
      technology_analysis: null,
      // Day 10 metrics and findings per process.
      process_analysis: null,
      // Day 11 Transferability Assessments, owner-dependent steps, outstanding improvements, Handoff Tests.
      sop_analysis: null,
      // Day 12: the private review, Meeting Efficiency Check, conflicts with Decision Rights and team stats.
      team_operating_system_analysis: null,
      // Day 13: readiness gaps and per-plan progress.
      hiring_onboarding_analysis: null,
      // Day 14: the optional stress test (a reflection, not a score).
      systems_plan_analysis: null,
    },
  };
  if (techRow) {
    const t = techRow.tool.engine.profileSection(techRow.def, techRow.r.answers, { profile });
    profile.shareable.technology = t.shareable;
    profile.private.technology_analysis = t.private;
  }
  if (procRow) {
    const x = procRow.tool.engine.profileSection(procRow.def, procRow.r.answers, { profile });
    profile.shareable.processes = x.shareable;
    profile.private.process_analysis = x.private;
  }
  if (sopsRow) {
    const x = sopsRow.tool.engine.profileSection(sopsRow.def, sopsRow.r.answers, { profile });
    profile.shareable.sops = x.shareable;
    profile.private.sop_analysis = x.private;
  }
  if (tosRow) {
    const x = tosRow.tool.engine.profileSection(tosRow.def, tosRow.r.answers, { profile });
    profile.shareable.team_operating_system = x.shareable;
    profile.private.team_operating_system_analysis = x.private;
  }
  if (hobRow) {
    const x = hobRow.tool.engine.profileSection(hobRow.def, hobRow.r.answers, { profile });
    profile.shareable.hiring_onboarding = x.shareable;
    profile.private.hiring_onboarding_analysis = x.private;
  }
  if (opbRow) {
    const x = opbRow.tool.engine.profileSection(opbRow.def, opbRow.r.answers, { profile });
    profile.shareable.systems_plan = x.shareable;
    profile.shareable.scorecards = x.scorecards || null;
    profile.shareable.playbook = x.playbook || null;
    profile.private.systems_plan_analysis = x.private;
  }
  return profile;
}

const routes = {};
routes['GET business-profile'] = async ({ sql, req, now }) => {
  const user = await requireUser(req);
  const ctx = await C.memberContext(sql, user, now);
  return { business_profile: req.soPreview ? null : await businessProfile(sql, user.id, ctx.cohort.id) };
};
// Admins can read a member's profile (read-only), like their tool answers.
routes['GET admin/members/:id/business-profile'] = async ({ sql, req, query, params }) => {
  await requireAdmin(req, sql, 'view');
  const userId = H.uuid(params.id, 'member');
  const cohort = query.cohort && /^[0-9a-f-]{36}$/i.test(query.cohort)
    ? (await sql`select * from so_cohorts where id = ${query.cohort}`)[0] || await C.loadCohort(sql) : await C.loadCohort(sql);
  return { business_profile: await businessProfile(sql, userId, cohort.id) };
};

module.exports = { routes, businessProfile, PROFILE_VERSION };
