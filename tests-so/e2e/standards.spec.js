'use strict';
// Day 6 Working Standards Builder: frustrations → adopt and write standards → results and document → Complete Day 6.
const { test, expect } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default;
const postgres = require('postgres');

const base = () => process.env.SO_E2E_BASE;
let sql;
test.beforeAll(() => { sql = postgres(process.env.SO_DATABASE_URL, { max: 1, onnotice: () => {} }); });
test.afterAll(async () => { await sql.end({ timeout: 1 }); });
const axe = async page => (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`);

test('member builds working standards and completes Day 6', async ({ page }, info) => {
  await sql`update so_cohorts set start_date = (now() at time zone timezone)::date - 5, unlock_time = '00:00', intro_opens_at = now() - interval '30 days' where is_default`;
  await sql`update so_days set status = 'published', is_sample = false, preview_published = true, published_at = now() where day_number between 1 and 6`;
  await sql`update so_days set tool_id = 'role-architect' where day_number = 4`;
  await sql`update so_days set tool_id = 'working-standards' where day_number = 6`;
  const email = `ws-${info.project.name}@example.com`;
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
  const d4 = (await sql`select id from so_days where cohort_id = ${c.id} and day_number = 4`)[0];
  await sql`insert into so_tool_assignments (user_id, cohort_id, day_id, tool_id, tool_version, context, answers, status)
            values (${u.id}, ${c.id}, ${d4.id}, 'role-architect', 1, 'reset', ${sql.json({ roles: [{ id: 'r_cx0001', title: 'Client Experience Manager', function_ids: ['customer_experience'], arrangement: 'employee', status: 'current' }] })}, 'in_progress')
            on conflict do nothing`;

  await page.goto(`${base()}/smoothoperators/app/day/6`);
  await page.locator('.tool-card').getByRole('link', { name: /Get started/ }).click();
  await expect(page.getByRole('heading', { name: /Where are you experiencing recurring frustration/ })).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await page.getByLabel('Customers receive inconsistent experiences.').check();
  await page.getByRole('button', { name: 'See recommended categories' }).click();
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Open Customer Experience' }).click();
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: /^Customize\W+Customer response window/i }).click();
  await expect(page.getByRole('checkbox', { name: 'Client Experience Manager' })).toBeChecked();
  expect(await axe(page)).toEqual([]);
  await page.getByLabel(/^Working standard/).fill('Respond to customers quickly and professionally.');
  await expect(page.locator('[data-eval]')).toContainText(/Needs Definition/i);
  await page.locator('[data-eval]').getByRole('button', { name: 'Accept' }).click();
  await page.getByRole('button', { name: 'Save standard' }).click();
  await expect(page.getByRole('heading', { name: 'Your working standards' })).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'See my results' }).click();
  await expect(page.getByRole('heading', { name: 'Your Working Standards Analysis' })).toBeVisible();
  await expect(page.locator('[data-doc]')).toContainText('Company Working Standards');
  expect(await axe(page)).toEqual([]);
  await page.screenshot({ path: `test-results/standards-${info.project.name}.png`, fullPage: true });
  await page.getByRole('button', { name: 'Complete Day 6' }).click();
  await expect(page.getByText('Day 6 complete.')).toBeVisible();
  const row = (await sql`select status, answers from so_tool_assignments where user_id = ${u.id} and tool_id = 'working-standards'`)[0];
  expect(row.status).toBe('completed');
  expect(row.answers.standards[0].roles).toEqual(['r_cx0001']);
  await page.goto(`${base()}/smoothoperators/app/day/6`);
  await expect(page.locator('.tool-card')).toContainText('Completed · 1 working standard');
});
