"""
Standalone Python + Flask + SQLite Reference Server — Skill Wallet Technical Demo.

IMPORTANT:
This is a separate executable reference implementation fulfilling Python, Flask,
and SQLite coursework requirements (M3 & M5). It does NOT replace or conflict
with the production Node.js + Express + `node:sqlite` web app running at port 3000.

Run:
    cd flask_reference
    python3 -m venv .venv && source .venv/bin/activate
    pip install -r requirements.txt
    python3 app.py   # Starts on http://127.0.0.1:5001
"""

from __future__ import annotations

import os
import sqlite3
from functools import wraps
from typing import Any, Callable

from flask import Flask, g, jsonify, request

from db import ReferenceTaxDB
from tax_engine import compute_tax_comparison


def create_app(db_path: str | None = None) -> Flask:
    app = Flask(__name__)
    db = ReferenceTaxDB(db_path or os.environ.get("FLASK_SQLITE_DB_PATH") or os.path.join(os.path.dirname(__file__), "reference_tax.sqlite"))

    def require_auth(fn: Callable[..., Any]) -> Callable[..., Any]:
        @wraps(fn)
        def wrapper(*args: Any, **kwargs: Any) -> Any:
            auth_header = request.headers.get("Authorization", "")
            token = auth_header[7:].strip() if auth_header.startswith("Bearer ") else ""
            if not token:
                return jsonify({"error": "Missing Bearer session token."}), 401
            user = db.get_user_by_token(token)
            if not user:
                return jsonify({"error": "Invalid or expired session token."}), 401
            g.current_user = user
            g.session_token = token
            return fn(*args, **kwargs)

        return wrapper

    @app.get("/api/health")
    def health() -> Any:
        return jsonify({"status": "ok", "runtime": "python-flask-sqlite", "financialYear": "FY 2025-26"})

    @app.post("/api/auth/register")
    def register() -> Any:
        body = request.get_json(silent=True) or {}
        email = str(body.get("email", "")).strip()
        full_name = str(body.get("fullName", "")).strip()
        password = str(body.get("password", ""))
        if "@" not in email or len(full_name) < 2 or len(password) < 8:
            return jsonify({"error": "Valid email, name, and password (min 8 chars) required."}), 400
        try:
            user = db.create_user(email, full_name, password)
        except sqlite3.IntegrityError:
            return jsonify({"error": "Email already registered."}), 409
        token = db.create_session(user["id"])
        return jsonify({"user": user, "token": token}), 201

    @app.post("/api/auth/login")
    def login() -> Any:
        body = request.get_json(silent=True) or {}
        user = db.authenticate_user(str(body.get("email", "")), str(body.get("password", "")))
        if not user:
            return jsonify({"error": "Invalid email or password."}), 401
        token = db.create_session(user["id"])
        return jsonify({"user": user, "token": token})

    @app.post("/api/auth/logout")
    @require_auth
    def logout() -> Any:
        db.delete_session(g.session_token)
        return jsonify({"ok": True})

    @app.get("/api/auth/me")
    @require_auth
    def me() -> Any:
        return jsonify({"user": g.current_user})

    @app.post("/api/tax/compute")
    def compute() -> Any:
        body = request.get_json(silent=True) or {}
        if not isinstance(body.get("income"), dict):
            return jsonify({"error": "Payload must include an 'income' object."}), 400
        return jsonify(compute_tax_comparison(body))

    @app.get("/api/plans")
    @require_auth
    def list_plans() -> Any:
        return jsonify({"plans": db.list_plans(g.current_user["id"])})

    @app.post("/api/plans")
    @require_auth
    def save_plan() -> Any:
        body = request.get_json(silent=True) or {}
        name = str(body.get("name", "")).strip()
        tax_input = body.get("input")
        if not name or not isinstance(tax_input, dict):
            return jsonify({"error": "Plan name and tax input object required."}), 400
        summary = compute_tax_comparison(tax_input)
        plan = db.create_plan(g.current_user["id"], name, str(body.get("notes", "")), tax_input, summary)
        return jsonify({"plan": plan}), 201

    @app.delete("/api/plans/<plan_id>")
    @require_auth
    def delete_plan(plan_id: str) -> Any:
        deleted = db.delete_plan(g.current_user["id"], plan_id)
        if not deleted:
            return jsonify({"error": "Plan not found."}), 404
        return jsonify({"ok": True})

    return app


if __name__ == "__main__":
    app = create_app()
    port = int(os.environ.get("PORT", "5001"))
    app.run(host="127.0.0.1", port=port, debug=False)
