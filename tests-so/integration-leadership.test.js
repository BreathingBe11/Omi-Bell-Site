'use strict';
// Leadership Standards Builder on Day 3: saves per section, reads Day 1 and Day 2,
// stays editable, completes the day by button, and feeds the Blueprint interface.
const test = require('node:test');
const assert = require('node:assert/strict');
const { boot } = require('./support/harness');
const LE = require('../api/_lib/toolkit/leadership-standards/engine.js');
const ldef = require('../api/_lib/toolkit/leadership-standards/definition.v1.json');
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
  await h.sql`update so_days set tool_id = 'leadership-standards' where day_number = 3`;
});
test.after(async () => { await h.close(); });

function full() {
  const a = LE.normalize(ldef, {
    q: { decisions: { current: 'approval', ideal: 'within_role' }, mistakes: { current: 'correct_myself', ideal: 'propose_solution' }, delegation: { current: 'closely_involved', ideal: 'transfer_authority' },
      communication: { current: ['as_needed'], ideal: ['written'] }, accountability: { current: 'take_over', ideal: 'examine_clarity' }, conflict: { current: 'direct', ideal: 'direct' }, pressure: { current: 'more_involved', ideal: 'consult_closest' } },
    commitments: { ids: ['clear_direction'] }, expectations: { ids: ['ownership', 'quality_work'] }, intention: { can: 'serve clients', without: 'approve every decision' },
    values: [{ id: 'accountability' }, { id: 'trust' }, { id: 'c_joy', name: 'Joy' }],
  });
  a.philosophy.approved = true;
  a.values.forEach(v => { v.definition_approved = true; v.standards.approved = true; });
  return a;
}

test('save by section, validate, complete Day 3 by button, stay editable; Blueprint reads it', async () => {
  const m = await h.enroll('lead-a@example.com');
  let r = await h.api('GET', 'day/3/tool', { token: m.token });
  assert.equal(r.status, 200);
  assert.equal(r.body.definition.id, 'leadership-standards');
  assert.equal(r.body.day_completion, 'button');
  // The day's own Small Doable Action, shown on the tool's results so the words match the day page.
  await h.sql`update so_days set action_title = 'Today’s action', action_body = 'Share one leadership commitment with your team.' where day_number = 3`;
  assert.deepEqual((await h.api('GET', 'day/3/tool', { token: m.token })).body.day_action, { title: null, body: 'Share one leadership commitment with your team.' });
  assert.equal(r.body.related, null, 'no earlier tools, no application: nothing invented');
  const part = LE.normalize(ldef, { q: { decisions: { current: 'approval', ideal: 'within_role' } } });
  r = await h.api('PUT', 'day/3/tool', { token: m.token, body: { answers: part } });
  assert.equal(r.body.status, 'in_progress');
  assert.equal(r.body.answers.q.decisions.ideal, 'within_role', 'current and intended stored separately');
  const inc = await h.api('POST', 'day/3/tool/submit', { token: m.token, body: { answers: part } });
  assert.equal(inc.status, 400);
  assert.ok(inc.body.missing.some(x => x.step === 'philosophy'));
  const s = await h.api('POST', 'day/3/tool/submit', { token: m.token, body: { answers: full() } });
  assert.equal(s.status, 200, JSON.stringify(s.body));
  assert.equal(s.body.status, 'completed');
  assert.deepEqual(s.body.results.insights.map(i => i.id), ['owner_dependency', 'delegation_without_infrastructure', 'pressure_inconsistency']);
  assert.ok(s.body.results.generated_at);
  // Day 3 completes only when they click the button.
  assert.equal((await h.api('GET', 'day/3', { token: m.token })).body.day.progress.completed_at, null);
  assert.equal((await h.api('POST', 'progress/3', { token: m.token, body: { completed: true } })).status, 200);
  assert.equal((await h.api('GET', 'day/3/tool', { token: m.token })).body.day_completed, true);
  // Editing after saving: drop to two values → back to in progress, last results kept.
  const less = full(); less.values.pop();
  const e = await h.api('PUT', 'day/3/tool', { token: m.token, body: { answers: less } });
  assert.equal(e.body.status, 'in_progress');
  // Blueprint: team-facing document only.
  await h.api('POST', 'day/3/tool/submit', { token: m.token, body: { answers: full() } });
  const bp = (await h.api('GET', 'blueprint/leadership-standards', { token: m.token })).body.leadership_standards;
  assert.equal(bp.title, 'Leadership & Culture Standards');
  assert.equal(bp.values.length, 3);
  assert.equal(bp.approved.standards, true);
  assert.ok(!('insights' in bp), 'private analysis stays out');
  const card = (await h.api('GET', 'tools', { token: m.token })).body.tools.find(t => t.id === 'leadership-standards');
  assert.equal(card.profile, '3 core values');
});

