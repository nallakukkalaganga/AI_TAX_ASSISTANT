# QA, Security & Production Deployment Report

## 1. Automated Test Results (Executed `2026-12-23`)
| Suite | Command | Result |
| --- | --- | --- |
| Node.js Unit & Integration (`tests/*.test.ts`) | `npm run test:all` | **37 / 37 passed** (0 failed) |
| Python/Flask Reference (`flask_reference/tests/`) | `python3 -m unittest discover -s flask_reference/tests -v` | **4 / 4 passed** (0 failed) |
| TypeScript Static Verification | `npm run lint` (`tsc --noEmit`) | **Passed** (0 errors) |
| Production Build | `npm run build` (`vite build` + `esbuild`) | **Passed** (`dist/index.html` + `dist/server.mjs`) |
| Production Bundle Smoke Test | `PORT=3099 NODE_ENV=production node dist/server.mjs` | **Passed** (`/api/health` 200, `/` 200, `/api/nope` JSON 404, clean `SIGTERM` shutdown) |

## 2. Verified Defects Found & Fixed in Phase 5
1. **Production static asset path (`server.ts`):** When started with `node dist/server.mjs`, `__dirname` pointed to `dist/`, so `path.resolve(__dirname, 'dist')` looked inside `dist/dist`. Fixed to detect whether `index.html` resides directly inside `__dirname` or `./dist`.
2. **Error response consistency (`server.ts`):** Added clean JSON `404` handler for unknown `/api/*` paths and Express error middleware returning JSON `400` for malformed JSON and `413` for oversized bodies (no HTML stack traces).
3. **Graceful shutdown (`server.ts`):** Added `SIGTERM`/`SIGINT` handlers to close the HTTP server and SQLite database cleanly.
4. **Python reference gross capital gains (`flask_reference/tax_engine.py`):** Saved pre-absorption gross CG figures before deducting unexhausted resident basic exemption so `grossIncome` is never understated. Verified by new Python unit test.
5. **Write debouncing & dead code (`src/App.tsx`):** Debounced `PUT /api/advance-tax` and `PUT /api/skill-wallet` requests (400ms) to avoid per-keystroke API bursts, and removed unused `handleToggleCurriculum`.

## 3. Security Testing Summary
| Check | Method | Result |
| --- | --- | --- |
| Password hashing (`scrypt` + per-user salt + `timingSafeEqual`) | Automated (`dbAuth.test.ts`, `test_reference.py`) | Pass |
| Session tokens hashed (SHA-256) in SQLite, expiry enforced | Automated (`dbAuth.test.ts`) | Pass |
| Unauthenticated access blocked (`401` on protected routes) | Automated (`apiAuth.test.ts`, `phase4.test.ts`) + live curl | Pass |
| Cross-user ownership isolation & ID remapping on restore | Automated (`phase4.test.ts`, `dbAuth.test.ts`) | Pass |
| SQL injection payloads in email/name/delete params | Automated (`phase5.test.ts`) | Pass |
| Cross-origin CSRF rejection (`403`) & missing header guard | Automated (`phase5.test.ts`) | Pass |
| `X-Content-Type-Options: nosniff` header | Automated (`phase5.test.ts`) | Pass |
| PDF upload consent, `%PDF-` magic header, `/Encrypt` `422` | Automated (`phase4.test.ts`) | Pass |
| Backup excludes passwords, hashes, tokens, API keys | Automated (`phase4.test.ts`) | Pass |
| Static scan for `dangerouslySetInnerHTML`, `window.alert/confirm/open`, leaked keys | `grep` across `src/`, `server/`, `server.ts`, `flask_reference/` | Clean |

## 4. Functional Status & Manual Browser Checks Remaining
All 9 modules (Calculator, Optimizer, AI Advisor, Multi-Profile, What-If Simulator, Form 16 Upload, Advance Tax Calendar, Backup/Restore, Skill Wallet M1–M5) are wired into the UI with automated backend/logic coverage. **Not executed in an automated headless browser during this run** — manually verify:
- Responsive rendering at desktop, tablet, and mobile viewports (including drawer menu & tables).
- Live Gemini AI responses, streaming Markdown formatting, Stop Generating, Copy, and stale banner in **AI Advisor**.
- Uploading an unencrypted real Form 16 PDF and confirming the editable review table before import.
- Browser A4 Print Preview layout for `PrintableTaxStatement`.

## 5. Production Deployment Guide
> **Deployment Status:** The application is **build-verified and ready for deployment**, **not** deployed to an external target environment by this turn.

1. Set environment secrets in your hosting platform (never commit `.env`):
   - `GEMINI_API_KEY` (required for AI Advisor, parser, and Form 16 extraction)
   - `NODE_ENV=production`
   - `PORT=3000` (or platform-assigned port)
   - `SQLITE_DB_PATH` pointing to a **persistent mounted volume** (ephemeral container disks reset SQLite files on redeploy)
2. Build command: `npm run build`
3. Start command: `npm start` (runs `node dist/server.mjs`)
4. Health check endpoint: `GET /api/health` (expects HTTP `200`, `{ "status": "ok" }`)
5. **Known Operational Limitations:**
   - Rate limiter buckets live in memory (resets on restart; single-instance deployment recommended for SQLite).
   - `flask_reference/` requires `pip install -r flask_reference/requirements.txt` in a venv to launch the Flask HTTP server (stdlib `unittest` runs without extra installs).
   - `node:sqlite` prints Node's standard experimental warning on startup (`Node v22.24.0`).
