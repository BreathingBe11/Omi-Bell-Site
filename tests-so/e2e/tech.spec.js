'use strict';
// Day 9: Tech Model Canvas (stack → understand → connect → ecosystem → intelligence → plan → completion) → Complete Day 9.
const { test, expect } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default;
const postgres = require('postgres');

const base = () => process.env.SO_E2E_BASE;
let sql;
test.beforeAll(() => { sql = postgres(process.env.SO_DATABASE_URL, { max: 1, onnotice: () => {} }); });
test.afterAll(async () => { await sql.end({ timeout: 1 }); });
const axe = async page => (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`);
const TEST_DOMAIN = 'example.test';

test('member maps their technology and completes Day 9', async ({ page }, info) => {
  await sql`update so_cohorts set start_date = (now() at time zone timezone)::date - 8, unlock_time = '00:00', intro_opens_at = now() - interval '30 days' where is_default`;
  await sql`update so_days set status = 'published', is_sample = false, preview_published = true, published_at = now() where day_number between 1 and 9`;
  await sql`update so_days set tool_id = 'tech-model-canvas' where day_number = 9`;
  const address = ['tmc', info.project.name].join('-') + '@' + TEST_DOMAIN;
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

  await page.goto(`${base()}/smoothoperators/app/day/9`);
  await page.locator('.tool-card').getByRole('link', { name: /Get started/ }).click();
  await expect(page.getByRole('button', { name: 'Build My Tech Stack' })).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Build My Tech Stack' }).click();

  // 1. Stack: Stripe and QuickBooks in Finance; Stripe reused in Sales is still one technology.
  await page.locator('details[data-cat=finance] > summary').click();
  await page.locator('[data-plat=stripe]').click();
  await page.locator('[data-plat=quickbooks]').click();
  await page.locator('details[data-cat=sales] > summary').click();
  await page.locator('details[data-cat=sales]').getByRole('button', { name: '+ Stripe' }).click();
  await expect(page.locator('.tmc-sum-n').first()).toHaveText('2');
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Map How I Use My Technology' }).click();

  // 2. Understand: one technology at a time.
  await expect(page.locator('.tmc-tcard h3')).toContainText('Technology 1 of 2');
  await page.locator('[data-r=cost][value=monthly]').check();
  await page.locator('[data-r=owner][value=me]').check();
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Connect the Dots' }).click();

  // 3. Connect: Stripe → QuickBooks is manual, moved by you.
  const pair = page.locator('.tmc-pair').first();
  await pair.locator('[data-ctype][value=manual]').check();
  await page.locator('.tmc-pair').first().locator('[data-who][value=me]').check();
  await expect(page.locator('.tmc-pair').first().locator('.tmc-pair-who')).toHaveText('You');
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Reveal My Technology Ecosystem' }).click();

  // 4. Ecosystem: the You node appears; a technology opens its details from the keyboard.
  await expect(page.locator('.tmc-n-you')).toHaveCount(1);
  await page.locator('.tmc-n[data-node=p_stripe]').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-detail]')).toContainText('Responsible');
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Show Me What This Means' }).click();

  // 5. Intelligence.
  await expect(page.locator('.tmc-ins').first()).toContainText('Why it matters');
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Build My Improvement Plan' }).click();

  // 6. Plan: accept, choose the Small doable action, finish.
  await page.locator('.tmc-rec', { hasText: 'Investigate connecting Stripe and QuickBooks' }).getByRole('button', { name: /^Accept/ }).click();
  await page.locator('.tmc-act-pick').getByLabel('Investigate connecting Stripe and QuickBooks').check();
  await page.getByLabel('Target completion date').fill('2027-01-19');
  await page.getByLabel('First step').fill('List what I copy each week');
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Finish My Tech Model Canvas' }).click();
  await expect(page.getByRole('heading', { name: 'Your Technology Ecosystem Is Mapped.' })).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await page.screenshot({ path: `test-results/tech-${info.project.name}.png`, fullPage: true });
  await page.getByRole('button', { name: 'Complete Day 9' }).click();
  await expect(page.getByText('Day 9 complete.')).toBeVisible();
  const row = (await sql`select status, answers from so_tool_assignments where user_id = ${u.id} and tool_id = 'tech-model-canvas'`)[0];
  expect(row.status).toBe('completed');
  expect(row.answers.action.first_step).toBe('List what I copy each week');
  expect(row.answers.techs.find(t => t.id === 'p_stripe').cats).toEqual(['finance', 'sales']);
});
