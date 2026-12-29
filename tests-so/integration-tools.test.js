'use strict';
// Toolkit tools on cohort days: the Operations Audit saved per member and per day.
const test = require('node:test');
const assert = require('node:assert/strict');
const { boot } = require('./support/harness');
const E = require('../api/_lib/toolkit/operations-audit/engine.js');
const def = require('../api/_lib/toolkit/operations-audit/definition.v1.json');

let h;
test.before(async () => {
  h = await boot();
  await h.setLiveDay(3);
  await h.sql`update so_days set status = 'published', is_sample = false, preview_published = true, published_at = now() where day_number <= 4`;
  await h.sql`update so_days set tool_id = 'operations-audit' where day_number in (1, 3)`;
});
test.after(async () => { await h.close(); });

const ALL_YES = () => ({ checklist: Object.fromEntries(E.checklistItems(def).map(i => [i.id, 'yes'])), clarity: Object.fromEntries(E.clarityQuestions(def).map(q => [q.id, 'c'])) });

test('assignment per member and day: autosave, resume, separate days, section completion', async () => {
  const m = await h.enroll('audit-a@example.com');
  let r = await h.api('GET', 'day/1/tool', { token: m.token });
  assert.equal(r.status, 200);
  assert.equal(r.body.definition.id, 'operations-audit');
  assert.equal(r.body.context, 'reset');
  assert.equal(r.body.state.status, 'not_started');
  assert.equal(r.body.state.assignment_id, null);

  r = await h.api('PUT', 'day/1/tool', { token: m.token, body: { answers: { checklist: { mission: 'no', written_sops: 'yes', sop_access: 'partly', bogus: 'yes', vision: 'maybe' }, clarity: { purpose: 'z' } } } });
  assert.equal(r.status, 200);
  assert.equal(r.body.status, 'in_progress');
  assert.deepEqual(r.body.answers, { checklist: { mission: 'no', written_sops: 'yes', sop_access: 'partly' }, clarity: {} }, 'unknown items and options dropped');
  // SOP rule on the server: No drops the old SOP access answer.
  r = await h.api('PUT', 'day/1/tool', { token: m.token, body: { answers: { checklist: { mission: 'no', written_sops: 'no', sop_access: 'partly' } } } });
  assert.equal(r.body.answers.checklist.sop_access, undefined);
  // N/A only where allowed.
  r = await h.api('PUT', 'day/1/tool', { token: m.token, body: { answers: { checklist: { mission: 'not_applicable_yet', onboarding: 'not_applicable_yet' } } } });
  assert.deepEqual(r.body.answers.checklist, { onboarding: 'not_applicable_yet' });

  // Resume: same assignment from any entry point.
  const again = await h.api('GET', 'day/1/tool', { token: m.token });
  assert.equal(again.body.state.assignment_id, r.body.assignment_id);
  assert.deepEqual(again.body.state.answers.checklist, { onboarding: 'not_applicable_yet' });
  // Day 3 is a separate assignment with its own answers.
  const d3 = await h.api('GET', 'day/3/tool', { token: m.token });
  assert.equal(d3.body.state.assignment_id, null);
  assert.deepEqual(d3.body.state.answers, { checklist: {}, clarity: {} });

  // Completing the checklist needs every applicable answer.
  const inc = await h.api('POST', 'day/1/tool/sections/checklist/complete', { token: m.token, body: { answers: { checklist: { mission: 'yes' } } } });
  assert.equal(inc.status, 400);
  assert.equal(inc.body.error, 'incomplete');
  assert.ok(inc.body.missing.includes('vision'));
  const a = ALL_YES(); a.checklist.written_sops = 'no'; delete a.checklist.sop_access;
  const ok = await h.api('POST', 'day/1/tool/sections/checklist/complete', { token: m.token, body: { answers: { checklist: a.checklist } } });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.ok(ok.body.section_completed_at.checklist);
  assert.equal(ok.body.section_completed_at.clarity, undefined);
});

