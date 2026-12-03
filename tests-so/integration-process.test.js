'use strict';
// Business Process Mapper on Day 10: connected mode (roles, systems and technology reach the tool), save and resume,
// large maps fit, submit needs one process with a planned improvement, stays editable, processes and the commitment reach
// the Business Profile (with SOP-ready outlines for Day 11) without changing Day 4 or Day 9 records, AI only rewrites
// narratives and is fact-checked, admin can read it, other members can't.
const test = require('node:test');
const assert = require('node:assert/strict');
const { boot } = require('./support/harness');

let h;
const DOMAIN = ['example', 'test'].join('.');
const addr = n => `${n}@${DOMAIN}`;
test.before(async () => {
  delete process.env.ANTHROPIC_API_KEY;
  h = await boot();
  await h.setLiveDay(10);
  await h.sql`update so_days set status = 'published', is_sample = false, preview_published = true, published_at = now() where day_number <= 10`;
  for (const [n, t] of [[4, 'role-architect'], [8, 'operational-systems-audit'], [9, 'tech-model-canvas'], [10, 'business-process-mapper']])
    await h.sql`update so_days set tool_id = ${t} where day_number = ${n}`;
});
test.after(async () => { delete process.env.ANTHROPIC_API_KEY; delete process.env.ANTHROPIC_BASE_URL; await h.close(); });

async function seed(m) {
  const roles = [{ id: 'r_cx0001', title: 'Client Experience Manager', function_ids: ['customer_experience'], arrangement: 'employee', status: 'current' }];
  assert.equal((await h.api('PUT', 'day/4/tool', { token: m.token, body: { answers: { roles } } })).status, 200);
  await h.api('POST', 'day/8/tool/submit', { token: m.token, body: { answers: { step: 'assess', systems: [{ id: 'client_onboarding' }], status: { client_onboarding: 'informal' },
    assess: { client_onboarding: { repeatability: 1, documentation: 0, ownership: 1, transferability: 1, reliability: 1, dependency: 'total', frequency: 'weekly', impact: 'high' } } } } });
  await h.api('PUT', 'day/9/tool', { token: m.token, body: { answers: { step: 'plan', techs: [
    { id: 'p_stripe', catalog: 'stripe', cats: ['finance'], owner: { kind: 'me' } }, { id: 'p_quickbooks', catalog: 'quickbooks', cats: ['finance'], owner: { kind: 'me' } }],
    conns: [{ id: 'n_p_stripe__p_quickbooks', from: 'p_stripe', to: 'p_quickbooks', type: 'manual', who: { kind: 'me' }, info: ['Payment records'], source: 'suggested' }] } } });
}
const N = (id, type, name, x) => Object.assign({ id, type, name }, x || {});
const current = () => ({
  nodes: [N('s_start1', 'start', 'Client signs'), N('s_welc01', 'action', 'Send the welcome email', { who: { kind: 'me' }, active: 15 }),
    N('s_invo01', 'action', 'Create the invoice', { who: { kind: 'me' }, techs: ['p_stripe'] }), N('s_copy01', 'action', 'Re-enter the payment in the books', { who: { kind: 'me' }, techs: ['p_quickbooks'] }),
    N('s_kick01', 'action', 'Schedule the kickoff', { who: { kind: 'role', role_id: 'r_cx0001' } }), N('s_end001', 'end', 'Client ready')],
  edges: [['s_start1', 's_welc01'], ['s_welc01', 's_invo01'], ['s_invo01', 's_copy01'], ['s_copy01', 's_kick01'], ['s_kick01', 's_end001']].map(([from, to], i) => ({ id: `e_00000${i}`, from, to, label: '' })),
});
const ANSWERS = () => ({ view: 'process', active: 'pr_onb001', processes: [{ id: 'pr_onb001', stage: 'current', visited: {},
  define: { name: 'Client onboarding', template: 'client_onboarding', function_id: 'customer_experience', owner: { kind: 'me' }, customer: 'external', objectives: ['capacity'], baseline: { minutes: 90 } },
  current: current() }], added_roles: [{ id: 'x_ops001', title: 'Operations Assistant' }] });
function finished() {
  const a = ANSWERS(); const p = a.processes[0];
  p.stage = 'commit'; p.visited = { analyze: true, future: true };
  p.future = current();
  p.future.nodes = p.future.nodes.map(n => Object.assign(n, { origin: [n.id], actions: [], change: {} }));
  Object.assign(p.future.nodes[1], { who: { kind: 'role', role_id: 'r_cx0001' }, actions: ['delegate'], change: { delegate: { from: { kind: 'me' }, verified: true } } });
  p.recs = { 'f:owner_dependency': { status: 'accepted' } };
  p.commit = { source: 'c:s_welc01:delegate', improvement: 'Hand the welcome email to Sam', reason: 'It waits on me', owner: 'Sam', date: '2027-02-01', measure: 'owner', baseline: '4 steps', target: '3 steps' };
  return a;
}

