'use strict';
// Operational Systems Audit on Day 8: the Systems Explorer on the day page, connected mode (Business Profile
// suggestions and contradictions), stays editable, the chosen priority system reaches the Business Profile,
// AI wording only with a key and fact-checked, and the admin can read it.
const test = require('node:test');
const assert = require('node:assert/strict');
const { boot } = require('./support/harness');
const ME = require('../api/_lib/toolkit/business-function-map/engine.js');
const mdef = require('../api/_lib/toolkit/business-function-map/definition.v1.json');

let h;
test.before(async () => {
  delete process.env.ANTHROPIC_API_KEY;
  h = await boot();
  await h.setLiveDay(8);
  await h.sql`update so_days set status = 'published', is_sample = false, preview_published = true, published_at = now() where day_number <= 8`;
  for (const [n, t] of [[2, 'business-function-map'], [4, 'role-architect'], [5, 'decision-rights'], [8, 'operational-systems-audit']])
    await h.sql`update so_days set tool_id = ${t} where day_number = ${n}`;
});
test.after(async () => { delete process.env.ANTHROPIC_API_KEY; delete process.env.ANTHROPIC_BASE_URL; await h.close(); });

const full = (r, d, o, t, rel, extra) => Object.assign({ repeatability: r, documentation: d, ownership: o, transferability: t, reliability: rel }, extra);
const ANSWERS = () => ({
  step: 'assess',
  systems: [{ id: 'customer_service' }, { id: 'proposals' }, { id: 'returns_and_refunds' }, { id: 'bookkeeping' }, { id: 'c_grant01', area: 'finance', name: 'Grant tracking' }],
  status: { customer_service: 'informal', proposals: 'informal', returns_and_refunds: 'missing', bookkeeping: 'established', c_grant01: 'future' },
  assess: { customer_service: full(1, 0, 1, 1, 1, { dependency: 'total', frequency: 'daily', impact: 'high', hours: 6 }),
    proposals: full(1, 0, 0, 0, 1, { dependency: 'key_steps', frequency: 'weekly', impact: 'high' }), returns_and_refunds: { impact: 'moderate' } },
});
async function seedWeekOne(m) {
  const map = ME.normalize(mdef, { objective: { ids: ['grow'] } });
  map.functions.forEach(f => { f.current.owner = 'me'; });
  const cx = map.functions.find(f => f.id === 'customer_experience');
  cx.current.owner = 'team_full_time'; cx.current.person = 'Sam';
  await h.api('PUT', 'day/2/tool', { token: m.token, body: { answers: map } });
  const roles = [{ id: 'r_cx0001', title: 'Client Experience Manager', function_ids: ['customer_experience'], arrangement: 'employee', status: 'current',
    outcomes: [{ id: 'o_cx0001', text: 'Customers receive timely, accurate and helpful support.' }] }, { id: 'r_ceo001', title: 'CEO', function_ids: ['leadership'], arrangement: 'owner', status: 'current' }];
  await h.api('POST', 'day/4/tool/submit', { token: m.token, body: { answers: { roles } } });
  await h.api('PUT', 'day/5/tool', { token: m.token, body: { answers: { roles, decision_rights: { decisions: [
    { id: 'd_ref001', name: 'Issue customer refunds', function_id: 'customer_experience', role_id: 'r_cx0001', level: 'independent', approved: true, boundary: 'within policy' }] } } } });
}

test('Day 8 page carries the Systems Explorer (same taxonomy as the tool); nothing is saved by exploring', async () => {
  const m = await h.enroll('osa-a@example.com');
  const d = (await h.api('GET', 'day/8', { token: m.token })).body.day;
  assert.equal(d.tool.id, 'operational-systems-audit');
  assert.equal(d.tool.embed.kind, 'systems-explorer');
  assert.equal(d.tool.embed.data.heading, 'Explore Your Business Systems');
  assert.equal(d.tool.embed.data.areas.length, 8);
  assert.ok(d.tool.embed.data.areas[1].systems.includes('Donor stewardship'));
  assert.equal((await h.sql`select count(*)::int as n from so_tool_assignments where user_id = ${m.user.id}`)[0].n, 0);
  // Other days' cards don't carry an embed.
  await h.sql`update so_days set tool_id = 'business-function-map' where day_number = 2`;
  assert.equal((await h.api('GET', 'day/2', { token: m.token })).body.day.tool.embed, undefined);
});

