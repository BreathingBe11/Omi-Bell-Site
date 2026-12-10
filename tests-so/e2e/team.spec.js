'use strict';
// Day 12: Team Operating System Builder (intro → six steps → document → Save to Business Profile → completion → Complete Day 12),
// then Library → My Tools opens the saved document.
const { test, expect } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default;
const postgres = require('postgres');

const base = () => process.env.SO_E2E_BASE;
let sql;
test.beforeAll(() => { sql = postgres(process.env.SO_DATABASE_URL, { max: 1, onnotice: () => {} }); });
test.afterAll(async () => { await sql.end({ timeout: 1 }); });
const axe = async page => (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`);
const TEST_DOMAIN = ['example', 'test'].join('.');

test('member designs how their team operates and completes Day 12', async ({ page }, info) => {
  await sql`update so_cohorts set start_date = (now() at time zone timezone)::date - 11, unlock_time = '00:00', intro_opens_at = now() - interval '30 days' where is_default`;
  await sql`update so_days set status = 'published', is_sample = false, preview_published = true, published_at = now() where day_number between 1 and 12`;
  await sql`update so_days set tool_id = 'team-operating-system' where day_number = 12`;
  const address = ['team', info.project.name].join('-') + '@' + TEST_DOMAIN;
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

  await page.goto(`${base()}/smoothoperators/app/day/12`);
  await page.locator('.tool-card').getByRole('link', { name: /Get started/ }).click();
  await expect(page.getByRole('heading', { name: 'Design the control center for how your team operates.' })).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Start with your team' }).click();

  // Step 1 · Team (no earlier days: an owner card and the solo note).
  await expect(page.getByRole('heading', { name: 'Team Structure' })).toBeVisible();
  await expect(page.locator('.tos-member')).toHaveCount(1);
  await page.getByRole('button', { name: 'Add a planned role' }).click();
  await page.keyboard.type('Jordan');
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: /^Next: Communication Protocols/ }).click();

  // Step 2 · Communication: pre-filled rows; one boundary.
  await expect(page.getByRole('heading', { name: 'Communication Protocols', level: 2 })).toBeVisible();
  await expect(page.locator('.tos-proto')).toHaveCount(9);
  await page.locator('[data-target="bd|hours|text"]').first().click();
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: /^Next: Management Rhythm/ }).click();

  // Step 3 · Rhythm: add from the library, move without a pointer, run the check.
  await page.locator('.tos-lib > summary').click();
  await page.locator('[data-act="lib-add"][data-lib="weekly_priorities"]').click();
  await expect(page.locator('[data-col="weekly"] .tos-act')).toHaveCount(1);
  const id = await page.locator('.tos-act').first().getAttribute('data-act-id');
  await page.locator(`[data-move="${id}"]`).selectOption('monthly');
  await expect(page.locator('[data-col="monthly"] .tos-act')).toHaveCount(1);
  await page.getByRole('button', { name: 'Run the Meeting Efficiency Check' }).click();
  await expect(page.locator('.tos-check .tos-row').first()).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: /^Next: Accountability Framework/ }).click();

  // Step 4 · Accountability: answer through the loop, generate and approve.
  for (const s of ['expectations', 'ownership', 'monitor', 'gaps', 'close']) {
    await page.locator(`.tos-loop [data-act="stage"][data-id="${s}"]`).click();
    const qs = page.locator('.tos-stage .tos-q');
    for (let i = 0; i < await qs.count(); i++) await qs.nth(i).locator('.tos-pick').first().click();
  }
  await page.getByRole('button', { name: 'Generate my accountability protocol' }).click();
  await page.getByRole('button', { name: 'Approve this protocol' }).click();
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: /^Next: Escalation Matrix/ }).click();

  // Step 5 · Escalation.
  await page.locator('[data-b="lv|l1|issues"]').fill('Rescheduling a client within the same week');
  await page.locator('.tos-level[data-lv="l4"] > summary').click();
  await page.locator('[data-b="lv|l4|issues"]').fill('A data breach, an injury or a legal threat');
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: /^Next: AI Management System Review/ }).click();

  // Step 6 · Review (built-in, no key in tests).
  await page.getByRole('button', { name: 'Run my review' }).click();
  await expect(page.getByRole('heading', { name: 'Your Next Move' })).toBeVisible();
  await page.locator('.tos-rv-next [data-act="rec-accept"]').click();
  await page.getByRole('button', { name: 'Make this my Implementation Commitment' }).click();

  // Document → Save to Business Profile → completion → Complete Day 12.
  await expect(page.getByRole('heading', { name: 'Team Operating System', level: 2 }).first()).toBeVisible();
  await page.locator('[data-b="cm||owner"]').selectOption({ index: 1 });
  await page.locator('[data-b="cm||date"]').fill('2027-01-22');
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Save to Business Profile' }).click();
  await page.getByRole('button', { name: 'Yes, save to my Business Profile' }).click();
  await expect(page.getByRole('heading', { name: 'You’ve designed how your team operates.' })).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Complete Day 12' }).click();
  await expect(page.getByText('Day 12 complete.')).toBeVisible();
  const row = (await sql`select status, answers from so_tool_assignments where user_id = ${u.id} and tool_id = 'team-operating-system'`)[0];
  expect(row.status).toBe('completed');
  expect(row.answers.versions.length).toBe(1);

  // Library → My Tools opens it in the Toolkit, on the document.
  await page.goto(`${base()}/smoothoperators/app/day/12/tool?entry=toolkit`);
  await expect(page.locator('.tos-docview')).toBeVisible();
  await expect(page.locator('.tos-versions li')).toHaveCount(1);
});
