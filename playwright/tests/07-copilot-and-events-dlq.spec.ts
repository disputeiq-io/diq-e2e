import { expect, test } from '../fixtures/appFixture';
import { AiTriagePage } from '../pages/AiTriagePage';
import { EventsDlqPage } from '../pages/EventsDlqPage';
import { SidebarPage } from '../pages/SidebarPage';

test.describe('Conversational Case Copilot Tab and 3-Tab Events & DLQ Backbone', () => {
  test('answers follow-up question in Case Copilot tab and replays DLQ across Event tabs', async ({
    appPage,
  }) => {
    const sidebar = new SidebarPage(appPage);
    const aiTriage = new AiTriagePage(appPage);
    const eventsDlq = new EventsDlqPage(appPage);

    await sidebar.navigateTo(/AI Triage & Copilot/i);
    await aiTriage.copilotTab.click();
    await aiTriage.copilotInput.fill('What compelling evidence is still missing for this case?');
    await aiTriage.askCopilotButton.click();
    await expect(
      appPage.locator('article', { hasText: 'DisputeIQ Case Copilot' }).first(),
    ).toBeVisible();
    await expect(
      appPage.locator('article', { hasText: 'DisputeIQ Case Copilot' }).first(),
    ).toContainText(/Groundedness:/i);

    await sidebar.navigateTo(/Events & DLQ/i);
    await eventsDlq.sendLiveNotificationButton.click();
    await expect(appPage.getByText(/Live SSE alert dispatched/i).first()).toBeVisible();

    await eventsDlq.outboxTab.click();
    await expect(appPage.getByRole('heading', { name: /Transactional Outbox/i })).toBeVisible();

    await eventsDlq.dlqTab.click();
    await eventsDlq.simulateFailureButton.click();
    await expect(eventsDlq.replayButtons.first()).toBeVisible();

    await eventsDlq.replayButtons.first().click();
    await eventsDlq.liveTimelineTab.click();
    await expect(appPage.getByText(/Replayed/i).first()).toBeVisible();
  });
});
