# Tax Saving Assistant — FY 2025–26 (AY 2026–27)

An AI-powered Indian income tax planning and optimisation web application comparing Old and New Tax Regimes under FY 2025–26 (AY 2026–27) Union Budget provisions.

**Live Application:** *Pending publication — `[LIVE_FRONTEND_URL_PENDING_PUBLICATION]`*

---

## Project Objectives
- Provide a deterministic FY 2025–26 Indian income tax engine covering Old vs New Regime slabs, deductions, exemptions, capital gains, Section 87A rebate and marginal relief, surcharge and marginal relief, 4% cess, rounding, and TDS/refund balances.
- Help taxpayers quantify remaining statutory deduction headroom and breakeven crossover thresholds mathematically.
- Offer grounded AI planning advice, streaming conversational Q&A, natural-language profile entry, and Form 16 / salary slip PDF extraction via the server-side Gemini Interactions API.
- Persist user accounts, profiles, saved plans, chat/advisory history, advance tax records, and Skill Wallet progress securely in embedded SQLite (`node:sqlite`) with salted `scrypt` authentication, HTTP-only sessions, CSRF protection, and strict per-user/per-profile isolation.
- Provide a standalone Python 3 + Flask + `sqlite3` reference implementation in `flask_reference/` for Skill Wallet coursework demonstration.

---

## Key Features
- **FY 2025–26 Tax Calculator:** Old vs New Regime slabs, Standard Deduction (₹75,000 New / ₹50,000 Old), HRA (metro/non-metro), Sec 80C / 80CCD(1B) / 80CCD(2) / 80D (incl. ₹5,000 preventive sub-limit) / 80E / 80G categories / 80GG / 80TTA / 80TTB, Family Pension u/s 57(iia), House Property loss cap (incl. vacant let-out), Capital Gains (111A, 112A, 112, STCG Other), Sec 87A rebate + marginal relief, surcharge + marginal relief + 15% CG surcharge cap, 4% cess, Sec 288A/288B rounding, and TDS/refund balance.
- **Deduction Optimizer:** Exact remaining statutory caps, marginal delta rupee savings from the tax engine, and breakeven deduction analysis (`zero_old`, `match_new`, `already_winning`).
- **AI Tax Advisor:** Structured FY 2025–26 action plans and streaming Markdown chat grounded in live computed figures, safe React Markdown rendering (no `dangerouslySetInnerHTML`), `AbortController` Stop Generating, Copy, Retry, persistent SQLite history, stale-advisory alerts (preserving prior advice), immediate HTTP `429` quota handling, and automatic Free-Tier fallback from `gemini-helium` to `gemini-3.5-flash-lite` on `429`/`503`.
- **Multi-Profile Management:** Authenticated users can create, rename, switch, and delete isolated profiles (`Self`, `Spouse`, `Parent`, etc.) with independent inputs, saved plans, chat/advisory history, and advance tax records. Guests retain local browser mode.
- **What-If Tax Simulator:** Up to 5 independent hypothetical scenarios with side-by-side comparison matrix, delta vs baseline, Recharts visualisation, save-to-plans, and CSV export.
- **Form 16 / Salary Slip Upload:** In-memory PDF upload (max 6 MB) with explicit consent checkbox, `%PDF-` magic header check, encrypted PDF rejection (`422`), editable verification step, duplicate-income notice, and merge/replace import. Uploaded PDFs are never stored to disk or SQLite.
- **Advance Tax Calendar (FY 2025–26):** Schedule u/s 208, 211, 207(2), and presumptive 44AD/44ADA with payment tracking and remaining balance.
- **Plans, Reports & JSON Backup/Restore:** Snapshot comparison, CSV/JSON exports, printable A4 tax statements, and secret-free authenticated JSON account backup/restore with ID remapping.
- **Skill Wallet M1–M5 Tracker:** Tracks 5 milestones and 15 tasks defaulting to *Not Started*, with evidence notes, screenshot references, and CSV/JSON export.

---

## Technology Stack
- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Vite 8, Recharts, Lucide React
- **Production Backend:** Node.js `>= 22.5` (built-in `node:sqlite`), Express 4, Zod 4, `@google/genai` (Interactions API), esbuild
- **Authentication & Security:** Salted `scrypt` password hashing (`crypto.scrypt` + `timingSafeEqual`), SHA-256 hashed session tokens in `HttpOnly` cookies, CSRF Origin/`X-Requested-With` checks, per-user/IP rate limiting, security headers, sanitized server-side AI error logging
- **Standalone Academic Reference:** Python 3, Flask `3.1.0`, `sqlite3` (`flask_reference/`, port `5001`)

---

## Architecture & Project Structure
- **Production Web App (repository root, port `3000`):** React SPA + Express API + `node:sqlite` (`./data/tax_assistant.sqlite`).
- **Standalone Flask Reference (`flask_reference/`, port `5001`):** Separate executable demo using `reference_tax.sqlite` (does not interfere with Node.js authentication or data).

```text
.
├── server.ts                  # Express entrypoint, API routes, Vite dev middleware, Gemini AI integration
├── server/
│   ├── auth.ts                # Scrypt hashing, sessions, cookies, CSRF guard, rate limiter
│   └── db.ts                  # node:sqlite schema (9 tables) and ownership-scoped queries
├── src/
│   ├── App.tsx                # Application shell, navigation, auth/profile sync
│   ├── main.tsx               # React entry point
│   ├── index.css              # Tailwind CSS v4 styles
│   ├── components/            # 15 modular UI views and shared components
│   └── lib/                   # taxEngine, taxTypes, formatters, apiClient, curriculum
├── tests/                     # Automated Node.js test suite (5 test files, 37 tests)
├── docs/                      # Architecture, DB, API, tax matrix, QA & Skill Wallet docs
├── flask_reference/           # Standalone Python 3 + Flask + sqlite3 reference (4 tests)
├── index.html                 # HTML entry point and metadata
├── vite.config.ts             # Vite 8 build and dev configuration
├── tsconfig.json              # TypeScript configuration
├── metadata.json              # Application metadata
├── bun.lock                   # Repository lockfile (Bun)
├── package.json               # Scripts and dependencies
├── .env.example               # Environment variable template (placeholders only)
└── .gitignore                 # Excludes secrets, local DBs, build outputs & dependencies
```

