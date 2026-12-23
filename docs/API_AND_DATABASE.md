# Database Schema & API Documentation

## 1. Production Database (`node:sqlite`, `server/db.ts`)
- **Engine:** Built-in Node.js `node:sqlite` (`DatabaseSync`), WAL mode enabled on file databases, `PRAGMA foreign_keys = ON`.
- **Default Path:** `./data/tax_assistant.sqlite` (configurable via `SQLITE_DB_PATH`).
- **SQL Safety:** All queries use `?` positional parameter binding.

### Relational Tables
1. `users`: `id (PK)`, `email (UNIQUE COLLATE NOCASE)`, `full_name`, `password_hash` (salted `scrypt$N$r$p$salt$hash`), `created_at`, `updated_at`.
2. `sessions`: `token_hash (PK, SHA-256 hex)`, `user_id (FK -> users CASCADE)`, `created_at`, `expires_at` (7-day TTL).
3. `tax_profiles`: `id (PK)`, `user_id (FK -> users CASCADE)`, `name`, `is_active`, `input_json`, `created_at`, `updated_at`.
4. `saved_plans`: `id (PK)`, `user_id (FK -> users CASCADE)`, `profile_id (FK -> tax_profiles SET NULL)`, `name`, `notes`, `input_json`, `summary_json`, `saved_at`.
5. `chat_messages`: `id (PK)`, `user_id (FK -> users CASCADE)`, `profile_id (FK -> tax_profiles CASCADE)`, `role ('user'|'assistant')`, `content`, `created_at`.
6. `advisory_plans`: `id (PK)`, `user_id (FK -> users CASCADE)`, `profile_id (FK -> tax_profiles CASCADE)`, `advisory_json`, `generated_at`.
7. `curriculum_progress`: `(user_id, item_id) PK`, `completed_at`.
8. `advance_tax_payments`: `(user_id, profile_id, quarter 'Q1'..'Q4') PK`, `paid`, `paid_amount`, `paid_date`, `notes`, `updated_at`.
9. `skill_wallet_tasks`: `(user_id, task_id) PK`, `status ('not_started'|'in_progress'|'completed')`, `evidence_note`, `screenshot_name`, `updated_at`.

## 2. Production Express API (`server.ts`, Port 3000)
All `/api/*` endpoints apply rate limiting, session attachment, security headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`), and CSRF verification (`X-Requested-With: TaxSavingAssistant` or matching `Origin`). Unknown `/api/*` routes return JSON `404`. Malformed JSON returns JSON `400`. Oversized payloads return JSON `413`.

### Public & Health Routes
- `GET /api/health` — Returns `{ status: "ok", financialYear, storage: "node:sqlite", aiConfigured }`.
- `POST /api/tax/compute` — Validates `TaxProfileInput` via Zod and returns `TaxComparisonResult`.

### Authentication Routes
- `POST /api/auth/register` — Creates user (`scrypt` hash), seeds default profile, sets `HttpOnly` session cookie.
- `POST /api/auth/login` — Verifies `scrypt` password with `crypto.timingSafeEqual`, creates SHA-256 session.
- `POST /api/auth/logout` — Deletes session hash from SQLite and clears cookie.
- `GET /api/auth/me` — Returns `{ user }` (never `passwordHash`) or `{ user: null }`.

### Protected Routes (`401` if unauthenticated; strict `user_id` ownership checks)
- `GET /api/profiles`, `POST /api/profiles`, `PUT /api/profiles/:id`, `DELETE /api/profiles/:id` (cannot delete last profile).
- `GET /api/plans`, `POST /api/plans` (server recomputes summary authoritatively), `DELETE /api/plans/:id`.
- `GET /api/chat-history?profileId=`, `DELETE /api/chat-history?profileId=`.
- `GET /api/advisory?profileId=`, `GET /api/advisory/history?profileId=`.
- `GET /api/curriculum`, `PUT /api/curriculum`.
- `GET /api/advance-tax?profileId=`, `PUT /api/advance-tax`.
- `GET /api/skill-wallet`, `PUT /api/skill-wallet`.
- `GET /api/backup/export` — Exports `schemaVersion: 1` JSON excluding passwords, hashes, tokens, and API keys.
- `POST /api/backup/restore` — Strictly validates `schemaVersion: 1`, `mode: "merge"|"replace"`, recomputes plan summaries server-side, and remaps all profile IDs to freshly minted IDs owned by the requesting user (`2 MB` body limit).

### AI Routes (rate-limited, server-side `GEMINI_API_KEY`, timeouts)
- `POST /api/ai/parse-profile` — Natural-language extraction (25s timeout, Zod output validation).
- `POST /api/ai/advise` — Structured advisory plan grounded in computed numbers (25s timeout, saves to SQLite if signed in).
- `POST /api/ai/chat` — SSE streaming chat grounded in live computed figures (45s timeout, saves exchange if signed in).
- `POST /api/ai/extract-document` — In-memory PDF extraction (`10 MB` JSON limit, `6 MB` decoded PDF max, requires `userConsented: true`, verifies `%PDF-` magic header, rejects `/Encrypt` PDFs with HTTP `422`, 45s timeout, `store: false`).

## 3. Standalone Python + Flask Reference API (`flask_reference/app.py`, Port 5001)
Uses separate `reference_tax.sqlite` and Bearer token sessions (`hashlib.scrypt` + SHA-256 token digests):
- `GET /api/health`
- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- `POST /api/tax/compute`
- `GET /api/plans`, `POST /api/plans`, `DELETE /api/plans/<plan_id>`
