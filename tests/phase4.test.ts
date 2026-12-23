import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp } from '../server.ts';
import { TaxDatabase } from '../server/db.ts';
import { DEFAULT_TAX_INPUT } from '../src/lib/taxEngine.ts';

async function startTestServer() {
  const db = new TaxDatabase(':memory:');
  const { app } = createApp(db);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;
  return {
    db,
    baseUrl,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => {
          db.close();
          resolve();
        });
      }),
  };
}

function cookieFromHeaders(res: Response): string {
  const raw = res.headers.get('set-cookie') || '';
  return raw.split(';')[0] || '';
}

async function reqJson(
  url: string,
  options: { method?: string; body?: unknown; cookie?: string } = {}
) {
  const headers: Record<string, string> = {
    'X-Requested-With': 'TaxSavingAssistant',
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.cookie) {
    headers.Cookie = options.cookie;
  }
  const res = await fetch(url, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  return { res, json, cookie: cookieFromHeaders(res) };
}

test('Phase 4: unauthenticated access to protected routes returns 401', async () => {
  const srv = await startTestServer();
  try {
    const r1 = await reqJson(`${srv.baseUrl}/api/backup/export`);
    assert.equal(r1.res.status, 401);

    const r2 = await reqJson(`${srv.baseUrl}/api/advance-tax?profileId=fake`);
    assert.equal(r2.res.status, 401);

    const r3 = await reqJson(`${srv.baseUrl}/api/skill-wallet`);
    assert.equal(r3.res.status, 401);
  } finally {
    await srv.close();
  }
});

test('Phase 4: JSON backup export excludes secrets and restore safely remaps IDs across users', async () => {
  const srv = await startTestServer();
  try {
    // Register User A
    const regA = await reqJson(`${srv.baseUrl}/api/auth/register`, {
      method: 'POST',
      body: { email: 'alice@example.com', fullName: 'Alice', password: 'StrongPassword1!' },
    });
    assert.equal(regA.res.status, 201);
    const cookieA = regA.cookie;
    const profilesA = regA.json?.profiles as Array<{ id: string }>;
    const profAId = profilesA[0].id;

    // Add data to User A
    const savedPlan = await reqJson(`${srv.baseUrl}/api/plans`, {
      method: 'POST',
      cookie: cookieA,
      body: {
        profileId: profAId,
        name: 'Alice Plan',
        notes: 'FY25-26 baseline',
        input: { ...DEFAULT_TAX_INPUT, profileName: 'Alice Self' },
      },
    });
    assert.equal(savedPlan.res.status, 201);

    const saveTask = await reqJson(`${srv.baseUrl}/api/skill-wallet`, {
      method: 'PUT',
      cookie: cookieA,
      body: {
        taskId: 'm1-t1',
        status: 'in_progress',
        evidenceNote: 'Checked Python 3.11',
        screenshotName: 'env.png',
      },
    });
    assert.equal(saveTask.res.status, 200);

    const saveAdv = await reqJson(`${srv.baseUrl}/api/advance-tax`, {
      method: 'PUT',
      cookie: cookieA,
      body: {
        profileId: profAId,
        payments: [{ quarter: 'Q1', paid: true, paidAmount: 25000, paidDate: '2025-06-14', notes: 'CIN123' }],
      },
    });
    assert.equal(saveAdv.res.status, 200);

    // Export User A backup and ensure NO secrets exist anywhere in serialized output
    const exp = await reqJson(`${srv.baseUrl}/api/backup/export`, { cookie: cookieA });
    assert.equal(exp.res.status, 200);
    const rawExport = JSON.stringify(exp.json);
    assert.equal(rawExport.includes('passwordHash'), false);
    assert.equal(rawExport.includes('password_hash'), false);
    assert.equal(rawExport.includes('StrongPassword1!'), false);
    assert.equal(rawExport.includes('tokenHash'), false);
    assert.equal(rawExport.includes('GEMINI_API_KEY'), false);
    assert.equal(exp.json?.schemaVersion, 1);

    // Register User B and restore Alice's backup into User B
    const regB = await reqJson(`${srv.baseUrl}/api/auth/register`, {
      method: 'POST',
      body: { email: 'bob@example.com', fullName: 'Bob', password: 'StrongPassword2!' },
    });
    assert.equal(regB.res.status, 201);
    const cookieB = regB.cookie;

    // Cross-user advance tax read must fail with 404
    const crossRead = await reqJson(`${srv.baseUrl}/api/advance-tax?profileId=${profAId}`, {
      cookie: cookieB,
    });
    assert.equal(crossRead.res.status, 404);

    // Reject malformed schemaVersion
    const badRestore = await reqJson(`${srv.baseUrl}/api/backup/restore`, {
      method: 'POST',
      cookie: cookieB,
      body: { mode: 'merge', backup: { schemaVersion: 99, profiles: [] } },
    });
    assert.equal(badRestore.res.status, 400);

    // Valid restore (merge) remaps profile IDs cleanly so Bob does NOT inherit Alice's profile ID
    const restored = await reqJson(`${srv.baseUrl}/api/backup/restore`, {
      method: 'POST',
      cookie: cookieB,
      body: { mode: 'merge', backup: exp.json },
    });
    assert.equal(restored.res.status, 200);
    assert.equal(restored.json?.profilesRestored, 1);
    assert.equal(restored.json?.plansRestored, 1);
    assert.equal(restored.json?.tasksRestored, 1);

    const bobProfiles = await reqJson(`${srv.baseUrl}/api/profiles`, { cookie: cookieB });
    const bobIds = (bobProfiles.json?.profiles as Array<{ id: string }>).map((p) => p.id);
    assert.equal(bobIds.includes(profAId), false);
    assert.equal(bobIds.length, 2);

    const bobTasks = await reqJson(`${srv.baseUrl}/api/skill-wallet`, { cookie: cookieB });
    const taskList = bobTasks.json?.tasks as Array<{ taskId: string; status: string }>;
    assert.equal(taskList[0]?.taskId, 'm1-t1');
    assert.equal(taskList[0]?.status, 'in_progress');
  } finally {
    await srv.close();
  }
});

test('Phase 4: PDF extraction route enforces consent, PDF magic header, and rejects encrypted PDFs', async () => {
  const srv = await startTestServer();
  try {
    const validPdfBase64 = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF', 'ascii').toString('base64');

    // Missing consent -> 400
    const noConsent = await reqJson(`${srv.baseUrl}/api/ai/extract-document`, {
      method: 'POST',
      body: {
        fileName: 'form16.pdf',
        mimeType: 'application/pdf',
        base64Data: validPdfBase64,
        userConsented: false,
      },
    });
    assert.equal(noConsent.res.status, 400);

    // Fake non-PDF content -> 400
    const fakePdf = await reqJson(`${srv.baseUrl}/api/ai/extract-document`, {
      method: 'POST',
      body: {
        fileName: 'fake.pdf',
        mimeType: 'application/pdf',
        base64Data: Buffer.from('NOT_A_REAL_PDF_FILE_CONTENT').toString('base64'),
        userConsented: true,
      },
    });
    assert.equal(fakePdf.res.status, 400);

    // Encrypted PDF -> 422
    const encryptedBase64 = Buffer.from(
      '%PDF-1.7\n1 0 obj\n<< /Encrypt 2 0 R >>\nendobj\n%%EOF',
      'ascii'
    ).toString('base64');
    const encRes = await reqJson(`${srv.baseUrl}/api/ai/extract-document`, {
      method: 'POST',
      body: {
        fileName: 'locked.pdf',
        mimeType: 'application/pdf',
        base64Data: encryptedBase64,
        userConsented: true,
      },
    });
    assert.equal(encRes.res.status, 422);
  } finally {
    await srv.close();
  }
});

test('Phase 4: Skill Wallet & Advance Tax persist cleanly per user/profile in SQLite', async () => {
  const srv = await startTestServer();
  try {
    const reg = await reqJson(`${srv.baseUrl}/api/auth/register`, {
      method: 'POST',
      body: { email: 'charlie@example.com', fullName: 'Charlie', password: 'StrongPassword3!' },
    });
    const cookie = reg.cookie;
    const profId = (reg.json?.profiles as Array<{ id: string }>)[0].id;

    // Save Q2 payment
    const putAdv = await reqJson(`${srv.baseUrl}/api/advance-tax`, {
      method: 'PUT',
      cookie,
      body: {
        profileId: profId,
        payments: [
          { quarter: 'Q2', paid: true, paidAmount: 45000, paidDate: '2025-09-12', notes: 'Challan 280' },
        ],
      },
    });
    assert.equal(putAdv.res.status, 200);

    const getAdv = await reqJson(`${srv.baseUrl}/api/advance-tax?profileId=${profId}`, { cookie });
    assert.equal(getAdv.res.status, 200);
    const payments = getAdv.json?.payments as Array<{ quarter: string; paid: boolean; paidAmount: number }>;
    assert.equal(payments.length, 1);
    assert.equal(payments[0].quarter, 'Q2');
    assert.equal(payments[0].paid, true);
    assert.equal(payments[0].paidAmount, 45000);

    // Update M5 task manually
    const putTask = await reqJson(`${srv.baseUrl}/api/skill-wallet`, {
      method: 'PUT',
      cookie,
      body: {
        taskId: 'm5-t13',
        status: 'completed',
        evidenceNote: 'Verified 21 tax engine tests passing',
        screenshotName: 'tests-pass.png',
      },
    });
    assert.equal(putTask.res.status, 200);

    const getTasks = await reqJson(`${srv.baseUrl}/api/skill-wallet`, { cookie });
    const tasks = getTasks.json?.tasks as Array<{ taskId: string; status: string; screenshotName: string }>;
    assert.equal(tasks.length, 1);
    assert.equal(tasks[0].taskId, 'm5-t13');
    assert.equal(tasks[0].status, 'completed');
    assert.equal(tasks[0].screenshotName, 'tests-pass.png');
  } finally {
    await srv.close();
  }
});
