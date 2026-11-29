# DisputeIQ End-to-End & Load Verification (`diq-e2e`)

End-to-end Playwright suite (TypeScript + Page Object Model) and k6 idempotency load test for the DisputeIQ platform.

## Prerequisites

- Node.js 20+
- Google Chrome installed (configured via `channel: 'chrome'` in `playwright.config.ts`)
- Either:
  - **Live Stack (Rancher Desktop K8s):** Deploy `diq-infra\scripts\deploy-k8s.ps1 -Build -Seed` and ensure `http://localhost:5173` serves the gateway-backed app, or
  - **Standalone UI Preview:** Start `npm run preview -- --port 5173` in `..\diq-web` and run with `-OfflinePreview` (`E2E_OFFLINE_SEED=1`).

## Run Playwright E2E Suite

```powershell
Set-Location D:\Projects\disputeiq\diq-e2e
npm install

# Against live K8s gateway (http://localhost:5173)
.\scripts\run-e2e.ps1

# Against standalone Vite preview (local-seed fallback)
.\scripts\run-e2e.ps1 -OfflinePreview
```

## Run k6 Idempotency Duplicate-Storm Test

```powershell
k6 run -e BASE_URL=http://localhost:5173 .\k6\duplicate-storm-load.js
```
