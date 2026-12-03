'use strict';
// Tech Model Canvas on Day 9: connected mode (Week One roles and Day 8 systems reach the tool), save and resume,
// submit needs a Small doable action, stays editable, the Technology section reaches the Business Profile for Day 10+,
// AI overview only with a key and fact-checked, admin can read it, and nothing about credentials is stored.
const test = require('node:test');
const assert = require('node:assert/strict');
const { boot } = require('./support/harness');

let h;
test.before(async () => {
  delete process.env.ANTHROPIC_API_KEY;
  h = await boot();
  await h.setLiveDay(9);
  await h.sql`update so_days set status = 'published', is_sample = false, preview_published = true, published_at = now() where day_number <= 9`;
  for (const [n, t] of [[4, 'role-architect'], [8, 'operational-systems-audit'], [9, 'tech-model-canvas']])
    await h.sql`update so_days set tool_id = ${t} where day_number = ${n}`;
});
test.after(async () => { delete process.env.ANTHROPIC_API_KEY; delete process.env.ANTHROPIC_BASE_URL; await h.close(); });

const ANSWERS = () => ({
  step: 'plan',
  techs: [
    { id: 'p_stripe', catalog: 'stripe', cats: ['finance'], uses: { finance: ['Payment collection'] }, owner: { kind: 'me' }, access: { sole: 'yes' }, crit: 'critical', cost: { mode: 'usage', amount: 40 } },
    { id: 'p_quickbooks', catalog: 'quickbooks', cats: ['finance'], owner: { kind: 'team', role_id: 'r_cx0001' }, crit: 'critical', cost: { mode: 'monthly', amount: 90 } },
    { id: 'p_notion', catalog: 'notion', cats: ['ops', 'knowledge'], owner: { kind: 'none' }, cost: { mode: 'monthly', amount: 20 } },
  ],
  conns: [{ id: 'n_p_stripe__p_quickbooks', from: 'p_stripe', to: 'p_quickbooks', type: 'manual', who: { kind: 'me' }, info: ['Payment records'], freq: 'weekly', minutes: 45, source: 'suggested' }],
});
async function seed(m) {
  const roles = [{ id: 'r_cx0001', title: 'Client Experience Manager', function_ids: ['customer_experience'], arrangement: 'employee', status: 'current' }];
  assert.equal((await h.api('PUT', 'day/4/tool', { token: m.token, body: { answers: { roles } } })).status, 200);
  await h.api('POST', 'day/8/tool/submit', { token: m.token, body: { answers: { step: 'assess', systems: [{ id: 'client_onboarding' }], status: { client_onboarding: 'informal' },
    assess: { client_onboarding: { repeatability: 1, documentation: 0, ownership: 1, transferability: 1, reliability: 1, dependency: 'total', frequency: 'weekly', impact: 'high' } } } } });
}

test('connected mode, save and resume, submit, Business Profile technology section, admin, privacy', async () => {
  const m = await h.enroll('tmc-a@example.com');
  await seed(m);
  const g = await h.api('GET', 'day/9/tool', { token: m.token });
  assert.equal(g.status, 200);
  assert.equal(g.body.definition.id, 'tech-model-canvas');
  assert.equal(g.body.day_completion, 'button');
  assert.equal(g.body.related.profile.shareable.roles[0].title, 'Client Experience Manager');
  assert.ok(g.body.related.profile.shareable.operational_systems);
  // Save, resume.
  let r = await h.api('PUT', 'day/9/tool', { token: m.token, body: { answers: ANSWERS() } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.status, 'in_progress');
  const back = (await h.api('GET', 'day/9/tool', { token: m.token })).body.state.answers;
  assert.equal(back.step, 'plan');
  assert.deepEqual(back.techs.find(t => t.id === 'p_notion').cats, ['ops', 'knowledge']);
  // Submit needs the Small doable action.
  r = await h.api('POST', 'day/9/tool/submit', { token: m.token, body: { answers: ANSWERS() } });
  assert.equal(r.status, 400);
  const done = Object.assign(ANSWERS(), { action: { text: 'Ask Sam to review QuickBooks access', who: 'Sam', date: '2027-01-19', first_step: 'Send the message' } });
  r = await h.api('POST', 'day/9/tool/submit', { token: m.token, body: { answers: done } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.status, 'completed');
  // Stays editable after submitting.
  r = await h.api('PUT', 'day/9/tool', { token: m.token, body: { answers: Object.assign(done, { conns: [Object.assign(ANSWERS().conns[0], { type: 'auto', who: {} })] }) } });
  assert.equal(r.status, 200);
  assert.equal(r.body.status, 'completed');
  // Business Profile: Day 10+ read shareable.technology; analysis stays private.
  const bp = (await h.api('GET', 'business-profile', { token: m.token })).body.business_profile;
  assert.equal(bp.days[9].title, 'Tech Model Canvas');
  assert.equal(bp.days[9].status, 'completed');
  const t = bp.shareable.technology;
  assert.equal(t.technologies.length, 3);
  assert.equal(t.technologies.find(x => x.id === 'p_quickbooks').owner.label, 'Client Experience Manager');
  assert.equal(t.connections[0].type, 'auto');
  assert.equal(t.costs.monthly, 150);
  assert.equal(t.immediate_action.text, 'Ask Sam to review QuickBooks access');
  assert.ok(!/"(findings|insights|metrics|gaps)"/.test(JSON.stringify(bp.shareable)), 'analysis stays private');
  assert.ok(bp.private.technology_analysis.insights.length > 0);
  assert.ok(!/password|credential|api[_ ]?key/i.test(JSON.stringify(t)));
  // Day completion by button; admin can read; another member can't.
  assert.equal((await h.api('POST', 'progress/9', { token: m.token, body: { completed: true } })).status, 200);
  const adm = (await h.api('GET', `admin/members/${m.user.id}/tools`, { token: h.adminToken })).body.tools.find(x => x.response.tool_id === 'tech-model-canvas');
  assert.equal(adm.response.answers.action.who, 'Sam');
  const other = await h.enroll('tmc-b@example.com');
  assert.equal((await h.api('GET', 'day/9/tool', { token: other.token })).body.state.status, 'not_started');
});

test('AI overview only with a key; feature claims and outside sources are dropped; no account details sent', async () => {
  const m = await h.enroll('tmc-c@example.com');
  await seed(m);
  await h.api('PUT', 'day/9/tool', { token: m.token, body: { answers: ANSWERS() } });
  assert.equal((await h.api('POST', 'day/9/tool/synthesize', { token: m.token, body: {} })).status, 409);
  process.env.ANTHROPIC_API_KEY = 'sk-ant-test';
  process.env.ANTHROPIC_BASE_URL = h.mocks.base;
  h.mocks.state.aiCalls.length = 0;
  h.mocks.state.aiReply = { overview: 'Stripe integrates natively with QuickBooks, so you can switch it on today.' };
  assert.equal((await h.api('POST', 'day/9/tool/synthesize', { token: m.token, body: {} })).status, 409);
  h.mocks.state.aiReply = { overview: 'You may be acting as the link between Stripe and QuickBooks. Notion has no named owner yet.' };
  const r = await h.api('POST', 'day/9/tool/synthesize', { token: m.token, body: {} });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.ok(r.body.sig && /link between Stripe and QuickBooks/.test(r.body.overview));
  const call = JSON.stringify(h.mocks.state.aiCalls.map(c => c.body));
  assert.ok(!call.includes('tmc-c@example.com'));
  assert.match(call, /Never claim a product has a feature or integration/);
  h.mocks.state.aiReply = null;
  delete process.env.ANTHROPIC_API_KEY;
});
