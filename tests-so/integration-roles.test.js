'use strict';
// Role Architect on Day 4: Role Blueprints saved as one living assignment, one finished
// blueprint completes the tool, Day 2 functions and Day 1/3 context feed it, suggestions
// come from AI (when a key is set) or the library, and the Blueprint interface exposes stable IDs.
const test = require('node:test');
const assert = require('node:assert/strict');
const { boot } = require('./support/harness');
const RE = require('../api/_lib/toolkit/role-architect/engine.js');
const rdef = require('../api/_lib/toolkit/role-architect/definition.v1.json');
const ME = require('../api/_lib/toolkit/business-function-map/engine.js');
const mdef = require('../api/_lib/toolkit/business-function-map/definition.v1.json');
const LE = require('../api/_lib/toolkit/leadership-standards/engine.js');
const ldef = require('../api/_lib/toolkit/leadership-standards/definition.v1.json');

let h;
test.before(async () => {
  delete process.env.ANTHROPIC_API_KEY;
  h = await boot();
  await h.setLiveDay(4);
  await h.sql`update so_days set status = 'published', is_sample = false, preview_published = true, published_at = now() where day_number <= 4`;
  await h.sql`update so_days set tool_id = 'business-function-map' where day_number = 2`;
  await h.sql`update so_days set tool_id = 'leadership-standards' where day_number = 3`;
  await h.sql`update so_days set tool_id = 'role-architect' where day_number = 4`;
});
test.after(async () => { delete process.env.ANTHROPIC_API_KEY; delete process.env.ANTHROPIC_BASE_URL; await h.close(); });

const T0 = '2026-12-01T10:00:00.000Z';
function role(over) {
  return Object.assign({ id: 'r_fin001', title: 'Finance Manager', function_ids: ['finance'], owner_name: 'Dana', arrangement: 'employee', status: 'current',
    purpose: 'The Finance Manager exists to maintain the financial integrity and operational stability of the business.',
    outcomes: [{ id: 'o_pay001', text: 'Employees are paid accurately and on time.' }],
    responsibilities: [{ id: 'p_a00001', text: 'Process payroll.', outcome_ids: ['o_pay001'] }],
    standards: [{ id: 's_a00001', text: 'Payroll is processed by the established deadline.', outcome_id: 'o_pay001' }],
    relations: [], step: 'review', completed_at: T0, created_at: T0, updated_at: T0 }, over || {});
}

test('one finished Role Blueprint completes the tool; Day 4 completes by button; stays editable with large answers', async () => {
  const m = await h.enroll('roles-a@example.com');
  let r = await h.api('GET', 'day/4/tool', { token: m.token });
  assert.equal(r.status, 200);
  assert.equal(r.body.definition.id, 'role-architect');
  assert.equal(r.body.day_completion, 'button');
  assert.equal(r.body.related, null, 'no earlier tools: nothing invented');
  r = await h.api('PUT', 'day/4/tool', { token: m.token, body: { answers: { roles: [role({ completed_at: null, standards: [] })] } } });
  assert.equal(r.body.status, 'in_progress');
  assert.equal(r.body.answers.roles[0].id, 'r_fin001', 'stable IDs kept');
  const inc = await h.api('POST', 'day/4/tool/submit', { token: m.token, body: { answers: { roles: [role({ completed_at: null })] } } });
  assert.equal(inc.status, 400);
  const s = await h.api('POST', 'day/4/tool/submit', { token: m.token, body: { answers: { roles: [role()] } } });
  assert.equal(s.status, 200, JSON.stringify(s.body));
  assert.equal(s.body.status, 'completed');
  assert.deepEqual(s.body.results.completed_role_ids, ['r_fin001']);
  assert.equal((await h.api('GET', 'day/4', { token: m.token })).body.day.progress.completed_at, null, 'the Complete Day button completes the day');
  assert.equal((await h.api('POST', 'progress/4', { token: m.token, body: { completed: true } })).status, 200);
  assert.equal((await h.api('GET', 'day/4/tool', { token: m.token })).body.day_completed, true);
  // Many roles with long text fit (more than the default 20,000 characters).
  const many = [role()].concat(Array.from({ length: 12 }, (_, i) => role({ id: `r_more${String(i).padStart(2, '0')}`, completed_at: null, title: `Role ${i}`, purpose: 'x'.repeat(790),
    outcomes: Array.from({ length: 6 }, (_, j) => ({ id: `o_m${i}x${j}a`, text: 'An outcome statement that is reasonably long and written as a result. '.repeat(3) })) })));
  assert.ok(JSON.stringify({ roles: many }).length > 20000);
  const big = await h.api('PUT', 'day/4/tool', { token: m.token, body: { answers: { roles: many } } });
  assert.equal(big.status, 200);
  assert.equal(big.body.status, 'completed');
  assert.equal(big.body.results.summary.total, 13);
  const huge = await h.api('PUT', 'day/4/tool', { token: m.token, body: { answers: { roles: many, pad: 'x'.repeat(260000) } } });
  assert.equal(huge.status, 400);
  // Library card shows the count.
  assert.equal((await h.api('GET', 'tools', { token: m.token })).body.tools.find(t => t.id === 'role-architect').profile, '1 Role Blueprint');
  // Blueprint interface: stable IDs for Day 5, SOPs, scorecards; no private analysis.
  const bp = (await h.api('GET', 'blueprint/role-blueprints', { token: m.token })).body.role_blueprints;
  assert.equal(bp.roles[0].id, 'r_fin001');
  assert.equal(bp.roles[0].outcomes[0].id, 'o_pay001');
  assert.equal(bp.roles[0].responsibilities[0].outcome_ids[0], 'o_pay001');
  assert.ok(['clearly_defined', 'taking_shape', 'needs_definition'].includes(bp.roles[0].clarity));
  assert.ok(!/reveals|friction|next_move/.test(JSON.stringify(bp)));
});

