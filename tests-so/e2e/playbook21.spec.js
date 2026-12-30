'use strict';
// Day 20's deliverables panel, then Day 21: the 21-day story, the full Business Operating Playbook, the final
// commitment and the closing; "My Playbook" appears in the menu. Accessibility scan on each view.
const { test, expect } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default;
const postgres = require('postgres');

const base = () => process.env.SO_E2E_BASE;
let sql;
test.beforeAll(() => { sql = postgres(process.env.SO_DATABASE_URL, { max: 1, onnotice: () => {} }); });
test.afterAll(async () => { await sql.end({ timeout: 1 }); });
const axe = async page => (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`);
const TEST_DOMAIN = ['example', 'test'].join('.');

test('Day 20 lists deliverables; Day 21 reveals the playbook and saves the final commitment', async ({ page }, info) => {
  await sql`update so_cohorts set start_date = (now() at time zone timezone)::date - 20, unlock_time = '00:00', intro_opens_at = now() - interval '30 days' where is_default`;
  await sql`update so_days set status = 'published', is_sample = false, preview_published = true, published_at = now() where day_number between 1 and 21`;
  await sql`update so_days set tool_id = null where day_number = 20`;
  await sql`update so_days set tool_id = 'business-systems-plan' where day_number = 14`;
  await sql`update so_days set tool_id = 'operating-playbook' where day_number = 21`;
  const address = ['finale', info.project.name].join('-') + '@' + TEST_DOMAIN;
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

  // Day 20: deliverables and open days.
  await page.goto(`${base()}/smoothoperators/app/day/20`);
  await expect(page.locator('#deliverables')).toContainText('Business Systems Plan (Week Two)');
  await expect(page.locator('#deliverables')).toContainText('Still open');
  expect(await axe(page)).toEqual([]);

  // Day 21: story → playbook.
  await page.goto(`${base()}/smoothoperators/app/day/21`);
  await page.locator('.tool-card').getByRole('link', { name: /Get started/ }).click();
  await expect(page.locator('.otk-story')).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await page.locator('[data-st-skip]').click();
  await expect(page.locator('.opb-docview')).toContainText('Part One · Standards');
  await expect(page.locator('.opb-docview')).toContainText('Not yet established');
  expect(await axe(page)).toEqual([]);
  await page.locator('[data-pb="outcome"]').fill('Hand off client onboarding');
  await page.locator('[data-pb="behavior"]').fill('Ask before I answer');
  await page.locator('[data-pb="review_date"]').fill('2027-02-21');
  await page.getByRole('button', { name: 'Save my commitment' }).click();
  await expect(page.locator('.opb-closing')).toContainText('You are a Smooth Operator.');
  expect(await axe(page)).toEqual([]);

  // My Playbook in the menu opens the playbook itself.
  await page.goto(`${base()}/smoothoperators/app`);
  const link = page.locator('a', { hasText: 'My Playbook' }).first();
  await expect(link).toHaveAttribute('href', /\/app\/day\/21\/tool\?entry=toolkit/);
  await page.goto(`${base()}/smoothoperators/app/day/21/tool?entry=toolkit`);
  await expect(page.locator('.opb-docview')).toContainText('Hand off client onboarding');
  await sql`update so_days set tool_id = null where day_number = 21`;
});
