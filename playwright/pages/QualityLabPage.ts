import type { Locator, Page } from '@playwright/test';

export class QualityLabPage {
  readonly page: Page;
  readonly evalsTab: Locator;
  readonly stormTab: Locator;
  readonly runEvalsButton: Locator;
  readonly includeReviewedCheckbox: Locator;
  readonly hitlCandidatesHeading: Locator;
  readonly exportEvalCandidatesButton: Locator;
  readonly refreshCandidatesButton: Locator;
  readonly uniqueDisputesInput: Locator;
  readonly retriesPerDisputeInput: Locator;
  readonly launchStormButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.evalsTab = page.getByRole('tab', { name: /Golden AI Eval Gate/i });
    this.stormTab = page.getByRole('tab', { name: /Duplicate-Storm Lab/i });
    this.runEvalsButton = page.getByRole('button', { name: 'Run Golden AI Eval Suite' });
    this.includeReviewedCheckbox = page.getByLabel('Include Reviewed Tenant Cases');
    this.hitlCandidatesHeading = page.getByRole('heading', { name: 'HITL Feedback Candidates' });
    this.exportEvalCandidatesButton = page.getByRole('button', { name: 'Export Eval Candidates' });
    this.refreshCandidatesButton = page.getByRole('button', { name: 'Refresh Candidates' });
    this.uniqueDisputesInput = page.getByLabel('Unique Disputes');
    this.retriesPerDisputeInput = page.getByLabel('Retries / Dispute');
    this.launchStormButton = page.getByRole('button', { name: 'Launch Duplicate Storm' });
  }
}
