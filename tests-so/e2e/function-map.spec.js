'use strict';
// Business Function Map on Day 2: Today card → five steps → saved, Day 2 complete, admin view.
const { test, expect } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default;
const postgres = require('postgres');

const base = () => process.env.SO_E2E_BASE;
let sql;
test.beforeAll(() => { sql = postgres(process.env.SO_DATABASE_URL, { max: 1, onnotice: () => {} }); });
test.afterAll(async () => { await sql.end({ timeout: 1 }); });
const axe = async page => (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`);

test('member maps today, designs next, compares, commits; Day 2 completes; admin can read it', async ({ page }, info) => {
  await sql`update so_cohorts set start_date = (now() at time zone timezone)::date - 1, unlock_time = '00:00', intro_opens_at = now() - interval '30 days' where is_default`;
  await sql`update so_days set status = 'published', is_sample = false, preview_published = true, published_at = now() where day_number in (1, 2)`;
  await sql`update so_days set tool_id = 'business-function-map' where day_number = 2`;
  const email = `map-${info.project.name}@example.com`;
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
  await sql`insert into so_profiles (user_id, email, display_name) values (${u.id}, ${email}, ${`Map Tester ${info.project.name}`}) on conflict (user_id) do update set display_name = excluded.display_name`;
  await sql`insert into so_enrollments (user_id, cohort_id, source, review_state) values (${u.id}, ${c.id}, 'manual', 'approved') on conflict do nothing`;

  await page.goto(`${base()}/smoothoperators/app`);
  const card = page.locator('.tool-card');
  await expect(card.getByRole('heading', { name: 'Business Function Map' })).toBeVisible();
  await card.getByRole('link', { name: /Get started/ }).click();
  await expect(page.getByRole('heading', { name: 'Define your next stage' })).toBeVisible();
  await expect(page.getByText('Design your business around where you’re going, not just where you are.')).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await page.getByLabel('Reducing dependence on me').check();
  await page.getByLabel('Growing revenue and capacity').check();
  await page.getByRole('button', { name: 'Continue to Map Today' }).click();
  await expect(page.getByRole('heading', { name: 'Map today' })).toBeVisible();
  for (const sel of await page.locator('select[data-side="current"][data-field="owner"]').all()) await sel.selectOption('me');
  await page.locator('[data-fn="administration"] select[data-field="owner"]').selectOption('team_full_time');
  await page.locator('[data-fn="administration"] input[data-field="person"]').fill('Jo');
  await page.locator('[data-fn="finance"] select[data-field="owner"]').selectOption('unassigned');
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Design My Next Stage' }).click();
  await expect(page.getByRole('heading', { name: 'Design what’s next' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Getting ready for your next stage' })).toBeVisible();
  await expect(page.locator('.bfm-ready')).toContainText('Growing while relying less on you');
  await expect(page.locator('.bfm-ready').getByRole('link', { name: /Source: Michael E. Gerber/ }).first()).toHaveAttribute('href', /inc\.com/);
  await page.locator('[data-fn="delivery"] select[data-side="next"]').selectOption('team_full_time');
  await page.locator('[data-fn="delivery"] summary', { hasText: 'Choose what’s needed' }).click();
  await page.locator('[data-fn="delivery"]').getByLabel('Delegate ownership').check();
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Create My Business Function Map' }).click();
  await expect(page.getByRole('heading', { name: 'Your Business Function Map' })).toBeVisible();
  // The map builds today's owners, then delivery moves to the team member's card.
  await expect(page.locator('[data-pill="delivery"].is-moved')).toBeVisible({ timeout: 10000 });
  await expect(page.locator('[data-mind-text]')).toContainText('Full-time team member: Client or Product Delivery');
  await expect(page.getByRole('heading', { name: 'SWOT: Your Team Structure' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'What Your Structure Reveals' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Your Recommended Focus' })).toBeVisible();
  await expect(page.getByText('Finance has no identified owner today.')).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Pick My Next Move' }).click();
  await page.getByLabel('Which business function will you address first?').selectOption('delivery');
  await page.getByLabel('My next move is to…').fill('Write the delivery checklist with Jo');
  await page.getByLabel('So that…').fill('Jo can own client delivery');
  await page.getByRole('button', { name: 'Save My Business Function Map' }).click();
  await expect(page.getByText('Your Business Function Map is saved.')).toBeVisible();
  // Day 2 isn't complete until they click Complete Day 2.
  expect((await sql`select completed_at from so_day_progress where user_id = ${u.id}`)[0]?.completed_at || null).toBeNull();
  await page.getByRole('button', { name: 'Complete Day 2' }).click();
  await expect(page.getByText('Day 2 complete.')).toBeVisible();
  await page.screenshot({ path: `test-results/function-map-${info.project.name}.png`, fullPage: true });
  const row = (await sql`select status, results from so_tool_assignments where user_id = ${u.id} and tool_id = 'business-function-map'`)[0];
  expect(row.status).toBe('completed');
  expect(row.results.commitment).toBe('My next move is to write the delivery checklist with Jo so that Jo can own client delivery.');
  // Day 2 is complete; the card offers to reopen and update the map.
  await page.goto(`${base()}/smoothoperators/app/day/2`);
  await expect(page.locator('.tool-card')).toContainText('Completed · Next move: Client or Product Delivery');
  await expect(page.locator('.tool-card').getByRole('link', { name: /Open and update/ })).toBeVisible();
  expect((await sql`select completed_at from so_day_progress where user_id = ${u.id}`)[0].completed_at).toBeTruthy();

  if (info.project.name !== 'desktop') return;
  await page.addInitScript(t => sessionStorage.setItem('ob_admin_token', t), process.env.SO_E2E_ADMIN_TOKEN);
  await page.goto(`${base()}/smoothoperators/admin#members/all`);
  await page.locator('.member-table tr').filter({ hasText: 'Map Tester desktop' }).getByRole('button', { name: 'Map Tester desktop' }).click();
  const dlg = page.getByRole('dialog');
  await expect(dlg.getByText('Day 2 · Business Function Map · Completed')).toBeVisible();
  await expect(dlg.getByText(/Next move: My next move is to write the delivery checklist/)).toBeVisible();
});
