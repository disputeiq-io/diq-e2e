import { expect, test } from '../fixtures/appFixture';
import { AiTriagePage } from '../pages/AiTriagePage';
import { FileDisputePage } from '../pages/FileDisputePage';
import { QueuePage } from '../pages/QueuePage';
import { SidebarPage } from '../pages/SidebarPage';

test.describe('AI Triage, Editable Representment Diff, and Human Decision (RESPONDED / ACCEPTED_LIABILITY)', () => {
  test('triages case, edits representment draft, submits RESPONDED, and supports Accept Liability', async ({
    appPage,
  }) => {
    const sidebar = new SidebarPage(appPage);
    const queue = new QueuePage(appPage);
    const fileDispute = new FileDisputePage(appPage);
    const aiTriage = new AiTriagePage(appPage);

    const representRef = `E2E-RESP-${String(Date.now()).slice(-6)}`;
    const acceptRef = `E2E-ACPT-${String(Date.now()).slice(-6)}`;

    // Flow A: File -> Review Case -> Run Triage -> Advance -> Edit Draft -> Approve & Submit Representment
    await sidebar.navigateTo(/File Dispute/i);
    await fileDispute.presetSelect.selectOption('1');
    await fileDispute.externalReferenceInput.fill(representRef);
    await fileDispute.submitButton.click();

    await queue.reviewDispute(representRef);
    await aiTriage.runTriageButton.click();
    await expect(appPage.getByText(/Decision: RECOMMEND_REPRESENTMENT/)).toBeVisible();

    if (await aiTriage.advanceToReviewButton.isVisible()) {
      await aiTriage.advanceToReviewButton.click();
    }
    await expect(sidebar.lifecycleStepper).toContainText('Current State: AWAITING_REVIEW');

    await aiTriage.draftEditor.fill(
      `Edited Representment Package for ${representRef} citing [RULE-VISA-13.1] with carrier POD.`,
    );
    await expect(appPage.getByText('Edited by Analyst (Diff Captured)')).toBeVisible();

    await aiTriage.approveButton.click();
    await expect(sidebar.lifecycleStepper).toContainText('Current State: RESPONDED');
    await expect(appPage.getByText(/EDITED_BY_ANALYST/)).toBeVisible();

    await aiTriage.citationsDisclosure.click();
    await expect(appPage.locator('details[open] ul')).toBeVisible();
    await aiTriage.traceDisclosure.click();
    await expect(appPage.locator('details[open] ol')).toBeVisible();

    // Flow B: File second case -> Review Case -> Run Triage -> Advance -> Accept Liability
    await sidebar.navigateTo(/File Dispute/i);
    await fileDispute.presetSelect.selectOption('2');
    await fileDispute.externalReferenceInput.fill(acceptRef);
    await fileDispute.submitButton.click();

    await queue.reviewDispute(acceptRef);
    await aiTriage.runTriageButton.click();
    if (await aiTriage.advanceToReviewButton.isVisible()) {
      await aiTriage.advanceToReviewButton.click();
    }
    await expect(sidebar.lifecycleStepper).toContainText('Current State: AWAITING_REVIEW');
    await aiTriage.acceptLiabilityButton.click();
    await expect(sidebar.lifecycleStepper).toContainText('Current State: ACCEPTED_LIABILITY');
  });
});
