'use strict';
// Working Standards Builder on Day 6: reads Day 1, 3, 4 and 5; one saved standard completes the daily action;
// stays editable; AI suggestions only with a key; the Blueprint interface exposes structured standards.
const test = require('node:test');
const assert = require('node:assert/strict');
const { boot } = require('./support/harness');
const LE = require('../api/_lib/toolkit/leadership-standards/engine.js');
const ldef = require('../api/_lib/toolkit/leadership-standards/definition.v1.json');
const AE = require('../api/_lib/toolkit/operations-audit/engine.js');
const adef = require('../api/_lib/toolkit/operations-audit/definition.v1.json');

let h;
test.before(async () => {
  delete process.env.ANTHROPIC_API_KEY;
  h = await boot();
  await h.setLiveDay(6);
  await h.sql`update so_days set status = 'published', is_sample = false, preview_published = true, published_at = now() where day_number <= 6`;
  await h.sql`update so_days set tool_id = 'operations-audit' where day_number = 1`;
  await h.sql`update so_days set tool_id = 'leadership-standards' where day_number = 3`;
  await h.sql`update so_days set tool_id = 'role-architect' where day_number = 4`;
  await h.sql`update so_days set tool_id = 'decision-rights' where day_number = 5`;
  await h.sql`update so_days set tool_id = 'working-standards' where day_number = 6`;
});
test.after(async () => { delete process.env.ANTHROPIC_API_KEY; delete process.env.ANTHROPIC_BASE_URL; await h.close(); });

const T0 = '2026-12-01T10:00:00.000Z';
const S = over => Object.assign({ id: 'w_a00001', name: 'Delays communicated early', category: 'communication', value: 'Accountability', behavior: 'We communicate proactively.',
  standard: 'Assignment owners communicate anticipated delays before the deadline, including the reason, its impact and a revised delivery date.', roles: ['all'],
  trigger: 'As soon as a deadline is at risk.', success: 'No deadline passes without notice.', exception: 'Escalate client-affecting delays to the Client Experience Manager the same day.', status: 'saved', created_at: T0, updated_at: T0 }, over || {});

