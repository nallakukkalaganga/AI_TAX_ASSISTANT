import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createApp } from '../server.ts';
import { TaxDatabase } from '../server/db.ts';
import { computeTaxFromInput, DEFAULT_TAX_INPUT, normalizeTaxInput } from '../src/lib/taxEngine.ts';
import { hashPassword } from '../server/auth.ts';

function zeroProfile(overrides?: Partial<typeof DEFAULT_TAX_INPUT>) {
  return normalizeTaxInput({
    profileName: 'Matrix Case',
    ageGroup: 'below60',
    employerType: 'private',
    residency: 'resident',
    income: {
      basicSalary: 0,
      dearnessAllowance: 0,
      hraReceived: 0,
      specialAllowanceAndBonus: 0,
      otherTaxableSalary: 0,
      isSalaried: false,
      familyPensionReceived: 0,
      savingsInterest: 0,
      fdAndOtherInterest: 0,
      rentalIncome: 0,
      municipalTaxesPaid: 0,
      letOutHomeLoanInterest: 0,
      otherIncome: 0,
      capitalGains: { stcg111A: 0, ltcg112A: 0, ltcg112: 0, stcgOther: 0 },
    },
    deductions: {
      rentPaidAnnual: 0,
      cityType: 'metro',
      ltaClaimed: 0,
      professionalTax: 0,
      sec80GGEligible: false,
      sec80GGMonths: 12,
      selfOccupiedHomeLoanInterest: 0,
      sec80CEpf: 0,
      sec80CPpf: 0,
      sec80CElss: 0,
      sec80CLicAndTerm: 0,
      sec80CHomeLoanPrincipal: 0,
      sec80COther: 0,
      sec80CCD1B: 0,
      sec80CCD2: 0,
      sec80DSelfAndFamily: 0,
      sec80DParents: 0,
      parentsAreSenior: false,
      sec80DPreventiveCheckup: 0,
      sec80EEducationLoan: 0,
      sec80GDonations: 0,
      sec80GCategory: 'qualifying',
      tdsAlreadyPaid: 0,
    },
    ...overrides,
  });
}

