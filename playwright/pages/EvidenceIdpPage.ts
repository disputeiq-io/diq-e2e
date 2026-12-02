import type { Locator, Page } from '@playwright/test';

export class EvidenceIdpPage {
  readonly page: Page;
  readonly presetSelect: Locator;
  readonly loadSampleReceiptButton: Locator;
  readonly docTypeSelect: Locator;
  readonly fileNameInput: Locator;
  readonly rawTextInput: Locator;
  readonly fileUploadInput: Locator;
  readonly checklistSection: Locator;
  readonly extractButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.presetSelect = page.getByLabel('Load Sample Document');
    this.loadSampleReceiptButton = page.getByRole('button', { name: 'Load Sample Receipt' });
    this.docTypeSelect = page.getByLabel('Document Type');
    this.fileNameInput = page.getByLabel('File Name');
    this.rawTextInput = page.getByLabel(/Raw Receipt \/ Evidence Text/i);
    this.fileUploadInput = page.locator('#evidence-file-upload');
    this.checklistSection = page.getByRole('region', { name: 'Evidence Completeness Checklist' });
    this.extractButton = page.getByRole('button', { name: 'Extract & Redact Evidence' });
  }

  redactedArticle(maskFragment: string): Locator {
    return this.page.locator('article', { hasText: maskFragment }).first();
  }
}
