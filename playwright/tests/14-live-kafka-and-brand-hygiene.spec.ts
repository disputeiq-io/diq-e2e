import { expect, test } from '../fixtures/appFixture';
import { AnalyticsPage } from '../pages/AnalyticsPage';
import { PolicyRulebookPage } from '../pages/PolicyRulebookPage';
import { QueuePage } from '../pages/QueuePage';

const OFFLINE_SEED_MODE = process.env.E2E_OFFLINE_SEED === '1';
const FORBIDDEN_BRAND_PATTERN = new RegExp(['vi' + 'sa', 'vr' + 'ol'].join('|'), 'i');

interface CreatedDispute {
  readonly id: string;
  readonly externalReference: string;
  readonly state: string;
}

interface TimelineEvent {
  readonly eventId: string;
  readonly tenantId: string;
  readonly caseId: string;
  readonly topic: string;
  readonly summary: string;
  readonly payloadJson: string;
  readonly occurredAt: string;
  readonly ingestedAt: string;
}

interface TimelineResponse {
  readonly items?: readonly TimelineEvent[];
}

test.describe('Live Kafka Outbox Flow & Vendor-Neutral Brand Hygiene', () => {
  test('delivers dispute.case.filed.v1 asynchronously via PostgreSQL outbox and KRaft Kafka to notification timeline', async ({
    appPage,
  }) => {
    test.skip(
      OFFLINE_SEED_MODE,
      'Requires live PostgreSQL outbox, Apache Kafka (kafka:9092), and notification consumer',
    );

    const externalReference = `E2E-KAFKA-${String(Date.now()).slice(-6)}`;
    const createRes = await appPage.request.post('/api/v1/disputes', {
      headers: {
        Authorization: 'Bearer dev-token-e2e',
        'Content-Type': 'application/json',
      },
      data: {
        externalReference,
        cardNetwork: 'CARDNET_SYNTH',
        reasonCode: '10.4-CARD-ABSENT-FRAUD',
        amountCents: 31500,
        currency: 'USD',
        merchantName: 'KRaft Outbox E2E Merchant',
        cardholderClaim: 'Asynchronous Kafka outbox delivery verification claim.',
      },
    });
    expect(createRes.ok(), `Expected POST /api/v1/disputes to succeed`).toBe(true);
    const created = (await createRes.json()) as CreatedDispute;
    expect(created.id).toBeTruthy();
    expect(created.externalReference).toBe(externalReference);

    let matchedEvent: TimelineEvent | undefined;
    await expect
      .poll(
        async () => {
          const timelineRes = await appPage.request.get(
            `/api/v1/notifications/timeline?caseId=${encodeURIComponent(created.id)}`,
            {
              headers: {
                Authorization: 'Bearer dev-token-e2e',
              },
            },
          );
          if (!timelineRes.ok()) {
            return false;
          }
          const payload = (await timelineRes.json()) as TimelineResponse;
          matchedEvent = (payload.items ?? []).find(
            (event) =>
              event.topic === 'dispute.case.filed.v1' && event.caseId === created.id,
          );
          return matchedEvent !== undefined;
        },
        {
          timeout: 15_000,
          intervals: [500, 1000, 1000],
          message: `Timed out waiting for dispute.case.filed.v1 for case ${created.id} on /api/v1/notifications/timeline`,
        },
      )
      .toBe(true);

    expect(matchedEvent).toBeDefined();
    expect(matchedEvent?.caseId).toBe(created.id);
    expect(matchedEvent?.topic).toBe('dispute.case.filed.v1');
  });

  test('renders zero forbidden brand terms across core UI routes and /api/v1/knowledge/chunks', async ({
    appPage,
  }) => {
    test.skip(OFFLINE_SEED_MODE, 'Requires live gateway UI and knowledge API');

    const queue = new QueuePage(appPage);
    const rulebook = new PolicyRulebookPage(appPage);
    const analytics = new AnalyticsPage(appPage);

    await appPage.goto('/queue');
    await expect(queue.searchInput).toBeVisible();
    const queueText = await appPage.evaluate(() => document.body.innerText);
    expect(queueText).not.toMatch(FORBIDDEN_BRAND_PATTERN);

    await appPage.goto('/policy-rulebook');
    await expect(rulebook.searchInput).toBeVisible();
    await expect(rulebook.ruleCards.first()).toBeVisible();
    const rulebookText = await appPage.evaluate(() => document.body.innerText);
    expect(rulebookText).not.toMatch(FORBIDDEN_BRAND_PATTERN);

    await appPage.goto('/ai-triage');
    await expect(appPage.getByRole('heading', { name: 'DisputeIQ' })).toBeVisible();
    const aiTriageText = await appPage.evaluate(() => document.body.innerText);
    expect(aiTriageText).not.toMatch(FORBIDDEN_BRAND_PATTERN);

    await appPage.goto('/analytics');
    await expect(analytics.heading).toBeVisible();
    const analyticsText = await appPage.evaluate(() => document.body.innerText);
    expect(analyticsText).not.toMatch(FORBIDDEN_BRAND_PATTERN);

    const chunksRes = await appPage.request.get('/api/v1/knowledge/chunks', {
      headers: {
        Authorization: 'Bearer dev-token-alpha',
      },
    });
    expect(chunksRes.status()).toBe(200);
    const chunksJson = await chunksRes.text();
    expect(chunksJson).not.toMatch(FORBIDDEN_BRAND_PATTERN);
  });
});