test('submit: validated, scored on the server, safe to retry; focus from flagged gaps', async () => {
  const m = await h.enroll('audit-b@example.com');
  const a = ALL_YES();
  a.checklist.defined_metrics = 'no'; a.checklist.reviewed_scorecard = 'partly';
  // Client-sent results are ignored: the server calculates.
  const missing = await h.api('POST', 'day/3/tool/submit', { token: m.token, body: { answers: { checklist: a.checklist, clarity: { purpose: 'c' } } } });
  assert.equal(missing.status, 400);
  assert.equal(missing.body.section, 'clarity');
  assert.equal(missing.body.missing.length, 5);
  const s1 = await h.api('POST', 'day/3/tool/submit', { token: m.token, body: { answers: a, results: { profile: { name: 'Hacked' } } } });
  assert.equal(s1.status, 200, JSON.stringify(s1.body));
  assert.equal(s1.body.status, 'completed');
  assert.equal(s1.body.results.profile.name, 'Smooth Operator');
  assert.equal(s1.body.results.recommendations.heading, 'What You’ll Build in the Reset');
  assert.equal(s1.body.results.recommendations.groups[0].label, 'Week 3 · Business scorecard');
  assert.equal(s1.body.results.checklist.total.counts.no, 1, 'Smooth Operator with a missing checklist item');
  assert.ok(s1.body.section_completed_at.checklist && s1.body.section_completed_at.clarity);
  // Retry (e.g. a dropped connection) returns the same result, even with different answers.
  const changed = ALL_YES(); changed.clarity = Object.fromEntries(Object.keys(changed.clarity).map(k => [k, 'a']));
  const s2 = await h.api('POST', 'day/3/tool/submit', { token: m.token, body: { answers: changed } });
  assert.equal(s2.status, 200);
  assert.equal(s2.body.submitted_at, s1.body.submitted_at);
  assert.equal(s2.body.results.profile.name, 'Smooth Operator');
  // Autosave after submission changes nothing.
  const s3 = await h.api('PUT', 'day/3/tool', { token: m.token, body: { answers: changed } });
  assert.equal(s3.body.answers.clarity.purpose, 'c');
  assert.equal((await h.sql`select count(*)::int as n from so_tool_assignments where user_id = ${m.user.id}`)[0].n, 1);

  // Focus gap.
  assert.equal((await h.api('PUT', 'day/3/tool/focus', { token: m.token, body: { focus_gap: { section: 'checklist', item: 'mission' } } })).status, 400, 'not a flagged gap');
  const f = await h.api('PUT', 'day/3/tool/focus', { token: m.token, body: { focus_gap: { section: 'checklist', item: 'defined_metrics' } } });
  assert.equal(f.status, 200);
  assert.deepEqual(f.body.focus_gap, { section: 'checklist', item: 'defined_metrics', label: 'Defined metrics' });
  assert.equal((await h.api('PUT', 'day/3/tool/focus', { token: m.token, body: { focus_gap: null } })).body.focus_gap, null);
  const before = await h.enroll('audit-c@example.com');
  assert.equal((await h.api('PUT', 'day/3/tool/focus', { token: before.token, body: { focus_gap: { section: 'checklist', item: 'mission' } } })).status, 409);

  // Day page and Library get the completion state.
  const day = await h.api('GET', 'day/3', { token: m.token });
  assert.equal(day.body.day.tool.status, 'completed');
  assert.equal(day.body.day.tool.profile, 'Smooth Operator');
  const lib = await h.api('GET', 'tools', { token: m.token });
  assert.deepEqual(lib.body.tools.map(t => [t.day_number, t.status]), [[1, 'not_started'], [3, 'completed']]);
  const cal = await h.api('GET', 'calendar', { token: m.token });
  assert.equal(cal.body.days.find(d => d.day_number === 1).tool_title, 'Operations Audit');
});

test('no-gaps submission', async () => {
  const m = await h.enroll('audit-d@example.com');
  const r = await h.api('POST', 'day/1/tool/submit', { token: m.token, body: { answers: ALL_YES() } });
  assert.equal(r.body.results.no_gaps, true);
  assert.equal(r.body.results.recommendations.groups.length, 0);
});

