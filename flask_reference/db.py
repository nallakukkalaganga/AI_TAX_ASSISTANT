"""
SQLite Database & Salted Scrypt Auth Module — Python Reference Implementation.

Demonstrates parameterized SQLite queries, salted `hashlib.scrypt` password
hashing with `hmac.compare_digest`, SHA-256 hashed session tokens, and strict
per-user ownership enforcement.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import os
import secrets
import sqlite3
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional


DEFAULT_DB_PATH = os.path.join(os.path.dirname(__file__), "reference_tax.sqlite")


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    derived = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt.encode("utf-8"),
        n=16384,
        r=8,
        p=1,
        dklen=64,
    )
    return f"scrypt$16384$8$1${salt}${derived.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    parts = stored_hash.split("$")
    if len(parts) != 6 or parts[0] != "scrypt":
        return False
    n, r, p, salt, expected_hex = int(parts[1]), int(parts[2]), int(parts[3]), parts[4], parts[5]
    expected = bytes.fromhex(expected_hex)
    derived = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt.encode("utf-8"),
        n=n,
        r=r,
        p=p,
        dklen=len(expected),
    )
    return hmac.compare_digest(derived, expected)


def hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


class ReferenceTaxDB:
    def __init__(self, db_path: str = DEFAULT_DB_PATH) -> None:
        self.db_path = db_path
        self.conn = sqlite3.connect(db_path, check_same_thread=False)
        self.conn.row_factory = sqlite3.Row
        self.conn.execute("PRAGMA foreign_keys = ON;")
        self._init_schema()

    def _init_schema(self) -> None:
        self.conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                email TEXT NOT NULL UNIQUE COLLATE NOCASE,
                full_name TEXT NOT NULL,
                password_hash TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS sessions (
                token_hash TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                expires_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS saved_plans (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                name TEXT NOT NULL,
                notes TEXT NOT NULL DEFAULT '',
                input_json TEXT NOT NULL,
                summary_json TEXT NOT NULL,
                saved_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );
            """
        )
        self.conn.commit()

    def close(self) -> None:
        self.conn.close()

    def create_user(self, email: str, full_name: str, password: str) -> Dict[str, Any]:
        user_id = f"usr_{uuid.uuid4()}"
        now = datetime.now(timezone.utc).isoformat()
        pw_hash = hash_password(password)
        self.conn.execute(
            "INSERT INTO users (id, email, full_name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)",
            (user_id, email.strip().lower(), full_name.strip(), pw_hash, now),
        )
        self.conn.commit()
        return {"id": user_id, "email": email.strip().lower(), "fullName": full_name.strip(), "createdAt": now}

    def authenticate_user(self, email: str, password: str) -> Optional[Dict[str, Any]]:
        row = self.conn.execute(
            "SELECT id, email, full_name, password_hash, created_at FROM users WHERE email = ?",
            (email.strip().lower(),),
        ).fetchone()
        if not row or not verify_password(password, row["password_hash"]):
            return None
        return {"id": row["id"], "email": row["email"], "fullName": row["full_name"], "createdAt": row["created_at"]}

    def create_session(self, user_id: str, ttl_days: int = 7) -> str:
        raw_token = secrets.token_urlsafe(32)
        expires = (datetime.now(timezone.utc) + timedelta(days=ttl_days)).isoformat()
        self.conn.execute(
            "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
            (hash_token(raw_token), user_id, expires),
        )
        self.conn.commit()
        return raw_token

    def get_user_by_token(self, raw_token: str) -> Optional[Dict[str, Any]]:
        row = self.conn.execute(
            """
            SELECT u.id, u.email, u.full_name, u.created_at, s.expires_at
            FROM sessions s
            JOIN users u ON u.id = s.user_id
            WHERE s.token_hash = ?
            """,
            (hash_token(raw_token),),
        ).fetchone()
        if not row:
            return None
        if row["expires_at"] <= datetime.now(timezone.utc).isoformat():
            self.delete_session(raw_token)
            return None
        return {"id": row["id"], "email": row["email"], "fullName": row["full_name"], "createdAt": row["created_at"]}

    def delete_session(self, raw_token: str) -> None:
        self.conn.execute("DELETE FROM sessions WHERE token_hash = ?", (hash_token(raw_token),))
        self.conn.commit()

    def create_plan(self, user_id: str, name: str, notes: str, tax_input: Dict[str, Any], summary: Dict[str, Any]) -> Dict[str, Any]:
        plan_id = f"plan_{uuid.uuid4()}"
        saved_at = datetime.now(timezone.utc).isoformat()
        self.conn.execute(
            """
            INSERT INTO saved_plans (id, user_id, name, notes, input_json, summary_json, saved_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (plan_id, user_id, name.strip(), notes.strip(), json.dumps(tax_input), json.dumps(summary), saved_at),
        )
        self.conn.commit()
        return {"id": plan_id, "name": name.strip(), "notes": notes.strip(), "savedAt": saved_at, "summary": summary}

    def list_plans(self, user_id: str) -> List[Dict[str, Any]]:
        rows = self.conn.execute(
            "SELECT id, name, notes, input_json, summary_json, saved_at FROM saved_plans WHERE user_id = ? ORDER BY saved_at DESC",
            (user_id,),
        ).fetchall()
        return [
            {
                "id": r["id"],
                "name": r["name"],
                "notes": r["notes"],
                "input": json.loads(r["input_json"]),
                "summary": json.loads(r["summary_json"]),
                "savedAt": r["saved_at"],
            }
            for r in rows
        ]

    def delete_plan(self, user_id: str, plan_id: str) -> bool:
        cur = self.conn.execute(
            "DELETE FROM saved_plans WHERE id = ? AND user_id = ?",
            (plan_id, user_id),
        )
        self.conn.commit()
        return cur.rowcount > 0
