import React, { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { STATUTORY_CAPS } from '../lib/taxEngine.ts';
import type {
  AgeGroup,
  CapitalGainsDetails,
  CityType,
  DeductionDetails,
  EmployerType,
  IncomeDetails,
  ResidencyStatus,
  Sec80GCategory,
  TaxComparisonResult,
  TaxProfileInput,
} from '../lib/taxTypes.ts';
import { formatINR, formatLakhs, formatPercent } from '../lib/formatters.ts';
import { CurrencyField } from './CurrencyField.tsx';

interface CalculatorViewProps {
  input: TaxProfileInput;
  result: TaxComparisonResult;
  onChange: (next: TaxProfileInput) => void;
  onReset: () => void;
}

export const CalculatorView: React.FC<CalculatorViewProps> = ({
  input,
  result,
  onChange,
  onReset,
}) => {
  const [sectionTab, setSectionTab] = useState<'income' | 'deductions'>('income');

  const updateIncome = <K extends keyof IncomeDetails>(key: K, value: IncomeDetails[K]) => {
    onChange({
      ...input,
      income: { ...input.income, [key]: value },
    });
  };

  const updateDeduction = <K extends keyof DeductionDetails>(
    key: K,
    value: DeductionDetails[K]
  ) => {
    onChange({
      ...input,
      deductions: { ...input.deductions, [key]: value },
    });
  };

  const updateCapitalGains = <K extends keyof CapitalGainsDetails>(
    key: K,
    value: CapitalGainsDetails[K]
  ) => {
    const existing = input.income.capitalGains ?? {
      stcg111A: 0,
      ltcg112A: 0,
      ltcg112: 0,
      stcgOther: 0,
    };
    onChange({
      ...input,
      income: {
        ...input.income,
        capitalGains: { ...existing, [key]: value },
      },
    });
  };

  const basicPlusDa = input.income.basicSalary + input.income.dearnessAllowance;
  const max80CCD2New = Math.round(basicPlusDa * 0.14);
  const cg = input.income.capitalGains ?? {
    stcg111A: 0,
    ltcg112A: 0,
    ltcg112: 0,
    stcgOther: 0,
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left: Inputs Workspace */}
      <div className="xl:col-span-8 space-y-6">
        {/* Profile Header Controls */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-lg font-semibold text-slate-900">Taxpayer Profile &amp; Inputs</h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Every field updates your Old and New Regime FY 2025–26 liability instantaneously.
              </p>
            </div>
            <button
              type="button"
              onClick={onReset}
              className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 hover:border-slate-300 rounded-md flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Defaults</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2 border-t border-slate-100">
            <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
              <label htmlFor="profile-name" className="text-[13px] font-medium text-slate-800">
                Profile Name
              </label>
              <input
                id="profile-name"
                type="text"
                maxLength={80}
                value={input.profileName}
                onChange={(e) => onChange({ ...input, profileName: e.target.value })}
                className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="age-group" className="text-[13px] font-medium text-slate-800">
                Age Group
              </label>
              <select
                id="age-group"
                value={input.ageGroup}
                onChange={(e) => onChange({ ...input, ageGroup: e.target.value as AgeGroup })}
                className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              >
                <option value="below60">Below 60 Years</option>
                <option value="senior">Senior (60–79 Yrs)</option>
                <option value="superSenior">Super Senior (80+ Yrs)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="employer-type" className="text-[13px] font-medium text-slate-800">
                Employer Type
              </label>
              <select
                id="employer-type"
                value={input.employerType}
                onChange={(e) =>
                  onChange({ ...input, employerType: e.target.value as EmployerType })
                }
                className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              >
                <option value="private">Private Sector</option>
                <option value="government">Government</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="residency" className="text-[13px] font-medium text-slate-800">
                Residency
              </label>
              <select
                id="residency"
                value={input.residency}
                onChange={(e) =>
                  onChange({ ...input, residency: e.target.value as ResidencyStatus })
                }
                className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              >
                <option value="resident">Resident Indian</option>
                <option value="nonResident">Non-Resident (NRI)</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-100">
            <label className="inline-flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={input.income.isSalaried}
                onChange={(e) => updateIncome('isSalaried', e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
              <span>Salaried employee / pensioner (enables Standard Deduction)</span>
            </label>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setSectionTab('income')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  sectionTab === 'income'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Income Sources · {formatLakhs(result.newRegime.grossTotalIncome)}
              </button>
              <button
                type="button"
                onClick={() => setSectionTab('deductions')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  sectionTab === 'deductions'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Deductions · {formatLakhs(result.oldRegime.totalDeductionsAndExemptions)}
              </button>
            </div>
          </div>
        </section>

        {sectionTab === 'income' ? (
          <div className="space-y-6">
            {/* Salary Income */}
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Income from Salary / Pension (Annual)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Basic + DA drives your HRA exemption limit and Section 80CCD(2) employer NPS cap.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <CurrencyField
                  id="basic-salary"
                  label="Basic Salary"
                  value={input.income.basicSalary}
                  disabled={!input.income.isSalaried}
                  onChange={(v) => updateIncome('basicSalary', v)}
                />
                <CurrencyField
                  id="da-salary"
                  label="Dearness Allowance (DA)"
                  value={input.income.dearnessAllowance}
                  disabled={!input.income.isSalaried}
                  onChange={(v) => updateIncome('dearnessAllowance', v)}
                />
                <CurrencyField
                  id="hra-received"
                  label="HRA Received from Employer"
                  value={input.income.hraReceived}
                  disabled={!input.income.isSalaried}
                  onChange={(v) => updateIncome('hraReceived', v)}
                />
                <CurrencyField
                  id="special-allowance"
                  label="Special Allowance & Bonus"
                  value={input.income.specialAllowanceAndBonus}
                  disabled={!input.income.isSalaried}
                  onChange={(v) => updateIncome('specialAllowanceAndBonus', v)}
                />
                <CurrencyField
                  id="other-salary"
                  label="Perquisites / Other Taxable Salary"
                  value={input.income.otherTaxableSalary}
                  disabled={!input.income.isSalaried}
                  onChange={(v) => updateIncome('otherTaxableSalary', v)}
                />
              </div>
            </section>

            {/* Other Sources & House Property */}
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Interest, Rental &amp; Other Income
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Standard 30% deduction on net annual rental value is applied automatically.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <CurrencyField
                  id="savings-interest"
                  label="Savings Account Interest"
                  value={input.income.savingsInterest}
                  onChange={(v) => updateIncome('savingsInterest', v)}
                  hint={
                    input.ageGroup === 'below60'
                      ? 'Deductible up to ₹10,000 u/s 80TTA (Old Regime).'
                      : 'Eligible under ₹50,000 Sec 80TTB cap (Old Regime).'
                  }
                />
                <CurrencyField
                  id="fd-interest"
                  label="FD / Recurring Deposit Interest"
                  value={input.income.fdAndOtherInterest}
                  onChange={(v) => updateIncome('fdAndOtherInterest', v)}
                />
                <CurrencyField
                  id="rental-income"
                  label="Annual Rent Received (Let-Out Property)"
                  value={input.income.rentalIncome}
                  onChange={(v) => updateIncome('rentalIncome', v)}
                />
                <CurrencyField
                  id="municipal-tax"
                  label="Municipal Taxes Paid (Let-Out)"
                  value={input.income.municipalTaxesPaid}
                  onChange={(v) => updateIncome('municipalTaxesPaid', v)}
                />
                <CurrencyField
                  id="letout-interest"
                  label="Home Loan Interest (Let-Out Property)"
                  value={input.income.letOutHomeLoanInterest}
                  onChange={(v) => updateIncome('letOutHomeLoanInterest', v)}
                />
                <CurrencyField
                  id="other-income"
                  label="Other Income (Freelance / Commission)"
                  value={input.income.otherIncome}
                  onChange={(v) => updateIncome('otherIncome', v)}
                />
                <CurrencyField
                  id="family-pension"
                  label="Family Pension Received (u/s 57(iia))"
                  value={input.income.familyPensionReceived ?? 0}
                  onChange={(v) => updateIncome('familyPensionReceived', v)}
                  hint="Deductible up to 1/3rd or ₹25,000 (New) / ₹15,000 (Old)."
                />
              </div>
            </section>

            {/* Capital Gains (FY 2025-26) */}
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Capital Gains (FY 2025–26 Special Rates)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Special-rate gains (111A, 112A, 112) are excluded from Section 87A rebate; surcharge is capped at 15%.
                  </p>
                </div>
                {result.newRegime.specialRateTax > 0 && (
                  <div className="text-right">
                    <div className="text-xs text-slate-500">Est. Special-Rate Tax</div>
                    <div className="text-sm font-mono font-semibold tabular-nums text-slate-900">
                      {formatINR(result.newRegime.specialRateTax)}
                    </div>
                  </div>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <CurrencyField
                  id="cg-stcg111a"
                  label="STCG Equity / Equity MF (Sec 111A)"
                  value={cg.stcg111A}
                  onChange={(v) => updateCapitalGains('stcg111A', v)}
                  hint="Taxed at 20% flat (listed equity held ≤ 12 months)."
                />
                <CurrencyField
                  id="cg-ltcg112a"
                  label="LTCG Equity / Equity MF (Sec 112A)"
                  value={cg.ltcg112A}
                  onChange={(v) => updateCapitalGains('ltcg112A', v)}
                  hint="First ₹1,25,000 exempt; excess taxed at 12.5%."
                />
                <CurrencyField
                  id="cg-ltcg112"
                  label="LTCG Property / Gold / Unlisted (Sec 112)"
                  value={cg.ltcg112}
                  onChange={(v) => updateCapitalGains('ltcg112', v)}
                  hint="Taxed at 12.5% without indexation."
                />
                <CurrencyField
                  id="cg-stcg-other"
                  label="Other STCG (Debt Funds / Slab Rate)"
                  value={cg.stcgOther}
                  onChange={(v) => updateCapitalGains('stcgOther', v)}
                  hint="Added to normal income and taxed at slab rates."
                />
              </div>
            </section>
          </div>
        ) : (
          <div className="space-y-6">
            {/* HRA Calculator */}
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    HRA Exemption Calculator (Sec 10(13A))
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Old Regime only · Lowest of actual HRA, rent minus 10% Basic+DA, or 50%/40% Basic+DA.
                  </p>
                </div>
                <div className="text-right">
                  <div className="text-xs text-slate-500">Computed Exemption</div>
                  <div className="text-base font-mono font-semibold tabular-nums text-teal-700">
                    {formatINR(result.hraExemptionDetail.exemptAmount)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <CurrencyField
                  id="rent-paid"
                  label="Annual Rent Paid"
                  value={input.deductions.rentPaidAnnual}
                  onChange={(v) => updateDeduction('rentPaidAnnual', v)}
                />

                <div className="space-y-1.5">
                  <span className="text-[13px] font-medium text-slate-800 block">City Category</span>
                  <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-lg">
                    {(['metro', 'nonMetro'] as CityType[]).map((ct) => (
                      <button
                        key={ct}
                        type="button"
                        onClick={() => updateDeduction('cityType', ct)}
                        className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                          input.deductions.cityType === ct
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {ct === 'metro' ? 'Metro (50%)' : 'Non-Metro (40%)'}
                      </button>
                    ))}
                  </div>
                  <p className="text-[12px] text-slate-500">
                    Metro: Delhi, Mumbai, Kolkata, Chennai
                  </p>
                </div>
              </div>

              {input.income.hraReceived === 0 && input.deductions.rentPaidAnnual > 0 && (
                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={Boolean(input.deductions.sec80GGEligible)}
                      onChange={(e) => updateDeduction('sec80GGEligible', e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-teal-700"
                    />
                    <span>Claim Sec 80GG rent deduction (no HRA received; up to ₹5,000/month)</span>
                  </label>
                  {result.sec80GGAllowed > 0 && (
                    <span className="text-xs font-mono tabular-nums font-medium text-teal-700">
                      Allowed: {formatINR(result.sec80GGAllowed)}
                    </span>
                  )}
                </div>
              )}

              <div className="grid grid-cols-3 gap-4 pt-3 border-t border-slate-100 text-xs">
                <div>
                  <span className="text-slate-500 block">Actual HRA Received</span>
                  <span className="font-mono tabular-nums text-slate-900 font-medium">
                    {formatINR(result.hraExemptionDetail.actualHra)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Rent − 10% Basic+DA</span>
                  <span className="font-mono tabular-nums text-slate-900 font-medium">
                    {formatINR(result.hraExemptionDetail.rentMinusTenPercentBasic)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">
                    {result.hraExemptionDetail.cityPercent}% of Basic+DA
                  </span>
                  <span className="font-mono tabular-nums text-slate-900 font-medium">
                    {formatINR(result.hraExemptionDetail.percentOfBasic)}
                  </span>
                </div>
              </div>
            </section>

            {/* Section 80C Itemized */}
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Section 80C Investments (Combined Cap ₹1.5L)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Old Regime only · Track individual investments cleanly against the statutory cap.
                  </p>
                </div>
                <div className="text-right">
                  <div className="text-xs text-slate-500">Claimed / Allowed</div>
                  <div className="text-sm font-mono font-semibold tabular-nums text-slate-900">
                    {formatINR(result.sec80CTotalRaw)}{' '}
                    <span className="text-slate-400 font-normal">/</span>{' '}
                    <span className="text-teal-700">{formatINR(result.sec80CAllowed)}</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                <CurrencyField
                  id="80c-epf"
                  label="EPF / VPF Contribution"
                  value={input.deductions.sec80CEpf}
                  onChange={(v) => updateDeduction('sec80CEpf', v)}
                />
                <CurrencyField
                  id="80c-ppf"
                  label="PPF Contribution"
                  value={input.deductions.sec80CPpf}
                  onChange={(v) => updateDeduction('sec80CPpf', v)}
                />
                <CurrencyField
                  id="80c-elss"
                  label="ELSS Mutual Funds"
                  value={input.deductions.sec80CElss}
                  onChange={(v) => updateDeduction('sec80CElss', v)}
                />
                <CurrencyField
                  id="80c-lic"
                  label="LIC / Term Life Insurance"
                  value={input.deductions.sec80CLicAndTerm}
                  onChange={(v) => updateDeduction('sec80CLicAndTerm', v)}
                />
                <CurrencyField
                  id="80c-principal"
                  label="Home Loan Principal"
                  value={input.deductions.sec80CHomeLoanPrincipal}
                  onChange={(v) => updateDeduction('sec80CHomeLoanPrincipal', v)}
                />
                <CurrencyField
                  id="80c-other"
                  label="SSY, NSC, 5yr FD, Tuition"
                  value={input.deductions.sec80COther}
                  onChange={(v) => updateDeduction('sec80COther', v)}
                />
              </div>
            </section>

            {/* NPS, Health Insurance, Home Loan & Other */}
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  NPS, Health Insurance (80D), Home Loan &amp; Other Sections
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Employer NPS u/s 80CCD(2) is deductible under both New (up to 14%) and Old Regimes.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <CurrencyField
                  id="80ccd2"
                  label="Employer NPS u/s 80CCD(2) (Both Regimes)"
                  value={input.deductions.sec80CCD2}
                  cap={max80CCD2New}
                  capLabel={`New Cap ₹${max80CCD2New.toLocaleString('en-IN')}`}
                  onApplyCap={() => updateDeduction('sec80CCD2', max80CCD2New)}
                  onChange={(v) => updateDeduction('sec80CCD2', v)}
                  hint={`14% of Basic+DA under New Regime; ${
                    input.employerType === 'government' ? '14%' : '10%'
                  } under Old Regime.`}
                />
                <CurrencyField
                  id="80ccd1b"
                  label="Self NPS Additional u/s 80CCD(1B)"
                  value={input.deductions.sec80CCD1B}
                  cap={STATUTORY_CAPS.sec80CCD1B}
                  onApplyCap={() => updateDeduction('sec80CCD1B', STATUTORY_CAPS.sec80CCD1B)}
                  onChange={(v) => updateDeduction('sec80CCD1B', v)}
                />
                <CurrencyField
                  id="80d-self"
                  label="Health Insurance — Self & Family (80D)"
                  value={input.deductions.sec80DSelfAndFamily}
                  cap={result.sec80DCaps.selfCap}
                  onApplyCap={() =>
                    updateDeduction('sec80DSelfAndFamily', result.sec80DCaps.selfCap)
                  }
                  onChange={(v) => updateDeduction('sec80DSelfAndFamily', v)}
                />
                <div className="space-y-1.5">
                  <CurrencyField
                    id="80d-parents"
                    label="Health Insurance — Parents (80D)"
                    value={input.deductions.sec80DParents}
                    cap={result.sec80DCaps.parentsCap}
                    onApplyCap={() =>
                      updateDeduction('sec80DParents', result.sec80DCaps.parentsCap)
                    }
                    onChange={(v) => updateDeduction('sec80DParents', v)}
                  />
                  <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none pt-0.5">
                    <input
                      type="checkbox"
                      checked={input.deductions.parentsAreSenior}
                      onChange={(e) => updateDeduction('parentsAreSenior', e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-teal-700"
                    />
                    <span>Parents are senior citizens (60+ yrs → ₹50k limit)</span>
                  </label>
                </div>
                <CurrencyField
                  id="sec24b"
                  label="Self-Occupied Home Loan Interest (24b)"
                  value={input.deductions.selfOccupiedHomeLoanInterest}
                  cap={STATUTORY_CAPS.sec24bSelfOccupied}
                  onApplyCap={() =>
                    updateDeduction(
                      'selfOccupiedHomeLoanInterest',
                      STATUTORY_CAPS.sec24bSelfOccupied
                    )
                  }
                  onChange={(v) => updateDeduction('selfOccupiedHomeLoanInterest', v)}
                />
                <CurrencyField
                  id="sec80e"
                  label="Education Loan Interest (80E)"
                  value={input.deductions.sec80EEducationLoan}
                  onChange={(v) => updateDeduction('sec80EEducationLoan', v)}
                  hint="No statutory upper limit (Old Regime only)."
                />
                <CurrencyField
                  id="lta"
                  label="Leave Travel Allowance (LTA)"
                  value={input.deductions.ltaClaimed}
                  onChange={(v) => updateDeduction('ltaClaimed', v)}
                />
                <CurrencyField
                  id="prof-tax"
                  label="Professional Tax Paid u/s 16(iii)"
                  value={input.deductions.professionalTax}
                  cap={STATUTORY_CAPS.professionalTax}
                  onChange={(v) => updateDeduction('professionalTax', v)}
                />
                <CurrencyField
                  id="80d-preventive"
                  label="Preventive Health Check-up (within 80D cap)"
                  value={input.deductions.sec80DPreventiveCheckup ?? 0}
                  cap={STATUTORY_CAPS.sec80DPreventiveTotal}
                  onApplyCap={() =>
                    updateDeduction(
                      'sec80DPreventiveCheckup',
                      STATUTORY_CAPS.sec80DPreventiveTotal
                    )
                  }
                  onChange={(v) => updateDeduction('sec80DPreventiveCheckup', v)}
                  hint="Overall preventive cap is ₹5,000 included inside self/parents 80D limits."
                />
                <div className="space-y-1.5">
                  <CurrencyField
                    id="sec80g"
                    label="Charitable Donations (80G)"
                    value={input.deductions.sec80GDonations}
                    onChange={(v) => updateDeduction('sec80GDonations', v)}
                  />
                  <select
                    aria-label="Section 80G deduction category"
                    value={input.deductions.sec80GCategory ?? 'qualifying'}
                    onChange={(e) =>
                      updateDeduction('sec80GCategory', e.target.value as Sec80GCategory)
                    }
                    className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
                  >
                    <option value="qualifying">Enter net qualifying amount directly</option>
                    <option value="100_unlimited">100% deduction (no qualifying limit)</option>
                    <option value="50_unlimited">50% deduction (no qualifying limit)</option>
                    <option value="100_limit">100% deduction (10% Adjusted GTI cap)</option>
                    <option value="50_limit">50% deduction (10% Adjusted GTI cap)</option>
                  </select>
                </div>
                <CurrencyField
                  id="tds-paid"
                  label="TDS / Advance Tax Already Paid"
                  value={input.deductions.tdsAlreadyPaid ?? 0}
                  onChange={(v) => updateDeduction('tdsAlreadyPaid', v)}
                  hint="Calculates remaining self-assessment tax payable or refund."
                />
              </div>
            </section>
          </div>
        )}
      </div>

      {/* Right: Sticky Live Computation Summary */}
      <aside className="xl:col-span-4 xl:sticky xl:top-20 space-y-5">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div>
            <p className="text-xs text-slate-500">Live Comparison · FY 2025–26</p>
            <h2 className="text-lg font-semibold text-slate-900 mt-1">
              {result.isTie
                ? 'Both Regimes Equal'
                : `${result.recommendedRegime === 'new' ? 'New Regime' : 'Old Regime'} Wins`}
            </h2>
            {!result.isTie && (
              <p className="text-sm font-mono font-semibold tabular-nums text-teal-700 mt-0.5">
                Saves {formatINR(result.savingsAmount)} / yr
              </p>
            )}
          </div>

          <div className="space-y-3 pt-4 border-t border-slate-100">
            <div className="flex items-baseline justify-between">
              <span className="text-sm text-slate-700">New Regime Tax</span>
              <span className="text-base font-mono font-semibold tabular-nums text-slate-900">
                {formatINR(result.newRegime.totalTax)}
              </span>
            </div>
            <div className="flex items-baseline justify-between text-xs text-slate-500">
              <span>Taxable · Eff. Rate</span>
              <span className="font-mono tabular-nums">
                {formatINR(result.newRegime.taxableIncome)} ·{' '}
                {formatPercent(result.newRegime.effectiveTaxRate)}
              </span>
            </div>
          </div>

          <div className="space-y-3 pt-4 border-t border-slate-100">
            <div className="flex items-baseline justify-between">
              <span className="text-sm text-slate-700">Old Regime Tax</span>
              <span className="text-base font-mono font-semibold tabular-nums text-slate-900">
                {formatINR(result.oldRegime.totalTax)}
              </span>
            </div>
            <div className="flex items-baseline justify-between text-xs text-slate-500">
              <span>Taxable · Eff. Rate</span>
              <span className="font-mono tabular-nums">
                {formatINR(result.oldRegime.taxableIncome)} ·{' '}
                {formatPercent(result.oldRegime.effectiveTaxRate)}
              </span>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 space-y-2">
            <div className="flex justify-between text-xs text-slate-600">
              <span>Total Old Regime Deductions</span>
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {formatINR(result.oldRegime.totalDeductionsAndExemptions)}
              </span>
            </div>
            {result.breakevenExtraDeductionsForOld !== null &&
              result.breakevenExtraDeductionsForOld > 0 && (
                <div className="flex justify-between text-xs text-slate-600">
                  <span>Extra needed for Old to tie</span>
                  <span className="font-mono tabular-nums font-medium text-amber-700">
                    +{formatINR(result.breakevenExtraDeductionsForOld)}
                  </span>
                </div>
              )}
          </div>
        </div>

        {/* Active Deduction Ledger */}
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">
            Active Deduction Breakdown (Old)
          </h3>
          <div className="divide-y divide-slate-100 text-xs">
            {result.oldRegime.deductionBreakdown
              .filter((d) => d.allowed > 0 || d.claimed > 0)
              .map((d) => (
                <div key={d.section} className="py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-slate-800 truncate">{d.label}</div>
                    <div className="text-slate-400">{d.section}</div>
                  </div>
                  <span className="font-mono tabular-nums text-slate-900 shrink-0">
                    {formatINR(d.allowed)}
                  </span>
                </div>
              ))}
          </div>
        </div>
      </aside>
    </div>
  );
};
