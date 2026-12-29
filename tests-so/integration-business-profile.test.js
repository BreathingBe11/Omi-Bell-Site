'use strict';
// The Business Profile: one structured record per member, assembled live from Days 1–6, with the
// tools' stable IDs, shareable parts kept apart from private analyses, and each member's data isolated.
const test = require('node:test');
const assert = require('node:assert/strict');
const { boot } = require('./support/harness');
const AE = require('../api/_lib/toolkit/operations-audit/engine.js');
const adef = require('../api/_lib/toolkit/operations-audit/definition.v1.json');
const ME = require('../api/_lib/toolkit/business-function-map/engine.js');
const mdef = require('../api/_lib/toolkit/business-function-map/definition.v1.json');
const LE = require('../api/_lib/toolkit/leadership-standards/engine.js');
const ldef = require('../api/_lib/toolkit/leadership-standards/definition.v1.json');

let h;
test.before(async () => {
  delete process.env.ANTHROPIC_API_KEY;
  h = await boot();
  await h.setLiveDay(6);
  await h.sql`update so_days set status = 'published', is_sample = false, preview_published = true, published_at = now() where day_number <= 6`;
  for (const [n, t] of [[1, 'operations-audit'], [2, 'business-function-map'], [3, 'leadership-standards'], [4, 'role-architect'], [5, 'decision-rights'], [6, 'working-standards']])
    await h.sql`update so_days set tool_id = ${t} where day_number = ${n}`;
});
test.after(async () => { await h.close(); });

const T0 = '2026-12-01T10:00:00.000Z';
const ROLES = [{ id: 'r_cx0001', title: 'Client Experience Manager', function_ids: ['customer_experience'], arrangement: 'employee', status: 'current', purpose: 'Exists to make sure every client feels supported.',
  outcomes: [{ id: 'o_cx0001', text: 'Customers receive timely, accurate and helpful support.' }], responsibilities: [{ id: 'p_cx0001', text: 'Respond to customer messages.', outcome_ids: ['o_cx0001'] }],
  standards: [{ id: 's_cx0001', text: 'Messages answered within one business day.', outcome_id: 'o_cx0001' }], relations: [], completed_at: T0, created_at: T0, updated_at: T0 },
  { id: 'r_ceo001', title: 'CEO', function_ids: ['leadership'], arrangement: 'owner', status: 'current' }];

