import { expect, test } from '@playwright/test';

test.describe('Phase 9: Lookbook, sharing and files', () => {
  test('Lookbook arrow navigation, share link in fresh context, broken link error, and .drape.json roundtrip', async ({ page, browser }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await page.getByRole('button', { name: /load 12 sample pieces/i }).click();
    await page.getByRole('tab', { name: 'Studio' }).click();

    // Create a second non-empty look via Stylist so Lookbook has 2 looks
    await page.getByRole('button', { name: 'Style', exact: true }).click();
    await page.getByTestId('stylist-modal').getByRole('button', { name: /Rainy evening/i }).click();
    await page.getByTestId('stylist-modal').getByRole('button', { name: 'Place on board' }).click();

    // Switch to Lookbook mode
    await page.getByRole('tab', { name: 'Lookbook' }).click();
    await expect(page.getByTestId('lookbook-viewer')).toBeVisible();
    await expect(page.getByTestId('lookbook-counter')).toHaveText('1 / 2');
    await expect(page.getByTestId('lookbook-board-img')).toBeVisible();

    // Arrow key moves to Look 2
    await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('lookbook-counter')).toHaveText('2 / 2');

    // Back to Studio and open Share dialog
    await page.getByRole('tab', { name: 'Studio' }).click();
    await page.getByRole('button', { name: 'Share lookbook' }).click();
    const shareDialog = page.getByTestId('share-dialog');
    await expect(shareDialog).toBeVisible();

    const shareUrl = await shareDialog.getByLabel('Share link URL').inputValue();
    expect(shareUrl).toContain('?view=lookbook#s=');

    // Save .drape.json
    const dlPromise = page.waitForEvent('download');
    await shareDialog.getByRole('button', { name: /Save \.drape\.json/i }).click();
    const dl = await dlPromise;
    expect(dl.suggestedFilename()).toBe('wardrobe.drape.json');
    const drapePath = await dl.path();
    expect(drapePath).toBeTruthy();

    // Test broken .drape.json shows friendly message
    await shareDialog.getByTestId('drape-file-input').setInputFiles({
      name: 'bad.drape.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{"format":"wrong"}'),
    });
    await expect(shareDialog.getByTestId('drape-file-error')).toBeVisible();

    // Open share link in a fresh browser context -> read-only Lookbook
    const ctx2 = await browser.newContext();
    const page2 = await ctx2.newPage();
    await page2.goto(shareUrl);
    await expect(page2.getByTestId('shared-readonly-banner')).toBeVisible();
    await expect(page2.getByTestId('lookbook-board-img')).toBeVisible();
    await expect(page2.getByTestId('lookbook-counter')).toHaveText('1 / 2');

    // Broken share link shows friendly error
    await page2.goto('/?view=lookbook#s=broken_payload_xyz');
    await expect(page2.getByTestId('lookbook-error')).toBeVisible();

    // Open .drape.json in fresh context adds to archive
    await page2.goto('/');
    await expect(page2.getByTestId('wardrobe-onboarding')).toBeVisible();
    await page2.getByRole('button', { name: 'Share lookbook' }).click();
    await page2.getByTestId('drape-file-input').setInputFiles(drapePath!);
    await expect(page2.getByTestId('wardrobe-count')).toHaveText('12 pieces');

    await ctx2.close();
    expect(errors).toEqual([]);
  });
});
