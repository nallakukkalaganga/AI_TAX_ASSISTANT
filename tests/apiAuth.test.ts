import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Server } from 'node:http';
import { createApp } from '../server.ts';
import { TaxDatabase } from '../server/db.ts';
import { DEFAULT_TAX_INPUT } from '../src/lib/taxEngine.ts';

let db: TaxDatabase;
let dbPath: string;
let server: Server;
let baseUrl: string;

function extractCookiePair(res: Response): string {
  const raw = res.headers.get('set-cookie') ?? '';
  const pair = raw.split(';')[0] ?? '';
  return pair;
}

async function req(
  urlPath: string,
  opts: { method?: string; body?: unknown; cookie?: string; origin?: string; csrf?: boolean } = {}
) {
  const headers: Record<string, string> = {};
  if (opts.csrf !== false) headers['X-Requested-With'] = 'TaxSavingAssistant';
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (opts.cookie) headers['Cookie'] = opts.cookie;
  if (opts.origin) headers['Origin'] = opts.origin;

  const res = await fetch(`${baseUrl}${urlPath}`, {
    method: opts.method ?? 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => null);
  return { res, data };
}

before(async () => {
  dbPath = path.join(os.tmpdir(), `tsa-api-test-${Date.now()}.sqlite`);
  db = new TaxDatabase(dbPath);
  const { app } = createApp(db);
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  db.close();
  for (const suffix of ['', '-wal', '-shm']) {
    const f = `${dbPath}${suffix}`;
    if (fs.existsSync(f)) fs.unlinkSync(f);
  }
});

describe('Express API — Auth, Sessions, Ownership Isolation & Validation', () => {
  it('reports ok health with node:sqlite storage', async () => {
    const { res, data } = await req('/api/health');
    assert.equal(res.status, 200);
    assert.equal(data.status, 'ok');
    assert.equal(data.storage, 'node:sqlite');
  });

  it('blocks unauthenticated access to all protected data routes with 401', async () => {
    for (const p of ['/api/profiles', '/api/plans', '/api/chat-history', '/api/advisory', '/api/advisory/history', '/api/curriculum']) {
      const { res } = await req(p);
      assert.equal(res.status, 401, `Expected 401 on ${p}`);
    }
  });

  it('validates /api/tax/compute and /api/ai/parse-profile inputs', async () => {
    const badTax = await req('/api/tax/compute', { method: 'POST', body: { bad: true } });
    assert.equal(badTax.res.status, 400);

    const goodTax = await req('/api/tax/compute', {
      method: 'POST',
      body: {
        ...DEFAULT_TAX_INPUT,
        income: { ...DEFAULT_TAX_INPUT.income, basicSalary: 1275000, hraReceived: 0, specialAllowanceAndBonus: 0, savingsInterest: 0, fdAndOtherInterest: 0 },
      },
    });
    assert.equal(goodTax.res.status, 200);
    assert.equal(goodTax.data.newRegime.totalTax, 0);

    const shortParse = await req('/api/ai/parse-profile', { method: 'POST', body: { query: 'hi' } });
    assert.equal(shortParse.res.status, 400);
  });

  it('registers, logs in, rejects duplicate/wrong creds, enforces CSRF & cross-user ownership, and logs out', async () => {
    // Register Alice
    const regA = await req('/api/auth/register', {
      method: 'POST',
      body: { email: 'alice@tax.test', fullName: 'Alice Verma', password: 'Password123!' },
    });
    assert.equal(regA.res.status, 201);
    const aliceCookie = extractCookiePair(regA.res);
    assert.ok(aliceCookie.startsWith('tsa_session='));
    assert.ok(regA.res.headers.get('set-cookie')?.includes('HttpOnly'));

    // Duplicate email rejected
    const dup = await req('/api/auth/register', {
      method: 'POST',
      body: { email: 'ALICE@tax.test', fullName: 'Alice Dup', password: 'Password123!' },
    });
    assert.equal(dup.res.status, 409);

    // Wrong password rejected
    const badLogin = await req('/api/auth/login', {
      method: 'POST',
      body: { email: 'alice@tax.test', password: 'WrongPassword' },
    });
    assert.equal(badLogin.res.status, 401);

    // Valid login succeeds
    const goodLogin = await req('/api/auth/login', {
      method: 'POST',
      body: { email: 'alice@tax.test', password: 'Password123!' },
    });
    assert.equal(goodLogin.res.status, 200);
    assert.equal(goodLogin.data.user.email, 'alice@tax.test');

    // Cross-origin cookie-authenticated mutation blocked by CSRF guard
    const csrfBlocked = await req('/api/plans', {
      method: 'POST',
      cookie: aliceCookie,
      csrf: false,
      origin: 'https://evil.example',
      body: { name: 'Bad', notes: '', input: DEFAULT_TAX_INPUT },
    });
    assert.equal(csrfBlocked.res.status, 403);

    // Alice saves a plan
    const createdPlan = await req('/api/plans', {
      method: 'POST',
      cookie: aliceCookie,
      body: { name: 'Alice FY25 Plan', notes: 'Test', input: DEFAULT_TAX_INPUT },
    });
    assert.equal(createdPlan.res.status, 201);
    const alicePlanId = createdPlan.data.plan.id;

    // Register Bob
    const regB = await req('/api/auth/register', {
      method: 'POST',
      body: { email: 'bob@tax.test', fullName: 'Bob Rao', password: 'BobPassword99!' },
    });
    assert.equal(regB.res.status, 201);
    const bobCookie = extractCookiePair(regB.res);

    // Bob cannot see or delete Alice's plan
    const bobPlans = await req('/api/plans', { cookie: bobCookie });
    assert.equal(bobPlans.data.plans.length, 0);

    const bobDeleteAlice = await req(`/api/plans/${alicePlanId}`, {
      method: 'DELETE',
      cookie: bobCookie,
    });
    assert.equal(bobDeleteAlice.res.status, 404);

    // Alice logs out -> subsequent /api/plans returns 401
    const logout = await req('/api/auth/logout', { method: 'POST', cookie: aliceCookie });
    assert.equal(logout.res.status, 200);

    const afterLogout = await req('/api/plans', { cookie: aliceCookie });
    assert.equal(afterLogout.res.status, 401);
  });
});
