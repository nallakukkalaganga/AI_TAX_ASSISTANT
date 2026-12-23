# Python + Flask + SQLite Reference Implementation (Skill Wallet Demo)

> **Important Distinction**
> - **Production Web Application (repository root)**: React 19 + TypeScript + Vite + Express + embedded **`node:sqlite`** running on port **3000**.
> - **Skill Wallet Reference Implementation (`flask_reference/`)**: Standalone, executable **Python 3 + Flask + `sqlite3`** service running on port **5001** to fulfill Python, Flask, and SQLite coursework requirements (Milestones **M3 & M5**). It uses its own separate SQLite database (`reference_tax.sqlite`) and does **not** conflict with the live Node.js app or its authentication cookies.

## Files
- `tax_engine.py` — FY 2025–26 (AY 2026–27) Indian Income Tax engine (New & Old regimes, Section 87A rebate + marginal relief, HRA, Employer NPS 80CCD(2), Family Pension u/s 57(iia), House Property ₹2L cap, Capital Gains u/s 111A/112A/112, surcharge + 15% CG cap + 4% cess).
- `db.py` — Parameterized `sqlite3` persistence layer, salted `hashlib.scrypt` password hashing with `hmac.compare_digest`, SHA-256 hashed session tokens, and strict `user_id` ownership checks.
- `app.py` — Runnable Flask REST API server with Bearer token session auth.
- `tests/test_reference.py` — Standard-library `unittest` suite verifying tax calculations, `scrypt` hashing, sessions, and ownership isolation.

## Run Unit Tests (No External Packages Needed)
```bash
python3 -m unittest discover -s flask_reference/tests -v
```

## Run the Flask API Server
```bash
cd flask_reference
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python3 app.py
```

The server listens on `http://127.0.0.1:5001` with endpoints:
- `GET /api/health`
- `POST /api/auth/register` (`email`, `fullName`, `password`)
- `POST /api/auth/login` (`email`, `password`)
- `POST /api/auth/logout` (Bearer token)
- `GET /api/auth/me` (Bearer token)
- `POST /api/tax/compute` (FY 2025–26 comparison JSON)
- `GET /api/plans`, `POST /api/plans`, `DELETE /api/plans/<plan_id>` (Bearer token, scoped strictly to the signed-in user)

## Security Notes
- Passwords are stored as unique per-user salted `scrypt` hashes (`hashlib.scrypt`).
- Session tokens are stored only as SHA-256 digests in SQLite.
- All SQL queries use `?` parameter binding.
- No API keys or secrets are stored or exposed in this reference package.
