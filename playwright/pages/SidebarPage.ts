import type { Locator, Page } from '@playwright/test';

export class SidebarPage {
  readonly page: Page;
  readonly aside: Locator;
  readonly heading: Locator;
  readonly drawerToggle: Locator;
  readonly nav: Locator;
  readonly tenantSelect: Locator;
  readonly roleSelect: Locator;
  readonly themeGroup: Locator;
  readonly caseSelect: Locator;
  readonly mtlsBadge: Locator;
  readonly lifecycleStepper: Locator;
  readonly markWonButton: Locator;
  readonly markLostButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.aside = page.locator('aside.diq-sidebar');
    this.heading = page.getByRole('heading', { name: 'DisputeIQ' });
    this.drawerToggle = page.getByRole('button', { name: 'Toggle workspace navigation' });
    this.nav = page.getByRole('navigation', { name: 'Primary Workspace Navigation' });
    this.tenantSelect = page.getByLabel('Active Tenant');
    this.roleSelect = page.locator('#role-select');
    this.themeGroup = page.getByRole('group', { name: 'Color Theme' });
    this.caseSelect = page.getByLabel('Active Case Context');
    this.mtlsBadge = page.getByRole('status');
    this.lifecycleStepper = page.getByRole('region', { name: 'Case Lifecycle Stepper' });
    this.markWonButton = this.lifecycleStepper.getByRole('button', { name: 'Mark WON' });
    this.markLostButton = this.lifecycleStepper.getByRole('button', { name: 'Mark LOST' });
  }

  async navigateTo(labelPattern: RegExp | string): Promise<void> {
    await this.nav.getByRole('button', { name: labelPattern }).click();
  }

  async selectTenant(tenantId: string): Promise<void> {
    await this.tenantSelect.selectOption(tenantId);
  }
}
