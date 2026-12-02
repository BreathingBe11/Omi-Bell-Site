'use strict';
// Business Function Map on Day 2: a living tool that stays editable, reads the
// Day 1 Operations Audit, completes the day, and feeds the Blueprint interface.
const test = require('node:test');
const assert = require('node:assert/strict');
const { boot } = require('./support/harness');
const AE = require('../api/_lib/toolkit/operations-audit/engine.js');
const adef = require('../api/_lib/toolkit/operations-audit/definition.v1.json');
const ME = require('../api/_lib/toolkit/business-function-map/engine.js');
const mdef = require('../api/_lib/toolkit/business-function-map/definition.v1.json');

let h;
test.before(async () => {
  h = await boot();
  await h.setLiveDay(3);
  await h.sql`update so_days set status = 'published', is_sample = false, preview_published = true, published_at = now() where day_number <= 3`;
  await h.sql`update so_days set tool_id = 'operations-audit' where day_number = 1`;
  await h.sql`update so_days set tool_id = 'business-function-map' where day_number = 2`;
});
test.after(async () => { await h.close(); });

function map({ objective = 'reduce_dependence', owners = {}, next = {}, commit = true } = {}) {
  let a = ME.normalize(mdef, { objective: { id: objective } });
  for (const f of a.functions) f.current.owner = owners[f.id] || owners._ || 'me';
  a = ME.initNext(mdef, a);
  for (const [id, n] of Object.entries(next)) Object.assign(a.functions.find(f => f.id === id).next, n.next || {}), (a.functions.find(f => f.id === id).needs = n.needs || []);
  if (commit) a.commitment = { function_id: 'delivery', move: 'Write our delivery checklist', so_that: 'Jo can own delivery' };
  return a;
}

test('save, resume, complete Day 2, stay editable with regenerated analysis', async () => {
  const m = await h.enroll('map-a@example.com');
  let r = await h.api('GET', 'day/2/tool', { token: m.token });
  assert.equal(r.status, 200);
  assert.equal(r.body.definition.id, 'business-function-map');
  assert.equal(r.body.editable, true);
  assert.equal(r.body.related, null, 'no audit yet');
  assert.equal(r.body.state.answers.functions.length, 11);
  assert.ok(r.body.state.answers.functions.every(f => f.current.owner === ''), 'no prefilled ownership');

  const partial = ME.normalize(mdef, { objective: { id: 'grow' } });
  r = await h.api('PUT', 'day/2/tool', { token: m.token, body: { answers: partial } });
  assert.equal(r.body.status, 'in_progress');
  const inc = await h.api('POST', 'day/2/tool/submit', { token: m.token, body: { answers: partial } });
  assert.equal(inc.status, 400);
  assert.ok(inc.body.missing.some(x => x.id === 'commit_move'));

  const a = map({ owners: { finance: 'unassigned' }, next: { delivery: { next: { owner: 'team_member', person: 'Jo' }, needs: ['delegate'] } } });
  const s1 = await h.api('POST', 'day/2/tool/submit', { token: m.token, body: { answers: a } });
  assert.equal(s1.status, 200, JSON.stringify(s1.body));
  assert.equal(s1.body.status, 'completed');
  assert.equal(s1.body.results.metrics.unassigned_now, 1);
  assert.ok(s1.body.results.generated_at);
  assert.equal(s1.body.results.priority_function.id, 'delivery');
  assert.equal(s1.body.results.commitment, 'My next move is to write our delivery checklist so that Jo can own delivery.');
  // Saving doesn't complete the day; the member clicks Complete Day 2 (the existing progress call).
  let day = await h.api('GET', 'day/2', { token: m.token });
  assert.equal(day.body.day.progress.completed_at, null);
  assert.equal((await h.api('GET', 'day/2/tool', { token: m.token })).body.day_completion, 'button');
  assert.equal((await h.api('POST', 'progress/2', { token: m.token, body: { completed: true } })).status, 200);
  day = await h.api('GET', 'day/2', { token: m.token });
  assert.ok(day.body.day.progress.completed_at, 'Day 2 marked complete');
  assert.equal((await h.api('GET', 'day/2/tool', { token: m.token })).body.day_completed, true);
  assert.equal(day.body.day.tool.status, 'completed');
  assert.equal(day.body.day.tool.editable, true);

  // Edit after completion: saved, still completed, analysis regenerated.
  a.functions.find(f => f.id === 'people').current.owner = 'unassigned';
  const e1 = await h.api('PUT', 'day/2/tool', { token: m.token, body: { answers: a } });
  assert.equal(e1.body.status, 'completed');
  assert.equal(e1.body.results.metrics.unassigned_now, 2);
  assert.ok(e1.body.results.analysis.reveals.some(x => /People & Human Resources/.test(x)));
  // An edit that leaves it incomplete keeps the last analysis and marks it in progress.
  const bad = JSON.parse(JSON.stringify(a)); bad.commitment.move = '';
  const e2 = await h.api('PUT', 'day/2/tool', { token: m.token, body: { answers: bad } });
  assert.equal(e2.body.status, 'in_progress');
  assert.equal(e2.body.results.metrics.unassigned_now, 2);
  const s2 = await h.api('POST', 'day/2/tool/submit', { token: m.token, body: { answers: a } });
  assert.equal(s2.body.submitted_at, s1.body.submitted_at, 'first completion date kept');
  assert.equal((await h.sql`select count(*)::int as n from so_tool_assignments where tool_id = 'business-function-map' and user_id = ${m.user.id}`)[0].n, 1);

  const lib = await h.api('GET', 'tools', { token: m.token });
  const card = lib.body.tools.find(t => t.id === 'business-function-map');
  assert.equal(card.profile, 'Next move: Client or Product Delivery');
  assert.equal(card.progress_label, '5 of 5 steps done');
});

