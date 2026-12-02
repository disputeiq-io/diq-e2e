import type { Locator, Page, Response } from '@playwright/test';

import { expect, test } from '../fixtures/appFixture';
import { AiTriagePage } from '../pages/AiTriagePage';
import { EvidenceIdpPage } from '../pages/EvidenceIdpPage';
import { FileDisputePage } from '../pages/FileDisputePage';
import { QualityLabPage } from '../pages/QualityLabPage';
import { QueuePage } from '../pages/QueuePage';
import { SidebarPage } from '../pages/SidebarPage';

const OFFLINE_SEED_MODE = process.env.E2E_OFFLINE_SEED === '1';

interface DisputeSummary {
  readonly id?: string;
  readonly externalReference?: string;
}

interface DisputeListPayload {
  readonly items?: readonly DisputeSummary[];
  readonly nextCursor?: string | null;
  readonly hasMore?: boolean;
  readonly totalCount?: number;
}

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

test.describe('Cursor Pagination, Server Search, and Persisted Review Audit', () => {
  test('loads keyset cursor page 1, appends unique page 2 on scroll, and searches past page 1 on server', async ({
    appPage,
  }) => {
    if (OFFLINE_SEED_MODE) {
      test.skip(true, 'Requires live Postgres keyset cursor backend');
    }

    const sidebar = new SidebarPage(appPage);
    const queue = new QueuePage(appPage);
    const qualityLab = new QualityLabPage(appPage);

    const probeInitialRes = await appPage.request.get('/api/v1/disputes?limit=25', {
      headers: { Authorization: 'Bearer dev-token-alpha' },
    });
    expect(probeInitialRes.ok()).toBe(true);
    let page1Meta = (await probeInitialRes.json()) as DisputeListPayload;

    if ((page1Meta.totalCount ?? 0) <= 25) {
      await sidebar.navigateTo(/Quality & Resilience Lab/i);
      await qualityLab.stormTab.click();
      await qualityLab.uniqueDisputesInput.fill('26');
      await qualityLab.retriesPerDisputeInput.fill('1');

      const [stormRes, refreshedQueueRes] = await Promise.all([
        appPage.waitForResponse(
          (res) =>
            res.url().includes('/api/v1/simulator/duplicate-storm') &&
            res.request().method() === 'POST',
        ),
        appPage.waitForResponse(
          (res) =>
            res.url().includes('/api/v1/disputes') &&
            res.url().includes('limit=25') &&
            res.request().method() === 'GET',
        ),
        qualityLab.launchStormButton.click(),
      ]);
      expect(stormRes.status()).toBe(200);
      expect(refreshedQueueRes.ok()).toBe(true);
      await waitForReactCommit(appPage);

      await sidebar.navigateTo(/Triage Queue/i);
      const probeAfterStormRes = await appPage.request.get('/api/v1/disputes?limit=25', {
        headers: { Authorization: 'Bearer dev-token-alpha' },
      });
      expect(probeAfterStormRes.ok()).toBe(true);
      page1Meta = (await probeAfterStormRes.json()) as DisputeListPayload;
    }

    const totalCount = page1Meta.totalCount ?? 0;
    expect(totalCount).toBeGreaterThan(25);
    expect(page1Meta.hasMore).toBe(true);
    expect(page1Meta.nextCursor).toBeTruthy();
    expect((page1Meta.items ?? []).length).toBe(25);

    const tableFooter = appPage.locator('.diq-table-footer');
    await expect(tableFooter).toContainText(`Showing 25 of ${String(totalCount)} cases`);

    const rows = appPage.locator('tbody tr');
    await expect(rows).toHaveCount(25);
    const initialRefs = await appPage.locator('tbody tr td:first-child button').allInnerTexts();
    expect(initialRefs).toHaveLength(25);

    const [page2Response] = await Promise.all([
      appPage.waitForResponse(
        (res) =>
          res.url().includes('/api/v1/disputes') &&
          res.url().includes('cursor=') &&
          res.request().method() === 'GET',
      ),
      appPage.locator('.diq-table-scroll').evaluate((el) => {
        el.scrollTop = el.scrollHeight;
      }),
    ]);
    expect(
      page2Response.ok(),
      `Expected GET /api/v1/disputes?cursor=... to succeed, got HTTP ${String(page2Response.status())}`,
    ).toBe(true);

    const page2Payload = (await page2Response.json()) as DisputeListPayload;
    const page2Items = page2Payload.items ?? [];
    expect(page2Items.length).toBeGreaterThan(0);
    await waitForReactCommit(appPage);

    const expectedAfterPage2 = Math.min(25 + page2Items.length, totalCount);
    await expect(rows).toHaveCount(expectedAfterPage2);
    const newCount = await rows.count();
    expect(newCount).toBeGreaterThan(25);
    await expect(tableFooter).toContainText(
      `Showing ${String(newCount)} of ${String(totalCount)} cases`,
    );

    const allRefs = await appPage.locator('tbody tr td:first-child button').allInnerTexts();
    expect(allRefs).toHaveLength(newCount);
    expect(new Set(allRefs).size).toBe(allRefs.length);

    const seedProbeRes = await appPage.request.get('/api/v1/disputes?q=CloudScale', {
      headers: { Authorization: 'Bearer dev-token-alpha' },
    });
    expect(seedProbeRes.ok()).toBe(true);
    const seedProbePayload = (await seedProbeRes.json()) as DisputeListPayload;
    const pastPage1Ref = seedProbePayload.items?.[0]?.externalReference ?? 'VROL-DEMO-2026-1001';
    expect(initialRefs).not.toContain(pastPage1Ref);

    const [searchResponse] = await Promise.all([
      appPage.waitForResponse(
        (res) =>
          res.url().includes('/api/v1/disputes') &&
          res.url().includes(`q=${pastPage1Ref}`) &&
          res.request().method() === 'GET',
      ),
      queue.search(pastPage1Ref),
    ]);
    expect(
      searchResponse.ok(),
      `Expected server search GET /api/v1/disputes?q=${pastPage1Ref} to succeed, got HTTP ${String(searchResponse.status())}`,
    ).toBe(true);
    await expect(queue.disputeButton(pastPage1Ref)).toBeVisible();
  });

  test('persists analyst draft-diff, PAN scrubbing, and review audit across hard reload', async ({
    appPage,
  }) => {
    test.slow();

    if (OFFLINE_SEED_MODE) {
      test.skip(true, 'Requires live Postgres recommendation_review persistence');
    }

    const sidebar = new SidebarPage(appPage);
    const queue = new QueuePage(appPage);
    const fileDispute = new FileDisputePage(appPage);
    const evidenceIdp = new EvidenceIdpPage(appPage);
    const aiTriage = new AiTriagePage(appPage);

    const uniqueSuffix = String(Date.now()).slice(-6);
    const caseRef = `E2E-REV-${uniqueSuffix}`;
    const persistTag = `PERSIST-TAG-${uniqueSuffix}`;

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
    const createdPayload = (await createRes!.json()) as { readonly id?: string };
    const caseUuid = createdPayload.id ?? '';
    expect(caseUuid).not.toBe('');
    await waitForReactCommit(appPage);

    await expect(appPage).toHaveURL(/\/queue$/);

    const [searchCaseRes] = await Promise.all([
      appPage.waitForResponse(
        (res) =>
          res.url().includes('/api/v1/disputes') &&
          res.url().includes(`q=${caseRef}`) &&
          res.request().method() === 'GET',
      ),
      queue.search(caseRef),
    ]);
    expect(searchCaseRes.ok()).toBe(true);
    await expect(queue.disputeButton(caseRef)).toBeVisible();
    await queue.disputeButton(caseRef).click();
    await queue.openEvidenceIdpButton.click();

    await expect(appPage).toHaveURL(new RegExp(`/cases/${caseUuid}/evidence$`));
    await evidenceIdp.loadSampleReceiptButton.click();
    await expect(evidenceIdp.rawTextInput).toHaveValue(/4111-1111-1111-1111/);

    const extractRes = await clickAndAwaitApi(
      appPage,
      evidenceIdp.extractButton,
      '/api/v1/documents/extract',
      'POST',
    );
    await extractRes!.json();
    await waitForReactCommit(appPage);
    await expect(appPage.locator('article', { hasText: '****-****-****-1111' }).first()).toBeVisible();

    await sidebar.navigateTo(/AI Triage & Copilot/i);
    await expect(appPage).toHaveURL(new RegExp(`/cases/${caseUuid}/ai-triage$`));

    await clickAndAwaitApi(appPage, aiTriage.runTriageButton, '/api/v1/agent/triage', 'POST');
    await expect(appPage.getByText(/Decision: RECOMMEND_REPRESENTMENT/)).toBeVisible();
    await expect(sidebar.lifecycleStepper).toContainText('Current State: AWAITING_REVIEW');

    await aiTriage.draftEditor.fill(
      `Edited draft ${persistTag} citing [RULE-VISA-13.1] for ${caseRef} on card 4111-1111-1111-1111.`,
    );
    await expect(appPage.getByText('Edited by Analyst (Diff Captured)')).toBeVisible();

    const [reviewRes, patchRes] = await Promise.all([
      appPage.waitForResponse(
        (res) =>
          res.url().includes('/api/v1/agent/recommendations/') &&
          res.url().includes('/review') &&
          res.request().method() === 'POST',
      ),
      appPage.waitForResponse(
        (res) =>
          res.url().includes(`/api/v1/disputes/${caseUuid}/state`) &&
          res.request().method() === 'PATCH',
      ),
      aiTriage.approveButton.click(),
    ]);
    expect(
      reviewRes.status(),
      `Expected POST .../review to return 201, got HTTP ${String(reviewRes.status())}`,
    ).toBe(201);
    expect(
      patchRes.ok(),
      `Expected PATCH /api/v1/disputes/${caseUuid}/state to succeed, got HTTP ${String(patchRes.status())}`,
    ).toBe(true);
    await waitForReactCommit(appPage);

    const auditBanner = appPage
      .locator('div', { hasText: 'Analyst Decision & Feedback Audit:' })
      .filter({ hasText: 'EDITED_BY_ANALYST' })
      .last();
    await expect(auditBanner).toBeVisible();
    await expect(auditBanner).toContainText('Draft Edited: Yes');
    await expect(auditBanner).toContainText('Reviewer: analyst.alpha@issuer-alpha.example');
    await expect(sidebar.lifecycleStepper).toContainText('Current State: RESPONDED');

    const triageUrl = appPage.url();
    expect(triageUrl).toMatch(new RegExp(`/cases/${caseUuid}/ai-triage$`));

    const [reloadedRecRes] = await Promise.all([
      appPage.waitForResponse(
        (res) =>
          res.url().includes(`/api/v1/agent/recommendations?caseId=${caseUuid}`) &&
          res.request().method() === 'GET',
      ),
      appPage.reload(),
    ]);
    expect(
      reloadedRecRes.ok(),
      `Expected reloaded GET /api/v1/agent/recommendations?caseId=${caseUuid} to succeed, got HTTP ${String(reloadedRecRes.status())}`,
    ).toBe(true);
    await waitForReactCommit(appPage);

    await expect(appPage).toHaveURL(triageUrl);
    await expect(sidebar.lifecycleStepper).toContainText('Current State: RESPONDED');
    await expect(auditBanner).toBeVisible();
    await expect(auditBanner).toContainText('EDITED_BY_ANALYST');
    await expect(auditBanner).toContainText('Draft Edited: Yes');
    await expect(auditBanner).toContainText('Reviewer: analyst.alpha@issuer-alpha.example');
    await expect(aiTriage.draftEditor).toHaveValue(new RegExp(persistTag));
    await expect(aiTriage.draftEditor).toHaveValue(/\*\*\*\*-\*\*\*\*-\*\*\*\*-1111/);
    await expect(aiTriage.draftEditor).not.toHaveValue(/4111-1111-1111-1111/);
  });
});
