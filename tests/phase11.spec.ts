import fs from 'node:fs/promises';
import { expect, test } from './fixtures';

test.describe('Phase 11: Main journey & launch readiness', () => {
  test('completes full main journey with strict zero-error fixture', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('wardrobe-onboarding')).toBeVisible();
    await page.getByRole('button', { name: /load 12 sample pieces/i }).click();
    await page.getByRole('tab', { name: 'Studio' }).click();
    await expect(page.getByTestId('archive-count')).toHaveText('12 garments');
    await expect(page.getByTestId('board-stage-frame').locator('canvas')).toBeVisible();

    // Style a piece -> Place on board -> Export PNG
    await page.getByRole('button', { name: 'Style', exact: true }).click();
    const modal = page.getByTestId('stylist-modal');
    await expect(modal).toBeVisible();
    await modal.getByRole('button', { name: /Rainy evening/i }).click();
    await modal.getByRole('button', { name: 'Place on board' }).click();

    await expect(page.getByTestId('look-tabs').getByRole('tab')).toHaveCount(2);

    await page.getByRole('button', { name: 'Export PNG' }).click();
    const sheet = page.getByTestId('export-sheet');
    await expect(sheet).toBeVisible();

    const dlPromise = page.waitForEvent('download');
    await sheet.getByRole('button', { name: 'Export PNG' }).click();
    const dl = await dlPromise;
    const buf = await fs.readFile((await dl.path())!);
    expect(buf.readUInt32BE(16)).toBe(1080);
    expect(buf.readUInt32BE(20)).toBe(1350);
  });
});
