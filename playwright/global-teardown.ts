import type { FullConfig } from '@playwright/test';

export default async function globalTeardown(config: FullConfig): Promise<void> {
  if (process.env.E2E_OFFLINE_SEED === '1') {
    return;
  }

  const projectBaseUrl = config.projects[0]?.use?.baseURL;
  const baseURL = process.env.BASE_URL ?? projectBaseUrl ?? 'http://localhost:5173';
  const response = await fetch(`${baseURL}/api/v1/disputes/test-data`, {
    method: 'DELETE',
    headers: {
      Authorization: 'Bearer dev-token-e2e',
    },
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(
      `Global teardown DELETE /api/v1/disputes/test-data failed (${String(response.status)}): ${body}`,
    );
  }
}
