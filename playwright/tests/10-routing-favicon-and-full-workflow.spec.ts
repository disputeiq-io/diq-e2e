import type { Locator, Page, Response } from '@playwright/test';

import { expect, test } from '../fixtures/appFixture';
import { AiTriagePage } from '../pages/AiTriagePage';
import { EvidenceIdpPage } from '../pages/EvidenceIdpPage';
import { EventsDlqPage } from '../pages/EventsDlqPage';
import { FileDisputePage } from '../pages/FileDisputePage';
import { PolicyRulebookPage } from '../pages/PolicyRulebookPage';
import { QualityLabPage } from '../pages/QualityLabPage';
import { QueuePage } from '../pages/QueuePage';
import { SidebarPage } from '../pages/SidebarPage';

const OFFLINE_SEED_MODE = process.env.E2E_OFFLINE_SEED === '1';
const SEEDED_ALPHA_FIRST_CASE_ID = 'a1000001-0000-4000-8000-000000000001';

async function clickAndAwaitApi(
  page: Page,
  trigger: Locator,
  urlSubstring: string,
  method: 'POST' | 'PATCH',
): Promise<Response | null> {
  if (OFFLINE_SEED_MODE) {
    await trigger.click();
    return null;
  }
  const [response] = await Promise.all([
    page.waitForResponse(
      (res) => res.url().includes(urlSubstring) && res.request().method() === method,
    ),
    trigger.click(),
  ]);
  expect(
    response.ok(),
    `Expected ${method} ${urlSubstring} to succeed, got HTTP ${String(response.status())}`,
  ).toBe(true);
  return response;
}

async function waitForReactCommit(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            resolve();
          });
        });
      }),
  );
}

