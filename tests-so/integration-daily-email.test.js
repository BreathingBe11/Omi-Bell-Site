'use strict';
// The automatic daily email: when it goes out, who gets it, turning it off, and never sending twice.
const test = require('node:test');
const assert = require('node:assert/strict');
const { boot } = require('./support/harness');

let h, daily, ana, ben;
const at = s => new Date(s);
const admin = (m, p, body) => h.api(m, p, { token: h.adminToken, body });
const sent = async n => (await h.sql`select * from so_email_outbox where template_key = 'daily_content' and related_id = ${String(n)} and category <> 'test' order by to_email`);
const to = async n => (await sent(n)).map(m => m.to_email);
const publish = n => h.sql`update so_days set status = 'published' where day_number = ${n}`;

test.before(async () => {
  h = await boot({ SO_EMAIL_DELIVERY: 'live', RESEND_API_KEY: 're_test_local' });
  process.env.SO_RESEND_API_BASE = h.mocks.base; // the local stand-in for Resend: no real email is sent
  daily = require('../api/_lib/so/daily');
  await h.setCohort({ start_date: '2027-01-04', unlock_time: '00:00', timezone: 'America/Los_Angeles' });
  ana = await h.enroll('ana@example.com');
  ben = await h.enroll('ben@example.com');
  await h.mocks.signIn('not-enrolled@example.com');
  await publish(1);
});
test.after(async () => { delete process.env.SO_RESEND_API_BASE; await h.close(); });

test('nothing goes out before Day 1 or before 6 a.m. Pacific', async () => {
  assert.equal((await daily.sendDaily(h.sql, at('2027-01-03T20:00:00Z'))).reason, 'no_day_opened');
  assert.equal((await daily.sendDaily(h.sql, at('2027-01-04T13:59:00Z'))).reason, 'before_send_time');
  assert.equal((await sent(1)).length, 0);
});

test('while email delivery is off nothing is queued to go out later', async () => {
  process.env.SO_EMAIL_DELIVERY = 'off';
  try { assert.equal((await daily.sendDaily(h.sql, at('2027-01-04T14:00:00Z'))).reason, 'email_delivery_off'); }
  finally { process.env.SO_EMAIL_DELIVERY = 'live'; }
  assert.equal((await sent(1)).length, 0);
});