test('connected mode: Week One reaches the tool; profile builds, stays editable; priority goes to the Business Profile', async () => {
  const m = await h.enroll('osa-b@example.com');
  await seedWeekOne(m);
  const g = await h.api('GET', 'day/8/tool', { token: m.token });
  assert.equal(g.status, 200);
  assert.equal(g.body.definition.id, 'operational-systems-audit');
  assert.equal(g.body.day_completion, 'button');
  const P = g.body.related.profile;
  assert.equal(P.shareable.roles[0].title, 'Client Experience Manager');
  assert.equal(P.days[8].status, 'not_started');
  // Incomplete: not sorted yet.
  const half = ANSWERS(); delete half.status.bookkeeping;
  let r = await h.api('POST', 'day/8/tool/submit', { token: m.token, body: { answers: half } });
  assert.equal(r.status, 400);
  assert.match(JSON.stringify(r.body), /"id":"sort"/);
  r = await h.api('POST', 'day/8/tool/submit', { token: m.token, body: { answers: ANSWERS() } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.status, 'completed');
  assert.equal(r.body.results.profile.name, 'Owner-Powered Operation');
  assert.deepEqual(r.body.results.counts, { missing: 1, informal: 2, established: 1, future: 1 });
  assert.deepEqual(r.body.results.priorities, ['customer_service', 'proposals', 'returns_and_refunds']);
  // Choose a priority (autosave after the profile): still editable, results regenerate.
  r = await h.api('PUT', 'day/8/tool', { token: m.token, body: { answers: Object.assign(ANSWERS(), { priority: { id: 'customer_service', chosen_at: '2027-01-11T18:00:00.000Z' } }) } });
  assert.equal(r.body.status, 'completed');
  assert.equal(r.body.answers.priority.id, 'customer_service');
  // The engine's connected analysis sees the Day 2/4/5 contradictions.
  const E = require('../api/_lib/toolkit/operational-systems-audit/engine.js');
  const x = E.analysis(g.body.definition, r.body.answers, (await h.api('GET', 'day/8/tool', { token: m.token })).body.related);
  assert.ok(x.contradictions.some(c => /On Day 2 you assigned Customer Experience to (Sam|a full-time team member), but Customer service can’t happen without you\./.test(c.text)), JSON.stringify(x.contradictions));
  assert.ok(x.contradictions.some(c => /the Client Experience Manager can decide “Issue customer refunds” without you/.test(c.text)));
  // Business Profile: shareable systems and the priority; self-ratings stay private.
  const bp = (await h.api('GET', 'business-profile', { token: m.token })).body.business_profile;
  assert.equal(bp.days[8].status, 'completed');
  assert.deepEqual(bp.shareable.operational_systems.priority_system, { id: 'customer_service', name: 'Customer service', area: 'customer', area_name: 'Customer, Client & Stakeholder Experience', status: 'informal', chosen_at: '2027-01-11T18:00:00.000Z' });
  assert.equal(bp.shareable.operational_systems.systems.length, 5);
  assert.ok(!JSON.stringify(bp.shareable).includes('repeatability'));
  assert.equal(bp.private.operational_systems_analysis.profile, 'Owner-Powered Operation');
  // Library card and day completion by button.
  assert.equal((await h.api('GET', 'tools', { token: m.token })).body.tools.find(t => t.id === 'operational-systems-audit').profile, 'Owner-Powered Operation');
  assert.equal((await h.api('POST', 'progress/8', { token: m.token, body: { completed: true } })).status, 200);
  // Admin can read it; another member can't see it.
  const t = (await h.api('GET', `admin/members/${m.user.id}/tools`, { token: h.adminToken })).body.tools.find(x2 => x2.response.tool_id === 'operational-systems-audit');
  assert.equal(t.response.answers.priority.id, 'customer_service');
  const other = await h.enroll('osa-c@example.com');
  assert.equal((await h.api('GET', 'day/8/tool', { token: other.token })).body.state.status, 'not_started');
});

test('AI write-up only with a key; ungrounded wording is dropped; no account details sent', async () => {
  const m = await h.enroll('osa-d@example.com');
  await h.api('POST', 'day/8/tool/submit', { token: m.token, body: { answers: ANSWERS() } });
  assert.equal((await h.api('POST', 'day/8/tool/synthesize', { token: m.token, body: {} })).status, 409);
  process.env.ANTHROPIC_API_KEY = 'sk-ant-test';
  process.env.ANTHROPIC_BASE_URL = h.mocks.base;
  h.mocks.state.aiCalls.length = 0;
  h.mocks.state.aiReply = { headline: 'Customer service still runs through you', summary: 'You rated Customer service as needing you daily. Research shows this is common.',
    connections: [], priorities: [{ id: 'customer_service', text: 'It comes first: you rated it high impact and it can’t happen without you.' }, { id: 'invented', text: 'x' }] };
  const r = await h.api('POST', 'day/8/tool/synthesize', { token: m.token, body: {} });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.summary, '', 'outside-evidence claim dropped');
  assert.deepEqual(Object.keys(r.body.priorities), ['customer_service']);
  assert.ok(r.body.sig);
  const call = h.mocks.state.aiCalls[0].body;
  assert.ok(!JSON.stringify(call).includes('osa-d@example.com'));
  assert.match(JSON.stringify(call), /not verified performance/);
  h.mocks.state.aiReply = null;
  delete process.env.ANTHROPIC_API_KEY;
});
