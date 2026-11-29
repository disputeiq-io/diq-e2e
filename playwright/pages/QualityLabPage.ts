import type { Locator, Page } from '@playwright/test';

export class QualityLabPage {
  readonly page: Page;
  readonly evalsTab: Locator;
  readonly stormTab: Locator;
  readonly runEvalsButton: Locator;
  readonly uniqueDisputesInput: Locator;
  readonly retriesPerDisputeInput: Locator;
  readonly launchStormButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.evalsTab = page.getByRole('tab', { name: /Golden AI Eval Gate/i });
    this.stormTab = page.getByRole('tab', { name: /Duplicate-Storm Lab/i });
    this.runEvalsButton = page.getByRole('button', { name: 'Run Golden AI Eval Suite' });
    this.uniqueDisputesInput = page.getByLabel('Unique Disputes');
    this.retriesPerDisputeInput = page.getByLabel('Retries / Dispute');
    this.launchStormButton = page.getByRole('button', { name: 'Launch Duplicate Storm' });
  }
}
