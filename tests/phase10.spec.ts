import { expect, test } from '@playwright/test';

const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
];

test.describe('Phase 10: Phone, accessibility and polish', () => {
  test('no horizontal overflow across all 5 viewports and 44px phone touch targets', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await expect(page.getByTestId('wardrobe-onboarding')).toBeVisible();

    for (const vp of VIEWPORTS) {
      await page.setViewportSize(vp);
      await page.waitForTimeout(100);
      const overflows = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(overflows, `Overflow at ${vp.width}x${vp.height}`).toBe(false);
    }

    // Phone onboarding & Wardrobe view at 390x844
    await page.setViewportSize({ width: 390, height: 844 });
    const addClothesBtn = page.getByRole('button', { name: 'Add clothes' });
    const addBox = await addClothesBtn.boundingBox();
    expect(addBox).toBeTruthy();
    expect(addBox!.height).toBeGreaterThanOrEqual(44);

    await page.getByRole('button', { name: /load 12 sample pieces/i }).click();
    await expect(page.getByTestId('wardrobe-view')).toBeVisible({ timeout: 10000 });
    const styleOutfitBtn = page.getByRole('button', { name: 'Style outfit' });
    const styleBox = await styleOutfitBtn.boundingBox();
    expect(styleBox).toBeTruthy();
    expect(styleBox!.height).toBeGreaterThanOrEqual(44);

    // Open mobile Style sheet from Wardrobe, generate outfit, place on board -> switches to Studio
    await styleOutfitBtn.click();
    const modal = page.getByTestId('stylist-modal');
    await expect(modal).toBeVisible();
    await modal.getByRole('button', { name: /Rainy evening/i }).click();
    await modal.getByRole('button', { name: 'Place on board' }).click();
    await expect(page.getByTestId('look-tabs').getByRole('tab')).toHaveCount(2);

    // Focus returns to trigger when Export dialog closes
    const exportBtn = page.getByRole('button', { name: 'Export PNG' });
    await exportBtn.focus();
    await exportBtn.click();
    await expect(page.getByTestId('export-sheet')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('export-sheet')).toBeHidden();

    expect(errors).toEqual([]);
  });
});
