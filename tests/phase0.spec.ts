import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const SHOT_DIR = path.resolve('tests/screenshots');

test.beforeAll(() => {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
});

test('phase 0: themes, zero external requests, keyboard focus, and screenshots', async ({ page }) => {
  const errors: string[] = [];
  const externalRequests: string[] = [];

  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith('http://localhost:4173') && !url.startsWith('data:') && !url.startsWith('blob:')) {
      externalRequests.push(url);
    }
  });

  // 1440x900 Paper
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/', { waitUntil: 'networkidle' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'paper');
  await page.screenshot({ path: path.join(SHOT_DIR, 'phase0-1440-paper.png') });

  // Tab key focus check
  await page.keyboard.press('Tab');
  const focusedTag = await page.evaluate(() => document.activeElement?.tagName);
  expect(focusedTag).toBe('BUTTON');

  // Toggle Darkroom & verify reload persistence
  await page.getByRole('button', { name: 'Switch to Darkroom theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'darkroom');
  await page.waitForTimeout(220);
  await page.screenshot({ path: path.join(SHOT_DIR, 'phase0-1440-darkroom.png') });

  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'darkroom');

  // 390x844 Mobile Darkroom + Paper
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: path.join(SHOT_DIR, 'phase0-390-darkroom.png') });
  const overflowDark = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflowDark).toBe(false);

  await page.getByRole('button', { name: 'Switch to Paper theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'paper');
  await page.waitForTimeout(220);
  await page.screenshot({ path: path.join(SHOT_DIR, 'phase0-390-paper.png') });
  const overflowPaper = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflowPaper).toBe(false);

  expect(errors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
