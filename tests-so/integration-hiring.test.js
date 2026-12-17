'use strict';
// Hiring & Onboarding Builder on Day 13: connected mode (Day 4 roles reach the tool), save and resume, Day 13 needs a
// saved playbook for the Day 13 role, stays editable, only the saved snapshot reaches the Business Profile (readiness
// stays private), links back to earlier days' tools, AI replies are cleaned, admin numbering, other members can't see it.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { boot } = require('./support/harness');

const E = require(path.join(__dirname, '..', 'api', '_lib', 'toolkit', 'hiring-onboarding', 'engine.js'));
const DEF = require(path.join(__dirname, '..', 'api', '_lib', 'toolkit', 'hiring-onboarding', 'definition.v1.json'));
let h;
const DOMAIN = ['example', 'test'].join('.');
const addr = n => `${n}@${DOMAIN}`;
test.before(async () => {
  delete process.env.ANTHROPIC_API_KEY;
  h = await boot();
  await h.setLiveDay(13);
  await h.sql`update so_days set status = 'published', is_sample = false, preview_published = true, published_at = now() where day_number <= 13`;
  for (const [n, t] of [[4, 'role-architect'], [9, 'tech-model-canvas'], [12, 'team-operating-system'], [13, 'hiring-onboarding']])
    await h.sql`update so_days set tool_id = ${t} where day_number = ${n}`;
});
test.after(async () => { delete process.env.ANTHROPIC_API_KEY; delete process.env.ANTHROPIC_BASE_URL; await h.close(); });

async function seed(m) {
  const roles = [{ id: 'r_cx0001', title: 'Client Experience Manager', function_ids: ['customer_experience'], arrangement: 'employee', status: 'current', owner_name: 'Sam', purpose: 'Keep every client informed and confident.',
    responsibilities: [{ id: 'p_cx0001', text: 'Answer client questions' }], outcomes: [{ id: 'o_cx0001', text: 'Clients hear back within one business day.' }] }];
  assert.equal((await h.api('PUT', 'day/4/tool', { token: m.token, body: { answers: { roles } } })).status, 200);
}
function build(related) {
  const a = E.seed(DEF, {}); const p = a.plans[0];
  E.setIntent(DEF, p, 'expand'); E.applyRole(DEF, p, related, 'role:r_cx0001');
  Object.assign(p.capacity, { work: 'Client questions pile up during launches', drivers: ['time', 'demand'], decision: 'hire' });
  E.seedRubric(DEF, p, related); E.seedPipeline(DEF, p); E.seedOnboarding(DEF, p, related); E.seedIntegration(DEF, p);
  return E.normalize(DEF, a);
}

