'use strict';
// Site-wide security checks that need the database.
const test = require('node:test');
const assert = require('node:assert/strict');
const { boot } = require('./support/harness');

let h;
test.before(async () => { h = await boot(); });
test.after(async () => { await h.close(); });

const req = ip => ({ headers: { 'x-real-ip': ip }, socket: {} });

test('admin login limit holds in the database (not per server copy): 5 tries per 15 minutes per IP', async () => {
  const { limitLogin } = require('../api/_lib/auth');
  for (let i = 0; i < 5; i++) assert.equal(await limitLogin(req('203.0.113.7'), 'admin'), true);
  assert.equal(await limitLogin(req('203.0.113.7'), 'admin'), false, 'sixth try refused');
  // A forged x-forwarded-for can't dodge it: x-real-ip (set by Vercel) wins.
  assert.equal(await limitLogin({ headers: { 'x-real-ip': '203.0.113.7', 'x-forwarded-for': '1.2.3.4' }, socket: {} }, 'admin'), false);
  assert.equal(await limitLogin(req('198.51.100.9'), 'admin'), true, 'other visitors unaffected');
  const row = (await h.sql`select count from so_rate_limits where key = 'login:admin:ip:203.0.113.7'`)[0];
  assert.ok(row && row.count >= 6, 'stored in Postgres, shared by every server copy');
});

test('View member site with all days open: every day and tool as if live (drafts too), read-only, staff only', async () => {
  const all = (path, opts = {}) => h.api(opts.method || 'GET', path, { token: opts.token || h.adminToken, body: opts.body,
    headers: { 'X-SO-Preview': '1', 'X-SO-Preview-All': '1' } });
  const c = await h.cohort();
  // Before the cohort starts, with Day 20 still a draft that has a tool.
  await h.sql`update so_days set status = 'published', is_sample = false where cohort_id = ${c.id} and day_number <> 20`;
  await h.sql`update so_days set status = 'draft', tool_id = 'operations-audit', title = 'Draft day' where cohort_id = ${c.id} and day_number = 20`;
  const home = await all('home');
  assert.equal(home.status, 200, JSON.stringify(home.body));
  assert.equal(home.body.phase, 'live');
  assert.equal(home.body.current_day, 1, 'Today starts at Day 1 before the cohort begins');
  const cal = await all('calendar');
  assert.equal(cal.status, 200);
  for (const n of [1, 13, 20, 21]) {
    const r = await all(`day/${n}`);
    assert.equal(r.status, 200, `day ${n}`);
    assert.equal(r.body.day.state, 'available', `day ${n} opens`);
  }
  assert.equal((await all('day/20')).body.day.title, 'Draft day', 'drafts show, so they can be checked before publishing');
  assert.equal((await all('day/20/tool')).status, 200, 'tools on future days open');
  assert.equal((await all('day/20/tool', { method: 'PUT', body: { answers: {} } })).status, 409, 'still read-only');
  // Without "all days", the same date keeps future days locked.
  assert.equal((await h.api('GET', 'day/21', { token: h.adminToken, headers: { 'X-SO-Preview': '1' } })).body.day.state, 'locked');
  // Members can't use it; a member's own view is unchanged by the header.
  const member = await h.enroll('real-member-all@example.com');
  assert.equal((await all('day/21', { token: member.token })).status, 403);
  assert.equal((await h.api('GET', 'day/21', { token: member.token, headers: { 'X-SO-Preview-All': '1' } })).body.day.state, 'locked');
  // An added admin signs in with their own email and gets the same view.
  const s = await h.mocks.signIn('added-admin@example.com');
  assert.equal((await h.api('GET', 'me', { token: s.token })).body.is_staff, false);
  assert.equal((await h.api('PUT', 'admin/staff', { token: h.adminToken, body: { email: 'added-admin@example.com', role: 'admin' } })).status, 200);
  assert.equal((await h.api('GET', 'me', { token: s.token })).body.is_staff, true);
  assert.equal((await h.api('GET', 'admin/cohorts', { token: s.token })).status, 200, 'the added admin opens the admin workspace');
  assert.equal((await all('day/21', { token: s.token })).body.day.state, 'available');
  await h.sql`update so_days set status = 'draft', tool_id = null where cohort_id = ${c.id}`;
});

test('admin member view: read-only stand-in member, optional simulated date, admins only', async () => {
  const pv = (path, at, opts = {}) => h.api(opts.method || 'GET', path, { token: opts.token || h.adminToken, body: opts.body,
    headers: { 'X-SO-Preview': '1', ...(at ? { 'X-SO-Preview-At': at } : {}) } });
  // Only admins can use it.
  const member = await h.enroll('real-member-pv@example.com');
  assert.equal((await pv('me', null, { token: member.token })).status, 403);
  assert.equal((await h.api('GET', 'me', { headers: { 'X-SO-Preview': '1' } })).status, 403, 'no sign-in, no preview');

  // Today: an enrolled, approved member before the cohort.
  const me = await pv('me');
  assert.equal(me.status, 200);
  assert.equal(me.body.signed_in, true);
  assert.equal(me.body.enrolled, true);
  assert.equal(me.body.review_state, 'approved');
  const before = await pv('home');
  assert.equal(before.status, 200);
  assert.notEqual(before.body.phase, 'live');

  // As of a date during the cohort: the day that would be unlocked, with published content.
  const c = await h.cohort();
  await h.sql`update so_days set status = 'published', is_sample = false, preview_published = true, published_at = now() where cohort_id = ${c.id} and day_number <= 3`;
  const sched = require('../api/_lib/so/schedule').schedule(c);
  const day3 = new Date(sched.days[2].unlock_at.getTime() + 3600000).toISOString();
  const live = await pv('home', day3);
  assert.equal(live.status, 200, JSON.stringify(live.body));
  assert.equal(live.body.phase, 'live');
  assert.equal(live.body.current_day, 3);
  for (const p of ['calendar', 'day/3', 'library', 'journal', 'calls', 'faqs', 'account', 'help/threads', 'introductions']) {
    const r = await pv(p, day3);
    assert.equal(r.status, 200, `${p}: ${r.status} ${JSON.stringify(r.body).slice(0, 160)}`);
  }
  assert.equal((await pv('day/4', day3)).body.day.state, 'locked', 'tomorrow stays locked');

  // Nothing is saved, and the stand-in never appears as a member or in activity.
  assert.equal((await pv('journal/notes', null, { method: 'POST', body: { title: 'x', body: 'y' } })).status, 409);
  const id = '00000000-0000-4000-8000-000000000000';
  for (const t of ['so_profiles', 'so_enrollments', 'so_events', 'so_journal_entries', 'so_day_progress']) {
    assert.equal((await h.sql.unsafe(`select count(*)::int as n from ${t} where user_id = $1`, [id]))[0].n, 0, `${t} untouched`);
  }
  // Admin pages are unaffected by the header for a non-admin.
  assert.equal((await h.api('GET', 'admin/members', { token: member.token, headers: { 'X-SO-Preview': '1' } })).status, 403);
});
