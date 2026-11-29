import { expect, test } from '../fixtures/appFixture';
import { QueuePage } from '../pages/QueuePage';
import { SidebarPage } from '../pages/SidebarPage';

const ALPHA_TENANT_ID = '11111111-1111-1111-1111-111111111111';
const BETA_TENANT_ID = '22222222-2222-2222-2222-222222222222';

test.describe('Tenant Isolation and Queue Filtering', () => {
  test('isolates Alpha and Beta tenant queues and supports status/search filtering', async ({
    appPage,
  }) => {
    const sidebar = new SidebarPage(appPage);
    const queue = new QueuePage(appPage);

    await expect(queue.disputeButton('NET-ALPHA-9042')).toBeVisible();
    await expect(queue.disputeButton('NET-BETA-3310')).toBeHidden();

    await queue.search('Grand Horizon');
    await expect(queue.disputeButton('NET-ALPHA-9045')).toBeVisible();
    await expect(queue.disputeButton('NET-ALPHA-9042')).toBeHidden();

    await queue.search('');
    await queue.filterByStatus('FILED');
    await expect(queue.disputeButton('NET-ALPHA-9045')).toBeVisible();

    await queue.filterByStatus('ALL');
    await sidebar.selectTenant(BETA_TENANT_ID);
    await expect(queue.disputeButton('NET-BETA-3310')).toBeVisible();
    await expect(queue.disputeButton('NET-ALPHA-9042')).toBeHidden();

    await sidebar.selectTenant(ALPHA_TENANT_ID);
    await expect(queue.disputeButton('NET-ALPHA-9042')).toBeVisible();
  });
});
