# Skill Wallet M1–M5 Evidence Checklist

> **Honesty Policy:** No task is auto-marked completed inside the app, and no screenshots are fabricated here. Capture the listed screenshots from your live running app and update task statuses inside the **Skill Wallet (M1–M5)** view as you submit evidence.

| Milestone | Task # & Title | Source Files | Actual Automated Evidence | Screenshot Required (User Action) |
| --- | --- | --- | --- | --- |
| **M1** | 1. Python Environment and Package Installation | `flask_reference/requirements.txt`, `package.json` | Python `3.11.2` + 4/4 `unittest` passing | Terminal showing Python venv & pip install / test run |
| **M1** | 2. API Key Configuration and Environment Setup | `.env.example`, `server.ts` | `grep` confirmed zero keys in `src/`; `/api/health` reports `aiConfigured` | Secrets panel (masked!) or `.env.example` |
| **M1** | 3. Application Startup and Database Initialisation | `server.ts`, `server/db.ts` | Production smoke test passed (`200 /api/health`, `200 /`, `SIGTERM` clean stop) | Browser Overview + server startup log |
| **M2** | 4. Tax Calculation Engine Implementation | `src/lib/taxEngine.ts`, `src/lib/taxTypes.ts` | 21 tests (`taxEngine.test.ts`) + TM-01..TM-15 verified | Tax Calculator Old vs New comparison |
| **M2** | 5. Flask API Route Implementation | `flask_reference/app.py`, `flask_reference/tax_engine.py` | 4/4 Python tests passing (incl. pre-absorption CG fix) | Flask terminal + Postman/curl `/api/tax/compute` |
| **M2** | 6. Tax Recommendation and Report Generation | `src/components/OptimizerView.tsx`, `src/components/ReportsView.tsx`, `src/components/PrintableTaxStatement.tsx` | Exact delta savings tests passing; CSV/JSON/A4 print built | Optimizer screen + A4 Print Preview |
| **M3** | 7. SQLite Database Implementation | `server/db.ts` | 9 relational tables; close/reopen persistence test passed (`phase5.test.ts`) | DB schema/tables list or saved plans after refresh |
| **M3** | 8. User Authentication Implementation | `server/auth.ts`, `src/components/AuthModal.tsx` | Salted `scrypt`, timing-safe verify, duplicate email `409` passing | Sign Up / Sign In modal |
| **M3** | 9. Session Management and Access Protection | `server/auth.ts`, `server.ts` | `401` unauth, `403` CSRF, cross-user `404` & ID remapping passing | Profile switcher & Network 401/200 check |
| **M4** | 10. Landing Page and Authentication Interface | `src/components/OverviewView.tsx`, `src/components/ProfileSwitcher.tsx` | TypeScript + Vite build clean | Desktop & Mobile Overview + Multi-Profile |
| **M4** | 11. Tax Planning Dashboard Development | `src/components/WhatIfView.tsx`, `src/components/AdvanceTaxView.tsx`, `src/components/DocumentImportView.tsx` | Build clean; PDF validation & Advance Tax persistence tests passing | What-If chart, Advance Tax table, Form 16 screen |
| **M4** | 12. AI Insights and Chat Interface | `src/components/AdvisorView.tsx`, `src/components/SafeMarkdown.tsx` | Build clean; zero `dangerouslySetInnerHTML`; timeouts & Zod checks active | Live AI advice, Markdown chat, stale banner |
| **M5** | 13. Tax Engine Accuracy Validation | `tests/taxEngine.test.ts`, `docs/TAX_TEST_MATRIX.md` | 37/37 Node tests passing; TM-01..TM-15 recorded | Test output screenshot + matrix table |
| **M5** | 14. Functional and Error Handling Testing | `tests/phase4.test.ts`, `tests/phase5.test.ts` | SQLi, CSRF, malformed JSON `400`, missing API `404`, encrypted PDF `422` passing | Error alert screenshots (e.g. encrypted PDF / invalid JSON) |
| **M5** | 15. Deployment Preparation and Production Configuration | `package.json`, `docs/QA_SECURITY_AND_DEPLOYMENT.md`, `README.md` | `npm run build` + `node dist/server.mjs` smoke test verified | Build log + deployment checklist (not yet externally deployed) |
