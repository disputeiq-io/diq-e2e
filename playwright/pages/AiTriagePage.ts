import type { Locator, Page } from '@playwright/test';

export class AiTriagePage {
  readonly page: Page;
  readonly triageTab: Locator;
  readonly copilotTab: Locator;
  readonly runTriageButton: Locator;
  readonly draftEditor: Locator;
  readonly advanceToReviewButton: Locator;
  readonly approveButton: Locator;
  readonly acceptLiabilityButton: Locator;
  readonly citationsDisclosure: Locator;
  readonly traceDisclosure: Locator;
  readonly copilotInput: Locator;
  readonly askCopilotButton: Locator;
  readonly editedDiffBadge: Locator;
  readonly auditBanner: Locator;
  readonly downloadNetworkJsonButton: Locator;
  readonly downloadPdfPacketButton: Locator;
  readonly promoteReviewButton: Locator;
  readonly promotedReviewButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.triageTab = page.getByRole('tab', { name: /Triage & Draft Review/i });
    this.copilotTab = page.getByRole('tab', { name: /Case Copilot/i });
    this.runTriageButton = page.getByRole('button', { name: /Run LangGraph4j Triage/i });
    this.draftEditor = page.getByLabel(/Grounded Representment Package/i);
    this.advanceToReviewButton = page.getByRole('button', {
      name: 'Advance Case to Awaiting Review',
    });
    this.approveButton = page.getByRole('button', { name: 'Approve & Submit Representment' });
    this.acceptLiabilityButton = page.getByRole('button', { name: 'Accept Liability' });
    this.citationsDisclosure = page.locator('details summary', { hasText: /Policy Citations/i });
    this.traceDisclosure = page.locator('details summary', {
      hasText: /LangGraph4j 6-Node Execution Trace/i,
    });
    this.copilotInput = page.getByLabel('Ask Case Copilot');
    this.askCopilotButton = page.getByRole('button', { name: 'Ask Copilot' });
    this.editedDiffBadge = page.getByText('Edited by Analyst (Diff Captured)');
    this.auditBanner = page
      .locator('div', { hasText: 'Analyst Decision & Feedback Audit:' })
      .filter({ hasText: /EDITED_BY_ANALYST|ACCEPTED_AS_IS|REJECTED_LIABILITY_ACCEPTED/ })
      .last();
    this.downloadNetworkJsonButton = page.getByRole('button', { name: 'Download Network JSON' });
    this.downloadPdfPacketButton = page.getByRole('button', { name: 'Download PDF Packet' });
    this.promoteReviewButton = page.getByRole('button', { name: 'Promote Review to Rulebook' });
    this.promotedReviewButton = page.getByRole('button', { name: 'Promoted to Rulebook' });
  }

  decisionLabel(decision: string): Locator {
    return this.page.getByText(new RegExp(`Decision: ${decision}`));
  }
}
