import { expect, test } from '@playwright/test';

test('phase 1: starts empty for new user, loads sample wardrobe on click, and persists across reload', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('/');

  // Brand-new user starts empty with prominent Add clothes onboarding
  await expect(page.getByTestId('wardrobe-onboarding')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add clothes' })).toBeVisible();

  // Load sample pieces -> switch to Studio
  await page.getByRole('button', { name: /load 12 sample pieces/i }).click();
  await expect(page.getByTestId('wardrobe-count')).toHaveText('12 pieces');
  await page.getByRole('tab', { name: 'Studio' }).click();

  await expect(page.getByTestId('archive-count')).toHaveText('12 garments');
  await expect(page.getByTestId('active-look-name')).toHaveText('LOOK 01');
  await expect(page.getByTestId('active-look-meta')).toHaveText('4:5 · 4 pieces');

  // Reload and verify data persists from IndexedDB
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.getByTestId('archive-count')).toHaveText('12 garments');

  // Delete a starter garment from IndexedDB and verify it stays deleted after reload
  await page.evaluate(async () => {
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open('drape', 1);
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction('garments', 'readwrite');
        tx.objectStore('garments').delete('starter-12');
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      };
    });
  });

  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.getByTestId('archive-count')).toHaveText('11 garments');

  expect(errors).toEqual([]);
});
