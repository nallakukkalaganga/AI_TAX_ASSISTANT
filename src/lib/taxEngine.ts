import type {
  AgeGroup,
  BreakevenMode,
  CapitalGainsTaxBreakdown,
  DeductionLineItem,
  OptimizationOpportunity,
  RegimeComputation,
  Sec80GCategory,
  SlabBreakdownRow,
  TaxComparisonResult,
  TaxProfileInput,
} from './taxTypes.ts';

export const FY_LABEL = 'FY 2025–26';
export const AY_LABEL = 'AY 2026–27';

export const STATUTORY_CAPS = {
  stdDeductionNew: 75000,
  stdDeductionOld: 50000,
  professionalTax: 2500,
  familyPensionNew: 25000,
  familyPensionOld: 15000,
  sec80C: 150000,
  sec80CCD1B: 50000,
  sec80DSelfBelow60: 25000,
  sec80DSelfSenior: 50000,
  sec80DParentsBelow60: 25000,
  sec80DParentsSenior: 50000,
  sec80DPreventiveTotal: 5000,
  sec80GGMonthly: 5000,
  sec80GGAnnual: 60000,
  sec24bSelfOccupied: 200000,
  housePropertyLossSetOff: 200000,
  sec80TTA: 10000,
  sec80TTB: 50000,
  rebate87ANewIncomeLimit: 1200000,
  rebate87ANewMax: 60000,
  rebate87AOldIncomeLimit: 500000,
  rebate87AOldMax: 12500,
  stcg111ARate: 0.2,
  ltcg112AExemption: 125000,
  ltcg112ARate: 0.125,
  ltcg112Rate: 0.125,
  capitalGainsMaxSurcharge: 0.15,
  cessRate: 0.04,
} as const;

export const DEFAULT_TAX_INPUT: TaxProfileInput = {
  profileName: 'Primary Salary Profile',
  ageGroup: 'below60',
  employerType: 'private',
  residency: 'resident',
  income: {
    basicSalary: 780000,
    dearnessAllowance: 0,
    hraReceived: 312000,
    specialAllowanceAndBonus: 558000,
    otherTaxableSalary: 0,
    isSalaried: true,
    familyPensionReceived: 0,
    savingsInterest: 14000,
    fdAndOtherInterest: 28000,
    rentalIncome: 0,
    municipalTaxesPaid: 0,
    letOutHomeLoanInterest: 0,
    otherIncome: 0,
    capitalGains: {
      stcg111A: 0,
      ltcg112A: 0,
      ltcg112: 0,
      stcgOther: 0,
    },
  },
  deductions: {
    rentPaidAnnual: 300000,
    cityType: 'metro',
    ltaClaimed: 0,
    professionalTax: 2400,
    sec80GGEligible: false,
    sec80GGMonths: 12,
    selfOccupiedHomeLoanInterest: 0,
    sec80CEpf: 45600,
    sec80CPpf: 50000,
    sec80CElss: 30000,
    sec80CLicAndTerm: 18000,
    sec80CHomeLoanPrincipal: 0,
    sec80COther: 0,
    sec80CCD1B: 25000,
    sec80CCD2: 36000,
    sec80DSelfAndFamily: 22000,
    sec80DParents: 32000,
    parentsAreSenior: true,
    sec80DPreventiveCheckup: 0,
    sec80EEducationLoan: 0,
    sec80GDonations: 0,
    sec80GCategory: 'qualifying',
    tdsAlreadyPaid: 0,
  },
};

export interface PresetScenario {
  id: string;
  label: string;
  subtitle: string;
  input: TaxProfileInput;
}

export const PRESET_SCENARIOS: PresetScenario[] = [
  {
    id: 'early-career',
    label: '₹12.5L Salaried',
    subtitle: 'Zero tax under New Regime via 87A rebate',
    input: {
      profileName: 'Early Career Salaried',
      ageGroup: 'below60',
      employerType: 'private',
      residency: 'resident',
      income: {
        basicSalary: 600000,
        dearnessAllowance: 0,
        hraReceived: 240000,
        specialAllowanceAndBonus: 410000,
        otherTaxableSalary: 0,
        isSalaried: true,
        familyPensionReceived: 0,
        savingsInterest: 8000,
        fdAndOtherInterest: 0,
        rentalIncome: 0,
        municipalTaxesPaid: 0,
        letOutHomeLoanInterest: 0,
        otherIncome: 0,
        capitalGains: { stcg111A: 0, ltcg112A: 0, ltcg112: 0, stcgOther: 0 },
      },
      deductions: {
        rentPaidAnnual: 216000,
        cityType: 'metro',
        ltaClaimed: 0,
        professionalTax: 2400,
        sec80GGEligible: false,
        sec80GGMonths: 12,
        selfOccupiedHomeLoanInterest: 0,
        sec80CEpf: 36000,
        sec80CPpf: 40000,
        sec80CElss: 24000,
        sec80CLicAndTerm: 12000,
        sec80CHomeLoanPrincipal: 0,
        sec80COther: 0,
        sec80CCD1B: 0,
        sec80CCD2: 0,
        sec80DSelfAndFamily: 15000,
        sec80DParents: 0,
        parentsAreSenior: false,
        sec80DPreventiveCheckup: 0,
        sec80EEducationLoan: 0,
        sec80GDonations: 0,
        sec80GCategory: 'qualifying',
        tdsAlreadyPaid: 0,
      },
    },
  },
  {
    id: 'mid-career-home',
    label: '₹22L + Home Loan',
    subtitle: 'Tests Old vs New crossover with 24(b) & HRA',
    input: {
      profileName: 'Mid-Career Homeowner',
      ageGroup: 'below60',
      employerType: 'private',
      residency: 'resident',
      income: {
        basicSalary: 1050000,
        dearnessAllowance: 0,
        hraReceived: 420000,
        specialAllowanceAndBonus: 730000,
        otherTaxableSalary: 0,
        isSalaried: true,
        familyPensionReceived: 0,
        savingsInterest: 15000,
        fdAndOtherInterest: 35000,
        rentalIncome: 0,
        municipalTaxesPaid: 0,
        letOutHomeLoanInterest: 0,
        otherIncome: 0,
        capitalGains: { stcg111A: 0, ltcg112A: 0, ltcg112: 0, stcgOther: 0 },
      },
      deductions: {
        rentPaidAnnual: 360000,
        cityType: 'metro',
        ltaClaimed: 25000,
        professionalTax: 2400,
        sec80GGEligible: false,
        sec80GGMonths: 12,
        selfOccupiedHomeLoanInterest: 200000,
        sec80CEpf: 60000,
        sec80CPpf: 50000,
        sec80CElss: 40000,
        sec80CLicAndTerm: 0,
        sec80CHomeLoanPrincipal: 0,
        sec80COther: 0,
        sec80CCD1B: 50000,
        sec80CCD2: 75000,
        sec80DSelfAndFamily: 25000,
        sec80DParents: 50000,
        parentsAreSenior: true,
        sec80DPreventiveCheckup: 0,
        sec80EEducationLoan: 0,
        sec80GDonations: 0,
        sec80GCategory: 'qualifying',
        tdsAlreadyPaid: 0,
      },
    },
  },
  {
    id: 'marginal-relief',
    label: '₹12.95L Cliff Test',
    subtitle: 'Demonstrates Sec 87A marginal relief',
    input: {
      profileName: 'Marginal Relief Case',
      ageGroup: 'below60',
      employerType: 'private',
      residency: 'resident',
      income: {
        basicSalary: 620000,
        dearnessAllowance: 0,
        hraReceived: 248000,
        specialAllowanceAndBonus: 427000,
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
        rentPaidAnnual: 180000,
        cityType: 'nonMetro',
        ltaClaimed: 0,
        professionalTax: 2400,
        sec80GGEligible: false,
        sec80GGMonths: 12,
        selfOccupiedHomeLoanInterest: 0,
        sec80CEpf: 36000,
        sec80CPpf: 20000,
        sec80CElss: 0,
        sec80CLicAndTerm: 0,
        sec80CHomeLoanPrincipal: 0,
        sec80COther: 0,
        sec80CCD1B: 0,
        sec80CCD2: 0,
        sec80DSelfAndFamily: 12000,
        sec80DParents: 0,
        parentsAreSenior: false,
        sec80DPreventiveCheckup: 0,
        sec80EEducationLoan: 0,
        sec80GDonations: 0,
        sec80GCategory: 'qualifying',
        tdsAlreadyPaid: 0,
      },
    },
  },
  {
    id: 'senior-citizen',
    label: 'Senior Pensioner',
    subtitle: 'Age 60–79 with ₹50k 80TTB & FD interest',
    input: {
      profileName: 'Senior Citizen Profile',
      ageGroup: 'senior',
      employerType: 'government',
      residency: 'resident',
      income: {
        basicSalary: 900000,
        dearnessAllowance: 0,
        hraReceived: 0,
        specialAllowanceAndBonus: 0,
        otherTaxableSalary: 0,
        isSalaried: true,
        familyPensionReceived: 0,
        savingsInterest: 24000,
        fdAndOtherInterest: 380000,
        rentalIncome: 240000,
        municipalTaxesPaid: 12000,
        letOutHomeLoanInterest: 0,
        otherIncome: 0,
        capitalGains: { stcg111A: 0, ltcg112A: 0, ltcg112: 0, stcgOther: 0 },
      },
      deductions: {
        rentPaidAnnual: 0,
        cityType: 'nonMetro',
        ltaClaimed: 0,
        professionalTax: 0,
        sec80GGEligible: false,
        sec80GGMonths: 12,
        selfOccupiedHomeLoanInterest: 0,
        sec80CEpf: 0,
        sec80CPpf: 50000,
        sec80CElss: 0,
        sec80CLicAndTerm: 0,
        sec80CHomeLoanPrincipal: 0,
        sec80COther: 100000,
        sec80CCD1B: 0,
        sec80CCD2: 0,
        sec80DSelfAndFamily: 48000,
        sec80DParents: 0,
        parentsAreSenior: true,
        sec80DPreventiveCheckup: 0,
        sec80EEducationLoan: 0,
        sec80GDonations: 10000,
        sec80GCategory: 'qualifying',
        tdsAlreadyPaid: 0,
      },
    },
  },
];