test('Phase 5 Tax Matrix: boundary conditions, top slabs, surcharge, TDS refund, and zero income', () => {
  // TM-1: Zero income yields zero tax in both regimes & clean tie
  const z = computeTaxFromInput(zeroProfile());
  assert.equal(z.newRegime.totalTax, 0);
  assert.equal(z.oldRegime.totalTax, 0);
  assert.equal(z.isTie, true);

  // TM-2: Exact ₹24L taxable New Regime (non-salaried) -> 0 + 20k + 40k + 60k + 80k + 100k = ₹3,00,000 base + 4% cess = ₹3,12,000
  const m24 = zeroProfile();
  m24.income.otherIncome = 2_400_000;
  const r24 = computeTaxFromInput(m24);
  assert.equal(r24.newRegime.baseTax, 300_000);
  assert.equal(r24.newRegime.totalTax, 312_000);

  // TM-3: Exact ₹30L taxable New Regime (non-salaried) -> 3,00,000 + 6L*30% = ₹4,80,000 + 4% cess = ₹4,99,200
  const m30 = zeroProfile();
  m30.income.otherIncome = 3_000_000;
  const r30 = computeTaxFromInput(m30);
  assert.equal(r30.newRegime.baseTax, 480_000);
  assert.equal(r30.newRegime.totalTax, 499_200);

  // TM-4: Exact ₹50L boundary -> zero surcharge in both regimes
  const m50 = zeroProfile();
  m50.income.otherIncome = 5_000_000;
  const r50 = computeTaxFromInput(m50);
  assert.equal(r50.newRegime.surcharge, 0);
  assert.equal(r50.oldRegime.surcharge, 0);
  // New tax: 3,00,000 + 26L*30% = 10,80,000 * 1.04 = 11,23,200
  assert.equal(r50.newRegime.totalTax, 1_123_200);

  // TM-5: ₹51L New Regime surcharge marginal relief check
  // Tax at ₹51L = 11,10,000; raw 10% sur = 1,11,000 -> 12,21,000; cap = 10,80,000 + 1,00,000 = 11,80,000 -> cess 4% = 12,27,200
  const m51 = zeroProfile();
  m51.income.otherIncome = 5_100_000;
  const r51 = computeTaxFromInput(m51);
  assert.equal(r51.newRegime.surchargeMarginalRelief, 41_000);
  assert.equal(r51.newRegime.totalTax, 1_227_200);

  // TM-6: Super Senior (80+) ₹5L normal income -> Old Regime slab tax is ₹0 without needing 87A
  const ss = zeroProfile({ ageGroup: 'superSenior' });
  ss.income.otherIncome = 500_000;
  const rss = computeTaxFromInput(ss);
  assert.equal(rss.oldRegime.baseTax, 0);
  assert.equal(rss.oldRegime.totalTax, 0);
  assert.equal(rss.newRegime.totalTax, 0);

  // TM-7: TDS exceeds tax -> negative netBalancePayable represents refund
  const ref = zeroProfile();
  ref.income.otherIncome = 1_500_000;
  ref.deductions.tdsAlreadyPaid = 200_000;
  const rRef = computeTaxFromInput(ref);
  // New tax on ₹15L = 20k + 40k + 45k = 1,05,000 * 1.04 = 1,09,200
  assert.equal(rRef.newRegime.totalTax, 109_200);
  assert.equal(rRef.newRegime.netBalancePayable, -90_800);

  // TM-8: Sec 288A/288B rounding to nearest ₹10
  const rnd = zeroProfile();
  rnd.income.otherIncome = 1_500_004;
  const rRnd = computeTaxFromInput(rnd);
  assert.equal(rRnd.newRegime.taxableIncome % 10, 0);
  assert.equal(rRnd.newRegime.totalTax % 10, 0);

  // TM-9: Non-salaried taxpayer receives ₹0 Standard Deduction in both regimes
  assert.equal(r24.newRegime.standardDeduction, 0);
  assert.equal(r24.oldRegime.standardDeduction, 0);
});

test('Phase 5 Security QA: SQLi resistance, CSRF origin check, JSON 400/404 handlers, and security headers', async () => {
  const db = new TaxDatabase(':memory:');
  const { app } = createApp(db);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Security header check
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');

    // 2. Unknown /api route returns JSON 404 (not HTML)
    const notFound = await fetch(`${baseUrl}/api/does-not-exist`);
    assert.equal(notFound.status, 404);
    assert.ok(notFound.headers.get('content-type')?.includes('application/json'));

    // 3. Malformed JSON returns JSON 400 (no stack trace)
    const badJson = await fetch(`${baseUrl}/api/tax/compute`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'TaxSavingAssistant',
      },
      body: '{"badJson": ',
    });
    assert.equal(badJson.status, 400);
    const badBody = (await badJson.json()) as { error?: string };
    assert.equal(typeof badBody.error, 'string');

    // 4. Cross-origin CSRF POST rejected with 403
    const csrfRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Origin: 'https://evil-attacker.example' },
    });
    assert.equal(csrfRes.status, 403);

    // 5. Register user and test cookie-auth POST missing CSRF header is rejected (403)
    const reg = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'TaxSavingAssistant',
      },
      body: JSON.stringify({
        email: 'sec@example.com',
        fullName: "O'Reilly'; DROP TABLE users;--",
        password: 'StrongPassword9!',
      }),
    });
    assert.equal(reg.status, 201);
    const cookie = (reg.headers.get('set-cookie') || '').split(';')[0];

    const noCsrf = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Cookie: cookie },
    });
    assert.equal(noCsrf.status, 403);

    // 6. SQL injection payload in profile name & plan lookup safely stored as literal text, users table intact
    const regData = (await reg.json()) as { profiles: Array<{ id: string }>; user: Record<string, unknown> };
    assert.equal('passwordHash' in regData.user, false);
    const sqlProfile = await fetch(`${baseUrl}/api/profiles`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'TaxSavingAssistant',
        Cookie: cookie,
      },
      body: JSON.stringify({
        name: "Test' OR 1=1;--",
        input: { ...DEFAULT_TAX_INPUT, profileName: "Test' OR 1=1;--" },
      }),
    });
    assert.equal(sqlProfile.status, 201);
    const usersCount = (db.db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
    assert.equal(usersCount, 1);

    // 7. SQLi in delete param fails cleanly without dropping data
    const badDel = await fetch(`${baseUrl}/api/plans/${encodeURIComponent("' OR '1'='1")}`, {
      method: 'DELETE',
      headers: { 'X-Requested-With': 'TaxSavingAssistant', Cookie: cookie },
    });
    assert.equal(badDel.status, 404);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
  }
});

