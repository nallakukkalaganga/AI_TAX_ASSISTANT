import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TaxDatabase } from '../server/db.ts';
import {
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  verifyPassword,
} from '../server/auth.ts';
import { DEFAULT_TAX_INPUT, computeTaxFromInput } from '../src/lib/taxEngine.ts';

let tempFiles: string[] = [];

function createTempDb(): TaxDatabase {
  const dbPath = path.join(
    os.tmpdir(),
    `tsa-test-${Date.now()}-${Math.random().toString(16).slice(2)}.sqlite`
  );
  tempFiles.push(dbPath, `${dbPath}-wal`, `${dbPath}-shm`);
  return new TaxDatabase(dbPath);
}

afterEach(() => {
  for (const f of tempFiles) {
    try {
      if (fs.existsSync(f)) fs.unlinkSync(f);
    } catch {
      // ignore cleanup failures
    }
  }
  tempFiles = [];
});

describe('SQLite Schema & Scrypt Auth', () => {
  it('hashes passwords with unique random salts and verifies timing-safely', async () => {
    const hash1 = await hashPassword('StrongTaxPass!2025');
    const hash2 = await hashPassword('StrongTaxPass!2025');
    assert.ok(hash1.startsWith('scrypt$'));
    assert.notEqual(hash1, hash2, 'Each password hash must use a unique random salt');
    assert.equal(await verifyPassword('StrongTaxPass!2025', hash1), true);
    assert.equal(await verifyPassword('WrongPassword', hash1), false);
    assert.equal(await verifyPassword('StrongTaxPass!2025', 'invalid-format'), false);
  });

  it('persists users, enforces case-insensitive unique email, and seeds default profile', async () => {
    const db = createTempDb();
    try {
      const pwHash = await hashPassword('SecurePass#99');
      const user = db.createUser('Ananya@Example.com', 'Ananya Sharma', pwHash);
      assert.equal(user.email, 'ananya@example.com');

      const found = db.getUserByEmail('ANANYA@example.com');
      assert.ok(found);
      assert.equal(found.id, user.id);

      assert.throws(() => {
        db.createUser('ananya@example.com', 'Duplicate', pwHash);
      }, /UNIQUE/i);

      const profiles = db.listProfiles(user.id);
      assert.equal(profiles.length, 1);
      assert.equal(profiles[0].isActive, true);
    } finally {
      db.close();
    }
  });

  it('stores only SHA-256 hashed session tokens, handles expiry, and deletes on logout', async () => {
    const db = createTempDb();
    try {
      const user = db.createUser('dev@example.com', 'Dev User', await hashPassword('Pass12345!'));
      const { rawToken, tokenHash } = generateSessionToken();
      assert.notEqual(rawToken, tokenHash);
      assert.equal(hashSessionToken(rawToken), tokenHash);

      db.createSession(user.id, tokenHash, 7);
      const resolved = db.getUserBySessionHash(tokenHash);
      assert.equal(resolved?.id, user.id);
      // Raw token must never match stored hash
      assert.equal(db.getUserBySessionHash(rawToken), null);

      // Expired session rejected and purged
      const expired = generateSessionToken();
      db.db
        .prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
        .run(expired.tokenHash, user.id, '2020-01-01T00:00:00Z', '2020-01-02T00:00:00Z');
      assert.equal(db.getUserBySessionHash(expired.tokenHash), null);

      db.deleteSession(tokenHash);
      assert.equal(db.getUserBySessionHash(tokenHash), null);
    } finally {
      db.close();
    }
  });

  it('enforces strict user ownership across profiles, plans, chat history, advisory & curriculum', async () => {
    const db = createTempDb();
    try {
      const pw = await hashPassword('SafePass@2025');
      const alice = db.createUser('alice@example.com', 'Alice', pw);
      const bob = db.createUser('bob@example.com', 'Bob', pw);

      const aliceProfile = db.listProfiles(alice.id)[0];
      const bobProfile = db.listProfiles(bob.id)[0];

      // Bob cannot read, update, or delete Alice's profile
      assert.equal(db.getProfileForUser(bob.id, aliceProfile.id), null);
      assert.equal(
        db.updateProfileForUser(bob.id, aliceProfile.id, { name: 'Hacked' }),
        null
      );
      assert.equal(db.deleteProfileForUser(bob.id, aliceProfile.id), false);

      // Plans ownership
      const computed = computeTaxFromInput(DEFAULT_TAX_INPUT);
      const alicePlan = db.createPlan(alice.id, {
        profileId: aliceProfile.id,
        name: 'Alice FY25 Plan',
        notes: 'Private notes',
        input: DEFAULT_TAX_INPUT,
        summary: {
          grossIncome: computed.newRegime.grossTotalIncome,
          oldTax: computed.oldRegime.totalTax,
          newTax: computed.newRegime.totalTax,
          recommendedRegime: computed.recommendedRegime,
          savings: computed.savingsAmount,
        },
      });
      assert.equal(db.listPlans(alice.id).length, 1);
      assert.equal(db.listPlans(bob.id).length, 0);
      assert.equal(db.deletePlanForUser(bob.id, alicePlan.id), false);
      assert.equal(db.listPlans(alice.id).length, 1);
      assert.equal(db.deletePlanForUser(alice.id, alicePlan.id), true);
      assert.equal(db.listPlans(alice.id).length, 0);

      // Chat & Advisory isolation
      db.appendChatMessage(alice.id, aliceProfile.id, 'user', 'How to save tax?');
      db.appendChatMessage(alice.id, aliceProfile.id, 'assistant', 'Check Sec 80CCD(2).');
      assert.equal(db.listChatMessages(alice.id, aliceProfile.id).length, 2);
      assert.equal(db.listChatMessages(bob.id, aliceProfile.id).length, 0);
      assert.equal(db.listChatMessages(bob.id, bobProfile.id).length, 0);

      // Trying to attach Bob's message to Alice's profile safely ignores foreign profileId
      const bobMsg = db.appendChatMessage(bob.id, aliceProfile.id, 'user', 'Bob question');
      assert.ok(bobMsg.id);
      assert.equal(db.listChatMessages(alice.id, aliceProfile.id).length, 2);

      // Advisory isolation
      db.saveAdvisory(alice.id, aliceProfile.id, {
        executiveSummary: 'Alice summary',
        recommendedRegime: 'new',
        confidenceNote: 'Wide margin',
        recommendations: [],
        cautions: [],
        generatedAt: new Date().toISOString(),
      });
      assert.equal(db.getLatestAdvisory(alice.id, aliceProfile.id)?.executiveSummary, 'Alice summary');
      assert.equal(db.getLatestAdvisory(bob.id, aliceProfile.id), null);

      // Curriculum isolation
      db.setCurriculumProgress(alice.id, ['m1-slabs', 'm2-hra']);
      assert.deepEqual(db.listCurriculumProgress(alice.id), ['m1-slabs', 'm2-hra']);
      assert.deepEqual(db.listCurriculumProgress(bob.id), []);
    } finally {
      db.close();
    }
  });

  it('persists data across database close and reopen', async () => {
    const dbPath = path.join(os.tmpdir(), `tsa-persist-${Date.now()}.sqlite`);
    tempFiles.push(dbPath, `${dbPath}-wal`, `${dbPath}-shm`);

    const db1 = new TaxDatabase(dbPath);
    const user = db1.createUser('persist@example.com', 'Persist User', await hashPassword('Persist!1'));
    db1.setCurriculumProgress(user.id, ['item-a']);
    db1.close();

    const db2 = new TaxDatabase(dbPath);
    const loaded = db2.getUserByEmail('persist@example.com');
    assert.ok(loaded);
    assert.deepEqual(db2.listCurriculumProgress(loaded.id), ['item-a']);
    db2.close();
  });
});
