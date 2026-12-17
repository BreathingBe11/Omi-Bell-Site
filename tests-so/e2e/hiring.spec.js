'use strict';
// Day 13: Hiring & Onboarding Builder (intro → Define → Equip → Integrate → Readiness → Playbook saved → reveal → Complete Day 13),
// then Library → My Tools opens the Toolkit dashboard of roles.
const { test, expect } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default;
const postgres = require('postgres');

const base = () => process.env.SO_E2E_BASE;
let sql;
test.beforeAll(() => { sql = postgres(process.env.SO_DATABASE_URL, { max: 1, onnotice: () => {} }); });
test.afterAll(async () => { await sql.end({ timeout: 1 }); });
const axe = async page => (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`);
const TEST_DOMAIN = ['example', 'test'].join('.');

test('member builds a hiring and onboarding plan for one role and completes Day 13', async ({ page }, info) => {
  await sql`update so_cohorts set start_date = (now() at time zone timezone)::date - 12, unlock_time = '00:00', intro_opens_at = now() - interval '30 days' where is_default`;
  await sql`update so_days set status = 'published', is_sample = false, preview_published = true, published_at = now() where day_number between 1 and 13`;
  await sql`update so_days set tool_id = 'hiring-onboarding' where day_number = 13`;
  const address = ['hire', info.project.name].join('-') + '@' + TEST_DOMAIN;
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

  await page.goto(`${base()}/smoothoperators/app/day/13`);
  await page.locator('.tool-card').getByRole('link', { name: /Get started/ }).click();
  await expect(page.locator('.hob-intro')).toBeVisible();
  await expect(page.locator('.hob-intro')).toContainText('Your business can only grow as far as its capacity allows.');
  await expect(page.locator('.hob-intro')).toContainText('What are you building today?');
  expect(await axe(page)).toEqual([]);
  await page.locator('.hob-intent', { hasText: 'Better onboarding for an existing role' }).click();
  await page.locator('[data-k="start"]').click();

  // Define: a new role from a blank profile (no earlier days).
  await expect(page.locator('.hob-picker')).toBeVisible();
  await page.locator('[data-k="rp-new"]').click();
  const title = page.locator('[data-b^="pf|"][data-b$="|title"]');
  await title.fill('Client Coordinator');
  await page.locator('[data-b^="pf|"][data-b$="|purpose"]').fill('Keep every client informed from kickoff to delivery.');
  await page.locator('[data-new="responsibilities"]').fill('Schedule client kickoffs');
  await page.locator('[data-k="add-responsibilities"]').click();
  await page.locator('[data-new="outcomes"]').fill('Every client has a kickoff within a week of signing.');
  await page.locator('[data-k="add-outcomes"]').click();
  await page.getByText('Still determining', { exact: true }).click();
  await expect(page.locator('.hob-note', { hasText: 'worker classification' })).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await page.locator('[data-k="next"]').click();

  // Equip: the six-category board, with a task moved without a pointer.
  await expect(page.locator('.hob-board')).toBeVisible();
  await expect(page.locator('.hob-col')).toHaveCount(6);
  await expect(page.locator('.hob-privacy')).toContainText('Never store passwords');
  const mv = page.locator('[data-move]').first();
  const tid = await mv.getAttribute('data-move');
  await mv.selectOption('people');
  await expect(page.locator(`.hob-col[data-cat="people"] [data-move="${tid}"]`)).toHaveCount(1);
  expect(await axe(page)).toEqual([]);
  await page.locator('[data-k="next"]').click();

  // Integrate: Learn → Contribute → Own.
  await expect(page.locator('.hob-stairs')).toBeVisible();
  await expect(page.locator('.hob-stairs strong')).toHaveText(['Learn', 'Contribute', 'Own']);
  expect(await axe(page)).toEqual([]);
  await page.locator('[data-k="next"]').click();

  // Readiness never blocks.
  await expect(page.locator('.hob-ready')).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await page.locator('[data-k="next"]').click();

  // Playbook → save → reveal → Complete Day 13.
  await expect(page.locator('.hob-doc')).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await page.locator('[data-k="save-playbook"]').click();
  await page.locator('[data-k="save-yes"]').click();
  await expect(page.locator('.hob-done')).toContainText('You’ve built more than a hiring plan.');
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Complete Day 13' }).click();
  await expect(page.getByText('Day 13 complete.')).toBeVisible();
  const row = (await sql`select status, answers from so_tool_assignments where user_id = ${u.id} and tool_id = 'hiring-onboarding'`)[0];
  expect(row.status).toBe('completed');
  expect(row.answers.plans[0].versions.length).toBe(1);

  // Library → My Tools opens the Toolkit dashboard.
  await page.goto(`${base()}/smoothoperators/app/day/13/tool?entry=toolkit`);
  await expect(page.locator('.hob-home')).toBeVisible();
  await expect(page.locator('.hob-card')).toHaveCount(1);
  await expect(page.locator('.hob-card')).toContainText('Client Coordinator');
});
