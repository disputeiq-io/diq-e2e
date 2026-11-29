import http from 'k6/http';
import { check } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:5173';
const AUTH_TOKEN = __ENV.DIQ_TOKEN || 'dev-token-alpha';
const SHARED_KEY = `k6-storm-${Date.now()}`;

export const options = {
  scenarios: {
    duplicate_storm: {
      executor: 'shared-iterations',
      vus: 10,
      iterations: 50,
      maxDuration: '30s',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<2000'],
  },
};

export default function () {
  const payload = JSON.stringify({
    externalReference: `K6-IDEMP-${SHARED_KEY}`,
    cardNetwork: 'CARDNET_SYNTH',
    reasonCode: '10.4-CARD-ABSENT-FRAUD',
    amountCents: 24900,
    currency: 'USD',
    merchantName: 'K6 Resilience Synthetic Merchant',
    cardholderClaim: 'Concurrent duplicate retry idempotency storm test.',
  });

  const res = http.post(`${BASE_URL}/api/v1/disputes`, payload, {
    headers: {
      Authorization: `Bearer ${AUTH_TOKEN}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': SHARED_KEY,
    },
  });

  check(res, {
    'status is 200 or 201': (r) => r.status === 200 || r.status === 201,
  });
}
