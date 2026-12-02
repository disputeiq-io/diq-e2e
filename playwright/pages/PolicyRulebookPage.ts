import type { Locator, Page } from '@playwright/test';

export class PolicyRulebookPage {
  readonly page: Page;
  readonly searchInput: Locator;
  readonly reasonFilter: Locator;
  readonly searchButton: Locator;
  readonly toggleIngestButton: Locator;
  readonly newRuleCodeInput: Locator;
  readonly newReasonCodeInput: Locator;
  readonly newTitleInput: Locator;
  readonly newContentInput: Locator;
  readonly submitIngestButton: Locator;
  readonly ruleCards: Locator;

  constructor(page: Page) {
    this.page = page;
    this.searchInput = page.getByLabel('Hybrid Retrieval Query');
    this.reasonFilter = page.getByLabel('Reason Code Filter');
    this.searchButton = page.getByRole('button', { name: 'Search Rulebook' });
    this.toggleIngestButton = page.getByRole('button', { name: /\+ Ingest Tenant Playbook/i });
    this.newRuleCodeInput = page.getByLabel('Rule Code');
    this.newReasonCodeInput = page.getByLabel('Reason Code');
    this.newTitleInput = page.getByLabel('Policy Title');
    this.newContentInput = page.getByLabel('Policy Content');
    this.submitIngestButton = page.getByRole('button', { name: 'Ingest Tenant Policy Chunk' });
    this.ruleCards = page.locator('.diq-rulebook-grid article');
  }
}
