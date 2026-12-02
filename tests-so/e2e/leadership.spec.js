'use strict';
// Leadership Standards Builder on Day 3: questions → philosophy → values → standards → results → Complete Day 3.
const { test, expect } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default;
const postgres = require('postgres');

const base = () => process.env.SO_E2E_BASE;
let sql;
test.beforeAll(() => { sql = postgres(process.env.SO_DATABASE_URL, { max: 1, onnotice: () => {} }); });
test.afterAll(async () => { await sql.end({ timeout: 1 }); });
const axe = async page => (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`);
const PRACTICE = [['Most decisions require my approval.', 'People make decisions within their assigned responsibilities.'], ['Correct the mistake myself.', 'Ask the person to propose a solution.'],
  ['I remain closely involved throughout the process.', 'I transfer responsibility and decision-making authority within agreed boundaries.'], ['Through conversations as things come up.', 'Through written instructions and documentation.'],
  ['I take over the responsibility.', 'I examine whether expectations and resources were clear.'], ['I address disagreements directly and immediately.', 'I encourage people to challenge ideas respectfully.'],
  ['Increase my involvement in daily operations.', 'Consult the people closest to the problem.']];

test('member builds their Leadership & Culture Standards and completes Day 3', async ({ page }, info) => {
  await sql`update so_cohorts set start_date = (now() at time zone timezone)::date - 2, unlock_time = '00:00', intro_opens_at = now() - interval '30 days' where is_default`;
  await sql`update so_days set status = 'published', is_sample = false, preview_published = true, published_at = now() where day_number in (1, 2, 3)`;
  await sql`update so_days set tool_id = 'leadership-standards', action_title = 'Today’s action', action_body = 'Share one leadership commitment with your team.' where day_number = 3`;
  const email = `lead-${info.project.name}@example.com`;
  await page.goto(`${base()}/smoothoperators/login`);
  await page.getByLabel('Email address').fill(email);
  await page.getByRole('button', { name: 'Send my code' }).click();
  await page.getByLabel('Sign-in code').fill('123456');
  await page.getByRole('button', { name: 'Sign in' }).click();
  // Wait until sign-in finishes (the sign-in page has its own level-1 heading).
  await page.waitForURL(u => !/\/login/.test(u.pathname));
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const u = (await sql`select id from auth.users where email = ${email}`)[0];
  const c = (await sql`select id from so_cohorts where is_default`)[0];
  await sql`insert into so_profiles (user_id, email) values (${u.id}, ${email}) on conflict do nothing`;
  await sql`insert into so_enrollments (user_id, cohort_id, source, review_state) values (${u.id}, ${c.id}, 'manual', 'approved') on conflict do nothing`;

  await page.goto(`${base()}/smoothoperators/app`);
  await page.locator('.tool-card').getByRole('link', { name: /Get started/ }).click();
  await expect(page.getByRole('heading', { name: 'Decision-Making' })).toBeVisible();
  expect(await axe(page)).toEqual([]);
  for (const [cur, ideal] of PRACTICE) {
    const g = page.locator('fieldset.lsb-group');
    await g.nth(0).getByLabel(cur, { exact: true }).check();
    await g.nth(1).getByLabel(ideal, { exact: true }).check();
    await page.getByRole('button', { name: 'Continue' }).click();
  }
  for (const l of ['Clear direction', 'Fairness']) await page.getByLabel(l, { exact: true }).check();
  await page.getByRole('button', { name: 'Continue' }).click();
  for (const l of ['Ownership of responsibilities', 'Quality work']) await page.getByLabel(l, { exact: true }).check();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('People can…').fill('serve clients well');
  await page.getByLabel('…without needing me to').fill('approve every decision');
  await page.getByRole('button', { name: 'See my leadership philosophy' }).click();
  await expect(page.getByLabel('Leadership philosophy')).toHaveValue(/people can serve clients well without needing me to approve every decision/);
  await page.getByRole('button', { name: 'Approve my philosophy' }).click();
  await page.getByRole('button', { name: 'Continue to Core Values' }).click();
  for (const v of ['Accountability', 'Trust', 'Respect']) await page.getByRole('button', { name: v, exact: true }).click();
  for (const box of await page.getByLabel('This definition fits').all()) await box.check();
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Continue to Behavioral Standards' }).click();
  for (const box of await page.getByLabel('These standards fit').all()) await box.check();
  await page.getByRole('button', { name: 'See my results' }).click();
  await expect(page.getByRole('heading', { name: 'Your Leadership Analysis' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Work may still route back to you' })).toBeVisible();
  await expect(page.locator('.lsb-nextmove')).toContainText('Today’s Small Doable Action');
  await expect(page.locator('.lsb-nextmove')).toContainText('Share one leadership commitment with your team.');
  await expect(page.getByText(/Your Next Move/i)).toHaveCount(0);
  await expect(page.locator('[data-doc]')).toContainText('Decision-Making Principles');
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Save My Leadership & Culture Standards' }).click();
  await expect(page.getByText('Your Leadership & Culture Standards are saved.')).toBeVisible();
  await page.screenshot({ path: `test-results/leadership-${info.project.name}.png`, fullPage: true });
  await page.getByRole('button', { name: 'Complete Day 3' }).click();
  await expect(page.getByText('Day 3 complete.')).toBeVisible();
  expect((await sql`select completed_at from so_day_progress where user_id = ${u.id}`)[0].completed_at).toBeTruthy();
  const row = (await sql`select status, results from so_tool_assignments where user_id = ${u.id} and tool_id = 'leadership-standards'`)[0];
  expect(row.status).toBe('completed');
  await page.goto(`${base()}/smoothoperators/app/day/3`);
  await expect(page.locator('.tool-card')).toContainText('Completed · 3 core values');
});
