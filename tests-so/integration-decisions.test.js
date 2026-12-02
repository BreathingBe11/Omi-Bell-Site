'use strict';
// Day 5 Decision Rights & RACI: the same saved Role Architect as Day 4 (one row per member and
// cohort), its own completion, an AI write-up of the deterministic findings, and the Blueprint interface.
const test = require('node:test');
const assert = require('node:assert/strict');
const { boot } = require('./support/harness');
const LE = require('../api/_lib/toolkit/leadership-standards/engine.js');
const ldef = require('../api/_lib/toolkit/leadership-standards/definition.v1.json');

let h;
test.before(async () => {
  delete process.env.ANTHROPIC_API_KEY;
  h = await boot();
  await h.setLiveDay(5);
  await h.sql`update so_days set status = 'published', is_sample = false, preview_published = true, published_at = now() where day_number <= 5`;
  await h.sql`update so_days set tool_id = 'leadership-standards' where day_number = 3`;
  await h.sql`update so_days set tool_id = 'role-architect' where day_number = 4`;
  await h.sql`update so_days set tool_id = 'decision-rights' where day_number = 5`;
});
test.after(async () => { delete process.env.ANTHROPIC_API_KEY; delete process.env.ANTHROPIC_BASE_URL; await h.close(); });

const T0 = '2026-12-01T10:00:00.000Z';
const R = (id, title, fn, over) => Object.assign({ id, title, function_ids: [fn], arrangement: 'employee', status: 'current', purpose: 'Exists to make sure the work is done well for the business.',
  outcomes: [{ id: `o_${id.slice(2)}`, text: `${title} work is delivered on time.` }], responsibilities: [{ id: `p_${id.slice(2)}`, text: 'Do the work.', outcome_ids: [`o_${id.slice(2)}`] }],
  standards: [{ id: `s_${id.slice(2)}`, text: 'Delivered by Friday every week.', outcome_id: `o_${id.slice(2)}` }], relations: [], completed_at: T0, created_at: T0, updated_at: T0 }, over || {});
const ROLES = [R('r_ceo001', 'CEO', 'leadership', { arrangement: 'owner', owner_name: 'Me' }), R('r_cx0001', 'Client Experience Manager', 'customer_experience')];
const D = (id, name, fn, role_id, level, over) => Object.assign({ id, name, function_id: fn, role_id, level, approved: true }, over || {});
const DECISIONS = [D('d_1x0001', 'Issue customer refunds', 'customer_experience', 'r_cx0001', 'independent', { threshold_amount: 250, boundary: 'within company policy', escalate_to: 'r_ceo001' }),
  D('d_2x0001', 'Make an exception to a client policy', 'customer_experience', 'r_cx0001', 'approval', { approver: 'r_ceo001' }),
  D('d_3x0001', 'Set quarterly priorities', 'leadership', 'r_ceo001', 'consult', { consult: ['r_cx0001'] })];
const ACTS = [1, 2, 3].map(i => ({ id: `a_${i}x0001`, name: `Activity ${i}`, function_id: 'customer_experience', cells: { r_cx0001: 'AR', r_ceo001: 'I' }, reviewed: true }));
const full = () => ({ roles: ROLES, decision_rights: { decisions: DECISIONS, analysis_reviewed_at: T0, improvement: { finding_id: 'custom', text: 'Write down the refund limit.' } }, raci: { activities: ACTS } });

