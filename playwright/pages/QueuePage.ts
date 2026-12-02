import type { Locator, Page } from '@playwright/test';

export class QueuePage {
  readonly page: Page;
  readonly statusFilter: Locator;
  readonly searchInput: Locator;
  readonly fileNewDisputeButton: Locator;
  readonly openEvidenceIdpButton: Locator;
  readonly scrollContainer: Locator;
  readonly tableFooter: Locator;
  readonly tableRows: Locator;
  readonly rowRefButtons: Locator;
  readonly slaPills: Locator;
  readonly amountHeader: Locator;
  readonly amountSortButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.statusFilter = page.getByLabel('Filter by Status');
    this.searchInput = page.getByLabel('Search Queue');
    this.fileNewDisputeButton = page.getByRole('button', { name: '+ File New Dispute' });
    this.openEvidenceIdpButton = page.getByRole('button', { name: /Open Evidence IDP/i });
    this.scrollContainer = page.locator('.diq-table-scroll');
    this.tableFooter = page.locator('.diq-table-footer');
    this.tableRows = page.locator('tbody tr');
    this.rowRefButtons = page.locator('tbody tr td:first-child button');
    this.slaPills = page.locator('.diq-sla-pill');
    this.amountHeader = page.locator('th[aria-sort]', { hasText: 'Amount' });
    this.amountSortButton = this.amountHeader.getByRole('button', { name: /Amount/i });
  }

  disputeButton(externalReference: string | RegExp): Locator {
    return this.page.getByRole('button', { name: externalReference });
  }

  async filterByStatus(status: string): Promise<void> {
    await this.statusFilter.selectOption(status);
  }

  async search(query: string): Promise<void> {
    await this.searchInput.fill(query);
  }

  async reviewDispute(externalReference: string): Promise<void> {
    const row = this.page.locator('tbody tr', { hasText: externalReference });
    await row.getByRole('button', { name: 'Review Case' }).click();
  }
}
