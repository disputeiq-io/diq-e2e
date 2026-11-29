import { expect, test } from '../fixtures/appFixture';
import { PolicyRulebookPage } from '../pages/PolicyRulebookPage';
import { SidebarPage } from '../pages/SidebarPage';

test.describe('Policy Rulebook Search and Tenant Playbook Ingest (Option 1)', () => {
  test('searches hybrid RAG chunks and ingests a tenant playbook via collapsible drawer', async ({
    appPage,
  }) => {
    const sidebar = new SidebarPage(appPage);
    const rulebook = new PolicyRulebookPage(appPage);
    const ruleCode = `PLAYBOOK-E2E-${String(Date.now()).slice(-5)}`;

    await sidebar.navigateTo(/Policy Rulebook/i);
    await expect(rulebook.submitIngestButton).toBeHidden();

    await rulebook.reasonFilter.selectOption('10.4-CARD-ABSENT-FRAUD');
    await rulebook.searchButton.click();
    await expect(appPage.getByText(/RULE-VISA-10\.4-CE30/).first()).toBeVisible();

    await rulebook.toggleIngestButton.click();
    await rulebook.newRuleCodeInput.fill(ruleCode);
    await rulebook.newTitleInput.fill('E2E Playbook Verification Rule');
    await rulebook.submitIngestButton.click();

    await expect(appPage.getByText(new RegExp(`\\[${ruleCode}\\]`))).toBeVisible();
  });
});
