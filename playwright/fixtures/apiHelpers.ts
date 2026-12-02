import { expect, type Locator, type Page, type Response } from '@playwright/test';

export async function clickAndAwaitApi(
  page: Page,
  trigger: Locator,
  urlSubstring: string,
  method: 'POST' | 'PATCH',
  offlineSeedMode = process.env.E2E_OFFLINE_SEED === '1',
): Promise<Response | null> {
  if (offlineSeedMode) {
    await trigger.click();
    return null;
  }
  const [response] = await Promise.all([
    page.waitForResponse(
      (res) => res.url().includes(urlSubstring) && res.request().method() === method,
    ),
    trigger.click(),
  ]);
  expect(
    response.ok(),
    `Expected ${method} ${urlSubstring} to succeed, got HTTP ${String(response.status())}`,
  ).toBe(true);
  return response;
}

export async function waitForReactCommit(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            resolve();
          });
        });
      }),
  );
}
