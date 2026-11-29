import { expect, test } from '../fixtures/appFixture';
import { EvidenceIdpPage } from '../pages/EvidenceIdpPage';
import { SidebarPage } from '../pages/SidebarPage';

test.describe('Evidence IDP and Synthetic PAN Redaction', () => {
  test('masks synthetic PAN and collapses raw redacted text behind disclosure', async ({
    appPage,
  }) => {
    const sidebar = new SidebarPage(appPage);
    const idp = new EvidenceIdpPage(appPage);

    await sidebar.navigateTo(/Evidence IDP/i);
    await idp.presetSelect.selectOption('0');
    await expect(idp.rawTextInput).toHaveValue(/4111-1111-1111-1111/);

    const extractResponsePromise = appPage
      .waitForResponse((res) => res.url().includes('/api/v1/documents/extract'), { timeout: 3_000 })
      .catch(() => null);
    await idp.extractButton.click();
    await extractResponsePromise;

    const maskedArticle = appPage.locator('article', { hasText: '****-****-****-1111' }).first();
    await expect(maskedArticle).toBeVisible();
    await expect(appPage.getByText('4111-1111-1111-1111')).toHaveCount(0);

    const disclosure = maskedArticle.getByText('Show Redacted Text');
    await expect(disclosure).toBeVisible();
    await disclosure.click();
    await expect(maskedArticle.locator('details[open] pre')).toContainText('****-****-****-1111');
  });
});
