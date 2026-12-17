'use strict';
// Operations Audit inside the member platform: Today card → Tool Player,
// resume from the calendar, save failure + retry, results, Library, admin view.
const { test, expect } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default;
const postgres = require('postgres');

const base = () => process.env.SO_E2E_BASE;
let sql;
test.beforeAll(() => { sql = postgres(process.env.SO_DATABASE_URL, { max: 1, onnotice: () => {} }); });
test.afterAll(async () => { await sql.end({ timeout: 1 }); });

async function axe(page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  return r.violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`);
}
async function signInEnrolled(page, email) {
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
  return u.id;
}
const checklist = page => page.locator('#tool-root');
async function answer(page, item, label) {
  await page.locator(`fieldset[data-item="${item}"]`).getByLabel(label, { exact: label !== 'Not applicable yet' }).check();
}

test('member completes the Operations Audit from Today, resumes from the calendar, and sees it in the Library', async ({ page }, info) => {
  await sql`update so_cohorts set start_date = (now() at time zone timezone)::date - 1, unlock_time = '00:00', intro_opens_at = now() - interval '30 days' where is_default`;
  await sql`update so_days set status = 'published', is_sample = false, preview_published = true, published_at = now() where day_number in (1, 2)`;
  await sql`update so_days set tool_id = 'operations-audit' where day_number in (1, 2)`;
  const email = `audit-${info.project.name}@example.com`;
  const userId = await signInEnrolled(page, email);

  // Today (Day 2): the tool card in the Business Action Toolkit.
  await page.goto(`${base()}/smoothoperators/app`);
  const card = page.locator('.tool-card');
  await expect(card.getByRole('heading', { name: 'Operations Audit' })).toBeVisible();
  await expect(card.getByText('Not started')).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await card.getByRole('link', { name: /Get started/ }).click();
  await expect(page).toHaveURL(/\/app\/day\/2\/tool$/);
  await expect(page.getByRole('heading', { name: 'Operations Audit', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Operations Checklist' })).toBeVisible();
  expect(await axe(page)).toEqual([]);

  await answer(page, 'mission', 'Yes');
  await answer(page, 'vision', 'Partly');
  await expect(checklist(page).getByText('All answers saved.')).toBeVisible();

  // A failed save shows a retry; nothing is lost.
  await page.route('**/api/so/day/2/tool', r => r.request().method() === 'PUT' ? r.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"unavailable","message":"Service unavailable."}' }) : r.continue());
  await answer(page, 'core_values', 'No');
  await expect(checklist(page).getByText('Your last answer didn’t save.')).toBeVisible();
  await page.unroute('**/api/so/day/2/tool');
  await checklist(page).getByRole('button', { name: 'Retry now' }).click();
  await expect(checklist(page).getByText('All answers saved.')).toBeVisible();

  // Second entry point: calendar square → Day 2 → Continue, same saved answers.
  await page.goto(`${base()}/smoothoperators/app/calendar`);
  const sq = page.locator('a.day-card').filter({ hasText: 'Day 2' });
  await expect(sq.getByText('Tool · Operations Audit')).toBeVisible();
  await sq.click();
  await page.locator('.tool-card').getByRole('link', { name: /Continue/ }).click();
  await expect(page.locator('fieldset[data-item="core_values"] input:checked')).toHaveValue('no');
  await expect(page.locator('fieldset[data-item="vision"] input:checked')).toHaveValue('partly');

  // Missing answers are named and focused.
  await page.getByRole('button', { name: 'Continue to Clarity Check' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'still need an answer' })).toContainText('Current priority');
  await expect(page.locator('fieldset[data-item="current_priority"] input').first()).toBeFocused();

  for (const id of ['current_priority', 'role_map', 'current_role_descriptions', 'review_cadence', 'defined_metrics', 'reviewed_scorecard']) await answer(page, id, 'Yes');
  await answer(page, 'planned_role_descriptions', 'Not applicable yet');
  await answer(page, 'onboarding', 'Partly');
  await answer(page, 'written_sops', 'No');
  await expect(page.getByText('Skipped: you don’t have written SOPs yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Continue to Clarity Check' }).click();
  await expect(page.getByRole('heading', { name: 'Clarity Check' })).toBeVisible();
  for (let i = 0; i < 6; i++) await page.locator('fieldset.ota-cq').nth(i).locator('label.ota-card').nth(i < 2 ? 0 : 1).click();
  expect(await axe(page)).toEqual([]);

  // First submit attempt drops; the retry is safe.
  let dropped = false;
  await page.route('**/api/so/day/2/tool/submit', r => { if (!dropped) { dropped = true; return r.abort('connectionreset'); } return r.continue(); });
  await page.getByRole('button', { name: 'See My Results' }).click();
  await expect(page.getByText('Your answers are still here.')).toBeVisible();
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('heading', { name: 'Building Operator', level: 2 })).toBeVisible(); // 1+1+2+2+2+2 = 10
  // What Your Answers Reveal: one lead insight and up to two supporting, built from the answers.
  const reveal = page.locator('.ota-insights');
  await expect(reveal.getByRole('heading', { name: 'What Your Answers Reveal' })).toBeVisible();
  await expect(reveal).toContainText('You scored 10 of 18 on the Clarity Check.');
  const lead = reveal.locator('.ota-insight-lead');
  await expect(lead.getByRole('heading', { name: 'Work can move. Decisions still come back to you.' })).toBeVisible();
  await expect(lead).toContainText('What we saw: You answered Yes for Role map and Current role descriptions. For ownership, you chose: “We usually know who does the work, but approvals or decisions still get fuzzy.”');
  await expect(lead).toContainText('Start here: Pick one recurring decision.');
  await expect(lead).toContainText('In the Reset, this connects to Day');
  await expect(reveal.locator('.ota-insight-supporting')).toHaveCount(2);
  await expect(reveal.locator('.ota-insight-supporting').first().getByRole('heading', { name: 'Each handoff may need a fresh explanation.' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'What You’ll Build in the Reset' })).toHaveCount(0);
  // Solutions map: the day sits quietly beside each focus choice; the Reset list has no day labels.
  await expect(page.locator('.ota-focus').getByText('No need to feel overwhelmed. You’re exactly where you need to be.')).toBeVisible();
  await expect(page.locator('.ota-focus label', { hasText: 'Core values' }).locator('.ota-sol-day')).toHaveText('Day 3');
  await expect(page.locator('.ota-focus label', { hasText: 'Onboarding' }).locator('.ota-sol-day')).toHaveText('Solutions Seat');
  await expect(page.locator('.ota-focus label', { hasText: 'Ownership' }).locator('.ota-sol-day')).toHaveText('Day 4');
  await expect(page.locator('.ota-recs .ota-sol-day')).toHaveCount(0);
  await expect(page.getByText('A Smooth Operator knows what matters, how the work gets done, and who owns the next move.')).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await page.screenshot({ path: `test-results/audit-results-${info.project.name}.png`, fullPage: true });
  // What's next: no focus yet, then the chosen focus, and the way back to the day.
  const nextBox = page.locator('.ota-next');
  await expect(nextBox.getByRole('heading', { name: 'What’s next' })).toBeVisible();
  await expect(nextBox).toContainText('Not sure where to begin?');
  await page.getByRole('radio', { name: /Core values/ }).check();
  await expect(page.getByText('Focus saved. See What’s next below.')).toBeVisible();
  await expect(nextBox).toContainText('Your starting point: Core values (Week 1 · Business Architecture Blueprint). Solution on Day 3, more on Days 6–7.');
  await expect(nextBox.getByRole('link', { name: 'Back to Day 2' })).toHaveAttribute('href', '/smoothoperators/app/day/2');
  const row = (await sql`select status, submitted_at, focus_gap, results from so_tool_assignments where user_id = ${userId}`)[0];
  expect(row.status).toBe('completed');
  expect(row.focus_gap.item).toBe('core_values');
  expect(row.results.profile.name).toBe('Building Operator');

  // Print uses the same definition.
  await page.evaluate(() => { window.print = () => { window.__printed = document.querySelector('.ota-print-root').textContent; }; });
  await page.getByRole('button', { name: 'Print Operations Audit' }).click();
  expect(await page.evaluate(() => window.__printed)).toContain('Point key');

  // Library: My Tools, and Day 1's audit is its own assignment.
  await page.goto(`${base()}/smoothoperators/app/library`);
  const tools = page.locator('.my-tools .tool-card');
  await expect(tools).toHaveCount(2);
  await expect(tools.nth(1)).toContainText('Completed · Building Operator');
  await tools.nth(0).getByRole('link', { name: /Get started/ }).click();
  await expect(page.getByRole('heading', { name: 'Operations Checklist' })).toBeVisible();
  await expect(page.locator('#tool-root input:checked')).toHaveCount(0);
});

test('admin reads a member’s audit on their member card', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'admin checks run once');
  const email = 'audit-desktop@example.com';
  const u = (await sql`select id from auth.users where email = ${email}`)[0];
  test.skip(!u, 'needs the member from the previous test');
  await sql`update so_profiles set display_name = 'Audit Tester' where user_id = ${u.id}`;
  await page.addInitScript(t => sessionStorage.setItem('ob_admin_token', t), process.env.SO_E2E_ADMIN_TOKEN);
  await page.goto(`${base()}/smoothoperators/admin#members/all`);
  await page.locator('.member-table tr').filter({ hasText: 'Audit Tester' }).getByRole('button', { name: 'Audit Tester' }).click();
  const dlg = page.getByRole('dialog');
  await expect(dlg.getByText('Day 2 · Operations Audit · Completed')).toBeVisible();
  await expect(dlg.getByText('Part 1 · Operations Checklist:')).toBeVisible();
  await expect(dlg.getByText('Building Operator')).toBeVisible();
  await expect(dlg.getByText('Skipped (no written SOPs)')).toBeVisible();
  await expect(dlg.getByText(/Focus gap:.*Core values/)).toBeVisible();
  await page.screenshot({ path: 'test-results/audit-admin-view.png', fullPage: true });
});