test('Day 1 Operations Audit findings shape the analysis (by the audit’s own IDs)', async () => {
  const m = await h.enroll('map-b@example.com');
  const aud = { checklist: Object.fromEntries(AE.checklistItems(adef).map(i => [i.id, 'yes'])), clarity: Object.fromEntries(AE.clarityQuestions(adef).map(q => [q.id, 'c'])) };
  aud.checklist.written_sops = 'no'; delete aud.checklist.sop_access; aud.clarity.ownership = 'b';
  assert.equal((await h.api('POST', 'day/1/tool/submit', { token: m.token, body: { answers: aud } })).status, 200);
  const g = await h.api('GET', 'day/2/tool', { token: m.token });
  assert.deepEqual(g.body.related.audit_gaps.sort(), ['checklist.written_sops', 'clarity.ownership']);
  const s = await h.api('POST', 'day/2/tool/submit', { token: m.token, body: { answers: map({ next: { delivery: { next: { owner: 'team_member', person: 'Jo' }, needs: ['delegate'] } } }) } });
  assert.ok(s.body.results.used_audit);
  assert.ok(s.body.results.matched.includes('delegation_without_infrastructure'));
  assert.equal(s.body.results.analysis.focus[0].id, 'document_before_transfer');
  // The audit itself is still final once submitted.
  const again = await h.api('PUT', 'day/1/tool', { token: m.token, body: { answers: { checklist: { mission: 'no' } } } });
  assert.equal(again.body.answers.checklist.mission, 'yes');
});

test('Blueprint interface: the Business Structure section from the saved map; nothing for others', async () => {
  const m = await h.enroll('map-c@example.com');
  assert.equal((await h.api('GET', 'blueprint/business-structure', { token: m.token })).body.business_structure, null);
  await h.api('POST', 'day/2/tool/submit', { token: m.token, body: { answers: map({ objective: 'grow' }) } });
  const b = (await h.api('GET', 'blueprint/business-structure', { token: m.token })).body.business_structure;
  assert.equal(b.objective.label, 'Growing revenue and capacity');
  assert.equal(b.functions.length, 11);
  assert.equal(b.functions[0].id, 'leadership');
  assert.ok(b.metrics && b.analysis && b.recommendations.length);
  assert.equal(b.commitment.function_id, 'delivery');
  assert.equal(b.status, 'completed');
  assert.ok(b.analysis_generated_at);
  const { businessFunctions } = require('../api/_lib/so/blueprint');
  const fns = await businessFunctions(h.sql, m.user.id, (await h.cohort()).id);
  assert.equal(fns[3].id, 'delivery');
  const other = await h.enroll('map-d@example.com');
  assert.equal((await h.api('GET', 'blueprint/business-structure', { token: other.token })).body.business_structure, null);
});

test('authorization: own data only, admins read, member view read-only, locked days closed', async () => {
  const m = await h.enroll('map-e@example.com');
  await h.api('PUT', 'day/2/tool', { token: m.token, body: { answers: map({ commit: false }) } });
  const other = await h.enroll('map-f@example.com');
  const o = await h.api('GET', 'day/2/tool', { token: other.token });
  assert.ok(o.body.state.answers.functions.every(f => f.current.owner === ''));
  assert.equal((await h.api('GET', 'day/2/tool')).status, 401);
  const adm = await h.api('GET', `admin/members/${m.user.id}/tools`, { token: h.adminToken });
  assert.equal(adm.body.tools[0].response.tool_id, 'business-function-map');
  assert.equal(adm.body.tools[0].definition.id, 'business-function-map');
  const pv = { 'X-SO-Preview': '1' };
  assert.equal((await h.api('GET', 'day/2/tool', { token: h.adminToken, headers: pv })).status, 200);
  assert.equal((await h.api('PUT', 'day/2/tool', { token: h.adminToken, headers: pv, body: { answers: {} } })).status, 409);
  assert.equal((await h.api('POST', 'day/2/tool/sections/checklist/complete', { token: m.token, body: { answers: {} } })).status, 404, 'no audit-only routes');
  await h.sql`update so_days set tool_id = 'business-function-map' where day_number = 6`;
  assert.equal((await h.api('GET', 'day/6/tool', { token: m.token })).status, 403);
});
