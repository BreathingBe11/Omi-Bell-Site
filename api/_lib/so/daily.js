'use strict';
// The daily email: "Day N is open", sent to members on the morning a day opens.
//
// Vercel Cron calls cron/daily once an hour through the morning (vercel.json).
// Each entry runs once a day, which every Vercel plan allows. The first run at
// or after the send time sends the email; later runs catch days published late,
// members who joined that morning, and messages Resend refused.
//   - A day is announced only when it is open AND published, within 24 hours of opening.
//   - Each member gets at most one email per day (outbox dedupe key).
//   - Nothing is queued while email delivery is off, so nothing goes out late by surprise.
// Settings (admin -> Site content): email.daily_time and email.daily_audience.
// Off switch: admin -> Templates & reminders -> Daily email -> Enabled.

const crypto = require('crypto');
const C = require('./core');
const H = require('./http');
const S = require('./schedule');
const T = require('./time');
const env = require('./env');
const email = require('./email');
const { requireAdmin } = require('./identity');

const KEY = 'daily_content';
const FRESH_MS = 24 * 3600 * 1000;
const MAX_ATTEMPTS = 3;
const SEND_BUDGET_MS = 40 * 1000; // the function may run for 60 seconds

// The hourly runs cover 6 to 11 a.m. Pacific in both winter and summer time.
const DEFAULT_TIME = '06:00';
const isSendTime = v => T.isTimeStr(v) && v.length === 5 && v >= '06:00' && v <= '11:00';
const AUDIENCES = ['everyone', 'opted_in'];

function settings(content) {
  const time = String(content.get('email.daily_time')).trim();
  const audience = String(content.get('email.daily_audience')).trim();
  return { time: isSendTime(time) ? time : DEFAULT_TIME, audience: AUDIENCES.includes(audience) ? audience : 'everyone' };
}

// Account saves made before this email existed stored "off" for a box nobody had
// a reason to tick, so "off" only counts as a choice once daily_choice is set.
function wantsDaily(prefs, audience) {
  const p = prefs || {};
  if (p.daily_content === true) return true;
  return audience === 'everyone' && p.daily_choice !== true;
}

// ------------------------------------------------------- "turn off" links
function sign(userId) {
  return crypto.createHmac('sha256', process.env.SESSION_SECRET).update(`daily-email-off:${userId}`).digest('base64url').slice(0, 32);
}
function offLink(userId) {
  if (!process.env.SESSION_SECRET) return `${env.siteUrl()}${env.BASE_PATH}/login?next=${encodeURIComponent('/app/account')}`;
  return `${env.siteUrl()}/api/so/daily-email/off?m=${userId}&k=${sign(userId)}`;
}
function verifyOff(query) {
  const id = String(query.m || ''), given = Buffer.from(String(query.k || ''));
  if (!process.env.SESSION_SECRET || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) return null;
  const want = Buffer.from(sign(id));
  return given.length === want.length && crypto.timingSafeEqual(given, want) ? id : null;
}

// ---------------------------------------------------------------- sending
// The day to announce now: the latest one that opened in the past 24 hours and is published.
async function dayToAnnounce(sql, cohort, now) {
  const fresh = S.schedule(cohort).days.filter(d => d.unlock_at <= now && now - d.unlock_at < FRESH_MS).map(d => d.day_number);
  if (!fresh.length) return { day: null, reason: 'no_day_opened' };
  const day = (await sql`select * from so_days where cohort_id = ${cohort.id} and day_number = any(${fresh}) and status = 'published'
                         order by day_number desc limit 1`)[0];
  return day ? { day, reason: null } : { day: null, reason: 'day_not_published' };
}

async function recipients(sql, cohort, audience, now) {
  const rows = await sql`select e.*, p.email, p.email_prefs from so_enrollments e join so_profiles p on p.user_id = e.user_id
                         where e.cohort_id = ${cohort.id} and e.review_state = 'approved' and p.deleted_at is null order by e.created_at`;
  return rows.filter(r => S.accessStatus(cohort, r, now).active && wantsDaily(r.email_prefs, audience));
}

function dayVars(day, userId) {
  return {
    day_number: day.day_number, day_title: day.title,
    day_summary: day.preview_published ? day.preview_summary || '' : '',
    day_link: `${env.siteUrl()}${env.BASE_PATH}/login?next=${encodeURIComponent(`/app/day/${day.day_number}`)}`,
    off_link: offLink(userId),
  };
}

const deliveryReady = () => env.emailMode() !== 'off' && !!process.env.RESEND_API_KEY;

