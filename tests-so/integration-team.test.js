'use strict';
// Team Operating System Builder on Day 12: connected mode (Day 4 roles and Day 9 technology reach the tool), save and resume,
// Day 12 needs a complete system plus the Implementation Commitment, stays editable, only what the member saves reaches
// the Business Profile (the review stays private), AI gets the member's context and its replies are cleaned, Library → My
// Tools opens the Toolkit, admin numbering, other members can't see it.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { boot } = require('./support/harness');

const E = require(path.join(__dirname, '..', 'api', '_lib', 'toolkit', 'team-operating-system', 'engine.js'));
const DEF = require(path.join(__dirname, '..', 'api', '_lib', 'toolkit', 'team-operating-system', 'definition.v1.json'));
let h;
const DOMAIN = ['example', 'test'].join('.');
const addr = n => `${n}@${DOMAIN}`;
test.before(async () => {
  delete process.env.ANTHROPIC_API_KEY;
  h = await boot();
  await h.setLiveDay(12);
  await h.sql`update so_days set status = 'published', is_sample = false, preview_published = true, published_at = now() where day_number <= 12`;
  for (const [n, t] of [[4, 'role-architect'], [9, 'tech-model-canvas'], [12, 'team-operating-system']])
    await h.sql`update so_days set tool_id = ${t} where day_number = ${n}`;
});
test.after(async () => { delete process.env.ANTHROPIC_API_KEY; delete process.env.ANTHROPIC_BASE_URL; await h.close(); });

async function seed(m) {
  const roles = [{ id: 'r_cx0001', title: 'Client Experience Manager', function_ids: ['customer_experience'], arrangement: 'employee', status: 'current', owner_name: 'Sam' }];
  assert.equal((await h.api('PUT', 'day/4/tool', { token: m.token, body: { answers: { roles } } })).status, 200);
  await h.api('PUT', 'day/9/tool', { token: m.token, body: { answers: { step: 'plan', techs: [{ id: 'p_slack', catalog: 'slack', cats: ['comms'], owner: { kind: 'me' } }] } } });
}
// A full system, built on the member's own profile.
function build(related) {
  const a = E.seed(DEF, {}, related);
  a.done.comms = new Date().toISOString();
  for (const lib of ['team_alignment', 'one_on_one']) a.rhythm.activities.push(E.activityFrom(DEF, a, lib));
  for (const s of DEF.accountability.stages) for (const p of s.prompts) a.accountability.answers[`${s.id}.${p.id}`] = p.picks[0];
  a.escalation.levels.l1.issues = 'Rescheduling a client within the same week';
  a.escalation.levels.l4.issues = 'A data breach, an injury or a legal threat';
  return E.normalize(DEF, a);
}

