import { expect, test } from '../fixtures/appFixture';
import { QualityLabPage } from '../pages/QualityLabPage';
import { SidebarPage } from '../pages/SidebarPage';

test.describe('Quality Eval Gate and Duplicate-Storm Resilience Tabs', () => {
  test('runs Golden AI Eval Suite and Duplicate-Storm Simulation', async ({ appPage }) => {
    const sidebar = new SidebarPage(appPage);
    const lab = new QualityLabPage(appPage);

    await sidebar.navigateTo(/Quality & Resilience/i);
    await expect(lab.evalsTab).toHaveAttribute('aria-selected', 'true');

    await lab.runEvalsButton.click();
    await expect(appPage.getByText(/^Gate: (PASSED|FAILED)$/)).toBeVisible();
    await expect(appPage.getByText('EVAL-10.4-CE30-COMPLETE')).toBeVisible();

    await lab.stormTab.click();
    await lab.uniqueDisputesInput.fill('10');
    await lab.retriesPerDisputeInput.fill('5');
    await lab.launchStormButton.click();

    await expect(appPage.getByText('ZERO DUPLICATES VERIFIED')).toBeVisible();
    await expect(appPage.getByText(/Java 21 Virtual Threads:/)).toBeVisible();
  });
});