test('member view: admin can take the whole audit, nothing is saved', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'admin checks run once');
  await page.addInitScript(t => sessionStorage.setItem('ob_admin_token', t), process.env.SO_E2E_ADMIN_TOKEN);
  await page.goto(`${base()}/smoothoperators/admin#overview`);
  await page.getByRole('link', { name: 'View member site' }).click();
  await expect(page.getByRole('region', { name: 'Member view' })).toBeVisible();
  await page.goto(`${base()}/smoothoperators/app/day/2/tool`);
  await expect(page.getByRole('heading', { name: 'Operations Checklist' })).toBeVisible();
  await answer(page, 'mission', 'No');
  await expect(page.locator('#tool-root').getByText('Preview: answers aren’t saved.')).toBeVisible();
  for (const id of ['vision', 'core_values', 'current_priority', 'role_map', 'current_role_descriptions', 'planned_role_descriptions', 'onboarding', 'review_cadence', 'written_sops', 'sop_access', 'defined_metrics', 'reviewed_scorecard']) await answer(page, id, 'Yes');
  await page.getByRole('button', { name: 'Continue to Clarity Check' }).click();
  await expect(page.getByRole('heading', { name: 'Clarity Check' })).toBeVisible();
  for (let i = 0; i < 6; i++) await page.locator('fieldset.ota-cq').nth(i).locator('label.ota-card').nth(2).click();
  await page.getByRole('button', { name: 'See My Results' }).click();
  await expect(page.getByRole('heading', { name: 'Smooth Operator', level: 2 })).toBeVisible();
  // A lone gap gets its own insight and one test.
  await expect(page.locator('.ota-insight-lead').getByRole('heading', { name: 'Your direction may be clearer to you than to anyone else.' })).toBeVisible();
  await expect(page.locator('.ota-insight-lead')).toContainText('What we saw: You answered No for Mission.');
  await page.getByRole('radio', { name: /Mission/ }).check();
  await expect(page.getByText('Preview: your focus isn’t saved.')).toBeVisible();
  // Reflections in member view: no errors, nothing saved.
  await page.goto(`${base()}/smoothoperators/app/day/2`);
  await page.getByLabel(/Your reflection/).fill('Testing the reflection box.');
  await page.getByRole('button', { name: 'Save to My Journal' }).click();
  await expect(page.locator('.save-state')).toHaveText('Member view: reflections aren’t saved.');
  expect((await sql`select count(*)::int as n from so_journal_entries where user_id = '00000000-0000-4000-8000-000000000000'`)[0].n).toBe(0);
  const n = (await sql`select count(*)::int as n from so_tool_assignments where user_id = '00000000-0000-4000-8000-000000000000'`)[0].n;
  expect(n).toBe(0);
  await page.screenshot({ path: 'test-results/member-view-audit.png' });
});
