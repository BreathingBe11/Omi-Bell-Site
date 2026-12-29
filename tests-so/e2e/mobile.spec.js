'use strict';
// Phone width, admin Member view: no member page is wider than the screen, the Member view bar stays one short line
// with its options behind a button, and the menu opens above it. (AUDIT_OUT saves screenshots and a report.)
const { test, expect } = require('@playwright/test');
const postgres = require('postgres');
const fs = require('fs');
const OUT = process.env.AUDIT_OUT;
const base = () => process.env.SO_E2E_BASE;
const TOOLS = { 1: 'operations-audit', 2: 'business-function-map', 3: 'leadership-standards', 4: 'role-architect', 5: 'decision-rights', 6: 'working-standards', 7: 'architecture-blueprint', 8: 'operational-systems-audit', 9: 'tech-model-canvas', 10: 'business-process-mapper', 11: 'sop-builder', 12: 'team-operating-system', 13: 'hiring-onboarding', 14: 'business-systems-plan' };

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });

const overflow = page => page.evaluate(() => {
  const W = document.documentElement.clientWidth;
  const scrollsX = el => { for (let p = el.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden') return true; } return false; };
  const bad = [];
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || getComputedStyle(el).visibility === 'hidden') continue;
    if ((r.right > W + 1 || r.left < -1) && !scrollsX(el)) bad.push(`${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}.${[...el.classList].join('.')} [${Math.round(r.left)}–${Math.round(r.right)}] ${(el.textContent || '').trim().slice(0, 40)}`);
  }
  return { page: document.documentElement.scrollWidth > W ? `PAGE SCROLLS (${document.documentElement.scrollWidth} > ${W})` : 'ok', bad: bad.slice(0, 8) };
});

test('phone width: member pages fit, Member view bar stays out of the way', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile');
  test.setTimeout(300000);
  const sql = postgres(process.env.SO_DATABASE_URL, { max: 1, onnotice: () => {} });
  await sql`update so_cohorts set start_date = (now() at time zone timezone)::date - 14, unlock_time = '00:00', intro_opens_at = now() - interval '30 days' where is_default`;
  await sql`update so_days set status = 'published', is_sample = false, preview_published = true, published_at = now() where day_number between 1 and 14`;
  for (const [d, t] of Object.entries(TOOLS)) await sql`update so_days set tool_id = ${t} where day_number = ${Number(d)}`;
  await sql.end();
  await page.addInitScript(t => sessionStorage.setItem('ob_admin_token', t), process.env.SO_E2E_ADMIN_TOKEN);
  await page.goto(`${base()}/smoothoperators/app?preview=1`);
  await page.waitForSelector('.preview-bar');
  const pages = ['', 'calendar', 'library', 'journal', 'calls', 'account', 'help', ...Object.keys(TOOLS).flatMap(d => [`day/${d}`, `day/${d}/tool`])];
  const report = [];
  for (const p of pages) {
    await page.goto(`${base()}/smoothoperators/app/${p}`);
    await page.waitForLoadState('networkidle'); await page.waitForTimeout(600);
    const o = await overflow(page);
    report.push(`/${p}: ${o.page}${o.bad.length ? '\n   ' + o.bad.join('\n   ') : ''}`);
    if (OUT) await page.screenshot({ path: `${OUT}/m-${p.replace(/\//g, '_') || 'today'}.png` });
  }
  if (OUT) fs.writeFileSync(`${OUT}/mobile-audit.txt`, report.join('\n'));
  expect(report.filter(r => !/: ok$/.test(r))).toEqual([]);

  // The Member view bar: one line on phones; date and buttons behind Options.
  await page.goto(`${base()}/smoothoperators/app`); await page.waitForTimeout(500);
  const bar = page.getByRole('region', { name: 'Member view' });
  expect((await bar.boundingBox()).height).toBeLessThan(70);
  await expect(page.getByRole('button', { name: 'Back to admin' })).toBeHidden();
  await page.getByRole('button', { name: 'Options' }).click();
  await expect(page.getByRole('button', { name: 'Options' })).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('button', { name: 'Back to admin' })).toBeVisible();
  await page.getByRole('button', { name: 'Options' }).click();
  // The menu opens above the bar: its first link is not covered.
  await page.getByRole('button', { name: /menu/i }).first().click();
  const first = page.locator('.drawer a').first();
  await expect(first).toBeVisible();
  const b = await first.boundingBox();
  const top = await page.evaluate(([x, y]) => document.elementFromPoint(x, y).closest('.drawer') !== null, [b.x + b.width / 2, b.y + b.height / 2]);
  expect(top).toBe(true);
  if (OUT) await page.screenshot({ path: `${OUT}/m-drawer.png` });
});
