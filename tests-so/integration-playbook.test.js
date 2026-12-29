'use strict';
// Day 14 Business Systems Plan: one saved Week Three workspace (operating-playbook) opened through the
// business-systems-plan alias; reads the Business Profile, completes with a seven-day commitment, stays editable,
// shares the roadmap with the Business Profile, links back to earlier days, and other members can't see it.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { boot } = require('./support/harness');

const E = require(path.join(__dirname, '..', 'api', '_lib', 'toolkit', 'operating-playbook', 'engine.js'));
const DEF = require(path.join(__dirname, '..', 'api', '_lib', 'toolkit', 'operating-playbook', 'definition.v1.json'));
let h;
const DOMAIN = ['example', 'test'].join('.');
const addr = n => `${n}@${DOMAIN}`;
test.before(async () => {
  h = await boot();
  await h.setLiveDay(14);
  await h.sql`update so_days set status = 'published', is_sample = false, preview_published = true, published_at = now() where day_number <= 14`;
  for (const [n, t] of [[4, 'role-architect'], [9, 'tech-model-canvas'], [13, 'hiring-onboarding'], [14, 'business-systems-plan']])
    await h.sql`update so_days set tool_id = ${t} where day_number = ${n}`;
});
test.after(async () => { await h.close(); });

test('Day 14: alias, profile, roadmap, commitment, Business Profile, Library, admin, isolation', async () => {
  const m = await h.enroll(addr('opb-a'));
  const g = await h.api('GET', 'day/14/tool', { token: m.token });
  assert.equal(g.status, 200, JSON.stringify(g.body));
  assert.equal(g.body.definition.id, 'operating-playbook');
  assert.equal(g.body.module, 'systems');
  assert.deepEqual(g.body.modules, ['systems']);
  assert.equal(g.body.title, 'Business Systems Plan');
  assert.equal(g.body.day_completion, 'button');
  assert.ok(g.body.tool_days.includes(9) && g.body.tool_days.includes(13), 'plan sections link back to earlier days');
  assert.ok(g.body.related && g.body.related.profile, 'the Business Profile reaches the plan');
  assert.equal(g.body.related.profile.days[14].status, 'not_started');
  // Nothing saved in Week Two: every part reads Not yet established, nothing is suggested.
  assert.ok(E.planSections(DEF, {}, g.body.related).every(s => s.state === 'not_established'));
  assert.equal(g.body.state.status, 'not_started');

  // Save a roadmap action, resume.
  let a = E.addAction(DEF, {}, { title: 'Finish my Day 9 technology map', column: 'next_30' }).answers;
  a.systems.story_seen_at = new Date().toISOString();
  let r = await h.api('PUT', 'day/14/tool', { token: m.token, body: { answers: a } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.status, 'in_progress');
  const back = (await h.api('GET', 'day/14/tool', { token: m.token })).body.state.answers;
  assert.equal(back.roadmap.actions[0].title, 'Finish my Day 9 technology map');

  // Day 14 needs one seven-day commitment.
  r = await h.api('POST', 'day/14/tool/submit', { token: m.token, body: { answers: back } });
  assert.equal(r.status, 400);
  assert.ok(r.body.missing.some(x => x.id === 'commitment'));
  const x = E.addAction(DEF, back, { title: 'Book a weekly planning hour', column: 'next_7', target_date: '2027-01-24', owner: 'Me' });
  x.answers.systems.commitment_id = x.action.id;
  r = await h.api('POST', 'day/14/tool/submit', { token: m.token, body: { answers: x.answers } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.status, 'completed');
  assert.ok(r.body.answers.systems.completed_at);
  // Living: stays editable after saving.
  const edited = E.updateAction(DEF, r.body.answers, x.action.id, { status: 'done' });
  r = await h.api('PUT', 'day/14/tool', { token: m.token, body: { answers: edited } });
  assert.equal(r.status, 200);
  assert.equal(r.body.status, 'completed');
  assert.equal(r.body.answers.roadmap.actions.find(y => y.id === x.action.id).status, 'done');
  // Completing the day is a separate step (Complete Day 14).
  assert.equal((await h.api('POST', 'progress/14', { token: m.token, body: { completed: true } })).status, 200);

  // Business Profile: roadmap and commitment shareable, the stress test private; Day 14 status.
  const bp = (await h.api('GET', 'business-profile', { token: m.token })).body.business_profile;
  assert.equal(bp.days[14].status, 'completed');
  assert.equal(bp.shareable.systems_plan.commitment.title, 'Book a weekly planning hour');
  assert.equal(bp.shareable.systems_plan.roadmap.length, 2);
  assert.deepEqual(bp.private.systems_plan_analysis.stress, []);

  // Library → My Tools shows the Day 14 title.
  const lib = await h.api('GET', 'tools', { token: m.token });
  const card = JSON.stringify(lib.body);
  assert.match(card, /Business Systems Plan/);

  // Admin: picker numbered 14 and 21; read-only answers.
  const tools = (await h.api('GET', 'admin/tools', { token: h.adminToken })).body.tools;
  assert.equal(tools.find(t => t.id === 'business-systems-plan').day, 14);
  assert.equal(tools.find(t => t.id === 'operating-playbook').day, 21);
  const at = await h.api('GET', `admin/members/${m.user.id}/tools`, { token: h.adminToken });
  assert.equal(at.status, 200);
  assert.ok(JSON.stringify(at.body).includes('Book a weekly planning hour'));

  // Another member starts from nothing.
  const o = await h.enroll(addr('opb-b'));
  const og = await h.api('GET', 'day/14/tool', { token: o.token });
  assert.equal(og.body.state.status, 'not_started');
  assert.equal(og.body.state.answers.roadmap.actions.length, 0);
});

test('Day 21 opens the same saved workspace (one copy per member and cohort)', async () => {
  const m = await h.enroll(addr('opb-c'));
  const x = E.addAction(DEF, {}, { title: 'Shared action', column: 'next_7', target_date: '2027-01-24' });
  assert.equal((await h.api('PUT', 'day/14/tool', { token: m.token, body: { answers: x.answers } })).status, 200);
  await h.sql`update so_days set tool_id = 'operating-playbook', status = 'published', is_sample = false, published_at = now() where day_number = 21`;
  await h.setLiveDay(21);
  const g = await h.api('GET', 'day/21/tool', { token: m.token });
  assert.equal(g.status, 200, JSON.stringify(g.body));
  assert.equal(g.body.module, 'playbook');
  assert.deepEqual([...g.body.modules].sort(), ['playbook', 'systems']);
  assert.equal(g.body.state.answers.roadmap.actions[0].title, 'Shared action');
  const rows = await h.sql`select count(*)::int as n from so_tool_assignments where user_id = ${m.user.id} and tool_id = 'operating-playbook'`;
  assert.equal(rows[0].n, 1);
  await h.sql`update so_days set tool_id = null where day_number = 21`;
  await h.setLiveDay(14);
});
