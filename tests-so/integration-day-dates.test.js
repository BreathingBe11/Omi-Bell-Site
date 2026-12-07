'use strict';
// Admin sets when any day becomes available: "Open now", a custom date, or back to the schedule.
const test = require('node:test');
const assert = require('node:assert/strict');
const { boot } = require('./support/harness');

const DOMAIN = ['example', 'test'].join('.');
let h, A;
test.before(async () => { h = await boot(); A = await h.enroll(`dates-a@${DOMAIN}`); });
test.after(async () => { await h.close(); });
const admin = (m, p, body) => h.api(m, p, { token: h.adminToken, body });

test('Open now makes Day 1 available before the cohort starts; other days keep their dates', async () => {
  await h.setCohort({ intro_opens_at: new Date(Date.now() - 86400000), start_date: '2027-06-07' });
  assert.equal((await admin('PUT', 'admin/days/1', { is_sample: false, status: 'published', preview_published: true })).status, 200);
  let home = await h.api('GET', 'home', { token: A.token });
  assert.equal(home.body.phase, 'intros_open');
  assert.equal((await h.api('GET', 'day/1', { token: A.token })).body.day.state, 'locked');

  const r = await admin('PUT', 'admin/days/1/date', { now: true });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.day.custom_date, true);
  assert.equal(r.body.day.scheduled_local, '2027-06-07T00:00');

  home = await h.api('GET', 'home', { token: A.token });
  assert.equal(home.body.phase, 'live');
  assert.equal(home.body.current_day, 1);
  assert.equal(home.body.today.day_number, 1);
  assert.equal(home.body.cohort.starts_at, '2027-06-07T07:00:00.000Z', 'the scheduled start is unchanged');
  assert.equal((await h.api('GET', 'day/1', { token: A.token })).body.day.state, 'available');
  assert.equal((await h.api('GET', 'day/2', { token: A.token })).body.day.state, 'locked');

  const list = await admin('GET', 'admin/days');
  assert.equal(list.body.days[0].custom_date, true);
  assert.equal(list.body.days[1].custom_date, false);
  assert.equal(list.body.days[1].available_local, '2027-06-08T00:00');
});

test('a custom date and time in the cohort time zone; back to the schedule; validation', async () => {
  const r = await admin('PUT', 'admin/days/3/date', { available_local: '2027-01-15T09:30' });
  assert.equal(r.status, 200);
  assert.equal(r.body.day.unlock_at, '2027-01-15T17:30:00.000Z');
  assert.equal((await admin('GET', 'admin/days/3')).body.day.available_local, '2027-01-15T09:30');

  const back = await admin('PUT', 'admin/days/1/date', { available_local: null });
  assert.equal(back.body.day.custom_date, false);
  assert.equal((await h.api('GET', 'day/1', { token: A.token })).body.day.state, 'locked');
  assert.equal((await h.api('GET', 'home', { token: A.token })).body.phase, 'intros_open');

  assert.equal((await admin('PUT', 'admin/days/2/date', { available_local: 'tomorrow' })).status, 400);
  assert.equal((await h.api('PUT', 'admin/days/2/date', { token: A.token, body: { now: true } })).status, 403);
});
