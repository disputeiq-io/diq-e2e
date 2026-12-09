import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { clickAndAwaitApi, waitForReactCommit } from '../fixtures/apiHelpers';
import { expect, test } from '../fixtures/appFixture';
import { AiTriagePage } from '../pages/AiTriagePage';
import { AnalyticsPage } from '../pages/AnalyticsPage';
import { QualityLabPage } from '../pages/QualityLabPage';
import { QueuePage } from '../pages/QueuePage';
import { SidebarPage } from '../pages/SidebarPage';

const OFFLINE_SEED_MODE = process.env.E2E_OFFLINE_SEED === '1';
const SCREENSHOT_DIR =
  process.env.DIQ_E2E_SCREENSHOT_DIR ??
  'C:\\Users\\Lenovo\\.gemini\\antigravity\\brain\\6878d055-c121-4ca7-acf2-67f99d4f575a';

interface DisputeApiItem {
  readonly id: string;
  readonly externalReference: string;
  readonly state: string;
}

async function createAlphaDisputeInState(
  appPage: import('@playwright/test').Page,
  externalReference: string,
  targetState: 'FILED' | 'EVIDENCE_COLLECTION' | 'AI_TRIAGE',
  cardholderClaim = 'Synthetic chargeback claim for roadmap E2E verification.',
): Promise<string> {
  const createRes = await appPage.request.post('/api/v1/disputes', {
    headers: {
      Authorization: 'Bearer dev-token-alpha',
      'Content-Type': 'application/json',
    },
    data: {
      externalReference,
      cardNetwork: 'CARDNET_SYNTH',
      reasonCode: '10.4-CARD-ABSENT-FRAUD',
      amountCents: 42500,
      currency: 'USD',
      merchantName: 'Roadmap E2E Merchant',
      cardholderClaim,
    },
  });
  expect(createRes.ok(), `Expected POST /api/v1/disputes to succeed`).toBe(true);
  const created = (await createRes.json()) as DisputeApiItem;
  expect(created.id).toBeTruthy();

  const steps: readonly ('EVIDENCE_COLLECTION' | 'AI_TRIAGE')[] =
    targetState === 'FILED'
      ? []
      : targetState === 'EVIDENCE_COLLECTION'
        ? ['EVIDENCE_COLLECTION']
        : ['EVIDENCE_COLLECTION', 'AI_TRIAGE'];

  for (const nextState of steps) {
    const patchRes = await appPage.request.patch(`/api/v1/disputes/${created.id}/state`, {
      headers: {
        Authorization: 'Bearer dev-token-alpha',
        'Content-Type': 'application/json',
      },
      data: { targetState: nextState },
    });
    expect(patchRes.ok(), `Expected PATCH state -> ${nextState} to succeed`).toBe(true);
  }
  return created.id;
}

