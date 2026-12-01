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
