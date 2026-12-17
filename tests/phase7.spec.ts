import { expect, test } from '@playwright/test';

test.describe('Phase 7: Offline Stylist', () => {
  test('generates Delhi brief outfit under ₹18k and places on a new look without overwriting Look 01', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await expect(page.getByTestId('board-stage-frame').locator('canvas')).toBeVisible();

    // Open Stylist from board toolbar
    await page.getByRole('button', { name: 'Style', exact: true }).click();
    const modal = page.getByTestId('stylist-modal');
    await expect(modal).toBeVisible();

    // Click Delhi rainy gallery brief
    await modal.getByRole('button', { name: /Rainy evening gallery opening/i }).click();
    await expect(modal.getByTestId('stylist-result')).toBeVisible();
    await expect(modal.getByTestId('stylist-reason')).not.toBeEmpty();

    const priceText = (await modal.getByTestId('stylist-total').textContent()) ?? '';
    const numeric = parseInt(priceText.replace(/[^0-9]/g, ''), 10);
    expect(numeric).toBeLessThanOrEqual(18000);

    // Place on board -> creates a new look tab (Look 01 remains intact)
    await modal.getByRole('button', { name: 'Place on board' }).click();
    await expect(modal).toBeHidden();
    await expect(page.getByTestId('look-tabs').getByRole('tab')).toHaveCount(2);

    expect(errors).toEqual([]);
  });
});