test('connected mode, save and resume, Day 13 submit, Business Profile snapshot, links, My Tools, admin, other members', async () => {
  const m = await h.enroll(addr('hob-a'));
  await seed(m);
  const g = await h.api('GET', 'day/13/tool', { token: m.token });
  assert.equal(g.status, 200);
  assert.equal(g.body.definition.id, 'hiring-onboarding');
  assert.equal(g.body.day_completion, 'button');
  assert.ok(g.body.tool_days.includes(4) && g.body.tool_days.includes(12), 'readiness gaps link back to earlier days’ tools');
  const related = g.body.related;
  assert.ok(related.profile.shareable.roles.some(r => r.id === 'r_cx0001'), 'Day 4 roles reach the tool');
  const a = build(related);
  const p = a.plans[0];
  assert.equal(p.profile.title, 'Client Experience Manager');
  assert.equal(p.role.role_id, 'r_cx0001');
  // Save and resume.
  let r = await h.api('PUT', 'day/13/tool', { token: m.token, body: { answers: a } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.status, 'in_progress');
  const back = (await h.api('GET', 'day/13/tool', { token: m.token })).body.state.answers;
  assert.equal(back.plans[0].id, p.id, 'plan IDs persist');
  assert.equal(back.plans[0].onboarding.tasks.length, p.onboarding.tasks.length);
  // Day 13 needs a complete plan for the Day 13 role.
  const unfinished = JSON.parse(JSON.stringify(back)); unfinished.plans[0].profile.purpose = '';
  r = await h.api('POST', 'day/13/tool/submit', { token: m.token, body: { answers: unfinished } });
  assert.equal(r.status, 400);
  const saved = E.saveVersion(DEF, E.normalize(DEF, back), p.id, 'First version');
  r = await h.api('POST', 'day/13/tool/submit', { token: m.token, body: { answers: saved } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.status, 'completed');
  // Stays editable; unsaved edits don't reach the profile.
  const edited = JSON.parse(JSON.stringify(r.body.answers));
  edited.plans[0].profile.title = 'Changed after saving';
  r = await h.api('PUT', 'day/13/tool', { token: m.token, body: { answers: edited } });
  assert.equal(r.status, 200);
  assert.equal(r.body.status, 'completed');
  const bp = (await h.api('GET', 'business-profile', { token: m.token })).body.business_profile;
  assert.equal(bp.days[13].title, 'Hiring & Onboarding');
  assert.equal(bp.days[13].status, 'completed');
  const s = bp.shareable.hiring_onboarding;
  assert.equal(s.plans[0].role.title, 'Client Experience Manager', 'the saved snapshot, not the later edit');
  assert.ok(s.plans[0].scorecard_basis.responsibilities.length, 'Week 3 scorecard-ready');
  assert.ok(bp.private.hiring_onboarding_analysis, 'readiness stays private');
  assert.ok(!/salary|compensation|hourly rate|\$\d/i.test(JSON.stringify(s)));
  // Library → My Tools.
  const mine = (await h.api('GET', 'tools', { token: m.token })).body.tools.find(x => x.id === 'hiring-onboarding');
  assert.equal(mine.toolkit, true);
  assert.equal(mine.day_number, 13);
  // Admin numbering and read access; other members see nothing.
  const listed = (await h.api('GET', 'admin/tools', { token: h.adminToken })).body.tools;
  assert.equal(listed.find(x => x.id === 'hiring-onboarding').day, 13);
  const adm = (await h.api('GET', `admin/members/${m.user.id}/tools`, { token: h.adminToken })).body.tools.find(x => x.response.tool_id === 'hiring-onboarding');
  assert.equal(adm.response.answers.plans.length, 1);
  const other = await h.enroll(addr('hob-b'));
  assert.equal((await h.api('GET', 'day/13/tool', { token: other.token })).body.state.status, 'not_started');
});

test('never stores credentials or identity numbers sent to the server', async () => {
  const m = await h.enroll(addr('hob-e'));
  await seed(m);
  const related = (await h.api('GET', 'day/13/tool', { token: m.token })).body.related;
  const a = build(related);
  a.plans[0].onboarding.tasks[0].notes = 'password: hunter2, SSN 123-45-6789';
  const r = await h.api('PUT', 'day/13/tool', { token: m.token, body: { answers: a } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const stored = JSON.stringify((await h.api('GET', 'day/13/tool', { token: m.token })).body.state.answers);
  assert.ok(!/hunter2|123-45-6789/.test(stored));
});

test('assist: built-in library without a key; AI with the member’s context, replies cleaned of pay, research and personal questions', async () => {
  const m = await h.enroll(addr('hob-c'));
  await seed(m);
  const related = (await h.api('GET', 'day/13/tool', { token: m.token })).body.related;
  const a = build(related);
  const p = a.plans[0];
  assert.equal((await h.api('PUT', 'day/13/tool', { token: m.token, body: { answers: a } })).status, 200);
  const empty = await h.enroll(addr('hob-d'));
  assert.equal((await h.api('POST', 'day/13/tool/assist', { token: empty.token, body: { action: 'jd', target_id: p.id } })).status, 400);
  let r = await h.api('POST', 'day/13/tool/assist', { token: m.token, body: { action: 'jd', target_id: p.id } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.source, 'local');
  assert.ok(r.body.suggestions.length);
  process.env.ANTHROPIC_API_KEY = 'sk-ant-test';
  process.env.ANTHROPIC_BASE_URL = h.mocks.base;
  h.mocks.state.aiCalls.length = 0;
  h.mocks.state.aiReply = { sections: { about_business: 'We help clients launch.', about_role: 'Join us. The salary is $50,000. Great health insurance.', purpose: 'Keep clients informed.',
    responsibilities: '- Answer client questions', outcomes: '', required: 'According to research, most companies want degrees.', preferred: '', arrangement: 'This role is an independent contractor.', apply: 'Email us.' } };
  r = await h.api('POST', 'day/13/tool/assist', { token: m.token, body: { action: 'jd', target_id: p.id } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.source, 'ai');
  const S = r.body.suggestions[0].jd.sections;
  assert.equal(S.about_role, 'Join us.');
  assert.equal(S.required, '');
  assert.equal(S.arrangement, '', 'never decides worker classification');
  const sent = JSON.stringify(h.mocks.state.aiCalls.map(c => c.body));
  assert.match(sent, /Client Experience Manager/, 'the member’s role is in the prompt');
  assert.match(sent, /Never cite research/);
  assert.ok(!sent.includes(addr('hob-c')));
  const crit = p.rubric.criteria[0].id;
  h.mocks.state.aiReply = { questions: [{ criterion: crit, text: 'Are you planning to have children?' }, { criterion: crit, text: 'Tell me about a time you calmed an upset client.' }] };
  r = await h.api('POST', 'day/13/tool/assist', { token: m.token, body: { action: 'questions', target_id: p.id } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body.suggestions[0].questions.map(x => x.text), ['Tell me about a time you calmed an upset client.']);
  h.mocks.state.aiReply = null;
  delete process.env.ANTHROPIC_API_KEY;
});
