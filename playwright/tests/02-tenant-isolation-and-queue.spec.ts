import { expect, test } from '../fixtures/appFixture';
import { QueuePage } from '../pages/QueuePage';
import { SidebarPage } from '../pages/SidebarPage';

const OFFLINE_SEED_MODE = process.env.E2E_OFFLINE_SEED === '1';
const ALPHA_TENANT_ID = '11111111-1111-1111-1111-111111111111';
const BETA_TENANT_ID = '22222222-2222-2222-2222-222222222222';
const ALPHA_SEED_REF = /^(NET-ALPHA-9042|CN-DEMO-2026-1001)$/;
const ALPHA_SAAS_REF = /^(NET-ALPHA-9044|CN-DEMO-2026-1003)$/;
const BETA_SEED_REF = /^(NET-BETA-3310|CN-DEMO-2026-2001)$/;

test.describe('Tenant Isolation and Queue Filtering', () => {
  test('isolates Alpha and Beta tenant queues and supports status/search filtering', async ({
    appPage,
  }) => {
    const sidebar = new SidebarPage(appPage);
    const queue = new QueuePage(appPage);

    await queue.search('CloudScale');
    await expect(queue.disputeButton(ALPHA_SEED_REF)).toBeVisible();
    await expect(queue.disputeButton(BETA_SEED_REF)).toBeHidden();

    await queue.search('StreamLine');
    await expect(queue.disputeButton(ALPHA_SAAS_REF)).toBeVisible();
    await expect(queue.disputeButton(ALPHA_SEED_REF)).toBeHidden();

    await queue.search('StreamLine');
    await queue.filterByStatus(OFFLINE_SEED_MODE ? 'AI_TRIAGE' : 'EVIDENCE_COLLECTION');
    await expect(queue.disputeButton(ALPHA_SAAS_REF)).toBeVisible();

    await queue.search('');
    await queue.filterByStatus('ALL');
    await sidebar.selectTenant(BETA_TENANT_ID);
    await expect(queue.disputeButton(BETA_SEED_REF)).toBeVisible();
    await expect(queue.disputeButton(ALPHA_SEED_REF)).toBeHidden();

    await sidebar.selectTenant(ALPHA_TENANT_ID);
    await queue.search('CloudScale');
    await expect(queue.disputeButton(ALPHA_SEED_REF)).toBeVisible();
  });
});