test('Day 2 functions, Day 3 philosophy and the application reach the tool; suggestions fall back to the library without a key', async () => {
  const m = await h.enroll('roles-b@example.com');
  const c = await h.cohort();
  await h.sql`insert into so_intakes (user_id, cohort_id, first_name, last_name, business_name, phone, address_line1, city, state, postal_code)
              values (${m.user.id}, ${c.id}, 'Lee', 'Owner', 'Bright Path Studio', '5555550100', '1 Main', 'Oakland', 'CA', '94612')`;
  const map = ME.normalize(mdef, { objective: { ids: ['grow'] } });
  map.functions.forEach(f => { f.current.owner = f.id === 'finance' ? 'contractor' : 'me'; f.current.person = f.id === 'finance' ? 'Ana' : ''; });
  await h.api('PUT', 'day/2/tool', { token: m.token, body: { answers: map } });
  const la = LE.normalize(ldef, { q: { decisions: { current: 'approval', ideal: 'within_role' }, mistakes: { current: 'correct_myself', ideal: 'propose_solution' }, delegation: { current: 'closely_involved', ideal: 'transfer_authority' },
    communication: { current: ['as_needed'], ideal: ['written'] }, accountability: { current: 'take_over', ideal: 'examine_clarity' }, conflict: { current: 'direct', ideal: 'direct' }, pressure: { current: 'more_involved', ideal: 'consult_closest' } },
    commitments: { ids: ['clear_direction'] }, expectations: { ids: ['ownership'] }, intention: { can: 'serve clients', without: 'approve every decision' }, values: [{ id: 'accountability' }, { id: 'trust' }, { id: 'c_joy', name: 'Joy' }] });
  la.philosophy.approved = true; la.values.forEach(v => { v.definition_approved = true; v.standards.approved = true; });
  assert.equal((await h.api('POST', 'day/3/tool/submit', { token: m.token, body: { answers: la } })).status, 200);
  const g = await h.api('GET', 'day/4/tool', { token: m.token });
  assert.equal(g.body.related.business_name, 'Bright Path Studio');
  const fin = g.body.related.map_functions.find(f => f.id === 'finance');
  assert.deepEqual([fin.name, fin.current.owner, fin.current.person], ['Finance', 'contractor', 'Ana']);
  assert.ok(g.body.related.leadership.philosophy.length > 20);
  assert.deepEqual(g.body.related.leadership.values.slice(0, 2), ['Accountability', 'Trust']);
  // A role created from the map function, saved, then suggestions (no AI key → library).
  const fromMap = RE.roleFromFunction(rdef, fin);
  assert.deepEqual([fromMap.arrangement, fromMap.owner_name], ['contractor', 'Ana']);
  await h.api('PUT', 'day/4/tool', { token: m.token, body: { answers: { roles: [fromMap] } } });
  const sug = await h.api('POST', 'day/4/tool/assist', { token: m.token, body: { action: 'write', step: 'outcomes', role_id: fromMap.id } });
  assert.equal(sug.status, 200);
  assert.equal(sug.body.source, 'library');
  assert.ok(sug.body.suggestions.some(s => s.text === 'Employees and contractors are paid accurately and on time.'));
  assert.equal((await h.api('POST', 'day/4/tool/assist', { token: m.token, body: { action: 'write', step: 'outcomes', role_id: 'r_notmine' } })).status, 400);
  assert.equal((await h.api('POST', 'day/4/tool/assist', { token: m.token, body: { action: 'delete', step: 'outcomes', role_id: fromMap.id } })).status, 400);
  // Suggestions never change saved answers.
  assert.equal((await h.api('GET', 'day/4/tool', { token: m.token })).body.state.answers.roles[0].outcomes.length, 0);
});

