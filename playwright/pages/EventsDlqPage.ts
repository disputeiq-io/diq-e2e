import type { Locator, Page } from '@playwright/test';

export class EventsDlqPage {
  readonly page: Page;
  readonly liveTimelineTab: Locator;
  readonly outboxTab: Locator;
  readonly dlqTab: Locator;
  readonly sendLiveNotificationButton: Locator;
  readonly simulateFailureSelect: Locator;
  readonly simulateFailureButton: Locator;
  readonly replayButtons: Locator;

  constructor(page: Page) {
    this.page = page;
    this.liveTimelineTab = page.getByRole('tab', { name: /Live Timeline/i });
    this.outboxTab = page.getByRole('tab', { name: /Transactional Outbox/i });
    this.dlqTab = page.getByRole('tab', { name: /Dead Letter Queue/i });
    this.sendLiveNotificationButton = page.getByRole('button', {
      name: 'Send Live SSE Notification',
    });
    this.simulateFailureSelect = page.getByLabel('Simulate Failure');
    this.simulateFailureButton = page.getByRole('button', { name: 'Simulate DLQ Failure' });
    this.replayButtons = page.getByRole('button', { name: 'Replay DLQ' });
  }
}
