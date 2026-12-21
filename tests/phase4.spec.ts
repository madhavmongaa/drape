import { expect, test } from '@playwright/test';

test.describe('Phase 4: Board canvas', () => {
  test('renders board canvas, supports Inspector edits, undo 3x, reload persistence, and LookTabs', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await page.getByRole('button', { name: /load 12 sample pieces/i }).click();
    await page.getByRole('tab', { name: 'Studio' }).click();
    await expect(page.getByTestId('board-stage-frame').locator('canvas')).toBeVisible();

    // Select first layer in Inspector, then unselect via Done and re-click toggle
    const layerBtn = page.getByRole('list', { name: 'Board layers' }).locator('button').first();
    await layerBtn.click();
    await expect(page.getByTestId('inspector-selection')).toBeVisible();
    await page.getByTestId('inspector-selection').getByRole('button', { name: 'Done' }).click();
    await expect(page.getByTestId('inspector-selection')).toBeHidden();
    await layerBtn.click();
    await expect(page.getByTestId('inspector-selection')).toBeVisible();
    await layerBtn.click();
    await expect(page.getByTestId('inspector-selection')).toBeHidden();
    await layerBtn.click();
    await expect(page.getByTestId('inspector-selection')).toBeVisible();

    const xInput = page.getByTestId('inspector-selection').getByLabel('X', { exact: true });
    const rotInput = page.getByTestId('inspector-selection').getByLabel('Rotation (deg)');
    const wInput = page.getByTestId('inspector-selection').getByLabel('Width');

    const origX = await xInput.inputValue();
    const origRot = await rotInput.inputValue();
    const origW = await wInput.inputValue();

    // Resize browser window: saved coordinates do not change
    await page.setViewportSize({ width: 1200, height: 800 });
    await expect(xInput).toHaveValue(origX);

    // Make 3 distinct edits
    await xInput.fill('400');
    await rotInput.fill('15');
    await wInput.fill('450');

    // Undo 3 times -> each step reverses
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(wInput).toHaveValue(origW);
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(rotInput).toHaveValue(origRot);
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(xInput).toHaveValue(origX);

    // Edit rotation and size, wait for save, reload -> identical values persist
    await rotInput.fill('12');
    await wInput.fill('420');
    await page.waitForTimeout(500);
    await page.reload();

    await page.getByRole('list', { name: 'Board layers' }).locator('button').first().click();
    await expect(page.getByTestId('inspector-selection').getByLabel('Rotation (deg)')).toHaveValue('12');
    await expect(page.getByTestId('inspector-selection').getByLabel('Width')).toHaveValue('420');

    // Switch format 4:5 -> 16:9 and create a new look
    await page.getByRole('group', { name: 'Board format' }).getByRole('button', { name: '16:9' }).click();
    await expect(page.getByTestId('active-look-meta')).toContainText('16:9');
    await page.getByRole('button', { name: 'New look' }).click();
    await expect(page.getByRole('tab', { name: 'Look 02' })).toBeVisible();

    expect(errors).toEqual([]);
  });
});
