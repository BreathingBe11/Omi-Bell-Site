'use strict';
// Pure cohort-schedule, pricing and access rules. Every function takes the
// cohort row and an explicit `now` so the rules can be tested and previewed
// with a simulated clock without touching real data.

const { zonedToUtc, addDays, toDateStr, toTimeStr, localDateStr } = require('./time');

// The admin can give any day its own "available from" moment (so_cohorts.day_opens: { "1": ISO, … }).
// A day with one opens then, earlier or later than its place in the schedule; the others follow the schedule.
function dayOpens(cohort) {
  const out = {};
  const raw = cohort && cohort.day_opens;
  const map = typeof raw === 'string' ? (() => { try { return JSON.parse(raw); } catch { return {}; } })() : raw || {};
  for (const [k, v] of Object.entries(map)) {
    const n = Number(k); const d = v ? new Date(v) : null;
    if (Number.isInteger(n) && n >= 1 && d && !Number.isNaN(d.getTime())) out[n] = d;
  }
  return out;
}

function schedule(cohort) {
  const start = toDateStr(cohort.start_date);
  const unlock = toTimeStr(cohort.unlock_time);
  const tz = cohort.timezone;
  const n = cohort.days_count || 21;
  const custom = dayOpens(cohort);
  const days = [];
  for (let i = 1; i <= n; i++) {
    const date = addDays(start, i - 1);
    const scheduled = zonedToUtc(date, unlock, tz);
    const at = custom[i] || null;
    days.push({ day_number: i, date: at ? localDateStr(at, tz) : date, unlock_at: at || scheduled, scheduled_date: date, scheduled_at: scheduled, custom: !!at });
  }
  // starts_at stays the scheduled start (sales, promo codes and reminders key off it); first_open_at is when the
  // first day actually opens, which a custom date can bring earlier. The cohort is over once the unlock moment after
  // the final scheduled day arrives (or a day after the latest custom date, if that's later).
  const scheduledEnd = zonedToUtc(addDays(start, n), unlock, tz);
  const latest = Math.max(...days.map(d => d.unlock_at.getTime()));
  return {
    timezone: tz,
    start_date: start,
    end_date: addDays(start, n - 1),
    starts_at: days[0].scheduled_at,
    first_open_at: new Date(Math.min(...days.map(d => d.unlock_at.getTime()))),
    ends_at: new Date(Math.max(scheduledEnd.getTime(), latest + 24 * 3600 * 1000)),
    days,
  };
}

function weekOf(dayNumber) { return Math.ceil(dayNumber / 7); }

// Admin "View member site" with every day open (cohort.preview_all, set only for the read-only stand-in member):
// the program behaves as if it's live with all days unlocked, whatever the date.
const actual = cohort => (cohort && cohort.preview_all ? { ...cohort, preview_all: false } : cohort);

// 'pre_intros' -> 'intros_open' -> 'live' -> 'complete'
function phase(cohort, now) {
  if (cohort.preview_all) return 'live';
  const s = schedule(cohort);
  const t = now.getTime();
  if (t >= s.ends_at.getTime()) return 'complete';
  if (t >= s.first_open_at.getTime()) return 'live';
  if (t >= new Date(cohort.intro_opens_at).getTime()) return 'intros_open';
  return 'pre_intros';
}

function introsOpen(cohort, now) {
  if (cohort.preview_all) return true;
  return now.getTime() >= new Date(cohort.intro_opens_at).getTime();
}

// Highest unlocked day number (0 before the cohort starts). With custom dates, days can open out of order:
// this is the latest day that is open, and isDayUnlocked checks each day on its own.
function unlockedThrough(cohort, now) {
  if (cohort.preview_all) return schedule(cohort).days.length;
  const s = schedule(cohort);
  let n = 0;
  for (const d of s.days) if (now.getTime() >= d.unlock_at.getTime()) n = d.day_number;
  return n;
}

