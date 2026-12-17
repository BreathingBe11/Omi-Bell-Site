'use strict';
// Admin workspace: role-protected, edits/publishes a day, previews schedule impact
// and lifecycle states without touching real data.
const { test, expect } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default;

const base = () => process.env.SO_E2E_BASE;
test.beforeEach(({ }, info) => { test.skip(info.project.name !== 'desktop', 'admin checks run once'); });

test('admin requires login', async ({ page }) => {
  await page.goto(`${base()}/smoothoperators/admin`);
  await expect(page.getByRole('heading', { name: 'Smooth Operators admin' })).toBeVisible();
  await expect(page.getByLabel('Password')).toBeVisible();
});

test('admin overview, day publishing, impact preview and lifecycle preview', async ({ page }) => {
  await page.addInitScript(t => sessionStorage.setItem('ob_admin_token', t), process.env.SO_E2E_ADMIN_TOKEN);
  await page.goto(`${base()}/smoothoperators/admin#overview`);
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
  await expect(page.getByText('Needs your attention')).toBeVisible();
  await expect(page.locator('.admin-nav a')).toHaveText(['Overview', 'Members', 'Sales', 'Program', 'Solutions Seat', 'Progress', 'Emails & Settings']);
  const v = (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations;
  expect(v.map(x => x.id)).toEqual([]);

  await page.goto(`${base()}/smoothoperators/admin#settings/readiness`);
  await expect(page.getByText('Blocks live sales')).toBeVisible();
  await expect(page.getByText('Sales switched on in admin settings')).toBeVisible();
  await page.goto(`${base()}/smoothoperators/admin#program/days/7`);
  await expect(page.getByRole('heading', { name: 'Day 7' })).toBeVisible();
  await page.getByLabel('Status').selectOption('published');
  await page.getByRole('button', { name: 'Save day' }).click();
  await expect(page.getByText(/Mark this day’s content as reviewed and final/)).toBeVisible();
  await page.getByLabel(/Content reviewed and final/).check();
  await page.getByRole('button', { name: 'Save day' }).click();
  await expect(page.locator('#dmsg')).toHaveText('Saved.');

  await page.goto(`${base()}/smoothoperators/admin#settings/cohort`);
  await page.getByLabel('Daily unlock time').fill('06:00');
  await page.getByRole('button', { name: 'Preview impact' }).click();
  await expect(page.getByText('Impact preview (not saved)')).toBeVisible();
  await expect(page.locator('td.changed').first()).toBeVisible();

  await page.goto(`${base()}/smoothoperators/admin#program/preview`);
  await page.getByRole('button', { name: 'Before introductions' }).click();
  await expect(page.getByText(/Welcome \+ countdown; introductions teaser/)).toBeVisible();
  await page.getByRole('button', { name: 'After the cohort' }).click();
  await expect(page.getByText(/completion view/)).toBeVisible();
});

test('/admin hub leads to the blog admin or the Smooth Operators admin; refunds replace approvals', async ({ page }) => {
  const sql = require('postgres')(process.env.SO_DATABASE_URL, { max: 1, onnotice: () => {} });
  const uid = require('crypto').randomUUID();
  await sql`insert into auth.users (id, email) values (${uid}, 'grace@example.com')`;
  await sql`insert into so_profiles (user_id, email, display_name) values (${uid}, 'grace@example.com', 'Grace Hopper')`;
  const c = (await sql`select id from so_cohorts where is_default`)[0];
  const p = (await sql`insert into so_purchases (user_id, cohort_id, status, price_tier, amount_cents, amount_paid_cents, paid_at, stripe_payment_intent_id, livemode)
                       values (${uid}, ${c.id}, 'paid', 'intro', 99700, 99700, now(), ${`pi_e2e_${uid.slice(0, 8)}`}, false) returning id`)[0];
  await sql`insert into so_enrollments (user_id, cohort_id, purchase_id, source) values (${uid}, ${c.id}, ${p.id}, 'stripe')`;
  await sql`update so_cohorts set start_date = '2027-01-04' where is_default`;
  await sql.end();
  await page.addInitScript(t => sessionStorage.setItem('ob_admin_token', t), process.env.SO_E2E_ADMIN_TOKEN);
  // The existing /admin loads a CDN script; the offline test sandbox can't reach it.
  await page.route('https://cdn.jsdelivr.net/**', r => r.fulfill({ contentType: 'text/javascript',
    path: require('path').join(__dirname, '../../smoothoperators/assets/vendor/supabase-2.106.1.js') }));
  await page.route('https://fonts.googleapis.com/**', r => r.fulfill({ contentType: 'text/css', body: '' }));
  await page.goto(`${base()}/admin`);
  await expect(page.getByRole('heading', { name: 'Where would you like to go?' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Blog admin/ })).toBeVisible();
  await page.getByRole('link', { name: /Smooth Operators admin/ }).click();
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
  await expect(page.getByText('Enrolled members')).toBeVisible();
  await expect(page.getByText('Profiles awaiting review')).toHaveCount(0);
  await page.goto(`${base()}/smoothoperators/admin#members/all`);
  const row = page.locator('.member-table tr').filter({ hasText: 'Grace Hopper' });
  await row.getByRole('button', { name: 'Grace Hopper' }).click();
  const card = page.getByRole('dialog');
  await expect(card.getByRole('heading', { name: 'Grace Hopper' })).toBeVisible();
  await expect(card.getByText('Enrolled', { exact: true })).toBeVisible();
  await expect(card.getByRole('button', { name: 'Approve', exact: true })).toHaveCount(0);
  await expect(card.getByRole('button', { name: 'Reject' })).toHaveCount(0);
  const v = (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations;
  expect(v.map(x => x.id)).toEqual([]);
  await expect(card.getByRole('button', { name: 'Delete member…' })).toBeVisible();
  await card.getByRole('button', { name: 'Refund in full…' }).click();
  await expect(card.getByRole('heading', { name: 'Refund $997 in full' })).toBeVisible();
  await card.getByRole('button', { name: 'Cancel' }).click();
  await card.getByRole('button', { name: 'Close' }).click();
  await expect(card).toBeHidden();
  await page.getByRole('link', { name: '← Omi Bell admin' }).click();
  await page.getByRole('button', { name: /Blog admin/ }).click();
  await expect(page.getByRole('button', { name: '+ New Post' })).toBeVisible();
});

test('member view: admin sees the member platform read-only, on any date', async ({ page }) => {
  const sql = require('postgres')(process.env.SO_DATABASE_URL, { max: 1, onnotice: () => {} });
  await sql`update so_cohorts set start_date = '2027-01-04', unlock_time = '00:00', intro_opens_at = '2026-12-01T08:00:00Z' where is_default`;
  await sql`update so_days set status = 'published', is_sample = false, preview_published = true, published_at = now() where day_number in (1, 2)`;
  await sql.end();
  await page.addInitScript(t => sessionStorage.setItem('ob_admin_token', t), process.env.SO_E2E_ADMIN_TOKEN);
  await page.goto(`${base()}/smoothoperators/admin#overview`);
  await page.getByRole('link', { name: 'View member site' }).click();
  const bar = page.getByRole('region', { name: 'Member view' });
  await expect(bar).toBeVisible();
  await expect(page).toHaveURL(/\/smoothoperators\/app(?!.*preview)/);
  await expect(page.locator('#main, main').first()).toBeVisible();
  // Opens with every day available, as if live, even before the cohort starts and for days still in draft.
  await expect(bar.getByLabel('All days open')).toBeChecked();
  await expect(bar.getByLabel('Show the platform as of')).toBeDisabled();
  await page.goto(`${base()}/smoothoperators/app/day/21`);
  await expect(page.getByText('This day has not unlocked yet.')).toHaveCount(0);
  await expect(page.locator('.day-locked, .locked-day')).toHaveCount(0);
  await page.goto(`${base()}/smoothoperators/app/calendar`);
  await expect(page.locator('a[href$="/app/day/21"]').first()).toBeVisible();
  await page.screenshot({ path: 'test-results/member-view-all.png' });

  // Off: the platform on a chosen date.
  await page.goto(`${base()}/smoothoperators/app`);
  await bar.getByLabel('All days open').uncheck();
  await expect(bar.getByLabel('Show the platform as of')).toBeEnabled();
  await bar.getByLabel('Show the platform as of').fill('2027-01-05T20:00');
  await bar.getByLabel('Show the platform as of').dispatchEvent('change');
  await expect(page.getByText(/Day 2 · Tuesday, January 5/i)).toBeVisible();
  await page.screenshot({ path: 'test-results/member-view-day2.png' });
  const v = (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations;
  expect(v.map(x => `${x.id}: ${x.nodes.map(n => n.target).join(',')}`)).toEqual([]);

  // Survives a reload; Back to admin ends it.
  await page.reload();
  await expect(bar).toBeVisible();
  await bar.getByRole('button', { name: 'Back to admin' }).click();
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
  await page.goto(`${base()}/smoothoperators/app`);
  await expect(page.getByRole('region', { name: 'Member view' })).toHaveCount(0);
});

test('day preview shows the interactive tool and opens it in member view on that date', async ({ page }) => {
  const sql = require('postgres')(process.env.SO_DATABASE_URL, { max: 1, onnotice: () => {} });
  await sql`update so_cohorts set start_date = '2027-01-04', unlock_time = '00:00' where is_default`;
  await sql`update so_days set status = 'published', is_sample = false, preview_published = true, published_at = now(), tool_id = 'operations-audit' where day_number = 1`;
  await sql.end();
  await page.addInitScript(t => sessionStorage.setItem('ob_admin_token', t), process.env.SO_E2E_ADMIN_TOKEN);
  await page.goto(`${base()}/smoothoperators/admin#program/preview/day-1`);
  const card = page.locator('#out .tool-card');
  await expect(card.getByRole('heading', { name: 'Operations Audit' })).toBeVisible();
  await card.getByRole('link', { name: 'Try it in Member view' }).click();
  await expect(page.getByRole('region', { name: 'Member view' })).toBeVisible();
  await expect(page).toHaveURL(/\/smoothoperators\/app\/day\/1\/tool$/);
  await expect(page.getByRole('heading', { name: 'Operations Checklist' })).toBeVisible();
  await expect(page.locator('#pv-at')).toHaveValue(/^2027-01-0[34]T/);
});

test('days list: each day’s date with its Available from control; no separate publish time', async ({ page }) => {
  await page.addInitScript(t => sessionStorage.setItem('ob_admin_token', t), process.env.SO_E2E_ADMIN_TOKEN);
  await page.goto(`${base()}/smoothoperators/admin#program/days`);
  const table = page.locator('table.data').first();
  await expect(table.locator('thead th')).toHaveText(['Day', 'Title', 'Status', 'Available from', 'Readiness']);
  await expect(table.locator('tbody tr').first().locator('td').nth(2)).toContainText(/(opens|open since|would open|date passed) /);
  await page.goto(`${base()}/smoothoperators/admin#program/days/1`);
  await expect(page.getByLabel('Status')).toBeVisible();
  await expect(page.getByLabel('Available to members from')).toBeVisible();
  await expect(page.getByLabel(/Scheduled publish time/)).toHaveCount(0);
});
