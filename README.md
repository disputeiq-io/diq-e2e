# DisputeIQ End-to-End & Load Verification (`diq-e2e`)

End-to-end **Playwright** test suite (TypeScript Page Object Model + strict browser/API health checks + multi-resolution viewport assertions) and **k6** idempotency load tests for **DisputeIQ**.

## Playwright Test Coverage

- `01-navigation-and-seed-health.spec.ts`: Option 1 sidebar grouping (`Case Workspace` / `Platform`) and case-scoped `Case Lifecycle Stepper` visibility.
- `02-tenant-isolation-and-queue.spec.ts`: Tenant isolation (`Issuer Alpha` vs `Acquirer Beta`), status dropdown, and search filtering.
- `03-file-dispute-and-stepper.spec.ts`: Preset filing intake and one-click advance to `AWAITING_REVIEW`.
- `04-evidence-idp-and-pan-redaction.spec.ts`: Luhn PAN masking (`****-****-****-1111`) and collapsible redacted text disclosure.
- `05-policy-rulebook-and-ingest.spec.ts`: Hybrid RAG rulebook search and collapsible tenant playbook ingestion.
- `06-ai-triage-and-human-decision.spec.ts`: Evidence-backed triage, editable representment diff (`RESPONDED`), and `Accept Liability` (`ACCEPTED_LIABILITY`).
- `07-copilot-and-events-dlq.spec.ts`: Conversational Case Copilot tab, live SSE notification, Outbox, and DLQ replay.
- `08-quality-evals-and-duplicate-storm.spec.ts`: Golden AI Eval Gate (`POST /api/v1/agent/evals/run`) and Duplicate-Storm Simulation.
- `09-responsive-viewports.spec.ts`: Zero horizontal overflow, full-width scaling, scrollable queue footer (`sticky` on desktop, `static` on mobile), and vertical-only textarea containment across `1280×800`, `1920×1080`, `2560×1440`, `2560×1600`, and `3840×2160`; plus `390×844` mobile collapsible sidebar drawer & 2×2 KPI grid checks, dark-mode semantic token WCAG AA contrast (`>= 4.5:1`), single visible Evidence IDP dropzone (`.diq-dropzone` + `.diq-sr-only` `#evidence-file-upload`), live USD preview on File Dispute, and Analytics `.diq-prop-bar` proportion bars inside the 5-col `.diq-kpi-grid-5` grid.
- `10-routing-favicon-and-full-workflow.spec.ts`: `/favicon.svg` delivery and `<link rel="icon">`, multi-page URL routing (deep links, browser Back/Forward, hard reload), and continuous end-to-end analyst UI workflow from filing through settlement (`WON`), events/DLQ replay, rulebook search, and quality lab evals/duplicate-storm.
- `11-cursor-pagination-and-persisted-review.spec.ts`: Live Postgres keyset cursor pagination (`GET /api/v1/disputes?limit=25` + scroll-triggered `cursor=` page 2 without duplicates), server-side search past page 1, and persisted analyst draft-diff, PAN scrubbing, and review audit across hard reload.
- `12-rbac-file-upload-and-ux.spec.ts`: RBAC enforcement (`403` gateway check, sidebar `#role-select` switcher, Team Lead `Mark WON`), presigned file upload (`POST /api/v1/documents/presign` + `POST /api/v1/documents/upload`) with Luhn PAN redaction and Evidence Completeness Checklist updates, plus P1 analyst UX (SLA countdown badges, `Amount` column sort, `/` search shortcut, and persistent Dark/System theme).
- `13-roadmap-p1-p2-features.spec.ts`: Bulk queue selection, CSV/JSON audit export downloads, and live `POST /api/v1/disputes/bulk-transition`; redacted `cardnet-packet-1.0` JSON and `%PDF-1.4` representment packet export (`Download Network JSON`, `Download PDF Packet`); HITL feedback loop (`Promote Review to Rulebook`, `GET /api/v1/agent/feedback-candidates`, `POST /api/v1/agent/evals/export-candidates`, and `Include Reviewed Tenant Cases` toggle); `/analytics` live KPIs, SLA urgency, LLM token budget bar, and zero overflow; plus QA tenant (`33333333-3333-3333-3333-333333333333` / `dev-token-e2e`) isolation and fail-closed `DELETE /api/v1/disputes/test-data` (`403` vs `200`) with `playwright/global-teardown.ts`.
- `14-live-kafka-and-brand-hygiene.spec.ts`: Live PostgreSQL outbox -> `OutboxKafkaRelay` -> Apache Kafka (`kafka:9092`) -> `diq-notification-service` `DisputeKafkaEventConsumer` end-to-end delivery (`dispute.case.filed.v1` on `GET /api/v1/notifications/timeline` without manual `/ingest`), plus vendor-neutral brand hygiene verification across `/queue`, `/policy-rulebook`, `/ai-triage`, `/analytics`, and `/api/v1/knowledge/chunks`.

## Running Tests

```powershell
Set-Location D:\Projects\disputeiq\diq-e2e
npm install

# Strict gateway mode (live K8s/Docker stack at http://localhost:5173 — zero console/404/5xx errors allowed)
.\scripts\run-e2e.ps1

# Standalone Vite preview mode (local-seed fallback)
.\scripts\run-e2e.ps1 -OfflinePreview
```

## k6 Idempotency Duplicate-Storm Load Test

```powershell
k6 run -e BASE_URL=http://localhost:5173 .\k6\duplicate-storm-load.js
```
