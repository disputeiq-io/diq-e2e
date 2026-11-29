import { test as base, expect, type Page } from '@playwright/test';

export interface AppFixtures {
  readonly appPage: Page;
}

const OFFLINE_SEED_MODE = process.env.E2E_OFFLINE_SEED === '1';

export const test = base.extend<AppFixtures>({
  appPage: async ({ page }, use) => {
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    const unexpectedApiErrors: string[] = [];

    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    page.on('response', (res) => {
      const url = res.url();
      if (!url.includes('/api/')) {
        return;
      }
      const status = res.status();
      if (status >= 500 || status === 404) {
        unexpectedApiErrors.push(`${String(status)} ${res.request().method()} ${url}`);
      }
    });

    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'DisputeIQ' })).toBeVisible();

    await use(page);

    expect(pageErrors, `Uncaught page errors: ${pageErrors.join(' | ')}`).toEqual([]);
    if (!OFFLINE_SEED_MODE) {
      expect(consoleErrors, `Browser console.error logs: ${consoleErrors.join(' | ')}`).toEqual([]);
      expect(
        unexpectedApiErrors,
        `Unexpected /api/ 404 or 5xx responses: ${unexpectedApiErrors.join(' | ')}`,
      ).toEqual([]);
    }
  },
});

export { expect };
