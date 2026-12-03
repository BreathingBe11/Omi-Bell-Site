'use strict';
// Day 7 Week One milestone (Business Architecture Blueprint): reads the Business Profile, links back to
// Days 1–6, writes the AI narrative only with a key, saves the closing reflection into My Journal once.
const test = require('node:test');
const assert = require('node:assert/strict');
const { boot } = require('./support/harness');
const AE = require('../api/_lib/toolkit/operations-audit/engine.js');
const adef = require('../api/_lib/toolkit/operations-audit/definition.v1.json');
const ME = require('../api/_lib/toolkit/business-function-map/engine.js');
const mdef = require('../api/_lib/toolkit/business-function-map/definition.v1.json');

let h;
test.before(async () => {
  delete process.env.ANTHROPIC_API_KEY;
  h = await boot();
  await h.setLiveDay(7);
  await h.sql`update so_days set status = 'published', is_sample = false, preview_published = true, published_at = now() where day_number <= 7`;
  for (const [n, t] of [[1, 'operations-audit'], [2, 'business-function-map'], [4, 'role-architect'], [7, 'architecture-blueprint']]) await h.sql`update so_days set tool_id = ${t} where day_number = ${n}`;
});
test.after(async () => { delete process.env.ANTHROPIC_API_KEY; delete process.env.ANTHROPIC_BASE_URL; await h.close(); });

test('Day 7 opens the milestone with the member’s Business Profile and links to the earlier tools', async () => {
  const m = await h.enroll('ms-a@example.com');
  let g = await h.api('GET', 'day/7/tool', { token: m.token });
  assert.equal(g.status, 200);
  assert.equal(g.body.kind, 'milestone');
  assert.equal(g.body.definition.id, 'architecture-blueprint');
  assert.equal(g.body.day_completion, 'button');
  assert.deepEqual(g.body.tool_days, [1, 2, 4], 'only earlier days that have a tool');
  assert.equal(g.body.related.profile.days[1].status, 'not_started', 'an empty week still opens');
  const aud = { checklist: Object.fromEntries(AE.checklistItems(adef).map(i => [i.id, 'yes'])), clarity: Object.fromEntries(AE.clarityQuestions(adef).map(q => [q.id, 'c'])) };
  aud.checklist.written_sops = 'no'; delete aud.checklist.sop_access;
  await h.api('POST', 'day/1/tool/submit', { token: m.token, body: { answers: aud } });
  const map = ME.normalize(mdef, { objective: { ids: ['grow'] } });
  map.functions.forEach(f => { f.current.owner = 'me'; });
  await h.api('PUT', 'day/2/tool', { token: m.token, body: { answers: map } });
  g = await h.api('GET', 'day/7/tool', { token: m.token });
  const p = g.body.related.profile;
  assert.equal(p.days[1].status, 'completed');
  assert.ok(p.private.operations_audit.strengths.includes('Mission'), 'strengths come through');
  assert.ok(p.shareable.business_structure.functions.length > 5);
  // A name typed on the Day 6 document flows into the profile for the Blueprint.
  await h.sql`update so_days set tool_id = 'working-standards' where day_number = 6`;
  await h.api('PUT', 'day/6/tool', { token: m.token, body: { answers: { doc: { company_name: 'Bright Path' } } } });
  assert.equal((await h.api('GET', 'day/7/tool', { token: m.token })).body.related.profile.business.document_names.standards, 'Bright Path');
  await h.sql`update so_days set tool_id = null where day_number = 6`;
  const card = (await h.api('GET', 'tools', { token: m.token })).body.tools.find(t => t.day_number === 7);
  assert.equal(card.kind, 'milestone');
});