test('AI suggestions when a key is set: only the member’s own context is sent; replies are cleaned; failures fall back', async () => {
  process.env.ANTHROPIC_API_KEY = 'sk-ant-test';
  process.env.ANTHROPIC_BASE_URL = h.mocks.base;
  const m = await h.enroll('roles-c@example.com');
  await h.api('PUT', 'day/4/tool', { token: m.token, body: { answers: { roles: [role({ completed_at: null }), role({ id: 'r_sal001', title: 'Sales Lead', completed_at: null })] } } });
  h.mocks.state.aiCalls.length = 0;
  h.mocks.state.aiReply = { note: 'Here are some ideas.', suggestions: [
    { text: 'Review payroll records before each run.', replaces: '', outcome_ids: ['o_pay001', 'o_fake99'], relation_role_id: '', relation_kind: '' },
    { text: 'Verify hours [weekly].', replaces: 'p_unknown', outcome_ids: [], relation_role_id: '', relation_kind: '' }] };
  const r = await h.api('POST', 'day/4/tool/assist', { token: m.token, body: { action: 'missing', step: 'responsibilities', role_id: 'r_fin001' } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.source, 'ai');
  assert.deepEqual(r.body.suggestions, [{ text: 'Review payroll records before each run.', outcome_ids: ['o_pay001'] }, { text: 'Verify hours [weekly].', placeholder: true }]);
  assert.equal(h.mocks.state.aiCalls.length, 1);
  const call = h.mocks.state.aiCalls[0];
  assert.equal(call.body.model, 'claude-opus-5-5');
  assert.equal(call.body.output_config.format.type, 'json_schema');
  assert.equal(call.body.fallbacks, 'default');
  const sent = JSON.stringify(call.body);
  assert.ok(sent.includes('Finance Manager') && sent.includes('Sales Lead'));
  assert.ok(!sent.includes('roles-c@example.com'), 'no email or account details');
  // Failure → the library answers instead.
  h.mocks.state.aiMode = 'fail';
  const f = await h.api('POST', 'day/4/tool/assist', { token: m.token, body: { action: 'write', step: 'outcomes', role_id: 'r_fin001' } });
  assert.equal(f.status, 200);
  assert.equal(f.body.source, 'library');
  h.mocks.state.aiMode = 'ok'; h.mocks.state.aiReply = null;
  delete process.env.ANTHROPIC_API_KEY;
});

test('authorization and member view', async () => {
  const m = await h.enroll('roles-d@example.com');
  await h.api('PUT', 'day/4/tool', { token: m.token, body: { answers: { roles: [role()] } } });
  const other = await h.enroll('roles-e@example.com');
  assert.equal((await h.api('GET', 'day/4/tool', { token: other.token })).body.state.answers.roles.length, 0);
  assert.equal((await h.api('GET', 'blueprint/role-blueprints', { token: other.token })).body.role_blueprints, null);
  assert.equal((await h.api('POST', 'day/4/tool/assist', { token: other.token, body: { action: 'write', step: 'outcomes', role_id: 'r_fin001' } })).status, 400);
  const adm = await h.api('GET', `admin/members/${m.user.id}/tools`, { token: h.adminToken });
  assert.equal(adm.body.tools.find(t => t.response.tool_id === 'role-architect').definition.id, 'role-architect');
  const pv = { 'X-SO-Preview': '1' };
  assert.equal((await h.api('GET', 'day/4/tool', { token: h.adminToken, headers: pv })).status, 200);
  assert.equal((await h.api('PUT', 'day/4/tool', { token: h.adminToken, headers: pv, body: { answers: {} } })).status, 409);
  assert.equal((await h.api('POST', 'day/4/tool/assist', { token: h.adminToken, headers: pv, body: { action: 'write', step: 'outcomes', role_id: 'r_fin001' } })).status, 409);
  assert.equal((await h.api('POST', 'day/4/tool/assist', { body: { action: 'write', step: 'outcomes', role_id: 'r_fin001' } })).status, 401);
});
