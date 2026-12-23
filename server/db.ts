import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { DEFAULT_TAX_INPUT, normalizeTaxInput } from '../src/lib/taxEngine.ts';
import type {
  AIAdvisoryResponse,
  ChatMessage,
  SavedTaxPlan,
  TaxProfileInput,
} from '../src/lib/taxTypes.ts';

export interface DbUser {
  id: string;
  email: string;
  fullName: string;
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicUser {
  id: string;
  email: string;
  fullName: string;
  createdAt: string;
}

export interface TaxProfileRecord {
  id: string;
  userId: string;
  name: string;
  isActive: boolean;
  input: TaxProfileInput;
  createdAt: string;
  updatedAt: string;
}

export interface SavedPlanRecord extends SavedTaxPlan {
  profileId: string | null;
}

const DEFAULT_DB_PATH = path.resolve(process.cwd(), 'data', 'tax_assistant.sqlite');

export function toPublicUser(user: DbUser): PublicUser {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    createdAt: user.createdAt,
  };
}

export class TaxDatabase {
  public readonly db: DatabaseSync;
  public readonly dbPath: string;

  constructor(dbPath?: string) {
    this.dbPath = dbPath || process.env.SQLITE_DB_PATH || DEFAULT_DB_PATH;
    if (this.dbPath !== ':memory:') {
      const dir = path.dirname(this.dbPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    }
    this.db = new DatabaseSync(this.dbPath);
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = 5000;
    `);
    if (this.dbPath !== ':memory:') {
      this.db.exec('PRAGMA journal_mode = WAL;');
    }

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE COLLATE NOCASE,
        full_name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        created_at TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
      CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

      CREATE TABLE IF NOT EXISTS tax_profiles (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        name TEXT NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 0,
        input_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_tax_profiles_user ON tax_profiles(user_id);

      CREATE TABLE IF NOT EXISTS saved_plans (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        profile_id TEXT,
        name TEXT NOT NULL,
        notes TEXT NOT NULL DEFAULT '',
        input_json TEXT NOT NULL,
        summary_json TEXT NOT NULL,
        saved_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (profile_id) REFERENCES tax_profiles(id) ON DELETE SET NULL
      );
      CREATE INDEX IF NOT EXISTS idx_saved_plans_user ON saved_plans(user_id);

      CREATE TABLE IF NOT EXISTS chat_messages (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        profile_id TEXT,
        role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
        content TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (profile_id) REFERENCES tax_profiles(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_chat_messages_user_profile ON chat_messages(user_id, profile_id, created_at);

      CREATE TABLE IF NOT EXISTS advisory_plans (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        profile_id TEXT,
        advisory_json TEXT NOT NULL,
        generated_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (profile_id) REFERENCES tax_profiles(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_advisory_plans_user_profile ON advisory_plans(user_id, profile_id, generated_at);

      CREATE TABLE IF NOT EXISTS curriculum_progress (
        user_id TEXT NOT NULL,
        item_id TEXT NOT NULL,
        completed_at TEXT NOT NULL,
        PRIMARY KEY (user_id, item_id),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS advance_tax_payments (
        user_id TEXT NOT NULL,
        profile_id TEXT NOT NULL,
        quarter TEXT NOT NULL CHECK(quarter IN ('Q1', 'Q2', 'Q3', 'Q4')),
        paid INTEGER NOT NULL DEFAULT 0,
        paid_amount REAL NOT NULL DEFAULT 0,
        paid_date TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL,
        PRIMARY KEY (user_id, profile_id, quarter),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (profile_id) REFERENCES tax_profiles(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS skill_wallet_tasks (
        user_id TEXT NOT NULL,
        task_id TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('not_started', 'in_progress', 'completed')),
        evidence_note TEXT NOT NULL DEFAULT '',
        screenshot_name TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL,
        PRIMARY KEY (user_id, task_id),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );
    `);
  }

  public close(): void {
    this.db.close();
  }

