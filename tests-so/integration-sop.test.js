'use strict';
// SOP Builder on Day 11: connected mode (Day 10 processes, roles and technology reach the tool), save and resume, Day 11 needs one
// usable SOP, stays editable, the library reaches the Business Profile (shareable) with assessments kept private, long Talk It Out
// text reaches AI intact, AI only rewrites from the member's own words and is fact-checked, Library → My Tools opens the Toolkit,
// admin numbering, other members can't see it.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { boot } = require('./support/harness');

const E = require(path.join(__dirname, '..', 'api', '_lib', 'toolkit', 'sop-builder', 'engine.js'));
const DEF = require(path.join(__dirname, '..', 'api', '_lib', 'toolkit', 'sop-builder', 'definition.v1.json'));
let h;
const DOMAIN = ['example', 'test'].join('.');
const addr = n => `${n}@${DOMAIN}`;
test.before(async () => {
  delete process.env.ANTHROPIC_API_KEY;
  h = await boot();
  await h.setLiveDay(11);
  await h.sql`update so_days set status = 'published', is_sample = false, preview_published = true, published_at = now() where day_number <= 11`;
  for (const [n, t] of [[4, 'role-architect'], [9, 'tech-model-canvas'], [10, 'business-process-mapper'], [11, 'sop-builder']])
    await h.sql`update so_days set tool_id = ${t} where day_number = ${n}`;
});
test.after(async () => { delete process.env.ANTHROPIC_API_KEY; delete process.env.ANTHROPIC_BASE_URL; await h.close(); });

