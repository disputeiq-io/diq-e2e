import { clickAndAwaitApi, waitForReactCommit } from '../fixtures/apiHelpers';
import { expect, test } from '../fixtures/appFixture';
import { AiTriagePage } from '../pages/AiTriagePage';
import { EvidenceIdpPage } from '../pages/EvidenceIdpPage';
import { FileDisputePage } from '../pages/FileDisputePage';
import { QualityLabPage } from '../pages/QualityLabPage';
import { QueuePage } from '../pages/QueuePage';
import { SidebarPage } from '../pages/SidebarPage';

const OFFLINE_SEED_MODE = process.env.E2E_OFFLINE_SEED === '1';

interface DisputeListPayload {
  readonly items?: ReadonlyArray<{
    readonly id: string;
    readonly externalReference: string;
  }>;
  readonly nextCursor?: string | null;
  readonly hasMore?: boolean;
  readonly totalCount?: number;
}

test.describe('Cursor Pagination, Server Search, and Persisted Review Audit', () => {
  test.skip(
    OFFLINE_SEED_MODE,
    'Requires live Postgres keyset cursor pagination and recommendation_review persistence',
  );

  test('loads keyset cursor page 1, appends unique page 2 on scroll, and searches past page 1 on server', async ({
    appPage,
  }) => {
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

    await expect(queue.tableFooter).toContainText(`Showing 25 of ${String(totalCount)} cases`);
    await expect(queue.tableRows).toHaveCount(25);
    const initialRefs = await queue.rowRefButtons.allInnerTexts();
    expect(initialRefs).toHaveLength(25);

    const [page2Response] = await Promise.all([
      appPage.waitForResponse(
        (res) =>
          res.url().includes('/api/v1/disputes') &&
          new URL(res.url()).searchParams.has('cursor') &&
          res.request().method() === 'GET',
      ),
      queue.scrollContainer.evaluate((el) => {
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
    await expect(queue.tableRows).toHaveCount(expectedAfterPage2);
    const newCount = await queue.tableRows.count();
    expect(newCount).toBeGreaterThan(25);
    await expect(queue.tableFooter).toContainText(
      `Showing ${String(newCount)} of ${String(totalCount)} cases`,
    );

    const allRefs = await queue.rowRefButtons.allInnerTexts();
    expect(allRefs).toHaveLength(newCount);
    expect(new Set(allRefs).size).toBe(allRefs.length);

    const pastPage1Ref =
      page2Items.find((item) => !initialRefs.includes(item.externalReference))?.externalReference ??
      '';
    expect(pastPage1Ref).not.toBe('');

    // Reload /queue to reset browser state strictly to page 1 (25 rows) before verifying server search
    const [reloadPage1Res] = await Promise.all([
      appPage.waitForResponse(
        (res) =>
          res.url().includes('/api/v1/disputes') &&
          new URL(res.url()).searchParams.get('limit') === '25' &&
          !new URL(res.url()).searchParams.has('cursor') &&
          res.request().method() === 'GET',
      ),
      appPage.reload(),
    ]);
    expect(
      reloadPage1Res.ok(),
      `Expected reload GET /api/v1/disputes?limit=25 to succeed, got HTTP ${String(reloadPage1Res.status())}`,
    ).toBe(true);
    await waitForReactCommit(appPage);
    await expect(queue.tableRows).toHaveCount(25);
    await expect(queue.disputeButton(pastPage1Ref)).toHaveCount(0);

    const [searchResponse] = await Promise.all([
      appPage.waitForResponse(
        (res) =>
          res.url().includes('/api/v1/disputes') &&
          new URL(res.url()).searchParams.get('q') === pastPage1Ref &&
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
    expect(createRes).not.toBeNull();
    if (createRes === null) {
      return;
    }
    const createdPayload = (await createRes.json()) as { readonly id?: string };
    const caseUuid = createdPayload.id ?? '';
    expect(caseUuid).not.toBe('');
    await waitForReactCommit(appPage);

    await expect(appPage).toHaveURL(/\/queue$/);

    const [searchCaseRes] = await Promise.all([
      appPage.waitForResponse(
        (res) =>
          res.url().includes('/api/v1/disputes') &&
          new URL(res.url()).searchParams.get('q') === caseRef &&
          res.request().method() === 'GET',
      ),
      queue.search(caseRef),
    ]);
    expect(
      searchCaseRes.ok(),
      `Expected server search GET /api/v1/disputes?q=${caseRef} to succeed, got HTTP ${String(searchCaseRes.status())}`,
    ).toBe(true);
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
    expect(extractRes).not.toBeNull();
    if (extractRes !== null) {
      await extractRes.json();
    }
    await waitForReactCommit(appPage);
    await expect(evidenceIdp.redactedArticle('****-****-****-1111')).toBeVisible();

    await sidebar.navigateTo(/AI Triage & Copilot/i);
    await expect(appPage).toHaveURL(new RegExp(`/cases/${caseUuid}/ai-triage$`));

    await clickAndAwaitApi(appPage, aiTriage.runTriageButton, '/api/v1/agent/triage', 'POST');
    await expect(aiTriage.decisionLabel('RECOMMEND_REPRESENTMENT')).toBeVisible();
    await expect(sidebar.lifecycleStepper).toContainText('Current State: AWAITING_REVIEW');

    await aiTriage.draftEditor.fill(
      `Edited draft ${persistTag} citing [RULE-VISA-13.1] for ${caseRef} on card 4111-1111-1111-1111.`,
    );
    await expect(aiTriage.editedDiffBadge).toBeVisible();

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

    await expect(aiTriage.auditBanner).toBeVisible();
    await expect(aiTriage.auditBanner).toContainText('EDITED_BY_ANALYST');
    await expect(aiTriage.auditBanner).toContainText('Draft Edited: Yes');
    await expect(aiTriage.auditBanner).toContainText('Reviewer: analyst.alpha@issuer-alpha.example');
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
    await expect(aiTriage.auditBanner).toBeVisible();
    await expect(aiTriage.auditBanner).toContainText('EDITED_BY_ANALYST');
    await expect(aiTriage.auditBanner).toContainText('Draft Edited: Yes');
    await expect(aiTriage.auditBanner).toContainText('Reviewer: analyst.alpha@issuer-alpha.example');
    await expect(aiTriage.draftEditor).toHaveValue(new RegExp(persistTag));
    await expect(aiTriage.draftEditor).toHaveValue(/\*\*\*\*-\*\*\*\*-\*\*\*\*-1111/);
    await expect(aiTriage.draftEditor).not.toHaveValue(/4111-1111-1111-1111/);
  });
});
