'use strict';
// Admin → Program → Resources: the short Add resource form (type, title, file or link, description).
const { test, expect } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default;
const postgres = require('postgres');

const base = () => process.env.SO_E2E_BASE;
const axe = async page => (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`);
test.beforeEach(({ }, info) => { test.skip(info.project.name !== 'desktop', 'admin checks run once'); });

test('admin adds a circular breath audio: it is uploaded, in the Library at once, and offered on each day', async ({ page }) => {
  await page.addInitScript(t => sessionStorage.setItem('ob_admin_token', t), process.env.SO_E2E_ADMIN_TOKEN);
  await page.goto(`${base()}/smoothoperators/admin#program/resources/new`);
  await expect(page.getByRole('heading', { name: 'Add resource' })).toBeVisible();
  // Only the boxes that matter.
  for (const gone of ['Short purpose', 'Pillar', 'Practice type', 'Duration (seconds)', 'Release', 'Status']) {
    await expect(page.getByLabel(gone, { exact: true })).toHaveCount(0);
  }
  await expect(page.getByLabel(/^Transcript/)).toHaveCount(0);
  await expect(page.getByLabel('Type')).toHaveValue('circular_breath');
  await expect(page.getByLabel('Link', { exact: true })).toBeHidden();
  await page.getByLabel('External link').check();
  await expect(page.getByLabel('Link', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Audio file')).toBeHidden();
  await page.getByLabel('Upload a file').check();
  expect(await axe(page)).toEqual([]);

  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Add a title.');
  await page.getByLabel('Title').fill('Circular Breath · 5 minutes');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Choose the file to upload.');
  await page.getByLabel('Audio file').setInputFiles({ name: 'my breath.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('fake-mp3-bytes') });
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('It’s in members’ Library now');
  await expect(page.getByText('Current file: my-breath.mp3')).toBeVisible();

  const sql = postgres(process.env.SO_DATABASE_URL, { max: 1, onnotice: () => {} });
  const [row] = await sql`select kind, practice_type, status, release_mode, source_type, storage_path is not null as has_file
                          from so_resources where title = 'Circular Breath · 5 minutes' order by created_at desc limit 1`;
  await sql.end();
  expect(row).toEqual({ kind: 'practice', practice_type: 'circular_breath', status: 'published', release_mode: 'immediately', source_type: 'file', has_file: true });

  await page.goto(`${base()}/smoothoperators/admin#program/resources`);
  const listed = page.getByRole('row', { name: /Circular Breath · 5 minutes/ });
  await expect(listed).toContainText('Circular breath');
  await expect(listed).toContainText('Yes');

  await page.goto(`${base()}/smoothoperators/admin#program/days/3`);
  await expect(page.getByLabel('Guided relaxation practice').locator('option', { hasText: 'Circular Breath · 5 minutes' })).toHaveCount(1);
});

// Other specs share this database and expect an empty Library.
test.afterAll(async () => {
  const sql = postgres(process.env.SO_DATABASE_URL, { max: 1, onnotice: () => {} });
  await sql`delete from so_resources where title = 'Circular Breath · 5 minutes'`;
  await sql.end();
});
