import { expect, test } from '../fixtures/appFixture';
import { FileDisputePage } from '../pages/FileDisputePage';
import { QueuePage } from '../pages/QueuePage';
import { SidebarPage } from '../pages/SidebarPage';

test.describe('File Dispute Intake and Lifecycle Stepper', () => {
  test('fills via sample preset dropdown, submits new dispute, and advances stepper', async ({
    appPage,
  }) => {
    const sidebar = new SidebarPage(appPage);
    const queue = new QueuePage(appPage);
    const fileDispute = new FileDisputePage(appPage);

    const uniqueRef = `E2E-STEP-${String(Date.now()).slice(-6)}`;

    await sidebar.navigateTo(/File Dispute/i);
    await fileDispute.presetSelect.selectOption('0');
    await fileDispute.externalReferenceInput.fill(uniqueRef);
    await fileDispute.submitButton.click();

    await expect(queue.disputeButton(uniqueRef)).toBeVisible();
    await queue.reviewDispute(uniqueRef);

    await expect(sidebar.lifecycleStepper).toContainText('Current State: FILED');
    await sidebar.lifecycleStepper
      .getByRole('button', { name: 'Advance to Awaiting Review' })
      .click();
    await expect(sidebar.lifecycleStepper).toContainText('Current State: AWAITING_REVIEW');
  });
});
