'use strict';
// Admin → Program → 21 days: change when any day is available (Open now, a date of its own, back to the schedule).
const { test, expect } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default;
const postgres = require('postgres');

const base = () => process.env.SO_E2E_BASE;
const axe = async page => (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`);
test.beforeEach(({ }, info) => { test.skip(info.project.name !== 'desktop', 'admin checks run once'); });

test('admin opens Day 1 now, gives Day 2 its own date, then puts both back on the schedule', async ({ page }) => {
  const sql = postgres(process.env.SO_DATABASE_URL, { max: 1, onnotice: () => {} });
  await sql`update so_cohorts set start_date = (now() at time zone timezone)::date + 30, day_opens = '{}'::jsonb where is_default`;
  await sql.end();
  await page.addInitScript(t => sessionStorage.setItem('ob_admin_token', t), process.env.SO_E2E_ADMIN_TOKEN);
  await page.goto(`${base()}/smoothoperators/admin#program/days`);
  await expect(page.getByRole('columnheader', { name: 'Available from' }).first()).toBeVisible();
  expect(await axe(page)).toEqual([]);

  await page.getByRole('button', { name: 'Open now Day 1', exact: true }).click();
  await expect(page.locator('[data-day-date="1"] [data-date-msg]')).toContainText('Saved. Day 1 is available from');
  await expect(page.getByRole('button', { name: 'Use schedule for Day 1', exact: true })).toBeVisible();
  await expect(page.locator('[data-day-date="1"]')).toContainText('custom date');

  // Day 2's editor: a date of its own.
  await page.goto(`${base()}/smoothoperators/admin#program/days/2`);
  await expect(page.getByRole('group', { name: 'When members get this day' })).toBeVisible();
  await page.getByLabel('Available to members from').fill('2027-02-01T09:00');
  await page.getByLabel('Available to members from').dispatchEvent('change');
  await expect(page.locator('[data-day-date="2"] [data-date-msg]')).toContainText('Saved. Day 2 is available from');
  await expect(page.getByRole('button', { name: 'Use schedule for Day 2', exact: true })).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Use schedule for Day 2', exact: true }).click();
  await expect(page.locator('[data-day-date="2"] [data-date-msg]')).toContainText('Saved.');
  await expect(page.locator('[data-day-date="2"]')).toContainText('From the cohort schedule.');

  await page.goto(`${base()}/smoothoperators/admin#program/days`);
  await page.getByRole('button', { name: 'Use schedule for Day 1', exact: true }).click();
  await expect(page.locator('[data-day-date="1"]')).toContainText('From the cohort schedule.');
});