test('connected mode, save and resume, submit, Business Profile processes section, admin, other members', async () => {
  const m = await h.enroll(addr('bpm-a'));
  await seed(m);
  const g = await h.api('GET', 'day/10/tool', { token: m.token });
  assert.equal(g.status, 200);
  assert.equal(g.body.definition.id, 'business-process-mapper');
  assert.equal(g.body.day_completion, 'button');
  const rel = g.body.related.profile.shareable;
  assert.equal(rel.roles[0].title, 'Client Experience Manager');
  assert.ok(rel.operational_systems && rel.technology, 'Day 8 and Day 9 reach the tool');
  // Save and resume.
  let r = await h.api('PUT', 'day/10/tool', { token: m.token, body: { answers: ANSWERS() } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.status, 'in_progress');
  const back = (await h.api('GET', 'day/10/tool', { token: m.token })).body.state.answers;
  assert.equal(back.processes[0].current.nodes.length, 6);
  // Several large processes fit (above the old 300,000-character platform cap).
  const big = ANSWERS();
  for (let i = 0; i < 9; i++) big.processes.push(Object.assign(JSON.parse(JSON.stringify(big.processes[0])), { id: `pr_big00${i}`, current: { nodes: Array.from({ length: 40 }, (_, k) => N(`s_b${i}${String(k).padStart(4, '0')}`, 'action', `Step ${k} ${'x'.repeat(60)}`, { desc: 'd'.repeat(290), inputs: 'i'.repeat(290), outputs: 'o'.repeat(290), criteria: 'c'.repeat(290), challenges: 'h'.repeat(290) })), edges: [] } }));
  assert.ok(JSON.stringify(big).length > 300000);
  r = await h.api('PUT', 'day/10/tool', { token: m.token, body: { answers: big } });
  assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 300));
  // Submit needs a finished process.
  r = await h.api('POST', 'day/10/tool/submit', { token: m.token, body: { answers: ANSWERS() } });
  assert.equal(r.status, 400);
  r = await h.api('POST', 'day/10/tool/submit', { token: m.token, body: { answers: finished() } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.status, 'completed');
  // Stays editable.
  const later = finished(); later.processes[0].lifecycle = 'in_progress';
  r = await h.api('PUT', 'day/10/tool', { token: m.token, body: { answers: later } });
  assert.equal(r.status, 200);
  assert.equal(r.body.status, 'completed');
  // Business Profile.
  const bp = (await h.api('GET', 'business-profile', { token: m.token })).body.business_profile;
  assert.equal(bp.days[10].title, 'Business Process Mapper');
  assert.equal(bp.days[10].status, 'completed');
  const s = bp.shareable.processes;
  assert.equal(s.primary_process_id, 'pr_onb001');
  assert.equal(s.commitment.improvement, 'Hand the welcome email to Sam');
  assert.equal(s.commitment.measure, 'Reduced business owner involvement');
  assert.equal(s.processes[0].status, 'in_progress');
  assert.equal(s.processes[0].sop.current.kind, 'in_place');
  assert.equal(s.processes[0].sop.future.kind, 'proposed');
  assert.equal(s.processes[0].sop.future.steps[0].responsible, 'Client Experience Manager');
  assert.deepEqual(s.proposed_additions.roles, [{ id: 'x_ops001', title: 'Operations Assistant' }]);
  assert.equal(bp.shareable.roles.length, 1, 'roles added on Day 10 are not written into the Role Architect');
  assert.ok(bp.private.process_analysis.processes[0].findings.length > 0);
  assert.ok(!/"findings"/.test(JSON.stringify(s)), 'analysis stays private');
  // Day completion, admin, privacy between members.
  assert.equal((await h.api('POST', 'progress/10', { token: m.token, body: { completed: true } })).status, 200);
  const adm = (await h.api('GET', `admin/members/${m.user.id}/tools`, { token: h.adminToken })).body.tools.find(x => x.response.tool_id === 'business-process-mapper');
  assert.equal(adm.response.answers.processes[0].commit.owner, 'Sam');
  const other = await h.enroll(addr('bpm-b'));
  assert.equal((await h.api('GET', 'day/10/tool', { token: other.token })).body.state.status, 'not_started');
});

test('AI only with a key; invented numbers, outside sources and removing controls are rejected; no account details sent', async () => {
  const m = await h.enroll(addr('bpm-c'));
  await seed(m);
  const a = ANSWERS(); a.processes[0].visited = { analyze: true };
  await h.api('PUT', 'day/10/tool', { token: m.token, body: { answers: a } });
  assert.equal((await h.api('POST', 'day/10/tool/synthesize', { token: m.token, body: {} })).status, 409);
  process.env.ANTHROPIC_API_KEY = 'sk-ant-test';
  process.env.ANTHROPIC_BASE_URL = h.mocks.base;
  h.mocks.state.aiCalls.length = 0;
  for (const bad of ['Research shows owners save 10 hours a week.', 'Remove the approval step to go faster.'])  {
    h.mocks.state.aiReply = { analysis: bad, comparison: '' };
    assert.equal((await h.api('POST', 'day/10/tool/synthesize', { token: m.token, body: {} })).status, 409, bad);
  }
  h.mocks.state.aiReply = { analysis: 'You do 3 of the 4 steps, so your availability may set the pace of onboarding.', comparison: '' };
  const r = await h.api('POST', 'day/10/tool/synthesize', { token: m.token, body: {} });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.pid, 'pr_onb001');
  assert.match(r.body.analysis, /availability may set the pace/);
  const call = JSON.stringify(h.mocks.state.aiCalls.map(c => c.body));
  assert.ok(!call.includes(addr('bpm-c')));
  assert.match(call, /Never estimate money, time saved or revenue/);
  h.mocks.state.aiReply = null;
  delete process.env.ANTHROPIC_API_KEY;
});
