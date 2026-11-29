import type { Locator, Page } from '@playwright/test';

export class FileDisputePage {
  readonly page: Page;
  readonly presetSelect: Locator;
  readonly externalReferenceInput: Locator;
  readonly cardNetworkInput: Locator;
  readonly reasonCodeSelect: Locator;
  readonly amountCentsInput: Locator;
  readonly merchantNameInput: Locator;
  readonly cardholderClaimInput: Locator;
  readonly submitButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.presetSelect = page.getByLabel('Load Sample Preset');
    this.externalReferenceInput = page.getByLabel('External Reference');
    this.cardNetworkInput = page.getByLabel('Card Network');
    this.reasonCodeSelect = page.getByLabel('Reason Code');
    this.amountCentsInput = page.getByLabel('Amount (cents)');
    this.merchantNameInput = page.getByLabel('Merchant Name');
    this.cardholderClaimInput = page.getByLabel('Cardholder Claim');
    this.submitButton = page.getByRole('button', { name: 'Submit Dispute' });
  }
}
