import { clickAndAwaitApi, waitForReactCommit } from '../fixtures/apiHelpers';
import { expect, test } from '../fixtures/appFixture';
import { AiTriagePage } from '../pages/AiTriagePage';
import { EvidenceIdpPage } from '../pages/EvidenceIdpPage';
import { FileDisputePage } from '../pages/FileDisputePage';
import { QueuePage } from '../pages/QueuePage';
import { SidebarPage } from '../pages/SidebarPage';

const OFFLINE_SEED_MODE = process.env.E2E_OFFLINE_SEED === '1';

function parseChecklistProgress(text: string): { completed: number; total: number } {
  const match = /(\d+)\s*\/\s*(\d+)\s*Complete/.exec(text);
  if (match === null || match[1] === undefined || match[2] === undefined) {
    throw new Error(`Unable to parse checklist progress from: ${text}`);
  }
  return {
    completed: Number.parseInt(match[1], 10),
    total: Number.parseInt(match[2], 10),
  };
}

test.describe('RBAC Enforcement, Presigned File Upload, and P1 Analyst UX', () => {
  test('enforces gateway 403 RBAC, sidebar role switcher disabled controls, and Team Lead Mark WON', async ({
    appPage,
  }) => {
    test.skip(
      OFFLINE_SEED_MODE,
      'Requires live gateway RBAC enforcement and dispute state persistence',
    );
    test.slow();

    const sidebar = new SidebarPage(appPage);
    const queue = new QueuePage(appPage);
    const fileDispute = new FileDisputePage(appPage);
    const aiTriage = new AiTriagePage(appPage);

    const caseRef = `E2E-RBAC-${String(Date.now()).slice(-6)}`;

    // 1. File a fresh 10.4 dispute via UI
    await queue.fileNewDisputeButton.click();
    await expect(appPage).toHaveURL(/\/file-dispute$/);
    await fileDispute.presetSelect.selectOption('0');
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

    // 2. Search for the newly filed case, run AI triage -> AWAITING_REVIEW, then approve -> RESPONDED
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

    // 3. Gateway 403 RBAC check via APIRequestContext outside the browser page
    const forbiddenRes = await appPage.request.patch(`/api/v1/disputes/${caseUuid}/state`, {
      headers: {
        Authorization: 'Bearer dev-token-alpha-analyst',
        'Content-Type': 'application/json',
      },
      data: { targetState: 'WON' },
    });
    expect(forbiddenRes.status()).toBe(403);
    const forbiddenBody = (await forbiddenRes.json()) as { readonly title?: string };
    expect(forbiddenBody.title).toBe('Insufficient Role Permissions');

    // 4. Switch Sidebar Active Role (#role-select) to DISPUTE_ANALYST
    const [analystReloadRes] = await Promise.all([
      appPage.waitForResponse(
        (res) => res.url().includes('/api/v1/disputes?') && res.request().method() === 'GET',
      ),
      sidebar.roleSelect.selectOption('DISPUTE_ANALYST'),
    ]);
    expect(analystReloadRes.ok()).toBe(true);
    await waitForReactCommit(appPage);

    await expect(sidebar.markWonButton).toBeDisabled();
    await expect(sidebar.markLostButton).toBeDisabled();
    await expect(sidebar.lifecycleStepper.getByText('Requires TEAM_LEAD role')).toBeVisible();

    // 5. Switch #role-select back to TEAM_LEAD and settle case as WON
    const [leadReloadRes] = await Promise.all([
      appPage.waitForResponse(
        (res) => res.url().includes('/api/v1/disputes?') && res.request().method() === 'GET',
      ),
      sidebar.roleSelect.selectOption('TEAM_LEAD'),
    ]);
    expect(leadReloadRes.ok()).toBe(true);
    await waitForReactCommit(appPage);

    await expect(sidebar.markWonButton).toBeEnabled();
    await expect(sidebar.markLostButton).toBeEnabled();
    await expect(sidebar.lifecycleStepper.getByText('Requires TEAM_LEAD role')).toHaveCount(0);

    await clickAndAwaitApi(
      appPage,
      sidebar.markWonButton,
      `/api/v1/disputes/${caseUuid}/state`,
      'PATCH',
    );
    await waitForReactCommit(appPage);
    await expect(sidebar.lifecycleStepper).toContainText('Current State: WON');
  });

  test('uploads evidence via presigned document gateway, masks PAN, and updates completeness checklist', async ({
    appPage,
  }) => {
    test.skip(
      OFFLINE_SEED_MODE,
      'Requires live presign and upload endpoints on /api/v1/documents',
    );

    const queue = new QueuePage(appPage);
    const fileDispute = new FileDisputePage(appPage);
    const evidenceIdp = new EvidenceIdpPage(appPage);

    const caseRef = `E2E-UPLD-${String(Date.now()).slice(-6)}`;

    // File a fresh 10.4 case so its Evidence Completeness Checklist starts at 0 / 2
    await queue.fileNewDisputeButton.click();
    await expect(appPage).toHaveURL(/\/file-dispute$/);
    await fileDispute.presetSelect.selectOption('0');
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
    await queue.disputeButton(caseRef).click();
    await queue.openEvidenceIdpButton.click();
    await expect(appPage).toHaveURL(new RegExp(`/cases/${caseUuid}/evidence$`));
    await waitForReactCommit(appPage);

    await expect(evidenceIdp.checklistSection).toBeVisible();
    const initialChecklistText = await evidenceIdp.checklistSection.innerText();
    const initialProgress = parseChecklistProgress(initialChecklistText);
    expect(initialProgress.completed).toBe(0);

    // Upload synthetic .txt receipt via #evidence-file-upload and await both presign (201) + upload (201)
    const [presignRes, uploadRes] = await Promise.all([
      appPage.waitForResponse(
        (res) =>
          res.url().includes('/api/v1/documents/presign') &&
          res.request().method() === 'POST',
      ),
      appPage.waitForResponse(
        (res) =>
          res.url().includes('/api/v1/documents/upload') &&
          res.request().method() === 'POST',
      ),
      evidenceIdp.fileUploadInput.setInputFiles({
        name: 'synthetic-receipt.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from(
          'Merchant: CloudScale Inc.\nOrder ID: ORD-55100\nTotal: $485.00 USD\nCard: 4111-1111-1111-1111\nEmail: buyer@example.com',
        ),
      }),
    ]);
    expect(presignRes.status()).toBe(201);
    expect(uploadRes.status()).toBe(201);
    await waitForReactCommit(appPage);

    const maskedArticle = evidenceIdp.redactedArticle('****-****-****-1111');
    await expect(maskedArticle).toBeVisible();
    await expect(maskedArticle).toContainText('synthetic-receipt.txt');

    await maskedArticle.getByText('Show Redacted Text').click();
    await expect(maskedArticle.locator('details[open] pre')).toContainText('****-****-****-1111');

    // Raw PAN must never appear anywhere in the page DOM text
    await expect(appPage.getByText('4111-1111-1111-1111')).toHaveCount(0);
    const bodyText = (await appPage.locator('body').textContent()) ?? '';
    expect(bodyText).not.toContain('4111-1111-1111-1111');

    // Checklist count must increment after RECEIPT upload
    await expect(evidenceIdp.checklistSection).toContainText(
      `${String(initialProgress.completed + 1)} / ${String(initialProgress.total)} Complete`,
    );
  });

  test('renders SLA countdown badges, toggles Amount column sort, focuses search on /, and persists dark theme', async ({
    appPage,
  }) => {
    const sidebar = new SidebarPage(appPage);
    const queue = new QueuePage(appPage);

    await expect(appPage).toHaveURL(/\/queue$/);

    // 1. SLA countdown badge renders on Triage Queue
    await expect(queue.slaPills.first()).toBeVisible();
    await expect(queue.slaPills.first()).toContainText(/Expired|< 24h|< 72h|On Track|Closed/);

    // 2. Click Amount sort button inside th[aria-sort] and confirm ascending -> descending
    await expect(queue.amountHeader).toHaveAttribute('aria-sort', 'none');
    await queue.amountSortButton.click();
    await expect(queue.amountHeader).toHaveAttribute('aria-sort', 'ascending');
    await queue.amountSortButton.click();
    await expect(queue.amountHeader).toHaveAttribute('aria-sort', 'descending');

    // 3. Blur focus onto non-input (sidebar heading) and press '/' -> #queue-search receives focus
    await sidebar.heading.click();
    await appPage.evaluate(() => {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    });
    await appPage.keyboard.press('/');
    await expect(appPage.locator('#queue-search')).toBeFocused();

    // 4. Theme switcher: Dark -> persists across reload -> restore System
    await sidebar.themeGroup.getByRole('button', { name: 'Dark' }).click();
    await expect
      .poll(() => appPage.evaluate(() => document.documentElement.dataset.theme))
      .toBe('dark');
    await expect
      .poll(() => appPage.evaluate(() => window.localStorage.getItem('diq-theme-preference')))
      .toBe('dark');

    await appPage.reload();
    await expect(sidebar.heading).toBeVisible();
    await expect
      .poll(() => appPage.evaluate(() => document.documentElement.dataset.theme))
      .toBe('dark');
    await expect
      .poll(() => appPage.evaluate(() => window.localStorage.getItem('diq-theme-preference')))
      .toBe('dark');

    await sidebar.themeGroup.getByRole('button', { name: 'System' }).click();
    await expect
      .poll(() => appPage.evaluate(() => document.documentElement.dataset.theme))
      .toBeUndefined();
    await expect
      .poll(() => appPage.evaluate(() => window.localStorage.getItem('diq-theme-preference')))
      .toBe('system');
  });
});
