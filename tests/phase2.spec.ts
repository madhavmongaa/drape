import { expect, test } from '@playwright/test';

test.describe('Phase 2: Archive', () => {
  test('filters combine and clear cleanly with zero console errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await page.getByRole('button', { name: /load 12 sample pieces/i }).click();
    await page.getByRole('tab', { name: 'Studio' }).click();
    await expect(page.getByTestId('archive-count')).toHaveText('12 garments');
    await expect(page.getByTestId('archive-grid')).toBeVisible();

    // Category filter & toggle back to All
    await page.getByRole('tab', { name: 'Outerwear' }).click();
    await expect(page.getByTestId('archive-count')).toContainText('of 12 garments');
    await page.getByRole('tab', { name: 'Outerwear' }).click();
    await expect(page.getByTestId('archive-count')).toHaveText('12 garments');
    await page.getByRole('tab', { name: 'Outerwear' }).click();

    // Combine with search
    await page.getByLabel('Search archive').fill('waxed');
    const visibleTiles = page.locator('[data-testid^="garment-tile-"]');
    await expect(visibleTiles).toHaveCount(1);

    // Clear filters
    await page.getByRole('button', { name: 'Clear filters' }).click();
    await expect(page.getByTestId('archive-count')).toHaveText('12 garments');

    // Empty search results state
    await page.getByLabel('Search archive').fill('nonexistentgarmentxyz');
    await expect(page.getByTestId('archive-empty-results')).toBeVisible();
    await page.getByTestId('archive-empty-results').getByRole('button', { name: 'Clear filters' }).click();
    await expect(page.getByTestId('archive-count')).toHaveText('12 garments');

    expect(errors).toEqual([]);
  });

  test('detail view edits, palette filter, and delete with undo restoring look', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await page.getByRole('button', { name: /load 12 sample pieces/i }).click();
    await page.getByRole('tab', { name: 'Studio' }).click();
    await expect(page.getByTestId('archive-count')).toHaveText('12 garments');
    const initialMeta = await page.getByTestId('active-look-meta').textContent();

    // Open first starter garment (used in Look 01) via its title/price button
    await page.getByTestId('garment-tile-starter-01').getByRole('button', { name: /Boxy Waxed Cropped Jacket/i }).last().click();
    await expect(page.getByTestId('garment-detail')).toBeVisible();

    // Edit name and verify Archive updates
    const nameInput = page.getByTestId('garment-detail').getByLabel('Name');
    await nameInput.fill('Waxed Field Jacket');
    await expect(page.getByTestId('garment-tile-starter-01')).toContainText('Waxed Field Jacket');

    // Click a palette dot to filter archive by colour family
    await page.getByTestId('garment-detail').getByRole('button', { name: /Filter archive by /i }).first().click();
    await expect(page.getByTestId('garment-detail')).toBeHidden();
    await expect(page.getByTestId('archive-count')).toContainText('of 12 garments');
    await page.getByRole('button', { name: 'Clear filters' }).click();
    await expect(page.getByTestId('archive-count')).toHaveText('12 garments');

    // Re-open and delete -> toast mentions Look 01 and offers Undo
    await page.getByTestId('garment-tile-starter-01').getByRole('button', { name: /Waxed Field Jacket/i }).last().click();
    await expect(page.getByTestId('garment-detail')).toBeVisible();
    await page.getByTestId('garment-detail').getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByTestId('archive-count')).toHaveText('11 garments');
    const toast = page.getByRole('status');
    await expect(toast).toContainText('Look 01');

    // Undo restores both garment and Look 01 total
    await toast.getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByTestId('archive-count')).toHaveText('12 garments');
    await expect(page.getByTestId('active-look-meta')).toHaveText(initialMeta ?? '');

    expect(errors).toEqual([]);
  });
});