test('Day 4 and Day 5 share one saved Role Architect; each day has its own completion', async () => {
  const m = await h.enroll('dr-a@example.com');
  assert.equal((await h.api('PUT', 'day/4/tool', { token: m.token, body: { answers: { roles: ROLES } } })).status, 200);
  assert.equal((await h.api('POST', 'day/4/tool/submit', { token: m.token, body: { answers: { roles: ROLES } } })).status, 200);
  const g5 = await h.api('GET', 'day/5/tool', { token: m.token });
  assert.equal(g5.status, 200);
  assert.equal(g5.body.module, 'decisions');
  assert.equal(g5.body.title, 'Decision Rights & RACI');
  assert.deepEqual(g5.body.modules.sort(), ['blueprints', 'decisions']);
  assert.equal(g5.body.day_completion, 'button');
  assert.deepEqual(g5.body.state.answers.roles.map(r => r.id), ['r_ceo001', 'r_cx0001'], 'Day 4 roles, not copies');
  assert.equal(g5.body.state.status, 'not_started', 'Day 5 has its own status');
  assert.deepEqual((await h.api('GET', 'day/4/tool', { token: m.token })).body.modules.sort(), ['blueprints', 'decisions'], 'Day 4 opens Decision Rights once Day 5 is open');
  // Save on Day 5 → visible from Day 4; still one row.
  const part = full(); part.decision_rights.improvement = null;
  const p = await h.api('PUT', 'day/5/tool', { token: m.token, body: { answers: part } });
  assert.equal(p.status, 200);
  assert.equal(p.body.status, 'in_progress');
  const g4 = await h.api('GET', 'day/4/tool', { token: m.token });
  assert.equal(g4.body.state.answers.decision_rights.decisions.length, 3);
  assert.equal(g4.body.state.status, 'completed', 'Day 4 stays complete');
  assert.equal((await h.sql`select count(*)::int n from so_tool_assignments where user_id = ${m.user.id} and tool_id = 'role-architect'`)[0].n, 1);
  // Day 5 completion requires its own minimum.
  const inc = await h.api('POST', 'day/5/tool/submit', { token: m.token, body: { answers: part } });
  assert.equal(inc.status, 400);
  assert.deepEqual(inc.body.missing.map(x => x.id), ['improvement']);
  const s = await h.api('POST', 'day/5/tool/submit', { token: m.token, body: { answers: full() } });
  assert.equal(s.status, 200, JSON.stringify(s.body));
  assert.equal(s.body.status, 'completed');
  assert.ok(s.body.answers.decision_rights.completed_at, 'completion is recorded by the server');
  assert.equal(s.body.results.decisions.defined, 3);
  assert.equal((await h.api('POST', 'progress/5', { token: m.token, body: { completed: true } })).status, 200);
  // Library: two cards, one per day, with their own labels.
  const cards = (await h.api('GET', 'tools', { token: m.token })).body.tools;
  const c4 = cards.find(t => t.day_number === 4), c5 = cards.find(t => t.day_number === 5);
  assert.equal(c4.title, 'Role Architect'); assert.equal(c4.profile, '2 Role Blueprints');
  assert.equal(c5.title, 'Decision Rights & RACI'); assert.equal(c5.status, 'completed'); assert.equal(c5.profile, '3 decision standards');
  // Blueprint interface.
  const bp = (await h.api('GET', 'blueprint/decision-rights', { token: m.token })).body.decision_rights;
  assert.equal(bp.decision_rights.standards.length, 3);
  assert.match(bp.decision_rights.standards[0].text, /may independently issue customer refunds up to \$250 within company policy/);
  assert.equal(bp.raci.activities.length, 3);
  assert.ok(bp.analysis.metrics.length >= 5);
  assert.equal(bp.decision_rights.improvement.text, 'Write down the refund limit.');
});

test('starting on Day 5 without Day 4, and existing Day 4 data is kept', async () => {
  const m = await h.enroll('dr-b@example.com');
  const g = await h.api('GET', 'day/5/tool', { token: m.token });
  assert.equal(g.body.state.status, 'not_started');
  await h.api('PUT', 'day/5/tool', { token: m.token, body: { answers: { decision_rights: { decisions: [D('d_9x0001', 'Pay vendor invoices', 'finance', 'owner', 'independent')] } } } });
  const g4 = await h.api('GET', 'day/4/tool', { token: m.token });
  assert.equal(g4.body.state.answers.decision_rights.decisions[0].role_id, 'owner', 'the business owner can hold decisions without a role');
  assert.equal(g4.body.state.status, 'not_started', 'no roles yet: Day 4 not started');
  // A Day 4 row saved before Day 5 existed is the one Day 5 opens.
  const m2 = await h.enroll('dr-c@example.com');
  const c = await h.cohort();
  const d4 = (await h.sql`select id from so_days where cohort_id = ${c.id} and day_number = 4`)[0];
  await h.sql`insert into so_tool_assignments (user_id, cohort_id, day_id, tool_id, tool_version, context, answers, status, submitted_at)
              values (${m2.user.id}, ${c.id}, ${d4.id}, 'role-architect', 1, 'reset', ${h.sql.json({ roles: ROLES })}, 'completed', now())`;
  assert.equal((await h.api('GET', 'day/5/tool', { token: m2.token })).body.state.answers.roles.length, 2);
});