export function normalizeTaxInput(raw: Partial<TaxProfileInput> | null | undefined): TaxProfileInput {
  if (!raw || typeof raw !== 'object') {
    return structuredClone(DEFAULT_TAX_INPUT);
  }
  const inc = raw.income ?? ({} as Partial<TaxProfileInput['income']>);
  const ded = raw.deductions ?? ({} as Partial<TaxProfileInput['deductions']>);
  const cg = inc.capitalGains ?? { stcg111A: 0, ltcg112A: 0, ltcg112: 0, stcgOther: 0 };

  return {
    profileName: typeof raw.profileName === 'string' && raw.profileName.trim() ? raw.profileName.trim().slice(0, 80) : DEFAULT_TAX_INPUT.profileName,
    ageGroup: raw.ageGroup === 'senior' || raw.ageGroup === 'superSenior' ? raw.ageGroup : 'below60',
    employerType: raw.employerType === 'government' ? 'government' : 'private',
    residency: raw.residency === 'nonResident' ? 'nonResident' : 'resident',
    income: {
      ...DEFAULT_TAX_INPUT.income,
      ...inc,
      familyPensionReceived: clampNonNegative(inc.familyPensionReceived ?? 0),
      capitalGains: {
        stcg111A: clampNonNegative(cg.stcg111A ?? 0),
        ltcg112A: clampNonNegative(cg.ltcg112A ?? 0),
        ltcg112: clampNonNegative(cg.ltcg112 ?? 0),
        stcgOther: clampNonNegative(cg.stcgOther ?? 0),
      },
    },
    deductions: {
      ...DEFAULT_TAX_INPUT.deductions,
      ...ded,
      sec80GGEligible: Boolean(ded.sec80GGEligible),
      sec80GGMonths: Math.min(12, Math.max(1, Math.round(ded.sec80GGMonths ?? 12))),
      sec80DPreventiveCheckup: clampNonNegative(ded.sec80DPreventiveCheckup ?? 0),
      sec80GCategory: isSec80GCategory(ded.sec80GCategory) ? ded.sec80GCategory : 'qualifying',
      tdsAlreadyPaid: clampNonNegative(ded.tdsAlreadyPaid ?? 0),
    },
  };
}

function isSec80GCategory(val: unknown): val is Sec80GCategory {
  return (
    val === 'qualifying' ||
    val === '100_unlimited' ||
    val === '50_unlimited' ||
    val === '100_limit' ||
    val === '50_limit'
  );
}

function clampNonNegative(n: number): number {
  if (!Number.isFinite(n) || n < 0) return 0;
  return n;
}

function roundToNearestTen(amount: number): number {
  if (amount <= 0) return 0;
  return Math.round(amount / 10) * 10;
}

interface SlabDef {
  label: string;
  min: number;
  max: number | null;
  rate: number;
}

function getNewRegimeSlabs(): SlabDef[] {
  return [
    { label: 'Up to ₹4,00,000', min: 0, max: 400000, rate: 0 },
    { label: '₹4,00,001 – ₹8,00,000', min: 400000, max: 800000, rate: 5 },
    { label: '₹8,00,001 – ₹12,00,000', min: 800000, max: 1200000, rate: 10 },
    { label: '₹12,00,001 – ₹16,00,000', min: 1200000, max: 1600000, rate: 15 },
    { label: '₹16,00,001 – ₹20,00,000', min: 1600000, max: 2000000, rate: 20 },
    { label: '₹20,00,001 – ₹24,00,000', min: 2000000, max: 2400000, rate: 25 },
    { label: 'Above ₹24,00,000', min: 2400000, max: null, rate: 30 },
  ];
}

function getOldRegimeSlabs(ageGroup: AgeGroup): SlabDef[] {
  if (ageGroup === 'superSenior') {
    return [
      { label: 'Up to ₹5,00,000', min: 0, max: 500000, rate: 0 },
      { label: '₹5,00,001 – ₹10,00,000', min: 500000, max: 1000000, rate: 20 },
      { label: 'Above ₹10,00,000', min: 1000000, max: null, rate: 30 },
    ];
  }
  if (ageGroup === 'senior') {
    return [
      { label: 'Up to ₹3,00,000', min: 0, max: 300000, rate: 0 },
      { label: '₹3,00,001 – ₹5,00,000', min: 300000, max: 500000, rate: 5 },
      { label: '₹5,00,001 – ₹10,00,000', min: 500000, max: 1000000, rate: 20 },
      { label: 'Above ₹10,00,000', min: 1000000, max: null, rate: 30 },
    ];
  }
  return [
    { label: 'Up to ₹2,50,000', min: 0, max: 250000, rate: 0 },
    { label: '₹2,50,001 – ₹5,00,000', min: 250000, max: 500000, rate: 5 },
    { label: '₹5,00,001 – ₹10,00,000', min: 500000, max: 1000000, rate: 20 },
    { label: 'Above ₹10,00,000', min: 1000000, max: null, rate: 30 },
  ];
}

function getBasicExemptionLimit(regime: 'new' | 'old', ageGroup: AgeGroup): number {
  if (regime === 'new') return 400000;
  if (ageGroup === 'superSenior') return 500000;
  if (ageGroup === 'senior') return 300000;
  return 250000;
}

function computeSlabs(taxableIncome: number, slabs: SlabDef[]): {
  rows: SlabBreakdownRow[];
  totalTax: number;
  marginalRate: number;
} {
  let totalTax = 0;
  let marginalRate = 0;
  const rows = slabs.map((slab) => {
    if (taxableIncome <= slab.min) {
      return {
        label: slab.label,
        min: slab.min,
        max: slab.max,
        rate: slab.rate,
        taxableAmount: 0,
        taxAmount: 0,
      };
    }
    const upper = slab.max === null ? taxableIncome : Math.min(taxableIncome, slab.max);
    const taxableAmount = Math.max(0, upper - slab.min);
    const taxAmount = taxableAmount * (slab.rate / 100);
    totalTax += taxAmount;
    if (taxableAmount > 0) marginalRate = slab.rate;
    return {
      label: slab.label,
      min: slab.min,
      max: slab.max,
      rate: slab.rate,
      taxableAmount,
      taxAmount,
    };
  });
  return { rows, totalTax, marginalRate };
}

function computeCapitalGainsTax(
  input: TaxProfileInput,
  normalTaxableIncome: number,
  regime: 'new' | 'old'
): CapitalGainsTaxBreakdown {
  const cg = input.income.capitalGains;
  const stcg111AGross = clampNonNegative(cg?.stcg111A ?? 0);
  const ltcg112AGross = clampNonNegative(cg?.ltcg112A ?? 0);
  const ltcg112Gross = clampNonNegative(cg?.ltcg112 ?? 0);
  const stcgOtherSlab = clampNonNegative(cg?.stcgOther ?? 0);

  const ltcg112AExempt = Math.min(ltcg112AGross, STATUTORY_CAPS.ltcg112AExemption);
  let ltcg112ATaxable = Math.max(0, ltcg112AGross - ltcg112AExempt);
  let stcg111ATaxable = stcg111AGross;
  let ltcg112Taxable = ltcg112Gross;

  // Residents can absorb unexhausted basic exemption limit against special-rate CG
  let basicExemptionAbsorbed = 0;
  if (input.residency === 'resident') {
    const basicLimit = getBasicExemptionLimit(regime, input.ageGroup);
    let unusedBasic = Math.max(0, basicLimit - normalTaxableIncome);

    if (unusedBasic > 0 && stcg111ATaxable > 0) {
      const absorb = Math.min(unusedBasic, stcg111ATaxable);
      stcg111ATaxable -= absorb;
      unusedBasic -= absorb;
      basicExemptionAbsorbed += absorb;
    }
    if (unusedBasic > 0 && ltcg112ATaxable > 0) {
      const absorb = Math.min(unusedBasic, ltcg112ATaxable);
      ltcg112ATaxable -= absorb;
      unusedBasic -= absorb;
      basicExemptionAbsorbed += absorb;
    }
    if (unusedBasic > 0 && ltcg112Taxable > 0) {
      const absorb = Math.min(unusedBasic, ltcg112Taxable);
      ltcg112Taxable -= absorb;
      unusedBasic -= absorb;
      basicExemptionAbsorbed += absorb;
    }
  }

  const stcg111ATax = stcg111ATaxable * STATUTORY_CAPS.stcg111ARate;
  const ltcg112ATax = ltcg112ATaxable * STATUTORY_CAPS.ltcg112ARate;
  const ltcg112Tax = ltcg112Taxable * STATUTORY_CAPS.ltcg112Rate;
  const totalSpecialRateIncome = stcg111ATaxable + ltcg112ATaxable + ltcg112Taxable;
  const totalSpecialRateTax = stcg111ATax + ltcg112ATax + ltcg112Tax;

  return {
    stcg111AGross,
    stcg111ATaxable,
    stcg111ATax,
    ltcg112AGross,
    ltcg112AExempt,
    ltcg112ATaxable,
    ltcg112ATax,
    ltcg112Gross,
    ltcg112Taxable,
    ltcg112Tax,
    stcgOtherSlab,
    basicExemptionAbsorbed,
    totalSpecialRateIncome,
    totalSpecialRateTax,
  };
}