test('at 6 a.m. each enrolled member gets one email with a link to that day; later runs send nothing more', async () => {
  const r = await daily.sendDaily(h.sql, at('2027-01-04T14:00:00Z'));
  assert.deepEqual([r.day_number, r.sent, r.failed], [1, 2, 0]);
  assert.equal((await daily.sendDaily(h.sql, at('2027-01-04T15:00:00Z'))).sent, 0);
  await Promise.all([1, 2, 3].map(() => daily.sendDaily(h.sql, at('2027-01-04T16:00:00Z'))));
  assert.deepEqual(await to(1), ['ana@example.com', 'ben@example.com']);
  const [m] = await sent(1);
  assert.equal(m.status, 'submitted');
  assert.match(m.subject, /^Day 1 is open: \S/);
  assert.match(m.body_text, /\/smoothoperators\/login\?next=%2Fapp%2Fday%2F1\n/);
  assert.doesNotMatch(m.body_text, /{{|undefined|null/);
  const { html } = h.mocks.state.emails.find(e => e.to[0] === 'ana@example.com');
  assert.match(html, /<a href="[^"]+day%2F1"[^>]*>Go to Day 1<\/a>/);
  assert.match(html, /<a href="[^"]+daily-email\/off\?m=[^"]+"[^>]*>Turn it off<\/a>/);
});

test('someone who joins that morning gets it on the next run; suspended members don’t', async () => {
  await h.enroll('cat@example.com');
  const dan = await h.enroll('dan@example.com');
  await h.sql`update so_enrollments set access_state = 'suspended' where user_id = ${dan.user.id}`;
  await daily.sendDaily(h.sql, at('2027-01-04T17:00:00Z'));
  assert.deepEqual(await to(1), ['ana@example.com', 'ben@example.com', 'cat@example.com']);
});

test('an unpublished day is never announced; publishing it late sends it on the next run', async () => {
  const r = await daily.sendDaily(h.sql, at('2027-01-05T14:00:00Z'));
  assert.equal(r.reason, 'day_not_published');
  assert.equal((await sent(2)).length, 0);
  await publish(2);
  assert.equal((await daily.sendDaily(h.sql, at('2027-01-05T16:00:00Z'))).sent, 3);
});

test('the link in the email asks first, then turns it off without signing in', async () => {
  const link = (await sent(1))[0].body_text.match(/https?:\S+daily-email\/off\S+/)[0];
  const page = await fetch(link);
  assert.match(await page.text(), /Turn off the daily email\?/);
  const prefs = async () => (await h.sql`select email_prefs from so_profiles where user_id = ${ana.user.id}`)[0].email_prefs;
  assert.deepEqual(await prefs(), {}, 'opening the link changes nothing');
  assert.match(await (await fetch(link.replace(/k=./, 'k=_'), { method: 'POST' })).text(), /not recognized/);
  assert.match(await (await fetch(link.replace(ana.user.id, ben.user.id), { method: 'POST' })).text(), /not recognized/, 'can’t turn off someone else’s');
  assert.deepEqual(await prefs(), {});
  assert.match(await (await fetch(link, { method: 'POST' })).text(), /daily email is off/);
  await publish(3);
  await daily.sendDaily(h.sql, at('2027-01-06T14:00:00Z'));
  assert.deepEqual(await to(3), ['ben@example.com', 'cat@example.com']);
});

test('the account page shows what a member really gets, and unticking it is respected', async () => {
  const get = async s => (await h.api('GET', 'account', { token: s.token })).body.email_prefs.daily_content;
  assert.equal(await get(ana), false);
  // Saved before the email existed: the stored "off" wasn't a choice.
  await h.sql`update so_profiles set email_prefs = '{"daily_content": false, "intros_open": true}' where user_id = ${ben.user.id}`;
  assert.equal(await get(ben), true);
  await h.api('PUT', 'account', { token: ben.token, body: { display_name: 'Ben', email_prefs: { daily_content: false } } });
  assert.equal(await get(ben), false);
  await h.api('PUT', 'account', { token: ana.token, body: { display_name: 'Ana', email_prefs: { daily_content: true } } });
  await publish(4);
  await daily.sendDaily(h.sql, at('2027-01-07T14:00:00Z'));
  assert.deepEqual(await to(4), ['ana@example.com', 'cat@example.com']);
});

test('time and audience can be changed in Site content; bad values are refused', async () => {
  const put = (k, value) => admin('PUT', `admin/content/${k}`, { value, status: 'published' });
  for (const v of ['6am', '05:00', '12:00', '']) assert.equal((await put('email.daily_time', v)).status, 400, v);
  assert.equal((await put('email.daily_audience', 'nobody')).status, 400);
  assert.equal((await put('email.daily_time', '08:00')).status, 200);
  assert.equal((await put('email.daily_audience', 'opted_in')).status, 200);
  await publish(5);
  assert.equal((await daily.sendDaily(h.sql, at('2027-01-08T15:00:00Z'))).reason, 'before_send_time');
  await daily.sendDaily(h.sql, at('2027-01-08T16:00:00Z'));
  assert.deepEqual(await to(5), ['ana@example.com']);
  await admin('DELETE', 'admin/content/email.daily_time');
  await admin('DELETE', 'admin/content/email.daily_audience');
});

test('a message Resend refuses is retried on later runs, at most three times', async () => {
  await publish(6);
  process.env.SO_RESEND_API_BASE = 'http://127.0.0.1:9';
  const r = await daily.sendDaily(h.sql, at('2027-01-09T14:00:00Z'));
  assert.deepEqual([r.sent, r.failed], [0, 2]);
  process.env.SO_RESEND_API_BASE = h.mocks.base;
  assert.equal((await daily.sendDaily(h.sql, at('2027-01-09T15:00:00Z'))).sent, 2);
  await h.sql`update so_email_outbox set status = 'failed', provider_id = null, attempts = 3 where template_key = 'daily_content' and related_id = '6'`;
  assert.equal((await daily.sendDaily(h.sql, at('2027-01-09T16:00:00Z'))).sent, 0);
});

test('switching the template off in admin stops it', async () => {
  const t = (await admin('GET', 'admin/email-templates')).body.templates.find(x => x.key === 'daily_content');
  await admin('PUT', 'admin/email-templates/daily_content', { subject: t.subject, body: t.body, enabled: false });
  await publish(7);
  assert.equal((await daily.sendDaily(h.sql, at('2027-01-10T14:00:00Z'))).reason, 'switched_off');
  assert.equal((await sent(7)).length, 0);
});

test('a later round on new dates gets its own emails, and 6 a.m. follows daylight saving time', async () => {
  await h.sql`delete from so_email_templates where key = 'daily_content'`;
  await h.setCohort({ start_date: '2027-03-15' });
  assert.equal((await daily.sendDaily(h.sql, at('2027-03-15T12:59:00Z'))).reason, 'before_send_time');
  assert.equal((await daily.sendDaily(h.sql, at('2027-03-15T13:00:00Z'))).sent, 2);
});

test('the scheduled address needs the Vercel secret, and admin can see the status', async () => {
  assert.equal((await h.api('GET', 'cron/daily')).status, 401);
  process.env.CRON_SECRET = 'cron-test-secret';
  try { assert.equal((await fetch(`${h.appBase}/api/so/cron/daily`, { headers: { Authorization: 'Bearer cron-test-secret' } })).status, 200); }
  finally { delete process.env.CRON_SECRET; }
  assert.equal((await h.api('GET', 'admin/daily-email')).status, 403);
  const s = (await admin('GET', 'admin/daily-email')).body;
  assert.equal(s.time, '06:00');
  assert.equal(s.cron_configured, false);
  assert.equal(s.recipients, 2);
});