  // --- Users ---
  public createUser(email: string, fullName: string, passwordHash: string): DbUser {
    const id = `usr_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    const normalizedEmail = email.trim().toLowerCase();
    const cleanName = fullName.trim().slice(0, 80);

    const stmt = this.db.prepare(`
      INSERT INTO users (id, email, full_name, password_hash, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    stmt.run(id, normalizedEmail, cleanName, passwordHash, now, now);

    // Seed a default primary tax profile for the new user
    this.createProfile(id, DEFAULT_TAX_INPUT.profileName, DEFAULT_TAX_INPUT, true);

    return {
      id,
      email: normalizedEmail,
      fullName: cleanName,
      passwordHash,
      createdAt: now,
      updatedAt: now,
    };
  }

  public getUserByEmail(email: string): DbUser | null {
    const row = this.db
      .prepare('SELECT id, email, full_name, password_hash, created_at, updated_at FROM users WHERE email = ?')
      .get(email.trim().toLowerCase()) as Record<string, string> | undefined;
    if (!row) return null;
    return {
      id: row.id,
      email: row.email,
      fullName: row.full_name,
      passwordHash: row.password_hash,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  public getUserById(userId: string): DbUser | null {
    const row = this.db
      .prepare('SELECT id, email, full_name, password_hash, created_at, updated_at FROM users WHERE id = ?')
      .get(userId) as Record<string, string> | undefined;
    if (!row) return null;
    return {
      id: row.id,
      email: row.email,
      fullName: row.full_name,
      passwordHash: row.password_hash,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  // --- Sessions ---
  public createSession(userId: string, tokenHash: string, ttlDays = 7): { expiresAt: string } {
    const now = new Date();
    const expires = new Date(now.getTime() + ttlDays * 24 * 60 * 60 * 1000);
    this.pruneExpiredSessions();
    this.db
      .prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
      .run(tokenHash, userId, now.toISOString(), expires.toISOString());
    return { expiresAt: expires.toISOString() };
  }

  public getUserBySessionHash(tokenHash: string): DbUser | null {
    const now = new Date().toISOString();
    const row = this.db
      .prepare(`
        SELECT u.id, u.email, u.full_name, u.password_hash, u.created_at, u.updated_at, s.expires_at
        FROM sessions s
        JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = ?
      `)
      .get(tokenHash) as Record<string, string> | undefined;

    if (!row) return null;
    if (row.expires_at <= now) {
      this.deleteSession(tokenHash);
      return null;
    }
    return {
      id: row.id,
      email: row.email,
      fullName: row.full_name,
      passwordHash: row.password_hash,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  public deleteSession(tokenHash: string): void {
    this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
  }

  public pruneExpiredSessions(): void {
    this.db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(new Date().toISOString());
  }

  // --- Tax Profiles (strictly scoped by user_id) ---
  public listProfiles(userId: string): TaxProfileRecord[] {
    const rows = this.db
      .prepare(`
        SELECT id, user_id, name, is_active, input_json, created_at, updated_at
        FROM tax_profiles
        WHERE user_id = ?
        ORDER BY is_active DESC, updated_at DESC
      `)
      .all(userId) as Array<Record<string, unknown>>;

    return rows.map((row) => ({
      id: String(row.id),
      userId: String(row.user_id),
      name: String(row.name),
      isActive: Number(row.is_active) === 1,
      input: normalizeTaxInput(JSON.parse(String(row.input_json))),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    }));
  }

  public getProfileForUser(userId: string, profileId: string): TaxProfileRecord | null {
    const row = this.db
      .prepare(`
        SELECT id, user_id, name, is_active, input_json, created_at, updated_at
        FROM tax_profiles
        WHERE id = ? AND user_id = ?
      `)
      .get(profileId, userId) as Record<string, unknown> | undefined;

    if (!row) return null;
    return {
      id: String(row.id),
      userId: String(row.user_id),
      name: String(row.name),
      isActive: Number(row.is_active) === 1,
      input: normalizeTaxInput(JSON.parse(String(row.input_json))),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  public createProfile(
    userId: string,
    name: string,
    input: TaxProfileInput,
    setActive = false
  ): TaxProfileRecord {
    const id = `prof_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    const cleanInput = normalizeTaxInput({ ...input, profileName: name });
    const cleanName = cleanInput.profileName;

    if (setActive) {
      this.db.prepare('UPDATE tax_profiles SET is_active = 0 WHERE user_id = ?').run(userId);
    }

    this.db
      .prepare(`
        INSERT INTO tax_profiles (id, user_id, name, is_active, input_json, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .run(id, userId, cleanName, setActive ? 1 : 0, JSON.stringify(cleanInput), now, now);

    return {
      id,
      userId,
      name: cleanName,
      isActive: setActive,
      input: cleanInput,
      createdAt: now,
      updatedAt: now,
    };
  }

  public updateProfileForUser(
    userId: string,
    profileId: string,
    updates: { name?: string; input?: TaxProfileInput; isActive?: boolean }
  ): TaxProfileRecord | null {
    const existing = this.getProfileForUser(userId, profileId);
    if (!existing) return null;

    const now = new Date().toISOString();
    const nextInput = normalizeTaxInput(updates.input ?? existing.input);
    const nextName = (updates.name?.trim() || nextInput.profileName || existing.name).slice(0, 80);
    nextInput.profileName = nextName;
    const nextActive = updates.isActive ?? existing.isActive;

    if (updates.isActive === true) {
      this.db.prepare('UPDATE tax_profiles SET is_active = 0 WHERE user_id = ?').run(userId);
    }

    this.db
      .prepare(`
        UPDATE tax_profiles
        SET name = ?, is_active = ?, input_json = ?, updated_at = ?
        WHERE id = ? AND user_id = ?
      `)
      .run(nextName, nextActive ? 1 : 0, JSON.stringify(nextInput), now, profileId, userId);

    return {
      id: profileId,
      userId,
      name: nextName,
      isActive: nextActive,
      input: nextInput,
      createdAt: existing.createdAt,
      updatedAt: now,
    };
  }

  public deleteProfileForUser(userId: string, profileId: string): boolean {
    const profiles = this.listProfiles(userId);
    if (profiles.length <= 1) return false;
    const target = profiles.find((p) => p.id === profileId);
    if (!target) return false;

    const result = this.db
      .prepare('DELETE FROM tax_profiles WHERE id = ? AND user_id = ?')
      .run(profileId, userId);
    if (result.changes === 0) return false;

    if (target.isActive) {
      const remaining = this.listProfiles(userId);
      if (remaining[0]) {
        this.db
          .prepare('UPDATE tax_profiles SET is_active = 1 WHERE id = ? AND user_id = ?')
          .run(remaining[0].id, userId);
      }
    }
    return true;
  }

  // --- Saved Plans (strictly scoped by user_id) ---
  public listPlans(userId: string): SavedPlanRecord[] {
    const rows = this.db
      .prepare(`
        SELECT id, profile_id, name, notes, input_json, summary_json, saved_at
        FROM saved_plans
        WHERE user_id = ?
        ORDER BY saved_at DESC
        LIMIT 50
      `)
      .all(userId) as Array<Record<string, unknown>>;

    return rows.map((row) => ({
      id: String(row.id),
      profileId: row.profile_id ? String(row.profile_id) : null,
      name: String(row.name),
      notes: String(row.notes ?? ''),
      savedAt: String(row.saved_at),
      input: normalizeTaxInput(JSON.parse(String(row.input_json))),
      summary: JSON.parse(String(row.summary_json)) as SavedTaxPlan['summary'],
    }));
  }

  public createPlan(
    userId: string,
    payload: {
      profileId?: string | null;
      name: string;
      notes: string;
      input: TaxProfileInput;
      summary: SavedTaxPlan['summary'];
      savedAt?: string;
    }
  ): SavedPlanRecord {
    // Verify profileId belongs to user if provided
    let safeProfileId: string | null = null;
    if (payload.profileId) {
      const ownsProfile = this.getProfileForUser(userId, payload.profileId);
      if (ownsProfile) safeProfileId = ownsProfile.id;
    }

    const id = `plan_${crypto.randomUUID()}`;
    const savedAt = payload.savedAt || new Date().toISOString();
    const cleanName = payload.name.trim().slice(0, 120);
    const cleanNotes = payload.notes.trim().slice(0, 600);
    const cleanInput = normalizeTaxInput(payload.input);

    this.db
      .prepare(`
        INSERT INTO saved_plans (id, user_id, profile_id, name, notes, input_json, summary_json, saved_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        id,
        userId,
        safeProfileId,
        cleanName,
        cleanNotes,
        JSON.stringify(cleanInput),
        JSON.stringify(payload.summary),
        savedAt
      );

    return {
      id,
      profileId: safeProfileId,
      name: cleanName,
      notes: cleanNotes,
      savedAt,
      input: cleanInput,
      summary: payload.summary,
    };
  }

  public deletePlanForUser(userId: string, planId: string): boolean {
    const result = this.db
      .prepare('DELETE FROM saved_plans WHERE id = ? AND user_id = ?')
      .run(planId, userId);
    return Number(result.changes) > 0;
  }

  // --- Chat History (strictly scoped by user_id & optional profile_id) ---
  public listChatMessages(userId: string, profileId?: string | null): ChatMessage[] {
    let rows: Array<Record<string, unknown>>;
    if (profileId) {
      const ownsProfile = this.getProfileForUser(userId, profileId);
      if (!ownsProfile) return [];
      rows = this.db
        .prepare(`
          SELECT id, role, content, created_at
          FROM chat_messages
          WHERE user_id = ? AND profile_id = ?
          ORDER BY created_at ASC
          LIMIT 100
        `)
        .all(userId, profileId) as Array<Record<string, unknown>>;
    } else {
      rows = this.db
        .prepare(`
          SELECT id, role, content, created_at
          FROM chat_messages
          WHERE user_id = ? AND profile_id IS NULL
          ORDER BY created_at ASC
          LIMIT 100
        `)
        .all(userId) as Array<Record<string, unknown>>;
    }

    return rows.map((row) => ({
      id: String(row.id),
      role: row.role === 'assistant' ? 'assistant' : 'user',
      content: String(row.content),
      timestamp: String(row.created_at),
    }));
  }

  public appendChatMessage(
    userId: string,
    profileId: string | null,
    role: 'user' | 'assistant',
    content: string
  ): ChatMessage {
    let safeProfileId: string | null = null;
    if (profileId) {
      const ownsProfile = this.getProfileForUser(userId, profileId);
      if (ownsProfile) safeProfileId = ownsProfile.id;
    }
    const id = `msg_${crypto.randomUUID()}`;
    const timestamp = new Date().toISOString();
    const cleanContent = content.slice(0, 12000);

    this.db
      .prepare(`
        INSERT INTO chat_messages (id, user_id, profile_id, role, content, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `)
      .run(id, userId, safeProfileId, role, cleanContent, timestamp);

    return { id, role, content: cleanContent, timestamp };
  }

  public clearChatMessages(userId: string, profileId?: string | null): void {
    if (profileId) {
      this.db
        .prepare('DELETE FROM chat_messages WHERE user_id = ? AND profile_id = ?')
        .run(userId, profileId);
    } else {
      this.db.prepare('DELETE FROM chat_messages WHERE user_id = ?').run(userId);
    }
  }

  // --- Advisory Plans (strictly scoped by user_id) ---
  public saveAdvisory(
    userId: string,
    profileId: string | null,
    advisory: AIAdvisoryResponse
  ): void {
    let safeProfileId: string | null = null;
    if (profileId) {
      const ownsProfile = this.getProfileForUser(userId, profileId);
      if (ownsProfile) safeProfileId = ownsProfile.id;
    }
    const id = `adv_${crypto.randomUUID()}`;
    const generatedAt = advisory.generatedAt || new Date().toISOString();

    this.db
      .prepare(`
        INSERT INTO advisory_plans (id, user_id, profile_id, advisory_json, generated_at)
        VALUES (?, ?, ?, ?, ?)
      `)
      .run(id, userId, safeProfileId, JSON.stringify(advisory), generatedAt);
  }

  public getLatestAdvisory(userId: string, profileId?: string | null): AIAdvisoryResponse | null {
    const row = profileId
      ? (this.db
          .prepare(`
            SELECT advisory_json
            FROM advisory_plans
            WHERE user_id = ? AND profile_id = ?
            ORDER BY generated_at DESC
            LIMIT 1
          `)
          .get(userId, profileId) as Record<string, string> | undefined)
      : (this.db
          .prepare(`
            SELECT advisory_json
            FROM advisory_plans
            WHERE user_id = ?
            ORDER BY generated_at DESC
            LIMIT 1
          `)
          .get(userId) as Record<string, string> | undefined);

    if (!row) return null;
    return JSON.parse(row.advisory_json) as AIAdvisoryResponse;
  }

  public listAdvisories(
    userId: string,
    profileId?: string | null,
    limit = 10
  ): Array<{ id: string; advisory: AIAdvisoryResponse; generatedAt: string }> {
    const safeLimit = Math.min(25, Math.max(1, Math.floor(limit)));
    const rows = profileId
      ? (this.db
          .prepare(`
            SELECT id, advisory_json, generated_at
            FROM advisory_plans
            WHERE user_id = ? AND profile_id = ?
            ORDER BY generated_at DESC
            LIMIT ?
          `)
          .all(userId, profileId, safeLimit) as Array<Record<string, string>>)
      : (this.db
          .prepare(`
            SELECT id, advisory_json, generated_at
            FROM advisory_plans
            WHERE user_id = ?
            ORDER BY generated_at DESC
            LIMIT ?
          `)
          .all(userId, safeLimit) as Array<Record<string, string>>);

    return rows.map((row) => ({
      id: row.id,
      advisory: JSON.parse(row.advisory_json) as AIAdvisoryResponse,
      generatedAt: row.generated_at,
    }));
  }

  // --- Curriculum Progress (strictly scoped by user_id) ---
  public listCurriculumProgress(userId: string): string[] {
    const rows = this.db
      .prepare('SELECT item_id FROM curriculum_progress WHERE user_id = ? ORDER BY completed_at ASC')
      .all(userId) as Array<{ item_id: string }>;
    return rows.map((r) => r.item_id);
  }

  public setCurriculumProgress(userId: string, itemIds: string[]): string[] {
    const unique = Array.from(new Set(itemIds.map((id) => id.trim()).filter(Boolean))).slice(0, 100);
    const now = new Date().toISOString();
    this.db.prepare('DELETE FROM curriculum_progress WHERE user_id = ?').run(userId);
    const insert = this.db.prepare(
      'INSERT INTO curriculum_progress (user_id, item_id, completed_at) VALUES (?, ?, ?)'
    );
    for (const itemId of unique) {
      insert.run(userId, itemId.slice(0, 80), now);
    }
    return unique;
  }

  // --- Advance Tax Payments (strictly scoped by user_id & profile_id) ---
  public listAdvanceTaxPayments(
    userId: string,
    profileId: string
  ): Array<{
    quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4';
    paid: boolean;
    paidAmount: number;
    paidDate: string;
    notes: string;
  }> {
    if (!this.getProfileForUser(userId, profileId)) return [];
    const rows = this.db
      .prepare(`
        SELECT quarter, paid, paid_amount, paid_date, notes
        FROM advance_tax_payments
        WHERE user_id = ? AND profile_id = ?
        ORDER BY quarter ASC
      `)
      .all(userId, profileId) as Array<Record<string, unknown>>;

    return rows.map((r) => ({
      quarter: r.quarter as 'Q1' | 'Q2' | 'Q3' | 'Q4',
      paid: Number(r.paid) === 1,
      paidAmount: Number(r.paid_amount) || 0,
      paidDate: String(r.paid_date ?? ''),
      notes: String(r.notes ?? ''),
    }));
  }

  public saveAdvanceTaxPayments(
    userId: string,
    profileId: string,
    payments: Array<{
      quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4';
      paid: boolean;
      paidAmount: number;
      paidDate: string;
      notes: string;
    }>
  ): boolean {
    if (!this.getProfileForUser(userId, profileId)) return false;
    const now = new Date().toISOString();
    const upsert = this.db.prepare(`
      INSERT INTO advance_tax_payments (user_id, profile_id, quarter, paid, paid_amount, paid_date, notes, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, profile_id, quarter) DO UPDATE SET
        paid = excluded.paid,
        paid_amount = excluded.paid_amount,
        paid_date = excluded.paid_date,
        notes = excluded.notes,
        updated_at = excluded.updated_at
    `);
    for (const p of payments) {
      upsert.run(
        userId,
        profileId,
        p.quarter,
        p.paid ? 1 : 0,
        Math.max(0, Number(p.paidAmount) || 0),
        String(p.paidDate ?? '').slice(0, 20),
        String(p.notes ?? '').slice(0, 200),
        now
      );
    }
    return true;
  }

  // --- Skill Wallet M1-M5 Task Progress (strictly scoped by user_id) ---
  public listSkillWalletTasks(userId: string): Array<{
    taskId: string;
    status: 'not_started' | 'in_progress' | 'completed';
    evidenceNote: string;
    screenshotName: string;
    updatedAt: string;
  }> {
    const rows = this.db
      .prepare(`
        SELECT task_id, status, evidence_note, screenshot_name, updated_at
        FROM skill_wallet_tasks
        WHERE user_id = ?
        ORDER BY task_id ASC
      `)
      .all(userId) as Array<Record<string, unknown>>;

    return rows.map((r) => ({
      taskId: String(r.task_id),
      status:
        r.status === 'completed' || r.status === 'in_progress' ? r.status : 'not_started',
      evidenceNote: String(r.evidence_note ?? ''),
      screenshotName: String(r.screenshot_name ?? ''),
      updatedAt: String(r.updated_at ?? ''),
    }));
  }

  public saveSkillWalletTask(
    userId: string,
    task: {
      taskId: string;
      status: 'not_started' | 'in_progress' | 'completed';
      evidenceNote: string;
      screenshotName: string;
    }
  ): void {
    const now = new Date().toISOString();
    this.db
      .prepare(`
        INSERT INTO skill_wallet_tasks (user_id, task_id, status, evidence_note, screenshot_name, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id, task_id) DO UPDATE SET
          status = excluded.status,
          evidence_note = excluded.evidence_note,
          screenshot_name = excluded.screenshot_name,
          updated_at = excluded.updated_at
      `)
      .run(
        userId,
        task.taskId.slice(0, 40),
        task.status,
        task.evidenceNote.slice(0, 1500),
        task.screenshotName.slice(0, 160),
        now
      );
  }

  // --- Full Account JSON Backup Export (NEVER exports passwords/hashes/tokens/secrets) ---
  public exportUserBackup(userId: string) {
    const profiles = this.listProfiles(userId).map((p) => ({
      id: p.id,
      name: p.name,
      isActive: p.isActive,
      input: p.input,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    }));
    const plans = this.listPlans(userId);
    const curriculumCompletedIds = this.listCurriculumProgress(userId);
    const skillWalletTasks = this.listSkillWalletTasks(userId);

    const chatRows = this.db
      .prepare(`
        SELECT id, profile_id, role, content, created_at
        FROM chat_messages
        WHERE user_id = ?
        ORDER BY created_at ASC
        LIMIT 500
      `)
      .all(userId) as Array<Record<string, unknown>>;
    const chatMessages = chatRows.map((r) => ({
      profileId: r.profile_id ? String(r.profile_id) : null,
      role: r.role === 'assistant' ? ('assistant' as const) : ('user' as const),
      content: String(r.content),
      timestamp: String(r.created_at),
    }));

    const advRows = this.db
      .prepare(`
        SELECT profile_id, advisory_json, generated_at
        FROM advisory_plans
        WHERE user_id = ?
        ORDER BY generated_at DESC
        LIMIT 50
      `)
      .all(userId) as Array<Record<string, unknown>>;
    const advisoryHistory = advRows.map((r) => ({
      profileId: r.profile_id ? String(r.profile_id) : null,
      advisory: JSON.parse(String(r.advisory_json)) as AIAdvisoryResponse,
      generatedAt: String(r.generated_at),
    }));

    const advTaxRows = this.db
      .prepare(`
        SELECT profile_id, quarter, paid, paid_amount, paid_date, notes
        FROM advance_tax_payments
        WHERE user_id = ?
      `)
      .all(userId) as Array<Record<string, unknown>>;
    const advanceTaxPayments = advTaxRows.map((r) => ({
      profileId: String(r.profile_id),
      quarter: r.quarter as 'Q1' | 'Q2' | 'Q3' | 'Q4',
      paid: Number(r.paid) === 1,
      paidAmount: Number(r.paid_amount) || 0,
      paidDate: String(r.paid_date ?? ''),
      notes: String(r.notes ?? ''),
    }));

    return {
      schemaVersion: 1 as const,
      app: 'Tax Saving Assistant',
      financialYear: 'FY 2025-26',
      exportedAt: new Date().toISOString(),
      profiles,
      plans,
      chatMessages,
      advisoryHistory,
      curriculumCompletedIds,
      advanceTaxPayments,
      skillWalletTasks,
    };
  }

  public restoreUserBackup(
    userId: string,
    mode: 'merge' | 'replace',
    backup: {
      profiles: Array<{ id?: string; name: string; isActive?: boolean; input: TaxProfileInput }>;
      plans: Array<{
        profileId?: string | null;
        name: string;
        notes: string;
        input: TaxProfileInput;
        summary: SavedTaxPlan['summary'];
        savedAt?: string;
      }>;
      chatMessages: Array<{
        profileId?: string | null;
        role: 'user' | 'assistant';
        content: string;
        timestamp?: string;
      }>;
      advisoryHistory: Array<{
        profileId?: string | null;
        advisory: AIAdvisoryResponse;
        generatedAt?: string;
      }>;
      curriculumCompletedIds: string[];
      advanceTaxPayments: Array<{
        profileId?: string;
        quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4';
        paid: boolean;
        paidAmount: number;
        paidDate: string;
        notes: string;
      }>;
      skillWalletTasks: Array<{
        taskId: string;
        status: 'not_started' | 'in_progress' | 'completed';
        evidenceNote: string;
        screenshotName: string;
      }>;
    }
  ): {
    profilesRestored: number;
    plansRestored: number;
    messagesRestored: number;
    advisoriesRestored: number;
    tasksRestored: number;
  } {
    if (mode === 'replace') {
      this.db.prepare('DELETE FROM advance_tax_payments WHERE user_id = ?').run(userId);
      this.db.prepare('DELETE FROM chat_messages WHERE user_id = ?').run(userId);
      this.db.prepare('DELETE FROM advisory_plans WHERE user_id = ?').run(userId);
      this.db.prepare('DELETE FROM saved_plans WHERE user_id = ?').run(userId);
      this.db.prepare('DELETE FROM tax_profiles WHERE user_id = ?').run(userId);
      this.db.prepare('DELETE FROM skill_wallet_tasks WHERE user_id = ?').run(userId);
    }

    // Map backup profile IDs to freshly minted IDs owned strictly by `userId` (prevents cross-user injection!)
    const profileIdMap = new Map<string, string>();
    let firstCreatedProfileId: string | null = null;
    let activeAssigned = false;

    for (let i = 0; i < backup.profiles.length; i++) {
      const p = backup.profiles[i];
      const setActive = mode === 'replace' && Boolean(p.isActive) && !activeAssigned;
      if (setActive) activeAssigned = true;
      const created = this.createProfile(userId, p.name, p.input, setActive);
      if (p.id) profileIdMap.set(p.id, created.id);
      if (!firstCreatedProfileId) firstCreatedProfileId = created.id;
    }

    // Guarantee at least one active profile exists
    const allProfiles = this.listProfiles(userId);
    if (allProfiles.length === 0) {
      const fallback = this.createProfile(userId, DEFAULT_TAX_INPUT.profileName, DEFAULT_TAX_INPUT, true);
      firstCreatedProfileId = fallback.id;
    } else if (!allProfiles.some((p) => p.isActive)) {
      this.updateProfileForUser(userId, allProfiles[0].id, { isActive: true });
    }

    const resolveProfId = (oldId?: string | null) =>
      (oldId && profileIdMap.get(oldId)) || firstCreatedProfileId || allProfiles[0]?.id || null;

    let plansRestored = 0;
    for (const plan of backup.plans) {
      this.createPlan(userId, {
        profileId: resolveProfId(plan.profileId),
        name: plan.name,
        notes: plan.notes,
        input: plan.input,
        summary: plan.summary,
        savedAt: plan.savedAt,
      });
      plansRestored++;
    }

    let messagesRestored = 0;
    for (const m of backup.chatMessages.slice(0, 500)) {
      this.appendChatMessage(userId, resolveProfId(m.profileId), m.role, m.content);
      messagesRestored++;
    }

    let advisoriesRestored = 0;
    for (const a of backup.advisoryHistory.slice(0, 50)) {
      this.saveAdvisory(userId, resolveProfId(a.profileId), a.advisory);
      advisoriesRestored++;
    }

    if (mode === 'replace') {
      this.setCurriculumProgress(userId, backup.curriculumCompletedIds);
    } else {
      const merged = Array.from(
        new Set([...this.listCurriculumProgress(userId), ...backup.curriculumCompletedIds])
      );
      this.setCurriculumProgress(userId, merged);
    }

    for (const pay of backup.advanceTaxPayments) {
      const mappedProf = resolveProfId(pay.profileId);
      if (mappedProf) {
        this.saveAdvanceTaxPayments(userId, mappedProf, [
          {
            quarter: pay.quarter,
            paid: pay.paid,
            paidAmount: pay.paidAmount,
            paidDate: pay.paidDate,
            notes: pay.notes,
          },
        ]);
      }
    }

    let tasksRestored = 0;
    for (const t of backup.skillWalletTasks) {
      this.saveSkillWalletTask(userId, t);
      tasksRestored++;
    }

    return {
      profilesRestored: backup.profiles.length,
      plansRestored,
      messagesRestored,
      advisoriesRestored,
      tasksRestored,
    };
  }
}
