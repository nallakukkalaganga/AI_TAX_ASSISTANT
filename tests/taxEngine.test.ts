import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildIncomeSensitivityCurve,
  calculateHraExemption,
  computeTaxFromInput,
  DEFAULT_TAX_INPUT,
  normalizeTaxInput,
  PRESET_SCENARIOS,
} from '../src/lib/taxEngine.ts';
import { safeNumberInput } from '../src/lib/formatters.ts';
import type { TaxProfileInput } from '../src/lib/taxTypes.ts';

function blankInput(overrides?: Partial<TaxProfileInput>): TaxProfileInput {
  const base: TaxProfileInput = {
    profileName: 'Test Profile',
    ageGroup: 'below60',
    employerType: 'private',
    residency: 'resident',
    income: {
      basicSalary: 0,
      dearnessAllowance: 0,
      hraReceived: 0,
      specialAllowanceAndBonus: 0,
      otherTaxableSalary: 0,
      isSalaried: true,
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
  };
  return normalizeTaxInput({
    ...base,
    ...overrides,
    income: { ...base.income, ...(overrides?.income ?? {}) },
    deductions: { ...base.deductions, ...(overrides?.deductions ?? {}) },
  });
}

describe('FY 2025-26 Tax Engine — Core Slabs & Presets', () => {
  it('computes ₹12.75L salaried resident income as ₹0 tax under New Regime (Std Ded + 87A)', () => {
    const input = blankInput({
      income: { ...blankInput().income, basicSalary: 1275000, isSalaried: true },
    });
    const res = computeTaxFromInput(input);
    assert.equal(res.newRegime.standardDeduction, 75000);
    assert.equal(res.newRegime.normalTaxableIncome, 1200000);
    assert.equal(res.newRegime.baseTax, 60000);
    assert.equal(res.newRegime.rebate87A, 60000);
    assert.equal(res.newRegime.totalTax, 0);
    assert.equal(res.breakevenMode, 'zero_old');
    assert.ok((res.breakevenExtraDeductionsForOld ?? 0) > 0);
  });

  it('applies Section 87A marginal relief right above ₹12L taxable income (₹12.80L & ₹12.95L gross)', () => {
    const input1280 = blankInput({
      income: { ...blankInput().income, basicSalary: 1280000, isSalaried: true },
    });
    const res1280 = computeTaxFromInput(input1280);
    assert.equal(res1280.newRegime.normalTaxableIncome, 1205000);
    assert.equal(res1280.newRegime.taxAfterRebate, 5000);
    assert.equal(res1280.newRegime.totalTax, 5200);

    const cliffPreset = PRESET_SCENARIOS.find((p) => p.id === 'marginal-relief')!;
    const cliffRes = computeTaxFromInput(cliffPreset.input);
    assert.equal(cliffRes.newRegime.normalTaxableIncome, 1220000);
    assert.equal(cliffRes.newRegime.marginalRelief87A, 43000);
    assert.equal(cliffRes.newRegime.totalTax, 20800);
  });

  it('removes 87A marginal relief naturally once slab tax is less than excess over ₹12L', () => {
    const input = blankInput({
      income: { ...blankInput().income, basicSalary: 1475000, isSalaried: true },
    });
    const res = computeTaxFromInput(input);
    assert.equal(res.newRegime.normalTaxableIncome, 1400000);
    assert.equal(res.newRegime.rebate87A, 0);
    assert.equal(res.newRegime.marginalRelief87A, 0);
    // 0-4L:0, 4-8L:20k, 8-12L:40k, 12-14L:30k => 90k + 4% = 93,600
    assert.equal(res.newRegime.baseTax, 90000);
    assert.equal(res.newRegime.totalTax, 93600);
  });

  it('excludes non-residents (NRIs) from Section 87A rebate in both regimes', () => {
    const input = blankInput({
      residency: 'nonResident',
      income: { ...blankInput().income, basicSalary: 500000, isSalaried: true },
    });
    const res = computeTaxFromInput(input);
    assert.equal(res.newRegime.rebate87A, 0);
    assert.equal(res.oldRegime.rebate87A, 0);
    assert.ok(res.newRegime.totalTax > 0);
    assert.ok(res.oldRegime.totalTax > 0);
  });

  it('applies correct Old Regime basic exemption limits by age group', () => {
    const makeRes = (ageGroup: TaxProfileInput['ageGroup']) =>
      computeTaxFromInput(
        blankInput({
          ageGroup,
          residency: 'nonResident',
          income: { ...blankInput().income, basicSalary: 650000, isSalaried: true },
        })
      );
    // Taxable old = 600,000 for all three
    assert.equal(makeRes('below60').oldRegime.baseTax, 32500); // 2.5L-5L @5%=12.5k + 1L @20%=20k
    assert.equal(makeRes('senior').oldRegime.baseTax, 30000); // 3L-5L @5%=10k + 1L @20%=20k
    assert.equal(makeRes('superSenior').oldRegime.baseTax, 20000); // 5L-6L @20%=20k
  });

  it('matches known preset baseline figures accurately', () => {
    const early = computeTaxFromInput(PRESET_SCENARIOS[0].input);
    assert.equal(early.newRegime.totalTax, 0);
    assert.equal(early.oldRegime.totalTax, 99240);

    const mid = computeTaxFromInput(PRESET_SCENARIOS[1].input);
    assert.equal(mid.recommendedRegime, 'old');
    assert.equal(mid.newRegime.totalTax, 234000);
    assert.equal(mid.oldRegime.totalTax, 228570);

    const senior = computeTaxFromInput(PRESET_SCENARIOS[3].input);
    assert.equal(senior.newRegime.totalTax, 91820);
    assert.equal(senior.oldRegime.totalTax, 162950);
  });
});

describe('HRA, NPS 80CCD(2), Family Pension & House Property', () => {
  it('computes HRA metro vs non-metro and zero when rent <= 10% of basic+DA', () => {
    const metro = calculateHraExemption(
      blankInput({
        income: { ...blankInput().income, basicSalary: 600000, hraReceived: 300000 },
        deductions: { ...blankInput().deductions, rentPaidAnnual: 240000, cityType: 'metro' },
      })
    );
    assert.equal(metro.exemptAmount, 180000); // min(3L, 2.4L-60k=1.8L, 3L)

    const nonMetro = calculateHraExemption(
      blankInput({
        income: { ...blankInput().income, basicSalary: 600000, hraReceived: 300000 },
        deductions: { ...blankInput().deductions, rentPaidAnnual: 360000, cityType: 'nonMetro' },
      })
    );
    assert.equal(nonMetro.exemptAmount, 240000); // 40% of 6L

    const lowRent = calculateHraExemption(
      blankInput({
        income: { ...blankInput().income, basicSalary: 600000, hraReceived: 240000 },
        deductions: { ...blankInput().deductions, rentPaidAnnual: 50000, cityType: 'metro' },
      })
    );
    assert.equal(lowRent.exemptAmount, 0);
  });

  it('caps Employer NPS 80CCD(2) at 14% New / 10% Old for private, and 14% both for govt', () => {
    const priv = computeTaxFromInput(
      blankInput({
        employerType: 'private',
        income: { ...blankInput().income, basicSalary: 1000000 },
        deductions: { ...blankInput().deductions, sec80CCD2: 200000 },
      })
    );
    assert.equal(priv.sec80CCD2CapNew, 140000);
    assert.equal(priv.sec80CCD2CapOld, 100000);

    const govt = computeTaxFromInput(
      blankInput({
        employerType: 'government',
        income: { ...blankInput().income, basicSalary: 1000000 },
        deductions: { ...blankInput().deductions, sec80CCD2: 200000 },
      })
    );
    assert.equal(govt.sec80CCD2CapNew, 140000);
    assert.equal(govt.sec80CCD2CapOld, 140000);
  });

  it('allows vacant let-out property loss in Old Regime (blocked in New) and caps combined HP loss at ₹2L', () => {
    const vacant = computeTaxFromInput(
      blankInput({
        income: {
          ...blankInput().income,
          basicSalary: 1500000,
          rentalIncome: 0,
          municipalTaxesPaid: 10000,
          letOutHomeLoanInterest: 150000,
        },
        deductions: {
          ...blankInput().deductions,
          selfOccupiedHomeLoanInterest: 120000,
        },
      })
    );
    assert.equal(vacant.newRegime.housePropertyNet, 0);
    assert.equal(vacant.oldRegime.housePropertyNet, -200000);
    const hpLines = vacant.oldRegime.deductionBreakdown.filter((d) =>
      d.section.startsWith('Sec 24(b)')
    );
    assert.equal(hpLines.length, 2);
  });

  it('applies Family Pension u/s 57(iia) limit of ₹25k New / ₹15k Old (or 1/3rd)', () => {
    const high = computeTaxFromInput(
      blankInput({
        income: { ...blankInput().income, isSalaried: false, familyPensionReceived: 120000 },
      })
    );
    assert.equal(high.newRegime.familyPensionDeduction, 25000);
    assert.equal(high.oldRegime.familyPensionDeduction, 15000);

    const low = computeTaxFromInput(
      blankInput({
        income: { ...blankInput().income, isSalaried: false, familyPensionReceived: 30000 },
      })
    );
    assert.equal(low.newRegime.familyPensionDeduction, 10000);
    assert.equal(low.oldRegime.familyPensionDeduction, 10000);
  });
});

describe('Capital Gains Tax (111A, 112A, 112, STCG Other)', () => {
  it('taxes STCG 111A at 20%, LTCG 112A at 12.5% above ₹1.25L, LTCG 112 at 12.5%, and STCG other at slab', () => {
    const input = blankInput({
      income: {
        ...blankInput().income,
        basicSalary: 1575000,
        capitalGains: {
          stcg111A: 100000, // 20% = 20,000
          ltcg112A: 325000, // (325k - 125k) * 12.5% = 25,000
          ltcg112: 200000, // 200k * 12.5% = 25,000
          stcgOther: 100000, // slab rate (15%/20%)
        },
      },
    });
    const res = computeTaxFromInput(input);
    const cg = res.newRegime.capitalGainsBreakdown;
    assert.equal(cg.stcg111ATax, 20000);
    assert.equal(cg.ltcg112AExempt, 125000);
    assert.equal(cg.ltcg112ATax, 25000);
    assert.equal(cg.ltcg112Tax, 25000);
    assert.equal(cg.totalSpecialRateTax, 70000);
    assert.equal(cg.stcgOtherSlab, 100000);
    assert.equal(res.newRegime.specialRateTax, 70000);
  });

  it('excludes special-rate capital gains from Section 87A rebate even when normal income <= ₹12L', () => {
    const input = blankInput({
      income: {
        ...blankInput().income,
        basicSalary: 1075000, // normal taxable = 10L
        capitalGains: { stcg111A: 100000, ltcg112A: 0, ltcg112: 0, stcgOther: 0 },
      },
    });
    const res = computeTaxFromInput(input);
    // Normal slab tax on 10L = 40k, wiped by 87A rebate; STCG 111A @ 20% = 20k NOT rebated
    assert.equal(res.newRegime.rebate87A, 40000);
    assert.equal(res.newRegime.specialRateTax, 20000);
    assert.equal(res.newRegime.totalTax, 20800);
  });

  it('absorbs resident unexhausted basic exemption limit against special-rate CG', () => {
    const resResident = computeTaxFromInput(
      blankInput({
        residency: 'resident',
        income: {
          ...blankInput().income,
          isSalaried: false,
          otherIncome: 200000,
          capitalGains: { stcg111A: 300000, ltcg112A: 0, ltcg112: 0, stcgOther: 0 },
        },
      })
    );
    // New basic limit = 4L, unused = 2L -> STCG taxable = 1L * 20% = 20,000
    assert.equal(resResident.newRegime.capitalGainsBreakdown.basicExemptionAbsorbed, 200000);
    assert.equal(resResident.newRegime.capitalGainsBreakdown.stcg111ATax, 20000);

    const resNri = computeTaxFromInput(
      blankInput({
        residency: 'nonResident',
        income: {
          ...blankInput().income,
          isSalaried: false,
          otherIncome: 200000,
          capitalGains: { stcg111A: 300000, ltcg112A: 0, ltcg112: 0, stcgOther: 0 },
        },
      })
    );
    assert.equal(resNri.newRegime.capitalGainsBreakdown.basicExemptionAbsorbed, 0);
    assert.equal(resNri.newRegime.capitalGainsBreakdown.stcg111ATax, 60000);
  });
});

describe('Sec 80GG, Sec 80D Preventive & Sec 80G Categories', () => {
  it('allows Sec 80GG only when HRA received is 0 and eligible flag is true', () => {
    const withHra = computeTaxFromInput(
      blankInput({
        income: { ...blankInput().income, basicSalary: 800000, hraReceived: 100000 },
        deductions: {
          ...blankInput().deductions,
          rentPaidAnnual: 240000,
          sec80GGEligible: true,
          sec80GGMonths: 12,
        },
      })
    );
    assert.equal(withHra.sec80GGAllowed, 0);

    const withoutHra = computeTaxFromInput(
      blankInput({
        income: { ...blankInput().income, basicSalary: 800000, hraReceived: 0 },
        deductions: {
          ...blankInput().deductions,
          rentPaidAnnual: 240000,
          sec80GGEligible: true,
          sec80GGMonths: 10,
        },
      })
    );
    // Capped by ₹5,000 * 10 = ₹50,000
    assert.equal(withoutHra.sec80GGAllowed, 50000);
  });

  it('caps Sec 80D preventive health check-up at ₹5,000 combined inside self/parents limits', () => {
    const res = computeTaxFromInput(
      blankInput({
        income: { ...blankInput().income, basicSalary: 1500000 },
        deductions: {
          ...blankInput().deductions,
          sec80DSelfAndFamily: 22000,
          sec80DPreventiveCheckup: 8000, // capped at 5000; 3000 fits in self (cap 25k), 2000 spills to parents
          sec80DParents: 10000,
        },
      })
    );
    const line80D = res.oldRegime.deductionBreakdown.find((d) => d.section === 'Sec 80D')!;
    assert.equal(line80D.allowed, 37000); // 25k self + 12k parents
  });

  it('applies Sec 80G 50%/100% and 10% Adjusted GTI qualifying limits correctly', () => {
    const base = blankInput({
      income: { ...blankInput().income, basicSalary: 1050000 }, // normal base = 10L
      deductions: { ...blankInput().deductions, sec80GDonations: 200000 },
    });
    assert.equal(
      computeTaxFromInput({ ...base, deductions: { ...base.deductions, sec80GCategory: '100_unlimited' } })
        .sec80GAllowed,
      200000
    );
    assert.equal(
      computeTaxFromInput({ ...base, deductions: { ...base.deductions, sec80GCategory: '50_unlimited' } })
        .sec80GAllowed,
      100000
    );
    // 10% of 10L = 1L limit
    assert.equal(
      computeTaxFromInput({ ...base, deductions: { ...base.deductions, sec80GCategory: '100_limit' } })
        .sec80GAllowed,
      100000
    );
    assert.equal(
      computeTaxFromInput({ ...base, deductions: { ...base.deductions, sec80GCategory: '50_limit' } })
        .sec80GAllowed,
      50000
    );
  });
});

describe('Surcharge, Marginal Relief & Capital Gains Cap', () => {
  it('applies surcharge marginal relief at ₹51L and caps New surcharge at 25% vs Old 37%', () => {
    const s51 = computeTaxFromInput(
      blankInput({
        income: { ...blankInput().income, basicSalary: 5175000 }, // New taxable = 51L
      })
    );
    assert.equal(s51.newRegime.surchargeRate, 10);
    assert.ok(s51.newRegime.surchargeMarginalRelief > 0);

    const s6Cr = computeTaxFromInput(
      blankInput({
        income: { ...blankInput().income, basicSalary: 60000000 },
      })
    );
    assert.equal(s6Cr.newRegime.surchargeRate, 25);
    assert.equal(s6Cr.oldRegime.surchargeRate, 37);
  });

  it('caps surcharge on special-rate capital gains at 15% even when total income > ₹2Cr', () => {
    const input = blankInput({
      income: {
        ...blankInput().income,
        isSalaried: false,
        otherIncome: 25000000,
        capitalGains: { stcg111A: 1000000, ltcg112A: 0, ltcg112: 0, stcgOther: 0 },
      },
    });
    const res = computeTaxFromInput(input);
    assert.equal(res.newRegime.surchargeRate, 25);
    const expectedSurcharge =
      res.newRegime.baseTax * 0.25 + res.newRegime.specialRateTax * 0.15;
    assert.equal(Math.round(res.newRegime.surcharge), Math.round(expectedSurcharge));
  });
});

describe('Opportunities, Sensitivity Curve, TDS & Input Helpers', () => {
  it('computes exact delta savings for opportunities (never exceeds baseline tax)', () => {
    const res = computeTaxFromInput(DEFAULT_TAX_INPUT);
    for (const opp of res.opportunities) {
      assert.ok(opp.potentialOldRegimeTaxSaved <= res.oldRegime.totalTax);
      assert.ok(opp.potentialNewRegimeTaxSaved <= res.newRegime.totalTax);
    }
    const inputWithTds = blankInput({
      income: { ...blankInput().income, basicSalary: 1475000 },
      deductions: { ...blankInput().deductions, tdsAlreadyPaid: 100000 },
    });
    const tdsRes = computeTaxFromInput(inputWithTds);
    assert.equal(tdsRes.newRegime.netBalancePayable, tdsRes.newRegime.totalTax - 100000);
  });

  it('handles zero-gross sensitivity curve cleanly and always includes ₹12.75L cliff for salaried', () => {
    const zeroCurve = buildIncomeSensitivityCurve(blankInput());
    assert.ok(zeroCurve.length > 0);
    assert.ok(zeroCurve.some((pt) => pt.income === 1275000));
    for (const pt of zeroCurve) {
      assert.ok(Number.isFinite(pt.oldTax) && Number.isFinite(pt.newTax));
    }

    const cgCurve = buildIncomeSensitivityCurve(
      blankInput({
        income: {
          ...blankInput().income,
          basicSalary: 1000000,
          capitalGains: { stcg111A: 0, ltcg112A: 300000, ltcg112: 0, stcgOther: 0 },
        },
      })
    );
    assert.ok(cgCurve.every((pt) => Number.isFinite(pt.newTax)));
  });

  it('keeps only first decimal dot and strips invalid chars in safeNumberInput', () => {
    assert.equal(safeNumberInput('1,23,456'), 123456);
    assert.equal(safeNumberInput('1.2.3'), 1.23);
    assert.equal(safeNumberInput(''), 0);
    assert.equal(safeNumberInput('-500'), 500);
    assert.equal(safeNumberInput('abc'), 0);
    assert.equal(safeNumberInput('999999999999', 1000000), 1000000);
  });
});