function computeSurchargeWithMarginalRelief(
  totalTaxableIncome: number,
  normalTaxAfterRebate: number,
  specialRateTax: number,
  regime: 'new' | 'old',
  ageGroup: AgeGroup
): { surcharge: number; rate: number; relief: number } {
  const taxAfterRebate = normalTaxAfterRebate + specialRateTax;
  if (taxAfterRebate <= 0 || totalTaxableIncome <= 5000000) {
    return { surcharge: 0, rate: 0, relief: 0 };
  }

  const slabs = regime === 'new' ? getNewRegimeSlabs() : getOldRegimeSlabs(ageGroup);
  const thresholds =
    regime === 'new'
      ? [
          { limit: 20000000, rate: 0.25, prevRate: 0.15 },
          { limit: 10000000, rate: 0.15, prevRate: 0.1 },
          { limit: 5000000, rate: 0.1, prevRate: 0 },
        ]
      : [
          { limit: 50000000, rate: 0.37, prevRate: 0.25 },
          { limit: 20000000, rate: 0.25, prevRate: 0.15 },
          { limit: 10000000, rate: 0.15, prevRate: 0.1 },
          { limit: 5000000, rate: 0.1, prevRate: 0 },
        ];

  const match = thresholds.find((t) => totalTaxableIncome > t.limit);
  if (!match) return { surcharge: 0, rate: 0, relief: 0 };

  // Special-rate capital gains (111A, 112A, 112) surcharge is capped at 15%
  const cgSurchargeRate = Math.min(match.rate, STATUTORY_CAPS.capitalGainsMaxSurcharge);
  const rawSurcharge = normalTaxAfterRebate * match.rate + specialRateTax * cgSurchargeRate;

  // Approximate marginal relief using total income at threshold limit
  const normalRatio = taxAfterRebate > 0 ? normalTaxAfterRebate / taxAfterRebate : 1;
  const taxAtLimit = computeSlabs(match.limit, slabs).totalTax;
  const cgPrevRate = Math.min(match.prevRate, STATUTORY_CAPS.capitalGainsMaxSurcharge);
  const blendedPrevRate = normalRatio * match.prevRate + (1 - normalRatio) * cgPrevRate;
  const totalAtLimit =
    specialRateTax === 0
      ? taxAtLimit * (1 + match.prevRate)
      : Math.min(taxAtLimit, normalTaxAfterRebate + specialRateTax) * (1 + blendedPrevRate);
  const maxAllowedTotal = totalAtLimit + (totalTaxableIncome - match.limit);
  const currentTotal = taxAfterRebate + rawSurcharge;
  const relief = currentTotal > maxAllowedTotal ? currentTotal - maxAllowedTotal : 0;

  return {
    surcharge: Math.max(0, rawSurcharge - relief),
    rate: match.rate * 100,
    relief,
  };
}

export function calculateHraExemption(input: TaxProfileInput) {
  const basicPlusDa =
    clampNonNegative(input.income.basicSalary) + clampNonNegative(input.income.dearnessAllowance);
  const actualHra = input.income.isSalaried ? clampNonNegative(input.income.hraReceived) : 0;
  const rentPaid = clampNonNegative(input.deductions.rentPaidAnnual);
  const cityPercent = input.deductions.cityType === 'metro' ? 50 : 40;
  const rentMinusTenPercentBasic = Math.max(0, rentPaid - basicPlusDa * 0.1);
  const percentOfBasic = basicPlusDa * (cityPercent / 100);
  const exemptAmount =
    input.income.isSalaried && rentPaid > 0 && actualHra > 0
      ? Math.max(0, Math.min(actualHra, rentMinusTenPercentBasic, percentOfBasic))
      : 0;

  return {
    actualHra,
    rentMinusTenPercentBasic,
    percentOfBasic,
    cityPercent,
    exemptAmount,
  };
}

function computeSec80GDeduction(
  amountDonated: number,
  category: Sec80GCategory,
  adjustedGti: number
): number {
  const cleanAmount = clampNonNegative(amountDonated);
  if (cleanAmount <= 0) return 0;
  const qualifyingLimit = Math.max(0, adjustedGti) * 0.1;

  switch (category) {
    case '100_unlimited':
      return cleanAmount;
    case '50_unlimited':
      return Math.round(cleanAmount * 0.5);
    case '100_limit':
      return Math.round(Math.min(cleanAmount, qualifyingLimit));
    case '50_limit':
      return Math.round(Math.min(cleanAmount, qualifyingLimit) * 0.5);
    case 'qualifying':
    default:
      return cleanAmount;
  }
}