test('Day 1 audit, Day 2 map and the application feed the analysis and the document', async () => {
  const m = await h.enroll('lead-b@example.com');
  const c = await h.cohort();
  await h.sql`insert into so_intakes (user_id, cohort_id, first_name, last_name, business_name, phone, address_line1, city, state, postal_code)
              values (${m.user.id}, ${c.id}, 'Lee', 'Owner', 'Bright Path Studio', '5555550100', '1 Main', 'Oakland', 'CA', '94612')`.catch(e => { throw new Error(`intake insert: ${e.message}`); });
  const aud = { checklist: Object.fromEntries(AE.checklistItems(adef).map(i => [i.id, 'yes'])), clarity: Object.fromEntries(AE.clarityQuestions(adef).map(q => [q.id, 'c'])) };
  aud.checklist.written_sops = 'no'; delete aud.checklist.sop_access; aud.clarity.ownership = 'a';
  assert.equal((await h.api('POST', 'day/1/tool/submit', { token: m.token, body: { answers: aud } })).status, 200);
  let map = ME.normalize(mdef, { objective: { ids: ['grow'] } });
  map.functions.forEach(f => { f.current.owner = f.id === 'finance' ? 'unassigned' : 'me'; });
  await h.api('PUT', 'day/2/tool', { token: m.token, body: { answers: map } });
  const g = await h.api('GET', 'day/3/tool', { token: m.token });
  assert.equal(g.body.related.business_name, 'Bright Path Studio');
  assert.deepEqual(g.body.related.audit_gaps.sort(), ['checklist.written_sops', 'clarity.ownership']);
  assert.equal(g.body.related.audit_profile, 'Smooth Operator');
  assert.equal(g.body.related.audit_has_values, true);
  assert.equal(g.body.related.map.unassigned_now, 1);
  assert.equal(g.body.related.map.owner_now_pct, 91);
  const s = await h.api('POST', 'day/3/tool/submit', { token: m.token, body: { answers: full() } });
  assert.ok(s.body.results.used.audit && s.body.results.used.map);
  const ins = s.body.results.insights;
  assert.match(ins[0].creating, /own 91% of your functions/);
  assert.match(ins[1].noticed, /written SOPs aren’t in place yet/);
  assert.equal((await h.api('GET', 'blueprint/leadership-standards', { token: m.token })).body.leadership_standards.business_name, 'Bright Path Studio');
});

test('authorization and member view', async () => {
  const m = await h.enroll('lead-c@example.com');
  await h.api('PUT', 'day/3/tool', { token: m.token, body: { answers: full() } });
  const other = await h.enroll('lead-d@example.com');
  assert.equal((await h.api('GET', 'day/3/tool', { token: other.token })).body.state.answers.values.length, 0);
  assert.equal((await h.api('GET', 'blueprint/leadership-standards', { token: other.token })).body.leadership_standards, null);
  const adm = await h.api('GET', `admin/members/${m.user.id}/tools`, { token: h.adminToken });
  assert.equal(adm.body.tools.find(t => t.response.tool_id === 'leadership-standards').definition.id, 'leadership-standards');
  const pv = { 'X-SO-Preview': '1' };
  assert.equal((await h.api('GET', 'day/3/tool', { token: h.adminToken, headers: pv })).status, 200);
  assert.equal((await h.api('PUT', 'day/3/tool', { token: h.adminToken, headers: pv, body: { answers: {} } })).status, 409);
});
