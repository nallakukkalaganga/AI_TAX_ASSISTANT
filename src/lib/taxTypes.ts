export type AgeGroup = 'below60' | 'senior' | 'superSenior';
export type EmployerType = 'private' | 'government';
export type CityType = 'metro' | 'nonMetro';
export type ResidencyStatus = 'resident' | 'nonResident';
export type RegimeType = 'new' | 'old';
export type Sec80GCategory =
  | 'qualifying'
  | '100_unlimited'
  | '50_unlimited'
  | '100_limit'
  | '50_limit';

export interface CapitalGainsDetails {
  stcg111A: number; // Listed equity / equity MF (<= 12 mo) -> 20% special rate
  ltcg112A: number; // Listed equity / equity MF (> 12 mo) -> 12.5% above ₹1.25L
  ltcg112: number; // Real estate / unlisted / gold (> 24 mo) -> 12.5% special rate
  stcgOther: number; // Debt / other STCG -> normal slab rates
}

export interface IncomeDetails {
  basicSalary: number;
  dearnessAllowance: number;
  hraReceived: number;
  specialAllowanceAndBonus: number;
  otherTaxableSalary: number;
  isSalaried: boolean;
  familyPensionReceived?: number; // u/s 57(iia): 1/3rd or ₹25k (New) / ₹15k (Old)
  savingsInterest: number;
  fdAndOtherInterest: number;
  rentalIncome: number;
  municipalTaxesPaid: number;
  letOutHomeLoanInterest: number;
  otherIncome: number;
  capitalGains?: CapitalGainsDetails;
}

export interface DeductionDetails {
  // Exemptions (Old Regime)
  rentPaidAnnual: number;
  cityType: CityType;
  ltaClaimed: number;
  professionalTax: number;

  // Section 80GG (Old Regime when HRA is NOT received)
  sec80GGEligible?: boolean;
  sec80GGMonths?: number;

  // House property (Self-occupied interest u/s 24(b))
  selfOccupiedHomeLoanInterest: number;

  // Section 80C itemized (combined cap ₹1,50,000)
  sec80CEpf: number;
  sec80CPpf: number;
  sec80CElss: number;
  sec80CLicAndTerm: number;
  sec80CHomeLoanPrincipal: number;
  sec80COther: number; // SSY, NSC, 5yr FD, tuition fees

  // NPS
  sec80CCD1B: number; // Self NPS additional (cap ₹50,000 - Old only)
  sec80CCD2: number; // Employer NPS (both regimes: 14% new, 10% old private / 14% govt)

  // Health Insurance 80D
  sec80DSelfAndFamily: number;
  sec80DParents: number;
  parentsAreSenior: boolean;
  sec80DPreventiveCheckup?: number; // Sub-limit ₹5,000 across self + parents

  // Other Chapter VI-A
  sec80EEducationLoan: number;
  sec80GDonations: number;
  sec80GCategory?: Sec80GCategory;

  // TDS / Advance tax already paid (for net payable / refund balance)
  tdsAlreadyPaid?: number;
}

export interface TaxProfileInput {
  profileName: string;
  ageGroup: AgeGroup;
  employerType: EmployerType;
  residency: ResidencyStatus;
  income: IncomeDetails;
  deductions: DeductionDetails;
}

export interface SlabBreakdownRow {
  label: string;
  min: number;
  max: number | null;
  rate: number;
  taxableAmount: number;
  taxAmount: number;
}

export interface DeductionLineItem {
  section: string;
  label: string;
  claimed: number;
  allowed: number;
  cap: number | null;
  note?: string;
}

export interface CapitalGainsTaxBreakdown {
  stcg111AGross: number;
  stcg111ATaxable: number;
  stcg111ATax: number;
  ltcg112AGross: number;
  ltcg112AExempt: number;
  ltcg112ATaxable: number;
  ltcg112ATax: number;
  ltcg112Gross: number;
  ltcg112Taxable: number;
  ltcg112Tax: number;
  stcgOtherSlab: number;
  basicExemptionAbsorbed: number;
  totalSpecialRateIncome: number;
  totalSpecialRateTax: number;
}

