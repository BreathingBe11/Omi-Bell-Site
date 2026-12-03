'use strict';
// Day 7 Week One milestone: opening → story → blueprint → presentation prompt → closing → Complete Day 7.
const { test, expect } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default;
const postgres = require('postgres');

const base = () => process.env.SO_E2E_BASE;
let sql;
test.beforeAll(() => { sql = postgres(process.env.SO_DATABASE_URL, { max: 1, onnotice: () => {} }); });
test.afterAll(async () => { await sql.end({ timeout: 1 }); });
const axe = async page => (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`);

test('member watches the Week in Review, reviews the Blueprint, writes the closing reflection and completes Day 7', async ({ page }, info) => {
  await sql`update so_cohorts set start_date = (now() at time zone timezone)::date - 6, unlock_time = '00:00', intro_opens_at = now() - interval '30 days' where is_default`;
  await sql`update so_days set status = 'published', is_sample = false, preview_published = true, published_at = now() where day_number between 1 and 7`;
  await sql`update so_days set tool_id = 'role-architect' where day_number = 4`;
  await sql`update so_days set tool_id = 'architecture-blueprint' where day_number = 7`;
  const email = `ms-${info.project.name}@example.com`;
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
  await sql`insert into so_tool_assignments (user_id, cohort_id, day_id, tool_id, tool_version, context, answers, status, submitted_at)
            values (${u.id}, ${c.id}, ${d4.id}, 'role-architect', 1, 'reset', ${sql.json({ roles: [{ id: 'r_cx0001', title: 'Client Experience Manager', function_ids: ['customer_experience'], arrangement: 'employee', status: 'current',
              purpose: 'Exists to make sure clients feel supported.', outcomes: [{ id: 'o_cx0001', text: 'Customers receive timely support.' }], responsibilities: [{ id: 'p_cx0001', text: 'Answer messages.', outcome_ids: ['o_cx0001'] }],
              standards: [{ id: 's_cx0001', text: 'Messages answered within one business day.', outcome_id: 'o_cx0001' }], relations: [], completed_at: '2027-01-07T10:00:00.000Z' }] })}, 'completed', now())
            on conflict do nothing`;

  await page.goto(`${base()}/smoothoperators/app/day/7`);
  await expect(page.locator('.tool-card')).toContainText('Week One milestone');
  await page.locator('.tool-card').getByRole('link', { name: /See what you’ve built/ }).click();
  await expect(page.getByRole('heading', { name: 'Look what you’ve built.' })).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Play My Week in Review' }).click();
  await expect(page.getByRole('heading', { name: 'You showed up.' })).toBeVisible();
  // These tests run with reduced motion, so the story waits for the member instead of autoplaying.
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toHaveAttribute('aria-pressed', 'false');
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: /Scene 5:/ }).click();
  await expect(page.locator('.abp-scene')).toContainText('Client Experience Manager');
  await page.getByRole('button', { name: 'Skip to my Blueprint' }).click();
  await expect(page.getByText('Does this reflect the business you’re building?')).toBeVisible();
  expect(await axe(page)).toEqual([]);
  // Edit links open the source tool with a way back.
  const roleLink = page.getByRole('link', { name: 'Update Roles and Ownership' });
  await expect(roleLink).toHaveAttribute('href', /\/app\/day\/4\/tool\?return=7$/);
  await page.getByRole('button', { name: 'Create a Presentation' }).click();
  await expect(page.getByLabel('Your prompt')).toHaveValue(/Client Experience Manager/);
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Close' }).click();
  await roleLink.click();
  await expect(page.getByRole('link', { name: 'Back to my Blueprint' })).toBeVisible();
  await page.getByRole('link', { name: 'Back to my Blueprint' }).click();
  await expect(page.getByText('Does this reflect the business you’re building?')).toBeVisible();
  await page.getByRole('button', { name: 'Finish my week' }).click();
  await page.getByLabel(/what would change about your daily experience/).fill('I would stop being the bottleneck.');
  await page.getByLabel(/Identify one organizational change/).fill('Share the refund limit with the team.');
  await page.getByRole('button', { name: 'Save my reflection' }).click();
  await expect(page.getByText('Next week, we’ll build the systems that make that design repeatable.')).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await page.screenshot({ path: `test-results/milestone-${info.project.name}.png`, fullPage: true });
  await page.getByRole('button', { name: 'Complete Day 7' }).click();
  await expect(page.getByText('Day 7 complete.')).toBeVisible();
  const note = (await sql`select title from so_journal_notes where user_id = ${u.id}`)[0];
  expect(note.title).toBe('Day 7 · Week One reflection');
  await page.goto(`${base()}/smoothoperators/app/day/7`);
  await expect(page.locator('.tool-card')).toContainText('Open my Blueprint');
});
