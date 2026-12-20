import { test, expect } from '@playwright/test';

test('phase 1: seeds 12 garments + demo look, persists across reload, and deleted starter stays deleted', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.goto('/', { waitUntil: 'networkidle' });

  await expect(page.getByTestId('archive-count')).toHaveText('12 garments');
  await expect(page.getByTestId('active-look-name')).toHaveText('LOOK 01');
  await expect(page.getByTestId('active-look-meta')).toHaveText('4:5 · 4 pieces');

  // Reload and verify data persists from IndexedDB
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.getByTestId('archive-count')).toHaveText('12 garments');

  // Delete one starter garment directly in IndexedDB (simulating Phase 2 delete) and confirm it does not come back on reload
  await page.evaluate(async () => {
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open('drape', 1);
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction('garments', 'readwrite');
        tx.objectStore('garments').delete('starter-12');
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      };
      req.onerror = () => reject(req.error);
    });
  });

  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.getByTestId('archive-count')).toHaveText('11 garments');
  expect(errors).toEqual([]);
});
