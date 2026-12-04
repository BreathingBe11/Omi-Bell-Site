'use strict';
// omibell.com/huedtrial: a private trial. Name and title → Omi's sample and the six goals → the Business Function Map,
// saved only in the page's memory (the one API call is the public trial definition) → Omi's closing note.
const { test, expect } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default;

const base = () => process.env.SO_E2E_BASE;
const axe = async page => (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`);

test('HUED trial: welcome → goals → Business Function Map with nothing saved → closing', async ({ page }) => {
  const writes = [];
  page.on('request', r => { if (r.url().includes('/api/') && !r.url().includes('/api/so/trial/tools/business-function-map')) writes.push(`${r.method()} ${r.url()}`); });
  const errors = []; page.on('pageerror', e => errors.push(e.message));

  await page.goto(`${base()}/huedtrial`);
  await expect(page.getByRole('heading', { name: /Welcome to the HUED Smooth Operator Portal/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Who am I working with today?' })).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Enter the portal' }).click();
  await expect(page.getByRole('alert')).toHaveText('Please enter your name.');
  await page.getByLabel('Your name').fill('Jordan Rivers');
  await page.getByLabel('Your title at the company').fill('Founder');
  await page.getByRole('button', { name: 'Enter the portal' }).click();

  await expect(page.getByRole('heading', { name: 'Welcome, Jordan.' })).toBeVisible();
  await expect(page.locator('#ht-intro')).toContainText('Omi has prepared a sample for you');
  await expect(page.locator('#ht-intro')).toContainText('Founder');
  await expect(page.locator('.ht-goal')).toHaveCount(6);
  await expect(page.locator('.ht-goals')).toContainText('HUED Collective, Hip-Politics and your nonprofit');
  await expect(page.locator('#ht-intro')).toContainText('none of your data is stored');
  expect(await axe(page)).toEqual([]);

  await page.getByRole('button', { name: 'Open the Business Function Map' }).click();
  await page.getByRole('heading', { name: 'Define your next stage' }).waitFor();
  await page.getByLabel('Reducing dependence on me').check();
  await page.getByRole('button', { name: 'Continue to Map Today' }).click();
  await page.getByRole('heading', { name: 'Map today' }).waitFor();
  for (const sel of await page.locator('select[data-side="current"][data-field="owner"]').all()) await sel.selectOption('me');
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Design My Next Stage' }).click();
  await page.getByRole('heading', { name: 'Design what’s next' }).waitFor();
  await page.getByRole('button', { name: 'Create My Business Function Map' }).click();
  await page.getByRole('heading', { name: 'Your Business Function Map' }).waitFor();
  await page.getByRole('button', { name: 'Pick My Next Move' }).click();
  await page.getByLabel('Which business function will you address first?').selectOption({ index: 1 });
  await page.getByLabel('My next move is to…').fill('write down how clients are onboarded');
  await page.getByLabel('So that…').fill('someone else can run it');
  await page.getByRole('button', { name: 'Save My Business Function Map' }).click();

  await expect(page.getByRole('heading', { name: 'Omi would love to work with you, Jordan.' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Talk with Omi' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Your map isn’t saved' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Print my map' })).toBeVisible();
  // Printing keeps only the finished map and who it was prepared for.
  await page.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed++; }; });
  await page.getByRole('button', { name: 'Print my map' }).click();
  await page.waitForFunction(() => window.__printed === 1);
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.bfm-final')).toBeVisible();
  await expect(page.locator('.ht-print-head')).toContainText('Prepared for Jordan Rivers, Founder');
  await expect(page.locator('#ht-close')).toBeHidden();
  await expect(page.locator('#ht-intro')).toBeHidden();
  if (process.env.HUED_SHOT) { await page.screenshot({ path: `${process.env.HUED_SHOT}-${test.info().project.name}-print.png`, fullPage: true }); await page.pdf({ path: `${process.env.HUED_SHOT}-${test.info().project.name}.pdf`, format: 'Letter' }); }
  await page.emulateMedia({ media: 'screen' });
  await page.evaluate(() => dispatchEvent(new Event('afterprint')));
  expect(await axe(page)).toEqual([]);
  expect(writes).toEqual([]);
  expect(errors).toEqual([]);
});

test('HUED trial API serves only the trial tool', async ({ request }) => {
  const ok = await request.get(`${base()}/api/so/trial/tools/business-function-map`);
  expect(ok.status()).toBe(200);
  expect((await ok.json()).definition.steps.length).toBeGreaterThan(0);
  expect((await request.get(`${base()}/api/so/trial/tools/sop-builder`)).status()).toBe(404);
});