test('connected mode, save and resume, Day 12 submit, Business Profile snapshot, My Tools, admin, other members', async () => {
  const m = await h.enroll(addr('tos-a'));
  await seed(m);
  const g = await h.api('GET', 'day/12/tool', { token: m.token });
  assert.equal(g.status, 200);
  assert.equal(g.body.definition.id, 'team-operating-system');
  assert.equal(g.body.day_completion, 'button');
  const related = g.body.related;
  assert.ok(related.profile.shareable.roles.some(r => r.id === 'r_cx0001'), 'Day 4 roles reach the tool');
  const a = build(related);
  const sam = a.team.members.find(x => x.role_id === 'r_cx0001');
  assert.ok(sam, 'the team board starts from the Role Architect');
  assert.equal(sam.name, 'Sam');
  // Save and resume.
  let r = await h.api('PUT', 'day/12/tool', { token: m.token, body: { answers: a } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.status, 'in_progress');
  const back = (await h.api('GET', 'day/12/tool', { token: m.token })).body.state.answers;
  assert.equal(back.rhythm.activities.length, 2);
  assert.equal(back.team.members.find(x => x.role_id === 'r_cx0001').id, sam.id, 'member IDs persist');
  // Day 12 needs the Implementation Commitment too.
  r = await h.api('POST', 'day/12/tool/submit', { token: m.token, body: { answers: back } });
  assert.equal(r.status, 400);
  const owner = E.ownerOf(E.normalize(DEF, back));
  back.commitment = { practice: 'A weekly team alignment meeting', change: 'implement', owner: owner.id, date: '2027-01-22', outcome: 'Everyone starts the week on the same priorities.' };
  back.review = E.reviewLocal(DEF, back, related);
  const saved = E.saveVersion(DEF, back, related, 'First version');
  r = await h.api('POST', 'day/12/tool/submit', { token: m.token, body: { answers: saved } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.status, 'completed');
  // Stays editable; an edit that isn't saved to the profile doesn't reach it.
  const edited = JSON.parse(JSON.stringify(r.body.answers));
  edited.commitment.practice = 'Stop the Friday status meeting';
  r = await h.api('PUT', 'day/12/tool', { token: m.token, body: { answers: edited } });
  assert.equal(r.status, 200);
  assert.equal(r.body.status, 'completed');
  // Business Profile: the saved system is shareable; the review stays private.
  const bp = (await h.api('GET', 'business-profile', { token: m.token })).body.business_profile;
  assert.equal(bp.days[12].title, 'Team Operating System');
  assert.equal(bp.days[12].status, 'completed');
  const t = bp.shareable.team_operating_system;
  assert.equal(t.commitment.practice, 'A weekly team alignment meeting');
  assert.ok(t.team.some(x => x.role_id === 'r_cx0001'));
  assert.ok(t.rhythm.every(x => typeof x.per_month === 'number' && Array.isArray(x.required)));
  assert.equal(t.versions.length, 1);
  assert.ok(bp.private.team_operating_system_analysis.review, 'the review is private');
  assert.ok(!/"friction"/.test(JSON.stringify(t)), 'the review stays out of the shareable section');
  assert.ok(!/salary|compensation|hourly rate/i.test(JSON.stringify(t)));
  // Library → My Tools opens the Toolkit view.
  const mine = (await h.api('GET', 'tools', { token: m.token })).body.tools.find(x => x.id === 'team-operating-system');
  assert.equal(mine.toolkit, true);
  assert.equal(mine.day_number, 12);
  // Admin numbering and read access; other members see nothing.
  const listed = (await h.api('GET', 'admin/tools', { token: h.adminToken })).body.tools;
  assert.equal(listed.find(x => x.id === 'team-operating-system').day, 12);
  const adm = (await h.api('GET', `admin/members/${m.user.id}/tools`, { token: h.adminToken })).body.tools.find(x => x.response.tool_id === 'team-operating-system');
  assert.equal(adm.response.answers.versions.length, 1);
  const other = await h.enroll(addr('tos-b'));
  assert.equal((await h.api('GET', 'day/12/tool', { token: other.token })).body.state.status, 'not_started');
});

test('assist: built-in rules without a key; AI with the member’s context, replies cleaned of research, money and unknown channels', async () => {
  const m = await h.enroll(addr('tos-c'));
  await seed(m);
  const related = (await h.api('GET', 'day/12/tool', { token: m.token })).body.related;
  const a = build(related);
  a.comms.protocols = a.comms.protocols.filter(p => p.category !== 'urgent');
  assert.equal((await h.api('PUT', 'day/12/tool', { token: m.token, body: { answers: a } })).status, 200);
  // Nothing saved yet can't be asked about.
  const empty = await h.enroll(addr('tos-d'));
  assert.equal((await h.api('POST', 'day/12/tool/assist', { token: empty.token, body: { action: 'rhythm_check' } })).status, 400);
  // No key: the tool's own rules.
  let r = await h.api('POST', 'day/12/tool/assist', { token: m.token, body: { action: 'review' } });
  assert.equal(r.status, 200);
  assert.equal(r.body.source, 'local');
  assert.equal(r.body.suggestions[0].kind, 'review');
  r = await h.api('POST', 'day/12/tool/assist', { token: m.token, body: { action: 'rhythm_check' } });
  assert.equal(r.body.suggestions[0].kind, 'rhythm_check');
  process.env.ANTHROPIC_API_KEY = 'sk-ant-test';
  process.env.ANTHROPIC_BASE_URL = h.mocks.base;
  h.mocks.state.aiCalls.length = 0;
  h.mocks.state.aiReply = { working: [{ area: 'communication', text: 'Slack is your one place for daily updates.' }, { area: 'rhythm', text: 'Research shows weekly meetings work.' }],
    friction: [{ area: 'rhythm', text: 'Your meetings cost $600 a month.', why: '' }, { area: 'escalation', text: 'Consult isn’t described yet.', why: 'Your team may not know when to ask a colleague.' }],
    improvements: [{ area: 'escalation', text: 'Describe the Consult level.', why: 'So the team knows when to ask someone else.' }], next: { text: 'Describe the Consult level this week.', why: 'It’s the gap in your matrix.' } };
  r = await h.api('POST', 'day/12/tool/assist', { token: m.token, body: { action: 'review' } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.source, 'ai');
  const rv = r.body.suggestions[0].review;
  assert.deepEqual(rv.working.map(x => x.text), ['Slack is your one place for daily updates.']);
  assert.deepEqual(rv.friction.map(x => x.text), ['Consult isn’t described yet.']);
  const sent = JSON.stringify(h.mocks.state.aiCalls.map(c => c.body));
  assert.match(sent, /Client Experience Manager/, 'the member’s team is in the prompt');
  assert.match(sent, /Never cite research/);
  assert.ok(!sent.includes(addr('tos-c')));
  // Protocols: channels must be the member's own.
  h.mocks.state.aiReply = { protocols: [{ category: 'urgent', channel: 'Carrier pigeon', response: 'immediate', owner: '', notes: 'Call first, then text.' }] };
  r = await h.api('POST', 'day/12/tool/assist', { token: m.token, body: { action: 'protocols' } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const p = r.body.suggestions[0].protocols[0];
  assert.equal(p.category, 'urgent');
  assert.notEqual(p.channel.name, 'Carrier pigeon');
  h.mocks.state.aiReply = null;
  delete process.env.ANTHROPIC_API_KEY;
});