test('Day 3 philosophy reaches the analysis; AI write-up only with a key, cleaned and without account details', async () => {
  const m = await h.enroll('dr-d@example.com');
  const la = LE.normalize(ldef, { q: { decisions: { current: 'approval', ideal: 'within_role' }, mistakes: { current: 'correct_myself', ideal: 'propose_solution' }, delegation: { current: 'closely_involved', ideal: 'transfer_authority' },
    communication: { current: ['as_needed'], ideal: ['written'] }, accountability: { current: 'take_over', ideal: 'examine_clarity' }, conflict: { current: 'direct', ideal: 'direct' }, pressure: { current: 'more_involved', ideal: 'consult_closest' } },
    commitments: { ids: ['clear_direction'] }, expectations: { ids: ['ownership'] }, intention: { can: 'serve clients', without: 'approve every decision' }, values: [{ id: 'accountability' }, { id: 'trust' }, { id: 'c_joy', name: 'Joy' }] });
  la.philosophy.approved = true; la.values.forEach(v => { v.definition_approved = true; v.standards.approved = true; });
  assert.equal((await h.api('POST', 'day/3/tool/submit', { token: m.token, body: { answers: la } })).status, 200);
  const central = { roles: ROLES, decision_rights: { decisions: [D('d_1x0001', 'Issue customer refunds', 'customer_experience', 'r_cx0001', 'approval', { approver: 'r_ceo001' }),
    D('d_2x0001', 'Resolve a client complaint', 'customer_experience', 'r_cx0001', 'approval', { approver: 'r_ceo001' }), D('d_3x0001', 'Set quarterly priorities', 'leadership', 'r_ceo001', 'independent')] } };
  await h.api('PUT', 'day/5/tool', { token: m.token, body: { answers: central } });
  const g = await h.api('GET', 'day/5/tool', { token: m.token });
  assert.deepEqual(g.body.related.leadership.ideal, { decisions: 'within_role', delegation: 'transfer_authority', pressure: 'consult_closest' });
  assert.equal((await h.api('POST', 'day/5/tool/synthesize', { token: m.token, body: {} })).status, 409, 'no key: the written analysis stands alone');
  process.env.ANTHROPIC_API_KEY = 'sk-ant-test';
  process.env.ANTHROPIC_BASE_URL = h.mocks.base;
  h.mocks.state.aiCalls.length = 0;
  h.mocks.state.aiReply = { summary: 'Most decisions end with you.', implications: [{ finding_id: 'approval_dependency', text: 'Refunds may wait on you.' }, { finding_id: 'made_up', text: 'x' }], recommendations: [] };
  const s = await h.api('POST', 'day/5/tool/synthesize', { token: m.token, body: {} });
  assert.equal(s.status, 200, JSON.stringify(s.body));
  assert.equal(s.body.summary, 'Most decisions end with you.');
  assert.deepEqual(s.body.implications, { approval_dependency: 'Refunds may wait on you.' });
  assert.ok(s.body.sig);
  const sent = JSON.stringify(h.mocks.state.aiCalls[0].body);
  assert.ok(sent.includes('philosophy_gap'), 'the Day 3 gap finding is part of what is summarized');
  assert.ok(!sent.includes('dr-d@example.com'));
  h.mocks.state.aiReply = null;
  delete process.env.ANTHROPIC_API_KEY;
});

test('authorization and member view', async () => {
  const m = await h.enroll('dr-e@example.com');
  await h.api('PUT', 'day/5/tool', { token: m.token, body: { answers: full() } });
  const other = await h.enroll('dr-f@example.com');
  assert.equal((await h.api('GET', 'day/5/tool', { token: other.token })).body.state.answers.decision_rights.decisions.length, 0);
  assert.equal((await h.api('GET', 'blueprint/decision-rights', { token: other.token })).body.decision_rights, null);
  const pv = { 'X-SO-Preview': '1' };
  assert.equal((await h.api('GET', 'day/5/tool', { token: h.adminToken, headers: pv })).status, 200);
  assert.equal((await h.api('PUT', 'day/5/tool', { token: h.adminToken, headers: pv, body: { answers: {} } })).status, 409);
  assert.equal((await h.api('POST', 'day/5/tool/synthesize', { token: h.adminToken, headers: pv, body: {} })).status, 409);
  const adm = await h.api('GET', 'admin/tools', { token: h.adminToken });
  assert.ok(adm.body.tools.some(t => t.id === 'decision-rights' && t.title === 'Decision Rights & RACI (Role Architect)'));
  assert.equal((await h.api('PUT', 'admin/days/5', { token: h.adminToken, body: { tool_id: 'decision-rights' } })).status, 200, 'admin can attach the Day 5 entry point');
});