// The day Today shows: the current cohort day while live, null otherwise.
function currentDay(cohort, now) {
  // All days open: Today shows the real current day while the cohort is live, otherwise Day 1.
  if (cohort.preview_all) return currentDay(actual(cohort), now) || 1;
  return phase(cohort, now) === 'live' ? unlockedThrough(cohort, now) : null;
}

function isDayUnlocked(cohort, dayNumber, now) {
  const d = schedule(cohort).days[dayNumber - 1];
  if (cohort.preview_all) return !!d;
  return !!d && now.getTime() >= d.unlock_at.getTime();
}

// Server-side price selection. The client never supplies an amount.
// The lower (sale) price applies from price_sale_starts_at (if set) until
// price_cutoff_at; the regular price applies before and after that window.
function priceAt(cohort, now) {
  const cutoff = cohort.price_cutoff_at ? new Date(cohort.price_cutoff_at) : null;
  const starts = cohort.price_sale_starts_at ? new Date(cohort.price_sale_starts_at) : null;
  const t = now.getTime();
  const introActive = !!(cohort.intro_price_cents && cutoff && t < cutoff.getTime() && (!starts || t >= starts.getTime()));
  const saleUpcoming = !!(cohort.intro_price_cents && cutoff && starts && t < starts.getTime());
  return {
    sale_starts_at: starts,
    sale_upcoming: saleUpcoming,
    tier: introActive ? 'intro' : 'regular',
    amount_cents: introActive ? cohort.intro_price_cents : cohort.regular_price_cents,
    regular_cents: cohort.regular_price_cents,
    intro_cents: cohort.intro_price_cents || null,
    savings_cents: introActive ? cohort.regular_price_cents - cohort.intro_price_cents : 0,
    cutoff_at: cutoff,
    intro_active: introActive,
    currency: cohort.currency || 'usd',
  };
}

function enrollmentWindow(cohort, now) {
  const s = schedule(cohort);
  const opens = cohort.enrollment_opens_at ? new Date(cohort.enrollment_opens_at) : null;
  const closes = cohort.enrollment_closes_at ? new Date(cohort.enrollment_closes_at) : s.ends_at;
  if (opens && now.getTime() < opens.getTime()) return { open: false, reason: 'not_yet_open', opens_at: opens, closes_at: closes };
  if (now.getTime() >= closes.getTime()) return { open: false, reason: 'closed', opens_at: opens, closes_at: closes };
  return { open: true, reason: null, opens_at: opens, closes_at: closes };
}

// Whether an enrollment currently grants access to cohort content.
function accessStatus(cohort, enrollment, now) {
  if (!enrollment) return { active: false, reason: 'not_enrolled' };
  if (enrollment.access_state !== 'active') {
    // A dispute only suspends access when the owner chose that policy; the
    // enrollment state is set accordingly by the payment handler.
    return { active: false, reason: enrollment.access_state };
  }
  const ends = enrollment.access_ends_at
    ? new Date(enrollment.access_ends_at)
    : (cohort.access_policy === 'until_date' ? new Date(cohort.access_ends_at) : null);
  if (ends && now.getTime() >= ends.getTime()) return { active: false, reason: 'access_period_ended', ends_at: ends };
  return { active: true, reason: null, ends_at: ends };
}

// Would a still-open checkout session with this quote be honoured right now?
// Policy: a session quoted before the cutoff keeps its quoted price until its
// own (provider-enforced) expiry. New sessions always use priceAt(now).
function quoteStillValid(purchase, now, marginMs = 2 * 60 * 1000) {
  if (!purchase || !purchase.expires_at || !purchase.checkout_url) return false;
  return new Date(purchase.expires_at).getTime() - marginMs > now.getTime();
}

module.exports = {
  schedule, dayOpens, weekOf, phase, introsOpen, unlockedThrough, currentDay, isDayUnlocked,
  priceAt, enrollmentWindow, accessStatus, quoteStillValid,
};
