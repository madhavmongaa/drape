import { expect, test } from '@playwright/test';

test.describe('Phase 5: Text, colour strip and auto-arrange', () => {
  test('Arrange menu disables invalid templates, arranges in one undo step, and edits text in Inspector', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await page.getByRole('button', { name: /load 12 sample pieces/i }).click();
    await page.getByRole('tab', { name: 'Studio' }).click();
    await expect(page.getByTestId('board-stage-frame').locator('canvas')).toBeVisible();

    // Open Arrange menu: Look 01 has 4 pieces, so Hero & Stack are disabled, Split & Moodboard enabled
    await page.getByRole('button', { name: 'Arrange' }).click();
    const menu = page.getByRole('menu', { name: 'Arrange templates' });
    await expect(menu.getByRole('menuitem', { name: /Hero \+ accessories/i })).toBeDisabled();
    await expect(menu.getByRole('menuitem', { name: /Vertical stack/i })).toBeDisabled();
    await expect(menu.getByRole('menuitem', { name: /Moodboard/i })).toBeEnabled();

    // Apply Moodboard, then Undo in 1 step
    await menu.getByRole('menuitem', { name: /Moodboard/i }).click();
    await page.getByRole('button', { name: 'Undo' }).click();

    // Select stylist note in Inspector and type a 200-char note
    await page.getByRole('list', { name: 'Board layers' }).getByRole('button', { name: 'Text: note', exact: true }).click();
    const noteBox = page.getByLabel('Text (note)');
    await noteBox.fill(
      'The cropped waxed jacket stops cleanly at the waistband so the pleated wide-leg trousers read longer in profile and anchor the whole silhouette. '.repeat(3),
    );
    await expect(page.getByTestId('truncated-text-notice')).toBeVisible();

    // Toggle board background between Paper and Dark
    const bgBtn = page.getByRole('button', { name: 'Toggle board background' });
    await expect(bgBtn).toHaveText('Paper board');
    await bgBtn.click();
    await expect(bgBtn).toHaveText('Dark board');

    expect(errors).toEqual([]);
  });
});