export function computeTaxFromInput(rawInput: TaxProfileInput): TaxComparisonResult {
  const input = normalizeTaxInput(rawInput);
  const inc = input.income;
  const ded = input.deductions;
  const cg = inc.capitalGains!;

  const basicPlusDa = clampNonNegative(inc.basicSalary) + clampNonNegative(inc.dearnessAllowance);
  const salaryGross = inc.isSalaried
    ? basicPlusDa +
      clampNonNegative(inc.hraReceived) +
      clampNonNegative(inc.specialAllowanceAndBonus) +
      clampNonNegative(inc.otherTaxableSalary)
    : 0;

  const familyPensionGross = clampNonNegative(inc.familyPensionReceived ?? 0);
  const familyPensionDedNew = Math.min(
    Math.round(familyPensionGross / 3),
    STATUTORY_CAPS.familyPensionNew
  );
  const familyPensionDedOld = Math.min(
    Math.round(familyPensionGross / 3),
    STATUTORY_CAPS.familyPensionOld
  );

  const stcgOtherSlab = clampNonNegative(cg.stcgOther);
  const specialRateCGGross =
    clampNonNegative(cg.stcg111A) +
    clampNonNegative(cg.ltcg112A) +
    clampNonNegative(cg.ltcg112);
  const capitalGainsGross = specialRateCGGross + stcgOtherSlab;

  const otherSourcesIncome =
    clampNonNegative(inc.savingsInterest) +
    clampNonNegative(inc.fdAndOtherInterest) +
    familyPensionGross +
    clampNonNegative(inc.otherIncome) +
    stcgOtherSlab;

  // Let-out House Property NAV = Rent - Municipal Tax - 30% Std Deduction
  // Fixed: also allow municipal tax / home loan interest loss when property is vacant (grossRent === 0)
  const grossRent = clampNonNegative(inc.rentalIncome);
  const municipalTax = clampNonNegative(inc.municipalTaxesPaid);
  const letOutInterest = clampNonNegative(inc.letOutHomeLoanInterest);
  const hasLetOutProperty = grossRent > 0 || municipalTax > 0 || letOutInterest > 0;
  const netAnnualValue = grossRent > 0 ? Math.max(0, grossRent - Math.min(grossRent, municipalTax)) : 0;
  const letOutStdDed = netAnnualValue * 0.3;
  const rawLetOutNet = hasLetOutProperty ? netAnnualValue - letOutStdDed - letOutInterest : 0;

  // New Regime: house property loss cannot be set off against other income heads
  const housePropertyNew = Math.max(0, rawLetOutNet);

  // Old Regime: self-occupied interest up to ₹2L + let-out net; overall loss set-off capped at ₹2L
  const selfOccupiedClaimed = clampNonNegative(ded.selfOccupiedHomeLoanInterest);
  const selfOccupiedLossOld = Math.min(STATUTORY_CAPS.sec24bSelfOccupied, selfOccupiedClaimed);
  const combinedHousePropertyOld = rawLetOutNet - selfOccupiedLossOld;
  const housePropertyOld =
    combinedHousePropertyOld < 0
      ? Math.max(-STATUTORY_CAPS.housePropertyLossSetOff, combinedHousePropertyOld)
      : combinedHousePropertyOld;

  const grossTotalIncomeNew =
    salaryGross + otherSourcesIncome + housePropertyNew + specialRateCGGross;
  const grossTotalIncomeOldBeforeHPLoss =
    salaryGross +
    otherSourcesIncome +
    Math.max(0, combinedHousePropertyOld) +
    specialRateCGGross;

  const hraDetail = calculateHraExemption(input);

  // Section 80C total
  const sec80CTotalRaw =
    clampNonNegative(ded.sec80CEpf) +
    clampNonNegative(ded.sec80CPpf) +
    clampNonNegative(ded.sec80CElss) +
    clampNonNegative(ded.sec80CLicAndTerm) +
    clampNonNegative(ded.sec80CHomeLoanPrincipal) +
    clampNonNegative(ded.sec80COther);
  const sec80CAllowed = Math.min(STATUTORY_CAPS.sec80C, sec80CTotalRaw);

  // Section 80CCD(1B)
  const sec80CCD1BAllowed = Math.min(STATUTORY_CAPS.sec80CCD1B, clampNonNegative(ded.sec80CCD1B));

  // Section 80CCD(2) Employer NPS
  const sec80CCD2CapNew = inc.isSalaried ? Math.round(basicPlusDa * 0.14) : 0;
  const sec80CCD2CapOld = inc.isSalaried
    ? Math.round(basicPlusDa * (input.employerType === 'government' ? 0.14 : 0.1))
    : 0;
  const sec80CCD2AllowedNew = Math.min(sec80CCD2CapNew, clampNonNegative(ded.sec80CCD2));
  const sec80CCD2AllowedOld = Math.min(sec80CCD2CapOld, clampNonNegative(ded.sec80CCD2));

  // Section 80D Health Insurance (with ₹5,000 preventive health check-up sub-limit)
  const selfCap =
    input.ageGroup === 'below60'
      ? STATUTORY_CAPS.sec80DSelfBelow60
      : STATUTORY_CAPS.sec80DSelfSenior;
  const parentsCap = ded.parentsAreSenior
    ? STATUTORY_CAPS.sec80DParentsSenior
    : STATUTORY_CAPS.sec80DParentsBelow60;
  const preventiveAllowed = Math.min(
    STATUTORY_CAPS.sec80DPreventiveTotal,
    clampNonNegative(ded.sec80DPreventiveCheckup ?? 0)
  );
  const sec80DSelfRawWithPrev = clampNonNegative(ded.sec80DSelfAndFamily) + preventiveAllowed;
  const sec80DSelfAllowed = Math.min(selfCap, sec80DSelfRawWithPrev);
  const unusedPreventiveForParents = Math.max(
    0,
    preventiveAllowed - Math.max(0, selfCap - clampNonNegative(ded.sec80DSelfAndFamily))
  );
  const sec80DParentsAllowed = Math.min(
    parentsCap,
    clampNonNegative(ded.sec80DParents) + unusedPreventiveForParents
  );
  const sec80DAllowed = sec80DSelfAllowed + sec80DParentsAllowed;

  // Section 80TTA / 80TTB
  const interestDedCap =
    input.ageGroup === 'below60' ? STATUTORY_CAPS.sec80TTA : STATUTORY_CAPS.sec80TTB;
  const eligibleInterestIncome =
    input.ageGroup === 'below60'
      ? clampNonNegative(inc.savingsInterest)
      : clampNonNegative(inc.savingsInterest) + clampNonNegative(inc.fdAndOtherInterest);
  const sec80TTAllowed = Math.min(interestDedCap, eligibleInterestIncome);

  // Other Old Regime deductions
  const ltaAllowed = inc.isSalaried ? Math.min(clampNonNegative(ded.ltaClaimed), salaryGross) : 0;
  const profTaxAllowed = inc.isSalaried
    ? Math.min(STATUTORY_CAPS.professionalTax, clampNonNegative(ded.professionalTax))
    : 0;
  const sec80EAllowed = clampNonNegative(ded.sec80EEducationLoan);

  const tdsAlreadyPaid = clampNonNegative(ded.tdsAlreadyPaid ?? 0);

  // --- NEW TAX REGIME COMPUTATION ---
  const stdDedNew = inc.isSalaried ? Math.min(STATUTORY_CAPS.stdDeductionNew, salaryGross) : 0;
  const newDeductionBreakdown: DeductionLineItem[] = [
    {
      section: 'Sec 16(ia)',
      label: 'Standard Deduction',
      claimed: inc.isSalaried ? STATUTORY_CAPS.stdDeductionNew : 0,
      allowed: stdDedNew,
      cap: STATUTORY_CAPS.stdDeductionNew,
      note: 'Enhanced to ₹75,000 for salaried & pensioners',
    },
    {
      section: 'Sec 80CCD(2)',
      label: 'Employer NPS Contribution',
      claimed: clampNonNegative(ded.sec80CCD2),
      allowed: sec80CCD2AllowedNew,
      cap: sec80CCD2CapNew,
      note: 'Up to 14% of Basic + DA allowed under New Regime',
    },
    ...(familyPensionGross > 0
      ? [
          {
            section: 'Sec 57(iia)',
            label: 'Family Pension Deduction',
            claimed: familyPensionGross,
            allowed: familyPensionDedNew,
            cap: STATUTORY_CAPS.familyPensionNew,
            note: '1/3rd of family pension or ₹25,000, whichever is lower',
          },
        ]
      : []),
  ];

  const totalDedNew = stdDedNew + sec80CCD2AllowedNew + familyPensionDedNew;
  const normalIncomeNewBeforeDed = Math.max(0, grossTotalIncomeNew - specialRateCGGross);
  const normalTaxableNewRaw = Math.max(0, normalIncomeNewBeforeDed - totalDedNew);
  const normalTaxableNew = roundToNearestTen(normalTaxableNewRaw);

  const newCgBreakdown = computeCapitalGainsTax(input, normalTaxableNew, 'new');
  const taxableNewRaw = normalTaxableNewRaw + newCgBreakdown.totalSpecialRateIncome;
  const taxableNew = roundToNearestTen(normalTaxableNew + newCgBreakdown.totalSpecialRateIncome);

  const newSlabRes = computeSlabs(normalTaxableNew, getNewRegimeSlabs());

  // Sec 87A rebate & marginal relief apply strictly to normal slab tax (special-rate CG excluded)
  let rebate87ANew = 0;
  let marginalRelief87ANew = 0;
  if (input.residency === 'resident') {
    if (normalTaxableNew <= STATUTORY_CAPS.rebate87ANewIncomeLimit) {
      rebate87ANew = Math.min(newSlabRes.totalTax, STATUTORY_CAPS.rebate87ANewMax);
    } else {
      const excessIncome = normalTaxableNew - STATUTORY_CAPS.rebate87ANewIncomeLimit;
      if (newSlabRes.totalTax > excessIncome) {
        marginalRelief87ANew = newSlabRes.totalTax - excessIncome;
      }
    }
  }
  const normalTaxAfterRebateNew = Math.max(
    0,
    newSlabRes.totalTax - rebate87ANew - marginalRelief87ANew
  );
  const taxAfterRebateNew = normalTaxAfterRebateNew + newCgBreakdown.totalSpecialRateTax;
  const surchargeNew = computeSurchargeWithMarginalRelief(
    taxableNew,
    normalTaxAfterRebateNew,
    newCgBreakdown.totalSpecialRateTax,
    'new',
    input.ageGroup
  );
  const totalTaxBeforeCessNew = taxAfterRebateNew + surchargeNew.surcharge;
  const cessNew = totalTaxBeforeCessNew * STATUTORY_CAPS.cessRate;
  const totalTaxNewRaw = totalTaxBeforeCessNew + cessNew;
  const totalTaxNew = roundToNearestTen(totalTaxNewRaw);

  const newRegime: RegimeComputation = {
    regime: 'new',
    grossTotalIncome: grossTotalIncomeNew,
    salaryIncome: salaryGross,
    housePropertyNet: housePropertyNew,
    otherSourcesIncome,
    familyPensionDeduction: familyPensionDedNew,
    capitalGainsGross,
    capitalGainsBreakdown: newCgBreakdown,
    standardDeduction: stdDedNew,
    hraExemption: 0,
    otherExemptions: 0,
    sec80GGAllowed: 0,
    sec80GAllowed: 0,
    totalDeductionsAndExemptions: totalDedNew,
    deductionBreakdown: newDeductionBreakdown,
    taxableIncomeRaw: taxableNewRaw,
    taxableIncome: taxableNew,
    normalTaxableIncome: normalTaxableNew,
    slabBreakdown: newSlabRes.rows,
    baseTax: newSlabRes.totalTax,
    specialRateTax: newCgBreakdown.totalSpecialRateTax,
    rebate87A: rebate87ANew,
    marginalRelief87A: marginalRelief87ANew,
    taxAfterRebate: taxAfterRebateNew,
    surcharge: surchargeNew.surcharge,
    surchargeRate: surchargeNew.rate,
    surchargeMarginalRelief: surchargeNew.relief,
    cess: cessNew,
    totalTaxBeforeCess: totalTaxBeforeCessNew,
    totalTaxRaw: totalTaxNewRaw,
    totalTax: totalTaxNew,
    tdsAlreadyPaid,
    netBalancePayable: totalTaxNew - tdsAlreadyPaid,
    effectiveTaxRate: grossTotalIncomeNew > 0 ? (totalTaxNew / grossTotalIncomeNew) * 100 : 0,
    marginalSlabRate: newSlabRes.marginalRate,
    monthlyTdsEstimate: Math.round(totalTaxNew / 12),
    netTakeHomeAnnual: Math.max(0, grossTotalIncomeNew - totalTaxNew),
  };

  // --- OLD TAX REGIME COMPUTATION ---
  const stdDedOld = inc.isSalaried ? Math.min(STATUTORY_CAPS.stdDeductionOld, salaryGross) : 0;
  const hpLossDeduction = housePropertyOld < 0 ? Math.abs(housePropertyOld) : 0;

  // Adjusted GTI for Sec 80GG & 80G qualifying-limit calculation (excludes special-rate CG)
  const normalIncomeOldBase =
    Math.max(0, grossTotalIncomeOldBeforeHPLoss - specialRateCGGross) -
    stdDedOld -
    hraDetail.exemptAmount -
    profTaxAllowed -
    ltaAllowed -
    familyPensionDedOld -
    hpLossDeduction;
  const baseChapterVIA =
    sec80CAllowed +
    sec80CCD1BAllowed +
    sec80CCD2AllowedOld +
    sec80DAllowed +
    sec80TTAllowed +
    sec80EAllowed;
  const adjustedGtiFor80G = Math.max(0, normalIncomeOldBase - baseChapterVIA);

  const sec80GCategory: Sec80GCategory = ded.sec80GCategory ?? 'qualifying';
  const sec80GAllowed = computeSec80GDeduction(ded.sec80GDonations, sec80GCategory, adjustedGtiFor80G);

  // Sec 80GG: allowed ONLY if HRA received is 0 and user marks eligible
  const canClaim80GG =
    Boolean(ded.sec80GGEligible) &&
    hraDetail.actualHra === 0 &&
    clampNonNegative(ded.rentPaidAnnual) > 0;
  const adjustedGtiFor80GG = Math.max(0, adjustedGtiFor80G - sec80GAllowed);
  const ggMonths = Math.min(12, Math.max(1, Math.round(ded.sec80GGMonths ?? 12)));
  const sec80GGAllowed = canClaim80GG
    ? Math.max(
        0,
        Math.round(
          Math.min(
            STATUTORY_CAPS.sec80GGMonthly * ggMonths,
            adjustedGtiFor80GG * 0.25,
            clampNonNegative(ded.rentPaidAnnual) - adjustedGtiFor80GG * 0.1
          )
        )
      )
    : 0;

  // Split House Property breakdown lines accurately for transparency
  const letOutLossOrOffset =
    hasLetOutProperty && rawLetOutNet < 0 ? Math.abs(rawLetOutNet) : 0;
  const selfOccupiedDisplayed = Math.min(selfOccupiedLossOld, hpLossDeduction);

  const oldDeductionBreakdown: DeductionLineItem[] = [
    {
      section: 'Sec 16(ia)',
      label: 'Standard Deduction',
      claimed: inc.isSalaried ? STATUTORY_CAPS.stdDeductionOld : 0,
      allowed: stdDedOld,
      cap: STATUTORY_CAPS.stdDeductionOld,
    },
    ...(familyPensionGross > 0
      ? [
          {
            section: 'Sec 57(iia)',
            label: 'Family Pension Deduction',
            claimed: familyPensionGross,
            allowed: familyPensionDedOld,
            cap: STATUTORY_CAPS.familyPensionOld,
          },
        ]
      : []),
    {
      section: 'Sec 10(13A)',
      label: 'HRA Exemption',
      claimed: clampNonNegative(ded.rentPaidAnnual),
      allowed: hraDetail.exemptAmount,
      cap: Math.min(hraDetail.actualHra, hraDetail.percentOfBasic),
      note: `${hraDetail.cityPercent}% of Basic+DA rule (${ded.cityType === 'metro' ? 'Metro' : 'Non-Metro'})`,
    },
    {
      section: 'Sec 16(iii)',
      label: 'Professional Tax',
      claimed: clampNonNegative(ded.professionalTax),
      allowed: profTaxAllowed,
      cap: STATUTORY_CAPS.professionalTax,
    },
    {
      section: 'Sec 10(5)',
      label: 'Leave Travel Allowance (LTA)',
      claimed: clampNonNegative(ded.ltaClaimed),
      allowed: ltaAllowed,
      cap: null,
    },
    {
      section: 'Sec 24(b)',
      label: 'Self-Occupied Home Loan Interest',
      claimed: selfOccupiedClaimed,
      allowed: selfOccupiedDisplayed,
      cap: STATUTORY_CAPS.sec24bSelfOccupied,
    },
    ...(hasLetOutProperty
      ? [
          {
            section: 'Sec 24(b) / HP',
            label:
              rawLetOutNet < 0
                ? 'Let-Out Property Loss Set-Off'
                : 'Let-Out Property (Net Income Adj.)',
            claimed: letOutLossOrOffset,
            allowed: Math.max(0, hpLossDeduction - selfOccupiedDisplayed),
            cap: STATUTORY_CAPS.housePropertyLossSetOff,
            note: `Combined House Property loss set-off capped at ₹2,00,000 (Net: ₹${Math.round(rawLetOutNet).toLocaleString('en-IN')})`,
          },
        ]
      : []),
    {
      section: 'Sec 80C',
      label: 'EPF, PPF, ELSS, LIC & Others',
      claimed: sec80CTotalRaw,
      allowed: sec80CAllowed,
      cap: STATUTORY_CAPS.sec80C,
    },
    {
      section: 'Sec 80CCD(1B)',
      label: 'Additional NPS (Self)',
      claimed: clampNonNegative(ded.sec80CCD1B),
      allowed: sec80CCD1BAllowed,
      cap: STATUTORY_CAPS.sec80CCD1B,
    },
    {
      section: 'Sec 80CCD(2)',
      label: 'Employer NPS Contribution',
      claimed: clampNonNegative(ded.sec80CCD2),
      allowed: sec80CCD2AllowedOld,
      cap: sec80CCD2CapOld,
      note: input.employerType === 'government' ? '14% of Basic+DA (Govt)' : '10% of Basic+DA (Private)',
    },
    {
      section: 'Sec 80D',
      label: 'Health Insurance & Preventive Check-up',
      claimed:
        clampNonNegative(ded.sec80DSelfAndFamily) +
        clampNonNegative(ded.sec80DParents) +
        clampNonNegative(ded.sec80DPreventiveCheckup ?? 0),
      allowed: sec80DAllowed,
      cap: selfCap + parentsCap,
    },
    {
      section: input.ageGroup === 'below60' ? 'Sec 80TTA' : 'Sec 80TTB',
      label:
        input.ageGroup === 'below60'
          ? 'Savings Interest Deduction'
          : 'Senior Interest Deduction',
      claimed: eligibleInterestIncome,
      allowed: sec80TTAllowed,
      cap: interestDedCap,
    },
    ...(sec80GGAllowed > 0 || ded.sec80GGEligible
      ? [
          {
            section: 'Sec 80GG',
            label: 'Rent Deduction (No HRA)',
            claimed: clampNonNegative(ded.rentPaidAnnual),
            allowed: sec80GGAllowed,
            cap: STATUTORY_CAPS.sec80GGMonthly * ggMonths,
          },
        ]
      : []),
    {
      section: 'Sec 80E',
      label: 'Education Loan Interest',
      claimed: sec80EAllowed,
      allowed: sec80EAllowed,
      cap: null,
    },
    {
      section: 'Sec 80G',
      label: 'Eligible Charitable Donations',
      claimed: clampNonNegative(ded.sec80GDonations),
      allowed: sec80GAllowed,
      cap: null,
    },
  ];

  const totalChapterVIAAndExemptions =
    stdDedOld +
    familyPensionDedOld +
    hraDetail.exemptAmount +
    profTaxAllowed +
    ltaAllowed +
    hpLossDeduction +
    sec80CAllowed +
    sec80CCD1BAllowed +
    sec80CCD2AllowedOld +
    sec80DAllowed +
    sec80TTAllowed +
    sec80GGAllowed +
    sec80EAllowed +
    sec80GAllowed;

  const grossTotalIncomeOld = grossTotalIncomeOldBeforeHPLoss;
  const normalIncomeOldBeforeDed = Math.max(0, grossTotalIncomeOld - specialRateCGGross);
  const normalTaxableOldRaw = Math.max(0, normalIncomeOldBeforeDed - totalChapterVIAAndExemptions);
  const normalTaxableOld = roundToNearestTen(normalTaxableOldRaw);

  const oldCgBreakdown = computeCapitalGainsTax(input, normalTaxableOld, 'old');
  const taxableOldRaw = normalTaxableOldRaw + oldCgBreakdown.totalSpecialRateIncome;
  const taxableOld = roundToNearestTen(normalTaxableOld + oldCgBreakdown.totalSpecialRateIncome);

  const oldSlabRes = computeSlabs(normalTaxableOld, getOldRegimeSlabs(input.ageGroup));

  // Sec 87A rebate applies strictly to normal slab tax
  let rebate87AOld = 0;
  if (input.residency === 'resident' && normalTaxableOld <= STATUTORY_CAPS.rebate87AOldIncomeLimit) {
    rebate87AOld = Math.min(oldSlabRes.totalTax, STATUTORY_CAPS.rebate87AOldMax);
  }
  const normalTaxAfterRebateOld = Math.max(0, oldSlabRes.totalTax - rebate87AOld);
  const taxAfterRebateOld = normalTaxAfterRebateOld + oldCgBreakdown.totalSpecialRateTax;
  const surchargeOld = computeSurchargeWithMarginalRelief(
    taxableOld,
    normalTaxAfterRebateOld,
    oldCgBreakdown.totalSpecialRateTax,
    'old',
    input.ageGroup
  );
  const totalTaxBeforeCessOld = taxAfterRebateOld + surchargeOld.surcharge;
  const cessOld = totalTaxBeforeCessOld * STATUTORY_CAPS.cessRate;
  const totalTaxOldRaw = totalTaxBeforeCessOld + cessOld;
  const totalTaxOld = roundToNearestTen(totalTaxOldRaw);

  const oldRegime: RegimeComputation = {
    regime: 'old',
    grossTotalIncome: grossTotalIncomeOld,
    salaryIncome: salaryGross,
    housePropertyNet: housePropertyOld,
    otherSourcesIncome,
    familyPensionDeduction: familyPensionDedOld,
    capitalGainsGross,
    capitalGainsBreakdown: oldCgBreakdown,
    standardDeduction: stdDedOld,
    hraExemption: hraDetail.exemptAmount,
    otherExemptions: ltaAllowed + profTaxAllowed,
    sec80GGAllowed,
    sec80GAllowed,
    totalDeductionsAndExemptions: totalChapterVIAAndExemptions,
    deductionBreakdown: oldDeductionBreakdown,
    taxableIncomeRaw: taxableOldRaw,
    taxableIncome: taxableOld,
    normalTaxableIncome: normalTaxableOld,
    slabBreakdown: oldSlabRes.rows,
    baseTax: oldSlabRes.totalTax,
    specialRateTax: oldCgBreakdown.totalSpecialRateTax,
    rebate87A: rebate87AOld,
    marginalRelief87A: 0,
    taxAfterRebate: taxAfterRebateOld,
    surcharge: surchargeOld.surcharge,
    surchargeRate: surchargeOld.rate,
    surchargeMarginalRelief: surchargeOld.relief,
    cess: cessOld,
    totalTaxBeforeCess: totalTaxBeforeCessOld,
    totalTaxRaw: totalTaxOldRaw,
    totalTax: totalTaxOld,
    tdsAlreadyPaid,
    netBalancePayable: totalTaxOld - tdsAlreadyPaid,
    effectiveTaxRate: grossTotalIncomeOld > 0 ? (totalTaxOld / grossTotalIncomeOld) * 100 : 0,
    marginalSlabRate: oldSlabRes.marginalRate,
    monthlyTdsEstimate: Math.round(totalTaxOld / 12),
    netTakeHomeAnnual: Math.max(0, grossTotalIncomeOld - totalTaxOld),
  };

  // Determine winner
  const isTie = totalTaxNew === totalTaxOld;
  const recommendedRegime = totalTaxNew <= totalTaxOld ? 'new' : 'old';
  const savingsAmount = Math.abs(totalTaxOld - totalTaxNew);

  // Breakeven extra deductions needed for Old Regime to match New Regime (or reach ₹0 Old tax)
  let breakevenMode: BreakevenMode = 'already_winning';
  let breakevenExtraDeductionsForOld: number | null = 0;
  let totalDeductionsNeededForOldToBeatNew: number | null = totalChapterVIAAndExemptions;

  const evalOldTotalAtExtraDeduction = (extra: number): number => {
    const candidateNormal = roundToNearestTen(Math.max(0, normalTaxableOldRaw - extra));
    const candCg = computeCapitalGainsTax(input, candidateNormal, 'old');
    const candBase = computeSlabs(candidateNormal, getOldRegimeSlabs(input.ageGroup)).totalTax;
    const candReb =
      input.residency === 'resident' && candidateNormal <= STATUTORY_CAPS.rebate87AOldIncomeLimit
        ? Math.min(candBase, STATUTORY_CAPS.rebate87AOldMax)
        : 0;
    const candNormalAfter = Math.max(0, candBase - candReb);
    const candSur = computeSurchargeWithMarginalRelief(
      candidateNormal + candCg.totalSpecialRateIncome,
      candNormalAfter,
      candCg.totalSpecialRateTax,
      'old',
      input.ageGroup
    ).surcharge;
    return roundToNearestTen(
      (candNormalAfter + candCg.totalSpecialRateTax + candSur) * (1 + STATUTORY_CAPS.cessRate)
    );
  };

  if (totalTaxOld <= totalTaxNew) {
    breakevenMode = 'already_winning';
    breakevenExtraDeductionsForOld = 0;
    totalDeductionsNeededForOldToBeatNew = totalChapterVIAAndExemptions;
  } else if (totalTaxNew === 0 && input.residency === 'resident') {
    // New tax is ₹0 via 87A -> compute deduction needed to reach ₹5L normal taxable income (Old ₹0)
    breakevenMode = 'zero_old';
    const extraToReach5L = Math.max(0, normalTaxableOldRaw - STATUTORY_CAPS.rebate87AOldIncomeLimit);
    breakevenExtraDeductionsForOld = Math.ceil(extraToReach5L / 100) * 100;
    totalDeductionsNeededForOldToBeatNew = totalChapterVIAAndExemptions + breakevenExtraDeductionsForOld;
  } else {
    breakevenMode = 'match_new';
    let low = 0;
    let high = normalTaxableOldRaw;
    if (evalOldTotalAtExtraDeduction(high) > totalTaxNew) {
      breakevenExtraDeductionsForOld = null;
      totalDeductionsNeededForOldToBeatNew = null;
    } else {
      for (let i = 0; i < 42; i++) {
        const mid = (low + high) / 2;
        if (evalOldTotalAtExtraDeduction(mid) > totalTaxNew) {
          low = mid;
        } else {
          high = mid;
        }
      }
      breakevenExtraDeductionsForOld = Math.ceil(high / 100) * 100;
      totalDeductionsNeededForOldToBeatNew = totalChapterVIAAndExemptions + breakevenExtraDeductionsForOld;
    }
  }

  return {
    financialYear: FY_LABEL,
    assessmentYear: AY_LABEL,
    oldRegime,
    newRegime,
    recommendedRegime,
    savingsAmount,
    isTie,
    hraExemptionDetail: hraDetail,
    sec80CTotalRaw,
    sec80CAllowed,
    sec80DCaps: { selfCap, parentsCap },
    sec80CCD2CapNew,
    sec80CCD2CapOld,
    sec80GGAllowed,
    sec80GAllowed,
    breakevenMode,
    breakevenExtraDeductionsForOld,
    totalDeductionsNeededForOldToBeatNew,
    opportunities: buildExactOpportunities(input, {
      oldTax: totalTaxOld,
      newTax: totalTaxNew,
      sec80CAllowed,
      sec80CCD1BAllowed,
      sec80CCD2AllowedNew,
      sec80CCD2CapNew,
      sec80CCD2CapOld,
      sec80DSelfAllowed,
      sec80DParentsAllowed,
      selfCap,
      parentsCap,
      selfOccupiedLossOld,
    }),
  };
}

