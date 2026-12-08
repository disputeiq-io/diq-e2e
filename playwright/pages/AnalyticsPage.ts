import type { Locator, Page } from '@playwright/test';

export class AnalyticsPage {
  readonly page: Page;
  readonly heading: Locator;
  readonly refreshButton: Locator;
  readonly tokenBudgetBar: Locator;
  readonly slaUrgencyHeading: Locator;
  readonly stateBreakdownHeading: Locator;

  constructor(page: Page) {
    this.page = page;
    this.heading = page.getByRole('heading', { name: /Analytics & Recovery/i });
    this.refreshButton = page.getByRole('button', { name: 'Refresh Analytics' });
    this.tokenBudgetBar = page.getByRole('progressbar', { name: 'LLM Monthly Token Budget' });
    this.slaUrgencyHeading = page.getByRole('heading', { name: 'SLA Urgency Summary' });
    this.stateBreakdownHeading = page.getByRole('heading', { name: 'State Breakdown' });
  }
}