---

## Environment Variables
Copy `.env.example` to `.env` for local runs. Never commit `.env` or real secrets.

| Variable | Used By | Required | Default | Purpose |
| --- | --- | --- | --- | --- |
| `GEMINI_API_KEY` | `server.ts` | Yes (for AI routes) | — | Server-side Gemini API key (`@google/genai`) |
| `PORT` | `server.ts`, `flask_reference/app.py` | No | `3000` (Node) / `5001` (Flask) | HTTP server port |
| `SQLITE_DB_PATH` | `server/db.ts` | No | `./data/tax_assistant.sqlite` | Persistent SQLite path for Node.js app |
| `NODE_ENV` | `server.ts` | No | unset (`development`) | Set to `production` to serve built `dist/` assets |
| `DISABLE_HMR` | `vite.config.ts` | No | unset | Set to `true` to disable Vite HMR/WebSocket in proxied previews |
| `APP_URL` | `.env.example` only | No | — | Hosting platform origin metadata (not read directly in app code) |
| `FLASK_SQLITE_DB_PATH` | `flask_reference/app.py` | No | `flask_reference/reference_tax.sqlite` | Optional SQLite path for the standalone Flask reference |

---

## Getting Started

### Prerequisites
- **Node.js `>= 22.5`** (required for built-in `node:sqlite`; tested on `v22.24.0`)
- **Bun** (matches the repository's `bun.lock`; environment has `bun 1.4.5`) or **npm** (`package.json` compatible; no `package-lock.json` is committed)
- **Python 3** (optional, only for `flask_reference/`)

### Install Dependencies
```bash
# Preferred (uses committed bun.lock — not re-executed during final audit)
bun install --frozen-lockfile

# Alternative (reads package.json without a lockfile — not re-executed during final audit)
npm install
```

### Configure Environment
```bash
cp .env.example .env
# Set GEMINI_API_KEY in .env before calling AI Advisor, Smart Parser, or Form 16 Import
```

### Run Development Server
```bash
# Express + Vite middleware on http://localhost:3000
npm run dev
```

### Production Build & Start
```bash
# TypeScript type-check (verified: 0 errors)
npm run lint

# Build frontend (dist/) and bundled server (dist/server.mjs) (verified)
npm run build

# Run production server (serves dist/ on PORT, default 3000)
NODE_ENV=production npm start
```

### Standalone Python/Flask Reference (Optional)
*Setup commands below are provided for local execution and were not re-executed during the final audit.*

```bash
cd flask_reference
python3 -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python3 app.py              # Runs on http://127.0.0.1:5001
```

---

## Testing & Verification
Run both automated suites:
```bash
npm run test:all
python3 -m unittest discover -s flask_reference/tests -v
```

| Check | Command / Scope | Verified Result |
| --- | --- | --- |
| Node.js Test Suite | `npm run test:all` (`tests/*.test.ts`: tax engine, SQLite/scrypt, API/ownership, Phase 4, Phase 5) | **37 / 37 passed** |
| Python Reference Tests | `python3 -m unittest discover -s flask_reference/tests -v` (`flask_reference/tests/test_reference.py`) | **4 / 4 passed** |
| TypeScript Check | `npm run lint` (`tsc --noEmit`) | **0 errors** |
| Production Build | `npm run build` (`vite build && esbuild ...`) | **Succeeded** |

---

## Screenshots
*Screenshots pending capture before final submission. Recommended location: `docs/screenshots/`.*

| Screen | Planned Asset Path | Status |
| --- | --- | --- |
| Overview Dashboard (Old vs New Comparison) | `docs/screenshots/overview.png` | Pending |
| Tax Calculator & Capital Gains | `docs/screenshots/calculator.png` | Pending |
| AI Tax Advisor & Action Plan | `docs/screenshots/advisor.png` | Pending |
| What-If Simulator & Charts | `docs/screenshots/what-if.png` | Pending |
| Printable A4 Tax Statement | `docs/screenshots/report.png` | Pending |

---

## Documentation
- [Database & API Reference (`docs/API_AND_DATABASE.md`)](docs/API_AND_DATABASE.md)
- [QA, Security & Deployment Guide (`docs/QA_SECURITY_AND_DEPLOYMENT.md`)](docs/QA_SECURITY_AND_DEPLOYMENT.md)
- [Skill Wallet M1–M5 Evidence Checklist (`docs/SKILL_WALLET_EVIDENCE.md`)](docs/SKILL_WALLET_EVIDENCE.md)
- [FY 2025–26 Tax Calculation Test Matrix (`docs/TAX_TEST_MATRIX.md`)](docs/TAX_TEST_MATRIX.md)
- [Flask Reference README (`flask_reference/README.md`)](flask_reference/README.md)

---

## Disclaimer
Calculations reflect FY 2025–26 (AY 2026–27) Indian Income Tax provisions for planning and educational purposes. Verify complex filings (such as business income, ESOPs, foreign assets, or special capital gains cases) with a practicing Chartered Accountant.