function computeLiteTaxes(rawInput: TaxProfileInput): { oldTax: number; newTax: number } {
  const res = computeCoreTaxesWithoutOpportunities(rawInput);
  return { oldTax: res.oldTax, newTax: res.newTax };
}

function computeCoreTaxesWithoutOpportunities(rawInput: TaxProfileInput): {
  oldTax: number;
  newTax: number;
} {
  const input = normalizeTaxInput(rawInput);
  const inc = input.income;
  const ded = input.deductions;
  const cg = inc.capitalGains!;

  const basicPlusDa = clampNonNegative(inc.basicSalary) + clampNonNegative(inc.dearnessAllowance);
  const salaryGross = inc.isSalaried
    ? basicPlusDa +
      clampNonNegative(inc.hraReceived) +
      clampNonNegative(inc.specialAllowanceAndBonus) +
      clampNonNegative(inc.otherTaxableSalary)
    : 0;
  const familyPensionGross = clampNonNegative(inc.familyPensionReceived ?? 0);
  const famDedNew = Math.min(Math.round(familyPensionGross / 3), STATUTORY_CAPS.familyPensionNew);
  const famDedOld = Math.min(Math.round(familyPensionGross / 3), STATUTORY_CAPS.familyPensionOld);

  const stcgOtherSlab = clampNonNegative(cg.stcgOther);
  const specialRateCGGross =
    clampNonNegative(cg.stcg111A) + clampNonNegative(cg.ltcg112A) + clampNonNegative(cg.ltcg112);
  const otherSourcesIncome =
    clampNonNegative(inc.savingsInterest) +
    clampNonNegative(inc.fdAndOtherInterest) +
    familyPensionGross +
    clampNonNegative(inc.otherIncome) +
    stcgOtherSlab;

  const grossRent = clampNonNegative(inc.rentalIncome);
  const municipalTax = clampNonNegative(inc.municipalTaxesPaid);
  const letOutInterest = clampNonNegative(inc.letOutHomeLoanInterest);
  const hasLetOutProperty = grossRent > 0 || municipalTax > 0 || letOutInterest > 0;
  const nav = grossRent > 0 ? Math.max(0, grossRent - Math.min(grossRent, municipalTax)) : 0;
  const rawLetOutNet = hasLetOutProperty ? nav - nav * 0.3 - letOutInterest : 0;

  const hpNew = Math.max(0, rawLetOutNet);
  const selfOccOld = Math.min(STATUTORY_CAPS.sec24bSelfOccupied, clampNonNegative(ded.selfOccupiedHomeLoanInterest));
  const combinedHpOld = rawLetOutNet - selfOccOld;
  const hpOld = combinedHpOld < 0 ? Math.max(-STATUTORY_CAPS.housePropertyLossSetOff, combinedHpOld) : combinedHpOld;
  const hpLossDed = hpOld < 0 ? Math.abs(hpOld) : 0;

  const sec80CAllowed = Math.min(
    STATUTORY_CAPS.sec80C,
    clampNonNegative(ded.sec80CEpf) +
      clampNonNegative(ded.sec80CPpf) +
      clampNonNegative(ded.sec80CElss) +
      clampNonNegative(ded.sec80CLicAndTerm) +
      clampNonNegative(ded.sec80CHomeLoanPrincipal) +
      clampNonNegative(ded.sec80COther)
  );
  const sec80CCD1BAllowed = Math.min(STATUTORY_CAPS.sec80CCD1B, clampNonNegative(ded.sec80CCD1B));
  const sec80CCD2CapNew = inc.isSalaried ? Math.round(basicPlusDa * 0.14) : 0;
  const sec80CCD2CapOld = inc.isSalaried
    ? Math.round(basicPlusDa * (input.employerType === 'government' ? 0.14 : 0.1))
    : 0;
  const sec80CCD2New = Math.min(sec80CCD2CapNew, clampNonNegative(ded.sec80CCD2));
  const sec80CCD2Old = Math.min(sec80CCD2CapOld, clampNonNegative(ded.sec80CCD2));

  const selfCap = input.ageGroup === 'below60' ? STATUTORY_CAPS.sec80DSelfBelow60 : STATUTORY_CAPS.sec80DSelfSenior;
  const parentsCap = ded.parentsAreSenior ? STATUTORY_CAPS.sec80DParentsSenior : STATUTORY_CAPS.sec80DParentsBelow60;
  const prevAllowed = Math.min(STATUTORY_CAPS.sec80DPreventiveTotal, clampNonNegative(ded.sec80DPreventiveCheckup ?? 0));
  const selfD = Math.min(selfCap, clampNonNegative(ded.sec80DSelfAndFamily) + prevAllowed);
  const unusedPrev = Math.max(0, prevAllowed - Math.max(0, selfCap - clampNonNegative(ded.sec80DSelfAndFamily)));
  const parentsD = Math.min(parentsCap, clampNonNegative(ded.sec80DParents) + unusedPrev);

  const intCap = input.ageGroup === 'below60' ? STATUTORY_CAPS.sec80TTA : STATUTORY_CAPS.sec80TTB;
  const eligInt =
    input.ageGroup === 'below60'
      ? clampNonNegative(inc.savingsInterest)
      : clampNonNegative(inc.savingsInterest) + clampNonNegative(inc.fdAndOtherInterest);
  const sec80TT = Math.min(intCap, eligInt);

  // New Regime
  const stdNew = inc.isSalaried ? Math.min(STATUTORY_CAPS.stdDeductionNew, salaryGross) : 0;
  const normNew = roundToNearestTen(Math.max(0, salaryGross + otherSourcesIncome + hpNew - stdNew - sec80CCD2New - famDedNew));
  const cgNew = computeCapitalGainsTax(input, normNew, 'new');
  const baseNew = computeSlabs(normNew, getNewRegimeSlabs()).totalTax;
  let rebNew = 0;
  let relNew = 0;
  if (input.residency === 'resident') {
    if (normNew <= STATUTORY_CAPS.rebate87ANewIncomeLimit) {
      rebNew = Math.min(baseNew, STATUTORY_CAPS.rebate87ANewMax);
    } else if (baseNew > normNew - STATUTORY_CAPS.rebate87ANewIncomeLimit) {
      relNew = baseNew - (normNew - STATUTORY_CAPS.rebate87ANewIncomeLimit);
    }
  }
  const nAfterNew = Math.max(0, baseNew - rebNew - relNew);
  const surNew = computeSurchargeWithMarginalRelief(normNew + cgNew.totalSpecialRateIncome, nAfterNew, cgNew.totalSpecialRateTax, 'new', input.ageGroup).surcharge;
  const newTax = roundToNearestTen((nAfterNew + cgNew.totalSpecialRateTax + surNew) * (1 + STATUTORY_CAPS.cessRate));

  // Old Regime
  const hra = calculateHraExemption(input);
  const stdOld = inc.isSalaried ? Math.min(STATUTORY_CAPS.stdDeductionOld, salaryGross) : 0;
  const lta = inc.isSalaried ? Math.min(clampNonNegative(ded.ltaClaimed), salaryGross) : 0;
  const pt = inc.isSalaried ? Math.min(STATUTORY_CAPS.professionalTax, clampNonNegative(ded.professionalTax)) : 0;
  const sec80E = clampNonNegative(ded.sec80EEducationLoan);

  const gtiOldNormal = salaryGross + otherSourcesIncome + Math.max(0, combinedHpOld);
  const adj80G = Math.max(
    0,
    gtiOldNormal - stdOld - hra.exemptAmount - pt - lta - famDedOld - hpLossDed -
      (sec80CAllowed + sec80CCD1BAllowed + sec80CCD2Old + selfD + parentsD + sec80TT + sec80E)
  );
  const sec80G = computeSec80GDeduction(ded.sec80GDonations, ded.sec80GCategory ?? 'qualifying', adj80G);
  const canClaim80GG = Boolean(ded.sec80GGEligible) && hra.actualHra === 0 && clampNonNegative(ded.rentPaidAnnual) > 0;
  const ggMonths = Math.min(12, Math.max(1, Math.round(ded.sec80GGMonths ?? 12)));
  const adj80GG = Math.max(0, adj80G - sec80G);
  const sec80GG = canClaim80GG
    ? Math.max(0, Math.round(Math.min(STATUTORY_CAPS.sec80GGMonthly * ggMonths, adj80GG * 0.25, clampNonNegative(ded.rentPaidAnnual) - adj80GG * 0.1)))
    : 0;

  const totDedOld = stdOld + famDedOld + hra.exemptAmount + pt + lta + hpLossDed + sec80CAllowed + sec80CCD1BAllowed + sec80CCD2Old + selfD + parentsD + sec80TT + sec80E + sec80G + sec80GG;
  const normOld = roundToNearestTen(Math.max(0, gtiOldNormal - totDedOld));
  const cgOld = computeCapitalGainsTax(input, normOld, 'old');
  const baseOld = computeSlabs(normOld, getOldRegimeSlabs(input.ageGroup)).totalTax;
  const rebOld = input.residency === 'resident' && normOld <= STATUTORY_CAPS.rebate87AOldIncomeLimit ? Math.min(baseOld, STATUTORY_CAPS.rebate87AOldMax) : 0;
  const nAfterOld = Math.max(0, baseOld - rebOld);
  const surOld = computeSurchargeWithMarginalRelief(normOld + cgOld.totalSpecialRateIncome, nAfterOld, cgOld.totalSpecialRateTax, 'old', input.ageGroup).surcharge;
  const oldTax = roundToNearestTen((nAfterOld + cgOld.totalSpecialRateTax + surOld) * (1 + STATUTORY_CAPS.cessRate));

  return { oldTax, newTax };
}

