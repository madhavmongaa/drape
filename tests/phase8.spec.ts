import { expect, test } from '@playwright/test';

test.describe('Phase 8: Gemini API integration & fallback', () => {
  test('uses valid mocked Gemini style reply and falls back to local on invented id', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    // 1. Valid Gemini style response
    await page.route('**/api/style', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ok: true,
          data: {
            title: 'Gemini Monsoon Edit',
            pieceIds: ['starter-01', 'starter-03', 'starter-06', 'starter-09'],
            proportion: 'The cropped waxed jacket ends above the pleated wide-leg trousers.',
            colour: 'Olive green and warm brown stay anchored by black leather.',
            context: 'Waxed cotton canvas handles damp gallery evenings.',
          },
        }),
      });
    });

    await page.goto('/');
    await page.getByRole('button', { name: /load 12 sample pieces/i }).click();
    await page.getByRole('tab', { name: 'Studio' }).click();
    await page.getByRole('button', { name: 'Style', exact: true }).click();
    const modal = page.getByTestId('stylist-modal');
    await modal.getByRole('button', { name: /Rainy evening gallery opening/i }).click();

    await expect(modal.getByTestId('stylist-source')).toHaveText('Styled by Gemini');
    await expect(modal.getByTestId('stylist-result')).toContainText('Gemini Monsoon Edit');

    // 2. Invented garment id -> falls back cleanly to local result
    await page.unroute('**/api/style');
    await page.route('**/api/style', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ok: true,
          data: {
            title: 'Hallucinated Look',
            pieceIds: ['starter-01', 'starter-03', 'invented-999', 'starter-09'],
            proportion: 'p',
            colour: 'c',
            context: 'x',
          },
        }),
      });
    });

    await modal.getByRole('button', { name: /Summer everyday look/i }).click();
    await expect(modal.getByTestId('stylist-source')).toHaveText('Styled on this device');
    await expect(modal.getByTestId('stylist-result')).not.toContainText('Hallucinated Look');

    expect(errors).toEqual([]);
  });
});
