'use strict';
// Day 11: SOP Builder (Day 11 guidance → Talk It Out → follow-up question → edit → save the first SOP → completion → Complete Day 11),
// then Library → My Tools opens it as a Toolkit library.
const { test, expect } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default;
const postgres = require('postgres');

const base = () => process.env.SO_E2E_BASE;
let sql;
test.beforeAll(() => { sql = postgres(process.env.SO_DATABASE_URL, { max: 1, onnotice: () => {} }); });
test.afterAll(async () => { await sql.end({ timeout: 1 }); });
const axe = async page => (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`);
const TEST_DOMAIN = ['example', 'test'].join('.');

test('member talks through a task, turns it into their first SOP and completes Day 11', async ({ page }, info) => {
  await sql`update so_cohorts set start_date = (now() at time zone timezone)::date - 10, unlock_time = '00:00', intro_opens_at = now() - interval '30 days' where is_default`;
  await sql`update so_days set status = 'published', is_sample = false, preview_published = true, published_at = now() where day_number between 1 and 11`;
  await sql`update so_days set tool_id = 'sop-builder' where day_number = 11`;
  const address = ['sop', info.project.name].join('-') + '@' + TEST_DOMAIN;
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

  await page.goto(`${base()}/smoothoperators/app/day/11`);
  await page.locator('.tool-card').getByRole('link', { name: /Get started/ }).click();
  await expect(page.getByRole('heading', { name: 'Today, you only need to create one SOP.' })).toBeVisible();
  await expect(page.locator('.sop-day')).toContainText('12-month access period');
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Create an SOP' }).first().click();
  await expect(page.getByRole('heading', { name: 'How would you like to start?' })).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Talk It Out' }).click();

  // Talk It Out (no AI key here: the built-in reader organizes it).
  await page.getByLabel('Your description').fill('Every time we get a new client, I go into HoneyBook, create a new project, send them a contract, collect their deposit, and schedule a kickoff meeting.');
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Organize it into an SOP' }).click();
  await expect(page.locator('.sop-chat')).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await page.getByLabel('Your answer').fill('The contract is signed, the deposit is paid and the kickoff is on the calendar.');
  await page.getByRole('button', { name: 'Answer', exact: true }).click();
  await page.getByRole('button', { name: 'Review my SOP' }).click();

  // Edit: purpose, a step's instructions, completion criteria.
  await page.locator('[data-f="general.purpose"]').fill('Get every new client signed, paid and booked for kickoff.');
  const first = page.locator('.sop-step').first();
  await first.locator('.sop-step-toggle').click();
  await first.locator('[data-field="instructions"]').fill('In HoneyBook, choose New project, pick the Onboarding template and enter the client’s details.');
  await page.locator('[data-sec="quality"] > summary').click();
  await page.locator('[data-f="quality.success"]').fill('The client has a signed contract, a paid deposit and a booked kickoff.');
  // Build an AI prompt: copy-and-paste help for the member's own AI tool, carrying what they've written.
  await page.locator('[data-sec="quality"]').getByRole('button', { name: 'Build an AI prompt' }).click();
  await expect(page.locator('[data-aip-panel="sec:quality"] textarea')).toHaveValue(/Quality and Completion[\s\S]*The client has a signed contract/);
  expect(await axe(page)).toEqual([]);
  await page.locator('[data-aip-panel="sec:quality"]').getByRole('button', { name: 'Close' }).click();
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Save SOP' }).click();
  await expect(page.getByRole('heading', { name: 'You’ve documented your first procedure.' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Return to Today’s Lesson' })).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await page.screenshot({ path: `test-results/sop-${info.project.name}.png`, fullPage: true });
  await page.getByRole('button', { name: 'Complete Day 11' }).click();
  await expect(page.getByText('Day 11 complete.')).toBeVisible();
  const row = (await sql`select status, answers from so_tool_assignments where user_id = ${u.id} and tool_id = 'sop-builder'`)[0];
  expect(row.status).toBe('completed');
  expect(row.answers.sops.length).toBe(1);
  expect(row.answers.day11.sop_id).toBe(row.answers.sops[0].id);
  expect(row.answers.sops[0].origin).toBe('talk');

  // Library → My Tools opens the Toolkit library.
  await page.goto(`${base()}/smoothoperators/app/library`);
  await page.locator('.my-tools .tool-card', { hasText: 'SOP Builder' }).getByRole('link').click();
  await expect(page.locator('.eyebrow')).toHaveText('Smooth Operators Toolkit');
  await expect(page.locator('.sop-day')).toHaveCount(0);
  await expect(page.locator('.sop-card')).toHaveCount(1);
  expect(await axe(page)).toEqual([]);
});
