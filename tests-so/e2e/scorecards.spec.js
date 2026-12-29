'use strict';
// Days 15–19: the Business Scorecard Builder on the real site: goals and KPIs, Day 18's CEO Dashboard and the
// Day 19 decision loop, with the accessibility scan on each module, then Complete Day 15.
const { test, expect } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default;
const postgres = require('postgres');

const base = () => process.env.SO_E2E_BASE;
let sql;
test.beforeAll(() => { sql = postgres(process.env.SO_DATABASE_URL, { max: 1, onnotice: () => {} }); });
test.afterAll(async () => { await sql.end({ timeout: 1 }); });
const axe = async page => (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`);
const TEST_DOMAIN = ['example', 'test'].join('.');
const DAYS = { 15: 'goals-kpis', 16: 'business-performance', 17: 'team-performance', 18: 'business-scorecards', 19: 'decision-loop' };

test('member sets goals and KPIs, sees the CEO Dashboard and runs a decision loop', async ({ page }, info) => {
  await sql`update so_cohorts set start_date = (now() at time zone timezone)::date - 18, unlock_time = '00:00', intro_opens_at = now() - interval '30 days' where is_default`;
  await sql`update so_days set status = 'published', is_sample = false, preview_published = true, published_at = now() where day_number between 1 and 19`;
  for (const [d, t] of Object.entries(DAYS)) await sql`update so_days set tool_id = ${t} where day_number = ${Number(d)}`;
  const address = ['score', info.project.name].join('-') + '@' + TEST_DOMAIN;
  await page.goto(`${base()}/smoothoperators/login`);
  await page.getByLabel('Email address').fill(address);
  await page.getByRole('button', { name: 'Send my code' }).click();
  await page.getByLabel('Sign-in code').fill('123456');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL(u => !/\/login/.test(u.pathname));
  const u = (await sql`select id from auth.users where email = ${address}`)[0];
  const c = (await sql`select id from so_cohorts where is_default`)[0];
  await sql`insert into so_profiles (user_id, email) values (${u.id}, ${address}) on conflict do nothing`;
  await sql`insert into so_enrollments (user_id, cohort_id, source, review_state) values (${u.id}, ${c.id}, 'manual', 'approved') on conflict do nothing`;

  // Day 15.
  await page.goto(`${base()}/smoothoperators/app/day/15`);
  await expect(page.locator('.tool-card')).toContainText('Goals & KPIs');
  await page.locator('.tool-card').getByRole('link', { name: /Get started/ }).click();
  await expect(page.locator('.opb-h3')).toHaveText('Goals & KPIs');
  await page.getByRole('button', { name: 'Client services or projects' }).click();
  expect(await axe(page)).toEqual([]);
  for (let i = 0; i < 3; i++) await page.locator('[data-act="sc-addgoal"]').first().click();
  await expect(page.locator('.opb-goal')).toHaveCount(3);
  for (let i = 0; i < 3; i++) await page.locator('.opb-goal').nth(i).locator('[data-act="sc-addkpi"]').first().click();
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Save Day 15' }).click();
  await expect(page.locator('[data-done]')).toContainText('Day 15 saved.');
  await page.getByRole('button', { name: 'Complete Day 15' }).click();
  await expect(page.locator('[data-done]')).toContainText('Day 15 complete.');

  // Days 16–19 open in the same workspace; each passes the scan.
  for (const m of ['business', 'team', 'scorecards', 'decisions']) {
    await page.locator(`[data-act="sc-tab"][data-tab="${m}"]`).click();
    await expect(page.locator('.opb-h3').first()).toBeVisible();
    expect(await axe(page)).toEqual([]);
  }
  await page.locator('[data-act="sc-tab"][data-tab="scorecards"]').click();
  await expect(page.locator('.opb-tiles')).toContainText('Not yet measured');
  await page.locator('[data-act="sc-tab"][data-tab="decisions"]').click();
  await page.getByRole('button', { name: 'Try the practice loop' }).click();
  for (let i = 0; i < 6; i++) await page.locator('[data-act="sc-pr-next"]').click();
  await expect(page.locator('.opb-sc').first()).toContainText('Practice loop done.');

  // Library → My Tools lists the days.
  await page.goto(`${base()}/smoothoperators/app/library`);
  await expect(page.locator('.tool-card', { hasText: 'Goals & KPIs' })).toBeVisible();
});