test('one saved standard completes the daily action; drafts don’t; stays editable; Day 6 by button; Blueprint interface', async () => {
  const m = await h.enroll('ws-a@example.com');
  const g = await h.api('GET', 'day/6/tool', { token: m.token });
  assert.equal(g.status, 200);
  assert.equal(g.body.definition.id, 'working-standards');
  assert.equal(g.body.day_completion, 'button');
  assert.equal(g.body.related, null, 'nothing earlier, nothing invented');
  let r = await h.api('PUT', 'day/6/tool', { token: m.token, body: { answers: { friction: { ids: ['follow_up'] }, standards: [S({ status: 'draft' })] } } });
  assert.equal(r.body.status, 'in_progress');
  assert.equal((await h.api('POST', 'day/6/tool/submit', { token: m.token, body: { answers: { standards: [S({ status: 'draft' })] } } })).status, 400);
  r = await h.api('POST', 'day/6/tool/submit', { token: m.token, body: { answers: { friction: { ids: ['follow_up'] }, standards: [S()] } } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.status, 'completed');
  assert.equal(r.body.results.total, 1);
  r = await h.api('PUT', 'day/6/tool', { token: m.token, body: { answers: { standards: [S(), S({ id: 'w_b00001', name: 'Vague', category: 'quality', standard: 'Do better work.' })] } } });
  assert.equal(r.body.results.total, 2, 'still editable; results regenerate');
  assert.ok(r.body.results.findings.some(f => f.id === 'intentions'));
  assert.equal((await h.api('POST', 'progress/6', { token: m.token, body: { completed: true } })).status, 200);
  assert.equal((await h.api('GET', 'tools', { token: m.token })).body.tools.find(t => t.id === 'working-standards').profile, '2 working standards');
  const bp = (await h.api('GET', 'blueprint/working-standards', { token: m.token })).body.working_standards;
  assert.deepEqual(bp.standards.map(s => s.id), ['w_a00001', 'w_b00001']);
  assert.equal(bp.standards[0].definition_status, 'well_defined');
  assert.equal(bp.standards[1].criteria.clarity, 'needs_definition');
  assert.ok(Array.isArray(bp.findings) && bp.next_actions.length);
});

test('earlier days personalize Day 6: Day 1 gaps, Day 3 values and behaviors, Day 4 roles, Day 5 decision rights', async () => {
  const m = await h.enroll('ws-b@example.com');
  const aud = { checklist: Object.fromEntries(AE.checklistItems(adef).map(i => [i.id, 'yes'])), clarity: Object.fromEntries(AE.clarityQuestions(adef).map(q => [q.id, 'c'])) };
  aud.checklist.written_sops = 'no'; delete aud.checklist.sop_access;
  assert.equal((await h.api('POST', 'day/1/tool/submit', { token: m.token, body: { answers: aud } })).status, 200);
  const la = LE.normalize(ldef, { q: { decisions: { current: 'approval', ideal: 'within_role' }, mistakes: { current: 'correct_myself', ideal: 'propose_solution' }, delegation: { current: 'closely_involved', ideal: 'transfer_authority' },
    communication: { current: ['as_needed'], ideal: ['written'] }, accountability: { current: 'take_over', ideal: 'examine_clarity' }, conflict: { current: 'direct', ideal: 'direct' }, pressure: { current: 'more_involved', ideal: 'consult_closest' } },
    commitments: { ids: ['clear_direction'] }, expectations: { ids: ['ownership'] }, intention: { can: 'serve clients', without: 'approve every decision' }, values: [{ id: 'accountability' }, { id: 'trust' }, { id: 'c_joy', name: 'Joy' }] });
  la.philosophy.approved = true; la.values.forEach(v => { v.definition_approved = true; v.standards.approved = true; });
  assert.equal((await h.api('POST', 'day/3/tool/submit', { token: m.token, body: { answers: la } })).status, 200);
  const roles = [{ id: 'r_cx0001', title: 'Client Experience Manager', function_ids: ['customer_experience'], arrangement: 'employee', status: 'current' }, { id: 'r_ceo001', title: 'CEO', function_ids: ['leadership'], arrangement: 'owner', status: 'current' }];
  await h.api('PUT', 'day/4/tool', { token: m.token, body: { answers: { roles } } });
  await h.api('PUT', 'day/5/tool', { token: m.token, body: { answers: { roles, decision_rights: { decisions: [{ id: 'd_ref001', name: 'Issue customer refunds', function_id: 'customer_experience', role_id: 'r_cx0001', level: 'independent', approved: true, threshold_amount: 250 }] } } } });
  const g = await h.api('GET', 'day/6/tool', { token: m.token });
  const rel = g.body.related;
  assert.deepEqual(rel.audit_gaps, ['checklist.written_sops']);
  assert.deepEqual(rel.leadership.values, ['Accountability', 'Trust', 'Joy']);
  assert.ok(rel.leadership.values_detail[0].looks.length, 'Day 3 behaviors come through');
  assert.deepEqual(rel.roles.map(r => r.title), ['Client Experience Manager', 'CEO']);
  assert.equal(rel.decisions[0].name, 'Issue customer refunds');
  assert.match(rel.decisions[0].standard, /may independently issue customer refunds up to \$250/);
  // A standard that sends that decision to the owner conflicts with Day 5.
  const conflict = S({ id: 'w_c00001', name: 'Customer refunds', category: 'customer_experience', standard: 'Issue customer refunds only after the owner’s approval, within the refund policy.', exception: '' });
  const r = await h.api('POST', 'day/6/tool/submit', { token: m.token, body: { answers: { standards: [conflict] } } });
  assert.ok(r.body.results.findings.some(f => f.id === 'decision_conflict' && f.kind === 'confirmed'));
  assert.ok(r.body.results.findings.some(f => f.id === 'values_untranslated'));
});

test('suggestions: library without a key; AI with a key (cleaned, no account details); only for saved standards', async () => {
  const m = await h.enroll('ws-c@example.com');
  await h.api('PUT', 'day/6/tool', { token: m.token, body: { answers: { standards: [S({ standard: 'Everyone should communicate better.', status: 'draft' })] } } });
  let r = await h.api('POST', 'day/6/tool/assist', { token: m.token, body: { action: 'improve', target_id: 'w_a00001' } });
  assert.equal(r.status, 200);
  assert.equal(r.body.source, 'library');
  assert.match(r.body.suggestions[0].text, /communicate anticipated delays/);
  assert.equal((await h.api('POST', 'day/6/tool/assist', { token: m.token, body: { action: 'improve', target_id: 'w_nope01' } })).status, 400);
  process.env.ANTHROPIC_API_KEY = 'sk-ant-test';
  process.env.ANTHROPIC_BASE_URL = h.mocks.base;
  h.mocks.state.aiCalls.length = 0;
  h.mocks.state.aiReply = { standard: 'Assignment owners send a delay notice before the [agreed] deadline.', trigger: 'When a deadline is at risk.', success: '', exception: '', note: 'Kept your intent.' };
  r = await h.api('POST', 'day/6/tool/assist', { token: m.token, body: { action: 'improve', target_id: 'w_a00001' } });
  assert.equal(r.body.source, 'ai');
  assert.deepEqual(r.body.suggestions[0].fills, { trigger: 'When a deadline is at risk.' });
  assert.equal(r.body.suggestions[0].placeholder, true);
  assert.ok(!JSON.stringify(h.mocks.state.aiCalls[0].body).includes('ws-c@example.com'));
  assert.equal((await h.api('GET', 'day/6/tool', { token: m.token })).body.state.answers.standards[0].standard, 'Everyone should communicate better.', 'suggestions never save themselves');
  h.mocks.state.aiReply = null;
  delete process.env.ANTHROPIC_API_KEY;
});

test('authorization and member view', async () => {
  const m = await h.enroll('ws-d@example.com');
  await h.api('PUT', 'day/6/tool', { token: m.token, body: { answers: { standards: [S()] } } });
  const other = await h.enroll('ws-e@example.com');
  assert.equal((await h.api('GET', 'day/6/tool', { token: other.token })).body.state.answers.standards.length, 0);
  assert.equal((await h.api('GET', 'blueprint/working-standards', { token: other.token })).body.working_standards, null);
  assert.equal((await h.api('POST', 'day/6/tool/assist', { token: other.token, body: { action: 'improve', target_id: 'w_a00001' } })).status, 400);
  const pv = { 'X-SO-Preview': '1' };
  assert.equal((await h.api('GET', 'day/6/tool', { token: h.adminToken, headers: pv })).status, 200);
  assert.equal((await h.api('PUT', 'day/6/tool', { token: h.adminToken, headers: pv, body: { answers: {} } })).status, 409);
});
