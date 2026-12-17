import { expect, test as base } from '@playwright/test';

export const test = base.extend({
  page: async ({ page }, use) => {
    const errors: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });
    page.on('pageerror', (err) => {
      errors.push(`pageerror: ${err.message}`);
    });
    page.on('requestfailed', (req) => {
      // Ignore intentional aborts (e.g. cancelled AI requests)
      if (req.failure()?.errorText === 'net::ERR_ABORTED') return;
      errors.push(`requestfailed: ${req.url()} (${req.failure()?.errorText ?? 'unknown'})`);
    });
    page.on('response', (res) => {
      if (res.status() >= 400) {
        errors.push(`http ${res.status()}: ${res.url()}`);
      }
    });

    await use(page);
    expect(errors, 'Unexpected browser/network errors').toEqual([]);
  },
});

export { expect };