function buildExactOpportunities(
  input: TaxProfileInput,
  ctx: {
    oldTax: number;
    newTax: number;
    sec80CAllowed: number;
    sec80CCD1BAllowed: number;
    sec80CCD2AllowedNew: number;
    sec80CCD2CapNew: number;
    sec80CCD2CapOld: number;
    sec80DSelfAllowed: number;
    sec80DParentsAllowed: number;
    selfCap: number;
    parentsCap: number;
    selfOccupiedLossOld: number;
  }
): OptimizationOpportunity[] {
  const opportunities: OptimizationOpportunity[] = [];
  const exactDelta = (mutator: (copy: TaxProfileInput) => void) => {
    const copy = structuredClone(input);
    mutator(copy);
    const after = computeLiteTaxes(copy);
    return {
      oldSaved: Math.max(0, ctx.oldTax - after.oldTax),
      newSaved: Math.max(0, ctx.newTax - after.newTax),
    };
  };

  const rem80C = Math.max(0, STATUTORY_CAPS.sec80C - ctx.sec80CAllowed);
  if (rem80C > 0) {
    const delta = exactDelta((c) => {
      c.deductions.sec80COther += rem80C;
    });
    opportunities.push({
      id: 'opt-80c',
      section: 'Section 80C',
      title: 'Exhaust ₹1.5L tax-saving investments',
      regimeApplicability: 'old',
      currentClaimed: ctx.sec80CAllowed,
      maxCap: STATUTORY_CAPS.sec80C,
      remainingHeadroom: rem80C,
      potentialOldRegimeTaxSaved: delta.oldSaved,
      potentialNewRegimeTaxSaved: 0,
      actionSummary: 'Add PPF, ELSS mutual funds, EPF voluntary top-up, or 5-year tax-saver FD.',
      applyKey: 'sec80C',
    });
  }

  const rem80CCD1B = Math.max(0, STATUTORY_CAPS.sec80CCD1B - ctx.sec80CCD1BAllowed);
  if (rem80CCD1B > 0) {
    const delta = exactDelta((c) => {
      c.deductions.sec80CCD1B = STATUTORY_CAPS.sec80CCD1B;
    });
    opportunities.push({
      id: 'opt-80ccd1b',
      section: 'Section 80CCD(1B)',
      title: 'Additional NPS Tier-I contribution',
      regimeApplicability: 'old',
      currentClaimed: ctx.sec80CCD1BAllowed,
      maxCap: STATUTORY_CAPS.sec80CCD1B,
      remainingHeadroom: rem80CCD1B,
      potentialOldRegimeTaxSaved: delta.oldSaved,
      potentialNewRegimeTaxSaved: 0,
      actionSummary: 'Extra ₹50,000 deduction above Section 80C limit exclusively for Old Regime.',
      applyKey: 'sec80CCD1B',
    });
  }

  const rem80CCD2New = Math.max(0, ctx.sec80CCD2CapNew - ctx.sec80CCD2AllowedNew);
  if (input.income.isSalaried && rem80CCD2New > 0) {
    const delta = exactDelta((c) => {
      c.deductions.sec80CCD2 = ctx.sec80CCD2CapNew;
    });
    opportunities.push({
      id: 'opt-80ccd2',
      section: 'Section 80CCD(2)',
      title: 'Employer NPS restructuring (both regimes)',
      regimeApplicability: 'both',
      currentClaimed: ctx.sec80CCD2AllowedNew,
      maxCap: ctx.sec80CCD2CapNew,
      remainingHeadroom: rem80CCD2New,
      potentialOldRegimeTaxSaved: delta.oldSaved,
      potentialNewRegimeTaxSaved: delta.newSaved,
      actionSummary: `Ask HR to route up to 14% of Basic+DA (₹${ctx.sec80CCD2CapNew.toLocaleString('en-IN')}) to corporate NPS — Old Regime cap is ₹${ctx.sec80CCD2CapOld.toLocaleString('en-IN')} (${input.employerType === 'government' ? '14% Govt' : '10% Private'}).`,
      applyKey: 'sec80CCD2',
    });
  }

  const rem80DSelf = Math.max(0, ctx.selfCap - ctx.sec80DSelfAllowed);
  if (rem80DSelf > 0) {
    const delta = exactDelta((c) => {
      c.deductions.sec80DSelfAndFamily = ctx.selfCap;
    });
    opportunities.push({
      id: 'opt-80d-self',
      section: 'Section 80D (Self)',
      title: 'Family health insurance & preventive check-up',
      regimeApplicability: 'old',
      currentClaimed: ctx.sec80DSelfAllowed,
      maxCap: ctx.selfCap,
      remainingHeadroom: rem80DSelf,
      potentialOldRegimeTaxSaved: delta.oldSaved,
      potentialNewRegimeTaxSaved: 0,
      actionSummary: `Claim up to ₹${ctx.selfCap.toLocaleString('en-IN')} including ₹5,000 preventive health check-up.`,
      applyKey: 'sec80DSelf',
    });
  }

  const rem80DParents = Math.max(0, ctx.parentsCap - ctx.sec80DParentsAllowed);
  if (rem80DParents > 0) {
    const delta = exactDelta((c) => {
      c.deductions.sec80DParents = ctx.parentsCap;
    });
    opportunities.push({
      id: 'opt-80d-parents',
      section: 'Section 80D (Parents)',
      title: 'Parents health insurance cover',
      regimeApplicability: 'old',
      currentClaimed: ctx.sec80DParentsAllowed,
      maxCap: ctx.parentsCap,
      remainingHeadroom: rem80DParents,
      potentialOldRegimeTaxSaved: delta.oldSaved,
      potentialNewRegimeTaxSaved: 0,
      actionSummary: `Additional cover up to ₹${ctx.parentsCap.toLocaleString('en-IN')} (${input.deductions.parentsAreSenior ? 'senior parents' : 'parents below 60'}).`,
      applyKey: 'sec80DParents',
    });
  }

  const rem24b = Math.max(0, STATUTORY_CAPS.sec24bSelfOccupied - ctx.selfOccupiedLossOld);
  if (rem24b > 0) {
    const delta = exactDelta((c) => {
      c.deductions.selfOccupiedHomeLoanInterest = STATUTORY_CAPS.sec24bSelfOccupied;
    });
    opportunities.push({
      id: 'opt-24b',
      section: 'Section 24(b)',
      title: 'Self-occupied home loan interest limit',
      regimeApplicability: 'old',
      currentClaimed: ctx.selfOccupiedLossOld,
      maxCap: STATUTORY_CAPS.sec24bSelfOccupied,
      remainingHeadroom: rem24b,
      potentialOldRegimeTaxSaved: delta.oldSaved,
      potentialNewRegimeTaxSaved: 0,
      actionSummary: 'If servicing a housing loan, claim interest paid up to ₹2,00,000 per year.',
      applyKey: 'sec24b',
    });
  }

  opportunities.sort((a, b) => {
    const aMax = Math.max(a.potentialNewRegimeTaxSaved, a.potentialOldRegimeTaxSaved);
    const bMax = Math.max(b.potentialNewRegimeTaxSaved, b.potentialOldRegimeTaxSaved);
    return bMax - aMax;
  });

  return opportunities;
}

