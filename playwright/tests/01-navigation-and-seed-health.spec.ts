import { expect, test } from '../fixtures/appFixture';
import { SidebarPage } from '../pages/SidebarPage';

test.describe('Navigation and Seed Health', () => {
  test('renders Option 1 sidebar groups and scopes lifecycle stepper to case views', async ({
    appPage,
  }) => {
    const sidebar = new SidebarPage(appPage);

    await expect(sidebar.mtlsBadge).toContainText('Istio Ambient mTLS: STRICT');
    await expect(appPage.getByText('Case Workspace')).toBeVisible();
    await expect(appPage.getByText('Platform')).toBeVisible();

    await expect(sidebar.lifecycleStepper).toBeHidden();

    await sidebar.navigateTo(/File Dispute/i);
    await expect(sidebar.lifecycleStepper).toBeHidden();

    await sidebar.navigateTo(/Policy Rulebook/i);
    await expect(sidebar.lifecycleStepper).toBeHidden();

    await sidebar.navigateTo(/Quality & Resilience/i);
    await expect(sidebar.lifecycleStepper).toBeHidden();

    await sidebar.navigateTo(/Evidence IDP/i);
    await expect(sidebar.lifecycleStepper).toBeVisible();

    await sidebar.navigateTo(/Events & DLQ/i);
    await expect(sidebar.lifecycleStepper).toBeVisible();

    await sidebar.navigateTo(/AI Triage & Copilot/i);
    await expect(sidebar.lifecycleStepper).toBeVisible();
  });
});
