'use strict';
// Day 14: Business Systems Plan (story → plan → roadmap → stress test → commitment → closing → Complete Day 14),
// then Library → My Tools lists it, and the accessibility scan passes on each step.
const { test, expect } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default;
const postgres = require('postgres');

const base = () => process.env.SO_E2E_BASE;
let sql;
test.beforeAll(() => { sql = postgres(process.env.SO_DATABASE_URL, { max: 1, onnotice: () => {} }); });
test.afterAll(async () => { await sql.end({ timeout: 1 }); });
const axe = async page => (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`);
const TEST_DOMAIN = ['example', 'test'].join('.');

test('member reviews the Business Systems Plan, builds a roadmap, commits and completes Day 14', async ({ page }, info) => {
  await sql`update so_cohorts set start_date = (now() at time zone timezone)::date - 13, unlock_time = '00:00', intro_opens_at = now() - interval '30 days' where is_default`;
  await sql`update so_days set status = 'published', is_sample = false, preview_published = true, published_at = now() where day_number between 1 and 14`;
  await sql`update so_days set tool_id = 'business-systems-plan' where day_number = 14`;
  await sql`update so_days set tool_id = 'tech-model-canvas' where day_number = 9`;
  const address = ['plan', info.project.name].join('-') + '@' + TEST_DOMAIN;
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

  await page.goto(`${base()}/smoothoperators/app/day/14`);
  await expect(page.locator('.tool-card')).toContainText('Business Systems Plan');
  await page.locator('.tool-card').getByRole('link', { name: /Get started/ }).click();

  // The opening story: nothing was saved in Week Two, so no day is described as done.
  await expect(page.locator('.otk-story')).toBeVisible();
  await page.locator('[data-st-toggle]').click();
  expect(await axe(page)).toEqual([]);
  await page.locator('[data-st-page]').click();
  await expect(page.locator('.otk-story-page')).toContainText('You are not the system. You are the architect of the system.');
  await expect(page.locator('.otk-story-page')).not.toContainText('Day 9: You mapped');
  await page.locator('[data-st-cta]').click();

  // The plan: six parts, Not yet established, a link back to Day 9.
  await expect(page.locator('.opb-sec')).toHaveCount(6);
  await expect(page.locator('.opb-pill-not_established')).toHaveCount(6);
  await expect(page.locator('.opb-sec', { hasText: 'Technology' }).getByRole('link', { name: /Open Day 9/ })).toHaveAttribute('href', /\/app\/day\/9\/tool\?return=14/);
  expect(await axe(page)).toEqual([]);

  // Roadmap: add an action and place it with the keyboard.
  await page.locator('.opb-steps [data-step="roadmap"]').click();
  await page.locator('[data-new]').fill('Finish my technology map');
  await page.locator('[data-new]').press('Enter');
  await page.locator('.otk-sb-tray [data-pick]').first().focus();
  await page.keyboard.press('1');
  await expect(page.locator('.otk-zone-next_7 [data-pick]')).toContainText('Finish my technology map');
  expect(await axe(page)).toEqual([]);

  // Stress test (optional).
  await page.locator('.opb-steps [data-step="stress"]').click();
  await expect(page.locator('.opb-sc')).toHaveCount(5);
  await page.locator('.opb-sc').first().getByLabel('We could manage with some difficulty.').check();
  expect(await axe(page)).toEqual([]);

  // Commit and save.
  await page.locator('.opb-steps [data-step="commit"]').click();
  await page.locator('[data-commit]').first().check();
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Save my Business Systems Plan' }).click();
  await expect(page.locator('.opb-closing')).toContainText('You’ve built the infrastructure. Now it’s time to measure what matters.');
  await expect(page.locator('.opb-closing')).toContainText('Finish my technology map');
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Complete Day 14' }).click();
  await expect(page.locator('.opb-closing')).toContainText('Day 14 complete.');

  // Library → My Tools.
  await page.goto(`${base()}/smoothoperators/app/library`);
  await expect(page.locator('.tool-card', { hasText: 'Business Systems Plan' })).toContainText('commitment set');
});