test('AI narrative only with a key: longer budget, cleaned to real scenes and observations, no account details', async () => {
  const m = await h.enroll('ms-b@example.com');
  const map = ME.normalize(mdef, { objective: { ids: ['grow'] } });
  map.functions.forEach(f => { f.current.owner = 'me'; });
  await h.api('PUT', 'day/2/tool', { token: m.token, body: { answers: map } });
  assert.equal((await h.api('POST', 'day/7/tool/synthesize', { token: m.token, body: {} })).status, 409, 'no key: the written story stands');
  process.env.ANTHROPIC_API_KEY = 'sk-ant-test';
  process.env.ANTHROPIC_BASE_URL = h.mocks.base;
  h.mocks.state.aiCalls.length = 0;
  h.mocks.state.aiReply = { executive_summary: 'Your week, summarized.', scenes: [{ id: 'growth', narrative: 'You mapped your functions.' }, { id: 'invented', narrative: 'x' }], alignment: [] };
  const r = await h.api('POST', 'day/7/tool/synthesize', { token: m.token, body: {} });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.executive_summary, 'Your week, summarized.');
  assert.deepEqual(Object.keys(r.body.scenes), ['growth']);
  assert.ok(r.body.sig);
  const call = h.mocks.state.aiCalls[0].body;
  assert.equal(call.max_tokens, 8000);
  assert.ok(!JSON.stringify(call).includes('ms-b@example.com'));
  h.mocks.state.aiReply = null;
  delete process.env.ANTHROPIC_API_KEY;
});

test('closing reflection: required fields, saved once into My Journal and updated on later saves; Day 7 by button', async () => {
  const m = await h.enroll('ms-c@example.com');
  const bad = await h.api('POST', 'day/7/tool/submit', { token: m.token, body: { answers: { reflection: { text: 'Less firefighting.' } } } });
  assert.equal(bad.status, 400);
  let r = await h.api('POST', 'day/7/tool/submit', { token: m.token, body: { answers: { story_seen_at: '2027-01-10T15:00:00.000Z', recs: { auth_philosophy: { status: 'accepted' } }, reflection: { text: 'Less firefighting.', commitment: 'Tell Sam about the refund limit.' } } } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.status, 'completed');
  const noteId = r.body.answers.reflection.journal_note_id;
  assert.match(noteId, /^[0-9a-f-]{36}$/);
  let notes = await h.sql`select id, title, body from so_journal_notes where user_id = ${m.user.id}`;
  assert.equal(notes.length, 1);
  assert.equal(notes[0].title, 'Day 7 · Week One reflection');
  assert.match(notes[0].body, /Less firefighting\.[\s\S]*My seven-day change: Tell Sam about the refund limit\./);
  r = await h.api('POST', 'day/7/tool/submit', { token: m.token, body: { answers: Object.assign({}, r.body.answers, { reflection: Object.assign({}, r.body.answers.reflection, { commitment: 'Share the refund limit in Monday’s meeting.' }) }) } });
  notes = await h.sql`select id, body from so_journal_notes where user_id = ${m.user.id}`;
  assert.equal(notes.length, 1, 'updated, not duplicated');
  assert.match(notes[0].body, /Monday’s meeting/);
  assert.equal((await h.api('GET', 'day/7', { token: m.token })).body.day.progress.completed_at, null);
  assert.equal((await h.api('POST', 'progress/7', { token: m.token, body: { completed: true } })).status, 200);
});

test('isolation and member view', async () => {
  const m = await h.enroll('ms-d@example.com');
  await h.api('POST', 'day/7/tool/submit', { token: m.token, body: { answers: { reflection: { text: 'Private words.', commitment: 'One change.' } } } });
  const other = await h.enroll('ms-e@example.com');
  const g = await h.api('GET', 'day/7/tool', { token: other.token });
  assert.equal(g.body.state.answers.reflection.text, '');
  assert.ok(!JSON.stringify(g.body).includes('Private words.'));
  const pv = { 'X-SO-Preview': '1' };
  const pg = await h.api('GET', 'day/7/tool', { token: h.adminToken, headers: pv });
  assert.equal(pg.status, 200);
  assert.equal(pg.body.related, null, 'member view shows no one’s data');
  assert.equal((await h.api('PUT', 'day/7/tool', { token: h.adminToken, headers: pv, body: { answers: {} } })).status, 409);
  assert.equal((await h.api('POST', 'day/7/tool/synthesize', { token: h.adminToken, headers: pv, body: {} })).status, 409);
});