test('authorization: members only, unlocked days only, own work only; admins read; member view is read-only', async () => {
  const m = await h.enroll('audit-e@example.com');
  assert.equal((await h.api('GET', 'day/1/tool')).status, 401);
  const outsider = await h.mocks.signIn('not-enrolled@example.com');
  assert.equal((await h.api('GET', 'day/1/tool', { token: outsider.token })).status, 403);
  assert.equal((await h.api('PUT', 'day/1/tool', { token: outsider.token, body: { answers: {} } })).status, 403);
  assert.equal((await h.api('GET', 'day/2/tool', { token: m.token })).status, 404, 'no tool on day 2');
  await h.sql`update so_days set tool_id = 'operations-audit' where day_number = 5`;
  assert.equal((await h.api('GET', 'day/5/tool', { token: m.token })).status, 403, 'locked day');
  // Another member's answers never show up.
  await h.api('PUT', 'day/1/tool', { token: m.token, body: { answers: { checklist: { mission: 'partly' } } } });
  const other = await h.enroll('audit-f@example.com');
  assert.deepEqual((await h.api('GET', 'day/1/tool', { token: other.token })).body.state.answers.checklist, {});
  // Admin read-only view, with the member's definition version.
  assert.equal((await h.api('GET', `admin/members/${m.user.id}/tools`, { token: other.token })).status, 403);
  const adm = await h.api('GET', `admin/members/${m.user.id}/tools`, { token: h.adminToken });
  assert.equal(adm.status, 200);
  assert.equal(adm.body.tools.length, 1);
  assert.equal(adm.body.tools[0].day_number, 1);
  assert.equal(adm.body.tools[0].definition.version, 1);
  assert.equal(adm.body.tools[0].response.answers.checklist.mission, 'partly');
  assert.ok((await h.api('GET', 'admin/tools', { token: h.adminToken })).body.tools.some(t => t.id === 'operations-audit'));
  const listed = (await h.api('GET', 'admin/tools', { token: h.adminToken })).body.tools;
  assert.deepEqual(listed.filter(t => t.day).map(t => [t.day, t.id]), [[1, 'operations-audit'], [2, 'business-function-map'], [3, 'leadership-standards'], [4, 'role-architect'],
    [5, 'decision-rights'], [6, 'working-standards'], [7, 'architecture-blueprint'], [8, 'operational-systems-audit'], [9, 'tech-model-canvas'], [10, 'business-process-mapper'], [11, 'sop-builder'],
    [12, 'team-operating-system'], [13, 'hiring-onboarding'], [14, 'business-systems-plan'], [15, 'goals-kpis'], [16, 'business-performance'], [17, 'team-performance'], [18, 'business-scorecards'], [19, 'decision-loop'], [21, 'operating-playbook']], 'numbered by day, in day order');
  // Member view: sees the tool, can't save.
  const pv = { 'X-SO-Preview': '1' };
  const g = await h.api('GET', 'day/1/tool', { token: h.adminToken, headers: pv });
  assert.equal(g.status, 200);
  assert.equal(g.body.state.status, 'not_started');
  assert.equal((await h.api('PUT', 'day/1/tool', { token: h.adminToken, headers: pv, body: { answers: {} } })).status, 409);
});

test('admin: attach a tool to a day; unknown tools refused; a tool counts as the day’s action', async () => {
  const bad = await h.api('PUT', 'admin/days/6', { token: h.adminToken, body: { tool_id: 'nope' } });
  assert.equal(bad.status, 400);
  const ok = await h.api('PUT', 'admin/days/6', { token: h.adminToken, body: { tool_id: 'operations-audit', action_title: '', action_body: '' } });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal((await h.sql`select tool_id from so_days where day_number = 6`)[0].tool_id, 'operations-audit');
  const pub = await h.api('PUT', 'admin/days/6', { token: h.adminToken, body: { status: 'published', is_sample: false, reflection_prompt: 'Q?' } });
  assert.equal(pub.status, 200, JSON.stringify(pub.body));
  const clear = await h.api('PUT', 'admin/days/6', { token: h.adminToken, body: { tool_id: null, status: 'draft' } });
  assert.equal((await h.sql`select tool_id from so_days where day_number = 6`)[0].tool_id, null);
  assert.equal(clear.status, 200);
});

test('account deletion removes tool responses', async () => {
  const m = await h.enroll('audit-g@example.com');
  await h.api('PUT', 'day/1/tool', { token: m.token, body: { answers: { checklist: { mission: 'yes' } } } });
  await h.sql`delete from auth.users where id = ${m.user.id}`;
  assert.equal((await h.sql`select count(*)::int as n from so_tool_assignments where user_id = ${m.user.id}`)[0].n, 0);
});

test('the server and browser copies of the engine match', () => {
  const fs = require('fs');
  assert.equal(fs.readFileSync('api/_lib/toolkit/operations-audit/engine.js', 'utf8'), fs.readFileSync('smoothoperators/assets/toolkit/operations-audit/engine.js', 'utf8'));
  assert.deepEqual(E.checkDefinition(def), []);
});

test('one date per day: an old scheduled publish time no longer holds a day back, and saving clears it', async () => {
  const m = await h.enroll('one-date@example.com');
  await h.sql`update so_days set publish_at = now() + interval '30 days' where day_number = 2`;
  const r = await h.api('GET', 'day/2', { token: m.token });
  assert.equal(r.body.day.state, 'available', 'published + its date has come = open');
  const got = await h.api('GET', 'admin/days/2', { token: h.adminToken });
  assert.ok(got.body.day.unlock_at, 'the editor gets the day’s date');
  await h.api('PUT', 'admin/days/2', { token: h.adminToken, body: { title: got.body.day.title, publish_local: '2030-01-01T00:00' } });
  assert.equal((await h.sql`select publish_at from so_days where day_number = 2`)[0].publish_at, null);
});