const N = (id, type, name, x) => Object.assign({ id, type, name }, x || {});
async function seed(m) {
  const roles = [{ id: 'r_cx0001', title: 'Client Experience Manager', function_ids: ['customer_experience'], arrangement: 'employee', status: 'current' }];
  assert.equal((await h.api('PUT', 'day/4/tool', { token: m.token, body: { answers: { roles } } })).status, 200);
  await h.api('PUT', 'day/9/tool', { token: m.token, body: { answers: { step: 'plan', techs: [{ id: 'p_stripe', catalog: 'stripe', cats: ['finance'], owner: { kind: 'me' } }] } } });
  const current = { nodes: [N('s_start1', 'start', 'Client signs'), N('s_welc01', 'action', 'Send the welcome email', { who: { kind: 'me' } }),
    N('s_invo01', 'action', 'Create the invoice', { who: { kind: 'me' }, techs: ['p_stripe'] }), N('s_kick01', 'action', 'Schedule the kickoff', { who: { kind: 'role', role_id: 'r_cx0001' } }), N('s_end001', 'end', 'Client ready')],
  edges: [['s_start1', 's_welc01'], ['s_welc01', 's_invo01'], ['s_invo01', 's_kick01'], ['s_kick01', 's_end001']].map(([from, to], i) => ({ id: `e_00000${i}`, from, to, label: '' })) };
  const r = await h.api('PUT', 'day/10/tool', { token: m.token, body: { answers: { view: 'process', active: 'pr_onb001', processes: [{ id: 'pr_onb001', stage: 'analyze', visited: { analyze: true },
    define: { name: 'Client onboarding', template: 'client_onboarding', function_id: 'customer_experience', owner: { kind: 'me' }, customer: 'external', trigger: 'Client signs' }, current }] } } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
}
// The member's SOP, built from their Day 10 map and finished by hand.
function sopFrom(related, { done = true } = {}) {
  const a = E.normalize(DEF, {});
  const s = E.fromProcess(DEF, a, related, 'pr_onb001', 'current');
  assert.ok(s, 'the Day 10 process reaches the SOP Builder');
  if (done) {
    s.general.purpose = 'Get every new client signed, paid and booked for kickoff within three business days.';
    s.start.trigger = 'A client signs the proposal.';
    s.quality.success = 'The client has a signed contract, a paid deposit and a booked kickoff.';
    s.steps[0].instructions = 'Open Gmail, use the Welcome template, and add the client’s start date.';
  }
  return E.normalize(DEF, { sops: [s], active: s.id, view: 'sop' });
}

test('connected mode, save and resume, Day 11 submit, Business Profile, My Tools, admin, other members', async () => {
  const m = await h.enroll(addr('sop-a'));
  await seed(m);
  const g = await h.api('GET', 'day/11/tool', { token: m.token });
  assert.equal(g.status, 200);
  assert.equal(g.body.definition.id, 'sop-builder');
  assert.equal(g.body.day_completion, 'button');
  const related = g.body.related;
  assert.equal(related.profile.shareable.processes.processes[0].id, 'pr_onb001');
  assert.ok(related.profile.shareable.processes.processes[0].sop.current, 'SOP-ready outline from Day 10');
  // Save and resume a draft that isn't usable yet.
  let r = await h.api('PUT', 'day/11/tool', { token: m.token, body: { answers: sopFrom(related, { done: false }) } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.status, 'in_progress');
  const back = (await h.api('GET', 'day/11/tool', { token: m.token })).body.state.answers;
  assert.equal(back.sops[0].steps.length, 3);
  assert.equal(back.sops[0].code, 'SOP-001');
  // Day 11 needs one usable SOP.
  r = await h.api('POST', 'day/11/tool/submit', { token: m.token, body: { answers: back } });
  assert.equal(r.status, 400);
  const good = sopFrom(related);
  good.day11 = { sop_id: good.sops[0].id, at: new Date().toISOString() };
  r = await h.api('POST', 'day/11/tool/submit', { token: m.token, body: { answers: good } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.status, 'completed');
  // Stays editable as the library grows.
  const more = JSON.parse(JSON.stringify(good));
  more.sops.push(E.newSop(DEF, more, related, 'scratch'));
  r = await h.api('PUT', 'day/11/tool', { token: m.token, body: { answers: more } });
  assert.equal(r.status, 200);
  assert.equal(r.body.status, 'completed');
  assert.equal(r.body.answers.sops.length, 2);
  // Business Profile: the library is shareable; assessments stay private.
  const bp = (await h.api('GET', 'business-profile', { token: m.token })).body.business_profile;
  assert.equal(bp.days[11].title, 'SOP Builder');
  assert.equal(bp.days[11].status, 'completed');
  const s = bp.shareable.sops;
  assert.equal(s.sops.length, 2);
  assert.equal(s.first_sop_id, good.sops[0].id);
  assert.equal(s.sops[0].process.id, 'pr_onb001');
  assert.ok(s.sops[0].roles.includes('Client Experience Manager'));
  assert.deepEqual(s.undocumented_processes.map(p => p.id), ['pr_onb001'], 'a draft SOP isn’t Active yet');
  assert.ok(bp.private.sop_analysis.sops[0].scores, 'scores are in the private section');
  assert.ok(!/"scores"/.test(JSON.stringify(s)), 'scores stay private');
  // Library → My Tools opens the Toolkit view.
  const mine = (await h.api('GET', 'tools', { token: m.token })).body.tools.find(t => t.id === 'sop-builder');
  assert.equal(mine.toolkit, true);
  assert.equal(mine.day_number, 11);
  // Admin numbering and read access; other members see nothing.
  const listed = (await h.api('GET', 'admin/tools', { token: h.adminToken })).body.tools;
  assert.deepEqual(listed.find(t => t.id === 'sop-builder').day, 11);
  const adm = (await h.api('GET', `admin/members/${m.user.id}/tools`, { token: h.adminToken })).body.tools.find(x => x.response.tool_id === 'sop-builder');
  assert.equal(adm.response.answers.sops.length, 2);
  const other = await h.enroll(addr('sop-b'));
  assert.equal((await h.api('GET', 'day/11/tool', { token: other.token })).body.state.status, 'not_started');
});

test('assist: built-in reader without a key; long text reaches AI intact; improve only from the member’s words; summaries fact-checked', async () => {
  const m = await h.enroll(addr('sop-c'));
  await seed(m);
  const related = (await h.api('GET', 'day/11/tool', { token: m.token })).body.related;
  const answers = sopFrom(related);
  assert.equal((await h.api('PUT', 'day/11/tool', { token: m.token, body: { answers } })).status, 200);
  const long = `When a new client signs, I open HoneyBook and create a project. ${'Then I check the details carefully against the proposal. '.repeat(40)}Finally I book the kickoff for the end of the week.`;
  assert.ok(long.length > 2000);
  // No key: the tool's own reader.
  let r = await h.api('POST', 'day/11/tool/assist', { token: m.token, body: { action: 'talk', text: long } });
  assert.equal(r.status, 200);
  assert.equal(r.body.source, 'local');
  assert.equal(r.body.suggestions[0].kind, 'local');
  assert.equal((await h.api('POST', 'day/11/tool/synthesize', { token: m.token, body: {} })).status, 409);
  process.env.ANTHROPIC_API_KEY = 'sk-ant-test';
  process.env.ANTHROPIC_BASE_URL = h.mocks.base;
  h.mocks.state.aiCalls.length = 0;
  h.mocks.state.aiReply = { title: 'Onboard a new client', purpose: 'Get new clients set up.', scope: '', trigger: 'A new client signs.', prereqs: '', resources: '', access: '', owner: 'me',
    cannot_follow: '', exceptions: '', escalate_when: '', success: 'Kickoff booked.', verify: '', technology: ['HoneyBook'], issues: [], questions: [],
    steps: [{ title: 'Create the project', instructions: 'In HoneyBook, create a project.', who: 'me', technology: ['HoneyBook'], output: '', decision: '', quality: '', handoff: '' }] };
  r = await h.api('POST', 'day/11/tool/assist', { token: m.token, body: { action: 'talk', text: long } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.source, 'ai');
  assert.equal(r.body.suggestions[0].kind, 'sop');
  const sent = JSON.stringify(h.mocks.state.aiCalls.map(c => c.body));
  assert.match(sent, /book the kickoff for the end of the week/, 'the end of a long description isn’t cut off');
  assert.ok(!sent.includes(addr('sop-c')));
  // Improve: only fields for that recommendation.
  const sid = answers.sops[0].id;
  h.mocks.state.aiReply = { updates: [{ field: 'rules.exceptions', text: 'Payment plans need the owner’s approval.' }, { field: 'general.title', text: 'Changed' }], questions: [], note: '' };
  r = await h.api('POST', 'day/11/tool/assist', { token: m.token, body: { action: 'improve', target_id: `${sid}|exceptions`, text: JSON.stringify({ 'rules.exceptions': 'payment plans only if I approve' }) } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  if (r.body.suggestions.length && r.body.suggestions[0].updates) assert.ok(r.body.suggestions[0].updates.every(u => u.field !== 'general.title'));
  // Summary: outside claims and invented money rejected.
  h.mocks.state.aiReply = { means: 'Research shows SOPs save $5,000 a year.' };
  assert.equal((await h.api('POST', 'day/11/tool/synthesize', { token: m.token, body: {} })).status, 409);
  h.mocks.state.aiReply = { means: 'Because you still do most steps, this procedure may pause when you’re unavailable.' };
  r = await h.api('POST', 'day/11/tool/synthesize', { token: m.token, body: {} });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.sid, sid);
  h.mocks.state.aiReply = null;
  delete process.env.ANTHROPIC_API_KEY;
});
