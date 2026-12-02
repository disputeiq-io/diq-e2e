import type { Locator, Page } from '@playwright/test';

export class SidebarPage {
  readonly page: Page;
  readonly nav: Locator;
  readonly tenantSelect: Locator;
  readonly caseSelect: Locator;
  readonly mtlsBadge: Locator;
  readonly lifecycleStepper: Locator;
  readonly markWonButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.nav = page.getByRole('navigation', { name: 'Primary Workspace Navigation' });
    this.tenantSelect = page.getByLabel('Active Tenant');
    this.caseSelect = page.getByLabel('Active Case Context');
    this.mtlsBadge = page.getByRole('status');
    this.lifecycleStepper = page.getByRole('region', { name: 'Case Lifecycle Stepper' });
    this.markWonButton = this.lifecycleStepper.getByRole('button', { name: 'Mark WON' });
  }

  async navigateTo(labelPattern: RegExp | string): Promise<void> {
    await this.nav.getByRole('button', { name: labelPattern }).click();
  }

  async selectTenant(tenantId: string): Promise<void> {
    await this.tenantSelect.selectOption(tenantId);
  }
}