async function sendDaily(sql, now, { actor = 'system' } = {}) {
  const none = reason => ({ sent: 0, failed: 0, reason });
  if (!deliveryReady()) return none('email_delivery_off');
  const cohort = await C.loadCohort(sql);
  const { time, audience } = settings(await C.loadContent(sql));
  if (now < T.zonedToUtc(T.localDateStr(now, cohort.timezone), time, cohort.timezone)) return none('before_send_time');
  if (!(await email.loadTemplate(sql, KEY)).enabled) return none('switched_off');
  const { day, reason } = await dayToAnnounce(sql, cohort, now);
  if (!day) return none(reason);

  const people = await recipients(sql, cohort, audience, now);
  // The date is part of the key so a later round on new dates gets its own emails.
  const date = S.schedule(cohort).days[day.day_number - 1].date;
  const prefix = `daily:${cohort.id}:${date}:${day.day_number}:`;
  for (const r of people) {
    await email.enqueue(sql, { key: KEY, dedupeKey: `${prefix}${r.user_id}`, to: r.email, userId: r.user_id, cohortId: cohort.id,
      vars: { ...(await email.baseVars(sql, cohort, r.user_id)), ...dayVars(day, r.user_id) }, related: { type: 'daily', id: day.day_number }, actor });
  }
  // This run's messages, plus any an earlier run this morning couldn't deliver.
  // Resend's idempotency key is the message id, so a retry can't arrive twice.
  const due = (await sql`update so_email_outbox set status = 'queued', updated_at = now()
                         where dedupe_key = any(${people.map(p => `${prefix}${p.user_id}`)})
                           and (status = 'queued' or (status = 'failed' and provider_id is null and attempts < ${MAX_ATTEMPTS})) returning id`).map(r => r.id);
  const started = Date.now();
  const out = { day_number: day.day_number, sent: 0, failed: 0, reason: null };
  for (let i = 0; i < due.length && Date.now() - started < SEND_BUDGET_MS; i += 10) {
    for (const r of await email.processOutbox(sql, { ids: due.slice(i, i + 10) })) out[r.status === 'submitted' ? 'sent' : 'failed']++;
  }
  return out;
}

const routes = {
  'GET cron/daily': async ({ sql, req, now }) => {
    H.requireCron(req);
    return sendDaily(sql, now, { actor: 'cron' });
  },

  // Opening the link only asks; the button turns it off. (Mail scanners open every link in an email.)
  'GET daily-email/off': async ({ query, res }) => {
    if (!verifyOff(query)) return H.simplePage(res, 'Link not recognized', '<p>This link isn’t valid. You can change your emails on your account page.</p>');
    return H.simplePage(res, 'Turn off the daily email?', `<p>You’ll stop getting an email when each day opens. You keep your access to Smooth Operators.</p>
<form method="post" action="/api/so/daily-email/off?m=${H.escapeHtml(query.m)}&amp;k=${H.escapeHtml(query.k)}"><button class="btn btn-primary">Turn off the daily email</button></form>`);
  },
  'POST daily-email/off': async ({ sql, query, res }) => {
    const id = verifyOff(query);
    if (!id) return H.simplePage(res, 'Link not recognized', '<p>This link isn’t valid. You can change your emails on your account page.</p>');
    await sql`update so_profiles set email_prefs = email_prefs || '{"daily_content": false, "daily_choice": true}'::jsonb, updated_at = now() where user_id = ${id}`;
    return H.simplePage(res, 'The daily email is off', '<p>You can turn it back on from your account page at any time.</p>');
  },

  // What the admin Templates page shows beside the daily email.
  'GET admin/daily-email': async ({ sql, req, now }) => {
    await requireAdmin(req, sql, 'view');
    const cohort = await C.loadCohort(sql);
    const s = settings(await C.loadContent(sql));
    const next = S.schedule(cohort).days.find(d => d.unlock_at > now) || null;
    const day = next && (await sql`select title, status from so_days where cohort_id = ${cohort.id} and day_number = ${next.day_number}`)[0];
    return {
      ...s, timezone: cohort.timezone, recipients: (await recipients(sql, cohort, s.audience, now)).length,
      cron_configured: !!process.env.CRON_SECRET, delivery_ready: deliveryReady(), email_mode: env.emailMode(),
      next: next ? { day_number: next.day_number, unlock_at: next.unlock_at, title: day ? day.title : null, published: !!day && day.status === 'published' } : null,
    };
  },
};

module.exports = { routes, sendDaily, settings, wantsDaily, isSendTime, AUDIENCES, dayVars };
