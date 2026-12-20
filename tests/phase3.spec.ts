import { expect, test } from '@playwright/test';

// 1x1 dark PNG and 120x120 contrasting PNG generated via canvas in browser context
async function makeTestFiles(page: import('@playwright/test').Page) {
  return page.evaluate(async () => {
    const toBytes = async (draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) => {
      const c = document.createElement('canvas');
      c.width = 120;
      c.height = 120;
      const ctx = c.getContext('2d')!;
      draw(ctx, 120, 120);
      const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/png'));
      return Array.from(new Uint8Array(await blob.arrayBuffer()));
    };

    const jacket = await toBytes((ctx, w, h) => {
      ctx.fillStyle = '#F5F3EE';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#222222';
      ctx.fillRect(30, 20, 60, 80);
    });

    const whiteOnWhite = await toBytes((ctx, w, h) => {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
    });

    return { jacket, whiteOnWhite };
  });
}

test.describe('Phase 3: Upload and photo cleanup', () => {
  test('uploads valid photo alongside PDF error, persists across reload, and runs cleanup', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await page.getByRole('button', { name: /load 12 sample pieces/i }).click();
    await page.getByRole('tab', { name: 'Studio' }).click();
    await expect(page.getByTestId('archive-count')).toHaveText('12 garments');

    const { jacket, whiteOnWhite } = await makeTestFiles(page);

    // Upload a valid image + an invalid PDF together
    const input = page.getByTestId('upload-file-input').first();
    await input.setInputFiles([
      { name: 'broken.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') },
      { name: 'black_cropped_jacket.png', mimeType: 'image/png', buffer: Buffer.from(jacket) },
      { name: 'white_shirt.png', mimeType: 'image/png', buffer: Buffer.from(whiteOnWhite) },
    ]);

    // PDF shows error toast, valid photos still get added
    await expect(page.getByRole('status').filter({ hasText: 'not an image' })).toBeVisible();
    await expect(page.getByTestId('archive-count')).toHaveText('14 garments');

    // Open uploaded jacket, verify local tag notice & Framed/Cutout cleanup
    await page.getByRole('button', { name: /Black Cropped Jacket/i }).last().click();
    await expect(page.getByTestId('garment-detail')).toBeVisible();
    await expect(page.getByTestId('garment-tag-source')).toContainText('Check tags');

    await page.getByTestId('cleanup-section').getByRole('button', { name: 'Cutout' }).click();
    await expect(page.getByTestId('cleanup-preview')).toBeVisible();

    // Close and open white-on-white shirt -> Cutout warns & keeps original
    await page.getByRole('button', { name: 'Close dialog' }).click();
    await page.getByRole('button', { name: /White Shirt/i }).last().click();
    await page.getByTestId('cleanup-section').getByRole('button', { name: 'Cutout' }).click();
    await expect(page.getByTestId('cleanup-warning')).toContainText('plainer background');

    // Wait for debounced save, then reload and confirm 14 garments persist
    await page.waitForTimeout(500);
    await page.reload();
    await expect(page.getByTestId('archive-count')).toHaveText('14 garments');
    expect(errors).toEqual([]);
  });
});
