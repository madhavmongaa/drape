import fs from 'node:fs/promises';
import { expect, test } from '@playwright/test';

function readPngDimensions(buf: Buffer): { width: number; height: number } {
  // PNG signature (8 bytes) + IHDR length (4) + 'IHDR' (4) -> width at 16, height at 20 (uint32 BE)
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

test.describe('Phase 6: PNG export', () => {
  test('exports exact 1080x1350 and 1920x1080 PNG files with clean console', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await page.getByRole('button', { name: /load 12 sample pieces/i }).click();
    await page.getByRole('tab', { name: 'Studio' }).click();
    await expect(page.getByTestId('board-stage-frame').locator('canvas')).toBeVisible();

    // Export 4:5 (1080x1350) right after fresh load
    await page.getByRole('button', { name: 'Export PNG' }).click();
    const sheet = page.getByTestId('export-sheet');
    await expect(sheet).toBeVisible();
    await expect(sheet.getByTestId('export-meta')).toContainText('1080 × 1350 px');
    await expect(sheet.locator('img')).toBeVisible();

    const downloadPromise1 = page.waitForEvent('download');
    await sheet.getByRole('button', { name: 'Export PNG' }).click();
    const download1 = await downloadPromise1;
    expect(download1.suggestedFilename()).toBe('drape-look-01.png');
    const path1 = await download1.path();
    expect(path1).toBeTruthy();
    const dims1 = readPngDimensions(await fs.readFile(path1!));
    expect(dims1).toEqual({ width: 1080, height: 1350 });

    // Switch to 16:9 and export (1920x1080)
    await page.getByRole('group', { name: 'Board format' }).getByRole('button', { name: '16:9' }).click();
    await page.getByRole('button', { name: 'Export PNG' }).click();
    await expect(sheet.getByTestId('export-meta')).toContainText('1920 × 1080 px');

    const downloadPromise2 = page.waitForEvent('download');
    await sheet.getByRole('button', { name: 'Export PNG' }).click();
    const download2 = await downloadPromise2;
    const path2 = await download2.path();
    const dims2 = readPngDimensions(await fs.readFile(path2!));
    expect(dims2).toEqual({ width: 1920, height: 1080 });

    expect(errors).toEqual([]);
  });
});