test.describe('Routing, Favicon, and Full Analyst Workflow', () => {
  test('serves SVG favicon and preserves multi-page URLs across sidebar nav, deep links, Back/Forward, and hard reload', async ({
    appPage,
  }) => {
    const sidebar = new SidebarPage(appPage);
    const rulebook = new PolicyRulebookPage(appPage);
    const qualityLab = new QualityLabPage(appPage);

    const faviconRes = await appPage.request.get('/favicon.svg');
    expect(faviconRes.status()).toBe(200);
    expect(faviconRes.headers()['content-type'] ?? '').toMatch(/svg/);
    const faviconBody = await faviconRes.text();
    expect(faviconBody).toContain('<svg');

    await expect(appPage.locator('link[rel="icon"]')).toHaveAttribute('href', '/favicon.svg');

    await expect(appPage).toHaveURL(/\/queue$/);
    await expect(appPage).toHaveTitle(/Triage Queue/);

    await sidebar.navigateTo(/File Dispute/i);
    await expect(appPage).toHaveURL(/\/file-dispute$/);
    await expect(appPage).toHaveTitle(/File Dispute/);

    await sidebar.navigateTo(/Evidence IDP Lab/i);
    await expect(appPage).toHaveURL(/\/cases\/[^/]+\/evidence$/);
    await expect(appPage).toHaveTitle(/Evidence IDP Lab/);
    const evidenceCaseMatch = /\/cases\/([^/]+)\/evidence$/.exec(appPage.url());
    const activeCaseId = evidenceCaseMatch?.[1] ?? '';
    expect(activeCaseId).not.toBe('');

    await sidebar.navigateTo(/Events & DLQ/i);
    await expect(appPage).toHaveURL(new RegExp(`/cases/${activeCaseId}/events$`));
    await expect(appPage).toHaveTitle(/Events & DLQ/);

    await sidebar.navigateTo(/AI Triage & Copilot/i);
    await expect(appPage).toHaveURL(new RegExp(`/cases/${activeCaseId}/ai-triage$`));
    await expect(appPage).toHaveTitle(/AI Triage & Copilot/);

    await sidebar.navigateTo(/Policy Rulebook/i);
    await expect(appPage).toHaveURL(/\/policy-rulebook$/);
    await expect(appPage).toHaveTitle(/Policy Rulebook/);

    await sidebar.navigateTo(/Quality & Resilience Lab/i);
    await expect(appPage).toHaveURL(/\/quality-lab$/);
    await expect(appPage).toHaveTitle(/Quality & Resilience Lab/);

    await appPage.goBack();
    await expect(appPage).toHaveURL(/\/policy-rulebook$/);
    await expect(appPage.getByRole('heading', { name: /Policy Rulebook/i })).toBeVisible();

    await appPage.goForward();
    await expect(appPage).toHaveURL(/\/quality-lab$/);
    await expect(qualityLab.evalsTab).toBeVisible();

    await appPage.goBack();
    await expect(appPage).toHaveURL(/\/policy-rulebook$/);
    await appPage.reload();
    await expect(appPage).toHaveURL(/\/policy-rulebook$/);
    await expect(rulebook.searchInput).toBeVisible();
    await expect(rulebook.searchButton).toBeVisible();

    // Direct cold deep-link navigation to case-scoped Evidence route
    await appPage.goto(`/cases/${activeCaseId}/evidence`);
    await expect(appPage).toHaveURL(new RegExp(`/cases/${activeCaseId}/evidence$`));
    await expect(appPage).toHaveTitle(/Evidence IDP Lab/);
    await expect(appPage.getByLabel('Load Sample Document')).toBeVisible();
  });

  test('completes continuous end-to-end analyst UI workflow from filing through settlement, events, rulebook, and quality lab', async ({
    appPage,
  }) => {
    test.slow();

    const sidebar = new SidebarPage(appPage);
    const queue = new QueuePage(appPage);
    const fileDispute = new FileDisputePage(appPage);
    const evidenceIdp = new EvidenceIdpPage(appPage);
    const aiTriage = new AiTriagePage(appPage);
    const eventsDlq = new EventsDlqPage(appPage);
    const rulebook = new PolicyRulebookPage(appPage);
    const qualityLab = new QualityLabPage(appPage);

    const caseRef = `E2E-FLOW-${String(Date.now()).slice(-6)}`;

    // Stage A: File Dispute
    await queue.fileNewDisputeButton.click();
    await expect(appPage).toHaveURL(/\/file-dispute$/);
    await fileDispute.presetSelect.selectOption('1');
    await fileDispute.externalReferenceInput.fill(caseRef);

    const createRes = await clickAndAwaitApi(
      appPage,
      fileDispute.submitButton,
      '/api/v1/disputes',
      'POST',
    );
    let persistedCaseId: string | null = null;
    if (createRes !== null) {
      const createdPayload = (await createRes.json()) as { readonly id?: string };
      persistedCaseId = createdPayload.id ?? null;
      await waitForReactCommit(appPage);
    }

    await expect(appPage).toHaveURL(/\/queue$/);
    await expect(queue.disputeButton(caseRef)).toBeVisible();

    // Stage B: Select Case & Evidence IDP
    await queue.search(caseRef);
    await queue.disputeButton(caseRef).click();
    await queue.openEvidenceIdpButton.click();

    await expect(appPage).toHaveURL(/\/cases\/[^/]+\/evidence$/);
    const caseUrlMatch = /\/cases\/([^/]+)\/evidence$/.exec(appPage.url());
    expect(caseUrlMatch).not.toBeNull();
    const caseUuid = persistedCaseId ?? caseUrlMatch?.[1] ?? '';
    expect(caseUuid).not.toBe('');
    await expect(appPage).toHaveURL(new RegExp(`/cases/${caseUuid}/evidence$`));

    await evidenceIdp.loadSampleReceiptButton.click();
    await expect(evidenceIdp.rawTextInput).toHaveValue(/4111-1111-1111-1111/);

    const extractRes = await clickAndAwaitApi(
      appPage,
      evidenceIdp.extractButton,
      '/api/v1/documents/extract',
      'POST',
    );
    if (extractRes !== null) {
      await extractRes.json();
      await waitForReactCommit(appPage);
    }

    const maskedArticle = appPage.locator('article', { hasText: '****-****-****-1111' }).first();
    await expect(maskedArticle).toBeVisible();
    await expect(appPage.getByText('4111-1111-1111-1111')).toHaveCount(0);

    await maskedArticle.getByText('Show Redacted Text').click();
    await expect(maskedArticle.locator('details[open] pre')).toContainText('****-****-****-1111');

    // Stage C: AI Triage, Draft Edit, Human Approval & Case Copilot
    await sidebar.navigateTo(/AI Triage & Copilot/i);
    await expect(appPage).toHaveURL(new RegExp(`/cases/${caseUuid}/ai-triage$`));

    await clickAndAwaitApi(appPage, aiTriage.runTriageButton, '/api/v1/agent/triage', 'POST');
    await expect(appPage.getByText(/Decision: RECOMMEND_REPRESENTMENT/)).toBeVisible();
    await expect(sidebar.lifecycleStepper).toContainText('Current State: AWAITING_REVIEW');

    await aiTriage.draftEditor.fill(
      `Analyst representment rebuttal for ${caseRef} citing [RULE-VISA-13.1] with signed carrier POD.`,
    );
    await expect(appPage.getByText('Edited by Analyst (Diff Captured)')).toBeVisible();

    await clickAndAwaitApi(
      appPage,
      aiTriage.approveButton,
      `/api/v1/disputes/${caseUuid}/state`,
      'PATCH',
    );
    await expect(sidebar.lifecycleStepper).toContainText('Current State: RESPONDED');
    await expect(appPage.getByText(/EDITED_BY_ANALYST/)).toBeVisible();

    await aiTriage.copilotTab.click();
    await aiTriage.copilotInput.fill('Summarize the compelling evidence and policy rules cited.');
    await aiTriage.askCopilotButton.click();
    const copilotArticle = appPage.locator('article', { hasText: 'DisputeIQ Case Copilot' }).first();
    await expect(copilotArticle).toBeVisible();
    await expect(copilotArticle).toContainText(/Groundedness:/i);

    // Stage D: Lifecycle Settlement & Hard Reload Persistence
    await clickAndAwaitApi(
      appPage,
      sidebar.markWonButton,
      `/api/v1/disputes/${caseUuid}/state`,
      'PATCH',
    );
    await expect(sidebar.lifecycleStepper).toContainText('Current State: WON');

    await appPage.reload();
    const activeCaseAfterReload = OFFLINE_SEED_MODE ? SEEDED_ALPHA_FIRST_CASE_ID : caseUuid;
    await expect(appPage).toHaveURL(new RegExp(`/cases/${activeCaseAfterReload}/ai-triage$`));
    if (!OFFLINE_SEED_MODE) {
      await expect(sidebar.lifecycleStepper).toContainText('Current State: WON');
    }

    // Stage E: Events & DLQ
    await sidebar.navigateTo(/Events & DLQ/i);
    await expect(appPage).toHaveURL(new RegExp(`/cases/${activeCaseAfterReload}/events$`));
    await expect(eventsDlq.liveTimelineTab).toHaveAttribute('aria-selected', 'true');
    await expect(appPage.locator('ul li').first()).toBeVisible();

    await eventsDlq.sendLiveNotificationButton.click();
    await expect(appPage.getByText(/Live SSE alert dispatched/i).first()).toBeVisible();

    await eventsDlq.outboxTab.click();
    await expect(appPage.getByRole('heading', { name: /Transactional Outbox/i })).toBeVisible();
    await expect(appPage.locator('ul li').first()).toBeVisible();

    await eventsDlq.dlqTab.click();
    const simulateDlqRes = await clickAndAwaitApi(
      appPage,
      eventsDlq.simulateFailureButton,
      '/api/v1/notifications/events',
      'POST',
    );
    let persistedDlqId: string | null = null;
    if (simulateDlqRes !== null) {
      const dlqPayload = (await simulateDlqRes.json()) as {
        readonly dlq?: { readonly dlqId?: string };
      };
      persistedDlqId = dlqPayload.dlq?.dlqId ?? null;
      await waitForReactCommit(appPage);
    }
    await expect(eventsDlq.replayButtons.first()).toBeVisible();

    const replayPath =
      persistedDlqId !== null
        ? `/api/v1/notifications/dlq/${persistedDlqId}/replay`
        : '/api/v1/notifications/dlq/';
    await clickAndAwaitApi(appPage, eventsDlq.replayButtons.first(), replayPath, 'POST');

    await eventsDlq.liveTimelineTab.click();
    await expect(appPage.getByText(/Replayed/i).first()).toBeVisible();

    // Stage F: Policy Rulebook & Quality Lab
    await sidebar.navigateTo(/Policy Rulebook/i);
    await expect(appPage).toHaveURL(/\/policy-rulebook$/);
    await rulebook.searchInput.fill('Visa 13.1');
    await clickAndAwaitApi(appPage, rulebook.searchButton, '/api/v1/knowledge/search', 'POST');
    await expect(rulebook.ruleCards.first()).toBeVisible();

    await sidebar.navigateTo(/Quality & Resilience Lab/i);
    await expect(appPage).toHaveURL(/\/quality-lab$/);
    await qualityLab.runEvalsButton.click();
    await expect(appPage.getByText(/^Gate: (PASSED|FAILED)$/)).toBeVisible();

    await qualityLab.stormTab.click();
    await qualityLab.uniqueDisputesInput.fill('3');
    await qualityLab.retriesPerDisputeInput.fill('3');
    await qualityLab.launchStormButton.click();

    await expect(appPage.getByText('ZERO DUPLICATES VERIFIED')).toBeVisible();
    await expect(appPage.getByText(/Distinct Case IDs Created:\s*3/)).toBeVisible();
  });
});