test.describe('Roadmap P1/P2 Features: Bulk Triage, Packets, HITL, Analytics & QA Isolation', () => {
  test('supports bulk selection, CSV/JSON audit export downloads, and live bulk-transition to AWAITING_REVIEW', async ({
    appPage,
  }) => {
    test.skip(OFFLINE_SEED_MODE, 'Requires live /api/v1/disputes/bulk-transition endpoint');
    test.slow();

    const queue = new QueuePage(appPage);
    const ts = String(Date.now()).slice(-6);
    const prefix = `E2E-BULK-${ts}`;
    const refA = `${prefix}-A`;
    const refB = `${prefix}-B`;

    const idA = await createAlphaDisputeInState(appPage, refA, 'AI_TRIAGE');
    const idB = await createAlphaDisputeInState(appPage, refB, 'AI_TRIAGE');

    const [searchRes] = await Promise.all([
      appPage.waitForResponse(
        (res) =>
          res.url().includes('/api/v1/disputes') &&
          new URL(res.url()).searchParams.get('q') === prefix &&
          res.request().method() === 'GET',
      ),
      queue.search(prefix),
    ]);
    expect(searchRes.ok()).toBe(true);
    await expect(queue.tableRows).toHaveCount(2);

    await queue.selectAllCheckbox.check();
    await expect(queue.bulkToolbar).toContainText('2 selected');

    const [csvDownload] = await Promise.all([
      appPage.waitForEvent('download'),
      queue.exportCsvButton.click(),
    ]);
    const csvPath = await csvDownload.path();
    expect(csvPath).toBeTruthy();
    if (csvPath !== null) {
      const csvText = await readFile(csvPath, 'utf8');
      expect(csvText).toContain('externalReference');
      expect(csvText).toContain(refA);
      expect(csvText).toContain(refB);
    }

    const [jsonDownload] = await Promise.all([
      appPage.waitForEvent('download'),
      queue.exportJsonButton.click(),
    ]);
    const jsonPath = await jsonDownload.path();
    expect(jsonPath).toBeTruthy();
    if (jsonPath !== null) {
      const jsonParsed = JSON.parse(await readFile(jsonPath, 'utf8')) as {
        readonly count?: number;
        readonly cases?: readonly DisputeApiItem[];
      };
      expect(jsonParsed.count).toBe(2);
      const exportedRefs = (jsonParsed.cases ?? []).map((item) => item.externalReference);
      expect(exportedRefs).toContain(refA);
      expect(exportedRefs).toContain(refB);
    }

    const [bulkRes] = await Promise.all([
      appPage.waitForResponse(
        (res) =>
          res.url().includes('/api/v1/disputes/bulk-transition') &&
          res.request().method() === 'POST',
      ),
      queue.bulkAdvanceButton.click(),
    ]);
    expect(bulkRes.status()).toBe(200);
    const bulkPayload = (await bulkRes.json()) as {
      readonly succeeded?: readonly string[];
      readonly failed?: readonly unknown[];
    };
    expect(bulkPayload.succeeded ?? []).toHaveLength(2);
    expect(bulkPayload.succeeded ?? []).toContain(idA);
    expect(bulkPayload.succeeded ?? []).toContain(idB);
    expect(bulkPayload.failed ?? []).toHaveLength(0);

    await waitForReactCommit(appPage);
    await expect(appPage.getByText('Advanced 2 case(s) to AWAITING_REVIEW.')).toBeVisible();
    await expect(queue.tableRows.filter({ hasText: 'Awaiting Review' })).toHaveCount(2);
  });

  test('exports redacted Network JSON and PDF 1.4 packets, promotes HITL review to rulebook, and runs reviewed evals', async ({
    appPage,
  }) => {
    test.skip(OFFLINE_SEED_MODE, 'Requires live knowledge, agent review, and eval endpoints');
    test.slow();

    await appPage.setViewportSize({ width: 1440, height: 900 });

    const sidebar = new SidebarPage(appPage);
    const queue = new QueuePage(appPage);
    const aiTriage = new AiTriagePage(appPage);
    const qualityLab = new QualityLabPage(appPage);

    const ts = String(Date.now()).slice(-6);
    const caseRef = `E2E-PKT-${ts}`;
    const caseUuid = await createAlphaDisputeInState(
      appPage,
      caseRef,
      'EVIDENCE_COLLECTION',
      'Card 4111-1111-1111-1111 billed for unrecognized online subscription.',
    );

    const [searchRes] = await Promise.all([
      appPage.waitForResponse(
        (res) =>
          res.url().includes('/api/v1/disputes') &&
          new URL(res.url()).searchParams.get('q') === caseRef &&
          res.request().method() === 'GET',
      ),
      queue.search(caseRef),
    ]);
    expect(searchRes.ok()).toBe(true);
    await expect(queue.disputeButton(caseRef)).toBeVisible();

    await queue.reviewDispute(caseRef);
    await expect(appPage).toHaveURL(new RegExp(`/cases/${caseUuid}/ai-triage$`));

    await clickAndAwaitApi(appPage, aiTriage.runTriageButton, '/api/v1/agent/triage', 'POST');
    await expect(sidebar.lifecycleStepper).toContainText('Current State: AWAITING_REVIEW');
    await expect(aiTriage.draftEditor).toBeVisible();

    const currentDraft = await aiTriage.draftEditor.inputValue();
    await aiTriage.draftEditor.fill(
      `${currentDraft}\nAnalyst verified device telemetry and billing match for card 4111-1111-1111-1111.`,
    );
    await expect(aiTriage.editedDiffBadge).toBeVisible();

    const [reviewRes, respondedRes] = await Promise.all([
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
    expect(reviewRes.status()).toBe(201);
    expect(respondedRes.ok()).toBe(true);
    await waitForReactCommit(appPage);
    await expect(sidebar.lifecycleStepper).toContainText('Current State: RESPONDED');
    await expect(aiTriage.auditBanner).toBeVisible();

    // Verify Network JSON download with zero raw PAN leaks
    const [networkDownload] = await Promise.all([
      appPage.waitForEvent('download'),
      aiTriage.downloadNetworkJsonButton.click(),
    ]);
    const networkPath = await networkDownload.path();
    expect(networkPath).toBeTruthy();
    if (networkPath !== null) {
      const networkRaw = await readFile(networkPath, 'utf8');
      expect(networkRaw).not.toContain('4111-1111-1111-1111');
      expect(networkRaw).not.toContain('4111111111111111');
      expect(networkRaw).toContain('****-****-****-1111');
      const networkParsed = JSON.parse(networkRaw) as {
        readonly schemaVersion?: string;
        readonly case?: { readonly externalReference?: string };
      };
      expect(networkParsed.schemaVersion).toBe('cardnet-packet-1.0');
      expect(networkParsed.case?.externalReference).toBe(caseRef);
    }

    // Verify PDF 1.4 binary download with valid header, xref, %%EOF, and zero raw PAN leaks
    const [pdfDownload] = await Promise.all([
      appPage.waitForEvent('download'),
      aiTriage.downloadPdfPacketButton.click(),
    ]);
    const pdfPath = await pdfDownload.path();
    expect(pdfPath).toBeTruthy();
    if (pdfPath !== null) {
      const pdfBuffer = await readFile(pdfPath);
      const pdfLatin1 = pdfBuffer.toString('latin1');
      expect(pdfLatin1.startsWith('%PDF-1.4\n')).toBe(true);
      expect(pdfLatin1.trimEnd().endsWith('%%EOF')).toBe(true);
      expect(pdfLatin1).toContain('xref');
      expect(pdfLatin1).toContain('startxref');
      expect(pdfLatin1).toContain('****-****-****-1111');
      expect(pdfLatin1).not.toContain('4111-1111-1111-1111');
      expect(pdfLatin1).not.toContain('4111111111111111');
    }

    // Promote reviewed draft paragraph to tenant Policy Rulebook (POST /api/v1/knowledge/sources -> 201)
    const [promoteRes] = await Promise.all([
      appPage.waitForResponse(
        (res) =>
          res.url().includes('/api/v1/knowledge/sources') && res.request().method() === 'POST',
      ),
      aiTriage.promoteReviewButton.click(),
    ]);
    expect(promoteRes.status()).toBe(201);
    await expect(aiTriage.promotedReviewButton).toBeDisabled();
    await expect(appPage.getByText(/Promoted scrubbed review to Policy Rulebook/i)).toBeVisible();

    await appPage.screenshot({
      path: path.join(SCREENSHOT_DIR, 'ai-triage-packets.png'),
      fullPage: true,
    });

    // Navigate to Quality & Resilience Lab and exercise HITL Feedback Candidates
    const [candidatesRes] = await Promise.all([
      appPage.waitForResponse(
        (res) =>
          res.url().includes('/api/v1/agent/feedback-candidates') &&
          res.request().method() === 'GET',
      ),
      sidebar.navigateTo(/Quality & Resilience Lab/i),
    ]);
    expect(candidatesRes.status()).toBe(200);
    await expect(appPage).toHaveURL(/\/quality-lab$/);
    await expect(qualityLab.hitlCandidatesHeading).toBeVisible();

    const bodyText = (await appPage.locator('body').textContent()) ?? '';
    expect(bodyText).not.toContain('4111-1111-1111-1111');

    const [exportRes, exportDownload] = await Promise.all([
      appPage.waitForResponse(
        (res) =>
          res.url().includes('/api/v1/agent/evals/export-candidates') &&
          res.request().method() === 'POST',
      ),
      appPage.waitForEvent('download'),
      qualityLab.exportEvalCandidatesButton.click(),
    ]);
    expect(exportRes.status()).toBe(200);
    const exportPath = await exportDownload.path();
    expect(exportPath).toBeTruthy();
    if (exportPath !== null) {
      const exportRaw = await readFile(exportPath, 'utf8');
      expect(exportRaw).not.toContain('4111-1111-1111-1111');
      const exportParsed = JSON.parse(exportRaw) as { readonly items?: readonly unknown[] };
      expect((exportParsed.items ?? []).length).toBeGreaterThanOrEqual(1);
    }

    await qualityLab.includeReviewedCheckbox.check();
    const [evalRunRes] = await Promise.all([
      appPage.waitForResponse(
        (res) => res.url().includes('/api/v1/agent/evals/run') && res.request().method() === 'POST',
      ),
      qualityLab.runEvalsButton.click(),
    ]);
    expect(evalRunRes.status()).toBe(200);
    const evalReqBody = evalRunRes.request().postDataJSON() as {
      readonly includeReviewedCases?: boolean;
    };
    expect(evalReqBody.includeReviewedCases).toBe(true);
    const evalReport = (await evalRunRes.json()) as {
      readonly totalCases?: number;
      readonly passedGate?: boolean;
    };
    expect(typeof evalReport.passedGate).toBe('boolean');
    expect(evalReport.totalCases ?? 0).toBeGreaterThanOrEqual(7);
    await expect(appPage.getByText(/^Gate: (PASSED|FAILED)$/)).toBeVisible();
    await expect(appPage.locator('tbody tr', { hasText: /^HITL-/ }).first()).toBeVisible();
  });

  test('renders live Analytics & Recovery Dashboard at /analytics without overflow and preserves unique role=status', async ({
    appPage,
  }) => {
    test.skip(OFFLINE_SEED_MODE, 'Requires live analytics and tenant quota endpoints');

    await appPage.setViewportSize({ width: 1440, height: 900 });

    const sidebar = new SidebarPage(appPage);
    const analytics = new AnalyticsPage(appPage);

    const [disputesAnalyticsRes, agentAnalyticsRes, tenantCurrentRes] = await Promise.all([
      appPage.waitForResponse(
        (res) =>
          res.url().includes('/api/v1/disputes/analytics') && res.request().method() === 'GET',
      ),
      appPage.waitForResponse(
        (res) => res.url().includes('/api/v1/agent/analytics') && res.request().method() === 'GET',
      ),
      appPage.waitForResponse(
        (res) => res.url().includes('/api/v1/tenants/current') && res.request().method() === 'GET',
      ),
      sidebar.navigateTo(/Analytics & Recovery/i),
    ]);

    expect(disputesAnalyticsRes.status()).toBe(200);
    expect(agentAnalyticsRes.status()).toBe(200);
    expect(tenantCurrentRes.status()).toBe(200);

    await expect(appPage).toHaveURL(/\/analytics$/);
    await expect(appPage).toHaveTitle('Analytics & Recovery · DisputeIQ');
    await expect(analytics.heading).toBeVisible();
    await expect(appPage.getByText('Win / Recovery Rate', { exact: true })).toBeVisible();
    await expect(appPage.getByText('Recovered USD', { exact: true })).toBeVisible();
    await expect(appPage.getByText('Open Exposure', { exact: true })).toBeVisible();
    await expect(appPage.getByText('AI Groundedness', { exact: true })).toBeVisible();
    await expect(appPage.getByText('Analyst Edit Rate', { exact: true })).toBeVisible();
    await expect(analytics.tokenBudgetBar).toBeVisible();
    await expect(analytics.slaUrgencyHeading).toBeVisible();
    await expect(analytics.stateBreakdownHeading).toBeVisible();

    await expect(sidebar.mtlsBadge).toHaveCount(1);
    await expect(sidebar.mtlsBadge).toHaveText(/Istio Ambient mTLS: STRICT/);

    const overflowCheck = await appPage.evaluate(() => ({
      innerWidth: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
    }));
    expect(overflowCheck.scrollWidth).toBeLessThanOrEqual(overflowCheck.innerWidth);

    await waitForReactCommit(appPage);
    await appPage.screenshot({
      path: path.join(SCREENSHOT_DIR, 'analytics-dashboard.png'),
      fullPage: true,
    });
  });

  test('enforces QA tenant (33333333-3333-3333-3333-333333333333) isolation and fail-closed /test-data RBAC', async ({
    appPage,
  }) => {
    test.skip(OFFLINE_SEED_MODE, 'Requires live gateway QA tenant and /test-data endpoint');

    const qaRef = `QA-ISO-${String(Date.now()).slice(-6)}`;
    const createQaRes = await appPage.request.post('/api/v1/disputes', {
      headers: {
        Authorization: 'Bearer dev-token-e2e',
        'Content-Type': 'application/json',
      },
      data: {
        externalReference: qaRef,
        cardNetwork: 'CARDNET_SYNTH',
        reasonCode: '10.4-CARD-ABSENT-FRAUD',
        amountCents: 19900,
        currency: 'USD',
        merchantName: 'QA Isolation Store',
        cardholderClaim: 'QA sandbox isolation test case.',
      },
    });
    expect(createQaRes.ok()).toBe(true);
    const createdQa = (await createQaRes.json()) as DisputeApiItem;
    expect(createdQa.id).toBeTruthy();

    // Issuer Alpha cannot see QA E2E tenant disputes
    const alphaSearchRes = await appPage.request.get(`/api/v1/disputes?q=${qaRef}`, {
      headers: { Authorization: 'Bearer dev-token-alpha' },
    });
    expect(alphaSearchRes.status()).toBe(200);
    const alphaBody = (await alphaSearchRes.json()) as {
      readonly items?: readonly DisputeApiItem[];
    };
    expect(alphaBody.items ?? []).toHaveLength(0);

    // Non-PLATFORM_OPERATOR / non-QA token is rejected with 403 on DELETE /test-data
    const forbiddenCleanupRes = await appPage.request.delete('/api/v1/disputes/test-data', {
      headers: { Authorization: 'Bearer dev-token-alpha' },
    });
    expect(forbiddenCleanupRes.status()).toBe(403);

    // dev-token-e2e cleans up QA tenant disputes cleanly
    const qaCleanupRes = await appPage.request.delete('/api/v1/disputes/test-data', {
      headers: { Authorization: 'Bearer dev-token-e2e' },
    });
    expect(qaCleanupRes.status()).toBe(200);
    const cleanupPayload = (await qaCleanupRes.json()) as { readonly deletedCases?: number };
    expect(cleanupPayload.deletedCases ?? 0).toBeGreaterThanOrEqual(1);
  });
});
