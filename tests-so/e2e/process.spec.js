'use strict';
// Day 10: Business Process Mapper (library → define → current state → analyze → future state → commit) → Complete Day 10.
const { test, expect } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default;
const postgres = require('postgres');

const base = () => process.env.SO_E2E_BASE;
let sql;
test.beforeAll(() => { sql = postgres(process.env.SO_DATABASE_URL, { max: 1, onnotice: () => {} }); });
test.afterAll(async () => { await sql.end({ timeout: 1 }); });
const axe = async page => (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`);
const TEST_DOMAIN = ['example', 'test'].join('.');

test('member maps a process, redesigns it, commits to one improvement and completes Day 10', async ({ page }, info) => {
  await sql`update so_cohorts set start_date = (now() at time zone timezone)::date - 9, unlock_time = '00:00', intro_opens_at = now() - interval '30 days' where is_default`;
  await sql`update so_days set status = 'published', is_sample = false, preview_published = true, published_at = now() where day_number between 1 and 10`;
  await sql`update so_days set tool_id = 'business-process-mapper' where day_number = 10`;
  const address = ['bpm', info.project.name].join('-') + '@' + TEST_DOMAIN;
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
  const mobile = /mobile|phone/i.test(info.project.name) || (page.viewportSize() || {}).width < 700;

  await page.goto(`${base()}/smoothoperators/app/day/10`);
  await page.locator('.tool-card').getByRole('link', { name: /Get started/ }).click();
  await expect(page.getByRole('heading', { name: 'Better processes. Better business.' })).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Create a Process' }).click();

  // 1. Define from a suggestion.
  await page.locator('[data-tpl="invoice_processing"]').click();
  await page.getByLabel('Process owner').selectOption('me');
  await page.locator('[data-cust][value=external]').check();
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Map the Current State' }).click();

  // 2. Current state: assign a step to the owner (list view works on every screen size).
  await expect(page.getByRole('heading', { name: 'Acknowledge what exists.' })).toBeVisible();
  if (!mobile) expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Step list' }).click();
  await page.locator('[data-pick]').nth(1).click();
  await page.getByLabel('Who does it?').selectOption('me');
  await page.locator('[data-pick]').nth(2).click();
  await page.getByLabel('Who does it?').selectOption('me');
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Analyze the Process' }).click();

  // 3. Analyze.
  await expect(page.locator('.bpm-find').first()).toContainText('What we noticed');
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Design the Future State' }).click();

  // 4. Future state: delegate the first step.
  await expect(page.getByRole('heading', { name: 'Design what works better.' })).toBeVisible();
  await page.getByRole('button', { name: 'Step list' }).click();
  await page.locator('[data-pick]').nth(1).click();
  await page.locator('[data-act="delegate"]').click();
  await page.locator('[data-del-who]').selectOption('person');
  await page.locator('[data-a6-form] [data-who-name]').fill('Ana');
  await expect(page.locator('.bpm-compare')).toContainText('Proposed');
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Commit to Improvement' }).click();

  // 5. Commit.
  await page.locator('[data-imp]').first().check();
  await page.getByLabel('Who will implement it?').fill('Ana');
  await page.locator('[data-measure][value=owner]').check();
  await page.getByLabel('Target completion date').fill('2027-02-01');
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Save My Commitment' }).click();
  await expect(page.getByRole('heading', { name: 'Your process has a better way forward.' })).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await page.screenshot({ path: `test-results/process-${info.project.name}.png`, fullPage: true });
  await page.getByRole('button', { name: 'Complete Day 10' }).click();
  await expect(page.getByText('Day 10 complete.')).toBeVisible();
  const row = (await sql`select status, answers from so_tool_assignments where user_id = ${u.id} and tool_id = 'business-process-mapper'`)[0];
  expect(row.status).toBe('completed');
  const p = row.answers.processes[0];
  expect(p.commit.owner).toBe('Ana');
  expect(p.current.nodes.filter(n => n.who && n.who.kind === 'me').length).toBe(2);
  expect(p.future.nodes.some(n => n.who && n.who.name === 'Ana')).toBe(true);
});