export interface RegimeComputation {
  regime: RegimeType;
  grossTotalIncome: number;
  salaryIncome: number;
  housePropertyNet: number;
  otherSourcesIncome: number;
  familyPensionDeduction: number;
  capitalGainsGross: number;
  capitalGainsBreakdown: CapitalGainsTaxBreakdown;
  standardDeduction: number;
  hraExemption: number;
  otherExemptions: number;
  sec80GGAllowed: number;
  sec80GAllowed: number;
  totalDeductionsAndExemptions: number;
  deductionBreakdown: DeductionLineItem[];
  taxableIncomeRaw: number;
  taxableIncome: number; // Rounded to nearest 10 (Sec 288A)
  normalTaxableIncome: number; // Excludes special-rate capital gains
  slabBreakdown: SlabBreakdownRow[];
  baseTax: number; // Slab tax on normal income
  specialRateTax: number; // Tax on 111A / 112A / 112 capital gains
  rebate87A: number;
  marginalRelief87A: number;
  taxAfterRebate: number; // Normal tax after 87A + special-rate tax
  surcharge: number;
  surchargeRate: number;
  surchargeMarginalRelief: number;
  cess: number;
  totalTaxBeforeCess: number;
  totalTaxRaw: number;
  totalTax: number; // Rounded to nearest 10 (Sec 288B)
  tdsAlreadyPaid: number;
  netBalancePayable: number; // Positive = due, Negative = refund
  effectiveTaxRate: number; // % of gross total income
  marginalSlabRate: number; // highest applicable normal slab rate %
  monthlyTdsEstimate: number;
  netTakeHomeAnnual: number;
}

export interface OptimizationOpportunity {
  id: string;
  section: string;
  title: string;
  regimeApplicability: 'old' | 'new' | 'both';
  currentClaimed: number;
  maxCap: number;
  remainingHeadroom: number;
  potentialOldRegimeTaxSaved: number;
  potentialNewRegimeTaxSaved: number;
  actionSummary: string;
  applyKey: 'sec80C' | 'sec80CCD1B' | 'sec80CCD2' | 'sec80DSelf' | 'sec80DParents' | 'sec24b';
}

export type BreakevenMode = 'already_winning' | 'match_new' | 'zero_old';

export interface TaxComparisonResult {
  financialYear: string;
  assessmentYear: string;
  oldRegime: RegimeComputation;
  newRegime: RegimeComputation;
  recommendedRegime: RegimeType;
  savingsAmount: number;
  isTie: boolean;
  hraExemptionDetail: {
    actualHra: number;
    rentMinusTenPercentBasic: number;
    percentOfBasic: number;
    cityPercent: number;
    exemptAmount: number;
  };
  sec80CTotalRaw: number;
  sec80CAllowed: number;
  sec80DCaps: {
    selfCap: number;
    parentsCap: number;
  };
  sec80CCD2CapNew: number;
  sec80CCD2CapOld: number;
  sec80GGAllowed: number;
  sec80GAllowed: number;
  breakevenMode: BreakevenMode;
  breakevenExtraDeductionsForOld: number | null;
  totalDeductionsNeededForOldToBeatNew: number | null;
  opportunities: OptimizationOpportunity[];
}

export interface SavedTaxPlan {
  id: string;
  name: string;
  savedAt: string;
  notes: string;
  input: TaxProfileInput;
  summary: {
    grossIncome: number;
    oldTax: number;
    newTax: number;
    recommendedRegime: RegimeType;
    savings: number;
  };
}

export interface AIRecommendationItem {
  title: string;
  section: string;
  priority: 'High' | 'Medium' | 'Low';
  regimeImpact: 'New Regime' | 'Old Regime' | 'Both Regimes';
  estimatedAnnualSaving: number;
  rationale: string;
  actionStep: string;
}

export interface AIAdvisoryResponse {
  executiveSummary: string;
  recommendedRegime: 'new' | 'old';
  confidenceNote: string;
  recommendations: AIRecommendationItem[];
  cautions: string[];
  generatedAt: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}