test('one profile brings Days 1–6 together, with stable IDs and private analyses kept apart', async () => {
  const m = await h.enroll('bp-a@example.com');
  const c = await h.cohort();
  await h.sql`insert into so_intakes (user_id, cohort_id, first_name, last_name, business_name, phone, address_line1, city, state, postal_code)
              values (${m.user.id}, ${c.id}, 'Lee', 'Owner', 'Bright Path Studio', '5555550100', '1 Main', 'Oakland', 'CA', '94612')`;
  let p = (await h.api('GET', 'business-profile', { token: m.token })).body.business_profile;
  assert.equal(p.business.name, 'Bright Path Studio');
  assert.deepEqual(Object.values(p.days).map(d => d.status), ['not_started', 'not_started', 'not_started', 'not_started', 'not_started', 'not_started', 'not_started', 'not_started', 'not_started', 'not_started', 'not_started', 'not_started', 'not_started', 'not_started', 'not_started', 'not_started', 'not_started', 'not_started'], 'Days 1–6 and Days 8–19');
  assert.equal(p.shareable.roles.length, 0);

  const aud = { checklist: Object.fromEntries(AE.checklistItems(adef).map(i => [i.id, 'yes'])), clarity: Object.fromEntries(AE.clarityQuestions(adef).map(q => [q.id, 'c'])) };
  aud.checklist.written_sops = 'no'; delete aud.checklist.sop_access;
  await h.api('POST', 'day/1/tool/submit', { token: m.token, body: { answers: aud } });
  const map = ME.normalize(mdef, { objective: { ids: ['grow'] } });
  map.functions.forEach(f => { f.current.owner = 'me'; });
  await h.api('PUT', 'day/2/tool', { token: m.token, body: { answers: map } });
  const la = LE.normalize(ldef, { q: { decisions: { current: 'approval', ideal: 'within_role' }, mistakes: { current: 'correct_myself', ideal: 'propose_solution' }, delegation: { current: 'closely_involved', ideal: 'transfer_authority' },
    communication: { current: ['as_needed'], ideal: ['written'] }, accountability: { current: 'take_over', ideal: 'examine_clarity' }, conflict: { current: 'direct', ideal: 'direct' }, pressure: { current: 'more_involved', ideal: 'consult_closest' } },
    commitments: { ids: ['clear_direction'] }, expectations: { ids: ['ownership'] }, intention: { can: 'serve clients', without: 'approve every decision' }, values: [{ id: 'accountability' }, { id: 'trust' }, { id: 'c_joy', name: 'Joy' }] });
  la.philosophy.approved = true; la.values.forEach(v => { v.definition_approved = true; v.standards.approved = true; });
  await h.api('POST', 'day/3/tool/submit', { token: m.token, body: { answers: la } });
  await h.api('POST', 'day/4/tool/submit', { token: m.token, body: { answers: { roles: ROLES } } });
  const D = (id, name, role_id, level, over) => Object.assign({ id, name, function_id: 'customer_experience', role_id, level, approved: true, boundary: 'within policy' }, over || {});
  await h.api('POST', 'day/5/tool/submit', { token: m.token, body: { answers: { roles: ROLES, decision_rights: {
    decisions: [D('d_1x0001', 'Issue customer refunds', 'r_cx0001', 'independent', { threshold_amount: 250, escalate_to: 'r_ceo001' }), D('d_2x0001', 'Resolve a client complaint', 'r_cx0001', 'inform', { inform: ['r_ceo001'] }),
      D('d_3x0001', 'Make an exception to a client policy', 'r_cx0001', 'approval', { approver: 'r_ceo001' }), D('d_4x0001', 'Draft only', 'r_cx0001', 'independent', { approved: false })],
    analysis_reviewed_at: T0, improvement: { finding_id: 'custom', text: 'Write down refund limits.' } },
    raci: { activities: [1, 2, 3].map(i => ({ id: `a_${i}x0001`, name: `Activity ${i}`, function_id: 'customer_experience', cells: { r_cx0001: 'AR' }, reviewed: true })) } } } });
  await h.api('POST', 'day/6/tool/submit', { token: m.token, body: { answers: { standards: [{ id: 'w_a00001', name: 'Customer replies', category: 'customer_experience', value: 'Accountability', behavior: 'We respond promptly.',
    standard: 'Acknowledge every customer inquiry within one business day, with a next step.', roles: ['r_cx0001'], trigger: 'Every customer inquiry.', success: 'Every inquiry is acknowledged within one business day.', exception: 'A backup role responds.', status: 'saved' }] } } });

  p = (await h.api('GET', 'business-profile', { token: m.token })).body.business_profile;
  assert.equal(p.profile_version, 1);
  assert.deepEqual(p.business.document_names, { leadership: null, standards: null }, 'no different name typed on the documents');
  assert.deepEqual(Object.fromEntries(Object.entries(p.days).map(([k, v]) => [k, v.status])), { 1: 'completed', 2: 'in_progress', 3: 'completed', 4: 'completed', 5: 'completed', 6: 'completed', 8: 'not_started', 9: 'not_started', 10: 'not_started', 11: 'not_started', 12: 'not_started', 13: 'not_started', 14: 'not_started', 15: 'not_started', 16: 'not_started', 17: 'not_started', 18: 'not_started', 19: 'not_started' });
  assert.ok(p.updated_at);
  // Shareable, by the tools' own IDs.
  assert.ok(p.shareable.business_structure.functions.some(f => f.id === 'finance'));
  assert.deepEqual(p.shareable.leadership.values.map(v => v.name), ['Accountability', 'Trust', 'Joy']);
  assert.deepEqual(p.shareable.roles.map(r => r.id), ['r_cx0001', 'r_ceo001']);
  assert.equal(p.shareable.roles[0].outcomes[0].id, 'o_cx0001');
  assert.deepEqual(p.shareable.decision_rights.decisions.map(d => d.id), ['d_1x0001', 'd_2x0001', 'd_3x0001'], 'only approved, complete decisions');
  assert.match(p.shareable.decision_rights.decisions[0].standard, /may independently issue customer refunds up to \$250/);
  assert.equal(p.shareable.decision_rights.raci.activities.length, 3);
  assert.equal(p.shareable.working_standards.standards[0].id, 'w_a00001');
  assert.deepEqual(p.shareable.working_standards.standards[0].role_names, ['Client Experience Manager']);
  // Private analyses are kept apart from what can be shared.
  assert.deepEqual(p.private.operations_audit.gaps.map(g => g.ref), ['checklist.written_sops']);
  assert.equal(p.private.decision_improvement.text, 'Write down refund limits.');
  assert.ok(Array.isArray(p.private.working_standards_analysis.findings));
  assert.ok(!/"(findings|private_analysis|clarity|criteria|definition_status|metrics|gaps)"/.test(JSON.stringify(p.shareable)), 'no analysis in the shareable part');
  assert.equal(p.private.working_standards_analysis.standards[0].definition_status, 'well_defined');
  assert.ok(!JSON.stringify(p).includes('5555550100') && !JSON.stringify(p).includes('bp-a@example.com'), 'no personal contact details');
  // Admin can read it; another member can't.
  assert.equal((await h.api('GET', `admin/members/${m.user.id}/business-profile`, { token: h.adminToken })).body.business_profile.business.name, 'Bright Path Studio');
  const other = await h.enroll('bp-b@example.com');
  const op = (await h.api('GET', 'business-profile', { token: other.token })).body.business_profile;
  assert.equal(op.business.name, null);
  assert.equal(op.shareable.roles.length, 0);
  assert.equal((await h.api('GET', `admin/members/${m.user.id}/business-profile`, { token: other.token })).status, 403, 'members can’t use the admin route');
  assert.equal((await h.api('GET', 'business-profile')).status, 401);
  assert.equal((await h.api('GET', 'business-profile', { token: h.adminToken, headers: { 'X-SO-Preview': '1' } })).body.business_profile, null);
});