test('Phase 5 DB Restart Persistence: all Phase 1-4 SQLite tables survive close and reopen', async () => {
  const tmpFile = path.join(os.tmpdir(), `tsa-phase5-${Date.now()}.sqlite`);
  try {
    const db1 = new TaxDatabase(tmpFile);
    const hash = await hashPassword('PersistPass123!');
    const user = db1.createUser('persist@example.com', 'Persist User', hash);
    const secondProf = db1.createProfile(user.id, 'Spouse', { ...DEFAULT_TAX_INPUT, profileName: 'Spouse' }, false);
    db1.createPlan(user.id, {
      profileId: secondProf.id,
      name: 'Saved Spouse Plan',
      notes: 'FY25-26',
      input: secondProf.input,
      summary: { grossIncome: 1_692_000, oldTax: 180_000, newTax: 120_000, recommendedRegime: 'new', savings: 60_000 },
    });
    db1.appendChatMessage(user.id, secondProf.id, 'user', 'How much is 80C cap?');
    db1.saveAdvisory(user.id, secondProf.id, {
      executiveSummary: 'Test advisory',
      recommendedRegime: 'new',
      confidenceNote: 'Clear gap',
      recommendations: [],
      cautions: [],
      generatedAt: '2026-01-01T00:00:00.000Z',
    });
    db1.saveAdvanceTaxPayments(user.id, secondProf.id, [
      { quarter: 'Q3', paid: true, paidAmount: 55_000, paidDate: '2025-12-10', notes: 'BSR999' },
    ]);
    db1.saveSkillWalletTask(user.id, {
      taskId: 'm3-t7',
      status: 'completed',
      evidenceNote: 'SQLite tables verified',
      screenshotName: 'sqlite.png',
    });
    db1.close();

    // Reopen fresh instance simulating server restart
    const db2 = new TaxDatabase(tmpFile);
    assert.equal(db2.listProfiles(user.id).length, 2);
    assert.equal(db2.listPlans(user.id).length, 1);
    assert.equal(db2.listChatMessages(user.id, secondProf.id).length, 1);
    assert.equal(db2.getLatestAdvisory(user.id, secondProf.id)?.executiveSummary, 'Test advisory');
    assert.equal(db2.listAdvanceTaxPayments(user.id, secondProf.id)[0]?.paidAmount, 55_000);
    assert.equal(db2.listSkillWalletTasks(user.id)[0]?.taskId, 'm3-t7');

    // Verify backup replace mode cleans old profiles safely and guarantees 1 active profile
    const res = db2.restoreUserBackup(user.id, 'replace', {
      profiles: [{ id: 'foreign-id', name: 'Restored Only', isActive: true, input: DEFAULT_TAX_INPUT }],
      plans: [],
      chatMessages: [],
      advisoryHistory: [],
      curriculumCompletedIds: [],
      advanceTaxPayments: [],
      skillWalletTasks: [],
    });
    assert.equal(res.profilesRestored, 1);
    const afterProfs = db2.listProfiles(user.id);
    assert.equal(afterProfs.length, 1);
    assert.notEqual(afterProfs[0].id, 'foreign-id');
    assert.equal(afterProfs[0].isActive, true);
    db2.close();
  } finally {
    for (const ext of ['', '-wal', '-shm']) {
      if (fs.existsSync(tmpFile + ext)) fs.unlinkSync(tmpFile + ext);
    }
  }
});
