'use strict';
// Day 5 Decision Rights & RACI: opens the member's saved Role Architect, defines authority, reviews RACI,
// reads the analysis, chooses one improvement, completes Day 5.
const { test, expect } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default;
const postgres = require('postgres');

const base = () => process.env.SO_E2E_BASE;
let sql;
test.beforeAll(() => { sql = postgres(process.env.SO_DATABASE_URL, { max: 1, onnotice: () => {} }); });
test.afterAll(async () => { await sql.end({ timeout: 1 }); });
const axe = async page => (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`);
const T0 = '2026-12-01T10:00:00.000Z';
const R = (id, title, fn, over) => Object.assign({ id, title, function_ids: [fn], arrangement: 'employee', status: 'current', purpose: 'Exists to make sure the work is done well for the business.',
  outcomes: [{ id: `o_${id.slice(2)}`, text: `${title} work is delivered on time.` }], responsibilities: [{ id: `p_${id.slice(2)}`, text: 'Do the work.', outcome_ids: [`o_${id.slice(2)}`] }],
  standards: [{ id: `s_${id.slice(2)}`, text: 'Delivered by Friday every week.', outcome_id: `o_${id.slice(2)}` }], relations: [], completed_at: T0, created_at: T0, updated_at: T0 }, over || {});

test('member defines decision rights, reviews RACI, reads the analysis and completes Day 5', async ({ page }, info) => {
  await sql`update so_cohorts set start_date = (now() at time zone timezone)::date - 4, unlock_time = '00:00', intro_opens_at = now() - interval '30 days' where is_default`;
  await sql`update so_days set status = 'published', is_sample = false, preview_published = true, published_at = now() where day_number in (1, 2, 3, 4, 5)`;
  await sql`update so_days set tool_id = 'role-architect' where day_number = 4`;
  await sql`update so_days set tool_id = 'decision-rights' where day_number = 5`;
  const email = `dr-${info.project.name}@example.com`;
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
  // Day 4 already done: two roles saved.
  const d4 = (await sql`select id from so_days where cohort_id = ${c.id} and day_number = 4`)[0];
  await sql`insert into so_tool_assignments (user_id, cohort_id, day_id, tool_id, tool_version, context, answers, status, submitted_at)
            values (${u.id}, ${c.id}, ${d4.id}, 'role-architect', 1, 'reset', ${sql.json({ roles: [R('r_ceo001', 'CEO', 'leadership', { arrangement: 'owner', owner_name: 'Me' }), R('r_cx0001', 'Client Experience Manager', 'customer_experience')] })}, 'completed', now())
            on conflict do nothing`;

  await page.goto(`${base()}/smoothoperators/app/day/5`);
  await expect(page.locator('.tool-card')).toContainText('Decision Rights & RACI');
  await page.locator('.tool-card').getByRole('link', { name: /Get started/ }).click();
  await expect(page.getByRole('heading', { name: 'Which recurring decisions should we start with?' })).toBeVisible();
  expect(await axe(page)).toEqual([]);
  for (const n of ['Issue customer refunds or credits', 'Resolve a client complaint', 'Make an exception to a client policy']) await page.getByRole('button', { name: new RegExp(`^Add\\W+${n}`, 'i') }).click();
  await page.getByRole('button', { name: 'Assign authority' }).click();
  const cards = page.locator('.ra-dcard');
  await cards.nth(0).getByLabel(/1\. Decide Independently/).check();
  await cards.nth(0).getByLabel(/Dollar limit/).fill('250');
  await cards.nth(0).getByLabel(/Escalate to/).selectOption('r_ceo001');
  await cards.nth(1).getByLabel(/2\. Decide and Inform/).check();
  await cards.nth(1).getByRole('group', { name: /Who is informed afterward/ }).getByLabel(/CEO/).check();
  await cards.nth(2).getByLabel(/4\. Approval Required/).check();
  await cards.nth(2).getByLabel(/Who gives final approval/).selectOption('r_ceo001');
  for (let i = 0; i < 3; i++) await cards.nth(i).getByLabel('This standard is right').check();
  await expect(cards.nth(0).getByLabel(/Written standard for/)).toHaveValue(/may independently issue customer refunds or credits up to \$250/);
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Review RACI' }).click();
  await expect(page.getByRole('heading', { name: 'Who is responsible and accountable for the work?' })).toBeVisible();
  const revs = page.getByRole('checkbox', { name: /Reviewed/ });
  await page.getByLabel('Add an activity or outcome').fill('Refund requests are answered within two days');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  for (let i = 0; i < 3; i++) await revs.nth(i).check();
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'See my analysis' }).click();
  await expect(page.getByRole('heading', { name: 'Decision-Making and Accountability Analysis' })).toBeVisible();
  await expect(page.getByText('Decisions that need your approval')).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: /I’ve reviewed this/ }).click();
  await page.locator('[data-imp]').first().check();
  await expect(page.locator('[data-ddoc]')).toContainText('Decision-Making Standards');
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Save my Decision Rights' }).click();
  await expect(page.getByText('Your Decision Rights are saved.')).toBeVisible();
  await page.screenshot({ path: `test-results/decisions-${info.project.name}.png`, fullPage: true });
  await page.getByRole('button', { name: 'Complete Day 5' }).click();
  await expect(page.getByText('Day 5 complete.')).toBeVisible();
  const rows = await sql`select answers from so_tool_assignments where user_id = ${u.id} and tool_id = 'role-architect'`;
  expect(rows.length).toBe(1);
  expect(rows[0].answers.decision_rights.completed_at).toBeTruthy();
  expect(rows[0].answers.roles.length).toBe(2);
  await page.goto(`${base()}/smoothoperators/app/day/5`);
  await expect(page.locator('.tool-card')).toContainText('Completed · 3 decision standards');
});
