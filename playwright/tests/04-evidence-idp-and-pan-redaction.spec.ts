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

    await idp.extractButton.click();

    await expect(appPage.getByText(/\*\*\*\*-\*\*\*\*-\*\*\*\*-1111/).first()).toBeVisible();
    await expect(appPage.getByText('4111-1111-1111-1111')).toHaveCount(0);

    const disclosure = appPage.getByText('Show Redacted Text').first();
    await expect(disclosure).toBeVisible();
    await disclosure.click();
    await expect(appPage.locator('details[open] pre').first()).toContainText('****-****-****-1111');
  });
});
