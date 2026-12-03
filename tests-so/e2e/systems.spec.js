'use strict';
// Day 8: the Systems Explorer under the guidance → Operational Systems Audit (inventory → sort → assess → profile) → Complete Day 8.
const { test, expect } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default;
const postgres = require('postgres');

const base = () => process.env.SO_E2E_BASE;
let sql;
test.beforeAll(() => { sql = postgres(process.env.SO_DATABASE_URL, { max: 1, onnotice: () => {} }); });
test.afterAll(async () => { await sql.end({ timeout: 1 }); });
const axe = async page => (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`);

test('member explores systems, audits them and completes Day 8', async ({ page }, info) => {
  await sql`update so_cohorts set start_date = (now() at time zone timezone)::date - 7, unlock_time = '00:00', intro_opens_at = now() - interval '30 days' where is_default`;
  await sql`update so_days set status = 'published', is_sample = false, preview_published = true, published_at = now() where day_number between 1 and 8`;
  await sql`update so_days set tool_id = 'operational-systems-audit' where day_number = 8`;
  const email = `osa-${info.project.name}@example.com`;
  await page.goto(`${base()}/smoothoperators/login`);
  await page.getByLabel('Email address').fill(email);
  await page.getByRole('button', { name: 'Send my code' }).click();
  await page.getByLabel('Sign-in code').fill('123456');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL(u => !/\/login/.test(u.pathname));
  const u = (await sql`select id from auth.users where email = ${email}`)[0];
  const c = (await sql`select id from so_cohorts where is_default`)[0];
  await sql`insert into so_profiles (user_id, email) values (${u.id}, ${email}) on conflict do nothing`;
  await sql`insert into so_enrollments (user_id, cohort_id, source, review_state) values (${u.id}, ${c.id}, 'manual', 'approved') on conflict do nothing`;

  // The day page: the Systems Explorer sits under the guidance; exploring saves nothing.
  await page.goto(`${base()}/smoothoperators/app/day/8`);
  await expect(page.getByRole('heading', { name: 'Explore Your Business Systems' })).toBeVisible();
  const tile = page.getByRole('button', { name: /Financial & Administrative Operations/ });
  await tile.click();
  await expect(tile).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('region', { name: /Financial & Administrative Operations/ })).toContainText('Bookkeeping');
  expect(await axe(page)).toEqual([]);
  expect((await sql`select count(*)::int as n from so_tool_assignments where user_id = ${u.id}`)[0].n).toBe(0);

  await page.locator('.tool-card').getByRole('link', { name: /Get started/ }).click();
  await expect(page.getByRole('heading', { name: 'Where are you still the system?' })).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Start the audit' }).click();
  await page.locator('details[data-area=revenue]').getByLabel('Proposals').check();
  await page.locator('details[data-area=revenue]').getByLabel('Renewals').check();
  await page.locator('details[data-area=finance] summary').click();
  await page.locator('details[data-area=finance]').getByLabel('Bookkeeping').check();
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Next: sort your systems' }).click();
  for (const [name, col] of [['Proposals', 'Informal'], ['Renewals', 'Missing'], ['Bookkeeping', 'Established']]) {
    await page.locator('.otk-sb-tray').getByRole('button', { name: new RegExp(`^${name}`) }).click();
    await page.getByRole('button', { name: `Move here: ${name} to ${col}` }).click();
  }
  await expect(page.locator('.otk-sb-count')).toContainText('3 of 3');
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Next: assess your systems' }).click();
  const card = page.locator('.osa-card.is-open');
  await expect(card.locator('.osa-card-name')).toHaveText('Proposals');
  for (const [q, i] of [['repeatability', 1], ['documentation', 0], ['ownership', 1], ['transferability', 0], ['reliability', 2], ['dependency', 3], ['frequency', 3], ['impact', 2]])
    await card.locator(`fieldset:has(input[data-q=${q}]) .osa-opt`).nth(i).click();
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'See my profile' }).click();
  await expect(page.getByRole('heading', { name: 'Owner-Powered Operation' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Choose the system to prioritize' })).toBeVisible();
  await page.locator('.osa-pri-card').first().click();
  await expect(page.locator('[data-chosen]')).toContainText('Saved to your Business Profile');
  expect(await axe(page)).toEqual([]);
  await page.screenshot({ path: `test-results/systems-${info.project.name}.png`, fullPage: true });
  await page.getByRole('button', { name: 'Complete Day 8' }).click();
  await expect(page.getByText('Day 8 complete.')).toBeVisible();
  await expect.poll(async () => (await sql`select answers from so_tool_assignments where user_id = ${u.id} and tool_id = 'operational-systems-audit'`)[0].answers.priority?.id).toBe('proposals');
  const row = (await sql`select status from so_tool_assignments where user_id = ${u.id} and tool_id = 'operational-systems-audit'`)[0];
  expect(row.status).toBe('completed');
});