export function buildIncomeSensitivityCurve(rawInput: TaxProfileInput) {
  const input = normalizeTaxInput(rawInput);
  const baseResult = computeTaxFromInput(input);
  const currentSalaryGross = baseResult.newRegime.salaryIncome;
  const currentGross = baseResult.newRegime.grossTotalIncome;
  const fixedOther = Math.max(0, currentGross - currentSalaryGross);
  const maxGross = Math.max(3000000, Math.ceil((Math.max(currentGross, 1200000) * 1.25) / 500000) * 500000);
  const step = maxGross <= 3500000 ? 200000 : 400000;

  // Always include key statutory cliff markers so ReferenceLine / hover reveal them cleanly
  const targetGrosses = new Set<number>();
  for (let g = 600000; g <= maxGross; g += step) {
    targetGrosses.add(g);
  }
  targetGrosses.add(1200000);
  if (input.income.isSalaried) {
    targetGrosses.add(1275000);
  }

  const sortedTargets = Array.from(targetGrosses)
    .filter((g) => g >= fixedOther && g <= maxGross)
    .sort((a, b) => a - b);

  return sortedTargets.map((targetTotal) => {
    const desiredSalary = Math.max(0, targetTotal - fixedOther);
    const simulatedInput: TaxProfileInput = structuredClone(input);

    if (currentSalaryGross > 0) {
      const ratio = desiredSalary / currentSalaryGross;
      simulatedInput.income.basicSalary = Math.round(input.income.basicSalary * ratio);
      simulatedInput.income.dearnessAllowance = Math.round(input.income.dearnessAllowance * ratio);
      simulatedInput.income.hraReceived = Math.round(input.income.hraReceived * ratio);
      simulatedInput.income.specialAllowanceAndBonus = Math.round(
        input.income.specialAllowanceAndBonus * ratio
      );
      simulatedInput.income.otherTaxableSalary = Math.round(
        input.income.otherTaxableSalary * ratio
      );
    } else if (input.income.isSalaried) {
      // Zero-salary guard: distribute synthetic salary cleanly
      simulatedInput.income.basicSalary = Math.round(desiredSalary * 0.5);
      simulatedInput.income.hraReceived = Math.round(desiredSalary * 0.2);
      simulatedInput.income.specialAllowanceAndBonus =
        desiredSalary -
        simulatedInput.income.basicSalary -
        simulatedInput.income.hraReceived;
    } else {
      simulatedInput.income.otherIncome = Math.max(
        0,
        input.income.otherIncome + (targetTotal - currentGross)
      );
    }

    const r = computeTaxFromInput(simulatedInput);
    const totalGross = r.newRegime.grossTotalIncome;
    return {
      income: totalGross,
      label: `₹${(totalGross / 100000).toFixed(2).replace(/\.?0+$/, '')}L`,
      oldTax: r.oldRegime.totalTax,
      newTax: r.newRegime.totalTax,
      savings: r.savingsAmount,
    };
  });
}
